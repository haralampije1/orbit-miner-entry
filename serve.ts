// Serve the game locally for testing. Run: node serve.ts
// Opens http://localhost:8080 in default browser.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = resolve(here, 'game');
const PORT = 8080;

const mimeTypes: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

const server = createServer((req, res) => {
  let url = req.url || '/';
  if (url === '/') url = '/index.html';

  // Security: prevent directory traversal
  const requestedPath = resolve(gameDir, '.' + url);
  if (!requestedPath.startsWith(gameDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!existsSync(requestedPath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = extname(requestedPath).toLowerCase();
  const contentType = mimeTypes[ext] || 'application/octet-stream';
  const content = readFileSync(requestedPath);

  res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
  res.end(content);
});

server.listen(PORT, () => {
  console.log(`Serving game at http://localhost:${PORT}`);
  console.log(`Game dir: ${gameDir}`);
  console.log('Press Ctrl+C to stop.');

  // Open in default browser (non-blocking, ignore errors)
  const url = `http://localhost:${PORT}`;
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd.exe' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    const child = spawn(opener, args, { detached: true, stdio: 'ignore' });
    child.unref();
    child.on('error', () => {}); // Ignore spawn errors
  } catch (e) {
    // Ignore spawn errors
  }
});

server.on('error', (err) => {
  if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
    console.error(`Port ${PORT} in use. Try: lsof -ti:${PORT} | xargs kill`);
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});