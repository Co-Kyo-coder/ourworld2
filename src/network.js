// Incoming events use one streamed response. A serial POST queue preserves input order.
(() => {
  'use strict';
  const accountKey = 'tidehaven.account.v1';
  const encoder = new TextEncoder();
  const maxSize = 128 * 1024;
  const available = location.protocol === 'http:' || location.protocol === 'https:';
  let state = {online:false, id:'', name:'', friends:[], requests:[], visits:[], room:null};
  let onState, onMessage, onNotice, account, current, retry, started = false, paused = false;
  let delay = 800, replaced = false;
  function call(fn, value) {
    try { fn?.(value); }
    catch (err) { console.error('联机事件处理失败', err); }
  }
  function setState(next) {
    state = next;
    call(onState, state);
  }
  function offline(takenOver=false) {
    if (state.online) setState({...state, online:false, room:null, takenOver, visits:[],
      friends:state.friends.map(f => ({...f, online:false}))});
  }
  const notice = text => call(onNotice, text);
  function options(c, body, room) {
    const headers = {'Content-Type':'application/json'};
    if (c.session) headers.Authorization = 'Bearer ' + c.session;
    if (room) headers['X-Room'] = room;
    return {method:'POST', cache:'no-store', signal:c.controller.signal, headers, body};
  }
  async function drain(c) {
    c.sending = true;
    try {
      while (current === c && c.queue.length && !c.controller.signal.aborted) {
        const {route, body, room} = c.queue.shift();
        if (room && room !== c.room) continue;
        const timer = setTimeout(() => c.controller.abort(), 10000);
        try {
          const res = await fetch('/net/' + route, options(c, body, room));
          if (!res.ok && current === c) {
            const message = await res.text();
            if (res.status === 401) break; // The stream delivers the replacement or disconnect.
            if (res.status !== 409) notice(message || '未能完成联机操作');
          }
        } finally { clearTimeout(timer); }
      }
    } catch { c.controller.abort(); }
    finally { c.sending = false; }
  }
  function enqueue(route, data) {
    const c = current;
    if (!state.online || !c?.session || c.controller.signal.aborted) {
      if (route === 'act') notice(available ? '联机服务尚未连接' : '请通过联机服务器打开游戏');
      return;
    }
    if (route === 'send' && !c.room) return;
    let body;
    try { body = JSON.stringify(data); }
    catch { return notice('联机消息格式不正确'); }
    if (!body || encoder.encode(body).length > (route === 'send' ? maxSize : 4096))
      return notice('联机消息为空或超出大小限制');
    if (c.queue.length >= 128) {
      c.controller.abort();
      return notice('网络拥堵，正在重新连接');
    }
    c.queue.push({route, body, room:route === 'send' ? c.room : ''});
    if (!c.sending) drain(c);
  }
  function receive(c, e) {
    if (e.type === 'ready') {
      c.session = e.session;
      account = e.auth;
      try { localStorage.setItem(accountKey, JSON.stringify(account)); }
      catch { notice('浏览器未允许本地存储，关闭后将无法保留好友码'); }
    } else if (e.type === 'state') {
      c.room = e.room;
      delay = 800;
      if(e.state.room)e.state.room.key=e.room;
      setState(e.state);
    } else if (e.type === 'message') {
      if (c.room && e.room === c.room) call(onMessage, e.data);
    } else if (e.type === 'notice') notice(e.text);
    else if (e.type === 'ping') enqueue('pong', {});
    else if (e.type === 'replaced') {
      replaced = true;
      offline(true);
      notice('此好友码已在另一页面登录，当前页面已离线');
    }
  }
  async function connect() {
    if (current || paused || replaced || !available) return;
    clearTimeout(retry);
    const c = current = {controller:new AbortController(), session:'', room:'', queue:[]};
    const watch = () => {
      clearTimeout(c.timeout);
      c.timeout = setTimeout(() => c.controller.abort(), 30000);
    };
    watch();
    try {
      const res = await fetch('/net/connect', options(c, JSON.stringify(account || {})));
      if (c !== current) return;
      if (!res.ok || !res.headers.get('content-type')?.startsWith('text/event-stream')) {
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
          if (frame.startsWith('data: ')) receive(c, JSON.parse(frame.slice(6)));
        }
      }
    } catch { /* Reconnect with the same account so the server can restore its reserved seat. */ }
    finally {
      clearTimeout(c.timeout);
      c.controller.abort();
      if (c === current) {
        current = null;
        const wasOnline = state.online;
        offline();
        if (!paused && !replaced) {
          if (wasOnline) notice('与服务器断开，正在重新连接');
          retry = setTimeout(connect, delay);
          delay = Math.min(10000, delay * 2);
        }
      }
    }
  }
  function start(stateHandler, messageHandler, noticeHandler) {
    onState = stateHandler;
    onMessage = messageHandler;
    onNotice = noticeHandler;
    call(onState, state);
    if (started || !available) return;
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
    get state() { return state; },
    start,
    act: (action, id) => enqueue('act', {action, id}),
    send: data => enqueue('send', data)
  };
})();
