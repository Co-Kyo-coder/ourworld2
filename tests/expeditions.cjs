'use strict';
// Validate the authored routes and replay the same departure in independent sessions.
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
require('./canvas-fixture.cjs')();
const maps=[require('../maps/01-snowpost.json'),require('../maps/02-tideport.json')];
const [snow,port]=maps;
const kinds=m=>new Set(m.enemies.map(e=>e.kind));
assert.deepEqual([...kinds(snow)].filter(k=>kinds(port).has(k)).sort(),['crawler','drone','guard','repair','security']);
for(const m of maps){
  const reports=new Set(),templates=JSON.stringify(m);
  for(let i=0;i<120;i++){
    const seed=Math.imul(i+1,0x9e3779b9)>>>0,run=World.voyage(m,seed);
    assert.deepEqual(run,World.voyage(m,seed));
    if(!reports.has(run.report)&&reports.size<12){
      const w=World.raid(run,false);
      const [a,z,b]=m.crossings.find(([,row])=>row===run.crossing.z);
      for(let i=a;i<=b;i++)assert(!w.solid(i,z),m.id+' crossing '+i+','+z)
    }
    reports.add(run.report);
    assert.equal(run.objects.filter(o=>o.event==='aid').length,1);
    assert.equal(run.objects.filter(o=>o.event==='alarm').length,1);
    for(const o of run.objects.filter(o=>o.loot))for(const id of Object.keys(o.loot))assert(World.expeditionLoot.has(id),id);
    for(const e of run.enemies)assert(Combat.types[e.kind],e.kind);
    assert(run.enemies.some(e=>e.patrol));
  }
  assert.equal(reports.size,27);
  assert.equal(JSON.stringify(m),templates);
  assert(!/深渊之母|渊母|原海|母源|电台少女|小满/.test(templates));
  const w=World.raid(m);
  assert.equal(w.objects.filter(o=>o.kind==='exit').length,3);
  for(const o of w.objects.filter(o=>o.kind==='stairs')){
    for(const dx of [-1,0,1])assert(!w.solid(o.to[0]+dx,o.to[1]));
    assert(!w.solid(o.to[0],o.to[1]-.7));
  }
}
// Specialty drops share the normal weapon roll without displacing it.
for(const [kind,item,chance,n] of [
  ['repair','bearing',1,1],['security','optic',.35,1],['plow','sealRing',1,2],['carrier','hawser',1,2],
  ['alpha','wolfBell',.5,1],['frostEye','barometer',.3,1],['rockcrab','conch',.14,1],['warden','portLamp',.3,1]
]){
  assert.equal(World.monsterDrop(kind,()=>chance-.001)[item],n);
  if(chance<1)assert(!World.monsterDrop(kind,()=>chance)[item]);
  assert(World.expeditionLoot.has(item)&&Inventory.spec[item]&&World.sell[item]>0);
}
for(const item of Object.keys(World.partSources)){
  assert(Object.values(World.plans).some(plan=>plan[item]),item);
  assert.equal(Inventory.spec[item].group,'material');
}
for(const item of World.collectibles)assert(!Object.values(World.plans).some(plan=>plan[item]));
assert.equal(World.batchCost('fanbow',3).plume,9);
assert.equal(World.batchCost('trident',2).hawser,2);
assert.equal(World.batchCost('trident',2).carapace,4);
assert(!World.batchCost('trident',2,false,false).hawser);
const a=tab(),b=tab(),team=link(a,b);
a.g.start(a.ctx.Maps[1]);team.flush();
assert.equal(a.g.w.map.report,b.g.w.map.report);
assert.equal(JSON.stringify(a.g.w.map.enemies),JSON.stringify(b.g.w.map.enemies));
const fresh=()=>{const {g,ctx}=tab();g.start({...ctx.Maps[1],enemies:[]});return g};
function use(g,predicate){
  const obj=g.w.objects.find(predicate);
  assert(obj);
  Object.assign(g.p,{x:obj.x,z:obj.z+Number(obj.kind==='door'),y:0});
  assert.equal(g.find(),obj,obj.name);
  g.interact();
  return obj
}
{
  const {g,ctx}=tab();g.start({...ctx.Maps[0],enemies:[]});
  use(g,o=>o.name==='矿井配电柜');g.closeSearch();assert(!g.run.found);
  use(g,o=>o.name==='旧气象台');assert(g.run.found)
}
const g=fresh();
use(g,o=>o.kind==='hatch');assert(!g.run.below);
for(const o of g.w.objects.filter(o=>o.kind==='stairs'&&o.name.startsWith('前往'))){
  use(g,t=>t===o);
  assert.deepEqual([g.p.x,g.p.z],Array.from(o.to));
  use(g,t=>t.kind==='stairs'&&Math.hypot(g.p.x-t.x,g.p.z-t.z)<3);
  assert(Math.hypot(g.p.x-o.x,g.p.z-o.z)<=2)
}
use(g,o=>o.grant==='isolation');g.closeSearch();
use(g,o=>o.kind==='hatch');assert(g.run.below);
const warden=Combat.frostEye(g.run.c);assert.equal(warden.kind,'warden');
use(g,o=>o.requires==='clear');assert(!g.run.exiting);
use(g,o=>o.kind==='console');use(g,o=>o.kind==='console'&&!o.used);
assert.equal(g.run.signals,2);assert(use(g,o=>o.kind==='door').open);
use(g,o=>o.loot?.quarantineLog);assert(!g.container);
Object.assign(g.p,{x:34,z:14,hp:10000,maxHp:10000});
const skills=new Set();
for(let i=0;i<1200;i++){
  if(i===580)warden.hp=400;
  g.tick(1/60,{});
  if(warden.charge)skills.add(warden.charge.skill);
}
for(const k of ['hook','slam','deploy','overheat','steam','dash'])assert(skills.has(k),k);
g.run.c.enemies=[];use(g,o=>o.loot?.quarantineLog);assert(g.container);g.closeSearch();
use(g,o=>o.requires==='clear');assert(g.run.exiting);
for(let i=0;i<155;i++)g.tick(1/60,{});
assert(g.w.home);
for(const name of ['东堤维修船','西岸救生艇']){
  const g=fresh();
  if(name==='东堤维修船'){
    use(g,o=>o.name===name);assert(!g.run.exiting);
    use(g,o=>o.grant==='fuel');g.closeSearch()
  }
  use(g,o=>o.name===name);assert(g.run.exiting);
  for(let i=0;i<155;i++)g.tick(1/60,{});
  assert(g.w.home)
}
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
for(const m of maps){
  const scene=Game.create(canvas);scene.start(m);
  for(const obj of m.objects.filter(o=>o.kind==='prop'))assert(Iso.model('prop:'+obj.model).up>0);
  for(const area of m.places){
    Object.assign(scene.p,{x:area.x,z:area.z});scene.view.invalidate();scene.view.draw(scene,.1)
  }
  scene.changeFloor(true);scene.view.draw(scene,.1);
}
for(const kind of Object.keys(Combat.types)){
  const c=Combat.create({w:32,h:32,enemies:[{x:15,z:14,kind}]});
  const e=c.enemies[0],p={x:15,z:15,dx:0,dz:1,hp:10000,maxHp:10000,inv:0,attack:0};
  const env={player:p,bag:{},sound(){},notify(){},drop(){},solid:(x,z)=>x<1||z<1||x>30||z>30};
  for(let i=0;i<210;i++){
    p.inv=0;Combat.step(c,1/60,env);
    if(i%16===0){
      Combat.drawEnemy(ctx,e,40,60,c.clock);
      Combat.drawFX(ctx,c,(x,z)=>[x*5,z*5],c.clock)
    }
    assert(Number.isFinite(e.x+e.z+e.hp+p.hp),kind)
  }
  Machines.drawCorpse(ctx,e,40,60);
  Machines.drawFall(ctx,e,{contact:.4,age:.25,hit:{power:1,dx:0,dz:1},at:0,target:1,pose:e},40,60)
}
console.log('Both raids: seeded branches, co-op, quarantine, three extractions, field rigs and telegraphs passed.');
