'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const map={...require('../maps/01-snowpost.json'),enemies:[]};
global.Maps=[map];

function arena(weapon,offhand){
  const c=Combat.create({w:20,h:15}),hand=c.hands[0],wear=[],notes=[];
  const player={x:4,z:5,dx:1,dz:0,hp:100,maxHp:100,mana:100,energy:100,inv:0,y:0};
  const env={weapon,offhand,weaponId:7,offhandId:9,player,aim:{x:12,z:5},bag:{ammo:20,sword:1},
    solid:()=>false,sound(){},drop(){},notify(message){notes.push(message)},
    wearWeapon(k,id){wear.push([k,id])}};
  function step(n=1){
    for(let i=0;i<n;i++)Combat.step(c,.005,env)
  }
  function tap(side){
    const key=side?'altTap':'tap';
    env[key]=true;step();env[key]=false
  }
  return {c,hand,env,player,wear,notes,step,tap}
}

test('every legal pair can fire either copy without activating the opposite weapon',()=>{
  const singles=World.weapons.filter(k=>World.weaponTags[k][2]==='单手');
  for(const primary of singles)for(const secondary of singles)for(const side of [0,1]){
    const {c,hand,env,tap}=arena(primary,secondary),rolls=[];
    env.spell=env.altSpell='pulse';
    env.bag.knife=env.bag.poisonKnife=env.bag.poisonPotion=2;
    env.damageBonus=(k,id)=>{rolls.push([k,id]);return 0};
    tap(side);
    assert.equal(c.weapon,primary);
    assert.equal(hand.offhand,secondary);
    assert.equal(hand.side,side);
    if((side?secondary:primary)==='poisonPotion'){
      assert.equal(c.pools.length,1);assert.equal(env.bag.poisonPotion,1);
      assert.deepEqual(rolls,[])
    }else assert.deepEqual(rolls,[[side?secondary:primary,side?9:7]])
  }
});

test('two-handed weapons exclude the other hand, including every long saber',()=>{
  for(const k of World.weapons){
    const [,,grip,type]=World.weaponTags[k];
    if(type==='长刀')assert.equal(grip,'双手',k);
    if(grip!=='双手')continue;
    for(const [main,off] of [[k,'gun'],['gun',k]]){
      const {c,hand,tap,wear}=arena(main,off);
      tap(1);
      assert.equal(hand.offhand,null,k);
      assert.equal(hand.swing,null,k);
      assert.equal(c.shots.length,0,k);
      assert.deepEqual(wear,[],k)
    }
  }
});

test('both long sabers keep their existing solo combos when an extra hand is requested',()=>{
  for(const [weapon,expected] of [['saber',[0,1,2,0]],['giltSaber',[0,1,0]]]){
    const {c,hand,env,step}=arena(weapon,'gun'),moves=[];
    env.attack=env.altAttack=true;
    for(let i=0;i<400&&moves.length<expected.length;i++){
      step();
      if(hand.swing?.at!==c.clock)continue;
      assert.equal(hand.swing.weapon,weapon);
      assert.equal(hand.side,0);
      moves.push(hand.combo)
    }
    assert.deepEqual(moves,expected);
    assert.equal(env.bag.ammo,20)
  }
});

test('holding either button uses only that copy, with its own quality, flash and wear',()=>{
  for(const side of [0,1]){
    const {c,hand,env,wear,step}=arena('gun','gun');
    env.damageBonus=(k,id)=>id===9?100:0;
    env[side?'altAttack':'attack']=true;
    step();
    assert.equal(c.weapon,'gun');
    assert.equal(hand.offhand,'gun');
    assert.equal(hand.side,side);
    assert.equal(c.shots[0].damage,side?50:25);
    assert.equal(c.fx.find(f=>f.type==='flash').z,side?4.72:5.28);
    step(104);
    assert.deepEqual(wear,Array(3).fill(['gun',side?9:7]));
    assert.equal(env.bag.ammo,17);
    assert.equal(hand.cycle,.26)
  }
});

