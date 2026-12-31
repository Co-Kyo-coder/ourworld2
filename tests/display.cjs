'use strict';
const wh=require('./warehouse-fixture.cjs');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const map=require('../maps/01-snowpost.json');
const {island:fresh}=require('./game-fixture.cjs').install({persist:true});
require('../src/carry.js');
const {tab,link}=require('./coop-fixture.cjs');
const tile={x:1,y:0,z:1};
// Both patches have a clear 2×2 surface, with one edge within reach of spawn.
const west={x:-2,y:0,z:1},south={x:0,y:0,z:2};
function island(extra){
  const g=fresh();
  assert(g.award(extra?{[extra]:1}:{vase:1,whale:1,watch:1}));
  return g
}
function select(g,k){
  const {id}=g.pack().items.find(i=>i.k===k);
  return g.bagOp({action:'display',id,k})
}

for(const k of World.collectibles){
  test(k+' is placed from a specific stack, saved as a display and retrievable with F',()=>{
    const g=island(k),before=g.rev,spot=Inventory.spec[k].w>1?west:tile;
    assert(select(g,k));assert.equal(g.display.k,k);
    assert.equal(g.own.bag[k],1);assert(g.canDisplay(spot));
    assert(g.beginWork(spot));assert.equal(g.display,null);
    assert.equal(g.own.bag[k],0);
    assert.deepEqual(g.own.displays,[{...spot,k,kind:'display'}]);
    assert.equal(g.groundDrops().length,0);assert.equal(g.rev,before+1);
    const loaded=Game.create(),piece=loaded.own.displays[0];
    assert.deepEqual(piece,g.own.displays[0]);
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
  assert.equal(g.display.key,'1');assert.equal(g.display.id,item().id);assert.equal(g.own.bag.vase,1);
  assert.equal(g.groundDrops()[0].loot.vase,1);
  assert.equal(g.own.displays.length,0);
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
  for(const cancel of [()=>g.cancelDisplay(),()=>g.cancelWork(),()=>g.select('pick')]){
    assert(select(g,'vase'));
    for(const [x,z] of [[2,1],[2,0],[0,1],[0,6],[.4,1],[9,5],[99,99]]){
      const bad={x,z,y:0};
      assert(!g.canDisplay(bad));g.beginWork(bad);
      assert.equal(g.display.k,'vase')
    }
    cancel();assert.equal(g.display,null);assert.deepEqual(g.own,before)
  }
  assert(select(g,'vase'));
  assert(wh.move(g,{id:g.display.id}));
  assert(!g.work(tile));assert(!g.own.displays.length);assert.equal(wh.count(g.own,'vase'),1);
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
  assert.equal(Carry.take(g,tile),'');assert.equal(g.carry.o,g.own.displays[0]);Carry.cancel(g);
  assert.equal(Carry.take(g,{x:-1,z:1,y:0}),'');
  assert.match(Carry.check(g,1,1),/工艺品/);Carry.cancel(g);
  assert.equal(Carry.take(g,{o:g.own.objects.find(o=>o.kind==='lamp')}),'');
  assert.match(Carry.check(g,1,1),/工艺品/);Carry.cancel(g);
  assert.equal(g.own.displays.length,1)
});

test('the occupied cells of each display match its backpack width and height',()=>{
  for(const k of ['watch','vase','whale','starGlobe']){
    const g=island(k),{w,h}=Inventory.spec[k];
    assert(select(g,k));assert(g.work(west));
    assert(g.award({watch:1}));assert(select(g,'watch'));
    for(let i=0;i<2;i++)for(let j=0;j<2;j++){
      const target={x:west.x+i,z:west.z+j,y:0};
      assert.equal(g.canDisplay(target),i>=w||j>=h,k+' at '+i+','+j)
    }
  }
});

test('an obstructed or uneven far corner prevents placement without spending the piece',()=>{
  const g=island('starGlobe'),corner={x:-1,z:2,y:0};
  assert(select(g,'starGlobe'));assert(g.canDisplay(west));
  function reject(target){
    assert(!g.canDisplay(target));g.beginWork(target);
    assert.equal(g.display.k,'starGlobe');assert.equal(g.own.bag.starGlobe,1);
    assert.equal(g.own.displays.length,0)
  }
  reject(tile); // farm at 2,1
  reject({x:-1,z:1,y:0}); // protected spawn at 0,1
  reject({x:1,z:-1,y:0}); // fence at 2,0
  g.locals=[corner];reject(west);g.locals=[];
  g.own.drops.push({...corner,manual:true,loot:{wood:1}});reject(west);g.own.drops.pop();
  for(const col of [[0,1],[]]){
    g.own.edits['-1,2']=col;g.changed(true);reject(west)
  }
  delete g.own.edits['-1,2'];g.changed(true);
  for(const k of ['shaping','shapeStairs','shapeFull'])g.action('learn',k);
  g.select('hammer');g.chooseBuild('塑造','stairs');assert(g.work(corner));
  assert(select(g,'starGlobe'));reject(west);
  g.select('hammer');g.chooseBuild('塑造','full');assert(g.work(corner));
  assert(select(g,'starGlobe'));assert(g.beginWork(west));assert.equal(g.own.bag.starGlobe,0)
});

test('two large displays cannot share a corner even if both anchors are clear',()=>{
  const g=island('starGlobe'),across={x:-3,z:2,y:0};
  assert(g.award({starGlobe:1}));assert(select(g,'starGlobe'));
  assert(g.canDisplay(across));assert(g.work(west));
  assert(!g.canDisplay(across));g.beginWork(across);
  assert.equal(g.own.displays.length,1);assert.equal(g.own.bag.starGlobe,1)
});

test('a far corner protects the terrain and picks up the entire piece for relocation',()=>{
  const g=island('starGlobe'),corner={x:-1,z:2,y:0};
  assert(select(g,'starGlobe'));assert(g.work(west));
  const piece=g.own.displays[0];
  assert.match(World.buildError(g.own,g.w,g.p,'lamp',corner.x,corner.z),/工艺品/);
  g.select('pick');g.work(corner);assert.equal(g.w.floor(corner.x,corner.z),0);
  g.select('hoe');g.work(corner);assert(!g.own.plots['-1,2']);
  g.select('block');assert(!g.canDisplay(corner));g.cancelWork();
  assert.equal(Carry.take(g,{o:g.own.objects.find(o=>o.kind==='lamp')}),'');
  assert.match(Carry.check(g,corner.x,corner.z),/工艺品/);Carry.cancel(g);
  assert.equal(Carry.take(g,corner),'');assert.equal(g.carry.o,piece);
  assert(Carry.check(g,1,1),'the destination would overlap a farm');
  assert.equal(Carry.place(g,-2,2),'','the new footprint may overlap the old one');
  assert.equal(g.own.displays[0],piece);
  assert(select(g,'block'));assert(g.canDisplay(west));assert(!g.canDisplay(corner))
});

test('X moves a display without using the backpack and commits only at the new location',()=>{
  const g=island(),to=west;
  assert(select(g,'whale'));assert(g.beginWork(south));
  const piece=g.own.displays[0],pack=structuredClone(g.pack());
  const wait=()=>{for(let i=0;i<12;i++)g.tick(.05,{})};
  g.select('carry');g.beginWork({...south,o:piece});wait();
  assert.equal(g.hand().held.k,'whale');assert.equal(g.carry.o,piece);
  g.interact(piece);assert.equal(g.own.displays.length,1);
  assert(Carry.check(g,0,1));assert(Carry.check(g,2,1));
  g.beginWork(to);g.cancelWork();wait();
  assert.deepEqual(piece,{...south,kind:'display',k:'whale'});
  g.beginWork(south);wait();g.beginWork(to);wait();
  assert.equal(g.carry,null);assert.deepEqual(g.pack(),pack);
  assert.deepEqual(g.own.displays,[{...to,kind:'display',k:'whale'}]);
  assert.deepEqual(Game.create().own.displays,g.own.displays);
  assert(g.useNearby());assert.equal(g.own.bag.whale,1)
});

test('grass uses the item preview, cancellation, drop and terrain commit without creating displays',()=>{
  const g=island(),n=g.own.bag.block;
  assert(select(g,'block'));assert(g.canDisplay(tile));assert(!g.canDisplay({...tile,x:0}));
  g.useNearby();assert.equal(g.display.k,'block');g.cancelWork();assert(!g.display);assert.equal(g.own.bag.block,n);
  assert(select(g,'block'));assert(g.beginWork(tile,true));
  assert.equal(g.groundDrops().at(-1).loot.block,1);assert.equal(g.own.bag.block,n-1);
  assert.equal(g.display.k,'block');assert(!g.canDisplay(tile),'a loose drop reserves its cell');
  assert(g.beginWork({...tile,x:-2}));assert.equal(g.display.k,'block');
  assert.equal(g.w.floor(-2,1),1);assert.equal(g.own.bag.block,n-2);
  const hole={x:-1,z:1,y:0};
  g.select('pick');assert(!g.display);g.work(hole);assert.equal(g.w.floor(-1,1),-1);
  assert(select(g,'block'));
  assert(!g.canDisplay(tile));assert(g.beginWork({...hole,y:-1}));assert.equal(g.w.floor(-1,1),0);
  const loaded=Game.create();assert.equal(loaded.w.floor(-2,1),1);
  assert.deepEqual(loaded.own.displays,[]);assert(Inventory.valid(loaded.pack(),loaded.own.bag))
});

test('side placement checks the destination, preserves gaps and supports the next extension',()=>{
  const g=island(),before=g.s.bag.block;
  g.s.edits['-1,1']=[-5,-4,-3,-2,-1,0,1,2,3];
  g.changed(true);
  assert(select(g,'block'));
  const wall={x:-1,z:1,y:3,face:{dx:-1,dz:0,y:2}};
  const blocked={...wall,face:{dx:1,dz:0,y:2}};
  assert(!g.beginWork(blocked),'the protected spawn must stay clear');
  assert.equal(g.s.bag.block,before);
  assert(g.beginWork(wall));
  assert(!g.beginWork(wall),'the same voxel cannot be filled twice');
  assert(g.beginWork({...wall,x:-2,y:2}));
  assert.equal(g.s.bag.block,before-2);
  const loaded=Game.create();
  for(const x of [-2,-3])assert.deepEqual(loaded.w.get(x,1).slice(-2),[0,2])
});

test('every display item continues with another copy, preserving the slot until exhausted',()=>{
  for(const k of World.collectibles){
    const g=island(k);assert(g.award({[k]:1}));
    const [other,chosen=other]=g.pack().items.filter(i=>i.k===k);
    assert(g.selectCollectible(k,chosen.id,'3'));
    assert(g.beginWork(west));assert.equal(g.display.key,'3');assert.equal(g.display.id,other.id);
    assert(!g.canDisplay(west));g.beginWork(west);assert.equal(g.own.bag[k],1);
    assert(g.beginWork(south));assert.equal(g.display,null);
    assert.equal(g.own.bag[k],0);assert.equal(g.own.displays.length,2)
  }
});

test('top placement runs through the selected stack, backpack and warehouse without reselecting',()=>{
  const g=island(),s=g.own;
  s.pack=Inventory.insert(Inventory.empty(),{block:17}).pack;
  s.bag=Inventory.totals(s.pack);
  const full=s.pack.items.find(i=>i.n===16),single=s.pack.items.find(i=>i.n===1);
  Inventory.take(s.pack,'block',15,full.id);s.bag.block-=15;
  wh.seed(s,{block:1});
  const holes=[1,-1,-2].map(x=>({x,z:1,y:-1}));
  for(const {x,z} of holes)s.edits[World.key(x,z)]=[-5,-4,-3,-2,-1];
  g.changed(true);
  assert(g.selectCollectible('block',single.id,'2'));
  assert(g.beginWork(holes[0]));assert.equal(g.display.id,full.id);
  assert(g.beginWork(holes[1]));assert.equal(s.bag.block,0);assert(g.display.store);
  assert.equal(g.display.key,'2');assert.equal(wh.count(s,'block'),1);
  assert(g.beginWork(holes[2]));assert.equal(wh.count(s,'block'),0);assert.equal(g.display,null);
  for(const {x,z} of holes)assert.equal(g.w.floor(x,z),0)
});

test('a full pack keeps the display intact until the owner makes room',()=>{
  const g=island();
  assert(select(g,'vase'));assert(g.work(tile));
  const pack=g.pack(),bag=g.own.bag,before=structuredClone(g.own.displays);
  g.own.pack=Inventory.insert(Inventory.empty('none'),{pass:6}).pack;
  g.own.bag={pass:6};
  g.useNearby();
  assert.deepEqual(g.own.displays,before);assert.deepEqual(g.own.bag,{pass:6});
  g.own.pack=pack;g.own.bag=bag;
  assert(g.useNearby());assert.equal(g.own.bag.vase,1)
});

test('a visitor sees the island display and cannot place or collect it',()=>{
  const h=tab(),v=tab(),host=h.g,guest=v.g;
  for(const g of [host,guest])assert(g.award({vase:1,whale:1,watch:1}));
  const {flush}=link(h,v,'friend',{guestFirst:true});
  assert(select(host,'whale'));assert(host.work(west));
  h.tick(.06,{});flush();
  assert.deepEqual(structuredClone(guest.s.displays),structuredClone(host.own.displays));
  assert(!select(guest,'watch'));assert(!guest.display);
  guest.interact(guest.s.displays[0]);flush();
  assert.equal(host.own.displays.length,1);assert.equal(guest.own.bag.whale,1);
  assert(host.useNearby());h.tick(.06,{});flush();
  assert.equal(guest.s.displays.length,0)
});

test('feedback preferences are retained and malformed display entries are rejected',()=>{
  const g=island();
  assert.equal(g.own.shake,100);assert.equal(g.own.reduceFlash,false);
  assert.equal(g.own.dynamicLighting,true);
  g.own.shake=0;g.own.reduceFlash=true;g.own.dynamicLighting=false;g.save();
  const saved=Game.create().own;
  assert.equal(saved.shake,0);assert.equal(saved.reduceFlash,true);
  assert.equal(saved.dynamicLighting,false);
  const legacy=structuredClone(saved);delete legacy.dynamicLighting;
  assert.equal(Game.decode(legacy).dynamicLighting,true);
  for(const values of [{shake:101},{shake:-1},{reduceFlash:1},{dynamicLighting:1},{displays:[{...tile,kind:'display',k:'gun'}]}])
    assert.throws(()=>Game.decode({...saved,...values}))
});
