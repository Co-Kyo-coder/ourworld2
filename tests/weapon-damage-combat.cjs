'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();

const arena=()=>Combat.create({w:20,h:16});
const dt=1/60;
const numbers=c=>c.fx.filter(f=>f.type==='number'&&!f.hostile);
const readout=c=>numbers(c).map(f=>[f.damageType,f.damage]);
function player(weapon,z=3){
  return {
    player:{x:2,z,dx:1,dz:0,hp:100,maxHp:100,mana:100,energy:100,inv:0},
    pack:{accessories:{}},weapon,bag:{shell:1,blastArrow:1,poisonKnife:1},
    aim:{x:10,z},solid:()=>false,sound(){},drop(){},notify(){}
  }
}
function accessories(stat,count=1,value=5){
  const items=['rescueWhistle','mageSeal','dialLaces','runShoes'];
  return Object.fromEntries(items.slice(0,count).map((k,i)=>[
    'acc'+(i+1),{k,n:1,quality:1,affixes:[{stat,value}]}
  ]))
}
function target(c,x,z=3){
  const e=Combat.spawn(c,x,z,'guard');
  return Object.assign(e,{frozen:12,hp:500,maxHp:500})
}
function step(c,env,n=1){
  for(let i=0;i<n;i++)Combat.step(c,dt,env)
}
function fire(c,env,shooter=env){
  shooter.tap=true;
  step(c,env);
  shooter.tap=false
}

test('melee rounds the quality bonus before each move and its worn modifiers',()=>{
  const c=arena(),env=player('saber'),e=target(c,3);
  env.damageBonus=()=>20;
  env.pack.accessories=accessories('melee');
  env.attack=true;
  const hits=[];
  for(let i=0;i<120&&hits.length<3;i++){
    const before=e.hp;
    step(c,env);
    if(before===e.hp)continue;
    const f=numbers(c).at(-1);
    assert.equal(f.damage,before-e.hp);
    hits.push([f.damageType,f.damage])
  }
  // 36 becomes 43 before the 1 / 1.2 / 1.5 move multipliers and +5% melee.
  assert.deepEqual(hits,[['physical',45],['physical',54],['physical',68]])
});

test('five pellets round individually and share one physical damage number',()=>{
  const c=arena(),env=player('shotgun'),e=target(c,3);
  env.damageBonus=()=>50;
  env.pack.accessories=accessories('ranged');
  fire(c,env);
  step(c,env,12);
  assert.equal(env.bag.shell,0);
  assert.equal(e.maxHp-e.hp,150);
  assert.deepEqual(readout(c),[['physical',150]])
});

test('physical adds to melee and ranged bonuses without scaling spells',()=>{
  for(const [weapon,type,damage] of [['sword','physical',30],['gun','physical',31],['staff','spell',22]]){
    const c=arena(),env=player(weapon),e=target(c,3);
    env.bag.ammo=1;
    env.spell='pulse';
    env.pack.accessories=accessories('physical',4);
    env.pack.accessories.acc5={k:'boatTicket',n:1,quality:2,
      affixes:[{stat:'melee',value:5},{stat:'ranged',value:5}]};
    fire(c,env);
    step(c,env,20);
    assert.equal(e.maxHp-e.hp,damage,weapon);
    assert.deepEqual(readout(c),[[type,damage]],weapon)
  }
});

test('blast arrows and fireballs classify both hits and scale their splash differently',()=>{
  for(const [weapon,type,direct,splash] of [['bow','physical',54,27],['magicBook','spell',66,41]]){
    const c=arena(),env=player(weapon),a=target(c,5),b=target(c,5,4.3);
    env.damageBonus=()=>50;
    env.spell='fireball';
    env.pack.accessories=accessories(weapon==='bow'?'ranged':'magic');
    fire(c,env);
    step(c,env,22);
    assert.deepEqual([a.maxHp-a.hp,b.maxHp-b.hp],[direct,splash],weapon);
    assert.deepEqual(readout(c),[[type,direct],[type,splash]],weapon)
  }
});

test('a guest summon retains the caster’s spell damage and player slot',()=>{
  const c=arena(),host=player('unarmed'),guest=host.partner=player('staff',9);
  const e=target(c,5,9);
  guest.spell='wisp';
  guest.damageBonus=()=>50;
  guest.pack.accessories=accessories('magic');
  fire(c,host,guest);
  step(c,host,16);
  assert.equal(e.maxHp-e.hp,25);
  assert.deepEqual(readout(c),[['spell',25]]);
  assert.equal(numbers(c)[0].slot,1)
});

