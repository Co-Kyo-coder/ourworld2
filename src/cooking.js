// Prepared ingredients can be collected, stored and cooked at another station.
window.Cooking=(()=>{
 'use strict';
 const steps={
   knead:{station:'cuttingBoard',title:'揉面',seconds:.85,hint:'按住面团向任意方向推揉。感觉揉好了就收手。'},
   roll:{station:'cuttingBoard',title:'擀面',seconds:.7,hint:'按住擀面杖前后推拉，擀好后收杖。'},
   crush:{station:'cuttingBoard',title:'碾碎',seconds:.7,hint:'按住擀面杖前后推拉，把烤干面包碾成碎屑，再收杖。'},
   coat:{station:'cuttingBoard',title:'裹粉',count:2,hint:'轻点食材，裹上一层面粉。'},
   cut:{station:'cuttingBoard',title:'切片',hint:'点击食材下刀，刀数不限。切好后收刀。'},
   spread:{station:'cuttingBoard',title:'涂抹',hint:'在面包上来回拖动，抹匀后收手。'},
   fill:{station:'cuttingBoard',title:'包馅',count:4,hint:'把馅料拖上面饼，再将面饼两边向中间折。'},
   layer:{station:'cuttingBoard',title:'叠放',hint:'轻点要铺料的位置，铺好后收手。'},
   stir:{station:'pot',title:'搅拌',hint:'按住锅内画圈，顺逆时针都可以。拌匀后收勺。'},
   boil:{station:'pot',title:'煮制',count:1,hint:'开火后按住锅内画圈，观察汤色和气泡，煮好后关火。'},
   fry:{station:'pot',title:'油炸',count:1,hint:'选好火力，等外皮炸至金黄时捞出。'},
   bake:{station:'oven',title:'烘烤',count:1,hint:'选好火力，观察食材表面的颜色，烤好后出炉。'}
 };
 const intermediates={
   roastedSoybeans:'烤大豆',tofu:'豆腐',tofuCubes:'豆腐块',
   wetFlour:'加水面粉',eggFlour:'加蛋面粉',dough:'面团',eggDough:'鸡蛋面团',cutNoodles:'生面条',
   doughSheet:'面饼',eggSheet:'鸡蛋面饼',doughPortions:'面剂子',smallSheet:'小面饼',butterDough:'黄油夹心面团',
   appleSlices:'苹果片',rawApplePie:'苹果派生坯',appleMash:'蜂蜜苹果泥',applePuddingMix:'苹果布丁生坯',
   porkSlices:'生猪肉片',applePorkPrep:'苹果猪排生坯',cabbageSlices:'白菜丝',
   tunaSteaks:'生金枪鱼排',squidRings:'生鱿鱼圈',codFillets:'生鳕鱼排',dryBread:'烤干面包',breadCrumbs:'面包糠',
   flouredCod:'裹粉鳕鱼排',breadedCod:'裹糠鳕鱼排',breadedSquid:'裹糠鱿鱼圈',
   wideStrips:'生宽面',fineStrips:'生细面',tomatoSlices:'番茄片',breadSlices:'面包片',cheeseDough:'奶酪夹心面团',cheeseSlice:'奶酪面包片',
   puddingMix:'布丁糊',strawberryMash:'草莓果泥',blueberryMash:'蓝莓果泥',tomatoBase:'番茄汤底'
 };
 // Only these ingredients can turn into a filling on the board.
 const fillings=[
   ['cabbage','cabbage','白菜',{energy:17,hp:8,regen:4}],
   ['porkChop','pork','猪肉',{energy:18,hp:11,damage:2}],
   ['tomato','tomato','番茄',{energy:16,hp:8,regen:3}],
   ['goldenTuna','tuna','金枪鱼',{energy:20,hp:10,damage:4}],
   ['cod','cod','鳕鱼',{energy:18,mana:10,regen:4}],
   ['squid','squid','鱿鱼',{energy:16,mana:11,damage:2}],
   ['tofu','tofu','豆腐',{energy:17,hp:6,mana:7}]
 ].map(([source,id,name,buff])=>{
   const mince=id+'Mince';
   intermediates[mince]=name+'糜';
   return {source,id,name,mince,buff}
 });
 const minceOf=k=>fillings.find(f=>f.source===k)?.mince;
 const isMince=k=>fillings.some(f=>f.mince===k);
 const orderedMinces=inputs=>fillings.filter(f=>inputs.includes(f.mince)).map(f=>f.mince);
 // Both wrappers share the same combinations and left-to-right filling order.
 // Each dish has a single cookbook entry, but flavours stack separately.
 const capitalize=id=>id[0].toUpperCase()+id.slice(1);
 const mixes=fillings.flatMap((first,i)=>[[first],...fillings.slice(i+1).map(second=>[first,second])]).map(pair=>{
   const [a,b]=pair, minces=pair.map(f=>f.mince);
   const id=a.id+(b?capitalize(b.id):''),name=pair.map(f=>f.name).join('');
   const buff={...a.buff};
   if(b){
     buff.energy=Math.ceil((a.buff.energy+b.buff.energy)/2)+2;
     for(const k of ['hp','mana','regen','damage']){
       const total=(a.buff[k]||0)+(b.buff[k]||0);
       if(total)buff[k]=Math.ceil(total*.65)
     }
   }
   return {id,minces,name,buff}
 });
 function filledPastries(suffix,rawName,cookedName,bonus={}){
   return mixes.map(({id,minces,name,buff})=>{
     const dish=id+suffix,raw='raw'+capitalize(dish),stats={...buff};
     intermediates[raw]='生'+name+rawName;
     for(const [k,n] of Object.entries(bonus))stats[k]=(stats[k]||0)+n;
     return {minces,raw,dish,name:name+cookedName,buff:stats}
   })
 }
 const dumplings=filledPastries('Dumplings','水饺','水饺');
 const buns=filledPastries('Bun','包子','烤包子',{energy:2,mana:2});
 const presets={dumplings:{name:'水饺',variants:dumplings},buns:{name:'烤包子',variants:buns}};
 const isRawDumpling=k=>dumplings.some(d=>d.raw===k);
 const isRawBun=k=>buns.some(d=>d.raw===k);
 const isBun=k=>buns.some(d=>d.dish===k);
 const isRawPastry=k=>isRawDumpling(k)||isRawBun(k);
 const liquids=['waterJug','egg'];
 const sheetNames=['未标厚度','薄','适中','厚'];
 const isDough=k=>k==='dough'||k==='eggDough';
 const isSheet=k=>k==='doughSheet'||k==='eggSheet'||k==='smallSheet';
 const hasCrust=k=>isSheet(k)||isRawPastry(k)||k==='butterDough'||k==='cheeseDough'||k==='rawApplePie';
 const isBreaded=k=>k==='breadedCod'||k==='breadedSquid';
 const holdsWater=k=>k!=='eggSheet'&&(hasCrust(k)||['wetFlour','dough','doughPortions','cutNoodles','wideStrips','fineStrips'].includes(k));
 // Each entry runs on one appliance. Order of ingredients in a pot is immaterial.
 const processes=[];
 function use(tool,title,output,...inputs){
   processes.push({tool,title,output,inputs,station:steps[tool].station})
 }
 use('knead','和面','wetFlour','flour','waterJug');
 use('knead','和面','eggFlour','flour','egg');
 use('knead','揉面','dough','wetFlour');
 use('knead','揉面','eggDough','eggFlour');
 use('cut','切片','tomatoSlices','tomato');
 use('cut','切白菜丝','cabbageSlices','cabbage');
 use('cut','切片','appleSlices','appleFruit');
 use('cut','切肉片','porkSlices','porkChop');
 use('cut','切鱼排','tunaSteaks','goldenTuna');
 use('cut','切鱼排','codFillets','cod');
 use('cut','切鱿鱼圈','squidRings','squid');
 use('cut','切片','breadSlices','bread');
 for(const [dough,sheet] of [['dough','doughSheet'],['eggDough','eggSheet']]){
   use('roll','擀面',sheet,dough);
   use('cut','切面剂子','doughPortions',dough);
   use('cut','切成面条','cutNoodles',sheet);
   use('fill','包入黄油','butterDough',sheet,'butter');
   use('fill','包入奶酪','cheeseDough',sheet,'cheese');
   use('fill','包入奶酪','cheeseDough',sheet,'cheese','butter');
   use('fill','包入苹果片','rawApplePie',sheet,'appleSlices');
   for(const {minces,raw} of buns)use('fill','包包子',raw,sheet,...minces);
   use('bake','烘烤','bread',dough)
 }
 use('roll','擀小面饼','smallSheet','doughPortions');
 use('bake','烤小面包','miniBread','doughPortions');
 for(const {minces,raw,dish} of dumplings){
   use('fill','包水饺',raw,'smallSheet',...minces);
   use('boil','煮水饺',dish,raw)
 }
 for(const {raw,dish} of buns)use('bake','烤包子',dish,raw);
 use('bake','烘烤','butterBread','butterDough');
 use('bake','烘烤','cheeseBread','cheeseDough');
 use('bake','烘烤','applePie','rawApplePie');
 for(const [input,output] of [['cutNoodles','noodles'],['wideStrips','wideNoodles'],['fineStrips','fineNoodles']]){
   use('boil','煮制',output,input);
   use('boil','煮制','tomatoNoodles',input,'tomatoSlices');
   use('boil','煮制','tomatoPorkNoodles',input,'tomatoSlices','porkSlices');
   use('boil','煮制','cabbageNoodles',input,'cabbageSlices');
   use('boil','煮制','cabbagePorkNoodles',input,'cabbageSlices','porkSlices');
   use('boil','煮面','octopusNoodles',input,'octopus')
 }
 for(const fruit of ['strawberry','blueberry','apple']){
   use('stir','拌入蜂蜜',fruit+'Mash',fruit==='apple'?'appleSlices':fruit,'honey');
   use('boil','熬煮',fruit+'Jam',fruit+'Mash');
   use('spread','涂抹果酱',fruit+'Toast','breadSlices',fruit+'Jam')
 }
 use('spread','抹匀奶酪和黄油','cheeseSlice','breadSlices','cheese','butter');
 use('bake','烘烤','cheeseToast','cheeseSlice');
 use('stir','搅拌','puddingMix','breadSlices','milk','egg');
 use('bake','烘烤','pudding','puddingMix');
 use('layer','铺苹果片','applePuddingMix','puddingMix','appleSlices');
 use('bake','烘烤','applePudding','applePuddingMix');
 use('layer','撒上奶酪','tomatoSalad','tomatoSlices','cheese');
 use('stir','搅拌','tomatoBase','tomatoSlices','milk','butter');
 use('boil','煮制','tomatoSoup','tomatoBase');
 use('layer','夹入沙拉','sandwich','breadSlices','tomatoSalad');
 use('bake','烘烤','roastPork','porkChop');
 use('layer','铺苹果片','applePorkPrep','porkChop','appleSlices');
 use('bake','烘烤','applePork','applePorkPrep');
 use('layer','夹入烤猪排','porkSandwich','breadSlices','roastPork');
 use('bake','烘烤','grilledSprat','silverSprat');
 use('bake','烘烤','grilledMackerel','stripedMackerel');
 use('bake','黄油烤制','butterBream','coralBream','butter');
 use('bake','烤鱼排','tunaSteak','tunaSteaks');
 use('bake','烘烤','grilledSquid','squidRings');
 use('bake','烘烤','roastCroaker','yellowCroaker');
 use('bake','焗烤','cheeseLobster','lobster','cheese');
 use('boil','煮汤','tomatoBass','blueBass','tomatoSlices');
 use('boil','煮汤','grouperSoup','violetGrouper');
 use('boil','白灼','poachedPrawn','prawn');
 use('boil','白灼','poachedOctopus','octopus');
 use('boil','清煮','boiledCrab','swimmingCrab');
 use('boil','炖煮','seafoodStew','prawn','squidRings','tomatoSlices');
 use('boil','煮汤','codChowder','cod','milk');
 use('bake','烤干','dryBread','bread');
 use('bake','烤干','dryBread','breadSlices');
 use('crush','碾成面包糠','breadCrumbs','dryBread');
 use('coat','裹粉','flouredCod','codFillets','flour');
 use('coat','裹粉和面包糠','breadedCod','codFillets','flour','breadCrumbs');
 use('coat','裹粉和面包糠','breadedSquid','squidRings','flour','breadCrumbs');
 use('fry','油炸','friedCod','flouredCod','cookingOil');
 use('fry','油炸','friedCod','breadedCod','cookingOil');
 use('fry','油炸','friedSquid','breadedSquid','cookingOil');
 use('layer','夹入炸鳕鱼排','codBurger','breadSlices','friedCod');
 use('bake','烤大豆','roastedSoybeans','soybean');
 use('boil','点豆腐','tofu','soyMilk','salt');
 use('cut','切豆腐块','tofuCubes','tofu');
 use('boil','炖煮','tomatoTofu','tofuCubes','tomatoSlices');
 use('boil','煮汤','cabbageTofu','tofuCubes','cabbageSlices');
 use('boil','烧豆腐','porkTofu','tofuCubes','porkMince');
 use('boil','煮羹','prawnTofu','tofuCubes','prawn','egg');
 use('fry','油炸','friedTofu','tofuCubes','cookingOil');
 use('bake','烤肉饼','tofuPatties','tofuMince','porkMince','egg');
 const recipes={
   bread:{name:'烤面包',buff:{energy:20}},
   miniBread:{name:'小面包',buff:{energy:14,regen:3}},
   noodles:{name:'手切面',buff:{energy:15,hp:7}},
   wideNoodles:{name:'手切宽面',buff:{energy:10,hp:10}},
   fineNoodles:{name:'手切细面',buff:{energy:15,mana:7}},
   tomatoNoodles:{name:'番茄面',buff:{energy:15,hp:8}},
   cabbageNoodles:{name:'白菜面',buff:{energy:15,regen:5}},
   cabbagePorkNoodles:{name:'白菜猪肉面',buff:{energy:17,hp:9,damage:1}},
   cheeseBread:{name:'奶酪夹心面包',buff:{energy:18,hp:4,damage:1}},
   butterBread:{name:'黄油面包',buff:{energy:16,regen:6}},
   applePie:{name:'苹果派',buff:{energy:18,hp:6}},
   strawberryJam:{name:'草莓酱',buff:{hp:5}},
   blueberryJam:{name:'蓝莓酱',buff:{mana:5}},
   appleJam:{name:'苹果酱',buff:{regen:3}},
   strawberryToast:{name:'草莓酱吐司',buff:{energy:20,hp:5}},
   blueberryToast:{name:'蓝莓酱吐司',buff:{energy:20,mana:5}},
   appleToast:{name:'苹果酱吐司',buff:{energy:20,regen:3}},
   cheeseToast:{name:'焗奶酪吐司',buff:{energy:20,damage:2}},
   pudding:{name:'面包布丁',buff:{energy:15,regen:5,hp:5}},
   applePudding:{name:'苹果面包布丁',buff:{energy:15,regen:5,mana:6}},
   tomatoSalad:{name:'番茄沙拉',buff:{hp:8}},
   tomatoSoup:{name:'番茄浓汤',buff:{hp:10,regen:4}},
   sandwich:{name:'番茄三明治',buff:{energy:20,hp:8}},
   roastPork:{name:'烤猪排',buff:{hp:12,damage:2}},
   applePork:{name:'苹果烤猪排',buff:{hp:10,mana:6,damage:2}},
   tomatoPorkNoodles:{name:'番茄肉片面',buff:{energy:16,hp:10,regen:3}},
   porkSandwich:{name:'猪排三明治',buff:{energy:18,hp:6,damage:2}},
   grilledSprat:{name:'烤银鳞鲱',buff:{energy:10,regen:4}},
   grilledMackerel:{name:'烤斑纹鲭',buff:{energy:12,damage:2}},
   butterBream:{name:'黄油烤珊瑚鲷',buff:{hp:9,mana:8,regen:3}},
   tunaSteak:{name:'香烤金枪鱼排',buff:{energy:18,hp:12,damage:4}},
   grilledSquid:{name:'烤鱿鱼圈',buff:{mana:9,damage:2}},
   friedSquid:{name:'炸鱿鱼圈',buff:{energy:14,mana:10,damage:2}},
   roastCroaker:{name:'香烤大黄鱼',buff:{energy:14,hp:14,regen:5}},
   cheeseLobster:{name:'奶酪焗龙虾',buff:{hp:18,mana:12,damage:4}},
   tomatoBass:{name:'番茄鲈鱼汤',buff:{hp:13,regen:6}},
   grouperSoup:{name:'石斑鱼汤',buff:{hp:16,mana:10}},
   poachedPrawn:{name:'白灼对虾',buff:{energy:9,mana:6}},
   poachedOctopus:{name:'白灼章鱼',buff:{mana:12,regen:4}},
   boiledCrab:{name:'清煮梭子蟹',buff:{hp:10,damage:3}},
   seafoodStew:{name:'番茄海鲜煲',buff:{energy:15,hp:11,regen:6}},
   octopusNoodles:{name:'章鱼面',buff:{energy:20,mana:10,regen:3}},
   codChowder:{name:'奶香鳕鱼汤',buff:{hp:11,mana:7,regen:5}},
   friedCod:{name:'炸鳕鱼排',buff:{energy:16,mana:8,damage:2}},
   codBurger:{name:'鳕鱼汉堡',buff:{energy:22,hp:9,damage:3}},
   tomatoTofu:{name:'番茄炖豆腐',buff:{energy:12,hp:9,regen:3}},
   cabbageTofu:{name:'白菜豆腐汤',buff:{hp:10,mana:7,regen:4}},
   porkTofu:{name:'肉末烧豆腐',buff:{energy:16,hp:14,damage:2}},
   prawnTofu:{name:'鲜虾豆腐羹',buff:{energy:12,mana:14,regen:5}},
   friedTofu:{name:'炸豆腐',buff:{energy:15,mana:8}},
   tofuPatties:{name:'豆腐肉饼',buff:{energy:20,hp:8,damage:3}}
 };
 for(const [preset,{variants}] of Object.entries(presets)){
   for(const {dish,name,buff} of variants)recipes[dish]={name,buff,preset}
 }
 // Expand only for the cookbook and for old saves whose materials were
 // charged for the whole recipe. Play itself only matches the current load.
 function plan(output,liquid){
   const strips=output==='wideStrips'||output==='fineStrips';
   const filling=fillings.find(f=>f.mince===output);
   const base=filling?processes.find(p=>p.tool==='cut'&&p.inputs[0]===filling.source):
     processes.find(p=>p.output===(strips?'cutNoodles':output)&&
     (liquid!=='egg'||!p.inputs.includes('dough')&&!p.inputs.includes('doughSheet')));
   const p=filling?{...base,output,title:'均匀剁细'}:strips?{...base,output}:base;
   const list=[],needs=[];
   // Prepare the filling first so the player can stay at the board from
   // kneading to wrapping. The sheet still comes first in the working batch.
   const order=isRawPastry(output)?[...p.inputs.slice(1),p.inputs[0]]:p.inputs;
   for(const id of order){
     if(Object.hasOwn(intermediates,id)){
       const sub=plan(id,liquid);
       list.push(...sub.list);needs.push(...sub.needs)
     }else needs.push(id)
   }
   list.push(p);
   return {list,needs}
 }
 const ids=Object.keys(recipes);
 const bookId=id=>recipes[id]?.preset||id;
 const bookIds=[...new Set(ids.map(bookId))];
 for(const id of ids){
   const r=recipes[id],{list,needs}=plan(id);
   r.list=list;r.needs=needs;
   r.steps=list.filter(p=>p.inputs[0]!=='flour').map(p=>p.tool)
 }
 const next=id=>[...new Set(ids.filter(k=>recipes[k].list.some(step=>step.inputs.includes(id))).map(bookId))];
 const label=id=>presets[id]?.name||recipes[id]?.name||World.db[id];
 // Salt in the tofu process above is a required input, separate from seasoning.
 // Seasonings are optional for finished dishes. They never change a recipe's
 // requirements or its cookbook key. Only these pairings grant a bonus.
 const pairings={
   scallion:{buff:{regen:3},meals:['noodles','wideNoodles','fineNoodles','tomatoNoodles','cheeseBread','cheeseToast','tomatoPorkNoodles',
     'grilledSprat','grilledMackerel','tunaSteak','grouperSoup','poachedPrawn','octopusNoodles','roastCroaker','codChowder','codBurger',
     'cabbageNoodles','cabbagePorkNoodles','cabbageTofu','porkTofu','prawnTofu','tofuPatties']},
   ginger:{buff:{energy:3},meals:['noodles','fineNoodles','tomatoSoup','pudding','strawberryJam','strawberryToast','appleJam','appleToast','applePork',
     'grilledSprat','butterBream','tomatoBass','grouperSoup','poachedPrawn','poachedOctopus','boiledCrab','roastCroaker','seafoodStew','codChowder','friedCod',
     'cabbagePorkNoodles','prawnTofu','porkTofu','tofuPatties']},
   garlic:{buff:{damage:1},meals:['tomatoNoodles','tomatoSoup','tomatoSalad','sandwich','cheeseToast','cheeseBread','butterBread','roastPork','porkSandwich','tomatoPorkNoodles',
     'grilledMackerel','butterBream','tunaSteak','grilledSquid','friedSquid','tomatoBass','poachedOctopus','cheeseLobster','seafoodStew','octopusNoodles','friedCod','codBurger',
     'miniBread','cabbageNoodles','tomatoTofu','porkTofu','friedTofu']},
   clove:{buff:{mana:4},meals:['pudding','applePie','applePudding','strawberryJam','blueberryJam','appleJam','strawberryToast','blueberryToast','appleToast','applePork']},
   starAnise:{buff:{hp:4},meals:['wideNoodles','tomatoNoodles','tomatoSoup','roastPork','porkSandwich','porkTofu']},
   salt:{buff:{mana:1,regen:2},meals:['noodles','wideNoodles','fineNoodles','tomatoNoodles','tomatoSoup','tomatoSalad','sandwich','roastPork',
     'porkSandwich','tomatoPorkNoodles','cabbageNoodles','cabbagePorkNoodles','grilledSprat','grilledMackerel','butterBream','tunaSteak',
     'grilledSquid','friedSquid','tomatoBass','grouperSoup','poachedPrawn','poachedOctopus','boiledCrab','roastCroaker','seafoodStew',
     'octopusNoodles','codChowder','friedCod','codBurger','tomatoTofu','cabbageTofu','porkTofu','prawnTofu','friedTofu','tofuPatties']}
 };
 for(const {dish,minces} of [...dumplings,...buns]){
   pairings.scallion.meals.push(dish);
   pairings.salt.meals.push(dish);
   if(minces.some(k=>!['cabbageMince','tomatoMince','tofuMince'].includes(k)))pairings.ginger.meals.push(dish);
   if(minces.some(k=>['porkMince','cabbageMince','tomatoMince','tofuMince'].includes(k)))pairings.garlic.meals.push(dish)
 }
 const spices=Object.keys(pairings);
 const canSeason=id=>id!=='bread'&&ids.includes(id);
 const spiceBuff=(id,k)=>pairings[k]?.meals?.includes(id)?pairings[k].buff:undefined;
 const ordered=list=>spices.filter(k=>list.includes(k));
 const validSpices=list=>Array.isArray(list)&&list.length>0&&list.length<=spices.length&&
   list.every((k,i)=>spices.includes(k)&&(!i||spices.indexOf(k)>spices.indexOf(list[i-1])));
 const sameFlavor=(a,b)=>a?.recipe===b?.recipe&&String(a?.spices||'')===String(b?.spices||'');
 const alreadyActive=(a,b)=>sameFlavor(a,b)&&(a?.quality||0)>=(b.quality||0);
 const name=d=>label(d.recipe)+(d.spices?'（'+d.spices.map(label).join('、')+'）':'');
 const grade=score=>score>=85?2:score>=55?1:0;
 const valid=d=>!!d&&canSeason(d.recipe)&&Object.keys(d).every(k=>k==='recipe'||
   k==='score'&&Number.isInteger(d.score)&&d.score>=0&&d.score<=100&&grade(d.score)===(d.quality||0)||
   k==='quality'&&[1,2].includes(d.quality)||k==='spices'&&validSpices(d.spices));
 function bonus(d){
   const stats={energy:0,hp:0,mana:0,regen:0,damage:0,...recipes[d.recipe].buff};
   stats.energy+=2*(d.quality||0);
   for(const k of d.spices||[]){
     const extra=spiceBuff(d.recipe,k);
     if(extra)for(const stat of Object.keys(extra))stats[stat]+=extra[stat]
   }
   return stats
 }
 const effects={energy:'体力上限',hp:'生命上限',mana:'魔力上限',regen:'体力恢复',damage:'攻击力'};
 const bonusText=b=>Object.keys(effects).filter(k=>b[k]).map(k=>effects[k]+' +'+b[k]+(['regen','damage'].includes(k)?'%':'')).join(' · ');
 function spiceTip(k){
   const {meals,buff}=pairings[k];
   if(k==='salt')return '海水净化器产出的盐可直接用，也可在食品售货铺购买。与豆浆一起下锅做豆腐。也能给面条、馅食、豆腐菜等调味，'+bonusText(buff)+'。';
   const prefix=({ginger:'含猪肉或海鲜的',garlic:'含蔬菜、豆腐或猪肉的'})[k]||'';
   const names=[...new Set(meals.map(bookId))].map(id=>(presets[id]?prefix:'')+label(id));
   return '可选香料。用于'+names.join('、')+'时，'+bonusText(buff)+'。'
 }
 function describe(d){
   const routes=next(d.recipe);
   return (d.score==null?'':'料理评分 '+d.score+' 分。')+bonusText(bonus(d))+'，持续到死亡。'+(routes.length?'还可制作'+routes.map(label).join('、')+'。':'')
 }
 return {intermediates,steps,processes,liquids,sheetNames,isDough,isSheet,hasCrust,isBreaded,holdsWater,fillings,minceOf,isMince,isRawDumpling,
   presets,dumplings,buns,isRawBun,isBun,isRawPastry,orderedMinces,recipes,ids,bookId,bookIds,plan,next,label,name,valid,grade,bonus,bonusText,describe,
   spices,canSeason,ordered,validSpices,spiceBuff,spiceTip,sameFlavor,alreadyActive}
})();
