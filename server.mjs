/**
 * 零依赖 Node 服务：
 * - 托管 dist/ 静态站点
 * - /api/online/* 实时在线人数（SSE + 心跳）
 * - /api/stats/hit 访问 PV/UV 统计（按天去重，持久化到 data/stats.json）
 * - /admin 访问统计后台（密钥在服务器自动生成到 data/admin_token，或用 ADMIN_TOKEN 环境变量）
 *
 * 部署：npm run build && npm start   （HOST=0.0.0.0 PORT=8788 可自定义）
 * Nginx 反代 SSE 时请给 /api/online/stream 配 proxy_buffering off;
 */
import http from 'node:http';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream';
import { httpError, readJsonBody, getCookie, adminCookie } from './server/request-utils.mjs';
import { createAdminSessions, createLoginLimiter } from './server/admin-sessions.mjs';
import { createStatsStore } from './server/stats-store.mjs';
import { selectStaticVariant } from './server/static-variant.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const STATS_FILE = path.join(DATA_DIR, 'stats.json');
const TOKEN_FILE = path.join(DATA_DIR, 'admin_token');
const PORT = Number(process.env.PORT || 8788);
const HOST = process.env.HOST || '127.0.0.1';
const HEARTBEAT_TTL = 15000;
const CLEAN_INTERVAL = 5000;

fs.mkdirSync(DATA_DIR, { recursive: true });

const sessions = new Map(); // sessionId -> lastSeen(ms)
const clients = new Set(); // active SSE responses
const adminSessions = createAdminSessions();
const loginLimiter = createLoginLimiter();
let lastCount = -1;

