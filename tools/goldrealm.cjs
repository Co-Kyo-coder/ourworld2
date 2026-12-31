'use strict';
// The tidal channels cut through the outer port. Three approaches converge on
// a single open audience hall. The bell route is optional even on the first visit.
module.exports=function goldrealm(plan,coast){
  const m=coast(plan,{id:'goldrealm',name:'黄金乡',spawn:[112,182],exit:[112,8],exitName:'北岸空驳船',
    subtitle:'支线 · 贪婪的贤者之石',
    hint:'淘金船满载而来，返航时总是空的。三座宫门都通往黄金卿的王座。敲响西边的日钟和东边的月钟，还可开启北麓宝库与东港御船。'},27182);
  const {shapes,rect,trail,place,reserve,pier,bridge,shortcut,shelf,climb,house,prop,monument,box,
    event,put,radio,villager,cache,pack,verge}=m;
  shapes([[112,95,73,80],[112,30,36,18],[112,159,39,18],
    [47,88,30,68],[34,99,21,34],[52,131,28,24],[57,43,23,22],
    [173,90,29,68],[189,93,23,43],[172,136,23,22],[163,40,27,23]]);
  shapes([[25,72,6,11],[42,135,6,6],[70,28,9,6],[153,29,8,5],[199,111,7,6],
    [151,158,10,8],[84,154,8,7],[104,24,5,4]],'^');
  // Straight stone quays face the palace. Narrow mouths open into the sea,
  // leaving the central processional avenue and both wharves independent.
  rect(59,36,165,148,'.');
  rect(27,38,46,144,'.');rect(178,38,197,144,'.');
  rect(47,1,58,164,'~');rect(166,1,177,164,'~');
  rect(43,1,46,33,'~');rect(178,1,181,33,'~');
  shapes([[27,66,5,6],[194,127,4,6],[123,32,6,4]],'^');
  trail([[112,173],[112,106]],2);
  trail([[19,92],[94,92]],2);trail([[130,92],[206,92]],2);
  trail([[41,145],[41,39],[183,39],[183,145],[41,145]]);
  trail([[112,17],[112,39]]);
  for(const x of [74,150])trail([[x,39],[x,145]]);
  for(const z of [61,124])trail([[60,z],[164,z]]);
  for(const x of [91,133])trail([[x,39],[x,72]]);
  trail([[90,92],[90,72],[134,72],[134,92]]);
  trail([[90,92],[90,112],[134,112],[134,92]]);
  trail([[74,124],[74,109],[81,109]]);trail([[150,124],[150,109],[143,109]]);
  trail([[41,77],[31,77],[31,92],[31,102],[41,102]]);
  trail([[183,60],[193,60],[193,92],[193,104],[183,104]]);
  trail([[41,120],[33,120],[33,136],[41,136]]);
  trail([[183,120],[191,120],[191,137],[183,137]]);
  pier(112,182,'S',15,'拾金码头');pier(112,8,'N',16);
  pier(8,92,'W',19,'西港采砂船');
  const seals={needs:['sunBell','moonBell'],hint:'还需敲响城西熔炼坊的日钟与城东祈祷所的月钟。'};
  pier(215,92,'E',18,'东港御船',seals);
  for(const [a,b] of [[46,59],[165,178]]){
    bridge(a,b,39,'timber');bridge(a+1,b-1,92,'arch',5);bridge(a,b,145,'suspension')
  }
  shortcut(44,64,62,'淘金槽浮桥');shortcut(44,120,62,'西岸运矿桥');shortcut(162,74,180,'祭舟渡桥');
  // The four lower corners are open to the water. Wide ceremonial stairs
  // trade cover for speed, while the side ramps avoid the front sentries.
  shelf(68,54,156,131,2);shelf(83,46,141,53,2);shelf(83,132,141,138,2);
  shelf(64,78,67,105,2);shelf(157,78,160,105,2);
  shelf(86,68,138,116,4);shelf(82,82,85,102,4);shelf(139,82,142,102,4);
  climb(112,139,'N','stairs',5);climb(112,117,'N','stairs',5);
  for(const x of [74,150]){
    climb(x,54,'S','ramp');climb(x,132,'N','ramp')
  }
  for(const x of [91,133]){
    climb(x,46,'S','stairs');climb(x,68,'S','ramp')
  }
  for(const z of [61,124]){
    climb(68,z,'E','stairs');climb(156,z,'W','stairs')
  }
  climb(64,92,'E','ramp',5);climb(160,92,'W','ramp',5);
  climb(82,92,'E','stairs',5);climb(142,92,'W','stairs',5);

  place(35,92,'采砂河口');place(191,92,'御船港');place(112,142,'朝圣大道');
  place(112,92,'黄金城堡');place(112,28,'送葬堤');
  house(98,155,'摆渡人小屋','nets','creel',{med:1,stoneArrow:12},'salt','nets');
  house(127,155,'拾金药房','clinic','meds',{med:1,herb:4},'ivy','fallenCart');
  house(33,114,'淘金客栈','lodge','closet',{wire:4,med:1},'boards','bags');
  house(33,86,'采砂泵房','engine','work',{ironOre:8,scrap:6},'storm','engine');
  house(34,54,'砂金称量所','books','files',{watch:1,wire:2},'ruin','desk');
  house(191,114,'远航商会','shop','safe',{wire:4,core:1},'salt','displayCase');
  house(191,83,'御船卫所','barracks','gear',{ammo:14,shell:6},'boards','barracks');
  house(191,53,'帆匠的小院','nets','work',{lacquer:3,iron:4},'ivy','nets');
  house(75,101,'熔炼坊','engine','work',{iron:6,ironOre:9},'boards','engine');
  house(149,101,'祈祷所','books','files',{castingCore:1,magicCrystal:2},'ivy','books');
  house(78,73,'近卫医馆','clinic','meds',{med:1,herb:4},'storm','cot');
  house(146,73,'圣油作坊','shop','samples',{lacquer:4,watch:1},'ruin','displayCase');
  house(94,130,'石像匠之家','timber','work',{wood:10,iron:3},'ruin','fallenBench');
  house(130,130,'授勋所','barracks','gear',{ammo:18,shell:5},'boards','bags');
  monument('goldSpire',117,164);
  monument('goldSpire',81,109,'日钟');monument('goldSpire',143,109,'月钟');
  // Keep both bells and their southern approaches visible from a rotated camera.
  for(const x of [81,143])reserve(x-5,111,x+5,119);
  radio(81,112,'熔炼坊日钟','日钟响了，钟楼下传来机械蟹的脚步声。钟座上刻着「月钟在东，祈祷所前」。',
    {grant:'sunBell',brief:'日钟已响',alarm:[[75,116],[84,120]]});
  radio(143,112,'祈祷所月钟','月钟震落了一层金箔，露出钟身上的字。「两钟皆响，北麓开库，东港放船。」小心山道上的机械蟹。',
    {grant:'moonBell',brief:'月钟已响',alarm:[[149,116],[140,120]]});
  cache(112,58,'北麓王室宝库',seals,'尘封的授勋匣',{greatsword:1,castingCore:3,magicCrystal:4},'goldGuardian',['displayCase','barracks']);

  // A continuous floor at +4 keeps projectiles and the boss on the same
  // collision plane. The high facade, carpet and throne are drawn in world space.
  reserve(85,67,139,117);
  rect(94,77,130,107,'#');rect(95,78,129,106,'i');
  rect(94,90,94,94,':');rect(130,90,130,94,':');rect(109,107,115,107,':');
  m.houses.push({x:112,z:92,w:18,d:15,style:'palace',name:'黄金城堡',gates:[0,5,7,5]});
  prop('goldThrone',112,81);
  pack('goldLord',[112,89]);
  for(const s of [-1,1]){
    monument('goldSpire',112+s*8,112);
    for(const z of [82,87,97,103]){
      prop('pier',112+s*12,z);
      put('lamp',112+s*13,z,{low:true})
    }
    prop('displayCase',112+s*8,80);
    put('lamp',112+s*4,81,{low:true});
    put('lamp',112+s*5,105,{low:true});
    for(const z of [84,100])prop('barracks',112+s*16,z);
    prop('seats',112+s*10,104);
    prop('displayCase',112+s*15,104)
  }
  box(97,80,'封蜡御药匣','meds',{med:1,herb:7});
  box(127,80,'镶金法器柜','safe',{castingCore:2,magicCrystal:3,watch:1});
  box(98,96,'西殿军需柜','gear',{shell:7,ammo:12});
  box(126,96,'东殿的奉献篮','case',{med:1,stoneArrow:16});
  radio(117,79,'炼金师的遗言','我们想炼出贤者之石，却养出了一个吃不饱的怪物。只有埃尔德里奇比它更贪婪。如今，石头和黄金乡都归他了。');

  villager(108,159,'sailor','船工 · 阿砾','你也看了那张招工帖？我弟阿顺就是冲着那一半金子来的。\n昨晚我在西港找着他了。手里还攥着淘金盘，胸口一点起伏都没有。\n我喊了声阿顺。那群尸鬼里，就他一个回了头。',
    '药和子弹你拿着。进城走两边的侧门，避开大道上的骑士。要是看见阿顺……别喊他。',{med:1,ammo:12});
  put('sign',109,169,{name:'拾金码头',text:'北行　朝圣大道、黄金城堡\n回程可搭西港采砂船或北岸驳船。\n两处均不候钟。'});
  put('sign',115,145,{name:'朝圣大道南口',text:'西过吊桥　采砂河口\n东过吊桥　御船港\n进城可走两岸石桥，直通东西侧门。'});
  put('sign',115,121,{name:'王城南阶',text:'正北　黄金城堡南门\n西　熔炼坊日钟　　东　祈祷所月钟\n两钟都响过，北麓开库，东港放船。'});
  put('sign',116,37,{name:'送葬堤',text:'往北　驳船码头\n往南　王室宝库\n请绕到石壁两侧，沿石阶上山。'});
  radio(35,127,'客栈夜班交代','十六号房又来敲门了。别开。昨晚我从门缝里看见老梁，埋他时我亲手系的那根白布条还在他下巴上。');
  radio(190,67,'守港人的交班簿','御船须听齐日、月两钟才可解缆。若有淘金客来搭船，先摸手腕。上回放上船的六个，没一个有脉。');
  radio(119,64,'送葬人的手记','起先，贤者之石吸干了岛民的性命，我埋下去的乡亲都成了尸鬼。后来淘金船一趟趟来，河滩上又多了几百张生面孔。');
  for(const [x,z] of [[38,44],[31,75],[36,97],[30,129],[40,129],[186,44],[196,72],[190,96],[189,126],[186,141],
    [95,141],[129,141],[107,166],[124,164],[118,28],[135,56]])prop('barrel',x,z);
  for(const [x,z] of [[37,48],[37,71],[29,96],[195,99],[185,74],[194,138],[102,150],[106,174],[88,57],[137,55]])prop('bags',x,z);
  box(114,174,'搁浅的行囊','pack',{ammo:9,med:1});
  box(39,67,'趁手的淘砂盘','case',{ironOre:4,scrap:4});
  box(186,130,'御船辎重','trolley',{shell:5,stoneArrow:10});
  box(93,53,'司库急救包','aid',{med:1});
  box(131,53,'押运人的背包','pack',{ammo:10,wire:3});
  box(106,34,'送葬船的余粮','pantry',{turnip:4,med:1});
  event(38,138,false,'淘金客栈外','pack',{wood:5},{med:1,stoneArrow:16});
  event(180,107,false,'东港驿道','aid',{herb:3},{med:1,wire:3});
  event(99,38,false,'北桥渡口','case',{iron:3},{ammo:12,core:1});
  event(78,117,true,'日钟下','gear',{ammo:8},{shell:8,castingCore:2});
  event(146,117,true,'月钟下','safe',{wire:3},{magicCrystal:4,watch:1});
  event(125,61,true,'宝库东廊','work',{iron:3},{core:2,ironOre:5});

  pack('goldGuardian',[87,143],[142,142],[36,78],[188,71],[74,112],[152,107],[77,85],[149,80],
    [89,105],[135,98],[110,111],[116,65],[96,51],[137,79],[77,46]);
  pack('goldDigger',[105,151],[123,150],[37,136],[31,103],[42,83],[38,62],[186,124],[194,95],[183,77],
    [134,139],[78,123],[146,120],[78,95],[148,65],[70,83],[89,61],[95,69],[91,96],[130,58],[123,72]);
  pack('goldRider',[94,145],[153,145],[52,92],[171,92],[68,39],[157,39],[97,123],
    [126,123],[87,92],[137,92],[103,62],[135,62],[111,128]);
  pack('crawler',[105,164],[44,101],[36,123],[188,136],[180,47],[188,90],[111,31]);
  pack('drone',[127,144],[35,63],[42,118],[181,118],[184,86],[140,41]);
  pack('repair',[33,98],[43,110],[189,60],[187,105],[153,87],[69,108]);
  pack('security',[83,145],[166,145],[43,53],[185,59],[67,88],[155,93],[87,37],[130,42]);
  pack('guard',[42,92],[183,92],[102,39],[118,38],[151,112],[76,65]);
  verge([112,173,112,118],[41,145,41,39],[183,145,183,39],[74,145,74,39],[150,145,150,39],
    [41,145,183,145],[41,39,183,39],[74,61,150,61],[74,124,150,124],[112,39,112,20]);
  // Crossfire on the western bridge, and a beast below the palace stairs.
  const map=m.done([['goldRider',44,145],['goldDigger',67,146],['goldGuardian',110,144]],
    ['drone',87,166],['goldGuardian',136,169],['goldDigger',114,134],['crawler',41,130],
    ['goldGuardian',60,146],['security',73,128],['drone',32,91],['goldDigger',61,40],
    ['goldGuardian',184,142],['goldDigger',161,125],['crawler',201,94],['security',164,62],
    ['goldDigger',151,43],['goldGuardian',113,24])
  // Add the inner colonnade after the seeded scenery. Keep the original
  // object indices, throne carpet and all three processional aisles clear.
  for(const s of [-1,1])for(const [u,z] of [[6,87],[6,97],[4,100]]){
    put('prop',112+s*u,z,{model:'pier',cover:true})
  }
  map.layout++;
  return map
};
