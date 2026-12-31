'use strict';
const wh=require('./warehouse-fixture.cjs');
// New expeditions, real inventory operations and real host/guest handlers.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {tab,link}=require('./coop-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const fresh=()=>tab(new Map(),{maps:[map]});
const items=(g,k='gun')=>Array.from(g.pack().items).filter(i=>i.k===k);
const condition=g=>items(g).map(i=>i.durability).sort((a,b)=>a-b);
function equip(g,i){
  assert(g.bagOp({action:'equip',k:i.k,id:i.id}));
  assert.equal(g.own.weaponId,i.id)
}
function fire(g){
  g.tick(1/60,{attack:true});
  assert(g.run.c.shots.length);
  for(let n=0;n<26;n++)g.tick(1/60,{})
}
function forge(g){
  g.own.learned.push('smithy');
  assert(g.award({wood:8,stone:12,iron:4}));
  g.tool='hammer';g.build='smithy';g.work({x:-2,z:1,y:0});
  assert(g.has('smithy'));
  g.own.objects.push({kind:'factory',x:4,z:4,y:0,built:true});
  g.own.blueprints.push('sulfur');
  g.own.learned.push('furnace','powder','ammo','gun','knife');
  assert(g.award({iron:36,wood:20}))
}
function chest(g,n=1){
  const o=g.w.objects.find(a=>a.kind==='container');
  o.loot={gun:n};Object.assign(g.p,{x:o.x,z:o.z+1,y:g.w.floor(o.x,o.z+1)});
  g.interact();assert.equal(g.container.goods.gun,n)
}
// Open the same container with the visitor's real session and revision.
function guestTake(h,v,flush,k){
  Object.assign(h.peer,{x:h.p.x,z:h.p.z,y:h.p.y});
  h.interact(null,true);flush();
  const {key,rev,grid}=v.container;
  const {id,n}=grid.items.find(i=>i.k===k);
  v.takeLoot({key,rev,id,k,n,action:'take',quick:true});flush();
  assert.equal(h.container.rev,rev+1);
  assert.equal(h.coop.loot[k],n);assert.equal(v.run.loot[k],n)
}
function transfer(g,i,action){
  const {key,rev}=g.container;
  const target=action==='put'?{x:2*g.container.grid.items.length,y:0,rot:false}:{quick:true};
  assert(g.takeLoot({action,id:i.id,k:i.k,n:1,key,rev,...target}))
}

function approach(g,kind){
  const node=g.w.objects.find(o=>{
    if(o.kind!==kind||o.gone||g.w.floor(o.x,o.z+1)!==o.y)return false;
    Object.assign(g.p,{x:o.x,z:o.z+1,y:o.y});
    return g.find()===o
  });
  assert(node);return node
}
test('gathering waits for the full action, cancels without wear and uses the last charge once',()=>{
  const {g,ctx}=fresh();
  assert(g.award({collector:2}));
  const [first,spare]=items(g,'collector');
  first.durability=1;spare.durability=8;
  equip(g,items(g,'sword')[0]);
  g.start(map);
  const tick=n=>{for(let i=0;i<n;i++)g.tick(1/60,{})};
  const rock=approach(g,'rock');
  for(const interrupt of [()=>g.useNearby(),()=>g.cancelWork(),()=>g.tick(.01,{x:1}),
    ()=>{g.p.hurt=1;g.tick(.01,{})},()=>g.tick(.01,{attack:true})]){
    g.useNearby();tick(40);assert(g.p.gather);
    interrupt();tick(120);
    assert(!g.p.gather&&!g.container&&!rock.gone);
    assert.deepEqual(items(g,'collector').map(i=>i.durability),[1,8])
  }
  g.useNearby();tick(119);
  assert(!rock.gone&&g.w.solid(rock.x,rock.z)&&!g.run.drops.length);
  tick(1);
  assert(rock.gone&&!g.p.gather&&!g.container);
  assert.equal(g.run.drops[0].loot.stone,4);
  assert(!g.run.loot.stone);
  assert.equal(g.own.weapon,'sword');
  assert.deepEqual(items(g,'collector').map(i=>i.durability),[8]);
  tick(60);
  assert(!g.container&&!g.run.loot.stone);
  assert.equal(g.find().kind,'dropped');
  g.useNearby();
  assert(g.container.nearby&&g.container.goods.stone===4);
  g.closeSearch();
  approach(g,'ore');g.useNearby();tick(144);
  assert.equal(items(g,'collector')[0].durability,7);
  g.finish(true,'test');
  const saved=ctx.Game.create();
  assert.equal(saved.own.bag.collector,1);
  assert.equal(items(saved,'collector')[0].durability,7);
  assert(wh.move(saved,{id:items(saved,'collector')[0].id}));
  assert(wh.move(saved,{k:'collector'}));
  assert.equal(items(saved,'collector')[0].durability,7);
  delete items(saved,'collector')[0].durability;
  saved.save();assert.equal(items(ctx.Game.create(),'collector')[0].durability,30)
});

