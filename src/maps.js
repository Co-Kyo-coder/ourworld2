// The packer embeds maps/*.json as MAP_DATA so a local file:// build needs no fetch.
(() => {
  'use strict';
  const sites = ['dome','boathouse','watchpost'];
  const equipment = ['recorder','microscope','receiver','freezer','monitor','dynamo','locker','firstaid'];
  const furniture = [...equipment,'bunk','bedfoot','heater','shelf'];
  const objects = new Set([...sites,'pine', 'apple', 'rock', 'ore', 'bush', 'lamp', 'crate', 'sign', 'npc', 'radio', 'friend', 'door', 'radar', 'fan', 'tank', 'hatch', 'console','prop','stairs','exit']);
  const enemies = new Set(['crawler', 'drone', 'guard', 'frostEye',...'security repair wolf boar owl hound sled sniper bear plow suppressor alpha hare deer sweeper scanner fork hermit gull fisher riot carrier medic rockcrab warden'.split(' ')]);
  for(const kind of ['station',...furniture])objects.add(kind);
  const items = window.MapRewards = new Set(['wood', 'stone', 'iron', 'core', 'brassKey', 'pass', 'blueprint', 'lens', 'seed', 'spore', 'med', 'ammo', 'herb', 'weatherLog','portLog','quarantineLog','scrap','lacquer','wire','watch','turnip',
    'ironOre','stoneArrow','wireSeed','longbow','slimeScroll','hasteScroll','castingCore','magicCrystal','rifle','shell','blastPlan','wildCrossbow','fanbow','rapier','greatsword',
    'dagger','spear','glaive','trident','halberd','maul','mace','greataxe','anchor',
    'frostScroll','lightningScroll','wispScroll','sentinelScroll','mendScroll','barrierScroll']);
  const ids = new Set();
  const source = window.MAP_DATA;
  if (!Array.isArray(source) || !source.length) throw Error('缺少地图数据，请重新打包。');

  function validate(map, index, underground=false) {
    const {id, theme, w, h, grid} = map;
    function check(ok, message) {
      if (!ok) throw Error(`地图 ${id || index + 1} · ${message}`);
    }
    check(typeof id === 'string' && /^[a-z][a-z0-9_-]*$/.test(id) && !ids.has(id), '标识无效或重复');
    ids.add(id);
    check(['name', 'hint', 'subtitle'].every(k => typeof map[k] === 'string' && map[k].trim()), '请填写地图名称、简介和提示');
    check(underground ? theme === 'lab' : theme === 'snow' || theme === 'forest', '未知地貌');
    check(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && Array.isArray(grid) && grid.length === h, '地图尺寸无效');
    grid.forEach((row, z) => check(typeof row === 'string' && row.length === w && /^[.:=~#Hi^]+$/.test(row), `第 ${z + 1} 行地形或长度错误`));
    if(map.elevation!=null||grid.some(row=>row.includes('^'))){
      check(Array.isArray(map.elevation)&&map.elevation.length===h&&map.elevation.every(row=>
        typeof row==='string'&&row.length===w&&/^[0-9a-c]+$/.test(row)),'高程数据无效');
    }

    const used = new Set();
    function mark(pos, name, indoor=false) {
      check(Array.isArray(pos) && pos.length === 2 && pos.every(Number.isInteger), `${name} 缺少整数坐标`);
      const [x, z] = pos;
      check(indoor?grid[z]?.[x]==='i':['.', ':', '=','i'].includes(grid[z]?.[x]), `${name} 位于不可通行处 (${pos})`);
      check(!used.has(String(pos)), `${name} 与其他标记重叠 (${pos})`);
      used.add(String(pos));
    }
    mark(map.spawn, '入口');
    mark(map.exit, '撤离点');
    check(Array.isArray(map.objects) && Array.isArray(map.enemies), '缺少物件或敌人列表');
    for (const o of map.objects) {
      const {kind, x, z, loot} = o;
      check(objects.has(kind), `未知物件 ${kind}`);
      if(kind==='friend'||o.keyNpc!=null)check(kind==='friend'&&o.keyNpc==='herbalist'&&id==='snowpost'&&!underground,'关键 NPC 的角色或地图无效');
      mark([x, z], kind,kind==='station'||furniture.includes(kind));
      if(kind==='station'){
        check(!o.role||['weather','relay','ice','rescue','wind'].includes(o.role),'科考站类型无效');
        check(o.kit==null||[0,1,2].includes(o.kit),'科考站屋顶配件无效');
        check(theme==='snow'&&o.name&&'.:='.includes(grid[z+4]?.[x]),'科考站需要地表入口和名称');
        for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
          const wall=Math.abs(i)===3||j===-3||j===3&&i!==0;
          check(grid[z+j]?.[x+i]===(wall?'H':'i')&&map.elevation?.[z+j][x+i]===map.elevation?.[z][x],
            '科考站需要平整的七格宽地基和南向门口 '+[x,z])
        }
      }
      if(sites.includes(kind))for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++){
        if(i===x&&j===z)continue;
        check(grid[j]?.[i]==='H'&&map.elevation?.[j][i]===map.elevation?.[z][x],kind+' 需要平整的三格宽地基')
      }
      if (equipment.includes(kind)||['crate', 'npc', 'radio', 'door', 'hatch', 'console','stairs','exit'].includes(kind)) check(typeof o.name === 'string' && o.name.trim(), `${kind} 缺少名称`);
      if (['npc', 'radio', 'sign', 'console'].includes(kind)) check(typeof o.text === 'string' && o.text.trim(), `${kind} 缺少文本`);
      if (o.giftText != null) check(kind === 'npc' && typeof o.giftText === 'string' && o.giftText.trim(), '赠礼对话无效');
      if (kind === 'door') {
        check((underground ? o.key === 'signal' : ['brassKey', 'pass'].includes(o.key)) && typeof o.hint === 'string' && o.hint.trim(), `${o.name} 缺少钥匙或提示`);
      }
      if (equipment.includes(kind)||['crate', 'npc', 'radio'].includes(kind)) {
        check(loot && typeof loot === 'object' && !Array.isArray(loot), `${o.name} 缺少奖励表`);
        for (const [item, count] of Object.entries(loot)) {
          check(items.has(item) && Number.isInteger(count) && count > 0, `${o.name} 奖励无效 ${item}`);
        }
      }
      if(kind==='stairs')check(o.name&&o.to?.length===2&&'i:='.includes(grid[o.to[1]]?.[o.to[0]]),'楼梯出口无效');
      if(kind==='prop')check(typeof o.model==='string','陈设缺少模型');
      if (o.alarm != null) {
        check(['radio','console'].includes(kind) && Array.isArray(o.alarm), '伏击事件仅适用于电台或仪器');
        for (const pos of o.alarm) mark(pos, '伏击点');
      }
    }
    if(map.events){
      check(map.events.some(e=>e.hot)&&map.events.some(e=>!e.hot),'缺少补给或警戒事件');
      for(const event of map.events){
        check(map.objects.some(o=>o.kind==='crate'&&o.x===event.x&&o.z===event.z),'事件箱位置错误');
        for(const [k,n] of Object.entries(event.loot))check(items.has(k)&&Number.isInteger(n)&&n>0,'事件奖励无效 '+k);
      }
      check(map.crossings?.every(([x,z,end])=>x>=0&&end<w&&x<end&&z>0&&z<h-1&&grid[z].slice(x,end).includes('~')),'临时通路需横跨海面')
    }
    let boss = false;
    for (const {kind, x, z} of map.enemies) {
      check(enemies.has(kind), `未知敌人 ${kind}`);
      if(kind==='warden'){check(id==='quarantine'&&underground&&!boss,'典狱长只能放置在隔离中心');boss=true}
      if(kind==='frostEye'){
        check(id==='isobar'&&underground && !boss, '霜眼只能在地下研究院放置一次');
        boss=true
      }
      mark([x, z], kind);
    }
    for(const p of map.places||[])check(typeof p.name==='string'&&Number.isInteger(p.x)&&Number.isInteger(p.z)&&
      p.x>=0&&p.z>=0&&p.x<w&&p.z<h,'地名坐标无效');
    const count=kind=>map.objects.filter(o=>o.kind===kind).length;
    check(count('friend')===(id==='snowpost'?1:0),'雪松哨站需要且只能有一个芽芽救援点');
    check(count('hatch')===(map.basement?1:0),'检修井与地下区域必须配对');
    if(underground)check(!map.basement&&count('console')===2&&count('door')===1,'研究院需要两台仪器和一扇联锁门');
    else{
      check(!count('console'),'仪器只能放在研究院内');
      if(map.basement){mark(map.returnAt,'升降机返回点');validate(map.basement,index,true)}
    }
    return map;
  }
  window.Maps=source.map((m,i)=>validate(m,i));
})();
