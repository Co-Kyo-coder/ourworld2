'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const wh=require('./warehouse-fixture.cjs');
const {expand}=require('./game-fixture.cjs');
const {island}=require('./game-fixture.cjs').install({persist:true});
const [snow,port]=require('./routes-fixture.cjs');
const bench='accessoryBench';
const equip=(g,k,affixes=[])=>{
  const item={k,n:1,quality:affixes.length,affixes};
  assert(g.award({[k]:1},{},false,item));
  const id=g.pack().items.find(i=>i.k===k).id;
  assert(g.bagOp({action:'wear',slot:Inventory.accessorySlot(g.pack(),k),id}))
};
function learn(g,k){
  const id=k+'Plan';
  assert(g.award({[id]:1}));
  assert(g.bagOp({action:'useDiagram',k:id,id:g.pack().items.find(i=>i.k===id).id}))
}
function frame(g,n,input={}){
  for(let i=0;i<n;i++)g.tick(1/60,{...input})
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b);

test('the cabin unlocks the bench at level 5, and a learned plan survives demolition and failure',()=>{
  const g=island(),s=g.own,k='dialLaces';
  s.objects.push({kind:'cabin',x:4,y:0,z:3,built:true});
  wh.seed(s,{iron:5,wire:2});
  assert.equal(World.skills[bench].level,5);
  assert.deepEqual(World.skills[bench].cost,{iron:5,wire:2});
  assert.deepEqual(World.recipes[bench],{wood:18,iron:12,steel:2});
  g.action('learn',bench);
  assert(!World.knows(s,bench));
  learn(g,k);
  assert(!g.planCraft(k,1));
  s.level=4;
  g.action('learn',bench);assert(!World.knows(s,bench));
  wh.seed(s,g.expandCost());expand(g,5);g.action('learn',bench);
  assert(World.knows(s,bench));
  wh.seed(s,World.recipes[bench]);
  g.select('hammer');g.chooseBuild('生产',bench);
  assert.equal(g.build,bench);
  g.work({x:-2,z:1,y:g.w.floor(-2,1)});
  assert(g.has(bench));
  const obj=s.objects.find(o=>o.kind===bench);
  let opened;
  g.menu=id=>{opened=id};g.interact(obj);
  assert.equal(opened,bench);
  assert(!g.planCraft('runShoes',1));
  g.action('learn','runShoes');assert(!World.knows(s,'runShoes'));
  g.select('pick');g.work({x:-2,z:1,y:0,o:obj});
  assert(!g.has(bench));assert(World.knows(s,k));
  g.start({...snow,enemies:[]});g.finish(false,'test');
  assert(World.knows(Game.create().own,k))
});

test('gold batches keep signed lines across upgrades, reloads, partial pickup and cancellation',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=island(),s=g.own,k='nursePin';
  s.level=1;s.objects.push({kind:bench,x:-2,z:1,y:0,built:true});
  s.learned.push(bench);s.coins=50000;
  learn(g,k);
  wh.seed(s,World.batchCost(k,4));
  for(let n=0;n<19;n++)g.action('upgradeRecipe',k);
  assert.equal(World.forgeLevel(s,k),19);
  let draw=0;
  const rng=t.mock.method(Math,'random',()=>++draw%11===5?0:.98);
  assert(g.planCraft(k,3));
  rng.mock.restore();
  const original=structuredClone(s.orders[0].accessories);
  assert(original.every(i=>i.quality===4&&Inventory.validAccessory(i)&&i.affixes.some(a=>a.value<0)));
  assert.notEqual(s.orders[0].accessories[0].affixes,s.orders[0].accessories[1].affixes);
  g.action('upgradeRecipe',k);g.action('upgradeRecipe',k);
  assert.equal(World.forgeLevel(s,k),20);assert.equal(World.upgradeCost(s,k),null);
  assert(g.planCraft(k,1));
  assert(g.resolveOrder(s.orders[1],true));
  assert.deepEqual(s.orders[0].accessories,original);
  const bad=structuredClone(s);bad.orders[0].accessories[0].affixes[0].value=999;
  assert.throws(()=>Game.decode(bad));
  const h=Game.create();
  assert.deepEqual(h.own.orders[0].accessories,original);
  assert(!h.resolveOrder(h.own.orders[0]));
  t.mock.timers.tick(30000);
  h.own.pack=Inventory.insert(Inventory.empty('none'),{med:1,herb:1,turnip:1,seed:1,spore:1}).pack;
  h.own.bag=Inventory.totals(h.own.pack);
  assert(h.resolveOrder(h.own.orders[0]));
  assert.equal(h.own.bag[k],1);
  assert.deepEqual(h.own.orders[0].accessories,original.slice(1));
  const j=Game.create();
  j.own.pack.type='canvas';
  assert(j.resolveOrder(j.own.orders[0]));
  assert.deepEqual(j.pack().items.filter(i=>i.k===k).map(i=>i.affixes),original.map(i=>i.affixes));
  assert.equal(j.own.bag[k],3)
});