test('a manually selected resource finishes gathering while a higher-priority drop remains nearby',()=>{
  const {g}=fresh();
  assert(g.award({collector:1}));
  g.start(map);
  const rock=approach(g,'rock');
  const {x,z,y}=g.p;
  g.run.drops.push({x,z,y,manual:true,loot:{wood:1}});
  assert.equal(g.find().kind,'dropped');
  assert.equal(g.interactionChoice(1).o,rock);
  g.useNearby();
  for(let i=0;i<121;i++)g.tick(1/60,{});
  assert(rock.gone&&!g.container);
  assert.equal(g.run.drops.length,2);
  g.useNearby();
  assert(g.container.nearby&&g.container.goods.stone===4&&g.container.goods.wood===1)
});

test('an unclaimed resource pile survives a reload even if the last collector broke',()=>{
  const {ctx}=fresh();
  const g=ctx.Game.create(undefined,{resume:true});
  assert(g.award({collector:1}));
  items(g,'collector')[0].durability=1;
  g.start(ctx.Maps[0]);
  const rock=approach(g,'rock'),index=g.w.objects.indexOf(rock);
  g.useNearby();
  for(let i=0;i<121;i++)g.tick(1/60,{});
  const h=ctx.Game.create(undefined,{resume:true});
  assert(h.w.objects[index].gone&&!h.container&&!h.run.loot.stone);
  assert.equal(items(h,'collector').length,0);
  assert.equal(h.run.drops.length,1);
  assert(h.find().nearby);
  h.useNearby();
  assert.equal(h.container.goods.stone,4);
  require('./loot-actions.cjs')(h,ctx.Inventory);
  assert.equal(h.run.drops.length,0);
  assert.equal(h.run.loot.stone,4)
});

test('simultaneous co-op gathering charges only the player who completes the node',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  for(const g of [h,v])assert(g.award({collector:1}));
  const {advance,flush}=connect(a,b);
  const node=approach(h,'pine');
  Object.assign(h.peer,{x:h.p.x,z:h.p.z,y:h.p.y});
  h.useNearby();v.useNearby();flush();
  assert(h.p.gather&&h.peer.gather);
  advance();assert(v.p.gather&&v.peer.gather);
  advance();advance();advance();
  assert(node.gone&&!h.p.gather&&!h.peer.gather);
  assert(!h.container&&!v.container);
  assert.equal(h.run.drops.length,1);
  assert.equal(items(h,'collector')[0].durability,29);
  assert.equal(items(v,'collector')[0].durability,30)
});

test('the last point of sword durability pays for the entire sweep',()=>{
  const {g,ctx}=fresh();
  const [sword]=items(g,'sword');sword.durability=1;
  equip(g,sword);g.start(map);
  const p=g.p;
  // Aim toward the map interior to keep both halves of the swing clear.
  const enemies=[[0,-1.4],[-1.35,-.35]].map(([x,z])=>{
    const e=ctx.Combat.spawn(g.run.c,p.x+x,p.z+z,'guard');e.frozen=1;return e
  });
  g.tick(1/60,{tap:true,aim:{x:p.x,z:p.z-1.4}});
  for(let i=0;i<36;i++)g.tick(1/60,{});
  assert.deepEqual(enemies.map(e=>e.maxHp-e.hp),[24,24]);
  assert.equal(g.weapon,'unarmed');assert.equal(items(g,'sword').length,0);
  assert.equal(g.own.bag.sword,0)
});

test('legendary gun keeps its roll and remaining life through firing, island drop and reload',()=>{
  const {g,ctx}=fresh();
  forge(g);
  ctx.Inventory.rollQuality=()=>4;
  g.action('craft','gun');
  assert.equal(items(g)[0].durability,480);
  g.start(map);g.tick(1/60,{attack:true});
  assert.equal(g.run.c.shots[0].damage,75);
  g.finish(true,'test');
  const [weapon]=items(g);
  assert(g.bagOp({action:'leave',k:'gun',id:weapon.id,n:1}));
  const h=ctx.Game.create();
  ctx.Inventory.rollQuality=()=>assert.fail('manual drop rerolled');
  h.useNearby();
  assert.deepEqual(items(h).map(i=>[i.quality,i.durability]),[[4,479]])
});

test('the last high quality knife hits before switching to a common stack',()=>{
  const {g}=fresh();
  assert(g.award({knife:2}));assert(g.award({knife:1},{},false,4));
  equip(g,items(g,'knife')[1]);g.start(map);
  g.tick(1/60,{attack:true});
  assert.equal(g.run.c.shots[0].damage,57);
  assert.deepEqual(items(g,'knife').map(i=>[i.quality,i.n]),[[0,2]])
});

test('guest poison uses the guest bottle, health and coated knife stack only',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({poisonPotion:1,knife:2,poisonKnife:2}));
  equip(v,items(v,'poisonKnife')[0]);
  const {flush,advance}=connect(a,b);
  v.bagOp({action:'drink',id:items(v,'poisonPotion')[0].id});flush();
  advance(v);
  assert.equal(v.own.bag.poisonPotion,0);
  assert.equal(v.own.bag.poisonKnife,1);assert.equal(v.own.bag.knife,2);
  assert.equal(h.peer.poisonTicks,5);
  for(let i=0;i<12;i++)advance();
  assert.equal(h.peer.hp,h.peer.maxHp-25);assert.equal(h.p.hp,h.p.maxHp);
  assert(!v.p.poisonTicks);assert.equal(v.p.hp,h.peer.hp)
});

