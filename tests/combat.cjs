'use strict';
// Run with node tests/combat.cjs. No DOM, assets or network required.
const assert = require('node:assert/strict');
global.window = global;
require('../src/raster.js');
require('../src/attacks.js');
require('../src/world.js');
require('../src/inventory.js');
require('../src/damage.js');
require('../src/combat.js');

const actor = (x,z) => ({x,z,hp:100,maxHp:100,dx:1,dz:0,inv:0});
function user(x,z) {
  return {
    player:actor(x,z), allies:[], weapon:'sword', bag:{ammo:2}, attack:false,
    solid:(x,z)=>x<-.5 || z<-.5 || x>=9.5 || z>=9.5,
    drops:[], sounds:[], notes:[],
    weaponId:7, wear:[],
    wearWeapon(k,id){ this.wear.push([k,id]); },
    drop(x,z,loot){ this.drops.push(loot); },
    sound(id){ this.sounds.push(id); },
    notify(message){ this.notes.push(message); }
  };
}
const arena=()=>Combat.create({w:10,h:10});
for(const [theme,hp] of [['snow',[55,60,168]],['forest',[44,48,134]],['lab',[44,48,134]]]){
  const enemies=['crawler','drone','guard'].map((kind,x)=>({kind,x,z:1}));
  const c=Combat.create({w:10,h:10,theme,enemies});
  assert.deepEqual(c.enemies.map(e=>e.maxHp),hp);
  assert.equal(Combat.spawn(c,4,1).hp,hp[0],'alarm reinforcements use the same balance');
  assert.equal(Combat.spawn(c,5,1,'frostEye').hp,1440)
}
function run(c,env,frames=1) {
  for(let i=0;i<frames;i++) {
    for(const a of [env.player,env.partner?.player]) if(a) a.inv=Math.max(0,a.inv-1/60);
    Combat.step(c,1/60,env);
    for(const a of [...c.enemies,...env.allies]) {
      assert(Number.isFinite(a.x) && Number.isFinite(a.z));
      assert(!env.solid(a.x,a.z), 'solid cell entered');
    }
  }
}

// The same stage applies to deployed enemies, alarms and restored encounters.
// Co-op HP and the snow bonus remain independent of the stage.
for(const stage of [1,2,3]){
  const hp=1.3**(stage-1),damage=1.2**(stage-1);
  assert.deepEqual(Combat.stageStats(stage),{hp,damage});
  const c=Combat.create({stage,w:10,h:10,theme:'snow',enemies:[{kind:'frostEye',x:4,z:4}]},true);
  assert.equal(c.enemies[0].hp,Math.round(1440*hp)*1.5);
  assert.equal(Combat.spawn(JSON.parse(JSON.stringify(c)),8,8).hp,Math.round(44*1.25*hp));
  const env=user(4,5.3);
  run(c,env,95);assert.equal(env.player.hp,100-Math.round(48*damage));
  const field=Combat.create({stage,w:10,h:10}),actor=user(4,5);
  const crab=Combat.spawn(field,4,4);
  assert.equal(crab.maxHp,Math.round(44*hp));
  run(field,actor,50);assert.equal(actor.player.hp,100-Math.round(10*damage));
}
{
  const c=arena();delete c.stage;
  const env=user(4,5);
  assert.equal(Combat.spawn(c,4,4).maxHp,44);
  run(c,env,50);assert.equal(env.player.hp,90,'legacy combat snapshots use stage one')
}
for(const [kind,distance,skill,trophy,n] of [
  ['stag',3.5,'dash','pelt',3],['stag',1,'bite','pelt',3],['sawbot',2.5,'sweep','iron',2],
  ['thornboar',1.8,'maul','fang',2],['thornboar',4,'dash','fang',2],
  ['reaper',4.8,'barrage','core',1],['tern',3.5,'dash','plume',3],['reefcrab',2.7,'pincer','carapace',5]
]){
  let c=Combat.create({stage:2,w:10,h:10,enemies:[{kind,x:4,z:2}]});
  const env=user(4,2+distance);
  run(c,env,28);
  const q=c.enemies[0].charge;
  assert.equal(q.skill,skill,kind);assert.equal(env.player.hp,100);
  if(kind==='reefcrab')assert.equal(q.marks.length,2);
  if(kind==='reaper'){
    for(let t=0;t<60&&!c.shots.length;t++)run(c,env);
    assert.equal(c.shots.length,5);assert(c.shots[0].dx*c.shots.at(-1).dx<0)
  }
  // Restore mid-tell or with a fan of projectiles in flight.
  c=JSON.parse(JSON.stringify(c));
  for(let t=0;t<120&&env.player.hp===100;t++)run(c,env);
  assert.equal(env.player.hp,100-Math.round(Combat.types[kind].damage*1.2),kind);
  const e=c.enemies[0];
  if(kind==='tern'){
    run(c,env,14);
    assert(e.z>env.player.z+.75,'dive passes the target');
  }
  e.hp=1;Combat.poison(e);e.poisonNext=0;run(c,env);
  assert.equal(env.drops[0][trophy],n,kind+' trophy')
}
for(const [kind,part,n] of [['sawbot','bearing',2],['reaper','sealRing',1],['reefcrab','conch',1]]){
  assert.equal(World.monsterDrop(kind,()=>.1)[part],n)
}
// A neighbouring plateau can be visible but separated by an impassable
// edge. Paint the same boundary that blocks the rush, sweep or projectile.
for(const kind of ['stag','sawbot','reaper']){
  const c=Combat.create({stage:2,w:10,h:10}),e=Combat.spawn(c,4,2,kind);
  e.charge={skill:Combat.types[kind].skill,total:1,left:.3,distance:5};
  const solid=()=>false;
  solid.connected=(x,z,u,v)=>(z<3.5)===(v<3.5);
  const ctx={save(){},restore(){},fillRect(){}};
  const points=[];
  Combat.drawFX(ctx,c,(x,z)=>{points.push(z);return [x,z]},0,()=>true,solid);
  assert(points.length>0&&points.every(z=>z<3.5),kind+' warning crossed a cliff')
}

