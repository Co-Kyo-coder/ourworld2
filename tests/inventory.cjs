'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
global.window=global;
global.Sound={play(){},scene(){}};
global.View={create:()=>({fx(){},invalidate(){}})};
let saved;
Object.defineProperty(global,'localStorage',{value:{getItem:()=>saved,setItem:(_,v)=>{saved=v}}});
for(const name of ['raster','skins','world','inventory','vision','combat','game'])require('../src/'+name+'.js');
const I=Inventory;
const placeContents=g=>require('./loot-actions.cjs')(g,I);
const request=(g,k,n,x,y,rot=false)=>({key:g.container.key,rev:g.container.rev,k,n,x,y,rot});
const map={...require('../maps/01-snowpost.json'),enemies:[]};
const island=()=>{saved=null;return Game.create()};
function check(g){
  const counts={...g.own.bag};World.add(counts,g.run?.loot||{});
  assert(I.valid(g.pack(),counts));
  assert(I.valid(g.own.pack,g.own.bag));
  assert(I.load(g.pack())<=I.limit)
}
function item(g,k){return g.pack().items.find(i=>i.k===k)}
function at(g,o){Object.assign(g.p,{x:o.x,z:o.z,y:g.w.floor(o.x,o.z)})}
function chest(g,loot){
  const box=g.w.objects.find(o=>o.kind==='crate');
  box.loot=loot;at(g,box);assert.equal(g.find(),box);return box
}

test('rectangles rotate, reject overlaps and edges, split and merge only up to the stack cap',()=>{
  const {pack:p}=I.insert(I.empty(),{wood:23,core:2});
  assert.deepEqual(p.items.map(a=>a.n),[20,3,1,1]);
  const [wood,part,core,other]=p.items,initial=JSON.stringify(p);
  for(const [x,y] of [[4,0],[-1,1],[1,1.2],[5,5],[1,Infinity]]){
    assert(I.move(p,{...wood,x,y}).error);
  }
  assert(I.move(p,{...core,x:other.x,y:other.y}).error);
  assert(I.move(p,{...part,x:0,y:0}).error);
  assert.equal(JSON.stringify(p),initial);
  const split=I.move(p,{...wood,n:5,x:4,y:3,rot:true});
  assert.deepEqual(I.shape(split.pack.items.at(-1)),{w:1,h:2});
  const combined=I.move(split.pack,{...wood,n:15,x:part.x,y:part.y});
  assert.deepEqual(combined.pack.items.map(i=>i.n),[18,1,1,5]);
  const merged=I.move(combined.pack,{...combined.pack.items.at(-1),x:part.x,y:part.y});
  assert.deepEqual(merged.pack.items.map(i=>i.n),[20,1,1,3]);
  assert(I.valid(merged.pack,{wood:23,core:2}))
});

test('each durable weapon starts at its own quality limit, knives stack and have no wear',()=>{
  for(const k of World.weapons){
    const spec=I.spec[k];
    if(k==='knife')continue;
    const max=[80,100,120,150,180][spec.quality]*(k==='carbine'?2:1);
    assert.equal(spec.maxDurability,max,k);
    const p=I.insert(I.empty('survey'),{[k]:2}).pack;
    assert.equal(p.items.length,2,k);
    assert.equal(I.durability({k}),max);
    const [a,b]=p.items;
    assert.equal(a.durability,max,k);
    b.durability=1;
    assert.equal(I.durability(a),max);
    assert.equal(I.equipped(p,k,b.id),b);
    assert.equal(I.equipped(p,k,-1),a);
    assert.equal(I.equipped(p,'knife',a.id),undefined);
    assert(I.valid(p));
    for(const invalid of [0,-1,max+1,1.2,'1',null]){
      b.durability=invalid;assert(!I.valid(p),k)
    }
  }
  const p=I.insert(I.empty(),{knife:21}).pack;
  assert.deepEqual(p.items.map(i=>i.n),[20,1]);
  assert.equal(I.spec.knife.maxDurability,undefined);
  assert.equal(I.grams(p),21*70);
  assert.equal(I.durability(p.items[0]),undefined);
  const selected=p.items[1];
  const next=I.quickInsert(p,'knife',1,selected.id);
  assert(I.equipped(next.pack,'knife',selected.id).pocket);
  selected.durability=1;assert(!I.valid(p))
});

