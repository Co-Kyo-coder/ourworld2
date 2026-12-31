'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const map={...require('../maps/01-snowpost.json'),enemies:[]};
function client(storage=new Map()){
  const a=tab(storage,{maps:[map]});
  a.g=a.ctx.Game.create(undefined,{resume:true,rescueRandom:()=>0});
  a.net.act=()=>{};
  return a
}
const worn=(g,mount)=>g.pack().items.find(i=>i.mount===mount);
const free=(g,k)=>g.pack().items.find(i=>i.k===k&&!i.mount);
const weaponState=g=>Array.from(g.pack().items).filter(i=>i.mount)
  .map(i=>[i.mount,i.id,i.k,i.quality,i.durability,i.n]);
const appearance=(g,peer=false)=>{
  const m=g.playerGear(peer).mounts;
  return m&&[m.main,m.off,m.sling,m.active,m.offhand]
};
const main={attack:true,tap:true},off={altAttack:true,altTap:true};
function equip(c,keys=['gun','gun','rifle']){
  const g=c.g;
  for(const [index,mount] of ['main','off','sling'].entries()){
    const k=keys[index],knife=c.ctx.World.isKnife(k);
    if(!free(g,k))assert(g.award({[k]:knife?3:1}));
    const item=free(g,k);
    if(!knife)item.durability=30-index*10;
    assert(g.bagOp({action:'mount',id:item.id,k,mount}))
  }
  assert(g.bagOp({action:'group',group:'waist'}));
  return c
}
function session(a,b){
  const {host,guest,flush}=link(a,b),h=a.g,v=b.g;
  function step(local={},remote={}){
    guest(1/60,{...remote});flush();
    h.tick(1/60,{...local});host(1/60,{});flush()
  }
  function idle(n=30){while(n--)step()}
  function sync(){guest(.06,{});flush();host(.06,{});flush()}
  function start(){sync();h.start(map);flush();idle(5)}
  return {h,v,step,idle,sync,start,flush}
}

test('both islands see the same weapons and each player can switch groups independently',()=>{
  const a=equip(client(),['sword','gun','bow']),b=equip(client());
  const {h,v,start,sync,flush,idle}=session(a,b);
  const check=()=>{
    assert.deepEqual(appearance(h,true),appearance(v));
    assert.deepEqual(appearance(v,true),appearance(h))
  };
  sync();check();
  assert.deepEqual(appearance(v,true),['sword','gun','bow','waist','gun']);
  assert.deepEqual(appearance(h,true),['gun','gun','rifle','waist','gun']);
  start();check();
  const before=weaponState(v);
  v.bagOp({action:'group',group:'sling'});flush();idle(6);check();
  assert.equal(h.coop.weapon,'rifle');assert(!v.own.offhand);
  assert.equal(h.own.offhand,'gun');
  v.bagOp({action:'group',group:'waist'});flush();idle(6);check();
  assert.deepEqual(weaponState(v),before);
  assert.equal(h.coop.offhandId,worn(v,'off').id);
  const {id,k}=worn(v,'main');
  v.bagOp({action:'mount',id,k,mount:null});flush();idle(6);check();
  assert.equal(v.own.weaponId,worn(v,'off').id);
  assert(!h.coop.offhand&&!v.own.offhand);
  v.bagOp({action:'mount',id,k,mount:'main'});flush();idle(6);check();
  assert.deepEqual(weaponState(v),before)
});

test('long blades reject offhand requests on the host and put away the second pistol when swapped from the sling',()=>{
  const a=equip(client()),b=equip(client(),['gun','gun','saber']);
  const {h,v,start,flush,idle}=session(a,b);
  start();
  const before=weaponState(v),{id,k}=worn(v,'sling'),offId=worn(v,'off').id;
  const move=mount=>{v.bagOp({action:'mount',id,k,mount});flush();idle(6)};
  move('off');assert.deepEqual(weaponState(v),before);
  move('main');
  assert.equal(v.own.weaponId,id);assert.equal(h.coop.weaponId,id);
  assert(!v.own.offhand&&!h.coop.offhand);
  assert.equal(free(v,'gun').id,offId);assert.equal(free(v,'gun').durability,20);
  assert.equal(worn(v,'sling').k,'gun');assert.equal(worn(v,'main').k,'saber');
  assert.deepEqual(appearance(h,true),appearance(v))
});

test('host and guest attacks synchronize side and debit the firing copy exactly once',()=>{
  const a=equip(client(),['sword','gun','bow']),b=equip(client());
  const {h,v,step,idle,start,flush}=session(a,b);
  start();
  const ammo=h.own.bag.ammo,guestAmmo=v.own.bag.ammo;
  step(off,main);idle(4);
  for(const g of [h,v])assert.deepEqual(Array.from(g.run.c.hands,i=>i.side),[1,0]);
  assert.equal(worn(h,'off').durability,19);
  assert.equal(worn(v,'main').durability,29);
  assert.equal(worn(v,'off').durability,20);
  idle();step({},off);idle(5);
  assert.equal(h.run.c.hands[1].side,1);
  assert.equal(v.run.c.hands[1].side,1);
  assert.equal(worn(v,'main').durability,29);
  assert.equal(worn(v,'off').durability,19);
  assert.equal(worn(v,'sling').durability,10);
  assert.equal(h.own.bag.ammo,ammo-1);
  assert.equal(v.own.bag.ammo,guestAmmo-2);
  assert.equal(h.coop.bag.ammo,guestAmmo-2);
  const expected=weaponState(v);
  h.finish(true,'安全撤离');flush();
  assert.deepEqual(weaponState(b.ctx.Game.create()),expected)
});

