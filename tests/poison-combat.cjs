'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./canvas-fixture.cjs')();

const arena=()=>Combat.create({w:24,h:16});
function player(weapon='sword',...gear){
  const accessories=Object.fromEntries(gear.map((k,i)=>['acc'+(i+1),{k,affixes:[]}]));
  return {weapon,weaponId:9,pack:{accessories},bag:{knife:1,stoneArrow:1,poisonPotion:5},
    player:{x:2,z:5,y:0,hp:100,maxHp:100,dx:1,dz:0,energy:100},
    aim:{x:12,z:5},solid:()=>false,sound(){},drop(){},notify(){}}
}
function target(c,x,z=5){
  return Object.assign(Combat.spawn(c,x,z,'guard'),{frozen:20})
}
function step(c,env,frames=1){
  for(let i=0;i<frames;i++)Combat.step(c,.01,env)
}
function fire(c,env,shooter=env){
  shooter.tap=true;step(c,env);shooter.tap=false
}

test('a bottle uses the normal throwing animation, selected stack and repeating weapon clock',()=>{
  assert.deepEqual(World.weaponTags.poisonPotion,['远程','炼金','单手','投掷物']);
  assert.equal(World.attacks.poisonPotion.mode,'throw');
  assert.ok(World.throwable('poisonPotion'));
  assert.ok(!World.isKnife('poisonPotion')&&!World.recoverable('poisonPotion'));
  for(const off of [false,true]){
    const c=arena(),env=player('poisonPotion','knifeStrap','knifeBadge');
    env.offhand='poisonPotion';env.offhandId=17;
    const stock={9:3,17:3},id=off?17:9;
    env.stock=(k,id)=>stock[id];
    env.spendAmmo=(k,copy)=>{
      assert.equal(k,'poisonPotion');
      assert.equal(copy,id);
      return stock[copy]-- > 0
    };
    env.recoverAmmo=()=>assert.fail('a bottle has no recoverable projectile');
    env[off?'altAttack':'attack']=true;
    step(c,env);
    assert.equal(c.hands[0].side,Number(off));
    assert.equal(c.hands[0].cycle,World.poison.delay);
    assert.equal(env.player.attack,1);
    assert.equal(c.pools.length,1);
    step(c,env,World.poison.delay*100-1);
    assert.equal(stock[id],2);
    step(c,env);
    assert.equal(stock[id],1);
    assert.equal(stock[off?9:17],3);
    assert.equal(c.pools.length,2);
    assert.equal(c.shots.length,0)
  }
});

test('auto aim selects an exposed enemy, while a click chooses the ground without target snapping',()=>{
  const c=arena(),env=player('poisonPotion');
  target(c,3,5);target(c,5,6);
  env.visible=e=>e.x>3;
  env.aim=null;
  fire(c,env);
  const at=({x,z})=>[x,z].map(n=>Math.round(n*100)/100);
  assert.deepEqual(at(c.pools[0]),[5,6]);
  env.aim={x:4.8,z:5.8};
  step(c,env,90);fire(c,env);
  assert.deepEqual(at(c.pools[1]),[4.8,5.8]);
  assert.equal(env.bag.poisonPotion,3)
});

test('practice throws for free, prediction only animates and a rejected spend never launches',()=>{
  const c=arena(),env=player('poisonPotion');
  env.spendAmmo=()=>assert.fail('must not consume a real item');
  env.practice=true;fire(c,env);
  assert.equal(c.pools.length,1);
  assert.equal(env.bag.poisonPotion,5);
  env.practice=false;
  const predicted=arena();
  Combat.predictHand(predicted,env.player,.01,{...env,tap:true});
  assert.equal(predicted.hands[1].cooldown,World.poison.delay);
  assert.equal(env.player.attack,1);
  assert.deepEqual(predicted.pools,[]);
  const rejected=arena();
  env.spendAmmo=()=>false;
  fire(rejected,env);
  assert.deepEqual(rejected.pools,[]);
  assert.ok(rejected.hands[0].cooldown<=0)
});

