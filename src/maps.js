// The packer embeds maps/*.json as MAP_DATA so a local file:// build needs no fetch.
(() => {
  'use strict';
  const sites = ['dome','boathouse','watchpost'];
  const storage=new Set('gear closet files mail safe meds work trolley seeds samples pantry pack schoolbag aid case washer fuel creel pod sled'.split(' '));
  const spills=new Set('papers books laundry dishes toys tools meds tins planks winterKit coreTray'.split(' '));
  const equipment = ['recorder','microscope','receiver','freezer','monitor','dynamo','locker','firstaid'];
  const furniture = [...equipment,'bunk','bedfoot','heater','shelf'];
  const objects = new Set([...sites,'pine', 'apple', 'rock', 'ore', 'bush', 'lamp', 'container', 'sign', 'npc', 'radio', 'friend', 'door', 'radar', 'fan', 'tank', 'hatch', 'console','prop','stairs','exit']);
  const enemies = new Set(['crawler', 'drone', 'guard', 'frostEye',...'security repair wolf boar owl hound sled sniper bear plow suppressor alpha hare deer sweeper scanner fork hermit gull fisher riot carrier medic rockcrab warden'.split(' '),
    'seven','stag','sawbot','thornboar','reaper','tern','reefcrab','goldGuardian','goldDigger','goldRider','goldLord']);
  for(const kind of ['station','lift',...furniture])objects.add(kind);
  const items = window.MapRewards = new Set(['wood', 'stone', 'iron', 'core', 'brassKey', 'pass', 'blueprint', 'lens', 'seed', 'spore', 'med', 'ammo', 'herb', 'weatherLog','portLog','quarantineLog','scrap','lacquer','wire','watch','turnip',
    'ironOre','stoneArrow','wireSeed','longbow','slimeScroll','hasteScroll','castingCore','magicCrystal','rifle','shell','blastPlan','wildCrossbow','fanbow','rapier','greatsword',
    'dagger','spear','glaive','trident','halberd','maul','mace','greataxe','anchor',
    'patrolRifle','reefShotgun','giltPistol','giltRound','giltShell',
    'frostScroll','lightningScroll','wispScroll','sentinelScroll','mendScroll','barrierScroll','gustScroll','refreshScroll','goldChart']);
  const ids = new Set();
  const source = window.MAP_DATA;
  if (!Array.isArray(source) || !source.length) throw Error('缺少地图数据，请重新打包。');

  function validate(map, index, surface=null) {
    const underground=!!surface;
    const {id, theme, w, h, grid} = map;
    function check(ok, message) {
      if (!ok) throw Error(`地图 ${id || index + 1} · ${message}`);
    }
    check(typeof id === 'string' && /^[a-z][a-z0-9_-]*$/.test(id) && !ids.has(id), '标识无效或重复');
    ids.add(id);
    map.stage??=surface?.stage??1;
    check(Number.isSafeInteger(map.stage)&&map.stage>=1&&(!underground||map.stage===surface.stage),'地图阶段必须是正整数且地上地下须一致');
    check(['name', 'hint', 'subtitle'].every(k => typeof map[k] === 'string' && map[k].trim()), '请填写地图名称、简介和提示');
    check(underground ? theme === (id==='nursery'||id==='millvale'?'forest':'lab') : theme === 'snow' || theme === 'forest', '未知地貌');
    check(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && Array.isArray(grid) && grid.length === h, '地图尺寸无效');
    grid.forEach((row, z) => check(typeof row === 'string' && row.length === w && /^[.:=~#Hi^fFm]+$/.test(row), `第 ${z + 1} 行地形或长度错误`));
    if(map.liner){
      const {x,z,sections,gangways}=map.liner;
      const ship=map.houses?.find(h=>h.style==='liner');
      check(ship&&ship.x===x&&ship.z===z&&ship.w===26&&ship.d===5&&ship.decks?.length===4&&
        ship.flights?.length===3&&ship.flights.every(i=>Number.isInteger(i)&&Math.abs(i-x)<23),'客轮与宴会厅错位');
      check(sections?.length>=3&&sections.every(([a,r,y],i)=>[a,r,y].every(Number.isFinite)&&
        Math.abs(a)<=42&&r>=0&&r<=8.5&&y>=0&&y<=2&&(!i||sections[i-1][0]<a)),'客轮轮廓无效');
      check(gangways?.length&&gangways.every(([dx,s,width,len])=>{
        if(!Number.isInteger(dx)||![-1,1].includes(s)||![3,5].includes(width)||!Number.isInteger(len)||len<1||len>h)return false;
        for(let j=1;j<=len;j++)for(let i=-(width-1)/2;i<width/2;i++)
          if(grid[z+s*(8+j)]?.[x+dx+i]!=='=')return false;
        return true
      }),'舷梯与码头错位')
    }
    const within=(x,z)=>Number.isFinite(x)&&Number.isFinite(z)&&x>=0&&x<w&&z>=0&&z<h;
    for(const [x,z,u,v,r,...walks] of map.roads||[]){
      check([x,z,u,v,...walks].every(Number.isInteger)&&within(x,z)&&within(u,v)&&
        (x!==u||z!==v)&&[1,2].includes(r),'道路坐标或宽度无效');
      if(id==='tideport'){
        check(x===u||z===v,'旧港公路只允许横向或纵向');
        for(let i=Math.min(x,u)-r;i<=Math.max(x,u)+r;i++)for(let j=Math.min(z,v)-r;j<=Math.max(z,v)+r;j++)
          check([':','='].includes(grid[j]?.[i])&&!map.houses.some(b=>Math.abs(i-b.x)<=b.w&&Math.abs(j-b.z)<=b.d),
            '旧港道路穿过建筑或离开铺装区 '+[i,j])
      }
      check(walks.every(t=>x===u?t>=Math.min(z,v)&&t<=Math.max(z,v):
        z===v&&t>=Math.min(x,u)&&t<=Math.max(x,u)),'人行横道超出路段')
    }
    for(const [x,z,u,v] of map.footpaths||[]){
      check([x,z,u,v].every(Number.isInteger)&&within(x,z)&&within(u,v)&&x<u&&z!==v,'石径坐标无效')
    }
    for(const [x,z,u,v] of map.landings||[]){
      check([x,z,u,v].every(Number.isInteger)&&within(x,z)&&within(u,v)&&x<=u&&z<=v,'岸边木台范围无效');
      for(let j=z;j<=v;j++)for(let i=x;i<=u;i++)check(grid[j][i]==='=','岸边木台缺少桥面')
    }
    for(const [style,x,z,u,v,inside] of map.spans||[]){
      check(['pier','arch','girder','quay','timber','alpine','suspension'].includes(style)&&
        within(x,z)&&within(u,v)&&Math.hypot(u-x,v-z)>=1&&[undefined,1,-1].includes(inside),'桥栏样式或坐标无效')
    }
    if(map.mine){
      const floor=([x,z])=>grid[z]?.[x]==='m';
      check(map.mine.tracks?.every(path=>path.length>=2&&path.every(floor)),'矿轨脱离巷道');
      check(map.mine.frames?.every(p=>floor(p)&&[0,1].includes(p[2])),'坑道支架位置无效')
    }
    if(map.elevation!=null||grid.some(row=>row.includes('^'))){
      check(Array.isArray(map.elevation)&&map.elevation.length===h&&map.elevation.every(row=>
        typeof row==='string'&&row.length===w&&/^[0-9a-c]+$/.test(row)),'高程数据无效');
    }

    for(const [x,z,u,v] of map.fields||[]){
      check([x,z,u,v].every(Number.isInteger)&&within(x,z)&&within(u,v)&&x<=u&&z<=v,'农田范围无效');
      for(let j=z;j<=v;j++)for(let i=x;i<=u;i++)check(grid[j][i]==='.'&&map.elevation[j][i]===map.elevation[z][x],'农田必须位于同一层草地 '+[i,j])
    }
    const slopes=new Set();
    for(const {kind,x,z,dx,dz,width,length,low,high} of map.inclines||[]){
      check(['stairs','ramp'].includes(kind)&&map.elevation&&
        [x,z,dx,dz,width,length,low,high].every(Number.isInteger)&&Math.abs(dx)+Math.abs(dz)===1&&
        width>0&&length>0&&width<=Math.max(w,h)&&length<=Math.max(w,h)&&
        low>=0&&high<=12&&high>low&&high-low<=length,'楼梯或坡道尺寸无效');
      for(let i=-1;i<=length;i++)for(let j=-Math.floor(width/2);j<width/2;j++){
        const a=x+i*dx-j*dz,b=z+i*dz+j*dx;
        const end=i===-1||i===length;
        const y=end?(i<0?low:high):Math.floor(low+(high-low)*(i+.5)/length);
        check(within(a,b)&&(end?'.:=':'.:').includes(grid[b][a])&&parseInt(map.elevation[b][a],36)===y&&
          !slopes.has(b*w+a),'楼梯或坡道与地形错位 '+[a,b]);
        if(!end)slopes.add(b*w+a)
      }
    }

    for(const {x,z,w:rx,d,name,style,loft,floors,gates,northOffset=0,wear,debris} of map.houses||[]){
      check([x,z,rx,d].every(Number.isInteger)&&rx>=4&&d>=3&&x>=rx&&z>=d&&x+rx<w&&z+d<h&&
        (rx>6||d===rx-1)&&name&&/^[a-z]+$/.test(style),'房屋尺寸或样式无效');
      if(floors!=null)check(floors===2&&typeof loft==='string'&&loft.trim(),'二楼信息无效');
      if(wear!=null)check(theme==='forest'&&style!=='liner'&&['salt','ivy','boards','storm','ruin'].includes(wear)||
        id==='snowpost'&&['frost','blizzard','collapse'].includes(wear),'房屋破损类型无效');
      if(debris!=null){
        check(wear&&Array.isArray(debris),name+' 室内杂物列表无效');
        for(const entry of debris){
          check(Array.isArray(entry),name+' 杂物记录无效');
          const [model,dx,dz,turn=0,floor=1]=entry;
          check(spills.has(model)&&[-1,0,1].includes(turn)&&[dx,dz].every(Number.isFinite)&&
            Math.abs(dx)<rx-.5&&Math.abs(dz)<d-.5&&(floor===1||floor===2&&floors===2),name+' 杂物位置或类型无效')
        }
      }
      if(gates){
        check(gates.length===4&&Number.isInteger(northOffset),'门厅方向无效');
        gates.forEach((span,k)=>{
          const r=k%2?d:rx,mid=k===0?northOffset:0;
          check(Number.isInteger(span)&&span>=0&&(!span||span%2===1)&&Math.abs(mid)+span/2<r,'门厅跨度无效');
          for(let u=-r;u<=r;u++){
            const a=x+[u,rx,u,-rx][k],b=z+[-d,u,d,u][k];
            check((grid[b][a]===':')===(Math.abs(u-mid)<span/2),name+' 入口与门廊错位')
          }
        })
      }
      for(let j=-d;j<=d;j++)for(let i=-rx;i<=rx;i++){
        const edge=Math.abs(i)===rx||Math.abs(j)===d;
        check(edge?'#:'.includes(grid[z+j][x+i]):grid[z+j][x+i]==='i',name+' 墙体或地板不完整')
      }
    }
    const used = new Set();
    function mark(pos, name, indoor=false) {
      check(Array.isArray(pos) && pos.length === 2 && pos.every(Number.isInteger), `${name} 缺少整数坐标`);
      const [x, z] = pos;
      check(indoor?grid[z]?.[x]==='i':['.', ':', '=','i','f','m'].includes(grid[z]?.[x]), `${name} 位于不可通行处 (${pos})`);
      check(!used.has(String(pos)), `${name} 与其他标记重叠 (${pos})`);
      used.add(String(pos));
    }
    mark(map.spawn, '入口');
    mark(map.exit, underground?'升降机':'撤离点');
    if(!underground){
      check(window.onShore(map,...map.spawn),'登陆点必须紧邻外海');
      check(window.onShore(map,...map.exit),'撤离点必须紧邻外海')
    }
    function rewards(loot,name){
      check(loot && typeof loot === 'object' && !Array.isArray(loot), name+' 缺少奖励表');
      for(const [item,count] of Object.entries(loot)){
        check(items.has(item) && Number.isInteger(count) && count > 0, name+' 奖励无效 '+item);
        if(item==='goldChart')check(map.stage===2&&id!=='goldrealm'&&!underground,'黄金乡航线图纸只能在第二阶段其他岛屿获得');
      }
    }
    for(const {model,x,z,w,d,heading,paint,damage,loot} of map.vehicles||[]){
      const length={sedan:4,ambulance:5,boxTruck:7,flatbed:7}[model];
      check(id==='tideport'&&[0,1,2,3].includes(heading)&&(heading%2?d:w)===length&&
        (heading%2?w:d)===(length===7?3:2)&&['white','ivory','saffron','ocean','brick','plum'].includes(paint)&&
        ['engine','glass','rust'].includes(damage),'废弃车辆的型号、朝向或尺寸无效');
      rewards(loot,'废弃车辆 '+[x,z]);
      check(Object.keys(loot).length,'废弃车辆没有物资 '+[x,z]);
      for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++){
        check(grid[j]?.[i]===':','车辆需要停在铺装路面 '+[i,j]);
        mark([i,j],'废弃车辆')
      }
    }
    check(Array.isArray(map.objects) && Array.isArray(map.enemies), '缺少物件或敌人列表');
    for (const o of map.objects) {
      const {kind, x, z, loot} = o;
      check(objects.has(kind), `未知物件 ${kind}`);
      if(o.gold!==undefined)check(kind==='ore'&&o.gold===true&&o.name==='金矿石'&&map.stage>=2&&!underground,
        '金矿石必须是第二阶段及以上的地表矿石 '+[x,z]);
      if(o.cover)check((kind==='tank'||kind==='prop'&&['engine','barracks','pier'].includes(o.model))&&
        !o.storey&&!o.loot,'战场掩体必须是固定的实体模型');
      if(kind==='exit')check(window.onShore(map,x,z),'撤离点必须紧邻外海 '+[x,z]);
      if(kind==='lift')check(underground&&o.name&&o.requires==='clear'&&
        surface.objects.some(p=>p.kind==='exit'&&!p.requires&&p.x===o.to?.[0]&&p.z===o.to?.[1]),
        '应急升降机必须通往地表的海边撤离点');
      if(kind==='container')check(storage.has(o.model),'容器缺少场景模型 '+[x,z]);
      if(o.broken)check(kind==='lamp'&&o.roadside&&id==='tideport'&&['snappedLamp','bentLamp'].includes(o.broken)&&[-1,0,1].includes(o.turn),'断灯位置或朝向无效');
      if(o.berth){
        const [u,v,turn,boat]=o.berth;
        check(kind==='prop'&&o.model==='mooring'&&[-1,0,1].includes(turn)&&['skiff','trawler','rescue'].includes(boat)&&
          Math.hypot(u-x,v-z)<=5&&grid[Math.round(v)]?.[Math.round(u)]==='~','小船泊位无效 '+[x,z])
      }
      if(kind==='friend'||o.keyNpc!=null)check(kind==='friend'&&o.keyNpc==='herbalist'&&id==='snowpost'&&!underground,'关键 NPC 的角色或地图无效');
      if(o.storey!=null){
        const h=map.houses?.find(b=>Math.abs(x-b.x)<b.w&&Math.abs(z-b.z)<b.d);
        const valid=h?.decks?[2,-1,-2].includes(o.storey):h?.floors===2&&o.storey===2;
        check(valid&&Number.isInteger(x)&&Number.isInteger(z)&&['lamp','prop','container'].includes(kind),'分层物件位置或类型无效');
        const key=o.storey+':'+x+','+z;
        check(!used.has(key),'同层物件重叠');
        used.add(key)
      }else mark([x, z], kind,kind==='station'||furniture.includes(kind));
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
      if (equipment.includes(kind)||['container', 'npc', 'radio', 'door', 'hatch', 'console','stairs','exit'].includes(kind)) check(typeof o.name === 'string' && o.name.trim(), `${kind} 缺少名称`);
      if (['npc', 'radio', 'sign', 'console'].includes(kind)) check(typeof o.text === 'string' && o.text.trim(), `${kind} 缺少文本`);
      if (o.giftText != null) check(kind === 'npc' && typeof o.giftText === 'string' && o.giftText.trim(), '赠礼对话无效');
      if(o.needs!=null){
        check(!underground&&['npc','exit','door','radio'].includes(kind)&&Array.isArray(o.needs)&&o.needs.length>0&&
          typeof o.hint==='string'&&o.hint.trim()&&o.needs.every(id=>typeof id==='string'&&
            map.objects.some(s=>s!==o&&s.kind==='radio'&&s.grant===id&&!Object.keys(s.loot||{}).length)),
          '缺少联动设备或操作提示 '+o.name)
      }
      if (kind === 'door') {
        check((underground ? o.key === 'signal' : o.needs&&!o.key||['brassKey', 'pass'].includes(o.key)) && typeof o.hint === 'string' && o.hint.trim(), `${o.name} 缺少钥匙或提示`);
      }
      if (equipment.includes(kind)||['container', 'npc', 'radio'].includes(kind)) {
        rewards(loot,o.name);
      }
      if(kind==='stairs')check(o.name&&o.to?.length===2&&'i:='.includes(grid[o.to[1]]?.[o.to[0]]),'楼梯出口无效');
      if(kind==='prop')check(typeof o.model==='string','陈设缺少模型');
      if(kind==='prop'&&['sawmill','windmill','lighthouse','goldSpire'].includes(o.model)){
        for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++)
          check((i===x&&j===z||grid[j]?.[i]==='H')&&map.elevation[j][i]===map.elevation[z][x],'大型地标地基无效 '+o.model)
      }
      if (o.alarm != null) {
        check(['radio','console'].includes(kind) && Array.isArray(o.alarm), '伏击事件仅适用于电台或仪器');
        for (const pos of o.alarm) mark(pos, '伏击点');
      }
    }
    if(map.events){
      check(map.events.some(e=>e.hot)&&map.events.some(e=>!e.hot),'缺少补给或警戒事件');
      for(const event of map.events){
        check(map.objects.some(o=>o.kind==='container'&&o.x===event.x&&o.z===event.z),'事件容器位置错误');
        rewards(event.loot,'事件');
      }
      check(map.crossings?.every(([x,z,end])=>x>=0&&end<w&&x<end&&z>0&&z<h-1&&grid[z].slice(x,end).includes('~')),'临时通路需横跨海面')
    }
    const palace=map.houses?.find(h=>h.style==='palace');
    const inPalace=o=>palace&&Math.abs(o.x-palace.x)<palace.w&&Math.abs(o.z-palace.z)<palace.d;
    let boss = false;
    for (const {kind, x, z} of map.enemies) {
      check(enemies.has(kind), `未知敌人 ${kind}`);
      if(kind==='seven'){check(id==='nursery'&&underground&&!boss,'七号只能在林间育幼场出现一次');boss=true}
      if(kind==='warden'){check(id==='quarantine'&&underground&&!boss,'典狱长只能放置在隔离中心');boss=true}
      if(kind==='goldLord'){
        check(id==='goldrealm'&&!underground&&!boss&&inPalace({x,z}),'黄金卿只能在黄金城堡中放置一次');
        boss=true
      }
      if(kind==='frostEye'){
        check(id==='isobar'&&underground && !boss, '霜眼只能在地下研究院放置一次');
        boss=true
      }
      mark([x, z], kind);
    }
    for(const p of map.places||[])check(typeof p.name==='string'&&Number.isInteger(p.x)&&Number.isInteger(p.z)&&
      p.x>=0&&p.z>=0&&p.x<w&&p.z<h,'地名坐标无效');
    if(map.papers!==undefined){
      check(Array.isArray(map.papers),'纸页列表格式无效');
      const keys=new Set();
      for(const p of map.papers){
        check(p?.kind==='paper'&&['letter','ledger','notice'].includes(p.form)&&
          typeof p.id==='string'&&p.id.startsWith(id+'-')&&/^[a-z0-9_-]{3,64}$/.test(p.id)&&!keys.has(p.id),'纸页类型或标识无效');
        keys.add(p.id);
        check(['name','place','text'].every(k=>typeof p[k]==='string'&&p[k].trim())&&
          (p.note===undefined||typeof p.note==='string'&&p.note.trim())&&
          Number.isInteger(p.y)&&!p.loot&&!p.grant,'纸页内容或标高无效');
        mark([p.x,p.z],p.name)
      }
    }
    const count=kind=>map.objects.filter(o=>o.kind===kind).length;
    const devices=map.objects.filter(o=>o.summoner);
    if(map.trial||devices.length){
      check(map.trial===true&&!underground&&map.houses?.length===1&&!map.enemies.length&&
        devices.length===1&&devices[0].kind==='radio'&&grid[devices[0].z][devices[0].x]==='i',
        '试玩地图需要一个空大厅和一台室内召唤器')
    }
    if(id==='goldrealm'){
      const thrones=map.objects.filter(o=>o.kind==='prop'&&o.model==='goldThrone');
      check(map.stage===2&&!underground&&boss&&thrones.length===1&&inPalace(thrones[0]),'黄金乡需要第二阶段城堡、王座和黄金卿')
    }
    check(count('friend')===(id==='snowpost'?1:0),'雪松哨站需要且只能有一个芽芽救援点');
    check(count('hatch')===(map.basement?1:0),'检修井与地下区域必须配对');
    if(id==='nursery'){
      check(surface?.id==='timberland'&&boss&&map.enemies.length===1&&!map.basement&&map.timber?.length===3&&map.perches?.length>=3,'育幼场需要七号、三棵老树和秋狩岩石');
      check(map.clearing?.length===h&&map.clearing.every(row=>row.length===w&&/^[.#]+$/.test(row)),'育幼场林缘数据无效');
      for(const p of [...map.timber,...map.perches,map.spawn,map.exit])check(map.clearing[p[1]]?.[p[0]]==='.', '育幼场位置在密林外 '+p);
      for(const p of map.timber)mark(p,'老树');
      check(map.perches.every(([x,z])=>map.objects.some(o=>o.kind==='rock'&&o.x===x&&o.z===z)),'踏脚岩与石块位置不符')
    }
    else if(id==='millvale'){
      check(surface?.id==='windfarm'&&!map.basement&&!map.enemies.length&&map.objects.filter(o=>o.millBrake&&o.kind==='radio').length===1,'风车谷需要一座停机的旧磨和制动闸');
      check(surface.mill?.length===2&&surface.objects.some(o=>o.quixote&&o.model==='windmill'&&o.x===surface.mill[0]&&o.z===surface.mill[1]),'传动间需要连接地表旧磨')
    }
    else if(underground)check(!map.basement&&count('console')===2&&count('door')===1,'研究院需要两台仪器和一扇联锁门');
    else{
      check(!count('console'),'仪器只能放在研究院内');
      if(map.basement){mark(map.returnAt,'升降机返回点');validate(map.basement,index,map)}
    }
    return map;
  }
  window.Maps=source.map((m,i)=>validate(m,i));
})();
