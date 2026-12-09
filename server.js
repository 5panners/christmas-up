// Christmas Up dev server: just serves the static files for local testing (npm start). The game itself needs no
// server: the host screen and the phones connect to each other through the free PeerJS broker, and the
// published page is plain static hosting (GitHub Pages).
//   node server.js [port]
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = +(process.env.PORT || process.argv[2] || 8115);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const ok = p === '/index.html' || p === '/styles.css' || p === '/manifest.webmanifest' || p.startsWith('/src/');
  const file = normalize(join(root, p));
  if (!ok || !file.startsWith(root + sep)) { res.writeHead(404).end('Not found'); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

server.listen(port, () => {
  console.log(`Christmas Up at http://localhost:${port}`);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  phones on this Wi-Fi: http://${a.address}:${port}`);
});
