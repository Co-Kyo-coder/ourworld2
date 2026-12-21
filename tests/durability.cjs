'use strict';
// New expeditions, real inventory operations and real host/guest handlers.
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const scripts=['raster','skins','world','inventory','vision','combat','game','coop'].map(name=>{
  const filename=path.join(__dirname,'../src/'+name+'.js');
  return new vm.Script(fs.readFileSync(filename,'utf8'),{filename})
});
function fresh(){
  const data=new Map(),wire=[];
  const Net={start(state,receive){Object.assign(this,{state,receive})},send(m){wire.push(JSON.stringify(m))}};
  const ctx=vm.createContext({
    TextEncoder,Net,Maps:[map],Sound:{play(){},scene(){}},View:{create:()=>({fx(){},invalidate(){}})},
    localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  });
  ctx.window=ctx;
  for(const s of scripts)s.runInContext(ctx);
  return {g:ctx.Game.create(),ctx,Net,wire}
}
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
  g.tool='hammer';g.build='smithy';g.work({x:-2,z:1,y:0});
  assert(g.has('smithy'));
  g.own.blueprints.push('sulfur');
  g.own.learned.push('furnace','powder','ammo','gun','knife');
  assert(g.award({iron:12,wood:6}))
}
function chest(g){
  const o=g.w.objects.find(a=>a.kind==='crate');
  o.loot={gun:1};Object.assign(g.p,{x:o.x,z:o.z,y:g.w.floor(o.x,o.z)});
  g.interact();assert.equal(g.container.goods.gun,1)
}
function transfer(g,i,action){
  const {key,rev}=g.container;
  const target=action==='put'?{x:2*g.container.grid.items.length,y:0,rot:false}:{quick:true};
  assert(g.takeLoot({action,id:i.id,k:i.k,n:1,key,rev,...target}))
}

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
  for(let i=0;i<28;i++)g.tick(1/60,{});
  assert.deepEqual(enemies.map(e=>e.maxHp-e.hp),[24,24]);
  assert.equal(g.weapon,'unarmed');assert.equal(items(g,'sword').length,0);
  assert.equal(g.own.bag.sword,0)
});

test('duplicate recipes remain craftable and only the selected gun wears down',()=>{
  const {g,ctx}=fresh();
  forge(g);
  g.action('craft','gun');g.action('craft','gun');
  const full=ctx.Inventory.spec.gun.maxDurability;
  assert(full>1);assert.deepEqual(condition(g),[full,full]);
  const [first,second]=items(g);
  equip(g,second);g.start(map);fire(g);
  assert.equal(items(g).find(i=>i.id===first.id).durability,full);
  assert.equal(items(g).find(i=>i.id===second.id).durability,full-1);
  g.finish(false,'test');
  const saved=ctx.Game.create();
  assert.deepEqual(condition(saved),[full-1,full]);
  assert.equal(saved.own.weaponId,second.id);
  assert(saved.bagOp({action:'store',id:first.id}));
  assert(saved.bagOp({action:'store',id:second.id}));
  saved.action('craft','gun');assert.deepEqual(condition(saved),[full]);
  assert.equal(saved.own.storage.gun,2)
});

test('storage, taking off a pack and picking up a dropped gun preserve its remaining uses',()=>{
  const {g,ctx}=fresh();
  assert(g.award({gun:2}));
  const [a,b]=items(g);a.durability=17;b.durability=31;
  assert(g.bagOp({action:'store',id:b.id}));
  assert(g.bagOp({action:'change',type:'none'}));
  const reloaded=ctx.Game.create();
  assert.equal(reloaded.own.storage.gun,2);
  assert(reloaded.bagOp({action:'change',type:'canvas'}));
  for(const quick of [true,false])assert(reloaded.bagOp({action:'withdraw',k:'gun',quick}));
  assert.deepEqual(condition(reloaded),[17,31]);
  const i=items(reloaded).find(i=>i.durability===17);
  assert(reloaded.bagOp({action:'leave',k:i.k,id:i.id,n:1}));
  const after=ctx.Game.create();
  assert.deepEqual(condition(after),[31]);
  after.useNearby();assert.deepEqual(condition(after),[17,31])
});

