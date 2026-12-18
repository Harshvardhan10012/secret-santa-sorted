// Local dev server: same API code as Lambda, but data lives in memory.
// Run: npm run dev   then open http://localhost:3000
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { handle } from './src/core.mjs';
import { memoryStore } from './src/store-memory.mjs';

const store = memoryStore();
const port = Number(process.env.PORT) || 3000;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (!url.pathname.startsWith('/api/')) {
    const html = await readFile(new URL('./src/public/index.html', import.meta.url), 'utf8');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(html);
  }
  let body = '';
  for await (const chunk of req) body += chunk;
  const out = await handle({ method: req.method, path: url.pathname, headers: req.headers, body, store });
  res.writeHead(out.status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(out.body));
}).listen(port, () => console.log(`Secret Santa, Sorted running at http://localhost:${port}`));
