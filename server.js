const fs = require('fs');
const path = require('path');
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)?\s*$/);
    if (match && !match[1].startsWith('#')) {
      let val = (match[2] || '').trim();
      if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
      else if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
      process.env[match[1]] = val;
    }
  });
}

const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const nodemailer = require('nodemailer');

async function sendLiveEmail(to, subject, text, html) {
  const host = process.env.EMAIL_HOST || 'smtp.gmail.com';
  const port = Number(process.env.EMAIL_PORT) || 465;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS ? process.env.EMAIL_PASS.replace(/\s+/g, '') : undefined;
  const from = process.env.EMAIL_FROM || user;

  if (!user || !pass) {
    return false;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });

  await transporter.sendMail({
    from: `"BirthdayKeeper" <${from}>`,
    to: to.replace(/^Email:\s*/i, '').trim(),
    subject,
    text,
    html: html || `<div style="font-family: Arial, sans-serif; padding: 20px; background: #fff7ed; border-radius: 12px; border: 1px solid #fed7aa; color: #1f2937;">
      <h2 style="color: #ea580c; margin-top: 0;">🎈 BirthdayKeeper Alert</h2>
      <p style="font-size: 16px; line-height: 1.6; white-space: pre-wrap;">${text}</p>
      <hr style="border: 0; border-top: 1px solid #fed7aa; margin: 20px 0;" />
      <p style="font-size: 12px; color: #9a3412;">You received this automated notification because you enabled reminders on your BirthdayKeeper account.</p>
    </div>`
  });
  return true;
}

async function sendMultiChannelNotification(targetStr, message, tag = '') {
  const rawTarget = String(targetStr || '').trim();
  const isEmail = rawTarget.includes('@') || rawTarget.toLowerCase().startsWith('email:');
  const isWa = rawTarget.toLowerCase().startsWith('whatsapp:') || rawTarget.toLowerCase().startsWith('wa:');
  const isTg = rawTarget.toLowerCase().startsWith('telegram:') || rawTarget.toLowerCase().startsWith('tg:');
  
  const tagSuffix = tag ? ` [${tag}]` : '';

  if (isEmail) {
    try {
      const cleanEmail = rawTarget.replace(/^Email:\s*/i, '').trim();
      const sent = await sendLiveEmail(cleanEmail, 'BirthdayKeeper Notification', message);
      if (sent) return { statusStr: 'nodemailer-sent' + tagSuffix, ok: true };
      return { statusStr: 'nodemailer-err (check EMAIL_USER/PASS in .env)' + tagSuffix, ok: false, error: 'EMAIL_USER or EMAIL_PASS not configured properly' };
    } catch (err) {
      console.error('Manual Email error:', err);
      return { statusStr: 'nodemailer-err' + tagSuffix, ok: false, error: err.message };
    }
  }

  if (isTg) {
    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChat = process.env.TELEGRAM_CHAT_ID || rawTarget.replace(/^(telegram|tg):\s*/i, '').trim();
    if (tgToken && tgChat) {
      try {
        const url = `https://api.telegram.org/bot${tgToken}/sendMessage`;
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: tgChat, text: message })
        });
        const d = await resp.json();
        if (resp.ok && d.ok) return { statusStr: 'telegram-sent' + tagSuffix, ok: true };
        return { statusStr: 'telegram-err' + tagSuffix, ok: false, error: d.description };
      } catch (err) {
        console.error('Telegram error:', err);
        return { statusStr: 'telegram-err' + tagSuffix, ok: false, error: err.message };
      }
    }
    return { statusStr: 'telegram-err (missing TELEGRAM_BOT_TOKEN)' + tagSuffix, ok: false };
  }

  if (isWa) {
    return { statusStr: 'wa-ready (click Open WhatsApp link)' + tagSuffix, ok: true, fallback: true };
  }

  // SMS Option
  return { statusStr: 'sms-ready (click Open SMS App link)' + tagSuffix, ok: true, fallback: true };
}


