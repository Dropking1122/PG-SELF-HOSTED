use sqlx::MySqlPool;
use crate::db::models::*;
use crate::error::Result;
use super::encryption;

// User queries
pub async fn create_user(pool: &MySqlPool, email: &str, api_key: &str) -> Result<User> {
    // Hash API key before storing
    let api_key_hash = encryption::hash_api_key(api_key)
        .map_err(|e| crate::error::AppError::Internal(format!("Failed to hash API key: {}", e)))?;

    // Insert user
    sqlx::query(
        r#"INSERT INTO users (email, api_key_hash) VALUES (?, ?)"#,
    )
    .bind(email)
    .bind(&api_key_hash)
    .execute(pool)
    .await?;

    // Fetch the created user
    let user = sqlx::query_as::<_, User>(
        r#"SELECT id, email, api_key_hash, telegram_username, telegram_user_id, telegram_chat_id, created_at, updated_at 
           FROM users WHERE email = ?"#,
    )
    .bind(email)
    .fetch_one(pool)
    .await?;

    Ok(user)
}

// Device info queries
pub async fn get_device_info(pool: &MySqlPool, user_id: &str) -> Result<Option<DeviceInfo>> {
    let device = sqlx::query_as::<_, DeviceInfo>(
        r#"
        SELECT * FROM device_info WHERE user_id = ?
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;

    Ok(device)
}

pub async fn create_device_info(pool: &MySqlPool, device: &DeviceInfo) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO device_info (
            user_id, device_id, device_os, phone_make, 
            phone_model, device_fingerprint, fcm_token
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&device.user_id)
    .bind(&device.device_id)
    .bind(&device.device_os)
    .bind(&device.phone_make)
    .bind(&device.phone_model)
    .bind(&device.device_fingerprint)
    .bind(&device.fcm_token)
    .execute(pool)
    .await?;

    Ok(())
}

