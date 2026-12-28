'use strict';
// Run with node tests/machines.cjs. Capture the actual image submitted to the
// screen, independently of the health bar and charge indicator.
const assert = require('node:assert/strict');
global.window = global;
global.document={createElement:require('./canvas-fixture.cjs').captureCanvas};
require('../src/raster.js');
require('../src/skins.js');
require('../src/machines.js');
require('../src/damage.js');
require('../src/combat.js');

function inspect(pixels, depth, size, ox, oy, unit, tilt, flat) {
  assert.equal(pixels.length, size * size);
  assert.equal(depth.length, pixels.length);
  assert(ox > 0 && ox < size && oy > 0 && oy < size);
  assert(Number.isFinite(unit) && unit > 0);
  assert(Math.abs(Math.hypot(tilt, flat) - 1) < 1e-5);
  let count = 0, near = -Infinity, far = Infinity;
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;
    const x = i % size, y = Math.floor(i / size);
    assert(x > 0 && x < size - 1 && y > 0 && y < size - 1, 'clipped sprite');
    const d = depth[i];
    // A one-pixel ink outline may take its depth from a neighbouring face.
    if (d < -999) {
      assert(Math.max(depth[i-1], depth[i+1], depth[i-size], depth[i+size]) > -999,
        'outline without a surface');
      continue;
    }
    assert(Number.isFinite(d) && Math.abs(d * unit) < size * 2, 'invalid surface depth');
    near = Math.max(near, d);
    far = Math.min(far, d);
    count++;
  }
  assert(count > 40 && (near - far) * unit > 2, 'missing or flat model');
}

function frame(enemy, mask = 'inspect', corpse = false, progress = 0) {
  const original = structuredClone(enemy);
  let rgba, calls = 0, bars = 0;
  const ctx = {
    drawImage(canvas, x, y) {
      assert(Number.isFinite(x) && Number.isFinite(y));
      assert.equal(canvas.rgba.length, canvas.width * canvas.height * 4);
      rgba = canvas.rgba;
    },
    fillRect(x,y,w,h) {
      assert([x,y,w,h].every(Number.isFinite));
      bars++;
    },
    save() {}, restore() {}
  };
  function occlude(...args) {
    calls++;
    inspect(...args);
    if (mask === 'hide') args[0].fill(0);
  }
  const clip = mask === 'none' ? undefined : occlude;
  if (typeof progress === 'object') Machines.drawFall(ctx,enemy,progress,112,96,clip);
  else if (corpse) Machines.drawCorpse(ctx, enemy, 112, 96, clip, progress);
  else Combat.drawEnemy(ctx, enemy, 112, 96, .37, clip);
  assert.deepEqual(enemy, original, 'render mutated the combat snapshot');
  assert.equal(calls, mask === 'none' ? 0 : 1);
  assert(rgba, 'no model image submitted');
  if (enemy.hp < enemy.maxHp || enemy.charge) assert(bars > 0, 'missing overhead indicator');
  return rgba;
}

// Measure the rendered silhouette rather than the actor's collision position.
function silhouette(rgba) {
  const width = Math.sqrt(rgba.length / 4);
  let x = 0, count = 0, white = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i+3]) continue;
    x += i/4 % width;
    count++;
    if (rgba[i] === 255 && rgba[i+1] === 255 && rgba[i+2] === 255) white++;
  }
  return {x:x/count, white:white/count,count};
}

// Compare the painted silhouettes at the same heading and camera scale.
// Test the charging and fallen poses against the buffer edges as well.
for(let i=0;i<12;i++){
  const angle=i*Math.PI/6;
  const areas=['wolf','alpha','bear'].map(kind=>{
    const e=Combat.spawn(Combat.create({w:8,h:8}),3,4,kind);
    Object.assign(e,{dx:Math.sin(angle),dz:Math.cos(angle)});
    const idle=silhouette(frame(e)).count;
    frame({...e,moving:true,stride:1.19,attack:.72});
    frame({...e,charge:{left:.02,total:.8,skill:kind==='bear'?'maul':'dash'}});
    frame(e,'inspect',true);
    return idle
  });
  assert(areas[1]>1.3*areas[0]&&areas[2]>2*areas[1]&&areas[2]>3*areas[0],String(areas))
}

