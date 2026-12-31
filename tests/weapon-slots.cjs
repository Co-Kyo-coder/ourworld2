'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
const I=Inventory;
function equip(pack,id,mount,position){
  const plan=I.mountWeapon(pack,id,mount,position);
  assert(!plan.error,plan.error);
  assert.equal(plan.id,id);
  assert(I.valid(plan.pack,I.totals(pack)));
  return plan.pack
}
function receive(pack,k,mount,n=1,q=0){
  const from=I.insert(I.empty('box'),{[k]:n},q).pack;
  const plan=I.mountFrom(pack,from,from.items[0].id,mount);
  assert(!plan.error,plan.error);
  assert.equal(plan.n,n);
  assert.equal(plan.id,I.mounted(plan.pack,mount).id);
  assert(I.valid(plan.pack));
  assert(I.valid(plan.rest,{},true));
  return plan.pack
}
function loadout(){
  let p=I.insert(I.empty(),{gun:2,rifle:1}).pack;
  p.items[0].quality=4;p.items[0].durability=302;
  p.items[1].durability=11;
  assert.equal(I.load(p),5610);assert.equal(I.cells(p),16);
  return equip(equip(equip(p,1,'main'),2,'off'),3,'sling')
}

test('all weapon types fit either main or sling, only single-handed weapons fit offhand',()=>{
  for(const k of World.weapons){
    const from=I.insert(I.empty('box'),{[k]:1}).pack;
    for(const mount of ['main','off','sling']){
      const {pack,error}=I.mountFrom(I.empty('none'),from,1,mount);
      if(mount==='off'&&World.weaponTags[k][2]==='双手'){
        assert.match(error,/副手/);continue
      }
      assert(I.valid(pack,{[k]:1}),k);
      assert.equal(I.cells(pack),0);
      assert.equal(I.load(pack),I.spec[k].g);
      assert.equal(I.mounted(pack,mount).k,k)
    }
  }
});

test('two copies retain independent stats and switch as a pair without disturbing a full inventory',()=>{
  const p=loadout(),s={};
  assert.equal(I.load(p),6600);
  assert.equal(I.cells(p),0);
  assert.equal(I.at(p,0,0),undefined);
  assert.deepEqual(I.covered(p,{k:'gun',x:0,y:0,rot:false}),[]);
  const full=I.insert(p,{pass:42}).pack,before=I.copy(full);
  I.selectWeapon(s,full,'gun',2);
  assert.deepEqual(s,{weapon:'gun',weaponId:1,offhand:'gun',offhandId:2,weaponGroup:'waist'});
  I.selectGroup(s,full,'sling');
  assert.deepEqual(s,{weapon:'rifle',weaponId:3,weaponGroup:'sling'});
  I.selectGroup(s,full,'waist');
  assert.equal(I.equipped(full,'gun',s.weaponId).durability,302);
  assert.equal(I.equipped(full,'gun',s.offhandId).durability,11);
  I.selectWeapon(s,full,'unarmed');
  assert.deepEqual(s,{weapon:'unarmed'});
  assert.deepEqual(full,before);
  assert.equal(I.depositItems(full,s,I.storeGrid()).length,42);
  assert.equal(I.cells(full,false),36);
  assert.equal(I.cells(full,true),6);
  assert(I.valid(full,{gun:2,rifle:1,pass:42}));
  const larger=I.insert(I.change(full,'survey').pack,{pass:12}).pack;
  assert.equal(larger.items.length,57);assert(I.valid(larger))
});

