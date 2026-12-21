'use strict';
// Run with node tests/island.cjs. Use the real world, simulation and save format.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const snow = require('../maps/01-snowpost.json');
const port = require('../maps/02-tideport.json');
global.window = global;
global.View = {create: () => ({fx(){}, invalidate(){}})};
global.Sound = {play(){}, scene(){}};
const saves = new Map();
Object.defineProperty(global, 'localStorage', {configurable:true, value:{
  getItem: key => saves.get(key) ?? null,
  setItem: (key,value) => saves.set(key,String(value))
}});
for (const name of ['raster','skins','world','combat','game']) require('../src/'+name+'.js');

function island() {
  saves.clear();
  return Game.create();
}
function place(g,x,z,y=0) {
  Object.assign(g.p,{x,z,y});
}
function work(g,tool,x,z,right=false,o=null) {
  g.select(tool);
  g.work({x,z,y:g.w.visible(x,z,10),o},right);
}
function build(g,kind,x,z) {
  g.build=kind;
  g.tool='hammer';
  g.work({x,z,y:g.w.floor(x,z)});
}
function advance(g,seconds) {
  for(let n=0;n<Math.round(seconds*30);n++) g.tick(1/30,{});
}
function clearSite(g) {
  // Free a real plot south of the starting vegetable patch.
  place(g,4,3);
  work(g,'pick',6,4,false,g.w.obstacle(6,4));
  work(g,'pick',4,5,false,g.w.obstacle(4,5));
  assert.equal(g.s.harvests,2);
  place(g,4,2);
}
function use(g,kind,match=()=>true) {
  const o=g.w.objects.find(o=>o.kind===kind && match(o));
  assert(o,kind);
  place(g,o.x,o.z+(kind==='door'?1:0));
  assert.equal(g.find(),o);
  g.interact();
  return o;
}
function extract(g) {
  const [x,z]=g.w.map.exit;
  if(g.ally) Object.assign(g.ally,{x,z});
  use(g,'exit');
  assert(g.run.exiting);
  advance(g,2.6);
  assert.equal(g.run,null);
  assert(g.w.home);
}

test('starting island, placement collision, demolition and full material refund',()=>{
  const g=island(),bag=g.s.bag;
  assert.equal(g.w.floor(g.p.x,g.p.z),0);
  assert.equal(g.w.floor(0,9),0);
  assert(g.has('workshop') && g.has('cabin'));
  const wood=bag.wood;
  for(const [x,z] of [[0,1],[2,1],[4,-3],[14,12]]) build(g,'fence',x,z);
  assert.equal(bag.wood,wood);
  g.peer=g.actor(1,2);
  build(g,'fence',1,2);
  assert.equal(bag.wood,wood);
  g.peer=null;
  build(g,'fence',1,2);
  const fence=g.s.objects.find(o=>o.built && o.kind==='fence');
  assert(fence);
  assert.equal(g.w.obstacle(1,2),fence);
  assert.equal(bag.wood,wood-World.recipes.fence.wood);
  work(g,'pick',1,2,false,fence);
  assert(!g.s.objects.includes(fence));
  assert.equal(bag.wood,wood);
  build(g,'fence',1,2);
  work(g,'pick',1,2,true,g.w.obstacle(1,2));
  assert(!g.w.obstacle(1,2));
  assert.equal(bag.wood,wood);
  const original=g.s.objects.find(o=>o.kind==='cabin');
  place(g,-4,0);
  work(g,'pick',-4,-2,true,original);
  assert(g.has('cabin'));
});

test('profession and crafting gates, sword cap and unaffordable recipes',()=>{
  const g=island(),s=g.s;
  g.action('job','warden');
  assert.equal(g.p.maxHp,130);
  g.action('craft','sword');
  assert.equal(s.upgrade,1);
  const before={...s.bag};
  for(const k of ['gun','bow','sword','pass','ammo']) g.action('craft',k);
  for(const k of ['gunner','ranger']) g.action('job',k);
  assert.equal(s.job,'warden');
  assert.deepEqual(s.bag,before);
  g.award({iron:12,core:1});
  g.action('craft','sword');
  g.action('craft','sword');
  const iron=s.bag.iron;
  g.action('craft','sword');
  assert.equal(s.upgrade,3);
  assert.equal(s.bag.iron,iron);
  g.action('craft','pass');
  assert.equal(s.bag.pass,1);
  assert.equal(s.bag.core,0);
  g.action('job','scout');
  assert.equal(g.p.maxHp,100);
});