// The archive guardian locks the cast when it starts. Running out, dashing
// through the hit frame or taking cover must all prevent a ground hit.
for(const defense of ['none','move','dash','cover']){
  const c=arena(),env=user(4,5.3),e=Combat.spawn(c,4,4,'frostEye');
  run(c,env,38);
  assert.equal(e.charge.skill,'nova');
  assert.equal(env.player.hp,100);
  if(defense==='move')env.player.x=7;
  if(defense==='dash')env.player.inv=1;
  if(defense==='cover')env.solid=(x,z)=>z>4.4&&z<4.9;
  run(c,env,55);
  assert.equal(env.player.hp,defense==='none'?52:100);
  assert.equal(e.lastSkill,'nova');
}
{
  const c=arena(),env=user(2,4),e=Combat.spawn(c,7,4,'frostEye');
  run(c,env,30);
  assert.equal(e.charge.skill,'barrage');
  env.player.z=7;
  for(let i=0;e.charge&&i<90;i++)run(c,env);
  assert.equal(c.shots.length,5);
  assert(Math.abs(c.shots[1].dz)<1e-6,'aim does not track a sidestep');
  assert(c.shots.every(s=>s.owner===e.id));
  e.hp=1;
  Object.assign(env.player,{x:e.x-1,z:e.z,inv:1});
  env.attack=true;
  run(c,env,20);
  assert(!Combat.frostEye(c) && !c.shots.length,'death clears the outgoing volley');
  assert.equal(env.drops.length,1);
}
{
  const c=arena(),env=user(3,4),e=Combat.spawn(c,7,4,'frostEye');
  env.partner=user(3,7);
  run(c,env,25);
  e.hp=e.maxHp/2;
  run(c,env);
  assert(e.enraged && e.charge.skill==='overload');
  run(c,env,92);
  assert.equal(e.charge.skill,'hail');
  assert(e.charge.marks.some(p=>p.x===3&&p.z===4));
  assert(e.charge.marks.some(p=>p.x===3&&p.z===7));
  assert.deepEqual(JSON.parse(JSON.stringify(c)),c);
  const before=structuredClone(c);
  let pixels=0;
  const ctx={save(){},restore(){},fillRect(x,y,w,h){
    assert([x,y,w,h].every(Number.isFinite));pixels++
  }};
  Combat.drawFX(ctx,c,Iso.project,c.clock,()=>false,env.solid);
  assert.equal(pixels,0,'hidden marks stay hidden');
  Combat.drawFX(ctx,c,Iso.project,c.clock,()=>true,env.solid);
  assert(pixels>0);
  assert.deepEqual(c,before,'drawing a charge must not change it');
  env.player.x=1;
  run(c,env,60);
  assert.equal(env.player.hp,100,'the locked position stays behind');
  assert.equal(env.partner.player.hp,59,'the other player is hit once');
  for(let i=0;!c.shots.length&&i<110;i++)run(c,env);
  assert.equal(c.shots.length,6,'overload widens the volley');
  assert.equal(env.sounds.filter(s=>s==='overload').length,1);
}

