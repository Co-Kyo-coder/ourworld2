'use strict';
// Run with node tests/maps.cjs. Includes every map, even before rebuilding the game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = path.join(__dirname, '../maps');
const code = fs.readFileSync(path.join(__dirname, '../src/maps.js'), 'utf8');
const raw = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
  .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
function validate(data) {
  const window = {MAP_DATA: data};
  vm.runInNewContext(code, {window}, {filename: 'src/maps.js'});
  return window.Maps;
}

const maps = validate(raw);
const simulation = {Iso: {}};
simulation.window = simulation;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/world.js'), 'utf8'), simulation);
const obstacles = ['pine', 'apple', 'bush', 'ore', 'rock'];
// Four-way paths are conservative for actual traversal. When probing for lock
// bypasses, allow diagonals across corners and interaction from tile edges.
function flood(map, locked, diagonals = false) {
  const blocked = new Set(map.objects.filter(o =>
    obstacles.includes(o.kind) || (locked && o.kind === 'door')).map(o => String([o.x, o.z])));
  const queue = [map.spawn];
  const seen = new Set([String(map.spawn)]);
  for (const [x, z] of queue) {
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (dx && dz && !diagonals) continue;
      const next = [x + dx, z + dz], key = String(next);
      if (seen.has(key) || blocked.has(key) || !['.', ':', '='].includes(map.grid[z + dz]?.[x + dx])) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return {reaches: pos => seen.has(String(pos)), cells: queue};
}
function reachableLoot(map, loot, reachable) {
  return map.objects.filter(o => o.loot?.[loot] && reachable.reaches([o.x, o.z]));
}
for (const m of maps) {
  const locked = flood(m, true);
  const open = flood(m, false);
  const liberal = flood(m, true, true);
  const game = simulation.World.raid(m);
  const doors = game.objects.filter(o => o.kind === 'door');
  for (const door of doors) assert(game.solid(door.x, door.z));
  for (const [x, z] of locked.cells) assert(!game.solid(x, z), m.name + ' 实际地形与通路不符');
  for (const door of doors) door.open = true;
  for (const [x, z] of open.cells) assert(!game.solid(x, z), m.name + ' 开门后无法通行');
  const next = simulation.World.raid(m);
  for (const door of doors) assert(next.solid(door.x, door.z), m.name + ' 门锁状态污染下一局');
  assert(locked.reaches(m.exit), m.name + ' 无钥匙无法撤离');
  for (const e of m.enemies) {
    assert(open.reaches([e.x, e.z]), m.name + ' 敌人被困');
    assert(Math.hypot(e.x - m.spawn[0], e.z - m.spawn[1]) >= 7, m.name + ' 出生点离怪物过近');
  }
  for (const o of m.objects) {
    if (obstacles.includes(o.kind)) continue;
    assert(open.reaches([o.x, o.z]), m.name + ' 无法抵达 ' + (o.name || o.kind));
    if (o.kind === 'door') {
      assert(locked.cells.some(([x, z]) => Math.abs(x - o.x) + Math.abs(z - o.z) === 1), m.name + ' 门前不可通行');
    }
    if (o.kind === 'friend') assert(locked.reaches([o.x, o.z]), m.name + ' 缺钥匙无法救人');
    for (const pos of o.alarm || []) assert(open.reaches(pos), m.name + ' 伏击点不可达');
  }
  // Keep bespoke progression checks independent of the general map schema.
  const vaultLoot = {snowpost: ['blueprint', 'pass', 'core'], tideport: ['lens']}[m.id];
  if (vaultLoot) {
    assert.equal(m.objects.filter(o => o.kind === 'friend').length, 1);
    const door = m.objects.find(o => o.kind === 'door');
    assert.equal(door.key, m.id === 'snowpost' ? 'brassKey' : 'pass');
    if (m.id === 'snowpost') assert(reachableLoot(m, door.key, locked).length);
    const chests = m.objects.filter(o => o.kind === 'crate' && vaultLoot.every(item => o.loot[item]));
    assert(chests.length, m.name + ' 库房奖励不完整');
    for (const chest of chests) {
      assert(!liberal.cells.some(([x, z]) => Math.hypot(
        Math.max(0, Math.abs(x - chest.x) - 0.5),
        Math.max(0, Math.abs(z - chest.z) - 0.5)
      ) <= 1.5), m.name + ' 可绕过门锁取物');
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        assert.equal(m.grid[chest.z + dz][chest.x + dx], '.', m.name + ' 库房宝箱贴墙');
      }
    }
  }
  console.log(`${m.name}  可到达 ${locked.cells.length} 格，解锁后 ${open.cells.length} 格`);
}
assert(maps.some(m => m.id === 'snowpost') && maps.some(m => m.id === 'tideport'));
assert.throws(() => validate([raw[0], raw[0]]), /重复/);
assert.throws(() => validate([{...raw[0], spawn: [-1, 0]}]), /不可通行/);
assert.throws(() => validate([{...raw[0], w: raw[0].w + 1}]), /地形/);
const badLoot = structuredClone(raw[0]);
badLoot.objects.find(o => o.kind === 'crate').loot.invalid = 3;
assert.throws(() => validate([badLoot]), /奖励无效/);
console.log('地图与任务路线验证通过');