test('moving, rotating and resizing preserve weapon identity, wear and selection',()=>{
  const p=I.insert(I.empty(),{sword:2}).pack;
  const second=p.items[1];
  Object.assign(second,{durability:7,shared:13});
  const move=I.quickInsert(p,'sword',1,second.id);
  assert.equal(move.id,second.id);
  assert(move.pack.items[1].pocket);assert(!second.pocket);
  const turn=I.move(move.pack,{...second,x:5,y:3,rot:true,durability:80});
  assert(turn.pack);
  const small=I.change(turn.pack,'trail').pack;
  const held=I.equipped(small,'sword',second.id);
  assert.equal(held.durability,7);assert.equal(held.shared,13);assert(I.valid(small));
  const s=I.prepare({...World.initial(),pack:small,bag:I.totals(small),weapon:'sword',weaponId:second.id,raidBeltVersion:1});
  assert.equal(s.weaponId,second.id);
  assert.equal(I.equipped(s.pack,s.weapon,s.weaponId).durability,7);
  delete s.weaponId;
  assert.equal(I.prepare(s).weaponId,p.items[0].id)
});

test('moving a weapon between packs trusts only its source durability',()=>{
  for(const quick of [false,true]){
    const p=I.place(I.empty(),'gun',1,0,0,false).pack;
    const gun=p.items[0];
    assert.equal(gun.durability,I.spec.gun.maxDurability);
    Object.assign(gun,{durability:9,personal:true,shared:77});
    const box=I.insert(I.empty('box'),{gun:1}).pack;
    const moved=I.transfer(p,box,{...gun,x:2,quick,durability:119});
    assert(I.valid(moved.pack,undefined,true));
    assert.equal(moved.rest.items.length,0);
    const stored=moved.pack.items.find(i=>i.id===moved.id);
    assert.equal(stored.durability,9);
    assert(!('personal' in stored||'shared' in stored));
    const back=I.transfer(moved.pack,moved.rest,{...stored,quick:!quick,durability:99});
    assert.equal(back.pack.items[0].durability,9);
    assert.equal(back.rest.items[0].durability,I.spec.gun.maxDurability);
    assert.equal(gun.durability,9)
  }
});

test('mass uses every unit and the worn pack relief, independently of cell count',()=>{
  const p=I.insert(I.empty('trail'),{stone:120}).pack;
  assert.equal(I.grams(p),42000);
  assert.equal(I.load(p),29400);
  assert(I.cells(p)<25);
  assert.match(I.insert(p,{stone:3}).error,/负重/);
  assert.match(I.change(p,'survey').error,/超重/);
  assert.equal(p.type,'trail');
  const heavy=I.insert(I.empty('canvas'),{stone:100,seed:29}).pack;
  assert.equal(I.load(heavy),29996.5);
  assert(I.insert(heavy,{seed:1}).error);
  const full=I.insert(I.empty('survey'),{pass:54}).pack;
  assert.equal(I.cells(full,false),48);assert.equal(I.cells(full,true),6);
  assert.match(I.insert(full,{pass:1}).error,/空格/);
  assert(I.change(full,'canvas').error);
  assert.equal(full.items.length,54)
});

