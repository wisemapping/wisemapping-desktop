//! HTTP requests to the API, made here and not by the WebView: the API only takes the origins it is
//! configured with, and the one of the WebView (`tauri://localhost`) is not one of them.

use serde::{Deserialize, Serialize};
use std::{collections::HashMap, time::Duration};
use tauri::State;

/// Longer than the longest that the editor waits for a save.
const TIMEOUT: Duration = Duration::from_secs(120);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);

/// One client for all the requests, so that they share their connections.
pub struct Http(reqwest::Client);

impl Http {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            // The app looks at the redirects itself, as the web app does.
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(CONNECT_TIMEOUT)
            .timeout(TIMEOUT)
            .build()
            .expect("the HTTP client could not be built");
        Self(client)
    }
}

#[derive(Deserialize)]
pub struct ApiRequest {
    method: String,
    url: String,
    #[serde(default)]
    headers: HashMap<String, String>,
    #[serde(default)]
    body: Option<String>,
}

#[derive(Serialize)]
pub struct ApiResponse {
    status: u16,
    headers: HashMap<String, String>,
    body: String,
}

#[tauri::command]
pub async fn api_request(http: State<'_, Http>, req: ApiRequest) -> Result<ApiResponse, String> {
    send(&http.0, req).await
}

async fn send(client: &reqwest::Client, req: ApiRequest) -> Result<ApiResponse, String> {
    let method = reqwest::Method::from_bytes(req.method.as_bytes())
        .map_err(|e| format!("invalid method: {e}"))?;
    let mut builder = client.request(method, &req.url);
    for (name, value) in &req.headers {
        builder = builder.header(name, value);
    }
    if let Some(body) = req.body {
        builder = builder.body(body);
    }

    let response = builder.send().await.map_err(|e| format!("send: {e}"))?;
    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| Some((name.to_string(), value.to_str().ok()?.to_string())))
        .collect();
    let body = response
        .text()
        .await
        .map_err(|e| format!("read body: {e}"))?;
    Ok(ApiResponse {
        status,
        headers,
        body,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt},
        net::TcpListener,
    };

    #[tokio::test]
    async fn sends_what_it_is_given_and_no_origin() {
        let server = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = server.local_addr().unwrap();
        let received = tokio::spawn(async move {
            let (mut socket, _) = server.accept().await.unwrap();
            let mut buffer = vec![0; 4096];
            let read = socket.read(&mut buffer).await.unwrap();
            socket
                .write_all(b"HTTP/1.1 201 Created\r\nResourceId: abc\r\nContent-Length: 0\r\n\r\n")
                .await
                .unwrap();
            String::from_utf8_lossy(&buffer[..read]).to_lowercase()
        });

        let response = send(
            &Http::new().0,
            ApiRequest {
                method: "PUT".into(),
                url: format!("http://{address}/api/restful/maps/1/title"),
                headers: HashMap::from([("content-type".into(), "text/plain".into())]),
                body: Some("título".into()),
            },
        )
        .await
        .unwrap();

        assert_eq!(response.status, 201);
        assert_eq!(response.headers["resourceid"], "abc");
        let request = received.await.unwrap();
        assert!(request.starts_with("put /api/restful/maps/1/title"));
        assert!(request.contains("content-type: text/plain"));
        assert!(request.ends_with("título"));
        assert!(!request.contains("origin:"));
    }
}