test('an equipped offhand bottle previews the selected patch until the final throw',t=>{
  const g=Game.create(document.createElement('canvas'));
  assert.ok(g.award({poisonPotion:1}));
  for(const [k,mount] of [['sword','main'],['poisonPotion','off']]){
    const {id}=g.pack().items.find(i=>i.k===k);
    assert.ok(g.bagOp({action:'mount',mount,k,id}))
  }
  const draw=t.mock.method(Combat,'drawPoisonFloor');
  function guide(){
    draw.mock.resetCalls();g.view.draw(g,.01);
    return draw.mock.calls[0]?.arguments[7]
  }
  assert.ok(guide());
  g.tick(.01,{altTap:true});
  assert.equal(g.practice.pools.length,1);
  assert.equal(g.own.bag.poisonPotion,1);
  g.start({...require('../maps/01-snowpost.json'),enemies:[]});
  assert.ok(guide());
  const [clientX,clientY]=g.view.screen(g.p.x+3,g.p.z,g.p.y);
  g.pointerEvent={clientX,clientY};
  const expected=guide(),aim=g.view.pointer(g.pointerEvent,g.p.y).aim;
  g.tick(.01,{altTap:true,aim});
  const [pool]=g.run.c.pools;
  assert.deepEqual([pool.x,pool.z],[expected.x,expected.z]);
  assert.ok(!g.own.bag.poisonPotion&&!g.own.offhand);
  assert.equal(g.own.weapon,'sword');
  assert.ok(!guide())
});

test('a thrown bottle lands on the near side, then only hurts exposed enemies standing in the pool',()=>{
  const c=arena(),env=player('poisonPotion');
  env.solid=x=>x>=5&&x<=5.4;
  const near=target(c,4),behind=target(c,5.6),above=target(c,4,6),far=target(c,7);
  above.y=2;
  fire(c,env);
  const f=c.pools[0];
  assert.ok(f.x<5&&f.x>=4.89);
  assert.equal(f.damage,World.poison.poolDamage);
  assert.equal(f.life,World.poison.poolSeconds);
  assert.ok(f.at>0);
  Combat.step(c,f.at-c.clock+.99,env);
  assert.equal(near.hp,near.maxHp);
  Combat.step(c,.01,env);
  assert.equal(near.hp,near.maxHp-f.damage);
  assert.ok(c.fx.some(e=>e.type==='number'&&e.damageType==='alchemy'&&e.damage===f.damage));
  near.z+=5;
  step(c,env,100);
  assert.equal(near.hp,near.maxHp-f.damage);
  assert.equal(near.poisonTicks,undefined);
  near.z=5;
  Object.assign(c,JSON.parse(JSON.stringify(c)));
  step(c,env,(f.life-2)*100);
  assert.equal(c.pools.length,0);
  assert.equal(c.enemies[0].hp,near.maxHp-(f.life-1)*f.damage);
  assert.deepEqual(c.enemies.slice(1).map(e=>e.hp),[behind.maxHp,above.maxHp,far.maxHp]);
  assert.equal(env.player.hp,100)
});

test('a guest pool snapshots alchemy at launch, coexists with poison and awards its kill once',()=>{
  const c=arena(),host=player(),guest=host.partner=player('poisonPotion','runShoes');
  const kills=[];
  guest.drop=(...args)=>kills.push(args);
  guest.pack.accessories.acc1.affixes=[{stat:'alchemy',value:25}];
  const e=target(c,2);
  e.hp=11;
  Combat.poison(e,0);
  guest.aim={x:2,z:5};
  fire(c,host,guest);
  guest.pack.accessories={};
  assert.equal(c.pools[0].damage,10);
  step(c,host,101);
  assert.equal(e.hp,6);
  step(c,host,600);
  assert.equal(e.hp,0);
  assert.equal(kills.length,1);
  assert.equal(kills[0][4],e.id);
  assert.equal(kills[0][3].kind,e.kind);
  assert.ok(Object.keys(kills[0][2]).length);
  assert.equal(c.enemies.length,0);
  assert.equal(host.player.hp,100);
  assert.equal(guest.player.hp,100)
});

