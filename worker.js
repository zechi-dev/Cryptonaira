const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join('');

async function signStr(key, msg){
  const k = await crypto.subtle.importKey('raw', enc.encode(key), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
async function signBytes(keyBytes, msg){
  const k = await crypto.subtle.importKey('raw', keyBytes, {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
function hexToBytes(h){const a=new Uint8Array(h.length/2);for(let i=0;i<a.length;i++)a[i]=parseInt(h.substr(i*2,2),16);return a;}

async function verifyInitData(initData, botToken){
  if(!initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash'); if(!hash) return null;
  params.delete('hash');
  const dcs = [...params.entries()].sort(([a],[b]) => a<b?-1:1).map(([k,v]) => `${k}=${v}`).join('\n');
  const secret = await signBytes(enc.encode('WebAppData'), botToken);
  const secretBytes = hexToBytes(secret);
  const calc = await signBytes(secretBytes, dcs);
  if(calc !== hash) return null;
  const authDate = parseInt(params.get('auth_date')||'0', 10);
  if(!authDate || Math.floor(Date.now()/1000) - authDate > 86400) return null;
  const user = JSON.parse(params.get('user')||'null');
  if(!user || !user.id) return null;
  return { user, startParam: params.get('start_param')||null };
}

async function authUser(req, env){
  const h = req.headers.get('Authorization')||'';
  const initData = h.startsWith('tma ') ? h.slice(4) : '';
  return await verifyInitData(initData, env.BOT_TOKEN);
}
async function authAdmin(req, env){
  const t = req.headers.get('X-Admin-Token')||'';
  if(!t) return null;
  const [payload, sig] = t.split('.');
  if(!payload || !sig) return null;
  const expected = await signStr(env.ADMIN_SECRET, payload);
  if(expected !== sig) return null;
  try { const data = JSON.parse(atob(payload)); if(data.exp < Date.now()) return null; return data; } catch(e){ return null; }
}

const DAY = 86400000;


// Golden Goose + channel settings (change these any time)
const GG_REWARD_WEEK1 = 300;     // naira per task for users in their first 7 days
const GG_HOLD_WEEK1 = 72;        // hours pending in the first week
const GG_REWARD_LATER = 250;     // naira per task after the first week
const GG_HOLD_LATER = 24;        // hours pending after the first week
const GG_DAILY_LIMIT = 6;       // tasks a user can start per UTC day
const GG_GAP_SECONDS = 300;     // minimum seconds between starting tasks
const GG_RESUME_MINUTES = 30;   // reopening an unfinished task inside this time does not count again
const CHANNEL_USERNAME = '@Cryptonairaofficialchannel';
const CHANNEL_REWARD = 50;

// Linkni micro tasks (join a channel / group / mini app)
const LINKNI_SELL_CODE = '43zeg';
const LINKNI_REWARD = 4;          // naira per task, paid straight to the balance
const LINKNI_DAILY_LIMIT = 10;    // paid tasks per user per UTC day
const LINKNI_GAP_SECONDS = 60;    // minimum seconds between starting tasks
const LINKNI_APP = 'https://t.me/linknibot/app';

// Ad waterfall: flat naira per ad, no daily limit. The short gaps only stop one view being paid twice.
const TAGDS_AD_REWARD = 0.5;          // naira per TagDS ad
const TAGDS_AD_GAP_SECONDS = 15;      // minimum seconds between paid TagDS ads
const MONETAG_REWARD = 0.5;           // naira per Monetag view (flat)
const MONETAG_POP_GAP_SECONDS = 15;   // minimum seconds between paid Monetag popup views
const GIGA_AD_REWARD = 0.5;           // naira per Giga ad
const GIGA_AD_GAP_SECONDS = 15;       // minimum seconds between paid Giga ads (its ad code cannot send a postback)
const CLEANADS_REWARD = 0.7;          // naira per CleanAds rewarded ad (flat, no daily limit)

// Task networks (rewards are held as Pending, then added to the available balance)
const MGRAM_API = 'https://api.mgram.biz';
const MGRAM_REWARD = 8;            // naira per MGRAM task
const MGRAM_HOLD_HOURS = 72;
const MGRAM_DAILY_LIMIT = 10;      // tasks paid per user per UTC day
const JOINGRAM_API = 'https://api.joingram.net';
const JOINGRAM_REWARD = 1;         // naira per JoinGram session (1 channel)
const JOINGRAM_HOLD_HOURS = 72;
const JOINGRAM_DAILY_LIMIT = 10;   // sessions started per user per UTC day
const JOINGRAM_GAP_SECONDS = 20;
// If Golden Goose sends one of these in `event`, the pending reward is cancelled
const GG_CANCEL_EVENTS = ['reject','rejected','cancel','cancelled','canceled','declined','fraud','trash'];
const GG_OFFERS = {
  mtn: [
    'https://lzygaeg.pro/cl/3f4b1bc648493d04','https://lzygaeg.pro/cl/ea951d09116027ba','https://lzygaeg.pro/cl/975249f2b8ffea35',
    'https://lzygaeg.pro/cl/4799a92898dffc1e','https://lzygaeg.pro/cl/e32889ab0082db31','https://lzygaeg.pro/cl/4d819f865cde74d3',
    'https://lzygaeg.pro/cl/137c0c58ef82e714'
  ],
  glo: [
    'https://lzygaeg.pro/cl/ef0f0fc501d79d3c','https://lzygaeg.pro/cl/b6eb9d1776b8d54e','https://lzygaeg.pro/cl/6d9b6f19f2f81f04',
    'https://lzygaeg.pro/cl/7a0085fafb16aa0b','https://lzygaeg.pro/cl/f68ae8f35e28d299','https://lzygaeg.pro/cl/7b6d9303a7522f51'
  ],
  airtel: [
    'https://lzygaeg.pro/cl/fadcc7ce74026f6c','https://lzygaeg.pro/cl/d2df5b37ef97b10f','https://lzygaeg.pro/cl/a47b991bcb42a25e',
    'https://lzygaeg.pro/cl/5bc89bb6cfe7bb57','https://lzygaeg.pro/cl/183df7d20cbe665b','https://lzygaeg.pro/cl/b66e12ff3a31f798',
    'https://ypjnjcu.com/cl/6c267d9534c09a12'
  ]
};
function ggList(network){ return (GG_OFFERS[network] || []).map((link, i) => ({ network, code: network + (i + 1), link })); }
function ggOffer(code){
  const m = /^(mtn|airtel|glo)(\d+)$/.exec(String(code || ''));
  if(!m) return null;
  const link = (GG_OFFERS[m[1]] || [])[parseInt(m[2], 10) - 1];
  return link ? { network: m[1], code: m[1] + m[2], link } : null;
}
const todayUtc = () => new Date().toISOString().slice(0,10);
const yestUtc = () => new Date(Date.now()-DAY).toISOString().slice(0,10);

async function creditOneTime(env, referrerId, refereeId){
  const ref = await env.DB.prepare(`SELECT * FROM referrals WHERE referrer_id=? AND referee_id=? AND activated=0`).bind(referrerId, refereeId).first();
  if(!ref) return;
  const u = await env.DB.prepare(`SELECT earned_total FROM users WHERE telegram_id=?`).bind(refereeId).first();
  if(!u || u.earned_total < 650) return; 
  const referrer = await env.DB.prepare(`SELECT 1 FROM users WHERE telegram_id=?`).bind(referrerId).first();
  if(!referrer) return;
  await env.DB.batch([
    env.DB.prepare(`UPDATE referrals SET activated=1, activated_at=datetime('now') WHERE referrer_id=? AND referee_id=?`).bind(referrerId, refereeId),
    env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(referrerId, 100.0, 'referral_100', String(refereeId), 'Referral'),
    env.DB.prepare(`UPDATE users SET balance=balance+100.0, earned_total=earned_total+100.0 WHERE telegram_id=?`).bind(referrerId)
  ]);
}

async function checkReferralActivation(env, refereeId){
  const u = await env.DB.prepare(`SELECT earned_total FROM users WHERE telegram_id=?`).bind(refereeId).first();
  if(!u || u.earned_total < 650) return; 
  const refs = await env.DB.prepare(`SELECT referrer_id FROM referrals WHERE referee_id=? AND activated=0`).bind(refereeId).all();
  for(const r of refs.results){ await creditOneTime(env, r.referrer_id, refereeId); }
}

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    const cors = { 'Access-Control-Allow-Origin': env.APP_ORIGIN || '*', 'Access-Control-Allow-Headers': 'Authorization,Content-Type,X-Admin-Token', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
    if(req.method === 'OPTIONS') return new Response(null, {headers:cors});
    try {
      // Accepts both /postback and /api/postback
      if(url.pathname === '/postback' || url.pathname === '/api/postback') return await postback(req, env);
      if(url.pathname === '/admin/login' && req.method === 'POST') return await adminLogin(req, env, cors);
      if(url.pathname === '/api/sync' && req.method === 'POST') return await userSync(req, env, cors);
      if(url.pathname === '/api/me') return await userMe(req, env, cors);
      if(url.pathname === '/api/checkin' && req.method === 'POST') return await userCheckin(req, env, cors);
      if(url.pathname === '/api/wallet' && req.method === 'POST') return await userWallet(req, env, cors);
      if(url.pathname === '/api/withdraw' && req.method === 'POST') return await userWithdraw(req, env, cors);
      if(url.pathname === '/api/messages') return await userMessages(req, env, cors);
      if(url.pathname === '/api/messages/read' && req.method === 'POST') return await userMessagesRead(req, env, cors);
      if(url.pathname === '/api/pubcrypto-url' && req.method === 'POST') return await getPubCryptoUrl(req, env, cors);
      if(url.pathname === '/api/gg/task' && req.method === 'POST') return await userGGTask(req, env, cors);
      if(url.pathname === '/api/channel/verify' && req.method === 'POST') return await userChannelVerify(req, env, cors);
      if(url.pathname === '/api/linkni/start' && req.method === 'POST') return await userLinkniStart(req, env, cors);
      if(url.pathname === '/api/giga-ad' && req.method === 'POST') return await userGigaAd(req, env, cors);
      if(url.pathname === '/api/mgram/tasks' && req.method === 'POST') return await userMgramTasks(req, env, cors);
      if(url.pathname === '/api/mgram/check' && req.method === 'POST') return await userMgramCheck(req, env, cors);
      if(url.pathname === '/api/joingram/start' && req.method === 'POST') return await userJoingramStart(req, env, cors);
      if(url.pathname === '/api/joingram/verify' && req.method === 'POST') return await userJoingramVerify(req, env, cors);

      const admin = await authAdmin(req, env);
      if(url.pathname.startsWith('/admin/') && !admin) return Response.json({error:'auth'}, {status:401, headers:cors});
      if(url.pathname === '/admin/stats') return await adminStats(env, cors);
      if(url.pathname === '/admin/users') return await adminUsers(req, env, url, cors);
      if(url.pathname === '/admin/ban' && req.method === 'POST') return await adminBan(req, env, cors);
      if(url.pathname === '/admin/delete' && req.method === 'POST') return await adminDelete(req, env, cors);
      if(url.pathname === '/admin/payouts') return await adminPayouts(env, cors);
      if(url.pathname === '/admin/payout' && req.method === 'POST') return await adminPayoutAction(req, env, cors);
      if(url.pathname === '/admin/messages') return await adminMessagesList(env, cors);
      if(url.pathname === '/admin/message' && req.method === 'POST') return await adminMessageSend(req, env, cors);

      return new Response('not found', {status:404, headers:cors});
    } catch(e){ return Response.json({error:'server', detail:String(e)}, {status:500, headers:cors}); }
  }
};

async function getPubCryptoUrl(req, env, cors){
    const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
    try {
        const res = await fetch('https://pub.cryptolinkforearn.com/api/publisher/embed-tokens', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + env.CRYPTOLINK_API_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ site_key: 'site_f7392231dfc7fc58f92845736d22102808e9b817', sub_id: String(v.user.id), origin: 'https://cryptonaira.pages.dev', theme: 'dark' })
        });
        const data = await res.json();
        return Response.json({url: data.iframe_url}, {headers:cors});
    } catch(e) { return Response.json({error:'fetch_failed'}, {status:500, headers:cors}); }
}

// Moves holds whose time is up into the user's balance (called on /api/me and withdraw)
async function releaseHolds(env, uid){
  const due = `owner_id=? AND status='pending' AND release_at<=datetime('now')`;
  const sum = `(SELECT COALESCE(SUM(amount),0) FROM holds WHERE ${due})`;
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) SELECT ?, s, 'hold_released', 'rel_'||datetime('now'), 'Pending' FROM (SELECT SUM(amount) s FROM holds WHERE ${due}) WHERE s>0`).bind(uid, uid),
    env.DB.prepare(`UPDATE users SET balance=balance+${sum}, earned_total=earned_total+${sum}, tasks_done=tasks_done+(SELECT COUNT(*) FROM holds WHERE ${due}) WHERE telegram_id=?`).bind(uid, uid, uid, uid),
    env.DB.prepare(`UPDATE holds SET status='released', released_at=datetime('now') WHERE ${due}`).bind(uid)
  ]);
  if(res[0].meta && res[0].meta.changes > 0) await checkReferralActivation(env, uid);
}

async function userGGTask(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  const u = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(uid).first();
  if(!u) return Response.json({error:'no_user'}, {status:404, headers:cors});
  if(u.banned) return Response.json({error:'banned'}, {status:403, headers:cors});
  const { network } = await req.json().catch(() => ({}));
  const list = ggList(network);
  if(!list.length) return Response.json({error:'invalid'}, {status:400, headers:cors});

  const rows = (await env.DB.prepare(`SELECT offer_code, started_at, completed_at FROM gg_user_tasks WHERE owner_id=?`).bind(uid).all()).results || [];
  const done = new Set(rows.filter(r => r.completed_at).map(r => r.offer_code));
  const byCode = {}; rows.forEach(r => { byCode[r.offer_code] = r; });
  const open = list.filter(o => !done.has(o.code));
  if(!open.length) return Response.json({error:'none'}, {headers:cors});

  // Resume an unfinished task opened recently (does not count again)
  const recent = (await env.DB.prepare(`SELECT offer_code FROM gg_user_tasks WHERE owner_id=? AND completed_at IS NULL AND started_at > datetime('now', ?)`).bind(uid, '-' + GG_RESUME_MINUTES + ' minutes').all()).results || [];
  let pick = open.find(o => recent.some(r => r.offer_code === o.code));

  if(!pick){
    // Never-started offers first, then the one started longest ago
    open.sort((a, b) => { const sa = (byCode[a.code] && byCode[a.code].started_at) || ''; const sb = (byCode[b.code] && byCode[b.code].started_at) || ''; return sa < sb ? -1 : sa > sb ? 1 : 0; });
    pick = open[0];
    const ins = await env.DB.prepare(
      `INSERT INTO gg_user_tasks (owner_id, offer_code, started_at)
       SELECT ?,?,datetime('now')
       WHERE (SELECT COUNT(*) FROM gg_user_tasks WHERE owner_id=? AND started_at >= date('now')) < ?
         AND NOT EXISTS (SELECT 1 FROM gg_user_tasks WHERE owner_id=? AND started_at > datetime('now', ?))
       ON CONFLICT(owner_id, offer_code) DO UPDATE SET started_at=excluded.started_at`
    ).bind(uid, pick.code, uid, GG_DAILY_LIMIT, uid, '-' + GG_GAP_SECONDS + ' seconds').run();
    if(!ins.meta || ins.meta.changes === 0){
      const c = await env.DB.prepare(`SELECT COUNT(*) c FROM gg_user_tasks WHERE owner_id=? AND started_at >= date('now')`).bind(uid).first();
      if((c?.c || 0) >= GG_DAILY_LIMIT) return Response.json({error:'limit'}, {status:429, headers:cors});
      const t = await env.DB.prepare(`SELECT CAST(strftime('%s', MAX(started_at)) AS INTEGER) + ? - CAST(strftime('%s','now') AS INTEGER) w FROM gg_user_tasks WHERE owner_id=?`).bind(GG_GAP_SECONDS, uid).first();
      return Response.json({error:'wait', seconds: Math.max(1, t?.w || GG_GAP_SECONDS)}, {status:429, headers:cors});
    }
  }

  const today = await env.DB.prepare(`SELECT COUNT(*) c FROM gg_user_tasks WHERE owner_id=? AND started_at >= date('now')`).bind(uid).first();
  const url = pick.link + (pick.link.includes('?') ? '&' : '?') + 'p1=' + uid + '&p2=' + pick.code;
  return Response.json({ok:true, url, code: pick.code, left: Math.max(0, GG_DAILY_LIMIT - (today?.c || 0))}, {headers:cors});
}

async function userChannelVerify(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  const u = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(uid).first();
  if(!u) return Response.json({error:'no_user'}, {status:404, headers:cors});
  if(u.banned) return Response.json({error:'banned'}, {status:403, headers:cors});
  const joined = await env.DB.prepare(`SELECT 1 FROM channel_joins WHERE telegram_id=?`).bind(uid).first();
  if(joined) return Response.json({error:'already'}, {status:409, headers:cors});

  let member = null;
  try {
    const r = await fetch('https://api.telegram.org/bot' + env.BOT_TOKEN + '/getChatMember?chat_id=' + encodeURIComponent(CHANNEL_USERNAME) + '&user_id=' + uid);
    const d = await r.json();
    if(d.ok){
      const s = d.result.status;
      member = ['member','administrator','creator'].includes(s) || (s === 'restricted' && d.result.is_member === true);
    }
  } catch(e) {}
  if(member === null) return Response.json({error:'check_failed'}, {status:502, headers:cors});
  if(!member) return Response.json({error:'not_member'}, {status:400, headers:cors});

  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO channel_joins (telegram_id) VALUES (?)`).bind(uid),
      env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+? WHERE telegram_id=?`).bind(CHANNEL_REWARD, CHANNEL_REWARD, uid),
      env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(uid, CHANNEL_REWARD, 'channel_join', 'channel_join', 'Channel')
    ]);
  } catch(e) { return Response.json({error:'already'}, {status:409, headers:cors}); }
  await checkReferralActivation(env, uid);
  return Response.json({ok:true, amount: CHANNEL_REWARD}, {headers:cors});
}

// Giga's ad code cannot send a postback, so the app claims the reward here. No daily limit, only a short gap.
async function userGigaAd(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  const u = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(uid).first();
  if(!u) return Response.json({error:'no_user'}, {status:404, headers:cors});
  if(u.banned) return Response.json({error:'banned'}, {status:403, headers:cors});
  const ins = await env.DB.prepare(
    `INSERT INTO ledger (owner_id,delta,reason,ref,network)
     SELECT ?,?,?,?,?
     WHERE NOT EXISTS (SELECT 1 FROM ledger WHERE owner_id=? AND reason='giga_ad' AND created_at > datetime('now', ?))`
  ).bind(uid, GIGA_AD_REWARD, 'giga_ad', 'gad_' + crypto.randomUUID(), 'Giga', uid, '-' + GIGA_AD_GAP_SECONDS + ' seconds').run();
  if(!ins.meta || ins.meta.changes === 0) return Response.json({error:'cooldown'}, {status:429, headers:cors});
  await env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+? WHERE telegram_id=?`).bind(GIGA_AD_REWARD, GIGA_AD_REWARD, uid).run();
  return Response.json({ok:true, amount: GIGA_AD_REWARD}, {headers:cors});
}