test('failed run discards loot, successful return unlocks factory, then gunner and ammo',()=>{
  const g=island(),s=g.s;
  clearSite(g);
  g.award({iron:3,core:1});
  assert.match(World.buildError(s,g.w,g.p,'factory',4,4),/科技|图纸/);
  build(g,'factory',4,4);
  assert(!g.has('factory'));
  const before={...s.bag};
  for(const success of [false,true]) {
    g.start({...snow,enemies:[]});
    assert(!use(g,'door').open);
    use(g,'npc');
    use(g,'npc');
    assert.equal(g.run.loot.brassKey,1);
    assert(use(g,'door').open);
    use(g,'crate',o=>o.loot.blueprint);
    assert.equal(g.run.loot.blueprint,1);
    assert(!s.blueprints.includes('blueprint'));
    if(success) extract(g);
    else {
      g.p.hp=0;
      g.tick(1/30,{});
      assert(g.w.home);
      assert.deepEqual(s.bag,before);
      assert(!s.blueprints.includes('blueprint'));
    }
  }
  assert.equal(s.returned,1);
  assert(s.blueprints.includes('blueprint'));
  place(g,4,2);
  build(g,'factory',4,4);
  assert(g.has('factory'));
  g.action('job','gunner');
  assert.equal(s.job,'gunner');
  g.action('craft','gun');
  assert.equal(s.weapon,'gun');
  const ammo=s.bag.ammo;
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo);
  g.action('sleep');
  work(g,'hoe',3,2);
  assert.equal(s.bag.herb,2);
  g.action('craft','ammo');
  assert.equal(s.bag.ammo,ammo+World.count.ammo);
  assert.equal(s.bag.herb,1);
  const saved=Game.create();
  assert(saved.has('factory'));
  assert.equal(saved.s.job,'gunner');
  assert.equal(saved.s.weapon,'gun');
  work(g,'pick',4,4,true,s.objects.find(o=>o.kind==='factory'));
  assert(!g.has('factory'));
  assert.equal(s.job,'scout');
  assert(s.blueprints.includes('blueprint'));
});

test('a crafted pass opens the port, lens enables greenhouse and ranger',()=>{
  const g=island(),s=g.s;
  g.award({core:1});
  g.action('craft','pass');
  g.start({...port,enemies:[]});
  assert(use(g,'door').open);
  use(g,'crate',o=>o.loot.lens);
  use(g,'npc');
  extract(g);
  clearSite(g);
  build(g,'greenhouse',4,4);
  assert(g.has('greenhouse'));
  g.action('job','ranger');
  assert.equal(s.job,'ranger');
  g.action('craft','bow');
  assert.equal(s.weapon,'bow');
  const bag={...s.bag};
  g.action('craft','bow');
  assert.deepEqual(s.bag,bag);
  work(g,'seed',4,1);
  work(g,'water',4,1);
  advance(g,23);
  assert(s.plots['4,1'].age>=36);
});

test('dry plots pause growth, harvest restores seeds and a hoe can reclaim a plot',()=>{
  const g=island(),s=g.s,bag=s.bag;
  const seeds=bag.seed;
  work(g,'hoe',1,2);
  work(g,'seed',1,2);
  assert.equal(bag.seed,seeds-1);
  advance(g,41);
  const plot=s.plots['1,2'];
  assert.equal(plot.age,0);
  work(g,'water',1,2);
  advance(g,37);
  assert(plot.age>=36);
  work(g,'hoe',1,2);
  assert.equal(bag.seed,seeds);
  assert.equal(bag.turnip,2);
  assert.equal(s.crops,1);
  assert(!plot.water && !plot.plant);
  g.action('craft','med');
  assert.equal(bag.turnip,1);
  const meds=bag.med;
  g.p.hp=22;
  g.heal();
  assert.equal(bag.med,meds-1);
  assert.equal(g.p.hp,67);
  work(g,'seed',1,2);
  work(g,'pick',1,2);
  assert(!s.edits['1,2']);
  work(g,'hoe',1,2,true);
  assert(!s.plots['1,2']);
  assert.equal(bag.seed,seeds);
});

test('sleep lands at the next morning without skipping or repeating a day',()=>{
  const g=island(),s=g.s;
  for(const minute of [480,481,1439,0,479]) {
    s.day=4;s.minute=minute;
    g.p.hp=1;g.p.energy=0;
    g.action('sleep');
    assert.equal(s.day,minute>=480 ? 5 : 4,'starting minute '+minute);
    assert.equal(s.minute,480);
    assert.equal(g.p.hp,g.p.maxHp);
    assert.equal(g.p.energy,100);
  }
});

