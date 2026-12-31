'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const {island}=require('./game-fixture.cjs').install({persist:true});
const maps=global.Maps=require('./routes-fixture.cjs');
const snow=maps[0];
function at(t){return {day:1+Math.floor(t/1440),minute:t%1440}}
function onset(map){
  for(let t=0;t<3*1440;t++)if(World.weather(at(t),map).kind==='highTide')return t;
  assert.fail('missing tide for '+map.id)
}
const jump=(g,t)=>Object.assign(g.s,at(t));
function ticks(g,seconds){
  for(let i=0;i<Math.round(seconds*20);i++)g.tick(.05,{})
}
function beach(g){
  Object.assign(g.p,{x:70,z:167,y:g.w.heightAt(70,167)});
  g.run.c.enemies=[]
}

test('every expedition surface gets an independent warning, storm and smooth retreat, even on snow',()=>{
  const starts=new Set();
  for(const m of maps){
    const start=onset(m),sky=t=>World.weather(at(t),m),end=start+sky(start).tideLeft*2;
    starts.add(start);
    assert(!sky(start-31).tideId);
    for(let n=30;n>0;n--){
      const w=sky(start-n);
      assert.equal(w.kind,'tideWarning');
      assert.equal(w.tideId,sky(start).tideId);
      assert.equal(w.seconds,Math.ceil(n/2));
      assert(Math.abs(w.warning-(1-n/30))<1e-6)
    }
    assert.equal(sky(start+3).tide,.5);
    assert(Math.abs(sky(start-.001).light-sky(start).light)<.001);
    const full=sky(start+6);
    assert.equal(full.tide,1);
    assert.equal(full.rain,1);
    assert.equal(full.fog,1);
    assert(!full.snow);
    assert.equal(full.visibility,.4);
    assert.equal(sky(end).name,'退潮');
    assert.equal(sky(end+12).tide,.5);
    assert(!sky(end+24).tide);
    assert.deepEqual(World.weather(at(start+4),World.voyage(m,234)),sky(start+4));
    if(m.basement)assert.equal(World.weather(at(start+4),m.basement),['nursery','millvale'].includes(m.basement.id)?World.climates.clear:World.climates.lab);
    assert(!m.enemies.some(e=>Combat.tideKinds.includes(e.kind)))
  }
  assert.equal(starts.size,maps.length)
});

// The original home calendar had its first warning at 20:40 on day one,
// followed by a tide from 21:10 to 02:56 on day two.
const formerTide=1270;
test('home retains ordinary rainfall and no alert, storm sounds or visitors across save and reload',t=>{
  const g=island(),s=g.own,sounds=[];
  t.mock.method(Sound,'play',k=>sounds.push(k));
  Characters.start(g,0,4,'海生','小满');
  const plot=Object.values(s.plots)[0];
  Object.assign(plot,{plant:'turnip',age:0,water:false});
  jump(g,formerTide-30);ticks(g,1);
  assert(!Phone.ready(s)&&!plot.water);
  assert.equal(World.weather(s),World.climates.fog);
  Phone.give(s);
  assert(g.save());
  const loaded=Game.create();
  ticks(loaded,30);
  assert.equal(World.weather(loaded.s),World.climates.rain);
  assert(Object.values(loaded.s.plots)[0].water);
  assert.equal(loaded.s.phone.calls.length,0);
  assert(!sounds.includes('tideRumble')&&!sounds.includes('tideBreak'));
  assert(!loaded.tideVisitors&&!loaded.run&&!loaded.practice);
  assert.equal(World.weather(at(1628),'home').name,'转晴')
});

test('each forecast flash gets one delayed thunderclap, even with reduced flashes',t=>{
  const g=island(),start=onset(snow),thunder=[];
  g.start(snow);beach(g);g.own.reduceFlash=true;
  t.mock.method(Sound,'play',k=>{if(k==='tideThunder')thunder.push(World.weather(g.s,snow).lightning)});
  for(let i=0;i<3;i++){
    let minute=start+30*i;
    while(minute<start+30*(i+1)&&!World.weather(at(minute),snow).lightning)minute+=.1;
    const bolt=World.weather(at(minute),snow).lightning;
    assert.equal(bolt.index,i);assert(bolt.age<.06);
    jump(g,minute);ticks(g,.2);
    assert.equal(thunder.length,i);
    ticks(g,1.4);
    assert.equal(thunder.length,i+1);
    assert.equal(thunder[i].index,i);
    assert(thunder[i].age>=bolt.delay&&thunder[i].age<bolt.delay+.051)
  }
  jump(g,start+World.weather(at(start),snow).tideLeft*2+1);
  ticks(g,1);assert.equal(thunder.length,3)
});

