'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

const maps=[{id:'snowpost',theme:'snow',w:48,h:48,objects:[],enemies:[],
  spawn:[24,24],exit:[1,1],grid:Array(48).fill('.'.repeat(48))}];
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);

function pair(mode){
  const a=tab(undefined,{seed:1,maps}),b=tab(undefined,{seed:2,maps});
  for(const t of [a,b])t.tick=t.ctx.Coop(t.g,{
    state:{room:{mode}},start:(...args)=>t.net.start(...args),send:m=>t.net.send(m)
  });
  const {host,guest,flush}=link(a,b),h=a.g,v=b.g;
  h.start(a.ctx.Maps[0]);flush();
  return {a,b,h,v,host,guest,flush}
}
// Publish known motion at 30/15 Hz over an ordered link. The 120 Hz
// visitor should see the same phase on the model as on the shot clock.
function trace(mode){
  const {a,b,h,v,host,guest}=pair(mode);
  const sounds=[],queue=[],frames=[],period=mode==='p2p'?4:8;
  b.ctx.Sound.play=k=>sounds.push(k);
  for(let i=1;i<=192;i++){
    while(queue[0]?.at===i)b.net.receive(JSON.parse(queue.shift().wire));
    if(!(i%period)){
      const t=i/120;
      h.t=h.run.c.clock=t;
      h.p.dash=t>.4?Math.max(0,.74-t):0;
      h.p.dashX=1;h.p.dashZ=0;
      const hit=t>=.8&&t<1.02;
      h.run.c.enemies=[{id:37,kind:'crawler',hp:t<.8?44:39,
        x:25+t,z:25,stride:t*6,moving:true,dx:Math.cos(t),dz:Math.sin(t),
        charge:t<.6?{skill:'claw',left:.6-t,total:.6}:null,
        attack:t<.6?0:Math.max(0,1-(t-.6)/.32),
        hitReact:hit?{at:.8,age:t-.8}:null}];
      host(period/120,{});
      for(const wire of a.wire.splice(0))
        queue.push({wire,at:Math.max(queue.at(-1)?.at||0,i+6+Math.round(2*Math.sin(i/6)))})
    }
    guest(1/120,{});
    if(!v.coopView?.enemies.length)continue;
    const {clock,enemies}=v.coopView,e=enemies[0],latest=v.run.c.enemies[0];
    assert.equal(e.hp,latest.hp);
    if(latest.charge)close(latest.charge.left,.6-v.run.c.clock);
    frames.push({clock,e,dash:v.peer.dash})
  }
  return {frames,sounds}
}

test('sparse frames reuse idle enemies, then a death shifts slots without mixing identities',()=>{
  const {h,v,host,guest,flush}=pair('p2p');
  const group=h.run.c.enemies=Array.from({length:32},(_,i)=>({
    id:i+1,kind:'crawler',hp:44,x:i+4,z:25,dx:0,dz:1,stride:1,attack:0,charge:null
  }));
  const send=()=>{
    h.t+=.04;h.run.c.clock=h.t;
    host(.04,{});flush()
  };
  send();guest(.04,{});
  const idle=v.run.c.enemies[8];
  group[1].charge={skill:'claw',total:.32,left:.32};
  send();guest(.04,{});
  assert.equal(v.run.c.enemies[8],idle);
  group.shift();
  group[0].charge.left-=.04;
  send();
  for(let i=0;i<8;i++){
    guest(.01,{});
    const enemies=v.coopView.enemies;
    assert.equal(enemies.length,31);
    for(let j=0;j<enemies.length;j++){
      assert.equal(enemies[j].id,j+2);
      assert.equal(enemies[j].x,j+5);
      if(j>0)assert(!enemies[j].charge)
    }
  }
  close(v.coopView.enemies[0].charge.left,.28)
});
for(const mode of ['p2p','relay']){
  test(mode+' enemy windup, release, recoil and turns progress between packets',()=>{
    const {frames}=trace(mode);
    let count=0;
    for(const {clock:t,e} of frames){
      if(t<.2||t>.97)continue;
      count++;
      close(e.dx,Math.cos(t));close(e.dz,Math.sin(t));
      if(t<.6-1e-6){
        close(e.charge.left,.6-t);
        assert.equal(e.attack,0)
      }else if(t<.85){
        assert(!e.charge);
        close(e.attack,1-(t-.6)/.32)
      }
      if(t<.8-1e-6)assert(!e.hitReact);
      else close(e.hitReact.age,t-.8)
    }
    assert(count>75)
  });
  test(mode+' the first roll packet plays from the beginning and sounds once',()=>{
    const {frames,sounds}=trace(mode);
    const rolling=frames.filter(f=>f.dash>0);
    assert(rolling.length>32);
    assert(rolling[0].dash>.325);
    for(const {clock,dash} of rolling)close(dash,.74-clock);
    assert.deepEqual(sounds.filter(k=>k.startsWith('roll')),['roll','rollLand'])
  })
}