test('v1 saves retain all items including overflow, new saves preserve rotation, pack, belt and storage',()=>{
  const old=World.initial();
  Object.assign(old.bag,{wood:1200,iron:300,gun:1,lens:12});
  old.weapon='gun';saved=JSON.stringify(old);
  const g=Game.create();check(g);
  assert.equal(g.own.weapon,'gun');
  for(const [k,n] of Object.entries(old.bag))assert.equal((g.own.bag[k]||0)+(g.own.storage[k]||0),n);
  assert(g.own.storage.wood>0);
  const store=structuredClone(g.own.storage);
  assert(!g.bagOp({action:'withdraw',k:'wood'}));
  assert.deepEqual(g.own.storage,store);
  const h=island();
  assert(h.bagOp({action:'change',type:'survey'}));
  const w=item(h,'wood');
  assert(h.bagOp({...w,action:'move',n:7,x:7,y:1,rot:true}));
  assert(h.bagOp({action:'store',id:w.id}));
  h.own.belt.reverse();h.save();check(h);
  assert.deepEqual(Game.create().own,h.own);
  assert(!h.bagOp({action:'withdraw',k:'wood',manual:true,x:7,y:5,rot:false}));
  assert.equal(h.own.storage.wood,7);
  assert(h.bagOp({action:'withdraw',k:'wood',manual:true,x:7,y:4,rot:true}));
  assert.equal(h.own.storage.wood,0);check(h);
  const broken=JSON.parse(saved);
  broken.pack.items[1].id=broken.pack.items[0].id;
  assert(I.valid(Game.decode(broken).pack,broken.bag))
});


test('six permanent slots keep their layout, full weight and contents through bag changes and saves',()=>{
  const g=island(),base=g.pack();
  assert.equal(base.type,'canvas');
  assert.equal(I.cells(base,true),5);
  const iron=item(g,'iron');
  assert(!g.bagOp({...item(g,'block'),action:'move',pocket:true,x:5,y:0}));
  assert(g.bagOp({...iron,action:'move',pocket:true,x:5,y:0}));
  assert.equal(I.load(g.pack())-I.load(base),iron.n*I.spec.iron.g*.15);
  const pocket=g.pack().items.filter(i=>i.pocket);
  assert(g.bagOp({action:'change',type:'trail'}));
  assert.deepEqual(g.pack().items.filter(i=>i.pocket),pocket);
  assert(g.bagOp({action:'change',type:'none'}));
  assert.deepEqual(g.pack().items,pocket);
  assert.equal(I.load(g.pack()),I.grams(g.pack()));
  assert.equal(g.own.storage.wood,14);
  assert(!g.bagOp({action:'withdraw',k:'wood'}));
  assert(!g.bagOp({...iron,action:'move',x:0,y:0,pocket:false}));
  check(g);assert.deepEqual(Game.create().pack(),g.pack());
  assert(g.bagOp({action:'change',type:'survey'}));
  assert.deepEqual(g.pack().items,pocket);check(g)
});

test('armor only fits its own slot, contributes full weight and is retained when the pack comes off',()=>{
  const g=island();
  assert(g.award({helmet:1,armor:1}));
  const first=I.load(g.pack());
  assert(!g.bagOp({action:'wear',slot:'head',id:item(g,'armor').id}));
  for(const [slot,k] of Object.entries(I.gearSlots)){
    assert(g.bagOp({action:'wear',slot,id:item(g,k).id}));
    assert(!item(g,k));assert.equal(g.pack().gear[slot],k);check(g)
  }
  assert.equal(I.load(g.pack()),first+(850+2600)*.15);
  assert.equal(I.defense(g.pack()),30);
  assert.deepEqual(Game.create().pack(),g.pack());
  assert(g.bagOp({action:'change',type:'none'}));
  assert(!g.bagOp({action:'wear',slot:'body'}));
  assert.equal(I.defense(g.pack()),30);
  assert(g.bagOp({action:'change',type:'canvas'}));
  assert(g.bagOp({action:'wear',slot:'body',position:{x:3,y:4,rot:true}}));
  assert.equal(I.defense(g.pack()),10);
  assert(item(g,'armor').rot);check(g);
  g.start(map);g.tick(1/60,{});assert.equal(g.p.defense,10)
});

