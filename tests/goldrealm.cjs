'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
const maps=global.Maps=require('./routes-fixture.cjs');
const realm=maps.find(m=>m.id==='goldrealm'),forest=maps.find(m=>m.id==='timberland');
const chart='goldChart',elixir='goldElixir';
function readFromCabinet(g){
  const o=g.w.objects.find(o=>o.loot?.goldChart);
  Object.assign(g.p,{x:o.x,z:o.z,y:o.y});
  assert.equal(g.find(),o);g.interact();
  const {key,rev,grid}=g.container,item=grid.items.find(i=>i.k===chart);
  assert(!g.takeLoot({action:'consume',id:item.id,k:item.k,key,rev,n:1}));
  assert(g.takeLoot({action:'take',id:item.id,k:item.k,key,rev,n:1,quick:true}));
  assert(!o.grid.items.some(i=>i.k===chart))
}

test('charts require safe extraction and submission to the lighthouse before departure',()=>{
  const g=island();
  g.start(forest);assert(!g.run);assert.equal(g.own.raids,0);
  assert(g.award({weatherLog:1,portLog:1}));
  g.action('chartRoute','weatherLog');g.start(forest);assert(!g.run);
  g.action('chartRoute','portLog');
  g.start(forest);readFromCabinet(g);g.action('chartRoute',chart);
  assert(!World.diagramKnown(g.own,chart));g.finish(false,'test');
  assert(!g.own.bag.goldChart);g.start(realm);assert(!g.run);
  g.start(forest);readFromCabinet(g);g.finish(true);
  const id=g.pack().items.find(i=>i.k===chart).id;
  assert(!g.bagOp({action:'useDiagram',id,k:chart}));
  assert.equal(g.own.bag.goldChart,1);
  g.start(realm);assert(!g.run);
  g.action('chartRoute',chart);
  const h=Game.create(undefined,{resume:true});
  assert(!h.own.bag.goldChart);assert(!World.routeLock(realm,h.own));
  h.start(realm);assert.equal(h.w.map.id,realm.id);
  Combat.frostEye(h.run.c).goldCurse=20; // Legacy checkpoint
  h.p.goldCurse=12;assert(h.save());
  const j=Game.create(undefined,{resume:true});
  assert.equal(j.p.goldCurse,12);assert(j.run.c.goldrealm);
  assert.equal(Combat.frostEye(j.run.c).goldCurse,undefined);
  assert(j.run.c.enemies.every(e=>e.kind==='goldLord'||e.goldCurse>0&&e.goldCurse<=20));
  j.finish(true);assert(!j.p.goldCurse);
  assert(j.own.cleared.includes('goldrealm'))
});

test('legacy saves retain unlocked routes but a fresh save still needs both documents',()=>{
  const old=structuredClone(island().own);
  delete old.routeVersion;
  assert(!World.storyOpen(Game.decode(structuredClone(old))));
  const arrived=Game.decode({...structuredClone(old),cleared:[forest.id]});
  assert(World.storyOpen(arrived));assert(World.routeLock(realm,arrived));
  const known=Game.decode({...structuredClone(old),blueprints:[chart]});
  assert(!World.routeLock(realm,known));
  const current=Game.decode({...structuredClone(old),routeVersion:1,cleared:[forest.id]});
  assert(!World.storyOpen(current))
});

test('both captains need lighthouse research for the selected route',()=>{
  const a=tab(undefined,{maps,seed:1}),b=tab(undefined,{maps,seed:2});
  const h=a.g,v=b.g;
  require('./route-research.cjs')(h,realm);
  require('./route-research.cjs')(v,forest);
  const team=link(a,b);
  h.start(realm);team.flush();assert(!v.run&&!h.run);
  h.start(forest);team.flush();assert(h.run&&v.run);
  assert(!World.diagramKnown(v.own,chart))
});

