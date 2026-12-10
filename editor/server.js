#!/usr/bin/env node
// Local Velog-style editor. Run `node editor/server.js`, then open http://localhost:3000
// 임시저장 → _drafts/ (git-ignored, local only). 출간 → _posts/ + git commit + git push.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const ROOT = path.join(__dirname, '..');
const IMAGES = path.join(ROOT, 'images');
const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_POST = 5 * 1024 * 1024;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
// A post id is its path from the repo root.
const POST_ID = /^(_drafts\/[^/\\]+\.md|_posts\/\d{4}-\d{2}-\d{2}-[^/\\]+\.md)$/;
const IMAGE_NAME = /^[\w.-]+$/;

for (const dir of ['_drafts', '_posts', 'images']) fs.mkdirSync(path.join(ROOT, dir), { recursive: true });

class HttpError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const abs = (id) => path.join(ROOT, id);
const isPublishedId = (id) => typeof id === 'string' && id.startsWith('_posts/');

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
  const unquote = (v = '') => { if (v.startsWith('"')) try { return JSON.parse(v); } catch {} return v; };
  return { title: unquote(fm.title), series: unquote(fm.series), date: fm.date || '', body: m ? text.slice(m[0].length) : text };
}

function readPost(id) {
  if (!POST_ID.test(id) || !fs.existsSync(abs(id))) throw new HttpError(404, '글을 찾을 수 없습니다.');
  return parsePost(fs.readFileSync(abs(id), 'utf8'));
}

// Writes newId and removes oldId when the title (and so the file name) changed.
function writePost(newId, oldId, { title, series, body }, date) {
  if (newId !== oldId && fs.existsSync(abs(newId))) throw new HttpError(409, `같은 제목의 글이 이미 있습니다: ${newId}`);
  const front = ['---', 'layout: post', `title: ${JSON.stringify(title)}`,
    ...(series ? [`series: ${JSON.stringify(series)}`] : []), ...(date ? [`date: ${date}`] : []), '---'];
  fs.writeFileSync(abs(newId), `${front.join('\n')}\n\n${body.replace(/^\n+/, '')}`);
  if (oldId && oldId !== newId && POST_ID.test(oldId)) fs.rmSync(abs(oldId), { force: true });
}

function git(...args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: ROOT, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout, stderr) =>
      err ? reject(new Error((stderr || err.message).trim())) : resolve(stdout));
  });
}

// Status of each file under _posts/: published (committed), modified (local edits not pushed), local (never committed).
async function postStatuses() {
  const out = await git('status', '--porcelain', '-z', '--untracked-files=all', '--', '_posts');
  const map = {};
  for (const entry of out.split('\0').filter(Boolean)) map[entry.slice(3)] = entry.startsWith('??') ? 'local' : 'modified';
  return map;
}

async function statusOf(id, statuses) {
  if (!isPublishedId(id)) return 'draft';
  return (statuses || await postStatuses())[id] || 'published';
}

function postUrl(id) {
  const m = id.match(/^_posts\/(\d{4})-(\d{2})-(\d{2})-(.+)\.md$/);
  const config = fs.readFileSync(path.join(ROOT, '_config.yml'), 'utf8');
  const site = (config.match(/^url:\s*"?([^"\s]+)/m) || [])[1] || '';
  return `${site}/${m[1]}/${m[2]}/${m[3]}/${encodeURIComponent(m[4])}/`;
}

function checkInput({ id, title, series = '', body }) {
  if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, '제목을 입력해주세요.');
  if (typeof body !== 'string') throw new HttpError(400, '본문이 없습니다.');
  if (typeof series !== 'string' || series.length > 100) throw new HttpError(400, '시리즈 이름이 올바르지 않습니다.');
  if (id && !POST_ID.test(id)) throw new HttpError(400, '잘못된 글 경로입니다.');
  return { title: title.trim(), series: series.trim(), body };
}

// 임시저장: a draft stays in _drafts/; a published post is saved in place but not pushed.
async function save(input) {
  const post = checkInput(input);
  const { id } = input;
  let newId;
  if (isPublishedId(id)) {
    const { date } = readPost(id);
    newId = `_posts/${date.slice(0, 10)}-${slugify(post.title)}.md`;
    writePost(newId, id, post, date);
  } else {
    newId = `_drafts/${slugify(post.title)}.md`;
    writePost(newId, id, post, '');
  }
  return { id: newId, status: await statusOf(newId) };
}