test('reordered presets migrate to empty slots once, without losing gear or hand-picked bindings',()=>{
  const s=World.initial();
  s.belt=['weapon','block','pick','hoe','seed','water','hammer','med','carry'];
  s.weapon='sword';
  s.raidBelt=['bow','sword','gun','med'];
  s.raidExtra=['saber','maul','spear','staff','elixir','vigor','stoneSkin','manaPotion'];
  s.raidAuto=['1','3','4','5','6'];
  I.prepare(s);
  assert.deepEqual(s.belt,['block','pick','hoe','seed','water','hammer','carry']);
  assert.deepEqual([...s.raidBelt,...s.raidExtra],Array(12).fill(null));
  assert.equal(s.weapon,'unarmed');assert.equal(s.bag.sword,1);
  assert.equal(new Set([...I.keys.belt,...I.keys.raidBelt]).size,11);
  s.raidBelt=['bow','sword','gun','med'];
  assert.deepEqual(Game.decode(structuredClone(s)).raidBelt,s.raidBelt);
  const custom=World.initial();
  custom.raidBelt=['rapier','sword','greatsword',null];
  I.prepare(custom);
  assert.deepEqual(custom.raidBelt,['rapier','sword','greatsword',null])
});

test('an empty pack can depart, return and reload without duplicating the stored starter sword',()=>{
  const g=island();
  assert(g.bagOp({...item(g,'sword'),action:'move',x:0,y:5,pocket:false}));
  assert(g.bagOp({action:'change',type:'none'}));
  for(const i of [...g.pack().items])assert(g.bagOp({action:'store',id:i.id}));
  assert.equal(g.own.weapon,'unarmed');
  const h=Game.create();
  assert.equal(h.pack().items.length,0);assert.equal(h.own.storage.sword,1);
  h.start(map);h.tick(.02,{attack:true});
  assert.equal(h.run.c.hands[0].swing.weapon,'unarmed');
  h.finish(true,'test');check(h);
  assert(h.bagOp({action:'withdraw',k:'sword'}));
  assert(h.bagOp({action:'equip',k:'sword'}));
  assert.equal(h.own.storage.sword,0);assert.equal(h.own.bag.sword,1);check(h)
});

function packPanel(g){
  const listeners={};
  require('../src/pack-ui.js');
  global.addEventListener=()=>{};
  const ui={classList:{contains:k=>k==='packing'},querySelector:q=>q==='[data-model]'?null:{style:{},classList:{add(){}}},
    addEventListener:(k,fn)=>listeners[k]=fn};
  const bar=PackUI(g,ui,{render(){},notice(){},ico:k=>'['+k+']',btn:t=>t,esc:t=>t});
  delete global.addEventListener;
  const click=(dataset,shiftKey=false)=>listeners.click({shiftKey,preventDefault(){},stopPropagation(){},
    target:{closest:()=>({dataset,closest:()=>({dataset:{zone:'main'}})})}});
  bar.reset();
  return {bar,listeners,click}
}

