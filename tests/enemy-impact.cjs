'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install({modules:['raster','attacks','world','damage','combat']});

function encounter(kind,protection={}){
  const c=Combat.create({w:12,h:12});
  const enemy=Combat.spawn(c,2,5,kind);
  enemy.dx=1;enemy.dz=0;
  const player={x:6,z:5,dx:-1,dz:0,hp:100,maxHp:100,inv:0,...protection};
  const env={player,weapon:'sword',bag:{},solid:()=>false,sound(){},notify(){},drop(){}};
  function tick(n=1){
    while(n--){
      player.inv=Math.max(0,player.inv-1/60);
      Combat.step(c,1/60,env)
    }
  }
  // Start at the release frame so choices made by the AI cannot mask a hit.
  function release(skill,props={}){
    enemy.charge={skill,total:1,left:.01,distance:6,damage:Combat.types[kind].damage,...props};
    tick()
  }
  return {c,enemy,player,env,tick,release}
}

test('the warden pulls a wounded target towards him, but cannot hook through a roll',()=>{
  for(const inv of [0,1]){
    const {player,release}=encounter('warden',{inv});
    release('hook');
    assert.equal(player.hp,inv?100:76);
    assert.equal(player.pushX||0,inv?0:-3);
    assert.equal(player.pushZ||0,0)
  }
});

test('a charging forklift knocks the target forward only when the impact deals damage',()=>{
  const damage=Combat.types.fork.damage;
  for(const shield of [0,damage]){
    const {enemy,player,tick}=encounter('fork',{shield});
    enemy.rush={speed:8,left:6,damage};
    tick(32);
    assert.equal(player.hp,100-damage+shield);
    assert.equal(player.shield,0);
    if(shield)assert(!player.pushX);
    else assert(player.pushX>0);
    assert(!player.pushZ)
  }
});

test('a mine detonates once even when the player stays until the hurt immunity ends',()=>{
  const {c,enemy,player,tick,release}=encounter('sled');
  release('mine',{marks:[{x:player.x,z:player.z}],radius:1.05});
  enemy.frozen=4;
  tick(15);
  assert.equal(player.hp,100,'the mine has not armed yet');
  tick(90);
  assert.equal(player.inv,0);
  assert.equal(player.hp,100-Combat.types.sled.damage);
  assert(!c.fx.some(f=>f.mine))
});

test('a net slows on penetrating damage, never through a full shield, roll or god mode',()=>{
  const damage=Combat.types.fisher.damage;
  for(const [protection,godMode,loss] of [
    [{},false,damage],[{shield:damage-1},false,1],[{shield:damage},false,0],
    [{inv:1},false,0],[{},true,0]
  ]){
    const {c,env,player,tick,release}=encounter('fisher',protection);
    env.godMode=godMode;
    release('net');
    assert.equal(c.shots.length,1);
    tick(40);
    assert.equal(c.shots.length,0);
    assert.equal(player.hp,100-loss);
    if(protection.shield)assert.equal(player.shield,0);
    assert.equal(!!player.slow,loss>0)
  }
});

test('a sword can push a creature across a level tile boundary but never over a cliff',()=>{
  for(const cliff of [false,true]){
    const {env,enemy,player,tick}=encounter('crawler');
    enemy.x=5.38;enemy.charge={total:5,left:5};
    player.x=4;player.dx=1;
    env.solid.connected=(x,z,u,v)=>!cliff||(x<5.5)===(u<5.5);
    env.attack=true;tick();env.attack=false;tick(35);
    assert(enemy.hp<enemy.maxHp&&enemy.x>5.38,'the sword must land and start the push');
    assert.equal(enemy.x<5.5,cliff)
  }
});