// Each local species has a distinct, fully posed rig. Exercise the widest
// antlers, cutting heads, wings and claws at every camera heading.
{
  const silhouettes=[];
  for(const kind of ['stag','sawbot','thornboar','reaper','tern','reefcrab']){
    const e=Combat.spawn(Combat.create({w:8,h:8,stage:2}),3,4,kind);
    const idle=frame(e),skill=Combat.types[kind].skill;
    assert(!silhouettes.some(s=>s.equals(idle)),kind+' duplicate rig');
    silhouettes.push(idle);
    assert(!idle.equals(frame({...e,charge:{skill,total:.8,left:.03}})),kind+' missing tell');
    assert(!frame(e,'hide').some(Boolean));
    for(let i=0;i<12;i++){
      Iso.rotate(1/3);
      frame({...e,charge:{skill,total:.8,left:.03}});
      frame({...e,moving:true,stride:1.2,attack:.58});
      frame(e,'inspect',true,{age:.2,contact:.36,at:.5,target:e.id,pose:{}});
      frame(e,'inspect',true)
    }
  }
}

// The two wings of a head-on owl must rise together. A half-turn of one
// wing instead of a reflection would make its tip move in the opposite direction.
{
  const owl=Combat.spawn(Combat.create({w:8,h:8}),3,4,'owl');
  Object.assign(owl,{dx:10/Math.hypot(10,22),dz:22/Math.hypot(10,22)});
  const poses=[];
  for(let id=1;id<=10;id++){
    const rgba=frame({...owl,id}),width=Math.sqrt(rgba.length/4);
    const tips=[[],[]];
    for(let i=0;i<rgba.length;i+=4){
      const x=i/4%width-width/2+.5;
      if(rgba[i+3]&&Math.abs(x)>15)tips[+(x>0)].push(Math.floor(i/4/width))
    }
    const [left,right]=tips.map(ys=>ys.reduce((a,b)=>a+b,0)/ys.length);
    assert(Math.abs(left-right)<.65,'asymmetric owl wing stroke');
    poses.push(left)
  }
  assert(Math.max(...poses)-Math.min(...poses)>8,'owl wings did not flap');
  const dive={...owl,attack:.16,rush:{left:2.4}};
  assert(!frame(owl).equals(frame(dive)));
  assert(!frame(dive,'hide').some(Boolean));
  for(let i=0;i<16;i++){
    Iso.rotate(.25);
    frame(dive);
    frame({...owl,charge:{left:.04,total:.6,skill:'dash'}});
    frame(owl,'inspect',true);
    frame(owl,'inspect',true,{age:.19,contact:.36,at:.5,target:owl.id,pose:{}})
  }
}

