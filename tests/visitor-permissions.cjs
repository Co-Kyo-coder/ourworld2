'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

const item=(g,k)=>g.pack().items.find(i=>i.k===k);
const drop=(g,k,n=1)=>g.bagOp({action:'leave',k,id:item(g,k).id,n});
const request=({key,rev,grid},k,n)=>({action:'take',key,rev,id:grid.items.find(i=>i.k===k).id,k,n,quick:true});
const room=(role,away=false)=>({online:true,requests:[],visits:[],
  room:role?{role,peer:{name:'partner'},away,remaining:away?180000:0}:null});

function visit(a=tab(),b=tab()){
  const {host,guest,flush}=link(a,b),h=a.g,v=b.g;
  // Place both players in reach of the same piles before the first frame.
  Object.assign(h.peer,{x:h.p.x,y:h.p.y,z:h.p.z});
  function sync(){
    flush();host(.07,{});flush();guest(.07,{});flush()
  }
  function allow(action,value=true){
    h.setVisitorPermission(action,value);sync();
    for(const player of [h,v])assert.equal(player.visitorPermissions[action],value)
  }
  function check(){
    assert(a.ctx.Inventory.valid(h.pack(),h.own.bag));
    assert(a.ctx.Inventory.valid(h.coop.pack,h.coop.bag));
    assert(b.ctx.Inventory.valid(v.pack(),v.own.bag));
    assert.deepEqual(structuredClone(h.coop.pack),structuredClone(v.pack()))
  }
  sync();
  return {a,b,h,v,sync,flush,allow,check}
}

test('home permissions belong to the host and last for one visit, including a reconnect',()=>{
  const {a,b,h,v,sync,allow}=visit();
  const permissions=(drop,pickup)=>{
    for(const g of [h,v])assert.deepEqual({...g.visitorPermissions},{drop,pickup})
  };
  permissions(false,false);
  v.setVisitorPermission('drop',true);sync();permissions(false,false);
  drop(v,'wood',3);assert.equal(b.wire.length,0);
  // Bypass the local button guard. Only the host can grant the action.
  v.visitorPermissions={...v.visitorPermissions,drop:true};
  drop(v,'wood',3);assert(b.wire.length);sync();
  assert.equal(h.groundDrops().length,0);assert.equal(v.own.bag.wood,14);
  allow('drop');permissions(true,false);
  drop(v,'wood',3);sync();
  assert.equal(h.groundDrops()[0].loot.wood,3);assert.equal(v.own.bag.wood,11);
  v.useNearby();sync();
  assert.equal(h.groundDrops().length,1);assert.equal(v.own.bag.wood,11);
  allow('pickup');allow('drop',false);permissions(false,true);
  a.net.state(room('host',true));b.net.state(room('guest',true));
  a.net.state(room('host'));b.net.state(room('guest'));sync();
  permissions(false,true);
  a.net.state(room(null));b.net.state(room(null));
  link(a,b);sync();permissions(false,false)
});

test('the guest trades a damaged weapon without changing the host inventory or copying island drops into their save',()=>{
  const b=tab();
  assert(b.g.award({gun:1},{},false,3));
  const gun=item(b.g,'gun');gun.durability=13;
  assert(b.g.bagOp({action:'equip',k:'gun',id:gun.id}));
  const {a,h,v,sync,allow,check}=visit(tab(),b);
  allow('drop');
  // The drop point must be calculated from the visitor, not the island owner.
  h.p.x=-3;
  drop(v,'gun');sync();check();
  const [pile]=h.groundDrops();
  assert(Math.hypot(pile.x-h.peer.x,pile.z-h.peer.z)<1.12);
  assert.deepEqual([pile.quality,pile.durability,pile.loot.gun],[3,13,1]);
  assert.equal(v.own.weapon,'unarmed');assert(!item(v,'gun'));assert(!item(h,'gun'));
  assert.equal(v.groundDrops().length,1);assert.equal(v.own.drops.length,0);
  const savedHost=a.ctx.Game.create(),savedVisitor=b.ctx.Game.create();
  assert.equal(savedHost.groundDrops()[0].durability,13);
  assert(!item(savedVisitor,'gun'));assert.equal(savedVisitor.groundDrops().length,0);
  Object.assign(h.p,{x:pile.x,z:pile.z});
  h.useNearby();sync();check();
  assert.deepEqual([item(h,'gun').quality,item(h,'gun').durability],[3,13]);
  assert.equal(v.groundDrops().length,0);assert(!item(v,'gun'))
});

