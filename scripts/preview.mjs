import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { galleryAssets } from './assets.mjs';

const host = '127.0.0.1';
const files = new Map();
const types = { mjs: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp', svg: 'image/svg+xml' };
for (const [name, bytes] of galleryAssets()) {
  files.set(`/${name}`, { type: types[name.split('.').at(-1)], bytes });
}
if (files.has('/favicon.svg')) files.set('/favicon.ico', files.get('/favicon.svg'));
if (process.argv.includes('--qa')) {
  for (const name of ['history', 'rehearsal']) {
    const path = `/tests/${name}.browser.mjs`;
    files.set(path, { type: types.mjs, bytes: readFileSync(new URL(`..${path}`, import.meta.url)) });
  }
}
files.set('/', files.get('/index.html'));

const server = createServer({ maxHeaderSize: 8192 }, (request, response) => {
  const authority = `${host}:${server.address().port}`;
  const headers = request.headersDistinct;
  const reject = code => response.writeHead(code, { Connection: 'close' }).end();
  if (headers.host?.length !== 1 || headers.host[0] !== authority) return reject(403);
  if (headers.origin && (headers.origin.length !== 1 || headers.origin[0] !== `http://${authority}`)) return reject(403);
  if (!['GET', 'HEAD'].includes(request.method)) return reject(405);
  if (headers['transfer-encoding'] || headers['content-length']) return reject(400);
  const file = files.get(request.url);
  if (!file) return reject(404);
  response.writeHead(200, {
    'Content-Type': file.type,
    'Content-Length': file.bytes.length,
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  response.end(request.method === 'HEAD' ? undefined : file.bytes);
});
server.listen(0, host, () => console.log(`Local gallery: http://${host}:${server.address().port}/`));
