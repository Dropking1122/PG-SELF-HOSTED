// Auth API handlers
use axum::{extract::State, Json, Extension, response::IntoResponse};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::sync::Arc;
use crate::api::AppState;
use crate::client::GopayClient;
use crate::error::Result;

// Helper: Get or create user by email (ONLY for public activate endpoint)
async fn get_or_create_user(pool: &sqlx::MySqlPool, email: &str) -> Result<String> {
    let existing = sqlx::query("SELECT id FROM users WHERE email = ?")
        .bind(email)
        .fetch_optional(pool)
        .await?;
    
    if let Some(row) = existing {
        return Ok(row.get("id"));
    }
    
    let user_id = uuid::Uuid::new_v4().to_string();
    sqlx::query("INSERT INTO users (id, email) VALUES (?, ?)")
        .bind(&user_id)
        .bind(email)
        .execute(pool)
        .await?;
    
    Ok(user_id)
}

// Helper: get or create per-user HttpClient for login flow
pub fn get_http_client(state: &AppState, _user_id: &str) -> Arc<crate::http::client::HttpClient> {
    state.http_clients.clone()
}

/// Get or create a per-user HttpClient (cookie continuity across login steps)
pub async fn get_or_create_user_client(state: &AppState, user_id: &str) -> Arc<crate::http::client::HttpClient> {
    let mut clients = state.user_clients.write().await;
    if let Some(client) = clients.get(user_id) {
        return client.clone();
    }
    let client = Arc::new(crate::http::client::HttpClient::new());
    clients.insert(user_id.to_string(), client.clone());
    client
}

// Step 1: Login methods
#[derive(Debug, Deserialize)]
pub struct LoginMethodsRequest {
    pub email: Option<String>,
    pub phone: Option<String>,
    pub country_code: Option<String>,
}

pub async fn login_methods(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<LoginMethodsRequest>,
) -> Result<Json<serde_json::Value>> {
    if req.email.is_none() && req.phone.is_none() {
        return Err(crate::error::AppError::Validation("email or phone is required".to_string()));
    }
    
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(
        http_client, state.db.clone(), state.redis.clone(), user_id,
        req.email.clone().unwrap_or_default(), req.phone.clone().unwrap_or_default()
    );
    client.init_device().await?;
    
    let result = client.login_methods(req.email.as_deref(), req.phone.as_deref(), req.country_code.as_deref()).await?;
    Ok(Json(serde_json::json!(result)))
}

// Step 2: OTP initiate
#[derive(Debug, Deserialize)]
pub struct OtpInitiateRequest {
    pub email: Option<String>,
    pub phone: Option<String>,
    pub verification_id: String,
    pub method: String,
    pub challenge_token: Option<String>,
    pub user_token: Option<String>,
}

pub async fn otp_initiate(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<OtpInitiateRequest>,
) -> Result<Json<serde_json::Value>> {
    if req.email.is_none() && req.phone.is_none() {
        return Err(crate::error::AppError::Validation("email or phone is required".to_string()));
    }
    
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(
        http_client, state.db.clone(), state.redis.clone(), user_id,
        req.email.clone().unwrap_or_default(), req.phone.clone().unwrap_or_default()
    );
    client.init_device().await?;
    
    let result = client.otp_initiate(&req.verification_id, req.email.as_deref(), req.phone.as_deref(), &req.method).await?;
    Ok(Json(serde_json::json!(result)))
}

// Step 3: OTP verify
#[derive(Debug, Deserialize)]
pub struct OtpVerifyRequest {
    pub email: Option<String>,
    pub phone: Option<String>,
    pub otp_token: String,
    pub otp_code: String,
    pub verification_id: String,
    pub challenge_token: Option<String>,
    pub method: String,
}

pub async fn otp_verify(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<OtpVerifyRequest>,
) -> Result<Json<serde_json::Value>> {
    if req.email.is_none() && req.phone.is_none() {
        return Err(crate::error::AppError::Validation("email or phone is required".to_string()));
    }
    
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(
        http_client, state.db.clone(), state.redis.clone(), user_id,
        req.email.clone().unwrap_or_default(), req.phone.clone().unwrap_or_default()
    );
    client.init_device().await?;
    
    let result = client.otp_verify(&req.verification_id, &req.otp_code, &req.otp_token, req.email.as_deref(), &req.method).await?;
    Ok(Json(serde_json::json!(result)))
}