test('the guest can use a found knife without spending either player’s carried knives',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  for(const g of [h,v])assert(g.award({knife:2}));
  a.ctx.Inventory.lootQuality=()=>4;
  const {flush,advance}=connect(a,b);
  const o=h.w.objects.find(o=>o.kind==='container');
  o.loot={knife:1};Object.assign(h.p,{x:o.x,z:o.z+1,y:h.w.floor(o.x,o.z+1)});
  h.interact();guestTake(h,v,flush,'knife');advance();
  const stacks=g=>items(g,'knife').map(i=>[i.quality,i.n]);
  assert.deepEqual(stacks(h),[[0,2]]);assert.deepEqual(stacks(v),[[0,2],[4,1]]);
  const found=a.ctx.Inventory.stackKey(items(v,'knife')[1]);
  assert.equal(h.coop.knifeLoot[found],1);assert(!h.run.knifeLoot[found]);
  v.bagOp({action:'equip',k:'knife',id:items(v,'knife')[1].id});flush();
  advance(v);
  assert(!h.coop.knifeLoot[found]&&!h.coop.loot.knife);
  for(const g of [h,v])assert.deepEqual(stacks(g),[[0,2]]);
  h.finish(true,'test');flush();
  for(const g of [h,v])assert.deepEqual(stacks(g),[[0,2]])
});

test('duplicate recipes remain craftable and only the selected gun wears down',()=>{
  const {g,ctx}=fresh();
  forge(g);
  ctx.Inventory.rollQuality=()=>0;
  g.action('craft','gun');g.action('craft','gun');
  const full=ctx.Inventory.spec.gun.maxDurability;
  assert(full>1);assert.deepEqual(condition(g),[full,full]);
  const [first,second]=items(g);
  equip(g,second);g.start(map);fire(g);
  assert.equal(items(g).find(i=>i.id===first.id).durability,full);
  assert.equal(items(g).find(i=>i.id===second.id).durability,full-1);
  g.finish(true,'test');
  const saved=ctx.Game.create();
  assert.deepEqual(condition(saved),[full-1,full]);
  assert.equal(saved.own.weaponId,second.id);
  assert(wh.move(saved,{id:first.id}));
  assert(wh.move(saved,{id:second.id}));
  saved.action('craft','gun');assert.deepEqual(condition(saved),[full]);
  assert.equal(wh.count(saved.own,'gun'),2)
});

test('storage, taking off a pack and picking up a dropped gun preserve its remaining uses',()=>{
  const {g,ctx}=fresh();
  assert(g.award({gun:2}));
  const [a,b]=items(g);a.durability=17;b.durability=31;
  assert(wh.move(g,{id:b.id}));
  assert(g.bagOp({action:'change',type:'none'}));
  const reloaded=ctx.Game.create();
  assert.equal(wh.count(reloaded.own,'gun'),1);
  reloaded.useNearby();
  assert(reloaded.takeLoot({action:'wearPack',key:reloaded.container.key,rev:reloaded.container.rev}));
  assert.equal(items(reloaded)[0].durability,17);
  assert(wh.move(reloaded,{id:items(reloaded)[0].id}));
  for(const quick of [true,false])assert(wh.move(reloaded,{k:'gun',quick}));
  assert.deepEqual(condition(reloaded),[17,31]);
  const i=items(reloaded).find(i=>i.durability===17);
  assert(reloaded.bagOp({action:'leave',k:i.k,id:i.id,n:1}));
  const after=ctx.Game.create();
  assert.deepEqual(condition(after),[31]);
  after.useNearby();assert.deepEqual(condition(after),[17,31])
});

for(const success of [true,false])test('personal and recovered copies stay separate through a chest and '+(success?'extraction':'failure'),()=>{
  const {g,ctx}=fresh(),full=ctx.Inventory.spec.gun.maxDurability*4;
  ctx.Inventory.lootQuality=()=>4;
  assert(g.award({gun:1}));
  items(g)[0].durability=12;
  g.start(map);chest(g);
  const take=n=>transfer(g,g.container.grid.items.find(i=>i.durability===n),'take');
  const put=n=>transfer(g,items(g).find(i=>i.durability===n),'put');
  take(full);assert.equal(g.run.loot.gun,1);
  equip(g,items(g).find(i=>i.durability===full));fire(g);
  put(12);assert.equal(g.run.loot.gun,1);
  assert.equal(g.own.bag.gun,0);
  put(full-1);assert(!g.run.loot.gun);
  take(full-1);assert.equal(g.run.loot.gun,1);
  take(12);assert.equal(g.own.bag.gun,1);
  equip(g,items(g).find(i=>i.durability===12));fire(g);
  assert.deepEqual(condition(g),[11,full-1]);
  g.finish(success,'test');
  assert.deepEqual(condition(ctx.Game.create()),success?[11,full-1]:[])
});

test('the last use still shoots and falls back to another copy, then a sword',()=>{
  const {g,ctx}=fresh();
  assert(g.award({gun:2}));
  const [a,b]=items(g);a.durability=b.durability=1;
  equip(g,b);g.start(map);fire(g);
  assert.equal(g.own.weapon,'gun');assert.equal(g.own.weaponId,a.id);
  fire(g);assert.equal(g.own.weapon,'sword');assert.equal(items(g).length,0);
  g.finish(false,'test');assert.equal(items(ctx.Game.create()).length,0)
});

