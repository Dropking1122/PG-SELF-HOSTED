// Analytics API handlers
use axum::{extract::State, http::HeaderMap, Json, Extension};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use chrono::{Utc, Duration, Datelike};
use std::collections::HashMap;
use crate::api::AppState;
use crate::client::GopayClient;
use crate::error::{Result, AppError};

#[derive(Debug, Serialize)]
pub struct TodayResponse {
    pub date: String,
    pub total_amount: f64,
    pub transaction_count: i64,
    pub last_updated: String,
}

#[derive(Debug, Serialize)]
pub struct TotalResponse {
    pub total_settlement: f64,
    pub transaction_count: i64,
    pub first_transaction: Option<String>,
    pub last_transaction: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct MonthlyDataPoint {
    pub date: String,
    pub amount: f64,
    pub count: i64,
}

#[derive(Debug, Serialize)]
pub struct MonthlyResponse {
    pub data: Vec<MonthlyDataPoint>,
    pub period: String,
}

/// Get today's earnings
pub async fn get_today(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<TodayResponse>> {
    // user_id already injected by middleware

    // Load user data
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;

    let email: String = sqlx::Row::get(&user, "email");

    // Load gopay_tokens
    let token_record = sqlx::query("SELECT gopay_phone FROM gopay_tokens WHERE user_id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;

    let phone: String = sqlx::Row::get(&token_record, "gopay_phone");

    // Create GopayClient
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

    // Get user config to extract merchant_id
    let config = client.get_user_config().await?;
    let merchant_id = config["merchant"]["id"]
        .as_str()
        .ok_or_else(|| AppError::Internal("No merchant ID in config".to_string()))?;

    // Get today's journals (WIB timezone = UTC+7)
    // Convert WIB to UTC for API query
    use chrono::FixedOffset;
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now_wib = Utc::now().with_timezone(&wib);
    
    // Start of today in WIB
    let today_start_wib = now_wib.date_naive().and_hms_opt(0, 0, 0).unwrap();
    let today_end_wib = now_wib.date_naive().and_hms_opt(23, 59, 59).unwrap();
    
    // Convert to UTC for API
    let from_date = format!("{}T00:00:00+07:00", today_start_wib.format("%Y-%m-%d"));
    let to_date = format!("{}T23:59:59+07:00", today_end_wib.format("%Y-%m-%d"));

    let journals = client.search_journals(merchant_id, &from_date, &to_date, 100, 0).await?;

    // Calculate total
    let mut total_amount = 0.0;
    let mut transaction_count = 0i64;

    if let Some(hits) = journals["hits"].as_array() {
        for hit in hits {
            // Only count incoming transactions
            if hit["category"].as_str() == Some("incoming") {
                // Get the latest action (last in array)
                if let Some(actions) = hit["action"].as_array() {
                    if let Some(last_action) = actions.last() {
                        // Count pending and successful transactions for today (real-time)
                        let status = last_action["status"].as_str();
                        if status == Some("settlement") 
                            || status == Some("success")
                            || status == Some("pending")
                            || status == Some("init") {
                            if let Some(amount) = last_action["amount"].as_f64() {
                                total_amount += amount / 100.0; // Convert sen to rupiah
                                transaction_count += 1;
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(Json(TodayResponse {
        date: now_wib.format("%Y-%m-%d").to_string(),
        total_amount,
        transaction_count,
        last_updated: Utc::now().to_rfc3339(),
    }))
}

/// Get total settlement (all time)
pub async fn get_total(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<TotalResponse>> {
    // user_id already injected by middleware

    // Load user data
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;

    let email: String = sqlx::Row::get(&user, "email");

    // Load gopay_tokens
    let token_record = sqlx::query("SELECT gopay_phone FROM gopay_tokens WHERE user_id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;

    let phone: String = sqlx::Row::get(&token_record, "gopay_phone");

    // Create GopayClient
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

    // Get user config to extract merchant_id
    let config = client.get_user_config().await?;
    let merchant_id = config["merchant"]["id"]
        .as_str()
        .ok_or_else(|| AppError::Internal("No merchant ID in config".to_string()))?;

    // Get all journals (last 365 days for all time approximation, WIB timezone)
    use chrono::FixedOffset;
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now_wib = Utc::now().with_timezone(&wib);
    let one_year_ago_wib = (Utc::now() - Duration::days(365)).with_timezone(&wib);

    let from_date = format!("{}T00:00:00+07:00", one_year_ago_wib.format("%Y-%m-%d"));
    let to_date = format!("{}T23:59:59+07:00", now_wib.format("%Y-%m-%d"));

    // Pagination loop to get all data
    let mut total_settlement = 0.0;
    let mut transaction_count = 0i64;
    let mut first_transaction: Option<String> = None;
    let mut last_transaction: Option<String> = None;
    let mut offset = 0;
    let page_size = 50; // GoPay API max
    
    loop {
        let journals = client.search_journals(merchant_id, &from_date, &to_date, page_size, offset).await?;
        
        let hits = journals["hits"].as_array();
        if hits.is_none() || hits.unwrap().is_empty() {
            break; // No more data
        }
        
        let hits = hits.unwrap();
        
        for hit in hits {
            // Only count incoming transactions
            if hit["category"].as_str() == Some("incoming") {
                // Get the latest action (last in array)
                if let Some(actions) = hit["action"].as_array() {
                    if let Some(last_action) = actions.last() {
                        // Count all non-cancelled transactions
                        let status = last_action["status"].as_str();
                        if status == Some("settlement") 
                            || status == Some("success")
                            || status == Some("pending")
                            || status == Some("init") {
                            if let Some(amount) = last_action["amount"].as_f64() {
                                total_settlement += amount / 100.0; // Convert sen to rupiah
                                transaction_count += 1;

                                if let Some(time) = hit["time"].as_str() {
                                    if first_transaction.is_none() {
                                        first_transaction = Some(time.to_string());
                                    }
                                    last_transaction = Some(time.to_string());
                                }
                            }
                        }
                    }
                }
            }
        }
        
        // Check if we got less than page_size (last page)
        if hits.len() < page_size as usize {
            break;
        }
        
        offset += page_size;
    }

    Ok(Json(TotalResponse {
        total_settlement,
        transaction_count,
        first_transaction,
        last_transaction,
    }))
}

/// Get monthly chart data
pub async fn get_monthly(
    State(state): State<AppState>,
    Extension(user_id): Extension<String>,
) -> Result<Json<MonthlyResponse>> {
    // user_id already injected by middleware

    // Load user data
    let user = sqlx::query("SELECT email FROM users WHERE id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;

    let email: String = sqlx::Row::get(&user, "email");

    // Load gopay_tokens
    let token_record = sqlx::query("SELECT gopay_phone FROM gopay_tokens WHERE user_id = ?")
        .bind(&user_id)
        .fetch_one(&state.db)
        .await?;

    let phone: String = sqlx::Row::get(&token_record, "gopay_phone");

    // Create GopayClient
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

    // Get user config to extract merchant_id
    let config = client.get_user_config().await?;
    let merchant_id = config["merchant"]["id"]
        .as_str()
        .ok_or_else(|| AppError::Internal("No merchant ID in config".to_string()))?;

    // Get last 30 days journals (WIB timezone)
    use chrono::FixedOffset;
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now_wib = Utc::now().with_timezone(&wib);
    let thirty_days_ago_wib = (Utc::now() - Duration::days(30)).with_timezone(&wib);

    let from_date = format!("{}T00:00:00+07:00", thirty_days_ago_wib.format("%Y-%m-%d"));
    let to_date = format!("{}T23:59:59+07:00", now_wib.format("%Y-%m-%d"));

    // Group by date with pagination
    let mut daily_data: HashMap<String, (f64, i64)> = HashMap::new();
    let mut offset = 0;
    let page_size = 50; // GoPay API max
    
    loop {
        let journals = client.search_journals(merchant_id, &from_date, &to_date, page_size, offset).await?;
        
        let hits = journals["hits"].as_array();
        if hits.is_none() || hits.unwrap().is_empty() {
            break; // No more data
        }
        
        let hits = hits.unwrap();
        
        for hit in hits {
            // Only count incoming transactions
            if hit["category"].as_str() == Some("incoming") {
                // Get the latest action (last in array)
                if let Some(actions) = hit["action"].as_array() {
                    if let Some(last_action) = actions.last() {
                        // Count all non-cancelled transactions
                        let status = last_action["status"].as_str();
                        if status == Some("settlement") 
                            || status == Some("success")
                            || status == Some("pending")
                            || status == Some("init") {
                            if let Some(amount) = last_action["amount"].as_f64() {
                                if let Some(time_str) = hit["time"].as_str() {
                                    // Extract date only (YYYY-MM-DD)
                                    let date = time_str.split('T').next().unwrap_or(time_str);
                                    let entry = daily_data.entry(date.to_string()).or_insert((0.0, 0));
                                    entry.0 += amount / 100.0; // Convert sen to rupiah
                                    entry.1 += 1;
                                }
                            }
                        }
                    }
                }
            }
        }
        
        // Check if we got less than page_size (last page)
        if hits.len() < page_size as usize {
            break;
        }
        
        offset += page_size;
    }

    // Convert to sorted vec
    let mut data_points: Vec<MonthlyDataPoint> = daily_data
        .into_iter()
        .map(|(date, (amount, count))| MonthlyDataPoint {
            date,
            amount,
            count,
        })
        .collect();

    data_points.sort_by(|a, b| a.date.cmp(&b.date));

    Ok(Json(MonthlyResponse {
        data: data_points,
        period: format!("{} to {}", thirty_days_ago_wib.format("%Y-%m-%d"), now_wib.format("%Y-%m-%d")),
    }))
}
