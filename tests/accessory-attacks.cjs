'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();

function setup(weapon,...gear){
  const c=Combat.create({w:20,h:12});
  const accessories=Object.fromEntries(gear.map((k,i)=>['acc'+(i+1),{k,quality:0,affixes:[]}]));
  const p={x:2,z:3,dx:1,dz:0,hp:100,maxHp:100,mana:100,energy:100,inv:0};
  const env={weapon,player:p,aim:{x:10,z:3},pack:{accessories},bag:{stoneArrow:6,ammo:6,shell:3,poisonKnife:6},
    solid:()=>false,notify(){},sound(){},drop(){}};
  const step=(n=1)=>{for(let i=0;i<n;i++)Combat.step(c,.01,env)};
  const preview=()=>WeaponDamage.describe(weapon,{profile:{bag:env.bag},pack:env.pack});
  return {c,p,env,step,preview}
}

test('bow and crossbow draw time and full-draw bonus use the stronger of each component',()=>{
  for(const k of ['bow','crossbow'])for(const [gear,scale,power] of [
    [[],1,1],[['coastGuardTab'],.6,1],[['hunterRing'],1,1.8],
    [['rangerRing'],.65,1.8],[['rangerRing','hunterRing','coastGuardTab'],.6,1.8]
  ]){
    const time=Number((World.attacks[k].charge.seconds*scale).toFixed(3));
    const base=World.armory[k].damage+World.arrows.stoneArrow;
    for(const extra of [-1,0,60]){
      const {c,env,step,preview}=setup(k,...gear);
      assert(preview().action.includes('蓄力 '+time+' 秒'));
      assert.equal(preview().conditions.some(t=>t.includes('80%')),power===1.8);
      env.attack=true;step(Math.round(time*100)+extra);
      assert.equal(c.shots.length,0);
      env.attack=false;step();
      assert.equal(c.shots[0].damage,extra<0?base:Math.round(base*power));
      assert(!c.shots[0].through);
      assert.equal(env.bag.stoneArrow,5)
    }
  }
});

test('a full three-arrow volley retains projectile speed, mixed ammo, splash and poison damage types',()=>{
  const {c,env,step}=setup('fanbow','rangerRing');
  env.bag={blastArrow:1,poisonIronArrow:1,stoneArrow:1};
  env.attack=true;step(100);env.attack=false;step();
  assert.deepEqual(env.bag,{blastArrow:0,poisonIronArrow:0,stoneArrow:0});
  assert.equal(c.shots.length,3);
  for(const [i,k] of ['poisonIronArrow','blastArrow','stoneArrow'].entries()){
    assert.equal(c.shots[i].damage,Math.round((World.armory.fanbow.damage+World.arrows[k])*1.8));
    assert.equal(c.shots[i].speed,World.armory.fanbow.speed*World.attacks.fanbow.charge.maxSpeed)
  }
  assert.equal(c.shots[1].splash,Math.round(World.fieldGoods.blastArrow.splash*1.8));
  assert.equal(c.shots[0].poisonTotal,25)
});

test('a sling cancels recoil and drift without collapsing the shotgun spread or stacking lens bonuses',()=>{
  for(const [gear,scale] of [[['patrolSling'],1],[['lookoutSling'],1.9],[['beaconLens','lookoutSling'],2]]){
    const {c,env,step,preview}=setup('shotgun',...gear);
    const hand=c.hands[0],base=World.armory.shotgun.damage;
    env.recoil=()=>assert.fail('sling wearer moved by recoil');
    const display=preview();
    assert(display.bonuses.some(t=>t.includes('无后退')));
    if(scale>1)assert(display.conditions.some(t=>t.includes('首发伤害 '+Math.round(base*scale))));
    for(const [time,expected] of [[0,scale],[2.99,1],[3,scale]]){
      if(time)step(time*100-1);
      env.tap=true;hand.drift=.2;step();env.tap=false;
      assert.equal(c.shots.length,5);
      assert.equal(hand.drift,0);
      assert.equal(c.shots[2].dz,0);
      assert(c.shots[0].dz<0&&c.shots[0].dz===-c.shots[4].dz);
      assert(c.shots.every(s=>s.damage===Math.round(base*expected)))
    }
    assert.equal(env.bag.shell,0)
  }
});

