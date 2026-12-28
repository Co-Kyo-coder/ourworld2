'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
const maps=require('./routes-fixture.cjs');
const speed=3.95;

function duel(kind,distance=4,rate=60){
  const m=maps.find(m=>m.enemies.some(e=>e.kind===kind));
  let c=Combat.create({w:96,h:96,id:m?.id||'test',theme:m?.theme,stage:m?.stage});
  const e=Combat.spawn(c,40,40,kind);
  const p={x:40+distance,z:40,hp:100,maxHp:100,dx:-1,dz:0,inv:0};
  const env={player:p,weapon:'unarmed',bag:{},solid:()=>false,sound(){},notify(){},drop(){}};
  function step(vx=0,vz=0){
    const stride=speed*(p.slow>0?.6:1)*Combat.goldSpeed(p)/rate;
    p.x+=vx*stride;p.z+=vz*stride;
    p.inv=Math.max(0,p.inv-1/rate);p.slow=Math.max(0,(p.slow||0)-1/rate);
    Combat.step(c,1/rate,env)
  }
  return {c,e,p,env,step,restore(){c=JSON.parse(JSON.stringify(c));return c.enemies[0]}}
}

test('running the same four-cell circle no longer dodges the entire roster',()=>{
  const hit=[];
  for(const [kind,stats] of Object.entries(Combat.types)){
    if(!stats.damage||Combat.isBoss(kind))continue;
    const {p,step}=duel(kind);
    for(let i=1;i<=480&&p.hp===100;i++){
      const a=i*speed/240;
      p.x=40+4*Math.cos(a);p.z=40+4*Math.sin(a);
      step()
    }
    if(p.hp<100)hit.push(kind)
  }
  assert(hit.length>=12,hit.join(', '));
  assert(hit.some(k=>Combat.types[k].skill==='dash'));
  assert(hit.some(k=>['drone','security','reaper','fisher','medic','sniper'].includes(k)));
  assert(hit.some(k=>['carrier','sled','suppressor','reefcrab'].includes(k)));
});

test('read the visible strafe, commit once and miss a reversal, even across a save',()=>{
  for(const rate of [30,60,120])for(const kind of ['hound','drone','carrier'])for(const reverse of [false,true]){
    const {e,p,step,restore}=duel(kind,kind==='hound'?2.7:4,rate);
    p.z-=1.4;
    for(let i=0;i<rate&&!e.charge;i++)step(0,1);
    assert(e.charge,kind);
    assert(e.charge.marks?e.charge.marks[0].z>p.z+.7:e.dz>.21,kind+' lead');
    const saved=restore(),aim=[saved.dx,saved.dz];
    for(let i=0;i<rate*1.45&&p.hp===100;i++){
      step(0,reverse?-1:1);
      if(saved.charge||saved.rush)assert.deepEqual([saved.dx,saved.dz],aim)
    }
    assert.equal(p.hp===100,reverse,kind+' '+rate+'Hz '+reverse)
  }
});

test('a shooter strafes in recovery and keeps facing its target',()=>{
  const {p,e,step}=duel('drone',4);
  for(let i=0;i<100&&!e.attack;i++)step();
  assert(e.attack);
  for(let i=0;i<40;i++)step();
  assert(Math.abs(e.z-40)>.35);
  const x=p.x-e.x,z=p.z-e.z;
  assert((x*e.dx+z*e.dz)/Math.hypot(x,z)>.99)
});

test('losing sight sends the hunter to the last sighting, not an invisible player',()=>{
  const {p,e,env,step}=duel('hound',6);
  step();
  assert(e.alert);
  env.solid=(x,z)=>z>41;
  p.z=46;p.x=39;
  for(let i=0;i<80;i++)step();
  assert(e.x>45&&e.z===40);
  assert(!e.charge);
  for(let i=0;i<330;i++)step();
  assert(!e.alert&&Math.hypot(e.x-40,e.z-40)<1)
});

test('an alerted patrol calls nearby allies once, without chaining through the next group',()=>{
  const {c,e,step}=duel('guard',5);
  const ally=Combat.spawn(c,34,40,'guard'),next=Combat.spawn(c,28,40,'guard');
  const animal=Combat.spawn(c,34,43,'wolf');
  step();
  assert(e.alert&&ally.alert&&ally.x>34);
  assert(!next.alert&&!animal.alert)
});

