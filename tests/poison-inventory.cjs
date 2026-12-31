'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
const I=Inventory;
const item=(p,k)=>p.items.find(i=>i.k===k);
const coat=(p,k)=>I.coat(p,item(p,'poisonPotion').id,item(p,k).id);

test('bottles are one-handed throwing weapons with potion tags, fixed grade and no wear',()=>{
  const k='poisonPotion',{group,w,h,g,max,tags}=I.spec[k];
  assert.deepEqual([group,w,h,g,max],['weapon',1,1,180,5]);
  for(const tag of ['武器','远程','炼金','单手','投掷物','药品','特殊药品','药水'])assert(tags.includes(tag),tag);
  assert(World.weapons.includes(k)&&World.potions.includes(k)&&World.throwable(k));
  assert(!World.isKnife(k)&&!World.recoverable(k)&&!World.armory[k]);
  assert(!I.graded(k)&&!I.uniqueItem(k));
  const p=I.insert(I.empty(),{poisonPotion:7,sword:1},4).pack;
  const [first,second,blade]=p.items;
  assert.deepEqual([first.n,second.n],[5,2]);
  assert.equal(I.rank(k,first),1);
  assert.equal(I.damageBonus(first),0);
  assert.equal(first.durability,undefined);
  assert.equal(first.quality,undefined);
  for(const mount of ['main','off','sling']){
    const worn=I.mountWeapon(p,second.id,mount).pack;
    const {pack}=I.coat(worn,second.id,blade.id);
    assert(I.valid(pack,{poisonPotion:6,sword:1}));
    assert.equal(I.mounted(pack,mount).n,1);
    assert.equal(item(pack,k).n,5);
    assert.equal(item(pack,'sword').coating,World.poison.attacks)
  }
  const state=I.prepare({...World.initial(),pack:p,bag:I.totals(p),raidBeltVersion:1,raidBelt:[k],raidCopies:{[k]:second.id}});
  assert.deepEqual(state.raidBelt,['waist','sling',k,null]);
  assert.equal(state.raidCopies[k],second.id)
});

test('one bottle coats a whole stack or a mounted blade and never replaces an active coating',()=>{
  let p=I.insert(I.empty(),{dagger:1,knife:20,stoneArrow:36,ironArrow:12,blastArrow:4},3).pack;
  p=I.mountWeapon(p,item(p,'dagger').id,'main').pack;
  p=I.place(p,'poisonPotion',5,0,0,false,true).pack;
  Object.assign(item(p,'dagger'),{durability:37,shared:12});
  for(const k of ['dagger','knife','stoneArrow','ironArrow','blastArrow']){
    const before=I.copy(p),target=item(p,k),{pack,error}=coat(p,k);
    assert(!error,error);
    assert.deepEqual(p,before);
    assert.deepEqual(item(pack,k),{...target,coating:k==='dagger'?World.poison.attacks:1});
    const counts=I.totals(p);
    counts.poisonPotion--;
    assert(I.valid(pack,counts));
    if(counts.poisonPotion){
      if(k==='dagger')item(pack,k).coating=2;
      assert.match(coat(pack,k).error,/已经附毒/);
      assert.equal(item(pack,'poisonPotion').n,counts.poisonPotion)
    }
    p=pack
  }
  assert(!item(p,'poisonPotion'));
  assert.equal(I.mounted(p,'main').coating,2);
  assert.deepEqual(I.copy(p),p)
});

test('invalid sources, unsupported targets and invalid coating counters are rejected',()=>{
  const p=I.insert(I.empty(),{poisonPotion:1,knife:1,gun:1,bow:1,ammo:1,wood:1,sword:1,stoneArrow:2}).pack;
  const before=I.copy(p),id=item(p,'knife').id;
  for(const k of ['gun','bow','ammo','wood','poisonPotion'])assert(coat(p,k).error);
  assert(I.coat(p,id,id).error);
  assert(I.coat(p,1,999).error);
  assert(coat(I.insert(I.storeGrid(),{poisonPotion:1,knife:3}).pack,'knife').error);
  assert.deepEqual(p,before);
  for(const [k,coating] of [['knife',2],['stoneArrow',2],['ammo',1],['gun',1],['sword',World.poison.attacks+1],
    ['sword',0],['sword',-1],['sword',1.5],['sword','1'],['sword',null]]){
    const bad=I.copy(p);
    item(bad,k).coating=coating;
    assert(!I.valid(bad));
    assert(I.insert(I.empty(),{[k]:1},{coating}).error);
    assert(I.quickInsert(I.storeGrid(),k,1,undefined,false,{coating}).error)
  }
});

