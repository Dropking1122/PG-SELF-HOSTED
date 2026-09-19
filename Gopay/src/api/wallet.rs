// Wallet API handlers
use axum::{extract::{Query, State}, http::HeaderMap, Json, Extension};
use serde::Deserialize;
use sqlx::Row;
use std::sync::Arc;
use crate::api::AppState;
use crate::client::GopayClient;
use crate::error::Result;

#[derive(Debug, Deserialize)]
pub struct BalanceQuery {
    account_id: String,
}

pub async fn get_balance(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    // user_id already injected by middleware
    
    // Get user email from database
    let user_row = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    
    let email = user_row.get::<String, _>("email");
    
    // Create client (clone user_id for logging)
    let user_id_clone = user_id.clone();
    let http_client = crate::api::auth::get_http_client(&state, &user_id);
    let mut client = GopayClient::new(
        http_client,
        state.db.clone(),
        state.redis.clone(),
        user_id,
        email,
        "".to_string(), // phone optional
    );
    
    client.init_device().await?;
    
    // Get user config to extract merchant_id
    let config = client.get_user_config().await
        .map_err(|e| {
            eprintln!("[BALANCE DEBUG] get_user_config failed for user {}: {:?}", user_id_clone, e);
            e
        })?;
    
    eprintln!("[BALANCE DEBUG] Config for user {}: {}", user_id_clone, serde_json::to_string_pretty(&config).unwrap_or_default());
    
    let merchant_id = config
        .get("merchant")
        .and_then(|m| m.get("id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| {
            eprintln!("[BALANCE DEBUG] No merchant_id in config for user {}", user_id_clone);
            crate::error::AppError::Internal("No merchant_id in config".to_string())
        })?;
    
    eprintln!("[BALANCE DEBUG] merchant_id for user {}: {}", user_id_clone, merchant_id);
    
    // BYPASS: Allow all users (admin & kasir) to view balance
    // Original permission check commented out to allow kasir access
    /*
    // Check permission Wallet:Balance
    let permission = config
        .get("user")
        .and_then(|u| u.get("permissions"))
        .and_then(|p| p.get("Wallet:Balance"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    
    if permission.is_empty() {
        eprintln!("[BALANCE DEBUG] User {} has no Wallet:Balance permission (role: cashier)", user_id_clone);
        return Err(crate::error::AppError::Authorization("Akun kasir GoPay tidak bisa akses balance. Hanya admin yang bisa melihat balance dan statement.".to_string()));
    }
    */
    
    eprintln!("[BALANCE DEBUG] Permission check bypassed - allowing all users to view balance");
    
    // Get balance with merchant_id (auto refresh token inside)
    let mut result = client.get_balance(merchant_id).await
        .map_err(|e| {
            eprintln!("[BALANCE DEBUG] get_balance failed for merchant {}: {:?}", merchant_id, e);
            e
        })?;
    
    // Convert sen to rupiah (divide by 100)
    if let Some(data) = result.get_mut("data") {
        if let Some(obj) = data.as_object_mut() {
            for (key, value) in obj.iter_mut() {
                if let Some(amount) = value.as_f64() {
                    *value = serde_json::json!(amount / 100.0);
                }
            }
        }
    }
    
    Ok(Json(result))
}

// Temporary endpoint to test get_user_config
pub async fn test_get_config(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    // Get user email from database
    let user_row = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    
    let email = user_row.get::<String, _>("email");
    
    // Create client
    let http_client = crate::api::auth::get_http_client(&state, &user_id);
    let mut client = GopayClient::new(
        http_client,
        state.db.clone(),
        state.redis.clone(),
        user_id,
        email,
        "".to_string(),
    );
    
    client.init_device().await?;
    
    // Get user config
    let config = client.get_user_config().await?;
    
    Ok(Json(config))
}

pub async fn get_history(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Query(params): Query<std::collections::HashMap<String, String>>,
) -> Result<Json<serde_json::Value>> {
    // user_id already injected by middleware
    
    // Get user email from database
    let user_row = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    
    let email = user_row.get::<String, _>("email");
    
    // Parse pagination params
    let page: usize = params.get("page").and_then(|p| p.parse().ok()).unwrap_or(1);
    let limit: usize = params.get("limit").and_then(|l| l.parse().ok()).unwrap_or(50);
    
    // Create client
    let http_client = crate::api::auth::get_http_client(&state, &user_id);
    let mut client = GopayClient::new(
        http_client,
        state.db.clone(),
        state.redis.clone(),
        user_id,
        email,
        "".to_string(),
    );
    
    client.init_device().await?;
    
    // Get user config to extract merchant_id
    let config = client.get_user_config().await?;
    let merchant_id = config
        .get("merchant")
        .and_then(|m| m.get("id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| crate::error::AppError::Internal("No merchant_id in config".to_string()))?;
    
    // Get journals (last 30 days by default)
    use chrono::{Utc, Duration, FixedOffset};
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now_wib = Utc::now().with_timezone(&wib);
    let thirty_days_ago_wib = (Utc::now() - Duration::days(30)).with_timezone(&wib);
    
    let from_date = format!("{}T00:00:00+07:00", thirty_days_ago_wib.format("%Y-%m-%d"));
    let to_date = format!("{}T23:59:59+07:00", now_wib.format("%Y-%m-%d"));
    
    // Fetch more records for pagination
    let fetch_size = 1000;
    let journals = client.search_journals(merchant_id, &from_date, &to_date, fetch_size, 0).await?;
    
    // Extract hits array
    let hits = journals.get("hits").and_then(|h| h.as_array()).cloned().unwrap_or_default();
    
    // Apply pagination
    let total = hits.len();
    let total_pages = (total + limit - 1) / limit;
    let offset = (page - 1) * limit;
    let paginated: Vec<_> = hits.into_iter().skip(offset).take(limit).collect();
    
    // Build response with pagination metadata
    Ok(Json(serde_json::json!({
        "success": journals.get("success"),
        "total": total,
        "total_relation": journals.get("total_relation"),
        "hits": paginated,
        "aggregations": journals.get("aggregations"),
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "total_pages": total_pages,
        }
    })))
}
