import { createHash } from 'node:crypto';
import type { HttpServer, IncomingMessage } from 'node:http';
import type { Socket } from 'node:net';

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;

let nextClientId = 1;

export class MinimalWsClient {
  public readonly id: string;
  public readonly connectionAddress?: string;
  public isOpen = true;
  private readonly socket: Socket;
  private buffer: MinimalBuffer = Buffer.alloc(0);
  private fragOpcode = 0;
  private fragParts: Uint8Array[] = [];

  private readonly onMessageCb: (text: string) => void;
  private readonly onCloseCb: () => void;

  constructor(
    socket: Socket,
    head: MinimalBuffer,
    onMessage: (text: string) => void,
    onClose: () => void,
  ) {
    this.id = `ws-${nextClientId++}`;
    this.connectionAddress = socket.remoteAddress;
    this.socket = socket;
    this.onMessageCb = onMessage;
    this.onCloseCb = onClose;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this.handleData(chunk));
    socket.on('close', () => this.markClosed());
    socket.on('error', () => this.markClosed());

    if (head && head.length > 0) {
      this.handleData(head);
    }
  }

  public send(text: string): void {
    if (!this.isOpen || this.socket.destroyed || !this.socket.writable) return;
    try {
      const payload = Buffer.from(text, 'utf8');
      this.socket.write(encodeFrame(0x1, payload));
    } catch {
      this.markClosed();
    }
  }

  public close(code = 1000, reason = ''): void {
    if (!this.isOpen) return;
    try {
      const reasonBuf = Buffer.from(reason, 'utf8');
      const payload = Buffer.alloc(2 + reasonBuf.length);
      payload.writeUInt16BE(code, 0);
      payload.set(reasonBuf, 2);
      if (!this.socket.destroyed && this.socket.writable) {
        this.socket.end(encodeFrame(0x8, payload));
      }
    } catch {
      this.socket.destroy();
    }
    this.markClosed();
  }

  private markClosed(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.onCloseCb();
  }

  private handleData(chunk: MinimalBuffer): void {
    if (!this.isOpen) return;
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        const hi = this.buffer.readUInt32BE(2);
        const lo = this.buffer.readUInt32BE(6);
        if (hi > 0 || lo > MAX_PAYLOAD_BYTES) {
          this.close(1009, 'Payload too large');
          return;
        }
        payloadLen = lo;
        offset = 10;
      }

      if (payloadLen > MAX_PAYLOAD_BYTES) {
        this.close(1009, 'Payload too large');
        return;
      }

      const maskBytes = masked ? 4 : 0;
      if (this.buffer.length < offset + maskBytes + payloadLen) return;

      let payload: MinimalBuffer;
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        offset += 4;
        payload = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = this.buffer[offset + i] ^ mask[i & 3];
        }
      } else {
        payload = Buffer.from(this.buffer.subarray(offset, offset + payloadLen));
      }

      this.buffer = Buffer.from(this.buffer.subarray(offset + payloadLen));

      if (opcode === 0x8) {
        // Close frame
        this.close(1000);
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        if (!this.socket.destroyed && this.socket.writable) {
          this.socket.write(encodeFrame(0xa, payload));
        }
        continue;
      }
      if (opcode === 0xa) {
        // Pong
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          if (opcode === 0x1) {
            this.onMessageCb(payload.toString('utf8'));
          }
        } else {
          this.fragOpcode = opcode;
          this.fragParts = [payload];
        }
      } else if (opcode === 0x0 && this.fragOpcode !== 0) {
        this.fragParts.push(payload);
        if (fin) {
          const combined = Buffer.concat(this.fragParts);
          const origOp = this.fragOpcode;
          this.fragOpcode = 0;
          this.fragParts = [];
          if (origOp === 0x1) {
            this.onMessageCb(combined.toString('utf8'));
          }
        }
      }
    }
  }
}

function encodeFrame(opcode: number, payload: Uint8Array): MinimalBuffer {
  const len = payload.length;
  let headerLen = 2;
  if (len >= 126 && len < 65536) {
    headerLen = 4;
  } else if (len >= 65536) {
    headerLen = 10;
  }

  const frame = Buffer.alloc(headerLen + len);
  frame[0] = 0x80 | opcode;
  if (len < 126) {
    frame[1] = len;
  } else if (len < 65536) {
    frame[1] = 126;
    frame.writeUInt16BE(len, 2);
  } else {
    frame[1] = 127;
    frame.writeUInt32BE(0, 2);
    frame.writeUInt32BE(len, 6);
  }
  frame.set(payload, headerLen);
  return frame;
}

export interface WsServerHandlers {
  onConnection?(client: MinimalWsClient): void;
  onMessage(client: MinimalWsClient, text: string): void;
  onClose?(client: MinimalWsClient): void;
}

export class MinimalWsServer {
  private readonly clients = new Set<MinimalWsClient>();
  private readonly cleanups: Array<() => void> = [];
  private readonly handlers: WsServerHandlers;

  constructor(handlers: WsServerHandlers) {
    this.handlers = handlers;
  }

  public attach(httpServer: HttpServer, pathPrefix = '/ws'): void {
    const onUpgrade = (req: IncomingMessage, socket: Socket, head: MinimalBuffer): void => {
      const urlStr = req.url || '/';
      const qIdx = urlStr.indexOf('?');
      const pathname = qIdx >= 0 ? urlStr.slice(0, qIdx) : urlStr;
      if (pathname !== pathPrefix && !pathname.startsWith(`${pathPrefix}/`)) {
        return;
      }

      const keyHeader = req.headers['sec-websocket-key'];
      const wsKey = Array.isArray(keyHeader) ? keyHeader[0] : keyHeader;
      if (!wsKey) {
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
        return;
      }

      const accept = createHash('sha1').update(wsKey + WS_MAGIC_GUID).digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
          'Upgrade: websocket\r\n' +
          'Connection: Upgrade\r\n' +
          `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
      );

      let client!: MinimalWsClient;
      client = new MinimalWsClient(
        socket,
        head,
        (text) => this.handlers.onMessage(client, text),
        () => {
          this.clients.delete(client);
          this.handlers.onClose?.(client);
        },
      );
      this.clients.add(client);
      this.handlers.onConnection?.(client);
    };

    httpServer.on('upgrade', onUpgrade);
    this.cleanups.push(() => httpServer.off('upgrade', onUpgrade));
  }

  public closeAll(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    for (const client of Array.from(this.clients)) {
      client.close(1001, 'Server shutting down');
    }
    this.clients.clear();
  }
}
