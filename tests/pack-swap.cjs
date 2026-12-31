'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const {island}=require('./game-fixture.cjs').install({persist:true});
require('../src/pack-ui.js');
const I=Inventory;
const item=(p,k)=>p.items.find(i=>i.k===k);
const drop=(a,b)=>({action:'move',id:a.id,k:a.k,n:a.n,rot:a.rot,targetId:b.id,x:b.x,y:b.y,pocket:b.pocket});

test('swapping in a full bag preserves both copies, selected weapon, condition and save layout',()=>{
  const g=island();
  const p=I.insert(I.empty(),{gun:2,pass:34}).pack;
  const [a,b]=p.items;
  Object.assign(a,{quality:4,durability:333});
  Object.assign(b,{quality:1,durability:41});
  Object.assign(g.own,{pack:p,bag:I.totals(p),weapon:'gun',weaponId:a.id});
  const expected=I.copy(p);
  Object.assign(expected.items[0],{x:b.x,y:b.y});
  Object.assign(expected.items[1],{x:a.x,y:a.y});
  assert.equal(g.bagOp(drop(a,b)),a.id);
  assert.deepEqual(g.pack(),expected);
  assert.equal(g.own.weaponId,a.id);
  assert.deepEqual(Game.create().pack(),expected)
});

test('swap checks both footprints, target identity, whole stacks and weight without mutating the source',()=>{
  const p=island().pack(),before=I.copy(p);
  const wood=item(p,'wood'),stone=item(p,'stone'),seed=item(p,'seed'),med=item(p,'med');
  const op=drop(wood,stone);
  for(const bad of [{...op,n:1},{...op,targetId:seed.id},{...op,x:op.x+1},
    drop(wood,seed),drop(seed,wood),drop(item(p,'block'),med)]){
    assert(I.move(p,bad).error)
  }
  const pair=I.move(p,drop(wood,med)).pack;
  assert(I.valid(pair,I.totals(p)));
  assert(item(pair,'wood').pocket);
  assert.deepEqual(pair.items.filter(i=>[med.id,item(p,'ammo').id].includes(i.id)).map(i=>[i.x,i.y,i.pocket]),
    [[wood.x,wood.y,false],[wood.x+1,wood.y,false]]);
  const moved=I.move(p,drop(seed,med)).pack;
  assert(I.valid(moved,I.totals(p)));
  assert(item(moved,'seed').pocket&&!item(moved,'med').pocket);
  assert.deepEqual(p,before);
  const full=I.place(I.insert(I.empty(),{stone:100}).pack,'wood',1,0,0,false,true).pack;
  assert.match(I.move(full,drop(item(full,'wood'),item(full,'stone'))).error,/负重/);
  assert(I.valid(full))
});

test('one vertical item trades places with two single cells in a full pack and survives a save',()=>{
  const g=island();
  let p=I.place(I.empty(),'vase',1,0,2,false).pack;
  p=I.place(p,'iron',2,5,4,false).pack;
  p=I.place(p,'med',1,5,5,false).pack;
  p=I.insert(p,{pass:32}).pack;
  const [vase,iron,med]=p.items;
  med.durability=17;
  Object.assign(g.own,{pack:p,bag:I.totals(p),weapon:'unarmed',weaponId:undefined});
  assert.equal(I.cells(p,false),36);
  const op={...drop(vase,iron),targetIds:[iron.id,med.id]};
  assert(!I.move(p,{...op,targetIds:[iron.id,123]}).pack);
  assert(!I.move(p,{...op,targetId:undefined}).pack);
  assert.equal(g.bagOp(op),vase.id);
  assert.deepEqual(g.pack().items.slice(0,3).map(a=>[a.id,a.x,a.y]),
    [[vase.id,5,4],[iron.id,0,2],[med.id,0,3]]);
  assert.equal(item(g.pack(),'med').durability,17);
  assert(I.valid(g.pack(),I.totals(p)));
  assert.deepEqual(Game.create().pack(),g.pack())
});

