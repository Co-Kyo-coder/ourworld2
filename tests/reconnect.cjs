'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const maps=[{...require('../maps/01-snowpost.json'),enemies:[]},require('../maps/02-tideport.json')];
function client(storage=new Map()){
  const a=tab(storage,{maps});
  a.g=a.ctx.Game.create(undefined,{resume:true,rescueRandom:()=>0});
  a.net.act=()=>{};
  return a
}
const state=(role,away=false,generation=0)=>({online:true,requests:[],visits:[],
  room:role?{role,peer:{name:'Test'},generation,away,remaining:away?180000:0}:null});
const offline={...state(null),online:false};
function loot(g){
  const o=g.w.objects.find(o=>o.kind==='container');
  o.loot={gun:1};
  Object.assign(g.p,{x:o.x,z:o.z+1,y:g.w.floor(o.x,o.z+1)});
  g.interact();
  const {grid,key,rev}=g.container;
  assert(g.takeLoot({action:'equip',k:'gun',id:grid.items[0].id,n:1,key,rev,quick:true}));
  return o
}
test('reloading midway down a companionway retains the exact tread and continues to the engine room',()=>{
  const {g,storage}=client();
  g.start(maps[1]);g.run.c.enemies=[];
  Object.assign(g.p,{x:141.4,z:65.25,y:0});
  for(let i=0;i<36;i++)g.tick(1/60,{x:-1});
  assert(g.p.y<0&&g.p.y>-3);
  g.save();
  const h=client(storage).g;
  assert.deepEqual([h.p.x,h.p.y,h.p.z],[g.p.x,g.p.y,g.p.z]);
  for(let i=0;i<308;i++)h.tick(1/60,{x:-1});
  assert.equal(h.p.y,-6);
  assert.equal(h.w.houseAt(h.p.x,h.p.z).style,'liner')
});
test('vehicle cargo survives a partial take, reload and empty reopen without refilling',()=>{
  const {g,storage}=client();
  g.start(maps[1]);
  const {x,z,loot}=g.w.vehicles[0].storage;
  Object.assign(g.p,{x:x+.49,z,y:0});g.interact();
  const op=g=>({...g.container.grid.items[0],key:g.container.key,rev:g.container.rev,quick:true});
  const first=op(g);
  g.p.x+=4;assert(!g.takeLoot(first));g.p.x-=4;
  assert(g.takeLoot(first));g.save();
  const h=client(storage).g;
  assert.equal(h.find(),h.w.vehicles[0].storage);h.interact();
  assert.deepEqual({...h.container.goods},{herb:loot.herb});
  assert(h.takeLoot(op(h)));h.closeSearch();h.interact();
  assert.equal(h.container.grid.items.length,0);
  assert.deepEqual({...h.run.loot},{...loot});
  h.finish(true);h.start(maps[1]);Object.assign(h.p,{x:x+.49,z,y:0});
  h.interact();assert.deepEqual({...h.container.goods},{...loot})
});
test('legacy port checkpoints keep a rescued islander and do not duplicate old NPC loot',()=>{
  const {g,ctx,storage}=client();
  g.own.queue=[0];g.start(maps[1]);
  const rescue=g.w.objects.at(-1);
  assert.equal(rescue.kind,'friend');rescue.taken=true;
  const npc=g.w.objects.find(o=>o.kind==='npc');
  npc.grid=ctx.Inventory.insert(ctx.Inventory.empty('box'),{herb:1}).pack;
  g.save();
  const save=JSON.parse(storage.get(ctx.Game.SAVE)),floor=save.expedition.floors[0];
  const start=g.w.objects.indexOf(g.w.vehicles[0].storage);
  floor.layout=8;
  floor.changes=floor.changes.filter(([i])=>i<start||i===g.w.objects.length-1);
  floor.changes.at(-1)[0]=start;
  storage.set(ctx.Game.SAVE,JSON.stringify(save));
  const h=client(storage).g;
  assert(h.w.objects.at(-1).taken&&!h.w.vehicles[0].storage.taken);
  Object.assign(h.p,{x:npc.x,z:npc.z+1,y:0});h.interact();h.endTalk(true);
  assert.equal(h.run.drops.length,1);assert.deepEqual({...h.run.drops[0].loot},{herb:1})
});
test('death clears pockets, worn armour, equipped bag and finds exactly once',()=>{
  const {g,ctx,storage}=client(),s=g.own;
  s.coins=101;s.learned.push('furnace');
  const store=ctx.Inventory.insert(ctx.Inventory.storeGrid(),{iron:10}).pack;
  s.objects.push({kind:'warehouse',x:-7,z:0,y:0,built:true,grid:store});
  assert(g.award({helmet:1,armor:1}));
  for(const [slot,k] of Object.entries(ctx.Inventory.gearSlots)){
    assert(g.bagOp({action:'wear',slot,id:g.pack().items.find(i=>i.k===k).id}))
  }
  g.start(maps[0]);loot(g);
  g.p.hp=0;g.tick(.02,{});g.finish(false);
  const h=client(storage).g;
  assert.equal(h.own.log.length,1);
  const lost=h.own.log[0].loot;
  for(const k of ['gun','sword','helmet','armor','canvasPack'])assert.equal(lost[k],1,k);
  assert.equal(h.pack().type,'none');assert.equal(h.own.weapon,'unarmed');
  assert.equal(Object.keys(h.own.bag).length,0);
  assert.equal(h.own.coins,101);assert(ctx.World.knows(h.own,'furnace'));
  assert.equal(ctx.World.stored(h.own,'iron'),10);
  assert(!h.run);h.start(maps[0]);assert(h.run);assert(!h.pack().items.length)
});
test('reloading a raid restores both floors, loot and equipped weapon, with no second claim',()=>{
  const {g,ctx,storage}=client();
  ctx.Inventory.rollQuality=()=>4;
  g.start(maps[0]);const crate=loot(g);
  const id=g.own.weaponId;
  g.w.objects.find(o=>o.kind==='door').open=true;
  g.changeFloor(true);g.run.signals=1;g.p.hp=57;g.run.seconds=46;
  ctx.Combat.frostEye(g.run.c).hp=133;
  g.save();
  const h=client(storage).g;
  assert(h.run?.below);assert.equal(h.p.hp,57);assert.equal(h.run.signals,1);
  assert.equal(h.run.seconds,46);assert.equal(ctx.Combat.frostEye(h.run.c).hp,133);
  assert.equal(h.own.weaponId,id);assert.equal(h.own.weapon,'gun');
  h.changeFloor(false);
  assert(h.w.objects.find(o=>o.kind==='door').open);
  const box=h.w.objects.find(o=>o.x===crate.x&&o.z===crate.z);
  assert.equal(box.grid.items.length,0);
  h.finish(true,'安全撤离');
  const saved=client(storage).g;
  assert(!saved.run);assert.equal(saved.own.bag.gun,1);
  assert.equal(saved.pack().items.find(i=>i.k==='gun').quality,4);
  assert.equal(saved.own.raids,1)
});
test('a checkpoint past the 180 second window forfeits carried items only once',()=>{
  const {g,storage,ctx}=client();g.start(maps[0]);
  const data=JSON.parse(storage.get(ctx.Game.SAVE));
  assert.equal(ctx.Game.reconnectMs,180000);
  data.expedition.until=Date.now()-1;storage.set(ctx.Game.SAVE,JSON.stringify(data));
  const h=client(storage).g;
  assert(h.expiredRaid);assert(!h.run);assert.equal(h.own.pack.type,'none');
  assert.equal(client(storage).g.own.log.length,1)
});
for(const disconnected of ['host','guest'])test(disconnected+' reconnects to the original run after a transient network loss',()=>{
  const a=client(),b=client(),{flush,host,guest}=link(a,b);
  const h=a.g,v=b.g;
  h.start(maps[0]);flush();loot(h);host(.1,{});flush();
  h.peer.hp=53;h.p.hp=42;
  const before=h.run.seconds;
  a.net.state(disconnected==='host'?offline:state('host',true));
  b.net.state(disconnected==='guest'?offline:state('guest',true));
  assert(h.reconnect&&v.reconnect);
  host(.1,{});guest(.1,{});h.tick(1,{attack:true});assert.equal(h.run.seconds,before);
  a.net.state(state('host',false,1));b.net.state(state('guest',false,1));flush();
  host(.1,{});flush();guest(.1,{});flush();
  assert(!h.reconnect&&!v.reconnect);assert.equal(v.p.hp,53);assert.equal(h.p.hp,42);
  assert.equal(v.run.loot.gun,1);assert.equal(h.run.loot.gun,1);
  h.finish(true,'安全撤离');flush();
  for(const g of [h,v]){assert.equal(g.own.bag.gun,1);assert.equal(g.own.returned,1)}
});
for(const role of ['host','guest'])test(role+' reload during a co-op raid keeps the old cargo and floor',()=>{
  let a=client(),b=client();
  const first=link(a,b);
  a.g.start(maps[0]);first.flush();loot(a.g);
  a.g.changeFloor(true);
  a.g.p.hp=62;a.g.peer.hp=42;
  first.host(.1,{});first.flush();first.guest(.1,{});first.flush();
  const lost=role==='host'?a:b,other=role==='host'?b:a;
  lost.net.state(offline);other.net.state(state(role==='host'?'guest':'host',true));
  if(role==='host')a=client(a.storage);
  else b=client(b.storage);
  const {host,guest,flush}=link(a,b);
  host(.1,{});flush();guest(.1,{});flush();
  assert.equal(a.g.p.hp,62);assert.equal(b.g.p.hp,42);
  for(const g of [a.g,b.g]){
    assert(g.run.below);assert.equal(g.run.loot.gun,1);assert.equal(g.own.raids,1);
    assert(!g.reconnect)
  }
  a.g.finish(true,'安全撤离');flush();
  assert.equal(b.g.own.bag.gun,1);assert.equal(a.g.own.bag.gun,1)
});