test('raid shortcuts accept exact weapons, materials, gear and potions and can all be cleared',()=>{
  const g=island(),s=g.own,{bar,listeners,click}=packPanel(g);
  assert(g.bagOp({action:'change',type:'survey'}));
  assert(g.award({gun:1,carbine:1,elixir:1,helmet:1,rapier:1,saber:1,dagger:1}));
  const bind=(k,key)=>{click({object:item(g,k).id});click({belt:key})};
  bar.command('toggleRaid');
  const before=structuredClone(g.pack());
  assert.deepEqual([...s.raidBelt,...s.raidExtra],Array(12).fill(null));
  assert.equal(s.weapon,'unarmed');
  assert(!bar.beltHTML(true).split('bar-raidBelt')[1].includes('['));
  bind('saber','1');bind('rapier','2');bind('dagger','3');
  assert.deepEqual(Game.create().own.raidBelt,['saber','rapier','dagger',null]);
  for(const [key,k] of [['1','saber'],['2','rapier'],['3','dagger']]){
    bar.slot(key);bar.slot(key);assert.equal(s.weapon,k)
  }
  bind('saber','2');bind('saber','3');
  assert.deepEqual(s.raidBelt,['saber','saber','saber',null]);
  assert.deepEqual(g.pack(),before);
  bind('carbine','1');bind('gun','2');bind('wood','3');bind('elixir','4');bind('helmet','Z');
  assert.deepEqual(g.pack(),before);
  bar.slot('1');assert.equal(s.weapon,'carbine');
  bar.slot('2');bar.slot('2');assert.equal(s.weapon,'gun');
  bar.slot('3');assert.deepEqual(g.pack(),before);
  assert.deepEqual(Game.create().own.raidBelt,['carbine','gun','wood',null]);
  g.start(map);g.p.hp=5;
  bar.slot('4');assert.equal(g.p.hp,85);assert.equal(s.bag.elixir,0);
  bar.slot('Z');assert.equal(g.pack().gear.head,'helmet');
  click({belt:'1'});click({belt:'Z'});bar.slot('Z');assert.equal(s.weapon,'carbine');
  listeners.contextmenu({preventDefault(){},target:{closest:()=>({dataset:{belt:'Z'}})}});
  assert.equal(s.weapon,'unarmed');assert.equal(s.raidExtra.at(-1),null);
  bar.slot('2');bar.slot('Z');assert.equal(s.weapon,'unarmed');
  bar.slot('2');bar.command('clearRaid');
  assert.equal(s.weapon,'unarmed');
  assert(!bar.beltHTML(true).includes('['));
  g.tick(.02,{attack:true});assert.equal(g.weapon,'unarmed');
  g.finish(true,'test');
  const saved=Game.create().own;
  assert.equal(saved.weapon,'unarmed');assert([...saved.raidBelt,...saved.raidExtra].every(k=>k===null));
  bar.slot('2');assert.equal(s.weapon,'unarmed');
  assert.deepEqual(s.belt,I.home);check(g)
});

test('Shift-click chooses the visible destination, merges stacks and preserves personal deposits',()=>{
  const g=island(),{bar,click}=packPanel(g);
  const shift=(i,source=i.pocket?'pocket':'main')=>click({source,object:i.id},true);
  shift(item(g,'iron'));assert(item(g,'iron').pocket);
  shift(item(g,'iron'));assert(!item(g,'iron').pocket);check(g);
  bar.command('stock');
  shift(item(g,'wood'));assert.equal(g.own.storage.wood,14);
  click({stock:'wood'},true);assert.equal(g.own.bag.wood,14);check(g);
  bar.reset();g.start(map);
  chest(g,{wood:10});g.interact();bar.search();bar.update(.2);
  shift(g.container.grid.items[0],'box');
  assert.equal(g.run.loot.wood,10);
  assert.deepEqual(g.pack().items.filter(i=>i.k==='wood').map(i=>i.n),[20,4]);
  bar.search();shift(item(g,'wood'));
  assert.equal(g.container.goods.wood,20);assert.equal(g.own.bag.wood,4);
  assert(!g.run.loot.wood);check(g);
  bar.search();shift(g.container.grid.items[0],'box');
  assert.equal(g.own.bag.wood,14);assert.equal(g.run.loot.wood,10);check(g)
});

test('quick transfer fits partial stacks, rotates when needed and respects net weight',()=>{
  const bag=I.insert(I.empty('none'),{iron:12,pass:5}).pack;
  const box=I.insert(I.empty('box'),{iron:10}).pack;
  const op={...box.items[0],quick:true};
  const moved=I.transfer(box,bag,op);
  assert.equal(moved.n,3);assert.equal(moved.rest.items[0].n,7);
  assert.equal(I.totals(moved.pack).iron,15);
  assert(I.transfer(moved.rest,moved.pack,{...op,n:7}).error);
  const rotated=I.quickInsert(I.empty('none'),'vase',1);
  assert(rotated.pack.items[0].rot);assert(I.valid(rotated.pack));
  const full=I.insert(I.empty('trail'),{stone:120}).pack;
  const partial=I.quickInsert(full,'stone',20,full.items[0].id);
  assert.equal(partial.n,5);assert.equal(I.totals(partial.pack).stone,120);
  assert(I.valid(partial.pack));assert.equal(I.load(partial.pack),29925)
});

