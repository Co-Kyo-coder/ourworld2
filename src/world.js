window.World = (()=>{
  'use strict';
  const {hash}=Iso, key=(x,z)=>x+','+z, dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // Shared dimensions for the stair mesh and its walkable incline. Both
  // landings are in the same building, with a rise of a quarter tile per tread.
  const flight={half:1.8,top:3,count:12,front:2};
  const size={cabin:[3.7,2.9],tower:[1.8,1.8],workshop:[2.6,1.8],factory:[3.4,2.6],greenhouse:[3.2,2.5],sofa:[1.9,.96],chair:[.76,.78],bench:[1.6,.7],fence:[1,.45],lamp:[.45,.45],sign:[.6,.5],pine:[.78,.78],apple:[.85,.85],rock:[.86,.86],ore:[.9,.9],bush:[.6,.6],dock:[2,4],boat:[3.1,1.5]};
  Object.assign(size,{warehouse:[1,1],gym:[2.4,1.6],alchemy:[1.8,.94],smithy:[2.4,1.8],enchant:[1.4,1.4],market:[2.2,1.4],armsMarket:[2.2,1.4],supplyMarket:[2.2,1.4],woodDoor:[1,1],fenceGate:[1,1]});
  size.blastFurnace=[2,2];
  const isHomeDoor=kind=>kind==='woodDoor'||kind==='fenceGate';
  const db={
    woodDoor:'木门',fenceGate:'栅栏门',
    warehouse:'仓库',gym:'健身房',alchemy:'炼药桌',smithy:'铁匠铺',enchant:'附魔台',market:'贸易站',armsMarket:'武器贸易站',supplyMarket:'远行物资站',
    book:'书',magicBook:'魔法书',castingUnit:'施术单元',castingCore:'施术核心',magicCrystal:'具魔结晶',
    slime:'史莱姆召唤',haste:'神行术',
    staff:'简易法杖',unarmed:'空手',ironOre:'铁矿',ingot:'铁锭',charcoal:'木炭',steel:'精钢',
    snakeSeed:'蛇舌草种子',snakeGrass:'蛇舌草',poisonPotion:'剧毒药水',poisonStoneArrow:'淬毒石箭',poisonIronArrow:'淬毒铁箭',
    stoneArrow:'石箭',ironArrow:'铁箭',wireSeed:'钢丝棉种子',softWire:'细软钢丝',fiber:'硬化纤维',
    furnace:'冶铁升级',blastFurnace:'高炉',blastPlan:'钢铁是怎样炼成的',collector:'简易采集装置',
    elixir:'生命药水',vigor:'活力药水',stoneSkin:'石肤药水',
    manaPotion:'魔力药水',pulse:'星辉弹',fireball:'火球术',frost:'冰霜箭',lightning:'闪电术',
    wisp:'召唤灵火',sentinel:'召唤雷塔',mend:'群体治愈',barrier:'守护结界',
    bearing:'精密轴承',optic:'瞄准棱镜',sealRing:'耐寒胶圈',hawser:'绞盘钢索',
    wolfBell:'雪原铜铃',barometer:'极光气压计',conch:'玫瑰海螺',portLamp:'七号码头提灯',
    pelt:'兽皮',fang:'兽牙',plume:'翎羽',carapace:'蟹甲',scrap:'废零件',lacquer:'漆皮',wire:'旧线圈',vase:'描金瓷瓶',whale:'翡翠鲸雕',watch:'鎏金怀表',
    wood:'木材',stone:'石材',iron:'铁片',block:'草土块',seed:'萝卜种子',spore:'心心草种子',turnip:'白萝卜',herb:'心心草',
    sulfurSeed:'硝磺草种子',sulfur:'硝磺',powder:'火药',ammo:'简易弹丸',shell:'简易霰弹子弹',
    med:'药膏',core:'精密核心',brassKey:'黄铜钥匙',pass:'港区通行证',blueprint:'易燃易爆物质妥善存储方案书',lens:'聚光镜片',weatherLog:'风暴档案',portLog:'封存航线图',quarantineLog:'隔离记录',
    canvasPack:'帆布行囊',trailPack:'轻行背包',surveyPack:'科考背包',
    helmet:'勘探头盔',armor:'防护甲',sword:'短剑',pick:'采掘镐',carry:'搬运',hoe:'锄头',hammer:'建造锤',water:'洒水壶',
    cabin:'木屋',workshop:'工坊',tower:'灯塔',factory:'枪械厂',greenhouse:'温室',lamp:'路灯',fence:'木栅栏',sofa:'沙发',chair:'椅子',bench:'长椅',sign:'路牌',boat:'帆船',dock:'码头',
    pineSeed:'松树种子',appleSeed:'苹果树种子',bushSeed:'灌木种子',apple:'苹果树',rock:'石块',ore:'矿石',pine:'松树',bush:'灌木',
    axe:'采集',map:'航海图',bag:'背包',shirt:'衣橱',people:'岛民'
  };
  const materialCost=base=>Object.fromEntries(Object.entries(base).map(([k,n])=>[k,n*3]));
  const originalRecipes={
    warehouse:{wood:4,stone:2},
    cabin:{wood:10,stone:6},workshop:{wood:6,stone:4},factory:{wood:8,iron:5,core:1},greenhouse:{wood:7,stone:4},
    gym:{wood:5,stone:3,iron:1},alchemy:{wood:4,stone:2},smithy:{wood:4,stone:6,iron:2},
    blastFurnace:{stone:8,iron:3},enchant:{stone:5,iron:2,core:1},market:{wood:5,stone:2,iron:1},armsMarket:{wood:6,stone:2,iron:4},supplyMarket:{wood:5,stone:3,iron:2},
    woodDoor:{wood:3},fence:{wood:1},fenceGate:{wood:2},lamp:{wood:1,iron:1},sofa:{wood:4},chair:{wood:1},bench:{wood:2},sign:{wood:1},tower:{stone:12,wood:6,core:1}
  };
  const recipes=Object.fromEntries(Object.entries(originalRecipes).map(([k,v])=>[k,materialCost(v)]));
  const buildGroups={
    家具:['sofa','chair','bench','lamp','sign'],
    生产:['smithy','blastFurnace','factory','alchemy','enchant'],
    设施:['warehouse','market','armsMarket','supplyMarket','greenhouse','gym','tower'],
    建筑:['cabin','workshop','woodDoor','fence','fenceGate']
  };
  // Each row branches from an island level. Expanding makes the row available
  // for research, but never pays for a building or teaches its recipes.
  const islandLevels=[
    {cost:{},nodes:{
      warehouse:[{wood:1},'存放 120 格物品。相邻仓库相连，可自动补足建造和制作材料。'],
      smithy:[{wood:1,stone:1},'研究冶铁、近战武器和弓弩，制作铁片与木炭。'],
      alchemy:[{herb:1},'研究并调配恢复药水、石肤药水和剧毒药水。'],
      fence:[{wood:1},'围出庭院或房间，留一格空位可以装门。'],
      chair:[{wood:1},'放在屋内或户外，靠近按 F 可以休息。']
    }},
    {cost:{wood:6,stone:4},nodes:{
      market:[{wood:2,stone:1},'每座站需单独指派一名居民值守，可出售战利品、购买补给。'],
      armsMarket:[{wood:3,iron:2},'每天随机出售当前阶段的武器、护具和背包。需要单独指派一名店员。'],
      supplyMarket:[{wood:3,iron:1},'指派一名居民担任远行物资商人，出售特殊弹药、药品与野外装备。'],
      factory:[{blueprint:1},'研究和制作火药、弹药与枪械。','这本方案书收在雪松哨站军械库的保险柜里。'],
      blastFurnace:[{blastPlan:1},'用 2 铁矿和 1 木炭炼成 1 精钢，可用于研究和制作简易采集装置。','搜查普通容器、补给柜和重装守卫残骸有机会找到这本书。'],
      woodDoor:[{wood:2},'装在围墙的空位，关门可以遮光。'],
      fenceGate:[{wood:1},'可以透光的门，靠近按 F 开关。']
    }},
    {cost:{wood:9,stone:6,core:1},nodes:{
      greenhouse:[{lens:1},'使全岛浇过水的作物生长速度提高 70%。','在旧港维修船坞寻找镜片。护士站或货运办公室有通行证。'],
      gym:[{stone:2},'锻炼身体，提升生命上限、短剑伤害和体力恢复速度。'],
      lamp:[{iron:1},'夜间照亮道路和周围的设施。'],
      sign:[{wood:1},'标记道路，靠近按 F 查看航行手册。'],
      bench:[{wood:2},'在路边或庭院设置休息处。']
    }},
    {cost:{wood:12,stone:8,core:2},nodes:{
      enchant:[{stone:3,iron:1},'研究魔法书、法杖与法术。'],
      tower:[{stone:3,wood:2},'照亮海岸，靠近按 F 查看岛屿等级。'],
      workshop:[{wood:2,stone:1},'研究和制作稀奇古怪的小玩意。'],
      sofa:[{wood:2},'布置客厅，靠近按 F 可以休息。']
    }}
  ];
  const cabinNodes={};
  for(const [level,row] of islandLevels.entries()){
    for(const [k,[cost,effect,hint]] of Object.entries(row.nodes)){
      cabinNodes[k]={name:db[k],icon:'house',requires:null,level,cost,effect,hint}
    }
  }
  cabinNodes.armsMarket.requires=cabinNodes.supplyMarket.requires='market';
  const buildingPlans={lens:'greenhouse'};
  const buildLock=(s,k)=>k==='cabin'||knows(s,k)?'':'请在木屋科技树解锁'+db[k];
  // spore/herb are the basic herb in saves, recipes and map templates.
  // Even a crop grown entirely under the greenhouse bonus takes 30 minutes.
  const greenhouseRate=1.7,cropTime=30*60*greenhouseRate;
  const saplings={pineSeed:'pine',appleSeed:'apple',bushSeed:'bush'};
  const isSapling=k=>Object.values(saplings).includes(k);
  const crops={seed:'turnip',snakeSeed:'snakeGrass',spore:'herb',wireSeed:'softWire',sulfurSeed:'sulfur',...saplings};
  const seedChoices=s=>Object.keys(crops).filter(k=>k==='seed'||k==='spore'||available(s,k)>0);
  const rescueChance=.15;
  const restraints={suspended:'放下并解绳',caged:'开笼并解绳',seated:'解开绳索'};
  const poses=Object.keys(restraints);
  const herbalist=1; // 芽芽, a built-in resident. Player outfits don't count.
  const hasHerbalist=s=>s.friends.some(f=>f.id===herbalist);
  const cartridges=['ammo','shell'];
  const seedFor=Object.fromEntries(Object.entries(crops).map(([k,v])=>[v,k]));
  const isKnife=k=>k==='knife'||k==='poisonKnife';
  const poison={damage:5,seconds:5};
  const poisonText='每秒损失 '+poison.damage+' 点生命，持续 '+poison.seconds+' 秒。重复中毒刷新时间，不叠加。';
  // Order also controls the next arrow shown in the HUD.
  const arrows={blastArrow:10,poisonIronArrow:10,poisonStoneArrow:4,ironArrow:10,stoneArrow:4};
  const arrowOrder=Object.keys(arrows);
  const count={knife:6,poisonKnife:6,poisonStoneArrow:12,poisonIronArrow:12,stoneArrow:12,ironArrow:12,ammo:24,shell:8};
  const hidden=['wildCrossbow','fanbow','rapier','greatsword','shell','rifle','longbow',
    'dagger','spear','glaive','trident','halberd','maul','mace','greataxe','anchor'];
  const diagrams=hidden.map(k=>k+'Plan');
  const scrollSpells=['frost','lightning','wisp','sentinel','mend','barrier','slime','haste'];
  const hiddenSpells=Object.fromEntries(scrollSpells.map(k=>[k,k+'Scroll']));
  for(const k of scrollSpells)db[hiddenSpells[k]]=db[k]+'卷轴';
  const scrolls=Object.values(hiddenSpells);
  const diagramFor={...Object.fromEntries(hidden.map(k=>[k,k+'Plan'])),...hiddenSpells};
  const diagramTargets=Object.fromEntries(Object.entries(diagramFor).map(([k,id])=>[id,k]));
  const diagramKnown=(s,id)=>knows(s,diagramTargets[id]);
  const forgeLoot=['ironOre','stoneArrow','wireSeed','blastPlan',...hidden];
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
  armory.poisonKnife={...armory.knife,requires:'knife',study:{poisonPotion:1},make:{...armory.knife.make,poisonPotion:1}};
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
  for(const k of hidden)db[k+'Plan']=db[k]+'图纸';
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
  const attacks=Object.fromEntries([...weapons,'unarmed'].map(k=>[k,AttackAnimations.resolve(k,weaponTags[k])]));
  const isCombatTool=k=>k==='unarmed'||weapons.includes(k);
  const mana={max:100,regen:4,potion:60};
  const potions=['elixir','poisonPotion','vigor','stoneSkin','manaPotion'];
  const fieldGoods={
    traumaKit:{name:'军用急救包',price:25,rank:2,g:350,description:'远征时立即恢复 100 点生命。'},
    stimulant:{name:'兴奋剂',price:30,rank:2,g:100,description:'30 秒内移速提高 25%，体力恢复速度提高 50%。'},
    adrenaline:{name:'肾上腺素',price:45,rank:3,g:100,description:'20 秒内免疫减速，攻击速度提高 30%。'},
    armorRound:{name:'穿甲弹',price:40,n:20,rank:2,g:24,auto:true,description:'左轮、卡宾枪和步枪优先装填。对重甲机械和首领额外造成 60% 伤害。'},
    blastArrow:{name:'高爆箭',price:35,n:10,rank:2,g:45,auto:true,description:'弓弩优先装填。命中后对周围 1.8 格内的其他敌人造成 26 点伤害。'},
    repairKit:{name:'便携维修箱',price:50,rank:2,g:600,description:'远征中恢复手持武器 50% 的最大耐久。'},
    flare:{name:'信号弹',price:80,rank:3,g:150,description:'在室外召唤空投，8 秒后送达。附近敌人会被引来。'},
    beacon:{name:'应急撤离信标',price:150,rank:3,g:450,description:'室外原地建立 45 秒撤离区。全队到齐后按 F，守住 2.5 秒撤离。'},
    balloon:{name:'物资回收气球',price:120,rank:3,g:300,description:'在室外选中背包里的战利品，点击「气球回收」。最多送回 3 件，阵亡也可取回。'}
  };
  for(const [k,v] of Object.entries(fieldGoods))db[k]=v.name;
  const supplies=['med','knife','poisonKnife','poisonStoneArrow','poisonIronArrow',...cartridges,'stoneArrow','ironArrow',...potions,...Object.keys(fieldGoods)];
  const spells=['pulse','fireball',...scrollSpells];
  const spellSlot=tool=>tool==='magicBook'?'bookSpell':'spell';
  const spellFor=(s,tool=s.weapon)=>s[spellSlot(tool)];
  const canCast=(s,k)=>spells.includes(k)&&knows(s,'magicBook')&&(k==='pulse'||knows(s,k)&&discoveredSkill(s,k));
  const magicLoot=['castingCore','magicCrystal',...scrolls];
  const plans={
    elixir:{turnip:2,herb:1},poisonPotion:{snakeGrass:2},vigor:{turnip:1,spore:2},stoneSkin:{herb:2,stone:3},manaPotion:{herb:2,spore:1},
    book:{wood:2,herb:1},magicBook:{book:1,herb:2},castingUnit:{castingCore:1,iron:1},staff:{wood:4,herb:2},
    powder:{sulfur:1},ammo:{powder:1,iron:1},shell:{powder:1,iron:2},
    charcoal:{wood:1},iron:{ironOre:1},steel:{ironOre:2,charcoal:1},collector:{steel:2,wood:2,iron:1},
    stoneArrow:{wood:1,stone:1},poisonStoneArrow:{stoneArrow:12,poisonPotion:1},
    ironArrow:{wood:1,iron:1},poisonIronArrow:{ironArrow:12,poisonPotion:1},fiber:{softWire:2},sword:{iron:2,wood:2}
  };
  // Scroll spells are entries in the spellbook, never material research.
  const scrollSpell=(k,branch,effect)=>({name:db[k],icon:k,branch,effect,scroll:hiddenSpells[k],requires:null,cost:{}});
  const productionTrees=['smithy','factory','alchemy','enchant','workshop'];
  const trees={
    cabin:{name:'岛屿',icon:'house',nodes:cabinNodes},
    workshop:{name:'工坊',icon:'gear',nodes:{}},
    gym:{name:'练体',icon:'gym',nodes:{
      vitality:{name:'强身',icon:'heart',effect:'生命上限 +20',cost:{turnip:1,stone:2}},
      strength:{name:'臂力',icon:'sword',effect:'短剑基础伤害 +5',cost:{iron:3,wood:4}},
      stamina:{name:'吐纳',icon:'bolt',effect:'每秒多恢复 8 点体力',cost:{turnip:2,herb:1}}
    }},
    alchemy:{name:'炼药',icon:'flask',nodes:{
      elixir:{name:'炼药 1 级 · 生命药水配方',icon:'elixir',effect:'立即恢复 80 点生命',cost:{turnip:1,herb:1}},
      poisonPotion:{name:'剧毒药水配方',icon:'poisonPotion',effect:'可用于淬毒。饮用后'+poisonText,cost:{snakeGrass:1}},
      vigor:{name:'活力药水配方',icon:'vigor',effect:'立即恢复全部体力',cost:{turnip:2,spore:2}},
      stoneSkin:{name:'石肤药水配方',icon:'stoneSkin',effect:'远征中获得 25 秒的 30% 减伤',cost:{herb:2,iron:2}}
    }},
    smithy:{name:'锻造',icon:'furnace',nodes:{
      furnace:{name:db.furnace,icon:'furnace',effect:'点燃铁匠铺的炉火，解锁木炭和铁片配方。',cost:{stone:4,iron:1}},
      stoneArrow:{name:db.stoneArrow,icon:'stoneArrow',requires:null,effect:'解锁基础弓弩。石箭每支伤害 +4。',cost:{stone:1,wood:1}},
      poisonStoneArrow:{name:db.poisonStoneArrow,icon:'poisonStoneArrow',requires:'stoneArrow',effect:'伤害 +4，命中后目标'+poisonText,cost:{poisonPotion:1}},
      sword:{name:db.sword,icon:'sword',requires:'furnace',branch:'刀剑',effect:'解锁短剑配方。可重复制作，每次获得一把短剑。',cost:{iron:1,wood:1}},
      collector:{name:db.collector,icon:'collector',requires:null,effect:'远征时靠近树木、石块或矿石按 F 开始采集。每次完成消耗 1 点耐久，移动或攻击可中断。',cost:{steel:1}},
      ironArrow:{name:db.ironArrow,icon:'ironArrow',requires:['stoneArrow','furnace'],effect:'铁箭每支伤害 +10，优先于石箭使用。',cost:{iron:1,wood:1}},
      poisonIronArrow:{name:db.poisonIronArrow,icon:'poisonIronArrow',requires:'ironArrow',effect:'伤害 +10，命中后目标'+poisonText,cost:{poisonPotion:1}},
      fiber:{name:db.fiber,icon:'fiber',requires:null,anyOf:['bow','crossbow'],discovery:'softWire',hint:'带回钢丝棉种子，用播种工具切换种子，浇水后收获细软钢丝',effect:'将细软钢丝编成坚韧的弓弦材料。',cost:{softWire:1}}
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
      a.action+' · '+hits+(k==='poisonKnife'?' · 命中后目标'+poisonText:'')+(charge?' · 按住蓄力 '+charge.seconds+' 秒，松开发射':'');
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
    pelt:'雪松哨站 · 雪狼、野猪等',fang:'雪松哨站 · 雪狼、野猪、巨熊',
    plume:'雪松哨站 · 雪鸮或青苔旧港 · 海鸥',carapace:'青苔旧港 · 寄居蟹、岩壳巨蟹',
    bearing:'两岛 · 维修蜘蛛，旧港 · 机械叉车',optic:'两岛 · 安保机器人，雪原 · 狙击无人机，旧港 · 巡检探照机',
    sealRing:'雪松哨站 · 机械犬、侦察雪橇、除雪者',hawser:'青苔旧港 · 捕捞机械、重型搬运机'
  };
  const originalPlans={...plans},bulkPlans={...plans};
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
  const knows=(s,k)=>!!s?.learned?.includes(k);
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
    Object.hasOwn(skills,k)&&(hasDiagram(ids,k)||parents(k).every(id=>a.includes(id))&&(!skills[k].anyOf||skills[k].anyOf.some(id=>a.includes(id)))));
  const health=s=>100+(knows(s,'vitality')?20:0);
  const stations={manaPotion:'elixir',charcoal:'furnace',iron:'furnace',steel:'blastFurnace'};
  const planSkill=k=>stations[k]||k;
  const planNeeds=k=>k==='manaPotion'?['elixir','magicBook']:[planSkill(k)];
  const recipeStation=k=>k==='steel'?'blastFurnace':skills[planSkill(k)].building;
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
  const canForge=k=>weapons.includes(k)&&!exclusiveWeapon(k)&&Object.hasOwn(plans,k);
  function upgradeCost(s,k){
    const n=forgeLevel(s,k);
    return canForge(k)&&knows(s,k)&&n<maxForgeLevel?20+5*n+n*n:null
  }
  const oldSkills={potency:'elixir',brewing:'vigor',tonic:'stoneSkin',masonry:'saber',loading:'maul',precision:'crossbow',ward:'fireball',blink:'frost',flame:'lightning'};
  const commonArt=['vase','whale','watch'];
  const collectibles=[...commonArt,'wolfBell','barometer','conch','portLamp'];
  const placeables=[...collectibles,'block'];
  const sell={pelt:6,fang:10,plume:5,carapace:7,scrap:4,lacquer:3,wire:6,magicCrystal:6,vase:85,whale:125,watch:180};
  const specialties={bearing:9,optic:14,sealRing:8,hawser:10,wolfBell:160,barometer:235,conch:145,portLamp:235};
  const tradeLoot=[...Object.keys(sell),...Object.keys(specialties)];
  const expeditionLoot=new Set([...Object.keys(saplings),...Object.keys(fieldGoods),'ironOre','wood','iron','stone','core','pass','brassKey','blueprint','lens','spore','herb','turnip','med','seed','ammo','weatherLog','portLog','quarantineLog',
    ...forgeLoot,...diagrams,...weapons,...magicLoot,...tradeLoot]);
  // Base bids are per item. Retail offers below are priced per bundle.
  Object.assign(sell,{
    wood:1,stone:1,ironOre:2,iron:3.5,ingot:4,charcoal:1.2,steel:7,block:.8,seed:.75,spore:1.25,herb:2,turnip:2,
    wireSeed:5,softWire:3,fiber:7,sulfurSeed:2,sulfur:2,powder:3,med:4,ammo:.55,shell:1,ironArrow:.6,stoneArrow:.3,
    core:45,brassKey:24,pass:32,blueprint:60,blastPlan:52,lens:48,weatherLog:150,portLog:120,quarantineLog:150,castingCore:18,castingUnit:26,book:6,
    magicBook:25,staff:35,elixir:8,vigor:9,stoneSkin:12,manaPotion:10,collector:24,
    helmet:22,armor:40,canvasPack:9,trailPack:18,surveyPack:28,sword:12
  });
  for(const k of [...diagrams,...scrolls])sell[k]=scrolls.includes(k)?44:52;
  sell.poisonPotion=6;
  for(const [k,a] of Object.entries(armory)){
    if(exclusiveWeapon(k)){sell[k]=a.value??sell.sword;continue}
    // Preserve ordinary prices independently from the new crafting requirements.
    const cost=Object.entries(originalPlans[k]).reduce((total,[id,n])=>total+sell[id]*n,0);
    sell[k]=Math.round(cost*120/(count[k]||1))/100
  }
  const shop={
    canvasPack:{n:1,price:15},trailPack:{n:1,price:30},surveyPack:{n:1,price:45},
    wood:{n:4,price:6},stone:{n:4,price:6},iron:{n:2,price:10},med:{n:2,price:12},
    pineSeed:{n:3,price:6},appleSeed:{n:3,price:6},bushSeed:{n:3,price:5},
    snakeSeed:{n:4,price:5},seed:{n:4,price:5},spore:{n:3,price:6},sulfurSeed:{n:3,price:9},ammo:{n:12,price:18},core:{n:1,price:75}
  };
  Object.assign(sell,{pineSeed:1,appleSeed:1,bushSeed:1});
  for(const [k,v] of Object.entries(fieldGoods))sell[k]=v.price*.4/(v.n||1);
  const cents=value=>Math.round(value*100);
  // Append so existing daily prices retain their item index.
  Object.assign(sell,specialties,{snakeSeed:1,snakeGrass:2,poisonStoneArrow:.7,poisonIronArrow:1});
  const newProducts=['poisonKnife','poisonPotion','snakeSeed','snakeGrass','poisonStoneArrow','poisonIronArrow'];
  const productIds=[...Object.keys(sell).filter(k=>!newProducts.includes(k)),...newProducts];
  const shelfPool=['wood','iron','surveyPack','med','seed','ammo','stone','core','spore','canvasPack','trailPack',...Object.keys(saplings)];
  const stockMultiplier=10;
  function stationStock(trade,o,k){
    return {limit:stockMultiplier,left:Math.max(0,stockMultiplier-(trade.armSales?.[o.stall]?.[k]||0))}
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
    const change=Math.floor(hash(s.day,productIds.indexOf(k),463)*41)-20-pressure;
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
    const size=4+s.day%3;
    const ids=Array.from({length:size},(_,i)=>shelfPool[((s.day-1)*5+i)%shelfPool.length]);
    if(ids.includes('seed'))ids.splice(ids.indexOf('seed')+1,0,'snakeSeed');
    // Roll once per island, effect and day. Moving the clerk cannot reroll or refill stock.
    for(const effect of activeEffects(s,trader(s,station),station)){
      if(effect.type==='stock'&&hash(s.day,s.marketSeed,effect.salt)<effect.chance&&!ids.includes(effect.item))
        ids.unshift(effect.item)
    }
    return ids.map(k=>{
      const limit=stockMultiplier*(shop[k].price>=30?1:2+Math.floor(hash(s.day,productIds.indexOf(k),732)*4));
      return {k,n:shop[k].n,limit,left:Math.max(0,limit-(bought[k]||0)),...quote(s,k)}
    })
  }
  const inStock=(s,k,station)=>shelf(s,station).some(i=>i.k===k&&i.left>0);
  const jobs={farm:'种地',craft:'制作',trade:'贸易'};
  const jobCount=(s,job)=>s.friends.reduce((n,f)=>n+(f.job===job?1:0),0);
  const isMarket=k=>k==='market'||k==='armsMarket'||k==='supplyMarket';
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
  const weaponPrices=[1,1.5,3,7,20];
  function armsShelf(s,o){
    const trade=tradeDay(s);
    if(o?.kind!=='armsMarket'||!markets(s).includes(o))return [];
    // Separate daily streams for assortment and quality. Reopening a shop never rerolls it.
    const seed=o.stall*193+(s.marketSeed||0),random=(i,salt)=>hash(s.day,seed+i,salt);
    const pool=weapons.filter(k=>!exclusiveWeapon(k)&&Inventory.spec[k].stage===currentStage);
    const picks=[];
    for(let i=0;i<4&&pool.length;i++)picks.push(pool.splice(Math.floor(random(i,513)*pool.length),1)[0]);
    for(const bag of [false,true]){
      const gear=Object.keys(equipmentStage).filter(k=>equipmentStage[k]===currentStage&&!!Inventory.spec[k].packType===bag);
      if(gear.length)picks.push(gear[Math.floor(random(+bag,721)*gear.length)])
    }
    return picks.map((k,i)=>{
      const quality=Inventory.spec[k].stage?Inventory.rollQuality(()=>random(i,893)):undefined;
      const n=isKnife(k)?count[k]:1;
      const base=shop[k]?.price??Math.round(Math.ceil(sell[k]*n*1.75)*weaponPrices[quality??0]);
      const bid=quote(s,k),price=Math.round(base*(100+bid.change))/100;
      return {...bid,k,n,quality,base,price,...stationStock(trade,o,k)}
    })
  }
  const planChance=.05;
  function marketOffers(s,o){
    if(!markets(s).includes(o))return [];
    const trade=tradeDay(s);
    const offer=(k,base,n=1)=>({...quote(s,k),change:0,pressure:0,k,n,base,price:base,...stationStock(trade,o,k)});
    const lots=o.kind==='market'?shelf(s,o):o.kind==='armsMarket'?armsShelf(s,o):
      Object.entries(fieldGoods).map(([k,v])=>offer(k,v.price,v.n));
    const seed=s.marketSeed+o.stall*193;
    if(hash(s.day,seed,1171)<planChance){
      const k=diagrams[Math.floor(hash(s.day,seed,1172)*diagrams.length)];
      lots.unshift(offer(k,Inventory.rank(k)===4?500:200))
    }
    return lots
  }
  const craftBonusPerWorker=25;
  const craftBonus=s=>jobCount(s,'craft')*craftBonusPerWorker;
  const queueSize=8,maxBatches=99;
  // Milliseconds per batch, including recipes that make multiple items.
  const batchTime={
    charcoal:1350,iron:2500,steel:7500,collector:9500,stoneArrow:1800,ironArrow:2800,fiber:3500,
    poisonPotion:2800,poisonStoneArrow:1800,poisonIronArrow:1800,poisonKnife:4200,
    elixir:2400,vigor:2100,stoneSkin:4200,manaPotion:3600,
    book:3200,magicBook:9800,castingUnit:6500,staff:11500,
    powder:1600,ammo:2200,shell:3000,gun:9000,carbine:14000,shotgun:12500,rifle:18500,
    bow:5000,crossbow:8000,wildCrossbow:9300,longbow:8600,fanbow:8200,
    sword:4500,knife:3800,saber:10000,dagger:4800,rapier:10500,greatsword:17000,
    spear:5500,glaive:11000,trident:12000,halberd:16000,maul:13500,mace:7000,greataxe:15000,anchor:20000
  };
  const batchDuration=(base,bonus)=>Math.round(base*100/(100+bonus));
  const craftTime=(s,k)=>batchDuration(batchTime[k],craftBonus(s));
  const orderTime=(order,bonus)=>order.n*batchDuration(order.base,bonus);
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
    const pool=rare?commonArt:['scrap','lacquer','wire'];
    return {[pool[Math.floor(random()*pool.length)]]:rare?1:1+Math.floor(random()*3)}
  }
  // One extra roll per container. Lockers and guards have better odds.
  function smithDrop(rich=false,random=Math.random,allowEquipment=true){
    const roll=random()/(rich?1.6:1);
    if(roll<.035)return {blastPlan:1};
    if(roll<.075)return {wireSeed:1};
    if(roll<.087){
      const k=hidden[Math.floor(random()*hidden.length)];
      return !allowEquipment&&weapons.includes(k)?{}:{[k]:1}
    }
    if(roll<.132)return {ironOre:2};
    if(roll<.172)return {stoneArrow:6};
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
    hermit:[['conch',.04,1]],rockcrab:[['conch',.14,1]],warden:[['portLamp',.3,1]]
  };
  // Stage selects the weapon pool. Roll the individual weapon's quality separately.
  function monsterDrop(kind,random=Math.random){
    const loot=kind==='guard'||(kind==='frostEye'||kind==='warden')?smithDrop(true,random,false):{};
    if((kind==='frostEye'||kind==='warden')&&random()<bossDiagramChance){
      loot[diagrams[Math.floor(random()*diagrams.length)]]=1
    }
    if(random()<.002){
      const pool=weapons.filter(k=>!exclusiveWeapon(k)&&Inventory.spec[k].stage===currentStage);
      if(pool.length)loot[pool[Math.floor(random()*pool.length)]]=1
    }
    for(const [id,chance,n] of salvage[kind]||[])if(random()<chance)loot[id]=n;
    return loot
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
  const stored=(s,k)=>warehouses(s).reduce((n,o)=>n+o.grid.items.reduce((v,i)=>v+(i.k===k?i.n:0),0),0);
  // One snapshot for an entire list of recipes. Payments read live stock.
  function materials(s){
    const stock={};
    for(const o of warehouses(s))for(const {k,n} of o.grid.items)stock[k]=(stock[k]||0)+n;
    return stock
  }
  const available=(s,k,stock)=>(s.bag[k]||0)+(stock?stock[k]||0:stored(s,k));
  const afford=(s,cost,stock)=>Object.keys(cost).every(k=>available(s,k,stock)>=cost[k]);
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
    return {version:2,...Characters.initial(),forgeVersion:7,forgeLevels:{},coins:0,trade:newTrade(1),orders:[],learned:[],spell:'pulse',bookSpell:'pulse',day:1,minute:480,level:0,objects,plots,cropTime,edits:{},drops:[],displays:[],bag:{wood:14,stone:10,iron:3,block:12,med:3,seed:6,spore:5,ammo:12},weapon:'unarmed',blueprints:[],friends:[],queue:[2,3],audio:true,shake:100,reduceFlash:false,dynamicLighting:true,raids:0,returned:0,crops:0,harvests:0,log:[],cleared:[]};
  }
  // Integer cells are indexed by the height of their top face. Gaps remain air.
  const bottom=-5;
  function coast(x,z,level){
    if(level&&z>=6&&x>=-1&&x<=5)return coast(x,z,0);
    const a=Math.atan2(z,x),r=Math.hypot(x/(9.85+level*1.85),z/(6.85+level*1.55));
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
  function home(s){
    const cols=Object.create(null), tiles=[],byCell=Object.create(null);
    for(let z=-13;z<=13;z++)for(let x=-17;x<=17;x++){
      const id=key(x,z),margin=coast(x,z,s.level);
      const raised=(z<=-5&&margin>.2&&x<-1)||(z<=-4&&x>5&&margin>.2);
      const base=margin>0?(raised?1:0):null;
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
    const turned=new Set(objects.filter(o=>(o.kind==='fence'||isHomeDoor(o.kind))&&Number.isInteger(o.z)&&alongZ(o.x,o.z,o.y)));
    function occupies(o,x,z,pad){
      const [a,b]=size[o.kind],side=turned.has(o);
      return Math.abs(o.x-x)<(side?b:a)/2+pad&&Math.abs(o.z-z)<(side?a:b)/2+pad
    }
    function obstacle(x,z,pad=.12){
      return objects.find(o=>o.kind!=='dock'&&size[o.kind]&&!(o.open&&isHomeDoor(o.kind))&&occupies(o,x,z,pad))
    }
    return {tiles,get,floor,roof,objects,obstacle,occupies,alongZ,turned,byCell,home:true,theme:'home',
      visible:(x,z,cut)=>get(x,z)?.filter(h=>h<=cut).at(-1)??null};
  }
  // Chunk lists hold references only. Collision, sight and navigation use
  // flat cell indices so no string keys are allocated while moving.
  const gatherTime={pine:1.6,apple:1.6,bush:1.2,rock:2,ore:2.4};
  const gatherable=k=>Object.hasOwn(gatherTime,k);
  // One forecast per three game hours. Both peers derive it from the island clock.
  const climates={
    clear:{name:'晴',light:1,visibility:1},
    rain:{name:'降雨',light:.86,visibility:.85,rain:1},
    snow:{name:'降雪',light:.9,visibility:.8,snow:1},
    fog:{name:'浓雾',light:.93,visibility:.65,fog:1},
    lab:{name:'地下',light:1,visibility:1}
  };
  function forecast(day,slot,theme){
    const roll=hash(day,slot,10);
    return roll<.5?climates.clear:roll>=.8?climates.fog:theme==='snow'?climates.snow:climates.rain
  }
  function weather(s,theme='home'){
    if(theme==='lab')return climates.lab;
    const slot=Math.floor(s.minute/180),next=forecast(s.day,slot,theme);
    // Derive the entire 12-second fade from the shared clock, including at midnight.
    const t=(s.minute%180)/24;
    if(t>=1)return next;
    const prev=slot?forecast(s.day,slot-1,theme):forecast(s.day-1,7,theme);
    if(prev===next)return next;
    const a=t*t*(3-2*t),mix=k=>(prev[k]||0)*(1-a)+(next[k]||0)*a;
    return {name:'转'+next.name.slice(-1),light:mix('light'),visibility:mix('visibility'),
      rain:mix('rain'),snow:mix('snow'),fog:mix('fog')}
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
      return {...o,loot,event:event.hot?'alarm':'aid',name:(event.hot?'警戒物资 · ':'增援物资 · ')+o.name}
    });
    const snow=map.theme==='snow';
    const groups=snow?[['wolf','boar','owl'],['hound','security','drone'],['sled','sniper']]:
      [['sweeper','crawler','hermit'],['security','scanner','fisher'],['gull','drone']];
    const enemies=map.enemies.map(e=>{
      if(e.kind==='alpha'&&rand()>.42)return {...e,kind:'wolf'};
      const bag=groups.find(list=>list.includes(e.kind));
      if(!bag||rand()>.4)return e;
      return {...e,kind:pick(bag)}
    });
    // Reinforcements take an existing sentry position, never a random blocked tile.
    let posts=enemies.filter(e=>!['hare','deer','alpha'].includes(e.kind)&&dist(e,danger)<17&&dist(e,danger)>2);
    if(posts.length){
      const index=enemies.indexOf(pick(posts));
      enemies[index]={...enemies[index],kind:pick(snow?['bear','plow','suppressor']:['riot','carrier','medic']),patrol:true}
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
    const heightAt=(x,z)=>cells[index(Math.round(x),Math.round(z))]?.y??0;
    const exit={x:map.exit[0],z:map.exit[1],y:0,kind:lab?'lift':'exit',name:lab?'乘升降机返回地面':map.id==='tideport'?'北部防波堤':'撤离点'};
    const firstExit=objects.findIndex(o=>o.kind==='exit');
    objects.splice(firstExit<0?objects.length:firstExit,0,exit);
    // Interiors are part of the same terrain, combat space and object list.
    // Only the viewer's roof cutaway changes when crossing the threshold.
    const cellAt=(x,z)=>cells[index(Math.round(x),Math.round(z))];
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
    for(const house of houses){
      const {x,z,w,d,style}=house;
      for(let j=-d;j<=d;j++)for(let i=-w;i<=w;i++){
        const t=cellAt(x+i,z+j);
        if(!t)continue;
        t.house=house;
        if(t.kind==='wall'){t.kind='foundation';t.y=0;continue}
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
      if(rollLoot&&o.loot&&['container','locker','firstaid'].includes(o.kind)){
        o.loot={...o.loot};add(o.loot,valuables());
        if(o.kind!=='firstaid'){
          add(o.loot,smithDrop(o.kind==='locker'));add(o.loot,magicDrop(o.kind))
        }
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
    function deckSolid(x,z,y){
      if(!y)return solid(x,z);
      const t=cellAt(x,z),h=t?.house;
      return !runs.has(h)||y%top!==0||y>top||y<(h.decks?-2*top:top)||Math.abs(x-h.x)>=h.w-.5||Math.abs(z-h.z)>=h.d-.5||
        !!t.blockedFloors?.has(y)||!!flightAt(h,x,z,y)
    }
    const upperSolid=(x,z)=>deckSolid(x,z,top);
    // Check the actor's centre against both rails before testing the four
    // corners against furniture. Only the two open ends connect the floors.
    function footing(p,x,z){
      const h=houseAt(x,z),r=.18,feet=p.y||0;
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
    return {theme,tiles,tile,objects,solid,upperSolid,deckSolid,footing,home:false,map,near,exit,hatch,flags,fixtures,walls,levels,heightAt,peak,roomAt,nearbyStation,houses,houseAt,openHouse,placeRescue,rescueSpot,minePower,rails,bridgeLights,vehicles,
      floor:(x,z)=>solid(x,z)?null:heightAt(x,z),visible:(x,z)=>tile(x,z)?.y??null}
  }
  function overlaps(x,z,kind,o){
    const [w,d]=size[kind]||[.95,.95],[a,b]=size[o.kind]||[.8,.8];
    return Math.abs(o.x-x)<(w+a)/2-.01&&Math.abs(o.z-z)<(d+b)/2-.01
  }
  const outside=(x,z)=>Math.abs(x)>16||Math.abs(z)>12;
  const protectedCell=(x,z)=>x===0&&(z===1||z>=5&&z<=9);
  function footprintError(kind,x,z,check){
    const [a,b]=size[kind];
    for(let i=Math.floor(x-a/2+.5);i<=Math.ceil(x+a/2-.5);i++){
      for(let j=Math.floor(z-b/2+.5);j<=Math.ceil(z+b/2-.5);j++){
        const issue=check(i,j);
        if(issue)return issue
      }
    }
    return ''
  }
  function buildError(s,w,p,kind,x,z,peer,locals=[]){
    const y=w.floor(x,z);
    if(y==null)return '需要陆地';
    if(isHomeDoor(kind)&&y<0)return '请在地表安装门';
    if(Math.hypot(x-p.x,z-p.z)>5.25)return '请靠近建造位置';
    if(s.displays?.some(o=>overlaps(x,z,kind,o)))return '请先收回工艺品';
    if(s.objects.some(o=>overlaps(x,z,kind,o))||overlaps(x,z,kind,p)||overlaps(x,z,kind,{x:0,z:1}))return '这里已有物体或占用了出生点';
    const issue=footprintError(kind,x,z,(i,j)=>{
      if(w.floor(i,j)!==y||w.floor(i,j,p.y)!==y||s.plots[key(i,j)])return '需要同一高度的空地'
    });
    if(issue)return issue;
    if(peer&&overlaps(x,z,kind,peer))return '好友在这里';
    if(isHomeDoor(kind)&&locals.some(a=>overlaps(x,z,kind,a)))return '请等岛民离开门口';
    const lock=buildLock(s,kind);
    if(lock)return lock;
    if(!afford(s,recipes[kind]))return '材料不足';
    return ''
  }
  return {home,raid,flight,voyage,restraints,bounds,initial,variant,bottom,coast,dist,db,key,size,isHomeDoor,recipes,buildGroups,islandLevels,buildingPlans,count,warehouses,connected,stored,materials,available,afford,add,names,outside,protectedCell,footprintError,buildError,buildLock,gatherable,gatherTime,weather,climates,overlaps,
    isKnife,poison,poisonText,arrows,arrowOrder,stockMultiplier,originalRecipes,saplings,isSapling,fieldGoods,marketOffers,planChance,exclusiveWeapon,canForge,maxForgeLevel,forgeLevel,upgradeCost,
    jobs,jobCount,residentEffects,activeEffects,hasTrader,trader,markets,isMarket,armsShelf,currentStage,craftBonusPerWorker,craftBonus,craftTime,batchTime,orderTime,craftHeads,queueSize,maxBatches,batchCost,partSources,ordersAt,newTrade,tradeDay,tradeLoot,quote,shelf,cents,
    productionTrees,trees,skills,knows,validSkills,health,oldSkills,weapons,weaponTags,attacks,swordDamage,scaledDamage,weaponEffect,isCombatTool,armory,hidden,diagrams,diagramTargets,diagramKnown,forgeLoot,smithDrop,monsterDrop,cropTime,greenhouseRate,crops,seedFor,seedChoices,rescueChance,herbalist,hasHerbalist,cartridges,supplies,inStock,parents,visibleSkill,missingSkill,potions,spells,casters,spellSlot,spellFor,canCast,scrolls,magicLoot,magicDrop,plans,planSkill,planNeeds,recipeStation,recipeLock,mana,expeditionLoot,sell,shop,collectibles,placeables,valuables};
})();