test('a team wipe blocks a new raid until both empty inventories have synced',()=>{
  const a=client(),b=client(),{flush}=link(a,b);
  const h=a.g;h.start(maps[0]);flush();
  h.p.hp=h.peer.hp=0;h.tick(.02,{});
  h.start(maps[0]);assert(!h.run);
  flush();assert(!b.g.run);
  h.start(maps[0]);flush();
  for(const {g} of [a,b]){
    assert.equal(g.own.log.length,1);
    assert.equal(g.run.pack.type,'none');assert.equal(g.run.pack.items.length,0);
    assert.equal(g.own.weapon,'unarmed')
  }
  assert.equal(h.coop.cargo.items.length,0)
});
test('host timeout fails both players and a late room update cannot rejoin',()=>{
  const a=client(),b=client(),{flush,host}=link(a,b);
  a.g.start(maps[0]);flush();
  const old=state('host');old.room.key='raid-1';a.net.state(old);
  a.net.state(offline);b.net.state(state('guest',true));
  a.g.reconnect.until=Date.now()-1;host(.01,{});
  b.net.state(state(null));a.net.state(old);
  for(const {g} of [a,b]){
    assert(!g.run&&!g.peer);assert.equal(g.pack().type,'none');
    assert.equal(g.own.log.length,1)
  }
});
test('when both lose connection the first one back waits for the other',()=>{
  const a=client(),b=client(),{flush}=link(a,b);
  a.g.start(maps[0]);flush();
  a.net.state(offline);b.net.state(offline);
  const wait=state('host',true,1);wait.room.remaining=54000;
  a.net.state(wait);
  assert(a.g.reconnect.until<=Date.now()+54000);
  assert.equal(a.g.reconnect.local,false);
  a.net.state(state('host',false,2));b.net.state(state('guest',false,2));flush();
  for(const {g} of [a,b])assert(g.run&&g.peer&&!g.reconnect);
  a.g.finish(false,'主动放弃');flush();
  for(const {g} of [a,b]){
    assert(!g.run);assert.equal(g.pack().type,'none');
    assert.equal(g.own.log[0].reason,'主动放弃')
  }
});
test('revival keeps equipment, timed-out guest loses it and the host can continue',()=>{
  const a=client(),b=client(),{flush,guest}=link(a,b);
  const h=a.g,v=b.g;h.start(maps[0]);flush();
  h.peer.hp=0;h.tick(.02,{});assert(h.run);
  h.interact({kind:'revive',target:h.peer});assert.equal(h.peer.hp,45);
  assert(h.coop.cargo.items.length);
  b.net.state(offline);a.net.state(state('host',true));
  v.reconnect.until=Date.now()-1;guest(.01,{});
  a.net.state(state(null));
  assert(!h.peer&&h.run&&!h.reconnect);
  assert(!v.run&&!v.guest&&!v.reconnect);assert.equal(v.pack().type,'none');
  h.finish(true,'安全撤离');assert.equal(h.own.bag.sword,1)
});