test('quick loot is capped by the teammate’s available stack space and rejects a stale repeat',()=>{
  const g=island();g.start(map);
  g.peer=g.actor(g.p.x,g.p.z);
  g.coop={cargo:I.insert(I.empty('none'),{iron:13,pass:5}).pack};
  chest(g,{iron:9});g.interact();
  const op={action:'take',quick:true,key:g.container.key,rev:g.container.rev,
    id:g.container.grid.items[0].id,k:'iron',n:9};
  assert.equal(g.takeLoot(op),2);
  assert(!g.takeLoot(op));
  assert.equal(g.container.goods.iron,7);assert.equal(g.run.loot.iron,2);
  assert.equal(I.totals(g.coop.cargo).iron,15);check(g)
});

test('a chest remembers rotated and split stacks, returned supplies and empty cells',()=>{
  const g=island();g.start(map);
  const o=chest(g,{iron:2});g.interact();
  const iron=item(g,'iron');
  assert.equal(g.takeLoot(request(g,'iron',2,iron.x,iron.y)),2);assert(o.used);
  g.container=null;g.interact();assert.equal(g.container.grid.items.length,0);
  const put={...request(g,'iron',4,2,2),action:'put',id:iron.id};
  assert.equal(g.takeLoot(put),4);
  assert(!g.run.loot.iron);assert.equal(g.own.bag.iron,1);
  assert(!g.takeLoot(put));assert(!o.used);
  assert(!g.takeLoot({...request(g,'sword',1,0,0),action:'put',id:item(g,'sword').id}));
  const wood=item(g,'wood');
  assert(!g.takeLoot({...request(g,'wood',7,5,5),action:'put',id:wood.id}));
  assert.equal(g.takeLoot({...request(g,'wood',7,1,0),action:'put',id:wood.id}),7);
  assert.equal(g.own.bag.wood,7);check(g);
  const id=g.container.grid.items.find(i=>i.k==='wood').id;
  assert.equal(g.takeLoot({...request(g,'wood',3,5,4,true),id,action:'sort'}),3);
  const snapshot=structuredClone(g.container);
  g.container=null;g.interact();assert.deepEqual(g.container,snapshot);
  const split=g.container.grid.items.find(i=>i.rot);
  assert.deepEqual([split.n,split.x,split.y],[3,5,4]);
  assert.equal(g.takeLoot({...request(g,'wood',3,wood.x,wood.y),id:split.id}),3);
  assert.equal(g.own.bag.wood,10);assert(!g.run.loot.wood);
  assert.equal(g.takeLoot({...request(g,'iron',4,5,0),pocket:true}),4);
  assert.equal(g.own.bag.iron,3);assert.equal(g.run.loot.iron,2);
  assert(I.valid(o.grid,{wood:4},true));check(g);
  g.finish(false,'test');check(g);
  assert.equal(g.own.bag.iron,3);assert.equal(g.own.bag.wood,10)
});

