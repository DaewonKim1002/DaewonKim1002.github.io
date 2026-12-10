#!/usr/bin/env node
// Local Velog-style editor. Run `node editor/server.js`, then open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const POSTS = path.join(ROOT, '_posts');
const IMAGES = path.join(ROOT, 'images');
const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_POST = 5 * 1024 * 1024;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
const POST_NAME = /^\d{4}-\d{2}-\d{2}-[^/\\]+\.md$/;
const IMAGE_NAME = /^[\w.-]+$/;

fs.mkdirSync(POSTS, { recursive: true });
fs.mkdirSync(IMAGES, { recursive: true });

function slugify(title) {
  return title.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'untitled';
}

// Jekyll date in local time, e.g. "2026-12-10 13:24:00 +0900".
function nowStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const tz = (off >= 0 ? '+' : '-') + p(Math.floor(Math.abs(off) / 60)) + p(Math.abs(off) % 60);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${tz}`;
}

function parsePost(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const fm = {};
  if (m) for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  let title = fm.title || '';
  if (title.startsWith('"')) try { title = JSON.parse(title); } catch {}
  return { title, date: fm.date || '', body: m ? text.slice(m[0].length) : text };
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);

  if (req.method === 'GET' && p === '/') {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html; charset=utf-8');
  }

  // Preview uses the site's stylesheet so it looks like the published post.
  if (req.method === 'GET' && p === '/assets/main.css') {
    return send(res, 200, fs.readFileSync(path.join(ROOT, 'assets', 'main.css')), 'text/css; charset=utf-8');
  }

  if (req.method === 'GET' && p === '/api/posts') {
    const list = fs.readdirSync(POSTS).filter((f) => POST_NAME.test(f)).sort().reverse()
      .map((file) => ({ file, title: parsePost(fs.readFileSync(path.join(POSTS, file), 'utf8')).title || file }));
    return send(res, 200, list);
  }

  if (req.method === 'GET' && p.startsWith('/api/posts/')) {
    const file = p.slice('/api/posts/'.length);
    if (!POST_NAME.test(file) || !fs.existsSync(path.join(POSTS, file))) return send(res, 404, { error: 'not found' });
    return send(res, 200, { file, ...parsePost(fs.readFileSync(path.join(POSTS, file), 'utf8')) });
  }

  if (req.method === 'POST' && p === '/api/posts') {
    const { title = '', date, body = '', file: oldFile } = JSON.parse(await readBody(req, MAX_POST));
    if (!title.trim()) return send(res, 400, { error: '제목을 입력해주세요.' });
    const stamp = /^\d{4}-\d{2}-\d{2}/.test(date || '') ? date : nowStamp();
    const file = `${stamp.slice(0, 10)}-${slugify(title)}.md`;
    if (file !== oldFile && fs.existsSync(path.join(POSTS, file))) return send(res, 409, { error: `같은 이름의 글이 이미 있습니다: ${file}` });
    const text = `---\nlayout: post\ntitle: ${JSON.stringify(title.trim())}\ndate: ${stamp}\n---\n\n${body.replace(/^\n+/, '')}`;
    fs.writeFileSync(path.join(POSTS, file), text);
    // Title change renames the file; remove the old one only after the new one is written.
    if (oldFile && oldFile !== file && POST_NAME.test(oldFile)) fs.rmSync(path.join(POSTS, oldFile), { force: true });
    return send(res, 200, { file, date: stamp });
  }

  if (req.method === 'POST' && p === '/api/images') {
    const ext = EXT[(req.headers['content-type'] || '').split(';')[0]];
    if (!ext) return send(res, 415, { error: 'png, jpg, gif, webp 이미지만 지원합니다.' });
    const data = await readBody(req, MAX_IMAGE);
    const name = `${nowStamp().slice(0, 10)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(IMAGES, name), data);
    return send(res, 200, { url: `/images/${name}` });
  }

  if (req.method === 'GET' && p.startsWith('/images/')) {
    const name = p.slice('/images/'.length);
    const file = path.join(IMAGES, name);
    if (!IMAGE_NAME.test(name) || !fs.existsSync(file)) return send(res, 404, { error: 'not found' });
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream');
  }

  send(res, 404, { error: 'not found' });
}

http.createServer((req, res) => {
  handle(req, res).catch((e) => send(res, e.message === 'too large' ? 413 : 500, { error: e.message }));
}).listen(PORT, '127.0.0.1', () => console.log(`Editor: http://localhost:${PORT}`));
