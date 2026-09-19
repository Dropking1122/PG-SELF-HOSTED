use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: String,
    pub email: String,
    pub api_key_hash: Option<String>,
    pub telegram_username: Option<String>,
    pub telegram_user_id: Option<String>,
    pub telegram_chat_id: Option<String>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct DeviceInfo {
    pub id: String,
    pub user_id: String,
    pub device_id: String,
    pub device_os: String,
    pub phone_make: String,
    pub phone_model: String,
    pub device_fingerprint: String,
    pub fcm_token: Option<String>,
    pub transaction_id: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct GopayToken {
    pub id: String,
    pub user_id: String,
    pub gopay_email: String,
    pub gopay_phone: String,
    pub gopay_account_id: String,
    pub merchant_id: Option<String>,  // ← ADD MERCHANT_ID!
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub cookies: Option<String>,  // ← ADD COOKIES!
    pub expires_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Transaction {
    pub id: String,
    pub user_id: String,
    pub order_id: String,
    pub amount: i64,
    pub status: String,
    pub qr_string: Option<String>,
    pub qr_image_url: Option<String>,
    pub created_at: DateTime<Utc>,
    pub paid_at: Option<DateTime<Utc>>,
    pub expired_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct AuthSession {
    pub id: String,
    pub session_id: String,
    pub gopay_email: String,
    pub gopay_phone: String,
    pub status: String,
    pub verification_id: Option<String>,
    pub otp_token: Option<String>,
    pub fa1_token: Option<String>,
    pub fa2_token: Option<String>,
    pub account_id: Option<String>,
    pub verification_token: Option<String>,
    pub created_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}
