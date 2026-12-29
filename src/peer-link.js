// A room owns one reliable ordered channel. Only SDP and ICE candidates use
// signalling. The caller owns retries and the room's choice of transport.
'use strict';
window.PeerLink = ({role, iceServers = [], signal, onOpen, onData, onFail}) => {
  const label = 'ourworld2-v1', limit = 128 * 1024, chunk = 16 * 1024;
  const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', {fatal:true});
  const early = [];
  let pc, channel, closed = false, opened = false, described = false;
  let sentHello = false, gotHello = false, heartbeat, missed = 0, disconnected;
  let assembly, used = 0;
  const deadline = setTimeout(() => fail('直连超时，请确认双方网络后重试'), 15000);

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(deadline);
    clearTimeout(disconnected);
    clearInterval(heartbeat);
    early.length = 0;
    assembly = null;
    channel?.close();
    pc?.close();
  }
  function fail(reason = '直连已断开') {
    if (closed) return;
    close();
    onFail(reason);
  }
  function write(data) {
    if (closed) return false;
    try {
      if (channel.readyState !== 'open') throw Error();
      channel.send(data);
      return true;
    } catch {
      fail();
      return false;
    }
  }
  function send(text) {
    if (closed || !opened || typeof text !== 'string' || !text.length || text.length > limit) return false;
    if (channel.bufferedAmount > 4 * limit) {
      fail('直连网络拥堵，请重试');
      return false;
    }
    // Small JSON messages need no framing. Larger messages are split on
    // byte boundaries and decoded only after the final ordered fragment.
    const size = Math.min(chunk, pc.sctp?.maxMessageSize || chunk);
    if (text.length * 3 <= size) return write(text);
    const bytes = encoder.encode(text);
    if (bytes.length > limit) return false;
    if (bytes.length <= size) return write(text);
    if (size < 1024) {
      fail('双方浏览器不支持此直连消息大小');
      return false;
    }
    for (let offset = 0; offset < bytes.length;) {
      const part = bytes.subarray(offset, offset + size - 1);
      offset += part.length;
      const packet = new Uint8Array(part.length + 1);
      packet[0] = offset < bytes.length ? 1 : 0;
      packet.set(part, 1);
      if (!write(packet)) return false;
    }
    return true;
  }
  function ready() {
    if (closed || opened || !sentHello || !gotHello) return;
    clearTimeout(deadline);
    opened = true;
    // Detect a frozen tab or silent network loss even without an ICE event.
    heartbeat = setInterval(() => {
      if (closed) return;
      if (++missed > 3) fail('直连长时间没有响应');
      else if (missed > 1) write('ping');
    }, 2500);
    onOpen();
  }
  function incoming({data}) {
    if (closed) return;
    missed = 0;
    if (data === 'hello' && !gotHello) {
      gotHello = true;
      return ready();
    }
    if (!opened) return fail('直连握手失败');
    if (data === 'ping') return write('pong');
    if (data === 'pong') return;
    const invalid = '直连消息异常，请重试';
    if (typeof data === 'string') {
      if (used || !data.length || data.length > chunk ||
          (data.length * 3 > chunk && encoder.encode(data).length > chunk)) return fail(invalid);
      return onData(data);
    }
    if (!(data instanceof ArrayBuffer) || data.byteLength < 2 || data.byteLength > chunk) return fail(invalid);
    const bytes = new Uint8Array(data);
    if (bytes[0] > 1 || used + bytes.length - 1 > limit) return fail(invalid);
    assembly ??= new Uint8Array(limit);
    assembly.set(bytes.subarray(1), used);
    used += bytes.length - 1;
    if (bytes[0]) return;
    let text;
    try { text = decoder.decode(assembly.subarray(0, used)); }
    catch { return fail(invalid); }
    used = 0;
    onData(text);
  }
  function attach(dc) {
    if (closed || channel || dc.label !== label || !dc.ordered ||
        dc.maxRetransmits != null || dc.maxPacketLifeTime != null) {
      dc.close();
      return fail('直连通道不匹配');
    }
    channel = dc;
    dc.binaryType = 'arraybuffer';
    dc.onclose = dc.onerror = () => fail();
    dc.onmessage = incoming;
    dc.onopen = () => {
      if (closed || sentHello) return;
      sentHello = write('hello');
      ready();
    };
    // A remote datachannel event can arrive with readyState already open.
    if (dc.readyState === 'open') dc.onopen();
  }
  function checkState() {
    if (closed) return;
    const states = [pc.connectionState, pc.iceConnectionState];
    if (states.includes('failed') || states.includes('closed')) return fail(opened ? undefined : '未能建立直连');
    if (states.includes('disconnected')) disconnected ??= setTimeout(() => fail(), 4000);
    else { clearTimeout(disconnected); disconnected = null; }
  }
  function publish(message) {
    if (!closed && !opened && signal(message) === false) fail('未能交换直连信息');
  }
  async function describe(offer) {
    const local = offer ? await pc.createOffer() : await pc.createAnswer();
    if (closed) return;
    await pc.setLocalDescription(local);
    publish({type:local.type, sdp:local.sdp});
  }
  async function start() {
    if (closed) return;
    if (!window.RTCPeerConnection) return fail('当前浏览器不支持 P2P 直连');
    // STUN can discover a public endpoint. Never configure a TURN relay.
    const urls = iceServers.flatMap(s => s.urls).filter(url => typeof url === 'string' && /^stuns?:/i.test(url));
    pc = new window.RTCPeerConnection({iceServers:urls.length ? [{urls}] : []});
    pc.onconnectionstatechange = pc.oniceconnectionstatechange = checkState;
    pc.onicecandidate = ({candidate}) => {
      if (!candidate?.candidate || candidate.type === 'relay') return;
      publish({type:'candidate', candidate:candidate.toJSON()});
    };
    if (role === 'host') {
      attach(pc.createDataChannel(label, {ordered:true}));
      await describe(true);
    } else {
      pc.ondatachannel = event => attach(event.channel);
    }
  }
  const relay = /\btyp\s+relay\b/i;
  async function add(candidate) {
    if (closed) return;
    try { await pc.addIceCandidate(candidate); }
    catch (err) {
      // One unresolvable interface must not invalidate other direct paths.
      if (err.name !== 'OperationError') throw err;
    }
  }
  async function apply(message) {
    if (closed || opened) return;
    const {type, candidate, sdp} = message;
    if (type === 'candidate') {
      if (typeof candidate?.candidate !== 'string' || relay.test(candidate.candidate)) return;
      if (described) return add(candidate);
      if (early.length >= 64) return fail('直连候选地址过多');
      early.push(candidate);
      return;
    }
    if (described || type !== (role === 'host' ? 'answer' : 'offer')) return;
    if (typeof sdp !== 'string' || relay.test(sdp)) return fail('直连协商信息无效');
    await pc.setRemoteDescription({type, sdp});
    if (closed) return;
    described = true;
    for (const candidate of early) await add(candidate);
    early.length = 0;
    if (!closed && role === 'guest') await describe(false);
  }
  // Both startup and remote descriptions are asynchronous. Serialize them
  // so a candidate cannot race setRemoteDescription or a cancelled offer.
  const rejected = () => fail('双方未能建立直连，请检查网络后重试');
  let jobs = Promise.resolve().then(start).catch(rejected);
  function receive(message) {
    if (!closed && !opened) jobs = jobs.then(() => apply(message)).catch(rejected);
  }
  return {receive, send, close, get bufferedBytes(){return channel?.bufferedAmount||0}, get backlogged() {
    return closed || !opened || channel.bufferedAmount >= limit / 2;
  }};
};
