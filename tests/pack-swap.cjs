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
    drop(wood,seed),drop(seed,wood),drop(wood,med),drop(item(p,'block'),med)]){
    assert(I.move(p,bad).error)
  }
  const moved=I.move(p,drop(seed,med)).pack;
  assert(I.valid(moved,I.totals(p)));
  assert(item(moved,'seed').pocket&&!item(moved,'med').pocket);
  assert.deepEqual(p,before);
  const full=I.place(I.insert(I.empty(),{stone:100}).pack,'wood',1,0,0,false,true).pack;
  assert.match(I.move(full,drop(item(full,'wood'),item(full,'stone'))).error,/负重/);
  assert(I.valid(full))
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

test('dragging across multi-cell items previews both positions, then commits on release',()=>{
  const g=island(),events={};
  const shadow=()=>({hidden:true,style:{},dataset:{},classList:{toggle(){}}});
  const front=shadow(),back=shadow();
  const grid={dataset:{zone:'main'},getBoundingClientRect:()=>({left:0,top:0,width:300,height:300}),
    querySelector:()=>front};
  const on=(key,fn)=>events[key]=fn;
  const panel={addEventListener:on,classList:{contains:()=>true},querySelectorAll:()=>[front,back],
    querySelector:q=>q==='.pack-grid'?grid:q.includes('.pack-return')?back:null};
  const tile=i=>({dataset:{source:'main',object:String(i.id)},classList:{add(){}},
    closest(q){return q==='[data-zone]'?grid:this},
    getBoundingClientRect:()=>({left:i.x*50,top:0,width:100,height:50})});
  const wood=item(g.pack(),'wood'),stone=item(g.pack(),'stone');
  global.addEventListener=on;
  global.document={elementFromPoint:()=>tile(stone)};
  const ui=PackUI(g,panel,{ico:k=>k,btn:()=>'',esc:x=>x,render(){},notice:assert.fail});
  ui.reset();assert.match(ui.view(),/pack-return/);
  const pointer={pointerId:1,clientX:195,clientY:25};
  events.pointerdown({...pointer,clientX:5,target:tile(wood)});
  events.pointermove(pointer);
  assert.equal(front.dataset.amount,'互换');
  assert.deepEqual([front.innerHTML,back.innerHTML],['wood','stone']);
  assert(!front.hidden&&!back.hidden);
  assert.equal(item(g.pack(),'wood').x,wood.x);
  events.pointerup(pointer);
  assert.equal(item(g.pack(),'wood').x,stone.x);
  assert.equal(item(g.pack(),'stone').x,wood.x)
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
