// Salman Agencies server: Node 22.13+ (SQLite built in, npm install ki zaroorat nahin)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const PORT = process.env.PORT || 3000, HOST = process.env.HOST || (process.env.RENDER ? '0.0.0.0' : '127.0.0.1');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data'), ENV_PASS = process.env.APP_PASSWORD;
if (process.env.RENDER && !(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)) throw new Error('Render par GMAIL_USER aur GMAIL_APP_PASSWORD set karein');
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'salman.db'));
db.exec(`CREATE TABLE IF NOT EXISTS store(rev INTEGER PRIMARY KEY, json TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS auth(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT, hash TEXT)`);
const latest = () => db.prepare('SELECT rev, json FROM store ORDER BY rev DESC LIMIT 1').get() || { rev: 0, json: null };
let fails = 0, lockUntil = 0;
db.exec('CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, exp INTEGER); CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)');
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
// Gmail code login: GMAIL_USER, GMAIL_APP_PASSWORD, ALLOWED_EMAILS
const MAIL_USER = process.env.GMAIL_USER, MAIL_PASS = process.env.GMAIL_APP_PASSWORD;
const ALLOWED = (process.env.ALLOWED_EMAILS || MAIL_USER || '').toLowerCase().split(',').map(e => e.trim()).filter(Boolean);
const mailer = MAIL_USER && MAIL_PASS ? require('nodemailer').createTransport({ service: 'gmail', auth: { user: MAIL_USER, pass: MAIL_PASS.replace(/\s/g, '') } }) : null;
const codes = new Map();
const newSession = (req, res) => {
  const id = crypto.randomBytes(24).toString('hex'), days = 30;
  db.prepare('DELETE FROM sessions WHERE exp < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?)').run(sha(id), Date.now() + days * 864e5);
  send(res, 303, '', 'text/plain', { Location: '/', 'Set-Cookie': `sid=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${days * 86400}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
};
const mailPage = (email, msg = '') => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Salman Agencies</title>
<body style="font:16px system-ui;display:grid;place-items:center;min-height:90vh;background:#0a1628;color:#fff">
<form method="post" action="${email ? '/verify' : '/code'}" style="display:grid;gap:12px;width:280px"><h2>Salman Agencies</h2><p>${msg}</p>
${email ? `<input type="hidden" name="email" value="${email.replace(/[&<>"]/g, '')}"><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required placeholder="6 hindson wala code" style="padding:12px;border-radius:10px;border:0">`
  : '<input type="email" name="email" required placeholder="Aap ka Gmail" style="padding:12px;border-radius:10px;border:0">'}
<button style="padding:12px;border-radius:10px;border:0;background:#3b5bfd;color:#fff">${email ? 'Login' : 'Code bhejein'}</button>${email ? '<a href="/" style="color:#a9bcd6">Dobara code mangwayein</a>' : ''}</form>`;
// din mein ek dafa data ki backup file Gmail par
function mailBackup(json) {
  const last = +(db.prepare("SELECT v FROM meta WHERE k='backup'").get()?.v || 0);
  if (!mailer || Date.now() - last < 864e5) return;
  const set = v => db.prepare("INSERT OR REPLACE INTO meta VALUES('backup', ?)").run(String(v));
  set(Date.now());
  mailer.sendMail({ from: MAIL_USER, to: ALLOWED.join(','), subject: 'Salman Agencies backup', text: 'Yeh file app ki Settings se restore ho sakti hai. Isay kisi ko forward na karein.',
    attachments: [{ filename: `salman-backup-${new Date().toISOString().slice(0, 10)}.json`, content: json }] }).catch(e => { set(last); console.error('Backup email fail:', e.message); });
}
const hash = (p, salt) => crypto.scryptSync(p, salt, 32).toString('hex');
const send = (res, code, body, type = 'application/json', extra = {}) => {
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const read = (req, max) => new Promise((ok, no) => {
  const parts = []; let n = 0;
  req.on('data', c => { n += c.length; if (n > max) { no(new Error('too large')); req.destroy(); } else parts.push(c); });
  req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no);
});
const page = setup => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Salman Agencies</title>
<body style="font:16px system-ui;display:grid;place-items:center;min-height:90vh;background:#0a1628;color:#fff">
<form method="post" action="/login" style="display:grid;gap:12px;width:260px"><h2>Salman Agencies</h2>
<input type="password" name="password" minlength="8" required placeholder="${setup ? 'Naya password (kam az kam 8)' : 'Password'}" style="padding:12px;border-radius:10px;border:0">
<button style="padding:12px;border-radius:10px;border:0;background:#3b5bfd;color:#fff">${setup ? 'Password banayein' : 'Login'}</button></form>`;

