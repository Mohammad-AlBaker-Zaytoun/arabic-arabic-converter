import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
};

/** Serves dist/ with the security policy of the real site, so a blocked script or style shows up in the test. */
export async function serveBuild(port) {
  const policy = /Content-Security-Policy = "([^"]+)"/.exec(await readFile(join(ROOT, 'netlify.toml'), 'utf8'))?.[1];
  if (!policy) throw new Error('netlify.toml has no Content-Security-Policy');
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost'); // also removes any ../
    const file = join(ROOT, 'dist', pathname === '/' ? 'index.html' : pathname);
    try {
      const body = await readFile(file);
      const type = TYPES[extname(file)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': policy }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((ready, fail) => server.once('error', fail).listen(port, '127.0.0.1', ready));
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() };
}