test('all 20 first-stage finished accessories can drop like weapons, and each plan has a real source',()=>{
  const objects=[snow,port,snow.basement,port.basement].flatMap(m=>m.objects);
  const common=Object.keys(World.accessories).filter(k=>Inventory.spec[k].stage===1);
  assert.equal(common.length,20);
  const firstStage=World.stageGear.filter(k=>Inventory.spec[k].stage===1);
  assert.deepEqual(firstStage,[...World.weaponDesigns.filter(k=>k!=='poisonKnife'&&Inventory.spec[k].stage===1),...common]);
  for(const [k,a] of Object.entries(World.accessories)){
    if(a.stage===2)continue;
    const local=a.boss?{kind:a.boss}:objects.find(o=>o.loot&&o.name===a.source);
    assert(local,k);
    assert.deepEqual(World.accessoryDrop(local,()=>0),{[k+'Plan']:1});
    assert.deepEqual(World.accessoryDrop(local,()=>a.boss ? .25 : .18),{});
    assert(World.expeditionLoot.has(k)&&World.expeditionLoot.has(k+'Plan'));
    assert.equal(World.recipeStation(k),bench);
    assert(World.hidden.includes(k)&&World.stageGear.includes(k));
    const draw=pool=>(pool.indexOf(k)+.5)/pool.length;
    const crate=[.08,draw(World.crateGear.filter(id=>Inventory.spec[id].stage===1))],enemy=[.001,draw(firstStage),.99];
    assert.deepEqual(World.smithDrop(false,()=>crate.shift()),{[k]:1});
    assert.deepEqual(World.monsterDrop('crawler',()=>enemy.shift()),{[k]:1});
    assert(!World.shop[k])
  }
});

