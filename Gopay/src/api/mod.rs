// API routes and handlers
use sqlx::MySqlPool;
use redis::aio::ConnectionManager;
use std::sync::Arc;
use std::collections::HashMap;
use tokio::sync::RwLock;
use crate::config::Config;
use crate::http::client::HttpClient;

pub mod auth;
pub mod wallet;
pub mod merchant;
pub mod payment;
pub mod analytics;
pub mod webhook;
pub mod webhook_test;
pub mod users;
pub mod transactions;

#[derive(Clone)]
pub struct AppState {
    pub db: MySqlPool,
    pub redis: ConnectionManager,
    pub config: Config,
    pub http_clients: Arc<HttpClient>,
    /// Per-user HTTP clients for login flow (cookie continuity)
    pub user_clients: Arc<RwLock<HashMap<String, Arc<HttpClient>>>>,
}