//! The WebSocket of the API (the room of a map that several people edit), opened here and not by
//! the WebView, for the same reason as the requests of `http.rs`.

use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};
use tauri::{ipc::Channel, Manager, Runtime, State, Webview};
use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};
use tokio_tungstenite::{
    connect_async,
    tungstenite::{
        client::IntoClientRequest,
        http::HeaderValue,
        protocol::{frame::coding::CloseCode, CloseFrame},
        Message,
    },
};

/// What a browser reports of a connection that is lost.
const ABNORMAL_CLOSE: u16 = 1006;
const NO_STATUS: u16 = 1005;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", tag = "type")]
pub enum SocketEvent {
    Open { id: u32, protocol: String },
    Message { data: String },
    Close { code: u16, reason: String },
}

pub enum Outgoing {
    Text(String),
    Close(u16, String),
}

struct OpenSocket {
    webview: String,
    outgoing: UnboundedSender<Outgoing>,
}

#[derive(Default)]
pub struct Sockets {
    last_id: AtomicU32,
    open: Mutex<HashMap<u32, OpenSocket>>,
}

impl Sockets {
    fn send(&self, id: u32, message: Outgoing) {
        // One that is closed already is not an error: the page finds out by its own event.
        if let Some(socket) = self.open.lock().unwrap().get(&id) {
            let _ = socket.outgoing.send(message);
        }
    }

    /// A page that is gone, or loads again, does not close its sockets: without this, the person
    /// would stay in the room of the map.
    pub fn close_all_of(&self, webview: &str) {
        self.open
            .lock()
            .unwrap()
            .retain(|_, socket| socket.webview != webview);
    }
}

#[tauri::command]
pub async fn socket_open<R: Runtime>(
    webview: Webview<R>,
    sockets: State<'_, Sockets>,
    url: String,
    protocols: Vec<String>,
    on_event: Channel<SocketEvent>,
) -> Result<(), String> {
    let id = sockets.last_id.fetch_add(1, Ordering::Relaxed) + 1;
    let (outgoing, to_send) = unbounded_channel();
    sockets.open.lock().unwrap().insert(
        id,
        OpenSocket {
            webview: webview.label().to_string(),
            outgoing,
        },
    );
    let app = webview.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        run(id, &url, &protocols, to_send, |event| {
            let _ = on_event.send(event);
        })
        .await;
        app.state::<Sockets>().open.lock().unwrap().remove(&id);
    });
    Ok(())
}

#[tauri::command]
pub fn socket_send(sockets: State<'_, Sockets>, id: u32, data: String) {
    sockets.send(id, Outgoing::Text(data));
}

#[tauri::command]
pub fn socket_close(sockets: State<'_, Sockets>, id: u32, code: Option<u16>, reason: String) {
    sockets.send(id, Outgoing::Close(code.unwrap_or(1000), reason));
}

/// Opens the socket and carries its messages until it is closed. It always ends with a `Close`.
async fn run(
    id: u32,
    url: &str,
    protocols: &[String],
    mut to_send: UnboundedReceiver<Outgoing>,
    notify: impl Fn(SocketEvent),
) {
    let lost = |reason: String| SocketEvent::Close {
        code: ABNORMAL_CLOSE,
        reason,
    };

    let request = url.into_client_request().and_then(|mut request| {
        if !protocols.is_empty() {
            let value = HeaderValue::from_str(&protocols.join(", "))?;
            request
                .headers_mut()
                .insert("Sec-WebSocket-Protocol", value);
        }
        Ok(request)
    });
    let request = match request {
        Ok(request) => request,
        Err(error) => return notify(lost(error.to_string())),
    };

    // Closed by the page, or the page gone, before it opens.
    let connected = tokio::select! {
        connected = connect_async(request) => connected,
        _ = closed_early(&mut to_send) => return notify(lost(String::new())),
    };
    let (mut socket, response) = match connected {
        Ok(connected) => connected,
        Err(error) => return notify(lost(error.to_string())),
    };
    let protocol = response
        .headers()
        .get("Sec-WebSocket-Protocol")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .to_string();
    notify(SocketEvent::Open { id, protocol });

    let mut closing = false;
    loop {
        tokio::select! {
            message = socket.next() => match message {
                Some(Ok(Message::Text(text))) => notify(SocketEvent::Message { data: text.to_string() }),
                Some(Ok(Message::Close(frame))) => {
                    let (code, reason) = frame
                        .map(|frame| (frame.code.into(), frame.reason.to_string()))
                        .unwrap_or((NO_STATUS, String::new()));
                    // Answers the server that closes.
                    let _ = socket.flush().await;
                    return notify(SocketEvent::Close { code, reason });
                }
                // The pings are answered by the library, and the API sends nothing binary.
                Some(Ok(_)) => {}
                Some(Err(error)) => return notify(lost(error.to_string())),
                None => return notify(lost(String::new())),
            },
            outgoing = to_send.recv(), if !closing => {
                let sent = match outgoing {
                    Some(Outgoing::Text(text)) => socket.send(Message::text(text)).await,
                    Some(Outgoing::Close(code, reason)) => {
                        closing = true;
                        socket.close(Some(CloseFrame { code: CloseCode::from(code), reason: reason.into() })).await
                    }
                    None => {
                        closing = true;
                        socket.close(None).await
                    }
                };
                if let Err(error) = sent {
                    return notify(lost(error.to_string()));
                }
            },
            // The server does not have to answer to the close.
            _ = tokio::time::sleep(std::time::Duration::from_secs(5)), if closing => {
                return notify(lost(String::new()));
            }
        }
    }
}