for(const success of [true,false])test('personal and recovered copies stay separate through a chest and '+(success?'extraction':'failure'),()=>{
  const {g,ctx}=fresh(),full=ctx.Inventory.spec.gun.maxDurability;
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
  assert.deepEqual(condition(ctx.Game.create()),success?[11,full-1]:[11])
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

test('one knife recipe yields six throws and no reusable projectile',()=>{
  const {g,ctx}=fresh();forge(g);
  assert(g.bagOp({action:'store',id:items(g,'sword')[0].id}));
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
  fire(g);g.finish(false,'test');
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
  assert(g.bagOp({action:'store',id:target.id,one:true}));
  if(quick){
    assert(g.bagOp({action:'store',id:items(g,'sword')[0].id}));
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
  assert(g.bagOp({action:'store',id:target.id,one:true}));
  equip(g,active);
  assert(g.bagOp({action:'move',id:active.id,n:2,x:target.x,y:target.y,rot:false}));
  assert.equal(g.own.weaponId,active.id);
  assert.deepEqual(items(g,'knife').map(i=>i.n),[20,20,1])
});

function connect(a,b){
  const h=a.g,v=b.g;
  const host=a.ctx.Coop(h),guest=b.ctx.Coop(v);
  function flush(){
    let turns=0;
    while(a.wire.length||b.wire.length){
      assert(++turns<20);
      while(a.wire.length)b.Net.receive(JSON.parse(a.wire.shift()));
      while(b.wire.length)a.Net.receive(JSON.parse(b.wire.shift()))
    }
  }
  for(const [client,role] of [[a,'host'],[b,'guest']])
    client.Net.state({room:{role,peer:{name:'partner'}},requests:[],visits:[]});
  flush();h.start(map);flush();
  function advance(shooter){
    for(let n=0;n<25;n++){
      const input={tap:shooter===v&&n===0};
      v.tick(1/60,input);guest(1/60,input);flush();
      h.tick(1/60,{tap:shooter===h&&n===0});host(1/60,{});flush()
    }
  }
  return {advance,flush}
}

test('a lethal hit in co-op does not slow the other player or the host',()=>{
  const a=fresh(),b=fresh(),h=a.g;
  equip(h,items(h,'sword')[0]);connect(a,b);
  const e=a.ctx.Combat.spawn(h.run.c,h.p.x,h.p.z-1.2);e.hp=1;e.frozen=1;
  for(let i=0;i<12&&e.hp;i++)h.tick(1/60,{attack:true});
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
  assert.deepEqual(stacks(b.ctx.Game.create()),[19,1])
});

test('guest wear and breakage follow the selected weapon through host snapshots and a failed run',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  assert(v.award({gun:2}));
  const [backup,active]=items(v);backup.durability=9;active.durability=2;equip(v,active);
  const {advance,flush}=connect(a,b);
  advance(v);assert.deepEqual(condition(v),[1,9]);assert.equal(v.own.weaponId,active.id);
  advance(v);assert.deepEqual(condition(v),[9]);assert.equal(v.own.weaponId,backup.id);
  h.finish(false,'test');flush();
  assert.deepEqual(condition(b.ctx.Game.create()),[9]);assert.equal(items(h).length,0)
});

test('a shared find wears on both clients without affecting matching personal weapons',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g,full=a.ctx.Inventory.spec.gun.maxDurability;
  assert(h.award({gun:1}));assert(v.award({gun:1}));
  items(h)[0].durability=7;items(v)[0].durability=12;
  const {advance,flush}=connect(a,b);
  chest(h);transfer(h,h.container.grid.items[0],'take');advance();
  equip(h,items(h).find(i=>i.durability===full));
  const shared=items(v).find(i=>i.durability===full);
  v.bagOp({action:'equip',k:'gun',id:shared.id});flush();
  advance(v);assert.deepEqual(condition(h),[7,full-1]);assert.deepEqual(condition(v),[12,full-1]);
  advance(h);assert.deepEqual(condition(h),[7,full-2]);assert.deepEqual(condition(v),[12,full-2]);
  const put=items(h).find(i=>i.durability===full-2);
  transfer(h,put,'put');advance();
  assert.deepEqual(condition(h),[7]);assert.deepEqual(condition(v),[12]);
  transfer(h,h.container.grid.items[0],'take');advance();
  h.finish(true,'test');flush();
  assert.deepEqual(condition(a.ctx.Game.create()),[7,full-2]);
  assert.deepEqual(condition(b.ctx.Game.create()),[12,full-2])
});

test('two simultaneous attacks cannot fire the same final shared round twice',()=>{
  const a=fresh(),b=fresh(),h=a.g,v=b.g;
  const {advance,flush}=connect(a,b);
  chest(h);transfer(h,h.container.grid.items[0],'take');
  h.container=null;
  const [x,z]=map.spawn;
  Object.assign(h.p,{x,z,y:h.w.heightAt(x,z)});
  for(const p of [h.pack(),h.coop.cargo])p.items.find(i=>i.k==='gun').durability=1;
  advance();equip(h,items(h)[0]);
  v.bagOp({action:'equip',k:'gun',id:items(v)[0].id});flush();
  const ammo=h.own.bag.ammo+h.coop.bag.ammo;
  h.remote={tap:true};h.tick(1/60,{tap:true});
  assert.equal(h.run.c.shots.filter(s=>s.kind==='shot').length,1);
  assert.equal(h.own.bag.ammo+h.coop.bag.ammo,ammo-1);
  advance();
  for(const g of [h,v]){
    assert.equal(items(g).length,0);
    assert.equal(g.own.weapon,'sword');
    assert(!g.run.loot.gun)
  }
});
