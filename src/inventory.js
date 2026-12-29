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
 item('bread',1,1,8,180,'food');
 item('dish',1,1,1,250,'food').quality=0;
 for(const k of World.arrowOrder)if(k!=='blastArrow')item(k,1,1,36,World.arrows[k]===4?25:35,'supply');
 for(const k of World.diagrams)item(k,1,1,5,40,'rare');
 for(const k of World.accessoryPlans)spec[k].quality=World.accessories[World.diagramTargets[k]].boss?4:3;
 for(const [k,a] of Object.entries(World.accessories))item(k,1,1,1,80,'accessory').stage=a.stage||1;
 item('goldChart',1,1,5,40,'rare').quality=4;
 item('goldIngot',1,1,15,250,'material').quality=3;
 item('cursedGold',1,1,30,120,'material').quality=2;
 item('snakeSeed',1,1,20,10,'nature');
 item('snakeGrass',1,1,15,40,'nature');
 item('cottonSeed',1,1,20,10,'nature');
 item('cotton',1,1,20,50,'material');
 item('wheatSeed',1,1,20,10,'nature');
 item('cabbageSeed',1,1,20,10,'nature');
 item('soybeanSeed',1,1,20,10,'nature');
 item('soybean',1,1,20,100,'nature');
 item('soyMilk',1,1,20,300,'material');
 item('soyMeal',1,1,20,75,'material');
 item('wheat',1,1,20,100,'nature');
 item('flour',1,1,20,100,'material');
 item('wireSeed',1,1,20,10,'nature');
 item('softWire',1,1,15,50,'nature');
 item('fiber',1,1,15,100,'material');
 item('charcoal',1,1,20,100,'material');
 item('steel',1,1,15,400,'material');
 item('collector',2,1,1,1200,'supply');
 spec.collector.maxDurability=30;
 item('ammo',1,1,30,20,'supply');
 item('shell',1,1,20,40,'supply');
 item('powder',1,1,20,80,'material');
 item('sulfurSeed',1,1,20,10,'nature');
 item('sulfur',1,1,20,70,'material');
 item('med',1,1,1,150,'aid').maxDurability=World.salve.capacity;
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
 // The old fixed grade is only a fallback for copies without a stored roll.
 function gear(k,slot,g,defense,legacyQuality,maxDurability){
   Object.assign(item(k,2,slot==='head'?2:3,1,g,'gear'),{slot,defense,quality:legacyQuality,maxDurability})
 }
 gear('helmet','head',850,1,1,60);
 gear('armor','body',2600,2,2,90);
 const gearLifeCaps={ironHelmet:90,ironArmor:135,steelHelmet:120,steelArmor:180};
 for(const [k,piece] of Object.entries(World.forgedGear))gear(k,piece.slot,piece.g,piece.defense,piece.legacyQuality,gearLifeCaps[k]);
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
   iron:'敲打成片的熟铁，适合锻造武器和加固建筑，也能在高炉中代替铁矿。',
   goldIngot:'沉甸甸的纯金锭。制作时，巫诅之金可以等量代替金锭。',
   cursedGold:'黄金诅咒留下的凝块，价值 0 金币。合成时优先用它代替金锭，1 块抵 1 锭。',
   charcoal:'木材烧成的黑炭。往高炉里添一份，就能配两份铁矿炼钢。',
   steel:'从高炉炼出的精钢，用来锻造刀剑、头盔和胸甲。',
   collector:'随身携带，远征时靠近树木、石块或矿石按 F 采集。每次采完消耗 1 点耐久。',
   core:'从旧机器里拆下的精密部件，能用来建造枪械厂和附魔台。',
   brassKey:'能打开雪松哨站的军械库和落叶林场的封存木场。',
   pass:'印有港务处的旧章，凭它能打开青苔旧港的船坞南门。',
   blueprint:'军械库保管员留下的安全手册。在木屋科技树解锁枪械厂时消耗 1 本。',
   blastPlan:'书页边写满了炉温和配料笔记。在木屋科技树解锁高炉时消耗 1 本。',
   lens:'船坞里找到的厚镜片，能把阳光聚在一起。在木屋科技树中用于解锁温室。',
   portLog:'典狱长封存的白鸥号航线图。带回家园，在灯塔与风暴档案拼合。',quarantineLog:'港务大楼的交班记录。最后七页已被撕去。病人离开海水后，疼痛明显减轻。但增生速度似乎更快了。',
   goldChart:'描着金色尖塔与进港时的潮位。带回家园，在灯塔的航线科技树提交一张，永久开通黄金乡。',
   weatherLog:'研究院封存的等压线图，标出了安全航道。带回家园，在灯塔与封存航线图拼合。',
   seed:'埋进翻好的菜地，浇过水就能长出白萝卜。',
   spore:'细小的心心草种子。播种浇水后，能收获炼药用的心心草。',
   snakeSeed:'普通贸易站随机上架。每株收获 2 份蛇舌草，返还 1 颗种子。',
   snakeGrass:'细长的叶尖像分叉的蛇信。可在炼药桌研究和调配剧毒药水。',
   cottonSeed:'普通贸易站随机上架。播种浇水后，每株可收获 2 份棉花和 1 颗种子。',
   cotton:'从棉桃里摘出的白絮，铁匠用它给铁甲、精钢甲和头盔做内衬。',
   wheatSeed:'普通贸易站随机上架。播种浇水后，每株可收获 2 份小麦和 1 颗种子。',
   cabbageSeed:'普通贸易站随机上架。播种浇水后，每株可收获 2 份白菜和 1 颗种子。',
   soybeanSeed:'普通贸易站随机上架。播种浇水后，每株可收获 2 份大豆和 1 颗种子。',
   soybean:'每份生大豆加 1 壶清水，在磨盘磨成豆浆。也可以先用烤箱烤熟，再用磨盘榨油。',
   soyMilk:'用生大豆和清水磨成的豆浆。与一份盐放进煮锅，加热搅拌做成豆腐。',
   soyMeal:'烤大豆榨油后留下的豆粕，可以在普通贸易站出售。',
   wheat:'一束晒干的金黄麦穗，饱满的麦粒带着淡淡的谷香。',
   flour:'用磨盘将小麦磨成的细粉。',
   poisonPotion:'可在铁匠铺研究和制作淬毒飞刀、淬毒铁箭和淬毒石箭。饮用后自己'+World.poisonText,
   poisonKnife:'每次投出消耗 1 把。再次命中会刷新中毒时间，毒伤不叠加。',
   poisonStoneArrow:'弓弩通用，物理伤害 +4。命中使目标中毒，再次命中刷新时间。',
   poisonIronArrow:'弓弩通用，物理伤害 +10。命中使目标中毒，再次命中刷新时间。',
   turnip:'清甜多汁的白萝卜，可用于强身，也能调配生命和活力药水。',
   herb:'叶片像一颗心，能用来炼药或制作魔法书。大涨潮时，也能从肉蕊花中采到。',
   wireSeed:'长出的棉絮带有金属光泽。收获细软钢丝时还会返还种子。',
   softWire:'从钢丝棉里抽出的细丝，可在铁匠铺编成硬化纤维。',
   fiber:'用细软钢丝编成的弓弦材料，能承受强弓劲弩的拉力。',
   sulfurSeed:'有「草药商」效果的普通贸易站有机会出售。每株收获 2 份硝磺，收割后不返还种子。',
   sulfur:'从硝磺草中采得的黄色粉末，可在枪械厂研究和制作火药。',
   powder:'枪械厂制作弹丸和霰弹的原料。',
   bread:'花 2 秒吃完后，体力上限增加 '+World.breadBonus+' 点，持续到死亡，效果不叠加。也可以切片，或再次送入烤箱烤干，碾成面包糠。',
   dish:'吃完后获得料理效果，持续到死亡。新料理会替换原有效果。',
   med:'每罐有 '+World.salve.capacity+' 点药量。涂抹时逐渐恢复生命，可随时停手，剩下的留着下次用。',
   elixir:'带着白萝卜甜味的药水。饮用时在 4 秒内逐渐恢复 80 点生命。',
   vigor:'饮用时在 3 秒内逐渐回满体力。',
   stoneSkin:World.skills.stoneSkin.effect,
   manaPotion:'用心心草和种子调制的药水。饮用时在 3 秒内逐渐恢复 '+World.mana.potion+' 点魔力。',
   book:'一本空白的装订册。带到附魔台，能制成魔法书。',
   castingCore:'仍有微光闪烁的机械核心，可在附魔台加工成施术单元。',
   castingUnit:'封装在铁片里的施术核心，用来研究简易法杖。',
   magicCrystal:'偶尔在铁矿中发现，鸣灯水母和肉蕊花体内也有结晶。可用于制作入门法师印章、奢华吊坠等饰品。',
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
   wolfBell:'铜铃里塞着一小团羊毛。拨开一点，响声就能传得很远。',
   barometer:'玻璃边缘泛着极光般的青色。表盘上有人用铅笔圈出了昨天的读数。',
   conch:'贝壳深处还嵌着几粒粉红色的沙。',
   portLamp:'灯底刻着一个七。提手磨得发亮，换过好几回灯芯。',
   scrap:'拆下来的旧齿轮和螺钉，可用于制作小刀胸挂。',
   lacquer:'从旧设备上剥下的鲜亮漆皮，可用于制作最后一班船票和奢华吊坠。',
   wire:'绕得整整齐齐的旧线圈。可用于研究饰品装配桌，制作旋钮鞋带、疾走鞋等饰品。',
   helmet:'结实的勘探头盔，基础减伤 '+spec.helmet.defense+' 点。',
   armor:'胸前缝着防护板，基础减伤 '+spec.armor.defense+' 点。',
   canvasPack:'耐磨的帆布行囊，容量和减重都很均衡。',
   trailPack:'贴背的小包，装得少，减重效果好，适合携带沉重物资。',
   surveyPack:'科考队的大背包，格子充裕，装满前记得看看负重。'
 };
 for(const [k,target] of Object.entries(World.diagramTargets)){
   descriptions[k]=World.scrolls.includes(k)?
     '回岛使用卷轴可直接学会'+World.db[target]+'。'+World.skills[target].effect:
     World.isAccessory(target)?'使用后学会制作'+World.db[target]+'，可在饰品装配桌制作并强化其配方。':
     '记录了'+World.db[target]+'的制作工艺。使用 1 张即可跳过前置，显示并解锁对应配方。'
 }
 for(const [k,v] of Object.entries(World.accessories))descriptions[k]=v.description;
 for(const [k,kind] of Object.entries(World.saplings))descriptions[k]='种在空农田里并浇水，成熟后变成可采集的'+World.db[kind]+'，占用这格农田。';
 for(const [k,a] of Object.entries(World.tradeArt)){
   item(k,a.w,a.h,1,a.g,'rare').quality=a.quality;
   descriptions[k]=a.description
 }
 for(const k of Object.keys(World.forgedGear))descriptions[k]=World.skills[k].effect;
 for(const k of World.collectibles)descriptions[k]+='可摆放或出售。';
 for(const [k,v] of Object.entries(World.foodGoods)){
   item(k,1,1,20,v.g,'material').quality=0;
   descriptions[k]=v.text
 }
 for(const [k,f] of Object.entries(window.Fish?.species||{})){
   item(k,1,1,1,f.light,'fish').quality=f.quality;
   const meals=window.Cooking?.next(k).map(Cooking.label)||[];
   descriptions[k]=f.text+(meals.length?'可做'+meals.join('、')+'。':'')+'可在普通贸易站按大小出售。'
 }
 const isFish=k=>spec[k]?.group==='fish';
 const validCatch=(k,i)=>isFish(k)?Fish.valid(k,i):i?.mm===undefined&&i?.g===undefined;
 // A specific copy is tracked across both players' packs during expeditions.
 const uniqueItem=k=>spec[k].maxDurability||World.isAccessory(k)||k==='dish'||isFish(k);
 const prepared={
   wetFlour:[180,'清水刚渗入面粉，放到砧板台上推揉成团。'],
   eggFlour:[160,'蛋液裹着面粉，在砧板台上揉成金黄的鸡蛋面团。'],
   dough:[180,'揉好的面团，可以直接烘烤、擀成面饼或用菜刀切成面剂子。'],
   eggDough:[160,'带着蛋香的面团，可以烤面包、擀成鸡蛋面饼或切成面剂子。'],
   doughPortions:[170,'切成小块的面团。直接烤成小面包，或用擀面杖擀成圆圆的小面饼。'],
   smallSheet:[170,'擀圆的饺子皮。任选一种或两种糜做馅，捏紧两边包成生水饺。'],
   cabbageSlices:[250,'切好的白菜丝，和面条一起下锅，还可以加生猪肉片。'],
   doughSheet:[180,'整团擀开的面饼。取一两种糜包成生包子，也可以切面条、做夹心面包或苹果派。'],
   eggSheet:[160,'整团擀开的鸡蛋面饼。取一两种糜包成生包子，也可以切面条、做夹心面包或苹果派。'],
   appleSlices:[150,'带着红果皮的苹果片，可以包进派皮、拌入蜂蜜熬酱，或铺在布丁糊、猪排上。'],
   porkSlices:[260,'从猪排上切下的生肉片，和番茄片或白菜丝、生面条一起下锅煮。'],
   tunaSteaks:[320,'切好的金枪鱼排，放进烤箱烤到表面焦香。'],
   squidRings:[180,'可以直接烤，或配对虾和番茄片做海鲜煲。要油炸，先在砧板台用面粉和面包糠裹好。'],
   codFillets:[260,'在砧板台裹粉后再下锅油炸。裹粉时可以加一份面包糠，炸出的外皮更酥脆。'],
   flouredCod:[280,'裹了薄薄一层面粉的鳕鱼排。与食用油一起放进煮锅油炸。'],
   breadedCod:[310,'鳕鱼排外裹着面包糠。与食用油一起放入煮锅，炸到金黄酥脆。'],
   breadedSquid:[220,'裹好面粉和面包糠的鱿鱼圈。与食用油一起放进煮锅油炸。'],
   roastedSoybeans:[95,'将大豆放进烤箱烤熟。放入磨盘，每份可榨出 1 份食用油和 1 份豆粕。'],
   tofu:[250,'豆浆加盐煮成的豆腐。放上砧板台，粗切成块，也可以剁成豆腐糜。'],
   tofuCubes:[250,'与番茄片、白菜丝或猪肉糜一起煮，配对虾和鸡蛋做羹，或加食用油炸至金黄。'],
   dryBread:[140,'烤到水分散尽的面包，在砧板台上用擀面杖碾碎就能得到面包糠。'],
   breadCrumbs:[140,'烤干面包碾出的碎屑，在砧板台裹到鱼排或鱿鱼圈上。炸鱿鱼圈必需，炸鳕鱼排可选。品质越高，料理评分加成越多。'],
   applePorkPrep:[410,'铺好苹果片的生猪排，放进烤箱一起烤熟。'],
   appleMash:[250,'拌入蜂蜜的苹果泥，放进煮锅熬成苹果酱。'],
   applePuddingMix:[590,'吸饱蛋奶液的面包上铺了一层苹果片，送进烤箱就能做成苹果面包布丁。'],
   rawApplePie:[320,'派皮裹着新鲜苹果片，放进烤箱烤熟。'],
   butterDough:[260,'面饼裹住了黄油，放进烤箱就能烤出黄油面包。'],
   cutNoodles:[170,'刚切好的面条，可以直接下锅煮，也可以加入番茄片一起煮。'],
   wideStrips:[170,'宽切的面带，单独煮成手切宽面，搭配番茄片可以做番茄面。'],
   fineStrips:[170,'纤细的生面条，单独煮成手切细面，也适合配番茄片下锅。'],
   tomatoSlices:[150,'鲜红多汁的番茄片，可以拌沙拉、调汤底，或和生面条一起煮。'],
   breadSlices:[180,'切好的面包片，可以抹果酱、夹沙拉或烤猪排，搭配炸鳕鱼排做汉堡，也可以烤干碾成面包糠。'],
   cheeseDough:[270,'面团里包着奶酪，送进烤箱烤到表皮金黄。'],
   cheeseSlice:[360,'面包片抹上了黄油和奶酪，放进烤箱焗香。'],
   puddingMix:[440,'面包片吸饱了牛奶和蛋液，可以直接烤，也可以先在砧板台铺上苹果片。'],
   strawberryMash:[180,'拌入蜂蜜的草莓果泥，下锅熬成草莓酱。'],
   blueberryMash:[180,'拌入蜂蜜的蓝莓果泥，下锅熬成蓝莓酱。'],
   tomatoBase:[430,'番茄片拌入牛奶和黄油，煮开后就是番茄浓汤。']
 };
 for(const {source,mince,name} of window.Cooking?.fillings||[]){
   const grams={porkChop:260,tomato:150,cabbage:250,goldenTuna:320,cod:260,squid:180,tofu:250}[source];
   prepared[mince]=[grams,'剁细的'+name+'。配整张面饼包包子，配小面饼包水饺，可再搭配另一种糜。']
 }
 if(prepared.tofuMince)prepared.tofuMince[1]+='也可加猪肉糜和鸡蛋烤成豆腐肉饼。';
 for(const {variants} of Object.values(window.Cooking?.presets||{})){
   for(const {minces,raw} of variants){
     const bun=Cooking.isRawBun(raw),sheet=bun?'doughSheet':'smallSheet';
     const grams=minces.reduce((sum,k)=>sum+prepared[k][0],prepared[sheet][0]);
     const filling=minces.map(k=>World.db[k]).join('和');
     prepared[raw]=[grams,bun?'整张面皮包入'+filling+'，放进烤箱烤至金黄。':
       '小面饼包入'+filling+'，放进灶台上的煮锅煮熟。']
   }
 }
 for(const k of Object.keys(window.Cooking?.intermediates||{})){
   const [g,text]=prepared[k];
   item(k,1,1,20,g,'material').quality=0;
   descriptions[k]=text
 }
 for(const [k,v] of Object.entries(World.fieldGoods)){
   const def=item(k,1,1,v.maxDurability?1:v.auto?36:5,v.g,v.auto?'supply':'aid');
   def.quality=v.rank;
   if(v.maxDurability)def.maxDurability=v.maxDurability;
   descriptions[k]=v.description
 }
 for(const [k,def] of Object.entries(spec))def.description=World.partSources[k]?descriptions[k]+' 来源：'+World.partSources[k]+'。':descriptions[k];
 // Weapons, armour and accessories roll once per instance (one roll per knife batch).
 // Seconds spent scanning this stack and playing its reveal effect, respectively.
 const qualities=[
   {name:'普通',color:'#e2edf5',wait:.15,glow:.29,chance:55,damage:0,life:0},
   {name:'优良',color:'#70ef9f',wait:.24,glow:.33,chance:27,damage:20,life:30},
   {name:'稀有',color:'#66c4ff',wait:.36,glow:.41,chance:12,damage:50,life:75},
   {name:'史诗',color:'#d399ff',wait:.52,glow:.52,chance:5,damage:100,life:150},
   {name:'传说',color:'#ffd05c',wait:.74,glow:.66,chance:1,damage:200,life:300},
   {name:'专属',color:'#ff555c',wait:.98,glow:.8,chance:0,damage:0,life:0}
 ];
 const tiers=[
   'wood stone ironOre charcoal block seed spore snakeSeed snakeGrass cottonSeed cotton wheatSeed wheat cabbageSeed soybeanSeed soybean soyMilk soyMeal flour bread herb turnip stoneArrow plume pelt scrap lacquer ammo canvasPack',
   'poisonPotion poisonStoneArrow fang carapace bearing sealRing hawser iron wire wireSeed softWire fiber sulfurSeed sulfur powder med ironArrow shell book elixir trailPack',
   'poisonIronArrow optic steel collector core brassKey pass lens castingCore magicCrystal castingUnit vigor manaPotion stoneSkin blastPlan surveyPack',
   'wolfBell conch blueprint '+World.scrolls.join(' ')+' wildCrossbowPlan longbowPlan fanbowPlan shellPlan rapierPlan daggerPlan spearPlan glaivePlan tridentPlan halberdPlan maulPlan macePlan greataxePlan anchorPlan',
   'barometer portLamp riflePlan greatswordPlan weatherLog portLog quarantineLog'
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
 // Accessories have grades too, but are forged with their own affixes.
 const rolledEquipment=k=>World.weapons.includes(k)||!!gearSlot(k);
 const graded=k=>!!(spec[k]?.stage||spec[k]?.slot);
 // Roasted beans are a uniform mill input. Cancelled orders refund them by quantity.
 const preparedFood=k=>k!=='roastedSoybeans'&&Object.hasOwn(prepared,k);
 const validQuality=(k,q)=>q===undefined||(preparedFood(k)?[0,1,2].includes(q):graded(k)&&
   (World.exclusiveWeapon(k)?q===red:Number.isInteger(q)&&q>=0&&q<=gold));
 const validSheet=(k,i)=>i?.thickness===undefined||
   window.Cooking?.hasCrust(k)&&[1,2,3].includes(i.thickness)&&validQuality(k,i.quality);
 // These values describe separate steps. Omitted water is the standard
 // amount, and ordinary breadcrumbs need no extra field on the stack.
 const hasPreparation=i=>i?.thickness!==undefined||i?.crumbQuality!==undefined||i?.waterLevel!==undefined;
 const validPreparation=(k,i)=>validSheet(k,i)&&
   (i?.crumbQuality===undefined||window.Cooking?.isBreaded(k)&&[1,2].includes(i.crumbQuality))&&
   (i?.waterLevel===undefined||window.Cooking?.holdsWater(k)&&Number.isInteger(i.waterLevel)&&i.waterLevel>=1&&i.waterLevel<=200)&&
   (!preparedFood(k)||validQuality(k,typeof i==='number'?i:i?.quality));
 function preparation(i){
   const fields={};
   if(i?.thickness)fields.thickness=i.thickness;
   if(i?.crumbQuality)fields.crumbQuality=i.crumbQuality;
   if(i?.waterLevel&&i.waterLevel!==100)fields.waterLevel=i.waterLevel;
   return fields
 }
 const samePreparation=(a,b)=>a?.thickness===b?.thickness&&a?.crumbQuality===b?.crumbQuality&&
   (a?.waterLevel??100)===(b?.waterLevel??100);
 // Signed, final values travel with the item. The star marks which line was
 // doubled, even if its magnitude is also a valid unboosted value.
 const accessorySlots=['acc1','acc2','acc3','acc4','acc5','acc6'];
 const accessorySlot=(p,k)=>accessorySlots.find(slot=>p.accessories?.[slot]?.k===k)||
   accessorySlots.find(slot=>!p.accessories?.[slot]);
 const affixCount=[0,1,2,3,3],corrosionChance=.15;
 function rollAccessory(k,quality=0,random=Math.random){
   if(!World.isAccessory(k)||!validQuality(k,quality))throw Error('无效的饰品或品质');
   const pool=Object.keys(World.affixes),affixes=[],size=affixCount[quality];
   const star=quality===gold?Math.floor(random()*size):-1;
   for(let index=0;index<size;index++){
     const [stat]=pool.splice(Math.floor(random()*pool.length),1);
     const {min,max}=World.affixes[stat],step=stat==='load'?100:1;
     const amount=min+Math.floor(random()*(1+(max-min)/step))*step;
     const line={stat,value:random()<corrosionChance?-amount:amount};
     if(index===star){line.boost=true;line.value*=2}
     affixes.push(line)
   }
   return {k,n:1,quality,affixes}
 }
 function validAccessory(i){
   if(!i||typeof i.k!=='string'||!World.isAccessory(i.k)||i.n!==1||i.durability!==undefined||hasPreparation(i)||
      !Number.isInteger(i.quality)||!validQuality(i.k,i.quality)||!Array.isArray(i.affixes)||
      i.affixes.length!==affixCount[i.quality])return false;
   const seen=new Set();
   let stars=0;
   for(const line of i.affixes){
     if(!line||typeof line.stat!=='string'||!Object.hasOwn(World.affixes,line.stat)||seen.has(line.stat)||
        line.boost!==undefined&&line.boost!==true||!Number.isInteger(line.value))return false;
     const {stat,value,boost}=line,{min,max}=World.affixes[stat];
     const n=Math.abs(value)/(boost?2:1);
     if(!Number.isInteger(n)||n<min||n>max||stat==='load'&&n%100)return false;
     if(boost)stars++;
     seen.add(stat)
   }
   return stars===Number(i.quality===gold)
 }
 const copyAffixes=i=>i.affixes.map(line=>({...line}));
 const validSource=(k,q)=>typeof q==='number'?validQuality(k,q):q?.k===k&&validAccessory(q);
 const rank=(k,i)=>k==='dish'?i?.dish?.quality??0:preparedFood(k)&&window.Cooking?.isSheet(k)?0:
   graded(k)||preparedFood(k)?(World.exclusiveWeapon(k)?red:i?.quality??spec[k].quality??0):spec[k]?.quality;
 const itemSource=i=>World.isAccessory(i.k)||i.k==='dish'||isFish(i.k)||hasPreparation(i)?i:rank(i.k,i);
 const quality=(k,i)=>qualities[rank(k,i)];
 function qualityLabel(k,i){
   const stage=spec[k]?.stage,name=quality(k,i)?.name;
   if(spec[k]?.slot&&!i)return '随机品质';
   return stage?'第 '+stage+' 阶段 · '+(i||World.exclusiveWeapon(k)?name:'随机品质'):name||''
 }
 // Ignore obsolete rolling grades. A filled pastry still retains the
 // preparation of its filling separately from its wrapper thickness.
 const sameStack=(a,b)=>a.k===b.k&&samePreparation(a,b)&&rank(a.k,a)===rank(b.k,b);
 function stackKey(i){
   if(!World.isKnife(i.k)&&!preparedFood(i.k))return i.k;
   let key=i.k+':'+rank(i.k,i);
   if(i.thickness)key+=':'+i.thickness;
   if(i.crumbQuality)key+=':c'+i.crumbQuality;
   if(i.waterLevel&&i.waterLevel!==100)key+=':w'+i.waterLevel;
   return key
 }
 const stackInfo=(k,q)=>({k,quality:typeof q==='number'?q:q?.quality,...preparation(q)});
 const stackError=(a,b)=>a.thickness!==b.thickness?'不同厚度无法堆叠':
   a.crumbQuality!==b.crumbQuality?'面包糠品质不同，无法堆叠':
   (a.waterLevel??100)!==(b.waterLevel??100)?'用水量不同，无法堆叠':
   preparedFood(a.k)?'加工状态不同，无法堆叠':'不同品质无法堆叠';
 const maxLife=i=>{
   const max=spec[i?.k]?.maxDurability;
   return max&&Math.round(max*(100+(graded(i.k)?quality(i.k,i).life:0))/100)
 };
 const damageBonus=i=>spec[i?.k]?.group==='weapon'?quality(i.k,i).damage:0;
 // Base wear limits before the per-copy grade bonus.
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
 // Compute whole repair points from the cumulative wear of this box.
 // Stopping after each point must cost exactly as much as one continuous use.
 function repairPlan(kit,target,limit=Infinity){
   const rate=[100,85,70,55,40,25][rank(target.k,target)];
   const spent=maxLife(kit)-durability(kit);
   const given=Math.floor(spent*rate/100);
   const amount=Math.min(limit,maxLife(target)-durability(target),rate-given);
   const cost=amount>0?Math.ceil((given+amount)*100/rate)-spent:0;
   return {rate,amount,cost,duration:2+.06*cost}
 }
 function initCondition(i,q=rank(i.k,i)){
   if(preparedFood(i.k)&&q&&typeof q==='object'){
     Object.assign(i,preparation(q));q=q.quality
   }
   if(i.waterLevel===100)delete i.waterLevel;
   if(preparedFood(i.k)&&window.Cooking?.isSheet(i.k))delete i.quality;
   else if(i.k==='dish')i.dish??=copyDish(q.dish);
   else if(isFish(i.k)){i.mm??=q.mm;i.g??=q.g}
   else if(World.isAccessory(i.k)){
     if(!i.affixes){
       const source=typeof q==='number'?rollAccessory(i.k,q):q;
       i.quality=source.quality;i.affixes=copyAffixes(source)
     }
   }else if(World.exclusiveWeapon(i.k))i.quality=red;
   else if(graded(i.k)||preparedFood(i.k)&&q)i.quality??=q;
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
 const gearSlots={head:'helmet',body:'armor'}; // Default icons for empty slots.
 const gearSlot=k=>typeof k==='string'?spec[k]?.slot:undefined;
 // Preserve the string slot IDs used by rendering and pre-condition saves.
 // Zero means a broken, repairable piece. A missing condition means full.
 function gearLife(p,slot){
   const k=p?.gear?.[slot];
   return k?p.gearDurability?.[slot]??maxLife({k,quality:p.gearQuality?.[slot]}):0
 }
 function setGearLife(p,slot,value){
   const k=p?.gear?.[slot];
   if(!k||!Number.isInteger(value)||value<0||value>maxLife({k,quality:p.gearQuality?.[slot]}))return false;
   (p.gearDurability??={})[slot]=value;
   return true
 }
 function gearItem(p,slot){
   const k=p?.gear?.[slot],shared=p?.gearShared?.[slot];
   if(k)return {k,quality:p.gearQuality?.[slot]??rank(k),durability:gearLife(p,slot),...(shared?{shared}:{})}
 }
 function putGear(p,slot,i){
   delete p.gear[slot];
   delete p.gearQuality?.[slot];
   delete p.gearDurability?.[slot];
   delete p.gearShared?.[slot];
   if(i){
     p.gear[slot]=i.k;
     (p.gearQuality??={})[slot]=rank(i.k,i);
     setGearLife(p,slot,durability(i));
     if(i.shared)(p.gearShared??={})[slot]=i.shared
   }
 }
 const validCondition=i=>i.durability===undefined||Number.isInteger(i.durability)&&validQuality(i.k,i.quality)&&
   i.durability>=(gearSlot(i.k)?0:1)&&i.durability<=maxLife(i);
 const home=['pick','hoe','water','hammer','carry'];
 const keys={belt:['5','6','7','8','X'],raidBelt:['1','2','3','4'],raidExtra:['5','6','7','8','9','0','X','Z']};
 const expandedKeys={6:['5','6','7','8','9','X'],7:['5','6','7','8','9','0','X']};
 const keysFor=(s,group)=>group==='belt'&&expandedKeys[s.belt?.length]||keys[group];
 const homeKey=(s,tool)=>keysFor(s,'belt')[(s.belt||home).indexOf(tool)];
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
     const selected=Object.entries(s.raidCopies).filter(([k,id])=>assigned.has(k)&&(graded(k)||k==='med'||k==='dish'||World.fieldGoods[k]?.repairSlot)&&Number.isSafeInteger(id)&&id>0);
     s.raidCopies=Object.fromEntries(selected)
   }
   s.raidBeltVersion=1;
   delete s.raidAuto
 }
 const empty=(type='canvas')=>({type,next:1,items:[],gear:{}});
 const copyDish=d=>d.spices?{...d,spices:d.spices.slice()}:{...d};
 const copyItem=i=>i.dish?{...i,dish:copyDish(i.dish)}:i.affixes?{...i,affixes:copyAffixes(i)}:{...i};
 function copy(p){
   const next={...p,gear:{...p.gear},items:p.items.map(copyItem)};
   if(p.gearQuality)next.gearQuality={...p.gearQuality};
   if(p.gearDurability)next.gearDurability={...p.gearDurability};
   if(p.gearShared)next.gearShared={...p.gearShared};
   if(p.accessories)next.accessories=Object.fromEntries(Object.entries(p.accessories).map(([slot,i])=>[slot,copyItem(i)]));
   return next
 }
 const shape=({k,rot})=>{
   const {w,h}=spec[k];
   return rot?{w:h,h:w}:{w,h}
 };
 const area=(p,small)=>p.type==='box'?(p.nearbyRows?{w:box.w,h:p.nearbyRows}:p.warehouse?warehouse:packs[p.packType]||box):small?pocket:packs[p.type];
 const gearMass=p=>Object.values(p.gear||{}).reduce((n,k)=>n+spec[k].g,0)+
   Object.values(p.accessories||{}).reduce((n,i)=>n+spec[i.k].g,0);
 const unitMass=(k,i)=>isFish(k)?i.g:spec[k].g;
 const mass=i=>i.n*unitMass(i.k,i);
 const grams=p=>p.items.reduce((n,i)=>n+mass(i),gearMass(p));
 // Only weight physically inside the equipped bag receives its reduction.
 const unitLoad=(p,k,small,i)=>unitMass(k,i)*(small?100:100-(packs[p.type]?.relief||0));
 const load=p=>p.items.reduce((n,i)=>n+i.n*unitLoad(p,i.k,i.pocket,i),gearMass(p)*100)/100;
 const capacity=p=>limit+World.bonus(p,'load');
 const defenseBonus=[0,0,1,1,2];
 const pieceDefense=i=>gearSlot(i?.k)?spec[i.k].defense+defenseBonus[rank(i.k,i)]:0;
 const defenseAt=(p,slot)=>gearLife(p,slot)>0?pieceDefense(gearItem(p,slot)):0;
 const defense=(p,actor)=>defenseAt(p,'head')+defenseAt(p,'body')+(actor?.stoneSkin>0?World.stoneSkinDefense:0)+World.bonus(p,'defense');
 const cells=(p,small)=>p.items.reduce((n,i)=>n+(small==null||!!i.pocket===small?spec[i.k].w*spec[i.k].h:0),0);
 const kg=n=>String(Math.ceil(n/10)/100);
 function totals(p){
   const result={};
   for(const i of p.items)result[i.k]=(result[i.k]||0)+i.n;
   for(const k of Object.values(p.gear||{}))result[k]=(result[k]||0)+1;
   for(const {k} of Object.values(p.accessories||{}))result[k]=(result[k]||0)+1;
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
     Object.entries(p.gear).some(([slot,k])=>container||gearSlot(k)!==slot)))return false;
   for(const field of ['gearQuality','gearDurability','gearShared']){
     const data=p[field];
     if(data===undefined)continue;
     if(container||!data||typeof data!=='object'||Array.isArray(data))return false;
     for(const [slot,value] of Object.entries(data)){
       const k=p.gear?.[slot];
       if(!Object.hasOwn(p.gear||{},slot)||!Number.isSafeInteger(value))return false;
       if(field==='gearQuality'&&!validQuality(k,value))return false;
       if(field==='gearShared'&&value<1)return false;
       if(field==='gearDurability'&&!validCondition({k,quality:p.gearQuality?.[slot],durability:value}))return false
     }
   }
   const seen=new Set();
   if(p.accessories!==undefined){
     if(container||!p.accessories||typeof p.accessories!=='object'||Array.isArray(p.accessories))return false;
     const worn=new Set();
     for(const [slot,i] of Object.entries(p.accessories)){
       if(!accessorySlots.includes(slot)||!validAccessory(i)||worn.has(i.k)||i.contents!==undefined||
          !Number.isSafeInteger(i.id)||i.id<1||i.id>=p.next||seen.has(i.id))return false;
       worn.add(i.k);seen.add(i.id)
     }
   }
   for(const i of p.items){
     if(!i||typeof i.k!=='string'||!validAmount(i.k,i.n)||!Number.isSafeInteger(i.id)||i.id<1||i.id>=p.next||seen.has(i.id)||
        typeof i.rot!=='boolean'||
        (i.pocket!==undefined&&typeof i.pocket!=='boolean')||(container&&i.pocket))return false;
     if(!validQuality(i.k,i.quality)||!validPreparation(i.k,i)||!validCatch(i.k,i))return false;
     if(i.k==='dish'?!World.validDish(i.dish):i.dish!==undefined)return false;
     if(World.isAccessory(i.k)?!validAccessory(i):i.affixes!==undefined)return false;
     if(!validCondition(i))return false;
     // Only equipped packs and ground drops have an inventory.
     if(i.contents!==undefined)return false;
     seen.add(i.id)
   }
   if(p.items.some(i=>!fits(p,i,i))||!container&&load(p)>capacity(p))return false;
   if(!counts)return true;
   const bag=totals(p);
   return Object.keys({...bag,...counts}).every(k=>(bag[k]||0)===(counts[k]||0))
 }
 function slot(p,i,small=false,start=0){
   const {w,h}=area(p,small);
   i.pocket=small;
   for(let n=start;n<w*h;n++){
     i.x=n%w;i.y=Math.floor(n/w);
     if(fits(p,i))return true
   }
   return false
 }
 function autoSlot(p,i,small=false){
   if(slot(p,i,small))return true;
   if(spec[i.k].w===spec[i.k].h)return false;
   i.rot=!i.rot;
   return slot(p,i,small)
 }
 // Work on copies of the whole group. A shelf's item IDs are local to that
 // shelf, so allocate new ones only after a complete layout has succeeded.
 const groups=['weapon','gear','pack','accessory','supply','aid','food','fish','material','nature','rare','junk'];
 const kindOrder=new Map(Object.keys(spec).map((k,j)=>[k,j]));
 const size=i=>spec[i.k].w*spec[i.k].h;
 const footprint=i=>spec[i.k].w+'x'+spec[i.k].h;
 const bySize=(a,b)=>size(b)-size(a);
 const byKind=(a,b)=>groups.indexOf(spec[a.k].group)-groups.indexOf(spec[b.k].group)||
   bySize(a,b)||kindOrder.get(a.k)-kindOrder.get(b.k)||rank(b.k,b)-rank(a.k,a)||b.n-a.n;
 function arrange(original,heldId,tracked){
   const grids=original.map(copy),source=new Map(),items=[],partial=new Map();
   grids.forEach((p,j)=>p.items.forEach((i,n)=>{
     if(i.pocket)return;
     source.set(i,{j,old:original[j].items[n]});
     if(i.id===heldId)items.unshift(i);
     else items.push(i)
   }));
   // Fill the held stack first so merging throwing knives cannot unequip it.
   const cargo=items.filter(i=>{
     const cap=spec[i.k].max;
     if(cap===1)return true;
     const key=stackKey(i),stack=partial.get(key);
     if(stack&&sameStack(stack,i)){
       const n=Math.min(cap-stack.n,i.n);
       stack.n+=n;i.n-=n
     }
     if(i.n)partial.set(key,i);
     return i.n>0
   }).sort(byKind);
   function layout(){
     const first=new Map();
     for(const p of grids)p.items=p.items.filter(i=>i.pocket);
     for(const i of cargo){
       // Occupied squares only increase during a pass. For each shape,
       // resume on the last shelf after its most recently used square.
       const key=footprint(i),cursor=first.get(key);
       let j=cursor?.j??0;
       for(;j<grids.length;j++){
         const p=grids[j],resume=cursor?.j===j;
         i.rot=resume&&cursor.rot;
         if(slot(p,i,false,resume?cursor.next:0))break;
         if(!i.rot&&spec[i.k].w!==spec[i.k].h){
           i.rot=true;
           if(slot(p,i))break
         }
       }
       if(j===grids.length)return false;
       first.set(key,{j,next:i.y*area(grids[j]).w+i.x+1,rot:i.rot});
       grids[j].items.push(i)
     }
     return true
   }
   if(!layout()){
     cargo.sort(bySize);
     if(!layout()){
       // Interlocking rectangles need not fit a greedy layout. The original
       // cells always suffice, even when every single square was occupied.
       const positions=new Map();
       grids.forEach((p,j)=>{
         p.items=p.items.filter(i=>i.pocket);
         for(const i of original[j].items.filter(i=>!i.pocket).sort((a,b)=>a.y-b.y||a.x-b.x)){
           const key=footprint(i);
           if(!positions.has(key))positions.set(key,[]);
           positions.get(key).push({j,x:i.x,y:i.y,rot:i.rot})
         }
       });
       for(const i of cargo){
         const {j,x,y,rot}=positions.get(footprint(i)).shift();
         grids[j].items.push(Object.assign(i,{x,y,rot}))
       }
     }
   }
   let moved;
   grids.forEach((p,j)=>{
     for(const i of p.items){
       if(i.pocket)continue;
       const from=source.get(i);
       if(from.j!==j)i.id=p.next++;
       if(from.old===tracked)moved={j,id:i.id}
     }
   });
   if(!grids.every(p=>valid(p,null,!!p.warehouse)))return {error:'没有足够的空间整理物品'};
   return {grids,moved}
 }
 function organize(p,heldId){
   const result=arrange([p],heldId);
   return result.error?result:{pack:result.grids[0]}
 }
 const organizeStores=(grids,tracked)=>arrange(grids,undefined,tracked);
 const validAmount=(k,n)=>Object.hasOwn(spec,k)&&Number.isInteger(n)&&n>=1&&n<=spec[k].max;
 // Old repair kits and salves were 1×1 stacks of up to five. Preserve the
 // original cell and ID, then fill unused cells before reporting overflow.
 const legacyStacks=['repairKit','med'];
 function unpackSupply(p,k){
   if(!Array.isArray(p?.items))return 0;
   let extra=0;
   for(const i of p.items){
     if(i?.k!==k||i.durability!==undefined)continue;
     if(!Number.isInteger(i.n)||i.n<1||i.n>5)throw Error('补给品数量无效');
     extra+=i.n-1;i.n=1;i.durability=maxLife(i)
   }
   while(extra){
     const i={k,n:1,id:p.next,rot:false};
     if(!slot(p,i)&&(p.type==='box'||!slot(p,i,true)))break;
     if(p.type!=='box'&&load(p)+unitLoad(p,i.k,i.pocket)/100>capacity(p))break;
     p.items.push(initCondition(i));p.next++;extra--
   }
   return extra
 }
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
   return p.type!=='box'&&load(p)>capacity(p)?{error:'超出负重上限'}:{pack:p,...more}
 }
 // Shift-click fills partial stacks first. For moves within one pack, only
 // the difference between the two zones counts against the weight limit.
 function quickInsert(pack,k,n,sourceId,stackOnly=false,q=0){
   if(!validAmount(k,n))return {error:'物品无效'};
   const p=copy(pack),box=p.type==='box',source=p.items.find(i=>i.id===sourceId);
   if(sourceId!=null&&(!source||source.k!==k||source.n<n||box))return {error:'物品已变化'};
   if(source)q=itemSource(source)??0;
   if(!validPreparation(k,q))return {error:'食材加工数据无效'};
   if(!validCatch(k,q))return {error:'鱼获数据无效'};
   if(k==='dish'&&!World.validDish(q?.dish))return {error:'料理数据无效'};
   if(gearSlot(k)&&!validQuality(k,q))return {error:'防具品质无效'};
   if(World.isAccessory(k)&&!validSource(k,q))return {error:'饰品属性无效'};
   const zones=source?[!source.pocket]:box?[false]:[false,true];
   const origin=source?unitLoad(p,k,source.pocket,q):0;
   let free=box?Infinity:Math.round((capacity(p)-load(p))*100),left=n,heavy=false,target;
   function fill(i){
     const cost=unitLoad(p,k,i.pocket,q)-origin;
     const room=Math.min(left,spec[k].max-i.n);
     const amount=cost>0?Math.min(room,Math.floor(free/cost)):room;
     if(amount<room)heavy=true;
     if(amount>0)target=i;
     i.n+=amount;left-=amount;free-=amount*cost
   }
   const profile=stackInfo(k,q);
   for(const i of p.items)if(sameStack(i,profile)&&zones.includes(!!i.pocket))fill(i);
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
     const roll=graded(k)&&typeof q==='function'?q:null;
     if(!validPreparation(k,q))return {error:'食材加工数据无效'};
     if(!validCatch(k,q))return {error:'鱼获数据无效'};
     const grade=roll&&max>1?roll():typeof q==='number'||preparedFood(k)&&typeof q==='object'?q:0;
     const profile=stackInfo(k,grade);
     for(const i of p.items)if(sameStack(i,profile)&&i.n<max){
       const take=Math.min(n,max-i.n);i.n+=take;n-=take;
       if(!n)break
     }
     while(n>0){
       const i={id:p.next++,k,n:Math.min(n,max),rot:false};
       if(!slot(p,i)&&(p.type==='box'||!slot(p,i,true)))return {error:'连续空格不足'};
       const source=roll&&max===1?roll():World.isAccessory(k)||k==='dish'||isFish(k)?q:grade;
       if(k==='dish'&&!World.validDish(source?.dish))return {error:'料理数据无效'};
       if(gearSlot(k)&&!validQuality(k,source))return {error:'防具品质无效'};
       if(World.isAccessory(k)&&!validSource(k,source))return {error:'饰品属性无效'};
       p.items.push(initCondition(i,source));n-=i.n
     }
   }
   return checked(p)
 }
 function place(pack,k,n,x,y,rot,small=false,q=0){
   if(!validAmount(k,n)||typeof rot!=='boolean'||
      typeof small!=='boolean'||small&&pack.type==='box')return {error:'物品无效'};
   const p=copy(pack),i={id:p.next++,k,n,x,y,rot,pocket:small};
   if(!validPreparation(k,q))return {error:'食材加工数据无效'};
   if(!validCatch(k,q))return {error:'鱼获数据无效'};
   if(k==='dish'&&!World.validDish(q?.dish))return {error:'料理数据无效'};
   if(gearSlot(k)&&!validQuality(k,q))return {error:'防具品质无效'};
   if(World.isAccessory(k)&&!validSource(k,q))return {error:'饰品属性无效'};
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
   if(!validPreparation(k,q))return {error:'食材加工数据无效'};
   const hit=at(pack,x,y,small);
   if(!hit)return place(pack,k,n,x,y,rot,small,q);
   const profile=stackInfo(k,q);
   if(hit.k===k&&!sameStack(hit,profile))return {error:stackError(hit,profile)};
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
 function move(pack,{id,x,y,rot,n,pocket:small=false,targetId}){
   const p=copy(pack),i=p.items.find(a=>a.id===id);
   if(!i||!Number.isInteger(n)||n<1||n>i.n||typeof rot!=='boolean'||typeof small!=='boolean'||
      !Number.isInteger(x)||!Number.isInteger(y)||small&&p.type==='box')return {error:'物品已变动'};
   const dest=at(p,x,y,small,id);
   // Only an explicit drop on another carried item may displace it. A stale
   // guest request or an incidental overlap while rotating must never swap.
   if(targetId!==undefined){
     if(p.type==='box'||!dest||dest.id!==targetId||dest.x!==x||dest.y!==y)return {error:'物品已变动'};
     if(!sameStack(dest,i)||dest.n===spec[i.k].max){
       if(n!==i.n)return {error:'换位时请选中整组物品'};
       Object.assign(dest,{x:i.x,y:i.y,pocket:!!i.pocket});
       Object.assign(i,{x,y,rot,pocket:small});
       if(!fits(p,i,i)||!fits(p,dest,dest))return {error:'换位后空间不足'};
       return checked(p,{id,n,swapped:dest})
     }
   }
   if(dest&&dest.k===i.k&&spec[i.k].max>1){
     if(!sameStack(dest,i))return {error:stackError(dest,i)};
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
     if(World.isAccessory(i.k)){
       if(to.type==='box'||from.type!=='box'||!validAccessory(i))return {error:'饰品不匹配'};
       const slot=op.slot??accessorySlot(to,i.k);
       if(!slot)return {error:'饰品位已满'};
       if(!accessorySlots.includes(slot)||to.accessories?.[slot]||World.hasAccessory(to,i.k))return {error:'已佩戴同名饰品或该槽已占用'};
       const next=copy(to),rest=copy(from);
       const id=next.next++;
       (next.accessories??={})[slot]=wornAccessory(i,id);
       take(rest,i.k,1,i.id);
       return checked(next,{rest,n:1,slot,id})
     }
     const slot=gearSlot(i.k);
     if(!slot||to.type==='box'||from.type!=='box')return {error:'装备不匹配'};
     if(!validQuality(i.k,i.quality)||!validCondition(i))return {error:'防具状态无效'};
     if(to.gear[slot])return {error:'已穿戴同类装备'};
     const next=copy(to),rest=copy(from);
     putGear(next,slot,{k:i.k,quality:rank(i.k,i),durability:durability(i)});
     take(rest,i.k,1,i.id);
     return checked(next,{rest,n:1,slot})
   }
   const bagType=spec[i.k].packType;
   if(op.quick&&!op.stackOnly&&bagType&&to.type!=='box'){
     const result=collectBag(to,bagGrid(bagType));
     if(!result.pack)return result;
     const rest=copy(from);take(rest,i.k,1,i.id);
     return {...result,n:1,rest}
   }
   const source=itemSource(i);
   const result=op.quick?quickInsert(to,i.k,op.n,undefined,op.stackOnly,source):receive(to,op,source);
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
   if(load(p)>capacity(p))return {error:'换包后会超重'};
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
     if(result.error&&load({...p,type:incoming.packType})<=capacity(p)){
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
 function wornAccessory(i,id){
   return {id,k:i.k,n:1,quality:i.quality,affixes:copyAffixes(i),rot:false}
 }
 // An equipped copy retains its pack-local ID. Replacements exchange the
 // selected grid cell and slot atomically, even if the bag is otherwise full.
 function wearAccessory(pack,slot,id,position){
   if(pack.type==='box')return {error:'无效装备槽'};
   const p=copy(pack),worn=p.accessories??={},old=worn[slot];
   if(accessorySlots.includes(id)){
     if(!worn[id])return {error:'饰品已变化'};
     worn[slot]=worn[id];
     if(old)worn[id]=old;else delete worn[id];
     return checked(p)
   }
   if(id!=null){
     const i=p.items.find(a=>a.id===id);
     if(!validAccessory(i))return {error:'请选择饰品'};
     if(old?.k!==i.k&&World.hasAccessory(pack,i.k))return {error:'同名饰品只能佩戴一件'};
     worn[slot]=wornAccessory(i,id);
     if(i.shared)worn[slot].shared=i.shared;
     if(old)p.items[p.items.indexOf(i)]={...old,x:i.x,y:i.y,pocket:i.pocket};
     else take(p,i.k,1,id);
     return checked(p)
   }
   if(!old)return {error:'未佩戴饰品'};
   delete worn[slot];
   if(position){
     const {x,y,pocket=false}=position;
     if(typeof pocket!=='boolean'||!fits(p,Object.assign(old,{x,y,pocket})))return {error:'这里放不下'}
   }else if(!autoSlot(p,old)&&!autoSlot(p,old,true))return {error:'背包和随身栏已满，请先腾出一格'};
   p.items.push(old);
   return checked(p)
 }
 function wear(pack,slot,id,position){
   if(accessorySlots.includes(slot))return wearAccessory(pack,slot,id,position);
   if(!Object.hasOwn(gearSlots,slot))return {error:'无效装备槽'};
   const p=copy(pack),old=gearItem(p,slot);
   if(id!=null){
     const i=p.items.find(i=>i.id===id);
     if(gearSlot(i?.k)!==slot)return {error:'装备不匹配'};
     if(!validQuality(i.k,i.quality)||!validCondition(i))return {error:'防具状态无效'};
     putGear(p,slot,i);
     // Same-slot pieces have the same footprint. Reuse the vacated cells even in a full pack.
     if(old){delete i.shared;Object.assign(i,old)}
     else take(p,i.k,1,id);
     return checked(p)
   }
   if(!old)return {error:'未装备'};
   putGear(p,slot);
   const result=position?place(p,old.k,1,position.x,position.y,position.rot,position.pocket):quickInsert(p,old.k,1);
   if(!result.pack)return position?result:{pack:p,drop:old.k,dropItem:old};
   Object.assign(result.pack.items.find(i=>i.id===result.id),old);
   return result
 }
 function prepareBelt(s){
   // Upgrade the old default once. Custom belts only lose the retired seed slot.
   const previous=Array.isArray(s.belt)?s.belt:[];
   const unlocked=['terraform','fishingRod'].filter(k=>World.knows(s,k));
   const tools=previous.filter(k=>home.includes(k)||unlocked.includes(k));
   const oldDefault=previous.join(',')==='pick,hoe,hammer,seed,water,carry';
   const valid=!oldDefault&&new Set(tools).size===tools.length&&home.every(k=>tools.includes(k));
   s.belt=valid?tools:[...home];
   // Insert new tools on 9 then 0, preserving all bindings including X.
   for(const k of unlocked)if(!s.belt.includes(k))s.belt.splice(-1,0,k)
 }
 function prepare(s){
   prepareBelt(s);
   raidSlots(s);
   const first=!s.pack;
   if(first&&!s.bag.sword)s.bag.sword=1;
   if(!valid(s.pack,s.bag)){
     if(Object.keys(s.bag).some(k=>s.bag[k]&&isFish(k))||s.pack?.items?.some(i=>isFish(i?.k)||!validCatch(i?.k,i)))throw Error('鱼获存档无效');
     if(s.pack?.items?.some(i=>hasPreparation(i)||!validPreparation(i?.k,i)))throw Error('食材加工存档无效');
     if(s.bag.dish||s.pack?.items?.some(i=>i?.dish!==undefined||i?.k==='dish'))throw Error('料理存档无效');
     if(s.pack?.accessories||s.pack?.items?.some(i=>World.isAccessory(i?.k)))throw Error('饰品存档无效');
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
     // Place the additional jars last to preserve the starter layout.
     for(const k of new Set(['sword',s.weapon,'ammo','pass','brassKey',...Object.keys(s.bag).filter(k=>k!=='med'),'med'])){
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
   for(const [slot,k] of Object.entries(s.pack.gear))(s.pack.gearQuality??={})[slot]??=rank(k);
   for(const i of s.pack.items)initCondition(i);
   selectWeapon(s,s.pack,s.weapon,s.weaponId);
   return s
 }
 return {accessorySlots,accessorySlot,affixCount,corrosionChance,rollAccessory,validAccessory,capacity,isFish,validCatch,uniqueItem,itemSource,
   graded,preparedFood,rolledEquipment,pieceDefense,gearLife,setGearLife,gearItem,validCondition,validSheet,
   hasPreparation,validPreparation,preparation,samePreparation,legacyStacks,unpackSupply,
   organize,organizeStores,
   packs,pocket,box,warehouse,storeGrid,nearbyGrid,spec,qualities,gold,red,qualityChances,quality,qualityLabel,rank,validQuality,rollQuality,damageBonus,maxLife,sameStack,stackKey,durability,repairPlan,equipped,selectWeapon,depositError,depositItems,canStack,gearSlots,gearSlot,limit,home,homeKey,keys,keysFor,prepareBelt,empty,copy,shape,area,mass,grams,load,defense,cells,kg,totals,valid,insert,quickInsert,place,receive,exchange,take,move,transfer,change,bagGrid,swapBag,collectBag,wear,prepare};
})();