const app = express();
app.use(express.json());
app.use(cookieParser());
app.use((req,res,next)=>{ console.log(new Date().toISOString(), req.method, req.path); next(); });

app.use(cors({ origin: true, credentials: true }));

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || 'dev_refresh_change_me';
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || process.env.VITE_ANTHROPIC_API_KEY || process.env.ANTHROPIC;

// SQLite DB (synchronous access via better-sqlite3)
const db = new Database('data.sqlite');
db.pragma('journal_mode = WAL');
db.prepare(`CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  password TEXT,
  created_at TEXT
)`).run();
db.prepare(`CREATE TABLE IF NOT EXISTS refresh_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT,
  created_at INTEGER
)`).run();
db.prepare(`CREATE TABLE IF NOT EXISTS user_data (
  user_id TEXT PRIMARY KEY,
  people TEXT,
  spend TEXT
)`).run();

db.prepare(`CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  phone TEXT,
  message TEXT,
  status TEXT,
  created_at TEXT
)`).run();


function findUserByEmail(email){
  return db.prepare('SELECT id,name,email,password,created_at FROM users WHERE email = ?').get(email);
}
function findUserById(id){
  return db.prepare('SELECT id,name,email,password,created_at FROM users WHERE id = ?').get(id);
}
function createUser(u){
  return db.prepare('INSERT INTO users (id,name,email,password,created_at) VALUES (?,?,?,?,?)')
    .run(u.id,u.name,u.email,u.password,u.createdAt);
}
function storeRefresh(token, userId){
  return db.prepare('INSERT INTO refresh_tokens (token,user_id,created_at) VALUES (?,?,?)').run(token,userId,Date.now());
}
function deleteRefresh(token){
  return db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(token);
}
function deleteRefreshsForUser(userId){
  return db.prepare('DELETE FROM refresh_tokens WHERE user_id = ?').run(userId);
}
function existsRefresh(token){
  return !!db.prepare('SELECT token FROM refresh_tokens WHERE token = ?').get(token);
}

function signAccess(user){
  return jwt.sign({ id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '15m' });
}
function signRefresh(user){
  return jwt.sign({ id: user.id }, REFRESH_TOKEN_SECRET, { expiresIn: '7d' });
}

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 7 * 24 * 3600 * 1000
};

app.post('/api/signup', async (req,res)=>{
  const { name, email, password } = req.body;
  if(!name || !email || !password) return res.status(400).json({ error: 'Missing fields' });
  try{
    const exists = findUserByEmail(email);
    if(exists) return res.status(400).json({ error: 'Email exists' });
    const hash = await bcrypt.hash(password, 10);
    const u = { id: Date.now().toString(), name, email, password: hash, createdAt: new Date().toISOString() };
    createUser(u);
    const refresh = signRefresh(u);
    const access = signAccess(u);
    deleteRefreshsForUser(u.id);
    storeRefresh(refresh, u.id);
    res.cookie('_bk_rt', refresh, cookieOpts);
    return res.json({ user: { id:u.id, name:u.name, email:u.email }, accessToken: access });
  }catch(e){ console.error(e); return res.status(500).json({ error: 'server error' }); }
});

app.post('/api/login', async (req,res)=>{
  const { email, password } = req.body;
  try{
    const u = findUserByEmail(email);
    if(!u) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, u.password);
    if(!ok) return res.status(401).json({ error: 'Invalid credentials' });
    const refresh = signRefresh(u);
    const access = signAccess(u);
    deleteRefreshsForUser(u.id);
    storeRefresh(refresh, u.id);
    res.cookie('_bk_rt', refresh, cookieOpts);
    return res.json({ user: { id:u.id, name:u.name, email:u.email }, accessToken: access });
  }catch(e){ console.error(e); return res.status(500).json({ error: 'server error' }); }
});

