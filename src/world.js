window.World = (()=>{
  'use strict';
  const {hash}=Iso, key=(x,z)=>x+','+z, dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // Shared dimensions for the stair mesh and its walkable incline. Both
  // landings are in the same building, with a rise of a quarter tile per tread.
  const flight={half:1.8,top:3,count:12,front:2,railHeight:.75};
  // Alongside the home pier, bow south. Building facing uses the opposite sign to yaw.
  const homeBoat={yaw:1,model:'boat:moored:-1'};
  const size={cabin:[3.7,2.9],tower:[1.8,1.8],workshop:[2.6,1.8],factory:[3.4,2.6],sofa:[1.9,.96],chair:[.76,.78],bench:[1.6,.7],fence:[1,.45],lamp:[.45,.45],sign:[.6,.5],pine:[.78,.78],apple:[.85,.85],rock:[.86,.86],ore:[.9,.9],bush:[.6,.6],dock:[2,4],boat:[1.68,3.4]};
  Object.assign(size,{warehouse:[1,1],gym:[2.4,1.6],alchemy:[1.8,.94],smithy:[2.4,1.8],enchant:[1.4,1.4],market:[2.2,1.4],armsMarket:[2.2,1.4],supplyMarket:[2.2,1.4],woodDoor:[1,1],fenceGate:[1,1]});
  size.blastFurnace=[2,2];
  size.metallurgy=[2,2];
  size.expeditionPost=[2,2];
  size.loadoutStation=[2,2];
  size.slotMachine=[1,1];
  size.grassNest=[1,1];
  size.roulette=[2,2];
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
  const isCasino=kind=>kind==='slotMachine'||kind==='roulette';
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
    woodDoor:'木门',fenceGate:'栅栏门',accessoryBench:'饰品装配桌',expeditionPost:'远征招募站',loadoutStation:'远征装配站',
    slotMachine:'潮汐老虎机',roulette:'船长轮盘',
    grassNest:'草窝',petEgg:'蛋',
    oven:'烤箱',cuttingBoard:'砧板台',pot:'煮锅',stove:'灶台',recipeStand:'食谱架',mill:'磨盘',waterPurifier:'海水净化器',quarry:'采石场',lumberyard:'伐木场',
    warehouse:'仓库',gym:'健身房',alchemy:'炼药桌',smithy:'铁匠铺',enchant:'附魔台',market:'贸易站',armsMarket:'武器贸易站',supplyMarket:'远行物资站',
    foodMarket:'食品售货铺',dish:'自制料理',
    book:'书',magicBook:'魔法书',castingUnit:'施术单元',castingCore:'施术核心',magicCrystal:'具魔结晶',
    slime:'史莱姆召唤',haste:'神行术',gust:'裂风术',refresh:'回气术',
    staff:'简易法杖',unarmed:'空手',ironOre:'铁矿',charcoal:'木炭',steel:'精钢',
    heartwood:'硬芯木',flaxCord:'亚麻绳',reefPearl:'潮纹珠',goldOre:'金矿',auricSteel:'鎏金钢',
    cottonSeed:'棉花种子',cotton:'棉花',
    wheatSeed:'小麦种子',wheat:'小麦',flour:'面粉',cabbageSeed:'白菜种子',
    soybeanSeed:'大豆种子',soybean:'大豆',soyMilk:'豆浆',soyMeal:'豆粕',
    bread:'烤面包',appleFruit:'苹果',honey:'蜂蜜',
    snakeSeed:'蛇舌草种子',snakeGrass:'蛇舌草',poisonPotion:'剧毒药水',poisonStoneArrow:'淬毒石箭',poisonIronArrow:'淬毒铁箭',
    stoneArrow:'石箭',ironArrow:'铁箭',wireSeed:'钢丝棉种子',softWire:'细软钢丝',fiber:'硬化纤维',
    furnace:'冶铁升级',blastFurnace:'高炉',metallurgy:'冶金炉',blastPlan:'钢铁是怎样炼成的',collector:'简易采集装置',
    elixir:'生命药水',vigor:'活力药水',stoneSkin:'石肤药水',
    manaPotion:'魔力药水',pulse:'星辉弹',fireball:'火球术',frost:'冰霜箭',lightning:'闪电术',
    wisp:'召唤灵火',sentinel:'召唤雷塔',mend:'群体治愈',barrier:'守护结界',
    bearing:'精密轴承',optic:'瞄准棱镜',sealRing:'耐寒胶圈',hawser:'绞盘钢索',
    wolfBell:'雪原铜铃',barometer:'极光气压计',conch:'玫瑰海螺',portLamp:'七号码头提灯',
    pelt:'兽皮',fang:'兽牙',plume:'翎羽',carapace:'蟹甲',scrap:'废零件',lacquer:'漆皮',wire:'旧线圈',
    wood:'木材',stone:'石材',iron:'铁片',block:'草土块',seed:'萝卜种子',spore:'心心草种子',turnip:'白萝卜',herb:'心心草',
    sulfurSeed:'硝磺草种子',sulfur:'硝磺',powder:'火药',ammo:'简易弹丸',shell:'简易霰弹子弹',
    giltRound:'鎏金弹',giltShell:'鎏金霰弹',
    med:'药膏',core:'精密核心',brassKey:'黄铜钥匙',pass:'港区通行证',blueprint:'易燃易爆物质妥善存储方案书',lens:'聚光镜片',weatherLog:'风暴档案',portLog:'封存航线图',quarantineLog:'隔离记录',
    canvasPack:'帆布行囊',trailPack:'轻行背包',surveyPack:'科考背包',
    helmet:'勘探头盔',armor:'防护甲',sword:'短剑',pick:'采掘镐',carry:'搬运',hoe:'锄头',hammer:'建造锤',water:'洒水壶',terraform:'环境改造枪',fishingRod:'鱼竿',
    cabin:'木屋',largeCabin:'大木屋',workshop:'工坊',tower:'灯塔',factory:'枪械厂',lamp:'路灯',fence:'木栅栏',sofa:'沙发',chair:'椅子',bench:'长椅',sign:'路牌',boat:'渡船',dock:'码头',
    pineSeed:'松树种子',appleSeed:'苹果树种子',bushSeed:'灌木种子',apple:'苹果树',rock:'石块',ore:'矿石',pine:'松树',bush:'灌木',
    axe:'采集',map:'航海图',bag:'背包',shirt:'衣橱',people:'岛民'
  };
  const materialCost=base=>Object.fromEntries(Object.entries(base).map(([k,n])=>[k,n*3]));
  const originalRecipes={
    grassNest:{wood:1,herb:2},
    warehouse:{wood:4,stone:2},
    oven:{stone:3,iron:2},cuttingBoard:{wood:2},pot:{iron:1},stove:{stone:2,iron:1},recipeStand:{wood:2},mill:{wood:1,stone:3},
    waterPurifier:{wood:1,stone:2,iron:1},quarry:{wood:4,stone:2,iron:1},lumberyard:{wood:2,stone:4,iron:1},
    cabin:{wood:10,stone:6},largeCabin:{wood:16,stone:8},workshop:{wood:6,stone:4},factory:{wood:8,iron:5,core:1},
    gym:{wood:5,stone:3,iron:1},alchemy:{wood:4,stone:2},smithy:{wood:4,stone:6,iron:2},
    blastFurnace:{stone:8,iron:3},metallurgy:{stone:8,steel:2,goldOre:1},enchant:{stone:5,iron:2,core:1},market:{wood:5,stone:2,iron:1},armsMarket:{wood:6,stone:2,iron:4},supplyMarket:{wood:5,stone:3,iron:2},
    foodMarket:{wood:5,stone:2,iron:1},expeditionPost:{wood:6,iron:3,wire:1},loadoutStation:{wood:6,iron:4,wire:1},
    slotMachine:{wood:3,iron:2,wire:1},roulette:{wood:5,iron:2,steel:1},
    woodDoor:{wood:3},fence:{wood:1},fenceGate:{wood:2},lamp:{wood:1,iron:1},sofa:{wood:4},chair:{wood:1},bench:{wood:2},sign:{wood:1},tower:{stone:12,wood:6,core:1}
  };
  const recipes=Object.fromEntries(Object.entries(originalRecipes).map(([k,v])=>[k,materialCost(v)]));
  recipes.accessoryBench={wood:18,iron:12,steel:2};
  const buildGroups={
    家具:['sofa','chair','bench','lamp','sign'],
    厨房家具:['oven','cuttingBoard','pot','stove','recipeStand'],
    生产:['smithy','blastFurnace','metallurgy','factory','alchemy','enchant','accessoryBench','mill','waterPurifier','quarry','lumberyard','expeditionPost','loadoutStation'],
    设施:['warehouse','grassNest','market','foodMarket','armsMarket','supplyMarket','gym','tower','slotMachine','roulette'],
    建筑:['cabin','largeCabin','workshop','woodDoor','fence','fenceGate']
  };
  // Filtration stops at a full water tank. Every second jug yields salt.
  const purifierCapacity=64,purifierInterval=3*60*1000;
  const jugsPerSalt=2,saltCapacity=32,saltInterval=purifierInterval*jugsPerSalt;
  const saltYield=(o,count)=>Math.floor((count+(o.saltPhase??0))/jugsPerSalt);
  function purifierState(o,now=Date.now()){
    const elapsed=Math.max(0,now-(o.waterSince??now));
    const count=Math.min(purifierCapacity,Math.floor(elapsed/purifierInterval));
    const salt=Math.min(saltCapacity,Math.max(0,saltYield(o,count)+(o.saltOffset??0)));
    const full=count===purifierCapacity;
    return {count,salt,full,remaining:full?0:purifierInterval-elapsed%purifierInterval}
  }
  function drainPurifier(o,n,now,salt=0){
    const state=purifierState(o,now);
    // Keep the half-cycle earned by an odd jug even when the water is used
    // immediately. Rebase on actual stock so excess salt cannot be reclaimed.
    o.saltPhase=((o.saltPhase??0)+n)%jugsPerSalt;
    o.saltOffset=state.salt-salt-saltYield(o,state.count-n);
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
  const expeditionInterval=3*60*60*1000,expeditionCapacity=8;
  const isWorksite=kind=>kind==='expeditionPost'||Object.hasOwn(worksiteRecipes,kind);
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
    if(o.kind==='expeditionPost')return siteElapsed(o,now)>=(expeditionCapacity-(o.postStock?.length||0))*expeditionInterval;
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
    if(o.kind==='expeditionPost')return expeditionState(o,now);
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
  function settleSite(o,working,now,taken={},progress){
    if(o.kind==='expeditionPost'){
      const {batches,seed,full,remaining}=expeditionState(o,now);
      o.postStock=batches;
      o.siteSeed=seed??Math.floor(Math.random()*4294967296);
      o.workProgress=full?0:expeditionInterval-remaining;
      if(working){
        o.workSince=now;
        // Only permanent island progress influences future returns. Settle
        // finished batches under the previous chart before changing it.
        if(progress)o.postProgress={
          blueprints:progress.blueprints.filter(id=>routeItems.includes(id)),
          cleared:progress.cleared.filter(id=>storyRoutes.includes(id))
        }
      }else delete o.workSince;
      return
    }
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
    {cost:{}},
    {cost:{wood:6,stone:4},duration:5000},
    {cost:{wood:9,stone:6,core:1},duration:3*60000},
    {cost:{wood:12,stone:8,core:2},duration:20*60000}
  ];
  // Keep expansion prices and timers independent of the research layout.
  for(let level=islandLevels.length;level<=12;level++){
    islandLevels.push({cost:{wood:3*(level+1),stone:2*(level+1),core:level-1},duration:(level-3)*3600000})
  }
  const facilitiesByLevel=[
    { // 0 级
      warehouse:[{wood:1},'存放 120 格物品。相邻仓库相连，可自动补足建造和制作材料。'],
      smithy:[{wood:1,stone:1},'研究冶铁、近战武器和弓弩，制作铁片与木炭。'],
      alchemy:[{herb:1},'制作药膏，研究并调配恢复药水、石肤药水和剧毒药水。'],
      fence:[{wood:1},'围出庭院或房间，留一格空位可以装门。'],
      cuttingBoard:[{wood:1},'铺着厚木砧板的备菜台，可放在大木屋内或户外。'],
      chair:[{wood:1},'放在屋内或户外，靠近按 F 可以休息。']
    },
    { // 1 级
      grassNest:[{herb:2},'放入一枚蛋，现实时间 30 分钟后孵出宠物。每只宠物都有自己的窝，夜里回窝睡觉。','远征保险柜和空投极少出现蛋。搬迁保留绑定，拆除后有 24 小时重新安置。'],
      market:[{wood:2,stone:1},'每座站需单独指派一名居民值守，可出售战利品、购买补给。'],
      waterPurifier:[{stone:2},'建在户外。现实时间每 '+purifierInterval/60000+' 分钟产 1 壶清水，每 '+saltInterval/60000+' 分钟产 1 份盐。可存 '+purifierCapacity+' 壶清水和 '+saltCapacity+' 份盐。水满暂停，离线计时。厨房可直接用盐和水，磨盘和炼药桌可直接用水。'],
      recipeStand:[{wood:1},'靠近按 F 翻阅食谱，查看收集进度和每道料理的做法。'],
      woodDoor:[{wood:2},'装在围墙的空位，关门可以遮光。'],
      fenceGate:[{wood:1},'可以透光的门，靠近按 F 开关。']
    },
    { // 2 级
      foodMarket:[{wood:2,stone:1},'指派一名居民看店，购买面粉、牛奶、鸡蛋等食材，以及盐和香料。每天零点补货。'],
      stove:[{stone:2},'灶台上可以放一口煮锅。拿起煮锅，点灶台即可放上去。'],
      pot:[{iron:1},'带锅盖的煮锅。建造或搬运时，点击灶台或地面放置。放在灶台上可以煮制和油炸。'],
      mill:[{stone:2},'建在户外平地上。小麦磨面粉，生大豆加清水磨豆浆，烤大豆榨油并产出豆粕。'],
      lamp:[{iron:1},'夜间照亮道路和周围的设施。']
    },
    { // 3 级
      tower:[{stone:3,wood:2},'照亮海岸，靠近按 F 在航线科技树提交档案、解锁地图。'],
      armsMarket:[{wood:3,iron:2},'每天上架 4 种武器、1 件护具和 1 个背包。需指派店员。'],
      factory:[{blueprint:1},'研究和制作火药、弹药与枪械。','这本方案书收在雪松哨站军械库的保险柜里。'],
      gym:[{stone:2},'训练强身、凝神、耐力，分别提升生命、魔力、体力上限，各可升至 '+maxGymLevel+' 级。'],
      enchant:[{stone:3,iron:1},'研究魔法书、法杖与法术。']
    },
    { // 4 级
      blastFurnace:[{blastPlan:1},'用 2 份铁料和 1 木炭炼成 1 精钢。优先使用铁矿，不足时用铁片补齐。','搜查普通容器、补给柜和重装守卫残骸有机会找到这本书。'],
      quarry:[{wood:2,iron:1},siteDescription('quarry')],
      lumberyard:[{stone:2,iron:1},siteDescription('lumberyard')],
      oven:[{stone:2,iron:1},'可放在大木屋内或户外的烤箱。'],
      slotMachine:[{iron:3,wire:1},'投入金币、收藏工艺品或武器，拉下手柄。三个图案相同就能中奖，武器有机会连升两品。','占地 1×1 格，室内外均可摆放。下注可能损失全部赌注。']
    },
    { // 5 级
      largeCabin:[{wood:4,stone:2},'占地 9×7 格，室内 7×5 格。进屋后在工作台按 F 管理岛民、研究科技。'],
      accessoryBench:[{iron:5,wire:2},'装配饰品、强化配方。使用饰品图纸后才会显示对应配方。','搜查容器和敌人残骸可获得旧线圈。精钢可在高炉冶炼。'],
      bench:[{wood:2},'在路边或庭院设置休息处。'],
      sofa:[{wood:2},'布置客厅，靠近按 F 可以休息。']
    },
    { // 6 级
      metallurgy:[{goldOre:6,steel:4,core:2},'用金矿和木炭冶炼金锭，再用精钢、金锭和具魔结晶熔铸鎏金钢。','携带简易采集装置前往第二阶段岛屿，采集金矿石获得金矿。黄金乡的金矿石更多。'],
      supplyMarket:[{wood:3,iron:1},'指派一名居民值守，每天从药品、特殊弹药和野外装备中抽取 6 种上架。'],
      sign:[{wood:1},'标记道路，靠近按 F 查看航行手册。'],
      roulette:[{iron:3,core:1},'在单零轮盘上选颜色或号码下注。可以赢金币、用收藏工艺品指定奖品，或给武器升品。','占地 2×2 格，室内外均可摆放。下注可能损失全部赌注。']
    },
    { // 7 级
      loadoutStation:[{wood:4,iron:3},'按分类选装武器、防具和饰品，补充药品、弹药等远征物资。','连接全岛仓库和有居民值守的武器贸易站，购买时按今日售价结算。'],
      workshop:[{wood:2,stone:1},'研究环境改造枪和地表外观。'],
      expeditionPost:[{wood:6,iron:3,core:1},'指派 1 名居民驻扎，现实时间每 3 小时带回一批远征物资，离线也计时。最多存 8 批，稀有及以上掉落概率减半。','在灯塔拼合白鸥号航图，后续批次就有机会带回二阶段物资。']
    }
  ];
  for(const [level,row] of islandLevels.entries())row.nodes=facilitiesByLevel[level]||{};
  const cabinNodes={};
  for(const [level,row] of islandLevels.entries()){
    for(const [k,[cost,effect,hint]] of Object.entries(row.nodes)){
      cabinNodes[k]={name:db[k],icon:'house',requires:null,level,cost,effect,hint}
    }
  }
  cabinNodes.foodMarket.requires=cabinNodes.armsMarket.requires=cabinNodes.supplyMarket.requires='market';
  cabinNodes.largeCabin.requires='cabin';
  cabinNodes.metallurgy.requires='blastFurnace';
  cabinNodes.slotMachine.requires='market';
  cabinNodes.roulette.requires='slotMachine';
  const buildingPlans={};
  const buildLock=(s,k)=>!Object.hasOwn(recipes,k)?'无法建造此设施':knows(s,k)?'':'请在木屋科技树解锁'+db[k];
  // spore/herb are the basic herb in saves, recipes and map templates.
  const cropTime=51*60;
  const saplings={pineSeed:'pine',appleSeed:'apple',bushSeed:'bush'};
  const isSapling=k=>Object.values(saplings).includes(k);
  const crops={seed:'turnip',snakeSeed:'snakeGrass',spore:'herb',wireSeed:'softWire',sulfurSeed:'sulfur',cottonSeed:'cotton',wheatSeed:'wheat',cabbageSeed:'cabbage',soybeanSeed:'soybean',...saplings};
  const seedChoices=s=>Object.keys(crops).filter(k=>k==='seed'||k==='spore'||available(s,k)>0);
  const rescueChance=.15;
  const restraints={suspended:'放下并解绳',caged:'开笼并解绳',seated:'解开绳索'};
  const poses=Object.keys(restraints);
  const herbalist=1; // 芽芽, a built-in resident. Player outfits don't count.
  const hasHerbalist=s=>s.friends.some(f=>f.id===herbalist);
  // The first available round in the weapon's family is loaded automatically.
  const ammoOrder={ammo:['armorRound','giltRound','ammo'],shell:['giltShell','shell']};
  const roundBonus={giltRound:3,giltShell:2};
  const cartridges=['ammo','shell',...Object.keys(roundBonus)];
  const seedFor=Object.fromEntries(Object.entries(crops).map(([k,v])=>[v,k]));
  const poison={type:'alchemy',damage:5,seconds:5,attacks:8,poolSeconds:6,poolDamage:8,radius:1.8,range:6,delay:.85};
  const poisonText='每秒受到 '+poison.damage+' 点毒伤害（炼金），持续 '+poison.seconds+' 秒。重复中毒刷新时间，不叠加。';
  // Order also controls the next arrow shown in the HUD.
  const arrows={blastArrow:10,poisonIronArrow:10,poisonStoneArrow:4,ironArrow:10,stoneArrow:4};
  const arrowOrder=Object.keys(arrows);
  const ammoFor=k=>armory[k]?.branch==='弓弩'?arrowOrder:ammoOrder[armory[k]?.ammo];
  const count={knife:6,poisonKnife:6,poisonStoneArrow:12,poisonIronArrow:12,stoneArrow:12,ironArrow:12,ammo:24,shell:8,giltRound:24,giltShell:10};
  const hidden=['wildCrossbow','fanbow','rapier','greatsword','shell','rifle','longbow',
    'dagger','spear','glaive','trident','halberd','maul','mace','greataxe','anchor'];
  // Finished equipment and the plans that teach it are separate rewards.
  const accessories={
    hunterRing:{name:'猎人的扳指',source:'猎人木屋 · 猎具柜',make:{iron:3,fang:2,plume:1},
      description:'弓弩蓄满力后射出的箭，远程伤害提高 80%。'},
    climbClip:{name:'磨损的登山扣',source:'登山队 · 远足背包',make:{iron:4,wire:2,pelt:1},
      description:'翻滚消耗的体力减少 25%。'},
    rescueWhistle:{name:'搜救队的口哨',source:'搜救队装备柜',make:{iron:3,wood:3,wire:2},
      description:'跟随你的获救居民受到的伤害减半。你用药回血时，5 格内的队友和获救居民也能获得一半治疗量。'},
    captainTassel:{name:'哨长的剑穗',source:'哨长的保险柜',make:{steel:2,pelt:2,wire:2},
      description:'近战命中使下一击近战伤害提高 5%，最多叠加 5 层。2 秒内未再次命中则清空。'},
    pocketHeater:{name:'尚有余温的怀炉',source:'低温药柜',make:{iron:5,charcoal:4,sealRing:1},
      description:'每秒自然恢复 0.5 点生命。'},
    frostPupil:{name:'「霜眼」的瞳孔',boss:'frostEye',make:{core:1,castingCore:2,magicCrystal:3},
      description:'一只小霜眼浮游炮跟随你，每 3 秒向 6 格内的可见敌人射出冰锥，造成 18 点法术伤害，冻结普通敌人 1 秒。不耗魔力，不占召唤位。'},
    slowWatch:{name:'慢了一秒的怀表',source:'旧钟表店 · 修表台',make:{iron:4,bearing:1,wire:2},
      description:'近战攻击时留下残影。1 秒后，残影在原地重复这一击，造成原伤害的 35%。'},
    nursePin:{name:'护士的胸针',source:'护士站 · 护理推车',make:{iron:3,herb:4,med:2},
      description:'治疗道具的溢出治疗转化为护盾，上限为生命上限的 50%，每 2 秒衰减 1 点。'},
    boatTicket:{name:'最后一班船票',source:'船长室 · 航海档案柜',make:{wood:3,hawser:1,lacquer:2},
      description:'开始撤离时，为撤离区内的自己和队友提供 40 点护盾，持续 4 秒。每次远征限一次。'},
    beaconLens:{name:'灯塔守望者的单片镜',source:'灯塔维修台',make:{iron:4,optic:1,wire:2},
      description:'枪械停火 3 秒后，下一发远程伤害提高 100%，不受瞄准偏移影响。'},
    sampleVial:{name:'封存的试剂瓶',source:'无菌柜',make:{iron:3,poisonPotion:1,carapace:2},
      description:'对中毒目标造成的所有类型伤害提高 20%。中毒敌人死亡时将毒素传给 2 格内的敌人。'},
    brokenCuffs:{name:'「典狱长」的断铐',boss:'warden',make:{steel:3,core:1,hawser:2},
      description:'受到攻击时释放冲击波，对周围 3 格内的敌人造成 20 点物理伤害并击退。冷却 5 秒。'},
    knifeBadge:{name:'小刀胸挂',source:'靶场器械库 · 装备柜',make:{iron:4,pelt:2,scrap:2},
      description:'飞刀类武器的投掷频率提高 25%。'},
    dialLaces:{name:'旋钮鞋带',source:'裁缝铺 · 布料橱',make:{iron:2,bearing:1,wire:2},
      description:'移动速度提高 12%。'},
    runShoes:{name:'疾走鞋',source:'高山观测站 · 救援背包',make:{pelt:3,sealRing:1,wire:2},
      description:'持续移动 3 秒后奔跑，移速提高 30%。转向、翻滚保留奔跑，停下超过 0.5 秒退出。'},
    luxPendant:{name:'奢华吊坠',source:'珠宝行 · 珠宝保险柜',make:{steel:2,magicCrystal:3,lacquer:3},
      description:'法术消耗的魔力减少 20%。'},
    mageSeal:{name:'入门法师印章',source:'旧图书室 · 借阅卡柜',make:{wood:4,castingCore:1,magicCrystal:1},
      description:'魔力恢复速度提高 15%。'},
    sevenTag:{name:'七号的耳标',stage:2,boss:'seven',exclusive:true,make:{heartwood:2,goldIngot:1,flaxCord:2},
      description:'翻滚消耗的体力减少 15%。翻滚躲过近战攻击时恢复 6 点体力，每次翻滚限一次。'},
    goldElixir:{name:'黄金国永生药',stage:2,boss:'goldLord',exclusive:true,make:{goldIngot:8,magicCrystal:3,elixir:1},
      description:'攻击命中时有 50% 概率施加 1 层黄金诅咒。每层降低目标 2% 攻速和移速，最多 20 层。黄金卿免疫此效果。受咒生物死亡时掉落巫诅之金。'},
    dialRunShoes:{name:'旋钮疾走鞋',source:'峡谷搜救包',make:{dialLaces:1,runShoes:1},
      description:'移动速度提高 10%。持续移动 3 秒后奔跑，移速再提高 30%。转向、翻滚保留奔跑，停下超过 0.5 秒退出。'},
    toxinBelt:{name:'浸毒刀带',source:'药房 · 药柜',make:{pelt:2,wire:1,poisonPotion:1},
      description:'投掷飞刀类武器时，每把独立有 30% 概率附带剧毒。已有剧毒的飞刀保留原效果。'},
    knifeStrap:{name:'飞刀绑带',source:'驻军营房 · 装备柜',make:{pelt:2,iron:3,wire:2},
      description:'每次向左右各追加一把同品质飞刀，不额外消耗库存，各造成主刀 60% 的直击伤害。'},
    knifeMaster:{name:'暗器大师',stage:2,source:'山火瞭望室 · 装备柜',legacy:true,make:{knifeStrap:1,knifeBadge:1,flaxCord:2},
      description:'飞刀投掷频率提高 20%。每次免费追加两把侧刀，各造成主刀 50% 的伤害。'},
    lethalBelt:{name:'致命毒刀带',stage:2,source:'海堤药局 · 急救柜',extraSource:'拾金药房 · 急救柜',legacy:true,make:{sampleVial:1,toxinBelt:1,auricSteel:1},
      description:'每把飞刀有 25% 概率附毒。飞刀对中毒目标造成的所有类型伤害提高 40%。中毒敌人死亡时将毒素传给 2 格内的敌人。'},
    patrolSling:{name:'巡山队的枪带',stage:2,source:'巡山队哨所 · 装备箱',make:{auricSteel:1,flaxCord:2,pelt:2},
      description:'开枪时不再后退，连续射击也不会使准星偏移。'},
    loggersBracer:{name:'伐木工护腕',stage:2,source:'锯片工房 · 装备箱',make:{auricSteel:1,heartwood:2,pelt:2},
      description:'近战武器的攻击速度提高 15%。'},
    windSpool:{name:'风轮线轴',stage:2,source:'齿轮间 · 工具台',make:{heartwood:2,flaxCord:3,bearing:1},
      description:'远征采集用时减半。'},
    coastGuardTab:{name:'岸防队的护指',stage:2,source:'岸防所 · 装备箱',make:{reefPearl:1,flaxCord:2,pelt:2},
      description:'弓弩蓄力所需时间减少 40%。'},
    tideEarring:{name:'潮声耳坠',stage:2,source:'潮汐学堂 · 档案柜',make:{reefPearl:2,auricSteel:1,magicCrystal:1},
      description:'每次施法获得 6 点护盾，最多积攒至生命上限的 30%。'},
    prospectorLens:{name:'淘金客的镜片',stage:2,source:'木材检尺房 · 工具台',extraSource:'砂金称量所 · 档案柜',make:{goldIngot:1,reefPearl:1,optic:1},
      description:'远征中，每处铁矿或金矿多产 1 份对应矿石。主线岛每处金矿能采到 3 份。'},
    lookoutSling:{name:'守望者枪带',stage:2,source:'灯塔守望室 · 档案柜',make:{beaconLens:1,patrolSling:1,auricSteel:1},
      description:'枪械停火 3 秒后，下一发远程伤害提高 90%，不受瞄准偏移影响。开枪时不再后退，连续射击也不会使准星偏移。'},
    trailBracer:{name:'开路护腕',stage:2,source:'机耕队工棚 · 工具台',make:{climbClip:1,loggersBracer:1,flaxCord:1},
      description:'翻滚消耗的体力减少 20%。翻滚后 3 秒内，近战武器的攻击速度提高 25%。'},
    rangerRing:{name:'护林人指环',stage:2,source:'护林人箭囊',make:{hunterRing:1,coastGuardTab:1,reefPearl:1},
      description:'弓弩蓄满力后射出的箭，远程伤害提高 80%。蓄力所需时间减少 35%。'},
    tideSeal:{name:'潮音法印',stage:2,source:'气象联络点 · 档案柜',make:{mageSeal:1,tideEarring:1,reefPearl:1},
      description:'魔力恢复速度提高 15%。每次施法获得 4 点护盾，最多积攒至生命上限的 30%。'},
    goldReel:{name:'寻金线轮',stage:2,source:'东堤泵房 · 装备箱',extraSource:'采砂泵房 · 工具台',make:{windSpool:1,prospectorLens:1,auricSteel:1},
      description:'远征采集用时缩短 40%。每处铁矿或金矿有 80% 概率多产 1 份对应矿石。'}
  };
  const accessoryIds=Object.keys(accessories);
  const isAccessory=k=>Object.hasOwn(accessories,k);
  const weaponPlans=hidden.map(k=>k+'Plan'),accessoryPlans=accessoryIds.map(k=>k+'Plan');
  hidden.push(...accessoryIds);
  const diagrams=[...weaponPlans,...accessoryPlans];
  // A trophy and its blueprint are exclusive to their boss, even on a higher-stage voyage.
  const crateGear=hidden.filter(k=>!accessories[k]?.exclusive);
  const tradePlans=crateGear.filter(k=>!accessories[k]?.boss).map(k=>k+'Plan');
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
  // A component can contribute through a composite. Inventory operations must
  // still test the exact item, and combat can apply its own stronger value.
  const composites=new Map();
  for(const [id,a] of Object.entries(accessories)){
    const parts=Object.keys(a.make).filter(isAccessory);
    if(parts.length)composites.set(id,parts)
  }
  function wearing(pack,k,includeParts=false){
    const slots=pack?.accessories;
    if(slots)for(const slot in slots){
      const id=slots[slot].k;
      if(id===k||includeParts&&composites.get(id)?.includes(k))return true
    }
    return false
  }
  const hasAccessory=(pack,k)=>wearing(pack,k,true);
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
  // Consume the shortest-lived buffer first. Casting and medical shields
  // each have their own cap, separate from the barrier spell.
  const wards=['ticketWard','pinWard','tideWard'];
  const wardCap=(p,id)=>id==='ticketWard'?40:Math.floor((p.maxHp??100)*(id==='pinWard'?0.5:0.3));
  const wardTotal=p=>(p.pinWard||0)+(p.ticketWard||0)+(p.tideWard||0);
  function addWard(p,id,value){
    if(!(value>0))return;
    if(id==='ticketWard')p.ticketWardTime=4;
    if(id==='pinWard'&&!p.pinWard)p.pinDecay=0;
    p[id]=Math.min(wardCap(p,id),(p[id]||0)+value);
    p.ward=wardTotal(p)
  }
  function tickWard(p,dt){
    if(!p.ward)return;
    if(p.ticketWard&&(p.ticketWardTime-=dt)<=1e-8)p.ticketWard=0;
    if(p.pinWard){
      const elapsed=(p.pinDecay||0)+dt,lost=Math.floor((elapsed+1e-8)/2);
      p.pinDecay=elapsed-lost*2;
      p.pinWard=Math.max(0,Math.min(p.pinWard,wardCap(p,'pinWard'))-lost)
    }
    if(p.tideWard)p.tideWard=Math.min(p.tideWard,wardCap(p,'tideWard'));
    p.ward=wardTotal(p)
  }
  function absorbWard(p,damage){
    if(!p.ward)return damage;
    for(const id of wards)if(p[id]){
      const used=Math.min(p[id],damage);
      p[id]-=used;damage-=used;p.ward-=used
    }
    return damage
  }
  const scrollSpells=['frost','lightning','wisp','sentinel','mend','barrier','slime','haste','gust','refresh'];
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
  // Only permanent charts supply the island. A temporary voyage never changes trade.
  const marketStage=s=>storyOpen(s)?2:1;
  // Check progress only when creating a new drop or offer. Old blueprints,
  // carried loot, learned patterns and queued orders remain usable.
  function accessoryOpen(s,k){
    const id=diagramTargets[k]??k;
    if(id==='knifeMaster')return storyOpen(s);
    if(id==='lethalBelt')return storyOpen(s)&&storyRoutes.some(route=>s.cleared?.includes(route));
    return true
  }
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
    if(branch==='枪械')armory[id].ammo??='ammo'
  }
  const shot=(speed,kick=0,pellets=1,spread=0)=>({speed,kick,pellets,spread});
  weapon('投掷','knife','飞刀',{iron:1},{iron:2,wood:1},[2,1,70],19,.31,5.8,shot(14));
  db.poisonKnife='淬毒飞刀';
  armory.poisonKnife={...armory.knife,poison:true,requires:'knife',study:{poisonPotion:1},make:{...armory.knife.make,poisonPotion:1}};
  weapon('照明','torch','火把',{wood:1},{charcoal:1,wood:1},[2,1,320],16,.5,1.65,
    {burnDamage:6,burnSeconds:4,lightRadius:7});
  weapon('弓弩','bow','猎弓',{wood:2},{wood:4,herb:1},[3,2,1300],27,.57,8.2,shot(12.075));
  weapon('弓弩','crossbow','弩',{iron:3,wood:3},{iron:3,wood:4,core:1},[3,2,1950],56,.83,10,shot(17));
  weapon('弓弩','wildCrossbow','野人弩',{wood:3,softWire:1},{wood:5,iron:2,fiber:1},[3,2,2160],82,.94,11,shot(19));
  weapon('弓弩','longbow','紫杉长弓',{wood:4,herb:2},{wood:7,iron:2,herb:2},[4,2,1800],68,1.02,12,shot(23));
  weapon('弓弩','fanbow','三羽短弓',{wood:3,softWire:1},{wood:6,iron:1,fiber:1},[3,2,1550],22,.71,7,shot(13.8,0,3,.16));
  weapon('枪械','gun','左轮',{iron:2},{iron:4,wood:2},[2,2,1650],25,.26,8.6,shot(16,.48));
  weapon('枪械','carbine','卡宾枪',{iron:3,wood:2},{iron:6,wood:3,core:1},[3,2,2450],18,.145,9,shot(19,.36));
  weapon('枪械','shotgun','短管霰弹枪',{iron:4,stone:3},{iron:6,wood:4},[3,2,2900],19,.89,5.5,{...shot(14,1.2,5,.105),ammo:'shell'});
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
  weapon('重武器','timberAxe','林卫长斧',{heartwood:2,steel:1},{steel:2,heartwood:2},[4,2,3700],99,.94,2.55,
    {stage:2,route:'timberland',requires:['furnace','blastFurnace']});
  weapon('弓弩','windBow','风车猎弓',{flaxCord:2,wood:3},{heartwood:1,flaxCord:2},[3,2,1550],63,.68,11,
    {...shot(21),stage:2,route:'windfarm',requires:'bow'});
  weapon('长柄武器','reefSpear','破浪长枪',{reefPearl:1,steel:1},{heartwood:1,steel:1,reefPearl:1},[4,1,2050],56,.49,3.48,
    {stage:2,route:'whitebay',requires:['furnace','blastFurnace']});
  weapon('刀剑','giltSaber','鎏金弯刀',{goldOre:2,steel:2},{auricSteel:1,flaxCord:1},[3,1,1740],48,.32,2.22,
    {stage:2,route:'goldrealm',requires:['saber','metallurgy']});
  weapon('枪械','patrolRifle','林巡步枪',{heartwood:2,steel:2},{steel:2,heartwood:1},[4,2,3040],55,.56,11.2,
    {...shot(22,.68),stage:2,route:'timberland',requires:['carbine','giltRound']});
  weapon('枪械','reefShotgun','潮汐猎铳',{reefPearl:1,flaxCord:2},{steel:2,flaxCord:1},[3,2,3250],18,.94,6.6,
    {...shot(16,1,5,.07),ammo:'shell',stage:2,route:'whitebay',requires:['shotgun','giltShell']});
  weapon('枪械','giltPistol','鎏金手铳',{goldOre:2,steel:1},{steel:1,flaxCord:1},[2,2,1540],41,.4,7.8,
    {...shot(17,.62),stage:2,route:'goldrealm',requires:['gun','giltRound']});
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
  // A throwable potion can be equipped, but is still brewed and sold as a
  // potion. Only permanent weapon designs participate in forging and rolls.
  const weaponDesigns=['sword',...Object.keys(armory),...casters];
  const weapons=[...weaponDesigns,'poisonPotion'];
  // 攻击距离、武器类别、持握方式、具体类型。标签独立于科技树分支和战斗数值。
  const weaponTags={
    sword:       ['近战','冷兵器','单手','匕首'],
    torch:       ['近战','冷兵器','单手','火把'],
    dagger:      ['近战','冷兵器','单手','匕首'],
    saber:       ['近战','冷兵器','双手','长刀'],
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
    timberAxe:   ['近战','冷兵器','双手','战斧'],
    windBow:     ['远程','冷兵器','双手','弓'],
    reefSpear:   ['近战','冷兵器','双手','长枪'],
    giltSaber:   ['近战','冷兵器','双手','长刀'],
    poisonKnife: ['远程','冷兵器','单手','飞刀'],
    knife:       ['远程','冷兵器','单手','飞刀'],
    poisonPotion:['远程','炼金','单手','投掷物'],
    bow:         ['远程','冷兵器','双手','弓'],
    longbow:     ['远程','冷兵器','双手','弓'],
    fanbow:      ['远程','冷兵器','双手','弓'],
    crossbow:    ['远程','冷兵器','双手','弩'],
    wildCrossbow:['远程','冷兵器','双手','弩'],
    gun:         ['远程','热兵器','单手','手枪'],
    carbine:     ['远程','热兵器','双手','步枪'],
    rifle:       ['远程','热兵器','双手','步枪'],
    shotgun:     ['远程','热兵器','双手','霰弹枪'],
    patrolRifle: ['远程','热兵器','双手','步枪'],
    reefShotgun: ['远程','热兵器','双手','霰弹枪'],
    giltPistol:  ['远程','热兵器','单手','手枪'],
    magicBook:   ['远程','法器','双手','魔法书'],
    staff:       ['远程','法器','单手','法杖']
  };
  // The fourth catalogue tag identifies the weapon type across equipment, inventory and combat.
  const isKnife=k=>weaponTags[k]?.[3]==='飞刀';
  const throwable=k=>isKnife(k)||weaponTags[k]?.[3]==='投掷物';
  // Keep the old catalogue IDs readable in existing saves and in-flight shots.
  const legacyPoison={poisonKnife:'knife',poisonStoneArrow:'stoneArrow',poisonIronArrow:'ironArrow'};
  const uncoated=k=>Object.hasOwn(legacyPoison,k)?legacyPoison[k]:k;
  const recoverable=k=>isKnife(k)||Object.hasOwn(arrows,k);
  const canCoat=k=>uncoated(k)===k&&(recoverable(k)||weaponTags[k]?.[0]==='近战'&&weaponTags[k][1]==='冷兵器');
  const breakChance=(k,quality)=>isKnife(k)?([.50,.42,.34,.26,.18,.10][quality]??.50):
    ({stoneArrow:.45,ironArrow:.30,blastArrow:.50}[uncoated(k)]??1);
  const attacks=Object.fromEntries([...weapons,'unarmed'].map(k=>[k,AttackAnimations.resolve(k,weaponTags[k])]));
  const isCombatTool=k=>k==='unarmed'||weapons.includes(k);
  const mana={max:100,regen:4,potion:60};
  const stoneSkinDefense=5;
  const salve={capacity:100,rate:15};
  const potions=['elixir','poisonPotion','vigor','stoneSkin','manaPotion'];
  const isMedicine=k=>Inventory.spec[k]?.tags.includes('药品');
  // Keep one medicine per newly generated source. Base loot precedes bonus
  // rolls, so an event cannot replace the medicine already in a container.
  function limitMedicineLoot(loot){
    let found=false;
    for(const k of Object.keys(loot)){
      if(!isMedicine(k)||!(loot[k]>0))continue;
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
    armorRound:{name:'穿甲弹',price:40,n:20,rank:2,g:24,auto:true,description:'手枪和步枪优先装填。对重甲机械和首领额外造成 60% 伤害。'},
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
  const wispLightRadius=5;
  const spellSlot=tool=>tool==='magicBook'?'bookSpell':'spell';
  // Legacy saves stored one choice per kind. Equipped copies now carry their own spell.
  const itemSpell=(s,item)=>item.spell??s[spellSlot(item.k)]??'pulse';
  function spellFor(s,tool=s.weapon,offhand=false,pack=s.cargo||s.pack){
    if(!casters.includes(tool))return;
    const id=offhand?s.offhandId:s.weaponId;
    const item=pack?.items.find(i=>i.id===id&&i.k===tool);
    return item?itemSpell(s,item):s[spellSlot(tool)]??'pulse'
  }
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
      make:{steel:7,cotton:5},time:14000,bid:56,text:'胸前的钢板锤出一道脊，底下垫了好几层棉。'},
    reefHelmet:{name:'潮纹盔',stage:2,route:'whitebay',slot:'head',g:1220,defense:4,legacyQuality:2,requires:'steelHelmet',
      study:{reefPearl:1,flaxCord:2},make:{steel:4,reefPearl:2,flaxCord:3},time:13000,bid:68,text:'护耳的弧面下藏着细密的潮纹，盔顶嵌着一颗潮纹珠。'},
    reefArmor:{name:'潮纹甲',stage:2,route:'whitebay',slot:'body',g:3450,defense:6,legacyQuality:2,requires:'steelArmor',
      study:{reefPearl:2,flaxCord:2},make:{steel:6,reefPearl:4,flaxCord:5},time:18500,bid:110,text:'弧形甲片以亚麻绳编连，俯身划桨时能随腰背舒展。'},
    giltHelmet:{name:'鎏金盔',stage:2,route:'goldrealm',slot:'head',g:1790,defense:5,legacyQuality:3,requires:['steelHelmet','metallurgy'],
      study:{goldOre:2,steel:2},make:{auricSteel:2,steel:3,cotton:3},time:17500,bid:124,text:'额前加厚的金色眉甲挡住了从上方劈来的刀刃。'},
    giltArmor:{name:'鎏金甲',stage:2,route:'goldrealm',slot:'body',g:4900,defense:7,legacyQuality:3,requires:['steelArmor','metallurgy'],
      study:{goldOre:3,steel:3},make:{auricSteel:4,steel:5,cotton:5},time:24000,bid:228,text:'锁骨和两肋都覆上了厚重的鎏金钢板。'}
  };
  const plans={
    flour:{wheat:1},soyMilk:{soybean:1},soyMeal:{roastedSoybeans:1},
    med:{herb:4,cotton:2},
    elixir:{turnip:2,herb:1},poisonPotion:{snakeGrass:2},vigor:{turnip:1,spore:2},stoneSkin:{herb:2,stone:3},manaPotion:{herb:2,spore:1},
    book:{wood:2,herb:1},magicBook:{book:1,herb:2},castingUnit:{castingCore:1,iron:1},staff:{wood:4,herb:2},
    powder:{sulfur:1},ammo:{powder:1,iron:1},shell:{powder:1,iron:2},
    giltRound:{auricSteel:1,powder:1,iron:1},giltShell:{auricSteel:1,powder:2,flaxCord:1},
    charcoal:{wood:1},iron:{ironOre:1},steel:{ironOre:2,charcoal:1},collector:{wood:1,iron:8},
    goldIngot:{goldOre:3,charcoal:2},auricSteel:{steel:2,goldIngot:1,magicCrystal:1},
    stoneArrow:{wood:1,stone:1},poisonStoneArrow:{stoneArrow:12,poisonPotion:1},
    ironArrow:{wood:1,iron:1},poisonIronArrow:{ironArrow:12,poisonPotion:1},fiber:{softWire:2},sword:{iron:2,wood:2}
  };
  // Scroll spells are entries in the spellbook, never material research.
  const scrollSpell=(k,branch,effect,stage=1)=>({name:db[k],icon:k,branch,effect,stage,scroll:hiddenSpells[k],requires:null,cost:{}});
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
  const directProduction={blastFurnace:'冶炼精钢',metallurgy:'冶炼金锭、熔铸鎏金钢',mill:'磨面粉、磨豆浆、榨油'};
  const trainingNode=(name,icon,stat,gain,cost)=>({name,icon,stat,gain,cost,effect:affixes[stat].name+' +'+gain});
  const trees={
    cabin:{name:'岛屿',icon:'house',nodes:cabinNodes},
    accessoryBench:{name:'饰品装配',icon:'accessoryBench',nodes:{}},
    workshop:{name:'工坊',icon:'gear',nodes:workshopNodes},
    gym:{name:'练体',icon:'gym',nodes:{
      vitality:trainingNode('强身','heart','hp',20,{turnip:1,stone:2}),
      focus:trainingNode('凝神','mana','mana',10,{herb:2,wood:1}),
      endurance:trainingNode('耐力','bolt','energy',10,{turnip:1,herb:1})
    }},
    alchemy:{name:'炼药',icon:'flask',nodes:{
      elixir:{name:'炼药 1 级 · 生命药水配方',icon:'elixir',effect:'4 秒内逐渐恢复 80 点生命',cost:{turnip:1,herb:1}},
      poisonPotion:{name:'剧毒药水配方',icon:'poisonPotion',effect:'投掷形成毒水滩，或拖到近战冷兵器、飞刀和箭矢上附毒。饮用后'+poisonText,cost:{snakeGrass:1}},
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
      fiber:{name:db.fiber,icon:'fiber',requires:null,anyOf:['bow','crossbow'],discovery:'softWire',hint:'把钢丝棉种子放入出征格 3、4，选中后点空田播种，浇水后收获细软钢丝',effect:'将细软钢丝编成坚韧的弓弦材料。',cost:{softWire:1}}
    }},
    factory:{name:'火器',icon:'gun',nodes:{
      powder:{name:db.powder,icon:'powder',requires:null,discovery:'sulfur',hint:s=>'护送'+(s.characters?.[herbalist]?.name||'芽芽')+'回岛，安排她值守普通贸易站，有机会买到硝磺草种子。播种浇水后收获硝磺。',effect:'用收获的硝磺研究并制作火药。',cost:{sulfur:1}},
      ammo:{name:db.ammo,icon:'ammo',requires:['powder','furnace'],effect:'制作基础弹药，开启左轮与卡宾枪图纸。',cost:{powder:1,iron:1}},
      shell:{name:db.shell,icon:'shell',requires:'ammo',effect:'制作霰弹。每发可同时射出 5 颗弹丸。',cost:{ammo:3,iron:1}},
      giltRound:{name:db.giltRound,icon:'giltRound',requires:['ammo','metallurgy'],cost:{goldOre:1,powder:1},
        effect:'制作手枪和步枪通用的鎏金弹。每发伤害增加 '+roundBonus.giltRound+' 点。'},
      giltShell:{name:db.giltShell,icon:'giltShell',requires:['shell','metallurgy'],cost:{goldOre:1,flaxCord:1},
        effect:'制作两种霰弹枪通用的鎏金霰弹。每颗弹丸伤害增加 '+roundBonus.giltShell+' 点。'}
    }},
    enchant:{name:'魔法',icon:'star',nodes:{
      book:{name:db.book,icon:'book',effect:'将木材和心心草制成书，用于制作魔法书。',cost:{wood:2}},
      magicBook:{name:db.magicBook,icon:'magicBook',requires:'book',effect:'解锁施法与星辉弹。可在背包中为魔法书装配法术。',cost:{herb:2,iron:1}},
      castingUnit:{name:db.castingUnit,icon:'castingUnit',requires:'magicBook',effect:'搜查怪物残骸获得施术核心，用它制作施术单元。',cost:{iron:1,herb:1}},
      staff:{name:db.staff,icon:'staff',requires:'castingUnit',effect:'用一个施术单元研究法杖。法杖可独立装配法术。',cost:{castingUnit:1,wood:2}},
      lightning:scrollSpell('lightning','毁灭','放出连锁闪电，至多击中 3 个目标，每个目标受到 34 点伤害。'),
      fireball:{branch:'毁灭',requires:'magicBook',name:'火球术',icon:'fireball',effect:'命中造成 42 点伤害并爆炸，波及附近敌人。',cost:{herb:2,stone:2}},
      frost:scrollSpell('frost','毁灭','冻结目标 1 秒'),
      gust:scrollSpell('gust','毁灭','扇形射出三道风刃，射程 6 格。每道造成 13 点基础伤害，近身可多道命中。',2),
      slime:scrollSpell('slime','唤魔','召唤一只跟随你的史莱姆，自动向附近敌人喷射黏液，持续 20 秒。'),
      haste:scrollSpell('haste','支援','移动速度提高 50%，持续 8 秒。'),
      wisp:{...scrollSpell('wisp','唤魔','灵火跟随施法者，照亮周围 '+wispLightRadius+' 格并自动攻击，持续 12 秒。'),lightRadius:wispLightRadius},
      sentinel:scrollSpell('sentinel','唤魔','在原地召唤雷塔，自动攻击 18 秒'),
      mend:scrollSpell('mend','支援','为自己和附近同伴恢复 35 生命'),
      refresh:scrollSpell('refresh','支援','为自己和 4 格内的队友恢复 30 点体力。范围内体力全满时不消耗魔力。',2),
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
    if(k==='torch')return '照明半径 '+a.lightRadius+' 格。命中造成 '+base+' 点物理伤害，并使目标燃烧 '+a.burnSeconds+' 秒，共造成 '+scaledDamage(a.burnDamage*a.burnSeconds,bonus)+' 点魔法伤害。';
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
    trident:{carapace:2,hawser:1},greatsword:{carapace:3},maul:{bearing:2},anchor:{hawser:2},
    patrolRifle:{auricSteel:2,optic:1},reefShotgun:{auricSteel:2,reefPearl:2},giltPistol:{auricSteel:2,heartwood:1}
  };
  const partSources={
    pelt:'雪松哨站 · 雪狼、野猪等，林场 · 枝角鹿，农庄 · 棘背野猪，大涨潮 · 幽帆鳐、缝脊猎犬',
    fang:'雪松哨站 · 雪狼、野猪、巨熊，农庄 · 棘背野猪，大涨潮 · 幽帆鳐、缝脊猎犬、抱臂巨躯',
    plume:'雪松哨站 · 雪鸮，旧港 · 海鸥，渔村 · 白尾燕鸥',carapace:'青苔旧港 · 寄居蟹、岩壳巨蟹，渔村 · 礁钳蟹，大涨潮 · 裂潮螯、抱臂巨躯',
    bearing:'维修蜘蛛，旧港 · 机械叉车，林场 · 伐木机',optic:'安保机器人，雪原 · 狙击无人机，旧港 · 巡检探照机，农庄 · 收割机',
    sealRing:'雪松哨站 · 机械犬、侦察雪橇、除雪者，林场 · 伐木机，农庄 · 收割机',hawser:'青苔旧港 · 捕捞机械、重型搬运机'
  };
  const originalPlans={...plans,collector:{steel:2,wood:2,iron:1}},bulkPlans={...plans};
  // The two original knife composites used only their component accessories.
  for(const [k,parts] of composites)if(accessories[k].legacy)
    originalPlans[k]=Object.fromEntries(parts.map(id=>[id,plans[k][id]]));
  // Older orders paid only for the solids. Keep that cost for cancellations.
  for(const k of [...potions,'soyMilk'])plans[k]={...plans[k],waterJug:1};
  for(const k of weaponDesigns)if(plans[k]){
    // A torch uses one stick and one lump of charcoal, without the forging multiplier.
    if(k==='torch')continue;
    // Preserve the material cost for refunds of old poisoned-knife orders.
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
    if(uncoated(k)!==k&&!knows(s,k))return '请在背包中拖动剧毒药水附毒';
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
  const visibleSkill=(s,k)=>uncoated(k)===k&&Object.hasOwn(skills,k)&&!missingSkill(s,k);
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
  const stations={med:'alchemy',manaPotion:'elixir',charcoal:'furnace',iron:'furnace',steel:'blastFurnace',
    goldIngot:'metallurgy',auricSteel:'metallurgy',flour:'mill',soyMilk:'mill',soyMeal:'mill'};
  const planSkill=k=>stations[k]||k;
  const planNeeds=k=>k==='manaPotion'?['elixir','magicBook']:[planSkill(k)];
  // Some basic recipes come with the station itself, researched at the cabin.
  function recipeStation(k){
    const id=planSkill(k),station=skills[id].building;
    return station==='cabin'?id:station
  }
  function recipeLock(s,k,existingOrder=false){
    if(uncoated(k)!==k&&!existingOrder)return '请在背包中拖动剧毒药水附毒';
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
    weaponDesigns.includes(k)&&!exclusiveWeapon(k));
  function upgradeCost(s,k){
    const n=forgeLevel(s,k);
    return uncoated(k)===k&&canForge(k)&&knows(s,k)&&n<maxForgeLevel?20+5*n+n*n:null
  }
  const oldSkills={potency:'elixir',brewing:'vigor',tonic:'stoneSkin',masonry:'saber',loading:'maul',precision:'crossbow',ward:'fireball',blink:'frost',flame:'lightning'};
  // Ignore obsolete skills before validating saves and visitors.
  const migrateSkills=ids=>ids.filter(k=>k!=='strength'&&k!=='stamina'&&k!=='greenhouse')
    .map(k=>typeof k==='string'&&Object.hasOwn(oldSkills,k)?oldSkills[k]:k);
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
  const collectibles=[...commonArt,'wolfBell','barometer','conch','portLamp'];
  const placeables=[...collectibles,'block'];
  const sell={pelt:6,fang:10,plume:5,carapace:7,scrap:4,lacquer:3,wire:6,magicCrystal:6};
  for(const k of commonArt){db[k]=tradeArt[k].name;sell[k]=tradeArt[k].price}
  const specialties={bearing:9,optic:14,sealRing:8,hawser:10,wolfBell:160,barometer:235,conch:145,portLamp:235};
  const tradeLoot=[...Object.keys(sell),...Object.keys(specialties)];
  const expeditionLoot=new Set([...Object.keys(saplings),...Object.keys(fieldGoods),'iron','stone','core','pass','brassKey','blueprint','lens','spore','herb','turnip','appleFruit','med','seed','ammo','weatherLog','portLog','quarantineLog',
    ...forgeLoot,...diagrams,...weapons,...magicLoot,...tradeLoot,'goldChart','cursedGold','petEgg']);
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
  Object.assign(sell,{heartwood:6,flaxCord:5,reefPearl:14,goldOre:16,auricSteel:68,giltRound:1.8,giltShell:3.8});
  for(const [k,a] of Object.entries(armory)){
    if(exclusiveWeapon(k)){sell[k]=a.value??sell.sword;continue}
    // Preserve ordinary prices independently from the new crafting requirements.
    const cost=Object.entries(a.stage>=2?plans[k]:originalPlans[k]).reduce((total,[id,n])=>total+(sell[id]??specialties[id])*n,0);
    sell[k]=Math.round(cost*120/(count[k]||1))/100
  }
  const shop={
    canvasPack:{n:1,price:15},trailPack:{n:1,price:30},surveyPack:{n:1,price:45},
    wood:{n:4,price:6},stone:{n:4,price:6},iron:{n:2,price:10},med:{n:1,price:30},
    pineSeed:{n:3,price:6},appleSeed:{n:3,price:6},bushSeed:{n:3,price:5},
    wheatSeed:{n:4,price:5},cabbageSeed:{n:4,price:5},soybeanSeed:{n:4,price:5},
    cottonSeed:{n:4,price:6},snakeSeed:{n:4,price:5},seed:{n:4,price:5},spore:{n:3,price:6},sulfurSeed:{n:3,price:9},ammo:{n:12,price:18},core:{n:1,price:75},
    ironOre:{route:'timberland',n:3,price:12},wire:{route:'timberland',n:2,price:24},scrap:{route:'timberland',n:3,price:24},
    wireSeed:{route:'windfarm',n:2,price:20},cotton:{route:'windfarm',n:4,price:16},magicCrystal:{route:'windfarm',n:1,price:15},
    heartwood:{route:'timberland',n:3,price:36},flaxCord:{route:'windfarm',n:3,price:30},
    reefPearl:{route:'whitebay',n:2,price:56},goldOre:{route:'goldrealm',n:3,price:96},
    auricSteel:{route:'goldrealm',n:1,price:156,limit:3},goldIngot:{route:'goldrealm',n:1,price:120,limit:3}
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
  const retailAccessories=accessoryIds.filter(k=>accessories[k].stage===2&&!accessories[k].boss&&!accessories[k].legacy);
  const earlierAccessories=accessoryIds.filter(k=>k!=='sevenTag'&&!retailAccessories.includes(k));
  for(const k of [...earlierAccessories,'sevenTag']){sell[k]=accessories[k].boss?45:16;sell[k+'Plan']=52}
  Object.assign(sell,{goldChart:18,goldIngot:60,cursedGold:0,cottonSeed:1,cotton:2});
  // The six basic pieces precede composites, whose price includes both pieces.
  for(const k of retailAccessories){
    sell[k]=Object.entries(plans[k]).reduce((sum,[id,n])=>sum+sell[id]*n,0);
    sell[k+'Plan']=52
  }
  Object.assign(sell,{wheatSeed:1,wheat:2,bread:5,flour:3,cabbageSeed:1,soybeanSeed:1,soybean:2,soyMilk:3,soyMeal:2});
  for(const [k,v] of Object.entries(foodGoods))sell[k]=v.price*.4;
  for(const [k,piece] of Object.entries(forgedGear))sell[k]=piece.bid;
  const fish=window.Fish?.species||{};
  for(const [k,f] of Object.entries(fish)){db[k]=f.name;sell[k]=f.price}
  sell.petEgg=200;
  // Keep the original price indices even when new ingredients precede spices on the shelf.
  const laterIngredients=['appleFruit','porkChop'];
  const equipmentRoute=k=>armory[k]?.route??forgedGear[k]?.route;
  const routeGear=[...weapons,...Object.keys(forgedGear)].filter(equipmentRoute);
  const newProducts=['goldChart','goldIngot','cursedGold','poisonKnife','poisonPotion','snakeSeed','snakeGrass','poisonStoneArrow','poisonIronArrow',...earlierAccessories,...earlierAccessories.map(k=>k+'Plan'),
    ...commonArt.filter(k=>!['vase','whale','watch'].includes(k)),'cottonSeed','cotton',...Object.keys(forgedGear).filter(k=>!equipmentRoute(k)),'helmetRepairKit','armorRepairKit',
    'wheatSeed','wheat','bread','flour',...Object.keys(foodGoods).filter(k=>!laterIngredients.includes(k)&&k!=='cookingOil'&&k!=='cabbage'&&k!=='salt'),
    ...laterIngredients,...Object.keys(fish),'cookingOil','cabbageSeed','cabbage','salt','soybeanSeed','soybean','soyMilk','soyMeal',
    'heartwood','flaxCord','reefPearl','goldOre','auricSteel',
    ...routeGear.filter(k=>!armory[k]?.ammo),...routeGear.filter(k=>armory[k]?.ammo),'giltRound','giltShell','gustScroll','refreshScroll',
    ...retailAccessories,...retailAccessories.map(k=>k+'Plan'),'torch','petEgg','sevenTag','sevenTagPlan'];
  const productIds=[...Object.keys(sell).filter(k=>!newProducts.includes(k)),...newProducts];
  // Reserve the retired slot so later products keep their daily prices and stock.
  productIds.splice(productIds.indexOf('charcoal'),0,null);
  const marketSlots=8;
  const shelfPool=Object.keys(shop).filter(k=>k!=='sulfurSeed'&&!shop[k].route);
  const rule=(weight,...any)=>({weight,any});
  const marketRules={
    market:[rule(100,'材料','种子','背包','药品','弹药')],
    armsMarket:[{weight:100,all:['战斗用品','武器']}],
    accessory:[{weight:100,all:['战斗用品','饰品']}],
    armor:[{weight:100,all:['战斗用品','防具']}],
    pack:[{weight:100,all:['战斗用品','背包']}],
    supplyMarket:['药品','弹药','维修','远征工具'].map(tag=>({weight:25,all:['战斗辅助',tag]})),
    foodMarket:[{weight:100,all:['食材'],exclude:['渔获']}],
    plan:[rule(100,'武器图纸','弹药图纸','饰品图纸')]
  };
  // Each unlocked route adds a separate daily slot. Its own random stream
  // keeps existing stock, including the clerk's specials, in place.
  const shipments={
    market:[
      {route:'timberland',salt:1201,rules:[rule(100,'机械材料','矿石与金属','基础材料')]},
      {route:'windfarm',salt:1202,rules:[rule(100,'种子','生物材料','魔法材料','基础材料')]},
      {route:'whitebay',salt:1204,rules:[rule(100,'魔法材料')]},
      {route:'goldrealm',salt:1203,ids:['goldIngot'],rules:[rule(100,'矿石与金属')]},
      {route:'goldrealm',salt:1205,ids:['goldOre','auricSteel'],rules:[rule(100,'矿石与金属')]}
    ],
    armsMarket:[
      {route:'timberland',salt:1211,ids:weapons,rules:[rule(100,'战斧','重锤','战棍','弩','步枪')]},
      {route:'windfarm',salt:1213,ids:weapons,rules:[rule(100,'弓','弩')]},
      {route:'whitebay',salt:1212,ids:weapons,rules:[rule(100,'三叉戟','船锚','长枪','戟','长柄刀','霰弹枪')]},
      {route:'whitebay',salt:1214,ids:routeGear,rules:marketRules.armor},
      {route:'story',salt:1217,ids:retailAccessories,rules:marketRules.accessory},
      {route:'goldrealm',salt:1215,ids:weapons,rules:[rule(100,'长刀','细剑','阔剑','手枪')]},
      {route:'goldrealm',salt:1216,ids:routeGear,rules:marketRules.armor}
    ],
    supplyMarket:[
      {route:'timberland',salt:1221,ids:['shell','ironArrow','stoneArrow'],rules:[rule(40,'枪械弹药'),rule(60,'箭矢')]},
      {route:'timberland',salt:1222,ids:['giltRound'],rules:[rule(100,'枪械弹药')],price:54,n:12,limit:3},
      {route:'whitebay',salt:1223,ids:['giltShell'],rules:[rule(100,'枪械弹药')],price:48,n:5,limit:3}
    ],
    foodMarket:[
      {route:'windfarm',salt:1231,ids:['wheat','soybean','turnip'],rules:marketRules.foodMarket},
      {route:'whitebay',salt:1232,ids:Object.keys(fish),rules:[{weight:100,all:['食材','渔获']}]}
    ]
  };
  for(const slot of shipments.market)slot.ids??=Object.keys(shop).filter(k=>shop[k].route===slot.route);
  const stockMultiplier=10;
  function stationStock(trade,o,k,limit=fieldGoods[k]?.limit??stockMultiplier){
    return {limit,left:Math.max(0,limit-(trade.armSales?.[o.stall]?.[k]||0))}
  }
  const newTrade=day=>({day,bought:{},sales:[{},{},{},{}]});
  function tradeDay(s){
    const trade=s.trade;
    if(trade.day!==s.day){
      for(let d=0;d<Math.min(4,s.day-trade.day);d++){trade.sales.unshift({});trade.sales.pop()}
      trade.day=s.day;trade.bought={};delete trade.armSales;delete trade.gearStage;delete trade.gearGold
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
    const price=Object.hasOwn(shop,k)&&(!shop[k].route||!routeLock({id:shop[k].route},s))?
      Math.round(shop[k].price*(100+change))/100:null;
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
    const seed=s.marketSeed??0;
    const ids=dailyPicks(s,'market',shelfPool,marketSlots,seed,1174);
    // Roll once per island, effect and day. Moving the clerk cannot reroll or refill stock.
    for(const effect of activeEffects(s,trader(s,station),station)){
      if(effect.type==='stock'&&hash(s.day,seed,effect.salt)<effect.chance&&!ids.includes(effect.item)&&
        marketPool(s,'market',[effect.item]).length){
        ids.pop();ids.unshift(effect.item)
      }
    }
    const offer=k=>{
      const limit=shop[k].limit??stockMultiplier*(shop[k].price>=30?1:2+Math.floor(hash(s.day,productIds.indexOf(k),732)*4));
      return {k,n:shop[k].n,limit,left:Math.max(0,limit-(bought[k]||0)),...quote(s,k)}
    };
    const lots=ids.map(offer);
    if(station)withPlan(s,station,lots);
    return addShipments(s,'market',seed,lots,offer)
  }
  const inStock=(s,k,station)=>shelf(s,station).some(i=>i.k===k&&i.left>0);
  const jobs={farm:'种地',craft:'制作',trade:'贸易',quarry:'采石',lumberyard:'伐木',expeditionPost:'远征'};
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
  const marketEquipment=['helmet','armor','canvasPack','trailPack','surveyPack',...Object.keys(forgedGear)];
  const acceptsSale=(kind,k)=>kind==='market'&&Object.hasOwn(sell,k);
  // Draw from a fresh pool without replacement. Each stall keeps its own
  // assortment across save/load, relocation and changes of staff.
  function marketPool(s,kind,ids,rules=marketRules[kind]){
    const stage=marketStage(s);
    return [...new Set(ids)].filter(k=>{
      const d=Inventory.spec[k];
      if(!d||uncoated(k)!==k||d.stage>stage||!rules.some(r=>r.weight>0&&matchesLoot(k,r)))return false;
      // Dedicated shop goods and trade diagrams have an explicit channel
      // independent of which expedition containers can roll them.
      if(kind==='plan')return tradePlans.includes(k)&&accessoryOpen(s,k);
      const route=shop[k]?.route??equipmentRoute(k);
      if(route&&routeLock({id:route},s))return false;
      return d.sources.includes(kind)||eligible(k,stage,{kind})
    })
  }
  function dailyPicks(s,kind,ids,size,seed,salt,rules=marketRules[kind]){
    const stage=marketStage(s),picks=[];
    let pool=marketPool(s,kind,ids,rules);
    for(let i=0;i<size&&pool.length;i++){
      let stream=salt;
      const random=()=>hash(s.day,seed+i,stream++);
      const k=rules.length===1?stagePick(pool,stage,random):pickByRules(rules,pool,stage,random);
      if(!k)break;
      picks.push(k);
      // A daily selection has at most one medicine line. The purchase limit
      // still belongs to the stall, independently of the daily draw.
      if(isMedicine(k))pool=pool.filter(id=>!isMedicine(id));
      else pool.splice(pool.indexOf(k),1)
    }
    return picks
  }
  function addShipments(s,kind,seed,lots,offer){
    for(const slot of shipments[kind]){
      const {route,ids,salt,rules}=slot;
      if(route==='story'?!storyOpen(s):routeLock({id:route},s))continue;
      const available=ids.filter(k=>(!equipmentRoute(k)||equipmentRoute(k)===route)&&!lots.some(lot=>lot.k===k));
      const [k]=dailyPicks(s,kind,available,1,seed,salt,rules);
      if(k)lots.push({...offer(k,lots.length,slot),route})
    }
    return lots
  }
  const gearPrices=[1,1.5,3,7,20];
  const gearBase=(k,quality,n=1)=>shop[k]?.price??Math.round(Math.ceil(sell[k]*n*1.75)*gearPrices[quality??0]);
  function armsShelf(s,o){
    const trade=tradeDay(s);
    if(o?.kind!=='armsMarket'||!markets(s).includes(o))return [];
    // Separate daily streams for assortment, quality and stock. Reopening never rerolls them.
    const seed=o.stall*193+(s.marketSeed||0),random=(i,salt)=>hash(s.day,seed+i,salt);
    // Snapshot the regular catalogue as well as its grades. Unlocks append
    // route stock immediately, without shifting previously displayed slots.
    trade.gearStage??=marketStage(s);
    trade.gearGold??=charted(s,'goldChart');
    const regular=k=>Inventory.spec[k].stage<=trade.gearStage&&(trade.gearGold||equipmentRoute(k)!=='goldrealm');
    const picks=dailyPicks(s,o.kind,weaponDesigns.filter(regular),4,seed,513);
    picks.push(...dailyPicks(s,o.kind,marketEquipment.filter(regular),1,seed,721,marketRules.armor),
      ...dailyPicks(s,o.kind,marketEquipment.filter(regular),1,seed+1,721,marketRules.pack));
    function equipment(k,i,stage){
      const quality=Inventory.graded(k)?Inventory.marketQuality(k,stage,()=>random(i,893)):undefined;
      const n=isKnife(k)?count[k]:1,limit=isAccessory(k)?1:random(i,967)<.5?2:3;
      const base=gearBase(k,quality,n);
      const bid=quote(s,k),price=Math.round(base*(100+bid.change))/100;
      const lot={...bid,k,n,quality,base,price,...stationStock(trade,o,k,limit)};
      if(isAccessory(k)){
        let salt=1251;
        lot.accessory=Inventory.rollAccessory(k,quality,()=>random(i,salt++))
      }
      return lot
    }
    const lots=picks.map((k,i)=>equipment(k,i,trade.gearStage));
    return addShipments(s,o.kind,seed,lots,(k,i)=>equipment(k,i,marketStage(s)))
  }
  const planChance=.05;
  function fixedOffer(s,o,k,base,n=1,limit){
    return {...quote(s,k),change:0,pressure:0,k,n,base,price:base,...stationStock(tradeDay(s),o,k,limit)}
  }
  function withPlan(s,o,lots){
    const seed=s.marketSeed+o.stall*193;
    if(hash(s.day,seed,1171)<planChance){
      // New charts can change the candidate pool, but not a plan's existing
      // purchase count or its identity after the first sale today.
      const purchased=Object.keys(s.trade.armSales?.[o.stall]||{}).find(k=>tradePlans.includes(k)&&accessoryOpen(s,k));
      const k=purchased??dailyPicks(s,'plan',tradePlans,1,seed,1172)[0];
      if(!k)return lots;
      if(o.kind==='market')lots.pop();
      lots.unshift(fixedOffer(s,o,k,Inventory.rank(k)===4?500:200))
    }
    return lots
  }
  function marketOffers(s,o){
    if(o?.kind==='market')return shelf(s,o);
    if(!markets(s).includes(o))return [];
    const offer=(k,base,n)=>fixedOffer(s,o,k,base,n);
    const seed=s.marketSeed+o.stall*193;
    if(o.kind==='foodMarket'){
      const lots=marketPool(s,o.kind,['flour',...Object.keys(foodGoods)]).map(k=>offer(k,k==='flour'?6:foodGoods[k].price));
      return addShipments(s,o.kind,seed,lots,k=>{
        if(!Inventory.isFish(k))return offer(k,sell[k]*2);
        let salt=1241;
        const item=Fish.roll(()=>hash(s.day,seed,salt++),k);
        const price=Math.ceil(saleValue(sell[k],item)*2);
        return {...fixedOffer(s,o,k,price,1,1),catch:item}
      })
    }
    if(o.kind==='armsMarket')return withPlan(s,o,armsShelf(s,o));
    const lots=dailyPicks(s,o.kind,Object.keys(fieldGoods),6,seed,1173).map(k=>offer(k,fieldGoods[k].price,fieldGoods[k].n));
    addShipments(s,o.kind,seed,lots,(k,i,{price,n=6,limit})=>
      fixedOffer(s,o,k,price??Math.ceil(sell[k]*2*n),n,limit));
    return withPlan(s,o,lots)
  }
  const craftBonusPerWorker=25;
  const craftBonus=s=>jobCount(s,'craft')*craftBonusPerWorker;
  const queueSize=8,maxBatches=99;
  // Milliseconds per batch, including recipes that make multiple items.
  const batchTime={
    flour:2000,soyMilk:2000,soyMeal:3000,
    charcoal:1350,iron:2500,steel:7500,goldIngot:10000,auricSteel:14000,collector:9500,stoneArrow:1800,ironArrow:2800,fiber:3500,
    poisonPotion:2800,poisonStoneArrow:1800,poisonIronArrow:1800,poisonKnife:4200,
    med:4000,elixir:2400,vigor:2100,stoneSkin:4200,manaPotion:3600,
    book:3200,magicBook:9800,castingUnit:6500,staff:11500,
    powder:1600,ammo:2200,shell:3000,gun:9000,carbine:14000,shotgun:12500,rifle:18500,
    giltRound:4000,giltShell:5000,patrolRifle:17500,reefShotgun:16500,giltPistol:13500,
    bow:5000,crossbow:8000,wildCrossbow:9300,longbow:8600,fanbow:8200,
    sword:4500,torch:2000,knife:3800,saber:10000,dagger:4800,rapier:10500,greatsword:17000,
    spear:5500,glaive:11000,trident:12000,halberd:16000,maul:13500,mace:7000,greataxe:15000,anchor:20000,
    timberAxe:18000,windBow:12500,reefSpear:14500,giltSaber:19500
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
  // Only new rewards cross this boundary. Never apply it to a saved grid,
  // a player's inventory or a stack being put back into a container.
  function newLoot(goods,stage=1){
    const loot={};
    for(const [k,n] of Object.entries(goods)){
      if(n>0&&Inventory.spec[k]?.stage<=stage)loot[k]=n
    }
    limitMedicineLoot(loot);
    return loot
  }
  const stageWeights=[[100],[35,65],[10,30,60]];
  function weighted(list,weight,random){
    if(list.length<2)return list[0];
    let ticket=random()*list.reduce((sum,x)=>sum+weight(x),0);
    for(const x of list)if((ticket-=weight(x))<0)return x;
    return list.at(-1)
  }
  // A stage with more designs gets no extra tickets. Keep the original
  // 3:2:1 appraisal weights within a stage, favouring finer older pieces.
  function stagePick(ids,stage,random){
    const pools=new Map();
    for(const k of ids){
      const tier=Inventory.spec[k].stage;
      if(!pools.has(tier))pools.set(tier,[]);
      pools.get(tier).push(k)
    }
    const weights=stageWeights[stage-1];
    const tier=weighted([...pools.keys()].sort((a,b)=>a-b),s=>weights?.[s-1]??1,random);
    if(!tier)return;
    return weighted(pools.get(tier),k=>{
      if(tier===2&&composites.has(k))return .25;
      const art=tradeArt[k];
      return art?Math.min(3,5-art.quality+(stage-tier)*(art.quality-2)):1
    },random)
  }
  function eligible(k,stage,source,progress){
    const d=Inventory.spec[k];
    return d?.randomDrop&&d.stage<=stage&&accessoryOpen(progress,k)&&(!d.sources.length||d.sources.some(s=>
      s===source.kind||s===source.model||s===(source.sourceName??source.name)||s===source.event))
  }
  function matchesLoot(k,{any,all,exclude}){
    const tags=Inventory.spec[k].tags;
    return !!(any?.length||all?.length||exclude?.length)&&(!any?.length||any.some(t=>tags.includes(t)))&&
      (!all?.length||all.every(t=>tags.includes(t)))&&!exclude?.some(t=>tags.includes(t))
  }
  function rollLootItem(rules,{stage=1,source={},progress,random=Math.random,ids=Object.keys(Inventory.spec),hasMedicine=false}={}){
    const candidates=[...new Set(ids)].filter(k=>eligible(k,stage,source,progress)&&!(hasMedicine&&isMedicine(k)));
    return pickByRules(rules,candidates,stage,random)
  }
  function pickByRules(rules,candidates,stage,random){
    const pools=[];
    for(const rule of rules){
      if(!(rule.weight>0))continue;
      const pool=candidates.filter(k=>matchesLoot(k,rule));
      if(pool.length)pools.push({weight:rule.weight,pool})
    }
    const chosen=weighted(pools,r=>r.weight,random);
    if(chosen)return stagePick(chosen.pool,stage,random)
  }
  const medical=[rule(80,'药品'),{weight:20,all:['材料','医疗材料']}];
  const workshop=[rule(45,'机械材料'),rule(30,'矿石与金属','基础材料'),rule(15,'维修','采集工具'),rule(10,'研究书籍')];
  const provisions=[{weight:65,any:['食材'],exclude:['渔获','加工食材']},rule(20,'种子'),rule(15,'医疗材料')];
  const supply=[rule(35,'弹药'),rule(20,'药品'),rule(30,'材料'),rule(10,'工具'),rule(5,'背包','防具')];
  const luggage=[rule(45,'材料'),rule(20,'种子','基础食材'),rule(15,'药品'),rule(10,'工艺品'),rule(10,'工具','弹药')];
  const seeds=[rule(80,'种子'),rule(20,'医疗材料','基础食材')];
  const lootRules={
    meds:medical,aid:medical,firstaid:medical,trolley:medical,monitor:medical,ambulance:medical,
    gear:[rule(60,'武器'),rule(35,'弹药'),rule(5,'维修')],
    safe:[rule(60,'工艺品'),rule(25,'图纸'),rule(15,'饰品')],
    creel:[rule(100,'渔获')],
    files:[rule(40,'图纸'),rule(25,'研究书籍','卷轴'),rule(25,'机械材料'),rule(10,'工艺品')],
    locker:supply,pod:supply,sled:supply,pack:supply,
    work:workshop,fuel:workshop,dynamo:workshop,boxTruck:workshop,flatbed:workshop,
    samples:[rule(60,'矿石与金属'),rule(25,'魔法材料'),rule(15,'机械材料')],
    receiver:[rule(85,'机械材料'),rule(15,'卷轴')],
    microscope:[rule(60,'矿石与金属'),rule(40,'魔法材料')],
    freezer:[rule(70,'矿石与金属'),rule(30,'机械材料')],
    pantry:provisions,seeds,washer:luggage,case:luggage,mail:luggage,schoolbag:luggage,sedan:luggage,
    closet:[...luggage,rule(15,'防具','背包')],
    radio:[rule(80,'材料'),rule(20,'药品')],
    airdrop:[rule(30,'药品'),rule(30,'弹药'),rule(20,'机械材料'),rule(20,'工艺品')]
  };
  // One mesh can be a hospital cart, a seed cart or a tool cart. A map
  // can also set lootProfile explicitly without changing the rendered model.
  const profileByName={
    '猎人木屋 · 猎具柜':'gear','护林人箭囊':'gear','御船辎重':'gear',
    '退役工具车':'work','退冰车':'work','发电站 · 电工柜':'work','电子设备柜':'work',
    '吊机工具柜':'work','桅顶工具箱':'work','锯片工房 · 装备箱':'work','除草工具':'work',
    '轻便播种车':'seeds','育种室 · 样品柜':'seeds','田畔样本':'seeds','阁楼种箱 · 档案柜':'seeds',
    '田头的午餐包':'pantry'
  };
  const lootProfile=o=>o.lootProfile??profileByName[o.sourceName??o.name]??o.model??o.kind;
  const vaultRewards={
    '哨长的保险柜':['blueprint','core','pass','iron','spore'],
    '灯塔维修台':['lens','core','iron','spore'],
    '巡山队封条箱':['greataxe','core','iron'],
    '封蜡种箱':['wireSeed','spore','magicCrystal','castingCore'],
    '白鸥号救生柜':['trident','core','wire'],
    '尘封的授勋匣':['greatsword','castingCore','magicCrystal'],
    '风暴档案柜':['weatherLog','core','iron','ammo'],
    '航线图档案柜 · 封存航线图':['portLog','core','watch','iron']
  };
  const bundle=k=>({ammo:10,shell:5,giltRound:8,giltShell:4,knife:3,poisonKnife:3}[k]??(Inventory.spec[k].tags.includes('弹药')?6:1));
  // A stationed crew searches a short set of ordinary caches. No quest
  // guarantees, boss drops, special chests or rescue/clear credit.
  const postSearch=['work','case','locker','pantry','samples'];
  const postDraws=postSearch.length+2;
  const postEligible=(k,progress)=>{
    const d=Inventory.spec[k];
    return d&&!d.sources.length&&!d.packType&&!Inventory.isFish(k)&&
      !accessories[k]?.boss&&eligible(k,marketStage(progress),{},progress)
  };
  function expeditionReward(progress,random=Math.random){
    const stage=marketStage(progress),items=[];
    let ids=Object.keys(Inventory.spec).filter(k=>postEligible(k,progress));
    // A small ordinary material stack keeps a trip useful even if every
    // rare roll misses. The final stop is usually another supply locker.
    const supplies=ids.filter(k=>matchesLoot(k,{any:['基础材料']})&&Inventory.rank(k)<2);
    const first=stagePick(supplies,stage,random);
    if(first)items.push({k:first,n:Math.min(4,Inventory.spec[first].max)});
    const chance=random(),last=chance<.1?'safe':chance<.2?'files':chance<.4?'gear':'locker';
    for(const profile of [...postSearch,last]){
      const k=pickByRules(lootRules[profile],ids,stage,random);
      if(!k)continue;
      if(isMedicine(k))ids=ids.filter(id=>!isMedicine(id));
      const grade=Inventory.lootQuality(k,stage,random);
      // Apply the same independent half chance to fixed and rolled grades.
      // Never reroll a miss from a pool that could yield another rare item.
      if(grade>=2&&random()>=.5)continue;
      if(isAccessory(k))items.push(Inventory.rollAccessory(k,grade,random));
      else items.push({k,n:Math.min(bundle(k),Inventory.spec[k].max),...(Inventory.graded(k)?{quality:grade}:{})})
    }
    return items
  }
  function expeditionState(o,now){
    const stock=o.postStock,stored=stock?.length||0,elapsed=siteElapsed(o,now);
    const cycles=Math.min(expeditionCapacity-stored,Math.floor(elapsed/expeditionInterval));
    const count=stored+cycles,full=count===expeditionCapacity;
    let cache=siteRollCache.get(o);
    if(!cache||cache.start!==o.siteSeed||cache.cycles!==cycles||cache.stock!==stock||cache.progress!==o.postProgress){
      const batches=stock?.slice()||[],goods={};
      let seed=o.siteSeed;
      for(let i=0;i<cycles;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        let draw=0;
        batches.push(expeditionReward(o.postProgress,()=>hash(seed,draw++,817)))
      }
      for(const batch of batches)for(const {k,n} of batch)goods[k]=(goods[k]||0)+n;
      cache={start:o.siteSeed,cycles,stock,progress:o.postProgress,batches,goods,seed};
      siteRollCache.set(o,cache)
    }
    return {batches:cache.batches,goods:cache.goods,seed:cache.seed,count,full,
      remaining:full?0:expeditionInterval-elapsed%expeditionInterval}
  }
  function containerLoot(o,stage=1,random=Math.random,progress){
    const rules=lootRules[lootProfile(o)]??[],name=o.sourceName??o.name;
    const guaranteed=vaultRewards[name]??[],loot={};
    function draw(ids){
      const k=rollLootItem(rules,{stage,source:o,progress,random,ids,hasMedicine:Object.keys(loot).some(isMedicine)});
      if(k)loot[k]=(loot[k]||0)+bundle(k)
    }
    // Keep valid authored stacks at their authored size. Replace an off-theme
    // stack with one draw, never the old quantity of a potentially large item.
    for(const goods of [o.loot,o.eventLoot]){
      let replacements=0;
      for(const [k,n] of Object.entries(goods||{})){
        const d=Inventory.spec[k];
        if(!d||d.stage>stage||!(n>0))continue;
        const fixed=goods===o.loot&&(guaranteed.includes(k)||d.sources.includes(name)&&
          (d.tags.includes('任务物品')||k==='blueprint'||k==='lens'));
        if(fixed||eligible(k,stage,o,progress)&&rules.some(r=>r.weight>0&&matchesLoot(k,r)))loot[k]=(loot[k]||0)+n;
        else replacements++
      }
      // Keep an authored medicine even when an earlier stack needs replacing.
      for(let i=0;i<replacements;i++)draw()
    }
    if(o.kind==='airdrop')draw(['watch','whale']);
    // Roll once at generation, independently of the guaranteed contents.
    if((o.kind==='airdrop'||lootProfile(o)==='safe')&&random()<.005)loot.petEgg=1;
    if(['container','locker','firstaid'].includes(o.kind)){
      draw();
      if(sourcePlans.has(name))add(loot,accessoryDrop(o,random,stage,progress))
    }
    return newLoot(loot,stage)
  }
  function valuables(guard=false,random=Math.random,stage=1){
    const rare=random()<(guard ? .25 : .06);
    const pool=rare?commonArt:['scrap','lacquer','wire'];
    const k=stagePick(pool.filter(id=>eligible(id,stage,{kind:'enemy'})),stage,random);
    return k?{[k]:rare?1:1+Math.floor(random()*3)}:{}
  }
  function smithDrop(rich=false,random=Math.random,allowEquipment=true,stage=1,progress){
    const roll=random()/(rich?1.6:1);
    if(roll<.035)return newLoot({blastPlan:1},stage);
    if(roll<.075)return newLoot({wireSeed:1},stage);
    if(roll<.087){
      const pool=crateGear.filter(k=>eligible(k,stage,{kind:'enemy'},progress));
      const k=stagePick(pool,stage,random);
      return k&&(allowEquipment||!weapons.includes(k)&&!isAccessory(k))?{[k]:1}:{}
    }
    if(roll<.132)return newLoot({ironOre:2},stage);
    if(roll<.172)return newLoot({stoneArrow:6},stage);
    if(!rich&&roll<.372)return newLoot({wood:2},stage);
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
  const stageGear=[...weaponDesigns.filter(k=>uncoated(k)===k),...accessoryIds.filter(k=>!accessories[k].exclusive),
    ...Object.keys(forgedGear).filter(k=>forgedGear[k].stage>=2)];
  function monsterDrop(kind,random=Math.random,stage=1,progress){
    const loot=kind==='guard'||kind==='frostEye'||kind==='warden'?smithDrop(true,random,false,stage,progress):{};
    if((kind==='frostEye'||kind==='warden')&&random()<bossDiagramChance){
      const plan=stagePick(weaponPlans.filter(k=>eligible(k,stage,{kind})),stage,random);
      if(plan)loot[plan]=1
    }
    if(random()<.002){
      const item=stagePick(stageGear.filter(k=>eligible(k,stage,{kind},progress)),stage,random);
      if(item)loot[item]=1
    }
    for(const [id,chance,n] of salvage[kind]||[])if(random()<chance)loot[id]=n;
    add(loot,accessoryDrop({kind},random,stage,progress));
    return newLoot(loot,stage)
  }
  const sourcePlans=new Map();
  for(const [k,a] of Object.entries(accessories)){
    sourcePlans.set(a.source||a.boss,k+'Plan');
    if(a.extraSource)sourcePlans.set(a.extraSource,k+'Plan')
  }
  const commonPlans=accessoryIds.filter(k=>!accessories[k].boss).map(k=>k+'Plan');
  function accessoryDrop(source,random=Math.random,stage=1,progress){
    const {kind,sourceName=source.name}=source;
    const boss=kind==='quixote'||kind==='seven'||kind==='frostEye'||kind==='warden'||kind==='goldLord';
    const local=sourcePlans.get(boss?kind:sourceName);
    if(local)return eligible(local,stage,source,progress)&&random()<(boss ? .25 : .18)?{[local]:1}:{};
    if(['container','locker','firstaid'].includes(kind)||!(random()<(kind==='guard' ? .015 : .0035)))return {};
    const plan=stagePick(commonPlans.filter(k=>eligible(k,stage,source,progress)),stage,random);
    return plan?{[plan]:1}:{}
  }
  function magicDrop(source,random=Math.random,stage=1){
    if(source==='ore')return random()<.30?newLoot({magicCrystal:1},stage):{};
    if(source==='container'||source==='locker'){
      if(random()<(source==='locker' ? .06 : .03)){
        const k=stagePick(scrolls.filter(k=>eligible(k,stage,{kind:source})),stage,random);
        if(k)return {[k]:1}
      }
    }else if(['crawler','drone','guard'].includes(source)&&random()<(source==='guard' ? .4 : .18))return newLoot({castingCore:1},stage);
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
    (s.bag[k]||0)-(isAccessory(k)&&wearing(s.pack,k)?1:0);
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
      ...initialVisibility,cabinVersion:2,displayVersion:1,raids:0,returned:0,crops:0,harvests:0,log:[],cleared:[]};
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
      if(!hit||!buildGroups.家具.includes(kind)&&!buildGroups.厨房家具.includes(kind)&&!isCasino(kind)&&kind!=='grassNest')return hit;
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
    if(map?.trial||map?.id==='nursery'||map?.id==='millvale')return climates.clear;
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
    if(high){
      // A shared calendar fixes the flash and the delay to thunder
      // across clients, without consuming combat randomness or saving timers.
      const index=Math.floor(sky.tideAge/15),key=seed+slot;
      const elapsed=sky.tideAge-index*15-4-7*hash(index,81,key);
      if(elapsed>=0&&elapsed<1.6&&sky.tideLeft+elapsed>2){
        sky.lightning={index,age:elapsed,delay:.35+.7*hash(index,82,key)}
      }
    }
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
      return {...o,sourceName:o.name,eventLoot:event.loot,event:event.hot?'alarm':'aid',
        name:(event.hot?'警戒物资 · ':'增援物资 · ')+o.name}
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
  function raid(map,rollLoot=true,includeKey=true,progress){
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
      if(map.id==='millvale'&&kind==='grass')t.kind='planks';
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
    const exit={x:map.exit[0],z:map.exit[1],y:0,kind:lab||map.id==='nursery'||map.id==='millvale'?'lift':'exit',name:map.id==='millvale'?'返回西岭磨坊':map.id==='nursery'?'穿过木门返回鹿鸣岭':lab?'乘升降机返回地面':map.exitName||(map.id==='tideport'?'北部防波堤':'撤离点')};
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
      car.storage={kind:'vehicle',model,name:holds[model],lootProfile:v.lootProfile,loot:{...v.loot},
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
        if(!rollLoot){
          o.loot={...o.loot};
          limitMedicineLoot(o.loot)
        }else if(o.kind==='npc'||o.kind==='recorder')o.loot=newLoot(o.loot,map.stage);
        else o.loot=containerLoot(o,map.stage,Math.random,progress)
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
      }else if(o.summoner||fixture||['rock','ore','pine','apple','bush','tank','radar','fan','door','prop'].includes(o.kind))blocked[index(o.x,o.z)]=o;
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
    const groveCells=map.id==='nursery'?new Set():null;
    function solid(x,z){
      const i=index(Math.round(x),Math.round(z)),o=blocked[i];
      return !cells[i]||!!walls[i]||!!groveCells&&(groveCells.has(i)||map.clearing[Math.round(z)][Math.round(x)]==='#')||!!o&&!o.open&&!o.gone||!!flightAt(cells[i].house,x,z,0)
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
    // Walking uses the open ends. Above a house's upper rail, switch support
    // at the edge of the opening and let the jump continue at the same height.
    function footing(p,x,z,airborneY=0){
      const h=houseAt(x,z),r=.18;
      let feet=p.y||0,skipRail=false;
      if(!runs.has(h)&&!runs.has(houseAt(p.x,p.z))){
        if(!connected(p.x,p.z,x,z))return null;
        for(const i of [-r,r])for(const j of [-r,r])if(solid(x+i,z+j))return null;
        return heightAt(x,z)
      }
      if(runs.has(h)){
        const v=z-h.z+h.d;
        const house=h.floors===2&&!h.decks;
        if(house&&airborneY>=top+flight.railHeight){
          if(v<.5+r)return null;
          const stair=flightAt(h,x,z,top);
          if(stair)return (x-stair.x+half)*top/(2*half);
          feet=top;
          skipRail=true
        }
        // A jump may finish within a radius of the rail. Allow the actor to
        // move back onto their own side even when they no longer clear it.
        if(house&&feet===top&&v>=front&&z>=p.z)skipRail=true;
        const run=!skipRail&&flightAt(h,x,z-r,feet);
        if(run){
          const retreat=house&&feet%top!==0&&v<front&&z<=p.z;
          if(v<.5+r||v>front-r&&!retreat)return null;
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
        if(edge&&(skipRail||Math.abs(x-edge.x)>=half))continue;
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
    return {groveCells,papers:map.papers||[],missing,theme,tiles,tile,objects,solid,upperSolid,deckSolid,footing,home:false,map,near,exit,hatch,flags,fixtures,walls,levels,heightAt,connected,peak,roomAt,sheltered,nearbyStation,houses,houseAt,openHouse,placeRescue,rescueSpot,minePower,rails,bridgeLights,vehicles,beaconRadio:objects.find(o=>o.grant==='beacon'),
      floor:(x,z)=>solid(x,z)?null:heightAt(x,z),visible:(x,z)=>tile(x,z)?.y??null}
  }
  // Saved positions stay on the first tile. Only the visual centre of an
  // even-sized piece falls between tiles. Packed pieces and terrain blocks
  // each use one tile regardless of their size in the backpack.
  function displayArea(o,x=o.x??0,z=o.z??0){
    const spec=Inventory.spec[o.k];
    const {w,h}=!o.packed&&spec?.group==='art'?spec:{w:1,h:1};
    return {x:x+(w-1)/2,z:z+(h-1)/2,w,h}
  }
  function displayDistance(o,p,pad=0){
    const {x,z,w,h}=displayArea(o);
    return Math.hypot(Math.max(0,Math.abs(p.x-x)-(w-1)/2-pad),Math.max(0,Math.abs(p.z-z)-(h-1)/2-pad))
  }
  function overlaps(x,z,kind,o,turn,otherTurn=o.turn){
    const [w,d]=dimensions(kind,turn)||[.95,.95],[a,b]=dimensions(o.kind,otherTurn)||[.8,.8];
    if(o.kind==='display'){
      const area=displayArea(o);
      return Math.abs(area.x-x)<(w+area.w)/2-.01&&Math.abs(area.z-z)<(d+area.h)/2-.01
    }
    return Math.abs(o.x-x)<(w+a)/2-.01&&Math.abs(o.z-z)<(d+b)/2-.01
  }
  const protectedCell=(x,z)=>x===0&&(z===1||z>=5&&z<=9);
  // Placement, relocation and upgrading an island must agree about every
  // supporting tile. The moving piece may overlap its previous footprint.
  function displayError(s,w,display,x,z,y,actors=[]){
    const {w:width,h:depth}=displayArea(display,x,z);
    for(let i=x;i<x+width;i++)for(let j=z;j<z+depth;j++){
      if(outside(i,j,s.level)||protectedCell(i,j)||s.plots[key(i,j)])return '请避开岛心、码头、农田和地图边界';
      if(display.k!=='block'&&(y==null||y<0||w.get(i,j)?.at(-1)!==y||w.shape(i,j,y)))return '需要同一高度的平整陆地';
      const blocked=o=>o&&o!==display&&w.intersects(i,j,'display',o);
      if(s.objects.some(blocked)||s.displays.some(blocked)||s.drops.some(blocked)||actors.some(blocked))return '这里已被占用'
    }
    return ''
  }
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
    if(!Object.hasOwn(recipes,kind))return buildLock(s,kind);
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
    displayArea,displayDistance,displayError,dimensions,offset,isCabin,cabinRoom,breakReach,cabinTiles,deskDistance,entranceError,expandIsland,landArea,gearVisibility,routeLock,routeItems,storyRoutes,charted,storyOpen,isDiagram,crateGear,payment,substitute,carriedMaterial,assemblyInputs,accessories,accessoryPlans,weaponPlans,stageGear,accessoryDrop,affixes,stoneSkinDefense,isAccessory,wearing,hasAccessory,bonus,maxEnergy,maxMana,wardCap,addWard,tickWard,absorbWard,
    isWorksite,worksites,siteWorker,siteState,siteFull,settleSite,worksiteRecipes,siteCapacity,siteInterval,siteBonusChance,
    expeditionInterval,expeditionCapacity,expeditionReward,postEligible,postDraws,
    purifierCapacity,purifierInterval,saltCapacity,saltInterval,purifierState,drainPurifier,purifierSupply,planPurifierDraw,
    stoveTop,breadBonus,hasBread,breadMeal,activeFood,setFood,foodBonus,validDish,directProduction,
    maxGymLevel,gymLevel,gymTraining,validGymLevels,migrateSkills,
    newLoot,lootRules,lootProfile,rollLootItem,containerLoot,matchesLoot,stageWeights,ammoOrder,ammoFor,roundBonus,
    salve,limitMedicineLoot,saleValue,weaponDesigns,isKnife,throwable,canCoat,uncoated,recoverable,breakChance,poison,poisonText,arrows,arrowOrder,stockMultiplier,originalRecipes,saplings,isSapling,fieldGoods,foodGoods,marketOffers,marketSlots,planChance,exclusiveWeapon,canForge,maxForgeLevel,forgeLevel,upgradeCost,forgedGear,
    jobs,jobCount,residentEffects,activeEffects,hasTrader,trader,markets,isMarket,isCasino,gearBase,armsShelf,acceptsSale,marketStage,marketRules,craftBonusPerWorker,craftBonus,craftTime,batchTime,orderTime,craftHeads,craftOutput,queueSize,maxBatches,batchCost,partSources,ordersAt,newTrade,tradeDay,tradeLoot,quote,shelf,cents,
    productionTrees,trees,skills,knows,validSkills,health,oldSkills,weapons,weaponTags,attacks,swordDamage,scaledDamage,weaponEffect,isCombatTool,armory,hidden,diagrams,diagramTargets,diagramKnown,forgeLoot,smithDrop,monsterDrop,cropTime,crops,seedFor,seedChoices,rescueChance,herbalist,hasHerbalist,cartridges,supplies,inStock,parents,visibleSkill,missingSkill,potions,spells,casters,spellSlot,itemSpell,spellFor,canCast,scrolls,magicLoot,magicDrop,plans,planSkill,planNeeds,recipeStation,recipeLock,mana,expeditionLoot,sell,shop,tradeArt,collectibles,placeables,valuables};
})();
