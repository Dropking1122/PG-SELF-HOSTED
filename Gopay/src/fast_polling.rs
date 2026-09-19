// Fast polling task for pending orders (real-time webhook)
use crate::api::AppState;
use crate::api::webhook::trigger_transaction_webhook;
use crate::client::GopayClient;
use std::sync::Arc;
use sqlx::Row;

/// Start fast polling task (every 5 seconds)
pub fn start_fast_polling(state: AppState) {
    tokio::spawn(async move {
        tracing::info!("Starting fast polling task (5s interval)...");
        
        let mut interval = tokio::time::interval(tokio::time::Duration::from_secs(5));
        
        loop {
            interval.tick().await;
            
            if let Err(e) = poll_pending_orders(&state).await {
                tracing::error!("[FAST POLL] Error: {}", e);
            }
        }
    });
}

/// Poll all pending orders and check status
async fn poll_pending_orders(state: &AppState) -> Result<(), Box<dyn std::error::Error>> {
    // Get all pending orders that haven't expired
    let rows = sqlx::query(
        "SELECT order_id, user_id, transaction_id, CAST(amount AS DOUBLE) as amount 
         FROM pending_orders 
         WHERE status = 'pending' AND expires_at > NOW()
         LIMIT 50"
    )
    .fetch_all(&state.db)
    .await?;
    
    if rows.is_empty() {
        return Ok(());
    }
    
    tracing::info!("[FAST POLL] Checking {} pending orders", rows.len());
    
    for row in rows {
        let order_id: String = row.get("order_id");
        let user_id: String = row.get("user_id");
        let amount: f64 = row.get("amount");
        
        // Check status for this order
        if let Err(e) = check_order_status(state, &order_id, &user_id, amount).await {
            tracing::error!("[FAST POLL] Error checking order {}: {}", order_id, e);
        }
    }
    
    Ok(())
}

/// Check status for a single order
async fn check_order_status(
    state: &AppState,
    order_id: &str,
    user_id: &str,
    amount: f64,
) -> Result<(), Box<dyn std::error::Error>> {
    // Load user data
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(user_id)
        .fetch_one(&state.db)
        .await?;
    
    let email: String = user.get("email");
    
    // Use global shared http client (preserves auth cookies)
    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.to_string(),
        email.clone(),
        String::new(),
    );
    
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
    
    // Get QRIS POPs to get pop_id
    let pops = client.get_qris_pops(merchant_id).await?;
    let pop_id = pops
        .get("data")
        .and_then(|d| d.as_array())
        .and_then(|arr| arr.first())
        .and_then(|pop| pop.get("pop_id"))
        .and_then(|id| id.as_str())
        .ok_or("No POP ID found")?;
    
    // Check transaction status
    let status_result = client.get_payment_status(order_id, pop_id, None).await?;
    
    let transaction_status = status_result
        .get("transaction_status")
        .and_then(|s| s.as_str())
        .unwrap_or("unknown");
    
    tracing::info!("[FAST POLL] Order {} status: {}", order_id, transaction_status);
    
    // If settlement, trigger webhook and mark as completed
    if transaction_status == "settlement" {
        tracing::info!("[FAST POLL] Order {} settled! Triggering webhook...", order_id);
        
        // Build transaction data
        let transaction = serde_json::json!({
            "id": status_result.get("transaction_id").and_then(|v| v.as_str()).unwrap_or(""),
            "order_id": order_id,
            "amount": amount,
            "currency": "IDR",
            "payment_type": status_result.get("payment_type").and_then(|v| v.as_str()).unwrap_or("qris"),
            "status": "settlement",
            "issuer": status_result.get("acquirer").and_then(|v| v.as_str()).unwrap_or("gopay"),
            "time": status_result.get("settlement_time")
                .or_else(|| status_result.get("transaction_time"))
                .and_then(|v| v.as_str())
                .unwrap_or(""),
        });
        
        // API key now fetched per-webhook inside trigger_transaction_webhook
        if let Err(e) = trigger_transaction_webhook(state, user_id, transaction).await {
            tracing::error!("[FAST POLL] Failed to trigger webhook: {}", e);
        }
        
        // Mark as completed
        let _ = sqlx::query("UPDATE pending_orders SET status = 'completed' WHERE order_id = ?")
            .bind(order_id)
            .execute(&state.db)
            .await;
        
        tracing::info!("[FAST POLL] Order {} marked as completed", order_id);
        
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
            let wib_time = crate::notifier::wib_now();
            let tx_id = status_result.get("transaction_id")
                .and_then(|v| v.as_str()).unwrap_or("");
            crate::notifier::send_transaction_alert(
                &state.config.telegram_bot_token,
                chat_id,
                &wib_time,
                amount,
                tx_id,
                order_id,
            ).await;
        }
    }
    
    Ok(())
}