// Step 4: Get account list
#[derive(Debug, Deserialize)]
pub struct AccountListRequest {
    pub email: Option<String>,
    pub phone: Option<String>,
    pub verification_token: String,
}

pub async fn get_account_list(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<AccountListRequest>,
) -> Result<Json<serde_json::Value>> {
    if req.email.is_none() && req.phone.is_none() {
        return Err(crate::error::AppError::Validation("email or phone is required".to_string()));
    }
    
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(
        http_client, state.db.clone(), state.redis.clone(), user_id,
        req.email.clone().unwrap_or_default(), req.phone.clone().unwrap_or_default()
    );
    client.init_device().await?;
    
    let result = client.get_account_list(&req.verification_token).await?;
    Ok(Json(serde_json::json!(result)))
}

// Step 5: Exchange 1FA to 2FA
#[derive(Debug, Deserialize)]
pub struct Exchange1faRequest {
    pub email: Option<String>,
    pub phone: Option<String>,
    pub token_1fa: String,
    pub account_id: String,
}

pub async fn exchange_1fa_to_2fa(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<Exchange1faRequest>,
) -> Result<Json<serde_json::Value>> {
    if req.email.is_none() && req.phone.is_none() {
        return Err(crate::error::AppError::Validation("email or phone is required".to_string()));
    }
    
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(
        http_client, state.db.clone(), state.redis.clone(), user_id,
        req.email.clone().unwrap_or_default(), req.phone.clone().unwrap_or_default()
    );
    client.init_device().await?;
    
    let result = client.exchange_1fa_to_2fa(&req.account_id, &req.token_1fa).await?;
    
    if let Some(ref data) = result.data {
        if let Some(ref access_token) = data.access_token {
            if let Some(ref refresh_token) = data.refresh_token {
                client.save_tokens(access_token, refresh_token, &req.account_id).await?;
            }
        }
    }
    
    Ok(Json(serde_json::json!(result)))
}

// Step 6: Initiate 2FA OTP
#[derive(Debug, Deserialize)]
pub struct Initiate2faRequest {
    pub email: String,
    pub verification_id: String,
    #[serde(default = "default_method")]
    pub method: String,
}

fn default_method() -> String { "otp_sms".to_string() }

pub async fn initiate_2fa_otp(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<Initiate2faRequest>,
) -> Result<Json<serde_json::Value>> {
    tracing::info!("[Step 6] Initiate 2FA OTP - user_id: {}, email: {}, verification_id: {}, method: {}", 
        user_id, req.email, req.verification_id, req.method);
    
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(http_client, state.db.clone(), state.redis.clone(), user_id.clone(), req.email.clone(), "".to_string());
    client.init_device().await?;
    
    let result = client.initiate_2fa_otp(&req.email, &req.verification_id, &req.method).await;
    
    match &result {
        Ok(resp) => {
            tracing::info!("[Step 6] Success: {:?}", resp);
        }
        Err(e) => {
            tracing::error!("[Step 6] Failed - user_id: {}, error: {:?}", user_id, e);
        }
    }
    
    Ok(Json(serde_json::json!(result?)))
}

// Step 7: Verify 2FA OTP
#[derive(Debug, Deserialize)]
pub struct Verify2faRequest {
    pub email: String,
    pub otp_code: String,
    pub otp_token: String,
    pub verification_id: String,
    #[serde(default = "default_method")]
    pub method: String,
}

pub async fn verify_2fa_otp(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<Verify2faRequest>,
) -> Result<Json<serde_json::Value>> {
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(http_client, state.db.clone(), state.redis.clone(), user_id, req.email.clone(), "".to_string());
    client.init_device().await?;
    
    let result = client.verify_2fa_otp(&req.otp_code, &req.otp_token, &req.verification_id, &req.method).await?;
    Ok(Json(serde_json::json!(result)))
}

// Step 8: Exchange 2FA to full access
#[derive(Debug, Deserialize)]
pub struct Exchange2faRequest {
    pub email: String,
    pub account_id: String,
    pub token_2fa: String,
    pub verification_token: String,
}