const assemblies={
  dialRunShoes:{dialLaces:1,runShoes:1},
  knifeMaster:{knifeStrap:1,knifeBadge:1,flaxCord:2},
  lethalBelt:{sampleVial:1,toxinBelt:1,auricSteel:1},
  lookoutSling:{beaconLens:1,patrolSling:1,auricSteel:1},
  trailBracer:{climbClip:1,loggersBracer:1,flaxCord:1},
  rangerRing:{hunterRing:1,coastGuardTab:1,reefPearl:1},
  tideSeal:{mageSeal:1,tideEarring:1,reefPearl:1},
  goldReel:{windSpool:1,prospectorLens:1,auricSteel:1}
};
function withBench(){
  const g=island(),s=g.own;
  s.level=5;s.objects.push({kind:bench,x:-2,z:1,y:0,built:true});
  s.learned.push(bench);
  return g
}
test('each new recipe needs its own diagram, consumes one batch and rolls a new piece',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  for(const [k,cost] of Object.entries({...assemblies,toxinBelt:{pelt:2,wire:1,poisonPotion:1},knifeStrap:{pelt:2,iron:3,wire:2}})){
    const g=withBench(),s=g.own;
    assert.deepEqual(World.plans[k],cost);
    const before=Object.fromEntries(Object.keys(cost).map(id=>[id,World.available(s,id)]));
    wh.seed(s,cost);
    assert(!g.planCraft(k,1));
    assert(!World.knows(s,k));
    learn(g,k);
    assert(g.planCraft(k,1));
    for(const id of Object.keys(cost))assert.equal(World.available(s,id),before[id]);
    assert(!g.planCraft(k,1));
    const order=s.orders[0],piece=structuredClone(order.accessories[0]);
    assert(Inventory.validAccessory(piece));
    t.mock.timers.tick(8000);
    assert(g.resolveOrder(order));
    const output=s.pack.items.find(i=>i.k===k);
    assert.deepEqual(output.affixes,piece.affixes);assert.equal(output.quality,piece.quality);
    assert.equal(s.bag[k],1)
  }
});
test('assembly skips worn pieces, picks the lowest grade across stores and restores exact rolls after reload',()=>{
  const g=withBench(),s=g.own,k='knifeMaster';
  learn(g,k);equip(g,'knifeBadge');
  wh.seed(s,{flaxCord:2});
  const worn=structuredClone(g.pack().accessories.acc1);
  assert(!World.available(s,'knifeBadge'));
  const strap=Inventory.rollAccessory('knifeStrap',3,()=>.1);
  const badge=Inventory.rollAccessory('knifeBadge',2,()=>.09);
  assert(g.award({knifeStrap:1},{},false,strap));
  assert(!g.planCraft(k,1));assert.equal(s.bag.knifeStrap,1);
  assert(g.award({knifeBadge:1},{},false,badge));
  wh.building(s);
  assert(wh.move(g,s.pack.items.find(i=>i.k==='knifeBadge')));
  assert(g.award({knifeBadge:1},{},false,4));
  assert.equal(World.available(s,'knifeBadge'),2);
  assert(g.planCraft(k,1));
  assert.equal(wh.count(s,'knifeBadge'),0);
  assert.equal(s.pack.items.find(i=>i.k==='knifeBadge').quality,4);
  assert.deepEqual(s.pack.accessories.acc1,worn);
  assert.deepEqual(s.orders[0].parts,{knifeStrap:[strap],knifeBadge:[badge]});
  for(const mutate of [o=>delete o.parts,o=>o.parts.knifeBadge.pop(),o=>o.parts.knifeBadge[0].affixes[0].value=123]){
    const bad=structuredClone(s);mutate(bad.orders[0]);assert.throws(()=>Game.decode(bad))
  }
  const h=Game.create();
  assert(h.resolveOrder(h.own.orders[0],true));
  for(const a of [badge,strap]){
    const got=h.pack().items.find(i=>i.k===a.k&&i.quality===a.quality);
    assert.deepEqual(got.affixes,a.affixes)
  }
  assert.deepEqual(h.pack().accessories.acc1,worn);
  assert.equal(World.available(h.own,'knifeBadge'),2);
  assert(!h.own.bag[k]);
  h.action('craft',k);
  assert.equal(h.own.bag[k],1);
  assert.deepEqual(h.pack().accessories.acc1,worn);
  assert.equal(h.pack().items.find(i=>i.k==='knifeBadge').quality,4)
});
test('multi-batch assembly keeps unclaimed pieces and their inputs paired on reload',t=>{
  t.mock.timers.enable({apis:['Date'],now:100000});
  const g=withBench(),s=g.own,k='lethalBelt';
  learn(g,k);
  wh.seed(s,World.batchCost(k,2));
  assert(g.planCraft(k,2));t.mock.timers.tick(16000);
  s.pack=Inventory.insert(Inventory.empty('none'),{med:1,herb:1,turnip:1,seed:1,spore:1}).pack;
  s.bag=Inventory.totals(s.pack);
  assert(g.resolveOrder(s.orders[0]));
  assert.equal(s.bag[k],1);
  const home=Game.create(),o=home.own.orders[0];
  assert.equal(o.n,1);assert.equal(o.parts.sampleVial.length,1);assert.equal(o.parts.toxinBelt.length,1);
  home.own.pack.type='canvas';
  assert(home.resolveOrder(o));assert.equal(home.own.bag[k],2)
});
test('dial running shoes grant both movement effects once even with their components worn',()=>{
  for(const duplicates of [false,true]){
    const g=island();equip(g,'dialRunShoes');
    if(duplicates){equip(g,'runShoes');equip(g,'dialLaces')}
    g.own.objects=[];g.own.level=3;g.changed(true);
    Object.assign(g.p,{x:-6,z:1,y:0});
    const rate=duplicates?1.12:1.10;
    frame(g,180,{x:1});near(g.p.x,-6+3.95*rate*3);assert(g.p.running);
    const start=g.p.x;frame(g,30,{x:-1});near(start-g.p.x,3.95*(rate+.30)/2);
    frame(g,31);assert(!g.p.running)
  }
});
test('running requires actual travel, stacks with laces and keeps momentum on turns and rolls',()=>{
  const g=island();equip(g,'runShoes');equip(g,'dialLaces');
  g.own.objects=[];g.own.level=3;g.changed(true);
  Object.assign(g.p,{x:-6,z:1,y:0});
  frame(g,60,{x:1});near(g.p.x,-6+3.95*1.12);
  assert(!g.p.running);
  frame(g,60,{x:1});assert(!g.p.running);
  frame(g,60,{x:1});assert(g.p.running);
  const start=g.p.x;frame(g,30,{x:-1});near(start-g.p.x,3.95*1.42/2);
  g.tick(1/60,{dash:true,x:-1});frame(g,21,{x:-1});
  assert(g.p.running);
  frame(g,30);assert(g.p.running);frame(g,1);assert(!g.p.running);
  const before=g.p.x;frame(g,12,{x:1});near(g.p.x-before,3.95*1.12/5)
});

