import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createServer, type HttpServer } from 'node:http';
import { join } from 'node:path';
import { RoomHub, type SaveStore } from './roomHub';
import { MinimalWsServer } from './wsServer';

export interface CoredownServerOptions {
  dataDir?: string;
  tickRateHz?: number;
  accessCode?: string;
}

/** Node 환경용 서버: 파일 저장소 + 직접 구현한 WebSocket 서버 + RoomHub. */
export class CoredownServer {
  private readonly dataDir: string;
  private readonly hub: RoomHub;
  private readonly wsServer: MinimalWsServer;
  private ownedHttpServer: HttpServer | null = null;

  constructor(options: CoredownServerOptions = {}) {
    this.dataDir = options.dataDir ?? '.coredown-saves';
    this.hub = new RoomHub({
      store: this.createFileStore(), tickRateHz: options.tickRateHz,
      accessCode: options.accessCode ?? process.env.COREDOWN_ACCESS_CODE,
    });
    this.wsServer = new MinimalWsServer({
      onMessage: (client, text) => {
        void this.hub.handleMessage(client, text);
      },
      onClose: (client) => this.hub.handleClose(client),
    });
  }

  public attachToHttpServer(httpServer: HttpServer, pathPrefix = '/ws'): void {
    this.wsServer.attach(httpServer, pathPrefix);
    this.hub.startLoop();
  }

  public async listen(port = 8787, host = '0.0.0.0'): Promise<number> {
    await mkdir(this.dataDir, { recursive: true });
    const httpServer = createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ...this.hub.stats() }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Coredown WebSocket & WebRTC Signaling Server');
    });

    this.ownedHttpServer = httpServer;
    this.attachToHttpServer(httpServer, '/ws');

    return await new Promise<number>((resolve) => {
      httpServer.listen(port, host, () => {
        const addr = httpServer.address();
        const boundPort = typeof addr === 'object' && addr ? addr.port : port;
        resolve(boundPort);
      });
    });
  }

  public async close(): Promise<void> {
    await this.hub.shutdown();
    this.wsServer.closeAll();

    if (this.ownedHttpServer) {
      const server = this.ownedHttpServer;
      this.ownedHttpServer = null;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  private createFileStore(): SaveStore {
    return {
      write: async (roomCode, text) => {
        await mkdir(this.dataDir, { recursive: true });
        const path = join(this.dataDir, `${roomCode}.json`);
        await writeFile(`${path}.pending`, text, 'utf8');
        await rename(`${path}.pending`, path);
      },
      read: async (roomCode) => {
        try {
          return await readFile(join(this.dataDir, `${roomCode}.json`), 'utf8');
        } catch {
          return null;
        }
      },
    };
  }
}
