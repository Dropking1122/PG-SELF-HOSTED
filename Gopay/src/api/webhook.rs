// Webhook API handlers
use axum::{extract::{Path, State}, http::HeaderMap, Json, Extension};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;
use crate::api::AppState;
use crate::error::{Result, AppError};

#[derive(Debug, Deserialize)]
pub struct RegisterWebhookRequest {
    pub url: String,
    pub events: Vec<String>,
    pub api_key: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct WebhookResponse {
    pub id: String,
    pub url: String,
    pub events: Vec<String>,
    pub is_active: bool,
    pub created_at: String,
}

pub async fn register(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(payload): Json<RegisterWebhookRequest>,
) -> Result<Json<serde_json::Value>> {
    if !payload.url.starts_with("http://") && !payload.url.starts_with("https://") {
        return Err(AppError::BadRequest("Invalid webhook URL. Must start with http:// or https://".to_string()));
    }
    let valid_events = vec!["transaction.received"];
    for event in &payload.events {
        if !valid_events.contains(&event.as_str()) {
            return Err(AppError::BadRequest(format!("Invalid event: {}. Valid events: transaction.received", event)));
        }
    }
    let webhook_id = Uuid::new_v4().to_string();
    let events_json = serde_json::to_string(&payload.events)?;
    
    // Encrypt user-provided API key for HMAC signature (optional, backward compat)
    let encrypted_api_key = match &payload.api_key {
        Some(key) if !key.trim().is_empty() => {
            let key = key.trim().to_string();
            // Verify API key belongs to this user: fetch stored bcrypt hash, then verify
            let stored_hash: Option<String> = sqlx::query_scalar(
                "SELECT api_key_hash FROM api_keys WHERE user_id = ? AND is_active = TRUE LIMIT 1"
            ).bind(&user_id).fetch_optional(&state.db).await?;
            
            let valid = match stored_hash {
                Some(ref hash) => crate::db::encryption::verify_api_key(&key, hash)
                    .map_err(|e| AppError::Internal(format!("Failed to verify API key: {}", e)))?,
                None => false,
            };
            if !valid {
                return Err(AppError::BadRequest("Invalid API key".to_string()));
            }
            Some(crate::db::encryption::encrypt(&key)
                .map_err(|e| AppError::Internal(format!("Failed to encrypt API key: {}", e)))?)
        }
        _ => None,
    };
    
    sqlx::query("INSERT INTO webhooks (id, user_id, url, events, encrypted_api_key, is_active) VALUES (?, ?, ?, ?, ?, TRUE)")
        .bind(&webhook_id).bind(&user_id).bind(&payload.url).bind(&events_json).bind(&encrypted_api_key)
        .execute(&state.db).await?;
    Ok(Json(serde_json::json!({
        "success": true,
        "webhook": { "id": webhook_id, "url": payload.url, "events": payload.events, "is_active": true }
    })))
}

pub async fn list(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let rows = sqlx::query("SELECT id, url, events, is_active, created_at FROM webhooks WHERE user_id = ?")
        .bind(&user_id).fetch_all(&state.db).await?;
    let mut webhooks = Vec::new();
    for row in rows {
        let id: String = row.get("id");
        let url: String = row.get("url");
        let events_json: serde_json::Value = row.get("events");
        let is_active: bool = row.get("is_active");
        let created_at: String = row.try_get("created_at").unwrap_or_else(|_| chrono::Utc::now().format("%Y-%m-%d %H:%M:%S").to_string());
        let events: Vec<String> = serde_json::from_value(events_json).unwrap_or_default();
        webhooks.push(serde_json::json!({ "id": id, "url": url, "events": events, "is_active": is_active, "created_at": created_at }));
    }
    Ok(Json(serde_json::json!({ "success": true, "webhooks": webhooks })))
}

pub async fn delete(
    State(state): State<AppState>,
    Path(webhook_id): Path<String>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let result = sqlx::query("DELETE FROM webhooks WHERE id = ? AND user_id = ?")
        .bind(&webhook_id).bind(&user_id).execute(&state.db).await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Webhook not found".to_string()));
    }
    Ok(Json(serde_json::json!({ "success": true, "message": "Webhook deleted" })))
}