app.post('/api/refresh', async (req,res)=>{
  const tk = req.cookies && req.cookies._bk_rt;
  if(!tk) return res.status(401).json({ error: 'no refresh' });
  try{
    if(!existsRefresh(tk)) return res.status(401).json({ error: 'invalid' });
    const p = jwt.verify(tk, REFRESH_TOKEN_SECRET);
    const u = findUserById(p.id);
    if(!u) return res.status(401).json({ error: 'invalid' });
    // rotate
    deleteRefresh(tk);
    const newRefresh = signRefresh(u);
    storeRefresh(newRefresh, u.id);
    const access = signAccess(u);
    res.cookie('_bk_rt', newRefresh, cookieOpts);
    return res.json({ accessToken: access });
  }catch(e){ console.error(e); deleteRefresh(tk); return res.status(401).json({ error: 'invalid' }); }
});

app.post('/api/logout', async (req,res)=>{
  const tk = req.cookies && req.cookies._bk_rt;
  if(tk){ try{ deleteRefresh(tk); }catch(e){} }
  res.clearCookie('_bk_rt', cookieOpts);
  res.json({ ok:true });
});

function getUserFromReq(req) {
  const auth = req.headers.authorization && req.headers.authorization.replace(/^Bearer\s+/i,'');
  if(auth){
    try{ const p = jwt.verify(auth, JWT_SECRET); return findUserById(p.id); }catch(e){}
  }
  const tk = req.cookies && req.cookies._bk_rt;
  if(!tk) return null;
  try{
    const p = jwt.verify(tk, REFRESH_TOKEN_SECRET);
    return findUserById(p.id);
  }catch(e){ return null; }
}

app.get('/api/me', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.json({ user: null });
  return res.json({ user: { id: u.id, name: u.name, email: u.email } });
});

app.get('/api/data', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.status(401).json({ error: 'unauthorized' });
  const row = db.prepare('SELECT people, spend FROM user_data WHERE user_id = ?').get(u.id);
  return res.json({ people: row?.people ? JSON.parse(row.people) : [], spend: row?.spend ? JSON.parse(row.spend) : {} });
});

app.post('/api/data', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.status(401).json({ error: 'unauthorized' });
  const { people, spend } = req.body;
  db.prepare(`INSERT INTO user_data (user_id, people, spend) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET people = excluded.people, spend = excluded.spend`)
    .run(u.id, JSON.stringify(people||[]), JSON.stringify(spend||{}));
  return res.json({ ok: true });
});

