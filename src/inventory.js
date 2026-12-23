// Integer grams. A layout is plain data so the host can validate a guest's
// moves and old saves can be upgraded without rebuilding the island.
window.Inventory=(()=>{
 'use strict';
 const pocket={name:'随身栏',w:6,h:1};
 const box={name:'容器',w:6,h:6},warehouse={name:'仓库',w:12,h:10};
 const storeGrid=()=>({...empty('box'),warehouse:true});
 const packs={
   none:{name:'未装备',w:0,h:0,relief:0,icon:'bag'},
   canvas:{name:'帆布行囊',w:6,h:6,relief:15,icon:'bag'},
   trail:{name:'轻行背包',w:5,h:5,relief:30,icon:'trailPack'},
   survey:{name:'科考背包',w:8,h:6,relief:5,icon:'surveyPack'}
 };
 const limit=30000;
 const spec={},item=(k,w,h,max,g,group)=>spec[k]={w,h,max,g,group};
 item('sword',3,1,1,1150,'weapon');
 for(const [k,{size:[w,h,g]}] of Object.entries(World.armory))item(k,w,h,World.isKnife(k)?20:1,g,'weapon');
 item('book',1,1,8,180,'material');
 item('magicBook',2,2,1,560,'weapon');
 item('staff',3,1,1,950,'weapon');
 item('castingUnit',1,1,8,250,'material');
 item('castingCore',1,1,10,120,'rare');
 item('magicCrystal',1,1,12,100,'rare');
 for(const k of World.scrolls)item(k,1,1,5,40,'rare');
 for(const k of World.potions)item(k,1,1,5,180,'aid');
 for(const k of World.arrowOrder)if(k!=='blastArrow')item(k,1,1,36,World.arrows[k]===4?25:35,'supply');
 for(const k of World.diagrams)item(k,1,1,5,40,'rare');
 item('snakeSeed',1,1,20,10,'nature');
 item('snakeGrass',1,1,15,40,'nature');
 item('wireSeed',1,1,20,10,'nature');
 item('softWire',1,1,15,50,'nature');
 item('fiber',1,1,15,100,'material');
 item('charcoal',1,1,20,100,'material');
 item('ingot',1,1,15,250,'material');
 item('steel',1,1,15,400,'material');
 item('collector',2,1,1,1200,'supply');
 spec.collector.maxDurability=30;
 item('ammo',1,1,30,20,'supply');
 item('shell',1,1,20,40,'supply');
 item('powder',1,1,20,80,'material');
 item('sulfurSeed',1,1,20,10,'nature');
 item('sulfur',1,1,20,70,'material');
 item('med',1,1,5,150,'aid');
 item('wood',2,1,20,220,'material');
 item('stone',2,1,20,350,'material');
 item('ironOre',1,1,15,250,'material');
 item('iron',1,1,15,250,'material');
 item('block',2,2,16,200,'nature');
 item('seed',1,1,20,10,'nature');
 for(const k of Object.keys(World.saplings))item(k,1,1,20,10,'nature').quality=1;
 item('spore',1,1,20,10,'nature');
 item('herb',1,1,10,60,'nature');
 item('turnip',1,1,8,220,'nature');
 item('core',1,1,1,500,'rare');
 item('brassKey',1,1,1,80,'rare');
 item('pass',1,1,1,40,'rare');
 item('blueprint',2,1,1,100,'material');
 item('blastPlan',1,1,5,40,'material');
 item('lens',1,1,1,350,'rare');
 item('portLog',2,1,1,200,'rare');item('quarantineLog',2,1,1,250,'rare');
 item('weatherLog',2,1,1,250,'rare');
 for(const [k,g] of Object.entries({pelt:120,fang:120,plume:120,carapace:120,bearing:160,optic:85,sealRing:45,hawser:240}))item(k,1,1,20,g,'material');
 item('wolfBell',1,1,1,180,'rare');
 item('barometer',2,2,1,720,'rare');
 item('conch',2,1,1,320,'rare');
 item('portLamp',1,2,1,640,'rare');
 item('scrap',1,1,20,160,'junk');
 item('lacquer',1,1,20,40,'junk');
 item('wire',1,1,15,100,'junk');
 item('vase',1,2,1,480,'rare');
 item('whale',2,1,1,620,'rare');
 item('watch',1,1,1,120,'rare');
 item('helmet',2,2,1,850,'gear');
 item('armor',2,3,1,2600,'gear');
 for(const [type,h,g] of [['canvas',3,900],['trail',2,650],['survey',4,1200]]){
   const k=type+'Pack';
   packs[type].key=k;
   item(k,2,h,1,g,'pack').packType=type
 }
 // Keep the item's description separate from changing stats and trade prices.
 const descriptions={
   wood:'刚锯开的松木还带着树脂香。能搭屋，也能烧成木炭。',
   stone:'结实的石料，砌墙打地基都用得上，也能磨成箭头。',
   block:'连着草根的整块泥土，可以铺地或垒出台阶。',
   ironOre:'岩石的断面泛着铁锈红。送进铁匠铺炼铁片，或留给高炉炼钢。',
   iron:'敲打成片的熟铁，适合锻造武器和加固建筑。',
   ingot:'模具浇出的整块铁锭，边沿还留着冷却时的纹路。',
   charcoal:'木材烧成的黑炭。往高炉里添一份，就能配两份铁矿炼钢。',
   steel:'从高炉炼出的精钢，用来打造精钢长刀和简易采集装置。',
   collector:'随身携带，远征时靠近树木、石块或矿石按 F 采集。每次采完消耗 1 点耐久。',
   core:'从旧机器里拆下的精密部件，能用来建造枪械厂和附魔台。',
   brassKey:'齿缝里还沾着雪。它能打开雪松哨站军械库的大门。',
   pass:'印有港务处的旧章，凭它能打开青苔旧港的船坞南门。',
   blueprint:'军械库保管员留下的安全手册。在木屋科技树解锁枪械厂时消耗 1 本。',
   blastPlan:'书页边写满了炉温和配料笔记。在木屋科技树解锁高炉时消耗 1 本。',
   lens:'船坞里找到的厚镜片，能把阳光聚在一起。在木屋科技树中用于解锁温室。',
   portLog:'港务大楼的撤离航线图。纸页背面绘有陌生岛屿的轮廓。',quarantineLog:'地下隔离中心残存的交班记录。最后七页已被撕去。',
   weatherLog:'研究院封存的最后一张等压线图，标出了穿过风暴的安全航道。',
   seed:'埋进翻好的菜地，浇过水就能长出白萝卜。',
   spore:'细小的心心草种子。播种浇水后，能收获炼药用的心心草。',
   snakeSeed:'普通贸易站随萝卜种子一同上架。每株收获 2 份蛇舌草，返还 1 颗种子。',
   snakeGrass:'细长的叶尖像分叉的蛇信。可在炼药桌研究和调配剧毒药水。',
   poisonPotion:'可在铁匠铺研究和制作淬毒飞刀、淬毒铁箭和淬毒石箭。饮用后自己'+World.poisonText,
   poisonKnife:'每次投出消耗 1 把。命中后目标'+World.poisonText,
   poisonStoneArrow:'弓弩通用，伤害 +4。命中后目标'+World.poisonText,
   poisonIronArrow:'弓弩通用，伤害 +10。命中后目标'+World.poisonText,
   turnip:'清甜多汁的白萝卜，可用于强身，也能调配生命和活力药水。',
   herb:'叶片像一颗心，能用来炼药或制作魔法书。',
   wireSeed:'长出的棉絮带有金属光泽。收获细软钢丝时还会返还种子。',
   softWire:'从钢丝棉里抽出的细丝，可在铁匠铺编成硬化纤维。',
   fiber:'用细软钢丝编成的弓弦材料，能承受强弓劲弩的拉力。',
   sulfurSeed:'有「草药商」效果的普通贸易站有机会出售。每株收获 2 份硝磺，收割后不返还种子。',
   sulfur:'从硝磺草中采得的黄色粉末，可在枪械厂研究和制作火药。',
   powder:'枪械厂制作弹丸和霰弹的原料。',
   med:'装在小罐里的外用药膏。使用后立即恢复 45 点生命。',
   elixir:'带着白萝卜甜味的药水，饮用后恢复 80 点生命。',
   vigor:'一口喝完，立即恢复全部体力。',
   stoneSkin:'远征中饮用，接下来 25 秒受到的伤害降低 30%。',
   manaPotion:'用心心草和种子调制的药水，饮用后恢复 '+World.mana.potion+' 点魔力。',
   book:'一本空白的装订册。带到附魔台，能制成魔法书。',
   castingCore:'仍有微光闪烁的机械核心，可在附魔台加工成施术单元。',
   castingUnit:'封装在铁片里的施术核心，用来研究简易法杖。',
   magicCrystal:'偶尔在铁矿中发现的晶体。贸易站愿意出价收购。',
   stoneArrow:'用碎石磨出的箭头，弓弩通用。每支增加 4 点伤害。',
   ironArrow:'铁制箭头能增加 10 点伤害。优先于普通石箭使用，排在高爆箭和淬毒箭之后。',
   ammo:'左轮、卡宾枪和鹰眼步枪通用的弹药，每次射击消耗 1 发。',
   shell:'短管霰弹枪专用弹药，每发能同时打出 5 颗弹丸。',
   sword:'短小轻便，适合贴身作战。每次出手向前挥砍一次。',
   saber:'精钢锻成的长刀。连按或按住攻击，第三击会扫过身后。',
   dagger:'刃口弯如新月，能在贴身缠斗中快速变换攻击方向。',
   rapier:'剑身细长，连续刺击之后还能接上回斩。',
   greatsword:'宽厚的剑身像一道浪墙，抡起后能扫开身侧的敌人。',
   spear:'白蜡木枪杆柔韧修长，适合隔着一段距离接连突刺。',
   glaive:'长柄前端嵌着一把弯刀，先扫过低处，再从头顶劈下。',
   trident:'三枚尖齿并排向前，先往下探，再翻腕挑起。',
   halberd:'戟刃能横钩，尖端能直刺，两招衔接着打。',
   maul:'锤头分量十足，抡圆一圈可以击中周围的敌人。',
   mace:'棍头钉满铆钉，单手就能左右抡击。',
   greataxe:'两侧都开了刃，横砍后顺势转身劈落。',
   anchor:'一只卸下锚链的重锚。掷出后不会自动返回，记得在撤离前捡回。',
   knife:'薄刃配上沉柄，适合远投。每次投出消耗 1 把，无法收回。',
   bow:'轻巧的猎弓，拉满弓弦后箭飞得更快。',
   crossbow:'弩臂托住箭身，按住攻击蓄力，松手直射。',
   wildCrossbow:'弦绷得格外紧，单发威力大，重新架弩需要一点时间。',
   longbow:'用紫杉木制成的长弓，适合从远处狙击目标。',
   fanbow:'弦上能同时搭三支箭，松手后呈扇形射出。少一支也无法齐射。',
   gun:'一把单手就能操持的左轮，使用简易弹丸。',
   carbine:'短枪身便于抵肩连射。停火片刻，准星就能稳下来。',
   shotgun:'短枪管让弹丸迅速散开，适合贴近目标开火。',
   rifle:'枪管修长，射程远，适合瞄准后打出威力十足的一枪。',
   magicBook:'记载法术的书。学会后自带星辉弹，按 T 切换已学法术。',
   staff:'单手施法用的短杖，可以和魔法书分别装配法术。',
   pelt:'用来包裹白蜡长枪、双刃战斧的握柄。',fang:'可制成野人弩的卡齿和月牙匕首的柄饰。',plume:'挑出笔直的翎羽，用于三羽短弓和紫杉长弓。',carapace:'打磨后可以加固三叉戟和浪潮阔剑。',
   bearing:'转动时几乎听不见声音。用于弩和破岩重锤。',optic:'还能看清细小的刻线。用于卡宾枪和鹰眼步枪。',
   sealRing:'低温下依然柔韧。用于短管霰弹枪和双刃战斧。',hawser:'从起重装置上拆下的钢索。用于三叉戟和沉重船锚。',
   wolfBell:'铜铃里塞着一小团羊毛。拨开一点，响声就能传得很远。可摆放或出售。',
   barometer:'玻璃边缘泛着极光般的青色。表盘上有人用铅笔圈出了昨天的读数。可摆放或出售。',
   conch:'贝壳深处还嵌着几粒粉红色的沙。可摆放或出售。',
   portLamp:'灯底刻着一个七。提手磨得发亮，换过好几回灯芯。可摆放或出售。',
   scrap:'拆下来的旧齿轮和螺钉，攒成一堆可以卖给贸易站。',
   lacquer:'从旧设备上剥下的漆皮，颜色依然鲜亮，贸易站会收购。',
   wire:'绕得整整齐齐的旧线圈，成色不错，能卖些金币。',
   vase:'金线沿着瓶口描出一圈浪花。可在岛上摆放或出售。',
   whale:'一块翡翠雕出的鲸鱼，尾鳍薄得透光。可在岛上摆放或出售。',
   watch:'表壳镀着一层金，指针停在了风暴来临的时刻。可摆放或出售。',
   helmet:'结实的勘探头盔，戴上后受到的敌人攻击伤害降低 10%。',
   armor:'胸前缝着防护板，穿上后受到的敌人攻击伤害降低 20%。',
   canvasPack:'耐磨的帆布行囊，容量和减重都很均衡。',
   trailPack:'贴背的小包，装得少，减重效果好，适合携带沉重物资。',
   surveyPack:'科考队的大背包，格子充裕，装满前记得看看负重。'
 };
 for(const [k,target] of Object.entries(World.diagramTargets)){
   descriptions[k]=World.scrolls.includes(k)?
     '回岛使用卷轴可直接学会'+World.db[target]+'。'+World.skills[target].effect:
     '记录了'+World.db[target]+'的制作工艺。使用 1 张即可跳过前置，显示并解锁对应配方。'
 }
 for(const [k,kind] of Object.entries(World.saplings))descriptions[k]='种在空农田里并浇水，成熟后变成可采集的'+World.db[kind]+'，占用这格农田。';
 for(const [k,v] of Object.entries(World.fieldGoods)){
   item(k,1,1,v.auto?36:5,v.g,v.auto?'supply':'aid').quality=v.rank;
   descriptions[k]=v.description
 }
 for(const [k,def] of Object.entries(spec))def.description=World.partSources[k]?descriptions[k]+' 来源：'+World.partSources[k]+'。':descriptions[k];
 // Non-weapons use fixed ranks. Weapons roll once per instance (one roll per knife batch).
 const qualities=[
   {name:'普通',color:'#e2edf5',wait:.19,chance:55,damage:0,life:0},
   {name:'优良',color:'#70ef9f',wait:.23,chance:27,damage:20,life:30},
   {name:'稀有',color:'#66c4ff',wait:.31,chance:12,damage:50,life:75},
   {name:'史诗',color:'#d399ff',wait:.42,chance:5,damage:100,life:150},
   {name:'传说',color:'#ffd05c',wait:.56,chance:1,damage:200,life:300},
   {name:'专属',color:'#ff555c',wait:.7,chance:0,damage:0,life:0}
 ];
 const tiers=[
   'wood stone ironOre charcoal block seed spore snakeSeed snakeGrass herb turnip stoneArrow plume pelt scrap lacquer ammo canvasPack',
   'poisonPotion poisonStoneArrow fang carapace bearing sealRing hawser iron ingot wire wireSeed softWire fiber sulfurSeed sulfur powder med ironArrow shell book helmet elixir trailPack',
   'poisonIronArrow optic steel collector core brassKey pass lens castingCore magicCrystal castingUnit vigor manaPotion stoneSkin armor vase blastPlan surveyPack',
   'wolfBell conch blueprint '+World.scrolls.join(' ')+' whale wildCrossbowPlan longbowPlan fanbowPlan shellPlan rapierPlan daggerPlan spearPlan glaivePlan tridentPlan halberdPlan maulPlan macePlan greataxePlan anchorPlan',
   'barometer portLamp riflePlan greatswordPlan weatherLog portLog quarantineLog watch'
 ];
 tiers.forEach((list,rank)=>{
   for(const k of list.split(' '))spec[k].quality=rank
 });
 const gold=4,red=5;
 const startChances=[56,27,12,5,0],peakChances=[2,8,25,35,30];
 function qualityChances(level){
   if(level===undefined)return qualities.slice(0,gold+1).map(q=>q.chance);
   const t=Math.max(0,Math.min(World.maxForgeLevel,level))/World.maxForgeLevel;
   return peakChances.map((peak,i)=>Math.round((startChances[i]*(1-t)+peak*t)*100)/100)
 }
 function rollQuality(random=Math.random,level){
   let n=random()*100;
   for(const [rank,chance] of qualityChances(level).entries())if((n-=chance)<0)return rank;
   return level===0?gold-1:gold
 }
 const validQuality=(k,q)=>q===undefined||!!spec[k]?.stage&&
   (World.exclusiveWeapon(k)?q===red:Number.isInteger(q)&&q>=0&&q<=gold);
 const rank=(k,i)=>spec[k]?.stage?(World.exclusiveWeapon(k)?red:i?.quality??0):spec[k]?.quality;
 const quality=(k,i)=>qualities[rank(k,i)];
 function qualityLabel(k,i){
   const stage=spec[k]?.stage,name=quality(k,i)?.name;
   return stage?'第 '+stage+' 阶段 · '+(i||World.exclusiveWeapon(k)?name:'随机品质'):name||''
 }
 const sameStack=(a,b)=>a.k===b.k&&rank(a.k,a)===rank(b.k,b);
 const stackKey=i=>World.isKnife(i.k)?i.k+':'+rank(i.k,i):i.k;
 const maxLife=i=>{
   const max=spec[i?.k]?.maxDurability;
   return max&&Math.round(max*(100+(spec[i.k].stage?quality(i.k,i).life:0))/100)
 };
 const damageBonus=i=>spec[i?.k]?.stage?quality(i.k,i).damage:0;
 // Condition is independent of display quality. Keep existing saves valid.
 const weaponLife={sword:80,bow:100,dagger:100,mace:100,spear:100,gun:120,crossbow:120,saber:120,
   glaive:120,maul:120,greataxe:120,carbine:240,magicBook:150,staff:150,wildCrossbow:150,longbow:150,
   fanbow:150,shotgun:150,rapier:150,trident:150,halberd:150,anchor:150,rifle:180,greatsword:180};
 for(const k of World.weapons){
   spec[k].stage=1;
   spec[k].tags=World.weaponTags[k];
   if(World.isKnife(k))continue;
   spec[k].maxDurability=weaponLife[k]??80
 }
 const durability=i=>spec[i?.k]?.maxDurability ? i.durability??maxLife(i) : undefined;
 function initCondition(i,q=0){
   if(World.exclusiveWeapon(i.k))i.quality=red;
   else if(spec[i.k].stage)i.quality??=q;
   if(spec[i.k].maxDurability)i.durability??=maxLife(i);
   return i
 }
 function equipped(p,k,id){
   return p?.items.find(i=>i.k===k&&i.id===id)||p?.items.find(i=>i.k===k)
 }
 function selectWeapon(owner,p,k,id){
   const item=equipped(p,k,id);
   owner.weapon=item?.k||'unarmed';
   if(item)owner.weaponId=item.id;
   else delete owner.weaponId
 }
 function depositError(k,packKey){
   if(!packKey&&k==='sword')return '短剑只能在岛上入库';
   if(!packKey&&k==='sulfurSeed')return '硝磺草种子只能在岛上入库';
   return ''
 }
 function depositItems(pack,owner,box){
   const held=equipped(pack,owner.weapon,owner.weaponId);
   return pack.items.filter(i=>i!==held&&(box.warehouse||!depositError(i.k,box.packKey)))
 }
 const canStack=(p,k,item={k})=>spec[k].max>1&&p.items.some(i=>sameStack(i,item)&&i.n<spec[k].max);
 const gearSlots={head:'helmet',body:'armor'};
 const gearSlot=k=>Object.keys(gearSlots).find(slot=>gearSlots[slot]===k);
 const home=['pick','hoe','hammer','seed','water','carry'];
 const keys={belt:['5','6','7','8','9','X'],raidBelt:['1','2','3','4'],raidExtra:['5','6','7','8','9','0','X','Z']};
 const homeKey=(s,tool)=>keys.belt[(s.belt||home).indexOf(tool)];
 function raidSlots(s){
   const assigned=new Set();
   // Old saves allowed the preset buttons to be reordered. Strip that
   // layout only once, so a player can freely recreate it by hand.
   const legacy=!s.raidBeltVersion,auto=Array.isArray(s.raidAuto)?s.raidAuto:null;
   function read(group,preset){
     const a=Array.isArray(s[group])?s[group]:[];
     const wasPreset=legacy&&preset.every(k=>a.includes(k))&&
       (!auto||a.every((k,i)=>!World.armory[k]||auto.includes(keys[group][i])));
     return keys[group].map((key,i)=>{
       if(wasPreset||legacy&&auto?.includes(key))return null;
       const k=a[i];
       if(typeof k!=='string'||!Object.hasOwn(spec,k)||assigned.has(k))return null;
       assigned.add(k);
       return k
     })
   }
   s.raidBelt=read('raidBelt',['sword','gun','bow','med']);
   s.raidExtra=read('raidExtra',['saber','maul','spear','staff','elixir','vigor','stoneSkin','manaPotion']);
   if(legacy&&s.weapon==='sword'&&!s.raidBelt.some(Boolean)&&!s.raidExtra.some(Boolean))s.weapon='unarmed';
   if(s.raidCopies){
     const selected=Object.entries(s.raidCopies).filter(([k,id])=>assigned.has(k)&&spec[k].stage&&Number.isSafeInteger(id)&&id>0);
     s.raidCopies=Object.fromEntries(selected)
   }
   s.raidBeltVersion=1;
   delete s.raidAuto
 }
 const empty=(type='canvas')=>({type,next:1,items:[],gear:{}});
 const copy=p=>({...p,gear:{...p.gear},items:p.items.map(i=>({...i}))});
 const shape=({k,rot})=>{
   const {w,h}=spec[k];
   return rot?{w:h,h:w}:{w,h}
 };
 const area=(p,small)=>p.type==='box'?(p.nearbyRows?{w:box.w,h:p.nearbyRows}:p.warehouse?warehouse:packs[p.packType]||box):small?pocket:packs[p.type];
 const gearMass=p=>Object.values(p.gear||{}).reduce((n,k)=>n+spec[k].g,0);
 const mass=i=>i.n*spec[i.k].g;
 const grams=p=>p.items.reduce((n,i)=>n+mass(i),gearMass(p));
 // Only weight physically inside the equipped bag receives its reduction.
 const unitLoad=(p,k,small)=>spec[k].g*(small?100:100-(packs[p.type]?.relief||0));
 const load=p=>p.items.reduce((n,i)=>n+i.n*unitLoad(p,i.k,i.pocket),gearMass(p)*100)/100;
 const defense=(p,actor)=>(p?.gear?.head?10:0)+(p?.gear?.body?20:0)+(actor?.stoneSkin>0?30:0);
 const cells=(p,small)=>p.items.reduce((n,i)=>n+(small==null||!!i.pocket===small?spec[i.k].w*spec[i.k].h:0),0);
 const kg=n=>String(Math.ceil(n/10)/100);
 function totals(p){
   const result={};
   for(const i of p.items)result[i.k]=(result[i.k]||0)+i.n;
   for(const k of Object.values(p.gear||{}))result[k]=(result[k]||0)+1;
   return result
 }
 function fits(p,a,except){
   const {w,h}=shape(a),{x,y}=a,b=area(p,a.pocket);
   return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x+w<=b.w&&y+h<=b.h&&
     !p.items.some(i=>{
       if(i===except||!!i.pocket!==!!a.pocket)return false;
       const s=shape(i);
       return i.x<x+w&&x<i.x+s.w&&i.y<y+h&&y<i.y+s.h
     })
 }
 function valid(p,counts,container=false){
   if(p?.nearbyRows!==undefined&&(!container||p.warehouse||p.packType||!Number.isSafeInteger(p.nearbyRows)||p.nearbyRows<box.h||p.nearbyRows>4096))return false;
   if(p?.warehouse&&(!container||p.packType!==undefined||p.warehouse!==true))return false;
   if(p?.packType!==undefined&&(!container||!Object.hasOwn(packs,p.packType)||!packs[p.packType].key))return false;
   if(!p||(container?p.type!=='box':!Object.hasOwn(packs,p.type))||!Array.isArray(p.items)||
      p.items.length>(container?area(p).w*area(p).h:54)||!Number.isSafeInteger(p.next)||p.next<1||p.next>1e9)return false;
   if(p.gear!=null&&(typeof p.gear!=='object'||Array.isArray(p.gear)||
     Object.entries(p.gear).some(([slot,k])=>container||!Object.hasOwn(gearSlots,slot)||gearSlots[slot]!==k)))return false;
   const seen=new Set();
   for(const i of p.items){
     if(!i||typeof i.k!=='string'||!validAmount(i.k,i.n)||!Number.isSafeInteger(i.id)||i.id<1||i.id>=p.next||seen.has(i.id)||
        typeof i.rot!=='boolean'||
        (i.pocket!==undefined&&typeof i.pocket!=='boolean')||(container&&i.pocket))return false;
     if(!validQuality(i.k,i.quality))return false;
     if(i.durability!==undefined&&(!Number.isInteger(i.durability)||i.durability<1||
        !spec[i.k].maxDurability||i.durability>maxLife(i)))return false;
     // Only equipped packs and ground drops have an inventory.
     if(i.contents!==undefined)return false;
     seen.add(i.id)
   }
   if(p.items.some(i=>!fits(p,i,i))||!container&&load(p)>limit)return false;
   if(!counts)return true;
   const bag=totals(p);
   return Object.keys({...bag,...counts}).every(k=>(bag[k]||0)===(counts[k]||0))
 }
 function slot(p,i,small=false){
   const {w,h}=area(p,small);
   i.pocket=small;
   for(i.y=0;i.y<h;i.y++)for(i.x=0;i.x<w;i.x++)if(fits(p,i))return true;
   return false
 }
 function autoSlot(p,i,small=false){
   if(slot(p,i,small))return true;
   if(spec[i.k].w===spec[i.k].h)return false;
   i.rot=!i.rot;
   return slot(p,i,small)
 }
 const validAmount=(k,n)=>Object.hasOwn(spec,k)&&Number.isInteger(n)&&n>=1&&n<=spec[k].max;
 // A read-only projection of nearby drops. Never merge stacks from different
 // ground positions, even when the items have the same type.
 function nearbyGrid(items){
   const grid={...empty('box'),nearbyRows:box.h};
   let x=0,y=0,row=0;
   for(const i of items){
     const {w,h}=shape(i);
     if(x+w>box.w){x=0;y+=row;row=0}
     grid.items.push({...i,x,y});
     grid.next=Math.max(grid.next,i.id+1);
     x+=w;row=Math.max(row,h);
     grid.nearbyRows=Math.max(grid.nearbyRows,y+row)
   }
   return grid
 }
 function checked(p,more={}){
   return p.type!=='box'&&load(p)>limit?{error:'超出负重上限'}:{pack:p,...more}
 }
 // Shift-click fills partial stacks first. For moves within one pack, only
 // the difference between the two zones counts against the weight limit.
 function quickInsert(pack,k,n,sourceId,stackOnly=false,q=0){
   if(!validAmount(k,n))return {error:'物品无效'};
   const p=copy(pack),box=p.type==='box',source=p.items.find(i=>i.id===sourceId);
   if(sourceId!=null&&(!source||source.k!==k||source.n<n||box))return {error:'物品已变化'};
   if(source)q=source.quality??0;
   const zones=source?[!source.pocket]:box?[false]:[false,true];
   const origin=source?unitLoad(p,k,source.pocket):0;
   let free=box?Infinity:Math.round((limit-load(p))*100),left=n,heavy=false,target;
   function fill(i){
     const cost=unitLoad(p,k,i.pocket)-origin;
     const room=Math.min(left,spec[k].max-i.n);
     const amount=cost>0?Math.min(room,Math.floor(free/cost)):room;
     if(amount<room)heavy=true;
     if(amount>0)target=i;
     i.n+=amount;left-=amount;free-=amount*cost
   }
   for(const i of p.items)if(sameStack(i,{k,quality:q})&&zones.includes(!!i.pocket))fill(i);
   for(const small of zones){
     if(!left||stackOnly)break;
     const i={k,n:0,rot:false};
     if(!autoSlot(p,i,small))continue;
     fill(i);
     if(!i.n)continue;
     if(source&&!left&&source.n===n){
       // A complete move keeps the selected weapon or throwing stack's ID.
       Object.assign(source,i);
       return checked(p,{n,id:source.id})
     }
     i.id=p.next++;p.items.push(initCondition(i,q))
   }
   if(left===n)return {error:heavy?'超出负重上限':stackOnly?'没有可合并的物品堆':'连续空格不足'};
   if(source)take(p,k,n-left,source.id);
   // If the entire source merged, the last unit now lives in the target.
   return checked(p,spec[k].max===1||source?.n===0?{n,id:target.id}:{n:n-left})
 }
 function insert(pack,goods,q=0){
   const p=copy(pack);
   for(let [k,n] of Object.entries(goods)){
     if(!Object.hasOwn(spec,k)||!Number.isSafeInteger(n)||n<0)return {error:'物品无效'};
     const {max}=spec[k];
     // Stackable knives share one roll. Durable weapons each roll separately.
     const roll=spec[k].stage&&typeof q==='function'?q:null;
     const grade=roll&&max>1?roll():typeof q==='number'?q:0;
     for(const i of p.items)if(sameStack(i,{k,quality:grade})&&i.n<max){
       const take=Math.min(n,max-i.n);i.n+=take;n-=take;
       if(!n)break
     }
     while(n>0){
       const i={id:p.next++,k,n:Math.min(n,max),rot:false};
       if(!slot(p,i)&&(p.type==='box'||!slot(p,i,true)))return {error:'连续空格不足'};
       p.items.push(initCondition(i,roll&&max===1?roll():grade));n-=i.n
     }
   }
   return checked(p)
 }
 function place(pack,k,n,x,y,rot,small=false,q=0){
   if(!validAmount(k,n)||typeof rot!=='boolean'||
      typeof small!=='boolean'||small&&pack.type==='box')return {error:'物品无效'};
   const p=copy(pack),i={id:p.next++,k,n,x,y,rot,pocket:small};
   if(!fits(p,i))return {error:'这里放不下'};
   p.items.push(initCondition(i,q));
   return checked(p,{id:i.id,n})
 }
 function at(pack,x,y,small=false,except){
   return pack.items.find(i=>{
     const {w,h}=shape(i);
     return i.id!==except&&!!i.pocket===small&&x>=i.x&&x<i.x+w&&y>=i.y&&y<i.y+h
   })
 }
 function receive(pack,{k,n,x,y,rot,pocket:small=false},q=0){
   if(!validAmount(k,n)||
      !Number.isInteger(x)||!Number.isInteger(y)||typeof rot!=='boolean')return {error:'物品无效'};
   const hit=at(pack,x,y,small);
   if(!hit)return place(pack,k,n,x,y,rot,small,q);
   if(hit.k===k&&!sameStack(hit,{k,quality:q}))return {error:'不同品质无法堆叠'};
   if(hit.k!==k||spec[k].max===1)return {error:'格子已占用'};
   const amount=Math.min(n,spec[k].max-hit.n);
   if(!amount)return {error:'该组已满'};
   const p=copy(pack);
   p.items.find(i=>i.id===hit.id).n+=amount;
   return checked(p,{id:hit.id,n:amount,stack:hit})
 }
 function take(p,k,n=1,id,q){
   for(let j=p.items.length-1;j>=0&&n>0;j--){
     const i=p.items[j];
     if(i.k!==k||id!=null&&i.id!==id||q!=null&&rank(k,i)!==q)continue;
     const d=Math.min(n,i.n);
     i.n-=d;n-=d;
     if(!i.n)p.items.splice(j,1)
   }
   return n===0
 }
 function exchange(p,cost,goods,q=0){
   const next=copy(p);
   for(const [k,n] of Object.entries(cost))if(!take(next,k,n))return {error:'材料不足'};
   return insert(next,goods,q)
 }
 function move(pack,{id,x,y,rot,n,pocket:small=false}){
   const p=copy(pack),i=p.items.find(a=>a.id===id);
   if(!i||!Number.isInteger(n)||n<1||n>i.n||typeof rot!=='boolean'||typeof small!=='boolean'||
      !Number.isInteger(x)||!Number.isInteger(y)||small&&p.type==='box')return {error:'物品已变动'};
   const dest=at(p,x,y,small,id);
   if(dest&&dest.k===i.k&&spec[i.k].max>1){
     if(!sameStack(dest,i))return {error:'不同品质无法堆叠'};
     const d=Math.min(n,spec[i.k].max-dest.n);
     if(!d)return {error:'该组已满'};
     dest.n+=d;take(p,i.k,d,id);
     return checked(p,{id:dest.id,n:d,stack:dest})
   }
   const next={...i,n,x,y,rot,pocket:small},whole=n===i.n;
   if(!fits(p,next,whole?i:null))return {error:'这里放不下'};
   if(whole)Object.assign(i,next);
   else{i.n-=n;next.id=p.next++;p.items.push(next)}
   return checked(p,{id:next.id,n})
 }
 // Both copies are prepared before either side or the raid totals change.
 function transfer(from,to,op){
   const i=from.items.find(a=>a.id===op.id);
   if(!i||i.k!==op.k||op.n>i.n)return {error:'物资已变化'};
   if(i.contents!==undefined)return {error:emptyFirst};
   if(op.action==='wear'){
     const slot=gearSlot(i.k);
     if(!slot||to.type==='box'||from.type!=='box')return {error:'装备不匹配'};
     if(to.gear[slot])return {error:'已穿戴同类装备'};
     const next=copy(to),rest=copy(from);
     next.gear[slot]=i.k;
     take(rest,i.k,1,i.id);
     return checked(next,{rest,n:1})
   }
   const bagType=spec[i.k].packType;
   if(op.quick&&!op.stackOnly&&bagType&&to.type!=='box'){
     const result=collectBag(to,bagGrid(bagType));
     if(!result.pack)return result;
     const rest=copy(from);take(rest,i.k,1,i.id);
     return {...result,n:1,rest}
   }
   const result=op.quick?quickInsert(to,i.k,op.n,undefined,op.stackOnly,i.quality):receive(to,op,i.quality);
   if(!result.pack)return result;
   // Only copy wear from the source item. Neither client-supplied wear nor
   // the source inventory's ownership markers belong to the next container.
   if(spec[i.k].maxDurability)result.pack.items.find(a=>a.id===result.id).durability=durability(i);
   const rest=copy(from);
   take(rest,i.k,result.n,i.id);
   return {...result,rest}
 }
 function change(pack,type){
   if(!Object.hasOwn(packs,type))return {error:'背包无效'};
   const p=copy(pack);p.type=type;
   if(load(p)>limit)return {error:'换包后会超重'};
   if(p.items.every(i=>fits(p,i,i)))return {pack:p};
   const order=p.items.filter(i=>!i.pocket).sort((a,b)=>spec[b.k].w*spec[b.k].h-spec[a.k].w*spec[a.k].h);
   p.items=p.items.filter(i=>i.pocket);
   for(const i of order){
     if(!autoSlot(p,i))return {error:'新背包装不下'};
     p.items.push(i)
   }
   return {pack:p}
 }
 function bagGrid(packType){
   return {...empty('box'),packType}
 }
 function swapBag(pack,incoming,carriedId){
   const p=copy(pack),outgoing=p.type==='none'?null:bagGrid(p.type);
   if(carriedId!=null){
     const item=p.items.find(i=>i.id===carriedId);
     const type=spec[item?.k]?.packType;
     if(!type||!take(p,item.k,1,carriedId))return {error:'请选择背包'};
     incoming=bagGrid(type)
   }
   // Equipping another bag keeps all cargo. A ground bag may already
   // contain items, whose IDs must stay identifiable after rearranging.
   if(incoming){
     const ids=new Map();
     for(const i of incoming.items){
       ids.set(i.id,p.next);
       p.items.push({...i,id:p.next++})
     }
     let result=change(p,incoming.packType);
     if(result.error&&load({...p,type:incoming.packType})<=limit){
       // Consolidate split stacks only if preserving them did not fit.
       const partial=new Map();
       p.items=p.items.filter(i=>{
         const cap=spec[i.k].max;
         if(i.pocket||cap===1)return true;
         const stack=partial.get(stackKey(i));
         if(stack){
           const n=Math.min(cap-stack.n,i.n);
           stack.n+=n;i.n-=n
         }
         if(i.n)partial.set(stackKey(i),i);
         return i.n>0
       });
       result=change(p,incoming.packType)
     }
     if(result.error)return result;
     // Cargo has priority. Failing to stow the old empty bag only drops
     // that bag, never the cargo or the newly equipped pack.
     if(outgoing){
       const stored=collectBag(result.pack,outgoing);
       if(stored.pack)return {pack:stored.pack,ids,outgoing:null}
     }
     return {...result,outgoing,ids}
   }
   // Unequipping without a replacement places the loaded bag on the ground.
   if(outgoing){
     outgoing.next=p.next;
     outgoing.items=p.items.filter(i=>!i.pocket)
   }
   p.items=p.items.filter(i=>i.pocket);
   p.type='none';
   return checked(p,{outgoing})
 }
 const emptyFirst='请先取出包内所有物品，再收纳背包';
 function collectBag(pack,grid){
   if(grid.items.length)return {error:emptyFirst};
   const k=packs[grid.packType].key;
   let result=quickInsert(pack,k,1);
   if(!result.pack&&pack.type!=='none'){
     // If scattered gaps block a large pack, consolidate the main grid
     // without touching pocket positions, item identity or stack counts.
     const p=copy(pack),id=p.next++;
     p.items.push({id,k,n:1,x:-1,y:-1,rot:false,pocket:false});
     result=change(p,p.type);
     if(result.pack)result.id=id
   }
   return result
 }
 function wear(pack,slot,id,position){
   if(!Object.hasOwn(gearSlots,slot))return {error:'无效装备槽'};
   const p=copy(pack),k=gearSlots[slot];
   if(id!=null){
     if(p.gear[slot]||!take(p,k,1,id))return {error:'装备不匹配'};
     p.gear[slot]=k;
     return checked(p)
   }
   if(!p.gear[slot])return {error:'未装备'};
   delete p.gear[slot];
   if(position)return place(p,k,1,position.x,position.y,position.rot,position.pocket);
   const result=quickInsert(p,k,1);
   return result.pack?result:{pack:p,drop:k}
 }
 function prepare(s){
   const belt=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(k=>a.includes(k))?a:[...b];
   s.belt=belt(s.belt?.filter?.(k=>home.includes(k)),home);
   raidSlots(s);
   const first=!s.pack;
   if(first&&!s.bag.sword)s.bag.sword=1;
   if(!valid(s.pack,s.bag)){
     s.pack=empty();
     if(first){
       for(const k of ['sword','med','ammo']){
         if(!s.bag[k])continue;
         const n=Math.min(s.bag[k],spec[k].max);
         const result=place(s.pack,k,n,{sword:0,med:3,ammo:4}[k],0,false,true);
         if(result.pack)s.pack=result.pack
       }
     }
     const reserved=totals(s.pack);
     for(const k of new Set(['sword',s.weapon,'med','ammo','pass','brassKey',...Object.keys(s.bag)])){
       if(!s.bag[k]||!Object.hasOwn(spec,k))continue;
       let n=s.bag[k]-(reserved[k]||0);
       while(n){
         const count=Math.min(n,spec[k].max);
         const result=insert(s.pack,{[k]:count});
         if(!result.pack)break;
         s.pack=result.pack;n-=count
       }
       if(n)throw Error('背包容量不足');
     }
   }
   s.pack.gear??={};
   for(const i of s.pack.items)initCondition(i);
   selectWeapon(s,s.pack,s.weapon,s.weaponId);
   return s
 }
 return {packs,pocket,box,warehouse,storeGrid,nearbyGrid,spec,qualities,gold,red,qualityChances,quality,qualityLabel,rank,validQuality,rollQuality,damageBonus,maxLife,sameStack,stackKey,durability,equipped,selectWeapon,depositError,depositItems,canStack,gearSlots,gearSlot,limit,home,homeKey,keys,empty,copy,shape,area,mass,grams,load,defense,cells,kg,totals,valid,insert,quickInsert,place,receive,exchange,take,move,transfer,change,bagGrid,swapBag,collectBag,wear,prepare};
})();