test('both triggers alternate pistols on one clock with one rested shot and shared drift',()=>{
  const {c,hand,env,wear,step}=arena('gun','giltPistol');
  env.pack={accessories:{acc1:{k:'beaconLens',affixes:[]}}};
  env.attack=env.altAttack=true;step();
  assert.equal(hand.cycle,.26);
  assert.equal(c.shots[0].damage,50);
  step(51);assert.equal(wear.length,1);
  step();assert.equal(hand.cycle,.4/1.1);
  assert.equal(c.shots.at(-1).damage,41);
  assert.equal(c.weapon,'gun');
  assert.equal(hand.side,1);
  step(73);
  assert.equal(hand.cycle,.26/1.1);
  assert(c.shots.at(-1).dz>0);
  assert.deepEqual(wear,[['gun',7],['giltPistol',9],['gun',7]]);
  env.attack=env.altAttack=false;step(180);
  env.attack=env.altAttack=true;step();
  assert.equal(hand.side,0);assert.equal(hand.cycle,.26)
});

test('alternating blades retain independent combos, attack range and copy IDs',()=>{
  const {c,hand,env,step}=arena('dagger','rapier');
  env.attack=env.altAttack=true;
  const moves=[];
  for(let i=0;i<800&&moves.length<12;i++){
    step();
    const swing=hand.swing;
    if(swing?.at!==c.clock)continue;
    const {weapon,weaponId,range,side,duration}=swing;
    const move=World.attacks[weapon].steps[hand.combo],spec=World.armory[weapon];
    assert.equal(duration,(move.duration??spec.delay)/(moves.length?1.1:1));
    assert.equal(range,spec.reach+(move.reach||0));
    assert.equal(side,hand.side);
    moves.push([weaponId,hand.combo])
  }
  assert.deepEqual(moves,[[7,0],[9,0],[7,1],[9,1],[7,2],[9,2],[7,3],[9,3],[7,0],[9,4],[7,1],[9,0]]);
  assert.deepEqual(JSON.parse(JSON.stringify(c.hands)),c.hands);
  env.player.dash=.2;step();env.player.dash=0;
  step(80);assert.equal(hand.combo,0);assert.equal(hand.side,0)
});

test('offhand arcs and their echoes mirror collision, wearing only the blade that landed',()=>{
  for(const side of [0,1]){
    const {c,env,wear,step,tap}=arena('sword','sword');
    env.pack={accessories:{acc1:{k:'slowWatch',affixes:[]}}};
    env.aimTargets=[];
    const foes=[1,-1].map(sign=>Combat.spawn(c,4.55,5+sign*1.25,'guard'));
    for(const e of foes)e.frozen=5;
    tap(side);step(41);
    assert.equal(foes[side].hp,110);
    assert.equal(foes[1-side].hp,134);
    assert.equal(c.fx.find(f=>f.type==='afterimage').side,side);
    step(200);
    assert.equal(foes[side].hp,102);
    assert.equal(foes[1-side].hp,110);
    assert.deepEqual(wear,[['sword',side?9:7]])
  }
});

test('a queued offhand shot waits for the current blade, and switching cancels the queue only',()=>{
  for(const swap of [false,true]){
    const {c,hand,env,wear,tap,step}=arena('sword','gun');
    const foe=Combat.spawn(c,5,5,'guard');foe.frozen=5;
    tap(0);tap(1);
    assert.equal(hand.swing.weaponId,7);
    assert.equal(hand.buffered[0].side,1);
    step(60);assert.deepEqual(wear,[['sword',7]]);
    if(swap)Object.assign(env,{weapon:'carbine',weaponId:12,offhand:null,offhandId:null});
    step(34);assert.equal(c.shots.length,0);
    step();
    assert.equal(c.shots.length,Number(!swap));
    assert.equal(env.bag.ammo,swap?20:19);
    if(!swap)assert.deepEqual(wear[1],['gun',9])
  }
});