app.post('/api/sms/send', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.status(401).json({ error: 'unauthorized' });
  const { phone, message } = req.body;
  if(!phone || !message) return res.status(400).json({ error: 'missing phone or message' });
  
  const result = await sendMultiChannelNotification(phone, message);
  const statusStr = result.statusStr || 'manual-sent';

  const id = Date.now().toString();
  db.prepare(`INSERT INTO notifications (id, user_id, phone, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(id, u.id, phone, message, statusStr, new Date().toISOString());

  return res.json({ ok: result.ok !== false, id, status: statusStr, fallback: result.fallback });
});

app.get('/api/sms/logs', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.status(401).json({ error: 'unauthorized' });
  const logs = db.prepare('SELECT id, phone, message, status, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC').all(u.id);
  return res.json({ logs });
});

app.get('/api/sms/providers', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.status(401).json({ error: 'unauthorized' });
  const providers = {
    email: !!(process.env.EMAIL_USER && process.env.EMAIL_PASS),
    telegram: !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID),
  };
  return res.json({ providers });
});


// Server-side AI proxy
app.post('/api/ai', async (req,res)=>{
  const prompt = req.body && req.body.prompt;
  if(!prompt) return res.status(400).json({ error: 'missing prompt' });
  const key = ANTHROPIC_KEY;
  if(!key) return res.status(500).json({ error: 'AI key not configured on server' });
  try{
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({ model: 'claude-sonnet-4-20250514', max_tokens: 1000, messages: [{ role: 'user', content: prompt }] })
    });
    const data = await r.json();
    if(!r.ok) return res.status(502).json({ error: data.error || 'AI request failed' });
    return res.json(data);
  }catch(e){ console.error(e); return res.status(502).json({ error: 'AI fetch failed' }); }
});

const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get(/(.*)/, (req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.json({ status: 'ok', service: 'BirthdayKeeper API Server', version: '1.0.0' });
  });
}

// Automated Birthday Notification Cron Job
const cron = require('node-cron');

function daysUntilDob(dob) {
  if (!dob) return null;
  const [, m, d] = dob.split('-').map(Number);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  let nx = new Date(now.getFullYear(), m - 1, d);
  if (nx < now) nx = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((nx - now) / 86400000);
}

function turningAge(dob) {
  if (!dob) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const t = new Date();
  let a = t.getFullYear() - y;
  if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a--;
  const days = daysUntilDob(dob);
  return a + (days > 0 ? 1 : 0);
}

function fmtDate(dob) {
  if (!dob) return '';
  const [, m, d] = dob.split('-').map(Number);
  return new Date(2000, m - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

async function runBirthdayCron(targetUserId = null) {
  console.log('Running daily birthday notification job...');
  const processedLogs = [];
  try {
    let allUsers = db.prepare('SELECT user_id, people FROM user_data').all();
    if (targetUserId) {
      allUsers = allUsers.filter(r => r.user_id === targetUserId);
    }
    const today = new Date();
    const currentYear = today.getFullYear();

    for (const row of allUsers) {
      if (!row.people) continue;
      const people = JSON.parse(row.people);
      
      for (const p of people) {
        if (!p.dob) continue;
        const days = daysUntilDob(p.dob);
        if (days === null) continue;

        const isToday = days === 0;
        const reminderDays = Array.isArray(p.reminderDays) ? p.reminderDays.map(Number) : [7];
        const isReminderDay = days > 0 && reminderDays.includes(days);

        if (isToday || isReminderDay) {
          const age = turningAge(p.dob);
          const msg = isToday
            ? `Happy Birthday ${p.name}! Wishing you a fantastic ${age}th year. 🎂`
            : `Reminder: ${p.name}'s birthday (${fmtDate(p.dob)}) is coming up in ${days} day${days === 1 ? '' : 's'}! They will turn ${age}. 🎈`;
          
          const tag = `${currentYear}-${p.id}-${days}d`;

          // 1. Process SMS
          if (p.notifyVia && p.notifyVia.includes('Phone (SMS)') && p.phone) {
            const existSms = db.prepare(`SELECT id FROM notifications WHERE user_id = ? AND phone LIKE 'SMS:%' AND status LIKE ? AND status NOT LIKE '%-err%'`).get(row.user_id, `%[${tag}]%`);
            if (!existSms) {
              const resSms = await sendMultiChannelNotification(p.phone, msg, tag);
              const logId = Date.now().toString() + Math.random().toString(36).slice(2);
              db.prepare(`INSERT INTO notifications (id, user_id, phone, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(logId, row.user_id, `SMS: ${p.phone}`, msg, resSms.statusStr, new Date().toISOString());
              processedLogs.push({ id: logId, phone: `SMS: ${p.phone}`, status: resSms.statusStr, message: msg });
            }
          }

          // 2. Process WhatsApp
          if (p.notifyVia && p.notifyVia.includes('WhatsApp') && p.phone) {
            const existWa = db.prepare(`SELECT id FROM notifications WHERE user_id = ? AND phone LIKE 'WhatsApp:%' AND status LIKE ? AND status NOT LIKE '%-err%'`).get(row.user_id, `%[${tag}]%`);
            if (!existWa) {
              const resWa = await sendMultiChannelNotification(`whatsapp:${p.phone}`, msg, tag);
              const logId = Date.now().toString() + Math.random().toString(36).slice(2);
              db.prepare(`INSERT INTO notifications (id, user_id, phone, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(logId, row.user_id, `WhatsApp: ${p.phone}`, msg, resWa.statusStr, new Date().toISOString());
              processedLogs.push({ id: logId, phone: `WhatsApp: ${p.phone}`, status: resWa.statusStr, message: msg });
            }
          }

          // 3. Process Email
          if (p.notifyVia && p.notifyVia.includes('Email') && p.email) {
            const existEm = db.prepare(`SELECT id FROM notifications WHERE user_id = ? AND phone LIKE 'Email:%' AND status LIKE ? AND status NOT LIKE '%-err%'`).get(row.user_id, `%[${tag}]%`);
            if (!existEm) {
              let statusStr = `email-auto [${tag}]`;
              try {
                const sent = await sendLiveEmail(p.email, `BirthdayKeeper: ${p.name}'s Birthday Notification`, msg);
                if (sent) statusStr = `nodemailer-email-auto [${tag}]`;
                else statusStr = `nodemailer-email-err (auth failed) [${tag}]`;
              } catch (err) {
                statusStr = `nodemailer-email-err (${err.message}) [${tag}]`;
                console.error('Nodemailer Email Error:', err);
              }
              const logId = Date.now().toString() + Math.random().toString(36).slice(2);
              db.prepare(`INSERT INTO notifications (id, user_id, phone, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(logId, row.user_id, `Email: ${p.email}`, msg, statusStr, new Date().toISOString());
              processedLogs.push({ id: logId, phone: `Email: ${p.email}`, status: statusStr, message: msg });
            }
          }

          // 4. Also notify Account Owner on Advance Reminders or exact Birthday via Email if configured
          const owner = db.prepare('SELECT name, email FROM users WHERE id = ?').get(row.user_id);
          if (owner && owner.email && owner.email !== p.email) {
            const ownerTag = `owner-email-[${tag}]`;
            const existOwnerEm = db.prepare(`SELECT id FROM notifications WHERE user_id = ? AND phone LIKE 'Owner Email:%' AND status LIKE ? AND status NOT LIKE '%-err%'`).get(row.user_id, `%[${ownerTag}]%`);
            if (!existOwnerEm) {
              let ownerMsg = isToday
                ? `🎉 Celebration Day! Today is ${p.name}'s birthday! Don't forget to reach out and wish them a happy birthday!`
                : `⏰ Reminder: ${p.name}'s birthday (${fmtDate(p.dob)}) is coming up in ${days} day${days === 1 ? '' : 's'}! They will turn ${age}.`;
              let statusStr = `owner-email-auto [${tag}]`;
              try {
                const sent = await sendLiveEmail(owner.email, `BirthdayKeeper Reminder: ${p.name}`, ownerMsg);
                if (sent) statusStr = `nodemailer-owner-auto [${tag}]`;
                else statusStr = `nodemailer-owner-err (auth failed) [${tag}]`;
              } catch (err) {
                statusStr = `nodemailer-owner-err (${err.message}) [${tag}]`;
                console.error('Owner Email Error:', err);
              }
              const logId = Date.now().toString() + Math.random().toString(36).slice(2);
              db.prepare(`INSERT INTO notifications (id, user_id, phone, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(logId, row.user_id, `Owner Email: ${owner.email}`, ownerMsg, statusStr, new Date().toISOString());
              processedLogs.push({ id: logId, phone: `Owner Email: ${owner.email}`, status: statusStr, message: ownerMsg });
            }
          }
          
        }
      }
    }
  } catch (err) {
    console.error('Error in cron job:', err);
  }
  return processedLogs;
}

// Runs every day at 8:00 AM server time
cron.schedule('0 8 * * *', () => runBirthdayCron());

app.post('/api/test-cron', async (req,res)=>{
  const u = getUserFromReq(req);
  if(!u) return res.status(401).json({ error: 'unauthorized' });
  const logs = await runBirthdayCron(u.id);
  return res.json({ ok: true, msg: `Checked & sent ${logs.length} reminder notification(s)!`, count: logs.length, logs });
});

const port = process.env.PORT || 4000;
app.listen(port, ()=>console.log(`Server running on http://localhost:${port}`));