test('overweight pickup and crafting failures preserve the source and all ingredients',()=>{
  const g=island();
  assert(g.award(World.recipes.smithy));
  g.tool='hammer';g.build='smithy';g.work({x:-2,z:1,y:0});
  assert(g.has('smithy'));
  for(const k of ['stoneArrow','bow']){
    assert(g.award(World.skills[k].cost));g.action('learn',k);
    assert(World.knows(g.own,k));
  }
  assert(g.award({stone:66,herb:1}));
  const before=structuredClone(g.own);
  let message;
  g.notice=text=>message=text;
  g.action('craft','bow');
  assert.match(message,/负重/);
  assert.deepEqual(g.own,before);
  const rock=g.own.objects.find(o=>o.kind==='rock');at(g,rock);
  g.interact(rock);
  assert.deepEqual(g.own,before);
  g.start(map);
  const box=chest(g,{iron:2,med:1});
  g.interact();assert(!box.used);assert.deepEqual(g.run.loot,{});
  assert(!g.takeLoot(request(g,'iron',2,0,4)));
  assert.deepEqual(g.container.goods,{iron:2,med:1});
  const d={x:g.p.x,z:g.p.z,loot:{core:1}};
  g.run.drops.push(d);g.tick(.02,{});
  assert(g.run.drops.includes(d));check(g);
  g.finish(false,'test');check(g);
  assert.deepEqual(g.own.bag,before.bag);
  assert(g.bagOp({action:'store',id:item(g,'stone').id}));
  g.action('craft','bow');
  assert.equal(g.own.bag.bow,1);check(g)
});

test('opening, choosing quantities, rotating, reopening and looting leave the map template unchanged',()=>{
  const g=island();g.start(map);
  const o=chest(g,{wood:9,med:4,core:1});
  const before=structuredClone(g.pack());
  const pages=[];g.menu=page=>pages.push(page);
  g.interact();assert.equal(pages.at(-1),'search');
  assert.deepEqual(g.pack(),before);assert.deepEqual(g.run.loot,{});
  const move=request(g,'wood',3,5,4,true);
  for(const bad of [{x:6},{x:2,y:0},{k:'gun'},{n:10},{n:0},{n:-1},{n:1.5},{key:0},{rot:0}]){
    assert(!g.takeLoot({...move,...bad}));check(g)
  }
  assert.deepEqual(g.pack(),before);assert.deepEqual(g.container.goods,o.loot);
  assert.equal(g.takeLoot(move),3);
  assert.equal(g.pack().items.at(-1).rot,true);
  assert.deepEqual(g.run.loot,{wood:3});
  assert(!g.takeLoot(move),'stale revision must not repeat a transfer');
  g.container=null;g.interact();
  assert.deepEqual(g.container.goods,{wood:6,med:4,core:1});
  const med=item(g,'med');
  assert.equal(g.takeLoot({...request(g,'med',4,med.x,med.y),pocket:true}),2);
  assert.equal(g.container.goods.med,2);
  assert(!g.takeLoot({...request(g,'med',1,med.x,med.y),pocket:true}));
  assert(!o.used);assert.deepEqual(o.loot,{wood:9,med:4,core:1});check(g);
  const stale=request(g,'core',1,1,4);
  at(g,g.w.exit);assert(!g.takeLoot(stale));
  g.finish(true,'test');check(g);
  assert.equal(g.own.bag.wood,17);assert.equal(g.own.bag.med,5);
  assert(!g.own.bag.core)
});

test('no room keeps the entire chest and can be retried after putting down loot',()=>{
  const g=island();
  g.start(map);
  const first=chest(g,{pass:26});
  g.interact();placeContents(g);assert(first.used);check(g);
  const next=g.w.objects.find(o=>o.kind==='crate'&&!o.used);
  next.loot={med:1,wood:1,iron:1,lens:1};at(g,next);
  g.interact();assert(!next.used);assert.deepEqual(g.run.loot,{pass:26});check(g);
  assert(!g.takeLoot(request(g,'lens',1,2,4)));
  assert(g.bagOp({action:'leave',id:item(g,'pass').id}));
  assert.equal(g.run.loot.pass,25);
  assert(g.run.drops[0].manual);
  assert.equal(g.find(),next);
  g.interact();placeContents(g);assert(next.used);check(g);
  g.finish(true,'test');
  assert.equal(g.own.bag.pass,25);
  assert.equal(g.own.bag.med,4);
  assert(g.own.blueprints.includes('lens'));check(g)
});