test('replacing both hands uses the vacated cells and never drops either old item',()=>{
  let p=I.insert(I.empty(),{rifle:1,pass:34}).pack;
  p=receive(receive(p,'gun','main'),'gun','off');
  const before=I.copy(p),next=equip(p,1,'main');
  assert.deepEqual(p,before);
  assert.equal(I.mounted(next,'main').k,'rifle');
  assert(!I.mounted(next,'off'));
  assert.equal(I.cells(next),42);
  assert.match(I.mountWeapon(next,I.equipped(next,'gun').id,'off').error,/双手/);
  assert.match(I.mountWeapon(next,1,null).error,/空间/);
  const box=I.insert(I.empty('box'),{anchor:1}).pack;
  assert.match(I.mountFrom(p,box,1,'main').error,/空间/);
  assert.deepEqual(p,before);
  assert.equal(box.items.length,1);
  assert.equal(I.mounted(equip(p,I.mounted(p,'main').id,'off'),'main').id,I.mounted(p,'off').id)
});

test('two old weapons can use different grids even when the smaller one fits both',()=>{
  const p=I.insert(I.empty(),{pass:42}).pack;
  p.items=p.items.filter(i=>i.pocket?i.x>=2:i.x>=2||i.y>=2);
  const pair=receive(receive(p,'dagger','main'),'gun','off');
  const next=receive(pair,'greatsword','main');
  assert.equal(I.cells(next),42);
  assert(I.equipped(next,'dagger').pocket);
  assert(!I.equipped(next,'gun').pocket);
  assert(!I.mounted(next,'off'))
});

test('direct equip allocates a local ID, trusts only source wear and checks final weight',()=>{
  const p=I.insert(I.empty('none'),{pass:6}).pack,box=I.insert(I.empty('box'),{rifle:1},3).pack;
  Object.assign(box.items[0],{durability:27,personal:true,shared:17});
  const before=I.copy(box),result=I.mountFrom(p,box,1,'sling');
  assert.deepEqual(box,before);
  assert.equal(result.id,7);assert.equal(result.n,1);assert.equal(result.mount,'sling');
  assert.deepEqual(I.mounted(result.pack,'sling'),{id:7,k:'rifle',n:1,rot:false,quality:3,durability:27,mount:'sling'});
  assert(I.valid(result.rest,{},true));
  assert(I.mountFrom(p,result.rest,1,'sling').error);
  const heavy=I.insert(I.empty(),{stone:96,gun:1}).pack,original=I.copy(heavy);
  assert(I.load(heavy)<I.limit);
  assert.match(I.mountWeapon(heavy,I.equipped(heavy,'gun').id,'main').error,/负重/);
  assert.match(I.mountFrom(heavy,box,1,'sling').error,/负重/);
  assert.deepEqual(heavy,original);
  assert.deepEqual(box,before)
});

test('bag removal, sorting and re-equipping keep all three mounts and their IDs',()=>{
  const p=I.insert(loadout(),{wood:3,pass:1}).pack;
  const sorted=I.organize(p,1).pack;
  const {pack,outgoing}=I.swapBag(sorted);
  assert(I.valid(outgoing,{wood:3,pass:1},true));
  assert(I.valid(pack,{gun:2,rifle:1}));
  assert.equal(pack.type,'none');
  assert.equal(I.load(pack),6600);
  const restored=I.swapBag(pack,outgoing).pack;
  assert(I.valid(restored,I.totals(p)));
  for(const mount of ['main','off','sling']){
    assert.deepEqual(I.mounted(pack,mount),I.mounted(p,mount));
    assert.deepEqual(I.mounted(restored,mount),I.mounted(p,mount))
  }
  const swapped=equip(restored,3,'main');
  assert.equal(I.mounted(swapped,'sling').id,1);
  assert(!I.mounted(swapped,'off'));
  assert.equal(I.equipped(swapped,'gun').id,2)
});