test('switching from an offhand pistol to a blade cannot apply bracer haste to the reload',()=>{
  const {env,hand,step,tap}=arena('rapier','gun');
  env.pack={accessories:{acc1:{k:'loggersBracer',affixes:[]}}};
  tap(1);
  Object.assign(env,{offhand:null,offhandId:null,attack:true});
  step(51);
  assert.equal(hand.swing,null);
  step();assert.equal(hand.swing.weapon,'rapier')
});

test('dry paired pistols never substitute a sword or spend the last round twice',()=>{
  const {c,hand,env,wear,step,notes}=arena('gun','gun');
  env.bag.ammo=1;
  env.attack=env.altAttack=true;step(180);
  assert.equal(c.weapon,'gun');assert.equal(hand.offhand,'gun');
  assert.equal(hand.swing,null);assert.equal(notes.length,1);
  assert.deepEqual(wear,[['gun',7]]);assert.equal(env.bag.ammo,0)
});

test('throwing knives use the firing stack for stock, quality and consumption',()=>{
  const {env,c,wear,step,tap}=arena('knife','knife');
  const stacks={7:4,9:1};
  env.stock=(k,id)=>stacks[id];
  env.damageBonus=(k,id)=>id===9?100:0;
  env.spendAmmo=(k,id)=>k==='knife'&&stacks[id]-- > 0;
  tap(1);assert.equal(c.shots[0].damage,38);
  step(70);tap(1);assert.equal(c.shots.length,1);
  tap(0);assert.equal(c.shots.at(-1).damage,19);
  assert.deepEqual(stacks,{7:3,9:0});assert.deepEqual(wear,[])
});

test('a staff in the other hand checks the selected spell and spends mana and wear on success only',()=>{
  const {c,hand,env,player,wear,tap,step}=arena('sword','staff');
  env.altSpell='mend';tap(1);
  assert.equal(player.mana,100);assert.deepEqual(wear,[]);
  env.altSpell='pulse';env.damageBonus=(k,id)=>id===9?100:0;tap(1);
  assert.equal(c.shots[0].damage,44);assert.equal(c.shots[0].weapon,'staff');
  assert.equal(hand.side,1);assert.equal(player.mana,92);assert.deepEqual(wear,[['staff',9]]);
  env.attack=true;step(95);assert.equal(hand.swing,null);
  step();assert.equal(hand.swing.weapon,'sword');assert.equal(hand.side,0)
});

test('broken offhand completes the strike, without borrowing the remaining copy',()=>{
  const {c,hand,env,wear,step,tap}=arena('sword','sword');
  env.wearWeapon=(k,id)=>{
    wear.push([k,id]);delete env.offhand;delete env.offhandId;return true
  };
  const foes=[1,-1].map(sign=>Combat.spawn(c,4.8,5+sign,'guard'));
  env.aimTargets=[];
  for(const e of foes)e.frozen=5;
  tap(1);step(55);assert.equal(hand.side,1);assert(hand.swing.broken);
  assert(foes.every(e=>e.hp===110));step(50);
  assert.equal(hand.offhand,null);assert.equal(hand.side,0);assert.equal(hand.equippedId,7);
  assert.deepEqual(wear,[['sword',9]])
});

test('co-op peers use separate pairs, and an invalid offhand cannot attack',()=>{
  const {c,env,step,wear}=arena('gun','sword');
  const guest=arena('rapier','gun');
  env.partner=guest.env;env.attack=guest.env.altAttack=true;
  step();
  assert.deepEqual(wear,[['gun',7]]);assert.deepEqual(guest.wear,[['gun',9]]);
  assert.equal(c.weapon,'gun');assert.equal(c.weapon2,'rapier');
  assert.deepEqual(c.hands.map(h=>h.side),[0,1]);
  for(const k of ['gun','bow']){
    const a=arena('gun',k);if(k==='gun')a.env.offhandId=7;
    a.tap(1);assert.equal(a.c.shots.length,0);assert.equal(a.hand.offhand,null)
  }
});

