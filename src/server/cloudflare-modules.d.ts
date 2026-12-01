// Minimal declarations for the Workers runtime modules used by the Cloudflare build.
declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>;
}

declare module 'cloudflare:node' {
  import type { Server } from 'node:http';
  export function httpServerHandler(target: Server | { port: number }): unknown;
}
