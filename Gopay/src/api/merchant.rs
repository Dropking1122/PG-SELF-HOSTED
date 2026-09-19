// Merchant API handlers
use axum::{extract::State, Json, http::HeaderMap, Extension};
use crate::api::AppState;
use crate::error::{Result, AppError};
use crate::client::GopayClient;

/// Get user config (includes merchant_id)
pub async fn get_user_config(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        String::new()
    );
    client.init_device().await?;
    
    if !client.load_tokens().await? {
        return Err(AppError::Authentication("No access token found for user".to_string()));
    }

    let config = client.get_user_config().await?;
    Ok(Json(config))
}

pub async fn get_qris_pops(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        String::new()
    );
    client.init_device().await?;
    
    if !client.load_tokens().await? {
        return Err(crate::error::AppError::Authentication("No access token found for user".to_string()));
    }

    let config = client.get_user_config().await?;
    let merchant_id = config["merchant"]["id"]
        .as_str()
        .ok_or_else(|| AppError::Internal("No merchant ID in config".to_string()))?;

    let pops = client.get_qris_pops(merchant_id).await?;
    Ok(Json(pops))
}

pub async fn get_profile(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        String::new()
    );
    client.init_device().await?;
    
    if !client.load_tokens().await? {
        return Err(AppError::Authentication("No access token found for user".to_string()));
    }

    let profile = client.get_profile().await?;
    Ok(Json(profile))
}

pub async fn get_balance_home(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        String::new()
    );
    client.init_device().await?;
    
    if !client.load_tokens().await? {
        return Err(AppError::Authentication("No access token found for user".to_string()));
    }

    let balance = client.get_balance_home().await?;
    Ok(Json(balance))
}

pub async fn get_balance_multi_wallet(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        String::new()
    );
    client.init_device().await?;
    
    if !client.load_tokens().await? {
        return Err(AppError::Authentication("No access token found for user".to_string()));
    }

    let balance = client.get_balance_multi_wallet().await?;
    Ok(Json(balance))
}

pub async fn get_wallets_balance_v2(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        String::new()
    );
    client.init_device().await?;
    
    if !client.load_tokens().await? {
        return Err(AppError::Authentication("No access token found for user".to_string()));
    }

    let balance = client.get_wallets_balance_v2().await?;
    Ok(Json(balance))
}