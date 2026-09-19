use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub database_url: String,
    pub redis_url: String,
    pub jwt_secret: String,
    pub api_key_prefix: String,
    pub gopay_auth_base_url: String,
    pub gopay_biz_base_url: String,
    pub midtrans_base_url: String,
    pub rate_limit_per_minute: u32,
    pub telegram_bot_token: String,
}

impl Config {
    pub fn from_env() -> Result<Self, config::ConfigError> {
        dotenvy::dotenv().ok();

        let config = config::Config::builder()
            .set_default("host", "0.0.0.0")?
            .set_default("port", 8080)?
            .set_default("api_key_prefix", "sk_live_")?
            .set_default("webhook_secret", "")?
            .set_default("rate_limit_per_minute", 100)?
            .set_default("telegram_bot_token", "")?
            .add_source(config::Environment::default())
            .build()?;

        config.try_deserialize()
    }
}
