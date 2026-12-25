import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';

const root = new URL('../../../../', import.meta.url);
const kinds: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain',
};

/** Serves the files of the website as GitHub Pages does, on a free port of this computer. */
export async function serveSite(): Promise<{ origin: string; stop(): Promise<void> }> {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, 'http://site');
    const file = new URL(`.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`, root);
    try {
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': `${kinds[extname(file.pathname)] ?? 'application/octet-stream'}; charset=utf-8` }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => new Promise((done) => { server.closeAllConnections(); server.close(() => done()); }),
  };
}