test('an old island drop can be picked up once, saved by the visitor and carried into a raid',()=>{
  const before=tab();
  assert(drop(before.g,'stone',3));
  const {a,b,h,v,sync,allow,check}=visit(tab(before.storage));
  allow('pickup');
  v.interact();v.interact();sync();check();
  assert.equal(h.groundDrops().length,0);assert.equal(v.groundDrops().length,0);
  assert.equal(a.ctx.Game.create().own.bag.stone,7);
  assert.equal(a.ctx.Game.create().groundDrops().length,0);
  assert.equal(b.ctx.Game.create().own.bag.stone,13);
  drop(v,'stone',2);sync();check();
  assert.equal(v.own.bag.stone,13);assert.equal(h.groundDrops().length,0);
  h.start(a.ctx.Maps[0]);sync();
  assert.equal(a.ctx.Inventory.totals(h.coop.cargo).stone,13);
  assert.equal(b.ctx.Inventory.totals(v.pack()).stone,13);
  assert(!h.run.loot.stone)
});

test('the host rejects requests made before revocation, out of reach or after another pickup',()=>{
  const {b,h,v,sync,allow,check}=visit();
  allow('drop');drop(v,'wood',2);assert(b.wire.length);
  h.setVisitorPermission('drop',false);sync();check();
  assert.equal(h.groundDrops().length,0);assert.equal(v.own.bag.wood,14);
  assert(drop(h,'wood',2));allow('pickup');
  v.interact();assert(b.wire.length);
  h.peer.x=-4;sync();check();
  assert.equal(h.groundDrops().length,1);assert.equal(v.own.bag.wood,14);
  h.peer.x=v.p.x=0;sync();
  v.interact();assert(b.wire.length);
  h.interact();sync();check();
  assert.equal(h.groundDrops().length,0);
  assert.equal(v.own.bag.wood,14);assert.equal(h.own.bag.wood,14)
});

test('rejoining after a lost reply commits a drop just once and unlocks the next operation',()=>{
  const {a,b,h,v,sync,allow,check}=visit();
  allow('drop');
  drop(v,'stone',2);
  const packets=b.wire.splice(0).map(text=>JSON.parse(text));
  for(const message of packets)a.net.receive(message);
  assert.equal(h.groundDrops().length,1);
  a.wire.length=0; // The host committed the change, but its response was lost.
  a.net.state(room('host',true));b.net.state(room('guest',true));
  a.net.state(room('host'));b.net.state(room('guest'));sync();check();
  assert.equal(v.own.bag.stone,8);assert.equal(b.ctx.Game.create().own.bag.stone,8);
  for(const message of packets)a.net.receive(message);
  sync();check();
  assert.equal(h.groundDrops().length,1);assert.equal(v.own.bag.stone,8);
  drop(v,'stone');sync();check();
  assert.equal(h.groundDrops().length,2);assert.equal(v.own.bag.stone,7)
});

test('changing the island owner’s look cannot cancel an in-flight visitor drop',()=>{
  const {h,v,sync,allow,check}=visit();
  allow('drop');drop(v,'stone',2);
  // The owner's appearance update arrives before the reply to the drop.
  const {0:owner,1:other}=h.own.characters;
  [owner.look,other.look]=[other.look,owner.look];
  h.share();sync();
  assert.equal(v.peerSkin.name,h.mySkin.name);
  assert.equal(v.own.bag.stone,8);assert.equal(h.groundDrops()[0].loot.stone,2);check();
  drop(v,'wood');sync();check();
  assert.equal(v.own.bag.wood,13);assert.equal(h.groundDrops().length,2)
});