pub async fn exchange_2fa_to_full_access(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<Exchange2faRequest>,
) -> Result<impl IntoResponse> {
    let http_client = get_or_create_user_client(&state, &user_id).await;
    
    let mut client = GopayClient::new(http_client, state.db.clone(), state.redis.clone(), user_id.clone(), req.email.clone(), "".to_string());
    client.init_device().await?;
    
    let result = client.exchange_2fa_to_full_access(&req.account_id, &req.token_2fa, &req.verification_token).await?;
    
    if let Some(ref data) = result.data {
        client.save_tokens(&data.access_token, &data.refresh_token, &req.account_id).await?;
        
        let session_token = uuid::Uuid::new_v4().to_string();
        let expires_at = chrono::Utc::now() + chrono::Duration::days(30);
        
        sqlx::query("INSERT INTO sessions (user_id, session_token, expires_at, is_active) VALUES (?, ?, ?, 1)")
            .bind(&user_id).bind(&session_token).bind(expires_at)
            .execute(&state.db).await?;
        
        use axum_extra::extract::cookie::{Cookie, SameSite};
        use axum::http::header;
        
        let cookie = Cookie::build(("session_token", session_token))
            .path("/").max_age(time::Duration::days(30))
            .same_site(SameSite::Strict).http_only(true).secure(true).build();
        
        let mut headers = axum::http::HeaderMap::new();
        headers.insert(header::SET_COOKIE, cookie.to_string().parse().unwrap());
        
        return Ok((headers, Json(serde_json::json!(result))));
    }
    
    Ok((axum::http::HeaderMap::new(), Json(serde_json::json!(result))))
}

// ============================================================
// ACTIVATION ENDPOINT (PUBLIC — no auth middleware)
// ============================================================

#[derive(Debug, Deserialize)]
pub struct ActivateRequest {
    pub activation_token: String,
}

pub async fn activate(
    State(state): State<AppState>,
    Json(req): Json<ActivateRequest>,
) -> Result<Json<serde_json::Value>> {
    let token_info = sqlx::query(
        "SELECT id, email, telegram_username, telegram_user_id, telegram_chat_id, is_used, expires_at, used_by_user_id FROM activation_tokens WHERE token = ?"
    )
    .bind(&req.activation_token)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| crate::error::AppError::Validation("Invalid activation token".to_string()))?;

    let token_id: String = token_info.get("id");
    let token_email: String = token_info.get("email");
    let telegram_username: Option<String> = token_info.get("telegram_username");
    let telegram_user_id: Option<String> = token_info.get("telegram_user_id");
    let telegram_chat_id: Option<String> = token_info.get("telegram_chat_id");
    let is_used: bool = token_info.get("is_used");
    let expires_at: chrono::DateTime<chrono::Utc> = token_info.get("expires_at");

    if is_used {
        return Err(crate::error::AppError::Validation("Activation token already used".to_string()));
    }
    if expires_at < chrono::Utc::now() {
        return Err(crate::error::AppError::Validation("Activation token expired".to_string()));
    }

    let user_id = get_or_create_user(&state.db, &token_email).await?;

    sqlx::query("UPDATE users SET telegram_username = ?, telegram_user_id = ?, telegram_chat_id = ? WHERE id = ?")
        .bind(&telegram_username).bind(&telegram_user_id).bind(&telegram_chat_id).bind(&user_id)
        .execute(&state.db).await?;

    let api_key = format!("gpm_live_{}", uuid::Uuid::new_v4().simple());
    let api_key_hash = bcrypt::hash(&api_key, bcrypt::DEFAULT_COST)?;
    let encrypted_api_key = crate::db::encryption::encrypt(&api_key)
        .unwrap_or_else(|e| { tracing::error!("Failed to encrypt API key: {}", e); String::new() });

    sqlx::query("INSERT INTO api_keys (user_id, api_key_hash, encrypted_api_key, name, rate_limit_per_minute) VALUES (?, ?, ?, 'Default', 60)")
        .bind(&user_id).bind(&api_key_hash).bind(&encrypted_api_key).execute(&state.db).await?;

    sqlx::query("UPDATE activation_tokens SET is_used = TRUE, used_by_user_id = ?, used_at = NOW() WHERE id = ?")
        .bind(&user_id).bind(&token_id).execute(&state.db).await?;

    Ok(Json(serde_json::json!({
        "success": true,
        "data": {
            "api_key": api_key,
            "user_id": user_id,
            "rate_limit": 60
        }
    })))
}