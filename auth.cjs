'use strict';
const {createHash, createHmac, randomBytes} = require('node:crypto');
const {isIP} = require('node:net');
const path = require('node:path');
const createModels = require('./src/skins.js');

const callback = '/api/auth/google/callback';
const issuer = 'https://accounts.google.com';
const week = 7 * 24 * 3600;
const random = () => randomBytes(32).toString('hex');
const hash = value => createHash('sha256').update(value).digest('hex');

const models = createModels();
const presetSignatures = new Set(Object.values(models.presets).map(m => hash(models.signature(m))));

function validRoster(s) {
  const {characters,appearances,playerId,story,queue,friends,nextPerson,nextLook} = s;
  if (!characters || !appearances || typeof characters !== 'object' || typeof appearances !== 'object' ||
      Array.isArray(characters) || Array.isArray(appearances) || !Array.isArray(queue) ||
      !Number.isSafeInteger(nextPerson) || nextPerson >= 1000000 ||
      !Number.isSafeInteger(nextLook) || nextLook <= 0 ||
      !Object.keys(appearances).every(k=>/^u[1-9]\d*$/.test(k) && Number(k.slice(1)) < nextLook)) return false;
  if(s.presetActions!==undefined){
    try { models.presetActions(s.presetActions); } catch { return false; }
  }
  const roles = [...friends.map(f=>f?.id), ...queue];
  if (playerId !== null) roles.push(playerId);
  if (!characters[1] || playerId === 1 || queue.includes(1) || !!story !== (playerId !== null) ||
      story && (story.friend === 1 || !friends.some(f=>f?.id === story.friend)) ||
      new Set(roles).size !== roles.length || !roles.every(id=>Number.isInteger(id) && characters[id])) return false;
  const looks = new Set(), names = new Set();
  for (const [id,c] of Object.entries(characters)) {
    if (!Number.isSafeInteger(c?.id) || c.id<0 || c.id>=nextPerson || String(c.id)!==id ||
        typeof c.look!=='string' || !(Object.hasOwn(models.presets,c.look) || Object.hasOwn(appearances,c.look)) ||
        looks.has(c.look) || names.has(c.name)) return false;
    try { if (models.readName(c.name)!==c.name) return false; } catch { return false; }
    looks.add(c.look);
    names.add(c.name);
  }
  return true;
}

function googleProvider(client, secret, redirect, request) {
  const {createRemoteJWKSet, customFetch, jwtVerify} = require('jose');
  const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), {
    [customFetch]: request
  });
  return async (code, pending) => {
    const res = await request('https://oauth2.googleapis.com/token', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({
        grant_type:'authorization_code', client_id:client, client_secret:secret,
        code, redirect_uri:redirect, code_verifier:pending.verifier
      })
    });
    if (!res.ok) throw Error('Google 换码失败');
    const {id_token} = await res.json();
    const {payload:user} = await jwtVerify(id_token, keys, {
      algorithms:['RS256'], issuer:[issuer, 'accounts.google.com'], audience:client,
      requiredClaims:['sub', 'exp', 'iat', 'nonce'], maxTokenAge:'10m', clockTolerance:10
    });
    if (user.nonce !== pending.nonce || typeof user.sub !== 'string' || !/^[!-~]{1,255}$/.test(user.sub) ||
        (user.azp !== undefined && user.azp !== client)) throw Error('Google 身份校验失败');
    return user;
  };
}

