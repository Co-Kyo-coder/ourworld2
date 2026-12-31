'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {island}=require('./game-fixture.cjs').install({persist:true});
require('../src/pack-ui.js');
const I=Inventory;
const sample=(k='hunterRing',quality=4,draw=0)=>I.rollAccessory(k,quality,()=>draw);
const withItem=(pack,i)=>I.insert(pack,{[i.k]:1},i).pack;
const line=(k,stat,value)=>({k,n:1,quality:1,affixes:[{stat,value}]});
const equip=(p,i,slot='acc1')=>I.wear(withItem(p,i),slot,p.next).pack;

test('all 35 accessories use distinct random lines, signed rolled values and one gold star',()=>{
  assert.equal(Object.keys(World.accessories).length,35);
  for(const k of Object.keys(World.accessories)){
    assert.equal(I.spec[k].stage,World.accessories[k].stage??1);
    assert.equal(I.spec[k+'Plan'].stage,I.spec[k].stage);
    assert.equal(I.spec[k].max,1);
    assert(I.rank(k+'Plan')>=3);
    for(const [q,count] of [0,1,2,3,3].entries()){
      for(const draw of [0,.14999,.15,.99999]){
        const i=sample(k,q,draw);
        assert(I.validAccessory(i));
        assert.equal(i.affixes.length,count);
        assert.equal(new Set(i.affixes.map(a=>a.stat)).size,count);
        assert.equal(i.affixes.filter(a=>a.boost).length,Number(q===4));
        assert(i.affixes.every(a=>Math.sign(a.value)===(draw<.15?-1:1)));
        assert.equal(I.damageBonus(i),0);assert.equal(I.durability(i),undefined)
      }
    }
  }
  assert.deepEqual(sample().affixes[0],{stat:'hp',value:-6,boost:true});
  assert.throws(()=>sample('hunterRing',I.red));
  assert.throws(()=>sample('sword',2))
});

test('composites grant each base effect but never consume a base slot or inflate the bag tally',()=>{
  let n=0;
  for(const [id,{make}] of Object.entries(World.accessories)){
    const parts=Object.keys(make).filter(World.isAccessory);
    if(!parts.length)continue;
    assert.equal(parts.length,2);
    n++;
    let pack=equip(I.empty(),line(id,'energy',4));
    for(const [j,k] of parts.entries()){
      assert(World.hasAccessory(pack,k));
      assert(!World.wearing(pack,k));
      assert.equal(World.carriedMaterial({pack,bag:I.totals(pack)},k),0);
      pack=equip(pack,line(k,'energy',4),I.accessorySlots[j+1]);
      assert(World.wearing(pack,k));
      assert.equal(World.carriedMaterial({pack,bag:I.totals(pack)},k),0)
    }
    assert.equal(World.bonus(pack,'energy'),12);
    assert(I.valid(pack,I.totals(pack)))
  }
  assert.equal(n,8)
});

test('nurse pin decay survives repeated healing, while casting and evacuation wards have independent caps',()=>{
  const p={maxHp:200};
  World.addWard(p,'pinWard',80);
  World.tickWard(p,1.75);
  World.addWard(p,'pinWard',40);
  World.addWard(p,'tideWard',99);
  World.addWard(p,'ticketWard',40);
  assert.deepEqual([p.pinWard,p.tideWard,p.ticketWard,p.ward],[100,60,40,200]);
  World.tickWard(p,.25);
  assert.equal(p.pinWard,99);
  assert.equal(World.absorbWard(p,35),0);
  assert.equal(p.ticketWard,5);
  World.tickWard(p,3.75);
  assert.deepEqual([p.pinWard,p.tideWard,p.ticketWard,p.ward],[98,60,0,158]);
  p.maxHp=100;World.tickWard(p,0);
  assert.deepEqual([p.pinWard,p.tideWard,p.ward],[50,30,80]);
  World.tickWard(p,100);
  assert.deepEqual([p.pinWard,p.tideWard,p.ward],[0,30,30]);
  assert.equal(World.absorbWard(p,31),1);
  assert.equal(p.ward,0)
});

