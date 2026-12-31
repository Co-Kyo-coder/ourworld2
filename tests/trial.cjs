'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./canvas-fixture.cjs')();
const map=require('../maps/offline/trial.json');
global.MAP_DATA=[...require('./routes-fixture.cjs'),map];
require('../src/maps.js');
const canvas=document.createElement('canvas');
const create=()=>Game.create(canvas,{resume:true,rescueRandom:()=>0});
const terminal=map.objects.find(o=>o.summoner);
function enter(){
  global.TIDEHAVEN_OFFLINE=true;
  global.Net={standalone:true};
  const g=create();
  g.start(map);
  return g
}
function approach(g){
  Object.assign(g.p,{x:terminal.x+1,z:terminal.z});
  assert.equal(g.find()?.summoner,true);
  assert(g.atSummoner())
}

test('the trial requires the standalone build and a solo session',()=>{
  global.Net={standalone:true};
  const g=create();
  assert(!require('./routes-fixture.cjs').some(m=>m.trial));
  g.start(map);assert(!g.run);
  global.TIDEHAVEN_OFFLINE=true;
  assert(g.routeAccess(map,true).lock);
  g.peer=g.visitor();
  assert(g.routeAccess(map).lock);
  g.peer=null;global.Net.state={online:true};
  g.start(map);assert(!g.run)
});

test('one empty hall, no random encounters and a walkable approach from the dock',()=>{
  const g=enter(),w=g.w;
  assert.equal(w.houses.length,1);
  assert.deepEqual(w.objects.filter(o=>o.kind!=='exit').map(o=>o.name),['怪物召唤器']);
  assert(w.solid(terminal.x,terminal.z));
  assert(!g.summonMonster('wolf'));
  for(let day=1;day<=20;day++)for(let minute=0;minute<1440;minute+=60)
    assert.equal(World.weather({day,minute},map).kind,'clear');
  for(let i=0;i<180&&g.p.z>terminal.z;i++)g.tick(1/60,{z:-1});
  for(let i=0;i<30&&!g.atSummoner();i++)g.tick(1/60,{x:-1});
  assert(g.atSummoner());
  assert.equal(g.run.c.enemies.length,0);
  const seen=new Set(),q=[map.spawn];
  for(const [x,z] of q){
    if(w.solid(x,z)||seen.has(x+','+z))continue;
    seen.add(x+','+z);q.push([x+1,z],[x-1,z],[x,z-1],[x,z+1])
  }
  const exits=w.objects.filter(o=>o.kind==='exit');
  assert.equal(exits.length,3);
  for(const {x,z} of exits)assert(seen.has(x+','+z)&&onShore(map,x,z))
});

test('the first trial does not require the phone or count towards the first voyage',()=>{
  global.TIDEHAVEN_OFFLINE=true;
  global.Net={standalone:true};
  const g=create();
  Characters.start(g,0,4,'杏仁','小满');
  assert(!Phone.ready(g.own));
  g.start(map);
  assert(g.run&&g.w.map.trial);
  g.finish(false,'结束试玩');
  assert(!Phone.ready(g.own)&&!g.own.raids&&!g.own.returned)
});

test('every combat type can be spawned, redrawn and cleared without breaking the device',()=>{
  const g=enter(),c=g.run.c;
  approach(g);
  assert(!g.summonMonster('constructor'));
  for(const kind of Object.keys(Combat.types)){
    const e=g.summonMonster(kind);
    assert(e&&e.kind===kind&&e.hp===Combat.types[kind].hp&&Combat.types[kind].name);
    assert(g.w.houseAt(e.x,e.z)&&!g.w.solid(e.x,e.z)&&World.dist(e,g.p)>=6);
    if(Combat.isBoss(kind)){
      assert(!g.summonMonster('warden'));
      for(let i=0;i<4;i++){
        g.s.minute=i%2?0:720;
        Iso.rotate(1);g.view.invalidate();g.view.draw(g,.1)
      }
    }
    g.tick(1/60,{});
    g.clearMonsters();assert(!c.enemies.length)
  }
  for(let i=0;i<g.trialLimit;i++){
    const e=g.summonMonster('crawler');
    assert(c.enemies.every(a=>a===e||World.dist(a,e)>=2))
  }
  assert(!g.summonMonster('drone'));
  c.shots.push({});c.fx.push({});g.p.hp=1;
  g.clearMonsters();
  assert.equal(g.p.hp,g.p.maxHp);
  assert(!c.enemies.length&&!c.shots.length&&!c.fx.length);
  const e=g.summonMonster('wolf');
  for(let i=0;i<180;i++)g.tick(1/60,{});
  assert(World.dist(g.p,e)<5&&g.p.hp<g.p.maxHp)
});