test('waves approach on passable outdoor tiles from four sides, persist and leave only earned loot',()=>{
  const g=island({resume:true}),start=onset(snow);
  Characters.start(g,0,4,'小岛','小满');Phone.give(g.s);
  g.start(snow);beach(g);
  jump(g,start-1);ticks(g,.2);
  assert.equal(Phone.ringing(g.own).topic,'tide');
  assert.equal(g.run.c.enemies.length,0);
  jump(g,start);ticks(g,2.1);
  const c=g.run.c;
  assert.equal(c.enemies.length,5);
  assert.equal(c.tideEvent.next,c.enemies[0].arrival+22);
  assert.deepEqual(new Set(c.enemies.map(e=>e.kind)),new Set(['tideRay','tideBell','tideMaw']));
  const sides=new Set();
  for(const e of c.enemies){
    const {x,z}=e;
    assert(e.fromTide&&World.dist(g.p,e)>5&&!g.w.solid(x,z)&&!g.w.roomAt(x,z)&&!g.w.houseAt(x,z));
    sides.add(Math.round(Math.atan2(z-g.p.z,x-g.p.x)*2/Math.PI)&3)
  }
  assert.equal(sides.size,4);
  assert(g.save());
  const loaded=Game.create(undefined,{resume:true}),saved=loaded.run.c;
  assert.deepEqual(saved.tideEvent,c.tideEvent);
  ticks(loaded,.8);assert.equal(saved.enemies.length,5);
  assert(saved.enemies.every(e=>World.dist(e,loaded.p)<6));
  const bell=saved.enemies.find(e=>e.kind==='tideBell');
  Object.assign(bell,{hp:1,poisonTicks:1,poisonNext:.01});
  ticks(loaded,.1);
  assert.equal(loaded.run.drops.length,1);
  assert.equal(loaded.run.drops[0].loot.magicCrystal,1);
  assert.equal(loaded.run.drops[0].corpse.kind,'tideBell');
  ticks(loaded,3);assert(loaded.p.hp<loaded.p.maxHp);
  const normal=Combat.spawn(saved,loaded.p.x+4,loaded.p.z,'wolf');
  saved.shots.push({fromTide:true,kind:'zap'});
  jump(loaded,start+World.weather(at(start),snow).tideLeft*2);ticks(loaded,.1);
  assert.deepEqual(saved.enemies,[normal]);
  assert(!saved.tideEvent&&!saved.shots.some(s=>s.fromTide));
  assert.equal(loaded.run.drops.length,1)
});

test('doors and the underground floor are safe from new waves, skipped waves do not accumulate',()=>{
  const g=island(),start=onset(snow);
  g.start(snow);g.run.c.enemies=[];
  const room=g.w.objects.find(o=>o.kind==='station');
  Object.assign(g.p,{x:room.x,z:room.z,y:room.y});
  assert(g.w.roomAt(g.p.x,g.p.z));
  jump(g,start);ticks(g,4);
  assert.equal(g.run.c.enemies.length,0);
  beach(g);ticks(g,2.5);
  const wave=g.run.c.enemies;
  assert.equal(wave.length,5);
  g.changeFloor(true);ticks(g,.1);
  assert(!g.run.c.tideEvent&&!g.run.c.enemies.some(e=>e.fromTide));
  jump(g,start+World.weather(at(start),snow).tideLeft*2+1);
  g.changeFloor(false);ticks(g,.1);
  assert(!g.run.c.tideEvent&&!g.run.c.enemies.some(e=>e.fromTide))
});