test('invalid equipment data does not enter the pack or allow a duplicate same-name slot',()=>{
  const i=sample(),p=equip(I.empty(),i);
  assert(I.valid(p,{hunterRing:1}));
  for(const affixes of [
    [],[{stat:'hp',value:0}],[{stat:'load',value:599}],[{stat:'coins',value:3}],
    [{stat:'hp',value:3},{stat:'hp',value:4}],
    [{stat:'hp',value:5,boost:true},{stat:'speed',value:2},{stat:'defense',value:1}]
  ]){
    const bad={...i,affixes,quality:affixes.length===3?4:Math.max(1,affixes.length)};
    assert(!I.validAccessory(bad));
    assert(!withItem(I.empty(),bad))
  }
  const duplicate=withItem(p,i);
  assert(!I.wear(duplicate,'acc2',2).pack);
  assert(!I.wear(duplicate,'acc7',2).pack);
  const forged=I.copy(duplicate);
  forged.accessories.acc2=forged.items.pop();
  assert(!I.valid(forged));
  const collision=I.copy(duplicate);
  collision.items[0].id=collision.accessories.acc1.id;
  assert(!I.valid(collision));
  assert(!I.valid({...p,type:'box'},null,true));
  assert(!I.valid({...p,accessories:{acc7:p.accessories.acc1}}));
  assert(!I.valid({...p,accessories:{acc1:{...i,id:1,quality:3}}}))
});

test('six slots replace, move, unequip and retain their unique copy and shared IDs',()=>{
  let p=I.empty();
  for(const [n,k] of Object.keys(World.accessories).slice(0,6).entries()){
    p=equip(p,sample(k,3),I.accessorySlots[n]);
    assert(I.valid(p))
  }
  assert.equal(I.accessorySlot(p,'knifeBadge'),undefined);
  p=withItem(p,sample('hunterRing',4,.9));
  p.items[0].shared=22;
  const old=structuredClone(p);
  const swap=I.wear(p,'acc1',7).pack;
  assert.deepEqual(p,old);
  assert.equal(swap.accessories.acc1.shared,22);assert(!swap.items[0].shared);
  assert.equal(swap.items[0].id,1);assert.deepEqual(swap.items[0].affixes,old.accessories.acc1.affixes);
  const moved=I.wear(swap,'acc5','acc1').pack;
  assert.equal(moved.accessories.acc5.shared,22);
  assert.equal(moved.accessories.acc1.id,5);
  assert(!I.wear(moved,'acc5',null,{x:0,y:0}).pack);
  const back=I.wear(moved,'acc5',null,{x:2,y:0,pocket:true}).pack;
  const current=back.items.find(i=>i.id===7);
  assert.equal(current.shared,22);assert.equal(current.quality,4);
  assert.deepEqual(current.affixes,old.items[0].affixes);
  assert(I.valid(back,I.totals(old)));
  assert.deepEqual(I.wear(back,'acc5',7).pack,moved)
});

test('transfer and shift-click keep the original rolled values and ignore supplied client values',()=>{
  const source=sample('runShoes'),grid=withItem(I.storeGrid(),source);
  const op={...grid.items[0],quality:0,affixes:[],shared:101};
  const direct=I.transfer(grid,I.empty(),{...op,action:'wear'});
  assert.equal(direct.slot,'acc1');
  assert.equal(direct.id,direct.pack.accessories.acc1.id);
  assert.deepEqual(direct.pack.accessories.acc1.affixes,source.affixes);
  assert(!direct.pack.accessories.acc1.shared);assert(!direct.rest.items.length);
  assert(!I.transfer(grid,direct.pack,{...op,action:'wear'}).pack);
  for(const quick of [true,false]){
    let p=I.transfer(grid,I.empty(),{...op,quick}).pack;
    assert.deepEqual(p.items[0].affixes,source.affixes);
    p=I.quickInsert(p,'runShoes',1,p.items[0].id).pack;
    assert(p.items[0].pocket);
    assert.deepEqual(p.items[0].affixes,source.affixes);
    p=I.transfer(p,I.bagGrid('canvas'),{...op,quick,pocket:false}).pack;
    assert(I.valid(p,null,true));
    const carried=I.swapBag(I.empty('none'),p).pack;
    assert.deepEqual(carried.items[0].affixes,source.affixes);
    const copy=I.copy(carried);copy.items[0].affixes[0].value=0;
    assert(I.valid(carried));assert(!I.valid(copy))
  }
});