test('a fatal poison tick leaves a single searchable wreck and does not spend ordinary knives',()=>{
  const {g,ctx}=fresh();
  assert(g.award({knife:2,poisonKnife:1}));
  equip(g,items(g,'poisonKnife')[0]);g.start(map);
  const c=g.run.c,e=ctx.Combat.spawn(c,g.p.x,g.p.z-1.2);
  e.hp=24;e.frozen=3;
  g.tick(1/60,{attack:true});
  for(let i=0;i<20;i++)g.tick(1/60,{});
  assert.equal(e.hp,5);assert.equal(g.own.bag.knife,2);assert.equal(g.own.bag.poisonKnife,0);
  for(let i=0;i<55;i++)g.tick(1/60,{});
  assert.equal(e.hp,0);assert.equal(g.run.drops.filter(d=>d.corpse).length,1);
  assert(c.fx.some(f=>f.type==='fall'&&f.target===e.id))
});

test('one knife recipe yields six throws before any knives are picked up',()=>{
  const {g,ctx}=fresh();forge(g);
  assert(wh.move(g,{id:items(g,'sword')[0].id}));
  g.action('craft','knife');
  const [stack]=items(g,'knife');
  assert.equal(stack.n,6);assert.equal(ctx.Inventory.spec.knife.max,20);
  assert.equal(stack.durability,undefined);
  equip(g,stack);g.start(map);
  const ammo=g.own.bag.ammo;
  for(let remaining=5;remaining>=0;remaining--){
    fire(g);assert.equal(g.own.bag.knife||0,remaining);
    assert.equal(ctx.Inventory.totals(g.pack()).knife||0,remaining)
  }
  assert.equal(g.own.bag.ammo,ammo);assert.equal(g.own.weapon,'unarmed');
  g.tick(1/60,{attack:true});assert(!g.run.c.shots.some(s=>s.kind==='knife'));
  g.finish(false,'test');assert.equal(items(ctx.Game.create(),'knife').length,0)
});

test('emptying one stack selects the next stack before switching to a sword',()=>{
  const {g,ctx}=fresh();
  assert(g.award({knife:21}));
  const [large,last]=items(g,'knife');
  assert.deepEqual([large.n,last.n],[20,1]);
  equip(g,last);g.start(map);fire(g);
  assert.equal(g.own.weapon,'knife');assert.equal(g.own.weaponId,large.id);
  assert.deepEqual(items(g,'knife').map(i=>i.n),[20]);
  fire(g);g.finish(true,'test');
  const loaded=ctx.Game.create();
  assert.deepEqual(items(loaded,'knife').map(i=>i.n),[19]);
  loaded.start(map);
  for(let n=0;n<19;n++)fire(loaded);
  assert.equal(loaded.own.weapon,'sword')
});

for(const quick of [false,true])test('an equipped knife stack follows a complete '+(quick?'Shift-click':'drag')+' merge',()=>{
  const {g}=fresh();
  assert(g.award({knife:41}));
  const [,target,active]=items(g,'knife');
  assert(wh.move(g,{id:target.id,one:true}));
  if(quick){
    assert(wh.move(g,{id:items(g,'sword')[0].id}));
    assert(g.bagOp({action:'quickMove',k:'knife',id:target.id}))
  }
  equip(g,active);
  assert(g.bagOp(quick?{action:'quickMove',k:'knife',id:active.id}:
    {action:'move',id:active.id,n:1,x:target.x,y:target.y,rot:false}));
  assert.equal(g.own.weaponId,target.id);
  assert.deepEqual(items(g,'knife').map(i=>i.n),[20,20]);
  g.start(map);fire(g);
  assert.deepEqual(items(g,'knife').map(i=>i.n),[20,19])
});

test('a partial knife merge keeps the remaining source stack equipped',()=>{
  const {g}=fresh();
  assert(g.award({knife:42}));
  const [,target,active]=items(g,'knife');
  assert(wh.move(g,{id:target.id,one:true}));
  equip(g,active);
  assert(g.bagOp({action:'move',id:active.id,n:2,x:target.x,y:target.y,rot:false}));
  assert.equal(g.own.weaponId,active.id);
  assert.deepEqual(items(g,'knife').map(i=>i.n),[20,20,1])
});

function connect(a,b){
  const h=a.g,v=b.g;
  const {host,guest,flush}=link(a,b);
  h.start(map);flush();
  function advance(shooter){
    for(let n=0;n<25;n++){
      const input={tap:shooter===v&&n===0};
      v.tick(1/60,input);guest(1/60,input);flush();
      h.tick(1/60,{tap:shooter===h&&n===0});host(1/60,{});flush()
    }
  }
  return {advance,flush}
}