test('a sheltered partner draws no extra attackers and the next wave tops up to seven when both are outside',()=>{
  const g=island();g.start(snow);beach(g);
  const {c}=g.run,sky=World.weather(at(onset(snow)),snow);
  const room=g.w.objects.find(o=>o.kind==='station');
  const partner={x:room.x,z:room.z,y:room.y,hp:100};
  const wave=()=>Combat.tideWave(c,g.w,sky,[g.p,partner],[]);
  wave();c.clock=2;wave();
  assert.equal(c.enemies.length,5);
  assert(c.enemies.every(e=>e.pursuit===0));
  Object.assign(partner,{x:71,z:167,y:g.p.y});
  c.clock=24;wave();
  assert.equal(c.enemies.length,7);
  assert.equal(c.enemies.filter(e=>e.arrival===24).length,2);
  c.clock=46;wave();assert.equal(c.enemies.length,7);
  assert.equal(c.tideEvent.wave,2)
});

test('both clients get local calls, share one set of attackers and see them recede together',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,start=onset(snow);
  a.ctx.Characters.start(h,0,2,'杏仁','星铃');a.ctx.Phone.give(h.own);
  b.ctx.Characters.start(v,0,3,'杏仁','渡鸦');b.ctx.Phone.give(v.own);
  const {flush,host}=link(a,b);
  h.start(a.ctx.Maps[0]);flush();
  beach(h);Object.assign(h.peer,{x:71,z:167,y:h.p.y});
  function sync(){host(.1,{});flush();v.tick(.05,{})}
  jump(h,start-30);ticks(h,.1);sync();
  for(const [client,who] of [[a,2],[b,3]]){
    const c=client.ctx.Phone.ringing(client.g.own);
    assert.equal(c.who,who);assert.equal(c.topic,'tide')
  }
  jump(h,start);ticks(h,2.4);sync();
  const pack=g=>JSON.stringify(g.run.c.enemies.map(e=>[e.id,e.kind,e.x,e.z,e.pursuit]));
  const {c}=h.run;
  assert.equal(c.enemies.length,7);
  assert.equal(c.enemies.filter(e=>e.pursuit===0).length,4);
  assert.equal(pack(h),pack(v));
  const before=pack(v);
  ticks(v,22.5);assert.equal(pack(v),before);
  // Clear the first wave, then let the host advance past its saved deadline.
  c.enemies=[];c.clock=c.tideEvent.next;
  ticks(h,.05);sync();
  assert.equal(c.enemies.length,7);
  assert.equal(c.enemies.filter(e=>e.pursuit===1).length,4);
  assert.notEqual(pack(h),before);assert.equal(pack(h),pack(v));
  jump(h,start+World.weather(at(start),snow).tideLeft*2);
  ticks(h,.1);sync();assert.equal(pack(h),'[]');assert.equal(pack(v),'[]');
  assert.equal(h.own.phone.calls.length,1);assert.equal(v.own.phone.calls.length,1)
});

test('the tide replenishes every 22 seconds up to five, then aborts attacks before the last silhouettes fade',()=>{
  const g=island(),start=onset(snow);
  g.start(snow);beach(g);
  const {c,allies}=g.run,sky=World.weather(at(start+10),snow);
  const wave=()=>Combat.tideWave(c,g.w,sky,[g.p],allies);
  wave();c.clock=1.99;wave();assert.equal(c.enemies.length,0);
  c.clock=2;wave();assert.equal(c.enemies.length,5);
  const survivor=c.enemies[0];c.enemies=[survivor];
  c.clock=23.99;wave();assert.deepEqual(c.enemies,[survivor]);
  c.clock=24;wave();assert.equal(c.enemies.length,5);
  assert.equal(c.enemies.filter(e=>e.arrival===24).length,4);
  assert.equal(c.tideEvent.next,46);
  c.clock=46;wave();assert.equal(c.enemies.length,5);
  assert.equal(c.tideEvent.wave,2);
  c.enemies.length=0;c.clock=49.99;wave();assert.equal(c.enemies.length,0);
  c.clock=50;wave();
  assert.equal(c.enemies.length,5);
  assert.equal(c.tideEvent.wave,3);
  for(const e of c.enemies)e.charge={skill:'dart',total:1,left:.01};
  jump(g,start+World.weather(at(start),snow).tideLeft*2-2);
  ticks(g,.5);
  assert(c.enemies.every(e=>e.withdrawing&&!e.charge&&!e.rush&&e.opacity<.5));
  assert.equal(c.shots.length,0);
  ticks(g,.7);assert(!c.tideEvent);assert.equal(c.enemies.length,0)
});

