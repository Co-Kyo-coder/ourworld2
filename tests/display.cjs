'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const map=require('../maps/01-snowpost.json');
global.window=global;
global.View={create:()=>({fx(){},invalidate(){}})};
global.Sound={play(){},scene(){}};
let saved;
Object.defineProperty(global,'localStorage',{configurable:true,value:{
  getItem:()=>saved,setItem:(_,value)=>{saved=value}
}});
for(const name of ['raster','skins','world','inventory','vision','combat','carry','game','coop'])require('../src/'+name+'.js');
const tile={x:1,y:0,z:1};
function island(){
  saved=null;
  const g=Game.create();
  assert(g.award({vase:1,whale:1,watch:1}));
  return g
}
function select(g,k){
  const {id}=g.pack().items.find(i=>i.k===k);
  return g.bagOp({action:'display',id,k})
}

for(const k of ['vase','whale','watch']){
  test(k+' is placed from a specific stack, saved as a display and retrievable with F',()=>{
    const g=island(),before=g.rev;
    assert(select(g,k));assert.equal(g.display.k,k);
    assert.equal(g.own.bag[k],1);assert(g.canDisplay(tile));
    assert(g.beginWork(tile));assert.equal(g.display,null);
    assert.equal(g.own.bag[k],0);
    assert.deepEqual(g.own.displays,[{...tile,k,kind:'display'}]);
    assert.equal(g.groundDrops().length,0);assert.equal(g.rev,before+1);
    const loaded=Game.create(),piece=loaded.own.displays[0];
    assert.equal(loaded.find(),piece);assert.match(loaded.label(piece),/收回/);
    assert(loaded.useNearby());
    assert.equal(loaded.own.bag[k],1);
    assert.equal(loaded.own.displays.length,0);assert.equal(Game.create().own.displays.length,0);
    assert(Inventory.valid(loaded.pack(),loaded.own.bag))
  })
}

test('a selected collectible can be placed or dropped one at a time without opening the pack',()=>{
  const g=island();assert(g.award({vase:1}));
  const item=()=>g.pack().items.find(i=>i.k==='vase');
  assert(g.selectCollectible('vase',item().id,'1'));
  assert.equal(g.display.key,'1');
  assert(g.beginWork(tile,true));
  assert(!g.display);assert(!g.dropCollectible());assert.equal(g.own.bag.vase,1);
  assert.equal(g.groundDrops()[0].loot.vase,1);
  assert.equal(g.own.displays.length,0);
  assert(g.selectCollectible('vase',item().id,'1'));
  assert(g.beginWork({x:-2,z:1,y:0}));assert.equal(g.own.displays.length,1);
  assert.equal(g.own.bag.vase,0);assert(!g.display);
  assert(!g.selectCollectible('vase',1234,'1'));
  assert(!g.selectCollectible('wood',g.pack().items.find(i=>i.k==='wood').id,'1'))
});

test('on expedition a collectible shortcut drops only and F cancels it safely',()=>{
  const g=island();g.start(map);
  const id=g.pack().items.find(i=>i.k==='watch').id;
  assert(g.selectCollectible('watch',id,'8'));assert(g.display.dropOnly);
  assert(!g.canDisplay(tile));g.useNearby();assert(!g.display);assert.equal(g.own.bag.watch,1);
  assert(g.selectCollectible('watch',id,'8'));assert(g.dropCollectible());
  assert.equal(g.run.drops[0].loot.watch,1);assert(!g.display);
  assert.equal(g.own.bag.watch,0);assert.equal(g.own.displays.length,0)
});

test('previews cancel without spending, cannot be replayed after storing, and reject bad targets',()=>{
  const g=island(),before=structuredClone(g.own);
  assert(!select(g,'wood'));
  for(const cancel of [()=>g.cancelDisplay(),()=>g.cancelWork(),()=>g.useNearby(),()=>g.select('pick')]){
    assert(select(g,'vase'));
    for(const [x,z] of [[2,1],[2,0],[0,1],[0,6],[.4,1],[9,5],[99,99]]){
      const bad={x,z,y:0};
      assert(!g.canDisplay(bad));g.beginWork(bad);
      assert.equal(g.display.k,'vase')
    }
    cancel();assert.equal(g.display,null);assert.deepEqual(g.own,before)
  }
  assert(select(g,'vase'));
  assert(g.bagOp({action:'store',id:g.display.id}));
  assert(!g.work(tile));assert(!g.own.displays.length);assert.equal(g.own.storage.vase,1);
  g.cancelDisplay();assert(select(g,'watch'));g.start(map);
  assert(!g.display);assert(!select(g,'watch'));assert(!g.canDisplay(tile))
});

