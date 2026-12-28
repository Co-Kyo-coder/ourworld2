'use strict';
// A local OIDC provider signs test tokens and serves its public key through the real jose verifier.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {once} = require('node:events');
const {createHash, generateKeyPairSync} = require('node:crypto');
const {SignJWT} = require('jose');
const {createServer} = require('../server.cjs');

const site = 'https://island.example.com';
const cb = '/api/auth/google/callback';
const env = {AUTH_ORIGIN:site, AUTH_SECRET:'a'.repeat(64), GOOGLE_CLIENT_ID:'test-client', GOOGLE_CLIENT_SECRET:'fixture'};
const {publicKey, privateKey} = generateKeyPairSync('rsa', {modulusLength:2048});
const cookie = (r, name) => r.headers['set-cookie']?.find(c => c.startsWith('__Host-tide-' + name + '='))?.split(';')[0];

async function setup(t, config = env) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tide-auth-'));
  let server, auth, claims, form, invalidSignature;
  async function fetchGoogle(url, opts) {
    if (String(url) === 'https://www.googleapis.com/oauth2/v3/certs')
      return Response.json({keys:[{...publicKey.export({format:'jwk'}), kid:'test'}]});
    assert.equal(String(url), 'https://oauth2.googleapis.com/token');
    form = Object.fromEntries(opts.body);
    const now = Math.floor(Date.now()/1000);
    const token = new SignJWT({
      iss:'https://accounts.google.com', aud:env.GOOGLE_CLIENT_ID, sub:'test-user',
      iat:now, exp:now + 300, nonce:auth.get('nonce'),
      email:'islander@example.com', email_verified:true, ...claims
    }).setProtectedHeader({alg:'RS256', kid:'test'});
    return Response.json({id_token:await token.sign(invalidSignature ?
      generateKeyPairSync('rsa', {modulusLength:2048}).privateKey : privateKey)});
  }
  async function launch() {
    server = createServer({env:config, dataDir:root, fetchGoogle, pulseMs:300});
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  t.after(async () => {
    if (server?.listening) await server.stop();
    fs.rmSync(root, {recursive:true, force:true});
  });
  await launch();

  function send(route, {body, headers, stream} = {}) {
    return new Promise((resolve, reject) => {
      const post = body !== undefined;
      const req = http.request({
        hostname:'127.0.0.1', port:server.address().port, path:route,
        method:post ? 'POST' : 'GET', headers:{
          host:new URL(config.AUTH_ORIGIN || site).host,
          ...(post && {origin:config.AUTH_ORIGIN || site, 'content-type':'application/json'}), ...headers
        }
      }, res => {
        if (stream && res.statusCode === 200) return resolve(res);
        let text = '';
        res.setEncoding('utf8');
        res.on('data', chunk => text += chunk);
        res.on('end', () => resolve({status:res.statusCode, headers:res.headers, text, json:() => JSON.parse(text)}));
      });
      req.on('error', reject);
      req.end(body);
    });
  }
  const post = (route, headers, data = {}) => send(route, {body:JSON.stringify(data), headers});
  const session = async token => (await send('/api/auth/session', {headers:{cookie:token || ''}})).json();
  async function begin() {
    const start = await post('/api/auth/google');
    assert.equal(start.status, 200);
    const redirect = new URL(start.json().url);
    assert.equal(redirect.origin + redirect.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    auth = redirect.searchParams;
    const headers = {cookie:cookie(start, 'nonce')};
    return {auth, headers, route:cb + '?state=' + auth.get('state') + '&code=example'};
  }
  async function finish(flow, overrides = {}, wrongKey = false) {
    claims = overrides;
    invalidSignature = wrongKey;
    return send(flow.route, {headers:flow.headers});
  }
  async function login(overrides) {
    const res = await finish(await begin(), overrides);
    assert.equal(res.headers.location, '/#google-ok');
    return cookie(res, 'session');
  }
  async function connect(token, data = {google:true}) {
    const res = await send('/net/connect', {body:JSON.stringify(data), headers:{cookie:token || ''}, stream:true});
    assert.equal(res.statusCode, 200);
    res.setEncoding('utf8');
    const events = res[Symbol.asyncIterator]();
    let buffer = '';
    async function next() {
      while (!buffer.includes('\n\n')) {
        const chunk = await events.next();
        if (chunk.done) return null;
        buffer += chunk.value;
      }
      const idx = buffer.indexOf('\n\n');
      const event = JSON.parse(buffer.slice(6, idx));
      buffer = buffer.slice(idx + 2);
      return event;
    }
    return {ready:await next(), state:(await next()).state, next, close:() => res.destroy()};
  }
  return {root, send, post, session, begin, finish, login, connect, get form(){return form;},
    async restart(){await server.stop(); await launch();}};
}

test('Google is optional for LAN, unavailable for plain public HTTP, and required mode fails closed', async t => {
  const config = {...env, AUTH_ORIGIN:'http://island.example.com'};
  const f = await setup(t, config);
  assert.equal((await f.session()).google, false);
  assert.equal((await f.post('/api/auth/google')).status, 503);
  assert.throws(() => createServer({dataDir:f.root, env:{...config, REQUIRE_GOOGLE:'1'}}), /配置/);
  const guest = await f.connect('', {});
  assert.ok(guest.ready.auth.token);
  guest.close();
});

test('Google login binds PKCE, browser and origin, issues a private persistent session and supports logout', async t => {
  const f = await setup(t);
  assert.deepEqual(await f.session(), {google:true, required:false, account:null});
  const flow = await f.begin();
  const {auth, headers} = flow;
  assert.equal(auth.get('scope'), 'openid email');
  assert.equal(auth.get('redirect_uri'), site + cb);
  assert.equal(auth.get('code_challenge_method'), 'S256');
  assert.notEqual(auth.get('nonce'), auth.get('state'));
  assert.ok(!headers.cookie.includes(auth.get('nonce')));
  assert.equal((await f.send(flow.route)).headers.location, '/#google-failed');
  const res = await f.finish(flow);
  assert.equal(res.status, 303);
  assert.equal(res.headers.location, '/#google-ok');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers['referrer-policy'], 'no-referrer');
  assert.match(res.headers['set-cookie'][0], /nonce=;.*Max-Age=0/);
  assert.match(res.headers['set-cookie'][1], /session=.*Path=\/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure/);
  assert.equal(f.form.redirect_uri, site + cb);
  assert.equal(f.form.client_secret, env.GOOGLE_CLIENT_SECRET);
  assert.equal(createHash('sha256').update(f.form.code_verifier).digest('base64url'), auth.get('code_challenge'));
  const token = cookie(res, 'session');
  assert.equal((await f.finish(flow)).headers.location, '/#google-failed');
  const {account} = await f.session(token);
  assert.match(account.id, /^[0-9a-f]{24}$/);
  assert.equal(account.label, 'Google · i…@example.com');
  assert.equal((await f.send('/api/auth/session',{headers:{cookie:token, host:'other.example.com'}})).json().account, null);
  await f.restart();
  assert.deepEqual((await f.session(token)).account, account);
  assert.equal((await f.post('/api/auth/logout', {cookie:token})).status, 200);
  assert.equal((await f.session(token)).account, null);
  const again = await f.session(await f.login({email_verified:false}));
  assert.deepEqual(again.account, {id:account.id, label:'Google'});
  assert.notEqual((await f.session(await f.login({sub:'other'}))).account.id, account.id);
});