test('the trial renders the royal attack layer through the live scene, including arrows in flight',t=>{
  const g=enter(),c=g.run.c;
  approach(g);
  const e=g.summonMonster('goldLord');
  assert(!c.goldrealm&&!e.goldCurse);
  g.s.minute=720;
  const layer=RoyalMesh.create();
  t.mock.method(RoyalMesh,'create',()=>layer);
  const draw=t.mock.method(layer,'draw');
  function frame(label,expected=true){
    draw.mock.resetCalls();
    g.view.draw(g,1);
    assert.equal(draw.mock.callCount(),Number(expected),label)
  }
  frame('idle',false);
  for(let i=0;i<120&&!e.charge;i++)g.tick(1/60,{});
  assert.equal(e.charge?.skill,'goldFan');
  for(let i=0;i<20;i++)g.tick(1/60,{});
  frame('goldFan');
  for(let i=0;i<120&&e.charge;i++)g.tick(1/60,{});
  assert(c.shots.some(s=>s.gilded&&s.owner===e.id));
  frame('flying lances');
  c.shots=[];c.fx=[];
  Object.assign(g.p,{x:e.x,z:e.z+3});
  for(const skill of ['goldSpire','coronation']){
    e.charge={skill,total:1,left:.37,marks:[{x:e.x,z:e.z+2}],radius:1.24};
    frame(skill)
  }
  e.charge=null;
  e.rush={left:2,total:5,radius:.9};
  frame('goldDrive');
  delete e.rush;
  for(const skill of ['goldRing','goldSpire','goldSweep','goldDrive','coronation','fall']){
    c.fx=[{type:'goldBloom',skill,x:e.x,z:e.z,dx:0,dz:1,radius:skill==='goldSpire'?1.24:3.2,
      inner:skill==='goldRing'?1.05:0,halfAngle:1.22,age:.14,life:.56}];
    frame(skill+' impact')
  }
  approach(g);g.clearMonsters();
  frame('cleared',false)
});

test('the king stays in frame above his seal and descends before the slam',t=>{
  const g=enter();
  approach(g);
  const e=g.summonMonster('goldLord');
  Object.assign(e,{x:24,z:18,dx:0,dz:1,alert:3,lastSkill:'goldDrive',attack:1,
    rush:{x:24,z:14,distance:4,total:2,radius:1}});
  Object.assign(g.p,{x:24,z:19});
  const draw=t.mock.method(Combat,'drawEnemy'),floor=t.mock.method(Combat,'drawRoyalFloor');
  const old=[global.innerWidth,global.innerHeight];
  function frame(phase){
    e.rush.left=1-phase;
    draw.mock.resetCalls();floor.mock.resetCalls();
    g.view.draw(g,1);
    assert.equal(floor.mock.callCount(),1);
    return draw.mock.calls.find(call=>call.arguments[1]===e)?.arguments[3]
  }
  try{
    for(const [w,h,zoom] of [[1280,720,1.8],[395,850,.25]]){
      global.innerWidth=w;global.innerHeight=h;
      g.view.zoom(zoom);
      const high=frame(.56);
      const returning=frame(.89),landed=frame(1);
      assert(high>=163&&high<returning&&returning<landed)
    }
  }finally{[global.innerWidth,global.innerHeight]=old}
});

test('royal tells follow the caster on an ordinary map and impacts survive its removal',t=>{
  const g=create();
  const {trial, ...plain}=map;
  g.start({...plain,id:'plain',objects:[]});
  g.s.minute=720;
  Object.assign(g.p,{x:25,z:25});
  const c=g.run.c;
  Combat.spawn(c,17,21,'warden');
  const e=Combat.spawn(c,25,21,'goldLord');
  e.charge={skill:'goldFan',left:.25,total:.6,distance:9};
  const layer=RoyalMesh.create();
  t.mock.method(RoyalMesh,'create',()=>layer);
  const draw=t.mock.method(layer,'draw');
  const floor=t.mock.method(Combat,'drawRoyalFloor');
  g.view.draw(g,1);
  assert.equal(floor.mock.callCount(),1);
  assert.equal(draw.mock.callCount(),1);
  c.enemies.length=0;
  c.fx.push({type:'goldBloom',skill:'goldSpire',x:e.x,z:e.z,age:.24,life:.8,radius:1.24});
  g.view.draw(g,1);
  assert.equal(draw.mock.callCount(),2)
});

test('saves, knockout, exit and quitting all preserve the original loadout and progression',()=>{
  let saved;
  Object.assign(global.localStorage,{getItem:()=>saved,setItem:(key,value)=>{saved=value}});
  const g=enter(),home=g.homeSnapshot(true);
  const before=structuredClone(home.pack);
  for(const end of ['knockout','exit','quit']){
    if(!g.run)g.start(map);
    g.own.pack=Inventory.empty('none');g.own.bag={};
    g.run.loot.goldElixir=1;g.own.coins+=50;
    assert(g.save(true));
    const data=JSON.parse(saved);
    assert(!data.expedition);
    assert.deepEqual(data.pack,before);
    assert.deepEqual(g.homeSnapshot(true).pack,before);
    assert(!create().run);
    if(end==='knockout'){g.p.hp=0;g.tick(1/60,{})}
    if(end==='exit'){
      const [x,z]=map.exit;
      Object.assign(g.p,{x,z});g.interact();
      for(let i=0;i<155;i++)g.tick(1/60,{})
    }
    if(end==='quit')g.finish(false,'结束试玩');
    assert(!g.run&&g.w.home);
    for(const k of ['pack','bag','coins','raids','returned','cleared','log'])assert.deepEqual(g.own[k],home[k],k)
  }
});
