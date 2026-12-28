'use strict';
// Room membership and signaling are shared. Only relay rooms forward game packets.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const gzip = require('node:util').promisify(require('node:zlib').gzip);
const {createAuth} = require('./auth.cjs');
const secret = () => crypto.randomBytes(32).toString('base64url');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const limit = 128 * 1024;
const sendWindow = 4;
const remove = (list, id) => list.filter(v => v !== id);
const known = id => typeof id === 'string' && /^[1-9]\d{6}$/.test(id);
class Rejected extends Error {
  constructor(message, code = 400) { super(message); this.code = code; }
}

// Only the standalone page is cacheable. Share one read and compression
// across concurrent visits, and pick up local rebuilds without a restart.
function gamePage(file) {
  let stamp, pending;
  async function load() {
    const html = await fs.promises.readFile(file);
    return {html, compressed:await gzip(html), etag:'W/"' + digest(html) + '"'};
  }
  return async (req, res) => {
    try {
      const {mtimeNs, size} = await fs.promises.stat(file, {bigint:true});
      const version = mtimeNs + '-' + size;
      if (stamp !== version) {
        stamp = version;
        pending = load();
      }
      const {html, compressed, etag} = await pending;
      const headers = {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache',
        Vary:'Accept-Encoding', ETag:etag};
      const tags = req.headers['if-none-match']?.split(/\s*,\s*/);
      if (tags?.includes(etag) || tags?.includes('*')) return res.writeHead(304, headers).end();
      const acceptsGzip = req.headers['accept-encoding']?.toLowerCase().split(',').some(option => {
        const [encoding, quality = '1'] = option.trim().split(/\s*;\s*q\s*=\s*/);
        return encoding === 'gzip' && Number(quality) > 0;
      });
      const body = acceptsGzip ? compressed : html;
      if (acceptsGzip) headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = body.length;
      res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
    } catch {
      stamp = undefined;
      res.writeHead(503, {'Content-Type':'text/plain; charset=utf-8'}).end('请先生成 index.html');
    }
  };
}