function broadcast() {
  const count = sessions.size;
  if (count === lastCount) return;
  lastCount = count;
  const payload = `data: ${JSON.stringify({ count })}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

const cleanupTimer = setInterval(() => {
  adminSessions.prune();
  loginLimiter.prune();
  const now = Date.now();
  for (const [id, seen] of sessions) {
    if (now - seen > HEARTBEAT_TTL) sessions.delete(id);
  }
  broadcast();
}, CLEAN_INTERVAL);

function getAdminToken() {
  if (process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.trim()) {
    return process.env.ADMIN_TOKEN.trim();
  }
  try {
    const saved = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (saved) return saved;
  } catch {
    // 首次启动，生成密钥
  }
  const token = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(TOKEN_FILE, token + '\n', { mode: 0o600 });
  console.log(`[admin] 已生成访问密钥: ${TOKEN_FILE}`);
  return token;
}
const ADMIN_TOKEN = getAdminToken();

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function isAdmin(req) {
  const sid = getCookie(req, 'ny_admin');
  return Boolean(sid && adminSessions.has(sid));
}

// ---------- PV / UV 统计（北京时间按天聚合，持久化 JSON） ----------
const statsStore = await createStatsStore(STATS_FILE);
function recordHit(visitorId) { statsStore.recordHit(visitorId); }
function summary() { return { ...statsStore.summary(), online: sessions.size }; }

const ADMIN_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>访问统计 · Admin</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;background:#070c18;color:#e6efff;font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;display:flex;align-items:center;justify-content:center;padding:24px}
  .card{width:min(640px,100%);border:1px solid rgba(201,220,255,.18);border-radius:20px;background:rgba(11,20,40,.82);padding:28px;box-shadow:0 24px 80px rgba(0,0,0,.45)}
  h1{margin:0 0 6px;font-size:18px;font-weight:500;letter-spacing:.12em;color:#ffe4b8}
  .sub{margin:0 0 22px;color:rgba(230,239,255,.45);font-size:12px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:24px}
  .kpi{border:1px solid rgba(201,220,255,.12);border-radius:14px;background:rgba(255,255,255,.03);padding:14px 16px}
  .kpi .v{font:300 30px/1.2 "Oswald",sans-serif;color:#fff;font-variant-numeric:tabular-nums}
  .kpi .l{font-size:11px;letter-spacing:.14em;color:rgba(230,239,255,.45);margin-top:4px}
  table{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}
  th,td{text-align:left;padding:9px 8px;border-bottom:1px solid rgba(255,255,255,.08)}
  th{color:rgba(230,239,255,.45);font-weight:400;font-size:11px;letter-spacing:.1em}
  td:last-child,th:last-child{text-align:right}
  input{width:100%;padding:12px 14px;border-radius:12px;border:1px solid rgba(201,220,255,.25);background:rgba(5,11,26,.7);color:#fff;font-size:14px;outline:none}
  input:focus{border-color:#e8c27a}
  button{margin-top:12px;width:100%;padding:12px;border:0;border-radius:12px;background:#e8c27a;color:#24170a;font-size:13px;font-weight:600;letter-spacing:.16em;cursor:pointer}
  .err{color:#ff9a9a;font-size:12px;margin-top:10px;min-height:18px}
  .foot{display:flex;justify-content:space-between;align-items:center;margin-top:20px;font-size:11px;color:rgba(230,239,255,.35)}
  .foot a{color:rgba(230,239,255,.5);text-decoration:none}
</style></head><body><div class="card" id="app"></div>
<script>
const el=document.getElementById('app');
async function load(){
  const r=await fetch('/api/admin/stats',{credentials:'same-origin'});
  if(r.status===401){renderLogin();return;}
  const d=await r.json();
  el.innerHTML='<h1>访问统计</h1><p class="sub">PV / UV · 北京时间按天去重 · 每 30 秒自动刷新</p>'+
    '<div class="grid">'+
      [['总 PV',d.totalPv],['总 UV',d.totalUv],['今日 PV',d.todayPv],['今日 UV',d.todayUv],['当前在线',d.online]]
        .map(([l,v])=>'<div class="kpi"><div class="v">'+v+'</div><div class="l">'+l+'</div></div>').join('')+
    '</div>'+
    '<table><thead><tr><th>日期</th><th>PV</th><th>UV</th></tr></thead><tbody>'+
      (d.recent.length?d.recent.map(x=>'<tr><td>'+x.day+'</td><td>'+x.pv+'</td><td>'+x.uv+'</td></tr>').join(''):'<tr><td colspan="3" style="color:rgba(230,239,255,.35)">暂无数据</td></tr>')+
    '</tbody></table>'+
    '<div class="foot"><a href="/">← 返回倒计时页面</a><button id="out" style="margin:0;width:auto;padding:6px 14px;background:transparent;border:1px solid rgba(255,255,255,.2);color:rgba(230,239,255,.6);font-weight:400;letter-spacing:.08em">退出</button></div>';
  document.getElementById('out').onclick=async()=>{await fetch('/api/admin/logout',{method:'POST',credentials:'same-origin'});load();};
}
function renderLogin(msg){
  el.innerHTML='<h1>访问统计 · 登录</h1><p class="sub">请输入服务器上生成的后台密钥</p>'+
    '<input id="tok" type="password" placeholder="Admin Token" autocomplete="off">'+
    '<button id="go">进入</button><div class="err" id="err">'+(msg||'')+'</div>'+
    '<div class="foot"><a href="/">← 返回倒计时页面</a></div>';
  document.getElementById('go').onclick=async()=>{
    const token=document.getElementById('tok').value.trim();
    const r=await fetch('/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({token})});
    if(r.ok)load();else document.getElementById('err').textContent='密钥错误';
  };
  document.getElementById('tok').onkeydown=e=>{if(e.key==='Enter')document.getElementById('go').click();};
}
load();
setInterval(load,30000);
</script></body></html>`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
};