test('anchor holds the player still, sweeps nearby targets and must be recovered after impact',()=>{
  const {g,ctx}=fresh();
  assert(g.award({anchor:1}));const weapon=items(g,'anchor')[0];weapon.durability=11;equip(g,weapon);
  g.start(map);
  Object.assign(g.p,{x:32,z:164}); // Open ground inland of the landing.
  const {x,z}=g.p,aim={x:x+9,z};
  const near=ctx.Combat.spawn(g.run.c,x,z+1,'guard'),far=ctx.Combat.spawn(g.run.c,x+5,z,'guard');
  near.frozen=far.frozen=20;
  for(let n=0;n<58;n++)g.tick(1/60,{attack:true,x:1,aim});
  assert.equal(g.p.x,x);assert.equal(g.p.z,z);
  assert(g.p.energy<80);assert.equal(near.maxHp-near.hp,44);assert.equal(far.hp,far.maxHp);
  assert.equal(g.run.c.shots.length,0);g.tick(1/60,{aim});
  const shot=g.run.c.shots[0];
  assert.equal(shot.dx,1);assert.equal(shot.dz,0);
  assert(!g.own.bag.anchor&&!items(g,'anchor').length);assert.equal(g.own.weapon,'unarmed');
  for(let n=0;n<50;n++)g.tick(1/60,{});
  assert.equal(far.maxHp-far.hp,110);
  const pile=g.groundDrops().find(d=>d.thrown);
  assert(pile&&pile.x<far.x&&pile.x>x+4);
  assert.equal(pile.grid.items[0].durability,10);
  assert(!g.bagOp({action:'equip',k:'anchor'}));
  Object.assign(g.p,{x:pile.x,z:pile.z});
  g.useNearby();assert.equal(g.own.weapon,'anchor');assert.equal(items(g,'anchor')[0].durability,10);
  assert(!g.groundDrops().length&&!g.run.loot.anchor);g.finish(true);
  assert.equal(items(ctx.Game.create(),'anchor').length,1)
});

test('anchor cannot hit twice as a continuous sweep crosses the start of a turn',()=>{
  const {g,ctx}=fresh();assert(g.award({anchor:1}));equip(g,items(g,'anchor')[0]);
  g.start(map);
  Object.assign(g.p,{x:32,z:164});
  const {x,z}=g.p,aim={x:x+8,z};
  const hold=n=>{for(let i=0;i<n;i++)g.tick(1/60,{attack:true,aim})};
  hold(36);
  const start=ctx.World.attacks.anchor.steps[0].motion.start;
  const e=ctx.Combat.spawn(g.run.c,x+1.5*Math.cos(start),z-1.5*Math.sin(start),'guard');
  e.frozen=8;
  hold(20);assert.equal(e.maxHp-e.hp,44);
  hold(50);assert.equal(e.maxHp-e.hp,88)
});

test('anchor stops at exhaustion, cancels safely and lands on the accessible side of a wall',()=>{
  const {g}=fresh();assert(g.award({anchor:1}));equip(g,items(g,'anchor')[0]);
  g.start(map);const {x,z}=g.p,aim={x:x+8,z};g.p.energy=2;
  for(let j=0;j<35;j++)g.tick(1/60,{attack:true,aim});
  assert.equal(g.p.energy,0);assert(g.run.c.hands[0].swing.spent);assert(!g.run.c.shots.length);
  g.tick(1/60,{cancelAttack:true});assert(!g.run.c.shots.length&&g.own.bag.anchor);
  const solid=g.w.solid;g.w.solid=(u,v)=>u>=x+3||solid(u,v);
  g.p.energy=100;g.tick(1/60,{attack:true,aim});g.tick(1/60,{aim});
  for(let j=0;j<55;j++)g.tick(1/60,{});
  const d=g.groundDrops()[0];assert(d.thrown&&d.x<x+3&&d.x>x+2&&!g.w.solid(d.x,d.z));
  g.finish(true);assert(!g.own.bag.anchor)
});

test('a guest can use carried and found diagrams in the field, teaching only the reader',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({riflePlan:2}));
  const {advance,flush}=connect(a,b);
  const use=k=>{v.bagOp({action:'useDiagram',k,id:items(v,k)[0].id});flush()};
  use('riflePlan');use('riflePlan');
  assert.equal(v.own.bag.riflePlan,1);assert.equal(h.coop.bag.riflePlan,1);
  const o=h.w.objects.find(o=>o.kind==='container');
  o.loot={anchorPlan:1,tridentPlan:1};Object.assign(h.p,{x:o.x,z:o.z+1,y:h.w.floor(o.x,o.z+1)});
  h.interact();
  transfer(h,h.container.grid.items.find(i=>i.k==='tridentPlan'),'consume');
  assert(a.ctx.World.visibleSkill(h.own,'trident'));
  guestTake(h,v,flush,'anchorPlan');advance();
  assert(!h.run.loot.anchorPlan&&!items(h,'anchorPlan').length);
  assert(!b.ctx.World.visibleSkill(v.own,'anchor'));use('anchorPlan');
  for(const g of [h,v])assert(!g.run.loot.anchorPlan&&!items(g,'anchorPlan').length);
  assert(!a.ctx.World.visibleSkill(h.own,'anchor'));
  assert(b.ctx.World.visibleSkill(v.own,'anchor'));
  h.finish(false);flush();
  const saved=b.ctx.Game.create().own;
  assert(!saved.bag.riflePlan&&!saved.bag.anchorPlan);
  assert.equal(saved.log[0].loot.riflePlan,1);
  assert.deepEqual(Array.from(saved.learned),['rifle','anchor']);
  assert.deepEqual(Array.from(a.ctx.Game.create().own.learned),['trident'])
});

