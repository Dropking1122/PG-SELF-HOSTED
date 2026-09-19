use axum::{Extension,
    extract::{Query, State},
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
pub struct TransactionAnalyticsQuery {
    start_date: Option<String>,
    end_date: Option<String>,
    min_amount: Option<i64>,
    max_amount: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct WalletSummaryQuery {
    start_time: Option<String>,
    end_time: Option<String>,
}

/// POST /api/transactions/search - Search transaction history (Kasir & Admin)
pub async fn search_transactions(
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
    
    let result = client.search_journals_v2(search_request).await?;
    
    Ok(Json(result))
}

/// GET /api/transactions/analytics - Get transaction analytics (Kasir & Admin)
pub async fn get_analytics(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Query(query): Query<TransactionAnalyticsQuery>,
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
    
    let result = client.get_transaction_analytics(
        query.start_date.as_deref(),
        query.end_date.as_deref(),
        query.min_amount,
        query.max_amount,
    ).await?;
    
    Ok(Json(result))
}

/// GET /api/wallet/summary - Get wallet summary (Admin only, but kasir can access via bypass)
pub async fn get_wallet_summary(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Query(query): Query<WalletSummaryQuery>,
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
    
    let result = client.get_wallet_summary_v2(
        query.start_time.as_deref(),
        query.end_time.as_deref(),
    ).await?;
    
    Ok(Json(result))
}

/// POST /api/payments/aggregated - Get aggregated payments report (Admin only)
pub async fn get_aggregated_report(
    State(app_state): State<crate::api::AppState>,
    Extension(user_id): Extension<String>,
    Json(report_request): Json<Value>,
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
    
    let result = client.get_aggregated_payments(report_request).await?;
    
    Ok(Json(result))
}