// GoPay token queries
pub async fn get_gopay_token(pool: &MySqlPool, user_id: &str) -> Result<Option<GopayToken>> {
    let token_opt = sqlx::query_as::<_, GopayToken>(
        r#"
        SELECT * FROM gopay_tokens WHERE user_id = ?
        "#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;

    // Decrypt tokens after loading
    if let Some(mut token) = token_opt {
        token.access_token = encryption::decrypt(&token.access_token)
            .map_err(|e| crate::error::AppError::Internal(format!("Failed to decrypt access token: {}", e)))?;
        
        if let Some(ref refresh) = token.refresh_token {
            token.refresh_token = Some(encryption::decrypt(refresh)
                .map_err(|e| crate::error::AppError::Internal(format!("Failed to decrypt refresh token: {}", e)))?);
        }
        
        Ok(Some(token))
    } else {
        Ok(None)
    }
}

pub async fn upsert_gopay_token(pool: &MySqlPool, token: &GopayToken) -> Result<()> {
    // Encrypt tokens before saving
    let encrypted_access = encryption::encrypt(&token.access_token)
        .map_err(|e| crate::error::AppError::Internal(format!("Failed to encrypt access token: {}", e)))?;
    
    let encrypted_refresh = if let Some(ref refresh) = token.refresh_token {
        Some(encryption::encrypt(refresh)
            .map_err(|e| crate::error::AppError::Internal(format!("Failed to encrypt refresh token: {}", e)))?)
    } else {
        None
    };

    sqlx::query(
        r#"
        INSERT INTO gopay_tokens (
            user_id, gopay_email, gopay_phone, gopay_account_id,
            access_token, refresh_token, cookies, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            access_token = VALUES(access_token),
            refresh_token = VALUES(refresh_token),
            cookies = VALUES(cookies),
            expires_at = VALUES(expires_at),
            updated_at = CURRENT_TIMESTAMP
        "#,
    )
    .bind(&token.user_id)
    .bind(&token.gopay_email)
    .bind(&token.gopay_phone)
    .bind(&token.gopay_account_id)
    .bind(&encrypted_access)
    .bind(&encrypted_refresh)
    .bind(&token.cookies)
    .bind(&token.expires_at)
    .execute(pool)
    .await?;

    Ok(())
}

// Transaction queries
pub async fn create_transaction(pool: &MySqlPool, tx: &Transaction) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO transactions (
            user_id, order_id, amount, status, qr_string, qr_image_url, expired_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&tx.user_id)
    .bind(&tx.order_id)
    .bind(tx.amount)
    .bind(&tx.status)
    .bind(&tx.qr_string)
    .bind(&tx.qr_image_url)
    .bind(&tx.expired_at)
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn get_transaction_by_order_id(
    pool: &MySqlPool,
    order_id: &str,
) -> Result<Option<Transaction>> {
    let tx = sqlx::query_as::<_, Transaction>(
        r#"
        SELECT * FROM transactions WHERE order_id = ?
        "#,
    )
    .bind(order_id)
    .fetch_optional(pool)
    .await?;

    Ok(tx)
}

/// Get decrypted API key for webhook signatures (background tasks)
pub async fn get_api_key_plaintext(pool: &MySqlPool, user_id: &str) -> Result<Option<String>> {
    let encrypted: Option<String> = sqlx::query_scalar(
        "SELECT encrypted_api_key FROM api_keys WHERE user_id = ? AND is_active = 1"
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;
    
    if let Some(encrypted) = encrypted {
        if !encrypted.is_empty() {
            let plain = encryption::decrypt(&encrypted)
                .map_err(|e| crate::error::AppError::Internal(format!("Failed to decrypt API key: {}", e)))?;
            return Ok(Some(plain));
        }
    }
    Ok(None)
}
pub async fn create_auth_session(pool: &MySqlPool, session: &AuthSession) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO auth_sessions (
            session_id, gopay_email, gopay_phone, status, expires_at
        ) VALUES (?, ?, ?, ?, ?)
        "#,
    )
    .bind(&session.session_id)
    .bind(&session.gopay_email)
    .bind(&session.gopay_phone)
    .bind(&session.status)
    .bind(&session.expires_at)
    .execute(pool)
    .await?;

    Ok(())
}

pub async fn get_auth_session(
    pool: &MySqlPool,
    session_id: &str,
) -> Result<Option<AuthSession>> {
    let session = sqlx::query_as::<_, AuthSession>(
        r#"
        SELECT * FROM auth_sessions WHERE session_id = ?
        "#,
    )
    .bind(session_id)
    .fetch_optional(pool)
    .await?;

    Ok(session)
}

pub async fn update_auth_session(pool: &MySqlPool, session: &AuthSession) -> Result<()> {
    sqlx::query(
        r#"
        UPDATE auth_sessions
        SET status = ?, verification_id = ?, otp_token = ?,
            fa1_token = ?, fa2_token = ?, account_id = ?,
            verification_token = ?
        WHERE session_id = ?
        "#,
    )
    .bind(&session.status)
    .bind(&session.verification_id)
    .bind(&session.otp_token)
    .bind(&session.fa1_token)
    .bind(&session.fa2_token)
    .bind(&session.account_id)
    .bind(&session.verification_token)
    .bind(&session.session_id)
    .execute(pool)
    .await?;

    Ok(())
}

/// Delete all user data (self-delete)
pub async fn delete_user_data(pool: &MySqlPool, user_id: &str) -> Result<u64> {
    let mut total = 0u64;
    
    let r = sqlx::query("DELETE FROM webhooks WHERE user_id = ?")
        .bind(user_id).execute(pool).await?;
    total += r.rows_affected();
    
    let r = sqlx::query("DELETE FROM api_keys WHERE user_id = ?")
        .bind(user_id).execute(pool).await?;
    total += r.rows_affected();
    
    let r = sqlx::query("DELETE FROM sessions WHERE user_id = ?")
        .bind(user_id).execute(pool).await?;
    total += r.rows_affected();
    
    let r = sqlx::query("DELETE FROM gopay_tokens WHERE user_id = ?")
        .bind(user_id).execute(pool).await?;
    total += r.rows_affected();
    
    let r = sqlx::query("DELETE FROM device_info WHERE user_id = ?")
        .bind(user_id).execute(pool).await?;
    total += r.rows_affected();
    
    let r = sqlx::query("DELETE FROM users WHERE id = ?")
        .bind(user_id).execute(pool).await?;
    total += r.rows_affected();
    
    Ok(total)
}
