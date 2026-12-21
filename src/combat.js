// 潮汐小岛 · 遗迹守卫。所有碰撞、寻路和弹道均在地图的 x/z 平面计算。
(function () {
  'use strict';
  const { hypot, abs, round, sin, cos, atan2, min, max, PI } = Math;
  const TAU = PI * 2;
  const TYPES = {
    crawler: { hp: 44, radius: .27, speed: 1.94, sight: 4.55, reach: 1.02, tell: .36, delay: 1.1, damage: 9 },
    drone:   { hp: 48, radius: .28, speed: 1.55, sight: 6.25, reach: 5.45, tell: .7,  delay: 1.6, damage: 10 },
    guard:   { hp: 134,radius: .34, speed: 1.38, sight: 5.2,  reach: 1.28, tell: .62, delay: 1.5, damage: 19 }
  };
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
  // Navigation is host-only. Keep the combat snapshot plain JSON for co-op.
  const navigation = new WeakMap();
  const attackState = () => ({ cooldown: 0, combo: 0, lastSwing: -10, warned: false });
  function unit(x, z) {
    const n = hypot(x, z);
    return n > .00001 ? [x / n, z / n] : [0, 1];
  }
  function create(map) {
    const c = { w: map.w, h: map.h, enemies: [], shots: [], fx: [], clock: 0, serial: 0,
      weapon: 'sword', weapon2: 'sword', hands: [attackState(), attackState()] };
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
  function field(c, goal, solid) {
    const w = c.w, h = c.h, start = round(goal.z) * w + round(goal.x);
    if (!navigation.has(c)) navigation.set(c, new WeakMap());
    const fields = navigation.get(c);
    const cached = fields.get(goal);
    if (cached && cached.start === start && cached.until > c.clock) return cached.next;
    const next = new Int32Array(w * h).fill(-1), queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    next[start] = start;
    queue[tail++] = start;
    while (head < tail) {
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
    fields.set(goal, { next, start, until: c.clock + .45 });
    return next;
  }
  function waypoint(c, a, b, solid, radius) {
    if (clear(a, b, solid, radius)) return b;
    const next = field(c, b, solid);
    let i = round(a.x) + round(a.z) * c.w, to = { x: round(a.x), z: round(a.z) };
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
  function strike(c, env, actor, damage, hostile) {
    if (actor.hp <= 0 || actor.inv > 0) return;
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
    effect(c, 'spark', actor, dead ? .44 : .22, { big: dead, hostile });
    if (!hostile && dead) {
      const loot = actor.kind === 'guard' ? { core: 1, iron: 2, med: 1 }
        : actor.kind === 'drone' ? { iron: 1, ammo: 5 }
        : actor.id % 3 === 0 ? { stone: 2, med: 1 } : { iron: 1, stone: 1 };
      env.drop(actor.x, actor.z, loot);
    }
  }
  function shoot(c, pos, kind, dx, dz, speed, range, damage, slot = 0) {
    c.shots.push({ kind, x: pos.x, z: pos.z, dx, dz, speed, range, damage, travel: 0, slot });
    effect(c, 'flash', { x: pos.x + dx * .48, z: pos.z + dz * .48 }, .11, { hostile: kind === 'zap' });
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
          effect(c, 'spark', s, .14, { hostile });
          break;
        }
        const victim = (hostile ? party : c.enemies).find(a => a.hp > 0 &&
          dist(s, a) <= (hostile ? .34 : TYPES[a.kind].radius + .07) && clear(s, a, env.solid));
        if (victim) {
          strike(c, s.slot === 1 && env.partner ? env.partner : env, victim, s.damage, hostile);
          s.done = true;
          break;
        }
      }
    }
    c.shots = c.shots.filter(s => !s.done && s.travel < s.range - .00001);
  }
  // Keyboard attacks choose a visible enemy. Mouse aim snaps within a small
  // cone, favouring the cursor's actual target over enemies at the same angle.
  function facing(c, env, melee) {
    const { player: p, aim, solid } = env;
    const manual = aim && dist(p, aim) > .15;
    let [dx, dz] = manual ? unit(aim.x - p.x, aim.z - p.z) : unit(p.dx, p.dz);
    let best = Infinity, target;
    for (const e of c.enemies) {
      const d = dist(p, e);
      if (d > (melee ? 2.35 : 8) || e.hp <= 0) continue;
      const dot = ((e.x - p.x) * dx + (e.z - p.z) * dz) / max(d, .001);
      if (manual && dot < (melee ? .22 : .94) && dist(e, aim) > .76) continue;
      const score = manual ? (1 - dot) * 4 + dist(e, aim) : d;
      if (score < best && clear(p, e, solid)) { best = score; target = e; }
    }
    if (target) [dx, dz] = unit(target.x - p.x, target.z - p.z);
    return [dx, dz];
  }
  function attack(c, env, slot, dt) {
    const { player: p, job, bag, level = 0 } = env;
    const hand = c.hands[slot];
    hand.cooldown -= dt;
    p.hurt = max(0, (p.hurt || 0) - dt * 4.2);
    p.attack = max(0, (p.attack || 0) - dt * 3.6);
    const empty = env.weapon === 'gun' && !(bag.ammo > 0);
    const weapon = empty ? 'sword' : (env.weapon || 'sword');
    c[slot ? 'weapon2' : 'weapon'] = weapon;
    if (!empty) hand.warned = false;
    if (!env.attack || hand.cooldown > 0 || p.hp <= 0) return;
    if (empty && !hand.warned) { hand.warned = true; env.notify('弹药耗尽，改用短剑'); }
    const melee = weapon === 'sword', [dx, dz] = facing(c, env, melee);
    p.dx = dx;
    p.dz = dz;
    p.attack = 1;
    if (melee) {
      hand.combo = c.clock - hand.lastSwing < .85 ? (hand.combo + 1) % 3 : 0;
      hand.lastSwing = c.clock;
      const heavy = hand.combo === 2;
      const range = (job === 'warden' ? 1.97 : 1.66) + (heavy ? .23 : 0);
      const damage = round((24 + level * 6) * (job === 'warden' ? 1.38 : 1) * (heavy ? 1.5 : 1));
      hand.cooldown = heavy ? .52 : .36;
      env.sound('slash');
      effect(c, 'slash', p, .22, { dx, dz, range, heavy, reverse: hand.combo === 1 });
      for (const e of c.enemies) {
        const d = dist(p, e);
        if (d > range + TYPES[e.kind].radius * .5) continue;
        if (!heavy && d > .62 && ((e.x - p.x) * dx + (e.z - p.z) * dz) < d * .14) continue;
        if (clear(p, e, env.solid, .035)) strike(c, env, e, damage, false);
      }
    } else if (weapon === 'gun') {
      bag.ammo--;
      hand.cooldown = job === 'gunner' ? .18 : .26;
      env.sound('shot');
      shoot(c, p, 'shot', dx, dz, 16, 8.6, job === 'gunner' ? 33 : 25, slot);
    } else {
      hand.cooldown = job === 'ranger' ? .39 : .57;
      env.sound('bow');
      shoot(c, p, 'bow', dx, dz, 10.5, 8.2, job === 'ranger' ? 38 : 27, slot);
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
    c.fx = c.fx.filter(fx => (fx.age += dt) < fx.life);
    const party = [p, partner?.player].filter(a => a && a.hp > 0);
    if (f && f.hp > 0 && party.length) {
      follow(c, f, party[0], env.solid, dt);
      party.push(f);
    }
    attack(c, env, 0, dt);
    if (partner) attack(c, partner, 1, dt);
    projectiles(c, env, dt, party);
    c.enemies = c.enemies.filter(e => e.hp > 0);
    for (const e of c.enemies) think(c, e, env, party, dt);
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
      ctx.fillStyle='#ef6650'; ctx.fillRect(x-(w>>1),y,max(1,round(w*e.hp/e.maxHp)),2);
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
  function drawFX(ctx, c, project, time) {
    ctx.save();
    const dot = (x, y, color, size = 1) => {
      ctx.fillStyle = color;
      ctx.fillRect(round(x) - (size >> 1), round(y) - (size >> 1), size, size);
    };
    function line(a, b, color, size = 1) {
      const n = max(1, Math.ceil(max(abs(b[0]-a[0]), abs(b[1]-a[1]))));
      for (let i=0;i<=n;i++) dot(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n, color, size);
    }
    for (const e of c.enemies) {
      if (!e.charge) continue;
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
    for (const s of c.shots) {
      const pos = n => project(s.x-s.dx*n,s.z-s.dz*n,.64);
      const [x,y] = pos(0), from = pos(min(s.travel,.47));
      if (s.kind === 'zap') {
        line(from,[x,y],'#ed5241',2);
        dot(x,y,'#852535',6); dot(x,y,'#ff503d',5); dot(x,y,'#ffb440',3); dot(x,y,GLOW,2);
      } else if (s.kind === 'bow') {
        line(from,[x,y],OUT,3); line(from,[x,y],'#e7bd68');
        dot(...from,'#3ee8d1',3); dot(x,y,'#b2ffed',3); dot(x,y,GLOW);
      } else {
        line(from,[x,y],'#ec9131',3); line(from,[x,y],GLOW);
        dot(x,y,'#fffce0',3);
      }
    }
    for (const f of c.fx) {
      const q = f.age/f.life, t = 1-(1-q)**2;
      const [x,y] = project(f.x,f.z,f.y||.6);
      ctx.globalAlpha = min(1,(1-q)*3.4);
      if (f.type === 'number') {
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
        const radius = f.type === 'flash' ? 7 : f.big ? 24 : 11;
        const num = f.big ? 15 : 7;
        for (let i=0;i<num;i++) {
          const a=TAU*i/num+.3, n=t*radius*(i%2?.66:1);
          const u=x+cos(a)*n, v=y+sin(a)*n*.78+(f.big?q*q*7:0);
          const color=i%3===0?'#fffbd1':f.hostile?'#fc5a3b':i%2?'#ff9929':'#ffda64';
          line([u,v],[u-cos(a)*3*(1-q),v-sin(a)*3*(1-q)],color,f.big?2:1);
        }
        if (q<.43) { dot(x,y,'#ffac32',7); dot(x,y,'#fffed4',5); }
      } else if (f.type === 'slash') {
        const sweep=f.heavy?TAU:PI*.91, mid=atan2(f.dz,f.dx), sign=f.reverse?-1:1;
        const edge = f.hostile ? '#f86444' : f.heavy ? '#ffb134' : '#50dede';
        const count = f.heavy?92:45;
        for (let i=0;i<=count;i++) {
          const r=i/count;
          if (r>q*2.9 || r<q*1.6-.65) continue;
          const a=mid+sign*sweep*(r-.5);
          const h=.55+.23*(.5-r);
          const n=f.range*(.85+.15*t);
          const [u,v]=project(f.x+n*cos(a),f.z+n*sin(a),h);
          dot(u,v,edge,3);
          dot(u,v,f.hostile?'#ffdc8c':'#fffde2',2);
          if (i%3===0) {
            const [j,k]=project(f.x+n*.83*cos(a),f.z+n*.83*sin(a),h);
            dot(j,k,edge);
          }
        }
      }
    }
    ctx.restore();
  }
  window.Combat = { create, spawn, step, drawEnemy, drawFX };
})();
