// A station performs one operation at a time. Taking its output commits
// the ingredients and frees the station, even for an unfinished meal.
window.Kitchen=(()=>{
 'use strict';
 const {steps,recipes,ids,processes,liquids,intermediates,isSheet,hasCrust}=Cooking;
 const same=(a,b)=>a.x===b.x&&a.z===b.z;
 const oldDough={doughSheet:'dough',eggSheet:'eggDough'};
 const rollDistance=30;
 const rollThickness=amount=>amount<=0?0:amount<3?3:amount<5?2:1;
 const compatible=(station,items)=>processes.filter(p=>p.station===station&&items.every(k=>p.inputs.includes(k)));
 function match(station,items,tool){
   if(!Array.isArray(items)||!items.length||new Set(items).size!==items.length)return;
   return compatible(station,items).find(p=>p.inputs.length===items.length&&(!tool||p.tool===tool))
 }
 const operation=h=>h&&match(h.station,h.inputs,h.cuts?'cut':undefined);
 // A plain loaf can dry out during its first bake. Keep the original
 // operation for ingredient accounting, including chained and saved batches.
 const minHeat=65,maxHeat=90;
 const bakedOutput=(output,heat)=>output==='bread'&&heat>maxHeat?'dryBread':output;
 const result=h=>h?.done?(h.cuts?cutInfo(h).output:bakedOutput(operation(h)?.output,h.heat)):undefined;
 // Until the next gesture, the last finished portion can still be put away.
 const untouched=h=>h&&!h.done&&!h.progress&&!h.heat&&!h.fire&&!h.prep?.amount;
 const resting=h=>h?.done?h:untouched(h)?h.previous:undefined;
 const step=h=>!h?.done?operation(h)?.tool:undefined;
 const heating=tool=>tool==='boil'||tool==='bake'||tool==='fry';
 function heatIssue(h){
   if(!h?.done||!h.heat||!heating(operation(h)?.tool)||result(h)==='dryBread')return '';
   return h.heat<minHeat?'火候不足':h.heat>maxHeat?'加热过久':''
 }
 const rolling=tool=>tool==='roll'||tool==='crush';
 const manual=tool=>rolling(tool)||['knead','stir','layer','spread'].includes(tool);
 const pourSeconds=2;
 // Keep every stroke in undo order. A repeated stroke on an existing seam
 // doesn't split a piece again or add a zero width to the knife score.
 const cutRadius=key=>key==='tomato'||key==='appleFruit'?14:22;
 function cutEdges(key,cuts){
   const r=cutRadius(key);
   return [50-r,...[...new Set(cuts)].sort((a,b)=>a-b),50+r]
 }
 function cutInfo(h){
   const key=h.inputs[0],r=cutRadius(key);
   const edges=cutEdges(key,h.cuts);
   const widths=edges.slice(1).map((x,i)=>x-edges[i]);
   const sorted=[...widths].sort((a,b)=>a-b),n=sorted.length;
   const median=(sorted[n>>1]+sorted[(n-1)>>1])/2,mean=2*r/n;
   const scatter=Math.sqrt(widths.reduce((sum,w)=>sum+(w/mean-1)**2,0)/n);
   const precision=n===1?0:scatter<=.14?100-105*scatter:scatter<=.32?84-160*(scatter-.14):Math.max(0,54-80*(scatter-.32));
   const size=median/(2*r);
   const width=size>.30?'厚切':size<.18?'薄切':'中切';
   // Count the width actually chopped fine. Many strokes in one corner
   // leave the rest intact, even if they drive the median close to zero.
   const mince=Cooking.minceOf(key);
   const minced=mince&&widths.reduce((sum,w)=>w<=2*r*.105?sum+w:sum,0)>=2*r*.75;
   const output=minced?mince:isSheet(key)?(width==='厚切'?'wideStrips':width==='薄切'?'fineStrips':'cutNoodles'):
     match('cuttingBoard',h.inputs,'cut')?.output;
   // A thinner sheet cooks through more readily. Wider cuts tolerate
   // a little more thickness. Old unmarked sheets keep their knife score.
   const penalty={wideStrips:10,cutNoodles:12,fineStrips:25}[output]||0;
   const score=Math.max(0,Math.round(precision)-penalty*((h.thickness||1)-1));
   return {edges,widths,quality:Cooking.grade(score),width,output,score}
 }
 function validCuts(h){
   const radius=cutRadius(h.inputs[0]);
   return Array.isArray(h.cuts)&&h.cuts.every(x=>Number.isFinite(x)&&Math.abs(x-50)<radius)&&
     (h.done?h.progress===0&&h.cuts.length>0:h.progress===h.cuts.length)
 }
 function motion(h){
   if(!h?.prep)return step(h);
   return h.prep.item==='egg'?(h.prep.amount?'split':'crack'):'pour'
 }
 function begin(p){
   const h={station:p.station,inputs:p.inputs.slice(),progress:0,fire:0,heat:0,lid:false,done:false};
   if(p.tool==='cut')h.cuts=[];
   if(rolling(p.tool))h.roll=55;
   if(p.tool==='boil')h.stirred=h.turns=0;
   if(p.tool==='fill')h.fold=0;
   if(p.inputs[0]==='flour'){
     h.liquid='';
     h.prep={item:p.inputs[1],amount:0}
   }
   else if(p.inputs.some(k=>['eggFlour','eggDough','eggSheet'].includes(k)))h.liquid='egg';
   else if(p.inputs.some(k=>['wetFlour','dough','doughSheet'].includes(k)))h.liquid='waterJug';
   return h
 }
 // Prior kitchens stored an unpaid sequence. Keep its current operation and
 // reconstruct the raw cost from the trusted recipe table when it is collected.
 function migrateSequence(h){
   if(!h||h.inputs!==undefined||!Number.isInteger(h.step)||h.step<0)return;
   const old={
     bread:['knead','bake'],noodles:['knead','cut','boil'],cheeseBread:['knead','fill','bake'],
     strawberryJam:['honey','boil'],blueberryJam:['honey','boil'],
     strawberryToast:['slice','strawberryJam'],blueberryToast:['slice','blueberryJam'],
     cheeseToast:['slice','cheese','bake'],pudding:['slice','custard','bake'],
     tomatoSalad:['slice','salad'],tomatoSoup:['slice','soup','boil'],sandwich:['slice','layer']
   };
   let id=h.recipe,n=h.step,current;
   if(id!==undefined){
     if(!Object.hasOwn(old,id)||h.base!==undefined||h.actions!==undefined)return;
     if(id==='tomatoSalad'&&n===1)n++;
     current=n<old[id].length;
     if(n>old[id].length)return
   }else{
     if(!Array.isArray(h.actions)||h.actions.length<n||h.actions.length>n+1)return;
     id=Object.keys(old).find(k=>recipes[k].needs[0]===h.base&&h.actions.every((a,i)=>old[k][i]===a));
     if(!id)return;
     current=h.actions.length>n
   }
   const flour=recipes[id].needs[0]==='flour';
   const liquid=h.liquid??(flour&&(n||h.progress)?id==='noodles'?'egg':'waterJug':'');
   if(h.liquid!==undefined&&!flour||flour&&!liquids.includes(liquid)&&(liquid!==''||n||h.progress))return;
   if(!n&&!current&&!flour&&!h.progress&&!h.fire){
     // Whole berries awaiting honey have not undergone an operation yet.
     if(h.base!=='strawberry'&&h.base!=='blueberry')return;
     current=true
   }
   const plan=Cooking.plan(id,liquid).list.filter(p=>p.tool!=='roll'&&!p.inputs.includes('flour'));
   const p=plan[current?n:n-1];
   const next=flour&&!liquid?{station:'cuttingBoard',inputs:['flour']}:p&&begin(p);
   if(!next)return;
   delete next.cuts;delete next.fold;
   if(flour)next.liquid=liquid;
   Object.assign(next,{done:!current,progress:h.progress,fire:h.fire,heat:h.heat,lid:h.lid});
   if(h.prep!==undefined)next.prep=h.prep;
   if(next.inputs.some(k=>Object.hasOwn(intermediates,k)))next.legacy=true;
   for(const k of ['base','recipe','actions','step'])delete h[k];
   Object.assign(h,next)
 }
 function migrate(s){
   const h=s.kitchen;
   if(!h)return;
   migrateSequence(h);
   // Existing unpaid frying batches already had a coating. Restore that
   // preparation on the board and leave their oil, seasoning and heat intact.
   if(h.station==='pot'&&!h.previous&&Array.isArray(h.inputs)&&h.inputs.includes('cookingOil')&&h.inputs.includes('flour')){
     const coat=match('cuttingBoard',h.inputs.filter(k=>k!=='cookingOil'));
     if(coat?.tool==='coat'&&h.inputs.length===coat.inputs.length+1){
       h.previous={...begin(coat),done:true,progress:coat.inputs.length-1};
       h.inputs=[coat.output,'cookingOil']
     }
   }
   // Older knife and filling batches already had a sheet on screen, but
   // the player still owned the original ball of dough until collection.
   if(h.station==='cuttingBoard'&&h.roll===undefined&&h.cuts===undefined&&Array.isArray(h.inputs)&&h.inputs.some(Cooking.isDough)){
     h.inputs=h.inputs.map(k=>k==='dough'?'doughSheet':k==='eggDough'?'eggSheet':k);
     if(!h.legacy)h.beforeRoll=true;
     if(h.fold!==undefined&&!h.done&&Number.isInteger(h.progress)&&h.progress>=0)
       h.progress=Math.max(0,h.progress-2)
   }
   const tool=operation(h)?.tool;
   // The old automatic steps cleared their counters as soon as they ended.
   if(h.done&&manual(tool)&&h.progress===0&&h.inputs[0]!=='flour'&&h.thickness===undefined){
     h.progress={roll:4,knead:8,spread:3,stir:2,layer:2}[tool];
     if(tool==='roll')h.thickness=rollThickness(h.progress)
   }
   // An old pot already on the stove keeps the work done before this update.
   if(tool==='boil'&&h.stirred===undefined&&h.turns===undefined){h.stirred=h.heat;h.turns=0}
   if(tool==='cut'&&h.cuts===undefined&&Number.isInteger(h.progress)&&h.progress>=0&&h.progress<=2)
     h.cuts=[39,50,61].slice(0,h.done?3:h.progress);
   if(tool==='fill'&&h.fold===undefined&&!h.inputs.includes('butter')){
     if(h.progress===1&&!h.done){h.progress=3;h.fold=-1}
     else if(h.progress===0)h.fold=h.done?-1:0
   }
   if(h.station!=='cuttingBoard'||!Array.isArray(h.inputs)||h.inputs.length!==1||h.inputs[0]!=='flour')return;
   // An old batch awaiting its first ingredient choice has spent nothing.
   const item=h.done?h.liquid:h.prep?.item;
   if(liquids.includes(item))h.inputs.push(item);
   else if(h.done===false&&h.liquid===''&&h.prep===undefined&&h.progress===0&&
     h.fire===0&&h.heat===0&&h.lid===false)delete s.kitchen
 }
 function valid(s,depth=0){
   const h=s.kitchen,book=s.cookbook;
   if(book!==undefined&&(!Array.isArray(book)||!book.every(k=>Cooking.bookIds.includes(k))||new Set(book).size!==book.length))return false;
   if(h===undefined)return true;
   if(!h||typeof h.done!=='boolean'||h.recipe!==undefined||h.actions!==undefined||h.base!==undefined)return false;
   const p=operation(h);
   if(!p||h.legacy!==undefined&&(h.legacy!==true||!p.inputs.some(k=>Object.hasOwn(intermediates,k))))return false;
   if(h.previous!==undefined){
     if(depth>=Object.keys(intermediates).length||!h.previous?.done||h.legacy||h.beforeRoll||
        !valid({kitchen:h.previous},depth+1))return false;
     const key=result(h.previous);
     if(!Object.hasOwn(intermediates,key)||!p.inputs.includes(key))return false;
     if(hasCrust(key)&&h.thickness!==h.previous.thickness)return false;
     if(Cooking.holdsWater(key)&&(h.waterLevel??100)!==(h.previous.waterLevel??100))return false
   }
   if(h.waterLevel!==undefined&&(!Number.isInteger(h.waterLevel)||h.waterLevel<1||h.waterLevel>200||
      !(p.output==='wetFlour'&&h.done||p.inputs.some(Cooking.holdsWater))))return false;
   const fish=p.inputs.find(Inventory.isFish);
   if(fish?h.catch?.k!==fish||!Fish.valid(fish,h.catch):h.catch!==undefined)return false;
   if(h.legacy&&(fish||p.tool==='fry'||p.output==='doughPortions'||p.inputs.some(k=>Cooking.isMince(k)||Cooking.isRawPastry(k)||
     ['doughPortions','smallSheet','codFillets','squidRings','tunaSteaks','dryBread','breadCrumbs','friedCod','tofu','tofuCubes'].includes(k))))return false;
   if(p.output==='dryBread'&&h.done&&h.heat<=maxHeat)return false;
   if(h.spices!==undefined&&(!Cooking.canSeason(p.output)||!Cooking.validSpices(h.spices)))return false;
   if(h.beforeRoll!==undefined&&(h.beforeRoll!==true||h.legacy||!p.inputs.some(k=>Object.hasOwn(oldDough,k))))return false;
   if(rolling(p.tool)?!Number.isFinite(h.roll)||h.roll<0||h.roll>100:h.roll!==undefined)return false;
   if(p.tool==='roll'){
     if(h.done?!h.thickness||h.thickness!==rollThickness(h.progress):h.thickness!==undefined)return false
   }else{
     if(h.thickness!==undefined&&(![1,2,3].includes(h.thickness)||!p.inputs.some(hasCrust)||h.legacy||h.beforeRoll))return false
   }
   if(p.tool==='boil'){
     if(!Number.isFinite(h.stirred)||h.stirred<0||h.stirred>h.heat||
        !Number.isFinite(h.turns)||h.turns<0||h.turns>h.heat)return false
   }else if(h.stirred!==undefined||h.turns!==undefined)return false;
   if(p.tool==='cut'?!validCuts(h):h.cuts!==undefined)return false;
   if(p.tool==='coat'&&(h.done?h.progress!==p.inputs.length-1:h.progress>=p.inputs.length-1))return false;
   if(p.tool==='fill'){
     if(h.progress===1&&p.inputs.length!==3)return false;
     if(h.done||h.progress===3?![-1,1].includes(h.fold):h.fold!==0)return false
   }else if(h.fold!==undefined)return false;
   if(p.inputs[0]==='flour'){
     const liquid=p.inputs[1];
     if(h.progress!==0)return false;
     if(h.done){
       if(h.liquid!==liquid||h.prep!==undefined)return false
     }else{
       const {item,amount}=h.prep||{};
       if(h.liquid!==''||item!==liquid||!Number.isFinite(amount)||amount<0||amount>2||
         (item==='egg'&&amount!==0&&amount!==.2))return false
     }
   }else{
     if(h.prep!==undefined||h.liquid!==undefined&&!liquids.includes(h.liquid))return false;
     const needsFlour=h.legacy&&Cooking.plan(p.output,h.liquid).needs.includes('flour');
     if(needsFlour?!h.liquid:h.liquid!==begin(p).liquid)return false
   }
   if(manual(p.tool)&&p.inputs[0]!=='flour'&&h.done&&!h.progress)return false;
   const amount=Number.isFinite(h.progress)&&h.progress>=0&&h.progress<Number.MAX_SAFE_INTEGER;
   return amount&&(rolling(p.tool)||p.tool==='stir'||Number.isInteger(h.progress))&&
     (manual(p.tool)||p.tool==='cut'||p.tool==='coat'||h.progress<(steps[step(h)]?.count||1))&&
     [0,1,2,3].includes(h.fire)&&Number.isFinite(h.heat)&&h.heat>=0&&h.heat<=100&&
     typeof h.lid==='boolean'&&(!h.lid||step(h)==='boil')&&(!h.fire||heating(step(h)))
 }
 // Match every finished ingredient by its recipe, never by the generic dish key.
 function matches(item,id){
   return item.k==='dish'?item.dish?.recipe===id:item.k===id
 }
 function stock(s,tank=World.purifierSupply(s)){
   const counts={};
   for(const grid of [s.pack,...World.warehouses(s).map(o=>o.grid)]){
     for(const item of grid.items){
       const id=item.dish?.recipe||item.k;
       counts[id]=(counts[id]||0)+item.n
     }
   }
   if(tank.count)counts.waterJug=(counts.waterJug||0)+tank.count;
   if(tank.salt)counts.salt=(counts.salt||0)+tank.salt;
   return counts
 }
 function missing(p,counts){
   return p.inputs.filter(k=>!counts[k]).map(Cooking.label)
 }
 function sheets(s,key){
   const options=new Set();
   for(const grid of [s.pack,...World.warehouses(s).map(o=>o.grid)]){
     for(const item of grid.items)if(item.k===key)options.add(item.thickness||0)
   }
   return [...options]
 }
 // A paused batch may outlive a pack transfer or a sale. Match measurements,
 // since IDs are local to a particular bag or warehouse.
 const sameCatch=(a,b)=>a.k===b?.k&&a.mm===b.mm&&a.g===b.g;
 function catches(s,key){
   const samples=new Map();
   for(const grid of [s.pack,...World.warehouses(s).map(o=>o.grid)]){
     for(const {k,mm,g} of grid.items)if(k===key)samples.set(mm+':'+g,{k,mm,g})
   }
   return [...samples.values()].sort((a,b)=>Fish.growth(a)-Fish.growth(b))
 }
 // One portion can pass through several stations before payment. Reserve
 // individual units as we go, even when salt is both a coagulant and a garnish.
 function materials(s,h,reserved=new Map()){
   const needs=h.legacy?Cooking.plan(operation(h).output,h.liquid).needs.slice():
     h.beforeRoll?h.inputs.map(k=>oldDough[k]||k):h.inputs;
   if(h.legacy&&h.inputs.includes('butter')&&!needs.includes('butter'))needs.push('butter');
   const grids=[s.pack,...World.warehouses(s).map(o=>o.grid)];
   return needs.concat(h.spices||[]).map(key=>{
     let best={key,quality:-1};
     if(h.previous&&key===result(h.previous)){
       const parts=materials(s,h.previous,reserved);
       const grade=quality(s,h.previous,parts)||0;
       return {key,quality:grade,item:{k:key,...prepared(h.previous,parts,grade)},parts}
     }
     for(const grid of grids)for(const i of grid.items){
       if(!matches(i,key)||(reserved.get(i)||0)>=i.n)continue;
       if(Inventory.isFish(key)){
         if(h.catch&&!sameCatch(i,h.catch))continue;
         if(!best.item||Fish.growth(i)<Fish.growth(best.item))best={key,quality:0,grid,item:i};
         continue
       }
       if(hasCrust(key)&&i.thickness!==h.thickness)continue;
       if(Cooking.holdsWater(key)&&h.waterLevel!=null&&(i.waterLevel??100)!==h.waterLevel)continue;
       const quality=isSheet(key)?0:i.dish?.quality||i.quality||0;
       if(quality>best.quality||quality===best.quality&&(i.crumbQuality||0)>(best.item?.crumbQuality||0))best={key,quality,grid,item:i}
     }
     if(!best.item&&(key==='waterJug'||key==='salt')){
       const n=reserved.get(key)||0,tank=World.purifierSupply(s);
       if(n<(key==='waterJug'?tank.count:tank.salt)){
         reserved.set(key,n+1);
         return {key,quality:0,purified:true}
       }
     }
     if(best.item)reserved.set(best.item,(reserved.get(best.item)||0)+1);
     return best
   })
 }
 // A finished ingredient (e.g. jam on toast) carries its seasonings with it.
 // Only spices picked from the shelf appear in the cost of this operation.
 function flavor(s,h,used=materials(s,h)){
   const carried=used.flatMap(u=>u.item?.dish?.spices||[]);
   return Cooking.ordered(carried.concat(h.spices||[]))
 }
 const stirRatio=h=>h.heat?Math.min(1,h.stirred/h.heat):0;
 // Long-running actions earn progressively smaller improvements. Intermediate
 // stacks carry a grade, while individual plated dishes keep the exact score.
 const scale={knead:3.3,stir:1.25,spread:1.6,layer:1.2,crush:1.5};
 const effort=(tool,amount)=>1-Math.exp(-amount/scale[tool]);
 function score(s,h,used=materials(s,h)){
   let points=technique(h,used);
   // Heat outside the serving window lowers the score, even for perfect
   // seasoning or stirring. It never upgrades a badly prepared dish.
   if(heatIssue(h)){
     const limit=h.heat<minHeat?35*h.heat/minHeat:35-25*(h.heat-maxHeat)/(100-maxHeat);
     points=Math.min(points,Math.round(limit))
   }
   // Keep the pour separate from cutting, rolling and filling grades. Only
   // the finished dish pays for a dry or soggy dough, never each handoff.
   if(!h.waterLevel||!ids.includes(operation(h)?.output))return points;
   const miss=Math.max(0,Math.abs(h.waterLevel-100)-10);
   return Math.max(0,points-Math.round(.7*miss))
 }
 function technique(h,used){
   const {tool,output}=operation(h)||{};
   if(tool==='roll')return;
   if(h.cuts)return cutInfo(h).score;
   if(tool==='crush')return Math.round(100*effort(tool,h.progress));
   if(bakedOutput(output,h.heat)==='dryBread')return 0;
   const graded=used.filter(u=>!isSheet(u.key)&&u.key!=='breadCrumbs'&&(Object.hasOwn(intermediates,u.key)||u.item?.dish));
   const base=graded.length?Math.round(graded.reduce((sum,u)=>sum+(u.item?.dish?.score??(40+30*Math.max(0,u.quality))),0)/graded.length):0;
   if(tool==='fry'||output==='tofuPatties'||tool==='bake'&&h.inputs.some(k=>Cooking.isRawBun(k)||Inventory.isFish(k)||['doughPortions','porkChop','applePorkPrep','squidRings','tunaSteaks'].includes(k))){
     // Knife work and the quality of the crumb coating travel separately.
     const timing=Math.max(0,100-6*Math.max(0,Math.abs(h.heat-77.5)-4));
     if(Cooking.isBun(output)){
       // The raw bun carries the knife grade. Judge the pastry only once,
       // when it comes out of the oven, whether stored or baked directly.
       return Math.max(0,Math.round((timing+base)/2)-12*Math.abs((h.thickness||2)-2))
     }
     const breaded=used.find(u=>Cooking.isBreaded(u.key))?.item;
     return Math.min(100,Math.round(graded.length?(timing+base)/2:timing)+(breaded?6+3*(breaded.crumbQuality||0):0))
   }
   // The folded pastry carries the thickness all the way into the oven.
   // Only its filling (apple knife work or added butter) has a prep grade.
   if(tool==='bake'&&h.thickness){
     if(h.inputs.includes('rawApplePie'))return Math.max(0,base-25*(h.thickness-1));
     const butter=h.inputs.includes('butterDough')||graded.some(u=>u.key==='cheeseDough'&&u.quality>0);
     return (butter?100:90)-25*(3-h.thickness)
   }
   if(tool==='boil'){
     // Every ingredient of a top-grade mixed bowl needs excellent cuts.
     const ceiling=!graded.length?100:graded.some(u=>u.quality<2)?Math.min(84,base):base;
     if(!h.heat)return ceiling;
     const ratio=stirRatio(h),rotation=1-Math.exp(-h.turns/1.5);
     const simmer=Math.min(1,ratio/.9)*(.72+.28*rotation);
     return Math.min(ratio<.4?54:ratio<.8?84:100,Math.round(ceiling*(.35+.65*simmer)))
   }
   if(tool==='fill'&&h.inputs.includes('smallSheet'))return Math.max(0,base-15*((h.thickness||1)-1));
   if(tool==='fill')return h.inputs.includes('cheese')&&h.inputs.includes('butter')?70:base;
   if(manual(tool)&&!h.inputs.includes('flour')){
     const work=effort(tool,h.progress);
     if(tool==='knead'||!graded.length)return Math.round(100*work);
     return Math.round((60+.4*base)*work)
   }
   return base
 }
 const quality=(s,h,used)=>operation(h)?.tool==='roll'?undefined:Cooking.grade(score(s,h,used));
 function prepared(h,used,grade){
   const key=result(h),item={quality:grade};
   if(hasCrust(key)&&h.thickness)item.thickness=h.thickness;
   if(Cooking.holdsWater(key)&&h.waterLevel&&h.waterLevel!==100)item.waterLevel=h.waterLevel;
   const crumbs=used.find(u=>u.key==='breadCrumbs');
   if(Cooking.isBreaded(key)&&crumbs?.quality>0)item.crumbQuality=crumbs.quality;
   return item
 }
 const ingredients=used=>used.flatMap(u=>u.parts?ingredients(u.parts):[u]);
 function remainingStock(s,portion,tank){
   const counts=stock(s,tank);
   if(portion)for(const {key} of ingredients(materials(s,portion)))counts[key]=(counts[key]||0)-1;
   return counts
 }
 function collect(s,h){
   const id=result(h),used=materials(s,h),points=score(s,h,used),grade=points==null?0:Cooking.grade(points);
   const pack=Inventory.copy(s.pack),stores=new Map(),cost={};
   const fromTank={};
   for(const {key,grid,item,purified} of ingredients(used)){
     if(purified){fromTank[key]=(fromTank[key]||0)+1;continue}
     if(!item)return Inventory.isFish(key)?'所选的'+Cooking.label(key)+'已不在背包或仓库中，请取消后重新选料。':'还缺少'+Cooking.label(key);
     if(grid===s.pack){
       if(!Inventory.take(pack,item.k,1,item.id))return '还缺少'+Cooking.label(key);
       cost[item.k]=(cost[item.k]||0)+1
     }else{
       if(!stores.has(grid))stores.set(grid,Inventory.copy(grid));
       if(!Inventory.take(stores.get(grid),item.k,1,item.id))return '还缺少'+Cooking.label(key)
     }
   }
   const dish=Cooking.canSeason(id),goods=dish?{dish:1}:{[id]:1};
   const serving={recipe:id,score:points},spices=flavor(s,h,used);
   if(grade)serving.quality=grade;
   if(spices.length)serving.spices=spices;
   const prep=prepared(h,used,grade);
   const item=dish?{dish:serving}:Inventory.hasPreparation(prep)?prep:grade;
   const output=Inventory.insert(pack,goods,item);
   if(!output.pack)return output.error+'，请先整理背包';
   if(fromTank.waterJug||fromTank.salt){
     const draw=World.planPurifierDraw(s,fromTank);
     if(!draw)return '净化器存量不足';
     draw()
   }
   s.pack=output.pack;World.add(s.bag,cost,-1);World.add(s.bag,goods);
   for(const o of World.warehouses(s))if(stores.has(o.grid))o.grid=stores.get(o.grid);
   const entry=Cooking.bookId(id);
   if(ids.includes(id)&&!(s.cookbook??=[]).includes(entry))s.cookbook.push(entry);
   delete s.kitchen;
   return ''
 }
 function target(tool,n){
   switch(tool){
     case 'pour':
     case 'coat':
     case 'crack':return [50,55];
     case 'split':return [50,55,70,55];
     case 'spread':return n%3===1?[66,55,34,55]:[34,44+n%3*11,66,44+n%3*11];
     case 'layer':return [n%2?60:40,55];
     case 'stir':return [50,55]
   }
 }
 const hit=([a,b],cx,cy)=>Math.hypot(a-cx,(b-cy)*.65)<=8;
 const validPath=path=>Array.isArray(path)&&path.length>0&&path.length<=512&&
   path.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=100));
 const distance=([x,y],[a,b])=>Math.hypot(x-a,(y-b)*.75);
 const onDough=([x,y])=>Math.hypot((x-50)/21,(y-55)/25)<=1;
 const grip=(phase,p)=>rolling(phase)?Math.abs(p[0]-50)<=34&&Math.abs(p[1]-55)<=31:onDough(p);
 const travel=(phase,a,b)=>rolling(phase)?Math.abs(a[1]-b[1])*.75:distance(a,b);
 function filling(h,[start,...rest]){
   const [x,y]=start,end=rest.at(-1)||start,n=h.progress;
   const side=x<50?-1:1;
   let grab='',stroke=0;
   if(n===0||n===1){
     const butter=n===0&&h.inputs.includes('butter');
     const left=butter||n===0&&h.inputs.length===3;
     if(hit(start,left?24:76,45)){
       grab=butter?'butter':h.inputs.some(Cooking.isMince)?'mince':h.inputs.includes('appleSlices')?'appleSlices':'cheese';
       stroke=onDough(end)&&Math.abs(end[0]-50)<15?1:Math.min(.92,distance(start,end)/26)
     }
   }else if(n>=2&&side!==h.fold&&Math.abs(x-50)>=9&&Math.abs(x-50)<=26&&Math.abs(y-55)<=21){
     grab='fold';stroke=Math.abs(end[1]-55)<=24?(x-end[0])*side/Math.max(8,Math.abs(x-50)-6):0
   }
   return {grab,side,stroke:Math.min(1,Math.max(0,stroke))}
 }
 function fillHint(h){
   if(h.inputs.some(Cooking.isMince)){
     const bun=!h.inputs.includes('smallSheet'),sheet=bun?'面皮':'小面饼';
     const [first,second]=Cooking.orderedMinces(h.inputs).map(Cooking.label);
     if(!h.progress&&second)return '先把左边的'+first+'拖到'+sheet+'中央。';
     if(h.progress===1)return '再把右边的'+second+'拖到'+first+'上。';
     if(!h.progress)return '把右边的'+first+'拖到'+sheet+'中央，或先从食材栏加另一种糜。';
     if(bun)return h.progress===2?'捏住面皮的左边或右边，向馅料上方拢起。':
       '把'+(h.fold<0?'右':'左')+'边也拉到中央，在顶部捏紧包子口。';
     if(h.progress===2)return '捏住饺子皮的左边或右边，向中间折。';
     return '把'+(h.fold<0?'右':'左')+'边也拉到中间，捏紧收口。'
   }
   if(h.progress===0&&h.inputs.includes('appleSlices'))return '把右边的苹果片拖到面饼中央。';
   if(h.progress===0)return h.inputs.includes('butter')?'把左边的黄油拖到面饼上。':'把右边的奶酪拖到面饼上，也可以先加黄油。';
   if(h.progress===1)return '把右边的奶酪拖到抹好黄油的面饼上。';
   if(h.progress===2)return '捏住面饼的左侧或右侧，向中间折。';
   return '把'+(h.fold<0?'右':'左')+'侧面饼也折过来，包好馅料。'
 }
 function cut(h,action,path){
   if(action==='finish'){
     if(!h.cuts.length)return '先切一刀';
     h.done=true;h.progress=0
   }else if(action==='undo'){
     if(!h.cuts.length)return '还没有下刀';
     h.cuts.pop();h.progress--
   }else{
     if(action!=='gesture'||!validPath(path))return steps.cut.hint;
     const pos=path.findLast(([,y])=>y>=30&&y<=78);
     if(!pos)return '请在食材上落刀';
     const x=Math.round(pos[0]*10)/10;
     if(Math.abs(x-50)>=cutRadius(h.inputs[0]))return '请在食材上落刀';
     h.cuts.push(x);h.progress++
   }
   return ''
 }
 function roll(h,action,{path,seconds}){
   const tool=step(h);
   if(action==='finish'){
     if(!h.progress)return tool==='crush'?'先用擀面杖碾碎烤干面包。':'先推开面团，让面饼成型。';
     if(tool==='roll')h.thickness=rollThickness(h.progress);
     h.done=true
   }else{
     if(action!=='gesture'||!validPath(path)||!grip(tool,path[0])||!Number.isFinite(seconds)||seconds<=0)return steps[tool].hint;
     const y=path.at(-1)[1],amount=Math.abs(y-path[0][1])/rollDistance;
     if(!amount||seconds+1e-6<amount*steps[tool].seconds)return steps[tool].hint;
     h.roll=y;h.progress=Math.round((h.progress+amount)*1e6)/1e6
   }
   return ''
 }
 // Use the board's actual aspect ratio. Crossing the centre or leaving the
 // pot breaks the arc instead of counting a jump as half a revolution.
 const stirTurn=Math.PI*2;
 function turn(path,keepReversals=false){
   if(!validPath(path))return 0;
   let angle=0,last,completed=0;
   for(const [x,y] of path){
     const u=x-50,v=(y-55)*(.0098/.0132),r=Math.hypot(u,v);
     if(r<3.5||r>24){last=undefined;continue}
     const a=Math.atan2(v,u);
     if(last!==undefined){
       const diff=Math.atan2(Math.sin(a-last),Math.cos(a-last));
         if(keepReversals&&angle*diff<0&&Math.abs(angle)>1.7){
           completed+=Math.abs(angle);angle=0
         }
       if(Math.abs(diff)<1.7)angle+=diff
     }
     last=a
   }
   return keepReversals?completed+Math.abs(angle):angle
 }
 const mixedTurns=path=>turn(path,true)/stirTurn;
 // A continuous back-and-forth motion can contain multiple full spreads.
 // Require a real change of direction before counting the next one.
 function spreads(path){
   if(!validPath(path)||!onDough(path[0]))return 0;
   let start=path[0],end=start,count=0;
   for(const p of path){
     const d=distance(start,end);
     if(d>=11&&distance(end,p)>3&&(end[0]-start[0])*(p[0]-end[0])+(end[1]-start[1])*(p[1]-end[1])<0){
       count++;start=end;end=p
     }else if(distance(start,p)>d)end=p
   }
   return count+Number(distance(start,end)>=11)
 }
 function gesture(tool,n,path){
   if(!validPath(path))return 0;
   if(tool==='layer')return +onDough(path.at(-1));
   if(tool==='knead')return +(grip(tool,path[0])&&travel(tool,path[0],path.at(-1))>=11);
   if(tool==='spread')return spreads(path);
   if(tool==='stir')return mixedTurns(path);
   const [x,y,u,v]=target(tool,n);
   if(tool==='crack'||tool==='pour')return +hit(path.at(-1),x,y);
   const start=path.findIndex(p=>hit(p,x,y));
   return +(start>=0&&path.slice(start+1).some(p=>hit(p,u,v)))
 }
 function attach(g){
   const s=g.own;
   const pair=(o,kind)=>s.objects.find(a=>a.kind===kind&&same(a,o));
   const station=o=>o?.kind==='stove'?pair(o,'pot')||o:o;
   const supported=o=>o?.kind==='oven'||o?.kind==='pot'&&!!pair(o,'stove');
   const near=o=>!!o&&!g.run&&!g.guest&&g.p.hp>0&&World.buildGroups.厨房家具.includes(o.kind)&&s.objects.includes(o)&&
     World.dist(g.p,o)<=3.4&&Math.abs((o.y||0)-g.p.y)<1.6&&g.sight().visible(o);
   const nearby=()=>s.objects.filter(o=>near(o)&&station(o)===o);
   // Hold the start of an arc until the spoon has travelled beyond a
   // quarter turn. That rules out rocking between two points and gives
   // deliberate, slow circles the same coverage as fast ones.
   let arc,credit,unconfirmed,pendingTurns,idle;
   function resetArc(){arc=credit=unconfirmed=pendingTurns=idle=0}
   resetArc();
   function stir(h,path,seconds,rise){
     const delta=turn(path);
     if(delta*arc<0)resetArc();
     if(delta)idle=0;
     else if((idle+=seconds)>.16&&!credit){resetArc();return}
     arc+=delta;
     pendingTurns+=Math.min(Math.abs(delta)/stirTurn,seconds*4);
     credit+=Math.abs(delta)/2.4;
     unconfirmed+=rise*Math.min(1,credit/seconds);
     credit=Math.min(.12,Math.max(0,credit-seconds));
     if(Math.abs(arc)>1.7){
       h.stirred=Math.min(h.heat,h.stirred+unconfirmed);
       h.turns+=pendingTurns;
       unconfirmed=pendingTurns=0
     }
   }
   function finishHeating(h){
     h.fire=0;h.lid=false;h.done=true;resetArc()
   }
   function command(facility,action,data={}){
     if(!near(facility))return '请靠近厨房家具';
     const o=station(facility),h=s.kitchen,tool=step(h);
     if(action==='start'||action==='continue'||action==='combine'){
       // Continue uses the actual portion on the counter. It does not need a
       // spare inventory cell and cannot pick a better stack out of storage.
       if(action==='start'&&h)return '先取出或取消当前这份食材';
       const previous=action==='continue'?resting(h):h?.previous;
       const held=result(previous);
       if(action==='continue'&&(!held||!Object.hasOwn(intermediates,held)))return '先完成当前操作';
       if(action==='combine'&&(!untouched(h)||o.kind!==h.station))return '食材已经开始加工';
       const p=match(o.kind,data.inputs,data.tool);
       if(!p||held&&!p.inputs.includes(held)||action==='combine'&&!h.inputs.every(k=>p.inputs.includes(k)))return '这些食材暂时不能在这里加工';
       if(heating(p.tool)&&!supported(o))return '请用搬运工具把煮锅放在灶台上';
       const chosen=data.spices===undefined?[]:data.spices;
       if(!Array.isArray(chosen)||chosen.length>Cooking.spices.length)return '香料无效';
       const spices=Cooking.ordered(chosen);
       if(spices.length!==chosen.length||spices.length&&!Cooking.canSeason(p.output))return '这一步不能添加这些香料';
       const counts=remainingStock(s,previous);
       if(held)counts[held]=1;
       const lack=missing(p,counts);
       for(const k of spices)if(!(counts[k]>0))lack.push(Cooking.label(k));
       if(lack.length)return '还缺少'+lack.join('、');
       const batch=begin(p);
       if(previous)batch.previous=previous;
       const fish=p.inputs.find(Inventory.isFish);
       if(fish){
         const options=catches(s,fish);
         batch.catch=data.catch===undefined?options[0]:options.find(i=>sameCatch(i,data.catch));
         if(!batch.catch)return '所选渔获已不在背包或仓库中'
       }
       const sheet=p.inputs.find(hasCrust);
       if(sheet&&sheet===held){
         if(previous.thickness)batch.thickness=previous.thickness
       }else if(sheet){
         const options=sheets(s,sheet),thickness=data.thickness??options[0];
         if(!options.includes(thickness))return '没有这种厚度的面饼';
         if(thickness)batch.thickness=thickness
       }
       const hydrated=p.inputs.find(Cooking.holdsWater);
       if(hydrated){
         const portion=materials(s,batch).find(u=>u.key===hydrated)?.item;
         if(!portion)return '当前食材已不在背包或仓库中';
         batch.waterLevel=portion.waterLevel??100
       }
       if(spices.length){
         const carried=flavor(s,batch);
         if(spices.some(k=>carried.includes(k)))return '原料已经加过这种香料了';
         batch.spices=spices
       }
       s.kitchen=batch;resetArc()
     }else if(!h)return '请先选择起始食材';
     else if(action==='cancel')delete s.kitchen;
     else if(action==='take'){
       if(o.kind!==h.station)return '请回到对应厨具取出';
       const portion=resting(h);
       if(!portion)return '请先完成当前操作';
       const error=collect(s,portion);if(error)return error
     }else{
       if(!tool||o.kind!==steps[tool].station)return '请使用对应厨具';
       if(action==='season'){
         if(!Cooking.canSeason(operation(h)?.output))return '这一步不能额外调味';
         const k=data.item;
         if(tool!=='boil'||h.lid||!supported(o)||!Cooking.spices.includes(k))return '揭开锅盖再调味';
         if(flavor(s,h).includes(k))return '已经放过这种香料了';
         if(!(remainingStock(s,h)[k]>0))return '还缺少'+Cooking.label(k);
         h.spices=Cooking.ordered([...(h.spices||[]),k])
       }else if(h.prep?.item==='waterJug'&&action==='finish'){
         if(!h.prep.amount)return '先往面粉里倒些水。';
         h.waterLevel=Math.max(1,Math.round(h.prep.amount*100));
         h.liquid='waterJug';delete h.prep;h.done=true
       }else if(h.prep){
         const stage=motion(h);
         if(action!=='gesture'||!gesture(stage,0,data.path))return stage==='pour'?'按住面粉中央倒水':stage==='crack'?'轻点鸡蛋敲裂蛋壳':'向右拖开蛋壳';
         if(stage==='pour'){
           if(!Number.isFinite(data.seconds)||data.seconds<=0)return '按住面粉中央倒水';
           h.prep.amount=Math.min(2,h.prep.amount+data.seconds/pourSeconds)
         }else if(stage==='crack')h.prep.amount=.2;
         else{h.liquid='egg';delete h.prep;h.done=true}
       }else if(tool==='coat'){
         if(action!=='gesture'||!validPath(data.path)||!onDough(data.path.at(-1)))return '轻点砧板上的食材。';
         h.progress++;
         h.done=h.progress===h.inputs.length-1
       }else if(tool==='cut'){
         const error=cut(h,action,data.path);if(error)return error
       }else if(rolling(tool)){
         const error=roll(h,action,data);if(error)return error
       }else if(tool==='fill'){
         if(action==='add'&&data.item==='butter'&&h.progress===0&&h.inputs.includes('cheese')&&!h.inputs.includes('butter')){
           if(!stock(s).butter)return '还缺少黄油';
           h.inputs.push('butter')
         }else{
           if(action!=='gesture'||!validPath(data.path))return fillHint(h);
           const {grab,side,stroke}=filling(h,data.path);
           if(stroke<1)return fillHint(h);
           if(h.progress===2)h.fold=side;
           h.progress=grab==='fold'?h.progress+1:!h.progress&&h.inputs.length===3?1:2;
           if(h.progress===steps.fill.count){h.done=true;h.progress=0}
         }
       }else if(heating(tool)){
         if(!supported(o))return '请用搬运工具把煮锅放在灶台上';
         if(action==='lid'&&tool==='boil'){h.lid=!h.lid;resetArc()}
         else if(action==='fire'&&[1,2,3].includes(data.level))h.fire=data.level;
         else if(action==='finish'){
           if(!h.heat)return '请先加热食材。';
           if(operation(h).output==='dryBread'&&h.heat<=maxHeat)return '面包还没干透，烤到深褐色再出炉。';
           finishHeating(h)
         }else return '请选择火力'
       }else if(action==='finish'&&manual(tool)){
         if(!h.progress)return steps[tool].hint;
         h.done=true
       }else{
         if(action!=='gesture')return '请按提示操作';
         const n=gesture(tool,h.progress,data.path);
         if(!n||steps[tool].seconds&&(!Number.isFinite(data.seconds)||data.seconds<steps[tool].seconds))return steps[tool].hint;
         h.progress+=n;
       }
     }
     g.changed();g.share();
     return ''
   }
   // Closing the first-person panel pauses the heat instead of burning food off screen.
   function tick(o,dt,path){
     const h=s.kitchen;
     if(!h?.fire||!near(o)||!supported(o)||!Number.isFinite(dt)||dt<=0)return;
     const p=operation(h);
     if(h.done||p?.station!==o.kind)return;
     const boil=p.tool==='boil',seconds=Math.min(.25,dt);
     const rise=seconds*(boil?[0,6,9,13]:[0,9,16,26])[h.fire]*(h.lid?1.3:1);
     h.heat=Math.min(100,h.heat+rise);
     if(boil&&!h.lid)stir(h,path,seconds,rise);
     if(h.heat===100){
       finishHeating(h);
       g.changed();g.share();
       return true
     }
   }
   return {station,supported,near,nearby,command,tick}
 }
 return {valid,migrate,attach,compatible,match,operation,result,resting,untouched,step,motion,heating,heatIssue,rolling,stock,remainingStock,catches,sameCatch,missing,target,hit,pourSeconds,
   grip,travel,filling,fillHint,cutEdges,cutInfo,quality,flavor,isSheet,sheets,rollThickness,rollDistance,manual,
   turn,mixedTurns,spreads,stirRatio,score,effort,materials,ingredients}
})();