test('grid moves, explicit swaps and transfers never copy a weapon mount into a container',()=>{
  const p=loadout();
  const next=equip(p,3,null,{x:1,y:0,rot:true});
  assert.equal(I.at(next,1,0).id,3);
  assert(!I.at(next,1,0).mount);
  assert(I.mountWeapon(p,3,null,{x:5,y:0}).error);
  const quick=I.quickInsert(next,'gun',1,1).pack;
  assert(!I.mounted(quick,'main'));assert(I.valid(quick));
  const moved=I.move(p,{id:1,x:0,y:0,n:1,rot:false}).pack;
  assert(!I.at(moved,0,0).mount);
  const swaps=I.move(moved,{id:2,x:0,y:0,n:1,rot:false,targetId:1});
  assert(I.valid(swaps.pack,I.totals(moved)));
  assert.equal(I.mounted(swaps.pack,'off').id,1);
  assert.equal(I.at(swaps.pack,0,0).id,2);
  const box=I.insert(I.empty('box'),{gun:1}).pack;
  const cross=I.transfer(p,box,{id:1,k:'gun',n:1,x:0,y:0,rot:false,targetId:1});
  assert(I.valid(cross.pack,{gun:1},true));
  assert(I.valid(cross.rest,I.totals(p)));
  assert.equal(I.mounted(cross.rest,'main').id,4);
  assert.equal(I.at(cross.pack,0,0).durability,302);
  const dropped=I.transfer(p,I.empty('box'),{k:'gun',id:2,n:1,quick:true});
  assert(I.valid(dropped.pack,{gun:1},true));
  assert(!I.mounted(dropped.rest,'off'));
  assert.equal(dropped.pack.items[0].durability,11)
});

test('throwing stacks remain separate on each mount through bulk operations and partial moves',()=>{
  let p=receive(receive(I.empty(),'knife','main',5),'knife','off',7);
  assert(!I.canStack(p,'knife'));
  p=I.quickInsert(p,'knife',3).pack;
  p=I.organize(I.insert(p,{knife:4}).pack).pack;
  assert(I.valid(p,{knife:19}));
  assert.equal(I.mounted(p,'main').n,5);assert.equal(I.mounted(p,'off').n,7);
  assert.equal(I.depositItems(p,{},I.storeGrid())[0].n,7);
  const partial=I.move(p,{id:1,n:2,x:2,y:0,rot:false}).pack;
  assert.equal(I.mounted(partial,'main').n,3);
  assert.equal(I.at(partial,2,0).n,2);
  assert(I.valid(partial,I.totals(p)));
  assert(I.take(partial,'knife',3,1));
  const owner={};I.selectGroup(owner,partial,'waist');
  assert.deepEqual(owner,{weapon:'knife',weaponId:2,weaponGroup:'waist'})
});

test('mounts are unique, legal only on weapons and cannot overlap a container or a grid cell',()=>{
  const p=loadout();
  for(const patch of [{mount:'main'},{mount:'unknown'},{x:0,y:0},{pocket:true},{k:'pass',quality:undefined,durability:undefined},{k:'rifle'}]){
    const bad=I.copy(p);
    Object.assign(bad.items[1],patch);
    assert(!I.valid(bad))
  }
  const conflict=I.copy(p);
  conflict.items[0].mount='sling';conflict.items[2].mount='main';
  assert(!I.valid(conflict));
  assert(!I.valid({...p,type:'box'},null,true));
  assert(I.swapBag(I.empty(),{...I.bagGrid('canvas'),items:p.items}).error);
  assert(I.mountWeapon(p,3,'off').error);
  assert(I.mountWeapon(p,2,'waist').error);
  assert(I.mountFrom(p,I.insert(I.empty('box'),{pass:1}).pack,1,'main').error)
});

test('loading an earlier long-blade pairing preserves both copies, quality, durability and other mounts',()=>{
  for(const [primary,second,back] of [['saber','gun','rifle'],['gun','giltSaber','rifle'],['saber','gun',null]]){
    const pack=I.empty();
    for(const [mount,k] of [['main',primary],['off',second],['sling',back]]){
      if(!k)continue;
      const id=pack.next++;
      pack.items.push({id,k,n:1,rot:false,quality:2,durability:10+id,mount})
    }
    assert(!I.valid(pack));
    const items=pack.items.map(({id,k,quality,durability})=>({id,k,quality,durability}));
    const s=I.prepare({...World.initial(),pack,bag:I.totals(pack),weapon:primary,weaponId:1});
    assert(I.valid(s.pack,s.bag));
    assert.equal(s.weapon,primary);assert(!s.offhand);
    assert.equal(I.mounted(s.pack,'sling').k,back||second);
    assert.deepEqual(s.pack.items.map(({id,k,quality,durability})=>({id,k,quality,durability})),items)
  }
});