test('cancellation and invalid signed claims do not create sessions', async t => {
  const f = await setup(t);
  const flow = await f.begin();
  assert.equal((await f.send(flow.route+'&error=access_denied',flow)).headers.location, '/#google-failed');
  assert.equal((await f.finish(flow)).headers.location, '/#google-failed');
  for (const claims of [{nonce:'wrong'}, {aud:'other'}, {azp:'other'}, {iss:'invalid'}, {sub:''}, {exp:1}, {iat:1}, null]) {
    const res = await f.finish(await f.begin(), claims || {}, !claims);
    assert.equal(res.headers.location, '/#google-failed');
    assert.equal(cookie(res,'session'), undefined);
  }
});

test('Google and guest friend codes stay separate, relay follows the session across devices and revokes live access', async t => {
  const f = await setup(t);
  const guest = await f.connect('', {});
  const token = await f.login();
  const player = await f.connect(token);
  assert.equal(player.ready.auth, null);
  assert.notEqual(player.state.id, guest.state.id);
  const bearer = {authorization:'Bearer '+player.ready.session};
  const action = {action:'rename', id:'潮汐'};
  assert.equal((await f.post('/net/act', bearer, action)).status, 401);
  assert.equal((await f.post('/net/act', {...bearer, cookie:token}, action)).status, 204);
  await f.post('/net/act', {...bearer, cookie:token}, {action:'add', id:guest.state.id});
  await f.post('/net/act', {authorization:'Bearer '+guest.ready.session}, {action:'accept', id:player.state.id});
  await f.post('/api/auth/logout', {cookie:token});
  let event;
  do { event = await player.next(); } while (event && event.type !== 'signedOut');
  assert.equal(event?.type, 'signedOut');
  assert.equal((await f.post('/net/act', {...bearer, cookie:token}, action)).status, 401);
  assert.equal((await f.post('/net/connect', {}, {id:player.state.id, token:guest.ready.auth.token})).status, 401);
  guest.close();
  await f.restart();
  const again = await f.connect(await f.login());
  assert.equal(again.state.id, player.state.id);
  assert.equal(again.state.name, action.id);
  assert.equal(again.state.friends[0].id, guest.state.id);
  again.close();
});