test('aim is bounded by throwing range, cliff connectivity and the active storey',()=>{
  const c=arena(),env=player('poisonPotion');
  fire(c,env);
  assert.equal(c.pools[0].x,env.player.x+World.poison.range);
  env.solid.connected=(x,z,u)=>u<4;
  env.aim=null;
  step(c,env,90);fire(c,env);
  assert.ok(c.pools[1].x<4);
  env.aim={x:NaN,z:1};
  step(c,env,90);fire(c,env);
  env.aim={x:3,z:5};
  env.player.y=3;env.building={houseAt:()=>({loft:true})};
  fire(c,env);
  assert.equal(c.pools.length,2);
  assert.equal(env.bag.poisonPotion,3)
});

test('the aim guide clips against walls without throwing or modifying a legacy combat state',()=>{
  const c=arena(),env=player('poisonPotion'),points=[];
  delete c.pools;
  env.solid=x=>x>=5;
  const preview=Combat.poisonArc(c,env,env.aim);
  const ctx={save(){},restore(){},fillRect(){},beginPath(){},lineTo(){},closePath(){},fill(){}};
  const project=(x,z,h)=>{points.push(x);return Iso.project(x,z,h)};
  Combat.drawPoisonFloor(ctx,c,project,env.solid,()=>true,false,null,preview);
  assert.ok(points.length>48&&points.every(x=>x<5));
  assert.equal(c.pools,undefined);
  fire(c,env);
  assert.equal(c.pools[0].x,preview.x);
  assert.equal(c.pools[0].z,preview.z)
});

test('bottle follows a raised arc, splashes and leaves a fading world-space pool',()=>{
  const c=arena(),env=player('poisonPotion');
  fire(c,env);
  const f=c.pools[0],points=[],opacity=[];
  const ctx={save(){},restore(){},fillRect(){},beginPath(){},lineTo(){},closePath(){},fill(){opacity.push(this.globalAlpha)}};
  const project=(x,z,h,absolute)=>{points.push({x,z,h,absolute});return Iso.project(x,z,h)};
  c.clock=f.at/2;
  Combat.drawFX(ctx,c,project,c.clock);
  assert.ok(points.some(p=>p.absolute&&p.h>f.flight.y&&p.x>2&&p.x<f.x));
  assert.deepEqual(opacity,[]);
  points.length=0;
  c.clock=f.at+.15;
  Combat.drawFX(ctx,c,project,c.clock);
  assert.ok(points.some(p=>p.h>.4));
  assert.ok(opacity.length);
  const first=Math.max(...opacity);opacity.length=0;
  c.clock=f.at+f.life-.1;
  Combat.drawFX(ctx,c,project,c.clock);
  assert.ok(Math.max(...opacity)<first);
  opacity.length=0;
  c.clock=f.at+f.life;
  Combat.drawFX(ctx,c,project,c.clock);
  assert.deepEqual(opacity,[])
});

test('a dual-wield stroke spends one charge on the selected blade even on a miss, and poisons the full sweep',()=>{
  const c=arena(),env=player('sword','sampleVial'),used=[];
  env.offhand='sword';env.offhandId=17;
  env.useCoating=(k,id)=>{used.push([k,id]);return true};
  fire(c,env);step(c,env,90);
  assert.deepEqual(used,[['sword',9]]);
  const left=target(c,3,4.75),right=target(c,3,5.25);
  env.altTap=true;step(c,env);env.altTap=false;step(c,env,70);
  assert.deepEqual(used,[['sword',9],['sword',17]]);
  for(const e of [left,right]){
    assert.equal(e.poisonTotal,WeaponDamage.poisonTotal(env.pack,'sword'));
    assert.equal(e.poisonSlot,0)
  }
});

