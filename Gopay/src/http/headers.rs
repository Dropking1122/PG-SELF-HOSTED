// HTTP headers builder
use crate::crypto::{xe1, xe2, xe3};
use crate::db::models::DeviceInfo;
use std::collections::HashMap;

/// Build complete request headers with crypto signatures
///
/// # Arguments
/// * `device` - Device info (dynamic per user)
/// * `body` - JSON request body (for X-E1, X-E3)
/// * `auth_token` - Optional Bearer token
/// * `service_area` - Gojek service area code
/// * `include_empty_auth` - Force include empty Authorization header
///
/// # Returns
/// Complete headers HashMap
pub fn build_headers(
    device: &DeviceInfo,
    body: &str,
    auth_token: Option<&str>,
    service_area: &str,
    include_empty_auth: bool,
) -> HashMap<String, String> {
    let mut headers = HashMap::new();

    // Static base headers (captured from app)
    headers.insert("Transaction-ID".to_string(), device.transaction_id.clone());
    headers.insert("X-AppId".to_string(), "com.gojek.resto".to_string());
    headers.insert("X-User-Type".to_string(), "merchant".to_string());
    headers.insert("X-Client-Id".to_string(), "go-biz-mobile".to_string());
    headers.insert(
        "X-Client-Secret".to_string(),
        "sPC0qVk7gi76JUoGVfOfcgd7FfuaBv".to_string(),
    );
    headers.insert("X-AuthSDK-Version".to_string(), "3.90.0".to_string());
    headers.insert("X-CVSDK-Version".to_string(), "3.62.0".to_string());
    headers.insert("X-AppVersion".to_string(), "5.26.0".to_string());
    headers.insert("X-IMEI".to_string(), "NA".to_string());
    headers.insert("X-Platform".to_string(), "Android".to_string());
    headers.insert("X-User-Locale".to_string(), "id-ID".to_string());
    headers.insert("Accept-Language".to_string(), "id".to_string());
    headers.insert("Accept".to_string(), "application/json".to_string());
    headers.insert("X-PushTokenType".to_string(), "FCM".to_string());
    headers.insert("Gojek-Country-Code".to_string(), "ID".to_string());
    headers.insert("Gojek-Timezone".to_string(), "Asia/Jakarta".to_string());
    headers.insert("authentication-type".to_string(), "go-id".to_string());
    headers.insert("AdjTs".to_string(), "ts:A".to_string());
    headers.insert(
        "Content-Type".to_string(),
        "application/json; charset=UTF-8".to_string(),
    );
    headers.insert("User-Agent".to_string(), "okhttp/4.12.0".to_string());

    // Dynamic device headers (from device_info table)
    headers.insert("X-UniqueId".to_string(), device.device_id.clone());
    headers.insert("X-DeviceOS".to_string(), device.device_os.clone());
    headers.insert("X-PhoneMake".to_string(), device.phone_make.clone());
    headers.insert("X-PhoneModel".to_string(), device.phone_model.clone());
    headers.insert("X-M1".to_string(), device.device_fingerprint.clone());
    if let Some(ref fcm_token) = device.fcm_token {
        headers.insert("X-DeviceToken".to_string(), fcm_token.clone());
    }

    // Dynamic service area
    headers.insert("Gojek-Service-Area".to_string(), service_area.to_string());

    // Crypto headers (X-E1, X-E2, X-E3)
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis() as i64;

    let x_e1 = xe1::generate_x_e1(body, timestamp);
    let x_e2 = xe2::generate_x_e2();
    let x_e3 = xe3::generate_x_e3(body);

    headers.insert("X-E1".to_string(), x_e1);
    headers.insert("X-E2".to_string(), x_e2);
    headers.insert("X-E3".to_string(), x_e3);

    // Authorization header (optional or empty)
    if let Some(token) = auth_token {
        headers.insert("Authorization".to_string(), format!("Bearer {}", token));
    } else if include_empty_auth {
        headers.insert("Authorization".to_string(), "".to_string());
    }

    headers
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn test_build_headers_without_auth() {
        let device = DeviceInfo {
            id: "test-id".to_string(),
            user_id: "user-123".to_string(),
            device_id: "6038827c0626ef18".to_string(),
            device_os: "Android,13".to_string(),
            phone_make: "POCO".to_string(),
            phone_model: "M2012K11AG".to_string(),
            device_fingerprint: "2:UNKNOWN,3:123-456,4:108845".to_string(),
            fcm_token: Some("test-fcm-token".to_string()),
            transaction_id: Some("test-txn-id".to_string()),
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let body = r#"{"test":"data"}"#;
        let headers = build_headers(&device, body, None, "v43ju4qzn0fr2l95docgk", false);

        // Check static headers
        assert_eq!(headers.get("X-AppId").unwrap(), "com.gojek.resto");
        assert_eq!(headers.get("X-Client-Id").unwrap(), "go-biz-mobile");

        // Check dynamic device headers
        assert_eq!(headers.get("X-UniqueId").unwrap(), "6038827c0626ef18");
        assert_eq!(headers.get("X-PhoneMake").unwrap(), "POCO");

        // Check crypto headers
        assert!(headers.contains_key("X-E1"));
        assert!(headers.contains_key("X-E2"));
        assert!(headers.contains_key("X-E3"));

        // Check no auth header
        assert!(!headers.contains_key("Authorization"));
    }

    #[test]
    fn test_build_headers_with_auth() {
        let device = DeviceInfo {
            id: "test-id".to_string(),
            user_id: "user-123".to_string(),
            device_id: "test-device".to_string(),
            device_os: "Android,13".to_string(),
            phone_make: "Samsung".to_string(),
            phone_model: "Galaxy S21".to_string(),
            device_fingerprint: "test-fingerprint".to_string(),
            fcm_token: None,
            transaction_id: Some("test-txn-id".to_string()),
            created_at: Utc::now(),
            updated_at: Utc::now(),
        };

        let body = r#"{"test":"data"}"#;
        let headers = build_headers(&device, body, Some("test-token-123"), "test-area", false);

        // Check auth header
        assert_eq!(
            headers.get("Authorization").unwrap(),
            "Bearer test-token-123"
        );
    }
}