test('an expired session ends an idle stream without waiting for another action', async t => {
  const f = await setup(t, {...env, REQUIRE_GOOGLE:'1'});
  const token = await f.login();
  const player = await f.connect(token);
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync(path.join(f.root, 'accounts.sqlite'));
  try { db.exec('UPDATE sessions SET expires=0'); } finally { db.close(); }
  assert.equal((await f.session(token)).account, null);
  assert.equal((await player.next()).type, 'signedOut');
  assert.equal(await player.next(), null);
  assert.equal((await f.post('/net/connect', {cookie:token})).status, 401);
});

test('a v1 island starts fresh without changing the account, and duplicate visual assets are refused',async t=>{
  const f=await setup(t);
  const token=await f.login();
  const {account}=await f.session(token);
  const headers={cookie:token,'X-Account':account.id};
  const {DatabaseSync}=require('node:sqlite');
  const db=new DatabaseSync(path.join(f.root,'accounts.sqlite'));
  try {
    db.prepare('INSERT INTO islands SELECT owner,17,? FROM accounts').run(JSON.stringify({version:1,coins:99999}));
  } finally { db.close(); }
  const get=async()=> (await f.send('/api/auth/save',{headers})).json();
  assert.deepEqual(await get(),{revision:0,island:null});
  const {g,ctx}=require('./coop-fixture.cjs').tab();
  const save=(island,revision=0)=>f.post('/api/auth/save',headers,{revision,island});
  const upload=m=>f.post('/api/auth/character',headers,m);
  const s=g.own;
  assert.equal((await save({...s,version:1})).status,400);
  assert.equal((await upload({...ctx.Skins.builtins[1],name:'复制品'})).status,400);
  const model=structuredClone(ctx.Skins.builtins[0]);model.palette.G='#123456';
  const one=(await upload(model)).json().id;
  model.name='海星';model.parts.head.reverse();
  const two=(await upload(model)).json().id;
  assert(one&&two&&one!==two);
  ctx.Characters.start(g,0,4,'杏仁','小满');
  s.appearances={u1:one,u2:two};s.nextLook=3;
  s.characters[0].look='u1';s.characters[1].look='u2';
  assert.equal((await save(s)).status,400);
  delete s.appearances.u2;
  s.characters[1].look='peach';
  const actions=[{name:'招呼',duration:1,frames:[{t:0},{t:.5,head:[0,0,0,0,-9,0]},{t:1}]}];
  assert.equal((await save({...s,presetActions:{peach:[...actions,...actions]}})).status,400);
  assert.equal((await upload({...model,actions:[{...actions[0],duration:-1}]})).status,400);
  s.presetActions={peach:actions};
  assert.equal((await save(s)).status,200);
  const fresh=await get();
  assert.equal(fresh.revision,1);
  assert.equal(fresh.island.version,2);
  assert.equal(fresh.island.characters[1].look,'peach');
  assert.deepEqual(fresh.island.presetActions.peach,actions);
  assert.deepEqual((await f.session(token)).account,account);
});

