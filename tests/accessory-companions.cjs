'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
require('./canvas-fixture.cjs')();

function user(...gear){
  const accessories={};
  gear.forEach((k,i)=>accessories['acc'+(i+1)]={k,n:1,quality:0,affixes:[]});
  return {player:{x:2,z:3,y:0,dx:1,dz:0,hp:100,maxHp:100,mana:0,energy:100,inv:0},
    weapon:'sword',bag:{},pack:{accessories},solid:()=>false,notify(){},sound(){},drop(){}}
}
const arena=()=>Combat.create({w:20,h:18});
function target(c,x,z=3,kind='guard'){
  const e=Combat.spawn(c,x,z,kind);
  e.charge={skill:'wait',left:15,total:15,distance:1};
  return e
}
function tick(c,env,n=1){
  for(let i=0;i<n;i++)Combat.step(c,1/60,env)
}
test('the pupil tracks only visible hostiles within six cells and never replaces a summon',()=>{
  const env=user('frostPupil'),c=arena();
  const pet={kind:'sentinel',x:2,z:3,slot:0,life:12,cooldown:10};
  c.summons.push(pet);
  const hidden=target(c,2,5),outside=target(c,2,9.01);
  target(c,3,2,'hare');
  env.visible=e=>e!==hidden;
  env.wearWeapon=()=>assert.fail('pupil used weapon durability');
  tick(c,env,5);
  assert.equal(c.shots.length,0);
  const enemy=target(c,8);
  env.solid=x=>x>4&&x<5;
  tick(c,env,5);
  assert.equal(c.shots.length,0);
  env.solid=()=>false;
  tick(c,env);
  assert.equal(c.shots[0].kind,'frostPupil');
  assert.deepEqual(c.summons,[pet]);
  while(c.shots.length)tick(c,env);
  assert.equal(enemy.maxHp-enemy.hp,18);
  assert(enemy.frozen>.98&&enemy.frozen<=1);
  assert.equal(outside.hp,outside.maxHp);
  assert.equal(hidden.hp,hidden.maxHp);
  assert.equal(c.fx.find(f=>f.type==='number').damageType,'spell');
  assert.equal(c.hands[0].impact,undefined);
  tick(c,env,61);assert.equal(enemy.frozen,0);
  env.player.x=4;tick(c,env);
  assert(Math.hypot(c.pupils[0].x-4,c.pupils[0].z-3)<.56);
  env.pack.accessories={};tick(c,env,200);
  assert.equal(c.pupils.length,0);assert.equal(c.shots.length,0);
  assert.equal(env.player.mana,0)
});
test('the guest pupil fires every three seconds without mana and cannot freeze a boss',()=>{
  const c=arena(),host=user(),guest=host.partner=user('frostPupil');
  host.player.z=10;host.visible=()=>false;guest.visible=()=>true;
  const boss=target(c,6,3,'warden');boss.dx=1;
  tick(c,host);
  assert.equal(c.shots[0].slot,1);
  tick(c,host,179);
  assert.equal(c.shots.length,0);assert(!boss.frozen);
  assert.equal(boss.maxHp-boss.hp,18);
  tick(c,host);assert.equal(c.shots[0].slot,1);
  guest.player.hp=0;tick(c,host);
  assert.equal(c.pupils.length,0)
});
test('the pupil aims down from the barrel, traverses during reload and does not skip close targets',()=>{
  const env=user('frostPupil'),c=arena(),e=target(c,7);
  env.player.y=1;
  env.building={houseAt(){},heightAt:()=>0};
  tick(c,env);
  const eye=c.pupils[0],s=c.shots[0],reach=s.travel+.5*Math.cos(eye.pitch);
  assert.equal(eye.lastShot,c.clock);
  assert(eye.pitch<0&&eye.h>2);
  assert(Math.abs(s.x-eye.x-s.dx*reach)<1e-6);
  assert(Math.abs(s.z-eye.z-s.dz*reach)<1e-6);
  assert(Math.abs(s.launch.y+s.launch.slope*s.launch.span-.64)<1e-6);
  assert(Math.abs(s.launch.y-eye.y-eye.h-.5*Math.sin(eye.pitch))<1e-6);
  e.x=2;e.z=7;
  tick(c,env,25);
  assert(c.pupils[0].dz>.95);
  tick(c,env,137);
  assert(c.pupils[0].charge>.4&&!c.shots.length);
  const near=arena(),other=user('frostPupil'),victim=target(near,2.62);
  tick(near,other);
  assert.equal(victim.maxHp-victim.hp,18)
});
test('the orbit clears the wearer on the near side and banks behind a moving player',()=>{
  const p=user().player;
  p.lift=1.2;
  for(let i=0;i<360;i++){
    const eye=Combat.pupilPose(p,0,i/60);
    const [,y]=Iso.project(eye.x-p.x,eye.z-p.z,eye.h-p.lift);
    assert(y<-45)
  }
  const t=Math.PI/1.12;
  const still=Combat.pupilPose(p,0,t);
  p.leanZ=1;
  const moving=Combat.pupilPose(p,0,t);
  assert(moving.z<p.z&&moving.bank<still.bank);
  assert(Math.abs(moving.x-p.x)<Math.abs(still.x-p.x))
});
test('frost pupil has changing camera depth, articulated recoil and terrain clipping',()=>{
  const eye=Combat.pupilPose(user().player,0,0),ctx={drawImage(){}};
  function draw(age,steady=false){
    let frame;
    Combat.drawPupil(ctx,0,0,1,{...eye,lastShot:1-age},(pixels,depth)=>{
      const solid=depth.filter(d=>d>-100);
      assert(solid.length>150&&Math.max(...solid)-Math.min(...solid)>7);
      frame=pixels.slice();pixels.fill(0)
    },false,steady);
    return frame
  }
  const idle=draw(1),firing=draw(.06);
  assert.notDeepEqual(idle,firing);
  assert.deepEqual(draw(1,true),draw(.2,true));
  const turn=Iso.turn;
  try{
    const poses=new Set();
    for(let i=0;i<8;i++){
      poses.add(Buffer.from(draw(1).buffer).toString('base64'));Iso.rotate(.5)
    }
    assert.equal(poses.size,8);
    assert.deepEqual(draw(1),idle)
  }finally{Iso.rotate(turn-Iso.turn)}
});
test('a missed melee strike repeats once at its original position after one second',()=>{
  const c=arena(),env=user('slowWatch','captainTassel');
  env.wearWeapon=()=>assert.fail('the echo wore a weapon');
  env.attack=true;tick(c,env);env.attack=false;
  tick(c,env,20);
  const shadow=c.fx.find(f=>f.type==='afterimage');
  assert(shadow);
  const early=target(c,3),late=target(c,3.4),behind=target(c,1);
  const moved=target(c,10);
  env.player.x=9;env.weapon='saber';
  tick(c,env,59-Math.round(shadow.age*60));
  assert.equal(early.hp,early.maxHp);
  early.z=10;
  const saved=JSON.parse(JSON.stringify(c));
  tick(saved,env);
  assert(saved.fx.find(f=>f.type==='afterimage').cut>0);
  tick(saved,env,5);
  const hit=saved.enemies.find(e=>e.id===late.id);
  assert.equal(hit.maxHp-hit.hp,Math.round(World.swordDamage*.35));
  for(const other of [early,behind,moved])assert.equal(saved.enemies.find(e=>e.id===other.id).hp,other.maxHp);
  assert(!saved.hands[0].tassel);
  tick(saved,env,90);
  assert.equal(hit.maxHp-hit.hp,Math.round(World.swordDamage*.35));
  assert(!saved.fx.some(f=>f.type==='afterimage'))
});
test('an echo can hit multiple targets but not through a wall, and does not wear the blade twice',()=>{
  const c=arena(),env=user('slowWatch'),first=target(c,3);
  first.frozen=5;
  let wear=0;
  env.wearWeapon=()=>{wear++};
  env.attack=true;tick(c,env);env.attack=false;tick(c,env,21);
  assert.equal(wear,1);
  const second=target(c,3,3.45),blocked=target(c,3.7);
  env.solid=x=>x>=3.5;
  tick(c,env,65);
  const extra=Math.round(.35*World.swordDamage);
  assert.equal(first.maxHp-first.hp,World.swordDamage+extra);
  assert.equal(second.maxHp-second.hp,extra);
  assert.equal(blocked.maxHp,blocked.hp);
  assert.equal(wear,1)
});
test('each weapon repeats the contact arc one second later across frame rates',()=>{
  const weapons=Object.keys(World.attacks).filter(k=>World.attacks[k].mode==='melee'&&k!=='anchor');
  for(const hz of [30,60,120])for(const weapon of weapons){
    const c=arena(),env=user('slowWatch'),e=target(c,3);
    e.hp=e.maxHp=500;e.frozen=10;
    env.weapon=weapon;
    const hits=[];
    for(let frame=0;frame<2*hz;frame++){
      const before=e.hp;
      env.attack=frame===0;
      Combat.step(c,1/hz,env);
      if(e.hp!==before)hits.push({frame,damage:before-e.hp})
    }
    assert.equal(hits.length,2,weapon);
    assert.equal(hits[1].frame-hits[0].frame,hz,weapon);
    // The first burn tick coincides with the physical echo, on every clock.
    const echo=Math.round(hits[0].damage*.35);
    if(weapon==='torch'){
      const tick=World.armory.torch.burnDamage;
      assert.equal(hits[1].damage,echo+tick,weapon);
      assert.ok(e.burn);
      assert.equal(e.burn.ticks,World.armory.torch.burnSeconds)
    }else assert.equal(hits[1].damage,echo,weapon)
  }
});
test('releasing an anchor after a partial turn cannot replay a full circle behind the wielder',()=>{
  const c=arena(),env=user('slowWatch');
  env.weapon='anchor';env.attack=true;tick(c,env,5);
  env.attack=false;tick(c,env,5);
  const behind=target(c,1);
  tick(c,env,80);
  assert.equal(behind.hp,behind.maxHp)
});
test('the world renderer replays the saved weapon and displays the pupil independently',()=>{
  const g=Game.create(document.createElement('canvas'));
  g.own.minute=720;
  assert(g.award({frostPupil:1}));
  const slot=Inventory.accessorySlot(g.pack(),'frostPupil');
  assert(g.bagOp({action:'wear',slot,id:g.pack().items.find(i=>i.k==='frostPupil').id}));
  const eye=Combat.drawPupil;
  let idle=0;
  Combat.drawPupil=(...args)=>{idle++;eye(...args)};
  try{g.view.draw(g,1/60)}finally{Combat.drawPupil=eye}
  assert.equal(idle,1);
  const c=g.practice=arena(),env=user('slowWatch','frostPupil');
  env.player=g.p;
  env.attack=true;tick(c,env);env.attack=false;tick(c,env,30);
  assert.equal(c.pupils.length,1);
  const f=c.fx.find(f=>f.type==='afterimage');
  assert(f);f.age=1;
  const draw=Skins.draw,seen=[];
  Skins.draw=(ctx,skin,x,y,opt)=>{if(opt.stroke)seen.push({weapon:opt.weapon,alpha:ctx.globalAlpha});return draw(ctx,skin,x,y,opt)};
  try{g.view.draw(g,1/60)}finally{Skins.draw=draw}
  assert(seen.some(r=>r.weapon==='sword'&&r.alpha>0&&r.alpha<1))
});
test('guest turrets take the short turn by slot and recoil only when the host fires',()=>{
  const {ctx,g}=tab(),poses=ctx.CoopPoses(g);
  const eye=(slot,yaw,x)=>({slot,dx:Math.sin(yaw),dz:Math.cos(yaw),x,z:0,y:0,h:3,bank:0,pitch:0});
  function frame(clock,pupils){
    const {hands,shots,fx,...combat}=ctx.Combat.create({});
    return {run:{},clock,hands,shots,fx,combat:{...combat,pupils},a:g.p,b:g.p}
  }
  const from=frame(1,[eye(0,3,0),eye(1,0,5)]);
  const to=frame(1.25,[eye(1,0,6),{...eye(0,-3,1),pitch:-.6,lastShot:1.125}]);
  poses.receive(to);
  const sample=t=>{
    poses.tick(.01,{},1,0,{from,to,t});
    return g.coopView.pupils
  };
  const [aim,other]=sample(.25);
  assert.equal(aim.x,.25);assert.equal(other.x,5.25);
  assert(aim.dz<-.99&&Math.abs(aim.dx)<.001);
  assert.equal(aim.lastShot,undefined);
  const [fire]=sample(.5);
  assert.equal(fire.lastShot,g.coopView.clock);
  assert.equal(fire.pitch,-.6);
  assert(Math.abs(fire.dx-Math.sin(-3))<.001);
  assert.equal(from.combat.pupils[0].x,0)
});
test('a guest sees the host pupil and delayed swing over the combat wire',()=>{
  const a=tab(undefined,{seed:71}),b=tab(undefined,{seed:72}),g=a.g;
  for(const k of ['slowWatch','frostPupil']){
    assert(g.award({[k]:1}));
    const slot=a.ctx.Inventory.accessorySlot(g.pack(),k);
    assert(g.bagOp({action:'wear',slot,id:g.pack().items.find(i=>i.k===k).id}))
  }
  const {host,guest,flush}=link(a,b);
  host(.06,{});guest(.06,{});flush();
  assert(b.g.playerGear(true).frostPupil);
  g.start(a.ctx.Maps[0]);flush();g.run.c.enemies=[];
  let replayed=false;
  for(let n=0;n<100;n++){
    g.tick(1/60,{attack:n===0});host(1/60,{});flush();guest(1/60,{});flush();
    if(b.g.coopView?.fx.some(f=>f.type==='afterimage'&&f.age>=1&&f.slot===0))replayed=true
  }
  assert(replayed);
  assert.equal(b.g.coopView.pupils[0].slot,0)
});