test('a chase ends outside the post and returning does not heal the attacker',()=>{
  const {p,e,step}=duel('hound',3);
  const before=e.hp-=7;
  p.hp=p.maxHp=999;
  let far=0;
  for(let i=0;i<750;i++){
    step(i<600?1:0);
    far=Math.max(far,e.x-40)
  }
  assert(far>12&&far<26,'maximum chase distance '+far);
  assert(e.x<41&&!e.alert);
  assert.equal(e.hp,before)
});

test('warden substitutes ranged pressure for a sweep or vent outside its reach',()=>{
  for(const enraged of [false,true]){
    const {e,step}=duel('warden',8);
    Object.assign(e,{enraged,turn:enraged?1:3,cooldown:0});
    step();
    assert.equal(e.charge.skill,'hook')
  }
});

test('when everyone goes upstairs the ground patrol returns without hitting the upper floor',()=>{
  const {p,env,e,step}=duel('guard',6);
  env.building={houseAt:()=>({loft:true})};
  for(let i=0;i<55;i++)step();
  assert(e.x>42);
  p.y=3;
  for(let i=0;i<480;i++)step();
  assert(!e.alert&&!e.post&&!e.charge&&e.x<41);
  assert.equal(p.hp,100)
});

test('each round of a burst kicks the rifle without swivelling the locked firing lane',()=>{
  const {p,e,step,c}=duel('security');
  for(let n=0;n<90&&!e.burst;n++)step();
  assert(e.burst);
  const first=[e.dx,e.dz];
  p.z+=3;
  let rounds=1;
  for(let i=0;i<60&&e.burst;i++){
    step();
    assert.deepEqual([e.dx,e.dz],first);
    if(e.attack===1)rounds++
  }
  assert.equal(rounds,3);
  assert.equal(c.shots.length,3)
});

test('enemies start looking back during recovery without moving or attacking early',()=>{
  for(const hz of [30,60,120])for(const kind of ['wolf','guard','drone','warden','frostEye']){
    const {e,step}=duel(kind,1.5,hz);
    Object.assign(e,{attack:1,dx:-1,dz:0,cooldown:1.5,alert:3});
    let first=0;
    for(let t=1;t<=Math.floor(.235*hz);t++){
      step();
      if(!first&&e.dx>-.999)first=t/hz;
      assert.equal(e.x,40);assert.equal(e.z,40);
      assert(!e.charge&&!e.rush&&e.cooldown>1);
      assert(Math.abs(Math.hypot(e.dx,e.dz)-1)<1e-8)
    }
    assert(first>0&&first<=.101,kind+' delayed turn at '+hz);
    assert(e.dx>.98,kind+' did not face the new position at '+hz)
  }
});

test('a close swing adjusts in preparation, then leaves its painted arc fixed after reload',()=>{
  for(const kind of ['guard','crawler','sawbot','goldGuardian','goldDigger']){
    const {e,p,step,restore}=duel(kind,1.15);
    e.cooldown=0;step();
    assert(e.charge.pivot);
    const before=e.dx;
    p.z+=.72;
    for(let n=0;n<20&&e.charge.pivot;n++)step();
    assert(e.dz>.25&&e.dx<before,kind+' missed the sidestep');
    assert(e.charge.left>=.24-1e-7);
    const saved=restore(),locked=[saved.dx,saved.dz],q=saved.charge;
    p.x=39;p.z=40;
    for(let n=0;n<80&&saved.charge===q;n++){
      step();assert.deepEqual([saved.dx,saved.dz],locked)
    }
    assert(saved.charge!==q&&p.hp===100,kind+' backstep through the locked arc')
  }
});

test('the king can pivot freely under the full curse, but still has to face the target before casting',()=>{
  for(const hz of [30,60,120])for(const enraged of [false,true]){
    const {e,step}=duel('goldLord',2,hz);
    Object.assign(e,{dx:-1,dz:0,cooldown:0,goldCurse:20,enraged});
    let ticks=0;
    while(!e.charge&&ticks<hz){
      step();ticks++;
      assert(!e.charge||e.dx>.999)
    }
    assert(ticks/hz>.25&&ticks/hz<=(enraged?.31:.39),'turn time '+ticks/hz);
  }
});
