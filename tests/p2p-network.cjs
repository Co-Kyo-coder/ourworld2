'use strict';
// Two real game instances, the browser network code and the HTTP room service.
// Only the final WebRTC hop is simulated. Opening it is deliberately gated so
// that connecting, failed, superseded and ready channels can all be exercised.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:wait}=require('node:timers/promises');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm');
const {createServer}=require('../server.cjs');
const {tab}=require('./coop-fixture.cjs');
const script=new vm.Script(fs.readFileSync(path.join(__dirname,'../src/network.js'),'utf8'),{filename:'src/network.js'});

async function until(check,label){
  const start=Date.now();
  while(!check()){
    if(Date.now()-start>5000)throw Error('Timeout waiting for '+label);
    await wait(10)
  }
}

async function pair(t){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'ow2-peer-'));
  const server=createServer({env:{},dataDir});
  const tabs=[],links=[],posted=[],direct=[];
  t.after(async()=>{
    for(const p of tabs)p.events.pagehide();
    await server.stop();
    fs.rmSync(dataDir,{recursive:true,force:true})
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  function PeerLink(options){
    const {role,signal}=options;
    const link={
      ...options,backlogged:false,signals:[],
      receive(msg){
        link.signals.push(msg);
        if(msg.type==='offer'&&role==='guest'){
          link.other=links.find(other=>other.sdp===msg.sdp);
          link.other.other=link;
          signal({type:'answer',sdp:'v=0\r\ns=answer\r\n'})
        }else if(msg.type==='answer'&&role==='host')link.negotiated=true
      },
      send(text){
        if(link.closed||!link.open||!link.other.open)return false;
        const packet=JSON.parse(text);
        direct.push(packet);
        // A successful enqueue does not guarantee arrival before a disconnect.
        if(link.drop===packet.type){link.drop=null;return true}
        queueMicrotask(()=>link.other.onData(text));
        return true
      },
      close(){link.closed=true}
    };
    links.push(link);
    if(role==='host'){
      link.sdp='v=0\r\ns=offer-'+links.length+'\r\n';
      queueMicrotask(()=>signal({type:'offer',sdp:link.sdp}))
    }
    return link
  }
  function client(){
    const p=tab(undefined,{seed:tabs.length+1}),events={};
    let authorization;
    Object.assign(p.ctx,{
      location:new URL(base),PeerLink,TextDecoder,AbortController,setTimeout,clearTimeout,
      addEventListener:(name,fn)=>{events[name]=fn},
      fetch:(route,opts)=>{
        if(opts.headers?.Authorization)authorization=opts.headers.Authorization;
        if(route==='/net/send')posted.push(JSON.parse(opts.body));
        return fetch(base+route,{...opts,headers:{...opts.headers,Origin:base}})
      }
    });
    script.runInContext(p.ctx);
    // Reproduce a delayed request independently of the browser's own filters.
    p.latePost=(key,data)=>fetch(base+'/net/send',{method:'POST',
      headers:{Origin:base,Authorization:authorization,'Content-Type':'application/json','X-Room':key},
      body:JSON.stringify(data)});
    p.events=events;p.net=p.ctx.Net;p.tick=p.ctx.Coop(p.g,p.net);
    tabs.push(p);return p
  }
  const a=client(),b=client();
  const both=fn=>tabs.every(p=>fn(p.net.state.room));
  await until(()=>tabs.every(p=>p.net.state.online),'online players');
  const host=a.net.state.id,guest=b.net.state.id;
  b.net.act('add',host);
  await until(()=>a.net.state.requests.length,'friend request');
  a.net.act('accept',guest);
  await until(()=>tabs.every(p=>p.net.state.friends.length),'friendship');
  async function join(mode){
    b.net.act('visit',host);
    await until(()=>a.net.state.visits.length,'visit');
    if(mode)a.net.act('allow',guest,mode);
    else a.net.act('allow',guest);
    await until(()=>both(room=>room?.mode===(mode||'p2p')),'selected room mode')
  }
  async function handshake(){
    const offer=()=>links.find(l=>l.role==='host'&&!l.closed&&!l.open&&l.negotiated);
    await until(offer,'offer and answer through the room service');
    return offer()
  }
  async function open(link){
    link.open=link.other.open=true;
    link.onOpen();link.other.onOpen();
    await until(()=>both(room=>room?.link==='open')&&a.g.coop&&b.g.guest,'joined island')
  }
  return {a,b,links,direct,posted,both,join,handshake,open}
}

test('P2P is the default and a failed attempt can only retry as P2P',async t=>{
  const {a,b,posted,links,both,join,handshake,open}=await pair(t);
  await join();
  const first=await handshake(),{key,generation}=a.net.state.room;
  assert(both(room=>room.link==='connecting'));
  assert.equal((await a.latePost(key,{type:'frame',seq:1,generation})).status,409);
  assert(!a.g.peer&&!b.g.peer);
  assert.equal(b.net.send({type:'input',x:1}),false);
  first.onFail('模拟直连失败');
  await until(()=>both(room=>room?.link==='failed'),'failure visible to both players');
  assert(both(room=>room.mode==='p2p'&&room.key===key));
  assert.equal(a.net.send({type:'frame',seq:1}),false);
  assert.equal(links.length,2);
  b.net.act('retry');a.net.act('retry');
  const next=await handshake();
  assert(both(room=>room.mode==='p2p'&&room.generation===generation+1&&room.key===key));
  const oldCandidate={type:'rtc',generation,signal:{type:'candidate',candidate:{candidate:'candidate:old'}}};
  assert.equal((await a.latePost(key,oldCandidate)).status,409);
  first.onOpen();first.other.onFail('上一次连接失败');
  assert(both(room=>room.link==='connecting'));
  await open(next);
  assert.equal(a.net.latency(),null);
  await until(()=>a.net.latency()>0,'direct latency probe');
  next.backlogged=true;assert(a.net.backlogged);next.backlogged=false;
  assert(posted.every(p=>['rtc','linkFailed'].includes(p.type)));
  assert.equal(posted.filter(p=>p.type==='rtc').length,4);

  a.net.act('leave');
  await until(()=>both(room=>!room),'room closed');
  await join('relay');
  await until(()=>a.g.coop&&b.g.guest,'explicit relay session');
  assert.equal(a.net.latency(),null);
  await until(()=>a.net.latency()>0,'relay latency probe');
  assert.notEqual(a.net.state.room.key,key);
  assert.equal(links.length,4);
  assert(posted.some(p=>p.type==='ready'));
  assert(next.closed&&next.other.closed);
  assert.equal((await a.latePost(key,{type:'notice',text:'过期消息'})).status,409);
  next.other.onData(JSON.stringify({type:'notice',text:'过期消息'}));
  next.onFail('过期中断');
  next.signal({type:'offer',sdp:'v=0\r\ns=expired\r\n'});
  a.net.send({type:'notice',text:'服务器中转已连接'});
  await until(()=>b.notices.includes('服务器中转已连接'),'relay notification');
  assert(!b.notices.includes('过期消息'));
  assert(both(room=>room.mode==='relay'));
  assert.equal(posted.filter(p=>p.type==='rtc').length,4)
});

test('chat follows the room transport, survives departure and clears when the visit ends',async t=>{
  const {a,b,posted,direct,both,join,handshake,open}=await pair(t);
  const chats=packets=>packets.filter(m=>m.type==='chat').map(m=>m.text);
  async function speak(from,to,text){
    const index=to.g.chat.messages.length;
    assert.equal(from.g.chat.send(text),true);
    await until(()=>to.g.chat.messages.length>index,'chat delivery');
    for(const client of [from,to]){
      const messages=client.g.chat.messages;
      assert.equal(messages.length,index+1);
      assert.equal(messages[index].text,text);
      assert.equal(messages[index].mine,client===from)
    }
    assert.equal(to.g.chat.messages[index].name,from.net.state.name)
  }
  await join('p2p');
  const link=await handshake();
  assert.equal(a.g.chat.send('还在连接'),false);
  await open(link);
  await speak(a,b,'码头见！');
  await speak(b,a,'我到了');
  link.onFail('模拟直连中断');
  await until(()=>both(room=>room?.link==='failed'),'disconnected peers');
  assert.equal(b.g.chat.send('没有发出'),false);
  assert.deepEqual(chats(direct),['码头见！','我到了']);
  assert.deepEqual(chats(posted),[]);

  a.net.act('leave');
  await until(()=>both(room=>!room),'room closed');
  for(const client of [a,b])assert.equal(client.g.chat.messages.length,0);
  await join('relay');
  await until(()=>a.g.coop&&b.g.guest&&b.g.s!==b.g.own,'relay visit');
  await speak(b,a,'可以出航了');
  a.g.start(a.ctx.Maps[0]);
  await until(()=>b.g.run,'expedition');
  await speak(a,b,'跟我走');
  for(const client of [a,b])assert.equal(client.g.chat.messages[0].text,'可以出航了');
  assert.deepEqual(chats(posted),['可以出航了','跟我走']);
  assert.deepEqual(chats(direct),['码头见！','我到了'])
});

test('P2P transfers expedition, pack, movement and settlement data directly across a reconnect',async t=>{
  const {a,b,posted,direct,both,join,handshake,open}=await pair(t);
  await join('p2p');
  await open(await handshake());
  const {key,generation}=a.net.state.room;
  a.g.start(a.ctx.Maps[0]);
  await until(()=>b.g.run&&both(room=>room.expedition==='snowpost'),'raid');
  a.tick(.06,{});
  await until(()=>direct.some(m=>m.type==='frame'),'initial snapshot');
  const item=k=>b.g.pack().items.find(i=>i.k===k);
  const wood=item('wood'),stone=item('stone');
  b.g.bagOp({action:'move',id:wood.id,k:wood.k,n:wood.n,rot:wood.rot,targetId:stone.id,
    x:stone.x,y:stone.y,pocket:stone.pocket});
  b.tick(.06,{x:1});
  await until(()=>a.g.remote.x===1,'direct input');
  a.tick(.06,{});
  await until(()=>item('wood').x===stone.x&&item('stone').x===wood.x,'confirmed item swap');
  b.events.pagehide();
  await until(()=>a.g.awayGuest&&a.net.state.room.away,'guest away');
  assert(!a.g.reconnect);
  b.events.pageshow();
  const resumed=await handshake();
  await open(resumed);
  await until(()=>!a.g.reconnect&&!b.g.reconnect&&direct.some(m=>m.type==='resume'),'resumed raid');
  assert(both(room=>room.mode==='p2p'&&room.key===key&&room.generation>generation));
  assert.equal(item('wood').x,stone.x);
  const returned=b.g.own.returned,hostReturned=a.g.own.returned;
  resumed.drop='end';
  a.g.finish(true,'撤离');
  assert(!a.g.run&&b.g.run);
  assert.equal(resumed.drop,null);
  resumed.onFail('结算传输中断');
  await until(()=>both(room=>room?.link==='failed'),'lost settlement');
  assert.equal(b.g.own.returned,returned);
  a.net.act('retry');
  await open(await handshake());
  await until(()=>!b.g.run&&both(room=>!room.expedition),'settlement');
  assert.equal(direct.filter(m=>m.type==='end').length,2);
  assert.equal(a.g.own.returned,hostReturned+1);
  assert.equal(b.g.own.returned,returned+1);
  assert.equal(item('wood').x,stone.x);
  for(const type of ['ready','island','start','input','frame','pack','resume','end'])
    assert(direct.some(m=>m.type===type),type);
  assert(posted.every(p=>['rtc','voyage','linkFailed'].includes(p.type)));
  for(const p of posted.filter(p=>p.type==='voyage'))assert(!p.pack&&!p.loot&&!p.seed)
});

for(const mode of ['p2p','relay'])test(mode+' host can extract alone and deliver the result when the guest returns',async t=>{
  const {a,b,join,open,handshake,both}=await pair(t);
  await join(mode);
  if(mode==='p2p')await open(await handshake());
  else await until(()=>a.g.coop&&b.g.guest,'relay visit');
  const h=a.g,v=b.g;
  h.start(a.ctx.Maps[0]);
  await until(()=>v.run&&both(room=>room?.expedition==='snowpost'),'expedition');
  b.events.pagehide();
  await until(()=>h.awayGuest&&a.net.state.room.away,'guest disconnected');
  assert(!h.reconnect&&!h.peer);
  h.run.c.enemies=[];
  const {x,z}=h.w.exit;
  Object.assign(h.p,{x,z,y:h.w.heightAt(x,z)});
  h.interact(h.w.exit);
  assert(h.run.exiting);
  for(let i=0;i<155&&h.run;i++)h.tick(1/60,{});
  assert(!h.run&&v.run);
  assert.equal(h.own.returned,1);
  b.events.pageshow();
  if(mode==='p2p')await open(await handshake());
  await until(()=>!v.run&&h.coop&&both(room=>!room.expedition),'guest settlement');
  assert.equal(v.own.returned,1);
  assert.equal(v.own.log.length,1);
  assert.equal(h.own.log.length,1)
});

test('a lost end receipt cannot settle the next expedition when direct play reconnects',async t=>{
  const {a,b,join,open,handshake,both,direct}=await pair(t);
  await join();
  const first=await handshake();
  await open(first);
  async function depart(){
    a.g.start(a.ctx.Maps[0]);
    await until(()=>b.g.run&&both(room=>room.expedition==='snowpost'),'expedition')
  }
  await depart();
  first.other.drop='endAck';
  a.g.finish(true,'撤离');
  await until(()=>!b.g.run&&a.g.coop&&both(room=>!room.expedition),'completed first trip');
  assert.equal(first.other.drop,null);
  const returned=b.g.own.returned;
  await depart();
  first.onFail('第二次出航后断线');
  await until(()=>both(room=>room?.link==='failed'),'interrupted second trip');
  a.net.act('retry');
  await open(await handshake());
  await until(()=>direct.some(m=>m.type==='resume')&&!b.g.reconnect,'resumed second trip');
  assert.equal(direct.filter(m=>m.type==='end').length,1);
  assert(a.g.run&&b.g.run);
  assert.equal(b.g.own.returned,returned)
});

for(const lost of [true,false])test('a stale voyage update clears on reconnect even with a '+(lost?'lost':'delivered')+' result',async t=>{
  const {a,b,join,open,handshake,both}=await pair(t);
  await join();
  const first=await handshake();
  await open(first);
  a.g.start(a.ctx.Maps[0]);
  await until(()=>b.g.run&&both(room=>room.expedition==='snowpost'),'expedition');
  const original=a.ctx.fetch,old=a.net.state.room.generation;
  // The guest reconnects before the previous channel's final HTTP request
  // reaches the server. Both its receipt and voyage state now need repair.
  a.ctx.fetch=async(route,opts)=>{
    if(route==='/net/send'&&JSON.parse(opts.body).map===null)
      await until(()=>a.net.state.room?.generation>old,'new room generation');
    return original(route,opts)
  };
  if(lost)first.drop='end';
  a.g.finish(true,'撤离');
  if(!lost)await until(()=>!b.g.run&&a.g.coop,'received settlement');
  b.events.pagehide();
  await until(()=>a.net.state.room?.away,'guest disconnected');
  b.events.pageshow();
  await open(await handshake());
  await until(()=>!b.g.run&&both(room=>!room.expedition),'room and both players back home');
  assert.equal(b.g.own.returned,1)
});