test('two lighthouse charts allow the crew to reach the realm',()=>{
  const a=tab(undefined,{maps,seed:1}),b=tab(undefined,{maps,seed:2});
  const h=a.g,v=b.g;
  for(const g of [h,v])require('./route-research.cjs')(g,realm);
  const team=link(a,b);
  h.start(realm);team.flush();
  assert.equal(h.w.map.id,realm.id);assert.equal(v.w.map.id,realm.id);
  h.peer.goldCurse=8;team.host(.2,{});team.flush();team.guest(.016,{});team.flush();
  assert.equal(v.p.goldCurse,8);
  assert(v.run.c.goldrealm&&v.run.c.enemies.every(e=>e.kind==='goldLord'?!e.goldCurse:e.goldCurse>0))
});

test('a real combat kill leaves the cursed metal and a wearable trophy without granting the recipe',()=>{
  const g=island();
  require('./route-research.cjs')(g,realm);g.start(realm);
  const boss=Combat.frostEye(g.run.c);
  Object.assign(g.p,{x:boss.x,z:boss.z+1,y:4,dz:-1,dx:0,inv:10});
  boss.hp=1;
  const notices=[];
  g.notice=text=>notices.push(text);
  for(let i=0;i<80;i++)g.tick(1/60,{attack:true,aim:{x:112,z:89}});
  const d=g.run.drops.find(o=>o.corpse?.kind==='goldLord');
  assert.equal(d.loot.goldElixir,1);assert.equal(d.loot.cursedGold,1);
  const victories=()=>notices.filter(text=>text.includes('王冠碎裂')).length;
  assert.equal(victories(),0);
  for(let i=0;i<45;i++)g.tick(1/60,{});
  assert.equal(victories(),1);
  Object.assign(g.p,{x:d.x,z:d.z,y:d.y});g.interact();
  const {key,rev,grid}=g.container,item=grid.items.find(i=>i.k===elixir);
  assert(Inventory.validAccessory(item));
  assert(g.takeLoot({action:'wear',id:item.id,k:elixir,key,rev,n:1}));
  assert(World.hasAccessory(g.pack(),elixir));g.finish(true);
  const home=Game.create();
  assert.deepEqual(home.pack().accessories.acc1.affixes,item.affixes);
  assert(!World.visibleSkill(home.own,elixir));
  assert(!World.stageGear.includes(elixir)&&!World.crateGear.includes(elixir));
  assert.deepEqual(World.accessoryDrop({kind:'goldLord'},()=>.249,1),{});
  assert.deepEqual(World.accessoryDrop({kind:'goldLord'},()=>.249,2),{goldElixirPlan:1});
  assert.deepEqual(World.accessoryDrop({kind:'goldLord'},()=>.25,2),{})
});

test('gold substitutes are spent once, counted in stock, and refunded as the exact original materials',()=>{
  const g=island(),s=g.own;
  s.level=1;s.objects.push({kind:'accessoryBench',x:-2,z:1,y:0,built:true});
  s.learned.push('accessoryBench');g.applyDiagram('goldElixirPlan');
  assert.equal(World.quote(s,'cursedGold').unit,0);
  assert.equal(World.shop.goldIngot.route,'goldrealm');
  assert.equal(World.recipeStation('goldIngot'),'metallurgy');
  assert(!World.expeditionLoot.has('goldIngot'));
  wh.seed(s,{cursedGold:10,goldIngot:6,magicCrystal:6,elixir:2});
  assert.equal(World.available(s,'goldIngot',World.materials(s)),16);
  assert(!World.afford(s,{goldIngot:16,cursedGold:1}));
  assert(!g.planCraft(elixir,3));assert(g.planCraft(elixir,2));
  assert.equal(s.orders[0].cursedPaid,10);
  assert.equal(World.available(s,'goldIngot'),0);
  const h=Game.create();
  assert(h.resolveOrder(h.own.orders[0],true));
  assert.equal(h.own.bag.cursedGold,10);
  assert.equal(h.own.bag.goldIngot,6);
  assert(h.planCraft(elixir,1));assert.equal(h.own.bag.goldIngot,6);
  assert.equal(h.own.bag.cursedGold,2);
  h.own.orders[0].end=0;assert(h.resolveOrder(h.own.orders[0]));
  assert.equal(h.own.bag.goldElixir,1)
});