for(const [spell,cost,damage] of [['fireball',14,[42,26,0,0]],['frost',18,[28,0,0,0]],['lightning',24,[34,34,34,0]]]){
  const c=arena(),env=user(1,2);
  env.weapon='staff';env.spell=spell;env.attack=true;
  const targets=[2,3,5,7].map(z=>Combat.spawn(c,4,z,'guard'));
  for(const e of targets)e.charge={left:3,total:3,distance:3};
  env.player.energy=7;env.player.mana=cost-1;run(c,env);
  assert.equal(c.shots.length,0);
  assert.deepEqual(env.wear,[]);
  env.player.mana=cost;run(c,env);
  assert.equal(env.player.mana,0);assert.equal(env.player.energy,7);
  env.attack=false;run(c,env,23);
  assert.deepEqual(targets.map(e=>134-e.hp),damage);
  assert.deepEqual(env.wear,[['staff',7]]);
  if(spell==='frost'){
    const left=targets[0].charge.left;run(c,env,16);
    assert.equal(targets[0].charge.left,left);
    run(c,env,60);assert(targets[0].charge.left<left);
  }
}
for(const bonus of [0,50]){
  const c=arena(),env=user(1,3),target=Combat.spawn(c,2,3,'guard');
  target.charge={left:3,total:3,distance:3};
  env.weapon='staff';env.spell='gust';env.attack=true;env.player.mana=16;env.damageBonus=()=>bonus;
  run(c,env);
  assert.deepEqual(c.shots.map(s=>Math.sign(s.dz)),[-1,0,1]);
  assert(c.shots.every(s=>s.range===6&&s.damage===World.scaledDamage(13,bonus)));
  assert.equal(c.hands[0].cooldown,.78);assert.equal(env.player.mana,0);
  env.attack=false;run(c,env,10);
  assert.equal(target.maxHp-target.hp,3*World.scaledDamage(13,bonus));
  assert.deepEqual(env.wear,[['staff',7]]);
}
for(const guest of [false,true]){
  const c=arena(),env=user(1,1),mate=env.partner=user(2,1),caster=guest?mate:env;
  env.player.energy=10;mate.player.energy=105;
  mate.profile={gymLevels:{endurance:2}};
  caster.weapon='magicBook';caster.spell='refresh';caster.attack=true;caster.player.mana=40;
  run(c,env);
  assert.equal(env.player.energy,40);assert.equal(mate.player.energy,120);
  assert.equal(caster.player.mana,22);assert.equal(c.hands[Number(guest)].cooldown,1.2);
  caster.attack=false;run(c,env,75);env.player.energy=100;
  caster.attack=true;run(c,env);
  assert.equal(caster.player.mana,22);assert.match(caster.notes[0],/体力已满/);
  assert.deepEqual(caster.wear,[['magicBook',7]]);
}
for(const blocked of [false,true]){
  const c=arena(),env=user(1,1),mate=env.partner=user(blocked?4:6,1);
  if(blocked)env.solid=x=>x>2&&x<3;
  env.weapon='staff';env.spell='refresh';env.attack=true;env.player.mana=18;
  env.player.energy=100;mate.player.energy=0;
  run(c,env);
  assert.equal(mate.player.energy,0);assert.equal(env.player.mana,18);assert.deepEqual(env.wear,[]);
}
for(const spell of ['wisp','sentinel','slime']){
  const c=arena(),env=user(2,3);
  env.weapon='magicBook';env.spell=spell;env.attack=true;env.player.mana=100;
  const enemy=Combat.spawn(c,5,3,'guard');
  enemy.charge={left:30,total:30,distance:3};
  run(c,env,30);
  assert.equal(c.summons.length,1);assert(enemy.hp<134);
  env.player.x=1;run(c,env,90);
  assert.equal(env.player.mana,100-Combat.magic[spell].cost);
  assert.equal(c.summons[0].x===2,spell==='sentinel');
  env.attack=false;run(c,env,1100);assert.equal(c.summons.length,0);
  assert.deepEqual(env.wear,[['magicBook',7]],'summoned attacks do not consume the book');
}
for(const spell of ['slime','wisp']){
  const c=arena(),env=user(2,3),heightAt=x=>2-x*.25;
  Object.assign(env,{weapon:'magicBook',spell,attack:true,aim:{x:2,z:6},building:{heightAt}});
  env.player.mana=100;env.player.y=heightAt(env.player.x);
  run(c,env);
  const a=c.summons[0];
  assert.deepEqual([a.dx,a.dz],[0,1],'face the cast before acquiring a target');
  env.attack=false;
  const target=Combat.spawn(c,5,3,'guard');
  target.charge={left:30,total:30,distance:3};
  for(let i=0;i<15&&!c.shots.length;i++)run(c,env);
  const shot=c.shots[0],{y,slope,span}=shot.launch;
  assert.equal(a.lastShot,c.clock);
  assert.deepEqual([a.dx,a.dz],[shot.dx,shot.dz]);
  assert(Math.abs(a.dx*span+a.x-target.x)<1e-6&&Math.abs(a.dz*span+a.z-target.z)<1e-6);
  assert.equal(y,spell==='wisp'?env.player.y+1.2:heightAt(a.x)+.33);
  assert(Math.abs(y+slope*span-heightAt(target.x)-.64)<1e-6);
  assert(!shot.flight&&!c.fx.some(f=>f.type==='flash'));
  if(spell==='slime'){
    env.player.z=7;
    run(c,env);assert(a.moving&&a.dx===shot.dx);
    run(c,env,14);assert(a.moving&&a.dz>.95,'resume facing the path after recoil');
  }
}
{
  const c=arena(),env=user(1,1),mate=env.partner=user(2,1);
  env.weapon='staff';env.spell='mend';env.attack=true;env.player.mana=100;
  env.player.hp=50;mate.player.hp=70;env.allies=[actor(1,2)];env.allies[0].hp=0;
  run(c,env);
  assert.equal(env.player.hp,85);assert.equal(mate.player.hp,100);
  assert.equal(env.allies[0].hp,0);assert.equal(env.player.mana,75);
  env.attack=false;run(c,env,75);
  env.spell='barrier';env.attack=true;run(c,env);
  assert.equal(env.player.shield,40);assert.equal(mate.player.shield,40);
  assert.equal(env.player.mana,43);
  const e=Combat.spawn(c,1,2);e.dx=0;e.dz=-1;e.charge={left:.01,total:.01,distance:1};
  run(c,env);assert.equal(env.player.shield,30);assert.equal(env.player.hp,85);
}
// A weapon may override its type. An unfamiliar type uses the first three tags.
{
  const {resolve,unique,types,defaults}=AttackAnimations;
  assert.equal(resolve('sword',World.weaponTags.sword),unique.sword);
  assert.equal(resolve('other',World.weaponTags.sword),types.匕首);
  assert.equal(resolve('other',['近战','冷兵器','单手','陌生武器']),defaults['近战/冷兵器/单手']);
  assert.equal(World.attacks.bow,World.attacks.longbow);
  assert.equal(World.attacks.crossbow,World.attacks.wildCrossbow);
  assert.equal(World.attacks.rifle,defaults['远程/热兵器/双手']);
  const sizes=new Set();
  for(const weapon of World.weapons){
    const profile=World.attacks[weapon],steps=profile.steps;
    assert.equal(profile,resolve(weapon,World.weaponTags[weapon]));
    sizes.add(steps.length);
    if(profile.mode!=='melee'||profile.spinThrow)continue;
    const c=arena(),env=user(4,4),seen=[];
    env.weapon=weapon;env.attack=true;
    for(let i=0;i<360&&seen.length<=steps.length;i++){
      run(c,env);
      const {combo,swing}=c.hands[0];
      if(swing?.at!==c.clock)continue;
      const pose=Combat.stroke(combo,env.player.attack,weapon,swing);
      assert.equal(pose.chain,combo>0,weapon);
      assert.equal(pose.motion,steps[combo].motion);
      seen.push([combo,pose.kind])
    }
    assert.deepEqual(seen,[...steps.map((step,i)=>[i,step.kind]),[0,steps[0].kind]],weapon)
  }
  assert.deepEqual([...sizes].sort(),[1,2,3,4,5])
}
// Every normal melee stroke uses the same normalized anticipation / contact / recovery.
for(const [weapon,profile] of Object.entries(World.attacks)){
  if(profile.mode!=='melee'||profile.spinThrow)continue;
  for(const [combo] of profile.steps.entries()){
    for(const [phase,expect] of [[4,[.5,0,0]],[8,[1,0,0]],[9.5,[1,.5,0]],[11,[1,1,0]],[16,[1,1,.5]]]){
      const {wind,cut,recover}=Combat.stroke(combo,1-phase/21,weapon);
      assert([wind,cut,recover].every((v,i)=>Math.abs(v-expect[i])<1e-7),weapon+' phase '+phase)
    }
  }
}
// Held and queued short sword attacks always repeat the same forward sweep.
for(const held of [true,false]){
  const c=arena(),env=user(4,4);
  const front=Combat.spawn(c,4,5.4,'guard'),back=Combat.spawn(c,4,2.7,'guard');
  front.frozen=back.frozen=2;
  env.aim={x:4,z:5.4};
  const starts=[];
  for(let i=0;i<86;i++){
    env.attack=held?i<65:[0,8,30].includes(i);
    run(c,env);
    const {combo,swing}=c.hands[0];
    if(swing?.at===c.clock){
      starts.push(i);
      assert.equal(combo,0);
      assert.deepEqual([swing.damage,swing.range,swing.duration],[24,1.66,.48]);
      assert(!swing.from)
    }
    if(i<29){
      const preview=Combat.preview(i/60).stroke;
      assert.equal(preview.kind,'sweep');
      assert(!preview.chain);
      assert(Math.abs(preview.cut-swing.cut)<1e-7)
    }
  }
  assert.deepEqual(starts,[0,29,58]);
  assert.equal(front.hp,front.maxHp-3*24);
  assert.equal(back.hp,back.maxHp);
  assert.deepEqual(env.sounds.filter(k=>['slash','cleave','spin'].includes(k)),['slash','slash','slash']);
  assert.equal(env.wear.length,3)
}
// Freeze this formation to isolate the saber's arcs from pursuit and knockback.
{
  const c=arena(),host=user(4,4);
  host.weapon='saber';
  host.aim={x:4,z:5.4};
  host.attack=true;
  host.solid=(x,z)=>x>2.9&&x<3.35;
  const targets=[[4,5.4],[5.35,4.35],[4,2.7],[4,6.4],[2.7,4]].map(([x,z])=>{
    const e=Combat.spawn(c,x,z,'guard');
    e.frozen=10;
    return e
  });
  const hp=()=>targets.map(e=>e.hp);
  run(c,host,4);
  assert.deepEqual(hp(),[134,134,134,134,134],'no contact during wind-up');
  assert.deepEqual(host.wear,[]);
  run(c,host,15);
  assert.deepEqual(hp(),[98,98,134,134,134],'the sweep hits the front and flank');
  assert.deepEqual(host.wear,[['saber',7]]);
  // Inspect after the cleave, before the new early transition to the spin.
  while(c.clock<.4)run(c,host);
  assert.deepEqual(hp(),[55,98,134,91,134],'the cleave is narrow and reaches farther');
  while(c.clock<.9)run(c,host);
  host.attack=false;
  while(c.clock<1.35)run(c,host);
  assert.deepEqual(hp(),[1,44,80,37,134],'one spin hit per target, never through a wall');
  assert.equal(host.wear.length,3,'one charge per swing regardless of target count');
  assert.deepEqual(host.sounds.filter(k=>['slash','cleave','spin'].includes(k)),['slash','cleave','spin']);
  assert.equal(host.player.attack,0);
  run(c,host,40);
  host.attack=true;run(c,host);
  assert.equal(c.hands[0].combo,0,'pause resets the chain')
}
{
  const c=arena(),host=user(4,4),guest=user(7,7);
  host.weapon='saber';
  host.partner=guest;
  function tap(){host.attack=true;run(c,host);host.attack=false}
  tap();run(c,host,7);tap();run(c,host,20);
  assert.equal(c.hands[0].combo,1,'a second press during cooldown is buffered');
  guest.attack=true;
  tap();guest.attack=false;run(c,host,18);
  assert.equal(c.hands[0].combo,2);
  assert.equal(c.hands[1].combo,0);
  run(c,host,40);
  assert.deepEqual(host.sounds,['slash','cleave','spin']);
  assert.deepEqual(guest.sounds,['slash']);
  assert.deepEqual(host.wear,[]);assert.deepEqual(guest.wear,[]);
  assert(!c.fx.some(f=>f.type==='spark'),'empty swings do not generate impact effects')
}
// At 60 Hz the follow-ups start on frames 13 and 28. Releasing one frame
// earlier cancels continuation, never the stroke that has already started.
for(const [frames,count] of [[1,1],[12,1],[13,2],[27,2],[28,3]]){
  const c=arena(),env=user(2,4);
  env.weapon='saber';
  env.attack=true;run(c,env,frames);
  env.attack=false;run(c,env,90);
  assert.deepEqual(env.sounds,['slash','cleave','spin'].slice(0,count));
  assert(!c.hands[0].swing&&!c.hands[0].buffered);
  assert.deepEqual(env.wear,[])
}
// Two quick follow-up taps can both arrive before the first transition,
// on its exact frame, or after it. Keep the tapped directions in order.
for(const taps of [[0,4,8],[0,8,12],[0,16,29]]){
  const c=arena(),env=user(4,4),turns=[];
  env.weapon='saber';
  for(let i=0;i<90;i++){
    const n=taps.indexOf(i);
    env.tap=env.attack=n>=0;
    env.aim=[{x:6,z:4},{x:4,z:6},{x:2,z:4}][n]||null;
    run(c,env);
    const s=c.hands[0].swing;
    if(s?.from&&s.at===c.clock)turns.push(s.from.turn);
    if(i===9)assert.deepEqual(JSON.parse(JSON.stringify(c)),c,'queued inputs serialize for co-op')
  }
  assert.deepEqual(env.sounds,['slash','cleave','spin']);
  assert.deepEqual(turns,[Math.PI/2,Math.PI/2])
}
// Preview uses the same links and recovery as an uninterrupted combo.
for(const hz of [60,120]){
  const c=arena(),env=user(2,4),starts=[];
  env.weapon='saber';
  env.attack=true;
  for(let i=0;i<hz*1.32;i++){
    Combat.step(c,1/hz,env);
    const {combo,swing}=c.hands[0],t=i/hz;
    if(swing.at===c.clock)starts.push(t);
    if(t>=1.27)continue;
    const pose=Combat.stroke(combo,env.player.attack,swing.weapon,swing);
    const expected=Combat.preview(t,env.weapon).stroke;
    assert.equal(pose.chain,combo>0);
    for(const key of ['step','wind','cut','recover','link','fromCut','fromRecover']){
      assert(Math.abs(pose[key]-expected[key])<1e-7,key+' differs at '+t)
    }
  }
  assert.deepEqual(starts.slice(0,3),[0,.2,.45]);
  assert(starts[3]>=1.27&&starts[3]<1.27+1/hz,'the finisher preserves total recovery')
}
function meleeTarget(kind='guard'){
  const c=arena(),env=user(2,4),e=Combat.spawn(c,3.2,4,kind);
  return {c,env,e}
}
function swingAtFrozenGuard(){
  const {c,env,e}=meleeTarget();
  e.frozen=2;
  env.attack=true;run(c,env);env.attack=false;
  return {c,env,e}
}
// A copy change, weapon switch, knockout or floor change discards both
// buffered presses, even if the first contact has already landed.
for(const mode of ['copy','weapon','death','floor']){
  const {c,env,e}=meleeTarget();
  env.weapon='saber';
  e.frozen=2;
  for(let i=0;i<10;i++){env.attack=i%4===0;run(c,env)}
  assert.equal(e.hp,98);assert.equal(c.hands[0].buffered.length,2);
  if(mode==='copy')env.weaponId++;
  if(mode==='weapon')env.weapon='gun';
  if(mode==='death')env.player.hp=0;
  if(mode==='floor')Combat.resetHands(c);
  run(c,env);
  env.player.hp=100;env.weapon='saber';
  run(c,env,20);
  assert(!c.hands[0].buffered&&!c.hands[0].swing);
  assert.deepEqual(env.wear,[['saber',7]]);
  env.attack=true;run(c,env);
  assert.equal(c.hands[0].combo,0)
}
// A new copy cannot finish a swing started by one that was put away.
{
  const {c,env,e}=swingAtFrozenGuard();
  env.weaponId=14;run(c,env,30);
  assert.deepEqual(env.wear,[]);assert.equal(e.hp,e.maxHp);
  env.attack=true;run(c,env,16);
  assert.deepEqual(env.wear,[['sword',14]]);
}
{
  const {c,env,e}=meleeTarget();
  e.inv=2;e.frozen=2;
  env.attack=true;run(c,env,20);
  assert.deepEqual(env.wear,[]);assert.equal(e.hp,e.maxHp);
}
// A sweep stays harmless and silent during wind-up, then hits within its
// 3/21 contact window. The linked combo has the same total duration and damage.
for(const hz of [60,120]){
  const {c,env,e}=meleeTarget();
  env.weapon='saber';
  env.attack=true;
  Combat.step(c,1/hz,env);
  const pressed=c.clock;
  assert.equal(c.hands[0].swing.duration,.34);
  while(c.clock-pressed+1/hz<.34*8/21)Combat.step(c,1/hz,env);
  assert(!e.hitReact&&!env.sounds.includes('slash'));
  while(c.clock-pressed<.34*11/21&&!e.hitReact)Combat.step(c,1/hz,env);
  assert(e.hitReact&&env.sounds.includes('slash'));
  const impacts=new Map();
  while(c.clock<1.35){
    const hit=c.hands[0].impact;
    if(hit)impacts.set(hit.at,hit);
    env.attack=c.clock<.85;
    Combat.step(c,1/hz,env)
  }
  assert.deepEqual([...impacts.values()].map(i=>i.kind),['sweep','cleave','spin']);
  const times=[...impacts.keys()].map(at=>at-pressed);
  for(const [i,target] of [.15,.38,.775].entries()){
    assert(Math.abs(times[i]-target)<.018,`saber contact ${i+1} at ${hz} Hz: ${times[i]}`)
  }
  assert([...impacts.values()].every(i=>i.melee&&i.weapon==='saber'));
  assert([...impacts.values()].at(-1).heavy);
  assert.equal(env.sounds.filter(s=>s==='heavyHit').length,1);
  assert.equal(e.hp,1);
  assert.equal(env.wear.length,3);
}
// Measure genuine displacement separately from pursuit. The charge timer
// measures local hit-stop without stopping the player or the simulation.
function knock(weapon,kind='crawler',wall=false,hz=60){
  const {c,env,e}=meleeTarget(kind);
  e.maxHp=e.hp=999;
  e.charge={left:10,total:10,skill:'barrage'};
  if(wall)env.solid=(x,z)=>x>=3.65;
  env.weapon=weapon;env.attack=true;env.bag.shell=1;
  let hit,pose;
  for(let i=0;i<hz*1.5;i++){
    Combat.step(c,1/hz,env);env.attack=false;
    if(wall)assert(e.x+.27*.69<3.65,'the body stays on the near side of the wall');
    if(!hit&&c.hands[0].impact){
      hit={...c.hands[0].impact};pose=c.hands[0].swing?.stop;
      assert.equal(hit.weapon,weapon)
    }
  }
  assert(hit&&!e.recoil);
  assert.equal(env.wear.length,1);
  assert.deepEqual([e.dx,e.dz],[0,1],'the knock cannot change a locked attack direction');
  assert(Math.abs(c.clock+e.charge.left-10-(kind==='frostEye'?0:hit.hold))<1e-6);
  return {distance:e.x-3.2,side:e.z-4,hit,pose,damage:999-e.hp}
}
{
  const dagger=knock('dagger'),sword=knock('sword'),heavy=knock('greatsword');
  assert(dagger.hit.light&&dagger.pose.hold<.02);
  assert.equal(sword.pose.hold,.045);
  assert(heavy.hit.heavy&&heavy.pose.hold>=.08&&heavy.pose.hold<=.1);
  assert(dagger.distance<sword.distance&&sword.distance<heavy.distance);
  assert(heavy.distance>.55&&heavy.distance<.8);
  assert(knock('greatsword','guard').distance<sword.distance*1.3);
  assert(knock('greatsword','drone').distance>heavy.distance);
  assert.equal(knock('greatsword','frostEye').distance,0);
  for(const hz of [20,60,120]){
    const blocked=knock('greatsword','crawler',true,hz);
    assert(blocked.distance>.17&&blocked.distance<.27);
  }
  const shell=knock('shotgun');
  assert.equal(shell.damage,95);
  assert(!shell.hit.melee&&shell.hit.heavy&&shell.hit.kind==='shot');
  assert(Math.abs(shell.side)<.01&&shell.distance<.8,'a full spread is one centered impulse');
  assert(knock('carbine').distance<knock('gun').distance);
}
// Two simultaneous shooters cannot keep the target permanently paused.
{
  const c=arena(),host=user(2,4),guest=host.partner=user(2,4);
  const e=Combat.spawn(c,3.2,4,'guard');
  e.maxHp=e.hp=1000;e.charge={left:4,total:4};
  for(const player of [host,guest]){
    player.weapon='gun';player.bag.ammo=20;player.attack=true
  }
  run(c,host,60);
  assert.equal(host.wear.length,4);assert.equal(guest.wear.length,4);
  assert(e.x<3.7&&e.charge.left<3.2);
  assert.deepEqual(JSON.parse(JSON.stringify(c)),c);
}
// A contact freezes only the rendered blade. A frozen enemy stays in place.
{
  const {c,env,e}=swingAtFrozenGuard();
  const hand=c.hands[0];
  assert(!hand.impact && !e.hitReact);
  for(let n=0;n<25&&!e.hitReact;n++)run(c,env);
  assert.equal(e.hp,110);
  assert.equal(e.hitReact.before,134);
  assert.equal(e.hitReact.dx,1);
  assert.equal(e.hitReact.dz,0);
  assert.equal(hand.impact.sound,'meleeHit');
  const pose=env.player.attack;
  run(c,env);
  assert(env.player.attack<pose);
  assert.equal(Combat.attackPose(hand,env.player.attack,c.clock),pose);
  run(c,env,15);
  assert(!hand.impact && !e.hitReact);
  assert.deepEqual([e.x,e.z,e.hp],[3.2,4,110]);
  assert.equal(env.sounds.filter(k=>k==='meleeHit').length,1);
}
// Five pellets from one shot create only one readout, sound and burst.
{
  const c=arena(),env=user(2,4),e=Combat.spawn(c,3,4,'guard');
  e.frozen=2;
  env.weapon='shotgun';env.bag.shell=1;env.attack=true;env.aim={x:4,z:4};
  run(c,env);env.attack=false;run(c,env,6);
  assert.equal(e.hp,39);
  assert.equal(e.hitReact.before,134);
  const hits=c.fx.filter(f=>f.target===e.id);
  assert.deepEqual(hits.filter(f=>f.type==='number').map(f=>f.damage),[95]);
  assert.equal(hits.filter(f=>f.type==='spark').length,1);
  assert.equal(hits.find(f=>f.type==='spark').hold,.09);
  assert.deepEqual(env.sounds.filter(k=>k.endsWith('Hit')),['heavyHit']);
  assert.equal(c.hands[0].impact.sound,'heavyHit');
}
// Reduced flashes preserve the shape and direction of the hit. Regular
// gunfire keeps its own sound followed by the kill accent.
{
  const c=arena(),env=user(2,4),e=Combat.spawn(c,3,4,'guard');
  e.hp=1;
  env.attack=true;env.weapon='gun';run(c,env,4);
  assert.deepEqual(env.sounds.filter(k=>k.endsWith('Hit')),['rangedHit','killHit']);
  function render(reduced){
    const rects=[],ink=[];
    const ctx={save(){},restore(){},fillRect(...p){rects.push(p);ink.push(this.fillStyle)}};
    Combat.drawFX(ctx,c,Iso.project,c.clock,()=>true,env.solid,()=>true,reduced);
    return {rects,ink}
  }
  const normal=render(false),dimmed=render(true);
  assert.deepEqual(dimmed.rects,normal.rects);
  assert(normal.ink.includes('#ffffef')&&!dimmed.ink.includes('#ffffef'))
}
// A weapon can break on the first victim without cutting short the sweep.
for(const spare of [false,true]){
  const c=arena(),env=user(2,4);
  const first=Combat.spawn(c,2,5.4,'guard'),second=Combat.spawn(c,3.35,4.35,'guard');
  first.frozen=second.frozen=2;
  env.wearWeapon=function(k,id){
    this.wear.push([k,id]);
    this.weapon=spare?'sword':'unarmed';this.weaponId=spare?8:null;
    return true
  };
  env.attack=true;run(c,env);env.attack=false;
  for(let i=0;i<27;i++){
    run(c,env);
    assert.equal(c.weapon,'sword');
    assert.equal(c.hands[0].swing.weapon,'sword')
  }
  assert.deepEqual([first.hp,second.hp],[110,110]);
  assert.deepEqual(env.wear,[['sword',7]]);
  assert.equal(env.sounds.filter(s=>s==='meleeHit').length,1);
  run(c,env,3);
  assert(!c.hands[0].swing);
  assert.equal(c.weapon,env.weapon)
}
// The saber links three hits with increasing power.
{
  const c=arena(),env=user(2,4),e=Combat.spawn(c,4,4,'guard');
  e.frozen=10;e.hp=500;
  env.weapon='saber';env.attack=true;
  const moves=[];
  for(let i=0;i<66;i++){
    run(c,env);
    const h=c.hands[0];
    if(h.swing&&moves.length===h.combo){
      const pose=Combat.stroke(h.combo,env.player.attack,'saber',h.swing);
      moves.push([pose.kind,h.swing.damage,pose.chain])
    }
  }
  assert.deepEqual(moves,[['sweep',36,false],['cleave',43,true],['spin',54,true]]);
  assert.equal(e.hp,367);assert.equal(env.wear.length,3)
}
for(const visibility of [1,.65]){
  const c=arena(),env=user(2,4),e=Combat.spawn(c,2,8,'crawler');
  env.visibility=()=>visibility;env.weapon='bow';env.bag.stoneArrow=1;env.attack=true;
  run(c,env);
  env.attack=false;run(c,env);
  assert.equal(e.alert>0,visibility===1);
  assert.equal(c.shots[0].dz,1)
}

