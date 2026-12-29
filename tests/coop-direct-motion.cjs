'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

// Two real simulations on a flat map. Deliver ordered JSON over a virtual
// link so stalls and displayed position age can be measured independently
// of the speed of the computer running the tests.
const maps=[{id:'snowpost',theme:'snow',w:80,h:80,objects:[],enemies:[],
  spawn:[24,24],exit:[1,1],grid:Array(80).fill('.'.repeat(80))}];
function walk(mode,rtt,jitter=0,slow=false){
  const a=tab(undefined,{seed:1,maps}),b=tab(undefined,{seed:2,maps});
  for(const t of [a,b]){
    t.tick=t.ctx.Coop(t.g,{
      state:{room:{mode}},
      start:(...callbacks)=>t.net.start(...callbacks),
      send:packet=>t.net.send(packet)
    })
  }
  const {host,guest,flush}=link(a,b),h=a.g,v=b.g;
  h.start(a.ctx.Maps[0]);flush();
  assert.equal(v.p.x,h.peer.x);assert.equal(v.peer.x,h.p.x);
  const up=[],down=[],step=1000/120;
  let age=0,samples=0,stalls=0,frames=0,start,speedError=0;
  let nextHost=0,lastHost=-2,hostFrames=0;
  const stop=slow?1260:480;
  for(let i=0;i<stop+120;i++){
    const now=i*step,walking=i>=60&&i<stop;
    for(const [queue,to] of [[up,a],[down,b]]){
      while(queue.length&&queue[0].at<=now+1e-7)to.net.receive(JSON.parse(queue.shift().body))
    }
    const oldX=h.peer.x,oldZ=v.peer.z,local=v.p.x;
    if(i===nextHost){
      a.ctx.CoopSync.advance(h,host,(i-lastHost)/120,{z:walking?1:0});
      lastHost=i;
      // Once every 30 rendered frames the host spends 100 ms drawing.
      nextHost+=slow&&++hostFrames%30===0?12:2;
      assert(a.wire.length<=1,'catch-up must not burst snapshots')
    }
    b.ctx.CoopSync.advance(v,guest,1/120,{x:walking?1:0});
    if(i===60)assert(v.p.x>h.peer.x,'local response must precede the first acknowledgement');
    const expected=walking?3.95/120:0;
    assert(Math.abs(v.p.x-local-expected)<1e-6,'guest correction at tick '+i);
    if(walking&&v.peer.z!==oldZ)start??=now-500;
    if(i>180&&walking){
      samples++;
      if(v.peer.z===oldZ||i===lastHost&&h.peer.x===oldX)stalls++;
      speedError+=Math.abs((v.peer.z-oldZ)/expected-1);
      // 3.95 tiles per second is the unmodified walking speed.
      age+=(h.p.z-v.peer.z)*1000/3.95;
      frames+=a.wire.length
    }
    const arrival=now+rtt/2+jitter*Math.sin(i/6);
    for(const [from,queue] of [[a,down],[b,up]])for(const body of from.wire.splice(0)){
      queue.push({at:Math.max(queue.at(-1)?.at||0,arrival),body})
    }
  }
  assert(Math.abs(h.peer.x-v.p.x)<1e-6&&Math.abs(v.peer.z-h.p.z)<1e-6);
  return {age:age/samples,start,stalls,hz:frames*120/samples,speedError:speedError/samples}
}

for(const rtt of [50,100,150])test('direct motion minimizes display delay at '+rtt+' ms RTT',()=>{
  const m=walk('p2p',rtt);
  assert(m.hz>=29&&m.hz<=31);
  assert(m.start<rtt/2+70);
  assert(m.age>0&&m.age<rtt/2+80);
  assert.equal(m.stalls,0)
});

test('direct motion absorbs a varying 50–150 ms round trip without stalling either player',()=>{
  const m=walk('p2p',100,25);
  assert.equal(m.stalls,0);
  assert(m.speedError<.04);
  assert(m.age<150)
});

for(const mode of ['p2p','relay']){
  test(mode+' repeated 100 ms host frames cannot accumulate movement debt and rewind the guest',()=>{
    const m=walk(mode,100,0,true);
    assert(m.stalls<10,'remote movement should recover after the first slow frames')
  })
}

test('a slow guest sends one ordered input batch with a single button edge',()=>{
  const a=tab(undefined,{maps}),b=tab(undefined,{maps});
  const {host,guest,flush}=link(a,b);
  a.g.start(a.ctx.Maps[0]);flush();
  host(.06,{});flush();
  b.ctx.CoopSync.advance(b.g,guest,.12,{x:1,jump:true,dash:true,tap:true});
  assert.equal(b.wire.length,1);
  const packet=JSON.parse(b.wire[0]);
  assert(packet.jump&&packet.dash&&packet.tap);
  assert.equal(packet.moves.length,1);assert.equal(packet.moves[0][3],3);
  assert.equal(packet.span,.12);
  flush();
  a.ctx.CoopSync.advance(a.g,host,.12,{});
  assert.equal(a.wire.length,1);
  const frame=JSON.parse(a.wire[0]);
  assert.equal(frame.ack,packet.id);assert.equal(frame.held,packet.span);
  assert(Math.abs(a.g.peer.x-b.g.p.x)<1e-6);
  assert(Math.abs(a.g.peer.lift-b.g.p.lift)<1e-6)
});
