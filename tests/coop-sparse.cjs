'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function pair(mode='p2p',resume=false){
  const a=tab(undefined,{seed:1}),b=tab(undefined,{seed:2});
  if(resume)a.g=a.ctx.Game.create(undefined,{resume:true});
  for(const t of [a,b])t.tick=t.ctx.Coop(t.g,{
    state:{room:{mode}},start:(...args)=>t.net.start(...args),send:m=>t.net.send(m)
  });
  return {a,b,h:a.g,v:b.g,...link(a,b)}
}

for(const mode of ['p2p','relay'])test(mode+' work animates locally between start, impact and release, including variable delay',()=>{
  const {a,b,h,v,host,guest}=pair(mode);
  const queue=[],sent=[],progress=[];
  let last=0,commits=0;
  for(let i=0;i<390;i++){
    if(i===120){h.select('pick');h.beginWork({x:-1,z:1,y:0})}
    while(queue.length&&queue[0].at<=i)b.net.receive(queue.shift().m);
    a.ctx.CoopSync.advance(h,host,1/120,{holdWork:true});
    b.ctx.CoopSync.advance(v,guest,1/120,{});
    const job=v.remoteHand?.job;
    if(job){
      assert(job.progress>=last);
      if(!job.hit){
        assert(job.progress<=job.impact);
        assert(!job.success);
        if(job.progress<job.impact)assert(Math.abs(job.swing-job.progress*(job.hold-.5)/job.impact%1)<1e-8)
      }
      if(job.progress>last)progress.push(job.progress);
      last=job.progress
    }
    for(const wire of a.wire.splice(0)){
      const m=JSON.parse(wire);
      if(m.type==='island'&&(m.edits||m.cells?.edits))commits++;
      if(i>=120&&m.hand&&(!m.full||sent.at(-1)?.hit!==m.hand.job?.hit))sent.push(m.hand.job);
      if(m.hand?.job)assert(!('progress' in m.hand.job||'swing' in m.hand.job));
      if(!m.full)assert(!m.plants);
      queue.push({m,at:Math.max(queue.at(-1)?.at||0,i+6+Math.round(3*Math.sin(i/6)))})
    }
    while(b.wire.length)a.net.receive(JSON.parse(b.wire.shift()))
  }
  assert.deepEqual(sent.map(j=>j?.hit),[false,true,undefined]);
  assert.equal(commits,1);
  assert(progress.length>130,'only '+progress.length+' visible steps');
  assert.equal(v.w.floor(-1,1),-1);
  assert.equal(v.remoteHand.job,null)
});

test('a late hit cannot invent a successful edit or replay the wind-up',()=>{
  const {h,v,host,guest,flush}=pair();
  h.select('pick');h.beginWork({x:-1,z:1,y:0});
  h.tick(.04,{holdWork:true});host(.04,{});flush();
  for(let i=0;i<160;i++)guest(1/120,{});
  const job=v.remoteHand.job;
  assert.equal(job.progress,job.impact);
  assert(!job.success&&!job.hit);
  assert.equal(v.w.floor(-1,1),0);
  h.cancelWork();h.tick(.05,{});host(.05,{});flush();
  assert(!v.remoteHand.job);
  assert.equal(v.w.floor(-1,1),0)
});

test('a direct visit keeps a stable baseline and recovers a missing delta on demand',()=>{
  const {a,b,h,v,host,guest,flush}=pair();
  h.start(a.ctx.Maps[0]);flush();
  h.run.c.enemies=[];
  let full=0,frames=0;
  for(let i=0;i<600;i++){
    a.ctx.CoopSync.advance(h,host,1/60,{});
    b.ctx.CoopSync.advance(v,guest,1/60,{});
    for(const text of a.wire){
      const m=JSON.parse(text);
      if(m.type!=='frame')continue;
      frames++;
      if(m.full)full++;
      else assert(!m.pack&&!m.supplies&&!m.enemies&&!m.flags&&!m.worn)
    }
    flush()
  }
  assert.equal(full,1);assert(frames>40&&frames<60);
  h.run.signals=1;host(.04,{});a.wire.shift();
  h.run.timer=.1;host(.04,{});
  h.run.timer=.2;host(.04,{});
  while(a.wire.length)b.net.receive(JSON.parse(a.wire.shift()));
  assert.notEqual(v.run.signals,1);
  assert.deepEqual(b.wire.map(s=>JSON.parse(s).type),['resync']);
  flush();host(.04,{});
  assert(JSON.parse(a.wire[0]).full);flush();
  assert.equal(v.run.signals,1);assert.equal(v.run.timer,.2)
});

test('direct practice and contact updates omit static fields without losing in-place changes',()=>{
  const {a,h,v,host,guest,flush}=pair();
  const send=()=>{host(.04,{});const packet=JSON.parse(a.wire.at(-1));flush();return packet};
  h.tick(.04,{attack:true,tap:true});
  const first=send();
  assert(!first.practice.enemies&&!first.practice.hands&&!first.hands[0].cooldown);
  assert.equal(v.practice.enemies.length,0);
  guest(.01,{});flush();
  h.tick(.04,{attack:true});
  const next=send();
  assert(!next.practice&&!next.hands&&!next.handUpdates?.[0]?.swing);
  assert(v.practice.hands[0].swing);
  h.start(a.ctx.Maps[0]);flush();
  const e={kind:'crawler',id:19,hp:50,x:h.p.x+1,z:h.p.z,charge:{left:.4}};
  h.run.c.enemies=[e];send();
  e.hp--;assert.deepEqual(send().updates,[[0,{hp:49}]]);
  e.charge.left=.3;send();assert.equal(v.run.c.enemies[0].charge.left,.3);
  delete e.charge;send();assert(!v.run.c.enemies[0].charge);
  h.run.c.enemies[0]={id:20,kind:'guard',x:e.x,z:e.z,hp:60};
  send();assert.equal(v.run.c.enemies[0].id,20);
  assert(!('charge' in v.run.c.enemies[0]))
});