const models = [], motion = {};
for (const kind of ['crawler', 'drone', 'guard', 'frostEye']) {
  const enemy = Combat.spawn(Combat.create({ w: 8, h: 8 }), 3, 4, kind);
  enemy.stride = 1.3;
  const idle = frame(enemy);
  assert(idle.some(Boolean));
  assert(idle.equals(frame(enemy, 'none')), kind + ' optional occlusion');
  assert(!frame(enemy, 'hide').some(Boolean), kind + ' ignored occlusion');
  assert(idle.equals(frame(enemy)), kind + ' retained a stale mask');
  assert(!models.some(other => idle.equals(other)), kind + ' duplicated another model');
  models.push(idle);
  frame({ ...enemy, hp: enemy.hp / 2 });

  const struck = (dx, age = 0, power = 1.3) =>
    ({...enemy, hitReact:{dx, dz:0, age, power}});
  const recoil = (age, power) => silhouette(frame(struck(1, age, power))).x -
    silhouette(frame(struck(-1, age, power))).x;
  assert(silhouette(frame(struck(1))).white > .5, kind + ' missing impact flash');
  motion[kind] = recoil(0);
  assert(motion[kind] > recoil(0, .7), kind + ' missing directional recoil');
  assert(recoil(.125) < 0, kind + ' missing rebound');
  assert(idle.equals(frame(struck(1, .22))), kind + ' did not settle');
  assert(!frame(struck(1), 'hide').some(Boolean), kind + ' recoil ignored occlusion');
  Iso.rotate(2);
  assert(recoil(0) < 0, kind + ' recoil did not track the camera');
  Iso.rotate(2);

  const corpse = {kind, dx:enemy.dx, dz:enemy.dz};
  const body = frame(corpse, 'inspect', true);
  const contact={crawler:.34,drone:.48,guard:.51,frostEye:.8}[kind];
  const fallAt=(age,mask='inspect')=>frame(corpse,mask,true,{
    age,contact,at:.37,target:enemy.id,hit:{power:1.27,dx:.6,dz:.8},
    pose:{moving:true,stride:1.32,enraged:kind==='frostEye',charge:{skill:'barrage',total:.9,left:.28}}
  });
  const colored=img=>{
    let n=0;
    for(let i=0;i<img.length;i+=4)if(Math.max(img[i],img[i+1],img[i+2])-Math.min(img[i],img[i+1],img[i+2])>36)n++;
    return n
  };
  for(let n=0;n<4;n++){
    const rise=fallAt(.12),tilt=fallAt(contact*.6),land=fallAt(contact),bounce=fallAt(contact+.08);
    assert(!rise.equals(tilt)&&!tilt.equals(land)&&!bounce.equals(land),kind+' needs distinct fall and bounce poses');
    assert(colored(land)>30&&colored(tilt)>30,kind+' should stay colored through impact');
    assert.equal(colored(fallAt(contact+.33)),0,kind+' should gradually cool to grey');
    assert(!fallAt(contact*.6,'hide').some(Boolean),kind+' falling through cover');
    assert(tilt.equals(fallAt(contact*.6)),kind+' fall must match between clients');
    Iso.rotate(1)
  }
  const pieces = frame(corpse, 'inspect', true, .4);
  assert(pieces.equals(frame(corpse, 'inspect', true, .4)), kind + ' unstable debris');
  assert(!pieces.equals(frame(corpse, 'inspect', true, .6)), kind + ' static debris');
  assert(!frame(corpse, 'hide', true, .4).some(Boolean), kind + ' visible through wall');
  assert(!frame(corpse, 'none', true, 1).some(Boolean), kind + ' debris left behind');
  assert(!frame(corpse, 'hide', true).some(Boolean), kind + ' corpse ignored occlusion');
  for (let i = 0; i < body.length; i += 4) {
    const [r,g,b] = body.subarray(i,i+3);
    // The shared ink outline and shadows have a slight tint.
    assert(Math.max(r,g,b)-Math.min(r,g,b) <= 20, kind + ' corpse retained colour');
  }

  // Freeze the simulation clock. Only the camera changes over one revolution.
  let previous = idle;
  for (let i = 1; i <= 32; i++) {
    Iso.rotate(.125);
    const next = frame(enemy);
    const remains = frame(corpse, 'inspect', true);
    frame(corpse, 'inspect', true, .5);
    assert.equal(body.equals(remains), i === 32, kind + ' corpse camera rotation');
    assert(!previous.equals(next), kind + ' unchanged at angle ' + Iso.turn);
    previous = next;
  }
  assert.equal(Iso.turn, 0);
  assert(previous.equals(idle), kind + ' did not close a full turn');

  if (kind === 'frostEye') {
    const hot = frame({ ...enemy, enraged:true });
    assert(!hot.equals(idle), 'overload did not change the machine');
    const skills = ['nova', 'barrage', 'hail', 'overload'];
    for (let i = 0; i < 16; i++) {
      const winds = [];
      for (const skill of skills) {
        const charged = frame({ ...enemy, charge:{skill, total:1, left:.02} });
        assert(!winds.some(p => p.equals(charged)), skill + ' lacks a distinct wind-up');
        winds.push(charged);
        frame({ ...enemy, lastSkill:skill, attack:1, enraged:true });
      }
      Iso.rotate(.25);
    }
  }

  const poses = {
    side: { dx: 1, dz: 0 }, back: { dx: 0, dz: -1 },
    moving: { moving: true },
    charging: { charge: { total: .6, left: .12, distance: 1 } },
    attacking: { attack: .55 }, hurt: { hurt: .87 }
  };
  for (const [name, changes] of Object.entries(poses)) {
    const posed = { ...enemy, ...changes };
    let different = false;
    for (const angle of [0, .43, 1.37, 2.61]) {
      Iso.rotate(angle);
      if (!frame(enemy).equals(frame(posed))) different = true;
      Iso.rotate(-angle);
    }
    assert(different, kind + ' missing pose: ' + name);
  }
}
assert(motion.drone > motion.crawler && motion.crawler > motion.guard && motion.guard > motion.frostEye);
console.log('Predator silhouettes, machine poses, camera rotation, depth and occlusion passed.');