test('islands, character JSON with portraits, and raid checkpoints follow only the owner across restarts', async t => {
  const f = await setup(t);
  const {tab} = require('./coop-fixture.cjs');
  const art = require('../examples/柚巴-动态立绘.json');
  const cloud = fs.readFileSync(path.join(__dirname,'../src/cloud.js'),'utf8');
  const vm = require('node:vm');
  const token = await f.login();
  const account = (await f.session(token)).account;
  const headers = {cookie:token,'X-Account':account.id};
  const read = (headers,route='/api/auth/save') => f.send(route,{headers});
  assert.equal((await read({})).status,401);
  assert.equal((await read({...headers, origin:'https://other.example'})).status,403);
  assert.equal((await read({...headers,'X-Account':'different'})).status,409);
  assert.deepEqual((await read(headers)).json(),{revision:0,island:null});
  assert.equal((await f.post('/api/auth/save',headers,{revision:0,island:{}})).status,400);
  let chunks=0,writes=0;
  async function device(cookie) {
    const {ctx,storage}=tab();
    Object.assign(ctx,{crypto,AbortSignal,atob,setTimeout,clearTimeout,fetch:async (route,opts)=>{
      const request={headers:{...opts.headers,cookie}};
      if (opts.body) {
        assert(opts.body.length<=128*1024);
        request.body=Buffer.from(opts.body);
        if (route.endsWith('character')) chunks++;
        if (route.endsWith('save')) writes++;
      }
      const res=await f.send(route,request);
      return {status:res.status,ok:res.status>=200&&res.status<300,json:res.json};
    }});
    vm.runInContext(cloud,ctx);
    const profile=await ctx.Cloud.open(account);
    const g=ctx.Game.create(undefined,{profile,resume:true});
    return {ctx,g,profile,storage};
  }
  const a=await device(token),s=a.g.own;
  const {look}=a.ctx.Characters.importLook(a.g,art,false);
  a.ctx.Characters.start(a.g,look,4,art.name,'小满');
  s.quests.track='rescue';s.tutorial.seen.push('gather');
  a.ctx.Phone.give(s);a.ctx.Phone.connect(s,4);
  a.g.start(a.ctx.Maps[0]);
  assert(await a.profile.flush());
  const uploaded=chunks;
  assert(uploaded>10);
  assert.equal(a.storage.size,0);
  assert.equal(writes,2,'coalesced saves');
  a.g.save();
  assert(await a.profile.flush());
  assert.equal(chunks,uploaded);
  const {revision,island}=(await read(headers)).json();
  assert.equal(island.characters[island.playerId].look,look);
  const invalid=structuredClone(island);
  invalid.characters[1].look=look;
  assert.equal((await f.post('/api/auth/save',headers,{revision,island:invalid})).status,400);
  const file='/api/auth/character?id='+island.appearances[look];
  assert.deepEqual((await read(headers,file)).json(),art);
  const other=await f.login({sub:'another-player'});
  const otherHeaders={cookie:other,'X-Account':(await f.session(other)).account.id};
  assert.equal((await read(otherHeaders,file)).status,404);
  assert.equal((await f.post('/api/auth/save',otherHeaders,{revision:0,island})).status,422);
  assert.equal((await read(otherHeaders)).json().island,null);
  await f.restart();
  const b=await device(await f.login());
  assert.equal(b.g.mySkin.name,art.name);
  assert.equal(b.g.mySkin.portrait.image,art.portrait.image);
  assert.equal(b.g.own.appearances[look].portrait.faces,art.portrait.faces);
  assert(!b.ctx.Phone.ringing(b.g.own));
  assert.equal(b.g.own.phone.calls[0].topic,'chat');
  assert.equal(b.g.own.quests.track,'rescue');
  assert.deepEqual(Array.from(b.g.own.tutorial.seen),['gather']);
  assert.equal(b.g.w.map.id,'snowpost');
  b.g.finish(true,'安全撤离');
  assert(await b.profile.flush());
  assert.equal(chunks,uploaded,'reload does not re-upload assets');
  assert.equal((await f.post('/api/auth/save',headers,{revision,island})).status,409);
  a.g.save();
  assert.equal(await a.profile.flush(),false);
  assert.match(a.profile.message,/已停止保存/);
  assert.equal((await read(headers)).json().island.returned,1);
  // Clearing one account should leave a new island, not a missing save that
  // would invite the next device to migrate its local guest island.
  assert(await b.profile.replace(b.ctx.Inventory.prepare(b.ctx.World.initial())));
  const reset=await device(await f.login());
  assert(reset.profile.island);assert.equal(reset.g.own.playerId,null);
  assert(!reset.g.own.story);assert(!reset.g.own.returned);
  assert.equal((await read(headers,file)).status,404);
  assert.deepEqual((await f.session(token)).account,account);
  assert.equal((await read(otherHeaders)).json().island,null);
  await f.post('/api/auth/logout',{cookie:token});
  assert.equal((await read(headers)).status,401);
});

test('public relay requires sign-in, authentication endpoints require same-origin JSON and rate limit starts', async t => {
  const f = await setup(t, {...env, REQUIRE_GOOGLE:'1'});
  assert.equal((await f.post('/net/connect')).status, 401);
  assert.equal((await f.session()).required, true);
  for (const route of ['/api/auth/google','/api/auth/logout']) {
    assert.equal((await f.post(route, {origin:'https://elsewhere.example.com'})).status, 403);
    assert.equal((await f.post(route, {'content-type':'text/plain'})).status, 415);
    assert.equal((await f.post(route, {}, {id:'1234567'})).status, 400);
  }
  for (let i = 0; i < 30; i++) await f.begin();
  assert.equal((await f.post('/api/auth/google')).status, 429);
});