function createServer({env = process.env, dataDir = env.DATA_DIR || path.join(__dirname, '.tide-server'),
  pulseMs = 5000, graceMs = 180000, fetchGoogle} = {}) {
  const serveGame = gamePage(path.join(__dirname, 'index.html'));
  // STUN is used only to discover addresses. An empty setting means LAN only.
  const stun = env.P2P_STUN_URLS ?? 'stun:stun.cloudflare.com:3478,stun:stun.l.google.com:19302';
  const iceServers = stun.split(/[,\s]+/).filter(Boolean).map(urls => {
    if (!/^stun:(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d{1,5})?$/i.test(urls))
      throw Error('P2P_STUN_URLS 只允许 STUN 地址');
    return {urls};
  });
  fs.mkdirSync(dataDir, {recursive: true, mode: 0o700});
  const file = path.join(dataDir, 'users.json');
  let users = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const byOwner = new Map(Object.values(users).filter(u => u.owner).map(u => [u.owner, u.id]));
  const live = new Map(), sessions = new Map(), reserved = new Map();
  const auth = createAuth({env, dataDir, request:fetchGoogle, onRevoke(id) {
    for (const s of live.values()) if (s.login?.id === id) signOut(s);
  }});
  // A vacant seat retains only room membership. The returning browser gets a fresh connection.
  function release(s){
    reserved.delete(s.id);
    clearTimeout(s.timer);
    s.timer=null;s.until=0
  }
  // Commit both halves of a friendship together, then publish the new state.
  function commit(...records) {
    const next = {...users};
    for (const u of records) next[u.id] = u;
    fs.writeFileSync(file + '.tmp', JSON.stringify(next), {mode: 0o600});
    fs.renameSync(file + '.tmp', file);
    users = next;
  }
  const person = id => ({id, name: users[id].name});
  function publish(s, event) {
    if (!s || s.res.destroyed || s.res.writableEnded) return;
    if (s.res.writableLength > 4 * 1024 * 1024) {
      s.res.destroy();
      return;
    }
    s.res.write('data: ' + JSON.stringify(event) + '\n\n');
  }
  const notify = (s, text) => publish(s, {type:'notice', text});
  function refresh() {
    for (const s of live.values()) {
      const u = users[s.id];
      const state = {
        online: true, ...person(s.id),
        friends: u.friends.map(id => ({...person(id), online: live.has(id)})),
        requests: u.requests.map(person), visits: [...s.visits].map(person),
        room: s.peer ? {role:s.role,peer:person(s.peer.id),generation:s.group.generation,
          mode:s.group.mode,failed:s.group.failed,
          away:!!s.peer.until,remaining:s.peer.until?Math.max(0,s.group.deadline-Date.now()):0,
          expedition:s.group.start?.map||null} : null
      };
      const key = JSON.stringify(state);
      if (s.prev !== key) {
        s.prev = key;
        publish(s, {type:'state', state, room: s.room});
      }
    }
  }
  function clearVisits(s) {
    s.visits.clear();
    for (const other of live.values()) other.visits.delete(s.id);
  }
  function dissolve(s, message) {
    if (!s.peer) return;
    notify(s.peer, message);
    for (const member of [s, s.peer]) {
      release(member);
      member.group = null;
      member.peer = null;
      member.role = member.room = '';
    }
  }
  function disconnect(s,hold=true) {
    if (live.get(s.id) !== s) return;
    live.delete(s.id);
    sessions.delete(s.token);
    for (const {res} of s.pending.values()) res.writeHead(401).end();
    s.pending.clear();
    clearVisits(s);
    if(hold&&s.peer){
      const group=s.group;
      group.deadline ||= Date.now()+graceMs;
      s.until=group.deadline;
      reserved.set(s.id,s);
      s.timer=setTimeout(()=>{
        if(reserved.get(s.id)!==s)return;
        dissolve(s,'等待重连超时，房间已解散');
        refresh()
      },Math.max(0,s.until-Date.now()));
      s.timer.unref()
    }else dissolve(s, '伙伴已离线，房间已解散');
    s.res.end();
    refresh();
  }
  function signOut(s) {
    publish(s, {type:'signedOut'});
    disconnect(s, false);
  }
  function newPlayer(credentials) {
    let id;
    do { id = String(crypto.randomInt(1000000, 10000000)); } while (users[id]);
    commit({id, name:'岛民' + id.slice(-4), friends:[], requests:[], ...credentials});
    return id;
  }
  function connect(req, res, data) {
    const login = auth.session(req);
    let {id, token} = data;
    if (login) {
      if (req.headers.origin !== auth.origin) throw new Rejected('需要同源请求', 403);
      // A Google player has no permanent browser token. Only the server chooses the friend code.
      id = byOwner.get(login.owner);
      if (!id) {
        id = newPlayer({owner:login.owner});
        byOwner.set(login.owner, id);
      }
    } else if (auth.required || data.google) {
      throw new Rejected('请先登录 Google 账号', 401);
    } else if (!id && !token) {
      token = secret();
      id = newPlayer({digest:digest(token)});
    } else if (!known(id) || !users[id]?.digest || typeof token !== 'string' ||
               !crypto.timingSafeEqual(Buffer.from(users[id].digest), Buffer.from(digest(token)))) {
      throw new Rejected('无法登录，请确认连接的是原来的服务器', 401);
    }
    const old = live.get(id);
    if (old) {
      publish(old, {type:'replaced'});
      disconnect(old,!!old.group?.start);
    }
    res.writeHead(200, {'Content-Type':'text/event-stream; charset=utf-8', 'X-Accel-Buffering':'no'});
    const s = {id, login, token:secret(), res, last:Date.now(), visits:new Set(), room:'',
      nextSend:1, pending:new Map()};
    const seat=reserved.get(id);
    if(seat&&seat.until<=Date.now())dissolve(seat,'等待重连超时，房间已解散');
    if(seat?.peer){
      release(seat);
      const {peer,role,room,group}=seat;
      Object.assign(s,{peer,role,room,group});
      peer.peer=s;
      group.generation++;group.failed=false;
      if(!peer.until)group.deadline=0
    }
    live.set(id, s);
    sessions.set(s.token, s);
    res.on('close', () => disconnect(s));
    publish(s, {type:'ready', auth:login ? null : {id, token}, session:s.token, sendWindow, iceServers});
    refresh();
    if(s.role==='guest'&&s.group?.result){
      publish(s,{type:'message',room:s.room,data:s.group.result});
      delete s.group.result
    }
  }

  function act(s, {action, id, mode='p2p', room, generation}) {
    const u = users[s.id];
    if (action === 'rename') {
      const name = typeof id === 'string' ? id.trim() : '';
      if (!name || Array.from(name).length > 12 || /[<>&"'\p{Cc}\p{Cf}]/u.test(name))
        throw new Rejected('昵称限 1 至 12 个字符，请避开特殊符号');
      commit({...u, name});
      notify(s, '已更新昵称');
    } else if (action === 'retry') {
      const group=s.group;
      if (!s.peer || room!==s.room || group.mode!=='p2p' || s.peer.until)
        throw new Rejected('请等待同伴回到房间');
      // Two simultaneous retries begin exactly one negotiation.
      if (generation!==group.generation || !group.failed) return;
      group.failed=false;
      group.generation++;
    } else if (action === 'leave') {
      if (room && room!==s.room) return;
      dissolve(s, '伙伴已离开，房间已解散');
    } else {
      id = String(id || '').trim();
      if (!known(id) || !users[id]) throw new Rejected('未找到该好友码');
      if (id === s.id) throw new Rejected('这是你自己的好友码');
      const target = users[id], other = live.get(id);
      const friends = u.friends.includes(id);
      if (action === 'add') {
        if (friends) throw new Rejected('你们已经是好友');
        if (u.requests.includes(id)) throw new Rejected('对方已经申请，请在好友申请中同意');
        if (target.requests.includes(s.id)) throw new Rejected('已申请，等待对方同意');
        commit({...target, requests:[...target.requests, s.id]});
        notify(s, '已发送好友申请');
      } else if (action === 'accept' || action === 'decline') {
        if (!u.requests.includes(id)) throw new Rejected('这条好友申请已处理');
        const updated = {...u, requests:remove(u.requests, id)};
        if (action === 'accept') {
          commit({...updated, friends:[...u.friends, id]}, {...target, friends:[...target.friends, s.id]});
          notify(other, u.name + ' 接受了好友申请');
        } else commit(updated);
      } else {
        if (!friends) throw new Rejected('请先成为好友');
        if (action === 'remove') {
          commit({...u, friends:remove(u.friends, id)}, {...target, friends:remove(target.friends, s.id)});
          if (s.peer?.id === id) dissolve(s, '好友关系已解除，房间已解散');
          s.visits.delete(id);
          other?.visits.delete(s.id);
        } else {
          if (!other) throw new Rejected('好友不在线');
          if (s.peer || other.peer) throw new Rejected('已有同伴在房间中');
          if (action === 'visit') {
            if (s.visits.has(id)) throw new Rejected('对方已申请来访，请先处理');
            if (other.visits.has(s.id)) throw new Rejected('已申请，等待房主同意');
            for (const client of live.values()) client.visits.delete(s.id);
            other.visits.add(s.id);
            notify(s, '已申请加入房间');
          } else if (action === 'allow' || action === 'deny') {
            if (action==='allow' && !['p2p','relay'].includes(mode)) throw new Rejected('请选择联机方式');
            if (!s.visits.delete(id)) throw new Rejected('来访申请已失效');
            if (action === 'allow') {
              clearVisits(s);
              clearVisits(other);
              s.peer = other;
              other.peer = s;
              s.role = 'host';
              other.role = 'guest';
              s.room = other.room = secret();
              s.group=other.group={mode,failed:false,generation:0,deadline:0,start:null};
            } else notify(other, u.name + ' 拒绝了来访申请');
          } else throw new Rejected('未知操作');
        }
      }
    }
    refresh();
  }

  function directControl(s, data) {
    const group=s.group;
    if (data?.generation!==group.generation) return false;
    if (data.type==='voyage' && s.role==='host') {
      if (data.map!==null && (typeof data.map!=='string' || !/^[\w-]{1,64}$/.test(data.map))) return false;
      group.start=data.map ? {map:data.map} : null;
      refresh();
      return true;
    }
    if (s.peer.until) return false;
    if (data.type==='linkFailed') {
      group.failed=true;
      refresh();
      return true;
    }
    if (data.type!=='rtc' || group.failed) return false;
    const {type,sdp,candidate}=data.signal||{};
    let signal;
    if (type===(s.role==='host'?'offer':'answer') && typeof sdp==='string' && sdp.length<=65536) {
      signal={type,sdp};
    } else if (type==='candidate' && typeof candidate?.candidate==='string' && candidate.candidate.length<=4096) {
      const {sdpMid,sdpMLineIndex,usernameFragment}=candidate;
      if ((sdpMid!=null && (typeof sdpMid!=='string'||sdpMid.length>256)) ||
          (usernameFragment!=null && (typeof usernameFragment!=='string'||usernameFragment.length>256)) ||
          (sdpMLineIndex!=null && !Number.isSafeInteger(sdpMLineIndex))) return false;
      signal={type,candidate:{candidate:candidate.candidate,sdpMid,sdpMLineIndex,usernameFragment}};
    } else return false;
    publish(s.peer,{type:'message',room:s.room,data:{type:'rtc',generation:group.generation,signal}});
    return true;
  }
  function relay(s, {room, data, res}) {
    // Check membership at delivery, including for packets held behind a gap.
    if (!s.peer || s.room !== room) return res.writeHead(409).end();
    if (s.group.mode==='p2p') return res.writeHead(directControl(s,data)?204:409).end();
    if (s.role === 'host' && data?.type === 'start') {
      s.group.start = {map:data.map};
      refresh();
    }
    if (s.role === 'host' && data?.type === 'end') {
      s.group.start = null;
      if (s.peer.until) s.group.result = data;
    }
    if (!s.peer.until) publish(s.peer, {type:'message', room:s.room, data});
    if (data?.type === 'end') refresh();
    res.writeHead(204).end();
  }
  function orderedSend(s, req, res, data) {
    const packet = {room:req.headers['x-room'], data, res};
    const header = req.headers['x-send-seq'];
    if (header === undefined) return relay(s, packet); // Older serial clients.
    const seq = Number(header);
    if (!Number.isSafeInteger(seq) || seq < s.nextSend || seq >= s.nextSend + sendWindow || s.pending.has(seq))
      throw new Rejected('联机消息序号无效');
    // Acknowledge only after delivery. At most sendWindow - 1 packets can
    // wait for a slow request, independently for each connected session.
    s.pending.set(seq, packet);
    while (s.pending.has(s.nextSend)) {
      const next = s.pending.get(s.nextSend);
      s.pending.delete(s.nextSend++);
      relay(s, next);
    }
  }
  function post(req, res, url, body) {
    let data;
    try { data = JSON.parse(body); }
    catch { throw new Rejected('消息格式无效'); }
    if (url !== '/net/send' && (!data || typeof data !== 'object' || Array.isArray(data)))
      throw new Rejected('请求格式无效');
    if (url === '/net/connect') return connect(req, res, data);
    const s = sessions.get(req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]);
    if (!s) throw new Rejected('当前连接已失效', 401);
    if (s.login && (req.headers.origin !== auth.origin || auth.session(req)?.id !== s.login.id))
      throw new Rejected('登录已失效', 401);
    s.last = Date.now();
    if (url === '/net/act') act(s, data);
    if (url === '/net/send') return orderedSend(s, req, res, data);
    res.writeHead(204).end();
  }
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (url.startsWith('/api/auth/')) {
      auth.handle(req, res, url).catch(() => {
        if (res.headersSent) return res.destroy();
        res.writeHead(500, {'Content-Type':'application/json; charset=utf-8'}).end('{"error":"登录服务暂时不可用"}');
      });
      return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && (url === '/' || url === '/index.html'))
      return serveGame(req, res);
    if (req.method !== 'POST' || !['/net/connect','/net/act','/net/send','/net/pong'].includes(url))
      return res.writeHead(404).end();
    if (req.headers.origin && !['http://','https://'].some(p => req.headers.origin === p + req.headers.host))
      return res.writeHead(403).end();
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return res.writeHead(415).end();
    const max = url === '/net/send' ? limit : 4096, chunks = [];
    let size = 0;
    req.on('error', () => res.destroy());
    req.on('data', chunk => {
      size += chunk.length;
      if (size <= max) chunks.push(chunk);
      else if (!res.writableEnded) res.writeHead(413).end();
    });
    req.on('end', () => {
      if (size > max || res.destroyed) return;
      try { post(req, res, url, Buffer.concat(chunks).toString('utf8')); }
      catch (err) {
        if (res.headersSent) return res.destroy();
        const knownError = err instanceof Rejected;
        if (!knownError) console.error('无法处理联机请求', err.message);
        res.writeHead(knownError ? err.code : 500, {'Content-Type':'text/plain; charset=utf-8'})
          .end(knownError ? err.message : '服务器暂时无法保存数据');
      }
    });
  });
  const ticker = setInterval(() => {
    for (const s of live.values()) {
      if (s.login && !auth.active(s.login)) signOut(s);
      else if (Date.now() - s.last > pulseMs * 5) disconnect(s);
      else publish(s, {type:'ping'});
    }
  }, pulseMs);
  ticker.unref();
  server.on('close', () => { clearInterval(ticker); auth.close(); });
  server.googleOrigin = auth.enabled ? auth.origin : null;
  server.stop = () => new Promise(resolve => {
    server.close(resolve);
    for (const s of live.values()) disconnect(s,false);
    for (const s of reserved.values()) dissolve(s,'服务已停止');
    server.closeAllConnections();
  });
  return server;
}