test('guest spells follow each staff through swapping hands, prediction and casting',()=>{
  const a=client(),b=client();
  for(const c of [a,b]){
    equip(c,['staff','staff','magicBook']);
    c.g.own.learned.push('book','magicBook','castingUnit','staff','fireball')
  }
  const {h,v,start,step,idle,flush,sync}=session(a,b);
  const first=worn(v,'main').id,second=worn(v,'off').id;
  const choose=(id,k)=>{v.bagOp({action:'spell',tool:'staff',id,k});flush()};
  const check=(primary,secondary)=>{
    for(const [side,s,p] of [[a,h.coop,h.coop.cargo||h.coop.pack],[b,v.own,v.pack()]]){
      const W=side.ctx.World;
      assert.equal(W.spellFor(s,'staff',false,p),primary);
      assert.equal(W.spellFor(s,'staff',true,p),secondary);
      assert.equal(W.itemSpell(s,side.ctx.Inventory.mounted(p,'sling')),'pulse')
    }
  };
  choose(second,'fireball');check('pulse','fireball');
  start();check('pulse','fireball');
  choose(second,'lightning');choose(worn(v,'sling').id,'fireball');check('pulse','fireball');
  assert.equal(h.peer.mana,100);
  const cast=(input,k,local={})=>{
    step(local,input);
    assert.equal(v.coopView.hands[1].cooldown,b.ctx.Combat.magic[k].delay);
    assert.equal(h.run.c.shots.findLast(s=>s.slot===1).kind,k)
  };
  // The same slot and item ID on two separate players must still cast different spells.
  cast(off,'fireball',off);sync();
  for(const g of [h,v]){
    assert.equal(g.run.c.shots.find(s=>s.slot===0).kind,'pulse');
    assert.equal(g.run.c.shots.find(s=>s.slot===1).kind,'fireball')
  }
  idle(50);
  v.bagOp({action:'mount',id:second,k:'staff',mount:'main'});flush();idle(6);
  assert.equal(v.own.weaponId,second);assert.equal(v.own.offhandId,first);
  check('fireball','pulse');
  cast(main,'fireball');idle(50);
  cast(off,'pulse');idle(6);
  assert.equal(worn(v,'main').durability,18);
  assert.equal(worn(v,'off').durability,29);
  choose(first,'fireball');choose(second,'pulse');
  check('pulse','fireball');
  h.finish(true,'安全撤离');flush();
  const saved=b.ctx.Game.create();
  assert.equal(worn(saved,'off').id,first);
  assert.equal(b.ctx.World.itemSpell(saved.own,worn(saved,'off')),'fireball');
  assert.equal(b.ctx.World.itemSpell(saved.own,worn(saved,'main')),'pulse')
});

test('a staff spell reaches the guest before the next tick and survives missed replies',()=>{
  const a=client(),b=equip(client(),['staff','staff','magicBook']);
  b.g.own.learned.push('book','magicBook','castingUnit','staff','fireball');
  const {h,v,start,flush}=session(a,b);
  const id=worn(v,'off').id;
  function choose(k,miss=false){
    v.bagOp({action:'spell',tool:'staff',id,k});
    if(!miss)return flush();
    while(b.wire.length)a.net.receive(JSON.parse(b.wire.shift()));
    a.wire.length=0
  }
  function check(k){
    for(const p of [h.coop.cargo||h.coop.pack,v.pack()]){
      const item=p.items.find(i=>i.id===id);
      assert.equal(item.spell??'pulse',k)
    }
  }
  start();choose('fireball');check('fireball');
  choose('pulse');check('pulse');
  choose('fireball',true);
  for(const away of [true,false]){
    a.net.state(state('host',away));b.net.state(state('guest',away));flush()
  }
  check('fireball');
  choose('pulse',true);h.finish(true,'安全撤离');flush();
  const saved=b.ctx.Game.create(),item=worn(saved,'off');
  assert.equal(b.ctx.World.itemSpell(saved.own,item),'pulse')
});

test('holding both guest attacks alternates pistols and a broken offhand stays empty',()=>{
  const a=client(),b=equip(client());
  worn(b.g,'off').durability=1;
  const {h,v,start,step,idle,flush}=session(a,b);
  start();
  const ammo=v.own.bag.ammo,first=worn(v,'main').id;
  for(let i=0;i<36;i++)step({},{attack:true,altAttack:true,tap:i===0,altTap:i===0});
  idle(6);
  assert.equal(v.own.bag.ammo,ammo-3);
  assert.equal(worn(v,'main').durability,28);
  assert.equal(v.own.weaponId,first);
  assert.equal(v.own.bag.gun,1);
  assert(!worn(v,'off')&&!v.own.offhand&&!h.coop.offhand);
  assert.deepEqual(appearance(h,true),appearance(v));
  h.finish(true,'安全撤离');flush();
  const saved=b.ctx.Game.create();
  assert.equal(saved.own.weaponId,first);
  assert(!worn(saved,'off'))
});