// ---------- shared helpers for the task networks ----------
async function taskUser(req, env, cors){
  const v = await authUser(req, env);
  if(!v) return { err: Response.json({error:'auth'}, {status:401, headers:cors}) };
  const u = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(v.user.id).first();
  if(!u) return { err: Response.json({error:'no_user'}, {status:404, headers:cors}) };
  if(u.banned) return { err: Response.json({error:'banned'}, {status:403, headers:cors}) };
  return { v, uid: v.user.id };
}
function addHold(env, uid, amount, source, code, ref, hours, note){
  return env.DB.prepare(`INSERT INTO holds (owner_id, amount, source, offer_code, ref, release_at, note) VALUES (?,?,?,?,?, datetime('now', ?), ?)`).bind(uid, amount, source, code, ref, '+' + hours + ' hours', note || '').run();
}
async function mgramCall(env, path, body){
  if(!env.MGRAM_API_KEY) return { error: 'MGRAM_API_KEY is not saved in Cloudflare' };
  try {
    const r = await fetch(MGRAM_API + path, { method:'POST', headers:{ 'Authorization': 'Bearer ' + env.MGRAM_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const raw = await r.text();
    let json = null; try { json = JSON.parse(raw); } catch(e) {}
    return { http: r.status, json, raw: raw.slice(0, 400) };
  } catch(e) { return { error: 'network' }; }
}

// ---------- MGRAM: tasks are fetched here and checked here, so nothing is trusted from the app ----------
async function userMgramTasks(req, env, cors){
  const t = await taskUser(req, env, cors); if(t.err) return t.err;
  const initData = (req.headers.get('Authorization') || '').slice(4);
  const res = await mgramCall(env, '/tasks', { user_id: t.uid, init_data: initData });
  if(res.error) return Response.json({error: res.error}, {headers:cors});
  const data = res.json && res.json.data;
  if(!data) return Response.json({error:'unexpected', detail: res.raw}, {headers:cors});
  const list = Array.isArray(data.tasks) ? data.tasks : [];
  const out = [];
  for(const x of list){
    const link = String(x.link || x.url || '');
    const id = String(x.id === undefined ? '' : x.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
    if(!id || !link) continue;
    await env.DB.prepare(`INSERT OR IGNORE INTO clicks (sub_id, telegram_id, offer_id, payout_ngn, status, network) VALUES (?,?,?,?,?,?)`).bind('mg_' + t.uid + '_' + id, t.uid, 'mgram', MGRAM_REWARD, 'pending', 'MGRAM').run();
    out.push({ id, title: String(x.title || x.name || ''), button_text: String(x.button_text || ''), link });
  }
  return Response.json({ tasks: out, skip: data.skip === true }, {headers:cors});
}
async function userMgramCheck(req, env, cors){
  const t = await taskUser(req, env, cors); if(t.err) return t.err;
  const initData = (req.headers.get('Authorization') || '').slice(4);
  const res = await mgramCall(env, '/tasks/check', { user_id: t.uid, init_data: initData });
  if(res.error) return Response.json({error: res.error}, {headers:cors});
  const data = res.json && res.json.data;
  if(!data) return Response.json({ paid: 0, unknown: true, detail: res.raw }, {headers:cors});
  if(data.skip !== true) return Response.json({ paid: 0, skip: false }, {headers:cors});

  // skip:true means every task was completed. Pay each task we showed this user once.
  const done = await env.DB.prepare(`SELECT COUNT(*) c FROM clicks WHERE telegram_id=? AND network='MGRAM' AND status='credited' AND credited_at >= date('now')`).bind(t.uid).first();
  let room = Math.max(0, MGRAM_DAILY_LIMIT - (done?.c || 0));
  const rows = (await env.DB.prepare(`SELECT sub_id FROM clicks WHERE telegram_id=? AND network='MGRAM' AND status='pending' AND created_at > datetime('now','-1 day')`).bind(t.uid).all()).results || [];
  let paid = 0;
  for(const row of rows){
    if(room <= 0) break;
    const f = await env.DB.prepare(`UPDATE clicks SET status='credited', credited_at=datetime('now') WHERE sub_id=? AND status='pending'`).bind(row.sub_id).run();
    if(!f.meta || f.meta.changes !== 1) continue;
    try { await addHold(env, t.uid, MGRAM_REWARD, 'mgram', 'task', 'mgh_' + row.sub_id, MGRAM_HOLD_HOURS, ''); paid += MGRAM_REWARD; room--; }
    catch(e) {}
  }
  return Response.json({ paid, skip: true }, {headers:cors});
}

// ---------- JoinGram: create a session, the user joins, then the worker confirms ----------
async function userJoingramStart(req, env, cors){
  const t = await taskUser(req, env, cors); if(t.err) return t.err;
  if(!env.JOINGRAM_API_KEY) return Response.json({error:'not_configured'}, {status:503, headers:cors});
  const day = await env.DB.prepare(`SELECT COUNT(*) c FROM clicks WHERE telegram_id=? AND network='JoinGram' AND created_at >= date('now')`).bind(t.uid).first();
  if((day?.c || 0) >= JOINGRAM_DAILY_LIMIT) return Response.json({error:'limit'}, {status:429, headers:cors});
  const recent = await env.DB.prepare(`SELECT 1 FROM clicks WHERE telegram_id=? AND network='JoinGram' AND created_at > datetime('now', ?)`).bind(t.uid, '-' + JOINGRAM_GAP_SECONDS + ' seconds').first();
  if(recent) return Response.json({error:'wait', seconds: JOINGRAM_GAP_SECONDS}, {status:429, headers:cors});
  let created;
  try {
    const r = await fetch(JOINGRAM_API + '/v1/provider/join-sessions', { method:'POST', headers:{ 'Authorization': 'Bearer ' + env.JOINGRAM_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ telegramId: t.uid, n: 1, clientPayload: 'cn' + crypto.randomUUID().replace(/-/g, '').slice(0, 12) }) });
    created = await r.json();
  } catch(e) { return Response.json({error:'network'}, {headers:cors}); }
  if(created && created.reason) return Response.json({error: String(created.reason).slice(0, 40)}, {headers:cors});
  const chans = (created && Array.isArray(created.channels)) ? created.channels : [];
  if(created && created.allowed === true && !chans.length) return Response.json({none:true}, {headers:cors});
  const sid = created && created.sessionId ? String(created.sessionId) : '';
  if(!/^[A-Za-z0-9-]{10,64}$/.test(sid) || !chans.length) return Response.json({error:'bad_reply'}, {headers:cors});
  await env.DB.prepare(`INSERT OR IGNORE INTO clicks (sub_id, telegram_id, offer_id, payout_ngn, status, network) VALUES (?,?,?,?,?,?)`).bind('jg_' + sid, t.uid, 'joingram', JOINGRAM_REWARD, 'pending', 'JoinGram').run();
  const channels = chans.map(c => ({ title: String(c.title || 'Channel'), link: c.username ? 'https://t.me/' + c.username : (c.inviteHash ? 'https://t.me/+' + c.inviteHash : '') })).filter(c => c.link);
  return Response.json({ ok:true, sessionId: sid, channels, ttl: created.ttlMinutes || 30 }, {headers:cors});
}
async function userJoingramVerify(req, env, cors){
  const t = await taskUser(req, env, cors); if(t.err) return t.err;
  if(!env.JOINGRAM_API_KEY) return Response.json({error:'not_configured'}, {status:503, headers:cors});
  const { sessionId } = await req.json().catch(() => ({}));
  const sid = String(sessionId || '');
  if(!/^[A-Za-z0-9-]{10,64}$/.test(sid)) return Response.json({error:'invalid'}, {status:400, headers:cors});
  const row = await env.DB.prepare(`SELECT status FROM clicks WHERE sub_id=? AND telegram_id=? AND network='JoinGram'`).bind('jg_' + sid, t.uid).first();
  if(!row) return Response.json({error:'not_found'}, {status:404, headers:cors});
  if(row.status !== 'pending') return Response.json({status:'already'}, {headers:cors});
  let res;
  try {
    const r = await fetch(JOINGRAM_API + '/v1/provider/join-sessions/' + sid + '/confirm', { method:'POST', headers:{ 'Authorization': 'Bearer ' + env.JOINGRAM_API_KEY } });
    res = await r.json();
  } catch(e) { return Response.json({status:'error'}, {headers:cors}); }
  if(res && res.reason === 'JOIN_SESSION_EXPIRED'){
    await env.DB.prepare(`UPDATE clicks SET status='expired' WHERE sub_id=? AND status='pending'`).bind('jg_' + sid).run();
    return Response.json({status:'expired'}, {headers:cors});
  }
  if(res && res.allowed === true){
    const f = await env.DB.prepare(`UPDATE clicks SET status='credited', credited_at=datetime('now') WHERE sub_id=? AND status='pending'`).bind('jg_' + sid).run();
    if(!f.meta || f.meta.changes !== 1) return Response.json({status:'already'}, {headers:cors});
    try { await addHold(env, t.uid, JOINGRAM_REWARD, 'joingram', 'join', 'jgh_' + sid, JOINGRAM_HOLD_HOURS, ''); } catch(e) {}
    return Response.json({status:'paid', amount: JOINGRAM_REWARD}, {headers:cors});
  }
  if(res && Array.isArray(res.missingChannels)) return Response.json({status:'missing'}, {headers:cors});
  return Response.json({status:'error'}, {headers:cors});
}

async function userLinkniStart(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  const u = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(uid).first();
  if(!u) return Response.json({error:'no_user'}, {status:404, headers:cors});
  if(u.banned) return Response.json({error:'banned'}, {status:403, headers:cors});

  // Letters and digits only, so it cannot clash with Linkni's x_<sell>_<code> format
  const code = 'u' + uid + 'k' + crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  const ins = await env.DB.prepare(
    `INSERT INTO linkni_attempts (sub_code, owner_id)
     SELECT ?,?
     WHERE (SELECT COUNT(*) FROM linkni_attempts WHERE owner_id=? AND paid_at IS NOT NULL AND paid_at >= date('now')) < ?
       AND (SELECT COUNT(*) FROM linkni_attempts WHERE owner_id=? AND created_at >= date('now')) < ?
       AND NOT EXISTS (SELECT 1 FROM linkni_attempts WHERE owner_id=? AND created_at > datetime('now', ?))`
  ).bind(code, uid, uid, LINKNI_DAILY_LIMIT, uid, LINKNI_DAILY_LIMIT * 3, uid, '-' + LINKNI_GAP_SECONDS + ' seconds').run();

  if(!ins.meta || ins.meta.changes === 0){
    const p = await env.DB.prepare(`SELECT COUNT(*) c FROM linkni_attempts WHERE owner_id=? AND paid_at IS NOT NULL AND paid_at >= date('now')`).bind(uid).first();
    const s = await env.DB.prepare(`SELECT COUNT(*) c FROM linkni_attempts WHERE owner_id=? AND created_at >= date('now')`).bind(uid).first();
    if((p?.c || 0) >= LINKNI_DAILY_LIMIT || (s?.c || 0) >= LINKNI_DAILY_LIMIT * 3) return Response.json({error:'limit'}, {status:429, headers:cors});
    const t = await env.DB.prepare(`SELECT CAST(strftime('%s', MAX(created_at)) AS INTEGER) + ? - CAST(strftime('%s','now') AS INTEGER) w FROM linkni_attempts WHERE owner_id=?`).bind(LINKNI_GAP_SECONDS, uid).first();
    return Response.json({error:'wait', seconds: Math.max(1, t?.w || LINKNI_GAP_SECONDS)}, {status:429, headers:cors});
  }
  const paid = await env.DB.prepare(`SELECT COUNT(*) c FROM linkni_attempts WHERE owner_id=? AND paid_at IS NOT NULL AND paid_at >= date('now')`).bind(uid).first();
  return Response.json({ok:true, url: LINKNI_APP + '?startapp=x_' + LINKNI_SELL_CODE + '_' + code, left: Math.max(0, LINKNI_DAILY_LIMIT - (paid?.c || 0))}, {headers:cors});
}

async function userSync(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  await env.DB.prepare(`INSERT INTO users (telegram_id,username,first_name) VALUES (?,?,?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, first_name=excluded.first_name`).bind(uid, v.user.username||null, v.user.first_name||null).run();
  const sp = v.startParam;
  if(sp && sp !== String(uid)){
    if(/^\d+$/.test(sp)){
      const refId = parseInt(sp, 10);
      const exists = await env.DB.prepare(`SELECT 1 FROM referrals WHERE referee_id=?`).bind(uid).first();
      if(!exists && refId !== uid){
        const referrer = await env.DB.prepare(`SELECT 1 FROM users WHERE telegram_id=?`).bind(refId).first();
        if(referrer){
          const expiresAt = new Date(Date.now() + 365*DAY).toISOString();
          await env.DB.prepare(`INSERT INTO referrals (referrer_id,referee_id,expires_at) VALUES (?,?,?)`).bind(refId, uid, expiresAt).run();
        }
      }
    }
  }
  return Response.json({ok:true}, {headers:cors});
}

async function userMe(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  const u = await env.DB.prepare(`SELECT * FROM users WHERE telegram_id=?`).bind(uid).first();
  if(u && u.banned) return Response.json({error:'banned'}, {status:403, headers:cors});
  await releaseHolds(env, uid);
  const [u2, w, refs, hist, unread] = await Promise.all([
    env.DB.prepare(`SELECT * FROM users WHERE telegram_id=?`).bind(uid).first(),
    env.DB.prepare(`SELECT * FROM wallets WHERE telegram_id=?`).bind(uid).first(),
    env.DB.prepare(`SELECT activated, COUNT(*) c FROM referrals WHERE referrer_id=? GROUP BY activated`).bind(uid).all(),
    env.DB.prepare(`SELECT delta,reason,network,created_at FROM ledger WHERE owner_id=? ORDER BY id DESC LIMIT 30`).bind(uid).all(),
    env.DB.prepare(`SELECT COUNT(*) c FROM messages m WHERE NOT EXISTS (SELECT 1 FROM message_reads r WHERE r.message_id=m.id AND r.reader_id=?)`).bind(uid).first()
  ]);
  const pendRow = await env.DB.prepare(`SELECT COALESCE(SUM(amount),0) s FROM holds WHERE owner_id=? AND status='pending'`).bind(uid).first();
  const ggRow = await env.DB.prepare(`SELECT COUNT(*) c FROM gg_user_tasks WHERE owner_id=? AND started_at >= date('now')`).bind(uid).first();
  const chanRow = await env.DB.prepare(`SELECT 1 FROM channel_joins WHERE telegram_id=?`).bind(uid).first();
  const lkRow = await env.DB.prepare(`SELECT COUNT(*) c FROM linkni_attempts WHERE owner_id=? AND paid_at IS NOT NULL AND paid_at >= date('now')`).bind(uid).first();
  const rc = refs.results.reduce((a,r) => { a[r.activated?'qualified':'pending'] = r.c; return a; }, {});
  return Response.json({ uid, username: v.user.username||v.user.first_name, balance: u2?.balance ?? 0, earned_total: u2?.earned_total ?? 0, tasks_done: u2?.tasks_done ?? 0, streak: u2?.streak ?? 0, last_checkin: u2?.last_checkin ?? null, wallet: w || null, referrals: rc, history: hist.results, unread: unread?.c || 0, pending: pendRow?.s || 0, gg_left: Math.max(0, GG_DAILY_LIMIT - (ggRow?.c || 0)), channel_joined: !!chanRow, linkni_left: Math.max(0, LINKNI_DAILY_LIMIT - (lkRow?.c || 0)) }, {headers:cors});
}

async function userCheckin(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  const u = await env.DB.prepare(`SELECT streak,last_checkin, banned FROM users WHERE telegram_id=?`).bind(uid).first();
  if(u?.banned) return Response.json({error:'banned'}, {status:403, headers:cors});
  const day = todayUtc();
  if(u?.last_checkin === day) return Response.json({error:'already'}, {status:409, headers:cors});
  let streak = (u?.last_checkin === yestUtc()) ? (u.streak||0) : 0; 
  streak = streak >= 7 ? 1 : streak + 1;
  const amount = streak === 7 ? 52.0 : 13.0;
  try {
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO checkins (telegram_id,day,amount) VALUES (?,?,?)`).bind(uid, day, amount),
        env.DB.prepare(`UPDATE users SET streak=?,last_checkin=?,balance=balance+?,earned_total=earned_total+? WHERE telegram_id=?`).bind(streak, day, amount, amount, uid),
        env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(uid, amount, 'checkin', 'chk_'+day, 'Check-in')
      ]);
  } catch(e) { return Response.json({error:'already'}, {status:409, headers:cors}); }
  await checkReferralActivation(env, uid);
  return Response.json({ok:true, amount, streak}, {headers:cors});
}

async function userWallet(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const {bankName, acctNum, acctName} = await req.json().catch(()=>({}));
  if(!bankName || !/^\d{10}$/.test(acctNum||'') || !acctName) return Response.json({error:'invalid'}, {status:400, headers:cors});
  await env.DB.prepare(`INSERT INTO wallets (telegram_id,bank_name,acct_num,acct_name,updated_at) VALUES (?,?,?,?,datetime('now')) ON CONFLICT(telegram_id) DO UPDATE SET bank_name=excluded.bank_name, acct_num=excluded.acct_num, acct_name=excluded.acct_name, updated_at=datetime('now')`).bind(v.user.id, bankName, acctNum, acctName).run();
  return Response.json({ok:true}, {headers:cors});
}

async function userWithdraw(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const uid = v.user.id;
  await releaseHolds(env, uid);
  const u = await env.DB.prepare(`SELECT balance, banned FROM users WHERE telegram_id=?`).bind(uid).first();
  if(u?.banned) return Response.json({error:'banned'}, {status:403, headers:cors});
  const w = await env.DB.prepare(`SELECT * FROM wallets WHERE telegram_id=?`).bind(uid).first();
  if(!w || !w.acct_num) return Response.json({error:'wallet'}, {status:400, headers:cors});
  if((u?.balance||0) < 2000) return Response.json({error:'min'}, {status:400, headers:cors});
  const open = await env.DB.prepare(`SELECT id FROM payouts WHERE owner_id=? AND status='requested'`).bind(uid).first();
  if(open) return Response.json({error:'pending'}, {status:409, headers:cors});
  const amount = u.balance; 
  const id = crypto.randomUUID(); 
  const ref = await env.DB.prepare(`SELECT referrer_id FROM referrals WHERE referee_id=? AND activated=1 AND expires_at > datetime('now')`).bind(uid).first();
  const batchResult = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET balance=balance-? WHERE telegram_id=? AND balance>=?`).bind(amount, uid, amount),
    env.DB.prepare(`INSERT INTO payouts (id,owner_id,amount_ngn,cycle_date,referrer_id) VALUES (?,?,?,?,?)`).bind(id, uid, amount, todayUtc(), ref?.referrer_id || null),
    env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(uid, -amount, 'withdraw_requested', id, 'Withdrawal')
  ]);
  if (batchResult[0].meta.changes === 0) return Response.json({error:'insufficient_funds'}, {status:400, headers:cors});
  return Response.json({ok:true, amount}, {headers:cors});
}

async function userMessages(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const rows = await env.DB.prepare(`SELECT id,title,body,created_at FROM messages ORDER BY created_at DESC LIMIT 30`).all();
  return Response.json({messages: rows.results}, {headers:cors});
}
async function userMessagesRead(req, env, cors){
  const v = await authUser(req, env); if(!v) return Response.json({error:'auth'}, {status:401, headers:cors});
  const msgs = await env.DB.prepare(`SELECT id FROM messages`).all();
  for(const m of msgs.results){ await env.DB.prepare(`INSERT OR IGNORE INTO message_reads (message_id,reader_id) VALUES (?,?)`).bind(m.id, v.user.id).run(); }
  return Response.json({ok:true}, {headers:cors});
}

async function adminLogin(req, env, cors){
  const body = await req.json().catch(()=>({}));
  if(body.password !== env.ADMIN_PASSWORD) return Response.json({error:'auth'}, {status:401, headers:cors});
  const payload = btoa(JSON.stringify({role:'admin', exp: Date.now()+86400000}));
  const sig = await signStr(env.ADMIN_SECRET, payload);
  return Response.json({token: payload+'.'+sig}, {headers:cors});
}

async function adminStats(env, cors){
  const [users, credited, paid, pending, balances] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) c FROM users`).first(),
    env.DB.prepare(`SELECT COALESCE(SUM(earned_total),0) s FROM users`).first(),
    env.DB.prepare(`SELECT COALESCE(SUM(amount_ngn),0) s, COUNT(*) c FROM payouts WHERE status='paid'`).first(),
    env.DB.prepare(`SELECT COALESCE(SUM(amount_ngn),0) s, COUNT(*) c FROM payouts WHERE status='requested'`).first(),
    env.DB.prepare(`SELECT COALESCE(SUM(balance),0) s FROM users`).first()
  ]);
  const totalCredited = credited?.s || 0; const totalPaid = paid?.s || 0; const pendingPaid = pending?.s || 0; const balanceHeld = balances?.s || 0;
  return Response.json({ totalUsers: users?.c || 0, totalCredited, totalPaid, totalPaidCount: paid?.c || 0, pendingPayouts: pendingPaid, pendingCount: pending?.c || 0, currentBalance: balanceHeld, platformNet: totalCredited - totalPaid - pendingPaid - balanceHeld }, {headers:cors});
}

async function adminUsers(req, env, url, cors){
  const page = Math.max(1, parseInt(url.searchParams.get('page')||'1',10)); const q = (url.searchParams.get('q')||'').trim(); const limit = 100, offset = (page-1)*limit;
  let where = '', params = [];
  if(q){ where = `WHERE (username LIKE ? OR CAST(telegram_id AS TEXT) LIKE ?)`; params = ['%'+q+'%', '%'+q+'%']; }
  const rows = await env.DB.prepare(`SELECT telegram_id,username,first_name,balance,earned_total,tasks_done,banned FROM users ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all();
  const total = await env.DB.prepare(`SELECT COUNT(*) c FROM users ${where}`).bind(...params).first();
  return Response.json({users: rows.results, page, pages: Math.ceil((total?.c||0)/limit)||1}, {headers:cors});
}