test('rotation maps both cells back and an item extending beyond a group blocks the entire exchange',()=>{
  let p=I.place(I.empty(),'wood',3,0,0,false).pack;
  p=I.place(p,'iron',1,4,1,false).pack;
  p=I.place(p,'seed',1,4,2,false).pack;
  const [wood,iron]=p.items,op={...drop(wood,iron),rot:true};
  const result=I.move(p,op);
  assert(I.valid(result.pack,I.totals(p)));
  assert.deepEqual(result.swaps.map(s=>[s.item.k,s.item.x,s.item.y]),[['iron',0,0],['seed',1,0]]);
  p.items[2].k='stone';
  assert(I.valid(p));
  const before=I.copy(p);
  assert.match(I.move(p,op).error,/空间/);
  assert.deepEqual(p,before)
});

test('an overlapping slide returns the single cell to the vacated end of the item',()=>{
  const p=I.insert(I.empty(),{seed:1,wood:2}).pack;
  const wood=item(p,'wood'),seed=item(p,'seed');
  Object.assign(seed,{x:0,y:0});Object.assign(wood,{x:1,y:0});
  const {pack}=I.move(p,drop(wood,seed));
  assert(I.valid(pack,I.totals(p)));
  assert.equal(item(pack,'wood').x,0);
  assert.equal(item(pack,'seed').x,2)
});

test('one restricted return item cancels a chest exchange without moving its neighbour',()=>{
  const chest=I.insert(I.empty('box'),{wood:1}).pack;
  const p=I.insert(I.empty(),{seed:1,sulfurSeed:1}).pack;
  const before=structuredClone([chest,p]);
  assert.match(I.transfer(chest,p,drop(chest.items[0],p.items[0])).error,/只能在岛上入库/);
  assert.deepEqual([chest,p],before)
});

test('a compatible partial stack fills first, while a full stack or different quality can swap',()=>{
  const p=I.insert(I.empty(),{knife:23}).pack;
  const [a,b]=p.items;
  assert.deepEqual(I.move(p,drop(a,b)).pack.items.map(i=>i.n),[3,20]);
  assert.equal(I.move(p,drop(b,a)).swapped.id,a.id);
  b.quality=1;
  const q=I.move(p,drop(a,b)).pack;
  assert(I.valid(q,I.totals(p)));
  assert.deepEqual(q.items.map(i=>[i.id,i.quality,i.x,i.n]),[[a.id,0,b.x,20],[b.id,1,a.x,3]])
});

function dragPanel(g){
  const events={};
  const shadow=()=>({hidden:true,style:{},dataset:{},classList:{toggle(){}}});
  const front=shadow(),back=shadow(),ghost=shadow(),second=back.nextElementSibling=shadow();
  const grid=zone=>({dataset:{zone},getBoundingClientRect:()=>({left:0,top:0,width:300,height:300}),
    querySelector:()=>front});
  const on=(key,fn)=>events[key]=fn;
  const panel={addEventListener:on,classList:{contains:()=>true},querySelectorAll:()=>[front,back,second,ghost],
    querySelector:q=>q==='.pack-grid'?grid('main'):q.includes('.pack-return')?back:q==='.loot-ghost'?ghost:null};
  const tile=(i,source='main')=>({dataset:{source,object:String(i.id)},classList:{add(){}},
    closest(q){return q==='[data-zone]'?grid(source):this},
    getBoundingClientRect:()=>({left:i.x*50,top:0,width:100,height:50})});
  global.addEventListener=on;
  global.innerWidth=800;global.innerHeight=600;
  let target;
  global.document={elementFromPoint:()=>target};
  const ui=PackUI(g,panel,{ico:k=>k,btn:()=>'',esc:x=>x,render(){},notice:assert.fail});
  ui.reset();assert.match(g.container?ui.search():ui.view(),/pack-return/);
  const pointer={pointerId:1,clientX:195,clientY:25};
  function drag(source,to,start={clientX:5},end={}){
    target=to;
    Object.assign(pointer,end);
    events.pointerdown({...pointer,...start,target:source});
    events.pointermove(pointer)
  }
  return {ui,events,front,back,second,ghost,tile,grid,drag,release:()=>events.pointerup(pointer)}
}

