'use strict';
// Run with node tests/machines.cjs. Capture the actual image submitted to the
// screen, independently of the health bar and charge indicator.
const assert = require('node:assert/strict');
global.window = global;
global.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    const canvas = {};
    const output = {
      createImageData(width, height) {
        return { width, height, data: new Uint8ClampedArray(width * height * 4) };
      },
      putImageData(image) { canvas.rgba = Buffer.from(image.data); }
    };
    canvas.getContext = () => output;
    return canvas;
  }
};
require('../src/raster.js');
require('../src/skins.js');
require('../src/machines.js');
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
  if (corpse) Machines.drawCorpse(ctx, enemy, 112, 96, clip, progress);
  else Combat.drawEnemy(ctx, enemy, 112, 96, .37, clip);
  assert.deepEqual(enemy, original, 'render mutated the combat snapshot');
  assert.equal(calls, mask === 'none' ? 0 : 1);
  assert(rgba, 'no model image submitted');
  if (enemy.hp < enemy.maxHp || enemy.charge) assert(bars > 0, 'missing overhead indicator');
  return rgba;
}

const models = [];
for (const kind of ['crawler', 'drone', 'guard']) {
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

  const corpse = {kind, dx:enemy.dx, dz:enemy.dz};
  const body = frame(corpse, 'inspect', true);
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
console.log('Three enemy models, camera rotation, poses, depth and occlusion passed.');
