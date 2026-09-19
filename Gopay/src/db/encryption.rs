// Encryption utilities for sensitive data
use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose, Engine as _};
use std::env;

/// Get encryption key from environment variable
/// Falls back to a default key if not set (NOT RECOMMENDED FOR PRODUCTION)
fn get_encryption_key() -> [u8; 32] {
    if let Ok(key_hex) = env::var("ENCRYPTION_KEY") {
        if key_hex.len() == 64 {
            let mut key = [0u8; 32];
            if hex::decode_to_slice(&key_hex, &mut key).is_ok() {
                return key;
            }
        }
    }
    
    // Default key (INSECURE - only for development)
    tracing::warn!("Using default encryption key - set ENCRYPTION_KEY env var for production!");
    [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ]
}

/// Encrypt plaintext using AES-256-GCM
/// Returns base64-encoded "nonce:ciphertext"
pub fn encrypt(plaintext: &str) -> Result<String, String> {
    let key = get_encryption_key();
    let cipher = Aes256Gcm::new(&key.into());
    
    // Generate random nonce (12 bytes for GCM)
    let nonce_bytes = rand::random::<[u8; 12]>();
    let nonce = Nonce::from_slice(&nonce_bytes);

    // Encrypt
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| format!("Encryption failed: {}", e))?;
    
    // Combine nonce + ciphertext and encode as base64
    let mut combined = nonce.to_vec();
    combined.extend_from_slice(&ciphertext);
    
    Ok(general_purpose::STANDARD.encode(&combined))
}

/// Decrypt base64-encoded "nonce:ciphertext" using AES-256-GCM
pub fn decrypt(encrypted: &str) -> Result<String, String> {
    let key = get_encryption_key();
    let cipher = Aes256Gcm::new(&key.into());
    
    // Decode base64
    let combined = general_purpose::STANDARD
        .decode(encrypted)
        .map_err(|e| format!("Base64 decode failed: {}", e))?;
    
    if combined.len() < 12 {
        return Err("Invalid encrypted data".to_string());
    }
    
    // Split nonce (first 12 bytes) and ciphertext
    let (nonce_bytes, ciphertext) = combined.split_at(12);
    let nonce = Nonce::from_slice(nonce_bytes);
    
    // Decrypt
    let plaintext = cipher
        .decrypt(nonce, ciphertext)
        .map_err(|e| format!("Decryption failed: {}", e))?;
    
    String::from_utf8(plaintext).map_err(|e| format!("UTF-8 decode failed: {}", e))
}

/// Hash API key with bcrypt (irreversible)
pub fn hash_api_key(api_key: &str) -> Result<String, String> {
    bcrypt::hash(api_key, bcrypt::DEFAULT_COST)
        .map_err(|e| format!("Bcrypt hash failed: {}", e))
}

/// Verify API key against hash
pub fn verify_api_key(api_key: &str, hash: &str) -> Result<bool, String> {
    bcrypt::verify(api_key, hash)
        .map_err(|e| format!("Bcrypt verify failed: {}", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encrypt_decrypt() {
        let plaintext = "sensitive_token_12345";
        let encrypted = encrypt(plaintext).unwrap();
        let decrypted = decrypt(&encrypted).unwrap();
        assert_eq!(plaintext, decrypted);
    }
}