test('a release on the inner margin of a single occupied cell swaps the item under the pointer',()=>{
  const g=island(),{front,back,tile,grid,drag,release}=dragPanel(g);
  const seed=item(g.pack(),'seed'),iron=item(g.pack(),'iron');
  const edge={closest:q=>q==='[data-zone]'?grid('main'):null};
  drag(tile(seed),edge,{clientX:253},{clientX:249,clientY:49});
  assert.deepEqual([front.dataset.amount,back.innerHTML],['互换','iron']);
  release();
  assert.equal(item(g.pack(),'seed').x,iron.x);
  assert.equal(item(g.pack(),'iron').x,seed.x)
});

test('dragging by the second cell onto the right edge previews and returns both occupants',()=>{
  const g=island(),{front,back,second,tile,drag,release}=dragPanel(g);
  const wood=item(g.pack(),'wood'),seed=item(g.pack(),'seed'),before=I.copy(g.pack());
  drag(tile(wood),tile(seed),{clientX:78},{clientX:282});
  assert.equal(front.dataset.amount,'互换');
  assert.deepEqual([back.innerHTML,second.innerHTML],['iron','seed']);
  assert(!back.hidden&&!second.hidden);
  assert.deepEqual(g.pack(),before);
  release();
  assert.deepEqual(['wood','iron','seed'].map(k=>item(g.pack(),k).x),[4,0,1]);
  assert(I.valid(g.pack(),I.totals(before)))
});

test('dragging across multi-cell items previews both positions, then commits on release',()=>{
  const g=island(),{front,back,tile,drag,release}=dragPanel(g);
  const wood=item(g.pack(),'wood'),stone=item(g.pack(),'stone');
  drag(tile(wood),tile(stone));
  assert.equal(front.dataset.amount,'互换');
  assert.deepEqual([front.innerHTML,back.innerHTML],['wood','stone']);
  assert(!front.hidden&&!back.hidden);
  assert.equal(item(g.pack(),'wood').x,wood.x);
  release();
  assert.equal(item(g.pack(),'wood').x,stone.x);
  assert.equal(item(g.pack(),'stone').x,wood.x)
});

test('dragging from a shelf onto a carried stack previews and commits an exchange',()=>{
  const wh=require('./warehouse-fixture.cjs'),g=island();
  wh.seed(g.own,{stone:2});const store=wh.open(g);
  const {front,back,tile,drag,release}=dragPanel(g);
  const wood=item(g.pack(),'wood');
  drag(tile(store.grid.items[0],'shelf-0'),tile(wood));
  assert.equal(front.dataset.amount,'互换');
  assert.equal(back.innerHTML,'wood');
  assert.equal(wh.count(g.own,'stone'),2);
  release();
  assert.equal(wh.count(g.own,'wood'),wood.n);
  assert(!item(g.pack(),'wood'))
});

test('a quantity selected in details splits on a drag to an empty cell and merges on a drag back',()=>{
  const g=island(),{ui,events,tile,drag,release,front}=dragPanel(g);
  const wood=item(g.pack(),'wood'),source=tile(wood);
  const grid={dataset:{zone:'main'},getBoundingClientRect:()=>({left:190,top:-175,width:300,height:300}),
    querySelector:()=>front};
  const empty={closest:q=>q==='[data-zone]'?grid:null};
  events.click({target:source});ui.command('amount');
  drag(source,empty);assert.equal(front.dataset.amount,1);release();
  const split=g.pack().items.at(-1);
  assert.deepEqual([split.k,split.x,split.y,split.n],['wood',0,4,1]);
  drag(tile(split),source);assert.equal(front.dataset.amount,'+1');release();
  assert.equal(item(g.pack(),'wood').n,wood.n);
  assert(!g.pack().items.some(i=>i.id===split.id))
});

test('only a release on the backdrop drops the selected amount, never a gap, a lost pointer or a shelf item',()=>{
  const g=island(),wood=item(g.pack(),'wood');
  const {ui,events,ghost,tile,drag,release}=dragPanel(g);
  const outside={id:'veil',closest:()=>null},source=tile(wood);
  events.click({target:source});ui.command('amount');
  drag(source,outside);assert.match(ghost.innerHTML,/松开丢下 ×1</);
  assert.equal(g.groundDrops().length,0);
  release();assert.equal(g.groundDrops().length,1);
  assert.equal(g.groundDrops()[0].loot.wood,1);assert.equal(item(g.pack(),'wood').n,13);
  drag(source,{id:'panel',closest:()=>null});release();
  drag(source,null);release();
  drag(source,outside);events.pointercancel();release();
  assert.equal(item(g.pack(),'wood').n,13);
  const wh=require('./warehouse-fixture.cjs');
  wh.seed(g.own,{iron:3});const store=wh.open(g);
  ui.search();drag(tile(store.grid.items[0],'shelf-0'),outside);
  assert.doesNotMatch(ghost.innerHTML,/松开丢下/);release();
  assert.equal(wh.count(g.own,'iron'),3);assert.equal(g.groundDrops().length,1)
});

