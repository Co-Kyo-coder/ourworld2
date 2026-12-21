window.World = (()=>{
  'use strict';
  const {hash}=Iso, key=(x,z)=>x+','+z, dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const size={cabin:[3.7,2.9],tower:[1.8,1.8],workshop:[2.6,1.8],factory:[3.4,2.6],greenhouse:[3.2,2.5],bench:[1.6,.7],fence:[1,.45],lamp:[.45,.45],sign:[.6,.5],pine:[.78,.78],apple:[.85,.85],rock:[.86,.86],ore:[.9,.9],bush:[.6,.6],dock:[2,4],boat:[3.1,1.5]};
  Object.assign(size,{gym:[2.4,1.6],alchemy:[1.8,.94],smithy:[2.4,1.8],enchant:[1.4,1.4],market:[2.2,1.4],woodDoor:[1,1],fenceGate:[1,1]});
  const isHomeDoor=kind=>kind==='woodDoor'||kind==='fenceGate';
  const db={
    woodDoor:'木门',fenceGate:'栅栏门',
    gym:'健身房',alchemy:'炼药桌',smithy:'铁匠铺',enchant:'附魔台',market:'贸易站',
    book:'书',magicBook:'魔法书',castingUnit:'施术单元',castingCore:'施术核心',magicCrystal:'具魔结晶',
    slime:'史莱姆召唤',haste:'神行术',slimeScroll:'史莱姆召唤卷轴',hasteScroll:'神行术卷轴',
    staff:'简易法杖',unarmed:'空手',ironOre:'铁矿',ingot:'铁锭',charcoal:'木炭',steel:'精钢',
    stoneArrow:'石箭',ironArrow:'铁箭',wireSeed:'钢丝棉种子',softWire:'细软钢丝',fiber:'硬化纤维',
    furnace:'冶铁升级',blastFurnace:'高炉',blastPlan:'高炉图纸',
    elixir:'生命药水',vigor:'活力药水',stoneSkin:'石肤药水',
    manaPotion:'魔力药水',pulse:'星辉弹',fireball:'火球术',frost:'冰霜箭',lightning:'闪电术',
    wisp:'召唤灵火',sentinel:'召唤雷塔',mend:'群体治愈',barrier:'守护结界',
    scrap:'废零件',lacquer:'漆皮',wire:'旧线圈',vase:'描金瓷瓶',whale:'翡翠鲸雕',watch:'鎏金怀表',
    wood:'木材',stone:'石材',iron:'铁片',block:'草土块',seed:'萝卜种子',spore:'心心草种子',turnip:'白萝卜',herb:'心心草',
    sulfurSeed:'硝磺草种子',sulfur:'硝磺',powder:'火药',ammo:'简易弹丸',shell:'简易霰弹子弹',
    med:'药膏',core:'精密核心',brassKey:'黄铜钥匙',pass:'港区通行证',blueprint:'枪械图纸',lens:'聚光镜片',weatherLog:'风暴档案',
    helmet:'勘探头盔',armor:'防护甲',sword:'短剑',pick:'采掘镐',carry:'搬运',hoe:'锄头',hammer:'建造锤',water:'洒水壶',
    cabin:'木屋',workshop:'工坊',tower:'灯塔',factory:'枪械厂',greenhouse:'温室',lamp:'路灯',fence:'木栅栏',bench:'长椅',sign:'路牌',boat:'帆船',dock:'码头',
    apple:'苹果树',rock:'石块',ore:'矿石',pine:'松树',bush:'灌木',
    axe:'采集',map:'航海图',bag:'背包',shirt:'衣橱',people:'岛民'
  };
  const recipes={
    cabin:{wood:10,stone:6},workshop:{wood:6,stone:4},factory:{wood:8,iron:5,core:1},greenhouse:{wood:7,stone:4,lens:1},
    gym:{wood:5,stone:3,iron:1},alchemy:{wood:4,stone:2},smithy:{wood:4,stone:6,iron:2},
    enchant:{stone:5,iron:2,core:1},market:{wood:5,stone:2,iron:1},
    woodDoor:{wood:3},fence:{wood:1},fenceGate:{wood:2},lamp:{wood:1,iron:1},bench:{wood:2},sign:{wood:1},tower:{stone:12,wood:6,core:1}
  };
  const tech={factory:'blueprint',greenhouse:'lens'};
  // spore/herb are the basic herb in saves, recipes and map templates.
  const crops={seed:'turnip',spore:'herb',wireSeed:'softWire',sulfurSeed:'sulfur'};
  const seedChoices=s=>Object.keys(crops).filter(k=>k==='seed'||k==='spore'||available(s,k)>0);
  const herbalist=1; // 芽芽, a built-in resident. Player outfits don't count.
  const hasHerbalist=s=>s.friends.some(f=>f.skin===herbalist);
  const cartridges=['ammo','shell'];
  const seedFor=Object.fromEntries(Object.entries(crops).map(([k,v])=>[v,k]));
  const count={knife:6,stoneArrow:12,ironArrow:12,ammo:24,shell:8};
  const hidden=['wildCrossbow','fanbow','rapier','greatsword','shell','rifle','longbow'];
  const diagrams=['blastPlan',...hidden.map(k=>k+'Plan')];
  const forgeLoot=['ironOre','stoneArrow','wireSeed',...diagrams,...hidden];
  const armory={};
  function weapon(branch,id,name,study,make,size,action,damage,delay,reach,mechanics){
    db[id]=name;
    armory[id]={branch,requires:'furnace',study,make,size,action,damage,delay,reach,...mechanics};
    if(branch==='枪械')armory[id].ammo=id==='shotgun'?'shell':'ammo'
  }
  const shot=(speed,kick=0,pellets=1,spread=0)=>({speed,kick,pellets,spread});
  weapon('投掷','knife','飞刀',{iron:1},{iron:2,wood:1},[2,1,70],'甩腕投掷',19,.31,5.8,shot(14));
  weapon('弓弩','bow','猎弓',{wood:2},{wood:4,herb:1},[3,2,1300],'快拉平射',27,.57,8.2,shot(12.075));
  weapon('弓弩','crossbow','弩',{iron:3,wood:3},{iron:3,wood:4,core:1},[3,2,1950],'托弩直射',56,.83,10,shot(17));
  weapon('弓弩','wildCrossbow','野人弩',{wood:3,softWire:1},{wood:5,iron:2,fiber:1},[3,2,2160],'重弩贯射',82,.94,11,shot(19));
  weapon('弓弩','longbow','紫杉长弓',{wood:4,herb:2},{wood:7,iron:2,herb:2},[4,2,1800],'高举满弦',68,1.02,12,shot(23));
  weapon('弓弩','fanbow','三羽短弓',{wood:3,softWire:1},{wood:6,iron:1,fiber:1},[3,2,1550],'斜持三箭齐射',22,.71,7,shot(13.8,0,3,.16));
  weapon('枪械','gun','左轮',{iron:2},{iron:4,wood:2},[2,2,1650],'单手速射',25,.26,8.6,shot(16,.48));
  weapon('枪械','carbine','卡宾枪',{iron:3,wood:2},{iron:6,wood:3,core:1},[3,2,2450],'抵肩连射',18,.145,9,shot(19,.36));
  weapon('枪械','shotgun','短管霰弹枪',{iron:4,stone:3},{iron:6,wood:4},[3,2,2900],'腰射散弹',19,.89,5.5,shot(14,1.2,5,.105));
  weapon('枪械','rifle','鹰眼步枪',{iron:4,core:1},{iron:8,wood:4,core:1},[4,2,3300],'架枪精射',92,1.14,13,shot(27,.98));
  // Radians in the local facing plane, shared by the swing animation and hit test.
  const arc=(start,turn,pitch,rise,wind,tip)=>({motion:{type:'arc',start,turn,pitch,rise,wind,tip}});
  const thrust=(width,wind,tip,lift)=>({motion:{type:'thrust',width,wind,tip,lift}});
  const slam=(width,wind,tip,tilt)=>({motion:{type:'slam',width,wind,tip,tilt}});
  weapon('刀剑','saber','精钢长刀',{iron:1,wood:1},{steel:2,wood:2},[3,1,1650],'右上斜斩',36,.39,2.15,arc(-1.38,2.7,.62,-1.02,.22,19));
  weapon('刀剑','dagger','月牙匕首',{iron:2},{iron:3,wood:1},[2,1,560],'反手上挑',23,.215,1.32,arc(.94,-1.98,-.44,1.25,.13,10));
  weapon('刀剑','rapier','银质细剑',{iron:1,herb:1},{steel:2,wood:2},[3,1,1180],'弓步直刺',43,.41,2.58,thrust(.19,.21,21,1.5));
  weapon('刀剑','greatsword','浪潮阔剑',{stone:4,iron:1},{steel:3,wood:3,core:1},[4,2,3150],'双手过顶劈',83,.92,2.38,slam(.58,.38,23,.14));
  weapon('长柄武器','spear','白蜡长枪',{wood:3,iron:1},{wood:5,iron:2},[4,1,1750],'收枪平扎',40,.48,3.24,thrust(.28,.28,27,0));
  weapon('长柄武器','glaive','偃月刀',{wood:4,stone:2},{wood:5,iron:5},[4,2,2650],'低位横扫',53,.69,2.86,arc(-1.82,3.75,-.34,.48,.31,25));
  weapon('长柄武器','trident','涌潮三叉戟',{iron:3,herb:2},{wood:4,iron:6},[4,2,2400],'下潜叉击',57,.65,2.94,thrust(.64,.32,24,-3));
  weapon('长柄武器','halberd','破阵戟',{wood:4,core:1},{wood:5,iron:6,core:1},[4,2,3050],'回身钩斩',71,.86,2.83,arc(2.3,-4.55,.78,-1.03,.36,26));
  weapon('重武器','maul','破岩重锤',{iron:3,stone:3},{iron:4,stone:5,wood:2},[3,2,3200],'蓄力旋锤',65,.87,1.91,arc(-.94,Math.PI*2,-.12,.26,.25,16));
  weapon('重武器','mace','铆钉战棍',{stone:3,iron:2},{iron:4,wood:3},[3,1,2120],'侧身抡击',48,.52,1.84,arc(1.47,-2.68,.28,-.66,.24,16));
  weapon('重武器','greataxe','双刃战斧',{iron:4,wood:3},{iron:7,wood:4},[3,2,3500],'转腰大回砍',79,.96,2.33,arc(-2.36,4.86,.36,-.61,.39,21));
  weapon('重武器','anchor','深海巨锚',{stone:5,core:1},{iron:8,stone:5,core:1},[4,2,4300],'跳起砸地',110,1.24,2.42,slam(1.06,.43,21,-.22));
  for(const k of hidden)db[k+'Plan']=db[k]+'图纸';
  for(const [k,parent] of Object.entries({
    bow:'stoneArrow',crossbow:'stoneArrow',longbow:['bow','fiber'],wildCrossbow:'fiber',fanbow:'fiber',
    gun:'ammo',carbine:'ammo',shotgun:'shell',rifle:'carbine',
    saber:'blastFurnace',rapier:'blastFurnace',greatsword:'blastFurnace'
  }))armory[k].requires=parent;
  const casters=['magicBook','staff'];
  const weapons=['sword',...Object.keys(armory),...casters];
  const isCombatTool=k=>k==='unarmed'||weapons.includes(k);
  const mana={max:100,regen:4,potion:60};
  const potions=['elixir','vigor','stoneSkin','manaPotion'];
  const supplies=['med','knife',...cartridges,'stoneArrow','ironArrow',...potions];
  const spells=['pulse','fireball','frost','lightning','wisp','sentinel','mend','barrier','slime','haste'];
  const hiddenSpells={slime:'slimeScroll',haste:'hasteScroll'};
  const scrolls=Object.values(hiddenSpells);
  const spellSlot=tool=>tool==='magicBook'?'bookSpell':'spell';
  const spellFor=(s,tool=s.weapon)=>s[spellSlot(tool)];
  const canCast=(s,k)=>spells.includes(k)&&knows(s,'magicBook')&&(k==='pulse'||knows(s,k)&&visibleSkill(s,k));
  const magicLoot=['castingCore','magicCrystal',...scrolls];
  const plans={
    elixir:{turnip:2,herb:1},vigor:{turnip:1,spore:2},stoneSkin:{herb:2,stone:3},manaPotion:{herb:2,spore:1},
    book:{wood:2,herb:1},magicBook:{book:1,herb:2},castingUnit:{castingCore:1,iron:1},staff:{wood:4,herb:2},
    powder:{sulfur:1},ammo:{powder:1,iron:1},shell:{powder:1,iron:2},
    charcoal:{wood:1},iron:{ironOre:1},steel:{ironOre:2,charcoal:1},
    stoneArrow:{wood:1,stone:1},ironArrow:{wood:1,iron:1},fiber:{softWire:2},sword:{iron:2,wood:2}
  };
  // A branch label groups nodes in the UI. Dependencies are checked independently by the simulation.
  const trees={
    gym:{name:'练体',icon:'gym',nodes:{
      vitality:{name:'强身',icon:'heart',effect:'生命上限 +20',cost:{turnip:1,stone:2}},
      strength:{name:'臂力',icon:'sword',effect:'短剑基础伤害 +5',cost:{iron:3,wood:4}},
      stamina:{name:'吐纳',icon:'bolt',effect:'每秒多恢复 8 点体力',cost:{turnip:2,herb:1}}
    }},
    alchemy:{name:'炼药',icon:'flask',nodes:{
      elixir:{name:'炼药 1 级 · 生命药水配方',icon:'elixir',effect:'立即恢复 80 点生命',cost:{turnip:1,herb:1}},
      vigor:{name:'活力药水配方',icon:'vigor',effect:'立即恢复全部体力',cost:{turnip:2,spore:2}},
      stoneSkin:{name:'石肤药水配方',icon:'stoneSkin',effect:'远征中获得 25 秒的 30% 减伤',cost:{herb:2,iron:2}}
    }},
    smithy:{name:'锻造',icon:'furnace',nodes:{
      furnace:{name:db.furnace,icon:'furnace',effect:'点燃铁匠铺的炉火，解锁木炭和铁片配方。',cost:{stone:4,iron:1}},
      stoneArrow:{name:db.stoneArrow,icon:'stoneArrow',requires:null,effect:'解锁基础弓弩。石箭每支伤害 +4。',cost:{stone:1,wood:1}},
      sword:{name:db.sword,icon:'sword',requires:'furnace',branch:'刀剑',effect:'解锁短剑配方。可重复制作，每次获得一把短剑。',cost:{iron:1,wood:1}},
      blastFurnace:{name:db.blastFurnace,icon:'blastFurnace',requires:'furnace',effect:'用木炭和铁矿冶炼精钢。',cost:{stone:4,iron:2},discovery:'blastPlan',hint:'从远征物资箱或补给柜带回高炉图纸'},
      ironArrow:{name:db.ironArrow,icon:'ironArrow',requires:['stoneArrow','furnace'],effect:'铁箭每支伤害 +10，优先于石箭使用。',cost:{iron:1,wood:1}},
      powder:{name:db.powder,icon:'powder',requires:null,discovery:'sulfur',hint:'护送芽芽回岛，在贸易站购买硝磺草种子。播种浇水后收获硝磺。',effect:'用收获的硝磺研究并制作火药。',cost:{sulfur:1}},
      ammo:{name:db.ammo,icon:'ammo',requires:['powder','furnace'],effect:'制作基础弹药，开启左轮与卡宾枪图纸。',cost:{powder:1,iron:1}},
      shell:{name:db.shell,icon:'shell',requires:'ammo',effect:'制作霰弹。每发可同时射出 5 颗弹丸。',cost:{ammo:3,iron:1}},
      fiber:{name:db.fiber,icon:'fiber',requires:null,anyOf:['bow','crossbow'],discovery:'softWire',hint:'带回钢丝棉种子，按 9 切换播种，浇水后收获细软钢丝',effect:'将细软钢丝编成坚韧的弓弦材料。',cost:{softWire:1}}
    }},
    enchant:{name:'魔法',icon:'star',nodes:{
      book:{name:db.book,icon:'book',effect:'将木材和心心草制成书，用于制作魔法书。',cost:{wood:2}},
      magicBook:{name:db.magicBook,icon:'magicBook',requires:'book',effect:'解锁施法与星辉弹。可在背包中为魔法书装配法术。',cost:{herb:2,iron:1}},
      castingUnit:{name:db.castingUnit,icon:'castingUnit',requires:'magicBook',effect:'搜查怪物残骸获得施术核心，用它制作施术单元。',cost:{iron:1,herb:1}},
      staff:{name:db.staff,icon:'staff',requires:'castingUnit',effect:'用一个施术单元研究法杖。法杖可独立装配法术。',cost:{castingUnit:1,wood:2}},
      lightning:{branch:'毁灭',requires:'staff',name:db.lightning,icon:'lightning',effect:'放出连锁闪电，至多击中 3 个目标，每个目标受到 34 点伤害。',cost:{iron:3,magicCrystal:1}},
      fireball:{branch:'毁灭',requires:'magicBook',name:'火球术',icon:'fireball',effect:'命中造成 42 点伤害并爆炸，波及附近敌人。',cost:{herb:2,stone:2}},
      frost:{branch:'毁灭',requires:'fireball',name:'冰霜箭',icon:'frost',effect:'冻结目标 1 秒',cost:{herb:3,core:1}},
      slime:{branch:'唤魔',requires:'magicBook',name:db.slime,icon:'slime',effect:'召唤一只跟随你的史莱姆，自动向附近敌人喷射黏液，持续 20 秒。',cost:{herb:2,turnip:1}},
      haste:{branch:'支援',requires:'magicBook',name:db.haste,icon:'haste',effect:'移动速度提高 50%，持续 8 秒。',cost:{herb:2,wood:1}},
      wisp:{branch:'唤魔',requires:'magicBook',name:'召唤灵火',icon:'wisp',effect:'灵火跟随施法者，自动攻击 12 秒',cost:{herb:2,wood:2}},
      sentinel:{branch:'唤魔',requires:'wisp',name:'召唤雷塔',icon:'sentinel',effect:'在原地召唤雷塔，自动攻击 18 秒',cost:{iron:3,core:1}},
      mend:{branch:'支援',requires:'magicBook',name:'群体治愈',icon:'mend',effect:'为自己和附近同伴恢复 35 生命',cost:{herb:2,turnip:1}},
      barrier:{branch:'支援',requires:'mend',name:'守护结界',icon:'barrier',effect:'为自己和附近同伴提供 40 点护盾',cost:{stone:3,core:1}}
    }}
  };
  for(const [k,a] of Object.entries(armory)){
    plans[k]=a.make;
    const damage=a.damage+(a.pellets>1?' × '+a.pellets:'');
    const effect=a.action+' · 伤害 '+damage+' · 间隔 '+a.delay+' 秒';
    trees.smithy.nodes[k]={name:db[k]+'图纸',icon:k,effect,branch:a.branch,requires:a.requires,cost:a.study}
  }
  const skills={};
  for(const [building,tree] of Object.entries(trees)){
    const keys=Object.keys(tree.nodes);
    for(const k of keys)skills[k]={building,requires:k===keys[0]?null:keys[0],...tree.nodes[k]}
  }
  const knows=(s,k)=>!!s?.learned?.includes(k);
  const parents=k=>[].concat(skills[k].requires||[]);
  function visibleSkill(s,k){
    if(Object.hasOwn(hiddenSpells,k))return !!s.blueprints?.includes(hiddenSpells[k]);
    if(k==='shotgun')return knows(s,'shell')&&visibleSkill(s,'shell');
    return !hidden.includes(k)||s.blueprints.includes(k+'Plan')
  }
  function missingSkill(s,k){
    if(!visibleSkill(s,k))return Object.hasOwn(hiddenSpells,k)?'尚未发现卷轴':'尚未发现图纸';
    const node=skills[k],missing=parents(k).filter(id=>!knows(s,id));
    if(missing.length)return '先学习'+missing.map(id=>skills[id].name).join('、');
    if(node.anyOf&&!node.anyOf.some(id=>knows(s,id)))return '先学习'+node.anyOf.map(id=>db[id]).join('或');
    if(node.discovery&&!s.blueprints.includes(node.discovery))return node.hint;
    return ''
  }
  const validSkills=a=>Array.isArray(a)&&a.length===new Set(a).size&&a.every(k=>typeof k==='string'&&
    Object.hasOwn(skills,k)&&parents(k).every(id=>a.includes(id))&&(!skills[k].anyOf||skills[k].anyOf.some(id=>a.includes(id))));
  const health=s=>100+(knows(s,'vitality')?20:0);
  const stations={manaPotion:'elixir',charcoal:'furnace',iron:'furnace',steel:'blastFurnace'};
  const planSkill=k=>stations[k]||k;
  const planNeeds=k=>k==='manaPotion'?['elixir','magicBook']:[planSkill(k)];
  const recipeStation=k=>skills[planSkill(k)].building;
  function recipeLock(s,k){
    if(!Object.hasOwn(plans,k))return '无此配方';
    for(const id of planNeeds(k)){
      if(!visibleSkill(s,id))return '尚未发现图纸';
      if(!knows(s,id))return '先学习'+skills[id].name
    }
    return ''
  }
  const oldSkills={potency:'elixir',brewing:'vigor',tonic:'stoneSkin',masonry:'saber',loading:'maul',precision:'crossbow',ward:'fireball',blink:'frost',flame:'lightning'};
  const collectibles=['vase','whale','watch'];
  const sell={scrap:4,lacquer:3,wire:6,vase:85,whale:125,watch:180};
  const shop={
    wood:{n:4,price:6},stone:{n:4,price:6},iron:{n:2,price:10},med:{n:2,price:12},
    seed:{n:4,price:5},spore:{n:3,price:6},sulfurSeed:{n:3,price:9},ammo:{n:12,price:18},core:{n:1,price:75}
  };
  const inStock=(s,k)=>Object.hasOwn(shop,k)&&(k!=='sulfurSeed'||hasHerbalist(s));
  function valuables(guard=false,random=Math.random){
    const rare=random()<(guard ? .25 : .06);
    const pool=rare?collectibles:['scrap','lacquer','wire'];
    return {[pool[Math.floor(random()*pool.length)]]:rare?1:1+Math.floor(random()*3)}
  }
  // One extra roll per container. Lockers and guards have better odds.
  function smithDrop(rich=false,random=Math.random){
    const roll=random()/(rich?1.6:1);
    if(roll<.035)return {blastPlan:1};
    if(roll<.075)return {wireSeed:1};
    if(roll<.115){
      const k=hidden[Math.floor(random()*hidden.length)];
      return {[roll<.103?k+'Plan':k]:1}
    }
    if(roll<.16)return {ironOre:2};
    if(roll<.20)return {stoneArrow:6};
    return {}
  }
  function magicDrop(source,random=Math.random){
    if(source==='ore')return random()<.30?{magicCrystal:1}:{};
    if(source==='crate'||source==='locker'){
      if(random()<(source==='locker' ? .06 : .03))return {[scrolls[Math.floor(random()*scrolls.length)]]:1}
    }else if(['crawler','drone','guard'].includes(source)&&random()<(source==='guard' ? .4 : .18))return {castingCore:1};
    return {}
  }
  const add=(bag,items,sign=1)=>{for(const [k,n] of Object.entries(items))bag[k]=(bag[k]||0)+n*sign};
  const available=(s,k)=>(s.bag[k]||0)+(s.storage?.[k]||0);
  const afford=(s,cost)=>Object.keys(cost).every(k=>available(s,k)>=cost[k]);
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
      plots[key(x,z)]={x,z,y:0,plant,water:!!plant,age:x===2?50:12};
    }
    return {version:1,forgeVersion:3,coins:0,learned:[],spell:'pulse',bookSpell:'pulse',clock:0,day:1,minute:480,level:0,objects,plots,edits:{},drops:[],displays:[],bag:{wood:14,stone:10,iron:3,block:12,med:3,seed:6,spore:5,ammo:12},weapon:'unarmed',blueprints:[],friends:[],queue:[1,2,3],skin:0,custom:[],audio:true,shake:100,reduceFlash:false,raids:0,returned:0,crops:0,lastWork:0,harvests:0,log:[],cleared:[],nextSeed:0};
  }
  // Integer cells are indexed by the height of their top face. Gaps remain air.
  const bottom=-5;
  function coast(x,z,level){
    if(level&&z>=6&&x>=-1&&x<=5)return coast(x,z,0);
    const a=Math.atan2(z,x),r=Math.hypot(x/(9.85+level*1.85),z/(6.85+level*1.55));
    return (1+.047*Math.sin(5*a+.8)+.044*Math.cos(3*a)+.032*Math.cos(8*a)+.045*(hash(x,z)-.5)-r)*7;
  }
  function dock(x,z){return Math.abs(x)<=.5&&z>=5.5&&z<=9.45}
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
  function raid(map,rollLoot=true){
    const {theme,w:width,h:height}=map,lab=theme==='lab',span=12;
    const tiles=[],objects=map.objects.map(o=>({...o,y:0}));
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
    const terrain={'#':'wall','^':theme==='snow'?'glacier':'crag','H':'foundation','i':'planks','=':'bridge',':':lab?'guide':theme==='snow'?'snowpath':'path','.':lab?'steel':theme==='snow'?'snow':'grass'};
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
      if(c==='#'||c==='H')walls[n]=1;
      if(c==='^')blocked[n]=t
    }
    const heightAt=(x,z)=>cells[index(Math.round(x),Math.round(z))]?.y??0;
    const exit={x:map.exit[0],z:map.exit[1],y:0,kind:lab?'lift':'exit',name:lab?'乘升降机返回地面':'撤离点'};
    objects.push(exit);
    // Interiors are part of the same terrain, combat space and object list.
    // Only the viewer's roof cutaway changes when crossing the threshold.
    const cellAt=(x,z)=>cells[index(Math.round(x),Math.round(z))];
    const roomAt=(x,z)=>cellAt(x,z)?.room;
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
      // Roll once per expedition on the host's copy, never on a reopened box or a manual drop.
      if(rollLoot&&o.loot&&['crate','locker','firstaid'].includes(o.kind)){
        o.loot={...o.loot};add(o.loot,valuables());
        if(o.kind!=='firstaid'){
          add(o.loot,smithDrop(o.kind==='locker'));add(o.loot,magicDrop(o.kind))
        }
      }
      o.y=heightAt(o.x,o.z);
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
      if(['rock','ore','pine','apple','bush','tank','radar','fan','door'].includes(o.kind))blocked[index(o.x,o.z)]=o;
      if(['door','lamp','console','lift','hatch','recorder'].includes(o.kind))fixtures.push(o);
      if(['crate','door','sign','radio','npc','console','friend'].includes(o.kind))flags.push(i)
    }
    function solid(x,z){
      const i=index(Math.round(x),Math.round(z)),o=blocked[i];
      return !cells[i]||!!walls[i]||!!o&&!o.open
    }
    const tile=(x,z)=>cells[index(x,z)];
    const hatch=fixtures.find(o=>o.kind==='hatch');
    return {theme,tiles,tile,objects,solid,home:false,map,near,exit,hatch,flags,fixtures,walls,levels,heightAt,peak,roomAt,nearbyStation,
      floor:(x,z)=>solid(x,z)?null:heightAt(x,z),visible:(x,z)=>tile(x,z)?.y??null}
  }
  function overlaps(x,z,kind,o){
    const [w,d]=size[kind]||[.95,.95],[a,b]=size[o.kind]||[.8,.8];
    return Math.abs(o.x-x)<(w+a)/2-.01&&Math.abs(o.z-z)<(d+b)/2-.01
  }
  function buildError(s,w,p,kind,x,z){
    let [a,b]=size[kind],y=w.floor(x,z);
    if(y==null)return '需要陆地';
    if(isHomeDoor(kind)&&y<0)return '请在地表安装门';
    if(Math.hypot(x-p.x,z-p.z)>5.25)return '请靠近建造位置';
    if(s.displays?.some(o=>overlaps(x,z,kind,o)))return '请先收回工艺品';
    if(s.objects.some(o=>overlaps(x,z,kind,o))||overlaps(x,z,kind,p)||overlaps(x,z,kind,{x:0,z:1}))return '这里已有物体或占用了出生点';
    for(let i=Math.floor(x-a/2+.5);i<=Math.ceil(x+a/2-.5);i++)for(let j=Math.floor(z-b/2+.5);j<=Math.ceil(z+b/2-.5);j++){
      if(w.floor(i,j)!==y||w.floor(i,j,p.y)!==y||s.plots[key(i,j)])return '需要同一高度的空地';
    }
    if(tech[kind]&&!s.blueprints.includes(tech[kind]))return '尚未解锁科技';
    if(!afford(s,recipes[kind]))return '材料不足';
    return ''
  }
  return {home,raid,initial,variant,bottom,coast,dist,db,key,size,isHomeDoor,recipes,tech,count,available,afford,add,names,buildError,overlaps,
    trees,skills,knows,validSkills,health,oldSkills,weapons,isCombatTool,armory,hidden,diagrams,forgeLoot,smithDrop,crops,seedFor,seedChoices,herbalist,hasHerbalist,cartridges,supplies,inStock,parents,visibleSkill,missingSkill,potions,spells,casters,spellSlot,spellFor,canCast,scrolls,magicLoot,magicDrop,plans,planSkill,planNeeds,recipeStation,recipeLock,mana,sell,shop,collectibles,valuables};
})();