test('medicine follows the chosen stack and belt shortcuts never duplicate its contents',()=>{
  const g=island();
  const first=item(g,'med');
  const id=g.bagOp({...first,action:'move',x:4,y:4,n:1,pocket:false});
  assert(Number.isInteger(id));
  g.p.hp=10;g.heal(false,first.id);
  assert.equal(g.own.bag.med,2);
  assert.equal(g.pack().items.find(i=>i.id===id).n,1);
  assert.equal(item(g,'med').n,1);check(g);
  g.start(map);g.p.hp=20;
  g.heal(false,id);assert(!g.pack().items.some(i=>i.id===id));
  g.finish(false,'test');
  assert.equal(g.own.bag.med,1);check(g)
});

test('workers deliver to storage while the player is away without changing the travelling load',()=>{
  const g=island();
  g.own.friends.push({skin:1,job:'wood'});
  g.own.clock=39.99;g.start(map);
  const carried=structuredClone(g.pack());
  g.tick(.03,{});
  assert.deepEqual(g.pack(),carried);
  assert.equal(g.own.storage.wood,2);check(g);
  g.finish(true,'test');check(g)
});

test('two archers cannot spend the same recovered arrow or draw from island storage',()=>{
  const g=island();
  g.own.storage.ironArrow=2;
  assert(g.award({bow:1}));g.action('equip','bow');
  g.peer=g.visitor();
  g.coop={bag:{bow:1},pack:I.insert(I.empty(),{bow:1}).pack,learned:[],weapon:'bow'};
  g.start(map);
  g.remote={attack:true};
  g.tick(.01,{attack:true});assert.equal(g.run.c.shots.length,0);
  chest(g,{stoneArrow:1});g.interact();placeContents(g);
  assert.equal(I.totals(g.coop.cargo).stoneArrow,1);
  g.tick(.01,{attack:true});
  assert.equal(g.run.c.shots.length,1);
  assert.equal(g.run.loot.stoneArrow,0);
  assert(!I.totals(g.coop.cargo).stoneArrow);assert.equal(g.own.storage.ironArrow,2);
  check(g)
});

test('a fanbow can combine carried and shared arrows, with no partial payment by the second shooter',()=>{
  const g=island(),gear={fanbow:1,ironArrow:1};
  assert(g.award(gear));g.action('equip','fanbow');
  g.peer=g.visitor();
  g.coop={bag:{...gear},pack:I.insert(I.empty(),gear).pack,learned:[],weapon:'fanbow'};
  g.start(map);
  chest(g,{stoneArrow:3});g.interact();placeContents(g);
  g.remote={attack:true};
  g.tick(.01,{attack:true});
  assert.equal(g.run.c.shots.length,3);assert.equal(g.peer.attack,0);
  assert.equal(g.own.bag.ironArrow,0);assert.equal(g.coop.bag.ironArrow,1);
  assert.equal(g.run.loot.stoneArrow,1);
  assert(I.valid(g.coop.cargo,{...gear,stoneArrow:1}));
  assert(I.valid(g.coop.pack,gear));check(g)
});

test('field supplies can be consumed, put down and retrieved without duplication',()=>{
  const g=island();
  g.bagOp({action:'store',id:item(g,'med').id});
  g.bagOp({action:'store',id:item(g,'ammo').id});
  assert(g.award({gun:1}));
  g.action('equip','gun');
  g.start(map);
  const box=chest(g,{med:2,ammo:5});
  g.interact();placeContents(g);assert(box.used);
  g.p.hp=10;g.heal();
  g.tick(1/60,{attack:true});
  assert.equal(g.p.hp,55);
  assert.equal(g.run.loot.med,1);
  assert.equal(g.run.loot.ammo,4);check(g);
  assert(g.bagOp({action:'leave',id:item(g,'med').id}));
  g.tick(.03,{});assert.equal(g.run.drops.length,1);
  assert.equal(g.find()?.kind,'dropped');
  g.interact();assert.equal(g.run.drops.length,1);placeContents(g);check(g);
  assert.equal(g.run.drops.length,0);
  g.finish(true,'test');check(g);
  assert.equal(g.own.bag.med,1);
  assert.equal(g.own.bag.ammo,4)
});