test('the same charge follows a spinning anchor into its thrown hit',()=>{
  const c=arena(),env=player('anchor'),e=target(c,3);
  let used=0;
  env.useCoating=()=>{used++;return true};
  env.attack=true;step(c,env,65);
  assert.equal(e.poisonSlot,0);
  e.z+=4;
  const far=target(c,5);
  env.attack=false;step(c,env,65);
  assert.equal(far.poisonSlot,0);
  assert.equal(used,1)
});

test('the three-shot bow keeps each physical arrow with its own coating, origin and recovery',t=>{
  const c=arena(),env=player('fanbow'),landed=[];
  t.mock.method(Math,'random',()=>.99);
  env.bag={blastArrow:1,stoneArrow:2};
  const spent=[{k:'blastArrow',coating:1,personal:true},{k:'stoneArrow',coating:0,personal:false},{k:'stoneArrow',coating:1,personal:true}];
  env.spendAmmo=k=>{
    const info=spent.shift();
    assert.equal(info.k,k);
    return info
  };
  env.solid=x=>x>=6;
  env.recoverAmmo=(info,p)=>landed.push({info,p});
  fire(c,env);
  assert.deepEqual(c.shots.map(s=>[s.ammo.k,!!s.poison,!!s.explosive]),[
    ['stoneArrow',false,false],['blastArrow',true,true],['stoneArrow',true,false]
  ]);
  step(c,env,100);
  landed.sort((a,b)=>a.p.z-b.p.z);
  assert.deepEqual(landed.map(a=>a.info.personal),[false,true,true]);
  assert.ok(landed.every(({p})=>p.x<6&&p.x>5.8&&p.y===0))
});

test('extra knives inherit poison and only the consumed copy is recoverable by its shooter',t=>{
  t.mock.method(Math,'random',()=>.99);
  const c=arena(),host=player(),guest=host.partner=player('knife','knifeStrap','lethalBelt');
  const info={k:'knife',coating:1,quality:4,personal:false},landed=[];
  guest.spendAmmo=(k,id)=>{assert.equal(id,9);return info};
  guest.recoverAmmo=(...args)=>landed.push(args);
  host.recoverAmmo=()=>assert.fail('guest knife credited to the host');
  const e=target(c,6);
  fire(c,host,guest);
  assert.ok(c.shots.every(s=>s.weapon==='knife'&&s.poison));
  assert.deepEqual(c.shots.map(s=>!!s.ammo),[false,true,false]);
  Object.assign(c,JSON.parse(JSON.stringify(c)));
  step(c,host,70);
  assert.equal(c.enemies[0].poisonSlot,1);
  assert.equal(c.enemies[0].poisonTotal,WeaponDamage.poisonTotal(guest.pack,'knife'));
  assert.equal(landed.length,1);
  assert.deepEqual(landed[0][0],info);
  assert.ok(landed[0][1].x<e.x&&landed[0][1].x>e.x-1)
});

test('only impacts roll for breakage, higher quality protects knives and practice never recovers items',t=>{
  const roll=t.mock.method(Math,'random',()=>.25);
  for(const [quality,wall,expected] of [[0,true,0],[5,true,1],[0,false,1]]){
    const c=arena(),env=player('knife'),landed=[];
    env.spendAmmo=k=>({k,quality,personal:true});
    env.solid=x=>wall&&x>=5;
    env.recoverAmmo=(info,p)=>landed.push(p.x);
    fire(c,env);step(c,env,100);
    assert.equal(landed.length,expected);
    if(!wall)assert.ok(Math.abs(landed[0]-env.player.x-World.armory.knife.reach)<1e-6)
  }
  const c=arena(),env=player('knife');
  env.solid=x=>x>=5;env.spendAmmo=()=>true;
  fire(c,env);step(c,env,100);
  assert.equal(env.bag.knife,1);
  assert.equal(roll.mock.calls.length,2)
});
