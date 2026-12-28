'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
const map=require('../maps/06-goldrealm.json');
const room=(gold=true)=>Combat.create({id:gold?'goldrealm':'port',stage:2,w:30,h:30});
const adventurer=(x=12,z=12,weapon='sword',elixir=false)=>({
  player:{x,z,dx:0,dz:-1,hp:5000,maxHp:5000,mana:100,energy:100,inv:0},
  weapon,pack:{accessories:elixir?{acc1:{k:'goldElixir',affixes:[]}}:{}},
  bag:{shell:20,ammo:20,stoneArrow:20},
  solid:(x,z)=>x<.5||z<.5||x>29||z>29,
  sound(){},notify(){},drops:[],drop(x,z,loot){this.drops.push(loot)}
});
function tick(c,env,n=1){
  while(n--){
    for(const a of [env.player,env.partner?.player])if(a)a.inv=Math.max(0,a.inv-1/60);
    Combat.step(c,1/60,env)
  }
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
function charged(c,env,e){
  for(let n=0;n<180&&!e.charge;n++)tick(c,env);
  assert(e.charge,e.kind+' must telegraph');
  return e.charge
}
function release(c,env,e){
  const q=e.charge;
  for(let n=0;n<180&&e.charge===q;n++)tick(c,env);
  assert.notEqual(e.charge,q)
}

test('all local creatures and later reinforcements carry gold once at spawn',()=>{
  const c=Combat.create(map,true),boss=Combat.frostEye(c);
  assert(c.goldrealm);
  assert.equal(boss.kind,'goldLord');
  assert.equal(boss.hp,Math.round(Combat.types.goldLord.hp*1.3)*1.5);
  assert.equal(boss.goldCurse,20);
  assert(c.enemies.every(e=>e.goldCurse>=1&&e.goldCurse<=20));
  const restored=JSON.parse(JSON.stringify(c));
  const along=[1,44,88,112].map(x=>Combat.spawn(restored,x,92,'guard').goldCurse);
  assert.deepEqual(along,[1,7,18,20]);
  assert.equal(Combat.spawn(room(false),12,12,'guard').goldCurse,undefined);
  for(let i=0;i<=20;i++)near(Combat.goldSpeed({goldCurse:i}),1-.02*i);
  assert.equal(Combat.goldSpeed({goldCurse:21}),.6)
});

test('attack clocks, bow draw, foot movement and charge speed scale but status timers do not',()=>{
  for(const stacks of [0,10,20]){
    const c=room(false),env=adventurer(),e=Combat.spawn(c,12,8,'guard');
    const speed=1-stacks*.02;
    env.player.goldCurse=e.goldCurse=stacks;
    c.hands[0].cooldown=1;e.cooldown=1;
    tick(c,env,15);
    near(e.z,8+.25*speed*Combat.types.guard.speed);
    near(e.cooldown,1-.25*speed);near(c.hands[0].cooldown,1-.25*speed);
    e.charge={total:1,left:1};Combat.poison(e);
    tick(c,env,15);
    near(e.charge.left,1-.25*speed);near(e.poisonNext,.75);
    env.attack=true;env.weapon='bow';c.hands[0].cooldown=0;
    tick(c,env,25);
    near(c.hands[0].charge.level,.4*speed/World.attacks.bow.charge.seconds);
    const rider=Combat.spawn(c,19,8,'goldRider');
    rider.goldCurse=stacks;rider.rush={speed:5,left:3,damage:10};
    const before=rider.z;
    tick(c,env,6);
    near(rider.z-before,.5*speed)
  }
});

test('golden damage respects invulnerability, shields, the stack cap and each teammate',()=>{
  const c=room(),env=adventurer(),peer=env.partner=adventurer(22,15);
  Combat.spawn(c,12,11,'crawler');
  env.player.inv=3;
  tick(c,env,100);
  assert(!env.player.goldCurse);
  env.player.inv=0;env.player.shield=99;
  tick(c,env,100);
  assert(!env.player.goldCurse);
  env.player.shield=0;env.player.goldCurse=19;
  tick(c,env,300);
  assert(env.player.hp<5000);
  assert.equal(env.player.goldCurse,20);
  assert(!peer.player.goldCurse);
  c.enemies=[];tick(c,env,500);
  assert.equal(env.player.goldCurse,20)
});

test('the wearer can curse on other islands including on a killing blow, once per volley',t=>{
  const c=room(false),env=adventurer(24,24),peer=env.partner=adventurer(12,12,'shotgun',true);
  const e=Combat.spawn(c,12,11,'guard');
  e.frozen=5;e.hp=e.maxHp=400;
  const rng=t.mock.method(Math,'random',()=>.249);
  peer.attack=true;tick(c,env);peer.attack=false;tick(c,env,16);
  assert.equal(e.hp,400-5*World.armory.shotgun.damage);
  assert.equal(e.goldCurse,1);
  assert.equal(rng.mock.callCount(),1);
  rng.mock.mockImplementation(()=>.25);
  tick(c,env,55);peer.attack=true;tick(c,env);peer.attack=false;tick(c,env,16);
  assert.equal(e.goldCurse,1);
  assert.equal(rng.mock.callCount(),2);
  e.hp=1;Combat.poison(e,1);e.poisonNext=0;tick(c,env,2);
  assert.equal(env.drops[0].cursedGold,1);
  const other=Combat.spawn(c,12,11,'crawler');other.frozen=1;other.hp=1;
  rng.mock.mockImplementation(()=>0);
  peer.weapon='sword';c.hands[1].cooldown=0;
  peer.attack=true;tick(c,env,25);
  assert.equal(peer.drops.length,1);
  assert.equal(peer.drops[0].cursedGold,1)
});

test('the guardian, digger and rider lock distinct close and distant attacks across reloads',()=>{
  for(const [kind,distance,skill] of [
    ['goldGuardian',1.7,'rake'],['goldGuardian',4,'dash'],
    ['goldDigger',1.4,'twinCut'],['goldDigger',5,'goldFan'],
    ['goldRider',2,'lance'],['goldRider',6,'dash']
  ]){
    let c=room(),env=adventurer(12,12+distance);
    const e=Combat.spawn(c,12,12,kind);e.goldCurse=13;
    assert.equal(charged(c,env,e).skill,skill);
    c=JSON.parse(JSON.stringify(c));
    release(c,env,c.enemies[0]);
    if(skill==='goldFan')assert.equal(c.shots.length,3);
    tick(c,env,74);
    const times=skill==='twinCut'?2:1;
    assert.equal(env.player.goldCurse,times,kind+' '+skill);
    assert.equal(env.player.hp,5000-times*Math.round(Combat.types[kind].damage*1.2));
    const foe=c.enemies[0];
    if(kind==='goldRider'&&skill==='dash')assert(foe.z>env.player.z+.6);
    foe.hp=1;Combat.poison(foe);foe.poisonNext=0;tick(c,env);
    assert.equal(env.drops[0].cursedGold,1);
    for(const item of Object.keys(env.drops[0]))assert(World.expeditionLoot.has(item),item)
  }
});

test('evading the gold ring, moving behind walls and sidestepping a lance prevent hits',()=>{
  for(const [kind,escape] of [
    ['goldLord','inside'],['goldLord','outside'],['goldRider','side'],
    ['goldRider','wall'],['goldDigger','wall'],['goldGuardian','wall']
  ]){
    const c=room(),env=adventurer(12,14),e=Combat.spawn(c,12,12,kind);
    charged(c,env,e);
    if(escape==='inside')env.player.z=12.6;
    if(escape==='outside')env.player.z=17;
    if(escape==='side')env.player.x+=1;
    if(escape==='wall')env.solid=(x,z)=>z>12.8&&z<13.2;
    tick(c,env,100);
    assert.equal(env.player.hp,5000,kind+' '+escape)
  }
});

test('the king marks both players, interrupts on half HP, and drops the elixir exactly once',()=>{
  const w=World.raid(map,false);
  const c=Combat.create({...map,enemies:map.enemies.filter(e=>e.kind==='goldLord')},true);
  const e=Combat.frostEye(c),env=adventurer(112,96);
  env.partner=adventurer(117,96);
  for(const who of [env,env.partner]){
    who.player.y=4;who.solid=w.solid;who.building=w
  }
  assert.equal(charged(c,env,e).skill,'goldFan');
  release(c,env,e);
  assert.equal(c.shots.length,7);
  assert(c.shots.every(s=>s.owner===e.id&&s.gilded));
  const q=charged(c,env,e);
  assert.equal(q.skill,'goldSpire');
  assert.equal(q.marks.length,2);
  e.hp=e.maxHp/2;
  tick(c,env);
  assert.equal(e.charge.skill,'coronation');assert(e.enraged);
  release(c,env,e);
  assert.equal(charged(c,env,e).marks.length,6);
  const hp=env.player.hp;
  env.player.z+=2;
  release(c,env,e);
  assert.equal(env.player.hp,hp);
  assert(env.partner.player.goldCurse>0);
  // Backing away from the mark now draws a committed charge.
  assert.equal(charged(c,env,e).skill,'goldDrive');
  release(c,env,e);
  assert(e.rush);
  e.hp=1;Combat.poison(e);e.poisonNext=0;
  tick(c,env,120);
  assert(!c.shots.length&&!Combat.frostEye(c));
  assert.equal(env.drops.length,1);
  assert.equal(env.drops[0].cursedGold,1);
  assert.equal(env.drops[0].goldElixir,1)
});

test('an enraged long-range volley still releases nine owner-bound spears',()=>{
  const c=room(),env=adventurer(12,23),e=Combat.spawn(c,12,12,'goldLord');
  e.enraged=true;
  assert.equal(charged(c,env,e).skill,'goldFan');
  release(c,env,e);
  assert.equal(c.shots.length,9);
  assert(c.shots.every(s=>s.gilded&&s.owner===e.id));
  e.hp=1;Combat.poison(e);e.poisonNext=0;tick(c,env);
  assert.equal(c.shots.length,0)
});

// Match the curse and therefore action timing at the actual throne.
function throneKing(c){
  const e=Combat.spawn(c,12,12,'goldLord');
  e.goldCurse=20;
  return e
}

test('a retreat invites pursuit, while a stationary archer gets a fixed mark',()=>{
  for(const retreat of [false,true]){
    const c=room(),env=adventurer(12,19),e=throneKing(c);
    assert.equal(charged(c,env,e).skill,'goldFan');
    if(retreat)env.player.z+=1.75;
    release(c,env,e);
    const start={x:e.x,z:e.z};
    tick(c,env,20);
    assert.deepEqual({x:e.x,z:e.z},start,'did not commit to recovery');
    const next=charged(c,env,e);
    assert.equal(next.skill,retreat?'goldDrive':'goldSpire');
    assert(Math.hypot(e.x-start.x,e.z-start.z)>.5);
    if(!retreat)assert.equal(next.marks[0].z,19)
  }
});

test('the king holds his facing, whiffs a dodged sweep, and delays the return blow',()=>{
  for(const response of ['stay','behind','retreat','partner','roll']){
    const c=room(),env=adventurer(12,14),e=throneKing(c);
    e.lastSkill='goldRing';e.cooldown=0;
    const q=charged(c,env,e);
    assert.equal(q.skill,'goldSweep');assert(!q.reverse);
    if(response==='behind'||response==='partner')env.player.z=10;
    if(response==='retreat')env.player.z=17;
    if(response==='roll')env.player.inv=.8;
    const before=env.player.hp;
    release(c,env,e);
    near(e.dx,0);near(e.dz,1);
    assert.equal(env.player.hp<before,response==='stay');
    if(response==='partner')env.partner=adventurer(12,14);
    tick(c,env,25);
    if(response==='stay'||response==='roll'){
      assert(e.charge?.reverse);assert(e.charge.total>q.total);
      const hp=env.player.hp;
      if(response==='roll')env.player.z=11;
      release(c,env,e);
      assert.equal(env.player.hp<hp,response==='stay');
      assert(!e.followUp&&e.recovery>.5)
    }else{
      assert(!e.charge&&!e.followUp&&e.recovery>.4);
      tick(c,env,27);
      near(e.dx,0);near(e.dz,1);
      assert(!e.moving,'the miss must leave a punish window')
    }
  }
});

test('a royal drive respects walls, dodge frames, both player slots and snapshot resume',()=>{
  for(const response of ['wall','sidestep','roll','hit','crown']){
    let c=room(),env=adventurer(12,17),e=throneKing(c);
    e.cooldown=0;
    const q=charged(c,env,e);
    assert.equal(q.skill,'goldDrive');
    const start=e.z;
    if(response==='sidestep')env.player.x+=3;
    if(response==='wall')env.solid=(x,z)=>z>=14;
    if(response==='hit')env.partner=adventurer(12.3,16.9);
    release(c,env,e);
    assert(e.rush);tick(c,env,4);
    if(response==='roll')env.player.inv=.6;
    if(response==='crown'){
      e.hp=e.maxHp/2;tick(c,env);
      assert(!e.rush&&!e.followUp&&e.charge.skill==='coronation');continue
    }
    c=JSON.parse(JSON.stringify(c));e=c.enemies[0];
    for(let n=0;n<100&&e.rush;n++)tick(c,env);
    near(e.x,12);assert(!e.rush);
    if(response==='wall')assert(e.z<14-.48);
    else near(e.z,start+q.distance);
    const loss=response==='hit'?Math.round(q.damage*1.2):0;
    assert.equal(env.player.hp,5000-loss);
    if(env.partner)assert.equal(env.partner.player.hp,5000-loss);
    tick(c,env,24);
    if(response==='hit'||response==='roll'){
      assert.equal(e.charge?.skill,'goldSweep');assert(e.charge.chain);
      release(c,env,e);assert(!e.followUp&&e.recovery>0)
    }else assert(!e.followUp&&!e.charge&&e.recovery>0)
  }
});

test('the second phase can chain a third swing but then must stop',()=>{
  const c=room(),env=adventurer(12,17),e=throneKing(c);
  e.enraged=true;e.cooldown=0;
  for(const [skill,reverse] of [['goldDrive',false],['goldSweep',false],['goldSweep',true]]){
    const q=charged(c,env,e);
    assert.equal(q.skill,skill);assert.equal(!!q.reverse,reverse);
    release(c,env,e)
  }
  assert(!e.followUp&&e.recovery>.6);
  tick(c,env,42);assert(!e.moving&&!e.charge&&!e.rush);
  tick(c,env,30);assert(e.moving&&e.retreat&&e.strafe)
});

test('telegraphs and gilded effects are finite and leave the replicated state untouched',()=>{
  const c=room(),env=adventurer(12,14),e=throneKing(c);
  const ctx={save(){},restore(){},fillRect(...values){assert(values.every(Number.isFinite));pixels++}};
  let pixels=0;
  for(const d of [2,6,6]){
    Object.assign(env.player,{x:e.x,z:e.z+d});
    charged(c,env,e);
    for(const phase of ['tell','impact']){
      if(phase==='impact'){release(c,env,e);tick(c,env,2)}
      const before=structuredClone(c);
      pixels=0;
      Combat.drawFX(ctx,c,Iso.project,c.clock,()=>true,env.solid);
      assert(pixels>0);
      assert.deepEqual(c,before)
    }
  }
});

test('royal effects share the locked cast, respect line of sight and retain low-flash cues',()=>{
  for(const skill of ['goldFan','goldRing','goldSpire','coronation']){
    const c=room(),env=adventurer(12,skill==='goldRing'?14:18),e=Combat.spawn(c,12,12,'goldLord');
    const sounds=[];
    env.sound=id=>sounds.push(id);
    if(skill==='coronation')e.hp=e.maxHp/2;
    if(skill==='goldSpire')e.lastSkill='goldFan';
    const q=charged(c,env,e);
    assert.equal(q.skill,skill);
    q.left=.2*q.total;
    const paints=[],ctx={save(){},restore(){},fillRect(x,y,w,h){
      assert(Number.isFinite(x+y+w+h));paints.push(this.fillStyle)
    }};
    const before=structuredClone(c);
    Combat.drawRoyalFloor(ctx,c,Iso.project,env.solid,()=>false,false);
    assert.equal(paints.length,0);
    Combat.drawRoyalFloor(ctx,c,Iso.project,env.solid,()=>true,true);
    assert(paints.length>30);
    if(skill==='goldRing')assert(paints.includes('#4ffddd'));
    assert.deepEqual(c,before);
    release(c,env,e);
    assert(sounds.includes(Combat.royalSounds[skill]));
    const bloom=c.fx.find(f=>f.type==='goldBloom');
    assert.equal(bloom.skill,skill);
    if(q.marks){
      assert.equal(bloom.x,q.marks[0].x);assert.equal(bloom.z,q.marks[0].z);
      assert.equal(bloom.radius,q.radius)
    }
    paints.length=0;
    Combat.drawFX(ctx,c,Iso.project,c.clock,()=>true,env.solid,()=>true,true);
    assert(paints.length)
  }
});

test('full golden island sustains a minute of two-player battle and a mid-fight checkpoint',()=>{
  const w=World.raid(map,false),env=adventurer(112,97);
  env.partner=adventurer(114,98);
  for(const who of [env,env.partner]){
    who.player.y=4;who.solid=w.solid;who.building=w
  }
  let c=Combat.create(map,true);
  const skills=new Set();
  for(let n=0;n<3600;n++){
    const king=Combat.frostEye(c);
    if(n===1700)king.hp=king.maxHp/2;
    if(king.charge)skills.add(king.charge.skill);
    if(n===1800)c=JSON.parse(JSON.stringify(c));
    tick(c,env);
    for(const e of c.enemies){
      assert(Number.isFinite(e.x+e.z+e.hp));
      assert(!w.solid(e.x,e.z),e.kind+' entered a solid cell')
    }
  }
  assert.deepEqual(skills,new Set(['goldRing','goldSpire','goldFan','coronation','goldDrive','goldSweep']));
  assert(env.player.goldCurse>0&&env.partner.player.goldCurse>0)
});