test('caps and recovery include positive and corroded lines, without free healing on equip',()=>{
  const g=island();
  equip(g,'mageSeal',[{stat:'hp',value:8},{stat:'mana',value:-8},{stat:'energy',value:6}]);
  equip(g,'nursePin',[{stat:'manaRegen',value:-5},{stat:'healing',value:4},{stat:'energyRegen',value:5}]);
  assert.equal(g.p.maxHp,108);assert.equal(g.p.hp,100);assert.equal(g.p.mana,92);
  g.p.energy=g.p.mana=0;frame(g,60);
  near(g.p.energy,18.9);near(g.p.mana,4.4);
  g.p.hp=70;g.heal();
  frame(g,90);assert.equal(g.p.hp,93);assert(!g.p.ward);
  frame(g,90);assert.equal(g.p.hp,108);assert.equal(g.p.ward,9);
  g.heal();frame(g,180);assert.equal(g.p.ward,53);
  g.action('sleep');assert.equal(g.p.energy,106);assert.equal(g.p.mana,92);
  const h=Game.create();assert.equal(h.p.energy,106);assert.equal(h.p.mana,92);
  assert(h.bagOp({action:'wear',slot:'acc1'}));
  assert.equal(h.p.maxHp,100);assert.equal(h.p.hp,100);assert.equal(h.p.energy,100);
  World.tickWard(g.p,30);assert.equal(g.p.ward,38);
  World.tickWard(g.p,76);assert(!g.p.ward)
});

test('a roll spends the strongest reduction and starts the three-second bracer window on landing',()=>{
  for(const [gear,cost] of [[[],32],[['climbClip'],24],[['trailBracer'],25.6],[['trailBracer','climbClip'],24]]){
    const g=island();
    for(const k of gear)equip(g,k);
    frame(g,1,{dash:true});
    near(g.p.energy,100-cost);assert(!g.p.trailTime);
    frame(g,20);
    assert(!g.p.dash);
    if(gear.includes('trailBracer')){
      near(g.p.trailTime,3);frame(g,179);
      assert(g.p.trailTime>0);frame(g,2);assert.equal(g.p.trailTime,0)
    }else assert(!g.p.trailTime)
  }
});