test('a found anchor leaves only the thrower’s pack and retains its wear on recovery',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  const {flush}=connect(a,b);
  const o=h.w.objects.find(o=>o.kind==='container');
  // Expedition containers can already have a grade rolled at departure.
  o.grades=[4];
  o.loot={anchor:1};Object.assign(h.p,{x:o.x,z:o.z+1,y:h.w.floor(o.x,o.z+1)});
  h.interact();guestTake(h,v,flush,'anchor');
  const [x,z]=map.spawn;
  Object.assign(h.peer,{x,z,y:h.w.heightAt(x,z)});Object.assign(h.p,{x,z:z-1,y:h.w.heightAt(x,z-1)});
  const id=items({pack:()=>h.coop.cargo},'anchor')[0].id;
  v.bagOp({action:'equip',k:'anchor',id});flush();
  assert.equal(h.coop.weapon,'anchor');
  h.remote={attack:true,aim:{x:x+8,z}};h.tick(1/60,{});
  h.remote.attack=false;h.tick(1/60,{});flush();
  assert(!h.run.loot.anchor&&!v.run.loot.anchor);
  for(let j=0;j<50;j++)h.tick(1/60,{});
  const d=h.groundDrops()[0];assert(d.thrown&&!d.personal.anchor);
  Object.assign(h.peer,{x:d.x,z:d.z,y:d.y});h.interact(null,true);flush();
  assert.equal(v.own.weapon,'anchor');assert(!h.run.loot.anchor);assert.equal(v.run.loot.anchor,1);
  assert(!items(h,'anchor').length);assert.equal(items(v,'anchor')[0].durability,599);
  assert.equal(h.coop.loot.anchor,1);assert(!h.groundDrops().length)
});

test('guest draws, cancels and releases on the host without double-charging arrows or wear',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({bow:1,stoneArrow:3}));
  const bow=items(v,'bow')[0],before=bow.durability;
  equip(v,bow);
  const {host,guest,flush}=link(a,b);
  h.start(map);flush();
  const step=input=>{
    guest(1/60,input);flush();h.tick(1/60,{});host(1/60,{});flush()
  };
  for(let i=0;i<65;i++)step({attack:true,tap:i===0});
  assert.equal(v.run.c.hands[1].charge.level,1);
  assert.equal(h.run.c.shots.length,0);
  step({cancelAttack:true});
  for(let i=0;i<8;i++)step({});
  assert(!h.run.c.hands[1].charge);assert.equal(v.own.bag.stoneArrow,3);
  for(let i=0;i<65;i++)step({attack:true,tap:i===0,aim:{x:h.peer.x,z:h.peer.z-4}});
  for(let i=0;i<8;i++)step({});
  assert.equal(h.run.c.shots.length,1);
  assert.equal(h.run.c.shots[0].slot,1);assert.equal(h.run.c.shots[0].dz,-1);
  assert.equal(h.run.c.shots[0].speed,a.ctx.World.armory.bow.speed*1.6);
  assert.equal(v.own.bag.stoneArrow,2);
  assert.equal(items(v,'bow')[0].durability,before-1)
});

test('the guest hears the same spell once even across multiple host frames',()=>{
  for(const [spell,sound] of [['lightning','zap'],['mend','heal'],['pulse','cast']]){
    const a=fresh(),b=fresh(),v=b.g;
    assert(v.award({magicBook:1}));v.own.learned=['book','magicBook'];
    if(spell!=='pulse'){
      const k=spell+'Scroll';
      assert(v.award({[k]:1}));
      assert(v.bagOp({action:'useDiagram',id:items(v,k)[0].id}))
    }
    equip(v,items(v,'magicBook')[0]);
    const {advance,flush}=connect(a,b);
    a.g.peer.hp=50;
    v.bagOp({action:'spell',k:spell,tool:'magicBook'});flush();
    const host=[],guest=[];
    a.ctx.Sound.play=k=>host.push(k);b.ctx.Sound.play=k=>guest.push(k);
    advance(v);
    assert.deepEqual(host,[sound]);assert.deepEqual(guest,host)
  }
});

test('a lethal hit in co-op does not slow the other player or the host',()=>{
  const a=fresh(),b=fresh(),h=a.g;
  equip(h,items(h,'sword')[0]);connect(a,b);
  const e=a.ctx.Combat.spawn(h.run.c,h.p.x,h.p.z-1.2);e.hp=1;e.frozen=1;
  for(let i=0;i<17&&e.hp;i++)h.tick(1/60,{attack:true});
  assert.equal(e.hp,0);assert(h.run.c.hands[0].impact.dead);
  const before=h.run.c.clock;h.tick(1/60,{});
  assert(Math.abs(h.run.c.clock-before-1/60)<1e-8)
});

test('a guest throws from the selected knife stack even on failed extraction',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({knife:21}));
  const active=items(v,'knife')[0];
  equip(v,active);
  const {advance,flush}=connect(a,b);
  advance(v);
  const stacks=g=>items(g,'knife').map(i=>i.n);
  assert.deepEqual(stacks(v),[19,1]);
  h.finish(false,'test');flush();
  assert.deepEqual(stacks(b.ctx.Game.create()),[]);
  assert.equal(v.own.log[0].loot.knife,20)
});