function pair(g,main,off){
  for(const [mount,{k,id}] of [['main',main],['off',off]])assert(g.bagOp({action:'mount',mount,k,id}));
  assert.equal(g.own.weaponId,main.id);
  assert.equal(g.own.offhandId,off.id)
}
function resume(g){
  assert(g.save());
  const loaded=Game.create(undefined,{resume:true});
  assert(loaded.run);return loaded
}

test('island practice is free, then a saved raid wears precisely the firing pistol until each breaks',()=>{
  let g=island({resume:true});
  assert(g.award({gun:2}));
  const [a,b]=g.pack().items.filter(i=>i.k==='gun');
  a.durability=1;b.durability=2;
  pair(g,a,b);
  const rounds=g.own.bag.ammo;
  g.tick(.01,{altTap:true});
  assert.equal(g.practice.hands[0].side,1);
  assert.equal(g.own.bag.ammo,rounds);
  assert.equal(Inventory.mounted(g.pack(),'off').durability,2);
  g.start(map);g.tick(.01,{altTap:true});
  g=resume(g);
  assert.deepEqual([g.own.weaponId,g.own.offhandId],[a.id,b.id]);
  assert.equal(g.run.c.hands[0].side,1);
  assert.equal(Inventory.mounted(g.pack(),'main').durability,1);
  assert.equal(Inventory.mounted(g.pack(),'off').durability,1);
  for(let i=0;i<30;i++)g.tick(.01,{});
  g.tick(.01,{altTap:true});
  assert.equal(g.own.weaponId,a.id);
  assert(!g.own.offhandId);
  assert.equal(g.own.bag.gun,1);
  g=resume(g);
  for(let i=0;i<35;i++)g.tick(.01,{altAttack:true});
  assert.equal(g.own.bag.ammo,rounds-2);
  g.tick(.01,{tap:true});
  assert.equal(g.own.bag.ammo,rounds-3);
  assert.equal(g.own.weapon,'sword');assert(!g.own.offhandId);
  assert(!g.pack().items.some(i=>i.k==='gun'));
  g.finish(true,'test');
  assert(!Game.create().pack().items.some(i=>i.k==='gun'))
});

for(const side of [0,1])test('emptying knife stack '+side+' preserves the other stack across raid and island saves',()=>{
  let g=island({resume:true});
  assert(g.award({knife:3}));assert(g.award({knife:1},{},false,4));
  const [keep,last]=g.pack().items.filter(i=>i.k==='knife');
  pair(g,side?keep:last,side?last:keep);
  g.start(map);
  g.tick(.01,side?{altTap:true}:{tap:true});
  assert.equal(g.run.c.shots[0].damage,57);
  g=resume(g);
  assert.equal(g.own.weaponId,keep.id);assert(!g.own.offhandId);
  assert.equal(g.own.bag.knife,3);
  for(let i=0;i<35;i++)g.tick(.01,{});
  g.tick(.01,{tap:true});
  assert.equal(g.run.c.shots.at(-1).damage,19);
  g.finish(true,'test');
  const h=Game.create();
  assert.equal(h.own.weaponId,keep.id);assert(!h.own.offhandId);
  assert.deepEqual(h.pack().items.filter(i=>i.k==='knife').map(i=>[i.id,i.quality,i.n]),[[keep.id,0,2]])
});

test('right-clicking an empty offhand pistol in a raid never swings the primary blade',()=>{
  const g=island();
  assert(g.award({gun:1}));
  const round=g.pack().items.find(i=>i.k==='ammo');
  assert(g.bagOp({action:'leave',id:round.id,k:'ammo',n:round.n}));
  pair(g,g.pack().items.find(i=>i.k==='sword'),g.pack().items.find(i=>i.k==='gun'));
  g.start(map);
  for(let i=0;i<50;i++){
    g.tick(.01,{altAttack:true});
    assert.equal(g.run.c.hands[0].swing,null);
    assert.equal(g.run.c.shots.length,0)
  }
  assert.equal(g.own.offhand,'gun');assert.equal(g.own.weapon,'sword');
  g.tick(.01,{tap:true});
  assert.equal(g.run.c.hands[0].swing.weapon,'sword')
});
