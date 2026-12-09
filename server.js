#!/usr/bin/env node

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const directory = process.argv[2] === 'dist' ? './dist/' : './';
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const resources = new Map([
  ['/', ['index.html', 'text/html']],
  ['/design-tokens.json', ['design-tokens.json', 'application/json']],
  ['/public/design-tokens.js', ['public/design-tokens.js', 'text/javascript']],
  ['/public/styles.css', ['public/styles.css', 'text/css']],
  ['/public/noto-sans-latin.woff2', ['public/noto-sans-latin.woff2', 'font/woff2']],
  ['/public/noto-sans-mono-latin.woff2', ['public/noto-sans-mono-latin.woff2', 'font/woff2']],
  ['/public/cashflow.js', ['public/cashflow.js', 'text/javascript']],
  ['/public/board-model.js', ['public/board-model.js', 'text/javascript']],
  ['/public/flow-calendar.js', ['public/flow-calendar.js', 'text/javascript']],
  ['/public/board-session.js', ['public/board-session.js', 'text/javascript']],
  ['/public/board-storage.js', ['public/board-storage.js', 'text/javascript']],
  ['/public/anchored-popover.js', ['public/anchored-popover.js', 'text/javascript']],
  ['/public/sim-panel.js', ['public/sim-panel.js', 'text/javascript']],
  ['/public/simulation-month-picker.js', ['public/simulation-month-picker.js', 'text/javascript']],
  ['/public/board-motion.js', ['public/board-motion.js', 'text/javascript']],
]);

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const resource = resources.get(request.url.split('?')[0]);
  if (!resource) {
    response.writeHead(404).end();
    return;
  }

  const [file, contentType] = resource;
  try {
    const body = await readFile(new URL(directory + file, import.meta.url));
    response.writeHead(200, {
      'Content-Type': contentType.startsWith('text/') ? contentType + '; charset=utf-8' : contentType,
      'Content-Length': body.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    }).end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(500).end('File unavailable');
  }
});

server.listen(port, host, () => console.log('Cashflow Studio → http://' + host + ':' + port));