test('a full early island save delivers a third two-handed weapon once with its original wear',()=>{
  const p=I.insert(I.empty('none'),{pass:6}).pack;
  for(const [mount,k] of [['main','saber'],['off','giltSaber'],['sling','rifle']]){
    p.items.push({id:p.next++,k,n:1,rot:false,quality:1,durability:14,mount})
  }
  const s=I.prepare({...World.initial(),pack:p,bag:I.totals(p),weapon:'saber',weaponId:7});
  assert(I.valid(s.pack,s.bag));assert.equal(s.weaponId,7);
  assert.equal(s.drops.length,1);assert.equal(s.drops[0].loot.giltSaber,1);
  assert.equal(s.drops[0].durability,14);assert.equal(s.drops[0].quality,1);
  assert.equal(Game.decode(JSON.parse(JSON.stringify(s))).drops.length,1)
});

test('save preparation restores both hands and preserves group shortcuts without creating fake items',()=>{
  const p=loadout();
  const s=I.prepare({...World.initial(),pack:p,bag:I.totals(p),weapon:'gun',weaponId:1,
    raidBeltVersion:1,raidBelt:['waist','sling','waist','gun'],raidCopies:{waist:1,gun:2}});
  assert.deepEqual(s.raidBelt,['waist','sling',null,'gun']);
  assert.deepEqual(s.raidCopies,{gun:2});
  assert.equal(s.weaponGroup,'waist');assert.equal(s.offhandId,2);
  assert(!s.bag.waist&&!s.bag.sling);
  const legacy=I.insert(I.empty(),{gun:1}).pack;
  const old=I.prepare({...World.initial(),pack:legacy,bag:I.totals(legacy),weapon:'gun',weaponId:1});
  assert(!old.weaponGroup&&!old.offhandId);
  assert.equal(I.cells(old.pack),4)
});

test('version one migrates personal shortcuts in order and eliminates misplaced mount keys once',()=>{
  assert(Object.isFrozen(I.fixedGroups));
  assert.deepEqual(I.fixedGroups,['waist','sling']);
  const s=Game.create().own,med=s.pack.items.find(i=>i.k==='med');
  Object.assign(s,{raidBeltVersion:1,raidBelt:['med','sword','seed','waist'],
    raidExtra:['wood','sling','stone','waist','sling','iron',null,null],raidCopies:{med:med.id}});
  const migrated=Game.decode(structuredClone(s));
  assert.equal(migrated.raidBeltVersion,2);
  assert.deepEqual(migrated.raidBelt,['waist','sling','seed','med']);
  assert.deepEqual(migrated.raidExtra,['wood','sword','stone',null,null,'iron',null,null]);
  assert.deepEqual(migrated.raidCopies,{med:med.id});
  const again=Game.decode(structuredClone(migrated));
  assert.deepEqual(again.raidBelt,migrated.raidBelt);
  assert.deepEqual(again.raidExtra,migrated.raidExtra);
  assert.deepEqual(again.pack,migrated.pack)
});

test('a full old belt keeps all existing bindings outside slots 1 and 2 and leaves every item intact',()=>{
  const s=Game.create().own;
  const extras=['iron','stone','block','spore','elixir','knife','shell','vigor'];
  Object.assign(s,{raidBeltVersion:1,raidBelt:['sword','med','wood','seed'],raidExtra:extras,
    raidCopies:{med:s.pack.items.find(i=>i.k==='med').id}});
  const migrated=Game.decode(structuredClone(s));
  assert.deepEqual(migrated.raidBelt,['waist','sling','wood','seed']);
  assert.deepEqual(migrated.raidExtra,extras);
  assert(!migrated.raidCopies?.med);
  assert.deepEqual(migrated.pack,s.pack)
});
