use axum::{
    routing::{get, post, patch, delete},
    Router,
};
use axum::middleware as axum_middleware;
use std::net::SocketAddr;
use tower_http::{
    cors::CorsLayer,
    trace::TraceLayer,
};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

mod api;
mod client;
mod config;
mod crypto;
mod db;
mod device;
mod error;
mod gopay;
mod http;
mod middleware;
mod notifier;
mod polling;
mod fast_polling;
mod redis;
mod utils;

#[tokio::main]
async fn main() {
    // Initialize tracing
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "gopaym_api=debug,tower_http=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    tracing::info!("Starting GopayM API server...");

    // Load config
    let config = config::Config::from_env().expect("Failed to load config");

    // Initialize database pool
    let db_pool = db::create_pool(&config.database_url)
        .await
        .expect("Failed to create database pool");

    // Run migrations (DISABLED - tables already exist)
    // sqlx::migrate!("./migrations")
    //     .run(&db_pool)
    //     .await
    //     .expect("Failed to run migrations");

    // Initialize Redis client
    let redis_client = redis::create_client(&config.redis_url)
        .await
        .expect("Failed to create Redis client");

    // Initialize single global HTTP client (test: share cookies globally)
    let global_http_client = std::sync::Arc::new(http::client::HttpClient::new());

    // Build application state
    let app_state = api::AppState {
        db: db_pool.clone(),
        redis: redis_client,
        config: config.clone(),
        http_clients: global_http_client,
        user_clients: std::sync::Arc::new(tokio::sync::RwLock::new(std::collections::HashMap::new())),
    };

    // Initialize webhook_triggers table
    polling::init_webhook_triggers_table(&db_pool)
        .await
        .expect("Failed to create webhook_triggers table");

    // Start background polling task
    tracing::info!("Starting background polling task...");
    polling::start_polling_task(app_state.clone());
    
    // Start fast polling task (real-time webhook)
    tracing::info!("Starting fast polling task (5s interval)...");
    fast_polling::start_fast_polling(app_state.clone());

    // Build protected routes (require API key)
    let protected_routes = Router::new()
        // Auth routes (8-step flow)
        .route("/api/auth/login-methods", post(api::auth::login_methods))
        .route("/api/auth/otp-initiate", post(api::auth::otp_initiate))
        .route("/api/auth/otp-verify", post(api::auth::otp_verify))
        .route("/api/auth/account-list", post(api::auth::get_account_list))
        .route("/api/auth/exchange-1fa", post(api::auth::exchange_1fa_to_2fa))
        .route("/api/auth/initiate-2fa-otp", post(api::auth::initiate_2fa_otp))
        .route("/api/auth/verify-2fa-otp", post(api::auth::verify_2fa_otp))
        .route("/api/auth/exchange-2fa", post(api::auth::exchange_2fa_to_full_access))
        // Payment routes
        .route("/api/payment/generate-qris", post(api::payment::generate_qris))
        .route("/api/payment/status/:order_id", get(api::payment::get_status))
        .route("/api/payment/list", get(api::payment::list))
        .route("/api/payment/cancel/:order_id", post(api::payment::cancel))
        // Analytics routes
        .route("/api/analytics/today", get(api::analytics::get_today))
        .route("/api/analytics/total", get(api::analytics::get_total))
        .route("/api/analytics/monthly", get(api::analytics::get_monthly))
        // Webhook routes
        .route("/api/webhook/register", post(api::webhook::register))
        .route("/api/webhook/list", get(api::webhook::list))
        .route("/api/webhook/test-trigger", post(api::webhook_test::manual_trigger_webhook))
        .route("/api/webhook/:id", delete(api::webhook::delete))
        .route("/api/webhook/payment", post(api::webhook::payment_notification))
        // Wallet routes
        .route("/api/wallet/balance", get(api::wallet::get_balance))
        .route("/api/wallet/history", get(api::wallet::get_history))
        .route("/api/wallet/test-config", get(api::wallet::test_get_config))
        // Merchant routes
        .route("/api/merchant/user-config", get(api::merchant::get_user_config))
        .route("/api/merchant/qris-pops", get(api::merchant::get_qris_pops))
        .route("/api/profile", get(api::merchant::get_profile))
        .route("/api/balance/home", get(api::merchant::get_balance_home))
        .route("/api/balance/multi-wallet", get(api::merchant::get_balance_multi_wallet))
        .route("/api/wallets/balance", get(api::merchant::get_wallets_balance_v2))
        // User Management routes (Admin only)
        .route("/api/users", get(api::users::list_users))
        .route("/api/users", post(api::users::add_user))
        .route("/api/users/search", post(api::users::search_users))
        .route("/api/users/:user_id", get(api::users::get_user))
        .route("/api/users/:user_id", patch(api::users::update_user))
        .route("/api/users/:user_id", delete(api::users::delete_user))
        .route("/api/users/:user_id/permissions", patch(api::users::update_permissions))
        // Self-delete account
        .route("/api/account", delete(api::users::delete_my_account))
        // Transaction routes (Kasir & Admin)
        .route("/api/transactions/search", post(api::transactions::search_transactions))
        .route("/api/transactions/analytics", get(api::transactions::get_analytics))
        .route("/api/wallet/summary", get(api::transactions::get_wallet_summary))
        .route("/api/payments/aggregated", post(api::transactions::get_aggregated_report))
        // Apply middleware to all protected routes
        .layer(axum_middleware::from_fn_with_state(app_state.clone(), middleware::auth::validate_api_key));
    
    // Build public routes (no auth required)
    let public_routes = Router::new()
        .route("/health", get(health_check))
        .route("/api/auth/activate", post(api::auth::activate));
    
    // Combine routes
    let app = public_routes
        .merge(protected_routes)
        .with_state(app_state)
        
        // Add middleware
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http());

    // Start server
    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    tracing::info!("Listening on {}", addr);

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind to address");

    axum::serve(listener, app)
        .await
        .expect("Failed to start server");
}

async fn health_check() -> &'static str {
    "OK"
}