function sendHtml(res, html) {
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

async function handleRequest(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const p = url.pathname;

  if (p === '/api/online/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const current = sessions.size;
    lastCount = current;
    res.write(`data: ${JSON.stringify({ count: current })}\n\n`);
    clients.add(res);
    const keep = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keep);
        clients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keep);
      clients.delete(res);
    });
    return;
  }

  if (p === '/api/online/heartbeat' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
      sessions.set(id, Date.now());
      broadcast();
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ count: sessions.size }));
    return;
  }

  if (p === '/api/online/leave' && (req.method === 'POST' || req.method === 'GET')) {
    const body = req.method === 'POST' ? await readJsonBody(req) : {};
    const id = typeof body.id === 'string' ? body.id : url.searchParams.get('id') || '';
    if (id && sessions.delete(id)) broadcast();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ count: sessions.size }));
    return;
  }

  if (p === '/api/online/count') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ count: sessions.size }));
    return;
  }

  if (p === '/api/stats/hit' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(id)) recordHit(id);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (p === '/api/admin/login' && req.method === 'POST') {
    const forwardedAddress = process.env.TRUST_PROXY === '1' && typeof req.headers['x-real-ip'] === 'string' && isIP(req.headers['x-real-ip']) ? req.headers['x-real-ip'] : null;
    const attempt = loginLimiter.check(forwardedAddress || req.socket.remoteAddress || 'unknown');
    if (!attempt.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': attempt.retryAfter });
      res.end(JSON.stringify({ ok: false, error: 'Too many login attempts' }));
      req.resume();
      return;
    }
    const body = await readJsonBody(req);
    if (typeof body.token === 'string' && safeEqual(body.token, ADMIN_TOKEN)) {
      const sid = crypto.randomBytes(24).toString('hex');
      adminSessions.add(sid);
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Set-Cookie': adminCookie(req, sid, 86400),
      });
      res.end(JSON.stringify({ ok: true }));
    } else {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
    }
    return;
  }

  if (p === '/api/admin/logout' && req.method === 'POST') {
    adminSessions.delete(getCookie(req, 'ny_admin'));
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Set-Cookie': adminCookie(req, '', 0),
    });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (p === '/api/admin/stats') {
    if (!isAdmin(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(summary()));
    return;
  }

  if (p === '/admin') {
    // 未登录时页面脚本请求 /api/admin/stats 得到 401，自动渲染登录框
    sendHtml(res, ADMIN_HTML);
    return;
  }

  // 静态文件托管 dist/，未知路径回退 index.html（兼容 #w= / #m= 分享参数）
  let rel;
  try { rel = decodeURIComponent(p === '/' ? '/index.html' : p); }
  catch { throw httpError(400, 'Invalid URL encoding'); }
  if (rel.includes('\0')) throw httpError(400, 'Invalid path');
  const filePath = path.resolve(DIST, '.' + rel);
  const relative = path.relative(DIST, filePath);
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let target = filePath;
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    if (path.extname(filePath)) throw httpError(404, 'Not found');
    target = path.join(DIST, 'index.html');
  }
  if (!fs.existsSync(target)) {
    res.writeHead(404);
    res.end('Build first: npm run build');
    return;
  }
  const ext = path.extname(target).toLowerCase();
  const variant = selectStaticVariant(target, req.headers['accept-encoding']);
  if (!variant) {
    res.writeHead(406, { Vary: 'Accept-Encoding' });
    res.end('No acceptable content encoding');
    return;
  }
  res.writeHead(200, {
    Vary: 'Accept-Encoding',
    ...(variant.encoding ? { 'Content-Encoding': variant.encoding } : {}),
    'Content-Length': fs.statSync(variant.file).size,
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control':
      p.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : ['.html', '.js', '.css'].includes(ext)
          ? 'no-cache'
          : 'public, max-age=3600',
  });
  pipeline(fs.createReadStream(variant.file), res, (error) => {
    if (error && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('静态文件发送失败', error.code);
  });
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status >= 500) console.error('请求处理失败', error.code || error.name);
    if (res.destroyed) return;
    if (res.headersSent) { res.destroy(); return; }
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: false, error: status >= 500 ? 'Internal server error' : error.message }));
  });
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(cleanupTimer);
  for (const client of clients) client.end();
  const closed = new Promise((resolve) => server.close(resolve));
  server.closeIdleConnections();
  try { await statsStore.flush(); await closed; }
  catch (error) { console.error('退出时保存统计失败', error.code || error.name); process.exitCode = 1; }
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`New Year server: http://${HOST}:${server.address().port} (dist + /api/online + /admin)`);
});
