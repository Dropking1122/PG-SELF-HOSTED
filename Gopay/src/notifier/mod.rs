// Telegram bot notification module
// Sends formatted transaction alerts matching the native payment gateway style.

use reqwest::Client;
use chrono::FixedOffset;

pub async fn send_transaction_alert(
    bot_token: &str,
    chat_id: &str,
    wib_time: &str,
    amount: f64,
    transaction_id: &str,
    order_id: &str,
) {
    if bot_token.is_empty() || chat_id.is_empty() {
        return;
    }

    let amount_str = format_rupiah(amount);

    let text = format!(
        "*GopayM — Transaksi Diterima*\n\
         \n\
         >📅 {}\n\
         >💵 Jumlah: *Rp {}*\n\
         >\n\
         >🆔 Transaction ID: {}\n\
         >\n\
         >📦 Order ID: {}",
        escape_md(wib_time),
        escape_md(&amount_str),
        escape_md(transaction_id),
        escape_md(order_id),
    );

    let url = format!("https://api.telegram.org/bot{}/sendMessage", bot_token);

    let payload = serde_json::json!({
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "MarkdownV2",
        "disable_web_page_preview": true,
    });

    let client = Client::new();
    match client
        .post(&url)
        .json(&payload)
        .timeout(std::time::Duration::from_secs(10))
        .send()
        .await
    {
        Ok(resp) => {
            let status = resp.status();
            if status.is_success() {
                tracing::info!("[Telegram] Notif terkirim: Rp {} | {}", amount_str, &transaction_id[..16.min(transaction_id.len())]);
            } else {
                let body = resp.text().await.unwrap_or_default();
                tracing::warn!("[Telegram] Gagal kirim ({}): {}", status, body);
            }
        }
        Err(e) => {
            tracing::error!("[Telegram] Request error: {}", e);
        }
    }
}

fn format_rupiah(amount: f64) -> String {
    let n = amount as i64;
    let s = n.to_string();
    let len = s.len();
    let mut result = String::new();
    for (i, c) in s.chars().enumerate() {
        if i > 0 && (len - i) % 3 == 0 {
            result.push('.');
        }
        result.push(c);
    }
    result
}

fn escape_md(s: &str) -> String {
    let special = [
        '_', '*', '[', ']', '(', ')', '~', '`', '>', '#', '+', '-', '=', '|', '{', '}', '.', '!',
    ];
    let mut result = String::with_capacity(s.len());
    for c in s.chars() {
        if special.contains(&c) {
            result.push('\\');
        }
        result.push(c);
    }
    result
}

pub fn wib_now() -> String {
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let now = chrono::Utc::now().with_timezone(&wib);
    now.format("%Y-%m-%d %H:%M:%S WIB").to_string()
}