// The HTTP stream owns rooms and signaling. The selected room mode owns
// all gameplay traffic for the lifetime of the room, including retries.
(() => {
  'use strict';
  const accountKey = 'tidehaven.account.v1';
  const encoder = new TextEncoder();
  const maxSize = 128 * 1024;
  let standalone = location.protocol === 'file:' || window.TIDEHAVEN_OFFLINE === true;
  const available = () => !standalone && (location.protocol === 'http:' || location.protocol === 'https:');
  const emptyState = () => ({online:false, id:'', name:'', friends:[], requests:[], visits:[], room:null});
  let state = emptyState();
  const returnKey = 'tidehaven.google.return';
  const returning = available() && ['#google-ok','#google-failed'].includes(location.hash);
  let result = returning ? location.hash : '';
  if (returning) {
    let query = '';
    try { query = sessionStorage.getItem(returnKey) || ''; sessionStorage.removeItem(returnKey); } catch {}
    history.replaceState(null, '', '/' + (query.startsWith('?') ? query : ''));
  }
  const auth = {google:false, account:null, required:false, busy:false, message:''};
  let boundAccount;
  async function prepare() {
    if (!available()) return;
    const session = await api('session',AbortSignal.timeout(10000));
    if (standalone) return;
    Object.assign(auth,session);
    boundAccount = auth.account?.id || '';
    return auth.account;
  }
  let onState, onMessage, onNotice, account, current, retry, started = false, paused = false;
  let delay = 800, replaced = false;
  let trace;
  function measure(out,data,body) {
    if (!trace?.active) return;
    // Reuse the encoded message. Most frame and input JSON is ASCII.
    const size = /[^\x00-\x7f]/.test(body) ? encoder.encode(body).length : body.length;
    trace.packet(out,data,size);
    if (out) trace.maximum('bufferedBytes',current?.direct?.channel?.bufferedBytes);
  }
  function call(fn, value) {
    try { fn?.(value); }
    catch (err) { console.error('联机事件处理失败', err); }
  }
  function setState(next) {
    state = next;
    call(onState, state);
  }
  function offline(takenOver=false) {
    closeLink(current);
    if (state.online) setState({...state, online:false, room:null, takenOver, visits:[],
      friends:state.friends.map(f => ({...f, online:false}))});
  }
  const notice = text => call(onNotice, text);
  async function api(route, signal) {
    const options = route === 'session' ? {} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'
    };
    const res = await fetch('/api/auth/' + route, {...options, signal, cache:'no-store'});
    // Only the initial session probe can identify a static host. A failed
    // login, redirect, broken JSON response or lost connection cannot.
    if (route === 'session' && !started && boundAccount === undefined && !returning && !res.redirected &&
        ([404,405].includes(res.status) || res.ok && /^text\/html(?:\s*;|$)/i.test(res.headers.get('content-type')))) {
      standalone = true;
      return;
    }
    if (!res.ok) throw Object.assign(Error('登录服务不可用'), {status:res.status});
    return res.json();
  }
  async function changeLogin() {
    if (!available() || !auth.google || auth.busy || state.room) return;
    auth.busy = true;
    auth.message = '';
    call(onState, state);
    try {
      const signal = AbortSignal.timeout(15000);
      if (auth.account) {
        if (auth.flush && !await auth.flush()) {
          auth.message = '存档尚未同步，请稍后重试或先导出备份。';
          return;
        }
        await api('logout', signal);
        if (boundAccount) { location.reload(); return; }
        auth.account = null;
        auth.message = '已退出登录';
        replaced = false;
        current?.controller.abort();
        setState(emptyState());
        if (!current) connect();
      } else {
        const {url} = await api('google', signal);
        if (new URL(url).origin !== 'https://accounts.google.com') throw Error('登录地址无效');
        try { sessionStorage.setItem(returnKey, location.search); } catch {}
        location.assign(url);
      }
    } catch {
      auth.message = '未能完成操作，请稍后重试。';
    } finally {
      auth.busy = false;
      call(onState, state);
    }
  }
  function options(c, body, room) {
    const headers = {'Content-Type':'application/json'};
    if (c.session) headers.Authorization = 'Bearer ' + c.session;
    if (room) headers['X-Room'] = room;
    return {method:'POST', cache:'no-store', signal:c.controller.signal, headers, body};
  }
  function drain(c) {
    while (current === c && !c.controller.signal.aborted && !c.exclusive &&
           c.inflight < c.window && c.queue.length) {
      const next = c.queue[0];
      // Room changes are barriers. Never let a leave overtake a settlement.
      if (next.route === 'act' && c.inflight) return;
      c.queue.shift();
      if (next.room && next.room !== c.room) continue;
      c.exclusive = next.route === 'act';
      c.inflight++;
      transmit(c, next);
    }
  }
  async function transmit(c, {route, body, room}) {
    const request = options(c, body, room);
    if (route === 'send' && c.window > 1) request.headers['X-Send-Seq'] = String(++c.sequence);
    const timer = setTimeout(() => c.controller.abort(), 10000);
    try {
      const res = await fetch('/net/' + route, request);
      if (!res.ok && current === c) {
        const message = await res.text();
        if (res.status === 401) return; // Replacement or disconnect arrives on the stream.
        if (res.status !== 409) {
          notice(message || '未能完成联机操作');
          // An unaccepted sequence would otherwise block every later delta.
          if (route === 'send') c.controller.abort();
        }
      }
    } catch { c.controller.abort(); }
    finally {
      clearTimeout(timer);
      c.inflight--;
      if (route === 'act') c.exclusive = false;
      drain(c);
    }
  }
  function fitsMessage(body, limit) {
    if (!body || body.length > limit) return false;
    // Each UTF-16 code unit costs at most three UTF-8 bytes. Small input and
    // frame packets fit without allocating a second copy just to count bytes.
    return body.length * 3 <= limit || encoder.encode(body).length <= limit;
  }
  function enqueue(route, data) {
    const c = current;
    if (!state.online || !c?.session || c.controller.signal.aborted) {
      if (route === 'act') notice(available() ? '联机服务尚未连接' : '请通过联机服务器打开游戏');
      return false;
    }
    if (route === 'send' && !c.room) return false;
    let body;
    try { body = JSON.stringify(data); }
    catch { notice('联机消息格式不正确'); return false; }
    if (!fitsMessage(body, route === 'send' ? maxSize : 4096)) {
      notice('联机消息为空或超出大小限制');
      return false;
    }
    if (c.queue.length >= 128) {
      c.controller.abort();
      notice('网络拥堵，正在重新连接');
      return false;
    }
    c.queue.push({route, body, room:route === 'send' ? c.room : ''});
    if (route==='send' && state.room?.mode==='relay') measure(true,data,body);
    drain(c);
    return true;
  }
  // A channel may close after send() and before the guest processes a
  // settlement. Keep just one outstanding result in this tab, not on the relay.
  const endKey='tidehaven.direct.end';
  let pendingEnd;
  try { pendingEnd=JSON.parse(sessionStorage.getItem(endKey)||'null'); } catch {}
  function rememberEnd(record) {
    pendingEnd=record;
    try {
      if (record) sessionStorage.setItem(endKey,JSON.stringify(record));
      else sessionStorage.removeItem(endKey);
    } catch {}
  }
  function closeLink(c) {
    if (!c?.direct) return;
    const old=c.direct;
    c.direct=null;
    old.channel?.close();
  }
  function updateRoom(c, next) {
    const room=next.room;
    if (state.room?.key!==room?.key || state.room?.generation!==room?.generation || room?.away) c.probe=null;
    if (pendingEnd && (pendingEnd.room!==c.room || room?.role!=='host')) rememberEnd(null);
    if (!room || room.mode==='relay' || !room.mode && !c.iceServers) {
      closeLink(c);
      if (room) { room.mode='relay'; room.link='open'; }
      return setState(next);
    }
    if (room.mode!=='p2p') {
      closeLink(c);
      notice('服务器返回了未知的联机方式，请重新申请拜访');
      enqueue('act',{action:'leave',room:room.key});
      return setState({...next,room:null});
    }
    const {role,key,generation}=room;
    const old=c.direct;
    if (old && (key!==old.key || generation!==old.generation || room.away)) closeLink(c);
    if (room.away || room.failed) {
      room.reason=c.direct?.reason;
      closeLink(c);
      room.link=room.away?'connecting':'failed';
      return setState(next);
    }
    if (c.direct) {
      room.link=c.direct.status;room.reason=c.direct.reason;
      return setState(next);
    }
    const link=c.direct={key,generation,status:'connecting'};
    room.link=link.status;
    setState(next);
    const active=()=>current===c && c.direct===link && !c.controller.signal.aborted;
    const publish=()=>setState({...state,room:{...state.room,link:link.status,reason:link.reason}});
    function failed(reason) {
      if (!active() || link.status==='failed') return;
      link.status='failed';link.reason=reason;
      link.channel?.close();
      enqueue('send',{type:'linkFailed',generation});
      publish();
    }
    if (!window.PeerLink) return failed('此版本不支持直连，请刷新游戏');
    try {
      link.channel=window.PeerLink({
        role,iceServers:c.iceServers,
        signal:signal=>active() && link.status==='connecting' && enqueue('send',{type:'rtc',generation,signal}),
        onFail:failed,
        onOpen() {
          if (!active() || link.status!=='connecting') return;
          link.status='open';
          publish();
          if (!active() || role!=='host') return;
          if (pendingEnd?.room===key && !link.channel.send(pendingEnd.body))
            return failed('结算未送达，请重试直连');
          // publish() synchronously sends resume for an active host. A
          // delayed end notification may still belong to the old generation.
          if (!link.atSea && (pendingEnd?.room===key || state.room?.expedition))
            enqueue('send',{type:'voyage',generation,map:null});
        },
        onData(text) {
          if (!active() || link.status!=='open') return;
          const start=trace?.active?now():null;
          let data;
          try { data=JSON.parse(text); } catch { return failed('直连消息格式错误'); }
          measure(false,data,text);
          if (data?.type==='endAck') {
            if (role==='host' && pendingEnd?.room===key && pendingEnd.id===data.id) rememberEnd(null);
            return;
          }
          if (role==='guest' && data?.type==='end') {
            try { onMessage(data); }
            catch { return failed('结算未完成，请重试直连'); }
            link.channel.send(JSON.stringify({type:'endAck',id:data.receipt}));
          } else deliver(c,data);
          trace?.cost('receive',start);
        }
      });
    } catch { failed('无法创建直连，请检查浏览器支持'); }
  }
  function send(data) {
    const c=current,room=state.room;
    if (!state.online || !room || !c?.room || c.controller.signal.aborted) return false;
    if (room.mode==='relay') return enqueue('send',data);
    // A host can extract while the guest is offline. Keep that settlement
    // for the next direct channel just like an unacknowledged send.
    const link=c.direct;
    const host=room.role==='host',end=host && data?.type==='end';
    if (!end && link?.status!=='open') return false;
    const id=end?Date.now():null;
    let body;
    try { body=JSON.stringify(end?{...data,receipt:id}:data); }
    catch { notice('联机消息格式不正确');return false; }
    if (!fitsMessage(body,maxSize)) { notice('联机消息为空或超出大小限制');return false; }
    // A new voyage requires a fresh guest inventory. Never let a lost
    // receipt from the last voyage settle a later start or resume.
    if (pendingEnd && host && (data?.type==='start'||data?.type==='resume')) rememberEnd(null);
    if (end) rememberEnd({room:c.room,id,body});
    if (link?.status!=='open') return false;
    if (!link.channel.send(body)) return false;
    measure(true,data,body);
    if (host && (end || data?.type==='start' || data?.type==='resume')) {
      link.atSea=!end;
      enqueue('send',{type:'voyage',generation:link.generation,map:end?null:data.map});
    }
    return true;
  }
  // The HUD and the room panel share one round trip on the gameplay channel.
  const now=()=>window.performance?.now() ?? Date.now();
  const probeInterval=3000;
  let probeId=0;
  function latency() {
    const c=current,room=state.room;
    if (!c || c.controller.signal.aborted || !state.online || room?.link!=='open' || room.away) return null;
    const t=now();
    if (!c.probe || t-c.probe.start>=probeInterval) {
      // Drop stale readings after a missed reply or a suspended tab. Give
      // gameplay priority when the channel is full.
      const ms=c.probe?.answered && t-c.probe.start<2*probeInterval?c.probe.ms:null;
      // On a slow relay all HTTP slots can be in use every frame. Allow a
      // probe to wait for the next slot, never add one behind queued sends.
      if (c.queue.length || c.exclusive || c.direct?.channel?.backlogged) return ms;
      const id=++probeId;
      if (!send({type:'probe',id})) return null;
      c.probe={id,start:t,ms};
    }
    return c.probe?.ms ?? null;
  }
  function deliver(c,data) {
    if (data?.type==='probe') {
      if (Number.isSafeInteger(data.id)) send({type:'echo',id:data.id});
    } else if (data?.type==='echo') {
      if (c.probe && !c.probe.answered && c.probe.id===data.id) {
        c.probe.answered=true;
        c.probe.ms=Math.max(1,Math.round(now()-c.probe.start));
        trace?.maximum('rttMs',c.probe.ms);
      }
    } else call(onMessage,data);
  }
  function act(action,id,mode='p2p') {
    if (action==='allow') {
      if (mode==='p2p' && !current?.iceServers) {
        notice('服务器暂不支持直连，请更新服务器');
        return false;
      }
      return enqueue('act',{action,id,mode});
    }
    if (action==='retry' || action==='leave')
      return enqueue('act',{action,room:state.room?.key,generation:state.room?.generation});
    return enqueue('act',{action,id});
  }
  function receive(c, e) {
    if (e.type === 'ready') {
      c.session = e.session;
      if (Array.isArray(e.iceServers)) c.iceServers=e.iceServers;
      if (Number.isInteger(e.sendWindow) && e.sendWindow > 1) c.window = Math.min(4, e.sendWindow);
      if (!e.auth) return; // A Google session must never replace the local guest credential.
      account = e.auth;
      try { localStorage.setItem(accountKey, JSON.stringify(account)); }
      catch { notice('浏览器未允许本地存储，关闭后将无法保留好友码'); }
    } else if (e.type === 'state') {
      c.room = e.room;
      delay = 800;
      if(e.state.room)e.state.room.key=e.room;
      updateRoom(c,e.state);
    } else if (e.type === 'message') {
      if (!c.room || e.room!==c.room) return;
      if (state.room?.mode==='relay') deliver(c,e.data);
      else if (e.data?.type==='rtc' && c.direct?.status==='connecting' && e.data.generation===c.direct.generation)
        c.direct.channel?.receive(e.data.signal);
    } else if (e.type === 'notice') notice(e.text);
    // All authenticated requests count as heartbeats on the relay.
    else if (e.type === 'ping' && !c.inflight) enqueue('pong', {});
    else if (e.type === 'signedOut') {
      closeLink(c);
      if (boundAccount) { if (!auth.busy) location.reload(); return; }
      auth.account = null;
      auth.message = auth.busy ? '已退出登录' : '登录已失效，请重新登录。';
      setState(emptyState());
    } else if (e.type === 'replaced') {
      replaced = true;
      offline(true);
      notice('此好友码已在另一页面登录，当前页面已离线');
    }
  }
  async function connect() {
    if (current || paused || replaced || !available()) return;
    clearTimeout(retry);
    const c = current = {controller:new AbortController(), session:'', room:'', queue:[],
      window:1, sequence:0, inflight:0, exclusive:false};
    const watch = () => {
      clearTimeout(c.timeout);
      c.timeout = setTimeout(() => c.controller.abort(), 30000);
    };
    watch();
    try {
      const session = await api('session', c.controller.signal);
      if (c !== current || c.controller.signal.aborted) return;
      if (boundAccount !== undefined && boundAccount !== (session.account?.id || '')) {
        replaced = true;
        location.reload();
        return;
      }
      auth.google = session.google;
      auth.required = session.required;
      if (auth.account && !session.account) auth.message = '登录已失效，请重新登录。';
      auth.account = session.account;
      if (result) {
        auth.message = result === '#google-ok' && auth.account ? '已成功登录' : 'Google 授权未完成，请重试。';
        result = '';
      }
      call(onState, state);
      if (auth.required && !auth.account) {
        c.waitLogin = true;
        return;
      }
      const credentials = auth.account ? {google:true} : account || {};
      const res = await fetch('/net/connect', options(c, JSON.stringify(credentials)));
      if (c !== current) return;
      if (!res.ok || !res.headers.get('content-type')?.startsWith('text/event-stream')) {
        if (res.status === 401 && auth.account) return; // Session changed between requests.
        if ([401,403,404,405].includes(res.status) || res.ok) {
          replaced = true;
          notice(res.status === 401 ? '好友码无法登录，请确认服务器地址' : '当前网页未提供联机服务');
        }
        return;
      }
      const reader = res.body.getReader(), decoder = new TextDecoder();
      let pending = '';
      while (c === current) {
        const {value, done} = await reader.read();
        if (done || c !== current) break;
        watch();
        pending += decoder.decode(value, {stream:true});
        let end;
        while ((end = pending.indexOf('\n\n')) >= 0) {
          const frame = pending.slice(0, end);
          pending = pending.slice(end + 2);
          if (frame.startsWith('data: ')) {
            const start=trace?.active?now():null;
            const event=JSON.parse(frame.slice(6));
            if (event.type==='message' && c.room===event.room && state.room?.mode==='relay') {
              measure(false,event.data,frame);
              receive(c,event);
              trace?.cost('receive',start);
            } else receive(c,event);
          }
        }
      }
    } catch (err) {
      // Static copies served over HTTP have no session API or relay.
      if ([403,404,405].includes(err.status)) {
        replaced = true;
        notice('当前网页未提供联机服务');
      }
    }
    finally {
      clearTimeout(c.timeout);
      c.controller.abort();
      closeLink(c);
      if (c === current) {
        current = null;
        const wasOnline = state.online;
        offline();
        if (!paused && !replaced && !c.waitLogin) {
          if (wasOnline) notice('与服务器断开，正在重新连接');
          retry = setTimeout(connect, delay);
          delay = Math.min(10000, delay * 2);
        }
      }
    }
  }
  function start(stateHandler, messageHandler, noticeHandler, diagnostics) {
    trace=diagnostics;
    onState = stateHandler;
    onMessage = messageHandler;
    onNotice = noticeHandler;
    call(onState, state);
    if (started || !available()) return;
    started = true;
    try { account = JSON.parse(localStorage.getItem(accountKey) || 'null'); }
    catch { account = null; }
    window.addEventListener('pagehide', () => {
      paused = true;
      clearTimeout(retry);
      current?.controller.abort();
      offline();
    });
    window.addEventListener('pageshow', () => {
      if (paused) { paused = false; connect(); }
    });
    window.addEventListener('offline', () => current?.controller.abort());
    window.addEventListener('online', connect);
    connect();
  }
  window.Net = {
    get standalone() { return standalone; },
    get state() { return state; },
    get backlogged() {
      if (state.room?.mode==='p2p') return current?.direct?.channel?.backlogged ?? true;
      return !!current && (current.queue.length > 0 || current.inflight >= current.window || current.exclusive);
    },
    start, auth, returning, changeLogin, prepare,
    act, send, latency
  };
})();
