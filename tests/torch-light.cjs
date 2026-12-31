'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const panel=require('./belt-fixture.cjs');
const {tab,link}=require('./coop-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[],objects:[]};
const free=(g,k='torch')=>g.pack().items.find(i=>i.k===k&&!i.mount);
const mounted=(g,slot)=>g.pack().items.find(i=>i.mount===slot);
function mount(g,k,mount){
  const {id}=free(g,k);
  assert(g.bagOp({action:'mount',id,k,mount}));
  return id
}
function tick(g,n){
  while(n--)g.tick(1/60,{})
}
function dark(n){
  const g=island({vision:true});
  Object.assign(g.own,{objects:[],plots:{},edits:{},minute:0});g.changed(true);
  assert(g.award({torch:n}));return g
}

test('a loose torch lights the world only while drawn and updates its own shortcut',()=>{
  const g=dark(1),{bar,drag}=panel(g),torch=free(g),hud={};
  drag(torch,'3');tick(g,60);
  assert.equal(torch.durability,300);
  assert.equal(g.sight().at(0,1),0);
  bar.slot('3');
  const lit=g.sight();
  assert.equal(lit,g.sight());
  assert.equal(lit.at(0,1),1);
  assert(lit.at(1,1)>lit.at(5,1)&&lit.at(5,1)>0);
  assert.equal(lit.at(7,1),0);
  bar.updateBelt(hud);assert.match(hud.innerHTML,/300\/300/);
  tick(g,35);
  g.select('pick');tick(g,100);
  assert.equal(g.sight().at(0,1),0);
  assert.equal(torch.durability,300);
  bar.slot('3');tick(g,25);
  bar.updateBelt(hud);assert.match(hud.innerHTML,/299\/300/);
  g.p.x=1;
  assert.equal(g.sight().at(1,1),1);
  assert(lit.at(1,1)<1);
  g.own.edits['2,1']=[0,1,2];g.changed(true);
  assert(g.sight().visible({x:2,z:1}));
  assert.equal(g.sight().at(3,1),0);
  g.save();
  const restored=Game.create();
  assert.equal(free(restored).durability,299);
  assert(restored.torchLit())
});

test('the outdoor light map follows an offhand torch, stops on sheathing and clears on breakage',()=>{
  const g=island();
  Object.assign(g.own,{objects:[],plots:{},minute:0});g.changed(true);
  assert(g.award({torch:1,gun:1}));
  const main=mount(g,'sword','main');
  free(g).durability=2;
  mount(g,'torch','off');
  const lights=()=>{
    const list=[];g.sight().outdoorLights((...a)=>list.push(a));return list
  };
  assert.equal(g.sight().light(g.p),1);
  assert.equal(lights().length,1);
  g.p.x=1;assert.equal(lights()[0][0],1);
  mount(g,'gun','sling');tick(g,90);
  assert.deepEqual(lights(),[]);
  assert(g.sight().light(g.p)<1);
  assert.equal(mounted(g,'off').durability,2);
  g.bagOp({action:'group',group:'waist'});tick(g,60);
  assert.equal(mounted(g,'off').durability,1);
  tick(g,60);
  assert.equal(g.own.weaponId,main);assert(!g.own.offhand);
  assert.equal(g.own.bag.torch,0);
  assert.deepEqual(lights(),[]);
  assert(Inventory.valid(g.pack(),g.own.bag))
});

test('a teammate can light the way, but closed doors and using both hands block the light',()=>{
  const g=dark(1);
  g.own.objects.push({kind:'woodDoor',x:2,z:1,y:0,built:true,open:false});
  g.changed(true);
  g.peer=g.actor(0,1);g.coop={weapon:'sword',offhand:'torch'};
  g.p.x=3;
  assert.equal(g.sight().light(g.p),0);
  g.w.objects.find(o=>o.kind==='woodDoor').open=true;
  assert(g.sight().light(g.p)>0);
  g.peer.x=3;
  assert.equal(g.sight().light(g.p),1);
  g.peer.itemUse={k:'med'};assert.equal(g.sight().light(g.p),0);
  delete g.peer.itemUse;
  g.peer.hp=0;assert.equal(g.sight().light(g.p),0)
});

test('two torches use separate copies, replace a spent mount once and preserve wear after extraction',()=>{
  const g=dark(3),{bar,drag}=panel(g);
  free(g).durability=1;
  mount(g,'torch','main');mount(g,'torch','off');
  const spare=free(g);
  drag(spare,'3');assert.equal(g.own.raidCopies.torch,spare.id);
  g.start(map);
  tick(g,60);
  assert.equal(g.own.weaponId,spare.id);
  assert.equal(g.own.raidBelt[2],null);
  assert.equal(mounted(g,'main').durability,300);
  assert.equal(mounted(g,'off').durability,299);
  tick(g,60);
  assert.equal(g.own.bag.torch,2);
  assert(Inventory.valid(g.pack(),g.own.bag));
  assert(Inventory.valid(g.own.pack,g.own.bag));
  g.finish(true,'test');
  const h=Game.create();
  assert.equal(mounted(h,'main').durability,299);
  assert.equal(mounted(h,'off').durability,298)
});

test('a found torch can light a raid and burn out without using the stowed personal one',()=>{
  const g=dark(1);
  const id=mount(g,'torch','sling');
  g.start(map);
  const {x,z,y}=g.p;
  g.run.drops.push({x,z,y,manual:true,loot:{torch:1},durability:1});
  g.interact();
  mount(g,'torch','off');
  assert(mounted(g,'off').shared);
  assert.equal(g.run.loot.torch,1);
  tick(g,60);
  assert(!g.run.loot.torch&&!mounted(g,'off'));
  assert(!g.torchLit());
  assert.equal(mounted(g,'sling').id,id);
  assert.equal(mounted(g,'sling').durability,300);
  assert.equal(g.own.bag.torch,1)
});

test('both players see a visiting torch, then only the host spends raid durability and resolves the burn',()=>{
  const a=tab(undefined,{maps:[map]}),b=tab(undefined,{maps:[map]}),h=a.g,v=b.g;
  for(const g of [h,v]){
    g.own.minute=0;
    assert(g.award({torch:1}));
    mount(g,'sword','main');mount(g,'torch','off')
  }
  const {guest,host,flush}=link(a,b);
  function frames(n,attack=false){
    while(n--){
      const input=attack?{altTap:true,aim:{x:h.peer.x+1,z:h.peer.z}}:{};
      attack=false;
      guest(1/60,input);v.tick(1/60,input);flush();
      h.tick(1/60,{});host(1/60,{});flush()
    }
  }
  frames(65);
  assert(h.torchLit(true)&&v.torchLit(true));
  assert.equal(mounted(v,'off').durability,299);
  assert.equal(h.coop.pack.items.find(i=>i.k==='torch').durability,299);
  for(const left of [300,1,0])a.net.receive({type:'wear',k:'torch',id:v.own.offhandId,left});
  assert.equal(h.coop.pack.items.find(i=>i.k==='torch').durability,299);
  h.select('pick');frames(8);assert(!v.torchLit(true));
  h.start(map);flush();frames(6);
  assert(h.torchLit(true)&&v.torchLit(true));
  const e=Object.assign(a.ctx.Combat.spawn(h.run.c,h.peer.x+1,h.peer.z,'guard'),{frozen:10});
  frames(92,true);
  assert.equal(e.burn.slot,1);
  assert.equal(e.maxHp-e.hp,22);
  assert.equal(v.run.c.enemies[0].burn.slot,1);
  assert.equal(v.run.c.enemies[0].hp,e.hp);
  assert.equal(mounted(v,'off').durability,297);
  assert.equal(h.coop.cargo.items.find(i=>i.k==='torch').durability,297);
  h.finish(true,'test');flush();
  assert.equal(mounted(b.ctx.Game.create(),'off').durability,297)
});
