declare interface MinimalBuffer extends Uint8Array {
  toString(encoding?: string, start?: number, end?: number): string;
  readUInt16BE(offset: number): number;
  readUInt32BE(offset: number): number;
  writeUInt16BE(value: number, offset: number): number;
  writeUInt32BE(value: number, offset: number): number;
  subarray(start?: number, end?: number): MinimalBuffer;
}

declare const Buffer: {
  from(input: string, encoding?: string): MinimalBuffer;
  from(input: Uint8Array): MinimalBuffer;
  alloc(size: number): MinimalBuffer;
  allocUnsafe(size: number): MinimalBuffer;
  concat(list: readonly Uint8Array[], totalLength?: number): MinimalBuffer;
};

declare const process: {
  env: Record<string, string | undefined>;
  exit(code?: number): never;
};

declare module 'node:net' {
  export interface Socket {
    destroyed: boolean;
    writable: boolean;
    write(chunk: string | Uint8Array): boolean;
    end(chunk?: string | Uint8Array): void;
    destroy(): void;
    on(event: 'data', listener: (chunk: MinimalBuffer) => void): this;
    on(event: 'close', listener: () => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
    off(event: string, listener: (...args: unknown[]) => void): this;
    setNoDelay(noDelay?: boolean): this;
  }
}

declare module 'node:http' {
  import type { Socket } from 'node:net';

  export interface IncomingMessage {
    url?: string;
    method?: string;
    headers: Record<string, string | string[] | undefined>;
  }

  export interface ServerResponse {
    writeHead(statusCode: number, headers?: Record<string, string>): this;
    end(chunk?: string | Uint8Array): void;
  }

  export interface AddressInfo {
    port: number;
    address: string;
    family: string;
  }

  export interface HttpServer {
    listen(port: number, host?: string, listener?: () => void): this;
    close(callback?: (err?: Error) => void): this;
    address(): AddressInfo | string | null;
    on(event: 'upgrade', listener: (req: IncomingMessage, socket: Socket, head: MinimalBuffer) => void): this;
    off(event: 'upgrade', listener: (req: IncomingMessage, socket: Socket, head: MinimalBuffer) => void): this;
    once(event: 'close', listener: () => void): this;
  }

  export function createServer(
    requestListener?: (req: IncomingMessage, res: ServerResponse) => void,
  ): HttpServer;
}

declare module 'node:crypto' {
  export interface Hash {
    update(data: string | Uint8Array): this;
    digest(encoding: 'base64' | 'hex'): string;
  }
  export function createHash(algorithm: string): Hash;
}

declare module 'node:fs/promises' {
  export function mkdir(path: string, options?: { recursive?: boolean }): Promise<string | undefined>;
  export function readFile(path: string, encoding: 'utf8'): Promise<string>;
  export function writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>;
  export function rename(oldPath: string, newPath: string): Promise<void>;
  export function readdir(path: string): Promise<string[]>;
  export function rm(path: string, options?: { recursive?: boolean; force?: boolean }): Promise<void>;
}

declare module 'node:path' {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}
