use axum::{Extension,
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Arc;

use crate::client::GopayClient;
use crate::db::queries::get_gopay_token;
use crate::error::{AppError, Result};

use sqlx::MySqlPool;

#[derive(Debug, Deserialize)]
pub struct UserListQuery {
    page: Option<i32>,
    merchant_id: Option<String>,
}

/// GET /api/users - List users (Admin only)
pub async fn list_users(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Query(query): Query<UserListQuery>,
) -> Result<impl IntoResponse> {
    let page = query.page.unwrap_or(1);
    
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    let result = client.get_user_list(page, query.merchant_id.as_deref()).await?;
    
    Ok(Json(result))
}

/// POST /api/users/search - Search users (Admin only)
pub async fn search_users(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Json(search_request): Json<Value>,
) -> Result<impl IntoResponse> {
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    let result = client.search_users(search_request).await?;
    
    Ok(Json(result))
}

/// GET /api/users/:user_id - Get user details (Admin only)
pub async fn get_user(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Path(target_user_id): Path<String>,
) -> Result<impl IntoResponse> {
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    let result = client.get_user_details(&target_user_id).await?;
    
    Ok(Json(result))
}

/// POST /api/users - Add new user (Admin only)
pub async fn add_user(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Json(mut user_request): Json<Value>,
) -> Result<impl IntoResponse> {
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    // Inject merchant_id and merchant_access from token
    if let Some(obj) = user_request.as_object_mut() {
        obj.insert("merchant_id".to_string(), json!(token.merchant_id));
        obj.insert("merchant_access".to_string(), json!({
            "merchant_id": [token.merchant_id.clone()]
        }));
        obj.insert("origin".to_string(), json!("gobiz"));
    }
    
    let result = client.add_user(user_request).await?;
    
    Ok(Json(result))
}

/// PATCH /api/users/:user_id - Update user (Admin only)
pub async fn update_user(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Path(target_user_id): Path<String>,
    Json(update_request): Json<Value>,
) -> Result<impl IntoResponse> {
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    let result = client.update_user(&target_user_id, update_request).await?;
    
    Ok(Json(result))
}

/// DELETE /api/users/:user_id - Delete user (Admin only)
pub async fn delete_user(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Path(target_user_id): Path<String>,
) -> Result<impl IntoResponse> {
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    let result = client.delete_user(&target_user_id).await?;
    
    Ok(Json(result))
}

/// PATCH /api/users/:user_id/permissions - Update user permissions (Admin only)
pub async fn update_permissions(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Path(target_user_id): Path<String>,
    Json(permissions_request): Json<Value>,
) -> Result<impl IntoResponse> {
    let token = get_gopay_token(&app_state.db, &user_id).await?
        .ok_or_else(|| AppError::Internal("No GoPay token found".to_string()))?;
    
    let mut client = GopayClient::new(
        app_state.http_clients.clone(),
        app_state.db.clone(),
        app_state.redis.clone(),
        user_id.clone(),
        token.gopay_email.clone(),
        token.gopay_phone.clone(),
    );
    
    client.init_device().await?;
    client.load_tokens().await?;
    
    let result = client.update_user_permissions(&target_user_id, permissions_request).await?;
    
    Ok(Json(result))
}

/// DELETE /api/account - Self-delete account (any authenticated user)
pub async fn delete_my_account(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
) -> Result<impl IntoResponse> {
    let rows = crate::db::queries::delete_user_data(&app_state.db, &user_id).await?;
    
    Ok(Json(json!({
        "success": true,
        "message": "Account deleted",
        "rows_removed": rows
    })))
}