test('guest wear and breakage follow the selected weapon through host snapshots and a failed run',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({gun:2}));
  const [backup,active]=items(v);backup.durability=9;active.durability=2;equip(v,active);
  const {advance,flush}=connect(a,b);
  advance(v);assert.deepEqual(condition(v),[1,9]);assert.equal(v.own.weaponId,active.id);
  advance(v);assert.deepEqual(condition(v),[9]);assert.equal(v.own.weaponId,backup.id);
  h.finish(false,'test');flush();
  assert.deepEqual(condition(b.ctx.Game.create()),[]);assert.equal(v.own.log[0].loot.gun,1);assert.equal(items(h).length,0)
});

test('one looted gun carries its wear across a chest handoff without touching either personal gun',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g,full=a.ctx.Inventory.spec.gun.maxDurability*4;
  a.ctx.Inventory.lootQuality=()=>4;
  assert(h.award({gun:1}));assert(v.award({gun:1}));
  items(h)[0].durability=7;items(v)[0].durability=12;
  const {advance,flush}=connect(a,b);
  chest(h);transfer(h,h.container.grid.items[0],'take');advance();
  equip(h,items(h).find(i=>i.durability===full));
  advance(h);assert.deepEqual(condition(h),[7,full-1]);assert.deepEqual(condition(v),[12]);
  const put=items(h).find(i=>i.durability===full-1);
  transfer(h,put,'put');advance();
  assert.deepEqual(condition(h),[7]);assert.deepEqual(condition(v),[12]);
  guestTake(h,v,flush,'gun');
  const found=items(v).find(i=>i.shared);
  assert.equal(found.durability,full-1);assert.equal(found.quality,4);
  v.bagOp({action:'equip',k:'gun',id:found.id});flush();
  advance(v);assert.deepEqual(condition(h),[7]);assert.deepEqual(condition(v),[12,full-2]);
  assert(!h.run.loot.gun);assert.equal(h.coop.loot.gun,1);
  h.finish(true,'test');flush();
  assert.deepEqual(condition(a.ctx.Game.create()),[7]);
  assert.deepEqual(condition(b.ctx.Game.create()),[12,full-2])
});

test('a guest swapping to an empty pack keeps a looted weapon through extraction on that island only',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  wh.unload(v);assert(v.award({trailPack:1}));
  const {flush,advance}=connect(a,b);
  chest(h);guestTake(h,v,flush,'gun');advance();
  const gun=items(v)[0];
  v.bagOp({action:'wear',slot:'back',id:items(v,'trailPack')[0].id});flush();
  assert.equal(v.pack().type,'trail');
  assert.equal(items(v)[0].id,gun.id);assert.equal(items(v)[0].durability,gun.durability);
  assert.equal(items(v)[0].shared,gun.shared);assert(gun.shared);
  assert.equal(items(h).length,0);assert.equal(h.pack().type,'canvas');assert(!h.groundDrops().length);
  assert.equal(items(v,'canvasPack').length,1);
  h.finish(true,'test');flush();
  assert.deepEqual(condition(b.ctx.Game.create()),[gun.durability]);
  assert.deepEqual(condition(a.ctx.Game.create()),[])
});

test('a guest wearing the host’s dropped bag receives its supplies and finds in separate counts',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  Object.assign(v.own,{pack:b.ctx.Inventory.empty('none'),bag:{},weapon:'unarmed',weaponId:null});
  const {flush,advance}=connect(a,b);
  chest(h);transfer(h,h.container.grid.items[0],'take');h.closeSearch();
  items(h)[0].durability=21;
  assert(h.bagOp({action:'wear',slot:'back'}));
  const [pile]=h.groundDrops();
  assert.equal(pile.personal.wood,14);assert(!pile.personal.gun);
  assert(!h.own.bag.wood&&!h.run.loot.gun&&!h.coop.loot.gun);
  Object.assign(h.peer,{x:pile.x,z:pile.z,y:pile.y});h.interact(null,true);flush();
  const {key,rev}=v.container;
  v.takeLoot({action:'wearPack',key,rev});flush();advance();
  assert(!v.container&&!h.groundDrops().length);
  assert.equal(v.pack().type,'canvas');assert.equal(h.pack().type,'none');
  assert.equal(v.own.bag.wood,14);assert(!v.run.loot.wood&&!v.own.bag.gun);
  assert.equal(v.run.loot.gun,1);assert.equal(h.coop.loot.gun,1);
  assert.deepEqual(condition(v),[21]);assert.deepEqual(condition(h),[]);
  h.finish(true,'test');flush();
  assert.deepEqual(condition(a.ctx.Game.create()),[]);
  assert.deepEqual(condition(b.ctx.Game.create()),[21])
});

test('nearby panels reject a stale competing pickup and both close on the last use',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  const {flush}=connect(a,b);
  Object.assign(h.peer,{x:h.p.x,z:h.p.z,y:h.p.y,hp:10});
  for(const k of ['wood','med']){
    const i=items(h,k)[0];
    if(k==='med')i.durability=45;
    assert(h.bagOp({action:'leave',k,id:i.id,n:1}))
  }
  h.useNearby();v.useNearby();flush();
  assert(h.container.nearby&&v.container.nearby);
  const op=(g,k,action)=>({...g.container.grid.items.find(i=>i.k===k),action,quick:true,key:g.container.key,rev:g.container.rev});
  const stale=op(v,'wood','take'),before=v.own.bag.wood;
  assert(h.takeLoot(op(h,'wood','take')));
  v.takeLoot(stale);flush();
  assert.equal(h.own.bag.wood,14);assert.equal(v.own.bag.wood,before);
  assert.equal(v.container.grid.items.length,1);assert(!v.container.goods.wood);
  const use=op(v,'med','consume');
  v.takeLoot(use);v.takeLoot(use);flush();
  assert.equal(h.peer.hp,10);
  for(let i=0;i<60;i++)h.tick(.05,{});
  flush();
  assert.equal(h.peer.hp,55);assert.equal(h.own.bag.med,2);assert.equal(v.own.bag.med,3);
  assert(!h.container&&!v.container);assert.equal(h.groundDrops().length,0)
});