test('load ceiling and damage reduction follow only worn affixes, including corrosion',()=>{
  const heavy=line('climbClip','load',1500);
  let p=equip(I.empty(),heavy);
  assert.equal(I.capacity(p),31500);
  p=I.insert(p,{steel:90}).pack;
  assert(I.load(p)>I.limit&&I.valid(p));
  assert(!I.wear(p,'acc1').pack);
  assert(!I.change(p,'survey').pack);
  const partial=I.quickInsert(p,'steel',5);assert.equal(partial.n,2);
  assert(!I.quickInsert(partial.pack,'steel',1).pack);
  assert(!I.wear(withItem(p,line('climbClip','load',-500)),'acc1',p.next).pack);
  const fragile=equip(I.empty(),line('pocketHeater','defense',-2));
  assert.equal(I.defense(fragile),-2);
  assert.equal(I.defense(fragile,{stoneSkin:5}),3)
});

const panel=require('./belt-fixture.cjs');

test('item popover, hotkey, worn detail and bonus summary describe the selected instance',()=>{
  const g=island(),s=g.own,i=sample(),{bar,click,drag}=panel(g);
  s.pack=withItem(I.empty(),i);s.bag=I.totals(s.pack);
  assert.equal(bar.view().match(/data-accessory=/g).length,6);
  click({object:'1'});
  assert.match(bar.view(),/固有效果.*弓弩蓄满/);
  assert.match(bar.view(),/腐蚀涂层/);
  assert.match(bar.view(),/双倍词条/);
  assert.doesNotMatch(bar.view(),/基础伤害/);
  drag(s.pack.items[0],'3');bar.slot('3');
  assert.deepEqual(s.pack.accessories.acc1.affixes,i.affixes);
  bar.command('accessory-acc1');
  const detail=bar.view();
  assert.match(detail,/卸下 pack:unwear/);assert.doesNotMatch(detail,/pack:leave/);
  bar.command('bonus');assert.match(bar.view(),/附加属性合计/);
  bar.command('info');bar.slot('3');assert.equal(s.pack.items[0].id,1);
  click({object:'1'});bar.command('wear');
  bar.command('accessory-acc1');bar.command('unwear');
  assert.equal(s.pack.items[0].id,1);
  assert.deepEqual(Game.decode(structuredClone(s)).pack,s.pack)
});

test('inspecting a duplicate accessory and then its worn slot never replaces the equipped copy',()=>{
  const g=island(),{bar,click}=panel(g);
  const p=withItem(equip(I.empty(),sample()),sample('hunterRing',1));
  Object.assign(g.own,{pack:p,bag:I.totals(p)});
  const before=I.copy(p);
  click({object:String(p.items[0].id)});
  assert.doesNotMatch(bar.view(),/替换同名饰品|pack:wear\b|pack:moveItem/);
  bar.command('accessory-acc1');
  assert.match(bar.view(),/pack:unwear/);
  assert.deepEqual(g.pack(),before)
});

test('search animation uses signed search speed from the equipped item',()=>{
  for(const value of [8,-8]){
    const g=island(),{bar}=panel(g);
    g.own.pack=equip(I.empty(),line('mageSeal','search',value));
    g.container={key:91,rev:1,name:'箱子',grid:I.insert(I.empty('box'),{wood:1}).pack};
    assert.match(bar.search(),/data-hidden-id/);bar.update(.15);
    assert.equal(bar.search().includes('data-hidden-id'),value<0)
  }
});