test('terracing, shaft, traversable tunnel, cutaway, bedrock and protection',()=>{
  const g=island(),s=g.s;
  const blocks=s.bag.block;
  work(g,'block',0,1);
  work(g,'pick',0,1);
  assert.equal(s.bag.block,blocks);
  work(g,'block',1,2);
  assert.equal(g.w.floor(1,2),1);
  assert.equal(s.bag.block,blocks-1);
  work(g,'pick',1,2);
  assert.equal(s.bag.block,blocks);
  place(g,1,2);
  for(let depth=1;depth<=3;depth++) {
    work(g,'pick',1,2);
    assert.equal(g.p.y,-depth);
  }
  work(g,'pick',1,3,true);
  assert.equal(g.w.floor(1,3),0);
  assert.equal(g.w.floor(1,3,-3),-3);
  assert(g.w.roof(1,3,-3));
  assert.equal(g.w.visible(1,3,-1),-3);
  for(let i=0;i<15;i++) g.tick(1/60,{z:1});
  assert.equal(Math.round(g.p.z),3);
  assert.equal(g.p.y,-3);
  const restored=Game.create();
  assert.deepEqual(restored.w.get(1,3),g.w.get(1,3));
  assert(restored.w.roof(1,3,-3));
  g.action('home');
  assert.deepEqual([g.p.x,g.p.y,g.p.z],[0,0,1]);
  place(g,1,2,-3);
  for(let i=0;i<6;i++) work(g,'pick',1,2);
  assert.equal(g.p.y,World.bottom);
  assert.deepEqual(g.w.get(1,2),[World.bottom]);
});

test('island expansion preserves terrain edits, charges once and stops at level three',()=>{
  const g=island(),s=g.s;
  const boat=s.objects.find(o=>o.kind==='boat');
  work(g,'block',1,2);
  g.award({wood:40,stone:30,core:3});
  for(let i=0;i<3;i++) {
    const count=g.w.tiles.length, cost=g.expandCost(), before={...s.bag};
    g.action('expand');
    assert.equal(s.level,i+1);
    assert(g.w.tiles.length>count);
    for(const [k,v] of Object.entries(cost)) assert.equal(s.bag[k],before[k]-v);
    assert.equal(g.w.floor(1,2),1);
    assert.equal(g.w.floor(boat.x,boat.z),null,'boat stranded by expansion');
  }
  const before={...s.bag};
  g.action('expand');
  assert.equal(s.level,3);
  assert.deepEqual(s.bag,before);
  assert.equal(Game.create().s.level,3);
});

test('shoreline reclamation is contiguous and cannot bury a player',()=>{
  const g=island(),s=g.s,stock=s.bag.block;
  place(g,-3,6);
  work(g,'block',-3,6);
  work(g,'block',-3,8);
  assert.equal(s.bag.block,stock);
  assert.equal(g.w.floor(-3,8),null);
  work(g,'block',-3,7);
  work(g,'block',-3,8);
  assert.equal(g.w.floor(-3,7),0);
  assert.equal(g.w.floor(-3,8),0);
  assert.equal(s.bag.block,stock-2);
});

test('skin index zero is a valid candidate and leaving the extraction circle cancels boarding',()=>{
  const g=island();
  g.action('candidate',0);
  g.start({...snow,enemies:[]});
  use(g,'friend');
  assert.equal(g.ally.skin,0);
  const [x,z]=snow.exit;
  Object.assign(g.ally,{x,z});
  use(g,'exit');
  assert(g.run.exiting);
  place(g,...snow.spawn);
  g.tick(1/30,{});
  assert(!g.run.exiting);
  extract(g);
  assert.equal(g.s.friends[0].skin,0);
});

test('custom friend must survive extraction, then gathers resources or waters plots',()=>{
  const g=island(),s=g.s;
  const custom=Skins.parse(JSON.stringify({...Skins.builtins[0],name:'小潮'}));
  const id=Skins.builtins.length;
  s.custom.push(custom);
  g.action('skin',id);
  g.action('candidate',id);
  assert.equal(s.queue[0],id);
  for(const alive of [false,true]) {
    g.start({...snow,enemies:[]});
    use(g,'friend');
    assert.equal(g.ally.skin,id);
    if(!alive) {
      g.ally.hp=0;
      g.tick(1/30,{});
      assert(!g.ally);
    }
    extract(g);
    assert.equal(s.friends.length,alive?1:0);
    assert.equal(s.queue.includes(id),!alive);
  }
  const wood=s.bag.wood,stone=s.bag.stone;
  advance(g,41);
  assert.equal(s.bag.wood,wood+2);
  g.action('worker',0);
  advance(g,41);
  assert.equal(s.bag.stone,stone+2);
  g.action('worker',0);
  work(g,'hoe',1,2);
  work(g,'seed',1,2);
  advance(g,1);
  assert(s.plots['1,2'].water);
  g.save();
  const restored=Game.create();
  assert.equal(restored.mySkin.name,custom.name);
  assert.equal(restored.skin(restored.s.friends[0].skin).name,custom.name);
  assert.equal(restored.s.friends[0].job,'farm');
  assert.deepEqual(restored.s.plots,s.plots);
});

test('guest actions leave the island unchanged and malformed saves fall back to a fresh island',()=>{
  const g=island(),before=JSON.stringify(g.s);
  g.guest=true;
  g.action('craft','sword');
  g.action('expand');
  g.action('sleep');
  work(g,'hoe',1,2);
  build(g,'lamp',1,2);
  assert.equal(JSON.stringify(g.s),before);
  saves.set(Game.SAVE,'{broken');
  assert.equal(JSON.stringify(Game.create().s),before);
});