test('one direct block placement plays dust on the visitor without a separate effects message',()=>{
  const {a,h,v,host,flush}=pair();
  const dust=[];v.view.fx=point=>dust.push(point);
  h.select('block');assert(h.beginWork({x:-1,z:1,y:0}));
  host(.04,{});flush();
  assert.equal(v.w.floor(-1,1),1);
  assert.deepEqual(structuredClone(dust),[{x:-1,z:1,y:1}]);
  h.share();host(.04,{});assert(!a.wire.length)
});

test('direct roster deltas survive a shifted slot, a new contact and a simultaneous hit',()=>{
  const {a,h,v,host,flush}=pair();
  h.start(a.ctx.Maps[0]);flush();
  const enemy=id=>({id,kind:'crawler',x:h.p.x,z:h.p.z,hp:55});
  const list=h.run.c.enemies=Array.from({length:24},(_,i)=>enemy(i+1));
  host(.04,{});flush();
  list.shift();list.pop();list.push(enemy(25));list[1].hp=36;
  host(.04,{});
  const packet=JSON.parse(a.wire[0]);
  assert(!packet.enemies);assert.equal(packet.order[0],1);
  assert.deepEqual(packet.order.at(-1),enemy(25));
  assert.deepEqual(packet.updates,[[1,{hp:36}]]);
  flush();assert.deepEqual(structuredClone(v.run.c.enemies),list);
  list[21].hp=12;host(.04,{});flush();
  assert.deepEqual(structuredClone(v.run.c.enemies),list);
  list.length=0;host(.04,{});flush();
  assert.equal(v.run.c.enemies.length,0)
});

test('one time sample advances the calendar, crops, raid and combat across midnight and clock resets',()=>{
  const {a,h,v,host,flush}=pair();
  const tick=()=>{
    h.tick(.04,{x:1});host(.04,{});
    const m=JSON.parse(a.wire.at(-1));flush();
    assert.equal(v.s.day,h.s.day);
    assert(Math.abs(v.s.minute-h.s.minute)<1e-8);
    if(!h.run)for(const key in h.s.plots)assert(Math.abs(h.s.plots[key].age-v.s.plots[key].age)<1e-6);
    else{
      assert(Math.abs(h.run.seconds-v.run.seconds)<1e-8);
      assert(Math.abs(h.run.c.clock-v.run.c.clock)<1e-8)
    }
    return m
  };
  h.s.minute=1439.84;tick();tick();tick();
  const m=tick();assert(!('minute' in m||'plants' in m));
  h.start(a.ctx.Maps[0]);flush();tick();
  const frame=tick();
  for(const key of ['clock','seconds','minute'])assert(!(key in frame));
  h.run.c.clock=0;h.run.seconds+=20;h.s.minute=52;
  assert('minute' in tick())
});

for(const mode of ['p2p','relay'])test(mode+' summons preserve model height and the guest countdown without changing the host',()=>{
  const {a,h,v,host,flush}=pair(mode,true);
  const tower={kind:'sentinel',slot:0,x:3,y:1.25,z:2,damage:24,cooldown:.13,life:17.91};
  const slime={kind:'slime',slot:1,x:2,y:0,z:3,moving:true,dx:.6,dz:.8,damage:16,cooldown:.22,life:10.33};
  const list=[tower,slime],direct=mode==='p2p';
  const visible=[{kind:'sentinel',slot:0,x:3,y:1.25,z:2},{kind:'slime',slot:1,x:2,y:0,z:3,moving:true,dx:.6,dz:.8}];
  const send=()=>{
    const before=structuredClone(list);
    host(.06,{});
    assert.deepEqual(list,before);
    const frame=a.wire.map(raw=>JSON.parse(raw)).find(m=>m.type==='frame');
    flush();return frame
  };
  h.practice=a.ctx.Combat.create({});
  h.practice.summons=list;
  send();
  assert.deepEqual(structuredClone(v.practice.summons),direct?visible:list);
  tower.cooldown-=.06;tower.life-=.06;slime.life-=.06;
  assert.equal(!!send()?.practice,!direct);
  slime.lastShot=visible[1].lastShot=.12;
  assert(send()?.practice);
  assert.equal(v.practice.summons[1].lastShot,.12);
  h.start(a.ctx.Maps[0]);flush();
  h.run.c.summons=list;
  send();
  visible[1].life=11;
  assert.deepEqual(structuredClone(v.run.c.summons),direct?visible:list);
  tower.life=16.95;slime.life=10.1;slime.cooldown=.02;
  assert.equal(!!send()?.combat,!direct);
  slime.life=10;
  assert(send()?.combat);
  assert.equal(v.run.c.summons[1].life,10);
  assert(h.save());
  const restored=a.ctx.Game.create(undefined,{resume:true});
  assert.deepEqual(structuredClone(restored.run.c.summons),list);
  h.run.c.summons=[];
  send();assert.equal(v.run.c.summons.length,0)
});