test('splits and quick moves preserve poison, sorting only merges matching stacks',()=>{
  let p=coat(I.insert(I.empty(),{knife:8,poisonPotion:1},3).pack,'knife').pack;
  const src=item(p,'knife');
  assert.equal(I.stackKey(src),'knife:3:p');
  assert.equal(I.stackKey({k:'knife',quality:3}),'knife:3');
  assert.equal(I.stackKey({k:'ironArrow',coating:1}),'ironArrow:p');
  assert(!I.canStack(p,'knife',{k:'knife',quality:3}));
  assert(I.canStack(p,'knife',src));
  p=I.move(p,{id:src.id,n:3,x:0,y:0,pocket:true,rot:false}).pack;
  const split=p.items.find(i=>i.pocket);
  assert.equal(split.coating,1);
  p=I.insert(p,{knife:4},3).pack;
  const plain=p.items.find(i=>!i.coating);
  assert.match(I.move(p,{id:split.id,n:1,x:plain.x,y:plain.y,rot:false}).error,/附毒/);
  p=I.quickInsert(p,'knife',3,split.id).pack;
  assert.equal(p.items.length,2);
  p=I.place(p,'knife',2,0,2,false,false,{quality:3,coating:1}).pack;
  p=I.insert(p,{knife:5},{quality:1,coating:1}).pack;
  p=I.organize(p,src.id).pack;
  assert(I.valid(p,{knife:19}));
  assert.deepEqual(Object.fromEntries(p.items.map(i=>[I.stackKey(i),i.n])),{'knife:3:p':10,'knife:3':4,'knife:1:p':5});
  assert.equal(p.items.find(i=>i.id===src.id).n,10)
});

test('arrows stay separate through storage, partial transfers, shelf sorting and bag swaps',()=>{
  const p=coat(I.insert(I.empty(),{poisonPotion:1,ironArrow:14}).pack,'ironArrow').pack;
  const {id,k}=item(p,'ironArrow'),shelf=I.insert(I.storeGrid(),{ironArrow:6}).pack;
  assert(I.transfer(p,shelf,{id,k,n:3,quick:true,stackOnly:true}).error);
  assert.match(I.transfer(p,shelf,{id,k,n:3,x:0,y:0,rot:false}).error,/附毒/);
  const move=I.transfer(p,shelf,{id,k,n:9,x:1,y:0,rot:false});
  assert.equal(item(move.rest,k).coating,1);
  assert.equal(item(move.rest,k).n,5);
  const other=I.transfer(move.rest,I.storeGrid(),{id,k,n:5,quick:true});
  const {grids}=I.organizeStores([move.pack,other.pack]);
  assert.equal(grids[0].items.length,2);
  assert.deepEqual(grids[1].items,[]);
  const arrows=grids[0].items.find(i=>i.coating);
  assert.equal(arrows.n,14);
  const bag=I.transfer(grids[0],I.bagGrid('survey'),{id:arrows.id,k,n:14,quick:true});
  const worn=I.swapBag(I.empty('none'),bag.pack).pack;
  assert(I.valid(worn,{ironArrow:14}));
  assert.equal(item(worn,k).coating,1);
  assert.equal(item(I.swapBag(worn).outgoing,k).coating,1)
});

test('direct equip and warehouse transfers retain melee charges, quality and wear but ignore client values',()=>{
  const source={k:'sword',quality:4,coating:3,durability:23};
  const box=I.insert(I.storeGrid(),{sword:1},source).pack;
  const mounted=I.mountFrom(I.empty(),box,1,'main').pack;
  const stowed=I.mountWeapon(mounted,1,null).pack;
  const back=I.transfer(stowed,I.storeGrid(),{id:1,k:'sword',n:1,quick:true,coating:8,durability:100}).pack;
  for(const p of [box,mounted,stowed,back]){
    assert(I.valid(p,{sword:1},p.type==='box'));
    const {k,quality,coating,durability}=item(p,'sword');
    assert.deepEqual({k,quality,coating,durability},source)
  }
});
