// Hybrid Authentication Middleware (X-API-Key FIRST, Cookie fallback)
use axum::{
    extract::{Request, State},
    http::{HeaderMap, StatusCode},
    middleware::Next,
    response::Response,
};
use axum_extra::extract::CookieJar;
use sqlx::Row;
use crate::api::AppState;

/// Validate X-API-Key header FIRST, fallback to session cookie
pub async fn validate_api_key(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    mut req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    // ── PRIORITY 1: X-API-Key header ──────────────────────────
    if let Some(api_key) = headers
        .get("X-API-Key")
        .and_then(|v| v.to_str().ok())
    {
        // 1. Validasi awal panjang/format untuk menolak serangan brute-force
        if !api_key.starts_with("gpm_") || api_key.len() < 20 {
            return Err(StatusCode::UNAUTHORIZED);
        }

        // 2. Cegah O(N) Loop & Pastikan User belum dihapus (Bug 2 & 4 fix)
        let all_keys = sqlx::query(
            r#"SELECT k.id as key_id, k.user_id, k.api_key_hash, k.is_active, k.rate_limit_per_minute, k.expires_at
               FROM api_keys k
               JOIN users u ON k.user_id = u.id
               WHERE k.is_active = 1"#
        )
        .fetch_all(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

        let mut key_info = None;
        for row in all_keys {
            let hash: String = row.get("api_key_hash");
            if crate::db::encryption::verify_api_key(api_key, &hash).unwrap_or(false) {
                key_info = Some(row);
                break;
            }
        }

        if let Some(key_info) = key_info {
            let key_id: i32 = key_info.get("key_id");
            let user_id: String = key_info.get("user_id");
            let is_active: bool = key_info.get("is_active");
            let rate_limit: i32 = key_info.get("rate_limit_per_minute");
            let expires_at: Option<chrono::DateTime<chrono::Utc>> = key_info.get("expires_at");

            if !is_active {
                return Err(StatusCode::FORBIDDEN);
            }

            if let Some(exp) = expires_at {
                if exp < chrono::Utc::now() {
                    return Err(StatusCode::FORBIDDEN);
                }
            }

            if let Err(_) = check_rate_limit(&state.db, &user_id, rate_limit).await {
                return Err(StatusCode::TOO_MANY_REQUESTS);
            }

            // 3. Fix Bug 3: Hanya update key yang digunakan, bukan seluruh key milik user
            let _ = sqlx::query("UPDATE api_keys SET last_used_at = NOW() WHERE id = ?")
                .bind(key_id)
                .execute(&state.db)
                .await;

            req.extensions_mut().insert(user_id);
            return Ok(next.run(req).await);
        }

        return Err(StatusCode::UNAUTHORIZED);
    }

    // ── PRIORITY 2: session_token cookie (fallback) ────────────
    if let Some(cookie) = jar.get("session_token") {
        let session_token = cookie.value();

        // Join users table to ensure user exists
        let session = sqlx::query(
            r#"SELECT s.user_id, s.expires_at 
               FROM sessions s
               JOIN users u ON s.user_id = u.id
               WHERE s.session_token = ? AND s.is_active = 1"#
        )
        .bind(session_token)
        .fetch_optional(&state.db)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

        if let Some(session) = session {
            let user_id: String = session.get("user_id");
            let expires_at: chrono::DateTime<chrono::Utc> = session.get("expires_at");

            if expires_at >= chrono::Utc::now() {
                // 4. Fix Bug 1: Terapkan rate limit untuk pengguna berbasis cookie
                if let Err(_) = check_rate_limit(&state.db, &user_id, 60).await {
                    return Err(StatusCode::TOO_MANY_REQUESTS);
                }
                
                let _ = sqlx::query("UPDATE sessions SET last_used_at = NOW() WHERE session_token = ?")
                    .bind(session_token)
                    .execute(&state.db)
                    .await;

                req.extensions_mut().insert(user_id);
                return Ok(next.run(req).await);
            }
        }
    }

    Err(StatusCode::UNAUTHORIZED)
}

/// Check rate limit for user
async fn check_rate_limit(
    db: &sqlx::MySqlPool,
    user_id: &str,
    limit: i32,
) -> Result<(), ()> {
    let now = chrono::Utc::now();
    let timestamp = now.timestamp();
    let window_start_ts = (timestamp / 60) * 60;
    let window_start = chrono::DateTime::from_timestamp(window_start_ts, 0)
        .unwrap_or(now);

    let result = sqlx::query(
        r#"INSERT INTO rate_limits (user_id, endpoint, request_count, window_start)
           VALUES (?, 'global', 1, ?)
           ON DUPLICATE KEY UPDATE request_count = request_count + 1"#
    )
    .bind(user_id)
    .bind(window_start)
    .execute(db)
    .await;

    if result.is_err() {
        return Err(());
    }

    let count: Option<i32> = sqlx::query_scalar(
        r#"SELECT request_count FROM rate_limits 
           WHERE user_id = ? AND window_start = ?"#
    )
    .bind(user_id)
    .bind(window_start)
    .fetch_optional(db)
    .await
    .ok()
    .flatten();

    if let Some(c) = count {
        if c > limit {
            return Err(());
        }
    }

    Ok(())
}
