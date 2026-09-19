// HTTP client wrapper
use reqwest::{Client, Response};
use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::Duration;

use crate::db::models::DeviceInfo;
use crate::error::{AppError, Result};

#[derive(Clone)]
pub struct HttpClient {
    client: Arc<Client>,
    cookies: Arc<RwLock<String>>, // Manual cookie storage
}

impl HttpClient {
    /// Create new HTTP client with manual cookie management
    pub fn inner(&self) -> std::sync::Arc<reqwest::Client> { self.client.clone() }

    pub fn new() -> Self {
        let client = Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .expect("Failed to build HTTP client");

        Self { 
            client: Arc::new(client),
            cookies: Arc::new(RwLock::new(String::new())),
        }
    }
    
    /// Get cookies as string (for persistence)
    /// Note: reqwest 0.12 doesn't expose cookie jar directly, 
    /// so we'll need to track cookies manually via headers
    /// Get cookies as string (for persistence)
    pub fn get_cookies(&self) -> String {
        self.cookies.read().unwrap().clone()
    }
    
    /// Set cookies from string (for restoration) — uses &self via internal RwLock
    pub fn set_cookies(&self, cookies: &str) {
        *self.cookies.write().unwrap() = cookies.to_string();
    }

    /// POST request with JSON body
    pub async fn post_json(
        &self,
        url: &str,
        body: &serde_json::Value,
        device: &DeviceInfo,
        access_token: Option<&str>,
        include_empty_auth: bool,
    ) -> Result<Value> {
        let body_str = serde_json::to_string(body)
            .map_err(|e| AppError::Internal(format!("Failed to serialize body: {}", e)))?;

        let headers = crate::http::headers::build_headers(
            device,
            &body_str,
            access_token,
            "v43ju4qzn0fr2l95docgk",
            include_empty_auth,
        );

        let mut request = self.client.post(url);

        for (key, value) in headers {
            request = request.header(key, value);
        }

        // Inject cookies from storage
        {
            let cookies = self.cookies.read().unwrap();
            if !cookies.is_empty() {
                request = request.header("Cookie", cookies.as_str());
            }
        }

        let response = request
            .body(body_str)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("HTTP request failed: {}", e)))?;

        // Extract and store cookies from response
        let set_cookie_count = response.headers().get_all("set-cookie").iter().count();
        tracing::info!("Response has {} set-cookie headers", set_cookie_count);
        
        if let Some(set_cookie_headers) = response.headers().get_all("set-cookie").iter().next() {
            if let Ok(cookie_str) = set_cookie_headers.to_str() {
                tracing::info!("Storing cookie: {}", &cookie_str[..cookie_str.len().min(100)]);
                let mut cookies = self.cookies.write().unwrap();
                // Simple cookie storage: just concatenate all Set-Cookie values
                if cookies.is_empty() {
                    *cookies = cookie_str.to_string();
                } else {
                    cookies.push_str("; ");
                    cookies.push_str(cookie_str);
                }
            }
        }

        let response_text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("Failed to read response: {}", e)))?;

        let json: Value = serde_json::from_str(&response_text)
            .map_err(|e| AppError::Internal(format!("Failed to parse JSON: {}", e)))?;

        Ok(json)
    }

    /// POST request with JSON body and custom headers
    pub async fn post_json_with_headers(
        &self,
        url: &str,
        body: &serde_json::Value,
        device: &DeviceInfo,
        access_token: Option<&str>,
        extra_headers: HashMap<String, String>,
    ) -> Result<Value> {
        let body_str = serde_json::to_string(body)
            .map_err(|e| AppError::Internal(format!("Failed to serialize body: {}", e)))?;

        let mut headers = crate::http::headers::build_headers(
            device,
            &body_str,
            access_token,
            "v43ju4qzn0fr2l95docgk",
            false,
        );

        // Merge extra headers (overwrites if duplicate)
        for (key, value) in extra_headers {
            headers.insert(key, value);
        }

        let mut request = self.client.post(url);

        for (key, value) in headers {
            request = request.header(key, value);
        }

        let response = request
            .body(body_str)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("HTTP request failed: {}", e)))?;

        let response_text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("Failed to read response: {}", e)))?;

        let json: Value = serde_json::from_str(&response_text)
            .map_err(|e| AppError::Internal(format!("Failed to parse JSON: {}", e)))?;

        Ok(json)
    }

    /// GET request with query params
    pub async fn get_json(
        &self,
        url: &str,
        params: &HashMap<String, String>,
        device: &DeviceInfo,
        access_token: Option<&str>,
    ) -> Result<Value> {
        let headers = crate::http::headers::build_headers(
            device,
            "",
            access_token,
            "v43ju4qzn0fr2l95docgk",
            false,
        );

        let mut request = self.client.get(url);

        for (key, value) in headers {
            request = request.header(key, value);
        }

        for (key, value) in params {
            request = request.query(&[(key, value)]);
        }

        let response = request
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("HTTP request failed: {}", e)))?;

        let response_text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("Failed to read response: {}", e)))?;

        let json: Value = serde_json::from_str(&response_text)
            .map_err(|e| AppError::Internal(format!("Failed to parse JSON: {}", e)))?;

        Ok(json)
    }

    pub async fn get_json_with_headers(
        &self,
        url: &str,
        device: &DeviceInfo,
        access_token: Option<&str>,
        extra_headers: HashMap<String, String>,
    ) -> Result<Value> {
        let mut headers = crate::http::headers::build_headers(
            device,
            "",
            access_token,
            "v43ju4qzn0fr2l95docgk",
            false,
        );

        // Merge extra headers
        for (key, value) in extra_headers {
            headers.insert(key, value);
        }

        let mut request = self.client.get(url);

        for (key, value) in headers {
            request = request.header(key, value);
        }

        let response = request
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("HTTP request failed: {}", e)))?;

        let response_text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("Failed to read response: {}", e)))?;

        let json: Value = serde_json::from_str(&response_text)
            .map_err(|e| AppError::Internal(format!("Failed to parse JSON: {}", e)))?;

        Ok(json)
    }

    /// PATCH request with JSON body
    pub async fn patch_json(
        &self,
        url: &str,
        body: &Value,
        device: &DeviceInfo,
        access_token: Option<&str>,
    ) -> Result<Value> {
        let body_str = serde_json::to_string(body)
            .map_err(|e| AppError::Internal(format!("Failed to serialize body: {}", e)))?;

        let headers = crate::http::headers::build_headers(
            device,
            &body_str,
            access_token,
            "v43ju4qzn0fr2l95docgk",
            false,
        );

        let mut request = self.client.patch(url);

        for (key, value) in headers {
            request = request.header(key, value);
        }

        // Inject cookies from storage
        {
            let cookies = self.cookies.read().unwrap();
            if !cookies.is_empty() {
                request = request.header("Cookie", cookies.as_str());
            }
        }

        let response = request
            .body(body_str)
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("HTTP request failed: {}", e)))?;

        let response_text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("Failed to read response: {}", e)))?;

        let json: Value = serde_json::from_str(&response_text)
            .map_err(|e| AppError::Internal(format!("Failed to parse JSON: {}", e)))?;

        Ok(json)
    }

    /// DELETE request
    pub async fn delete_json(
        &self,
        url: &str,
        device: &DeviceInfo,
        access_token: Option<&str>,
    ) -> Result<Value> {
        let headers = crate::http::headers::build_headers(
            device,
            "",
            access_token,
            "v43ju4qzn0fr2l95docgk",
            false,
        );

        let mut request = self.client.delete(url);

        for (key, value) in headers {
            request = request.header(key, value);
        }

        // Inject cookies from storage
        {
            let cookies = self.cookies.read().unwrap();
            if !cookies.is_empty() {
                request = request.header("Cookie", cookies.as_str());
            }
        }

        let response = request
            .send()
            .await
            .map_err(|e| AppError::Internal(format!("HTTP request failed: {}", e)))?;

        let response_text = response
            .text()
            .await
            .map_err(|e| AppError::Internal(format!("Failed to read response: {}", e)))?;

        let json: Value = serde_json::from_str(&response_text)
            .map_err(|e| AppError::Internal(format!("Failed to parse JSON: {}", e)))?;

        Ok(json)
    }
}