// One trigger, one set of projectiles or one contact per melee target.
for(const [weapon,a] of Object.entries(World.armory)){
  const c=arena(),env=user(3,4);
  env.attack=true;env.weapon=weapon;env.aim={x:7,z:4};
  let push=0;
  env.recoil=x=>push+=x;
  if(a.branch==='弓弩')env.bag.stoneArrow=a.pellets;
  if(a.ammo==='shell')env.bag.shell=1;
  if(World.isKnife(weapon))env.bag[weapon]=1;
  if(World.attacks[weapon].spinThrow){
    env.player.energy=100;
    const e=Combat.spawn(c,6.5,4,'guard');
    e.frozen=10;
    run(c,env,60);assert(c.hands[0].swing.rotating);assert.equal(c.shots.length,0);
    assert(Math.abs(env.player.energy-76)<1e-6);
    env.attack=false;run(c,env);assert.equal(c.shots[0].kind,'anchor');
    run(c,env,24);assert.equal(e.maxHp-e.hp,a.damage)
  }else if(World.attacks[weapon].mode==='melee'){
    const e=Combat.spawn(c,4.14,4,'guard');
    e.charge={left:10,total:10,distance:3};
    run(c,env);env.attack=false;run(c,env,80);
    // The first second of a torch burn has also elapsed by frame 81.
    assert.equal(e.maxHp-e.hp,a.damage+(a.burnDamage||0),weapon);
  }else{
    run(c,env);
    if(a.branch==='弓弩'){env.attack=false;run(c,env)}
    assert.equal(c.shots.length,a.pellets);
    assert.equal(new Set(c.shots.map(s=>s.dz)).size,a.pellets);
    assert.equal(c.shots[(a.pellets-1)/2].dz,0);
    assert.equal(env.bag.ammo,a.ammo==='ammo'?1:2);
    if(a.ammo==='shell')assert.equal(env.bag.shell,0);
    if(World.isKnife(weapon))assert.equal(env.bag[weapon],0);
    if(a.branch==='弓弩')assert.equal(env.bag.stoneArrow,0);
    assert.equal(push+a.kick,0);
  }
  assert.deepEqual(env.wear,World.isKnife(weapon)?[]:[[weapon,7]],weapon);
}
// Each throw consumes the knife on release, including throws that miss.
{
  const c=arena(),env=user(2,3);
  env.weapon='knife';env.attack=true;env.bag.knife=2;
  run(c,env);
  assert.equal(c.shots[0].kind,'knife');assert.equal(env.bag.knife,1);
  run(c,env,9);assert.equal(env.bag.knife,1);
  run(c,env,90);
  assert.equal(env.bag.knife,0);assert.equal(c.shots.length,0);
  assert.equal(env.sounds.filter(s=>s==='bow').length,2);
  assert.equal(c.weapon,'unarmed');assert.deepEqual(env.wear,[]);
}
{
  const c=arena(),env=user(2,3);
  env.weapon='knife';env.attack=true;
  let stock=1,allowed=false;
  env.stock=k=>k==='knife'?stock:0;
  env.spendAmmo=k=>{assert.equal(k,'knife');if(!allowed)return false;stock--;return true};
  run(c,env);
  assert.equal(c.shots.length,0);assert.equal(env.player.attack,0);
  allowed=true;run(c,env);
  assert.equal(c.shots.length,1);assert.equal(stock,0);
  run(c,env,80);assert.equal(stock,0);assert.deepEqual(env.wear,[]);
}
{
  const c=arena(),env=user(1,2);
  env.weapon='gun';env.bag={sword:1};env.attack=true;
  Combat.spawn(c,2,2,'guard').frozen=2;
  run(c,env,17);
  assert.deepEqual(env.wear,[['sword',undefined]],'fallback blade never wears the empty gun');
}
{
  const c=arena(),env=user(1,2);
  env.weapon='staff';env.spell='mend';env.player.mana=100;env.attack=true;
  run(c,env);
  assert.equal(env.player.mana,100);assert.deepEqual(env.wear,[]);
}
{
  const c=arena(),env=user(1,4);
  env.weapon='carbine';env.bag.ammo=20;env.attack=true;
  run(c,env);
  const initial=c.hands[0].drift;
  run(c,env,9);
  assert(c.shots.at(-1).dz>0&&c.hands[0].drift>initial);
  assert.equal(c.hands[1].drift,0);
  env.attack=false;run(c,env,120);
  assert(c.hands[0].drift<.001&&c.hands[0].kick<.001);
}
// A short tap near the end of recovery fires once in the tapped direction.
// Early presses and releasing a held trigger never create a queued shot.
for(const weapon of ['gun','staff']){
  for(const mode of ['tap','early','hold']){
    const c=arena(),env=user(2,2);
    env.weapon=weapon;env.bag.ammo=8;env.spell='pulse';env.player.mana=100;
    env.attack=true;env.aim={x:6,z:2};run(c,env);
    const hand=c.hands[0];
    env.attack=mode==='hold';run(c,env,2);
    if(mode==='early'){env.attack=true;run(c,env);env.attack=false}
    while(hand.cooldown>.09)run(c,env);
    if(mode==='tap'){
      env.attack=true;env.aim={x:2,z:6};run(c,env);
      assert(hand.buffered)
    }
    env.attack=false;env.aim={x:6,z:2};
    while(hand.cooldown>1/60+1e-8)run(c,env);
    assert.equal(env.wear.length,1);
    run(c,env);
    if(mode==='tap')assert(c.shots.some(s=>s.dz>.99),'a buffered attack remembers its aim');
    run(c,env,70);
    assert.equal(env.wear.length,mode==='tap'?2:1,weapon+' '+mode);
    assert(!hand.buffered)
  }
}
// Empty bows cannot even start a shot. Gun ammunition and a sword do not substitute.
for(const [weapon,spec] of Object.entries(World.armory)){
  if(spec.branch!=='弓弩')continue;
  const c=arena(),env=user(1,4);
  env.weapon=weapon;env.bag.sword=1;env.attack=true;
  run(c,env,90);
  assert.equal(c.weapon,weapon);
  assert.equal(env.player.attack,0);assert.equal(c.shots.length,0);
  assert.deepEqual(env.wear,[]);
  assert.equal(env.sounds.length,0);assert.equal(env.notes.length,1);
  env.bag.ironArrow=spec.pellets;
  run(c,env);env.attack=false;
  run(c,env);assert.equal(c.shots.length,spec.pellets);assert.equal(env.bag.ironArrow,0);
  assert(c.shots.every(shot=>shot.damage===spec.damage+10));
  run(c,env,90);assert.equal(c.shots.length,0);assert.equal(env.sounds.length,1);
}
// A coating affects only the matching projectile and does not replace its direct damage.
for(const [weapon,ammo,damage] of [['bow','poisonStoneArrow',31],['crossbow','poisonIronArrow',66],['poisonKnife','poisonKnife',19]]){
  const {c,env,e}=meleeTarget();
  e.frozen=10;
  Object.assign(env,{weapon,bag:{[ammo]:1},attack:true,aim:{x:e.x,z:e.z}});
  run(c,env);env.attack=false;
  for(let i=0;i<20&&!e.poisonTicks;i++)run(c,env);
  assert.equal(env.bag[ammo],0);assert.equal(e.poisonTicks,5);
  assert.equal(e.maxHp-e.hp,damage);
  for(let t=1;t<=5;t++){
    run(c,env,59);assert.equal(e.maxHp-e.hp,damage+5*(t-1));
    run(c,env);assert.equal(e.maxHp-e.hp,damage+5*t)
  }
  run(c,env,60);assert.equal(e.maxHp-e.hp,damage+25);assert(!e.poisonTicks)
}
{
  const c=arena(),env=user(3,4);
  Object.assign(env,{weapon:'fanbow',attack:true,bag:{poisonIronArrow:1,poisonStoneArrow:1}});
  run(c,env);assert.equal(c.shots.length,0);
  assert.deepEqual(env.bag,{poisonIronArrow:1,poisonStoneArrow:1});
  Object.assign(env.bag,{blastArrow:1,ironArrow:1,stoneArrow:1});
  run(c,env);env.attack=false;run(c,env);
  assert.deepEqual(env.bag,{poisonIronArrow:0,poisonStoneArrow:0,blastArrow:0,ironArrow:1,stoneArrow:1});
  assert.deepEqual(c.shots.map(s=>[s.damage,!!s.poison,!!s.explosive]),[[32,true,false],[32,false,true],[26,true,false]])
}
{
  const {c,env,e}=meleeTarget();
  e.frozen=10;e.hp=10;
  Combat.poison(e);run(c,env,45);Combat.poison(e);run(c,env,15);
  assert.equal(e.hp,5);assert.equal(e.poisonTicks,4);
  run(c,env,90);assert.equal(e.hp,0);assert.equal(env.drops.length,1);assert(!c.enemies.includes(e))
}
// A short volley neither spends a partial load nor starts the cooldown.
for(const [ironArrow,stoneArrow] of [[0,1],[1,0],[1,1],[2,0],[0,2]]){
  const c=arena(),env=user(1,4);
  Object.assign(env,{attack:true,weapon:'fanbow',bag:{ironArrow,stoneArrow}});
  run(c,env,60);
  assert.deepEqual(env.bag,{ironArrow,stoneArrow});
  assert.equal(env.player.attack,0);assert.equal(c.shots.length,0);
  assert.equal(env.sounds.length,0);assert.equal(env.notes.length,1);
  env.bag.stoneArrow=3-ironArrow;
  run(c,env);env.attack=false;run(c,env);
  assert.equal(c.shots.length,3);assert.equal(env.sounds.length,1);
  assert.deepEqual(env.bag,{ironArrow:0,stoneArrow:0});
  const bonuses=c.shots.map(shot=>shot.damage-World.armory.fanbow.damage);
  assert.equal(bonuses.filter(b=>b===10).length,ironArrow);
  assert.equal(bonuses.filter(b=>b===4).length,3-ironArrow);
  assert.equal(bonuses[1],ironArrow?10:4)
}
{
  const c=arena(),env=user(1,4);
  env.weapon='shotgun';env.attack=true;
  run(c,env);assert.equal(c.shots.length,0);assert.equal(env.bag.ammo,2);
}
// Retired training on a legacy visitor cannot change short sword damage.
{
  const c=arena(),host=user(2,2),guest=host.partner=user(7,7);
  host.attack=guest.attack=true;guest.profile={learned:['strength']};
  run(c,host);
  assert.equal(c.hands[0].swing.damage,24);
  assert.equal(c.hands[1].swing.damage,24)
}
// A jab hits only the nearby target in front.
for(const weapon of ['unarmed','gun']){
  const c=arena(),env=user(4,4);
  Object.assign(env,{weapon,bag:{ammo:0},attack:true,aim:{x:5,z:4}});
  const near=Combat.spawn(c,5,4),far=Combat.spawn(c,5.65,4),behind=Combat.spawn(c,3,4);
  run(c,env,12);
  assert.equal(c.weapon,'unarmed');
  assert.equal(near.hp,near.maxHp-12);
  assert.deepEqual(env.wear,[]);
  assert.equal(far.hp,far.maxHp);assert.equal(behind.hp,behind.maxHp);
  assert(env.sounds.includes('punch'));
  assert.equal(c.shots.length,0);
  run(c,env,9);
  assert.equal(env.sounds.filter(k=>k==='punch').length,1);
  run(c,env,6);
  assert.equal(env.sounds.filter(k=>k==='punch').length,2)
}

