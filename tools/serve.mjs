// ローカル確認用サーバ: node tools/serve.mjs [port]
import { createServer } from 'node:http'; import { readFile, stat } from 'node:fs/promises'; import { extname, join, normalize, sep } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), port = +(process.argv[2] || process.env.PORT || 8080), mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
createServer(async (q, s) => {
  try {
    let p = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (p !== root && !p.startsWith(root.endsWith(sep) ? root : root + sep)) throw 0; if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
    const b = await readFile(p), h = { 'content-type': mime[extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }, r = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    if (r) { const a = +r[1], e = Math.min(b.length - 1, r[2] ? +r[2] : b.length - 1); s.writeHead(206, { ...h, 'content-range': `bytes ${a}-${e}/${b.length}` }); s.end(b.subarray(a, e + 1)); } else { s.writeHead(200, h); s.end(b); }
  } catch { s.writeHead(404); s.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