const map={...require('../maps/01-snowpost.json'),enemies:[]};
test('floor drops round-trip through a save, extraction preserves worn items and a wipe removes them',()=>{
  const g=island(),item=sample('runShoes');
  assert(g.award({runShoes:1},{},false,item));
  const found=h=>h.pack().items.find(i=>i.k===item.k);
  assert(g.bagOp({action:'leave',id:found(g).id,k:item.k,n:1}));
  assert.deepEqual(g.groundDrops()[0].affixes,item.affixes);
  const h=Game.create();
  assert.deepEqual(h.groundDrops()[0].affixes,item.affixes);
  h.useNearby();
  assert.deepEqual(found(h).affixes,item.affixes);
  h.start(map);
  assert(h.bagOp({action:'wear',slot:'acc3',id:found(h).id}));
  h.finish(true);
  const saved=Game.create();
  assert.deepEqual(saved.pack().accessories.acc3.affixes,item.affixes);
  assert(!World.knows(saved.own,item.k));
  saved.start(map);saved.finish(false,'test');
  const wiped=Game.create();
  assert(!wiped.pack().accessories&&!wiped.own.bag[item.k]);
  assert.equal(wiped.own.log[0].loot[item.k],1)
});

test('a dropped pendant changes hands once, keeping its own affixes and both personal rolls intact',()=>{
  const {tab,link}=require('./coop-fixture.cjs');
  const a=tab(new Map(),{maps:[map],seed:9}),b=tab(new Map(),{maps:[map],seed:17});
  const h=a.g,v=b.g,k='luxPendant';
  const personal=sample(k,1,.87);
  for(const g of [h,v])assert(g.award({[k]:1},{},false,personal));
  const {host,guest,flush}=link(a,b);
  h.start(map);flush();
  const advance=()=>{
    for(let n=0;n<10;n++){
      v.tick(1/60,{});guest(1/60,{});flush();
      h.tick(1/60,{});host(1/60,{});flush()
    }
  };
  const chest=h.w.objects.find(o=>o.kind==='container');
  chest.loot={[k]:1};chest.grades=[4];
  Object.assign(h.p,{x:chest.x,z:chest.z+1,y:h.w.floor(chest.x,chest.z+1)});
  h.interact();
  const {key,rev,grid}=h.container,rolled=structuredClone(grid.items[0].affixes);
  assert.equal(grid.items[0].quality,4);
  assert(h.takeLoot({action:'wear',id:grid.items[0].id,k,n:1,key,rev}));
  advance();
  const shared=g=>g.pack().items.find(i=>i.k===k&&i.shared);
  assert(h.pack().accessories.acc1.shared);assert(!shared(v)&&!v.run.loot[k]);
  assert.deepEqual(structuredClone(h.pack().accessories.acc1.affixes),rolled);
  v.bagOp({action:'wear',slot:'acc5',id:v.pack().items.find(i=>i.k===k).id});advance();
  assert(!v.pack().accessories.acc5.shared);
  h.closeSearch();
  assert(h.bagOp({action:'wear',slot:'acc1'}));
  assert(h.bagOp({action:'leave',k,n:1,id:shared(h).id}));
  advance();
  assert.deepEqual(structuredClone(v.pack().accessories.acc5.affixes),personal.affixes);
  v.bagOp({action:'wear',slot:'acc5'});advance();
  for(const g of [v,h]){
    const copies=g.pack().items.filter(i=>i.k===k);
    assert.equal(copies.length,1);
    assert.deepEqual(structuredClone(copies[0].affixes),personal.affixes)
  }
  const pile=h.groundDrops().find(d=>d.loot[k]);
  assert.deepEqual(structuredClone(pile.grid.items[0].affixes),rolled);
  Object.assign(h.peer,{x:pile.x,z:pile.z,y:pile.y});
  h.interact(null,true);flush();advance();
  assert(!shared(h)&&!h.run.loot[k]);assert.equal(v.run.loot[k],1);
  assert.deepEqual(structuredClone(shared(v).affixes),rolled);
  v.bagOp({action:'wear',slot:'acc4',id:shared(v).id});
  advance();h.finish(true,'test');flush();
  const home=a.ctx.Game.create(),saved=b.ctx.Game.create(),worn=saved.pack().accessories.acc4;
  assert(!home.pack().accessories.acc4);assert.equal(home.own.bag[k],1);
  assert(!worn.shared);assert.equal(worn.quality,4);
  assert.deepEqual(structuredClone(worn.affixes),rolled);
  assert.equal(saved.own.bag[k],2);
  for(const g of [home,saved]){
    assert.deepEqual(structuredClone(g.pack().items.find(i=>i.k===k).affixes),personal.affixes);
    assert(!a.ctx.World.knows(g.own,k))
  }
});
