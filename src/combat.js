// 潮汐小岛 · 遗迹守卫。所有碰撞、寻路和弹道均在地图的 x/z 平面计算。
(function () {
  'use strict';
  const { hypot, abs, round, sin, cos, atan2, min, max, PI } = Math;
  const TAU = PI * 2;
  const magic={
    pulse:{cost:8,damage:22,delay:.48,speed:12,color:'#9c8aff'},
    fireball:{cost:14,damage:42,delay:.68,speed:9,color:'#ff762e'},
    frost:{cost:18,damage:28,delay:.78,speed:13,color:'#52dfff'},
    lightning:{cost:24,damage:34,delay:.95,speed:19,color:'#b28aff'},
    slime:{cost:32,delay:.9,life:20,interval:1.25,damage:23,speed:9,color:'#a4ef61'},
    haste:{cost:22,delay:.5,duration:8,multiplier:1.5,color:'#65ecff'},
    wisp:{cost:28,delay:.8,life:12,interval:1.2,damage:16,speed:10,color:'#53ffc7'},
    sentinel:{cost:40,delay:1,life:18,interval:1.45,damage:30,speed:15,color:'#ffcf52'},
    mend:{cost:25,delay:1.2,color:'#62ff9f'},
    barrier:{cost:32,delay:1.5,color:'#7bcfff'}
  };
  const TYPES = {
    crawler: { hp: 44, radius: .27, speed: 1.94, sight: 4.55, reach: 1.02, tell: .36, delay: 1.1, damage: 9 },
    drone:   { hp: 48, radius: .28, speed: 1.55, sight: 6.25, reach: 5.45, tell: .7,  delay: 1.6, damage: 10 },
    guard:   { hp: 134,radius: .34, speed: 1.38, sight: 5.2,  reach: 1.28, tell: .62, delay: 1.5, damage: 19 },
    frostEye:{ hp: 920,radius: .69, speed: 1.55, sight: 14 }
  };
  const frostEye = c => c.enemies.find(e => e.kind === 'frostEye' && e.hp > 0);
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
  const eyeInView = (e,p,sight) => e?.alert > 0 && dist(e,p) <= TYPES.frostEye.sight && sight.visible(e);
  // Navigation is host-only. Keep the combat snapshot plain JSON for co-op.
  const navigation = new WeakMap();
  const starter={damage:24,reach:1.66,delay:.34},punch={damage:12,reach:1.08,delay:.3};
  const attackSpec=k=>k==='sword'?starter:k==='unarmed'?punch:World.armory[k];
  const swingSound=(kind,weapon)=>weapon==='unarmed'?'punch':kind==='sweep'?'slash':kind;
  const attackState = () => ({ cooldown: 0, combo: 0, saved:0, lastSwing: -10, warned: false,
    down:false, buffered:null, swing:null,kick:0,drift:0 });
  function resetHands(c){c.hands=[attackState(),attackState()]}
  // Animation and collision share one clock. Sweep the interval between
  // physics ticks so a fast tip doesn't skip a target on a slow frame.
  function stroke(combo,attack,weapon='sword',swing){
    if(!attack)return null;
    const profile=World.attacks[weapon],move=profile.steps[combo];
    if(swing?.rotating)return {kind:'spin',motion:move.motion,wind:1,cut:swing.cut,recover:swing.spent?1:0,step:0};
    const {motion,kind}=move,base=move.duration??attackSpec(weapon).delay,duration=swing?.duration??base;
    // Linked recovery extends the tail only. Contact stays on the same frame.
    const t=1-attack,start=motion?motion.wind*.63*base/duration:move.wind/duration;
    const end=motion?start+(1-motion.wind)*.41*base/duration:move.end/duration;
    const wind=min(1,t/start),cut=max(0,min(1,(t-start)/(end-start))),recover=max(0,(t-end)/(1-end));
    const from=swing?.from;
    return {kind,wind,cut,recover,motion,tip:motion?.tip??profile.tip,step:combo,chain:!!from,link:from?wind:0,
      previous:from&&profile.steps[combo-1],fromCut:from?.cut??0,fromRecover:from?.recover??0,fromTurn:from?.turn??0}
  }
  function drawPose(charge,elapsed){
    return {level:elapsed+1e-8>=charge.seconds?1:elapsed/charge.seconds,fullAge:max(0,elapsed-charge.seconds)}
  }
  function preview(t,weapon='sword'){
    const profile=World.attacks[weapon],spec=attackSpec(weapon);
    const {steps,link=0,charge}=profile,delay=spec?.delay??.48;
    if(profile.spinThrow){
      const {period}=profile.spinThrow;
      t%=2*period+1;
      return t<2*period?{attack:1,stroke:stroke(0,1,weapon,{rotating:true,cut:t/period})}:
        {attack:0,weapon:null,flight:t-2*period}
    }
    if(profile.mode!=='melee'){
      const duration=min(.64,delay),hold=charge?charge.seconds+.32:0;
      t%=hold+duration+.56;
      if(t<hold)return {charge:drawPose(charge,t),attack:0};
      t-=hold;
      return {attack:max(0,1-t/duration),kick:(spec?.kick||0)*Math.exp(-12*t)}
    }
    t%=steps.reduce((sum,step)=>sum+(step.duration??delay),0)+.53;
    let from;
    for(const [i,step] of steps.entries()){
      const last=i===steps.length-1,duration=(step.duration??delay)+(last?i*link:0);
      const d=duration-(last?0:link);
      if(t+1e-8<d){
        const attack=1-t/duration;
        return {attack,stroke:stroke(i,attack,weapon,{duration,from})}
      }
      if(link&&!last)from=stroke(i,link/duration,weapon);
      t=max(0,t-d)
    }
    return {attack:0,stroke:null}
  }
  function unit(x, z) {
    const n = hypot(x, z);
    return n > .00001 ? [x / n, z / n] : [0, 1];
  }
  function create(map, paired = false) {
    const c = { w: map.w, h: map.h, snow:map.theme==='snow', enemies: [], shots: [], fx: [], summons:[], clock: 0, serial: 0,
      weapon: 'unarmed', weapon2: 'unarmed', hands: [attackState(), attackState()] };
    for (const e of map.enemies || []) {
      const enemy = spawn(c, e.x, e.z, e.kind);
      if (paired && e.kind === 'frostEye') enemy.hp = enemy.maxHp = enemy.hp * 1.5;
    }
    return c;
  }
  function spawn(c, x, z, kind = 'crawler') {
    const hp = Math.round(TYPES[kind].hp*(c.snow&&kind!=='frostEye'?1.25:1)), id = ++c.serial;
    const e = { kind, x, z, hp, maxHp: hp, id, dx: 0, dz: 1, moving: false,
      hurt: 0, attack: 0, alert: 0, cooldown: .35, charge: null, stride: id * 3.7 };
    if (kind === 'frostEye') Object.assign(e, { anchor: {x,z}, enraged:false, lastSkill:'' });
    c.enemies.push(e);
    return e;
  }

  // Test the actual body width so a follower cannot slide through diagonal gaps.
  function free(solid, x, z, r) {
    return !solid(x - r, z - r) && !solid(x + r, z - r)
        && !solid(x - r, z + r) && !solid(x + r, z + r);
  }
  function clear(a, b, solid, radius = 0) {
    const n = Math.ceil(dist(a, b) * 7);
    for (let i = 1; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      if (radius ? !free(solid, x, z, radius) : solid(x, z)) return false;
    }
    return true;
  }
  // A single reverse flood per target is shared by every pursuer. The nearest
  // visible waypoint is recomputed as doors open or the target changes tile.
  function field(c, goal, solid, origin) {
    const w = c.w, h = c.h, start = round(goal.z) * w + round(goal.x);
    if (!navigation.has(c)) navigation.set(c, new WeakMap());
    const fields = navigation.get(c);
    let cached = fields.get(goal);
    if (!cached) {
      cached = { next:new Int32Array(w*h), queue:new Int32Array(w*h) };
      fields.set(goal,cached);
    }
    const {next,queue}=cached;
    if (cached.start !== start || cached.until <= c.clock) {
      next.fill(-1);
      next[start]=queue[0]=start;
      Object.assign(cached,{start,until:c.clock+.45,head:0,tail:1});
    }
    // Stop as soon as this pursuer has a route. Later pursuers can resume
    // the same breadth-first search without visiting the full island.
    let {head,tail}=cached;
    while (head < tail && next[origin]===-1) {
      const pos = queue[head++], x = pos % w, z = (pos / w) | 0;
      for (let i = 0; i < 4; i++) {
        const a = x + (i === 0) - (i === 1), b = z + (i === 2) - (i === 3);
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const key = a + b * w;
        if (next[key] !== -1) continue;
        if (solid(a, b)) { next[key] = -2; continue; }
        next[key] = pos;
        queue[tail++] = key;
      }
    }
    cached.head=head;cached.tail=tail;
    return next;
  }
  function waypoint(c, a, b, solid, radius) {
    if (clear(a, b, solid, radius)) return b;
    let i = round(a.x) + round(a.z) * c.w, to = { x: round(a.x), z: round(a.z) };
    const next = field(c, b, solid, i);
    if (next[i] < 0) return a;
    for (let n = 0; n < 5 && i !== next[i]; n++) {
      i = next[i];
      const p = { x: i % c.w, z: (i / c.w) | 0 };
      if (!clear(a, p, solid, radius)) break;
      to = p;
    }
    return to;
  }
  function move(a, vx, vz, solid, radius) {
    const x = a.x, z = a.z;
    if (free(solid, x + vx, z, radius)) a.x += vx;
    if (free(solid, a.x, z + vz, radius)) a.z += vz;
    a.moving = abs(a.x - x) + abs(a.z - z) > .00001;
    if (a.moving) [a.dx, a.dz] = unit(a.x - x, a.z - z);
  }
  function follow(c, f, p, solid, dt) {
    f.inv = max(0, (f.inv || 0) - dt);
    f.hurt = max(0, (f.hurt || 0) - dt * 4);
    f.moving = false;
    const d = dist(p, f);
    if (d < .83 && clear(f, p, solid)) return;
    const to = waypoint(c, f, p, solid, .17), step = min(dist(f, to), dt * min(5.8, 2.1 + d * 1.42));
    const [x, z] = unit(to.x - f.x, to.z - f.z);
    move(f, x * step, z * step, solid, .17);
  }

  function effect(c, type, pos, life, attrs) {
    c.fx.push({ type, x: pos.x, z: pos.z, life, age: 0, ...attrs });
  }
  // Only confirmed enemy hits create feedback. The pose holds for a few frames
  // while the collision sweep, cooldown and buffered input keep their own timing.
  function attackPose(hand,attack,clock){
    const stop=hand?.swing?.stop;
    if(!stop)return attack;
    const t=min(1,max(0,(clock-stop.at-stop.hold)/stop.release));
    return stop.pose+(attack-stop.pose)*t*t*(3-2*t)
  }
  // A pellet spread may strengthen an impulse, but cannot restart the
  // stagger. The archive guardian holds its position and its cast timing.
  function stagger(e,dx,dz,hold,travel,volley,slot){
    if(!e.hp||e.frozen>0||e.kind==='frostEye')return;
    const r=e.recoil;
    if(r){
      if(r.slot===slot&&r.volley===volley){
        r.dx=dx;r.dz=dz;
        r.travel=max(r.travel,travel);
        r.hold=max(r.hold,hold)
      }
      return
    }
    e.recoil={dx,dz,hold,travel,volley,slot,age:0,moved:0}
  }
  function recoil(e,solid,dt){
    const r=e.recoil;
    const start=max(0,r.age-r.hold);
    r.age+=dt;
    const end=max(0,r.age-r.hold);
    if(end>start&&r.travel){
      const mobility=e.kind==='guard' ? .44 : e.kind==='drone'?1.15:1;
      const distance=max(0,r.travel*mobility*(1-Math.exp(-23*end))-r.moved);
      r.moved+=distance;
      // Sweep in short steps even on a slow frame. Do not turn an enemy
      // away from the direction it locked when its attack began.
      const steps=Math.ceil(distance/.045),radius=TYPES[e.kind].radius*.69;
      for(let i=0;i<steps;i++){
        const x=e.x+r.dx*distance/steps,z=e.z+r.dz*distance/steps;
        if(solid(x,z)||!free(solid,x,z,radius)){r.travel=0;break}
        e.x=x;e.z=z
      }
    }
    if(r.age>=.22)e.recoil=null;
    return end-start
  }
  function hitFeedback(c,env,e,damage,before,impact){
    const {kind,slot=0,melee=false,weapon=kind,volley=c.clock}=impact,dead=!e.hp;
    const hand=c.hands[slot],spell=magic[kind];
    let [dx,dz]=unit(impact.dx,impact.dz);
    const sameVolley=f=>f.target===e.id&&f.slot===slot&&f.kind===kind&&f.volley===volley&&f.age<.13;
    const number=c.fx.find(f=>f.type==='number'&&sameVolley(f));
    const spark=number&&c.fx.find(f=>f.type==='spark'&&sameVolley(f));
    if(spark){
      // Match the net direction of a spread rather than its first pellet.
      [dx,dz]=unit(spark.dx*number.damage+dx*damage,spark.dz*number.damage+dz*damage)
    }
    const total=damage+(number?.damage||0);
    const light=!!spell?.life||total<22||weapon==='dagger';
    const heavy=!light&&(total>=54||kind==='spin'||kind==='fireball'||World.armory[weapon]?.branch==='重武器');
    const sound=kind==='punch'?'punchHit':spell?'magicHit':heavy?'heavyHit':melee?'meleeHit':'rangedHit';
    const hold=light ? .012 : heavy ? .09 : kind==='cleave' ? .058 : .045;
    const power=min(1.5,(light ? .52 : heavy?1.06:.78)+total*.005+(melee ? .095 : 0)+(dead ? .18 : 0));
    const travel=power*(light ? .15 : heavy ? .48 : kind==='cleave' ? .35 : .265);
    const attrs={target:e.id,slot,kind,volley};
    const boss=e.kind==='frostEye',drone=e.kind==='drone',guard=e.kind==='guard';
    const y=boss ? 1.44 : drone ? 1.03 : guard ? .92 : .46;
    const old=e.hitReact;
    e.hitReact={dx,dz,power,hold,heavy,light,age:0,at:c.clock,before:old&&old.age<.07?old.before:before};
    stagger(e,dx,dz,hold,travel,volley,slot);
    if(number){
      // Pellets still deal their individual damage. Share the readout and the burst.
      number.damage=total;number.big=dead;number.power=power;
      if(spark){Object.assign(spark,{power,hold,sound,dx,dz,big:dead});if(dead)spark.life=.42}
    }else{
      const last=c.fx.findLast(f=>f.type==='number'&&f.target===e.id);
      const lane=last&&last.age<.36?(last.lane===1?-1:1):0;
      effect(c,'spark',e,dead ? .42 : .27,{...attrs,dx,dz,y,power,hold,sound,melee,big:dead,hostile:false});
      effect(c,'number',e,.65,{...attrs,damage,lane,power,big:dead,hostile:false,y:boss?4.0:guard||drone?2.82:2.06});
      if(melee&&!hand.swing?.stop)env.sound(sound)
    }
    if(dead&&(melee||number?.age>0))env.sound('killHit');
    if(spell?.life)return; // Autonomous summons should not kick the player's camera.
    const prev=hand.impact;
    if(melee&&hand.swing){
      if(hand.swing.stop&&prev?.volley!==volley)return;
      hand.swing.stop??={at:c.clock,pose:env.player.attack,hold,release:light ? .035 : heavy ? .092 : .065}
    }
    if(prev&&prev.volley===volley){
      // Upgrade the same camera impulse in place, without kicking it twice.
      prev.dead||=dead;
      if(power>prev.power)Object.assign(prev,{power,hold,sound,heavy,light,dx,dz})
    }else if(!prev||c.clock-prev.at>.055||dead&&!prev.dead||power>prev.power&&!prev.dead){
      hand.impact={at:c.clock,dx,dz,power,sound,dead,weapon,kind,melee,light,heavy,hold,volley}
    }
  }
  function strike(c, env, actor, damage, hostile, impact) {
    if (actor.hp <= 0 || actor.inv > 0) return;
    if(hostile&&actor.defense)damage=max(1,round(damage*(100-actor.defense)/100));
    if(hostile&&actor.shield>0){
      const absorbed=min(damage,actor.shield);
      actor.shield-=absorbed;damage-=absorbed;
      effect(c,'aura',actor,.32,{kind:'barrier'});
      if(!damage){actor.inv=.62;return}
    }
    const before=actor.hp;
    actor.hp = max(0, before - damage);
    actor.hurt = 1;
    if (hostile) {
      actor.inv = .62;
      env.sound('hurt');
      effect(c,'number',actor,.68,{damage,hostile:true,y:1.75});
      effect(c,'spark',actor,actor.hp ? .26 : .44,{big:!actor.hp,hostile:true,...impact});
      return
    }
    actor.alert=5;
    hitFeedback(c,env,actor,damage,before,impact);
    if (!actor.hp) {
      const boss=actor.kind==='frostEye';
      if (boss) {
        for (const s of c.shots) if (s.owner === actor.id) s.done = true;
        effect(c, 'iceBurst', actor, .75, {radius:2.8});
      }
      const loot = boss ? { core: 3, castingCore: 2, magicCrystal: 2, med: 2 }
        : actor.kind === 'guard' ? { core: 1, iron: 2, med: 1 }
        : actor.kind === 'drone' ? { iron: 1, ammo: 5 }
        : actor.id % 3 === 0 ? { stone: 2, med: 1 } : { iron: 1, stone: 1 };
      const {kind, dx, dz} = actor;
      env.drop(actor.x, actor.z, loot, {kind, dx, dz}, actor.id);
    }
    return true
  }
  function shoot(c, pos, kind, dx, dz, speed, range, damage, slot = 0,weapon=kind) {
    const shot = { kind, x: pos.x, z: pos.z, dx, dz, speed, range, damage, travel: 0, slot };
    if(kind!=='zap'){shot.weapon=weapon;shot.volley=c.clock}
    if (pos.kind === 'frostEye') shot.owner = pos.id;
    c.shots.push(shot);
    effect(c, 'flash', { x: pos.x + dx * .78, z: pos.z + dz * .78 }, .12, { dx,dz,kind,hostile: kind === 'zap' });
  }
  function impact(c,env,s,victim){
    const hit=(e,n,from)=>strike(c,env,e,n,s.kind==='zap',{
      dx:from?e.x-from.x:s.dx,dz:from?e.z-from.z:s.dz,kind:s.kind,slot:s.slot,
      weapon:s.weapon||s.kind,volley:s.volley??c.clock
    });
    hit(victim,s.damage);
    if(s.kind==='frost'&&victim.hp>0)victim.frozen=victim.kind==='frostEye' ? .2 : 1;
    if(s.kind==='fireball'){
      effect(c,'blast',victim,.32,{});
      for(const e of c.enemies){
        if(e!==victim&&e.hp>0&&dist(victim,e)<=1.8&&clear(victim,e,env.solid))hit(e,26,victim)
      }
    }
    if(s.kind==='lightning'){
      const struck=[victim];
      while(struck.length<3){
        const last=struck.at(-1);
        let next,range=3.21;
        for(const e of c.enemies){
          if(e.hp<=0||struck.includes(e))continue;
          const d=dist(last,e);
          if(d<range&&clear(last,e,env.solid)){next=e;range=d}
        }
        if(!next)break;
        effect(c,'arc',last,.25,{toX:next.x,toZ:next.z});
        struck.push(next);hit(next,s.damage,last)
      }
    }
  }
  function projectiles(c, env, dt, party) {
    const first=c.fx.length;
    for (const s of c.shots) {
      if (s.done) continue;
      const hostile = s.kind === 'zap', travel = min(s.range - s.travel, s.speed * dt);
      const count = Math.ceil(travel / .1);
      for (let i = 0; i < count; i++) {
        const x=s.x+s.dx*travel/count,z=s.z+s.dz*travel/count;
        const anchor=s.kind==='anchor';
        if (env.solid(x,z)||anchor&&!free(env.solid,x,z,.18)) {
          s.done = true;
          effect(c, 'spark', s, .16, { hostile,dx:-s.dx,dz:-s.dz,kind:s.kind });
          break;
        }
        s.x=x;s.z=z;s.travel+=travel/count;
        const victim = (hostile ? party : c.enemies).find(a => a.hp > 0 &&
          dist(s, a) <= (hostile ? .34 : TYPES[a.kind].radius + (anchor?.32:.07)) && clear(s, a, env.solid));
        if (victim) {
          impact(c,s.slot===1&&env.partner?env.partner:env,s,victim);
          s.done = true;
          break;
        }
      }
      if(s.kind==='anchor'&&(s.done||s.travel>=s.range-.00001))env.landAnchor?.(s)
    }
    // Choose a single hit sound from the combined damage of this frame's
    // pellets. Later hits in the same burst may still score a kill.
    for(let i=first;i<c.fx.length;i++){
      const f=c.fx[i];
      if(f.type!=='spark'||!f.sound)continue;
      const shooter=f.slot===1&&env.partner?env.partner:env;
      shooter.sound(f.sound);
      if(f.big)shooter.sound('killHit')
    }
    c.shots = c.shots.filter(s => !s.done && s.travel < s.range - .00001);
  }
  // Keyboard attacks choose a visible enemy. Mouse aim snaps within a small
  // cone, favouring the cursor's actual target over enemies at the same angle.
  function facing(c, env, melee, reach) {
    const { player: p, aim, solid } = env;
    const manual = aim && dist(p, aim) > .15;
    const range=(reach||(melee?2.35:8))*(melee?1:env.visibility?.(p)??1);
    let [dx, dz] = manual ? unit(aim.x - p.x, aim.z - p.z) : unit(p.dx, p.dz);
    let best = Infinity, target;
    for (const e of c.enemies) {
      const d = dist(p, e);
      if (d > range || e.hp <= 0 || (env.visible && !env.visible(e))) continue;
      const dot = ((e.x - p.x) * dx + (e.z - p.z) * dz) / max(d, .001);
      if (manual && dot < (melee ? .22 : .94) && dist(e, aim) > .76) continue;
      const score = manual ? (1 - dot) * 4 + dist(e, aim) : d;
      if (score < best && clear(p, e, solid)) { best = score; target = e; }
    }
    if (target) [dx, dz] = unit(target.x - p.x, target.z - p.z);
    return [dx, dz];
  }
  function advanceSwing(c,env,hand,slot){
    const s=hand.swing,p=env.player,move=World.attacks[s.weapon].steps[hand.combo];
    p.attack=max(0,hand.cooldown/s.duration);
    const pose=stroke(hand.combo,p.attack,s.weapon,s);
    if(pose&&pose.wind<1)return;
    const prev=s.cut,q=pose?pose.cut:1;
    if(q>prev)sweepHit(c,env,hand,slot,move,prev,q);
    if(!pose)hand.swing=null
  }
  function sweepHit(c,env,hand,slot,move,prev,q){
    const s=hand.swing,p=env.player;
    s.cut=q;
    const m=move.motion,vertical=move.kind==='cleave',spin=move.kind==='spin';
    const contact=m?.type==='thrust' ? .68 : .62;
    if(vertical&&(prev>=contact||q<contact))return;
    const arc=m?.turn??(spin?TAU:2.8),mid=(m?.start??(spin?-.94:-1.4))+arc*(prev+q)*.5;
    for(const e of c.enemies){
      const d=dist(p,e),radius=TYPES[e.kind].radius;
      if(e.hp<=0||d>s.range+radius*.5)continue;
      if(s.rotating?q+1e-8<(s.nextHit[e.id]??0):s.hit.includes(e.id))continue;
      const x=e.x-p.x,z=e.z-p.z;
      const front=x*s.dx+z*s.dz,side=x*s.dz-z*s.dx;
      if(vertical){
        if(front<0||abs(side-front*(m?.tilt||0))>(m?.width??.29)+radius)continue
      }else{
        const delta=atan2(side,front)-mid;
        const pad=Math.asin(min(1,(radius+.07)/max(d,.01)));
        if((!m&&!spin&&front<0)||abs(atan2(sin(delta),cos(delta)))>abs(arc)*(q-prev)*.5+pad)continue
      }
      if(!clear(p,e,env.solid,.035))continue;
      const kind=s.weapon==='unarmed'?'punch':m?.type==='thrust'?'thrust':move.kind;
      if(!strike(c,env,e,s.damage,false,{kind,slot,melee:true,weapon:s.weapon,volley:s.at,dx:d?x:s.dx,dz:d?z:s.dz}))continue;
      // Count a full turn from contact, even when the arc straddles the starting angle.
      if(s.rotating){s.nextHit[e.id]=q+1;continue}
      s.hit.push(e.id);
      // One swing wears the blade only once, even when it catches a crowd.
      if(s.hit.length===1&&s.weapon!=='unarmed'&&env.wearWeapon?.(s.weapon,s.weaponId)===true)s.broken=true
    }
  }
  function spinThrow(c,env,slot,hand,dt,profile,spec,press){
    const p=env.player,{period,drain,power,range,speed}=profile.spinThrow;
    let s=hand.swing;
    if(env.cancelAttack){hand.swing=null;p.attack=0;return}
    if(!s){
      if(!press||hand.cooldown>1e-8)return;
      if(p.energy<1){env.notify('体力不足',{bolt:0});return}
      const [dx,dz]=facing(c,env,false,range);
      s=hand.swing={weapon:env.weapon,weaponId:env.weaponId,at:c.clock,rotating:true,
        dx,dz,cut:0,nextHit:{},range:spec.reach,damage:round(spec.damage*power)};
      hand.combo=0;
      attackSound(c,hand,env,'spin')
    }
    if(env.aim)s.aim={x:env.aim.x,z:env.aim.z};
    if(env.attack){
      p.attack=1;
      if(s.spent)return;
      const elapsed=min(dt,p.energy/drain);
      p.energy=max(0,p.energy-elapsed*drain);
      const end=s.cut+elapsed/period;
      while(s.cut<end){
        const next=Math.floor(s.cut)+1;
        sweepHit(c,env,hand,slot,profile.steps[0],s.cut,min(next,end));
        if(s.cut===next){
          s.at=c.clock;delete s.stop;
          attackSound(c,hand,env,'spin')
        }
      }
      if(p.energy<1e-8){p.energy=0;s.spent=true}
      return
    }
    // Use the release aim, independent of which way the rotating model faces.
    const aim=s.aim;
    const [dx,dz]=aim&&dist(p,aim)>.15?unit(aim.x-p.x,aim.z-p.z):facing(c,env,false,range);
    hand.swing=null;hand.cooldown=.35;p.attack=0;p.dx=dx;p.dz=dz;
    const broken=env.wearWeapon?.(s.weapon,s.weaponId)===true;
    const cargo=!broken&&env.throwAnchor?.(s.weaponId);
    if(!broken&&env.throwAnchor&&!cargo)return;
    c.shots.push({kind:'anchor',weapon:s.weapon,slot,x:p.x,z:p.z,dx,dz,range,speed,travel:0,
      damage:spec.damage,volley:c.clock,cargo});
    c[slot?'weapon2':'weapon']=env.weapon;
    attackSound(c,hand,env,'slash')
  }
  function attackSound(c,hand,env,sound){
    hand.attackSound={at:c.clock,sound};
    env.sound(sound)
  }
  function cast(c,env,slot,hand,party,dx,dz,press){
    const {player:p,spell:k}=env,spell=magic[k];
    p.attack=0;
    if(!spell||(!spell.speed||spell.life)&&!press)return;
    if(!(p.mana>=spell.cost)){
      if(press||!hand.exhausted)env.notify('魔力不足',{mana:0});
      hand.exhausted=true;return
    }
    if(spell.life){
      // One active summon per caster. No player references in replicated state.
      c.summons=c.summons.filter(a=>a.slot!==slot);
      const summon={x:p.x,z:p.z,slot,kind:k,life:spell.life,cooldown:0};
      if(k==='slime'){
        for(const offset of [.75,-.75]){
          const side={x:p.x-offset*dz,z:p.z+offset*dx};
          if(clear(p,side,env.solid,.17)){Object.assign(summon,side);break}
        }
      }
      c.summons.push(summon)
    }else if(k==='haste'){
      if(p.haste>0){env.notify('神行术仍在生效',{haste:null});return}
      p.haste=spell.duration;
      effect(c,'aura',p,.6,{kind:k})
    }else if(k==='mend'||k==='barrier'){
      const heal=k==='mend';
      const targets=party.filter(a=>a.hp>0&&dist(p,a)<=4&&clear(p,a,env.solid)&&
        (heal?a.hp<a.maxHp:!(a.shield>=40)));
      if(!targets.length){env.notify(heal?'范围内生命已满':'范围内护盾已满',{[k]:null});return}
      for(const a of targets){
        if(heal)a.hp=min(a.maxHp,a.hp+35);
        else a.shield=40;
        effect(c,'aura',a,.6,{kind:k})
      }
    }else shoot(c,p,k,dx,dz,spell.speed,8.5,spell.damage,slot,env.weapon);
    hand.exhausted=false;p.attack=1;p.mana-=spell.cost;hand.cooldown=spell.delay;
    env.wearWeapon?.(env.weapon,env.weaponId);
    attackSound(c,hand,env,k==='lightning'?'zap':k==='mend'?'heal':'cast')
  }
  function summons(c,env,dt){
    c.summons=c.summons.filter(a=>{
      const owner=a.slot?env.partner:env,spell=magic[a.kind];
      if(!owner||owner.player.hp<=0||(a.life-=dt)<=0)return false;
      if(a.kind==='slime'){
        // Follow the caster around walls using the same ground navigation as an escort.
        follow(c,a,owner.player,env.solid,dt)
      }else if(a.kind==='wisp'){
        const {x,z}=owner.player,angle=c.clock*2.8;
        a.x=x+.62*cos(angle);a.z=z+.62*sin(angle);
        if(!clear(owner.player,a,env.solid)||env.solid(a.x,a.z)){a.x=x;a.z=z}
      }
      if((a.cooldown-=dt)>0)return true;
      let target,range=a.kind==='sentinel'?7:5;
      for(const e of c.enemies){
        const d=dist(a,e);
        if(e.hp>0&&d<range&&clear(a,e,env.solid)){target=e;range=d}
      }
      if(target){
        const [dx,dz]=unit(target.x-a.x,target.z-a.z);
        shoot(c,a,a.kind,dx,dz,spell.speed,8,spell.damage,a.slot)
      }
      a.cooldown=target?spell.interval:.15;
      return true
    })
  }
  function attack(c, env, slot, dt, party) {
    const { player: p, bag } = env;
    const hand = c.hands[slot];
    if(hand.impact&&c.clock-hand.impact.at>.22)hand.impact=null;
    if(hand.attackSound&&c.clock-hand.attackSound.at>.22)delete hand.attackSound;
    hand.cooldown -= dt;
    p.hurt = max(0, (p.hurt || 0) - dt * 4.2);
    hand.kick*=Math.exp(-dt*12);
    hand.drift*=Math.exp(-dt*3.7);
    const selected=World.armory[env.weapon];
    // Keep the last shot's recoil visible until the gun is ready again.
    const previous=c[slot?'weapon2':'weapon'];
    const stock=k=>env.stock?env.stock(k):bag[k]||0;
    const ammo=env.weapon==='knife'?'knife':selected?.ammo;
    const empty = ammo && !stock(ammo) && (hand.cooldown<=1e-8||previous!==env.weapon);
    // Breaking removes the item immediately. Keep its current swing (and
    // visible model) through recovery so the rest of its arc still connects.
    const finishing=hand.swing?.broken&&hand.cooldown>1e-8;
    const weapon = finishing ? hand.swing.weapon : empty ? (stock('sword')?'sword':'unarmed') : (env.weapon || 'unarmed');
    const weaponId=empty?undefined:env.weaponId??undefined;
    const spec=attackSpec(weapon),profile=World.attacks[weapon];
    // Switching copies during wind-up cancels that swing. Once it has landed,
    // changing to a spare of the same kind must not charge it for the follow-through.
    if(previous!==weapon||hand.equippedId!==(weaponId??null)){
      if(previous!==weapon||hand.swing?.rotating||!hand.swing?.hit.length){hand.swing=null;p.attack=0}
      hand.equippedId=weaponId??null;
      hand.buffered=null;hand.lastSwing=-10;hand.exhausted=false;
      hand.charge=null
    }
    c[slot ? 'weapon2' : 'weapon'] = weapon;
    if (!env.attack||previous!==weapon||(!empty&&spec?.branch!=='弓弩')) hand.warned=false;
    if(p.hp<=0){
      if(hand.swing||hand.buffered||hand.down||hand.charge||hand.lastSwing>=0)c.hands[slot]=attackState();
      p.attack=0;
      return
    }
    // Rolling cancels the active hit arc without resetting the weapon cooldown.
    if(p.dash>0){
      hand.swing=null;hand.charge=null;hand.lastSwing=-10;hand.down=false;p.attack=0;
      if(p.dash>.09)hand.buffered=null;
      else if(env.tap)hand.buffered=[{aim:env.aim&&{...env.aim}}];
      return
    }
    const melee=profile?.mode==='melee',charge=profile?.charge;
    if(env.cancelAttack){
      hand.charge=null;hand.buffered=null;hand.down=false
    }
    // Buffer separate presses only, up to the remaining steps in a chain.
    const press=env.tap||env.attack&&!hand.down;
    hand.down=!!env.attack;
    if(profile?.spinThrow)return spinThrow(c,env,slot,hand,dt,profile,spec,press);
    if(!melee){hand.swing=null;hand.lastSwing=-10}
    if(hand.swing)advanceSwing(c,env,hand,slot);
    else p.attack=max(0,(p.attack||0)-dt/(spec?.speed?min(.64,hand.cycle||spec.delay):.28));
    const remaining=melee&&hand.swing&&!hand.swing.broken&&hand.lastSwing>=0?profile.steps.length-1-hand.combo:0;
    const link=remaining>0&&profile.link&&hand.cooldown<=profile.link+1e-8;
    if(hand.cooldown>1e-8){
      if(press&&(melee||hand.cooldown<=.09)){
        const limit=max(1,remaining);
        hand.buffered??=[];
        if(hand.buffered.length<limit)hand.buffered.push({aim:env.aim?{x:env.aim.x,z:env.aim.z}:null})
      }
      if(!link)return
    }
    const queued=hand.buffered?.shift();
    if(!hand.buffered?.length)hand.buffered=null;
    if (!env.attack && !press && !queued && !hand.charge) return;
    if (empty && !hand.warned) {
      hand.warned=true;
      env.notify(World.db[ammo]+'耗尽，改用'+World.db[weapon],{[ammo]:0,[weapon]:null})
    }
    // Check the entire volley before spending any personal or shared arrows.
    const arrows=spec?.branch==='弓弩'?spec.pellets:0;
    const iron=arrows?min(arrows,stock('ironArrow')):0;
    if(arrows&&stock('stoneArrow')<arrows-iron){
      hand.charge=null;
      const warning=arrows>1?World.db[weapon]+'需要 '+arrows+' 支箭':'没有箭矢，请携带石箭或铁箭';
      if(!hand.warned)env.notify(warning,{stoneArrow:0,ironArrow:0});
      hand.warned=true;
      return
    }
    let aim=queued&&(!env.attack||hand.buffered)?queued.aim:env.aim;
    let velocity=1;
    if(charge){
      const draw=hand.charge;
      aim=aim||draw?.aim;
      const start=draw?.start??c.clock;
      const pose=drawPose(charge,c.clock-start);
      // A new press can arrive in the same network packet as the release.
      if(env.attack&&!(draw&&env.tap)){
        hand.charge={start,...pose,aim:aim?{x:aim.x,z:aim.z}:null};
        [p.dx,p.dz]=facing(c,{...env,aim},false,spec.reach);
        p.attack=0;
        return
      }
      hand.charge=null;
      velocity+=pose.level*(charge.maxSpeed-1)
    }
    if(arrows||!empty&&ammo){
      for(let i=0;i<(arrows||1);i++){
        const item=ammo||(i<iron?'ironArrow':'stoneArrow');
        if(env.spendAmmo){
          if(!env.spendAmmo(item))return
        }else bag[item]--
      }
      hand.warned=false
    }
    const [dx,dz]=facing(c,aim===env.aim?env:{...env,aim},melee,weapon==='sword'?undefined:spec?.reach);
    p.dx = dx;
    p.dz = dz;
    if(World.casters.includes(weapon))return cast(c,env,slot,hand,party,dx,dz,press||!!queued);
    if (melee) {
      let from;
      if(link){
        // Start on the outgoing blade pose (including any contact hold).
        // The next wind-up carries the blade into the new aim direction.
        const s=hand.swing,pose=attackPose(hand,p.attack,c.clock);
        const {cut,recover}=stroke(hand.combo,pose,s.weapon,s);
        from={cut,recover,turn:atan2(s.dx*dz-s.dz*dx,s.dx*dx+s.dz*dz)||0}
      }
      const {steps}=profile,reset=profile.reset??(spec.delay+.4);
      hand.combo=c.clock-hand.lastSwing<reset?(hand.combo+1)%steps.length:0;
      if(!hand.combo)hand.saved=0;
      if(link)hand.saved+=hand.cooldown;
      hand.lastSwing=c.clock;
      const move=steps[hand.combo];
      const range=spec.reach+(move.reach??0);
      const damage=round((spec.damage+(weapon==='sword'?env.meleeBonus||0:0))*(move.power??1));
      hand.cooldown=(move.duration??spec.delay)+(hand.combo===steps.length-1?hand.saved:0);
      hand.swing={weapon,at:c.clock,dx,dz,range,damage,duration:hand.cooldown,cut:0,hit:[]};
      if(from)hand.swing.from=from;
      if(weaponId!=null)hand.swing.weaponId=weaponId;
      p.attack=1;
      attackSound(c,hand,env,swingSound(move.kind,weapon));
    } else if(spec?.speed){
      p.attack=1;
      const {kick,damage,pellets,spread,speed,reach}=spec;
      hand.cycle=hand.cooldown=spec.delay;
      attackSound(c,hand,env,kick?'shot':'bow');
      // Use the previous shot's residual drift after aim assist. A rested first shot is exact.
      const aim=kick?hand.drift:0;
      // Center the stronger arrows when a volley mixes both types.
      const firstIron=Math.floor((arrows-iron)/2);
      for(let i=0;i<pellets;i++){
        const a=aim+(i-(pellets-1)/2)*spread;
        const bonus=arrows?(i>=firstIron&&i<firstIron+iron?10:4):0;
        shoot(c,p,kick?'shot':weapon==='knife'?'knife':'bow',dx*cos(a)-dz*sin(a),dz*cos(a)+dx*sin(a),speed*velocity,reach,damage+bonus,slot,weapon)
      }
      if(weapon!=='knife')env.wearWeapon?.(weapon,weaponId);
      if(kick){
        hand.kick=min(1.5,hand.kick+kick);
        hand.drift=min(.21,hand.drift+kick*.16);
        env.recoil?.(-dx*kick,-dz*kick)
      }
    }
  }

  function pursue(c, e, target, solid, dt) {
    const stats = TYPES[e.kind], radius = stats.radius * .69;
    const to = waypoint(c, e, target, solid, radius), d = dist(to, e);
    let [vx, vz] = unit(to.x - e.x, to.z - e.z);
    if (d < .001) return;
    // Encourage flanking without treating other units as walls in tight doors.
    for (const other of c.enemies) {
      const gap = dist(e, other);
      if (e === other || gap > .78 || gap < .001) continue;
      const force = (.78 - gap) * 1.45 / gap;
      vx += (e.x - other.x) * force;
      vz += (e.z - other.z) * force;
    }
    const speed = min(d, stats.speed * dt) / max(1, hypot(vx, vz));
    move(e, vx * speed, vz * speed, solid, radius);
    if (e.moving) e.stride += dt * stats.speed * 6.5;
  }
  // The rays and locked floor marks are also used by the guest renderer.
  // No live actor references or client-side aiming during a charge.
  function volley(e, fire) {
    const mid = atan2(e.dz, e.dx), count = e.enraged ? 3 : 2;
    for (let i = -count; i <= count; i++) {
      const a = mid + i * .32;
      fire(cos(a), sin(a));
    }
  }
  function windUp(e, skill, total, props = {}) {
    e.charge = { skill, total, left:total, ...props };
  }
  function releaseEye(c, e, env, party) {
    const {skill, marks, radius} = e.charge;
    e.lastSkill = skill;
    e.attack = 1;
    e.charge = null;
    e.cooldown = e.enraged ? .82 : 1.13;
    if (skill === 'overload') {
      effect(c, 'iceBurst', e, .5, {radius:1.8});
      e.cooldown = .25;
    } else if (skill === 'barrage') {
      volley(e, (dx,dz) => shoot(c,e,'zap',dx,dz,e.enraged ? 6.8 : 5.8,TYPES.frostEye.sight,18));
      env.sound('zap');
    } else {
      for (const point of marks) {
        effect(c, 'iceBurst', point, .46, {radius});
        for (const a of party) {
          if (dist(a,point) <= radius && clear(point,a,env.solid,.035))
            strike(c,env,a,skill === 'nova' ? 28 : 22,true);
        }
      }
      env.sound('iceCrack');
    }
  }
  function guardArchive(c, e, env, party, dt) {
    const stats = TYPES.frostEye;
    if (!e.enraged && e.hp <= e.maxHp / 2) {
      // Interrupt the old tell. Overload is a safe window to punish the boss.
      e.enraged = true;
      windUp(e,'overload',1.2);
      env.sound('overload');
    }
    if (e.charge) {
      if ((e.charge.left -= dt) <= 0) releaseEye(c,e,env,party);
      return;
    }
    // Track living explorers. An escort can take damage but is never targeted.
    const targets = party.filter(a => a.hp > 0 && !env.allies?.includes(a) &&
      dist(e,a) <= stats.sight && clear(e,a,env.solid,.035));
    if (!targets.length) { e.alert = max(0,e.alert-dt); return; }
    const goal = targets.reduce((a,b) => dist(e,a) <= dist(e,b) ? a : b);
    const d = dist(e,goal);
    e.alert = 3;
    if (e.attack > 0) return;
    [e.dx,e.dz] = unit(goal.x-e.x,goal.z-e.z);
    if (e.cooldown > 0) {
      // Stay on the archive platform even if a player retreats down the shaft.
      const step = min(d-1.7,stats.speed*dt);
      const x = e.dx*step, z = e.dz*step;
      if (step > 0 && hypot(e.x+x-e.anchor.x,e.z+z-e.anchor.z) <= 3) {
        move(e,x,z,env.solid,stats.radius*.69);
        if (e.moving) e.stride += 6.5*step;
      }
      return;
    }
    const fast = e.enraged;
    if (e.lastSkill === 'barrage' || e.lastSkill === 'overload') {
      const marks = targets.map(({x,z}) => ({x,z}));
      if (fast) for (const side of [-1,1]) {
        const spot = {x:goal.x+e.dz*side*2.5, z:goal.z-e.dx*side*2.5};
        if (clear(e,spot,env.solid) && marks.every(p => dist(p,spot)>1.6)) marks.push(spot);
      }
      windUp(e,'hail',fast ? .87 : 1.04,{marks,radius:fast ? 1.35 : 1.15});
    } else if (d <= 2.45 && e.lastSkill !== 'nova') {
      windUp(e,'nova',fast ? .86 : 1.02,{marks:[{x:e.x,z:e.z}],radius:fast ? 2.8 : 2.55});
    } else {
      windUp(e,'barrage',fast ? .76 : .97);
    }
    env.sound('alarm');
  }
  function think(c, e, env, party, dt) {
    const stats = TYPES[e.kind], { solid } = env;
    e.moving = false;
    if(e.hitReact){
      e.hitReact.age=c.clock-e.hitReact.at;
      if(e.hitReact.age>=.22)e.hitReact=null
    }
    e.hurt = max(0, e.hurt - dt * 5);
    if(e.frozen>0){e.frozen=max(0,e.frozen-dt);if(e.recoil)e.recoil=null;return}
    if(e.recoil){
      dt=recoil(e,solid,dt);
      if(dt<=0)return
    }
    e.attack = max(0, e.attack - dt * 4);
    e.cooldown -= dt;
    if (e.kind === 'frostEye') return guardArchive(c,e,env,party,dt);
    if (e.charge) {
      const q = e.charge;
      q.left -= dt;
      if (q.left > 0) return;
      e.attack = 1;
      e.cooldown = stats.delay;
      e.charge = null;
      if (e.kind === 'drone') {
        shoot(c, e, 'zap', e.dx, e.dz, 5.1, 7, stats.damage);
        env.sound('zap');
      } else {
        const range = stats.reach + .34;
        effect(c, 'slash', e, .22, { dx: e.dx, dz: e.dz, range, hostile: true });
        for (const a of party) {
          if (dist(a, e) > range || (a.x - e.x) * e.dx + (a.z - e.z) * e.dz < -.05) continue;
          if (clear(e, a, solid, .035)) strike(c, env, a, stats.damage, true);
        }
      }
      return;
    }
    e.alert = max(0, e.alert - dt);
    let goal, best = Infinity;
    const detection=stats.sight*(env.visibility?.(e)??1);
    for (const a of party) {
      if (a.hp <= 0) continue;
      const d = dist(e, a), bias = env.allies?.includes(a) ? .72 : 0;
      if (d > detection || d + bias >= best || !clear(e, a, solid, .05)) continue;
      goal = a;
      best = d + bias;
    }
    if (goal) { e.alert = 3; e.pursuit = party.indexOf(goal); }
    if (!e.alert || e.attack > .18) return;
    if (goal && dist(e, goal) <= stats.reach) {
      [e.dx, e.dz] = unit(goal.x - e.x, goal.z - e.z);
      if (e.cooldown <= 0) {
        e.charge = { left: stats.tell, total: stats.tell, distance: dist(e, goal) };
        if (e.kind !== 'crawler') env.sound('alarm');
      }
    } else {
      const target = goal || party[e.pursuit] || party[0];
      if (target) pursue(c,e,target,solid,dt*(e.recoil?min(1,(e.recoil.age-e.recoil.hold)/.1):1));
    }
  }
  function step(c, dt, env) {
    const { player: p, allies=[], partner } = env;
    c.clock += dt;
    c.fx = c.fx.filter(fx => {
      // In co-op the clock keeps running behind both search panels.
      if (fx.type === 'dismantle' && (fx.key === env.searchKey || fx.key === partner?.searchKey)) return true;
      return (fx.age += dt) < fx.life;
    });
    const party = [p, partner?.player].filter(a => a && a.hp > 0);
    // Walk in single file through narrow doors and bridges.
    let leader=party[0];
    for (const f of allies) if (f.hp > 0 && leader) {
      follow(c, f, leader, env.solid, dt);
      party.push(f);
      leader=f;
    }
    attack(c, env, 0, dt,party);
    if (partner) attack(c, partner, 1, dt,party);
    if(c.summons.length)summons(c,env,dt);
    projectiles(c, env, dt, party);
    c.enemies = c.enemies.filter(e => e.hp > 0);
    for (const e of c.enemies) {
      if (e.kind !== 'frostEye' && !e.frozen && !e.alert && !e.charge && !e.hurt && !e.attack && !e.moving && e.cooldown<=0 &&
          !party.some(a=>abs(a.x-e.x)<7&&abs(a.z-e.z)<7)) continue;
      think(c, e, env, party, dt);
    }
  }

  const OUT = '#192638', GLOW = '#fff5b7';
  function drawEnemy(ctx, e, x, y, time, occlude,reduceFlash=false) {
    const body = Machines.draw(ctx,e,x,y,time,occlude,reduceFlash);
    if ((!e.charge && e.hp >= e.maxHp) || !body.height) return;
    const charge = e.charge ? 1 - e.charge.left / e.charge.total : 0;
    x=round(x); y=round(y)-body.height-5;
    if (e.hp < e.maxHp) {
      const w=e.kind==='frostEye'?46:e.kind==='guard'?31:24;
      const left=x-(w>>1),hp=max(1,round(w*e.hp/e.maxHp));
      ctx.fillStyle=OUT;ctx.fillRect(left-1,y-1,w+2,5);
      if(e.hitReact){
        const {age,before}=e.hitReact;
        const lag=min(1,max(0,(.22-age)/.15));
        const lost=max(1,round(w*(before-e.hp)/e.maxHp));
        ctx.fillStyle=age<.07?'#fff6d2':'#ffb75c';
        ctx.fillRect(left+hp,y,min(w-hp,round(lost*lag)),3)
      }
      ctx.fillStyle=e.frozen>0?'#74efff':'#ef6650';ctx.fillRect(left,y,hp,3);
      y-=5;
    }
    if (e.charge) {
      ctx.fillStyle=OUT; ctx.fillRect(x-2,y-7,5,8);
      ctx.fillStyle=charge>.7?'#fff7c4':'#ff9d41'; ctx.fillRect(x-1,y-6,3,3);
      ctx.fillRect(x,y-3,1,1); ctx.fillRect(x,y-1,1,1);
    }
  }

  // Tiny hand-set damage digits remain crisp on the native pixel canvas.
  const digits = ['75557','26227','71747','71717','55711','74717','74757','71122','75757','75717'];
  function fxBrush(ctx,reduceFlash){
    const dot = (x, y, color, size = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(round(x) - (size >> 1), round(y) - (size >> 1), size, size);
    };
    function line(a, b, color, size = 1) {
      const n = max(1, Math.ceil(max(abs(b[0]-a[0]), abs(b[1]-a[1]))));
      for (let i=0;i<=n;i++) dot(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n, color, size);
    }
    function flare(x,y,angle,length,ink){
      for(let i=0;i<4;i++){
        const a=angle+i*PI/2,r=length*(i%2?.55:1);
        for(let j=0;j<r;j++){
          const u=x+j*cos(a),v=y+j*sin(a);
          dot(u,v,ink,1+round((1-j/r)**3*5));
          if(j<r*.8)dot(u,v,reduceFlash?'#c9c5ae':'#ffffef',j<r*.33?3:1)
        }
      }
    }
    function burst(f,x,y,q,t){
      const flash=f.type==='flash',down=f.kind==='cleave';
      const sweep=f.kind==='sweep'||f.kind==='spin';
      const [u,v]=sweep?Iso.project(f.dz,-f.dx):Iso.project(f.dx||0,f.dz||0);
      const axis=down?PI/2:atan2(v,u);
      const ink=magic[f.kind]?.color||(f.hostile?'#ff503e':f.kind==='cleave'?'#6caaff':
        f.kind==='bow'||f.kind==='sweep'?'#2adacf':'#ff9d29');
      const power=f.power||1;
      const radius=flash?12:f.big?32:down?26:19+6*(power-1);
      const count=flash?6:f.big?18:10;
      if(f.power&&q<.32){
        const r=(f.big?11:8)*power*(.65+q*2);
        const rim=f.melee?'#166c9b':'#b75032';
        for(let i=0;i<8;i++){
          const a=axis+.25+i*PI/4;
          const dx=cos(a)*r,dy=sin(a)*r;
          const from=[x+dx*.62,y+dy*.62],to=[x+dx*1.52,y+dy*1.52];
          line(from,to,rim,3);
          line(from,to,ink,2)
        }
      }
      if(f.power&&q<.62){
        // Metal fragments follow the incoming stroke or projectile. Gunfire
        // leaves a brief entry streak instead of a second muzzle flash.
        const [du,dv]=Iso.project(f.dx,f.dz);
        const a=atan2(dv,du),reach=(f.big?35:24)*power;
        if(!f.melee&&q<.32){
          const d=reach*(1-q/.32);
          line([x-d*cos(a),y-d*sin(a)],[x,y],ink,3);
          line([x-d*cos(a),y-d*sin(a)],[x,y],reduceFlash?'#ccc3a8':'#fffdea')
        }
        for(let i=-2;i<=2;i++){
          const angle=a+i*.38+.11*sin(i*6.1+f.target);
          const r=reach*(.8+.18*cos(i*4.5)),end=1-(1-min(1,q/.62))**3;
          const start=max(0,end-(.41-q*.62)),sx=cos(angle)*r,sy=sin(angle)*r;
          line([x+sx*start,y+sy*start],[x+sx*end,y+sy*end],i%2?ink:'#fff5bd',q<.28?2:1)
        }
      }
      if(q<.72&&(down||sweep)){
        // A short, tapered glint on the impact surface keeps the contact
        // readable even when a tall enemy hides the actual blade.
        const angle=down?PI*.46:axis;
        const r=(down?27:21)*(1-q*.63),dx=cos(angle),dy=sin(angle);
        for(let j=-r;j<=r;j++){
          const px=x+j*dx,py=y+j*dy;
          const w=1+round((1-abs(j/r))*(1-q)*4);
          dot(px,py,ink,w);
          if(w>1)dot(px,py,reduceFlash?'#afccd3':'#fffdeb',w-1)
        }
      }
      for(let i=0;i<count;i++){
        const a=axis+(flash?(i-2.5)*.21:i*2.4);
        const reach=radius*(.52+.48*abs(cos(i*7.42)));
        const dx=cos(a)*reach,dy=sin(a)*reach*.75;
        const drift=flash?0:q*q*radius*.69;
        const px=x+dx*t,py=y+dy*t+drift;
        const tail=max(0,t-(1-q)*.32);
        const glow=i%3===0?'#fffbd1':i%2?ink:'#ffbc44';
        line([x+dx*tail,y+dy*tail+drift],[px,py],glow,i%3===0&&q<.55?2:1);
        if(q<.74)dot(px,py,reduceFlash?'#cfbea0':'#fffde5')
      }
      if(q<.42)flare(x,y,axis+.26,(flash?8:f.power?17*power:14)*(1-q*1.9),ink);
      if(!flash&&(down||f.big)){
        for(let i=0;i<42;i++){
          if((i+2)%7<2)continue;
          const a=TAU*i/42;
          dot(x+cos(a)*t*radius,y+10+sin(a)*t*radius*.5,i%3?ink:'#fffacb')
        }
      }
    }
    return {dot,line,flare,burst}
  }

  // The shaft and its short trail share the tip's depth, so the tail cannot
  // paint over the shooter's back as they step forward. A release flash stays
  // at the bow. Impact sparks and damage numbers remain above the target.
  const arrowFlash=f=>f.type==='flash'&&f.kind==='bow';
  function eachArrow(c,stamp){
    for(const s of c.shots)if(s.kind==='bow'||s.kind==='anchor')stamp(s);
    for(const f of c.fx)if(arrowFlash(f))stamp(f)
  }
  function trajectory(s,project){
    const pos=n=>project(s.x-s.dx*n,s.z-s.dz*n,.64);
    const [x,y]=pos(0),from=pos(min(s.travel,.58)),tail=pos(min(s.travel,1.35));
    const [dx,dy]=unit(x-from[0],y-from[1]);
    return {x,y,from,tail,dx,dy}
  }
  function drawArrow(ctx,s,project,reduceFlash=false){
    ctx.save();
    const {dot,line,burst}=fxBrush(ctx,reduceFlash);
    if(s.kind==='anchor'){
      const {x,y,tail,dx,dy}=trajectory(s,project);
      const scale=s.scale??1,a=s.travel*3.8,cs=cos(a)*scale,sn=sin(a)*scale;
      const point=(u,v)=>[x+cs*u-sn*v,y+sn*u+cs*v];
      const bar=(a,b,c,d,color,width)=>line(point(a,b),point(c,d),color,round(width*scale));
      line(tail,[x-dx*7,y-dy*7],'#fac5758a',3);
      for(const border of [true,false]){
        const metal=border?OUT:'#80a7c3',rim=border?OUT:'#effcff',edge=border?2:0;
        bar(0,-12,0,11,metal,4+edge);
        bar(-7,-5,7,-5,border?OUT:'#f1bc57',3+edge);
        for(const side of [-1,1]){
          bar(0,11,side*9,7,metal,4+edge);
          bar(side*9,7,side*10,2,rim,3+edge)
        }
        dot(...point(0,-12),metal,round((7+edge)*scale))
      }
      dot(...point(0,-12),OUT,round(3*scale));
      bar(-1,-2,-1,8,'#d5efff',1)
    }else if(arrowFlash(s)){
      const q=s.age/s.life;
      ctx.globalAlpha=min(1,(1-q)*3.4);
      burst(s,...project(s.x,s.z,s.y||.6),q,1-(1-q)**2)
    }else{
      const {x,y,from,tail,dx,dy}=trajectory(s,project);
      line(tail,from,'#54ffce88',3);line(from,[x,y],OUT,3);line(from,[x,y],'#e7bd68');
      for(const side of [-1,1]){
        line(from,[from[0]-dx*3-dy*side*2,from[1]-dy*3+dx*side*2],'#1abbaa',2);
        line([x-dx*4-dy*side*2,y-dy*4+dx*side*2],[x,y],'#a8ffef',2)
      }
      dot(x,y,GLOW,2)
    }
    ctx.restore()
  }

  function drawFX(ctx, c, project, time, illuminate = () => true, solid = () => false, visible = () => true, reduceFlash=false, sortedArrows=false) {
    ctx.save();
    const {dot,line,flare,burst}=fxBrush(ctx,reduceFlash);
    // Keep the outer danger boundary fixed. The inner ring counts down to
    // impact and the four brackets mark the exact, already locked centre.
    function warning(e,k) {
      const {skill,marks,radius} = e.charge;
      const hot = k>.75 ? '#fff399' : '#ff7344';
      ctx.globalAlpha = .78+.22*k;
      if (marks) {
        for (const p of marks) {
          if (!illuminate(p,undefined,undefined,true)) continue;
          const count = Math.ceil(radius*51);
          for (let i=0;i<count;i++) {
            const a = TAU*i/count, dx=cos(a), dz=sin(a);
            const at = r => ({x:p.x+dx*r,z:p.z+dz*r});
            const edge = at(radius);
            if (clear(p,edge,solid,.035) && visible(edge)) {
              const [x,y] = project(edge.x,edge.z,.06);
              dot(x,y,'#a6213a',4);
              dot(x,y,i%8<6 ? hot : '#fffbe1',2);
            }
            if (i%2) continue;
            const tick = at(radius*(1-k));
            if (clear(p,tick,solid) && visible(tick)) dot(...project(tick.x,tick.z,.05),'#ffcca1',2);
          }
          for(let i=0;i<4;i++){
            const a=PI*i/2, dx=cos(a), dz=sin(a);
            const mark=r=>project(p.x+dx*r,p.z+dz*r,.07);
            line(mark(.12),mark(.43),'#ad2738',3);
            line(mark(.12),mark(.43),hot);
          }
        }
      } else if (illuminate(e,undefined,undefined,true)) {
        if (skill==='barrage') volley(e,(dx,dz)=>{
          for(let i=1;i<=TYPES.frostEye.sight*6;i++){
            const x=e.x+dx*i/6,z=e.z+dz*i/6;
            if(solid(x,z)||!visible({x,z}))break;
            if(i<4||i%4===0)continue;
            const p=project(x,z,.18);
            dot(...p,'#ac233a',3); dot(...p,hot,2);
          }
        });
        else for(let i=0;i<32;i++){
          const a=TAU*i/32+time*2, r=2.1-k;
          const [x,y]=project(e.x+r*cos(a),e.z+r*sin(a),.3+k*1.6+.25*sin(a*3));
          dot(x,y,'#e6492b',4); dot(x,y,i%4 ? '#ffb132' : '#fffad3',2);
        }
      }
    }
    function iceBurst(f,q,t) {
      for (let i=0;i<80;i++) {
        const a=TAU*i/80, r=f.radius*t;
        const x=f.x+cos(a)*r,z=f.z+sin(a)*r;
        if (solid(x,z)||!visible({x,z})) continue;
        const foot=project(x,z,.08);
        dot(...foot,i%4 ? '#4bc5ff' : '#e8ffff',3);
        if (i%5) continue;
        const h=(.38+abs(sin(7*i)))*sin(PI*q);
        const tip=project(x+cos(a)*h*.27,z+sin(a)*h*.27,h+.08);
        for(let j=0;j<=12;j++){
          const w=round((1-j/12)*3),u=foot[0]+(tip[0]-foot[0])*j/12,v=foot[1]+(tip[1]-foot[1])*j/12;
          dot(u,v,'#2879c7',2*w+1);
          dot(u-w*.5,v,'#84eaff',w+1);
          dot(u-w,v,'#f7ffff',2);
        }
        dot(...project(x,z,h+.28+q*.35),'#c5ffff',2);
      }
    }
    for (const e of c.enemies) {
      if (!e.charge) continue;
      const k = 1-e.charge.left/e.charge.total;
      if (e.kind==='frostEye') { warning(e,k); continue; }
      if (!illuminate(e)) continue;
      ctx.globalAlpha = .45+k*.5;
      if (e.kind === 'drone') {
        for (let n=.48; n<=e.charge.distance+.3; n+=.26) {
          const p = project(e.x+e.dx*n,e.z+e.dz*n,.53);
          dot(p[0],p[1],k<.7?'#ea3d35':'#ff773d',2);
        }
      } else {
        const r = TYPES[e.kind].reach+.34;
        for (let i=-14; i<=14; i++) {
          const a = atan2(e.dz,e.dx)+PI*i/28;
          const [x,y] = project(e.x+r*cos(a),e.z+r*sin(a),.04);
          dot(x,y,'#c43938',2);
          dot(x,y,i%3===Math.floor(time*15)%3?'#fff7b2':'#ff8c57');
        }
      }
    }
    ctx.globalAlpha = 1;
    for(const a of c.summons){
      if(!illuminate(a))continue;
      const tower=a.kind==='sentinel',color=magic[a.kind].color;
      if(a.kind==='slime'){
        const hop=abs(sin(time*(a.moving?7:4))),[x,y]=project(a.x,a.z,.1+hop*(a.moving ? .38 : .12));
        const height=round(9+hop*3),width=round(8-hop);
        for(let i=0;i<height;i++){
          const r=round(width*Math.sqrt(1-((i-height*.25)/(height*.78))**2));
          line([x-r-1,y-i],[x+r+1,y-i],OUT);
          if(i&&i<height-1)line([x-r,y-i],[x+r,y-i],i<3?'#53b76c':color)
        }
        for(const side of [-1,1])line([x+side*3,y-4],[x+side*3,y-6],OUT,2);
        dot(x-3,y-height+2,'#f2ffd2',3);dot(x,y-3,'#328950',2);
        continue
      }
      const [x,y]=project(a.x,a.z,tower?1.35:1.2+.17*sin(time*6));
      if(tower){
        const foot=project(a.x,a.z,.12);
        line(foot,[x,y],OUT,9);line(foot,[x,y],color,3);
        for(let j=0;j<3;j++)dot(x,foot[1]-j*6,'#865734',11-j*2)
      }
      dot(x,y,OUT,11);dot(x,y,color,9);dot(x,y,'#fffdf5',5);
      flare(x,y,time*2,10,color);
      for(const side of [-1,1])dot(x+side*8,y+sin(time*8)*3,color,3)
    }
    for (const s of c.shots) {
      if(s.kind==='bow'||s.kind==='anchor'){
        if(!sortedArrows&&illuminate(s))drawArrow(ctx,s,project,reduceFlash);
        continue
      }
      if (!illuminate(s)) continue;
      const {x,y,from,tail,dx,dy}=trajectory(s,project);
      if(magic[s.kind]){
        const color=magic[s.kind].color;
        line(tail,from,color+'77',3);line(from,[x,y],color,4);
        dot(x,y,color,8);dot(x,y,'#fffdf3',4);flare(x,y,time*7,8,color)
      } else if (s.kind === 'zap' && s.owner) {
        line(tail,from,'#4ecdff99',3);
        line(from,[x,y],'#b41f39',7);
        line(from,[x,y],'#ff5342',5);
        line(from,[x,y],'#a9f7ff',3);
        dot(x,y,'#ffffff',3);
      } else if (s.kind === 'zap') {
        line(tail,from,'#fc622c66',3);line(from,[x,y],'#ed5241',2);
        dot(x,y,'#852535',6); dot(x,y,'#ff503d',5); dot(x,y,'#ffb440',3); dot(x,y,GLOW,2);
      } else if (s.kind === 'knife') {
        line(tail,from,'#badcfa77',3);line(from,[x,y],OUT,5);line(from,[x,y],'#d3edf7',3);
        line(from,[from[0]-dx*4,from[1]-dy*4],'#e05c42',3);
        dot(x,y,GLOW,2)
      } else {
        line(tail,[x,y],'#ff952753',5);line(tail,[x,y],'#ffcc5988');
        line(from,[x,y],'#ec9131',3);line(from,[x,y],GLOW);
        flare(x,y,atan2(dy,dx),4,'#ffb730')
      }
    }
    for (const f of c.fx) {
      if (f.type === 'dismantle') continue; // Drawn at ground depth with the drops.
      if (sortedArrows && arrowFlash(f)) continue;
      if (!illuminate(f)) continue;
      const q = f.age/f.life, t = 1-(1-q)**2;
      const [x,y] = project(f.x,f.z,f.y||.6);
      ctx.globalAlpha = min(1,(1-q)*3.4);
      if(f.type==='iceBurst'){
        iceBurst(f,q,t)
      }else if(f.type==='aura'){
        for(let j=0;j<32;j++){
          const a=j*TAU/32;
          dot(x+cos(a)*14,y+sin(a)*7+12-t*29,magic[f.kind].color,2)
        }
        flare(x,y,0,12*(1-q),magic[f.kind].color)
      }else if(f.type==='blast'){
        for(let j=0;j<56;j++){
          const a=j*TAU/56;
          const [u,v]=project(f.x+1.8*t*cos(a),f.z+1.8*t*sin(a),.15);
          dot(u,v,j%3?'#ff772c':'#fff493',3)
        }
      }else if(f.type==='arc'){
        const [u,v]=project(f.toX,f.toZ,.6);
        let prev=[x,y];
        for(let j=1;j<=6;j++){
          const next=[x+(u-x)*j/6,y+(v-y)*j/6+(j===6?0:sin(j*4+time*37)*5)];
          line(prev,next,'#984cf8',4);line(prev,next,'#edfdff',2);prev=next
        }
      }else if (f.type === 'number') {
        const str=String(f.damage),pop=!f.hostile&&q<.13;
        const size=f.hostile?1:pop&&f.big?3:2;
        const left=x-str.length*2*size+(f.lane||0)*(8+7*t);
        const top=y-t*(f.hostile?13:23)+q*q*4-(size-1)*4-(pop?2:0);
        const color=f.hostile?'#ff8365':f.big?'#ffbb48':pop?'#fffef7':GLOW;
        for(const outline of [true,false]){
          for(let i=0;i<str.length;i++){
            const mask=digits[str[i]];
            for(let j=0;j<5;j++)for(let k=0;k<3;k++)if(mask[j]&(4>>k)){
              dot(left+(i*4+k)*size,top+j*size,outline?OUT:color,outline?size+2:size)
            }
          }
        }
      } else if (f.type === 'spark' || f.type === 'flash') {
        burst(f,x,y,q,t);
      } else if (f.type === 'slash') {
        // Enemy blade telegraphs stay red and distinct from player strokes.
        const mid=atan2(f.dz,f.dx),edge='#f86444',count=45;
        for (let i=0;i<=count;i++) {
          const r=i/count;
          if (r>q*2.9 || r<q*1.6-.65) continue;
          const a=mid+PI*.91*(r-.5);
          const h=.55+.23*(.5-r);
          const n=f.range*(.85+.15*t);
          const [u,v]=project(f.x+n*cos(a),f.z+n*sin(a),h);
          dot(u,v,edge,3);
          dot(u,v,'#ffdc8c',2);
          if (i%3===0) {
            const [j,k]=project(f.x+n*.83*cos(a),f.z+n*.83*sin(a),h);
            dot(j,k,edge);
          }
        }
      }
    }
    ctx.restore();
  }
  window.Combat = { magic,create, spawn, step, drawEnemy, eachArrow, drawArrow, drawFX, stroke, attackPose, preview, resetHands, frostEye, eyeInView };
})();