test('a request lost before reaching the host does not lock the visitor pack after reconnection',()=>{
  const {a,b,h,v,sync,allow,check}=visit();
  allow('drop');drop(v,'wood',3);assert(b.wire.length);
  b.wire.length=0;
  a.net.state(room('host',true));b.net.state(room('guest',true));
  a.net.state(room('host'));b.net.state(room('guest'));sync();check();
  assert.equal(h.groundDrops().length,0);assert.equal(v.own.bag.wood,14);
  drop(v,'wood',2);sync();check();
  assert.equal(v.own.bag.wood,12);assert.equal(h.groundDrops()[0].loot.wood,2)
});

test('a rejected transfer leaves the source intact and both inventories usable',()=>{
  const b=tab(),I=b.ctx.Inventory;
  for(let n=I.spec.iron.max;n>0;n--)while(b.g.award({iron:n})){}
  const {h,v,sync,allow,check}=visit(tab(),b);
  allow('drop');allow('pickup');
  for(const n of [0,1.5,15]){drop(v,'wood',n);sync()}
  assert.equal(v.own.bag.wood,14);assert.equal(h.groundDrops().length,0);
  const count=v.own.bag.iron;
  assert(!I.quickInsert(v.pack(),'iron',1).pack);
  assert(drop(h,'iron'));sync();v.interact();sync();
  assert.equal(h.groundDrops()[0].loot.iron,1);
  drop(v,'wood',2);sync();check();
  assert.equal(v.own.bag.wood,12);assert.equal(v.own.bag.iron,count);
  assert.equal(h.groundDrops().length,2)
});

test('nearby items use stack revisions and cannot be taken through a revoked panel',()=>{
  const {b,h,v,sync,allow,check}=visit();
  assert(drop(h,'wood',5));assert(drop(h,'stone',2));allow('pickup');
  v.useNearby();sync();assert(v.container?.nearby);
  const partial=request(v.container,'wood',2);
  v.takeLoot(partial);sync();check();
  assert.equal(v.own.bag.wood,16);assert.equal(v.container.goods.wood,3);
  v.takeLoot(partial);sync();assert.equal(v.own.bag.wood,16);
  const op=request(v.container,'stone',1);
  v.takeLoot(op);assert(b.wire.length);
  h.setVisitorPermission('pickup',false);sync();check();
  assert(!v.container);assert.equal(v.own.bag.stone,10);
  assert.equal(h.groundDrops().find(d=>d.loot.stone).loot.stone,2);
  allow('pickup');v.useNearby();sync();
  assert(v.container?.nearby);
  v.takeLoot({key:v.container.key,rev:v.container.rev,action:'bulk',put:false,stack:false});sync();check();
  assert(!v.container);assert.equal(h.groundDrops().length,0);
  assert.equal(v.own.bag.wood,19);assert.equal(v.own.bag.stone,12)
});

test('pickup permits taking contents and collecting an empty ground bag, never deposits or equipment swaps',()=>{
  const {h,v,sync,allow,check}=visit();
  assert(h.award({trailPack:1}));assert(drop(h,'trailPack'));h.interact();
  const put=(g,n)=>({action:'put',key:g.container.key,rev:g.container.rev,k:'wood',id:item(g,'wood').id,n,quick:true});
  assert.equal(h.takeLoot(put(h,3)),3);
  allow('pickup');v.interact();sync();
  assert.equal(v.container.packKey,'trailPack');
  const bag=action=>({action,key:v.container.key,rev:v.container.rev});
  v.takeLoot(put(v,1));sync();v.takeLoot(bag('wearPack'));sync();v.takeLoot(bag('pickupPack'));sync();
  assert.equal(v.pack().type,'canvas');assert.equal(v.own.bag.wood,14);
  assert.equal(h.groundDrops()[0].grid.items[0].n,3);
  v.takeLoot(request(v.container,'wood',3));sync();check();
  assert.equal(v.own.bag.wood,17);assert.equal(h.own.bag.wood,11);
  assert.equal(h.container.grid.items.length,0);assert.equal(v.container.grid.items.length,0);
  v.takeLoot(bag('pickupPack'));sync();check();
  assert.equal(v.own.bag.trailPack,1);assert.equal(v.pack().type,'canvas');
  assert(!h.container&&!v.container);assert.equal(h.groundDrops().length,0)
});