// 출간하기: write to _posts/, commit the post and the images it uses, then push.
async function publish(input) {
  const post = checkInput(input);
  const { id } = input;
  const { title, body } = post;
  const wasPublished = isPublishedId(id) && (await statusOf(id)) !== 'local';
  const date = (isPublishedId(id) && readPost(id).date) || nowStamp();
  const newId = `_posts/${date.slice(0, 10)}-${slugify(title)}.md`;
  writePost(newId, id, post, date);

  const images = [...new Set([...body.matchAll(/\/images\/([\w.-]+)/g)].map((m) => `images/${m[1]}`))]
    .filter((p) => fs.existsSync(abs(p)));
  await git('add', '--', newId, ...images);
  // Old files of renamed posts (renamed here or by an earlier 임시저장) must leave the site too.
  const deleted = (await git('ls-files', '-z', '--deleted', '--', '_posts')).split('\0').filter(Boolean);
  if (deleted.length) await git('rm', '--cached', '-q', '--', ...deleted);
  if ((await git('diff', '--cached', '--name-only')).trim()) {
    await git('commit', '-q', '-m', `${wasPublished ? 'Update' : 'Publish'}: ${title}`);
  }
  try {
    await git('push', '-q');
  } catch (e) {
    const err = new HttpError(502, `commit은 됐지만 push에 실패했습니다. 다시 출간하면 다시 push합니다. (${e.message})`);
    err.id = newId;
    throw err;
  }
  return { id: newId, status: 'published', url: postUrl(newId) };
}

async function listPosts() {
  const statuses = await postStatuses();
  const ids = [
    ...fs.readdirSync(abs('_drafts')).map((f) => `_drafts/${f}`),
    ...fs.readdirSync(abs('_posts')).sort().reverse().map((f) => `_posts/${f}`),
  ].filter((id) => POST_ID.test(id));
  return Promise.all(ids.map(async (id) => {
    const { title, series } = readPost(id);
    return { id, title: title || id, series, status: await statusOf(id, statuses) };
  }));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, '파일이 너무 큽니다.')); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  try { return JSON.parse(await readBody(req, MAX_POST)); } catch (e) { throw e instanceof HttpError ? e : new HttpError(400, '잘못된 요청입니다.'); }
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

// Publishing runs git; one at a time so two clicks cannot interleave commits.
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

async function handle(req, res) {
  const p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);

  if (req.method === 'GET' && p === '/') {
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html; charset=utf-8');
  }
  // Preview uses the site's stylesheet so it looks like the published post.
  if (req.method === 'GET' && p === '/assets/main.css') {
    return send(res, 200, fs.readFileSync(path.join(ROOT, 'assets', 'main.css')), 'text/css; charset=utf-8');
  }
  if (req.method === 'GET' && p === '/api/posts') return send(res, 200, await listPosts());
  if (req.method === 'GET' && p.startsWith('/api/posts/')) {
    const id = p.slice('/api/posts/'.length);
    return send(res, 200, { id, ...readPost(id), status: await statusOf(id) });
  }
  if (req.method === 'POST' && p === '/api/save') {
    const input = await readJson(req);
    return send(res, 200, await serial(() => save(input)));
  }
  if (req.method === 'POST' && p === '/api/publish') {
    const input = await readJson(req);
    return send(res, 200, await serial(() => publish(input)));
  }
  if (req.method === 'POST' && p === '/api/images') {
    const ext = EXT[(req.headers['content-type'] || '').split(';')[0]];
    if (!ext) throw new HttpError(415, 'png, jpg, gif, webp 이미지만 지원합니다.');
    const data = await readBody(req, MAX_IMAGE);
    const name = `${nowStamp().slice(0, 10)}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(IMAGES, name), data);
    return send(res, 200, { url: `/images/${name}` });
  }
  if (req.method === 'GET' && p.startsWith('/images/')) {
    const name = p.slice('/images/'.length);
    const file = path.join(IMAGES, name);
    if (!IMAGE_NAME.test(name) || !fs.existsSync(file)) throw new HttpError(404, 'not found');
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream');
  }
  throw new HttpError(404, 'not found');
}

http.createServer((req, res) => {
  handle(req, res).catch((e) => send(res, e instanceof HttpError ? e.code : 500, { error: e.message, id: e.id }));
}).listen(PORT, '127.0.0.1', () => console.log(`Editor: http://localhost:${PORT}`));
