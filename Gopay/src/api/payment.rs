// Payment API handlers
use axum::{extract::{Path, State, Query}, http::HeaderMap, Json, Extension};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::collections::HashMap;
use crate::api::AppState;
use crate::client::GopayClient;
use crate::error::{Result, AppError};

#[derive(Debug, Deserialize)]
pub struct GenerateQrisRequest {
    pub amount: i64,
    #[serde(default)]
    pub order_id: Option<String>,
}

pub async fn generate_qris(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Json(req): Json<GenerateQrisRequest>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    // Use global shared http client (preserves auth cookies from login)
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
    let merchant_id = config
        .get("merchant")
        .and_then(|m| m.get("id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| AppError::Internal("No merchant_id in config".to_string()))?;

    let pops = client.get_qris_pops(merchant_id).await?;
    // Prefer EDC POP (QRIS-capable) over GoFood/others. arr.first() picks GoFood which lacks QRIS channel → 402.
    let pop_id = pops
        .get("data")
        .and_then(|d| d.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|pop| {
                    // Active POP with QRIS capability (has aspi_qr_string or product_identifier=EDC)
                    let is_active = pop.get("status").and_then(|s| s.as_str()) == Some("active");
                    let gopay = pop.get("gopay");
                    let has_qris = gopay.and_then(|g| g.get("aspi_qr_string")).and_then(|q| q.as_str()).map(|q| !q.is_empty()).unwrap_or(false);
                    let is_edc = gopay.and_then(|g| g.get("product_identifier")).and_then(|p| p.as_str()) == Some("EDC");
                    is_active && (has_qris || is_edc)
                })
                .or_else(|| {
                    // Fallback: any active POP
                    arr.iter().find(|pop| {
                        pop.get("status").and_then(|s| s.as_str()) == Some("active")
                    })
                })
                .or_else(|| arr.first())
        })
        .and_then(|pop| pop.get("pop_id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| AppError::Internal("No active QRIS POP found".to_string()))?;

    let order_id = req.order_id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let result = client.generate_qris_midtrans(pop_id, req.amount, Some(order_id.clone())).await?;
    
    let transaction_id = result.get("transaction_id")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    
    let expiry_time = result.get("expiry_time")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    
    let _ = sqlx::query(
        "INSERT INTO pending_orders (order_id, user_id, transaction_id, amount, expires_at) 
         VALUES (?, ?, ?, ?, ?)"
    )
    .bind(&order_id)
    .bind(&user_id)
    .bind(transaction_id)
    .bind(req.amount as f64)
    .bind(expiry_time)
    .execute(&state.db)
    .await;

    Ok(Json(result))
}

pub async fn get_status(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Path(order_id): Path<String>,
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
    let merchant_id = config
        .get("merchant")
        .and_then(|m| m.get("id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| AppError::Internal("No merchant_id in config".to_string()))?;

    let pops = client.get_qris_pops(merchant_id).await?;
    // Prefer EDC POP (QRIS-capable) over GoFood/others
    let pop_id = pops
        .get("data")
        .and_then(|d| d.as_array())
        .and_then(|arr| {
            arr.iter()
                .find(|pop| {
                    // Active POP with QRIS capability (has aspi_qr_string or product_identifier=EDC)
                    let is_active = pop.get("status").and_then(|s| s.as_str()) == Some("active");
                    let gopay = pop.get("gopay");
                    let has_qris = gopay.and_then(|g| g.get("aspi_qr_string")).and_then(|q| q.as_str()).map(|q| !q.is_empty()).unwrap_or(false);
                    let is_edc = gopay.and_then(|g| g.get("product_identifier")).and_then(|p| p.as_str()) == Some("EDC");
                    is_active && (has_qris || is_edc)
                })
                .or_else(|| {
                    // Fallback: any active POP
                    arr.iter().find(|pop| {
                        pop.get("status").and_then(|s| s.as_str()) == Some("active")
                    })
                })
                .or_else(|| arr.first())
        })
        .and_then(|pop| pop.get("pop_id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| AppError::Internal("No active QRIS POP found".to_string()))?;

    let result = client.get_payment_status(&order_id, pop_id, None).await?;
    Ok(Json(result))
}

pub async fn list(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
    Query(params): Query<HashMap<String, String>>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let token_record = sqlx::query("SELECT gopay_phone FROM gopay_tokens WHERE user_id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let phone: String = sqlx::Row::get(&token_record, "gopay_phone");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        phone.clone(),
    );
    client.init_device().await?;
    client.load_tokens().await?;

    let config = client.get_user_config().await?;
    let merchant_id = config["merchant"]["id"]
        .as_str()
        .ok_or_else(|| AppError::Internal("No merchant ID in config".to_string()))?;

    let page: usize = params.get("page").and_then(|p| p.parse().ok()).unwrap_or(1);
    let limit: usize = params.get("limit").and_then(|l| l.parse().ok()).unwrap_or(20);
    let status_filter = params.get("status").map(|s| s.as_str());
    let offset = (page - 1) * limit;

    use chrono::{Utc, Duration, FixedOffset};
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now_wib = Utc::now().with_timezone(&wib);
    let thirty_days_ago_wib = (Utc::now() - Duration::days(30)).with_timezone(&wib);
    let from_date = format!("{}T00:00:00+07:00", thirty_days_ago_wib.format("%Y-%m-%d"));
    let to_date = format!("{}T23:59:59+07:00", now_wib.format("%Y-%m-%d"));

    let fetch_limit = 1000;
    let journals = client.search_journals(merchant_id, &from_date, &to_date, fetch_limit, 0).await?;

    let mut payments = Vec::new();
    if let Some(hits) = journals["hits"].as_array() {
        for hit in hits {
            if hit["category"].as_str() == Some("incoming") {
                if let Some(actions) = hit["action"].as_array() {
                    if let Some(last_action) = actions.last() {
                        let status = last_action["status"].as_str().unwrap_or("unknown");
                        if let Some(filter) = status_filter {
                            if status != filter { continue; }
                        }
                        let payment = serde_json::json!({
                            "transaction_id": hit["id"],
                            "order_id": hit["metadata"]["transaction"]["order_id"],
                            "amount": last_action["amount"],
                            "status": status,
                            "payment_type": hit["metadata"]["transaction"]["payment_type"],
                            "time": hit["time"],
                            "merchant_id": merchant_id,
                        });
                        payments.push(payment);
                    }
                }
            }
        }
    }

    let total = payments.len();
    let total_pages = (total + limit - 1) / limit;
    let paginated: Vec<_> = payments.into_iter().skip(offset).take(limit).collect();

    Ok(Json(serde_json::json!({
        "success": true,
        "data": paginated,
        "pagination": {
            "page": page, "limit": limit, "total": total, "total_pages": total_pages,
        }
    })))
}

pub async fn cancel(
    State(state): State<AppState>,
    Path(order_id): Path<String>,
    Extension(user_id): Extension<String>,
) -> Result<Json<serde_json::Value>> {
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let email: String = sqlx::Row::get(&user, "email");

    let token_record = sqlx::query("SELECT gopay_phone FROM gopay_tokens WHERE user_id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;
    let phone: String = sqlx::Row::get(&token_record, "gopay_phone");

    let mut client = GopayClient::new(
        state.http_clients.clone(),
        state.db.clone(),
        state.redis.clone(),
        user_id.clone(),
        email.clone(),
        phone.clone(),
    );
    client.init_device().await?;
    client.load_tokens().await?;

    let config = client.get_user_config().await?;
    let merchant_id = config["merchant"]["id"]
        .as_str()
        .ok_or_else(|| AppError::Internal("No merchant ID in config".to_string()))?;

    let pops_result = client.get_qris_pops(merchant_id).await?;
    // Prefer EDC POP (QRIS-capable) over GoFood/others
    let pop_id = pops_result["data"]
        .as_array()
        .and_then(|arr| {
            arr.iter()
                .find(|pop| {
                    // Active POP with QRIS capability (has aspi_qr_string or product_identifier=EDC)
                    let is_active = pop.get("status").and_then(|s| s.as_str()) == Some("active");
                    let gopay = pop.get("gopay");
                    let has_qris = gopay.and_then(|g| g.get("aspi_qr_string")).and_then(|q| q.as_str()).map(|q| !q.is_empty()).unwrap_or(false);
                    let is_edc = gopay.and_then(|g| g.get("product_identifier")).and_then(|p| p.as_str()) == Some("EDC");
                    is_active && (has_qris || is_edc)
                })
                .or_else(|| {
                    // Fallback: any active POP
                    arr.iter().find(|pop| {
                        pop.get("status").and_then(|s| s.as_str()) == Some("active")
                    })
                })
                .or_else(|| arr.first())
        })
        .and_then(|pop| pop.get("pop_id"))
        .and_then(|id| id.as_str())
        .ok_or_else(|| AppError::Internal("No active QRIS POP found".to_string()))?;

    let result = client.cancel_payment(&order_id, pop_id).await?;
    Ok(Json(result))
}