test('coated knives hit physically, then tick once per second using each poisoner’s alchemy',()=>{
  const c=arena(),host=player('poisonKnife'),guest=host.partner=player('poisonKnife',9);
  const a=target(c,4),b=target(c,4,9);
  guest.pack.accessories=accessories('alchemy',4);
  host.tap=guest.tap=true;
  step(c,host);
  host.tap=guest.tap=false;
  for(let i=0;i<20&&!a.poisonTicks;i++)step(c,host);
  assert.deepEqual([a.poisonSlot,b.poisonSlot],[0,1]);
  assert.deepEqual(readout(c),[['physical',19],['physical',19]]);
  for(let i=0;i<5;i++){
    step(c,host,59);
    assert.deepEqual([a.maxHp-a.hp,b.maxHp-b.hp],[19+5*i,19+6*i]);
    step(c,host);
    assert.deepEqual(readout(c),[['alchemy',5],['alchemy',6]]);
    assert(numbers(c).every(f=>f.poison===true))
  }
  step(c,host,60);
  assert.deepEqual([a.maxHp-a.hp,b.maxHp-b.hp],[44,49]);
  assert(!a.poisonTicks&&!b.poisonTicks);
  assert.deepEqual(readout(c),[])
});

test('small positive and negative alchemy rolls survive rounding and a mid-poison save',()=>{
  for(const [value,total] of [[5,26],[-5,24]]){
    const env=player('bow');
    let c=arena();
    target(c,4);
    env.bag={poisonStoneArrow:1};
    env.pack.accessories=accessories('alchemy',1,value);
    fire(c,env);
    for(let i=0;i<20&&!c.enemies[0].poisonTicks;i++)step(c,env);
    assert.deepEqual(readout(c),[['physical',31]]);
    let sum=0;
    for(let i=0;i<5;i++){
      if(i===2)c=JSON.parse(JSON.stringify(c));
      step(c,env,60);
      const hits=numbers(c);
      assert.equal(hits.length,1);
      assert.equal(hits[0].damageType,'alchemy');
      assert.equal(hits[0].poison,true);
      sum+=hits[0].damage
    }
    assert.equal(sum,total);
    assert.equal(c.enemies[0].hp,500-31-total)
  }
});

test('alchemy does not amplify a poison potion or incoming poison',()=>{
  const g=island();
  assert(g.award({poisonPotion:1}));
  for(const [slot,item] of Object.entries(accessories('alchemy',4))){
    assert(g.award({[item.k]:1},{},false,item));
    const {id}=g.pack().items.find(i=>i.k===item.k);
    assert(g.bagOp({action:'wear',id,slot}))
  }
  assert.equal(World.bonus(g.pack(),'alchemy'),20);
  const potion=g.pack().items.find(i=>i.k==='poisonPotion');
  assert(g.bagOp({action:'drink',id:potion.id}));
  const before=g.p.hp;
  for(let i=0;i<60;i++)g.tick(dt,{});
  assert.equal(before-g.p.hp,5);

  const c=arena(),env=player('unarmed');
  env.pack.accessories=accessories('alchemy',4);
  // A hostile shot must also ignore a player dose in a restored projectile.
  c.shots.push({kind:'zap',poison:true,poisonTotal:30,x:2.4,z:3,dx:-1,dz:0,speed:12,travel:0,
    range:2,damage:10,slot:0});
  step(c,env);
  assert.equal(env.player.hp,90);
  Combat.tickPoison(env.player,1,c,undefined,env.pack);
  assert.equal(env.player.hp,85);
  assert.deepEqual(readout(c),[])
});

test('practice uses the selected sword quality without retired training or durability loss',()=>{
  const g=island();
  g.own.learned.push('strength');
  assert(g.award({sword:1},{},false,4));
  const sword=g.pack().items.find(i=>i.k==='sword'&&i.quality===4);
  assert(g.bagOp({action:'equip',k:'sword',id:sword.id}));
  const left=Inventory.durability(sword);
  g.tick(dt,{attack:true,aim:{x:1.2,z:1}});
  assert.equal(g.practice.hands[0].swing.damage,72);
  const e=target(g.practice,1.2,1);
  for(let i=0;i<20;i++)g.tick(dt,{});
  assert.equal(e.maxHp-e.hp,72);
  assert.equal(Inventory.durability(Inventory.equipped(g.pack(),'sword',sword.id)),left)
});