async function adminBan(req, env, cors){
  const {telegram_id, banned} = await req.json().catch(()=>({}));
  if(!telegram_id) return Response.json({error:'invalid'}, {status:400, headers:cors});
  await env.DB.prepare(`UPDATE users SET banned=? WHERE telegram_id=?`).bind(banned?1:0, telegram_id).run();
  return Response.json({ok:true}, {headers:cors});
}

async function adminDelete(req, env, cors){
  const {telegram_id} = await req.json().catch(()=>({}));
  if(!telegram_id) return Response.json({error:'invalid'}, {status:400, headers:cors});
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM wallets WHERE telegram_id=?`).bind(telegram_id),
    env.DB.prepare(`DELETE FROM holds WHERE owner_id=?`).bind(telegram_id),
    env.DB.prepare(`DELETE FROM gg_user_tasks WHERE owner_id=?`).bind(telegram_id),
    env.DB.prepare(`DELETE FROM channel_joins WHERE telegram_id=?`).bind(telegram_id),
    env.DB.prepare(`DELETE FROM linkni_attempts WHERE owner_id=?`).bind(telegram_id),
    env.DB.prepare(`DELETE FROM checkins WHERE telegram_id=?`).bind(telegram_id),
    env.DB.prepare(`DELETE FROM referrals WHERE referrer_id=? OR referee_id=?`).bind(telegram_id, telegram_id),
    env.DB.prepare(`DELETE FROM users WHERE telegram_id=?`).bind(telegram_id)
  ]);
  return Response.json({ok:true}, {headers:cors});
}

async function adminPayouts(env, cors){
  const rows = await env.DB.prepare(`SELECT p.id,p.owner_id as telegram_id,p.amount_ngn,p.status,p.created_at, u.username, u.first_name, w.bank_name, w.acct_num, w.acct_name FROM payouts p LEFT JOIN users u ON u.telegram_id=p.owner_id LEFT JOIN wallets w ON w.telegram_id=p.owner_id ORDER BY p.created_at DESC LIMIT 200`).all();
  return Response.json({payouts: rows.results}, {headers:cors});
}

async function adminPayoutAction(req, env, cors){
  const {id, status} = await req.json().catch(()=>({}));
  if(!id || !['paid','rejected'].includes(status)) return Response.json({error:'invalid'}, {status:400, headers:cors});
  const p = await env.DB.prepare(`SELECT * FROM payouts WHERE id=?`).bind(id).first();
  if(!p) return Response.json({error:'not_found'}, {status:404, headers:cors});
  if(p.status !== 'requested') return Response.json({error:'already_processed'}, {status:409, headers:cors});
  if(status === 'paid'){
    await env.DB.batch([
      env.DB.prepare(`UPDATE payouts SET status='paid', paid_at=datetime('now') WHERE id=?`).bind(id),
      env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(p.owner_id, 0, 'payout_paid', id, 'Payout')
    ]);
  } else {
    await env.DB.batch([
      env.DB.prepare(`UPDATE payouts SET status='rejected', rejected_at=datetime('now') WHERE id=?`).bind(id),
      env.DB.prepare(`UPDATE users SET balance=balance+? WHERE telegram_id=?`).bind(p.amount_ngn, p.owner_id),
      env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(p.owner_id, p.amount_ngn, 'payout_refunded', id, 'Refund')
    ]);
  }
  return Response.json({ok:true}, {headers:cors});
}

async function adminMessagesList(env, cors){
  const rows = await env.DB.prepare(`SELECT id,title,body,created_at FROM messages ORDER BY created_at DESC LIMIT 100`).all();
  return Response.json({messages: rows.results}, {headers:cors});
}
async function adminMessageSend(req, env, cors){
  const {title, body} = await req.json().catch(()=>({}));
  if(!body) return Response.json({error:'invalid'}, {status:400, headers:cors});
  await env.DB.prepare(`INSERT INTO messages (id,title,body) VALUES (?,?,?)`).bind(crypto.randomUUID(), title||'Update', body).run();
  return Response.json({ok:true}, {headers:cors});
}

/* ============ POSTBACK ============ */
async function postback(req, env){
  const url = new URL(req.url);
  const ip = req.headers.get('CF-Connecting-IP') || '';

  // Log the query WITHOUT the secret
  const safeParams = new URLSearchParams(url.search);
  safeParams.delete('secret');
  const safeQuery = '?' + safeParams.toString();
  const log = status => env.DB.prepare(`INSERT INTO postback_log (query,ip,status) VALUES (?,?,?)`).bind(safeQuery, ip, status).run();

  // CLEANADS reward callback (GET). CleanAds adds imp_id, placement_id, user_id, ts, user_verified and sig itself.
  if (url.searchParams.has('imp_id') && url.searchParams.has('placement_id') && url.searchParams.has('sig')) {
    const secret = env.CLEANADS_CALLBACK_SECRET;
    if (!secret) { await log('cleanads_no_secret'); return new Response('server not configured', {status:503}); }
    const impId = String(url.searchParams.get('imp_id') || '');
    const userIdRaw = String(url.searchParams.get('user_id') || '');
    const ts = String(url.searchParams.get('ts') || '');
    const sig = String(url.searchParams.get('sig') || '').toLowerCase();
    if (!impId || !ts || !sig) { await log('cleanads_missing_params'); return new Response('missing params', {status:400}); }
    const expected = await signStr(secret, impId + ':' + userIdRaw + ':' + ts);
    let diff = expected.length ^ sig.length;
    for (let k = 0; k < expected.length && k < sig.length; k++) diff |= expected.charCodeAt(k) ^ sig.charCodeAt(k);
    if (diff !== 0) { await log('cleanads_bad_sig'); return new Response('bad signature', {status:403}); }
    if (Math.abs(Date.now() / 1000 - Number(ts)) > 3600) { await log('cleanads_stale'); return new Response('stale', {status:403}); }
    if (url.searchParams.get('user_verified') !== '1') { await log('cleanads_not_verified'); return new Response('ok'); }
    if (!/^\d+$/.test(userIdRaw)) { await log('cleanads_bad_user'); return new Response('ok'); }
    const caid = parseInt(userIdRaw, 10);
    const causer = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(caid).first();
    if (!causer) { await log('cleanads_no_user'); return new Response('ok'); }
    if (causer.banned) { await log('cleanads_banned'); return new Response('ok'); }
    const caref = 'ca_' + impId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
    let cains;
    try {
      cains = await env.DB.prepare(
        `INSERT INTO ledger (owner_id,delta,reason,ref,network)
         SELECT ?,?,?,?,?
         WHERE NOT EXISTS (SELECT 1 FROM ledger WHERE reason='cleanads_ad' AND ref=?)`
      ).bind(caid, CLEANADS_REWARD, 'cleanads_ad', caref, 'CleanAds', caref).run();
    } catch (e) { await log('cleanads_error'); return new Response('ok'); }
    if (!cains.meta || cains.meta.changes === 0) { await log('cleanads_dup'); return new Response('ok'); }
    await env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+? WHERE telegram_id=?`).bind(CLEANADS_REWARD, CLEANADS_REWARD, caid).run();
    await log('cleanads_credited');
    return new Response('ok');
  }

  // 1. TEST PING (matches param names only, not any text in the URL)
  if (url.searchParams.has('test') || url.searchParams.has('test_user') || url.searchParams.get('debug') === '1') {
    await log('test_ping_ok');
    return new Response('ok');
  }

  // TAGDS reward URL (GET). Every call means one ad was watched.
  if (url.searchParams.get('network') === 'tagds') {
    const ts = env.TAGDS_POSTBACK_SECRET;
    if (!ts || url.searchParams.get('secret') !== ts) { await log('tagds_bad_secret'); return new Response('forbidden', {status:403}); }
    const data = Object.fromEntries(url.searchParams);
    if (req.method === 'POST') { try { Object.assign(data, await req.json()); } catch (e) {} }
    const pick = (...keys) => { for (const k of keys) { if (data[k] !== undefined && data[k] !== '') return String(data[k]); } return ''; };
    const tuid = pick('userId', 'userid', 'user_id', 'telegram_id');
    const uniq = pick('eventId', 'event_id', 'txid', 'tx_id', 'transactionId', 'transaction_id', 'taskId', 'task_id', 'id').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
    if (!/^\d+$/.test(tuid)) { await log('tagds_bad_params:' + Object.keys(data).filter(k => k !== 'secret').join(',').slice(0, 70)); return new Response('ok'); }
    const tid = parseInt(tuid, 10);
    const tuser = await env.DB.prepare(`SELECT banned FROM users WHERE telegram_id=?`).bind(tid).first();
    if (!tuser) { await log('tagds_no_user'); return new Response('ok'); }
    if (tuser.banned) { await log('tagds_banned'); return new Response('ok'); }
    const ref = uniq ? 'tgad_' + uniq : 'tgad_' + crypto.randomUUID();
    let ins;
    try {
      ins = await env.DB.prepare(
        `INSERT INTO ledger (owner_id,delta,reason,ref,network)
         SELECT ?,?,?,?,?
         WHERE NOT EXISTS (SELECT 1 FROM ledger WHERE owner_id=? AND reason='tagds_ad' AND created_at > datetime('now', ?))
           AND NOT EXISTS (SELECT 1 FROM ledger WHERE reason='tagds_ad' AND ref=?)`
      ).bind(tid, TAGDS_AD_REWARD, 'tagds_ad', ref, 'TagDS', tid, '-' + TAGDS_AD_GAP_SECONDS + ' seconds', ref).run();
    } catch (e) { await log('tagds_ad_error'); return new Response('ok'); }
    if (!ins.meta || ins.meta.changes === 0) { await log('tagds_ad_skipped'); return new Response('ok'); }
    await env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+? WHERE telegram_id=?`).bind(TAGDS_AD_REWARD, TAGDS_AD_REWARD, tid).run();
    await log('tagds_ad_credited');
    return new Response('ok');
  }

  // CPALEAD offerwall postback (GET). The amount is already in naira (CPAlead account currency).
  if (url.searchParams.get('network') === 'cpalead') {
    const cs = env.CPALEAD_POSTBACK_SECRET;
    const given = url.searchParams.get('secret') || url.searchParams.get('password') || '';
    if (!cs || given !== cs) { await log('cpalead_bad_secret'); return new Response('forbidden', {status:403}); }
    const subid = String(url.searchParams.get('subid') || '').trim();
    const leadId = String(url.searchParams.get('lead_id') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
    const cpay = parseFloat(url.searchParams.get('payout'));
    if (!/^\d+$/.test(subid)) { await log('cpalead_bad_subid'); return new Response('ok'); }
    if (!leadId) { await log('cpalead_missing_lead_id'); return new Response('bad', {status:400}); }
    if (!Number.isFinite(cpay) || cpay <= 0) { await log('cpalead_bad_amount:' + String(url.searchParams.get('payout') || '').slice(0, 20)); return new Response('ok'); }
    const cuid = parseInt(subid, 10);
    const camount = parseFloat(cpay.toFixed(4));
    const cuser = await env.DB.prepare(`SELECT 1 FROM users WHERE telegram_id=?`).bind(cuid).first();
    if (!cuser) { await log('cpalead_no_user'); return new Response('ok'); }
    const ckey = 'cpa_' + leadId;
    const cseen = await env.DB.prepare(`SELECT 1 FROM clicks WHERE sub_id=? OR txid=?`).bind(ckey, ckey).first();
    if (cseen) { await log('cpalead_dup'); return new Response('ok'); }
    try {
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO clicks (sub_id, telegram_id, offer_id, payout_ngn, status, txid, network) VALUES (?,?,?,?,?,?,?)`).bind(ckey, cuid, String(url.searchParams.get('campaign_id') || 'CPAlead').slice(0, 40), camount, 'credited', ckey, 'CPAlead'),
        env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+?, tasks_done=tasks_done+1 WHERE telegram_id=?`).bind(camount, camount, cuid),
        env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(cuid, camount, 'offer_cpalead', ckey, 'CPAlead')
      ]);
    } catch (e) { await log('cpalead_db_error_or_dup'); return new Response('ok'); }
    await checkReferralActivation(env, cuid);
    await log('cpalead_credited');
    return new Response('ok');
  }

  // LINKNI webhook (POST with a JSON body). Must be handled before JSON postbacks are ignored.
  if (url.searchParams.get('network') === 'linkni') {
    const ls = env.LINKNI_POSTBACK_SECRET;
    if (!ls || url.searchParams.get('secret') !== ls) { await log('linkni_bad_secret'); return new Response('forbidden', {status:403}); }
    let body = null;
    try { body = await req.json(); } catch (e) {}
    if (!body) { await log('linkni_bad_body'); return new Response('ok'); }

    const status = String(body.status || '');
    if (status !== 'subscribed') { await log('linkni_' + (status || 'nostatus').replace(/[^a-z_]/gi, '').slice(0, 24)); return new Response('ok'); }
    const subCode = String(body.sub_code || '');
    const luid = parseInt(body.user_id, 10);
    if (!subCode || !Number.isFinite(luid)) { await log('linkni_bad_fields'); return new Response('ok'); }
    if (body.sell_code && String(body.sell_code) !== LINKNI_SELL_CODE) { await log('linkni_bad_sell_code'); return new Response('ok'); }

    // Pay once: only a real attempt created by our app, for this user, and only the first time
    const flip = await env.DB.prepare(`UPDATE linkni_attempts SET paid_at=datetime('now'), status='subscribed' WHERE sub_code=? AND owner_id=? AND paid_at IS NULL AND created_at > datetime('now','-1 day')`).bind(subCode, luid).run();
    if (!flip.meta || flip.meta.changes === 0) { await log('linkni_no_attempt_or_dup'); return new Response('ok'); }
    try {
      await env.DB.batch([
        env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+?, tasks_done=tasks_done+1 WHERE telegram_id=?`).bind(LINKNI_REWARD, LINKNI_REWARD, luid),
        env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(luid, LINKNI_REWARD, 'offer_linkni', subCode, 'Linkni')
      ]);
    } catch (e) {
      await env.DB.prepare(`UPDATE linkni_attempts SET paid_at=NULL WHERE sub_code=?`).bind(subCode).run();
      await log('linkni_db_error'); return new Response('ok');
    }
    await checkReferralActivation(env, luid);
    await log('linkni_credited');
    return new Response('ok');
  }

  // 2. JSON postbacks (MoneyRain etc.) are ignored
  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    await log('json_postback_ignored');
    return new Response('ok');
  }

  // 3. Merge URL params + POST form data
  const q = Object.fromEntries(url.searchParams);
  if (req.method === 'POST') {
    const formData = await req.formData().catch(() => null);
    if (formData) { for (const [key, value] of formData.entries()) q[key] = value; }
  }

  // ===== GOLDEN GOOSE (300 held 72h in the first week, then 250 held 24h) =====
  if (q.network === 'goldengoose') {
    const gs = env.GOLDENGOOSE_POSTBACK_SECRET;
    if (!gs || q.secret !== gs) { await log('gg_bad_secret'); return new Response('forbidden', {status:403}); }

    if (!/^\d+$/.test(String(q.p1 || ''))) { await log('gg_bad_p1'); return new Response('ok'); }
    const guid = parseInt(q.p1, 10);
    const off = ggOffer(q.p2);
    if (!off) { await log('gg_bad_offer'); return new Response('ok'); }
    const guser = await env.DB.prepare(`SELECT (created_at > datetime('now','-7 days')) w FROM users WHERE telegram_id=?`).bind(guid).first();
    const wk1 = !!(guser && guser.w == 1);
    if (!guser) { await log('gg_no_user'); return new Response('ok'); }

    const evt = String(q.event || '').toLowerCase();
    if (GG_CANCEL_EVENTS.includes(evt)) {
      await env.DB.prepare(`UPDATE holds SET status='cancelled' WHERE owner_id=? AND source='gg' AND offer_code=? AND status='pending'`).bind(guid, off.code).run();
      await log('gg_cancelled');
      return new Response('ok');
    }

    const eventId = String(q.event_id || '').trim();
    if (!eventId) { await log('gg_missing_event_id'); return new Response('bad', {status:400}); }

    // One payment per user per offer: only the first conversion flips completed_at
    await env.DB.prepare(`INSERT OR IGNORE INTO gg_user_tasks (owner_id, offer_code, started_at) VALUES (?,?,'1970-01-01 00:00:00')`).bind(guid, off.code).run();
    const flip = await env.DB.prepare(`UPDATE gg_user_tasks SET completed_at=datetime('now') WHERE owner_id=? AND offer_code=? AND completed_at IS NULL`).bind(guid, off.code).run();
    if (!flip.meta || flip.meta.changes === 0) { await log('gg_dup_offer'); return new Response('ok'); }

    try {
      await env.DB.prepare(`INSERT INTO holds (owner_id, amount, source, offer_code, ref, release_at, note) VALUES (?,?,?,?,?, datetime('now', ?), ?)`)
        .bind(guid, wk1 ? GG_REWARD_WEEK1 : GG_REWARD_LATER, 'gg', off.code, 'gg_' + eventId, '+' + (wk1 ? GG_HOLD_WEEK1 : GG_HOLD_LATER) + ' hours', 'event=' + evt + ';profit=' + String(q.profit || '') + ';wk1=' + (wk1 ? 1 : 0)).run();
    } catch (e) { await log('gg_dup_event'); return new Response('ok'); }
    await log('gg_held');
    return new Response('ok');
  }

  // ===== MONETAG =====
  if (q.estimated_price !== undefined) {
    const secret = env.MONETAG_SECRET || 'MonetagSecret123';
    if (q.secret !== secret) { await log('monetag_bad_secret'); return new Response('forbidden', {status:403}); }
    if (q.reward_event_type !== 'valued') { await log('monetag_non_valued_ignored'); return new Response('ok'); }
    if (!q.ymid) { await log('monetag_missing_ymid'); return new Response('bad', {status:400}); }

    if (!/^\d+$/.test(String(q.telegram_id || ''))) { await log('monetag_bad_telegram_id'); return new Response('ok'); }
    const telegramId = parseInt(q.telegram_id, 10);

    const price = parseFloat(q.estimated_price);
    if (!Number.isFinite(price) || price <= 0) { await log('monetag_bad_amount'); return new Response('ok'); }
    const amount = MONETAG_REWARD; // flat naira per view

    const user = await env.DB.prepare(`SELECT 1 FROM users WHERE telegram_id=?`).bind(telegramId).first();
    if (!user) { await log('monetag_no_user'); return new Response('ok'); }

    const seen = await env.DB.prepare(`SELECT 1 FROM clicks WHERE txid=?`).bind(q.ymid).first();
    if (seen) { await log('monetag_dup'); return new Response('ok'); }
    if (String(q.ymid).includes('_pop_')) {
      const recent = await env.DB.prepare(`SELECT 1 FROM ledger WHERE owner_id=? AND reason='offer_monetag' AND created_at > datetime('now', ?)`).bind(telegramId, '-' + MONETAG_POP_GAP_SECONDS + ' seconds').first();
      if (recent) { await log('monetag_pop_gap'); return new Response('ok'); }
    }

    try {
      // clicks insert goes first: if sub_id already exists it throws and the whole batch rolls back
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO clicks (sub_id, telegram_id, offer_id, payout_ngn, status, txid, network) VALUES (?,?,?,?,?,?,?)`).bind(q.ymid, telegramId, 'Monetag', amount, 'credited', q.ymid, 'Monetag'),
        env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+?, tasks_done=tasks_done+1 WHERE telegram_id=?`).bind(amount, amount, telegramId),
        env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(telegramId, amount, 'offer_monetag', q.ymid, 'Monetag')
      ]);
    } catch (e) { await log('monetag_db_error_or_dup'); return new Response('ok'); }

    await checkReferralActivation(env, telegramId);
    await log('monetag_credited');
    return new Response('ok');
  }

  // ===== OTHER NETWORKS (Adslab, Offerwallapi, PubCrypto) =====
  const sub1 = q.sub1 || q.subId || q.userid || q.userId || q.uid || q.telegram_id;
  const payout = q.payout || q.amount || q.reward || q.reward_pb;
  const txid = q.txid || q.transId || q.transaction_id;
  if (!sub1 || payout === undefined || !txid) { await log('bad_params'); return new Response('bad', {status:400}); }

  let telegramId = null;
  if (/^\d+$/.test(sub1)) { telegramId = parseInt(sub1, 10); }
  else {
    const c = await env.DB.prepare(`SELECT telegram_id FROM clicks WHERE sub_id=?`).bind(sub1).first();
    if (c) telegramId = c.telegram_id;
  }
  if (!telegramId) { await log('no_user'); return new Response('ok'); }

  const user = await env.DB.prepare(`SELECT 1 FROM users WHERE telegram_id=?`).bind(telegramId).first();
  if (!user) { await log('no_user'); return new Response('ok'); }

  let networkName = 'Unknown';
  if (q.uid) networkName = 'Adslab';
  else if (q.subId && q.reward_pb !== undefined) networkName = 'PubCrypto';
  else if (q.subId && q.reward !== undefined) networkName = 'Offerwallapi';

  const amount = parseFloat(parseFloat(payout).toFixed(4));
  if (!Number.isFinite(amount) || amount <= 0) { await log('bad_amount'); return new Response('ok'); }

  // Duplicate check BEFORE crediting (fixes double-credit on retries)
  const dup = await env.DB.prepare(`SELECT 1 FROM ledger WHERE ref=? AND network=? AND reason='offer_credit'`).bind(String(txid), networkName).first();
  if (dup) { await log(`dup_${networkName}`); return new Response('ok'); }

  try {
    await env.DB.batch([
      env.DB.prepare(`UPDATE users SET balance=balance+?, earned_total=earned_total+?, tasks_done=tasks_done+1 WHERE telegram_id=?`).bind(amount, amount, telegramId),
      env.DB.prepare(`INSERT INTO ledger (owner_id,delta,reason,ref,network) VALUES (?,?,?,?,?)`).bind(telegramId, amount, 'offer_credit', String(txid), networkName),
      env.DB.prepare(`INSERT INTO clicks (sub_id, telegram_id, offer_id, payout_ngn, status, txid, network) VALUES (?,?,?,?,?,?,?) ON CONFLICT(sub_id) DO UPDATE SET status='credited', network=excluded.network`).bind(String(txid), telegramId, networkName, amount, 'credited', String(txid), networkName)
    ]);
    await checkReferralActivation(env, telegramId);
    await log(`credited_${networkName}`);
  } catch (e) { await log('db_error'); }

  return new Response('ok');
}