module.exports = {createServer};
if (require.main === module) {
  const envFile = path.join(__dirname, '.env');
  if (process.env.NODE_ENV !== 'production' && fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const host = process.env.HOST || '0.0.0.0', port = Number(process.env.PORT || 8787);
  const server = createServer();
  server.listen(port, host, () => {
    const local = host === '0.0.0.0' ? '127.0.0.1' : host.includes(':') ? '[' + host + ']' : host;
    console.log('潮汐小岛已启动  http://' + local + ':' + server.address().port + '/');
    if (server.googleOrigin) console.log('Google 登录入口  ' + server.googleOrigin + '/  按 N 登录');
    else if (process.env.AUTH_ORIGIN || process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_SECRET)
      console.log('Google 登录未启用，请检查 AUTH_ORIGIN、AUTH_SECRET 和 Google 客户端配置。');
    if(host==='0.0.0.0'){
      const addresses=Object.values(require('node:os').networkInterfaces()).flat();
      for(const a of addresses)if(a&&!a.internal&&a.family==='IPv4')
        console.log('同一局域网可使用  http://'+a.address+':'+server.address().port+'/');
    }
    console.log('在游戏里按 N 添加好友。使用相同网址可保留本机角色，按 Ctrl+C 停止服务。');
  });
  process.once('SIGINT', () => server.stop());
  process.once('SIGTERM', () => server.stop());
}