// Two independent attack timers and ammo counters, no friendly fire.
{
  const c=arena(), host=user(1,3), guest=user(7,3);
  host.partner=guest;
  host.attack=guest.attack=true;
  guest.weapon='gun';
  guest.bag.sword=1;
  guest.aim={x:7,z:5};
  Combat.spawn(c,2,3);
  Combat.spawn(c,7,5,'drone');
  run(c,host,18);
  assert.equal(host.player.dx,1);
  assert.equal(guest.player.dz,1);
  assert.equal(host.bag.ammo,2);
  assert.equal(guest.bag.ammo,0);
  assert.equal(host.sounds.filter(k=>k==='slash').length,1);
  assert.equal(guest.sounds.filter(k=>k==='shot').length,2);
  // The host can pass this state to the guest renderer without special codecs.
  assert.deepEqual(JSON.parse(JSON.stringify(c)),c);
  run(c,host,45);
  assert.equal(c.weapon2,'sword');
  assert.equal(guest.notes.length,1);
  assert.equal(c.enemies.length,0);
  assert.equal(host.drops.length+guest.drops.length,2);
  assert.equal(host.player.hp+guest.player.hp,200);
}

// NPC follows the living player. A downed player cannot spend ammo or attack.
{
  const c=arena(), host=user(2,2), guest=user(7,7);
  host.partner=guest;
  host.allies=[actor(1,1),actor(1,2)];
  host.player.hp=0; host.weapon='gun'; host.attack=true;
  host.solid=(x,z)=>Math.round(x)===4 && Math.round(z)!==1;
  run(c,host,360);
  assert.equal(host.bag.ammo,2);
  assert(World.dist(host.allies[0],guest.player)<1);
  assert(World.dist(host.allies[1],host.allies[0])<1);
  Combat.spawn(c,7,6);
  run(c,host,120);
  assert(guest.player.hp<100);
  assert.equal(host.player.hp,0);
}