function createAuth({env, dataDir, onRevoke, request = fetch}) {
  const {AUTH_ORIGIN:origin, AUTH_SECRET:secret, GOOGLE_CLIENT_ID:client, GOOGLE_CLIENT_SECRET:clientSecret} = env;
  const required = env.REQUIRE_GOOGLE === '1';
  const site = URL.canParse(origin) ? new URL(origin) : null;
  const secure = site?.protocol === 'https:';
  const local = site?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname);
  const enabled = !!(site && site.origin === origin && (secure || local) &&
    secret?.length >= 32 && client && clientSecret);
  if (required && !enabled) throw Error('已要求联机登录，请先完整配置 Google 登录和 AUTH_ORIGIN');
  const matches = req => enabled && req.headers.host === site.host;
  const prefix = secure ? '__Host-tide-' : 'tide-';
  const redirect = origin + callback;
  const pending = new Map(), limits = new Map();
  const uploads = new Map();
  let db, lookup, identify, cleanup;
  if (enabled) {
    identify = googleProvider(client, clientSecret, redirect, request);
    const {DatabaseSync} = require('node:sqlite');
    db = new DatabaseSync(path.join(dataDir, 'accounts.sqlite'));
    db.exec(
      'CREATE TABLE IF NOT EXISTS accounts(identity TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE);' +
      'CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(owner),' +
      ' label TEXT NOT NULL, expires INTEGER NOT NULL);' +
      'CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);' +
      'CREATE TABLE IF NOT EXISTS islands(owner TEXT PRIMARY KEY REFERENCES accounts(owner),' +
      ' revision INTEGER NOT NULL, state TEXT NOT NULL);' +
      'CREATE TABLE IF NOT EXISTS characters(owner TEXT NOT NULL REFERENCES accounts(owner),' +
      ' id TEXT NOT NULL, model TEXT NOT NULL, visual TEXT, PRIMARY KEY(owner,id));'
    );
    if (!db.prepare('PRAGMA table_info(characters)').all().some(c=>c.name==='visual'))
      db.exec('ALTER TABLE characters ADD COLUMN visual TEXT');
    lookup = db.prepare('SELECT id,owner,label,expires FROM sessions WHERE id=? AND expires>?');
    const expire = db.prepare('DELETE FROM sessions WHERE expires<=?');
    cleanup = setInterval(() => {
      const now = Date.now();
      for (const map of [pending, limits, uploads]) {
        for (const [key, row] of map) if (row.expires <= now) map.delete(key);
      }
      try { expire.run(now); } catch { console.error('无法清理过期登录会话'); }
    }, 60000);
    cleanup.unref();
  }

  function readCookie(req, name) {
    const start = prefix + name + '=';
    return req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(start))?.slice(start.length);
  }
  function cookie(res, name, value, age) {
    res.appendHeader('Set-Cookie', prefix + name + '=' + value +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : ''));
  }
  function session(req) {
    if (!matches(req)) return null;
    const token = readCookie(req, 'session');
    return token && lookup.get(hash(token), Date.now()) || null;
  }
  function revoke(req) {
    const old = session(req);
    if (old) {
      db.prepare('DELETE FROM sessions WHERE id=?').run(old.id);
      onRevoke(old.id);
    }
  }
  function login(req, res, user) {
    const key = createHmac('sha256', secret).update('google:' + user.sub).digest('hex');
    db.prepare('INSERT OR IGNORE INTO accounts(identity,owner) VALUES(?,?)').run(key, random());
    const {owner} = db.prepare('SELECT owner FROM accounts WHERE identity=?').get(key);
    const email = user.email_verified === true && typeof user.email === 'string' &&
      /^([^@\s])[^@\s]*@([a-z0-9.-]+)$/iu.exec(user.email);
    const label = email ? 'Google · ' + email[1] + '…@' + email[2] : 'Google';
    const token = random();
    revoke(req);
    db.prepare('INSERT INTO sessions(id,owner,label,expires) VALUES(?,?,?,?)')
      .run(hash(token), owner, label, Date.now() + week * 1000);
    cookie(res, 'session', token, week);
  }
  async function finish(req, res) {
    const back = ok => res.writeHead(303, {Location:ok ? '/#google-ok' : '/#google-failed'}).end();
    const params = new URL(req.url, origin).searchParams;
    const state = params.get('state'), p = pending.get(state);
    if (!p || p.expires <= Date.now() || p.browser !== readCookie(req, 'nonce')) return back(false);
    pending.delete(state);
    cookie(res, 'nonce', '', 0);
    const code = params.get('code');
    if (params.has('error') || !code || code.length > 1024) return back(false);
    try {
      login(req, res, await identify(code, p));
      return back(true);
    } catch {
      // Provider errors can contain credentials or the authorization code.
      return back(false);
    }
  }
  function begin(req, res, reply) {
    const now = Date.now(), remote = req.socket.remoteAddress;
    const forwarded = req.headers['x-real-ip'];
    const ip = env.TRUST_LOCAL_NGINX === '1' && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)
      && isIP(forwarded) ? forwarded : remote;
    if (!limits.has(ip) || limits.get(ip).expires <= now) limits.set(ip, {count:0, expires:now + 60000});
    if (++limits.get(ip).count > 30 || pending.size >= 2000) return reply(429, {error:'请稍后重试'});
    const state = random();
    const p = {browser:random(), nonce:random(), verifier:random(), expires:now + 300000};
    pending.set(state, p);
    cookie(res, 'nonce', p.browser, 300);
    const params = new URLSearchParams({
      client_id:client, redirect_uri:redirect, response_type:'code', scope:'openid email',
      prompt:'select_account', state, nonce:p.nonce, code_challenge_method:'S256',
      code_challenge:createHash('sha256').update(p.verifier).digest('base64url')
    });
    return reply(200, {url:issuer + '/o/oauth2/v2/auth?' + params});
  }
  // Large models travel once, independently of the frequent island checkpoints.
  // One unfinished upload per login, with parts small enough for existing LAN and nginx limits.
  async function storage(req, route, reply) {
    const login = session(req);
    if (!login) return reply(401, {error:'请先登录'});
    const {owner} = login;
    if (req.headers['x-account'] !== hash(owner).slice(0,24)) return reply(409, {error:'账号已切换'});
    const model = route === '/api/auth/character';
    const read = () => db.prepare("SELECT revision,state FROM islands WHERE owner=? AND json_extract(state,'$.version')=2").get(owner);
    if (req.method === 'GET') {
      if (model) {
        const id = new URL(req.url, origin).searchParams.get('id');
        const row = db.prepare('SELECT model FROM characters WHERE owner=? AND id=? AND visual IS NOT NULL').get(owner,id);
        return row ? reply(200, JSON.parse(row.model)) : reply(404, {error:'角色不存在'});
      }
      const row = read();
      return reply(200, {revision:row?.revision || 0, island:row ? JSON.parse(row.state) : null});
    }
    if (req.method !== 'POST' || req.headers.origin !== origin) return reply(403, {error:'需要同源请求'});
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(415, {error:'需要 JSON'});
    const max = (model ? 3 : 8) * 1024 * 1024;
    const parts = [], offset = Number(req.headers['x-offset'] || 0);
    let size = 0;
    for await (const buf of req) {
      size += buf.length;
      if (size <= max) parts.push(buf);
    }
    if (size > max) return reply(413, {error:'文件过大'});
    if (session(req)?.id !== login.id) return reply(401, {error:'登录已失效'});
    const upload = req.headers['x-upload'];
    const item = offset ? uploads.get(login.id) : {route, upload, parts:[], size:0};
    if (!size || !item || item.route !== route || item.upload !== upload || item.size !== offset)
      return reply(400, {error:'文件分段无效'});
    if (item.size + size > max) return reply(413, {error:'文件过大'});
    item.parts.push(...parts);
    item.size += size;
    if (req.headers['x-more'] === '1') {
      if (!upload || size < 65536 || (!uploads.has(login.id) && uploads.size >= 16))
        return reply(429, {error:'请稍后重试'});
      item.expires = Date.now() + 60000;
      uploads.set(login.id, item);
      return reply(202, {offset:item.size});
    }
    if (offset) uploads.delete(login.id);
    let data;
    try { data = JSON.parse(Buffer.concat(item.parts).toString('utf8')); }
    catch { return reply(400, {error:'无效 JSON'}); }
    if (model) {
      if (data?.format !== 'tidehaven-model-2' || typeof data.name !== 'string' ||
          !data.parts || !data.palette || data.portraitId != null) return reply(400, {error:'无效角色'});
      let parsed;
      try { parsed = models.parse(JSON.stringify(data)); }
      catch { return reply(400,{error:'无效外观模型'}); }
      const visual = hash(models.signature(parsed));
      if (presetSignatures.has(visual)) return reply(400,{error:'请使用已有的内置外观'});
      const json = JSON.stringify(parsed), id = hash(json);
      if (db.prepare('SELECT count(*) AS n FROM characters WHERE owner=? AND visual IS NOT NULL').get(owner).n >= 128 &&
          !db.prepare('SELECT 1 FROM characters WHERE owner=? AND id=?').get(owner,id))
        return reply(413,{error:'角色存储空间不足'});
      db.prepare('INSERT INTO characters(owner,id,model,visual) VALUES(?,?,?,?) '+
        'ON CONFLICT(owner,id) DO UPDATE SET visual=excluded.visual').run(owner,id,json,visual);
      return reply(200, {id});
    }
    const {revision,island} = data || {};
    if (island?.version !== 2 || !Array.isArray(island.objects) || !Array.isArray(island.friends) ||
        !island.pack || !island.bag) return reply(400, {error:'无效岛屿存档'});
    if (!validRoster(island)) return reply(400, {error:'角色身份或外观冲突'});
    const assets = Object.values(island.appearances);
    if (assets.length>64 || !assets.every(id=>typeof id==='string' && /^[a-f0-9]{64}$/.test(id)))
      return reply(400,{error:'无效外观库'});
    const previous = read(), state = JSON.stringify(island);
    if (revision !== (previous?.revision || 0)) {
      // A retry after losing the response to a committed write is harmless.
      if (previous?.state === state) return reply(200, {revision:previous.revision});
      return reply(409, {error:'另一页面已更新存档'});
    }
    const ids = new Set(assets);
    const stored = new Map(db.prepare('SELECT id,visual FROM characters WHERE owner=?').all(owner).map(row=>[row.id,row.visual]));
    for (const id of ids) if (!stored.get(id)) return reply(422, {error:'缺少角色文件'});
    if (new Set(assets.map(id=>stored.get(id))).size !== assets.length)
      return reply(400, {error:'外观库中存在重复模型'});
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT OR REPLACE INTO islands(owner,revision,state) VALUES(?,?,?)').run(owner,revision+1,state);
      const remove = db.prepare('DELETE FROM characters WHERE owner=? AND id=?');
      for (const id of stored.keys()) if (!ids.has(id)) remove.run(owner,id);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    return reply(200, {revision:revision+1});
  }
  async function handle(req, res, route) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    const reply = (status, obj) => res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'})
      .end(JSON.stringify(obj));
    const get = req.method === 'GET';
    if (get && route === callback && matches(req)) return finish(req, res);
    if (get && route === '/api/auth/session') {
      if (matches(req) && req.headers.origin && req.headers.origin !== origin) return reply(403, {error:'来源不符'});
      const row = session(req);
      const account = row ? {id:hash(row.owner).slice(0, 24), label:row.label} : null;
      return reply(200, {google:matches(req), required, account});
    }
    if (!enabled) return reply(503, {error:'尚未配置 Google 登录'});
    if (route === '/api/auth/save' || route === '/api/auth/character') {
      if (!matches(req) || req.headers.origin && req.headers.origin !== origin)
        return reply(403, {error:'需要同源请求'});
      return storage(req, route, reply);
    }
    if (!matches(req) || req.headers.origin !== origin) return reply(403, {error:'需要同源请求'});
    if (req.method !== 'POST' || !['/api/auth/google', '/api/auth/logout'].includes(route))
      return reply(404, {error:'接口不存在'});
    if (req.headers['content-type']?.split(';')[0] !== 'application/json')
      return reply(415, {error:'需要 JSON'});
    let body = '';
    for await (const part of req) {
      body += part;
      if (body.length > 1024) return reply(413, {error:'请求过大'});
    }
    if (!/^\s*\{\s*\}\s*$/.test(body)) return reply(400, {error:'请发送空对象'});
    if (route === '/api/auth/google') return begin(req, res, reply);
    revoke(req);
    cookie(res, 'session', '', 0);
    cookie(res, 'nonce', '', 0);
    return reply(200, {ok:true});
  }
  return {
    enabled, required, origin, handle, session,
    active:login => !!lookup.get(login.id, Date.now()),
    close() { clearInterval(cleanup); db?.close(); }
  };
}

module.exports = {createAuth};