http.createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    const sid = /(?:^|; )sid=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
    const authed = sid && !!db.prepare('SELECT 1 FROM sessions WHERE id=? AND exp>?').get(sha(sid), Date.now());
    const envSalt = 'env';
    const user = ENV_PASS ? { salt: envSalt, hash: hash(ENV_PASS, envSalt) } : db.prepare('SELECT salt, hash FROM auth WHERE id=1').get();
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    if (mailer && url === '/code' && req.method === 'POST') {
      const email = (new URLSearchParams(await read(req, 2000)).get('email') || '').trim().toLowerCase();
      const old = codes.get(email);
      if (ALLOWED.includes(email) && !(old && Date.now() - old.at < 60000)) {
        const code = String(crypto.randomInt(100000, 1000000));
        codes.set(email, { code: sha(code), at: Date.now(), tries: 0 });
        try { await mailer.sendMail({ from: MAIL_USER, to: email, subject: 'Salman Agencies login code', text: `Aap ka code: ${code}\n10 minute tak chalega.` }); }
        catch (e) { codes.delete(email); console.error('Code email fail:', e.message); }
      }
      return send(res, 200, mailPage(email, 'Agar yeh Gmail ijazat wali hai to code bhej diya gaya hai. Spam folder bhi dekhein.'), 'text/html');
    }
    if (mailer && url === '/verify' && req.method === 'POST') {
      const f = new URLSearchParams(await read(req, 2000)), email = (f.get('email') || '').toLowerCase(), c = codes.get(email);
      if (c && Date.now() - c.at < 6e5 && c.tries++ < 5 && sha((f.get('code') || '').trim()) === c.code) { codes.delete(email); return newSession(req, res); }
      return send(res, 401, mailPage(email, 'Code ghalat hai ya purana ho gaya hai.'), 'text/html');
    }
    if (!mailer && url === '/login' && req.method === 'POST') {
      if (Date.now() < lockUntil) return send(res, 429, 'Zyada ghalat koshishein. Ek minute baad try karein.', 'text/plain');
      const pass = new URLSearchParams(await read(req, 2000)).get('password') || '';
      if (!user) {
        if (!local || pass.length < 8) return send(res, 403, 'Pehla password isi computer par banayein (kam az kam 8 harf).', 'text/plain');
        const salt = crypto.randomBytes(16).toString('hex');
        db.prepare('INSERT INTO auth VALUES(1,?,?)').run(salt, hash(pass, salt));
      } else if (!crypto.timingSafeEqual(Buffer.from(hash(pass, user.salt)), Buffer.from(user.hash))) {
        if (++fails >= 5) { lockUntil = Date.now() + 60000; fails = 0; }
        return send(res, 401, 'Ghalat password. Wapas ja kar dobara likhein.', 'text/plain');
      }
      fails = 0;
      return newSession(req, res);
    }
    if (url === '/logout') { if (sid) db.prepare('DELETE FROM sessions WHERE id=?').run(sha(sid)); return send(res, 303, '', 'text/plain', { Location: '/' }); }
    if (url === '/api/data') {
      if (!authed) return send(res, 401, { error: 'login' });
      if (req.method === 'GET') return send(res, 200, latest());
      if (req.method === 'PUT' && req.headers['x-acm'] === '1') {
        const { json, baseRev } = JSON.parse(await read(req, 20e6));
        JSON.parse(json);
        const cur = latest().rev;
        if (baseRev !== cur) return send(res, 409, { rev: cur });
        db.prepare('INSERT INTO store VALUES(?,?,?)').run(cur + 1, json, new Date().toISOString());
        db.prepare('DELETE FROM store WHERE rev <= ?').run(cur + 1 - 100); // aakhri 100 versions
        mailBackup(json);
        return send(res, 200, { rev: cur + 1 });
      }
      return send(res, 400, { error: 'bad request' });
    }
    if (url === '/' || url === '/index.html') {
      return authed ? send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html') : send(res, 200, mailer ? mailPage('') : page(!user), 'text/html');
    }
    const asset = /^\/assets\/([\w-]+\.(mp4|jpg|png))$/.exec(url);
    if (asset && authed) {
      const file = fs.readFileSync(path.join(__dirname, 'assets', asset[1]));
      const type = { mp4: 'video/mp4', jpg: 'image/jpeg', png: 'image/png' }[asset[2]];
      const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      const from = r ? +r[1] : 0, to = r && r[2] ? Math.min(+r[2], file.length - 1) : file.length - 1;
      res.writeHead(r ? 206 : 200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, ...(r && { 'Content-Range': `bytes ${from}-${to}/${file.length}` }) });
      return res.end(file.subarray(from, to + 1));
    }
    send(res, 404, 'Not found', 'text/plain');
  } catch (e) { if (!res.headersSent) send(res, 400, { error: 'bad request' }); }
}).listen(PORT, HOST, () => console.log(`Chal gaya: http://localhost:${PORT}`));
