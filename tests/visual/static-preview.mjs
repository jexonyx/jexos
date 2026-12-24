#!/usr/bin/env node
// tests/visual/static-preview.mjs
// Minimal zero-dependency HTTP server serving the exact prebuilt static asset directory
// emitted by Astro 7 + @astrojs/cloudflare (`.cloudflare/output/v1/workers/default/assets`).

import { existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ASSETS_DIR = path.resolve(process.cwd(), '.cloudflare/output/v1/workers/default/assets');
const PORT = Number(process.env.PREVIEW_PORT || 4321);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.xsl': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

if (!existsSync(ASSETS_DIR)) {
  console.error(`static-preview: missing ${ASSETS_DIR}. Run \`pnpm build\` first.`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const urlPath = new URL(req.url || '/', `http://127.0.0.1:${PORT}`).pathname;
  const safePath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let target = path.join(ASSETS_DIR, safePath);

  if (existsSync(target) && statSync(target).isDirectory()) {
    target = path.join(target, 'index.html');
  } else if (!existsSync(target) && existsSync(`${target}.html`)) {
    target = `${target}.html`;
  }

  if (!existsSync(target) || statSync(target).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  res.end(readFileSync(target));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`static-preview listening on http://127.0.0.1:${PORT}`);
});
