'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();

function inspect(k,stats={},bag={},quality=0){
  const profile={bag,learned:['magicBook','staff'],spell:'pulse',bookSpell:'pulse'};
  const pack={accessories:{acc1:{k:'runShoes',affixes:Object.entries(stats).map(([stat,value])=>({stat,value}))}}};
  const copy={k,quality};
  const show=loot=>WeaponDamage.describe(k,{profile,pack,copy,loot});
  return {copy,pack,profile,show}
}

test('the first swing or volley matches the inspected copy for every weapon at ordinary and legendary quality',()=>{
  for(const k of World.weaponDesigns)for(const q of [0,4]){
    const bag={knife:1,poisonKnife:1,ammo:1,shell:1,ironArrow:3};
    const {pack,copy,show}=inspect(k,{melee:3,ranged:-4,magic:-5,physical:5,alchemy:4},bag,q);
    const {lines}=show();
    const c=Combat.create({w:20,h:16});
    Combat.step(c,1/60,{
      player:{x:2,z:3,dx:1,dz:0,hp:100,maxHp:100,mana:100,energy:100,inv:0},aim:{x:10,z:3},
      weapon:k,bag,pack,spell:'pulse',damageBonus:()=>Inventory.damageBonus(copy),
      attack:!!World.attacks[k].spinThrow,tap:true,solid:()=>false,sound(){},notify(){},drop(){}
    });
    const swing=c.hands[0].swing;
    const key=k+' / '+q;
    assert.equal(lines[0].type,World.casters.includes(k)?'spell':'physical',key);
    assert.equal(parseInt(lines[0].value),swing?.damage??c.shots[0]?.damage,key);
    if(swing?.rotating)assert.equal(Number(lines[1].value),swing.throwDamage,key);
    if(c.shots.length>1)assert.equal(lines[0].value,c.shots[0].damage+' × '+c.shots.length,key);
    if(k==='poisonKnife')assert.equal(parseInt(lines[1].value),c.shots[0].poisonTotal,key)
  }
});

test('mixed volleys combine looted and carried arrows without spending or stacking toxin',()=>{
  const bag={blastArrow:1,ironArrow:5},loot={poisonStoneArrow:2};
  const {show}=inspect('fanbow',{physical:5,alchemy:5},bag);
  const {lines}=show(loot);
  assert.deepEqual(lines.map(l=>l.type),['physical','physical','physical','alchemy']);
  assert.deepEqual(lines.map(l=>parseInt(l.value)),[34,27,27,26]);
  assert.match(lines[2].label,/淬毒石箭/);
  assert.match(lines[2].value,/× 2/);
  assert.deepEqual(bag,{blastArrow:1,ironArrow:5});
  assert.deepEqual(loot,{poisonStoneArrow:2});
  delete bag.blastArrow;
  delete bag.ironArrow;
  assert.equal(show(loot).lines.length,1);
  assert.match(show(loot).conditions.join(' '),/需 3 支箭/)
});

test('switching spells keeps damage, healing, shields and summon hits separate',()=>{
  const {show,profile}=inspect('staff',{magic:5,healing:6,physical:5,alchemy:5},{},4);
  for(const [id,expected] of Object.entries({fireball:[132,82],gust:[41],wisp:[50],mend:[37],refresh:[30],barrier:[40]})){
    profile.spell=id;
    const {lines,bonuses}=show();
    assert.deepEqual(lines.map(l=>parseInt(l.value)),expected,id);
    if(id==='gust')assert.equal(lines[0].value,'41 × 3');
    const support=id==='mend'||id==='barrier'||id==='refresh';
    assert.ok(lines.every(l=>l.type===(support?'support':'spell')),id);
    assert.equal(bonuses.some(b=>b.includes('法术伤害')),!support,id);
    assert.ok(!bonuses.some(b=>/物理|炼金/.test(b)),id)
  }
});

test('a refreshed poison keeps its next tick, fractional damage and original dose after unequipping',()=>{
  const {pack}=inspect('poisonKnife',{alchemy:2});
  const total=WeaponDamage.poisonTotal(pack);
  assert.equal(total,26);
  const actor={hp:100};
  Combat.poison(actor,0,total);
  pack.accessories={};
  const c={fx:[]};
  for(let i=0;i<5;i++){
    Combat.tickPoison(actor,.75,c,{});
    Combat.poison(actor,0,total);
    Combat.tickPoison(actor,.25,c,{})
  }
  assert.equal(c.fx.length,5);
  assert.equal(actor.hp,74);
  Combat.tickPoison(actor,4,c,{});
  assert.equal(actor.poisonTotal,undefined);
  assert.equal(actor.poisonCarry,undefined);
  // Saves made before bonus damage have only the remaining time and count.
  Object.assign(actor,{poisonTicks:2,poisonNext:1});
  const before=actor.hp;
  Combat.tickPoison(actor,2,c,{});
  assert.equal(before-actor.hp,10)
});