test('island practice retains the last shot until the lens really has rested for three seconds',()=>{
  const g=island();
  assert(g.award({gun:1,lookoutSling:1}));
  const sling=g.pack().items.find(i=>i.k==='lookoutSling');
  assert(g.bagOp({action:'wear',slot:'acc1',id:sling.id}));
  assert(g.bagOp({action:'equip',k:'gun'}));
  const shoot=()=>{
    g.tick(1/60,{tap:true,aim:{x:4,z:1}});
    return g.practice.shots[0].damage
  };
  assert.equal(shoot(),48);
  for(let i=0;i<119;i++)g.tick(1/60,{});
  assert.equal(shoot(),25);
  for(let i=0;i<180;i++)g.tick(1/60,{});
  assert(!g.practice);
  assert.equal(shoot(),48)
});

test('bracer speed applies to sword and anchor only, switching to the largest active bonus after a roll',()=>{
  for(const [gear,active,speed] of [
    [['loggersBracer'],false,1.15],[['trailBracer'],false,1],[['trailBracer'],true,1.25],
    [['trailBracer','loggersBracer'],false,1.15],[['trailBracer','loggersBracer'],true,1.25]
  ])for(const weapon of ['sword','anchor','gun','unarmed']){
    const {c,p,env,step}=setup(weapon,...gear);
    p.trailTime=active?3:0;
    env.attack=true;step();
    const hand=c.hands[0],start=hand.cooldown;
    step(5);
    if(weapon==='anchor'){
      const {period}=World.attacks.anchor.spinThrow;
      assert(Math.abs(hand.swing.cut-.06*speed/period)<1e-8)
    }else assert(Math.abs(start-hand.cooldown-.05*(weapon==='sword'?speed:1))<1e-8)
  }
});

test('each successful cast grants one independent tide ward with a 30% max HP limit',()=>{
  for(const [gear,points] of [[['tideEarring'],6],[['tideSeal'],4],[['tideSeal','tideEarring'],6]]){
    const {c,p,env,step}=setup('staff',...gear);
    p.maxHp=p.hp=150;
    const cast=spell=>{
      env.spell=spell;env.tap=true;c.hands[0].cooldown=0;step();env.tap=false
    };
    cast('mend');assert(!p.ward);
    cast('gust');assert.equal(c.shots.length,3);assert.equal(p.ward,points);
    cast('barrier');assert.equal(p.shield,40);assert.equal(p.tideWard,points*2);
    cast('barrier');assert.equal(p.tideWard,points*2);
    cast('wisp');assert.equal(c.summons.length,1);assert.equal(p.tideWard,points*3);
    p.mana=0;cast('pulse');assert.equal(p.tideWard,points*3);
    p.mana=200;
    for(let i=0;i<12;i++)cast('pulse');
    assert.equal(p.ward,45);assert.equal(p.tideWard,45);assert.equal(p.shield,40)
  }
});

test('poison amplifies the full knife dose only once, and the sample vial also boosts summon hits',()=>{
  for(const [gear,dose,summon] of [
    [[],25,16],[['lethalBelt'],35,16],[['sampleVial'],30,19],[['lethalBelt','sampleVial'],35,19]
  ]){
    const {c,env,step,preview}=setup('poisonKnife',...gear);
    const foe=Combat.spawn(c,4,3,'guard');
    foe.frozen=20;foe.hp=foe.maxHp=1000;
    assert.equal(parseInt(preview().lines.at(-1).value),dose);
    env.tap=true;step();env.tap=false;step(20);
    assert.equal(foe.poisonTotal,dose);
    assert.equal(foe.hp,981,'the initial hit precedes the poison');
    c.summons.push({slot:0,kind:'wisp',x:2,z:3,life:.1,cooldown:0});
    step(50);
    assert.equal(foe.hp,981-summon);
    step(460);
    assert.equal(foe.hp,981-summon-dose);
    assert(!foe.poisonTicks)
  }
});

test('knife previews distinguish the main knife, side damage and independent poison chances',()=>{
  for(const [gear,side,rate,speed] of [
    [['knifeMaster','lethalBelt'],10,25,20],
    [['knifeMaster','lethalBelt','knifeStrap','knifeBadge','toxinBelt'],11,30,25]
  ]){
    const {env,preview}=setup('knife',...gear);
    env.bag.knife=1;
    const {lines,conditions,bonuses}=preview();
    assert.equal(lines[0].value,'19');
    assert.equal(lines[1].value,side+' × 2');
    assert.equal(parseInt(lines[2].value),35);
    assert(conditions.some(t=>t.includes(rate+'% 概率')));
    assert(bonuses.some(t=>t.includes('投掷频率 +'+speed+'%')))
  }
});
