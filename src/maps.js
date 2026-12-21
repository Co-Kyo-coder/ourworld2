// The packer embeds maps/*.json as MAP_DATA so a local file:// build needs no fetch.
(() => {
  'use strict';
  const objects = new Set(['pine', 'apple', 'rock', 'ore', 'bush', 'lamp', 'crate', 'sign', 'npc', 'radio', 'friend', 'door']);
  const enemies = new Set(['crawler', 'drone', 'guard']);
  const items = new Set(['wood', 'stone', 'iron', 'core', 'brassKey', 'pass', 'blueprint', 'lens', 'seed', 'spore', 'med', 'ammo', 'herb']);
  const ids = new Set();
  const source = window.MAP_DATA;
  if (!Array.isArray(source) || !source.length) throw Error('缺少地图数据，请重新打包。');

  window.Maps = source.map((map, index) => {
    const {id, theme, w, h, grid} = map;
    function check(ok, message) {
      if (!ok) throw Error(`地图 ${id || index + 1} · ${message}`);
    }
    check(typeof id === 'string' && /^[a-z][a-z0-9_-]*$/.test(id) && !ids.has(id), '标识无效或重复');
    ids.add(id);
    check(['name', 'hint', 'subtitle'].every(k => typeof map[k] === 'string' && map[k].trim()), '请填写地图名称、简介和提示');
    check(theme === 'snow' || theme === 'forest', '未知地貌');
    check(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && Array.isArray(grid) && grid.length === h, '地图尺寸无效');
    grid.forEach((row, z) => check(typeof row === 'string' && row.length === w && /^[.:=~#]+$/.test(row), `第 ${z + 1} 行地形或长度错误`));

    const used = new Set();
    function mark(pos, name) {
      check(Array.isArray(pos) && pos.length === 2 && pos.every(Number.isInteger), `${name} 缺少整数坐标`);
      const [x, z] = pos;
      check(['.', ':', '='].includes(grid[z]?.[x]), `${name} 位于不可通行处 (${pos})`);
      check(!used.has(String(pos)), `${name} 与其他标记重叠 (${pos})`);
      used.add(String(pos));
    }
    mark(map.spawn, '入口');
    mark(map.exit, '撤离点');
    check(Array.isArray(map.objects) && Array.isArray(map.enemies), '缺少物件或敌人列表');
    for (const o of map.objects) {
      const {kind, x, z, loot} = o;
      check(objects.has(kind), `未知物件 ${kind}`);
      mark([x, z], kind);
      if (['crate', 'npc', 'radio', 'door'].includes(kind)) check(typeof o.name === 'string' && o.name.trim(), `${kind} 缺少名称`);
      if (['npc', 'radio', 'sign'].includes(kind)) check(typeof o.text === 'string' && o.text.trim(), `${kind} 缺少文本`);
      if (kind === 'door') {
        check(['brassKey', 'pass'].includes(o.key) && typeof o.hint === 'string' && o.hint.trim(), `${o.name} 缺少钥匙或提示`);
      }
      if (['crate', 'npc', 'radio'].includes(kind)) {
        check(loot && typeof loot === 'object' && !Array.isArray(loot), `${o.name} 缺少奖励表`);
        for (const [item, count] of Object.entries(loot)) {
          check(items.has(item) && Number.isInteger(count) && count > 0, `${o.name} 奖励无效 ${item}`);
        }
      }
      if (o.alarm != null) {
        check(kind === 'radio' && Array.isArray(o.alarm), '伏击事件仅适用于电台');
        for (const pos of o.alarm) mark(pos, '伏击点');
      }
    }
    for (const {kind, x, z} of map.enemies) {
      check(enemies.has(kind), `未知敌人 ${kind}`);
      mark([x, z], kind);
    }
    return map;
  });
})();