// Closed-room contents and heroes on the other side of a wall cannot be hit.
for(const weapon of ['sword','unarmed',...Object.keys(World.armory)]) {
  const c=arena(), host=user(2.2,3);
  host.solid=(x,z)=>Math.round(x)===3;
  host.attack=true; host.weapon=weapon;
  const e=Combat.spawn(c,3.8,3,'guard');
  run(c,host,120);
  assert.equal(e.hp,e.maxHp);
  assert(!host.sounds.some(s=>s.endsWith('Hit')),weapon+' must not confirm a hit through a wall');
  assert.equal(host.player.hp,100);
}
{
  const c=arena(), host=user(4,5);
  host.player.inv=2;
  Combat.spawn(c,4,4,'guard');
  run(c,host,110);
  assert.equal(host.player.hp,100);
  run(c,host,150);
  assert(host.player.hp<100);
}
{
  const c=arena(), host=user(0,0);
  host.allies=[actor(7,8)]; host.allies[0].hp=4;
  host.solid=(x,z)=>Math.round(x)===3;
  Combat.spawn(c,7,8,'guard');
  run(c,host,120);
  assert.equal(host.allies[0].hp,0);
}

// On both static maps, the friend can travel through the open one-cell door
// to the front of the locked cabinet, back out again and on to extraction.
for(const map of [require('../maps/01-snowpost.json'),require('../maps/02-tideport.json')]) {
  const world=World.raid(map), friend=world.rescueSpot(()=>0);
  const box=world.objects.find(o=>o.kind==='container' && (o.loot.lens || o.loot.blueprint));
  assert(world.solid(box.x,box.z)&&!world.solid(box.x,box.z+1));
  const c=Combat.create({...map,enemies:[]}), host=user(box.x,box.z+1);
  host.solid=world.solid; host.allies=[actor(friend.x,friend.z)];
  run(c,host,90);
  assert(World.dist(host.allies[0],host.player)>1);
  world.objects.find(o=>o.kind==='door').open=true;
  for(const [x,z] of [[box.x,box.z+1],map.spawn,map.exit]) {
    Object.assign(host.player,{x,z});
    // Scale the travel budget with the expedition dimensions. Keep the
    // same final distance requirement at all three waypoints.
    run(c,host,Math.max(900,Math.ceil((map.w+map.h)*12)));
    assert(World.dist(host.allies[0],host.player)<1, map.id+' escort route failed');
  }
}
console.log('Combat, co-op, collisions and both escort routes passed.');
