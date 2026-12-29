window.World = (()=>{
  'use strict';
  const {hash}=Iso, key=(x,z)=>x+','+z, dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // Shared dimensions for the stair mesh and its walkable incline. Both
  // landings are in the same building, with a rise of a quarter tile per tread.
  const flight={half:1.8,top:3,count:12,front:2};
  // Alongside the home pier, bow south. Building facing uses the opposite sign to yaw.
  const homeBoat={yaw:1,model:'boat:moored:-1'};
  const size={cabin:[3.7,2.9],tower:[1.8,1.8],workshop:[2.6,1.8],factory:[3.4,2.6],greenhouse:[3.2,2.5],sofa:[1.9,.96],chair:[.76,.78],bench:[1.6,.7],fence:[1,.45],lamp:[.45,.45],sign:[.6,.5],pine:[.78,.78],apple:[.85,.85],rock:[.86,.86],ore:[.9,.9],bush:[.6,.6],dock:[2,4],boat:[1.68,3.4]};
  Object.assign(size,{warehouse:[1,1],gym:[2.4,1.6],alchemy:[1.8,.94],smithy:[2.4,1.8],enchant:[1.4,1.4],market:[2.2,1.4],armsMarket:[2.2,1.4],supplyMarket:[2.2,1.4],woodDoor:[1,1],fenceGate:[1,1]});
  size.blastFurnace=[2,2];
  size.foodMarket=[2.2,1.4];
  size.accessoryBench=[2,1.2];
  const stoveTop=.84;
  Object.assign(size,{oven:[1.2,1],cuttingBoard:[1.5,.9],pot:[.9,.7],stove:[1,1],recipeStand:[1.24,.94],mill:[1.2,1.2],waterPurifier:[1,1],quarry:[2,2],lumberyard:[2,2]});
  // Same centre-to-wall distances as expedition street houses.
  const cabinRoom={style:'largeCabin',w:4,d:3,door:.7,wall:.38,post:.6};
  size.largeCabin=[2*cabinRoom.w+1,2*cabinRoom.d+1];
  // A turn is one clockwise quarter turn in the X/Z plane, independent of the camera.
  const sideSize=Object.fromEntries(Object.entries(size).map(([k,[a,b]])=>[k,[b,a]]));
  const dimensions=(kind,turn)=>(turn&1?sideSize:size)[kind];
  function offset(turn,x,z){
    switch(turn&3){
      case 1:return [-z,x];
      case 2:return [-x,-z];
      case 3:return [z,-x];
      default:return [x,z]
    }
  }
  const maxHalfExtent=Math.max(...Object.values(size).flat())/2;
  const isHomeDoor=kind=>kind==='woodDoor'||kind==='fenceGate';
  const isCabin=kind=>kind==='cabin'||kind==='largeCabin';
  const breakReach=o=>o.kind==='largeCabin'?5.25:o.resource?2.5:3.3;
  // In local coordinates the door faces +Z. Keep the floor, open doorway
  // and built-in desk tied to the cabin through every move and quarter turn.
  const cabinLocal=(o,x,z)=>offset(-o.turn,x-o.x,z-o.z);
  const desk={z:1-cabinRoom.d,halfWidth:.9,halfDepth:.45};
  function deskDistance(o,p){
    const [x,z]=cabinLocal(o,p.x,p.z);
    return Math.hypot(Math.max(0,Math.abs(x)-desk.halfWidth),Math.max(0,Math.abs(z-desk.z)-desk.halfDepth))
  }
  function cabinFloor(x,z,pad=0){
    const {w,d,door,wall}=cabinRoom;
    return Math.abs(x)+pad<w-wall/2&&Math.abs(z)+pad<d-wall/2 ||
      Math.abs(x)+pad<door&&z>0&&z<d+.5+pad
  }
  function cabinTiles(o,visit){
    const {w,d}=cabinRoom;
    for(let u=-w;u<=w;u++)for(let v=-d;v<=d;v++){
      const [dx,dz]=offset(o.turn,u,v);
      visit(o.x+dx,o.z+dz,u,v,!cabinFloor(u,v))
    }
  }
  function touchesDesk(x,z,dx,dz=dx){
    return Math.abs(x)<desk.halfWidth+dx&&Math.abs(z-desk.z)<desk.halfDepth+dz
  }
  const db={
    goldrealm:'黄金乡',goldChart:'黄金乡航线图纸',goldIngot:'金锭',cursedGold:'巫诅之金',
    woodDoor:'木门',fenceGate:'栅栏门',accessoryBench:'饰品装配桌',
    oven:'烤箱',cuttingBoard:'砧板台',pot:'煮锅',stove:'灶台',recipeStand:'食谱架',mill:'磨盘',waterPurifier:'海水净化器',quarry:'采石场',lumberyard:'伐木场',
    warehouse:'仓库',gym:'健身房',alchemy:'炼药桌',smithy:'铁匠铺',enchant:'附魔台',market:'贸易站',armsMarket:'武器贸易站',supplyMarket:'远行物资站',
    foodMarket:'食品售货铺',dish:'自制料理',
    book:'书',magicBook:'魔法书',castingUnit:'施术单元',castingCore:'施术核心',magicCrystal:'具魔结晶',
    slime:'史莱姆召唤',haste:'神行术',
    staff:'简易法杖',unarmed:'空手',ironOre:'铁矿',charcoal:'木炭',steel:'精钢',
    cottonSeed:'棉花种子',cotton:'棉花',
    wheatSeed:'小麦种子',wheat:'小麦',flour:'面粉',cabbageSeed:'白菜种子',
    soybeanSeed:'大豆种子',soybean:'大豆',soyMilk:'豆浆',soyMeal:'豆粕',
    bread:'烤面包',appleFruit:'苹果',honey:'蜂蜜',
    snakeSeed:'蛇舌草种子',snakeGrass:'蛇舌草',poisonPotion:'剧毒药水',poisonStoneArrow:'淬毒石箭',poisonIronArrow:'淬毒铁箭',
    stoneArrow:'石箭',ironArrow:'铁箭',wireSeed:'钢丝棉种子',softWire:'细软钢丝',fiber:'硬化纤维',
    furnace:'冶铁升级',blastFurnace:'高炉',blastPlan:'钢铁是怎样炼成的',collector:'简易采集装置',
    elixir:'生命药水',vigor:'活力药水',stoneSkin:'石肤药水',
    manaPotion:'魔力药水',pulse:'星辉弹',fireball:'火球术',frost:'冰霜箭',lightning:'闪电术',
    wisp:'召唤灵火',sentinel:'召唤雷塔',mend:'群体治愈',barrier:'守护结界',
    bearing:'精密轴承',optic:'瞄准棱镜',sealRing:'耐寒胶圈',hawser:'绞盘钢索',
    wolfBell:'雪原铜铃',barometer:'极光气压计',conch:'玫瑰海螺',portLamp:'七号码头提灯',
    pelt:'兽皮',fang:'兽牙',plume:'翎羽',carapace:'蟹甲',scrap:'废零件',lacquer:'漆皮',wire:'旧线圈',
    wood:'木材',stone:'石材',iron:'铁片',block:'草土块',seed:'萝卜种子',spore:'心心草种子',turnip:'白萝卜',herb:'心心草',
    sulfurSeed:'硝磺草种子',sulfur:'硝磺',powder:'火药',ammo:'简易弹丸',shell:'简易霰弹子弹',
    med:'药膏',core:'精密核心',brassKey:'黄铜钥匙',pass:'港区通行证',blueprint:'易燃易爆物质妥善存储方案书',lens:'聚光镜片',weatherLog:'风暴档案',portLog:'封存航线图',quarantineLog:'隔离记录',
    canvasPack:'帆布行囊',trailPack:'轻行背包',surveyPack:'科考背包',
    helmet:'勘探头盔',armor:'防护甲',sword:'短剑',pick:'采掘镐',carry:'搬运',hoe:'锄头',hammer:'建造锤',water:'洒水壶',terraform:'环境改造枪',fishingRod:'鱼竿',
    cabin:'木屋',largeCabin:'大木屋',workshop:'工坊',tower:'灯塔',factory:'枪械厂',greenhouse:'温室',lamp:'路灯',fence:'木栅栏',sofa:'沙发',chair:'椅子',bench:'长椅',sign:'路牌',boat:'渡船',dock:'码头',
    pineSeed:'松树种子',appleSeed:'苹果树种子',bushSeed:'灌木种子',apple:'苹果树',rock:'石块',ore:'矿石',pine:'松树',bush:'灌木',
    axe:'采集',map:'航海图',bag:'背包',shirt:'衣橱',people:'岛民'
  };
  const materialCost=base=>Object.fromEntries(Object.entries(base).map(([k,n])=>[k,n*3]));
  const originalRecipes={
    warehouse:{wood:4,stone:2},
    oven:{stone:3,iron:2},cuttingBoard:{wood:2},pot:{iron:1},stove:{stone:2,iron:1},recipeStand:{wood:2},mill:{wood:1,stone:3},
    waterPurifier:{wood:1,stone:2,iron:1},quarry:{wood:4,stone:2,iron:1},lumberyard:{wood:2,stone:4,iron:1},
    cabin:{wood:10,stone:6},largeCabin:{wood:16,stone:8},workshop:{wood:6,stone:4},factory:{wood:8,iron:5,core:1},greenhouse:{wood:7,stone:4},
    gym:{wood:5,stone:3,iron:1},alchemy:{wood:4,stone:2},smithy:{wood:4,stone:6,iron:2},
    blastFurnace:{stone:8,iron:3},enchant:{stone:5,iron:2,core:1},market:{wood:5,stone:2,iron:1},armsMarket:{wood:6,stone:2,iron:4},supplyMarket:{wood:5,stone:3,iron:2},
    foodMarket:{wood:5,stone:2,iron:1},
    woodDoor:{wood:3},fence:{wood:1},fenceGate:{wood:2},lamp:{wood:1,iron:1},sofa:{wood:4},chair:{wood:1},bench:{wood:2},sign:{wood:1},tower:{stone:12,wood:6,core:1}
  };
  const recipes=Object.fromEntries(Object.entries(originalRecipes).map(([k,v])=>[k,materialCost(v)]));
  recipes.accessoryBench={wood:18,iron:12,steel:2};
  const buildGroups={
    家具:['sofa','chair','bench','lamp','sign'],
    厨房家具:['oven','cuttingBoard','pot','stove','recipeStand'],
    生产:['smithy','blastFurnace','factory','alchemy','enchant','accessoryBench','mill','waterPurifier','quarry','lumberyard'],
    设施:['warehouse','market','foodMarket','armsMarket','supplyMarket','greenhouse','gym','tower'],
    建筑:['cabin','largeCabin','workshop','woodDoor','fence','fenceGate']
  };
  // Each completed cycle produces one jug and one portion of salt. A full
  // water tank pauses filtration. Excess salt never blocks fresh water.
  const purifierCapacity=64,purifierInterval=3*60*1000;
  function purifierState(o,now=Date.now()){
    const elapsed=Math.max(0,now-(o.waterSince??now));
    const count=Math.min(purifierCapacity,Math.floor(elapsed/purifierInterval));
    // Both stores grow on the same clock. Only their difference needs saving.
    // Existing purifiers start with a portion of salt for each saved jug.
    const salt=Math.min(purifierCapacity,Math.max(0,count+(o.saltOffset??0)));
    const full=count===purifierCapacity;
    return {count,salt,full,remaining:full?0:purifierInterval-elapsed%purifierInterval}
  }
  function drainPurifier(o,n,now,salt=0){
    const state=purifierState(o,now);
    // Rebase on the actual capped amounts, discarding any overflow. Removing
    // only salt must never restart the water clock or release a full tank.
    o.saltOffset=(state.salt-salt)-(state.count-n);
    if(n)o.waterSince=Math.max(o.waterSince,now-purifierCapacity*purifierInterval)+n*purifierInterval
  }
  // Saved real-time timestamps also cover time offline. Neither opening a
  // menu nor loading an island credits stock to inventory or resets a tank.
  function purifierSupply(s,now=Date.now()){
    let count=0,salt=0,nextAt=Infinity;
    for(const o of s.objects||[])if(o.kind==='waterPurifier'&&o.waterSince!=null){
      const tank=purifierState(o,now);
      count+=tank.count;salt+=tank.salt;
      if(!tank.full)nextAt=Math.min(nextAt,now+tank.remaining)
    }
    return {count,salt,nextAt}
  }
  // Check the entire draw before changing a tank. Prefer the fullest store
  // of each ingredient. The caller commits only once all outputs fit.
  function planPurifierDraw(s,{waterJug=0,salt=0}){
    const now=Date.now(),sources=[];
    for(const o of s.objects||[])if(o.kind==='waterPurifier'&&o.waterSince!=null){
      const tank=purifierState(o,now);
      if(tank.count||tank.salt)sources.push({o,tank,water:0,salt:0})
    }
    function reserve(key,field,amount){
      if(!amount)return true;
      sources.sort((a,b)=>b.tank[key]-a.tank[key]);
      for(const source of sources){
        source[field]=Math.min(amount,source.tank[key]);
        amount-=source[field];
        if(!amount)return true
      }
      return false
    }
    if(!reserve('count','water',waterJug)||!reserve('salt','salt',salt))return null;
    return ()=>{for(const {o,water,salt} of sources)if(water||salt)drainPurifier(o,water,now,salt)}
  }
  // A completed cycle always gives one main item. Bonus weights are
  // percentages within the loot pool, conditional on a successful roll.
  const worksiteRecipes={
    quarry:{main:'stone',tool:'pick',bonuses:{ironOre:65,sulfur:25,magicCrystal:10}},
    lumberyard:{main:'wood',tool:'axe',bonuses:{pineSeed:35,appleSeed:20,bushSeed:20,appleFruit:15,honey:10}}
  };
  const siteCapacity=256,siteInterval=3*60*1000,siteBonusChance=1/8;
  const isWorksite=kind=>Object.hasOwn(worksiteRecipes,kind);
  function worksites(s){
    const sites=s.objects.filter(o=>isWorksite(o.kind));
    let last=s.lastSite||0;
    for(const o of sites)if(o.site>last)last=o.site;
    // An imported island can already be at the highest valid ID.
    let used;
    for(const o of sites)if(!o.site){
      if(last>=999999999){
        used=new Set(sites.map(site=>site.site));
        last=0
      }
      while(used?.has(last+1))last++;
      o.site=++last
    }
    if(last)s.lastSite=last;
    return sites
  }
  const siteWorker=(s,o)=>o?.site&&s.friends.find(f=>f.job===o.kind&&f.site===o.site);
  const siteElapsed=(o,now)=>(o.workProgress||0)+(o.workSince==null?0:Math.max(0,now-o.workSince));
  function siteFull(o,now=Date.now()){
    const {main}=worksiteRecipes[o.kind];
    return siteElapsed(o,now)>=(siteCapacity-(o.siteStock?.[main]||0))*siteInterval
  }
  // The interaction prompt can ask every frame. Preview the same sequence
  // until the next production cycle, without advancing the saved seed.
  const siteRollCache=new WeakMap();
  function siteRolls(o,cycles){
    const start=o.siteSeed??0,cached=siteRollCache.get(o);
    if(cached&&cached.start===start&&cached.cycles===cycles)return cached;
    const pool=Object.entries(worksiteRecipes[o.kind].bonuses),extra={};
    let seed=start;
    for(let i=0;i<cycles;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const roll=seed/4294967296;
      if(roll>=siteBonusChance)continue;
      let pick=roll/siteBonusChance*100;
      for(const [k,weight] of pool){
        if(pick<weight){extra[k]=(extra[k]||0)+1;break}
        pick-=weight
      }
    }
    const result={start,cycles,seed,extra};
    siteRollCache.set(o,result);
    return result
  }
  function siteState(o,now=Date.now()){
    const {main,bonuses}=worksiteRecipes[o.kind];
    const elapsed=siteElapsed(o,now),stock=o.siteStock||{};
    const made=Math.min(siteCapacity-(stock[main]||0),Math.floor(elapsed/siteInterval));
    const count=(stock[main]||0)+made,full=count===siteCapacity,goods={[main]:count};
    // Finish a partially earned guaranteed eighth item from an old save.
    const phase=o.sitePhase||0,legacy=phase?Math.min(made,8-phase):0;
    const {seed,extra}=siteRolls(o,made-legacy);
    for(const k in bonuses){
      const promised=phase+legacy===8&&k===(o.kind==='quarry'?'ironOre':'pineSeed');
      const n=(stock[k]||0)+(extra[k]||0)+Number(promised);
      if(n)goods[k]=Math.min(siteCapacity,n)
    }
    return {goods,seed,phase:(phase+legacy)%8,full,
      remaining:full?0:siteInterval-elapsed%siteInterval}
  }
  function settleSite(o,working,now,taken={}){
    const {goods,phase,seed,full,remaining}=siteState(o,now);
    for(const k of Object.keys(goods))goods[k]-=taken[k]||0;
    if(phase)o.sitePhase=phase;else delete o.sitePhase;
    o.siteSeed=o.siteSeed==null&&o.workSince==null?Math.floor(Math.random()*4294967296):seed;
    o.siteStock=goods;o.workProgress=full?0:siteInterval-remaining;
    if(working)o.workSince=now;
    else delete o.workSince
  }
  function siteDescription(kind){
    const {main,bonuses}=worksiteRecipes[kind];
    const items=Object.keys(bonuses).map(k=>db[k]);
    return '指派 1 名居民，每 '+siteInterval/60000+' 分钟产 1 份'+db[main]+'，有 '+siteBonusChance*100+'% 的概率额外获得 1 份'+items.slice(0,-1).join('、')+'或'+items.at(-1)+'。离线也生产，'+db[main]+'存满 '+siteCapacity+' 份后暂停。'
  }
  const gymMultipliers=[1,2,3,5,8,12,20,32,64,128],maxGymLevel=gymMultipliers.length;
  // Each row branches from an island level. Expanding makes the row available
  // for research, but never pays for a building or teaches its recipes.
  const islandLevels=[
    {cost:{},nodes:{
      warehouse:[{wood:1},'存放 120 格物品。相邻仓库相连，可自动补足建造和制作材料。'],
      smithy:[{wood:1,stone:1},'研究冶铁、近战武器和弓弩，制作铁片与木炭。'],
      alchemy:[{herb:1},'制作药膏，研究并调配恢复药水、石肤药水和剧毒药水。'],
      fence:[{wood:1},'围出庭院或房间，留一格空位可以装门。'],
      cuttingBoard:[{wood:1},'铺着厚木砧板的备菜台，可放在大木屋内或户外。'],
      chair:[{wood:1},'放在屋内或户外，靠近按 F 可以休息。']
    }},
    {cost:{wood:6,stone:4},nodes:{
      market:[{wood:2,stone:1},'每座站需单独指派一名居民值守，可出售战利品、购买补给。'],
      foodMarket:[{wood:2,stone:1},'指派一名居民看店，购买面粉、牛奶、鸡蛋等食材，以及盐和香料。每天零点补货。'],
      waterPurifier:[{stone:2},'建在户外。现实时间每 '+purifierInterval/60000+' 分钟产 1 壶清水和 1 份盐，可存 '+purifierCapacity+' 壶清水和 '+purifierCapacity+' 份盐。水满暂停，离线计时。厨房可直接用盐和水，磨盘和炼药桌可直接用水。'],
      quarry:[{wood:2,iron:1},siteDescription('quarry')],
      lumberyard:[{stone:2,iron:1},siteDescription('lumberyard')],
      recipeStand:[{wood:1},'靠近按 F 翻阅食谱，查看收集进度和每道料理的做法。'],
      armsMarket:[{wood:3,iron:2},'每天上架 4 种武器、1 件护具和 1 个背包，也收购闲置装备。需指派店员。'],
      supplyMarket:[{wood:3,iron:1},'指派一名居民值守，每天从药品、特殊弹药和野外装备中抽取 6 种上架。'],
      factory:[{blueprint:1},'研究和制作火药、弹药与枪械。','这本方案书收在雪松哨站军械库的保险柜里。'],
      blastFurnace:[{blastPlan:1},'用 2 份铁料和 1 木炭炼成 1 精钢。优先使用铁矿，不足时用铁片补齐。','搜查普通容器、补给柜和重装守卫残骸有机会找到这本书。'],
      accessoryBench:[{iron:5,wire:2},'装配饰品、强化配方。使用饰品图纸后才会显示对应配方。','搜查容器和敌人残骸可获得旧线圈。精钢可在高炉冶炼。'],
      woodDoor:[{wood:2},'装在围墙的空位，关门可以遮光。'],
      fenceGate:[{wood:1},'可以透光的门，靠近按 F 开关。']
    }},
    {cost:{wood:9,stone:6,core:1},nodes:{
      greenhouse:[{lens:1},'使全岛浇过水的作物生长速度提高 70%。','在旧港维修船坞寻找镜片。护士站或货运办公室有通行证。'],
      gym:[{stone:2},'生命、魔力、体力上限各可升至 '+maxGymLevel+' 级。还能提升短剑伤害和体力恢复速度。'],
      lamp:[{iron:1},'夜间照亮道路和周围的设施。'],
      stove:[{stone:2},'灶台上可以放一口煮锅。拿起煮锅，点灶台即可放上去。'],
      pot:[{iron:1},'带锅盖的煮锅。建造或搬运时，点击灶台或地面放置。放在灶台上可以煮制和油炸。'],
      mill:[{stone:2},'建在户外平地上。小麦磨面粉，生大豆加清水磨豆浆，烤大豆榨油并产出豆粕。'],
      sign:[{wood:1},'标记道路，靠近按 F 查看航行手册。'],
      bench:[{wood:2},'在路边或庭院设置休息处。']
    }},
    {cost:{wood:12,stone:8,core:2},nodes:{
      enchant:[{stone:3,iron:1},'研究魔法书、法杖与法术。'],
      tower:[{stone:3,wood:2},'照亮海岸，靠近按 F 在航线科技树提交档案、解锁地图。'],
      workshop:[{wood:2,stone:1},'研究环境改造枪和地表外观。'],
      oven:[{stone:2,iron:1},'可放在大木屋内或户外的烤箱。'],
      sofa:[{wood:2},'布置客厅，靠近按 F 可以休息。']
    }}
  ];
  // Later levels follow the same expansion cost progression.
  for(let level=islandLevels.length;level<=12;level++){
    islandLevels.push({cost:{wood:3*(level+1),stone:2*(level+1),core:level-1},nodes:{}})
  }
  islandLevels[5].nodes.largeCabin=[{wood:4,stone:2},'占地 9×7 格，室内 7×5 格。进屋后在工作台按 F 管理岛民、研究科技。'];
  const cabinNodes={};
  for(const [level,row] of islandLevels.entries()){
    for(const [k,[cost,effect,hint]] of Object.entries(row.nodes)){
      cabinNodes[k]={name:db[k],icon:'house',requires:null,level,cost,effect,hint}
    }
  }
  cabinNodes.foodMarket.requires=cabinNodes.armsMarket.requires=cabinNodes.supplyMarket.requires='market';
  cabinNodes.largeCabin.requires='cabin';
  const buildingPlans={lens:'greenhouse'};
  const buildLock=(s,k)=>knows(s,k)?'':'请在木屋科技树解锁'+db[k];
  // spore/herb are the basic herb in saves, recipes and map templates.
  // Even a crop grown entirely under the greenhouse bonus takes 30 minutes.
  const greenhouseRate=1.7,cropTime=30*60*greenhouseRate;
  const saplings={pineSeed:'pine',appleSeed:'apple',bushSeed:'bush'};
  const isSapling=k=>Object.values(saplings).includes(k);
  const crops={seed:'turnip',snakeSeed:'snakeGrass',spore:'herb',wireSeed:'softWire',sulfurSeed:'sulfur',cottonSeed:'cotton',wheatSeed:'wheat',cabbageSeed:'cabbage',soybeanSeed:'soybean',...saplings};
  const seedChoices=s=>Object.keys(crops).filter(k=>k==='seed'||k==='spore'||available(s,k)>0);
  const rescueChance=.15;
  const restraints={suspended:'放下并解绳',caged:'开笼并解绳',seated:'解开绳索'};
  const poses=Object.keys(restraints);
  const herbalist=1; // 芽芽, a built-in resident. Player outfits don't count.
  const hasHerbalist=s=>s.friends.some(f=>f.id===herbalist);
  const cartridges=['ammo','shell'];
  const seedFor=Object.fromEntries(Object.entries(crops).map(([k,v])=>[v,k]));
  const poison={type:'alchemy',damage:5,seconds:5};
  const poisonText='每秒受到 '+poison.damage+' 点毒伤害（炼金），持续 '+poison.seconds+' 秒。重复中毒刷新时间，不叠加。';
  // Order also controls the next arrow shown in the HUD.
  const arrows={blastArrow:10,poisonIronArrow:10,poisonStoneArrow:4,ironArrow:10,stoneArrow:4};
  const arrowOrder=Object.keys(arrows);
  const count={knife:6,poisonKnife:6,poisonStoneArrow:12,poisonIronArrow:12,stoneArrow:12,ironArrow:12,ammo:24,shell:8};
  const hidden=['wildCrossbow','fanbow','rapier','greatsword','shell','rifle','longbow',
    'dagger','spear','glaive','trident','halberd','maul','mace','greataxe','anchor'];
  // Finished equipment and the plans that teach it are separate rewards.
  const accessories={
    hunterRing:{name:'猎人的扳指',source:'猎人木屋 · 猎具柜',make:{iron:3,fang:2,plume:1},
      description:'弓弩蓄满后 0.3 秒内发射，箭可穿透首个敌人，对第二个目标造成 70% 伤害。'},
    climbClip:{name:'磨损的登山扣',source:'登山队 · 远足背包',make:{iron:4,wire:2,pelt:1},
      description:'翻滚结束后 2 秒内首次攻击命中，恢复 12 点体力。'},
    rescueWhistle:{name:'搜救队的口哨',source:'搜救队装备柜',make:{iron:3,wood:3,wire:2},
      description:'在小地图上标记 15 格内藏有稀有或更高品质物品的未搜查容器。'},
    captainTassel:{name:'哨长的剑穗',source:'哨长的保险柜',make:{steel:2,pelt:2,wire:2},
      description:'近战命中使下一击近战伤害提高 5%，最多叠加 5 层。2 秒内未再次命中则清空。'},
    pocketHeater:{name:'尚有余温的怀炉',source:'低温药柜',make:{iron:5,charcoal:4,sealRing:1},
      description:'生命降至 30% 以下时，在 5 秒内恢复 30 点生命。冷却 60 秒。'},
    frostPupil:{name:'「霜眼」的瞳孔',boss:'frostEye',make:{core:1,castingCore:2,magicCrystal:3},
      description:'累计消耗 40 点魔力后，下一次攻击法术命中时冻结周围 3 格内的敌人 1.5 秒，首领为 0.3 秒。'},
    slowWatch:{name:'慢了一秒的怀表',source:'旧钟表店 · 修表台',make:{iron:4,bearing:1,wire:2},
      description:'翻滚时保留近战连招，落地后 1 秒内可接续下一段。'},
    nursePin:{name:'护士的胸针',source:'护士站 · 护理推车',make:{iron:3,herb:4,med:2},
      description:'治疗道具的溢出治疗转化为护盾，最多 35 点，持续 30 秒。'},
    boatTicket:{name:'最后一班船票',source:'船长室 · 航海档案柜',make:{wood:3,hawser:1,lacquer:2},
      description:'开始撤离时，为撤离区内的自己和队友提供 40 点护盾，持续 4 秒。每次远征限一次。'},
    beaconLens:{name:'灯塔守望者的单片镜',source:'灯塔维修台',make:{iron:4,optic:1,wire:2},
      description:'枪械停火 1.5 秒后，下一发伤害提高 35%，不受瞄准偏移影响。'},
    sampleVial:{name:'封存的试剂瓶',source:'无菌柜',make:{iron:3,poisonPotion:1,carapace:2},
      description:'对中毒目标的直接伤害提高 20%。中毒敌人死亡时将毒素传给 2 格内的敌人。'},
    brokenCuffs:{name:'「典狱长」的断铐',boss:'warden',make:{steel:3,core:1,hawser:2},
      description:'每受敌人攻击 3 次，释放冲击波，对周围 3 格内的敌人造成 60 点伤害并击退。冷却 12 秒。'},
    knifeBadge:{name:'小刀胸挂',source:'靶场器械库 · 装备柜',make:{iron:4,pelt:2,scrap:2},
      description:'飞刀类武器的投掷频率提高 25%。'},
    dialLaces:{name:'旋钮鞋带',source:'裁缝铺 · 布料橱',make:{iron:2,bearing:1,wire:2},
      description:'移动速度提高 8%。'},
    runShoes:{name:'疾走鞋',source:'高山观测站 · 救援背包',make:{pelt:3,sealRing:1,wire:2},
      description:'持续移动 2 秒后奔跑，移速提高 20%。转向、翻滚保留奔跑，停下超过 0.5 秒退出。'},
    luxPendant:{name:'奢华吊坠',source:'珠宝行 · 珠宝保险柜',make:{steel:2,magicCrystal:3,lacquer:3},
      description:'法术消耗的魔力减少 20%。'},
    mageSeal:{name:'入门法师印章',source:'旧图书室 · 借阅卡柜',make:{wood:4,castingCore:1,magicCrystal:1},
      description:'魔力恢复速度提高 15%。'},
    goldElixir:{name:'黄金国永生药',stage:2,boss:'goldLord',exclusive:true,make:{goldIngot:8,magicCrystal:3,elixir:1},
      description:'攻击命中时有 25% 概率施加 1 层黄金诅咒。每层降低目标 2% 攻速和移速，最多 20 层。受咒生物死亡时掉落巫诅之金。'},
    dialRunShoes:{name:'旋钮疾走鞋',source:'峡谷搜救包',make:{dialLaces:1,runShoes:1},
      description:'移动速度提高 8%。持续移动 2 秒后奔跑，移速再提高 20%。转向、翻滚保留奔跑，停下超过 0.5 秒退出。'},
    toxinBelt:{name:'浸毒刀带',source:'药房 · 药柜',make:{pelt:2,wire:1,poisonPotion:1},
      description:'投掷飞刀类武器时，每把独立有 10% 概率附带剧毒。已有剧毒的飞刀保留原效果。'},
    knifeStrap:{name:'飞刀绑带',source:'驻军营房 · 装备柜',make:{pelt:2,iron:3,wire:2},
      description:'飞刀类武器每次向左右各追加一把同品质飞刀，不额外消耗库存。'},
    knifeMaster:{name:'暗器大师',source:'值班室 · 装备柜',make:{knifeStrap:1,knifeBadge:1},
      description:'飞刀类武器投掷频率提高 25%。每次向左右各追加一把同品质飞刀，不额外消耗库存。'},
    lethalBelt:{name:'致命毒刀带',source:'密封药柜',make:{sampleVial:1,toxinBelt:1},
      description:'飞刀类武器每把独立有 10% 概率附带剧毒，对中毒目标的直接伤害提高 20%。中毒敌人死亡时将毒素传给 2 格内的敌人。'}
  };
  const accessoryIds=Object.keys(accessories);
  const isAccessory=k=>Object.hasOwn(accessories,k);
  const weaponPlans=hidden.map(k=>k+'Plan'),accessoryPlans=accessoryIds.map(k=>k+'Plan');
  hidden.push(...accessoryIds);
  const diagrams=[...weaponPlans,...accessoryPlans];
  // A trophy and its blueprint are exclusive to their boss, even on a higher-stage voyage.
  const crateGear=hidden.filter(k=>!accessories[k]?.exclusive);
  const tradePlans=crateGear.map(k=>k+'Plan');
  const affixes={};
  for(const [id,name,min,max,unit='%'] of [
    ['hp','生命上限',3,8,''],['energy','体力上限',3,8,''],['mana','魔力上限',3,8,''],
    ['melee','近战伤害',2,5],['ranged','远程伤害',2,5],['magic','法术伤害',2,5],
    ['haste','攻击速度',1,3],['speed','移动速度',1,3],['energyRegen','体力恢复速度',3,6],
    ['manaRegen','魔力恢复速度',3,6],['defense','减伤',1,2,' 点'],['healing','治疗效果',3,6],
    ['load','负重上限',500,1500,'kg'],['conserve','武器耐久节省概率',2,5],['search','搜索速度',4,8],
    ['physical','物理伤害',2,5],['alchemy','炼金伤害',2,5]
  ])affixes[id]={name,min,max,unit};
  // Only the six worn instances contribute. Equipped items retain the same rolls on every move.
  function hasAccessory(pack,k){
    const slots=pack?.accessories;
    if(slots)for(const slot in slots)if(slots[slot].k===k)return true;
    return false
  }
  function bonus(pack,stat){
    const slots=pack?.accessories;
    let value=0;
    if(slots)for(const slot in slots)for(const a of slots[slot].affixes)if(a.stat===stat)value+=a.value;
    return value
  }
  const breadBonus=window.Cooking?.recipes.bread.buff.energy??20,hasBread=owner=>owner?.breadBuff===true;
  const validDish=d=>!!window.Cooking?.valid(d);
  // Both legacy save fields represent the same single food slot.
  const breadMeal=Object.freeze({recipe:'bread'});
  const activeFood=owner=>owner?.dishBuff??(hasBread(owner)?breadMeal:null);
  function setFood(owner,meal){
    if(meal&&meal!==breadMeal&&!validDish(meal))return false;
    delete owner.breadBuff;
    delete owner.dishBuff;
    if(meal===breadMeal)owner.breadBuff=true;
    else if(meal)owner.dishBuff=meal;
    return true
  }
  const noFood={energy:0,hp:0,mana:0,regen:0,damage:0},plainBread={...noFood,energy:breadBonus};
  const mealStats=new WeakMap([[breadMeal,plainBread]]);
  function foodBonus(owner){
    const meal=activeFood(owner);
    if(!meal)return noFood;
    if(!mealStats.has(meal)){
      if(!validDish(meal))return noFood;
      mealStats.set(meal,Cooking.bonus(meal))
    }
    return mealStats.get(meal)
  }
  const wards={ticketWard:{seconds:4,cap:40},pinWard:{seconds:30,cap:35}};
  function addWard(p,id,value){
    if(!(value>0))return;
    // Use the short-lived evacuation ward first, without resetting the nurse pin's timer.
    const {seconds,cap}=wards[id];
    p[id]=Math.min(cap,(p[id]||0)+value);
    p[id+'Time']=seconds;
    p.ward=(p.pinWard||0)+(p.ticketWard||0)
  }
  function tickWard(p,dt){
    if(!p.ward)return;
    for(const id in wards)if(p[id]&&(p[id+'Time']-=dt)<=1e-8)p[id]=0;
    p.ward=(p.pinWard||0)+(p.ticketWard||0)
  }
  function absorbWard(p,damage){
    if(!p.ward)return damage;
    for(const id in wards)if(p[id]){
      const used=Math.min(p[id],damage);
      p[id]-=used;damage-=used;p.ward-=used
    }
    return damage
  }
  const scrollSpells=['frost','lightning','wisp','sentinel','mend','barrier','slime','haste'];
  const hiddenSpells=Object.fromEntries(scrollSpells.map(k=>[k,k+'Scroll']));
  for(const k of scrollSpells)db[hiddenSpells[k]]=db[k]+'卷轴';
  const scrolls=Object.values(hiddenSpells);
  const diagramFor={...Object.fromEntries(hidden.map(k=>[k,k+'Plan'])),...hiddenSpells};
  const diagramTargets=Object.fromEntries(Object.entries(diagramFor).map(([k,id])=>[id,k]));
  // Permanent lighthouse research is separate from consumable recipe diagrams.
  const routeItems=['weatherLog','portLog','goldChart'];
  const storyRoutes=['timberland','windfarm','whitebay'];
  const charted=(s,id)=>!!s?.blueprints?.includes(id);
  const storyOpen=s=>charted(s,'weatherLog')&&charted(s,'portLog');
  const diagramKnown=(s,id)=>routeItems.includes(id)?charted(s,id):knows(s,diagramTargets[id]);
  const isDiagram=id=>diagrams.includes(id);
  const routeLock=(map,s,partner)=>{
    if(!storyRoutes.includes(map.id)&&map.id!=='goldrealm')return '';
    if(!storyOpen(s))return '请在家园灯塔提交风暴档案和封存航线图';
    if(partner&&!storyOpen(partner))return '同行好友尚未在灯塔开通第二阶段航线';
    if(map.id!=='goldrealm')return '';
    if(!charted(s,'goldChart'))return '请在家园灯塔提交黄金乡航线图纸';
    if(partner&&!charted(partner,'goldChart'))return '同行好友尚未在灯塔开通黄金乡';
    return ''
  };
  const forgeLoot=['ironOre','stoneArrow','wood','wireSeed','blastPlan',...hidden];
  const bossDiagramChance=.0448;
  const armory={};
  function weapon(branch,id,name,study,make,size,damage,delay,reach,mechanics){
    db[id]=name;
    armory[id]={branch,requires:'furnace',study,make,size,damage,delay,reach,...mechanics};
    if(branch==='枪械')armory[id].ammo=id==='shotgun'?'shell':'ammo'
  }
  const shot=(speed,kick=0,pellets=1,spread=0)=>({speed,kick,pellets,spread});
  weapon('投掷','knife','飞刀',{iron:1},{iron:2,wood:1},[2,1,70],19,.31,5.8,shot(14));
  db.poisonKnife='淬毒飞刀';
  armory.poisonKnife={...armory.knife,poison:true,requires:'knife',study:{poisonPotion:1},make:{...armory.knife.make,poisonPotion:1}};
  weapon('弓弩','bow','猎弓',{wood:2},{wood:4,herb:1},[3,2,1300],27,.57,8.2,shot(12.075));
  weapon('弓弩','crossbow','弩',{iron:3,wood:3},{iron:3,wood:4,core:1},[3,2,1950],56,.83,10,shot(17));
  weapon('弓弩','wildCrossbow','野人弩',{wood:3,softWire:1},{wood:5,iron:2,fiber:1},[3,2,2160],82,.94,11,shot(19));
  weapon('弓弩','longbow','紫杉长弓',{wood:4,herb:2},{wood:7,iron:2,herb:2},[4,2,1800],68,1.02,12,shot(23));
  weapon('弓弩','fanbow','三羽短弓',{wood:3,softWire:1},{wood:6,iron:1,fiber:1},[3,2,1550],22,.71,7,shot(13.8,0,3,.16));
  weapon('枪械','gun','左轮',{iron:2},{iron:4,wood:2},[2,2,1650],25,.26,8.6,shot(16,.48));
  weapon('枪械','carbine','卡宾枪',{iron:3,wood:2},{iron:6,wood:3,core:1},[3,2,2450],18,.145,9,shot(19,.36));
  weapon('枪械','shotgun','短管霰弹枪',{iron:4,stone:3},{iron:6,wood:4},[3,2,2900],19,.89,5.5,shot(14,1.2,5,.105));
  weapon('枪械','rifle','鹰眼步枪',{iron:4,core:1},{iron:8,wood:4,core:1},[4,2,3300],92,1.14,13,shot(27,.98));
  weapon('刀剑','saber','精钢长刀',{steel:1,wood:1},{steel:2,wood:2},[3,1,1650],36,.34,2.15);
  weapon('刀剑','dagger','月牙匕首',{iron:2},{iron:3,wood:1},[2,1,560],23,.215,1.32);
  weapon('刀剑','rapier','银质细剑',{iron:1,herb:1},{steel:2,wood:2},[3,1,1180],43,.41,2.58);
  weapon('刀剑','greatsword','浪潮阔剑',{stone:4,iron:1},{steel:3,wood:3,core:1},[4,2,3150],83,.92,2.38);
  weapon('长柄武器','spear','白蜡长枪',{wood:3,iron:1},{wood:5,iron:2},[4,1,1750],40,.48,3.24);
  weapon('长柄武器','glaive','偃月刀',{wood:4,stone:2},{wood:5,iron:5},[4,2,2650],53,.69,2.86);
  weapon('长柄武器','trident','三叉戟',{iron:3,herb:2},{wood:4,iron:6},[4,2,2400],57,.65,2.94);
  weapon('长柄武器','halberd','破阵戟',{wood:4,core:1},{wood:5,iron:6,core:1},[4,2,3050],71,.86,2.83);
  weapon('重武器','maul','破岩重锤',{iron:3,stone:3},{iron:4,stone:5,wood:2},[3,2,3200],65,.87,1.91);
  weapon('重武器','mace','铆钉战棍',{stone:3,iron:2},{iron:4,wood:3},[3,1,2120],48,.52,1.84);
  weapon('重武器','greataxe','双刃战斧',{iron:4,wood:3},{iron:7,wood:4},[3,2,3500],79,.96,2.33);
  weapon('重武器','anchor','沉重船锚',{stone:5,core:1},{iron:8,stone:5,core:1},[4,2,4300],110,1.24,2.42);
  for(const k of hidden){
    if(isAccessory(k))db[k]=accessories[k].name;
    db[k+'Plan']=db[k]+'图纸'
  }
  for(const [k,parent] of Object.entries({
    bow:'stoneArrow',crossbow:'stoneArrow',longbow:['bow','fiber'],wildCrossbow:'fiber',fanbow:'fiber',
    gun:'ammo',carbine:'ammo',shotgun:'shell',rifle:'carbine',
    saber:'sword',rapier:'blastFurnace',greatsword:'blastFurnace'
  }))armory[k].requires=parent;
  const casters=['magicBook','staff'];
  const weapons=['sword',...Object.keys(armory),...casters];
  // 攻击距离、武器类别、持握方式、具体类型。标签独立于科技树分支和战斗数值。
  const weaponTags={
    sword:       ['近战','冷兵器','单手','匕首'],
    dagger:      ['近战','冷兵器','单手','匕首'],
    saber:       ['近战','冷兵器','单手','长刀'],
    rapier:      ['近战','冷兵器','单手','细剑'],
    greatsword:  ['近战','冷兵器','双手','阔剑'],
    spear:       ['近战','冷兵器','双手','长枪'],
    glaive:      ['近战','冷兵器','双手','长柄刀'],
    trident:     ['近战','冷兵器','双手','三叉戟'],
    halberd:     ['近战','冷兵器','双手','戟'],
    maul:        ['近战','冷兵器','双手','重锤'],
    mace:        ['近战','冷兵器','单手','战棍'],
    greataxe:    ['近战','冷兵器','双手','战斧'],
    anchor:      ['近战','冷兵器','双手','船锚'],
    poisonKnife: ['远程','冷兵器','单手','飞刀'],
    knife:       ['远程','冷兵器','单手','飞刀'],
    bow:         ['远程','冷兵器','双手','弓'],
    longbow:     ['远程','冷兵器','双手','弓'],
    fanbow:      ['远程','冷兵器','双手','弓'],
    crossbow:    ['远程','冷兵器','双手','弩'],
    wildCrossbow:['远程','冷兵器','双手','弩'],
    gun:         ['远程','热兵器','单手','手枪'],
    carbine:     ['远程','热兵器','双手','步枪'],
    rifle:       ['远程','热兵器','双手','步枪'],
    shotgun:     ['远程','热兵器','双手','霰弹枪'],
    magicBook:   ['远程','法器','双手','魔法书'],
    staff:       ['远程','法器','单手','法杖']
  };
  // The fourth catalogue tag identifies the weapon type across equipment, inventory and combat.
  const isKnife=k=>weaponTags[k]?.[3]==='飞刀';
  const attacks=Object.fromEntries([...weapons,'unarmed'].map(k=>[k,AttackAnimations.resolve(k,weaponTags[k])]));
  const isCombatTool=k=>k==='unarmed'||weapons.includes(k);
  const mana={max:100,regen:4,potion:60};
  const stoneSkinDefense=5;
  const salve={capacity:100,rate:15};
  const potions=['elixir','poisonPotion','vigor','stoneSkin','manaPotion'];
  const medicines=new Set(['med',...potions,'traumaKit','stimulant','adrenaline']);
  // Keep one medicine per newly generated source. Base loot precedes bonus
  // rolls, so an event cannot replace the medicine already in a container.
  function limitMedicineLoot(loot){
    let found=false;
    for(const k of Object.keys(loot)){
      if(!medicines.has(k)||!(loot[k]>0))continue;
      if(found)delete loot[k];
      else{loot[k]=1;found=true}
    }
  }
  const repairBox=(name,repairSlot,target)=>({
    name,repairSlot,maxDurability:100,price:100,limit:2,rank:2,g:600,
    description:'在家园或远征时修理'+target+'。装备品质越高，修复同等耐久消耗越多。随时可停，余量留到下次。'
  });
  const fieldGoods={
    traumaKit:{name:'军用急救包',price:25,rank:2,g:350,description:'5 秒内逐渐恢复 100 点生命。'},
    stimulant:{name:'兴奋剂',price:30,rank:2,g:100,description:'30 秒内移速提高 25%，体力恢复速度提高 50%。'},
    adrenaline:{name:'肾上腺素',price:45,rank:3,g:100,description:'20 秒内免疫减速，攻击速度提高 30%。'},
    armorRound:{name:'穿甲弹',price:40,n:20,rank:2,g:24,auto:true,description:'左轮、卡宾枪和步枪优先装填。对重甲机械和首领额外造成 60% 伤害。'},
    blastArrow:{name:'高爆箭',price:35,n:10,rank:2,g:45,auto:true,splash:26,
      get description(){return '弓弩优先装填。命中时波及 1.8 格内的其他敌人，基础物理伤害 '+this.splash+' 点。'}},
    repairKit:repairBox('便携武器维修箱','weapon','手持武器'),
    helmetRepairKit:repairBox('便携头盔维修箱','head','戴着的头盔'),
    armorRepairKit:repairBox('便携盔甲维修箱','body','穿着的盔甲'),
    flare:{name:'信号弹',price:80,rank:3,g:150,description:'在室外召唤空投，8 秒后送达。附近敌人会被引来。'},
    beacon:{name:'应急撤离信标',price:150,rank:3,g:450,description:'在紧邻外海的岸边或栈桥部署 45 秒撤离区。全队到齐后按 F，守住 2.5 秒撤离。'},
    balloon:{name:'物资回收气球',price:120,rank:3,g:300,description:'在室外选中背包里的战利品，点击「气球回收」。最多送回 3 件，阵亡也可取回。'}
  };
  for(const [k,v] of Object.entries(fieldGoods))db[k]=v.name;
  const foodGoods={
    waterJug:{name:'清水',price:1,g:250,text:'和面、磨豆浆、酿药时能直接用海水净化器里的清水，也可在食品售货铺购买。'},
    milk:{name:'牛奶',price:3,g:200,text:'装在玻璃瓶里的鲜奶，入口带着淡淡的甜香。'},
    egg:{name:'鸡蛋',price:2,g:60,text:'浅褐色的蛋壳里藏着一颗金黄的蛋黄。'},
    butter:{name:'黄油',price:4,g:80,text:'用油纸包好的奶黄色方块，遇热就会融化。'},
    strawberry:{name:'草莓',price:3,g:80,text:'一捧熟透的红草莓，果香浓郁。'},
    blueberry:{name:'蓝莓',price:3,g:80,text:'果皮上还带着一层薄薄的白霜，酸甜多汁。'},
    appleFruit:{name:db.appleFruit,price:3,g:150,text:'采集苹果树就能得到。红润的果皮下是清脆多汁的果肉。'},
    honey:{name:db.honey,price:4,g:100,text:'琥珀色的花蜜，舀起一勺能拉出细丝。'},
    cheese:{name:'奶酪',price:4,g:100,text:'切成三角的熟成奶酪，带着浓郁的奶香。'},
    tomato:{name:'番茄',price:2,g:150,text:'饱满的红番茄，切开就会流出酸甜的汁水。'},
    cabbage:{name:'白菜',price:2,g:250,text:'浅绿的叶片裹着脆嫩的白梗。可以切丝煮面，也能剁成菜糜包水饺。在农田里种白菜就能收获。'},
    porkChop:{name:'猪排',price:8,g:260,text:'一块厚切的无骨猪排，不能生吃。可以直接烤，搭配苹果片一起烤，或切片下锅煮。'},
    cookingOil:{name:'食用油',price:3,g:120,text:'磨盘压榨烤大豆可得，也可在食品售货铺购买。能炸豆腐块、鳕鱼排或鱿鱼圈。'},
    scallion:{name:'葱',price:1,g:15},
    ginger:{name:'姜',price:2,g:20},
    garlic:{name:'蒜',price:2,g:15},
    clove:{name:'丁香',price:3,g:5},
    starAnise:{name:'八角',price:3,g:5},
    salt:{name:'盐',price:1,g:20}
  };
  for(const k of window.Cooking?.spices||[])foodGoods[k].text=Cooking.spiceTip(k);
  for(const [k,v] of Object.entries(foodGoods))db[k]=v.name;
  Object.assign(db,window.Cooking?.intermediates);
  const supplies=['med','bread','dish',...weapons.filter(isKnife),'poisonStoneArrow','poisonIronArrow',...cartridges,'stoneArrow','ironArrow',...potions,...Object.keys(fieldGoods)];
  const spells=['pulse','fireball',...scrollSpells];
  const spellSlot=tool=>tool==='magicBook'?'bookSpell':'spell';
  const spellFor=(s,tool=s.weapon)=>s[spellSlot(tool)];
  const canCast=(s,k)=>spells.includes(k)&&knows(s,'magicBook')&&(k==='pulse'||knows(s,k)&&discoveredSkill(s,k));
  const magicLoot=['castingCore','magicCrystal',...scrolls];
  // The fixed grades used before armour rolls are reserved for old saves.
  const forgedGear={
    ironHelmet:{name:'铁头盔',slot:'head',g:1250,defense:2,legacyQuality:1,requires:'furnace',study:{iron:1},
      make:{iron:6,cotton:2},time:6000,bid:24,text:'帽檐下缝了一圈棉垫，跑起来也不磕眉骨。'},
    ironArmor:{name:'铁甲',slot:'body',g:3600,defense:3,legacyQuality:1,requires:'furnace',study:{iron:2},
      make:{iron:10,cotton:4},time:9000,bid:42,text:'一排排铁片铆在厚棉衬上，腰间留了弯身的余地。'},
    steelHelmet:{name:'精钢头盔',slot:'head',g:1450,defense:3,legacyQuality:2,requires:'ironHelmet',study:{steel:1},
      make:{steel:4,cotton:3},time:9000,bid:32,text:'护颊贴着棉衬，耳边的钢片上开了几道听孔。'},
    steelArmor:{name:'精钢甲',slot:'body',g:4100,defense:5,legacyQuality:2,requires:'ironArmor',study:{steel:2},
      make:{steel:7,cotton:5},time:14000,bid:56,text:'胸前的钢板锤出一道脊，底下垫了好几层棉。'}
  };
  const plans={
    flour:{wheat:1},soyMilk:{soybean:1},soyMeal:{roastedSoybeans:1},
    med:{herb:4,cotton:2},
    elixir:{turnip:2,herb:1},poisonPotion:{snakeGrass:2},vigor:{turnip:1,spore:2},stoneSkin:{herb:2,stone:3},manaPotion:{herb:2,spore:1},
    book:{wood:2,herb:1},magicBook:{book:1,herb:2},castingUnit:{castingCore:1,iron:1},staff:{wood:4,herb:2},
    powder:{sulfur:1},ammo:{powder:1,iron:1},shell:{powder:1,iron:2},
    charcoal:{wood:1},iron:{ironOre:1},steel:{ironOre:2,charcoal:1},collector:{wood:1,iron:8},
    stoneArrow:{wood:1,stone:1},poisonStoneArrow:{stoneArrow:12,poisonPotion:1},
    ironArrow:{wood:1,iron:1},poisonIronArrow:{ironArrow:12,poisonPotion:1},fiber:{softWire:2},sword:{iron:2,wood:2}
  };
  // Scroll spells are entries in the spellbook, never material research.
  const scrollSpell=(k,branch,effect)=>({name:db[k],icon:k,branch,effect,scroll:hiddenSpells[k],requires:null,cost:{}});
  // Cosmetic finishes belong to individual blocks, even in stacked columns.
  const finishKey=(x,z,y)=>x+','+z+','+y;
  const surfaces={
    grass:{skill:'surfaceGrass',name:'草地',cost:{block:1},effect:'铺上带有草丛和野花的草皮。'},
    sand:{skill:'surfaceSand',name:'沙地',cost:{block:1,stone:1},effect:'铺出浅金色的沙滩。'},
    rock:{skill:'surfaceStone',name:'岩石',cost:{stone:3},effect:'换成灰色岩面，适合山坡与石壁。'},
    path:{skill:'surfacePath',name:'土路',cost:{block:2},effect:'铺设与岛上小径相接的土路。'},
    paving:{skill:'surfacePaving',name:'石板路',cost:{stone:4},effect:'铺设切割整齐的石板。'},
    planks:{skill:'surfaceWood',name:'木板',cost:{wood:3},effect:'铺设带木纹的木板地面。'}
  };
  const shapes={
    full:{skill:'shapeFull',name:'完整方块',cost:{block:1},effect:'恢复完整方块，保留外观。'},
    stairs:{skill:'shapeStairs',name:'楼梯',cost:{block:2,stone:1},effect:'靠近你的一侧较低，换边可调整朝向。'},
    slab:{skill:'shapeSlab',name:'台阶',cost:{block:1,stone:1},effect:'将方块削低半格，做成平坦的台阶。'}
  };
  // Stair direction points uphill, independent of camera rotation.
  const stairDirs={stairsX:{dx:1,dz:0},stairsNX:{dx:-1,dz:0},stairsZ:{dx:0,dz:1},stairsNZ:{dx:0,dz:-1}};
  const workshopNodes={terraform:{name:db.terraform,icon:'terraform',requires:null,
    cost:{iron:2,wood:3,stone:2},effect:'加入家园工具栏，可研究各类地表外观。'}};
  for(const {skill,name,cost,effect} of Object.values(surfaces)){
    workshopNodes[skill]={name,icon:skill,cost,effect,requires:'terraform'}
  }
  workshopNodes.shaping={name:'塑造',icon:'shaping',requires:null,cost:{wood:2,stone:2,iron:1},
    effect:'在建造锤中选择塑造，改变方块形状。'};
  for(const {skill,name,cost,effect} of Object.values(shapes)){
    workshopNodes[skill]={name,icon:skill,cost,effect,requires:'shaping'}
  }
  workshopNodes.fishingRod={name:db.fishingRod,icon:'fishingRod',requires:null,cost:{wood:2,iron:1},
    effect:'加入家园工具栏。到岸边向水面抛竿，能钓到鱼、虾蟹、鱿鱼和章鱼。每次鱼获的大小和重量各不相同。'};
  const productionTrees=['smithy','factory','alchemy','enchant','workshop','accessoryBench'];
  // These stations unlock their recipe at the cabin and have no research tab.
  const directProduction={blastFurnace:'冶炼精钢',mill:'磨面粉、磨豆浆、榨油'};
  const trainingNode=(name,icon,stat,gain,cost)=>({name,icon,stat,gain,cost,effect:affixes[stat].name+' +'+gain});
  const trees={
    cabin:{name:'岛屿',icon:'house',nodes:cabinNodes},
    accessoryBench:{name:'饰品装配',icon:'accessoryBench',nodes:{}},
    workshop:{name:'工坊',icon:'gear',nodes:workshopNodes},
    gym:{name:'练体',icon:'gym',nodes:{
      vitality:trainingNode('强身','heart','hp',20,{turnip:1,stone:2}),
      focus:trainingNode('凝神','mana','mana',10,{herb:2,wood:1}),
      endurance:trainingNode('耐力','bolt','energy',10,{turnip:1,herb:1}),
      strength:{name:'臂力',icon:'sword',effect:'短剑基础伤害 +5',cost:{iron:3,wood:4}},
      stamina:{name:'吐纳',icon:'wind',effect:'每秒多恢复 8 点体力',cost:{turnip:2,herb:1}}
    }},
    alchemy:{name:'炼药',icon:'flask',nodes:{
      elixir:{name:'炼药 1 级 · 生命药水配方',icon:'elixir',effect:'4 秒内逐渐恢复 80 点生命',cost:{turnip:1,herb:1}},
      poisonPotion:{name:'剧毒药水配方',icon:'poisonPotion',effect:'可用于淬毒。饮用后'+poisonText,cost:{snakeGrass:1}},
      vigor:{name:'活力药水配方',icon:'vigor',effect:'3 秒内逐渐回满体力',cost:{turnip:2,spore:2}},
      stoneSkin:{name:'石肤药水配方',icon:'stoneSkin',effect:'远征中使用，25 秒内每次受击少受 '+stoneSkinDefense+' 点伤害。',cost:{herb:2,iron:2}}
    }},
    smithy:{name:'锻造',icon:'furnace',nodes:{
      furnace:{name:db.furnace,icon:'furnace',effect:'点燃铁匠铺的炉火，解锁木炭和铁片配方。',cost:{stone:4,iron:1}},
      stoneArrow:{name:db.stoneArrow,icon:'stoneArrow',requires:null,effect:'解锁基础弓弩。石箭每支伤害 +4。',cost:{stone:1,wood:1}},
      poisonStoneArrow:{name:db.poisonStoneArrow,icon:'poisonStoneArrow',requires:'stoneArrow',effect:'伤害 +4，命中后目标'+poisonText,cost:{poisonPotion:1}},
      sword:{name:db.sword,icon:'sword',requires:'furnace',branch:'刀剑',effect:'解锁短剑配方。可重复制作，每次获得一把短剑。',cost:{iron:1,wood:1}},
      collector:{name:db.collector,icon:'collector',requires:null,effect:'远征时靠近树木、石块或矿石按 F 开始采集。每次完成消耗 1 点耐久，移动或攻击可中断。',cost:{iron:1}},
      ironArrow:{name:db.ironArrow,icon:'ironArrow',requires:['stoneArrow','furnace'],effect:'铁箭每支伤害 +10，优先于石箭使用。',cost:{iron:1,wood:1}},
      poisonIronArrow:{name:db.poisonIronArrow,icon:'poisonIronArrow',requires:'ironArrow',effect:'伤害 +10，命中后目标'+poisonText,cost:{poisonPotion:1}},
      fiber:{name:db.fiber,icon:'fiber',requires:null,anyOf:['bow','crossbow'],discovery:'softWire',hint:'把钢丝棉种子放入出征格 1～4，选中后点空田播种，浇水后收获细软钢丝',effect:'将细软钢丝编成坚韧的弓弦材料。',cost:{softWire:1}}
    }},
    factory:{name:'火器',icon:'gun',nodes:{
      powder:{name:db.powder,icon:'powder',requires:null,discovery:'sulfur',hint:s=>'护送'+(s.characters?.[herbalist]?.name||'芽芽')+'回岛，安排她值守普通贸易站，有机会买到硝磺草种子。播种浇水后收获硝磺。',effect:'用收获的硝磺研究并制作火药。',cost:{sulfur:1}},
      ammo:{name:db.ammo,icon:'ammo',requires:['powder','furnace'],effect:'制作基础弹药，开启左轮与卡宾枪图纸。',cost:{powder:1,iron:1}},
      shell:{name:db.shell,icon:'shell',requires:'ammo',effect:'制作霰弹。每发可同时射出 5 颗弹丸。',cost:{ammo:3,iron:1}}
    }},
    enchant:{name:'魔法',icon:'star',nodes:{
      book:{name:db.book,icon:'book',effect:'将木材和心心草制成书，用于制作魔法书。',cost:{wood:2}},
      magicBook:{name:db.magicBook,icon:'magicBook',requires:'book',effect:'解锁施法与星辉弹。可在背包中为魔法书装配法术。',cost:{herb:2,iron:1}},
      castingUnit:{name:db.castingUnit,icon:'castingUnit',requires:'magicBook',effect:'搜查怪物残骸获得施术核心，用它制作施术单元。',cost:{iron:1,herb:1}},
      staff:{name:db.staff,icon:'staff',requires:'castingUnit',effect:'用一个施术单元研究法杖。法杖可独立装配法术。',cost:{castingUnit:1,wood:2}},
      lightning:scrollSpell('lightning','毁灭','放出连锁闪电，至多击中 3 个目标，每个目标受到 34 点伤害。'),
      fireball:{branch:'毁灭',requires:'magicBook',name:'火球术',icon:'fireball',effect:'命中造成 42 点伤害并爆炸，波及附近敌人。',cost:{herb:2,stone:2}},
      frost:scrollSpell('frost','毁灭','冻结目标 1 秒'),
      slime:scrollSpell('slime','唤魔','召唤一只跟随你的史莱姆，自动向附近敌人喷射黏液，持续 20 秒。'),
      haste:scrollSpell('haste','支援','移动速度提高 50%，持续 8 秒。'),
      wisp:scrollSpell('wisp','唤魔','灵火跟随施法者，自动攻击 12 秒'),
      sentinel:scrollSpell('sentinel','唤魔','在原地召唤雷塔，自动攻击 18 秒'),
      mend:scrollSpell('mend','支援','为自己和附近同伴恢复 35 生命'),
      barrier:scrollSpell('barrier','支援','为自己和附近同伴提供 40 点护盾')
    }}
  };
  for(const [k,piece] of Object.entries(forgedGear)){
    db[k]=piece.name;
    plans[k]=piece.make;
    trees.smithy.nodes[k]={name:piece.name,icon:k,branch:'防具',requires:piece.requires,cost:piece.study,
      effect:piece.text+'基础减伤 '+piece.defense+' 点。'}
  }
  for(const [k,a] of Object.entries(accessories)){
    plans[k]=a.make;
    trees.accessoryBench.nodes[k]={name:a.name,icon:k,effect:a.description,requires:null,cost:{}}
  }
  const swordDamage=24;
  const scaledDamage=(damage,bonus=0)=>Math.round(damage*(100+bonus)/100);
  function weaponEffect(k,bonus=0){
    const a=armory[k],base=scaledDamage(a.damage,bonus);
    const damage=base+(a.pellets>1?' × '+a.pellets:'');
    const {steps,charge}=attacks[k];
    const hits=steps.some(step=>step.power)?'一二三四五'[steps.length-1]+'段伤害 '+steps.map(step=>Math.round(base*(step.power??1))).join(' / ')
      :'伤害 '+damage+' · 间隔 '+a.delay+' 秒';
    const spin=attacks[k].spinThrow;
    return spin?'按住原地旋转，每秒消耗 '+spin.drain+' 体力，每圈伤害 '+Math.round(base*spin.power)+
      '。松手掷出 '+spin.range+' 格，命中伤害 '+base+'。靠近落点按 F 捡回。':
      a.action+' · '+hits+(a.poison?' · 命中后目标'+poisonText:'')+(charge?' · 按住蓄力 '+charge.seconds+' 秒，松开发射':'');
  }
  // An armory entry without a recipe is reserved for unique, red-only weapons.
  const exclusiveWeapon=k=>Object.hasOwn(armory,k)&&!armory[k].make;
  for(const [k,a] of Object.entries(armory)){
    if(exclusiveWeapon(k))continue;
    plans[k]=a.make;
    a.action=AttackAnimations.describe(attacks[k]);
    const effect=weaponEffect(k);
    const tree=a.branch==='枪械'?trees.factory:trees.smithy;
    tree.nodes[k]={name:db[k]+'图纸',icon:k,effect,branch:a.branch,requires:a.requires,cost:a.study}
  }
  // Expedition parts are paid per weapon, independent of the bulk material multiplier.
  const components={
    crossbow:{bearing:1},carbine:{optic:1},shotgun:{sealRing:1},
    wildCrossbow:{fang:2},fanbow:{plume:3},longbow:{plume:2},rifle:{optic:2},
    dagger:{fang:1},spear:{pelt:1},greataxe:{pelt:2,sealRing:1},
    trident:{carapace:2,hawser:1},greatsword:{carapace:3},maul:{bearing:2},anchor:{hawser:2}
  };
  const partSources={
    pelt:'雪松哨站 · 雪狼、野猪等，林场 · 枝角鹿，农庄 · 棘背野猪，大涨潮 · 幽帆鳐、缝脊猎犬',
    fang:'雪松哨站 · 雪狼、野猪、巨熊，农庄 · 棘背野猪，大涨潮 · 幽帆鳐、缝脊猎犬、抱臂巨躯',
    plume:'雪松哨站 · 雪鸮，旧港 · 海鸥，渔村 · 白尾燕鸥',carapace:'青苔旧港 · 寄居蟹、岩壳巨蟹，渔村 · 礁钳蟹，大涨潮 · 裂潮螯、抱臂巨躯',
    bearing:'维修蜘蛛，旧港 · 机械叉车，林场 · 伐木机',optic:'安保机器人，雪原 · 狙击无人机，旧港 · 巡检探照机，农庄 · 收割机',
    sealRing:'雪松哨站 · 机械犬、侦察雪橇、除雪者，林场 · 伐木机，农庄 · 收割机',hawser:'青苔旧港 · 捕捞机械、重型搬运机'
  };
  const originalPlans={...plans,collector:{steel:2,wood:2,iron:1}},bulkPlans={...plans};
  // Older orders paid only for the solids. Keep that cost for cancellations.
  for(const k of [...potions,'soyMilk'])plans[k]={...plans[k],waterJug:1};
  for(const k of weapons)if(plans[k]){
    // Coat fresh blades so forging never consumes a player's higher-quality knives.
    bulkPlans[k]=k==='poisonKnife'?{...bulkPlans.knife,poisonPotion:1}:materialCost(plans[k]);
    plans[k]={...bulkPlans[k],...components[k]};
    if(armory[k])armory[k].make=plans[k]
  }
  const skills={};
  for(const [building,tree] of Object.entries(trees)){
    const keys=Object.keys(tree.nodes);
    for(const k of keys)skills[k]={building,requires:k===keys[0]?null:keys[0],...tree.nodes[k]}
  }
  // The starter cabin is always known and never consumes a saved skill slot.
  const learned=(ids,k)=>k==='cabin'||!!ids?.includes(k);
  const knows=(s,k)=>learned(s?.learned,k);
  const parents=k=>[].concat(skills[k].requires||[]);
  const hasDiagram=(ids,k)=>Object.hasOwn(diagramFor,k)&&ids.includes(diagramFor[k]);
  function discoveredSkill(s,k){
    if(skills[k]?.scroll)return knows(s,k);
    if(k==='shotgun')return discoveredSkill(s,'shell');
    // Possession and legacy weapon discovery flags cannot teach a hidden recipe.
    return !hidden.includes(k)||knows(s,k)&&hasDiagram(s.blueprints,k)
  }
  function missingSkill(s,k){
    const node=skills[k];
    if(node.building==='cabin'&&!knows(s,k)&&s.level<node.level)return '需要岛屿 '+node.level+' 级';
    if(knows(s,k)&&hasDiagram(s.blueprints,k))return '';
    if(!discoveredSkill(s,k))return node.scroll?'请回岛使用对应卷轴':'请先使用对应图纸';
    const missing=parents(k).filter(id=>!knows(s,id));
    if(missing.length)return '先学习'+missing.map(id=>skills[id].name).join('、');
    if(node.anyOf&&!node.anyOf.some(id=>knows(s,id)))return '先学习'+node.anyOf.map(id=>db[id]).join('或');
    if(node.discovery&&!s.blueprints.includes(node.discovery))return typeof node.hint==='function'?node.hint(s):node.hint;
    return ''
  }
  // Only a learned diagram target may bypass its parents. Other nodes still
  // need their own discoveries and prerequisites, irrespective of materials.
  const visibleSkill=(s,k)=>Object.hasOwn(skills,k)&&!missingSkill(s,k);
  const validSkills=(a,ids=[])=>Array.isArray(ids)&&Array.isArray(a)&&a.length===new Set(a).size&&a.every(k=>typeof k==='string'&&
    Object.hasOwn(skills,k)&&(hasDiagram(ids,k)||!isAccessory(k)&&parents(k).every(id=>learned(a,id))&&(!skills[k].anyOf||skills[k].anyOf.some(id=>learned(a,id)))));
  // Older islands recorded the first level of vitality only in learned.
  const gymLevel=(s,k)=>s?.gymLevels?.[k]??(knows(s,k)?1:0);
  const validGymLevels=(s,levels)=>levels&&typeof levels==='object'&&!Array.isArray(levels)&&
    Object.entries(levels).every(([k,n])=>trees.gym.nodes[k]?.gain&&knows(s,k)&&Number.isInteger(n)&&n>=1&&n<=maxGymLevel);
  function gymTraining(s,k){
    const node=trees.gym.nodes[k];
    if(!node?.gain)return null;
    const level=gymLevel(s,k),scale=gymMultipliers[level];
    if(level>=maxGymLevel)return {level,cost:null,coins:0};
    const cost={};add(cost,node.cost,scale);
    return {level,cost,coins:20*scale}
  }
  const gymBonus=(s,k)=>gymLevel(s,k)*skills[k].gain;
  const health=(s,pack=s?.pack)=>100+gymBonus(s,'vitality')+bonus(pack,'hp')+foodBonus(s).hp;
  const maxEnergy=(pack,owner)=>100+gymBonus(owner,'endurance')+bonus(pack,'energy')+foodBonus(owner).energy;
  const maxMana=(pack,owner)=>mana.max+gymBonus(owner,'focus')+bonus(pack,'mana')+foodBonus(owner).mana;
  const stations={med:'alchemy',manaPotion:'elixir',charcoal:'furnace',iron:'furnace',steel:'blastFurnace',flour:'mill',soyMilk:'mill',soyMeal:'mill'};
  const planSkill=k=>stations[k]||k;
  const planNeeds=k=>k==='manaPotion'?['elixir','magicBook']:[planSkill(k)];
  // Some basic recipes come with the station itself, researched at the cabin.
  function recipeStation(k){
    const id=planSkill(k),station=skills[id].building;
    return station==='cabin'?id:station
  }
  function recipeLock(s,k){
    if(!Object.hasOwn(plans,k))return '无此配方';
    for(const id of planNeeds(k)){
      if(!discoveredSkill(s,id))return '请先使用对应图纸';
      if(!knows(s,id))return '先学习'+skills[id].name
    }
    return ''
  }
  const maxForgeLevel=20;
  const forgeLevel=(s,k)=>s.forgeLevels?.[k]||0;
  const canForge=k=>Object.hasOwn(plans,k)&&(isAccessory(k)||Object.hasOwn(forgedGear,k)||
    weapons.includes(k)&&!exclusiveWeapon(k));
  function upgradeCost(s,k){
    const n=forgeLevel(s,k);
    return canForge(k)&&knows(s,k)&&n<maxForgeLevel?20+5*n+n*n:null
  }
  const oldSkills={potency:'elixir',brewing:'vigor',tonic:'stoneSkin',masonry:'saber',loading:'maul',precision:'crossbow',ward:'fireball',blink:'frost',flame:'lightning'};
  // Trade pieces have a fixed appraisal grade. The market quotes a price
  // per piece, while the dimensions and mass determine the cost of carrying it.
  const artwork=(name,quality,price,w,h,g,description)=>({name,quality,price,w,h,g,description});
  const tradeArt={
    vase:artwork('描金瓷瓶',2,85,1,2,480,'金线沿着瓶口描出一圈浪花。'),
    glassFloat:artwork('海玻璃浮球',2,60,1,1,220,'渔网已经朽了，青绿色的玻璃球里还困着一口旧港的空气。'),
    inkSeal:artwork('朱砂石印',2,64,1,1,165,'印面刻着「平安抵港」，最后一笔让人补过一次。'),
    tinTrain:artwork('发条小火车',2,68,2,1,340,'车厢侧面写着末班车的时间。那条铁路线如今在海底。'),
    gullBrooch:artwork('银鸥胸针',2,72,1,1,45,'两片银翼托住一颗蓝宝石，搭扣上还缠着一根制服的蓝线。'),
    windmillToy:artwork('彩绘风车',2,76,1,2,190,'四扇叶片背面各写了一个名字，最小的字是用蜡笔写的。'),
    porcelainCat:artwork('招财瓷猫',2,80,1,2,410,'左爪高高举着。摇一摇，肚子里还有枚取不出来的硬币。'),
    blueTeapot:artwork('青花提梁壶',2,86,2,1,450,'壶身绘着一座小岛。转到壶嘴那一面，正好能看见渡口。'),
    luckyKoi:artwork('朱漆锦鲤',2,92,2,1,280,'鱼鳞用碎金箔一片片贴成，尾鳍下留着一枚指印。'),
    whale:artwork('翡翠鲸雕',3,125,2,1,620,'一块翡翠雕出的鲸鱼，尾鳍薄得透光。'),
    pocketScope:artwork('黄铜单筒镜',3,104,2,1,530,'镜片磨花了，铜筒里的刻度却清楚得很。'),
    brassCompass:artwork('船长罗盘',3,112,1,1,240,'盖内嵌着一张合影。红针落下时，恰好指向照片里的灯塔。'),
    jadeTurtle:artwork('青玉海龟',3,120,2,1,580,'玉料中的白纹被雕成了海浪，刚好托起海龟的前鳍。'),
    shipBottle:artwork('瓶中帆船',3,128,2,1,420,'桅杆比瓶口高出好几倍，甲板上甚至晾着一件红衬衫。'),
    amberMoth:artwork('琥珀夜蛾',3,136,1,1,95,'透过琥珀看，夜蛾两翼各藏着一轮小小的月亮。'),
    swanBox:artwork('银天鹅首饰盒',3,145,2,1,510,'银天鹅低头守着一只空盒，绒布上留有两枚戒指的压痕。'),
    coralTree:artwork('赤珊瑚盆景',3,155,2,2,890,'珊瑚枝间系着一张褪色的签，依稀能认出「早归」两个字。'),
    divingHelm:artwork('古董潜水盔',3,165,2,2,1850,'厚铜盔上凿了十七道短痕。透过舷窗，能看到第十八道刻在里面。'),
    musicBox:artwork('发条八音盒',4,185,1,1,310,'最后两个音总是慢半拍。盒盖内侧有一行小字，写着「等我回来」。'),
    pearlShell:artwork('月白珍珠贝',4,198,2,1,370,'粉色贝壳里嵌着一颗月白珠，珠光下浮着两道弯弯的倒影。'),
    operaMask:artwork('鎏金花面',4,210,1,2,390,'面具背面贴着戏单，最后一场的日期被改了又改。'),
    starGlobe:artwork('星轨仪',4,225,2,2,1150,'金环上密密刻着群星的名字。第二月的位置只画了一个问号。'),
    moonHarp:artwork('月牙竖琴',4,240,2,2,980,'金色琴框被磨出一块柔和的暗痕，正好容得下一只手。'),
    tideClock:artwork('潮汐座钟',4,260,1,2,1380,'钟面只有涨潮和退潮两格。两根指针都停在涨潮那一边。'),
    glassBeacon:artwork('水晶灯塔',4,285,1,2,760,'整座塔由一块水晶雕成，连盘旋向上的楼梯也看得清。'),
    crownRelic:artwork('双月王冠',4,320,2,1,860,'两弯金月拱着一颗红宝石。王冠内侧刻着一串潮位数字。'),
    watch:artwork('鎏金怀表',4,180,1,1,120,'表壳镀着一层金，指针停在了风暴来临的时刻。')
  };
  const commonArt=Object.keys(tradeArt);
  // Each rare, epic and legendary piece gets three, two and one tickets.
  const artPool=commonArt.flatMap(k=>Array(5-tradeArt[k].quality).fill(k));
  const collectibles=[...commonArt,'wolfBell','barometer','conch','portLamp'];
  const placeables=[...collectibles,'block'];
  const sell={pelt:6,fang:10,plume:5,carapace:7,scrap:4,lacquer:3,wire:6,magicCrystal:6};
  for(const k of commonArt){db[k]=tradeArt[k].name;sell[k]=tradeArt[k].price}
  const specialties={bearing:9,optic:14,sealRing:8,hawser:10,wolfBell:160,barometer:235,conch:145,portLamp:235};
  const tradeLoot=[...Object.keys(sell),...Object.keys(specialties)];
  const expeditionLoot=new Set([...Object.keys(saplings),...Object.keys(fieldGoods),'iron','stone','core','pass','brassKey','blueprint','lens','spore','herb','turnip','appleFruit','med','seed','ammo','weatherLog','portLog','quarantineLog',
    ...forgeLoot,...diagrams,...weapons,...magicLoot,...tradeLoot,'goldChart','cursedGold']);
  // Base bids are per item. Retail offers below are priced per bundle.
  Object.assign(sell,{
    wood:1,stone:1,ironOre:2,iron:3.5,charcoal:1.2,steel:7,block:.8,seed:.75,spore:1.25,herb:2,turnip:2,
    wireSeed:5,softWire:3,fiber:7,sulfurSeed:2,sulfur:2,powder:3,med:12,ammo:.55,shell:1,ironArrow:.6,stoneArrow:.3,
    core:45,brassKey:24,pass:32,blueprint:60,blastPlan:52,lens:48,weatherLog:150,portLog:120,quarantineLog:150,castingCore:18,castingUnit:26,book:6,
    magicBook:25,staff:35,elixir:8,vigor:9,stoneSkin:12,manaPotion:10,collector:24,
    helmet:22,armor:40,canvasPack:9,trailPack:18,surveyPack:28,sword:12
  });
  for(const k of [...weaponPlans,...scrolls])sell[k]=scrolls.includes(k)?44:52;
  sell.poisonPotion=6;
  for(const [k,a] of Object.entries(armory)){
    if(exclusiveWeapon(k)){sell[k]=a.value??sell.sword;continue}
    // Preserve ordinary prices independently from the new crafting requirements.
    const cost=Object.entries(originalPlans[k]).reduce((total,[id,n])=>total+sell[id]*n,0);
    sell[k]=Math.round(cost*120/(count[k]||1))/100
  }
  const shop={
    canvasPack:{n:1,price:15},trailPack:{n:1,price:30},surveyPack:{n:1,price:45},
    wood:{n:4,price:6},stone:{n:4,price:6},iron:{n:2,price:10},med:{n:1,price:30},
    pineSeed:{n:3,price:6},appleSeed:{n:3,price:6},bushSeed:{n:3,price:5},
    wheatSeed:{n:4,price:5},cabbageSeed:{n:4,price:5},soybeanSeed:{n:4,price:5},
    cottonSeed:{n:4,price:6},snakeSeed:{n:4,price:5},seed:{n:4,price:5},spore:{n:3,price:6},sulfurSeed:{n:3,price:9},ammo:{n:12,price:18},core:{n:1,price:75}
  };
  Object.assign(sell,{pineSeed:1,appleSeed:1,bushSeed:1});
  for(const [k,v] of Object.entries(fieldGoods))sell[k]=v.price*.4/(v.n||1);
  const cents=value=>Math.round(value*100);
  // Round each individual appraisal so bulk sales pay the same amount.
  const saleValue=(unit,item)=>item?.k==='med'?
    Math.round(cents(unit)*Inventory.durability(item)/salve.capacity)/100:
    window.Fish?.isFish(item?.k)?Math.round(cents(unit)*(1+Fish.growth(item)))/100:unit;
  // Append so existing daily prices retain their item index.
  Object.assign(sell,specialties,{snakeSeed:1,snakeGrass:2,poisonStoneArrow:.7,poisonIronArrow:1});
  for(const k of accessoryIds){sell[k]=accessories[k].boss?45:16;sell[k+'Plan']=52}
  Object.assign(sell,{goldChart:18,goldIngot:60,cursedGold:0,cottonSeed:1,cotton:2});
  Object.assign(sell,{wheatSeed:1,wheat:2,bread:5,flour:3,cabbageSeed:1,soybeanSeed:1,soybean:2,soyMilk:3,soyMeal:2});
  for(const [k,v] of Object.entries(foodGoods))sell[k]=v.price*.4;
  for(const [k,piece] of Object.entries(forgedGear))sell[k]=piece.bid;
  const fish=window.Fish?.species||{};
  for(const [k,f] of Object.entries(fish)){db[k]=f.name;sell[k]=f.price}
  // Keep the original price indices even when new ingredients precede spices on the shelf.
  const laterIngredients=['appleFruit','porkChop'];
  const newProducts=['goldChart','goldIngot','cursedGold','poisonKnife','poisonPotion','snakeSeed','snakeGrass','poisonStoneArrow','poisonIronArrow',...accessoryIds,...accessoryPlans,
    ...commonArt.filter(k=>!['vase','whale','watch'].includes(k)),'cottonSeed','cotton',...Object.keys(forgedGear),'helmetRepairKit','armorRepairKit',
    'wheatSeed','wheat','bread','flour',...Object.keys(foodGoods).filter(k=>!laterIngredients.includes(k)&&k!=='cookingOil'&&k!=='cabbage'&&k!=='salt'),
    ...laterIngredients,...Object.keys(fish),'cookingOil','cabbageSeed','cabbage','salt','soybeanSeed','soybean','soyMilk','soyMeal'];
  const productIds=[...Object.keys(sell).filter(k=>!newProducts.includes(k)),...newProducts];
  // Reserve the retired slot so later products keep their daily prices and stock.
  productIds.splice(productIds.indexOf('charcoal'),0,null);
  const marketSlots=8;
  const shelfPool=Object.keys(shop).filter(k=>k!=='sulfurSeed');
  const stockMultiplier=10;
  function stationStock(trade,o,k,limit=fieldGoods[k]?.limit??stockMultiplier){
    return {limit,left:Math.max(0,limit-(trade.armSales?.[o.stall]?.[k]||0))}
  }
  const newTrade=day=>({day,bought:{},sales:[{},{},{},{}]});
  function tradeDay(s){
    const trade=s.trade;
    if(trade.day!==s.day){
      for(let d=0;d<Math.min(4,s.day-trade.day);d++){trade.sales.unshift({});trade.sales.pop()}
      trade.day=s.day;trade.bought={};delete trade.armSales
    }
    return trade
  }
  function quote(s,k){
    if(!Object.hasOwn(sell,k))return;
    const {sales}=tradeDay(s);
    // Today's sales affect the next three days, not the next click.
    const volume=(sales[1][k]||0)+.6*(sales[2][k]||0)+.3*(sales[3][k]||0);
    const pressure=Math.round(48*volume/(volume+6));
    const change=sell[k]===0?0:Math.floor(hash(s.day,productIds.indexOf(k),463)*41)-20-pressure;
    const unit=Math.round(sell[k]*(100+change))/100;
    const price=Object.hasOwn(shop,k)?Math.round(shop[k].price*(100+change))/100:null;
    const recent=sales.slice(1).reduce((n,items)=>n+(items[k]||0),0);
    return {unit,price,change,pressure,recent,sold:sales[0][k]||0}
  }
  // Effects belong to the rescued resident, independent of names and player outfits.
  const effectsByResident={
    [herbalist]:[{name:'草药商',job:'trade',station:'market',type:'stock',item:'sulfurSeed',chance:.5,salt:947}]
  };
  const residentEffects=id=>effectsByResident[id]||[];
  function activeEffects(s,f,station){
    if(!f||!s.friends.includes(f))return [];
    return residentEffects(f.id).filter(e=>f.job===e.job&&(!e.station||
      station?.kind===e.station&&s.objects.includes(station)&&trader(s,station)===f))
  }
  function shelf(s,station){
    const {bought}=tradeDay(s),shops=markets(s);
    station??=shops.find(o=>o.kind==='market'&&trader(s,o));
    if(station&&(station.kind!=='market'||!shops.includes(station)))return [];
    // Ordinary goods share the island's purchase ledger. Give every regular
    // stall the same draw before reserving space for resident and plan rolls.
    const ids=dailyPicks([...shelfPool],marketSlots,s.day,s.marketSeed??0,1174);
    // Roll once per island, effect and day. Moving the clerk cannot reroll or refill stock.
    for(const effect of activeEffects(s,trader(s,station),station)){
      if(effect.type==='stock'&&hash(s.day,s.marketSeed,effect.salt)<effect.chance&&!ids.includes(effect.item)){
        ids.pop();ids.unshift(effect.item)
      }
    }
    const lots=ids.map(k=>{
      const limit=stockMultiplier*(shop[k].price>=30?1:2+Math.floor(hash(s.day,productIds.indexOf(k),732)*4));
      return {k,n:shop[k].n,limit,left:Math.max(0,limit-(bought[k]||0)),...quote(s,k)}
    });
    return station?withPlan(s,station,lots):lots
  }
  const inStock=(s,k,station)=>shelf(s,station).some(i=>i.k===k&&i.left>0);
  const jobs={farm:'种地',craft:'制作',trade:'贸易',quarry:'采石',lumberyard:'伐木'};
  const jobCount=(s,job)=>s.friends.reduce((n,f)=>n+(f.job===job?1:0),0);
  const isMarket=k=>k==='market'||k==='armsMarket'||k==='supplyMarket'||k==='foodMarket';
  // Coordinates change when a stall is carried. Keep its inventory and clerk on a stable ID.
  function markets(s){
    const shops=s.objects.filter(o=>isMarket(o.kind));
    if(shops.length)s.marketSeed??=Math.floor(Math.random()*0x7fffffff);
    const ids=new Set();
    for(const o of shops){
      if(!Number.isSafeInteger(o.stall)||o.stall>=1e9||o.stall<=0||ids.has(o.stall))o.stall=(s.lastStall||0)+1;
      s.lastStall=Math.max(s.lastStall||0,o.stall);ids.add(o.stall)
    }
    const waiting=[];
    for(const f of s.friends)if(f.job==='trade'&&!ids.delete(f.stall)){
      delete f.stall;waiting.push(f)
    }
    for(const id of ids){
      if(!waiting.length)break;
      waiting.shift().stall=id
    }
    return shops
  }
  const trader=(s,o)=>o?.stall&&s.friends.find(f=>f.job==='trade'&&f.stall===o.stall);
  const hasTrader=(s,o)=>markets(s).some(m=>(!o||o===m)&&trader(s,m));
  const currentStage=1;
  const equipmentStage={helmet:1,armor:1,canvasPack:1,trailPack:1,surveyPack:1};
  for(const k of Object.keys(forgedGear))equipmentStage[k]=1;
  const acceptsSale=(kind,k)=>Object.hasOwn(sell,k)&&(kind==='market'||
    kind==='armsMarket'&&(Object.hasOwn(equipmentStage,k)||weapons.includes(k)));
  // Draw from a fresh pool without replacement. Each stall keeps its own
  // assortment across save/load, relocation and changes of staff.
  function dailyPicks(pool,size,day,seed,salt){
    const picks=[];
    for(let i=0;i<size&&pool.length;i++){
      const at=Math.floor(hash(day,seed+i,salt)*pool.length);
      picks.push(pool.splice(at,1)[0])
    }
    return picks
  }
  const gearPrices=[1,1.5,3,7,20];
  function armsShelf(s,o){
    const trade=tradeDay(s);
    if(o?.kind!=='armsMarket'||!markets(s).includes(o))return [];
    // Separate daily streams for assortment, quality and stock. Reopening never rerolls them.
    const seed=o.stall*193+(s.marketSeed||0),random=(i,salt)=>hash(s.day,seed+i,salt);
    const pool=weapons.filter(k=>!exclusiveWeapon(k)&&Inventory.spec[k].stage===currentStage);
    const picks=dailyPicks(pool,4,s.day,seed,513);
    for(const bag of [false,true]){
      const gear=Object.keys(equipmentStage).filter(k=>equipmentStage[k]===currentStage&&!!Inventory.spec[k].packType===bag);
      if(gear.length)picks.push(gear[Math.floor(random(+bag,721)*gear.length)])
    }
    return picks.map((k,i)=>{
      const quality=Inventory.graded(k)?Inventory.rollQuality(()=>random(i,893)):undefined;
      const n=isKnife(k)?count[k]:1,limit=random(i,967)<.5?2:3;
      const base=shop[k]?.price??Math.round(Math.ceil(sell[k]*n*1.75)*gearPrices[quality??0]);
      const bid=quote(s,k),price=Math.round(base*(100+bid.change))/100;
      return {...bid,k,n,quality,base,price,...stationStock(trade,o,k,limit)}
    })
  }
  const planChance=.05;
  function fixedOffer(s,o,k,base,n=1){
    return {...quote(s,k),change:0,pressure:0,k,n,base,price:base,...stationStock(tradeDay(s),o,k)}
  }
  function withPlan(s,o,lots){
    const seed=s.marketSeed+o.stall*193;
    if(hash(s.day,seed,1171)<planChance){
      const k=tradePlans[Math.floor(hash(s.day,seed,1172)*tradePlans.length)];
      if(o.kind==='market')lots.pop();
      lots.unshift(fixedOffer(s,o,k,Inventory.rank(k)===4?500:200))
    }
    return lots
  }
  function marketOffers(s,o){
    if(o?.kind==='market')return shelf(s,o);
    if(!markets(s).includes(o))return [];
    const offer=(k,base,n)=>fixedOffer(s,o,k,base,n);
    if(o.kind==='foodMarket')return [offer('flour',6),...Object.entries(foodGoods).map(([k,v])=>offer(k,v.price))];
    const seed=s.marketSeed+o.stall*193;
    const lots=o.kind==='armsMarket'?armsShelf(s,o):
      dailyPicks(Object.entries(fieldGoods),6,s.day,seed,1173).map(([k,v])=>offer(k,v.price,v.n));
    return withPlan(s,o,lots)
  }
  const craftBonusPerWorker=25;
  const craftBonus=s=>jobCount(s,'craft')*craftBonusPerWorker;
  const queueSize=8,maxBatches=99;
  // Milliseconds per batch, including recipes that make multiple items.
  const batchTime={
    flour:2000,soyMilk:2000,soyMeal:3000,
    charcoal:1350,iron:2500,steel:7500,collector:9500,stoneArrow:1800,ironArrow:2800,fiber:3500,
    poisonPotion:2800,poisonStoneArrow:1800,poisonIronArrow:1800,poisonKnife:4200,
    med:4000,elixir:2400,vigor:2100,stoneSkin:4200,manaPotion:3600,
    book:3200,magicBook:9800,castingUnit:6500,staff:11500,
    powder:1600,ammo:2200,shell:3000,gun:9000,carbine:14000,shotgun:12500,rifle:18500,
    bow:5000,crossbow:8000,wildCrossbow:9300,longbow:8600,fanbow:8200,
    sword:4500,knife:3800,saber:10000,dagger:4800,rapier:10500,greatsword:17000,
    spear:5500,glaive:11000,trident:12000,halberd:16000,maul:13500,mace:7000,greataxe:15000,anchor:20000
  };
  for(const k of accessoryIds)batchTime[k]=accessories[k].boss?15000:7500;
  for(const [k,piece] of Object.entries(forgedGear))batchTime[k]=piece.time;
  const batchDuration=(base,bonus)=>Math.round(base*100/(100+bonus));
  const craftTime=(s,k)=>batchDuration(batchTime[k],craftBonus(s));
  const orderTime=(order,bonus)=>order.n*batchDuration(order.base,bonus);
  // Claim all products of a batch together, including oil from pressing beans.
  function craftOutput(k,n=1){
    const goods={[k]:n*(count[k]||1)};
    if(k==='soyMeal')goods.cookingOil=n;
    return goods
  }
  const batchCost=(k,n,legacy=false,withParts=true)=>Object.fromEntries(Object.entries((legacy?originalPlans:withParts?plans:bulkPlans)[k]).map(([id,m])=>[id,m*n]));
  const ordersAt=(s,kind)=>s.orders.filter(order=>recipeStation(order.k)===kind);
  // The first unclaimed order is either ready or currently running.
  function craftHeads(s){
    const heads={},bonus=craftBonus(s);
    for(const order of s.orders){
      const kind=recipeStation(order.k);
      heads[kind]??={end:order.end,duration:orderTime(order,bonus)}
    }
    return heads
  }
  function valuables(guard=false,random=Math.random){
    const rare=random()<(guard ? .25 : .06);
    const pool=rare?artPool:['scrap','lacquer','wire'];
    return {[pool[Math.floor(random()*pool.length)]]:rare?1:1+Math.floor(random()*3)}
  }
  // One extra roll per container. Lockers and guards have better odds.
  function smithDrop(rich=false,random=Math.random,allowEquipment=true){
    const roll=random()/(rich?1.6:1);
    if(roll<.035)return {blastPlan:1};
    if(roll<.075)return {wireSeed:1};
    if(roll<.087){
      const k=crateGear[Math.floor(random()*crateGear.length)];
      return !allowEquipment&&(weapons.includes(k)||isAccessory(k))?{}:{[k]:1}
    }
    if(roll<.132)return {ironOre:2};
    if(roll<.172)return {stoneArrow:6};
    if(!rich&&roll<.372)return {wood:2};
    return {}
  }
  // Separate rolls keep a trophy from replacing a crafting part or a diagram.
  // [item, chance, count]
  const salvage={
    repair:[['bearing',1,1]],fork:[['bearing',.75,1]],security:[['optic',.35,1]],
    scanner:[['optic',.8,1]],sniper:[['optic',1,1]],
    hound:[['sealRing',.65,1]],sled:[['sealRing',1,1]],plow:[['sealRing',1,2]],
    fisher:[['hawser',1,1]],carrier:[['hawser',1,2],['portLamp',.06,1]],
    wolf:[['wolfBell',.02,1]],alpha:[['wolfBell',.5,1]],
    suppressor:[['barometer',.06,1]],frostEye:[['barometer',.3,1]],
    hermit:[['conch',.04,1]],rockcrab:[['conch',.14,1]],warden:[['portLamp',.3,1]],
    sawbot:[['bearing',1,2],['sealRing',.45,1]],reaper:[['sealRing',1,1],['optic',.6,1]],
    reefcrab:[['conch',.18,1]]
  };
  // All stage gear shares one drop roll. Roll quality and affixes only once per instance.
  const stageGear=[...weapons,...accessoryIds.filter(k=>!accessories[k].exclusive)];
  function monsterDrop(kind,random=Math.random){
    const loot=kind==='guard'||(kind==='frostEye'||kind==='warden')?smithDrop(true,random,false):{};
    if((kind==='frostEye'||kind==='warden')&&random()<bossDiagramChance){
      loot[weaponPlans[Math.floor(random()*weaponPlans.length)]]=1
    }
    if(random()<.002){
      const pool=stageGear.filter(k=>!exclusiveWeapon(k)&&Inventory.spec[k].stage===currentStage);
      if(pool.length)loot[pool[Math.floor(random()*pool.length)]]=1
    }
    for(const [id,chance,n] of salvage[kind]||[])if(random()<chance)loot[id]=n;
    add(loot,accessoryDrop({kind},random));
    return loot
  }
  const sourcePlans=new Map(accessoryIds.map(k=>[accessories[k].source||accessories[k].boss,k+'Plan']));
  const commonPlans=accessoryIds.filter(k=>!accessories[k].boss).map(k=>k+'Plan');
  function accessoryDrop({kind,name},random=Math.random){
    const boss=kind==='frostEye'||kind==='warden'||kind==='goldLord';
    const local=sourcePlans.get(boss?kind:name);
    if(local)return random()<(boss ? .25 : .18)?{[local]:1}:{};
    const chance=kind==='locker' ? .02 : kind==='container'||kind==='firstaid' ? .01 : kind==='guard' ? .015 : .0035;
    return random()<chance?{[commonPlans[Math.floor(random()*commonPlans.length)]]:1}:{}
  }
  function magicDrop(source,random=Math.random){
    if(source==='ore')return random()<.30?{magicCrystal:1}:{};
    if(source==='container'||source==='locker'){
      if(random()<(source==='locker' ? .06 : .03))return {[scrolls[Math.floor(random()*scrolls.length)]]:1}
    }else if(['crawler','drone','guard'].includes(source)&&random()<(source==='guard' ? .4 : .18))return {castingCore:1};
    return {}
  }
  const add=(bag,items,sign=1)=>{for(const [k,n] of Object.entries(items))bag[k]=(bag[k]||0)+n*sign};
  const warehouses=s=>(s.objects||[]).filter(o=>o.kind==='warehouse'&&o.grid);
  function connected(s,start){
    const left=new Map(warehouses(s).filter(o=>o.y===start.y).map(o=>[key(o.x,o.z),o]));
    if(left.get(key(start.x,start.z))!==start)return [];
    const group=[start];
    left.delete(key(start.x,start.z));
    for(const {x,z} of group){
      for(const id of [key(x+1,z),key(x,z+1),key(x-1,z),key(x,z-1)]){
        if(left.has(id)){group.push(left.get(id));left.delete(id)}
      }
    }
    return group
  }
  // Recipes that cost jars require full ones. A cancelled order must never refill salve.
  const usableMaterial=i=>i.k!=='med'||Inventory.durability(i)===salve.capacity;
  const stored=(s,k,forCraft=false)=>warehouses(s).reduce((n,o)=>n+
    o.grid.items.reduce((v,i)=>v+(i.k===k&&(!forCraft||usableMaterial(i))?i.n:0),0),0);
  // One snapshot for an entire list of recipes. Payments read live stock.
  function materials(s){
    const stock={};
    for(const o of warehouses(s))for(const item of o.grid.items)
      if(usableMaterial(item))stock[item.k]=(stock[item.k]||0)+item.n;
    return stock
  }
  // The bag tally includes worn accessories. Only loose copies can be assembled.
  const carriedMaterial=(s,k)=>k==='med'&&s.pack?s.pack.items.filter(i=>i.k===k&&usableMaterial(i)).length:
    (s.bag[k]||0)-(isAccessory(k)&&hasAccessory(s.pack,k)?1:0);
  const owned=(s,k,stock)=>carriedMaterial(s,k)+(stock?stock[k]||0:stored(s,k,true));
  function assemblyInputs(s,k,n){
    const sources=[];
    function collect(pack,store){
      for(const item of pack.items)if(item.k===k&&usableMaterial(item))sources.push({item,store})
    }
    collect(s.pack,null);
    for(const o of warehouses(s))collect(o.grid,o);
    // Stable order keeps the carried copy first for equal grades.
    if(isAccessory(k))sources.sort((a,b)=>a.item.quality-b.item.quality);
    return sources.slice(0,n)
  }
  const available=(s,k,stock)=>owned(s,k,stock)+(k==='goldIngot'?owned(s,'cursedGold',stock):
    k==='waterJug'?purifierSupply(s).count:k==='salt'?purifierSupply(s).salt:0);
  const afford=(s,cost,stock)=>Object.keys(cost).every(k=>available(s,k,stock)>=cost[k]+(k==='goldIngot'?cost.cursedGold||0:0));
  function substitute(cost,from,to,n){
    if(!n)return cost;
    const paid={...cost,[to]:(cost[to]||0)+n};
    paid[from]-=n;
    if(!paid[from])delete paid[from];
    return paid
  }
  // Only the blast furnace accepts iron plates in place of missing ore.
  function payment(s,cost,recipe){
    if(recipe==='steel')return substitute(cost,'ironOre','iron',Math.max(0,cost.ironOre-owned(s,'ironOre')));
    if(!cost.goldIngot)return cost;
    const used=Math.min(cost.goldIngot,Math.max(0,owned(s,'cursedGold')-(cost.cursedGold||0)));
    return substitute(cost,'goldIngot','cursedGold',used)
  }
  const names=items=>Object.keys(items).filter(k=>items[k]).map(k=>db[k]+' ×'+items[k]).join('　');
  function variant(o){
    if(o.variant!=null)return o.variant;
    if(!o.resource&&(o.kind==='pine'||o.kind==='apple')){
      const seed=Math.floor(hash(o.x,o.z,71)*16);
      // On exposed ridges most trees are stunted or wind-pruned.
      return o.kind==='pine'&&o.y>=6&&seed%2?[2,4,10,12][seed>>2]:seed
    }
    return Math.round(Math.abs(o.x*5+o.z*7))%8
  }
  // Flags belong to the owner, not a particular copy of an equipped item.
  const gearVisibility={
    helmet:{flag:'hideHelmet',name:'头盔'},
    equipment:{flag:'hideEquipment',name:'装备'},
    backpack:{flag:'hideBackpack',name:'背包'}
  };
  const initialVisibility=Object.fromEntries(Object.values(gearVisibility).map(({flag})=>[flag,false]));
  function initial(){
    const objects=[],put=(kind,x,z,extra)=>objects.push({kind,x,z,y:0,...extra});
    put('cabin',-3.7,-2.1);put('tower',-7,2);put('workshop',3.9,-2.8);
    put('lamp',-1.3,-.8);put('lamp',1.22,5);put('sign',-1.5,4.35);put('bench',-4.7,2.4);
    put('dock',0,7.25);put('boat',2.62,8.2,{y:-.53});
    for(let x=2;x<=5;x++)put('fence',x,.05);
    for(let x=-6;x<=-4;x++)put('fence',x,1.58);
    const groups={
      pine:[[-8,-2],[-7,-4],[-6,-3],[-5,-5],[-3,-5],[0,-5],[2,-6],[5,-5],[7,-3],[9,-1],[8,2],[-9,0]],
      apple:[[.1,-3.2],[-7,-.3],[7,.5],[-4,4.9],[6,4]],
      rock:[[-8,1],[-6,4],[2,-4],[-3,5],[6,-1],[8,1],[4,5]],
      ore:[[-6,-1],[6,-3],[-1,-5]],bush:[[-5,3.65],[-5.95,1],[1,-3],[-2,5],[7,2],[-3.3,-4],[4,-5]]
    };
    for(let [kind,cells] of Object.entries(groups))for(let [x,z] of cells)put(kind,x,z,{resource:true});
    const plots={};
    for(let z=1;z<=2;z++)for(let x=2;x<=5;x++){
      let plant=x===2?'turnip':x===3?'herb':null;
      plots[key(x,z)]={x,z,y:0,plant,water:!!plant,age:x===2?cropTime:x===3?cropTime/3:0};
    }
    return {version:2,routeVersion:1,readPapers:[],...Characters.initial(),forgeVersion:7,forgeLevels:{},gymLevels:{},coins:0,trade:newTrade(1),orders:[],learned:[],spell:'pulse',bookSpell:'pulse',day:1,minute:480,level:0,objects,plots,cropTime,edits:{},finishes:{},shapes:{},drops:[],displays:[],bag:{wood:14,stone:10,iron:3,block:12,med:3,seed:6,spore:5,ammo:12},weapon:'unarmed',blueprints:[],friends:[],queue:[2,3],audio:true,shake:100,reduceFlash:false,dynamicLighting:true,
      ...initialVisibility,cabinVersion:2,raids:0,returned:0,crops:0,harvests:0,log:[],cleared:[]};
  }
  // Integer cells are indexed by the height of their top face. Gaps remain air.
  const bottom=-5;
  const coastRadii=level=>({x:9.85+level*1.85,z:6.85+level*1.55});
  // Coast noise adds at most 14.55%. Keep the original reclamation area
  // on small islands and one extra row for legacy saves and shore drops.
  const limits=islandLevels.map((_,level)=>{
    const {x,z}=coastRadii(level);
    return {x:Math.max(16,Math.ceil(x*1.15)),z:Math.max(12,Math.ceil(z*1.15))}
  });
  function outside(x,z,level=0,padding=0){
    const edge=limits[level]||limits[0];
    return Math.abs(x)>edge.x+padding||Math.abs(z)>edge.z+padding
  }
  function coast(x,z,level){
    if(level&&z>=6&&x>=-1&&x<=5)return coast(x,z,0);
    const radius=coastRadii(level);
    const a=Math.atan2(z,x),r=Math.hypot(x/radius.x,z/radius.z);
    return (1+.047*Math.sin(5*a+.8)+.044*Math.cos(3*a)+.032*Math.cos(8*a)+.045*(hash(x,z)-.5)-r)*7;
  }
  function dock(x,z){return Math.abs(x)<=.5&&z>=5.5&&z<=9.45}
  function bounds(w){
    if(!w.home)return {left:0,top:0,width:w.map.w,height:w.map.h};
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const {x,z} of w.tiles){
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,z);bottom=Math.max(bottom,z)
    }
    return {left,top,width:right-left+1,height:bottom-top+1}
  }
  // The scene and the memoir share the original document. Collection belongs to the reader.
  const hasReadPaper=(s,o)=>s.readPapers?.includes(o.id)??false;
  const homePapers=[{kind:'paper',id:'home-pier',x:0,z:5,y:0,form:'letter',place:'潮生岛 · 码头',name:'给收网的阿叔',
    text:'阿叔，您说老挂网的地方，以前是我家厨房。\n下回退潮，您要是还去摘网，帮我看看窗台上那只蓝边碗还在不在。要是还在，捎上来给我吧。',note:'碗底下刻了个春字。'}];
  // Cache only procedural cells. Edits, crops and mutable height columns
  // always belong to the current save. New shores never lift older ground.
  const coastlines=[];
  function coastline(level){
    if(coastlines[level])return coastlines[level];
    const edge=limits[level],cells=[];
    for(let z=-edge.z-1;z<=edge.z+1;z++)for(let x=-edge.x-1;x<=edge.x+1;x++){
      const margin=coast(x,z,level);
      const highland=z<=-5&&x<-1||z<=-4&&x>5;
      // Keep all four original layouts, including their low beaches.
      const original=level>3&&highland?coast(x,z,3):margin;
      const raised=highland&&(original<=0||original>.2);
      const base=margin>0?(raised?1:0):null;
      cells.push({x,z,id:key(x,z),margin,base})
    }
    const area=cells.reduce((n,t)=>n+(t.base!==null),0);
    return coastlines[level]={cells,area}
  }
  const landArea=level=>coastline(level).area;
  function expandIsland(s,w){
    const next=s.level+1;
    if(!islandLevels[next])return;
    // A few low beach cells in the original layouts become plateaus.
    // Preserve their previous surface, including planted and painted blocks.
    if(next<=3)for(const {x,z,id,base} of coastline(next).cells){
      if(base===1&&!s.edits[id]&&w.byCell[id]?.base===0)s.edits[id]=w.get(x,z).slice()
    }
    s.level=next
  }
  function home(s){
    const cols=Object.create(null), tiles=[],byCell=Object.create(null);
    const level=Number.isInteger(s.level)&&limits[s.level]?s.level:0;
    for(const {x,z,id,margin,base} of coastline(level).cells){
      let col=s.edits[id]|| (base===null?[]:Array.from({length:base-bottom+1},(_,i)=>i+bottom));
      if(!col.length)continue;
      cols[id]=col;
      let tile={x,z,y:col.at(-1),base,margin,kind:margin<.91&&base!==null&&col.at(-1)===base?'sand':'grass'};
      if((Math.abs(x)<1&&z>=0&&z<=5)||(z===0&&x>=-4&&x<=4)||(z===-1&&x>=2&&x<=5)||(x===-4&&z<0&&z>=-2))tile.kind='path';
      tiles.push(tile);byCell[id]=tile;
    }
    const get=(x,z)=>cols[key(Math.round(x),Math.round(z))];
    const floor=(x,z,feet=9)=>{
      if(Math.abs(x)<.96&&dock(0,z))return 0;
      let col=get(x,z);if(!col)return null;
      for(let i=col.length-1;i>=0;i--){
        let h=col[i];if(h<=feet+1&&!col.includes(h+1)&&!col.includes(h+2))return h;
      }
      return null;
    };
    const roof=(x,z,y)=>(get(x,z)||[]).some(h=>h>y+2);
    const objects=s.objects;
    for(const o of objects)if(!['dock','boat'].includes(o.kind))o.y=get(o.x,o.z)?.at(-1)??0;
    // Derive the span from adjoining walls, including ones built after the door.
    const rails=new Map();
    for(const o of objects)if(o.kind==='fence'||isHomeDoor(o.kind))rails.set(key(Math.round(o.x),Math.round(o.z)),o);
    function alongZ(x,z,y,skip){
      function joins(i,j){
        const rail=rails.get(key(i,j));
        return Number(!!(rail&&rail!==skip&&rail.y===y||get(i,j)?.includes(y+1)))
      }
      return joins(x,z-1)+joins(x,z+1)>joins(x-1,z)+joins(x+1,z)
    }
    // Missing turn preserves automatic alignment for old fences and doors.
    // An explicit zero keeps a manually aligned rail fixed as neighbours change.
    const turnAt=(kind,x,z,y,skip)=>(kind==='fence'||isHomeDoor(kind))&&Number.isInteger(z)&&alongZ(x,z,y,skip)?3:0;
    const turned=new Set(objects.filter(o=>(o.turn??turnAt(o.kind,o.x,o.z,o.y))&1));
    const turnOf=o=>o.turn??(turned.has(o)?3:0);
    const cabins=objects.filter(o=>o.kind==='largeCabin');
    function cabinAt(x,z,y){
      for(const o of cabins)if(o.y===y&&cabinFloor(...cabinLocal(o,x,z)))return o
    }
    function intersects(x,z,kind,o,turn){
      const hit=overlaps(x,z,kind,o,turn,turnOf(o));
      if(kind==='pot'&&o.kind==='stove'&&x===o.x&&z===o.z)return false;
      if(o.kind!=='largeCabin')return hit;
      const [u,v]=cabinLocal(o,x,z),[a,b]=dimensions(kind,turn^turnOf(o))||[1,1];
      const dx=a/2,dz=b/2,{w,d,wall}=cabinRoom;
      // Keep one landing clear on each side of the threshold.
      if(Math.abs(u)<.5+dx&&Math.abs(v-d)<1.5+dz)return true;
      if(!hit||!buildGroups.家具.includes(kind)&&!buildGroups.厨房家具.includes(kind))return hit;
      return Math.abs(u)+dx>w-wall/2||Math.abs(v)+dz>d-wall/2||touchesDesk(u,v,dx,dz)
    }
    function occupies(o,x,z,pad=0){
      const [a,b]=dimensions(o.kind,turned.has(o));
      if(Math.abs(o.x-x)>=a/2+pad||Math.abs(o.z-z)>=b/2+pad)return false;
      if(o.kind!=='largeCabin')return true;
      const [u,v]=cabinLocal(o,x,z),{w,d,wall,post}=cabinRoom;
      if(Math.abs(Math.abs(u)-w)<post/2+pad&&Math.abs(Math.abs(v)-d)<post/2+pad)return true;
      if(Math.abs(u)>=w+wall/2+pad||Math.abs(v)>=d+wall/2+pad)return false;
      return !cabinFloor(u,v,pad)||touchesDesk(u,v,pad)
    }
    function obstacle(x,z,pad=.12){
      // A detour can probe over a thousand half-tile nodes. Reject distant
      // objects before looking up sizes and rotation. Read the live list in
      // order so a moved object or an opened door takes effect immediately.
      const reach=maxHalfExtent+pad;
      for(const o of objects){
        if(Math.abs(o.x-x)>=reach||Math.abs(o.z-z)>=reach)continue;
        if(o.kind!=='dock'&&size[o.kind]&&!(o.open&&isHomeDoor(o.kind))&&occupies(o,x,z,pad))return o
      }
    }
    const finish=(x,z,y)=>s.finishes?.[finishKey(x,z,y)];
    const shape=(x,z,y)=>s.shapes?.[finishKey(x,z,y)]??null;
    // Keep integer cell addresses for digging and ceilings. Actual foot height
    // varies within a stair, including across the midpoint of negative cells.
    function surface(x,z,y){
      const i=Math.round(x),j=Math.round(z),kind=shape(i,j,y);
      if(!kind)return y;
      if(kind==='slab')return y-.5;
      const dir=stairDirs[kind];
      return dir&&(x-i)*dir.dx+(z-j)*dir.dz<0?y-.5:y
    }
    return {papers:homePapers,level,tiles,get,floor,roof,objects,obstacle,occupies,cabinAt,alongZ,turned,turnAt,turnOf,intersects,byCell,finish,shape,surface,home:true,theme:'home',
      visible:(x,z,cut)=>get(x,z)?.filter(h=>h<=cut).at(-1)??null};
  }
  // Chunk lists hold references only. Collision, sight and navigation use
  // flat cell indices so no string keys are allocated while moving.
  const gatherTime={pine:1.6,apple:1.6,bush:1.2,rock:2,ore:2.4};
  const gatherable=k=>Object.hasOwn(gatherTime,k);
  // Both peers derive the local forecast from the island clock.
  const climates={
    clear:{kind:'clear',name:'晴',light:1,visibility:1},
    rain:{kind:'rain',name:'降雨',light:.86,visibility:.85,rain:1},
    snow:{kind:'snow',name:'降雪',light:.9,visibility:.8,snow:1},
    fog:{kind:'fog',name:'浓雾',light:.93,visibility:.65,fog:1},
    highTide:{kind:'highTide',name:'大涨潮',light:.56,visibility:.4,rain:1,fog:1,tide:1},
    lab:{kind:'lab',name:'地下',light:1,visibility:1}
  };
  // The map ID determines both the forecast and when the front arrives.
  // Keep the home calendar stable for farms, including during expeditions.
  // The home seed keeps the first morning dry until 09:00.
  const weatherSeeds=new Map([['home',44135]]);
  function weatherSeed(id){
    if(!weatherSeeds.has(id)){
      let seed=2166136261;
      for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
      weatherSeeds.set(id,seed)
    }
    return weatherSeeds.get(id)
  }
  // Jitter successive boundaries by up to an hour each. A six-hour spacing
  // therefore gives 4–8 hours per front, even across midnight and save loads.
  const minDuration=4*60,maxDuration=8*60;
  const interval=(minDuration+maxDuration)/2,jitter=(maxDuration-minDuration)/4;
  function frontStart(slot,seed){
    return slot*interval+Math.floor(hash(slot,0,seed)*(2*jitter+1))-jitter
  }
  function anchor(slot,seed,wet){
    const roll=hash(slot,17,seed);
    return roll<.8?climates.clear:roll<.92?wet:climates.fog
  }
  function forecast(slot,theme,seed){
    // Only expedition fronts can be replaced. This also excludes the
    // warning and retreat when sampling neighbouring slots at home.
    if(theme!=='home'&&slot>=2&&slot%8===2+Math.floor(hash(Math.floor(slot/8),31,seed)*6))return climates.highTide;
    const wet=theme==='snow'?climates.snow:climates.rain;
    if(slot%2===0)return anchor(slot,seed,wet);
    // Fill odd slots from their two neighbours. Never merge consecutive
    // fronts of the same type, without replaying the calendar from day one.
    const a=anchor(slot-1,seed,wet),b=anchor(slot+1,seed,wet);
    if(a!==climates.clear&&b!==climates.clear)return climates.clear;
    if(a===wet||b===wet)return climates.fog;
    if(a===climates.fog||b===climates.fog)return wet;
    return hash(slot,17,seed)<.6?wet:climates.fog
  }
  const warningMinutes=30;
  function weather(s,map){
    const theme=typeof map==='string'?map:map?.theme||'home';
    if(theme==='lab')return climates.lab;
    const id=map?.id||theme,seed=weatherSeed(id);
    const minute=((s.day??1)-1)*1440+s.minute-seed%interval;
    let slot=Math.floor((minute+jitter)/interval);
    let start=frontStart(slot,seed);
    if(start>minute)start=frontStart(--slot,seed);
    const next=forecast(slot,theme,seed),end=frontStart(slot+1,seed);
    const age=minute-start,left=end-minute;
    if(left<=warningMinutes&&forecast(slot+1,theme,seed)===climates.highTide){
      const warning=1-left/warningMinutes;
      return {...next,kind:'tideWarning',name:'大涨潮将至',warning,tideId:id+':'+(slot+1),
        seconds:Math.ceil(left/2),light:next.light*(1-.32*warning)}
    }
    // Enter over three seconds after the warning. The whole retreat uses
    // the standard twelve-second fade, even across midnight or a reload.
    const high=next===climates.highTide,t=age/(high?6:24);
    const sky=high?{...next,tideId:id+':'+slot,tideAge:age/2,tideLeft:left/2}:next;
    if(t>=1)return sky;
    const prev=forecast(slot-1,theme,seed);
    const a=t*t*(3-2*t),mix=k=>(prev[k]||0)*(1-a)+(next[k]||0)*a;
    return {...sky,name:high?next.name:prev.tide?'退潮':'转'+next.name.slice(-1),
      light:high?prev.light*.68*(1-a)+next.light*a:mix('light'),visibility:mix('visibility'),
      rain:mix('rain'),snow:mix('snow'),fog:mix('fog'),tide:mix('tide')}
  }
  // One host-selected manifest per departure. Keep object order stable for checkpoints and co-op flags.
  function voyage(map,seed){
    if(!map?.events?.length||!map.crossings?.length||map.crossings.some(([a,z,b])=>z+1>=map.h||b>=map.w)||!Number.isInteger(seed))return map;
    const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    const pick=list=>list[Math.floor(rand()*list.length)];
    const supply=pick(map.events.filter(e=>!e.hot)),danger=pick(map.events.filter(e=>e.hot));
    const selected=[supply,danger];
    const objects=map.objects.map(o=>{
      const event=selected.find(e=>e.x===o.x&&e.z===o.z);
      if(!event||o.kind!=='container')return o;
      const loot={...o.loot};add(loot,event.loot);
      limitMedicineLoot(loot);
      return {...o,loot,event:event.hot?'alarm':'aid',name:(event.hot?'警戒物资 · ':'增援物资 · ')+o.name}
    });
    const snow=map.theme==='snow';
    // Preserve the original two islands' seed sequence. Later islands share
    // terrain palettes, so their encounter pools come from the authored roster.
    // Reserve one spawn per kind away from the alarm and leave the elite
    // and vault posts in place when adding a roaming patrol.
    const roster=map.stage>1?new Map():null;
    if(roster)for(const e of map.enemies){
      // Hand-placed sentries never change the rolls for existing routes or crossings.
      if(e.sentry)continue;
      const saved=roster.get(e.kind);
      if(!saved||dist(e,danger)>dist(saved,danger))roster.set(e.kind,e)
    }
    const groups=roster?[
      ['wolf','stag'],['boar','thornboar'],['gull','tern'],['crawler','hound','hermit'],['security','drone','fisher']
    ].map(group=>group.filter(k=>roster.has(k))).filter(group=>group.length>1):
      snow?[['wolf','boar','owl'],['hound','security','drone'],['sled','sniper']]:
      [['sweeper','crawler','hermit'],['security','scanner','fisher'],['gull','drone']];
    const reinforcements=roster?['guard','sawbot','reaper','rockcrab','reefcrab','goldRider'].filter(k=>roster.has(k)):
      snow?['bear','plow','suppressor']:['riot','carrier','medic'];
    const enemies=map.enemies.map(e=>{
      if(e.sentry||roster?.get(e.kind)===e)return e;
      if(!roster&&e.kind==='alpha'&&rand()>.42)return {...e,kind:'wolf'};
      const bag=groups.find(list=>list.includes(e.kind));
      if(!bag||rand()>.4)return e;
      return {...e,kind:pick(bag)}
    });
    // Reinforcements take an existing sentry position, never a random blocked tile.
    const posts=enemies.filter(e=>!e.sentry&&!['hare','deer','alpha','goldLord'].includes(e.kind)&&dist(e,danger)<17&&dist(e,danger)>2&&
      (!roster||roster.get(e.kind)!==e&&!reinforcements.includes(e.kind)));
    if(posts.length&&reinforcements.length){
      const index=enemies.indexOf(pick(posts));
      enemies[index]={...enemies[index],kind:pick(reinforcements),patrol:true}
    }
    // Only overlay open water. No permanent route, lock or authored encounter is removed.
    const [west,z,east,name]=pick(map.crossings),grid=map.grid.slice();
    const crossing={x:Math.round((west+east)/2),z,name,event:true,west,east};
    for(let j=z-1;j<=z+1;j++){
      const row=grid[j];
      grid[j]=row.slice(0,west)+row.slice(west,east+1).replaceAll('~','=')+row.slice(east+1)
    }
    const report=name+'开放　补给 · '+supply.name+'　警戒 · '+danger.name;
    return {...map,grid,objects,enemies,report,crossing,places:[crossing,...map.places,...selected.map(e=>({x:e.x,z:e.z,name:e.hot?'⚠ 警戒物资':'＋ 增援物资',event:e.hot?'alarm':'aid'}))]}
  }
  function raid(map,rollLoot=true,includeKey=true){
    const {theme,w:width,h:height}=map,lab=theme==='lab',span=12;
    const tiles=[],objects=map.objects.filter(o=>includeKey||!o.keyNpc).map(o=>({...o,y:0}));
    const cols=Math.ceil(width/span),rows=Math.ceil(height/span);
    const chunks=Array.from({length:cols*rows},()=>({tiles:[],objects:[]}));
    const chunk=(x,z)=>chunks[Math.floor(z/span)*cols+Math.floor(x/span)];
    function near(x,z,r,group='objects'){
      const out=[];
      for(let j=Math.max(0,Math.floor((z-r)/span));j<=Math.min(rows-1,Math.floor((z+r)/span));j++){
        for(let i=Math.max(0,Math.floor((x-r)/span));i<=Math.min(cols-1,Math.floor((x+r)/span));i++){
          out.push(...chunks[j*cols+i][group])
        }
      }
      return out
    }
    const cells=new Array(width*height),blocked=new Array(width*height),walls=new Uint8Array(width*height);
    const terrain={'#':'wall','^':theme==='snow'?'glacier':'crag','H':'foundation','i':'planks','f':'iceLake','F':'iceLake','=':'bridge',':':lab?'guide':theme==='snow'?'snowpath':'path','.':lab?'steel':theme==='snow'?'snow':'grass'};
    terrain.m='mine';
    const levels=map.elevation?new Uint8Array(width*height):null;
    let peak=0;
    const index=(x,z)=>x<0||z<0||x>=width||z>=height?-1:z*width+x;
    for(let z=0;z<height;z++)for(let x=0;x<width;x++){
      const kind=terrain[map.grid[z][x]];if(!kind)continue;
      const n=z*width+x,c=map.grid[z][x];
      const base=levels?(levels[n]=parseInt(map.elevation[z][x],36)):0;
      const t={x,z,y:base+(kind==='wall'?2:0),kind};
      peak=Math.max(peak,t.y);
      tiles.push(t);cells[z*width+x]=t;chunk(x,z).tiles.push(t);
      if(map.ice&&x>=map.ice[0]&&x<=map.ice[2]&&z>=map.ice[1]&&z<=map.ice[3]&&c===':')t.kind='iceLake';
      if(map.crossing&&c==='='&&Math.abs(z-map.crossing.z)<=1&&x>=map.crossing.west&&x<=map.crossing.east){
        if(theme==='snow')t.kind='iceLake';
        else t.pontoon=true
      }
      if(map.id==='tideport'){
        if(c===':'){
          t.kind='quaypath';
          if(z>=193&&x>=122&&x<=130)t.kind='bridge';
        }
        if(c==='i'){
          if(x>=30&&x<=64&&z>=79&&z<=99)t.kind=Math.abs(x-47)===2?'clinicEdge':'clinicTile';
          if(z>=103&&z<=125&&x>=107&&x<=145)t.kind=Math.abs(x-126)===3?'curb':'hallTile';
          if(map.liner&&Math.abs(z-map.liner.z)<=8&&Math.abs(x-map.liner.x)<=42)t.kind='promenade';
          if(z<26||z>190||x>=185)t.kind='steel'
        }
      }
      if(c==='#'||c==='H')walls[n]=1;
      if(c==='^'||c==='F')blocked[n]=t
    }
    const cellAt=(x,z)=>cells[index(Math.round(x),Math.round(z))];
    // Use a continuous walking plane even on stairs, as on the interior flights.
    for(const run of map.inclines||[]){
      const {x,z,dx,dz,length,width,low,high}=run,grade=(high-low)/length;
      for(let i=0;i<length;i++)for(let j=-Math.floor(width/2);j<width/2;j++){
        const t=cellAt(x+i*dx-j*dz,z+i*dz+j*dx);
        if(!t)continue;
        t.incline={run,grade,i,j};
        t.y=low+grade*(i+.5)
      }
    }
    function heightAt(x,z){
      const t=cellAt(x,z);
      if(!t?.incline)return t?.y??0;
      const {run,grade}=t.incline;
      return t.y+grade*((x-t.x)*run.dx+(z-t.z)*run.dz)
    }
    // A cliff separates two walkable cells. Test the shared edge, so the
    // pathfinder can still approach either cell from its other neighbours.
    function joins(a,b){
      if(!a||!b)return false;
      if(!a.incline&&!b.incline)return a.y===b.y;
      if(a.incline&&b.incline)return a.incline.run===b.incline.run;
      const {run,i}=a.incline||b.incline;
      const t=a.incline?a:b,other=t===a?b:a;
      const along=(other.x-t.x)*run.dx+(other.z-t.z)*run.dz;
      return along===-1&&i===0&&other.y===run.low||
        along===1&&i===run.length-1&&other.y===run.high
    }
    function connected(x,z,u,v){
      const a=cellAt(x,z),b=cellAt(u,v);
      if(!a||!b)return false;
      if(a===b)return true;
      if(a.x===b.x||a.z===b.z)return joins(a,b);
      const c=cellAt(x,v),d=cellAt(u,z);
      return joins(a,c)&&joins(c,b)||joins(a,d)&&joins(d,b)
    }
    const exit={x:map.exit[0],z:map.exit[1],y:0,kind:lab?'lift':'exit',name:lab?'乘升降机返回地面':map.exitName||(map.id==='tideport'?'北部防波堤':'撤离点')};
    const firstExit=objects.findIndex(o=>o.kind==='exit'||o.kind==='lift');
    objects.splice(firstExit<0?objects.length:firstExit,0,exit);
    // Interiors are part of the same terrain, combat space and object list.
    // Only the viewer's roof cutaway changes when crossing the threshold.
    // Bridge planks and street markings follow the local road direction.
    for(const [x,z,u,v,r,...walks] of map.roads||[]){
      const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len;
      const pad=theme==='snow'?r+1:r;
      for(let i=Math.min(x,u)-pad;i<=Math.max(x,u)+pad;i++)for(let j=Math.min(z,v)-pad;j<=Math.max(z,v)+pad;j++){
        const t=cellAt(i,j);
        if(!t||!['snowpath','quaypath','avenue','bridge'].includes(t.kind))continue;
        const along=(i-x)*dx+(j-z)*dz,across=(j-z)*dx-(i-x)*dz;
        const cap=theme==='snow'?.5:r;
        const rim=theme==='snow'&&t.kind==='bridge'?1:.5;
        if(along< -cap||along>len+cap||Math.abs(across)>r+rim)continue;
        const junction=!!t.road;
        if(junction&&Math.abs(t.road.across)<Math.abs(across)){t.road.junction=true;continue}
        t.road={dx,dz,r,across,along,junction,walk:walks.includes(dx?i:j)};
        if(t.kind==='quaypath')t.kind='avenue'
      }
    }
    // The park shortcuts use a continuous local basis for grass, gravel
    // and stepping stones. The verge extends through the whole edge tile.
    for(const [x,z,u,v] of map.footpaths||[]){
      const len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len;
      for(let j=Math.min(z,v);j<=Math.max(z,v);j++)for(let i=Math.min(x,u)-5;i<=Math.max(x,u)+5;i++){
        const t=cellAt(i,j),across=(j-z)*dx-(i-x)*dz;
        if(t?.kind==='grass'&&Math.abs(across)<3.4)t.footpath={dx,dz,across,along:(i-x)*dx+(j-z)*dz}
      }
    }
    // Put the search point just outside the rear bumper. The body stays
    // solid even when the cargo is empty. Only storage goes into raid saves.
    const vehicles=[];
    const holds={sedan:'小轿车 · 后备箱',ambulance:'救护车 · 医疗舱',boxTruck:'厢式货车 · 货厢',flatbed:'平板货车 · 车斗'};
    for(const v of map.vehicles||[]){
      const {x,z,w,d,model,heading,paint,damage}=v;
      const car={x:x+(w-1)/2,z:z+(d-1)/2,w,d,key:['vehicle',model,heading,paint,damage].join(':')};
      const dx=[1,0,-1,0][heading],dz=[0,1,0,-1][heading];
      car.storage={kind:'vehicle',model,name:holds[model],loot:{...v.loot},
        x:car.x-dx*(w/2+.01),z:car.z-dz*(d/2+.01)};
      objects.push(car.storage);
      vehicles.push(car);
      for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++){
        blocked[index(i,j)]=car;
        cellAt(i,j).vehicle=car
      }
    }
    const spans=[...(map.spans||[])],bridgeLights=[];
    if(map.crossing){
      const {west,east,z}=map.crossing;
      for(const side of [-1,1]){
        let a=west;
        while(a<=east){
          const b=z+side;
          if(map.grid[b][a]!=='='||map.grid[b+side][a]!=='~'){a++;continue}
          const start=a++;
          while(a<=east&&map.grid[b][a]==='='&&map.grid[b+side][a]==='~')a++;
          spans.push([theme==='snow'?'ice':'pontoon',start-.5,b+side*.5,a-.5,b+side*.5])
        }
      }
    }
    // Short sections can be culled individually. Lanterns belong to the
    // parapet, with no solid object or post in a walkable lane.
    const rails=[];
    for(const [style,x,z,u,v,inside] of spans){
      const len=Math.hypot(u-x,v-z);
      const n=style==='suspension'?8:style==='arch'?4:Math.max(1,Math.round(len/(style==='ice'?5:3)));
      const dx=(u-x)/n,dz=(v-z)/n;
      // Clip the exposed ends of diagonal boards at the inside face of
      // the beam. Cache the signed distance and normal only on edge tiles.
      if(inside){
        const nx=-inside*(v-z)/len,nz=inside*(u-x)/len;
        for(let i=Math.floor(Math.min(x,u))-1;i<=Math.max(x,u)+1;i++)
          for(let j=Math.floor(Math.min(z,v))-1;j<=Math.max(z,v)+1;j++){
            const tile=cellAt(i,j);
            if(tile?.kind!=='bridge')continue;
            const d=(i-x)*nx+(j-z)*nz,s=((i-x)*(u-x)+(j-z)*(v-z))/len;
            if(Math.abs(d)<1&&s>=0&&s<=len)(tile.cuts??=[]).push({nx,nz,d})
          }
      }
      for(let i=0;i<=n;i++){
        const a=x+i*dx,b=z+i*dz;
        const end=i===0||i===n,light=end||i%2===0;
        if(light){
          const tall=end&&!['timber','pier','quay','pontoon'].includes(style);
          bridgeLights.push({x:a,z:b,radius:6.8,y:style==='ice'?1.47:tall?1.87:1.34})
        }
        const post=style==='suspension'&&(i===1||i===n-1)?'tower':end?'end':light?'lit':'plain';
        rails.push({key:'post:'+style+':'+post,x:a,z:b});
        if(i===n||style==='ice')continue;
        const k=inside||style==='suspension'||style==='arch'?i:0;
        rails.push({key:['span',style,dx.toFixed(3),dz.toFixed(3),k,inside||0].join(':'),x:a+dx/2,z:b+dz/2})
      }
    }
    if(map.liner)for(const [dx,side,width,len] of map.liner.gangways){
      for(const s of [-1,1])bridgeLights.push({x:map.liner.x+dx+s*width/2,z:map.liner.z+side*(8+len/2),radius:5.5})
    }
    // Index the track centre lines once. Sleepers keep their phase around
    // bends and rendering a tile never scans the rest of the mine.
    for(const route of map.mine?.tracks||[]){
      let offset=0;
      for(let i=1;i<route.length;i++){
        const [x,z]=route[i-1],[u,v]=route[i],len=Math.hypot(u-x,v-z);
        if(!len)continue;
        const seg={x,z,dx:(u-x)/len,dz:(v-z)/len,len,offset};
        for(let a=Math.min(x,u)-1;a<=Math.max(x,u)+1;a++)for(let b=Math.min(z,v)-1;b<=Math.max(z,v)+1;b++){
          const t=cellAt(a,b);
          if(t?.kind==='mine')(t.rails??=[]).push(seg)
        }
        offset+=len
      }
    }
    if(map.mine){
      const portals=map.mine.frames.filter(p=>p[3]);
      for(const t of tiles){
        if(t.kind==='glacier'&&[[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>cellAt(t.x+a,t.z+b)?.kind==='mine'))
          t.kind='seam';
        if(t.kind==='mine')t.cover=Math.max(0,Math.min(1,...portals.map(([x,z,side])=>.48+(side?t.x-x:z-t.z)/7)))
      }
    }
    const roomAt=(x,z)=>cellAt(x,z)?.room;
    // Street buildings use walkable furniture aisles and the map's existing
    // walls. Keep the station-specific equipment and search rules separate.
    const houses=map.houses||[],houseAt=(x,z)=>cellAt(x,z)?.house;
    function sheltered(x,z){
      const t=cellAt(x,z);
      return lab||!!t?.room||!!t?.house||t?.kind==='mine'
    }
    for(const house of houses){
      const {x,z,w,d,style}=house;
      for(let j=-d;j<=d;j++)for(let i=-w;i<=w;i++){
        const t=cellAt(x+i,z+j);
        if(!t)continue;
        t.house=house;
        if(t.kind==='wall'){t.kind='foundation';t.y-=2;continue}
        if(style==='liner'){
          t.kind=Math.abs(i)<=2||Math.abs(j)<=1?'saloon':'promenade';
          continue
        }
        if(w>6){
          if(style==='polar')t.kind=Math.abs(i)<=2||Math.abs(j)<=1?'guide':i<0?'clinicTile':'steel';
          if(style==='books')t.kind=Math.abs(i)<=2||Math.abs(j)<=1?'carpet':'planks';
          if(style==='seats'&&Math.abs(i)<=3&&Math.abs(j)<=3)t.kind='compass';
          continue
        }
        const aisle=Math.abs(i)<=1&&j>=-1&&j<d;
        t.kind=style==='clinic'?'clinicTile':style==='engine'?'steel':
          aisle?(style==='lodge'?'carpet':'rug'):'planks'
      }
    }
    if(map.liner){
      const {x,z,gangways}=map.liner;
      for(const [dx,side,width,length] of gangways){
        for(let j=1;j<=length;j++)for(let i=-(width-1)/2;i<width/2;i++){
          const t=cellAt(x+dx+i,z+side*(8+j));
          t.kind='gangway';t.stripe=Math.abs(i)===(width-1)/2?Math.sign(i):0
        }
      }
    }
    for(const o of objects)if(o.kind==='station'){
      o.exterior='station:'+(o.role||'weather')+':'+(o.kit||0);
      for(let j=-2;j<=5;j++)for(let i=-2;i<=2;i++){
        const t=cells[index(o.x+i,o.z+j)];
        if(!t)continue;
        if(t.kind==='planks')t.room=o;
        if(j>=4)t.porch=o;
        if(Math.abs(i)<=1&&Math.abs(j)<=1){
          if(o.role==='ice')t.kind='steel';
          else if(o.role==='wind')t.kind=i===0?'guide':'steel';
          else if(o.role!=='relay'||i===0)t.kind='rug'
        }
      }
    }
    const nearbyStation=(x,z)=>{const t=cellAt(x,z);return t?.room||t?.porch};
    const flags=[],fixtures=[];
    for(const [i,o] of objects.entries()){
      if(o.keyNpc==='herbalist')o.characterId=herbalist;
      // Roll once per expedition on the host's copy, never on a reopened box or a manual drop.
      if(o.loot){
        o.loot={...o.loot};
        if(rollLoot&&['container','locker','firstaid'].includes(o.kind)){
          add(o.loot,valuables());add(o.loot,accessoryDrop(o));
          if(o.kind!=='firstaid'){
            add(o.loot,smithDrop(o.kind==='locker'));add(o.loot,magicDrop(o.kind))
          }
        }
        limitMedicineLoot(o.loot)
      }
      o.y=o.storey?flight.top*(o.storey===2?1:o.storey):heightAt(o.x,o.z);
      chunk(o.x,o.z).objects.push(o);
      if(['station','boathouse','watchpost','dome'].includes(o.kind)){
        o.site=true;
        if(o.kind!=='station')walls[index(o.x,o.z)]=1;
        fixtures.push(o)
      }else if(roomAt(o.x,o.z)){
        o.room=roomAt(o.x,o.z);
        blocked[index(o.x,o.z)]=o;
        if(o.loot)flags.push(i)
      }
      const fixture=o.kind==='container'&&!['pack','schoolbag','aid','case','creel'].includes(o.model);
      // These freestanding obstacles also mask vision and light. Their meshes
      // remain normal objects, not full-height terrain walls.
      if(o.cover||lab&&o.kind==='tank'||o.model==='pier'&&houseAt(o.x,o.z)?.style==='palace'){
        walls[index(o.x,o.z)]=1
      }
      if(o.storey){
        if(o.kind==='prop'||fixture)(cellAt(o.x,o.z).blockedFloors??=new Set()).add(o.y)
      }else if(fixture||['rock','ore','pine','apple','bush','tank','radar','fan','door','prop'].includes(o.kind))blocked[index(o.x,o.z)]=o;
      if(!o.broken&&(o.lit||['stairs','exit','door','lamp','console','lift','hatch','recorder','friend','npc'].includes(o.kind)))fixtures.push(o);
      if(['container','vehicle','door','sign','radio','npc','console','friend'].includes(o.kind))flags.push(i)
    }
    const tile=(x,z)=>cells[index(x,z)];
    const {half,top,front}=flight;
    // A run joins two specific levels. Ships have more than one opening on
    // the same floor, and lower decks use signed heights below the waterline.
    const runs=new Map();
    for(const h of houses){
      if(h.decks)runs.set(h,h.flights.map((x,i)=>({x,base:(i-2)*top})));
      else if(h.floors===2)runs.set(h,[{x:h.x,base:0}])
    }
    function flightAt(h,x,z,y){
      if(!h||z>=h.z-h.d+front)return;
      return runs.get(h)?.find(r=>y>=r.base&&y<=r.base+top&&Math.abs(x-r.x)<half)
    }
    function solid(x,z){
      const i=index(Math.round(x),Math.round(z)),o=blocked[i];
      return !cells[i]||!!walls[i]||!!o&&!o.open&&!o.gone||!!flightAt(cells[i].house,x,z,0)
    }
    if(map.inclines?.length)solid.connected=connected;
    function deckSolid(x,z,y){
      if(!y)return solid(x,z);
      const t=cellAt(x,z),h=t?.house;
      if(!runs.has(h))return solid(x,z)||Math.abs(heightAt(x,z)-y)>.65;
      return y%top!==0||y>top||y<(h.decks?-2*top:top)||Math.abs(x-h.x)>=h.w-.5||Math.abs(z-h.z)>=h.d-.5||
        !!t.blockedFloors?.has(y)||!!flightAt(h,x,z,y)
    }
    const upperSolid=(x,z)=>deckSolid(x,z,top);
    // Check the actor's centre against both rails before testing the four
    // corners against furniture. Only the two open ends connect the floors.
    function footing(p,x,z){
      const h=houseAt(x,z),r=.18,feet=p.y||0;
      if(!runs.has(h)&&!runs.has(houseAt(p.x,p.z))){
        if(!connected(p.x,p.z,x,z))return null;
        for(const i of [-r,r])for(const j of [-r,r])if(solid(x+i,z+j))return null;
        return heightAt(x,z)
      }
      if(runs.has(h)){
        const v=z-h.z+h.d;
        const run=flightAt(h,x,z-r,feet);
        if(run){
          if(v<.5+r||v>front-r)return null;
          if(feet%top===0&&Math.abs(p.x-run.x)<half)return null;
          const y=run.base+(x-run.x+half)*top/(2*half);
          return Math.abs(y-feet)<.32?y:null
        }
        if(feet%top!==0){
          const old=flightAt(h,p.x,p.z,feet);
          if(!old||v>front-r||v<.5+r||Math.abs(x-old.x)<half)return null;
          const landing=old.base+(x<old.x?0:top);
          return Math.abs(landing-feet)<.32?landing:null
        }
      }
      for(const i of [-r,r])for(const j of [-r,r]){
        // Don't let a corner catch on the first or last riser.
        const edge=flightAt(h,x+i,z+j,feet);
        if(edge&&Math.abs(x-edge.x)>=half)continue;
        if(deckSolid(x+i,z+j,feet))return null
      }
      return feet||heightAt(x,z)
    }
    function openHouse(x,z,enemies){
      const room=houseAt(x,z);
      if(room)return room;
      for(const [dx,dz] of [[0,-1],[0,1],[1,0],[-1,0]]){
        const b=houseAt(x+dx*1.8,z+dz*1.8);
        if(!b)continue;
        const i=dx?b.x-dx*b.w:Math.round(x),j=dz?b.z-dz*b.d:Math.round(z);
        if(!solid(i,j))return b
      }
      // Let the viewer see a sentry firing out of an open doorway, even
      // from beyond the porch. A closed shutter still blocks that line.
      for(const e of enemies||[]){
        if(!(e.alert||e.charge||e.attack)||e.hp<=0)continue;
        const b=houseAt(e.x,e.z);
        if(!b||Math.abs(x-e.x)>10||Math.abs(z-e.z)>10)continue;
        const n=Math.ceil(Math.hypot(x-e.x,z-e.z)*7);
        let j=1;
        while(j<n&&!solid(e.x+(x-e.x)*j/n,e.z+(z-e.z)*j/n))j++;
        if(j===n)return b
      }
    }
    const hatch=fixtures.find(o=>o.kind==='hatch');
    // Append the host's roll in the same slot on both clients. Never move the fixed NPC.
    function placeRescue(point){
      if(!point||lab)return;
      const {x,z,characterId,restraint}=point;
      if(!Number.isInteger(characterId)||characterId<0||characterId===herbalist||!poses.includes(restraint)||
         !Number.isInteger(x)||!Number.isInteger(z)||solid(x,z)||roomAt(x,z))return;
      const o={kind:'friend',x,z,y:heightAt(x,z),characterId,restraint};
      flags.push(objects.length);objects.push(o);fixtures.push(o);chunk(x,z).objects.push(o);
      return o
    }
    function rescueSpot(random=Math.random){
      if(lab||random()>=rescueChance)return null;
      // Flood with doors closed. Sample reachable ground without replacement
      // so the expensive clearance checks only run on a handful of cells.
      const seen=new Uint8Array(cells.length),queue=[];
      function visit(x,z){
        const i=index(x,z);
        if(i<0||seen[i]||solid(x,z))return;
        seen[i]=1;queue.push(cells[i])
      }
      visit(...map.spawn);
      for(let n=0;n<queue.length;n++){
        const {x,z}=queue[n];
        visit(x-1,z);visit(x+1,z);visit(x,z-1);visit(x,z+1);
      }
      if(!seen[index(exit.x,exit.z)])return null;
      const restraint=poses[Math.floor(random()*poses.length)];
      const first=Math.floor(random()*queue.length);
      for(let n=0;n<queue.length;n++){
        const t=queue[(first+n)%queue.length],{x,z}=t;
        if(dist(t,exit)<8||t.room||t.porch||t.house||t.y!==0||t.kind==='bridge'||Math.hypot(x-map.spawn[0],z-map.spawn[1])<8)continue;
        if(solid(x-1,z)||solid(x+1,z)||solid(x,z-1)||solid(x,z+1))continue;
        if(near(x,z,2).some(o=>dist(t,o)<2)||map.enemies?.some(e=>dist(t,e)<6))continue;
        return {x,z,restraint}
      }
      return null
    }
    const minePower=map.mine&&objects.find(o=>o.kind==='radio'&&cellAt(o.x,o.z)?.kind==='mine');
    // Read the authoritative object flags, shared by host, guest and restored runs.
    const switches=objects.filter(o=>o.grant);
    const missing=o=>o.needs?.filter(id=>!switches.some(s=>s.grant===id&&s.used))||[];
    return {papers:map.papers||[],missing,theme,tiles,tile,objects,solid,upperSolid,deckSolid,footing,home:false,map,near,exit,hatch,flags,fixtures,walls,levels,heightAt,connected,peak,roomAt,sheltered,nearbyStation,houses,houseAt,openHouse,placeRescue,rescueSpot,minePower,rails,bridgeLights,vehicles,beaconRadio:objects.find(o=>o.grant==='beacon'),
      floor:(x,z)=>solid(x,z)?null:heightAt(x,z),visible:(x,z)=>tile(x,z)?.y??null}
  }
  function overlaps(x,z,kind,o,turn,otherTurn=o.turn){
    const [w,d]=dimensions(kind,turn)||[.95,.95],[a,b]=dimensions(o.kind,otherTurn)||[.8,.8];
    return Math.abs(o.x-x)<(w+a)/2-.01&&Math.abs(o.z-z)<(d+b)/2-.01
  }
  const protectedCell=(x,z)=>x===0&&(z===1||z>=5&&z<=9);
  function footprintError(kind,x,z,check,turn){
    const [a,b]=dimensions(kind,turn);
    for(let i=Math.floor(x-a/2+.5);i<=Math.ceil(x+a/2-.5);i++){
      for(let j=Math.floor(z-b/2+.5);j<=Math.ceil(z+b/2-.5);j++){
        const issue=check(i,j);
        if(issue)return issue
      }
    }
    return ''
  }
  function entranceError(w,x,z,y,turn,skip){
    if(y<0)return '请在地表建造大木屋';
    const [dx,dz]=offset(turn,0,cabinRoom.d+1),i=x+dx,j=z+dz;
    const obstacle=w.obstacle(i,j,.14);
    if(w.floor(i,j)!==y||obstacle&&obstacle!==skip)return '请在大木屋正门外留一格同高度的通道';
    return ''
  }
  function buildError(s,w,p,kind,x,z,peer,locals=[],turn){
    const y=w.floor(x,z);
    if(y==null)return '需要陆地';
    if(isHomeDoor(kind)&&y<0)return '请在地表安装门';
    if(Math.hypot(x-p.x,z-p.z)>5.25)return '请靠近建造位置';
    turn??=w.turnAt(kind,x,z,y);
    const blocked=o=>w.intersects(x,z,kind,o,turn);
    if(s.displays?.some(blocked))return '请先收回工艺品';
    if(s.objects.some(blocked)||blocked(p)||blocked({x:0,z:1}))return '这里已有物体或占用了出生点';
    const issue=footprintError(kind,x,z,(i,j)=>{
      if(w.shape(i,j,y))return '请先把地基塑造成完整方块';
      if(w.floor(i,j)!==y||w.floor(i,j,p.y)!==y||s.plots[key(i,j)])return '需要同一高度的空地'
    },turn);
    if(issue)return issue;
    if(peer&&blocked(peer))return '好友在这里';
    if(kind==='largeCabin'){
      if(locals.some(blocked))return '请等岛民离开地基';
      const entrance=entranceError(w,x,z,y,turn);
      if(entrance)return entrance
    }
    if(isHomeDoor(kind)&&locals.some(blocked))return '请等岛民离开门口';
    const lock=buildLock(s,kind);
    if(lock)return lock;
    if(!afford(s,recipes[kind]))return '材料不足';
    return ''
  }
  return {seaLevel:-.57,home,homePapers,hasReadPaper,homeBoat,raid,flight,voyage,surfaces,shapes,stairDirs,finishKey,restraints,bounds,initial,variant,bottom,coast,coastRadii,dist,db,key,size,isHomeDoor,recipes,buildGroups,islandLevels,buildingPlans,count,warehouses,connected,stored,materials,available,afford,add,names,outside,protectedCell,footprintError,buildError,buildLock,gatherable,gatherTime,weather,climates,overlaps,
    dimensions,offset,isCabin,cabinRoom,breakReach,cabinTiles,deskDistance,entranceError,expandIsland,landArea,gearVisibility,routeLock,routeItems,storyRoutes,charted,storyOpen,isDiagram,crateGear,payment,substitute,carriedMaterial,assemblyInputs,accessories,accessoryPlans,weaponPlans,stageGear,accessoryDrop,affixes,stoneSkinDefense,isAccessory,hasAccessory,bonus,maxEnergy,maxMana,addWard,tickWard,absorbWard,
    isWorksite,worksites,siteWorker,siteState,siteFull,settleSite,worksiteRecipes,siteCapacity,siteInterval,siteBonusChance,
    purifierCapacity,purifierInterval,purifierState,drainPurifier,purifierSupply,planPurifierDraw,
    stoveTop,breadBonus,hasBread,breadMeal,activeFood,setFood,foodBonus,validDish,directProduction,
    maxGymLevel,gymLevel,gymTraining,validGymLevels,
    salve,limitMedicineLoot,saleValue,isKnife,poison,poisonText,arrows,arrowOrder,stockMultiplier,originalRecipes,saplings,isSapling,fieldGoods,foodGoods,marketOffers,marketSlots,planChance,exclusiveWeapon,canForge,maxForgeLevel,forgeLevel,upgradeCost,forgedGear,
    jobs,jobCount,residentEffects,activeEffects,hasTrader,trader,markets,isMarket,armsShelf,acceptsSale,currentStage,craftBonusPerWorker,craftBonus,craftTime,batchTime,orderTime,craftHeads,craftOutput,queueSize,maxBatches,batchCost,partSources,ordersAt,newTrade,tradeDay,tradeLoot,quote,shelf,cents,
    productionTrees,trees,skills,knows,validSkills,health,oldSkills,weapons,weaponTags,attacks,swordDamage,scaledDamage,weaponEffect,isCombatTool,armory,hidden,diagrams,diagramTargets,diagramKnown,forgeLoot,smithDrop,monsterDrop,cropTime,greenhouseRate,crops,seedFor,seedChoices,rescueChance,herbalist,hasHerbalist,cartridges,supplies,inStock,parents,visibleSkill,missingSkill,potions,spells,casters,spellSlot,spellFor,canCast,scrolls,magicLoot,magicDrop,plans,planSkill,planNeeds,recipeStation,recipeLock,mana,expeditionLoot,sell,shop,tradeArt,collectibles,placeables,valuables};
})();
