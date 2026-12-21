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
    guard:   { hp: 134,radius: .34, speed: 1.38, sight: 5.2,  reach: 1.28, tell: .62, delay: 1.5, damage: 19 }
  };
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
  // Navigation is host-only. Keep the combat snapshot plain JSON for co-op.
  const navigation = new WeakMap();
  const cuts = [
    {kind:'sweep', duration:.34, reach:0, power:1, sound:'slash'},
    {kind:'cleave',duration:.39, reach:.2, power:1.2, sound:'cleave'},
    {kind:'spin',  duration:.54, reach:.23, power:1.5, sound:'spin'}
  ];
  const punch={damage:12,reach:1.08,delay:.3,motion:{type:'thrust',width:.22,wind:.16}};
  const attackSpec=k=>k==='unarmed'?punch:World.armory[k];
  const swingSound=(combo,weapon)=>weapon==='unarmed'?'punch':cuts[combo].sound;
  const attackState = () => ({ cooldown: 0, combo: 0, lastSwing: -10, warned: false,
    down:false, buffered:null, swing:null,kick:0,drift:0 });
  function resetHands(c){c.hands=[attackState(),attackState()]}
  // Animation and collision share one clock. Sweep the interval between
  // physics ticks so a fast tip doesn't skip a target on a slow frame.
  function stroke(combo,attack,weapon){
    if(!attack)return null;
    const motion=weapon&&attackSpec(weapon)?.motion;
    const kind=motion?(motion.type==='arc'?abs(motion.turn)>5?'spin':'sweep':'cleave'):cuts[combo].kind;
    const t=1-attack,start=motion?.wind||.2,end=motion?start+(1-start)*.61:.76;
    const wind=min(1,t/start),cut=max(0,min(1,(t-start)/(end-start))),recover=max(0,(t-end)/(1-end));
    return {kind,wind,cut,recover,motion}
  }
  function preview(t){
    t%=1.8;
    for(let i=0;i<cuts.length;i++){
      const d=cuts[i].duration;
      if(t<d){
        const attack=1-t/d;
        return {attack,stroke:stroke(i,attack)}
      }
      t-=d
    }
    return {}
  }
  function unit(x, z) {
    const n = hypot(x, z);
    return n > .00001 ? [x / n, z / n] : [0, 1];
  }
  function create(map) {
    const c = { w: map.w, h: map.h, enemies: [], shots: [], fx: [], summons:[], clock: 0, serial: 0,
      weapon: 'unarmed', weapon2: 'unarmed', hands: [attackState(), attackState()] };
    for (const e of map.enemies || []) spawn(c, e.x, e.z, e.kind);
    return c;
  }
  function spawn(c, x, z, kind = 'crawler') {
    const hp = TYPES[kind].hp, id = ++c.serial;
    const e = { kind, x, z, hp, maxHp: hp, id, dx: 0, dz: 1, moving: false,
      hurt: 0, attack: 0, alert: 0, cooldown: .35, charge: null, stride: id * 3.7 };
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
  function strike(c, env, actor, damage, hostile, impact) {
    if (actor.hp <= 0 || actor.inv > 0) return;
    if(hostile&&actor.defense)damage=max(1,round(damage*(100-actor.defense)/100));
    if(hostile&&actor.shield>0){
      const absorbed=min(damage,actor.shield);
      actor.shield-=absorbed;damage-=absorbed;
      effect(c,'aura',actor,.32,{kind:'barrier'});
      if(!damage){actor.inv=.62;return}
    }
    actor.hp = max(0, actor.hp - damage);
    actor.hurt = 1;
    if (hostile) {
      actor.inv = .62;
      env.sound('hurt');
    } else {
      actor.alert = 5;
      env.sound(actor.hp === 0 ? 'break' : 'hit');
    }
    const dead = !actor.hp;
    effect(c, 'number', actor, .68, { damage, hostile, y: hostile || actor.kind === 'guard' ? 1.75 : 1.25 });
    effect(c, 'spark', actor, dead ? .44 : .26, { big: dead, hostile, ...impact });
    if (!hostile && dead) {
      const loot = actor.kind === 'guard' ? { core: 1, iron: 2, med: 1 }
        : actor.kind === 'drone' ? { iron: 1, ammo: 5 }
        : actor.id % 3 === 0 ? { stone: 2, med: 1 } : { iron: 1, stone: 1 };
      const {kind, dx, dz} = actor;
      env.drop(actor.x, actor.z, loot, {kind, dx, dz});
    }
  }
  function shoot(c, pos, kind, dx, dz, speed, range, damage, slot = 0) {
    c.shots.push({ kind, x: pos.x, z: pos.z, dx, dz, speed, range, damage, travel: 0, slot });
    effect(c, 'flash', { x: pos.x + dx * .78, z: pos.z + dz * .78 }, .12, { dx,dz,kind,hostile: kind === 'zap' });
  }
  function impact(c,env,s,victim){
    const hit=(e,n)=>strike(c,env,e,n,s.kind==='zap',{dx:s.dx,dz:s.dz,kind:s.kind});
    hit(victim,s.damage);
    if(s.kind==='frost'&&victim.hp>0)victim.frozen=1;
    if(s.kind==='fireball'){
      effect(c,'blast',victim,.32,{});
      for(const e of c.enemies){
        if(e!==victim&&e.hp>0&&dist(victim,e)<=1.8&&clear(victim,e,env.solid))hit(e,26)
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
        struck.push(next);hit(next,s.damage)
      }
    }
  }
  function projectiles(c, env, dt, party) {
    for (const s of c.shots) {
      const hostile = s.kind === 'zap', travel = min(s.range - s.travel, s.speed * dt);
      const count = Math.ceil(travel / .1);
      for (let i = 0; i < count; i++) {
        s.x += s.dx * travel / count;
        s.z += s.dz * travel / count;
        s.travel += travel / count;
        if (env.solid(s.x, s.z)) {
          s.done = true;
          effect(c, 'spark', s, .16, { hostile,dx:-s.dx,dz:-s.dz,kind:s.kind });
          break;
        }
        const victim = (hostile ? party : c.enemies).find(a => a.hp > 0 &&
          dist(s, a) <= (hostile ? .34 : TYPES[a.kind].radius + .07) && clear(s, a, env.solid));
        if (victim) {
          impact(c,s.slot===1&&env.partner?env.partner:env,s,victim);
          s.done = true;
          break;
        }
      }
    }
    c.shots = c.shots.filter(s => !s.done && s.travel < s.range - .00001);
  }
  // Keyboard attacks choose a visible enemy. Mouse aim snaps within a small
  // cone, favouring the cursor's actual target over enemies at the same angle.
  function facing(c, env, melee, reach) {
    const { player: p, aim, solid } = env;
    const manual = aim && dist(p, aim) > .15;
    let [dx, dz] = manual ? unit(aim.x - p.x, aim.z - p.z) : unit(p.dx, p.dz);
    let best = Infinity, target;
    for (const e of c.enemies) {
      const d = dist(p, e);
      if (d > (reach||(melee ? 2.35 : 8)) || e.hp <= 0 || (env.visible && !env.visible(e))) continue;
      const dot = ((e.x - p.x) * dx + (e.z - p.z) * dz) / max(d, .001);
      if (manual && dot < (melee ? .22 : .94) && dist(e, aim) > .76) continue;
      const score = manual ? (1 - dot) * 4 + dist(e, aim) : d;
      if (score < best && clear(p, e, solid)) { best = score; target = e; }
    }
    if (target) [dx, dz] = unit(target.x - p.x, target.z - p.z);
    return [dx, dz];
  }
  function advanceSwing(c,env,hand){
    const s=hand.swing,p=env.player,move=cuts[hand.combo];
    p.attack=max(0,hand.cooldown/s.duration);
    const pose=stroke(hand.combo,p.attack,s.weapon);
    if(!pose)hand.swing=null;
    if(pose&&pose.wind<1)return;
    const prev=s.cut,q=pose?pose.cut:1;
    if(q<=prev)return;
    s.cut=q;
    const m=attackSpec(s.weapon)?.motion,vertical=move.kind==='cleave',spin=move.kind==='spin';
    const contact=m?.type==='thrust' ? .68 : .62;
    if(vertical&&(prev>=contact||q<contact))return;
    const arc=m?.turn??(spin?TAU:2.8),mid=(m?.start??(spin?-.94:-1.4))+arc*(prev+q)*.5;
    for(const e of c.enemies){
      const d=dist(p,e),radius=TYPES[e.kind].radius;
      if(e.hp<=0||d>s.range+radius*.5||s.hit.includes(e.id))continue;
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
      s.hit.push(e.id);
      strike(c,env,e,s.damage,false,{kind:s.weapon==='unarmed'?'punch':move.kind,dx:s.dx,dz:s.dz})
    }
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
    }else shoot(c,p,k,dx,dz,spell.speed,8.5,spell.damage,slot);
    hand.exhausted=false;p.attack=1;p.mana-=spell.cost;hand.cooldown=spell.delay;
    env.sound(k==='lightning'?'zap':k==='mend'?'heal':'cast')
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
    const { player: p, bag, level = 0 } = env;
    const hand = c.hands[slot];
    hand.cooldown -= dt;
    p.hurt = max(0, (p.hurt || 0) - dt * 4.2);
    hand.kick*=Math.exp(-dt*12);
    hand.drift*=Math.exp(-dt*3.7);
    const selected=World.armory[env.weapon];
    // Keep the last shot's recoil visible until the gun is ready again.
    const previous=c[slot?'weapon2':'weapon'];
    const stock=k=>env.stock?env.stock(k):bag[k]||0;
    const empty = selected?.ammo && !stock(selected.ammo) && (hand.cooldown<=1e-8||previous!==env.weapon);
    const weapon = empty ? (bag.sword?'sword':'unarmed') : (env.weapon || 'unarmed');
    const spec=attackSpec(weapon);
    if(previous!==weapon){
      hand.swing=hand.buffered=null;hand.lastSwing=-10;hand.exhausted=false;p.attack=0
    }
    c[slot ? 'weapon2' : 'weapon'] = weapon;
    if (!env.attack||previous!==weapon||(!empty&&spec?.branch!=='弓弩')) hand.warned=false;
    if(p.hp<=0){
      if(hand.swing||hand.buffered||hand.down)c.hands[slot]=attackState();
      p.attack=0;
      return
    }
    const melee=weapon==='sword'||!!spec?.motion;
    // A deliberate second tap queues one follow-up. Simply releasing a
    // held attack never queues an extra strike.
    const press=env.tap||env.attack&&!hand.down;
    hand.down=!!env.attack;
    if(!melee){hand.buffered=hand.swing=null;hand.lastSwing=-10}
    if(hand.swing)advanceSwing(c,env,hand);
    else p.attack=max(0,(p.attack||0)-dt/(spec?.speed?min(.64,hand.cycle||spec.delay):.28));
    if(hand.cooldown>1e-8){
      if(melee&&press)hand.buffered={aim:env.aim||null};
      return
    }
    if (!env.attack && !hand.buffered) return;
    if (empty && !hand.warned) {
      hand.warned=true;
      env.notify(World.db[selected.ammo]+'耗尽，改用'+World.db[weapon],{[selected.ammo]:0,[weapon]:null})
    }
    // Check the entire volley before spending any personal or shared arrows.
    const arrows=spec?.branch==='弓弩'?spec.pellets:0;
    const iron=arrows?min(arrows,stock('ironArrow')):0;
    if(arrows&&stock('stoneArrow')<arrows-iron){
      const warning=arrows>1?World.db[weapon]+'需要 '+arrows+' 支箭':'没有箭矢，请携带石箭或铁箭';
      if(!hand.warned)env.notify(warning,{stoneArrow:0,ironArrow:0});
      hand.warned=true;
      return
    }
    if(arrows||spec?.ammo){
      for(let i=0;i<(arrows||1);i++){
        const item=spec.ammo||(i<iron?'ironArrow':'stoneArrow');
        if(env.spendAmmo){
          if(!env.spendAmmo(item))return
        }else bag[item]--
      }
      hand.warned=false
    }
    const [dx,dz]=facing(c,hand.buffered&&!env.attack?{...env,...hand.buffered}:env,melee,spec?.reach);
    hand.buffered=null;
    p.dx = dx;
    p.dz = dz;
    if(World.casters.includes(weapon))return cast(c,env,slot,hand,party,dx,dz,press);
    p.attack = 1;
    if (melee) {
      hand.combo = spec ? (spec.motion.type==='arc'?abs(spec.motion.turn)>5?2:0:1)
        : c.clock-hand.lastSwing<.85?(hand.combo+1)%3:0;
      hand.lastSwing = c.clock;
      const move=cuts[hand.combo];
      const range=spec?.reach??(1.66+move.reach);
      const damage=spec?.damage??round((24+level*6+(env.meleeBonus||0))*move.power);
      hand.cooldown=spec?.delay??move.duration;
      hand.swing={weapon,dx,dz,range,damage,duration:hand.cooldown,cut:0,hit:[]};
      env.sound(swingSound(hand.combo,weapon));
    } else if(spec?.speed){
      const {kick,damage,pellets,spread,speed,reach}=spec;
      hand.cycle=hand.cooldown=spec.delay;
      env.sound(kick?'shot':'bow');
      // Use the previous shot's residual drift after aim assist. A rested first shot is exact.
      const aim=kick?hand.drift:0;
      // Center the stronger arrows when a volley mixes both types.
      const firstIron=Math.floor((arrows-iron)/2);
      for(let i=0;i<pellets;i++){
        const a=aim+(i-(pellets-1)/2)*spread;
        const bonus=arrows?(i>=firstIron&&i<firstIron+iron?10:4):0;
        shoot(c,p,kick?'shot':weapon==='knife'?'knife':'bow',dx*cos(a)-dz*sin(a),dz*cos(a)+dx*sin(a),speed,reach,damage+bonus,slot)
      }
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
  function think(c, e, env, party, dt) {
    const stats = TYPES[e.kind], { solid } = env;
    e.moving = false;
    e.hurt = max(0, e.hurt - dt * 5);
    if(e.frozen>0){e.frozen=max(0,e.frozen-dt);return}
    e.attack = max(0, e.attack - dt * 4);
    e.cooldown -= dt;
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
    for (const a of party) {
      if (a.hp <= 0) continue;
      const d = dist(e, a), bias = a === env.friend ? .72 : 0;
      if (d > stats.sight || d + bias >= best || !clear(e, a, solid, .05)) continue;
      goal = a;
      best = d + bias;
    }
    if (goal) { e.alert = 3; e.pursuit = party.indexOf(goal); }
    if (!e.alert || e.attack > .18 || (e.kind !== 'guard' && e.hurt > .6)) return;
    if (goal && dist(e, goal) <= stats.reach) {
      [e.dx, e.dz] = unit(goal.x - e.x, goal.z - e.z);
      if (e.cooldown <= 0) {
        e.charge = { left: stats.tell, total: stats.tell, distance: dist(e, goal) };
        if (e.kind !== 'crawler') env.sound('alarm');
      }
    } else {
      const target = goal || party[e.pursuit] || party[0];
      if (target) pursue(c, e, target, solid, dt);
    }
  }
  function step(c, dt, env) {
    const { player: p, friend: f, partner } = env;
    c.clock += dt;
    c.fx = c.fx.filter(fx => {
      // In co-op the clock keeps running behind both search panels.
      if (fx.type === 'dismantle' && (fx.key === env.searchKey || fx.key === partner?.searchKey)) return true;
      return (fx.age += dt) < fx.life;
    });
    const party = [p, partner?.player].filter(a => a && a.hp > 0);
    if (f && f.hp > 0 && party.length) {
      follow(c, f, party[0], env.solid, dt);
      party.push(f);
    }
    attack(c, env, 0, dt,party);
    if (partner) attack(c, partner, 1, dt,party);
    if(c.summons.length)summons(c,env,dt);
    projectiles(c, env, dt, party);
    c.enemies = c.enemies.filter(e => e.hp > 0);
    for (const e of c.enemies) {
      if (!e.frozen && !e.alert && !e.charge && !e.hurt && !e.attack && !e.moving && e.cooldown<=0 &&
          !party.some(a=>abs(a.x-e.x)<7&&abs(a.z-e.z)<7)) continue;
      think(c, e, env, party, dt);
    }
  }

  const OUT = '#192638', GLOW = '#fff5b7';
  function drawEnemy(ctx, e, x, y, time, occlude) {
    const body = Machines.draw(ctx,e,x,y,time,occlude);
    if ((!e.charge && e.hp >= e.maxHp) || !body.height) return;
    const charge = e.charge ? 1 - e.charge.left / e.charge.total : 0;
    x=round(x); y=round(y)-body.height-5;
    if (e.hp < e.maxHp) {
      const w = e.kind === 'guard' ? 26 : 19;
      ctx.fillStyle=OUT; ctx.fillRect(x-(w>>1)-1,y-1,w+2,4);
      ctx.fillStyle=e.frozen>0?'#74efff':'#ef6650'; ctx.fillRect(x-(w>>1),y,max(1,round(w*e.hp/e.maxHp)),2);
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
  function drawFX(ctx, c, project, time, illuminate = () => true) {
    ctx.save();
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
          if(j<r*.8)dot(u,v,'#ffffef',j<r*.33?3:1)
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
      const radius=flash?12:f.big?30:down?24:19;
      const count=flash?6:f.big?18:10;
      if(q<.72&&(down||sweep)){
        // A short, tapered glint on the impact surface keeps the contact
        // readable even when a tall enemy hides the actual blade.
        const angle=down?PI*.46:axis;
        const r=(down?27:21)*(1-q*.63),dx=cos(angle),dy=sin(angle);
        for(let j=-r;j<=r;j++){
          const px=x+j*dx,py=y+j*dy;
          const w=1+round((1-abs(j/r))*(1-q)*4);
          dot(px,py,ink,w);
          if(w>1)dot(px,py,'#fffdeb',w-1)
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
        if(q<.74)dot(px,py,'#fffde5')
      }
      if(q<.42)flare(x,y,axis+.26,(flash?8:14)*(1-q*1.9),ink);
      if(!flash&&(down||f.big)){
        for(let i=0;i<42;i++){
          if((i+2)%7<2)continue;
          const a=TAU*i/42;
          dot(x+cos(a)*t*radius,y+10+sin(a)*t*radius*.5,i%3?ink:'#fffacb')
        }
      }
    }
    for (const e of c.enemies) {
      if (!e.charge || !illuminate(e)) continue;
      const k = 1-e.charge.left/e.charge.total;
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
      if (!illuminate(s)) continue;
      const pos = n => project(s.x-s.dx*n,s.z-s.dz*n,.64);
      const [x,y] = pos(0), from = pos(min(s.travel,.58));
      const [dx,dy]=unit(x-from[0],y-from[1]);
      const tail=pos(min(s.travel,1.35));
      if(magic[s.kind]){
        const color=magic[s.kind].color;
        line(tail,from,color+'77',3);line(from,[x,y],color,4);
        dot(x,y,color,8);dot(x,y,'#fffdf3',4);flare(x,y,time*7,8,color)
      } else if (s.kind === 'zap') {
        line(tail,from,'#fc622c66',3);line(from,[x,y],'#ed5241',2);
        dot(x,y,'#852535',6); dot(x,y,'#ff503d',5); dot(x,y,'#ffb440',3); dot(x,y,GLOW,2);
      } else if (s.kind === 'knife') {
        line(tail,from,'#badcfa77',3);line(from,[x,y],OUT,5);line(from,[x,y],'#d3edf7',3);
        line(from,[from[0]-dx*4,from[1]-dy*4],'#e05c42',3);
        dot(x,y,GLOW,2)
      } else if (s.kind === 'bow') {
        line(tail,from,'#54ffce88',3);line(from,[x,y],OUT,3);line(from,[x,y],'#e7bd68');
        for(const side of [-1,1]){
          line(from,[from[0]-dx*3-dy*side*2,from[1]-dy*3+dx*side*2],'#1abbaa',2);
          line([x-dx*4-dy*side*2,y-dy*4+dx*side*2],[x,y],'#a8ffef',2)
        }
        dot(x,y,GLOW,2);
      } else {
        line(tail,[x,y],'#ff952753',5);line(tail,[x,y],'#ffcc5988');
        line(from,[x,y],'#ec9131',3);line(from,[x,y],GLOW);
        flare(x,y,atan2(dy,dx),4,'#ffb730')
      }
    }
    for (const f of c.fx) {
      if (f.type === 'dismantle') continue; // Drawn at ground depth with the drops.
      if (!illuminate(f)) continue;
      const q = f.age/f.life, t = 1-(1-q)**2;
      const [x,y] = project(f.x,f.z,f.y||.6);
      ctx.globalAlpha = min(1,(1-q)*3.4);
      if(f.type==='aura'){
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
        const str = String(f.damage), left = x-str.length*2, top = y-t*13+q*q*3;
        for (const outline of [true,false]) {
          for (let i=0;i<str.length;i++) {
            const mask = digits[str[i]];
            for (let j=0;j<5;j++) for (let k=0;k<3;k++) if (mask[j] & (4>>k)) {
              dot(left+i*4+k,top+j,outline?OUT:(f.hostile?'#ff8365':GLOW),outline?3:1);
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
  window.Combat = { magic,create, spawn, step, drawEnemy, drawFX, stroke, preview, resetHands, swingSound };
})();