test('an exposed landing on every route admits a wave without spawning in water',()=>{
  for(const map of maps){
    const g=island();
    require('./route-research.cjs')(g,map);g.start(map);
    g.run.c.enemies=[];
    jump(g,onset(map));ticks(g,2.1);
    assert(g.run.c.enemies.length>0,map.id);
    for(const e of g.run.c.enemies){
      assert(e.fromTide&&!g.w.solid(e.x,e.z)&&!g.w.houseAt(e.x,e.z)&&!g.w.roomAt(e.x,e.z),map.id);
      assert(World.dist(e,g.p)>4.9,map.id);
      assert(Math.hypot(Math.round(e.x)-map.spawn[0],Math.round(e.z)-map.spawn[1])>=7,map.id)
    }
  }
});

test('only stage two mixes the inland brood into repeat waves, with at most one giant',()=>{
  for(const map of maps){
    const g=island();
    require('./route-research.cjs')(g,map);g.start(map);
    const c=g.run.c,sky=World.weather(at(onset(map)+10),map),seen=new Set();
    c.enemies=[];
    const wave=()=>Combat.tideWave(c,g.w,sky,[g.p],[]);
    wave();
    for(let i=0;i<10;i++){
      c.clock=c.tideEvent.next;wave();
      for(const e of c.enemies)seen.add(e.kind);
      assert(c.enemies.length<=5);
      const giants=c.enemies.filter(e=>e.kind==='tideGiant');
      assert(giants.length<=1,map.id);
      c.enemies=giants
    }
    assert.deepEqual(seen,new Set(map.stage===2?Combat.tideKinds:['tideRay','tideBell','tideMaw']),map.id)
  }
});

test('retreat takes all five spores in flight and leaves ordinary shots alone',()=>{
  const c=Combat.create({stage:2,w:32,h:32}),e=Combat.spawn(c,12,10,'tideBloom');
  const player={hp:100,maxHp:100,x:12,z:14,inv:0};
  Object.assign(e,{fromTide:true,arrival:0,pursuit:0,alert:7,
    charge:{skill:'barrage',left:.01,total:.81,damage:12,distance:6}});
  c.tideEvent={id:'storm'};
  c.clock=2;
  Combat.step(c,1/60,{player,weapon:'unarmed',bag:{},solid:()=>false,sound(){},notify(){},drop(){}});
  assert.equal(c.shots.length,5);
  assert(c.shots.every(s=>s.spore&&s.fromTide));
  const bolt={kind:'zap'};
  c.shots.push(bolt);
  Combat.tideWave(c,{},{kind:'clear'},[player],[]);
  assert.deepEqual(c.shots,[bolt])
});

test('the mine stays sheltered even on its weather-exposed surface map',()=>{
  const g=island();g.start(snow);g.run.c.enemies=[];
  Object.assign(g.p,{x:120,z:48,y:g.w.heightAt(120,48)});
  jump(g,onset(snow));
  assert.equal(g.w.tile(120,48).kind,'mine');
  assert(g.w.sheltered(120,48));ticks(g,7);
  assert.equal(g.run.c.enemies.length,0);
  assert.equal(g.run.c.tideEvent.wave,0)
});

test('both host and visitor have normal weather at home, including after disconnect',()=>{
  const a=tab(),b=tab();
  a.ctx.Characters.start(a.g,0,2,'杏仁','星铃');a.ctx.Phone.give(a.g.own);
  b.ctx.Characters.start(b.g,0,3,'杏仁','渡鸦');b.ctx.Phone.give(b.g.own);
  jump(a.g,formerTide-29);jump(b.g,formerTide-29);
  const {host,flush}=link(a,b);
  for(const minute of [formerTide-29,formerTide+30]){
    jump(a.g,minute);ticks(a.g,.1);host(.1,{});flush();ticks(b.g,.1);
    for(const {ctx,g} of [a,b]){
      assert(!ctx.World.weather(g.s,g.w.map).tideId);
      assert(!g.tideVisitors);
      assert.equal(g.own.phone.calls.length,0)
    }
  }
  b.net.state({room:null,requests:[],visits:[]});
  ticks(b.g,1.25);
  assert.equal(b.g.own.phone.calls.length,0);
  assert(b.ctx.Phone.valid(b.g.own))
});