async fn closed_early(to_send: &mut UnboundedReceiver<Outgoing>) {
    while let Some(Outgoing::Text(_)) = to_send.recv().await {}
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use tokio::net::TcpListener;
    use tokio_tungstenite::{
        accept_hdr_async,
        tungstenite::handshake::server::{Request, Response},
    };

    type Events = Arc<Mutex<Vec<SocketEvent>>>;

    fn recorder() -> (Events, impl Fn(SocketEvent)) {
        let events: Events = Arc::default();
        let recorded = events.clone();
        (events, move |event| recorded.lock().unwrap().push(event))
    }

    #[tokio::test]
    #[allow(clippy::result_large_err)] // The signature is that of the library.
    async fn carries_the_messages_both_ways_with_the_protocol_and_no_origin() {
        let server = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = server.local_addr().unwrap();
        let echo = tokio::spawn(async move {
            let (stream, _) = server.accept().await.unwrap();
            let check = |request: &Request, mut response: Response| {
                assert!(request.headers().get("Origin").is_none());
                assert_eq!(
                    request.headers()["Sec-WebSocket-Protocol"],
                    "v12.stomp, v11.stomp"
                );
                response
                    .headers_mut()
                    .insert("Sec-WebSocket-Protocol", "v12.stomp".parse().unwrap());
                Ok(response)
            };
            let mut socket = accept_hdr_async(stream, check).await.unwrap();
            while let Some(Ok(message)) = socket.next().await {
                if message.is_text() {
                    socket.send(message).await.unwrap();
                }
            }
        });

        let (events, notify) = recorder();
        let (outgoing, to_send) = unbounded_channel();
        let protocols = ["v12.stomp".to_string(), "v11.stomp".to_string()];
        let url = format!("ws://{address}/api/ws");
        let seen = events.clone();
        let closer = tokio::spawn(async move {
            while !seen
                .lock()
                .unwrap()
                .iter()
                .any(|e| matches!(e, SocketEvent::Open { .. }))
            {
                tokio::time::sleep(std::time::Duration::from_millis(5)).await;
            }
            outgoing.send(Outgoing::Text("CONNECT ñ".into())).ok();
            while seen.lock().unwrap().len() < 2 {
                tokio::time::sleep(std::time::Duration::from_millis(5)).await;
            }
            outgoing.send(Outgoing::Close(1000, "bye".into())).ok();
            // Kept until the end: dropping it is another way to close.
            tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        });
        run(7, &url, &protocols, to_send, notify).await;
        closer.await.unwrap();
        echo.await.unwrap();

        assert_eq!(
            *events.lock().unwrap(),
            [
                SocketEvent::Open {
                    id: 7,
                    protocol: "v12.stomp".into()
                },
                SocketEvent::Message {
                    data: "CONNECT ñ".into()
                },
                SocketEvent::Close {
                    code: 1000,
                    reason: "bye".into()
                },
            ]
        );
    }

    #[tokio::test]
    async fn tells_that_it_could_not_connect() {
        let (events, notify) = recorder();
        let (_outgoing, to_send) = unbounded_channel();
        run(1, "ws://127.0.0.1:1/api/ws", &[], to_send, notify).await;
        assert!(matches!(
            events.lock().unwrap()[..],
            [SocketEvent::Close { code: 1006, .. }]
        ));
    }
}