test('the last ticket starts only once per expedition, even after abandoning a countdown',()=>{
  const g=island();equip(g,'boatTicket');
  g.start({...snow,enemies:[]});
  const exit=g.w.exit;
  const enter=()=>{Object.assign(g.p,{x:exit.x,z:exit.z,y:0});g.interact()};
  enter();assert(g.run.exiting&&g.run.ticketUsed);assert.equal(g.p.ward,40);
  World.absorbWard(g.p,11);
  Object.assign(g.p,{x:g.w.map.spawn[0],z:g.w.map.spawn[1]});
  frame(g,1);assert(!g.run.exiting);
  enter();assert.equal(g.p.ward,29)
});

test('a recovery balloon preserves the exact drop through a wipe and save',()=>{
  const g=island(),k='hunterRing';
  assert(g.award({balloon:1}));
  g.start({...snow,enemies:[]});
  const chest=g.w.objects.find(o=>o.kind==='container');
  chest.loot={[k]:1};chest.grades=[4];
  Object.assign(g.p,{x:chest.x,z:chest.z+1,y:g.w.floor(chest.x,chest.z+1)});
  g.interact();
  const {key,rev,grid}=g.container,item=grid.items[0],roll=structuredClone(item.affixes);
  assert(g.takeLoot({action:'take',id:item.id,k,n:1,key,rev,quick:true}));
  g.closeSearch();
  const find=id=>g.pack().items.find(i=>i.k===id);
  Object.assign(g.p,{x:g.w.map.spawn[0],z:g.w.map.spawn[1]});
  assert(g.bagOp({action:'field',k:'balloon',id:find('balloon').id,target:find(k).id,good:k,n:1}));
  assert(!find(k));
  g.finish(false,'test');
  const home=Game.create(),d=home.own.drops.find(o=>o.loot[k]);
  assert(d.delivery);assert.equal(d.quality,4);
  assert.deepEqual(d.affixes,roll);
  home.useNearby();
  assert.deepEqual(home.pack().items.find(i=>i.k===k).affixes,roll);
  assert(!World.knows(home.own,k))
});

test('durability conservation saves a use or spends an extra use when corroded',t=>{
  for(const value of [5,-5]){
    const g=island();
    equip(g,'beaconLens',[{stat:'conserve',value}]);
    assert(g.award({gun:1}));
    const gun=g.pack().items.find(i=>i.k==='gun');
    assert(g.bagOp({action:'equip',k:'gun',id:gun.id}));
    g.start({...snow,enemies:[]});
    const rng=t.mock.method(Math,'random',()=>.01);
    g.tick(1/60,{attack:true});rng.mock.restore();
    assert(g.run.c.shots.length);
    assert.equal(g.pack().items.find(i=>i.k==='gun').durability,value>0?120:118)
  }
});

test('the whistle never marks valuable caches, including when resuming a legacy expedition',()=>{
  const g=island({resume:true});
  const m={...snow,enemies:[]};global.Maps=[m];
  equip(g,'rescueWhistle');
  g.start(m);
  assert(!g.w.objects.some(o=>o.rareCache));
  const box=g.w.objects.find(o=>o.kind==='container'&&o.loot);
  assert(box&&!box.grid&&!box.searched);
  const index=g.w.objects.indexOf(box);
  box.rareCache=true; // obsolete flag on an old save
  Object.assign(g.p,{x:box.x,z:box.z+1,y:box.y});
  let pings=0;
  global.document={createElement:()=>{
    const ctx=new Proxy({createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
      fillRect(){if(this.fillStyle==='#53eaff')pings++}}, {get:(o,k)=>k in o?o[k]:()=>{}});
    return {width:182,height:182,getContext:()=>ctx}
  }};
  require('../src/minimap.js');
  const draw=()=>{pings=0;Mini.draw(document.createElement('canvas'),g);return pings};
  assert.equal(draw(),0);box.searched=true;assert.equal(draw(),0);box.searched=false;
  g.p.x=box.x+16;assert.equal(draw(),0);
  assert(g.save());
  const resumed=Game.create(undefined,{resume:true});
  assert(resumed.run);assert(!resumed.w.objects[index].rareCache);
  assert.deepEqual(resumed.w.objects[index].loot,box.loot)
});