/// Trigger webhook for transaction (called internally)
/// Fetches per-webhook API key from webhooks table for HMAC-SHA256 signatures
pub async fn trigger_transaction_webhook(
    state: &AppState,
    user_id: &str,
    transaction: serde_json::Value,
) -> Result<()> {
    tracing::info!("trigger_transaction_webhook called for user_id: {}", user_id);

    let rows = sqlx::query("SELECT id, url, encrypted_api_key, CAST(events AS CHAR) as events FROM webhooks WHERE user_id = ? AND is_active = TRUE")
        .bind(user_id).fetch_all(&state.db).await?;
    tracing::info!("Found {} active webhooks for user", rows.len());

    for row in rows {
        let url: String = row.get("url");
        let events_json: String = row.get("events");
        let events: Vec<String> = serde_json::from_str(&events_json).unwrap_or_default();
        if !events.contains(&"transaction.received".to_string()) { continue; }

        // Fetch per-webhook API key (encrypted in webhooks table, NOT api_keys)
        let encrypted_key: Option<String> = row.get("encrypted_api_key");
        let api_key = match encrypted_key {
            Some(ref enc) if !enc.is_empty() => {
                crate::db::encryption::decrypt(enc).unwrap_or_default()
            }
            _ => String::new(),
        };

        let timestamp = chrono::Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let payload = serde_json::json!({
            "event": "transaction.received",
            "timestamp": timestamp,
            "transaction": transaction,
        });

        let url_clone = url.clone();
        let payload_clone = payload.clone();
        let api_key_clone = api_key.clone();
        let http_client = state.http_clients.clone();

        tokio::spawn(async move {
            // ORACLE FIX 1: Use Global HTTP Client (Connection Pooling) to prevent socket exhaustion
            let global_client = http_client.inner(); // reqwest::Client

            // HMAC-SHA256 with API key as secret (per documentation)
            use hmac::{Hmac, Mac};
            use sha2::Sha256;
            type HmacSha256 = Hmac<Sha256>;

            let payload_str = serde_json::to_string(&payload_clone).unwrap_or_default();
            let signature = if !api_key_clone.is_empty() {
                let mut mac = HmacSha256::new_from_slice(api_key_clone.as_bytes()).unwrap();
                mac.update(payload_str.as_bytes());
                hex::encode(mac.finalize().into_bytes())
            } else {
                tracing::warn!("No API key for webhook — sending without X-Signature header");
                String::new()
            };

            // ORACLE FIX 4: Exponential Backoff Retry System
            let mut retries = 3;
            let mut delay = std::time::Duration::from_secs(1);
            
            loop {
                let result = global_client.post(&url_clone)
                    .header("Content-Type", "application/json")
                    .header("User-Agent", "GopayMerchant-Callback/1.0")
                    .header("X-Callback-Event", "transaction.received")
                    .header("X-Signature", signature.clone())
                    .body(payload_str.clone())
                    .timeout(std::time::Duration::from_secs(10))
                    .send()
                    .await;

                match result {
                    Ok(resp) if resp.status().is_success() => {
                        tracing::info!("Webhook POST success! Status: {}", resp.status());
                        break;
                    }
                    Ok(resp) => {
                        tracing::warn!("Webhook POST failed with status: {} ({} retries left)", resp.status(), retries - 1);
                        if !resp.status().is_server_error() {
                            break; // Do not retry on 4xx Client Errors
                        }
                    }
                    Err(e) => {
                        tracing::error!("Webhook POST network error: {} ({} retries left)", e, retries - 1);
                    }
                }
                
                retries -= 1;
                if retries == 0 {
                    tracing::error!("Webhook delivery failed permanently after max retries for URL: {}", url_clone);
                    // In the future: Insert to Dead Letter Queue (DLQ) here
                    break;
                }
                
                tokio::time::sleep(delay).await;
                delay *= 2; // Exponential backoff: 1s, 2s, 4s
            }
        });
    }
    Ok(())
}

/// Receive payment notification from GoPay (or manual trigger)
pub async fn payment_notification(
    State(state): State<AppState>,
    Json(payload): Json<serde_json::Value>,
) -> Result<Json<serde_json::Value>> {
    let user_id = payload["user_id"].as_str().ok_or_else(|| AppError::BadRequest("Missing user_id".to_string()))?;
    let transaction = payload["transaction"].clone();
    
    // API key now fetched per-webhook inside trigger_transaction_webhook
    trigger_transaction_webhook(&state, user_id, transaction.clone()).await?;
    
    // Send Telegram notification for manual trigger
    let chat_id: Option<String> = sqlx::query_scalar(
        "SELECT telegram_chat_id FROM users WHERE id = ?"
    )
    .bind(user_id)
    .fetch_optional(&state.db)
    .await
    .unwrap_or(None)
    .flatten();
    
    if let Some(ref chat_id) = chat_id {
        let amount = transaction["amount"].as_f64().unwrap_or(0.0);
        let tx_id = transaction["id"].as_str().unwrap_or("");
        let order_id = transaction["order_id"].as_str().unwrap_or("");
        let wib_time = crate::notifier::wib_now();
        crate::notifier::send_transaction_alert(
            &state.config.telegram_bot_token,
            chat_id,
            &wib_time,
            amount,
            tx_id,
            order_id,
        ).await;
    }
    
    Ok(Json(serde_json::json!({ "success": true, "message": "Webhooks triggered" })))
}