test('a guest can stack and transfer both ways in one request, even with both players viewing the chest',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  const {flush}=connect(a,b);
  const o=h.w.objects.find(a=>a.kind==='container');
  o.loot={wood:10,iron:2,gun:1};
  for(const p of [h.p,h.peer])Object.assign(p,{x:o.x,z:o.z+1,y:h.w.floor(o.x,o.z+1)});
  h.interact();h.interact(null,true);flush();
  const hostPack=JSON.stringify(h.pack());
  const bulk=(put,stack)=>{
    const {key,rev,grid}=v.container;
    const op={key,rev,action:'bulk',put,stack,ids:grid.items.map(i=>i.id)};
    v.takeLoot(op);assert.equal(b.wire.length,1);flush();
    assert.equal(h.container.rev,rev+1);assert.equal(v.container.rev,rev+1);
    assert.deepEqual({...v.container.goods},{...h.container.goods});
    assert.equal(JSON.stringify(h.pack()),hostPack);
    assert.deepEqual({...h.run.loot},{});
    assert.deepEqual({...h.coop.loot},{...v.run.loot});
    for(const {g,ctx} of [a,b]){
      const counts={...g.own.bag};ctx.World.add(counts,g.run.loot);
      assert(ctx.Inventory.valid(g.pack(),counts));
      assert(ctx.Inventory.valid(g.own.pack,g.own.bag))
    }
    return op
  };
  const stale=bulk(false,true);
  assert.deepEqual({...h.container.goods},{wood:4,gun:1});
  assert.deepEqual({...v.run.loot},{wood:6,iron:2});
  v.takeLoot(stale);flush();assert.equal(v.container.rev,1);
  bulk(true,true);assert.equal(h.container.goods.wood,20);
  assert.equal(v.own.bag.wood,4);assert.equal(h.own.bag.wood,14);
  bulk(false,false);assert.equal(v.own.bag.wood,14);
  assert(items(v)[0].shared);assert.equal(items(h).length,0);
  bulk(true,false);assert.equal(items(h).length,0);assert.deepEqual({...v.run.loot},{});
  bulk(false,false);assert.deepEqual({...v.run.loot},{wood:10,iron:2,gun:1});
  assert.equal(items(h).length,0);assert.equal(items(v).length,1)
});

test('two players can each fire and break their own last-use gun from the same chest',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  const {advance,flush}=connect(a,b);
  chest(h,2);transfer(h,h.container.grid.items[0],'take');
  guestTake(h,v,flush,'gun');h.closeSearch();
  const [x,z]=map.spawn;
  Object.assign(h.p,{x,z,y:h.w.heightAt(x,z)});
  Object.assign(h.peer,{x:x+1,z,y:h.w.heightAt(x+1,z)});
  for(const p of [h.pack(),h.coop.cargo])p.items.find(i=>i.k==='gun').durability=1;
  advance();equip(h,items(h)[0]);
  v.bagOp({action:'equip',k:'gun',id:items(v)[0].id});flush();
  const ammo=h.own.bag.ammo+h.coop.bag.ammo;
  h.remote={tap:true};h.tick(1/60,{tap:true});
  assert.deepEqual(Array.from(h.run.c.shots.filter(s=>s.kind==='shot'),s=>s.slot).sort(),[0,1]);
  assert.equal(h.own.bag.ammo+h.coop.bag.ammo,ammo-2);
  advance();
  for(const g of [h,v]){
    assert.equal(items(g).length,0);
    assert.equal(g.own.weapon,'sword');
    assert(!g.run.loot.gun)
  }
});

test('a guest securing loot before a wipe preserves its grade and condition on the guest island only',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({balloon:1}));
  a.ctx.Inventory.lootQuality=()=>4;
  const {advance,flush}=connect(a,b);
  chest(h);
  guestTake(h,v,flush,'gun');h.closeSearch();advance();
  const gun=items(v)[0],balloon=items(v,'balloon')[0];
  assert.equal(gun.quality,4);
  v.bagOp({action:'field',k:'balloon',id:balloon.id,target:gun.id,good:'gun',n:1});flush();
  for(const g of [h,v]){assert(!g.run.loot.gun);assert.equal(items(g).length,0)}
  assert(!h.run.recovered?.length);assert.equal(h.coop.recovered.length,1);
  assert.equal(v.run.recovered.length,1);
  assert(!v.own.bag.balloon);
  h.finish(false,'test');flush();
  for(const g of [h,v]){assert(!g.run);assert(!g.own.bag.gun)}
  assert(!a.ctx.Game.create().own.drops.some(o=>o.loot.gun));
  const d=b.ctx.Game.create().own.drops.find(o=>o.loot.gun);
  assert(d.delivery);assert.equal(d.quality,4);assert.equal(d.durability,480)
});
