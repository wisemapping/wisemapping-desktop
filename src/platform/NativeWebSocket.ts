import { Channel, invoke } from '@tauri-apps/api/core';

type SocketEvent =
    | { type: 'open'; id: number; protocol: string }
    | { type: 'message'; data: string }
    | { type: 'close'; code: number; reason: string };

type Handler<E extends Event> = ((this: WebSocket, event: E) => unknown) | null;

/** A WebSocket opened by the app itself (`src-tauri/src/socket.rs`), with the interface of the browser's. */
export class NativeWebSocket extends EventTarget implements WebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;

    readonly CONNECTING = 0;
    readonly OPEN = 1;
    readonly CLOSING = 2;
    readonly CLOSED = 3;

    readonly url: string;
    readonly extensions = '';
    readonly bufferedAmount = 0;
    binaryType: BinaryType = 'blob';
    protocol = '';
    readyState: 0 | 1 | 2 | 3 = 0;

    onopen: Handler<Event> = null;
    onmessage: Handler<MessageEvent> = null;
    onerror: Handler<Event> = null;
    onclose: Handler<CloseEvent> = null;

    private id: number | undefined;
    private closeAsked: { code: number | undefined; reason: string } | undefined;
    // Each message is another call, and the calls are not answered in order.
    private sending: Promise<unknown> = Promise.resolve();

    constructor(url: string | URL, protocols: string | string[] = []) {
        super();
        this.url = String(url);
        const onEvent = new Channel<SocketEvent>();
        onEvent.onmessage = (event) => this.receive(event);
        invoke('socket_open', { url: this.url, protocols: [protocols].flat(), onEvent }).catch((error: unknown) =>
            this.receive({ type: 'close', code: 1006, reason: String(error) }),
        );
    }

    send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
        if (typeof data !== 'string') throw new TypeError('Only text can be sent');
        if (this.readyState === this.CONNECTING) {
            throw new DOMException('The socket is not open yet', 'InvalidStateError');
        }
        if (this.readyState === this.OPEN) this.call('socket_send', { data });
    }

    close(code?: number, reason = ''): void {
        if (this.readyState >= this.CLOSING) return;
        this.readyState = this.CLOSING;
        this.closeAsked = { code, reason };
        if (this.id !== undefined) this.call('socket_close', this.closeAsked);
    }

    private call(command: string, args: Record<string, unknown>): void {
        this.sending = this.sending
            .then(() => invoke(command, { id: this.id, ...args }))
            .catch((error: unknown) => console.warn(`${command} failed`, error));
    }

    private receive(event: SocketEvent): void {
        if (this.readyState === this.CLOSED) return;
        switch (event.type) {
            case 'open':
                this.id = event.id;
                // Closed while it was opening.
                if (this.closeAsked) {
                    this.call('socket_close', this.closeAsked);
                    return;
                }
                this.protocol = event.protocol;
                this.readyState = this.OPEN;
                this.fire('open', new Event('open'));
                break;
            case 'message':
                this.fire('message', new MessageEvent('message', { data: event.data }));
                break;
            case 'close': {
                const { code, reason } = event;
                this.readyState = this.CLOSED;
                if (code === 1006) this.fire('error', new Event('error'));
                this.fire('close', new CloseEvent('close', { code, reason, wasClean: code !== 1006 }));
                break;
            }
        }
    }

    private fire(type: 'open' | 'message' | 'error' | 'close', event: Event): void {
        (this[`on${type}`] as Handler<Event>)?.call(this, event);
        this.dispatchEvent(event);
    }
}