test('the host accepts a guest swap once and rejects a stale target on replay',()=>{
  const a=tab(),b=tab(),{host,flush}=link(a,b);
  a.g.start(a.ctx.Maps[0]);flush();host(.1,{});flush();
  const p=b.g.pack(),wood=item(p,'wood'),stone=item(p,'stone'),op=drop(wood,stone);
  const hostBefore=JSON.stringify(a.g.pack());
  b.g.bagOp(op);flush();host(.1,{});flush();
  assert.equal(item(b.g.pack(),'wood').x,stone.x);
  assert.equal(item(b.g.pack(),'stone').x,wood.x);
  const after=JSON.stringify(b.g.pack());
  b.g.bagOp(op);flush();host(.1,{});flush();
  assert.equal(JSON.stringify(a.g.coop.cargo),after);
  assert.equal(JSON.stringify(a.g.pack()),hostBefore)
});

test('guest and host agree on the whole footprint of a two-for-one swap',()=>{
  const a=tab(),b=tab(),{host,flush}=link(a,b);
  a.g.start(a.ctx.Maps[0]);flush();host(.1,{});flush();
  const v=b.g,p=v.pack(),wood=item(p,'wood'),iron=item(p,'iron'),seed=item(p,'seed');
  const op={...drop(wood,iron),targetId:seed.id,targetIds:[iron.id,seed.id]};
  const expected=I.move(p,op).pack;
  v.bagOp(op);
  assert.equal(JSON.stringify(v.packPreview),JSON.stringify(expected));
  flush();host(.1,{});flush();
  assert.equal(JSON.stringify(v.pack()),JSON.stringify(expected));
  assert.equal(JSON.stringify(a.g.coop.cargo),JSON.stringify(expected))
});

test('a guest can swap a find with a personal stack then drop the only copy for the host',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,{host,flush}=link(a,b);
  h.start(a.ctx.Maps[0]);flush();
  const hostBefore=JSON.stringify(h.pack());
  h.run.drops.push({x:h.peer.x,z:h.peer.z,y:h.peer.y,loot:{med:1},durability:42});
  h.interact(null,true);flush();host(.1,{});flush();
  const found=g=>g.pack().items.find(i=>i.k==='med'&&i.shared);
  const jar=found(v),seed=item(v.pack(),'seed');
  assert.equal(jar.durability,42);
  v.bagOp(drop(jar,seed));flush();host(.1,{});flush();
  assert.equal(found(v).shared,jar.shared);
  assert.deepEqual([found(v).x,found(v).y],[seed.x,seed.y]);
  assert.deepEqual([item(v.pack(),'seed').x,item(v.pack(),'seed').y],[jar.x,jar.y]);
  assert.equal(v.run.loot.med,1);assert.equal(h.coop.loot.med,1);
  v.bagOp({action:'leave',id:jar.id,k:'med',n:1});flush();host(.1,{});flush();
  assert(!v.run.loot.med&&!h.coop.loot.med&&!found(v));
  assert.equal(JSON.stringify(h.pack()),hostBefore);
  assert.equal(h.groundDrops().length,1);
  const [pile]=h.groundDrops();
  assert.equal(pile.loot.med,1);assert(!pile.personal?.med);
  Object.assign(h.p,{x:pile.x,z:pile.z,y:pile.y});
  h.useNearby();flush();host(.1,{});flush();
  assert.equal(found(h).durability,42);assert.equal(h.run.loot.med,1);
  assert(!h.groundDrops().length&&!found(v));
  h.finish(true,'test');flush();
  assert.equal(a.ctx.Game.create().own.bag.med,4);
  assert.equal(b.ctx.Game.create().own.bag.med,3)
});