test('an exhausted guest knife stack leaves the other hand intact and only remaining knives are lost',()=>{
  const a=client(),b=client(),g=b.g,I=b.ctx.Inventory;
  let pack=I.insert(I.empty(),{knife:3},4).pack;
  pack=I.insert(pack,{knife:2},1).pack;
  Object.assign(g.own,{pack,bag:I.totals(pack)});
  for(const mount of ['main','off'])assert(g.bagOp({action:'mount',id:free(g,'knife').id,k:'knife',mount}));
  const {h,v,start,step,idle,flush}=session(a,b);
  start();
  step({},off);idle(25);
  assert.equal(worn(v,'off').n,1);
  step({},off);idle(25);
  assert(!worn(v,'off')&&!v.own.offhand&&!h.coop.offhand);
  assert.equal(worn(v,'main').n,3);assert.equal(worn(v,'main').quality,4);
  assert.equal(h.coop.bag.knife,3);
  h.finish(false,'放弃');flush();
  const saved=b.ctx.Game.create();
  assert.equal(saved.own.log[0].loot.knife,3);
  assert(!saved.pack().items.length&&!saved.own.weaponGroup)
});

for(const winner of ['host','guest'])test(winner+' wins a contested direct equip with both inventories full',()=>{
  const a=client(),b=client();
  for(const {ctx,g} of [a,b]){
    const p=ctx.Inventory.insert(ctx.Inventory.empty('none'),{pass:6}).pack;
    Object.assign(g.own,{bag:ctx.Inventory.totals(p),pack:p,weapon:'unarmed'})
  }
  const {h,v,start,flush,idle}=session(a,b);
  start();
  const chest=h.w.objects.find(o=>o.kind==='container');
  chest.loot={gun:1};chest.grades=[3];
  Object.assign(h.p,{x:chest.x,z:chest.z+1,y:h.w.floor(chest.x,chest.z+1)});
  h.interact();Object.assign(h.peer,{x:h.p.x,z:h.p.z,y:h.p.y});
  h.interact(null,true);flush();
  const request=({container:c})=>({key:c.key,rev:c.rev,action:'mount',mount:'off',k:'gun',id:c.grid.items[0].id});
  const hostOp=request(h),guestOp=request(v);
  v.takeLoot(guestOp);
  if(winner==='guest')flush();
  h.takeLoot(hostOp);flush();idle(8);
  for(const [role,g] of [['host',h],['guest',v]]){
    assert.equal(g.run.loot.gun||0,Number(role===winner));
    assert.equal(worn(g,'off')?.quality,role===winner?3:undefined);
    assert.equal(g.own.bag.pass,6)
  }
  assert.equal(h.coop.loot.gun,v.run.loot.gun);
  assert(!chest.grid.items.length);
  h.finish(true,'安全撤离');flush();
  for(const [role,c] of [['host',a],['guest',b]]){
    const g=c.ctx.Game.create();
    assert.equal(g.own.bag.gun||0,Number(role===winner));
    assert.equal(!!worn(g,'off'),role===winner);
    assert(!worn(g,'off')?.shared)
  }
});

const state=(role,away=false)=>({online:true,requests:[],visits:[],
  room:role?{role,peer:{name:'Test'},generation:0,away,remaining:away?180000:0}:null});
for(const role of ['host','guest'])test(role+' reload restores exact equipped IDs, active groups and wear',()=>{
  let a=equip(client(),['gun','knife','bow']),b=equip(client());
  const first=session(a,b);
  first.start();first.step(off,off);first.idle();
  first.h.bagOp({action:'group',group:'sling'});first.flush();first.idle(6);
  const expected=[weaponState(first.h),weaponState(first.v)];
  const lost=role==='host'?a:b,other=role==='host'?b:a;
  lost.net.state({...state(null),online:false});
  other.net.state(state(role==='host'?'guest':'host',true));
  if(role==='host')a=client(a.storage);else b=client(b.storage);
  const {h,v,sync,idle,flush}=session(a,b);
  sync();idle(6);
  assert(h.run&&v.run&&!h.reconnect&&!v.reconnect);
  assert.equal(h.own.weaponGroup,'sling');assert.equal(v.own.weaponGroup,'waist');
  assert.equal(h.coop.offhandId,worn(v,'off').id);
  assert.equal(worn(h,'off').n,2);assert.equal(worn(v,'off').durability,19);
  assert.deepEqual([weaponState(h),weaponState(v)],expected);
  assert.deepEqual(appearance(h,true),appearance(v));assert.deepEqual(appearance(v,true),appearance(h));
  h.finish(true,'安全撤离');flush();
  assert.deepEqual([weaponState(a.ctx.Game.create()),weaponState(b.ctx.Game.create())],expected)
});