test('a display reserves its tile, including construction, digging and both ends of a relocation',()=>{
  const g=island();
  assert(select(g,'watch'));assert(g.work(tile));
  assert(select(g,'vase'));assert(!g.canDisplay(tile));g.beginWork(tile);
  assert.equal(g.own.bag.vase,1);g.cancelDisplay();
  assert.match(World.buildError(g.own,g.w,g.p,'lamp',1,1),/工艺品/);
  g.select('pick');g.work(tile);assert.equal(g.w.floor(1,1),0);
  assert.match(Carry.take(g,tile),/工艺品/);
  assert.equal(Carry.take(g,{x:-1,z:1,y:0}),'');
  assert.match(Carry.check(g,1,1),/工艺品/);Carry.cancel(g);
  assert.equal(Carry.take(g,{o:g.own.objects.find(o=>o.kind==='lamp')}),'');
  assert.match(Carry.check(g,1,1),/工艺品/);Carry.cancel(g);
  assert.equal(g.own.displays.length,1)
});

test('a full pack keeps the display intact until the owner makes room',()=>{
  const g=island();
  assert(select(g,'vase'));assert(g.work(tile));
  const pack=g.pack(),bag=g.own.bag;
  g.own.pack=Inventory.insert(Inventory.empty('none'),{pass:6}).pack;
  g.own.bag={pass:6};
  g.useNearby();
  assert.equal(g.own.displays.length,1);assert.deepEqual(g.own.bag,{pass:6});
  g.own.pack=pack;g.own.bag=bag;
  assert(g.useNearby());assert.equal(g.own.bag.vase,1)
});

test('a visitor sees the island display and cannot place or collect it',()=>{
  const host=island(),guest=island();
  function link(g,role){
    const wire=[];
    global.Net={send:packet=>wire.push(structuredClone(packet)),start(state,receive){this.state=state;this.receive=receive}};
    const tick=Coop(g),net=global.Net;
    net.state({room:{role,peer:{name:'friend'}},requests:[],visits:[]});
    return {wire,tick,net}
  }
  const h=link(host,'host'),v=link(guest,'guest');
  function flush(){
    for(let n=0;h.wire.length||v.wire.length;n++){
      assert(n<10);
      global.Net=h.net;while(v.wire.length)h.net.receive(v.wire.shift());
      global.Net=v.net;while(h.wire.length)v.net.receive(h.wire.shift())
    }
  }
  flush();
  assert(select(host,'whale'));assert(host.work({x:-1,y:0,z:1}));
  global.Net=h.net;h.tick(.06,{});flush();
  assert.deepEqual(guest.s.displays,host.own.displays);
  assert(!select(guest,'watch'));assert(!guest.display);
  guest.interact(guest.s.displays[0]);flush();
  assert.equal(host.own.displays.length,1);assert.equal(guest.own.bag.whale,1);
  assert(host.useNearby());global.Net=h.net;h.tick(.06,{});flush();
  assert.deepEqual(guest.s.displays,[])
});

test('feedback preferences are retained and malformed display entries are rejected',()=>{
  const g=island();
  assert.equal(g.own.shake,100);assert.equal(g.own.reduceFlash,false);
  g.own.shake=0;g.own.reduceFlash=true;g.save();
  const saved=Game.create().own;
  assert.equal(saved.shake,0);assert.equal(saved.reduceFlash,true);
  for(const values of [{shake:101},{shake:-1},{reduceFlash:1},{displays:[{...tile,kind:'display',k:'gun'}]}])
    assert.throws(()=>Game.decode({...saved,...values}))
});
