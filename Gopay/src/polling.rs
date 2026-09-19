// Background polling task for detecting new transactions and triggering webhooks
use std::sync::Arc;
use std::time::Duration;
use tokio::time::sleep;
use sqlx::{MySqlPool, Row};
use serde_json::Value;
use crate::client::GopayClient;
use crate::api::webhook::trigger_transaction_webhook;
use crate::api::AppState;

/// Start background polling task for all users
pub fn start_polling_task(state: AppState) {
    tokio::spawn(async move {
        loop {
            // Poll every 10 seconds
            sleep(Duration::from_secs(10)).await;

            if let Err(e) = poll_all_users(&state).await {
                eprintln!("[POLLING] Error: {}", e);
            }
        }
    });
}

/// Poll journals for all users with active GoPay tokens
async fn poll_all_users(state: &AppState) -> Result<(), Box<dyn std::error::Error>> {
    // Get all users with active GoPay tokens
    let users = sqlx::query(
        "SELECT u.id, u.email, g.gopay_phone 
         FROM users u 
         INNER JOIN gopay_tokens g ON u.id = g.user_id 
         WHERE g.access_token IS NOT NULL"
    )
    .fetch_all(&state.db)
    .await?;

    for user in users {
        let user_id: String = user.try_get("id")?;
        let email: String = user.try_get("email")?;
        let phone: String = user.try_get("gopay_phone")?;

        // Poll journals for this user
        if let Err(e) = poll_user_journals(state, &user_id, &email, &phone).await {
            eprintln!("[POLLING] Error polling user {}: {}", user_id, e);
        }
    }

    Ok(())
}

/// Poll journals for a specific user
async fn poll_user_journals(
    state: &AppState,
    user_id: &str,
    email: &str,
    phone: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    // Use global shared http client (preserves auth cookies)
    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.to_string(),
        email.to_string(),
        phone.to_string(),
    );

    // Init device and load tokens
    client.init_device().await?;
    if !client.load_tokens().await? {
        return Ok(()); // No tokens, skip
    }

    // Get user config to extract merchant_id
    let config = client.get_user_config().await?;
    let merchant_id = config
        .get("merchant")
        .and_then(|m| m.get("id"))
        .and_then(|id| id.as_str())
        .ok_or("No merchant_id in config")?;

    // Get journals for last 1 hour (to catch recent transactions)
    use chrono::{Utc, Duration, FixedOffset};
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now_wib = Utc::now().with_timezone(&wib);
    let one_hour_ago_wib = (Utc::now() - Duration::hours(1)).with_timezone(&wib);

    let from_date = one_hour_ago_wib.format("%Y-%m-%dT%H:%M:%S+07:00").to_string();
    let to_date = now_wib.format("%Y-%m-%dT%H:%M:%S+07:00").to_string();

    let journals = client.search_journals(merchant_id, &from_date, &to_date, 100, 0).await?;

    // Process incoming transactions
    if let Some(hits) = journals["hits"].as_array() {
        for hit in hits {
            if hit["category"].as_str() == Some("incoming") {
                if let Some(actions) = hit["action"].as_array() {
                    if let Some(last_action) = actions.last() {
                        let status = last_action["status"].as_str().unwrap_or("unknown");
                        
                        // Only process settlement (successful) transactions
                        if status == "settlement" {
                            let transaction_id = hit["id"].as_str().unwrap_or("");
                            let order_id = hit["metadata"]["transaction"]["order_id"]
                                .as_str()
                                .unwrap_or("");

                            // Check if we already triggered webhook for this transaction
                            let already_triggered = sqlx::query(
                                "SELECT id FROM webhook_triggers WHERE transaction_id = ? AND user_id = ?"
                            )
                            .bind(transaction_id)
                            .bind(user_id)
                            .fetch_optional(&state.db)
                            .await?;

                            if already_triggered.is_some() {
                                continue; // Already triggered, skip
                            }

                            // Build transaction payload
                            let transaction = serde_json::json!({
                                "id": transaction_id,
                                "time": hit["time"],
                                "amount": last_action["amount"].as_i64().unwrap_or(0),
                                "currency": "IDR",
                                "payment_type": hit["metadata"]["transaction"]["payment_type"],
                                "status": status,
                                "issuer": "gopay",
                                "order_id": order_id,
                            });

                            // API key now fetched per-webhook inside trigger_transaction_webhook
                            if let Err(e) = trigger_transaction_webhook(state, user_id, transaction.clone()).await {
                                eprintln!("[POLLING] Error triggering webhook for {}: {}", transaction_id, e);
                                continue;
                            }

                            // Mark as triggered
                            let _ = sqlx::query(
                                "INSERT INTO webhook_triggers (transaction_id, user_id, triggered_at) 
                                 VALUES (?, ?, NOW())"
                            )
                            .bind(transaction_id)
                            .bind(user_id)
                            .execute(&state.db)
                            .await;

                            println!("[POLLING] Webhook triggered for transaction {} (user: {})", transaction_id, user_id);
                            
                            // Send Telegram notification to this user
                            let chat_id: Option<String> = sqlx::query_scalar(
                                "SELECT telegram_chat_id FROM users WHERE id = ?"
                            )
                            .bind(user_id)
                            .fetch_optional(&state.db)
                            .await
                            .unwrap_or(None)
                            .flatten();
                            
                            if let Some(ref chat_id) = chat_id {
                                let amount = last_action["amount"].as_i64().unwrap_or(0) as f64 / 100.0;
                                let wib_time = crate::notifier::wib_now();
                                crate::notifier::send_transaction_alert(
                                    &state.config.telegram_bot_token,
                                    chat_id,
                                    &wib_time,
                                    amount,
                                    transaction_id,
                                    order_id,
                                ).await;
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(())
}

/// Create webhook_triggers table if not exists
pub async fn init_webhook_triggers_table(pool: &MySqlPool) -> Result<(), sqlx::Error> {
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS webhook_triggers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            transaction_id VARCHAR(128) NOT NULL,
            user_id VARCHAR(36) NOT NULL,
            triggered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY unique_trigger (transaction_id, user_id),
            INDEX idx_user (user_id)
        )"
    )
    .execute(pool)
    .await?;

    Ok(())
}
