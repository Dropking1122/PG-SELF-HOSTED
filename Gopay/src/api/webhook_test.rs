// Manual webhook trigger endpoint for testing
use axum::{extract::State, http::HeaderMap, Json, Extension};
use serde::{Deserialize, Serialize};
use crate::api::AppState;
use crate::error::AppError;
use crate::api::webhook::trigger_transaction_webhook;

#[derive(Deserialize)]
pub struct ManualTriggerRequest {
    pub order_id: String,
}

#[derive(Serialize)]
pub struct ManualTriggerResponse {
    pub success: bool,
    pub message: String,
}

pub async fn manual_trigger_webhook(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    headers: HeaderMap,
    Json(payload): Json<ManualTriggerRequest>,
) -> Result<Json<ManualTriggerResponse>, AppError> {
    // For testing: just trigger webhook with dummy transaction data
    // In production, this would query real transaction status
    
    tracing::info!("Manual trigger webhook called for order: {}", payload.order_id);
    
    // API key now fetched per-webhook inside trigger_transaction_webhook
    trigger_transaction_webhook(
        &state,
        &user_id,
        serde_json::json!({
            "id": format!("TEST-{}", &payload.order_id[..8]),
            "order_id": payload.order_id,
            "amount": 1000.0,
            "currency": "IDR",
            "payment_type": "qris",
            "status": "settlement",
            "issuer": "gopay",
            "time": chrono::Utc::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        })
    ).await;
    
    tracing::info!("Webhook trigger completed");
    
    Ok(Json(ManualTriggerResponse {
        success: true,
        message: format!("Test webhook triggered for order {}", payload.order_id),
    }))
}
