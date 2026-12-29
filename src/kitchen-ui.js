// Shared by the island panel and the disposable kitchen preview.
window.KitchenUI=(g,root,facility,preview)=>{
 'use strict';
 const C=Cooking,K=Kitchen,api=g.kitchen,s=g.own;
 const img=id=>'<img alt="" draggable="false" src="'+Icons.url(id)+'">';
 const btn=(action,label,cls='',disabled=false)=>'<button type="button" data-cook="'+action+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
 const kinds=['cuttingBoard','pot','oven'];
 const nearby=k=>api.nearby().find(o=>o.kind===k&&(k!=='pot'||api.supported(o)))||api.nearby().find(o=>o.kind===k);
 const stationName=k=>World.db[k];
 facility=api.station(facility);
 let kind=s.kitchen?.station||(kinds.includes(facility.kind)?facility.kind:kinds.find(nearby)||'cuttingBoard');
 let focus=!s.kitchen&&facility.kind==='recipeStand'?'tomatoNoodles':'';
 const usesCatch=id=>C.recipes[id].needs.some(k=>Inventory.isFish(k)||C.canSeason(k)&&usesCatch(k));
 const seafood=[...new Set(C.ids.filter(usesCatch).map(C.bookId))];
 // The book previews a variant without changing the ingredients on the board.
 let previewMinces=['cabbageMince'];
 const previewDish=(id=focus)=>C.presets[id]?.variants.find(d=>d.minces.length===previewMinces.length&&
   d.minces.every(k=>previewMinces.includes(k)))?.dish||id;
 let onlySeafood=false,selectedCatch;
 let inputs=[],added='',changedAt=-1;
 let drawerOpen=false,pantryOpen=true,toolFilter='',pending=[],reserved=[];
 let chosen=[],seasoned=[],seasonOpen=false;
 let pointer=null,marks=[],canvas,heldId=null,notice='',elapsed=0,age=0;
 let camera,playing=false,entered=0,look=null,yaw=0,tilt=0,lastStation;
 let stroke=0,gripped=false,finishing=false,release=null,reach=null;
 let thickness,used,carrying,swirl=0,flow=0,pendingTurn=0;
 const manualLabel={roll:'收杖',crush:'收杖',knead:'收手',stir:'收勺',spread:'抹好了',layer:'铺好了'};
 const gradeText=q=>Inventory.qualities[q].name;
 const gradeTag=q=>'<b style="color:'+Inventory.qualities[q].color+'">'+gradeText(q)+'</b>';
 const prepTitle={pour:'加水',crack:'敲蛋',split:'掰开蛋壳'};
 const prepHint={pour:'按住面粉中央倒水，松手暂停。看粉窝里的水量，倒好后收壶。',
   crack:'轻点鸡蛋，敲出一道裂缝。',split:'从裂缝向右拖，双手掰开蛋壳。'};
 function renderSteps(h){
   const p=K.operation(h),prep=prepTitle[K.motion(h)];
   if(h.done){
     const ready=K.result(h);
     if(!C.ids.includes(ready))return '<span class="done">✓ 已完成</span>';
     const points=K.score(s,h,used);
     return '<span class="done">料理评分　'+points+' 分　'+gradeTag(C.grade(points))+'</span>'
   }
   if(p.tool==='boil'&&h.fire)return '<span class="working">'+(h.lid?'加盖煮制':'开锅煮制')+'</span>';
   if(p.tool==='coat')return '<span class="working">'+(h.progress?'裹面包糠':'裹面粉')+'</span>';
   if(p.tool==='cut')return '<span class="working">'+(h.cuts.length?h.cuts.length+' 刀':C.isDough(h.inputs[0])?'切面剂子':'自由切片')+'</span>';
   if(p.tool==='fill'){
     const stage=C.isRawPastry(p.output)&&h.progress<2?'放'+C.label(p.inputs[h.progress+1]):[
       h.inputs.includes('butter')?'抹黄油':h.inputs.includes('appleSlices')?'放苹果片':'放馅料',
       '放奶酪','折起面皮','包好收口'][h.progress];
     return '<span class="working">'+stage+'</span>'
   }
   return '<span class="working">'+(prep||p.title)+'</span>'
 }
 function fillingOptions(){
   const options=C.fillings.map(({mince,name})=>{
     const chosen=previewMinces.includes(mince);
     return btn('filling:'+mince,img(mince)+name,chosen?'chosen':'',!chosen&&previewMinces.length===2)
   });
   return '<div class="cook-note"><b>试配'+C.label(focus)+'</b>　任选一两种馅，双馅时再点一次可去掉一种。</div>'+
     '<div class="cook-tabs cook-fillings">'+options.join('')+'</div>'
 }
 function pastrySteps(plan){
   const cuts=plan.filter(p=>C.isMince(p.output));
   const food=cuts.map(p=>C.label(p.inputs[0])).join('和'),minces=cuts.map(p=>C.label(p.output)).join('、');
   const bun=focus==='buns';
   return '<li><b>备馅</b> 把'+food+(cuts.length>1?'分别':'')+'剁成<span>'+minces+'</span>，收进背包。</li>'+
     '<li><b>擀皮</b> 面粉加水或鸡蛋揉成团，'+(bun?'整团擀成厚度适中的<span>面饼</span>。':'切成面剂子，擀成<span>小面饼</span>。')+'</li>'+
     '<li><b>包馅</b> 从食材栏取馅，'+(cuts.length>1?'先左后右':'')+'拖到饼中央，'+(bun?'拢起面皮捏紧顶部。':'捏紧两边。')+'</li>'+
     (bun?'<li><b>烤箱</b> 放入生包子，观察面皮颜色，烤至金黄后出炉。</li>':
       '<li><b>煮锅</b> 放入生水饺，开火后画圈搅拌，看汤色和气泡关火。</li>')
 }
 function book(){
   const list=(onlySeafood?seafood:C.bookIds).map(id=>btn('pick:'+id,img(previewDish(id))+'<span>'+C.label(id)+'</span>'+(s.cookbook?.includes(id)?'<i>✓</i>':''),
     'cook-entry'+(focus===id?' selected':'')+(s.cookbook?.includes(id)?' collected':''))).join('');
   const shown=previewDish(),r=C.recipes[shown];
   const ingredientName=k=>({waterJug:'清水或鸡蛋',wetFlour:'加水或加蛋面粉',dough:'面团或鸡蛋面团',
     doughSheet:'面饼或鸡蛋面饼',cutNoodles:focus==='noodles'?'生面条':'任意生面条'})[k]||C.label(k);
   const method=p=>p.output==='cheeseDough'?'包入奶酪，可加黄油':p.tool==='boil'?'开火搅拌':p.title;
   const plan=focus==='codBurger'?[...C.recipes.friedCod.list,...r.list]:r.list;
   const steps=C.presets[focus]?pastrySteps(plan):plan.map(p=>'<li><b>'+stationName(p.station)+'</b> '+p.inputs.map(ingredientName).join(' ＋ ')+
     '　<span>'+method(p)+' → '+ingredientName(p.output)+'</span></li>').join('');
   const coat=plan.find(p=>p.tool==='coat');
   const tip=coat?'<div class="cook-note"><b>'+(coat.inputs.includes('breadCrumbs')?'必备':'可选')+' · 面包糠</b>　面包或面包片烤至深褐，在砧板台碾碎。裹好面粉后再裹面包糠，然后下锅油炸。食用油在食品售货铺购买。</div>':'';
   const pairs=C.spices.filter(k=>C.spiceBuff(shown,k)).map(k=>img(k)+C.label(k)+' · '+C.bonusText(C.spiceBuff(shown,k)));
   return '<section class="cook-book"><div class="cook-caption"><strong>食谱册</strong><span>取出成品后点亮</span></div>'+
     '<div class="cook-tabs">'+btn('filter:all','全部 '+C.bookIds.length,onlySeafood?'':'chosen')+
     btn('filter:seafood','海鲜 '+seafood.length,onlySeafood?'chosen':'')+'</div>'+
     '<div class="cook-list">'+list+'</div></section><section class="cook-counter">'+
     '<div class="cook-scene"><canvas></canvas><span>成品</span></div><div class="cook-recipe">'+img(shown)+'<h2>'+r.name+
     '</h2><b>'+C.bonusText(r.buff)+'</b></div>'+(C.presets[focus]?fillingOptions():'')+'<ol class="cook-method">'+steps+'</ol>'+tip+
     (pairs.length?'<div class="cook-pairs">推荐香料'+pairs.map(v=>'<span>'+v+'</span>').join('')+'</div>':'')+'</section>'
 }
 function spiceTray(output,counts,inPot=false){
   const cards=C.spices.map(k=>{
     const buff=C.spiceBuff(output,k),selected=seasoned.includes(k);
     const carried=selected&&(inPot||!chosen.includes(k)),left=counts[k]||0;
     const perk=buff?C.bonusText(buff).replace('体力恢复','回体').replace('上限','').replace('攻击力','攻击'):'仅调味';
     const action=inPot?'season:':'spice:';
     return btn(action+k,img(k)+'<i>'+(selected?'✓':left)+'</i><span>'+C.label(k)+'</span><small>'+perk+'</small>',
       'cook-entry'+(buff?' paired':'')+(selected?' selected':''),carried||!selected&&!left)
   }).join('');
   return '<div class="cook-spices"><div class="cook-caption"><strong>可选香料</strong><span>'+
     (inPot?'点选后直接入锅':'每种最多一份')+'</span></div><div class="cook-list">'+cards+'</div></div>'
 }
 const tools=[['roll','rollingPin','擀面杖'],['cut','cleaver','菜刀'],['stir','cookLadle','汤勺']];
 const toolFor=p=>K.rolling(p?.tool)?'roll':p?.tool==='boil'?'stir':p?.tool;
 const selection=()=>K.match(kind,inputs,toolFilter==='cut'?'cut':undefined);
 const rack=(active,canUse)=>'<div class="cook-tools" aria-label="厨具">'+tools.map(([key,icon,name])=>
   btn('tool:'+key,img(icon)+'<span>'+name+'</span>',key===active?'chosen':'',!canUse(key))).join('')+'</div>';
 const card=(key,action,n,selected=false,disabled=false)=>btn(action+':'+key,img(key)+'<span>'+C.label(key)+'</span><i>'+(selected?'✓':n)+'</i>',
   'cook-entry'+(selected?' selected':'')+(!n&&!selected?' empty':''),disabled);
 const onTable=h=>h.done?[K.result(h)]:K.untouched(h)?h.inputs:[];
 function canMix(h,k){
   const table=onTable(h);
   if(!table.length||table.includes(k)||pending.includes(k)||h.done&&C.ids.includes(table[0]))return false;
   return K.compatible(kind,[...table,...pending,k]).length>0
 }
 function canSwitch(h,key){
   const current=toolFor(K.operation(h));
   if(!h.done&&key===current)return true;
   if(K.untouched(h)&&C.isDough(h.inputs[0])&&K.match(kind,h.inputs,key))return true;
   if(!h.progress&&!h.done)return false;
   const next=K.operation(h)?.output;
   return toolFor(K.match(kind,[next]))===key
 }
 function drawer(h){
   const toggle='<button type="button" data-cook="drawer" class="cook-handle" aria-expanded="'+drawerOpen+
     '" aria-controls="cook-drawer">'+(drawerOpen?'收起 ›':'‹ 食材栏')+'</button>';
   if(!drawerOpen)return toggle;
   const counts=K.stock(s);
   for(const u of K.ingredients(used))counts[u.key]=(counts[u.key]||0)-1;
   const keys=[...new Set(K.compatible(kind,[]).flatMap(p=>p.inputs))].filter(k=>counts[k]>0);
   const here=keys.filter(k=>pending.includes(k)||canMix(h,k));
   const later=keys.filter(k=>!here.includes(k));
   const list=(ids,action,picks)=>'<div class="cook-list cook-pantry">'+ids.map(k=>card(k,action,counts[k],picks.includes(k))).join('')+'</div>';
   const season=K.step(h)==='boil'&&!h.lid&&!seasonOpen?spiceTray(K.operation(h).output,K.stock(s),true):'';
   return '<aside id="cook-drawer" class="cook-drawer">'+
     '<div class="cook-caption"><strong>食材栏</strong>'+toggle+'</div>'+
     rack(!h.done&&toolFor(K.operation(h)),key=>canSwitch(h,key))+
     '<div class="cook-shelves">'+(here.length?'<h3>加入当前食材</h3>'+list(here,'mix',pending):'')+
     season+'<h3>下一份备料</h3>'+
     (later.length?list(later,'reserve',reserved):'<small>没有其他可用食材</small>')+'</div>'+
     '<small>'+(reserved.length?'已备好　'+reserved.map(C.label).join('、'):'点选或拖到台上，再点一次拿回。')+'</small></aside>'
 }
 function pantry(counts){
   const held=K.result(carrying);
   if(held){
     for(const u of K.ingredients(K.materials(s,carrying)))counts[u.key]=(counts[u.key]||0)-1;
     counts[held]=(counts[held]||0)+1
   }
   const possible=K.compatible(kind,inputs),p=selection();
   const fish=inputs.find(Inventory.isFish),catches=fish?K.catches(s,fish):[];
   selectedCatch=catches.find(i=>K.sameCatch(i,selectedCatch))||catches[0];
   const specimen=selectedCatch?'<div class="cook-needs cook-catch">'+C.label(fish)+'　'+Fish.size(selectedCatch)+
     (catches.length>1?btn('changeCatch','换一'+Fish.species[fish].unit+'　'+(catches.indexOf(selectedCatch)+1)+' / '+catches.length):'')+'</div>':'';
   const sheet=inputs.find(C.hasCrust),options=sheet?sheet===held?[carrying.thickness]:K.sheets(s,sheet):[];
   if(!options.includes(thickness))thickness=options[0];
   const sizes=options.length>1?options.map(n=>btn('sheet:'+n,C.sheetNames[n],thickness===n?'chosen':'size')).join(''):'';
   const seasoning=C.canSeason(p?.output);
   const carried=seasoning?K.flavor(s,{inputs}):[];
   chosen=seasoning?chosen.filter(k=>!carried.includes(k)):[];
   seasoned=C.ordered([...carried,...chosen]);
   const all=[...new Set(K.compatible(kind,[]).filter(a=>!toolFilter||toolFor(a)===toolFilter).flatMap(a=>a.inputs))]
     .filter(k=>!C.isRawPastry(k)||counts[k]||inputs.includes(k));
   const canAdd=k=>!inputs.includes(k)&&possible.some(a=>a.inputs.includes(k));
   const rank=k=>inputs.includes(k)?0:canAdd(k)?counts[k]?1:2:3;
   all.sort((a,b)=>rank(a)-rank(b));
   const cards=all.map(k=>{
     const selected=inputs.includes(k),n=counts[k]||0;
     const vacant=!n&&!selected;
     return card(k,'item',n,selected,vacant||!selected&&!canAdd(k))
   }).join('');
   const slots=inputs.map(k=>btn('item:'+k,img(k)+C.label(k)+(k===sheet&&thickness&&!sizes?'（'+C.sheetNames[thickness]+'）':'')+' ×','chosen')).join('')+sizes;
   const missing=p?K.missing({inputs:[...inputs,...chosen]},counts):[];
   const unsupported=kind==='pot'&&!api.supported(facility);
   let guide;
   if(!inputs.length)guide=kind==='pot'?'从食材栏放入食材。试试把番茄片和生面条一起煮。':
     kind==='oven'?'放进面团、猪排或其他待烤食材，再选择火力。':'放上食材切配或和面。每一步做好后都可以取出。';
   else if(missing.length)guide='还缺少'+missing.join('、');
   else if(kind==='cuttingBoard'&&inputs.length===1&&inputs[0]==='flour')guide='从食材栏再放入清水或鸡蛋，也可以给鳕鱼排或鱿鱼圈裹粉。';
   else if(p?.inputs[0]==='flour')guide=inputs.includes('egg')?'点击「和面」，敲开鸡蛋，把蛋液打入面粉。':'点击「和面」，按住面粉中央倒水。';
   else if(p?.tool==='coat')guide=C.isBreaded(p.output)?'轻点食材裹粉，再点一次裹面包糠。':'可以只裹面粉，也可以再放一份面包糠。';
   else if(p?.output==='smallSheet')guide='把面剂子擀成圆薄的小面饼，再取菜糜或肉糜包水饺。';
   else if(p?.tool==='roll')guide='整团擀成面饼可以包包子，换菜刀切面剂子可以做饺子皮。';
   else if(p?.output==='doughPortions')guide='切好的面剂子可以烤小面包，或擀成饺子皮。';
   else if(p?.output==='cabbageSlices')guide='切成白菜丝煮面，或剁成白菜糜做馅。';
   else if(C.isRawPastry(p?.output))guide=p.inputs.length===3?'先放'+C.label(p.inputs[1])+'，再放'+C.label(p.inputs[2])+'，最后捏紧收口。':
     '可以直接包单馅'+(C.isRawBun(p.output)?'包子':'水饺')+'，也可以再选另一种糜。';
   else if(C.isBun(p?.output))guide='将生包子放进烤箱，等面皮烤至金黄时出炉。';
   else if(inputs.includes('smallSheet'))guide='从食材栏任选一种或两种糜做水饺馅。';
   else if(inputs.some(C.isMince))guide='选面饼或鸡蛋面饼做包子，选小面饼做水饺。馅料任选一两种。';
   else if(p?.tool==='crush')guide=C.steps.crush.hint;
   else if(p?.output==='dryBread')guide='把面包烤到深褐色，再放到砧板台碾成面包糠。';
   else if(p?.output==='codBurger')guide='轻点面包片夹入炸鳕鱼排，铺好后合上汉堡。';
   else if(p?.output==='codFillets')guide='切成鱼排后，打开食材栏取面粉裹在鱼排上。';
   else if(p?.output==='squidRings')guide='切成圈后可以烤、裹面包糠油炸，或加入番茄海鲜煲。';
   else if(p?.output==='tunaSteaks')guide='切好金枪鱼排，再送入烤箱。';
   else if(p?.output==='applePuddingMix')guide='轻点布丁糊，铺上苹果片。';
   else if(p?.output==='applePorkPrep')guide='轻点猪排，把苹果片铺在表面。';
   else if(p?.output==='porkSlices')guide='可以切成肉片下锅，也可以先放上苹果片。';
   else if(p?.output==='porkSandwich')guide='轻点面包片，夹入烤猪排。';
   else if(!p&&kind==='cuttingBoard'&&inputs.includes('breadSlices'))guide='可以抹果酱、焗奶酪，或夹入番茄沙拉、烤猪排、炸鳕鱼排。';
   else if(!p&&inputs.includes('porkSlices'))guide='生猪肉片配任意生面条，再加番茄片或白菜丝。';
   else if(p?.output==='appleMash')guide='在锅里把苹果片和蜂蜜拌成果泥。';
   else if(p?.output==='rawApplePie')guide='把苹果片铺到面饼中央，再折起两边的派皮。';
   else if(p?.output==='butterDough')guide='可以只包黄油，也可以再放一份奶酪。';
   else if(p?.tool==='fill')guide=inputs.includes('butter')?'抹上黄油，放好奶酪，再折起面饼。':'把奶酪包进面饼，也可以先加黄油。';
   else if(p?.output==='cutNoodles')guide='取一两种糜做包子，或直接切面条。也可以用黄油、奶酪或苹果片包馅。';
   else if(p?.tool==='cut')guide=C.steps.cut.hint;
   else if(unsupported&&K.heating(p?.tool))guide='请先把煮锅放到灶台上。';
   else if(p?.tool==='fry')guide=C.steps.fry.hint;
   else{
     const more=all.filter(canAdd);
     const remaining=possible.map(a=>a.inputs.filter(k=>!inputs.includes(k)).map(k=>
       ['wideStrips','fineStrips','cutNoodles'].includes(k)?'任意生面条':C.label(k)).join(' ＋ '));
     guide=!p?'还需要'+[...new Set(remaining)].join('，或')+'。':
       more.length?'可以直接'+p.title+'，也可再加'+more.map(C.label).join('、')+'。':'准备好了。取出时扣除这次用到的食材。'
   }
   if(seasoned.length&&!missing.length&&!(unsupported&&K.heating(p?.tool))){
     const perks=seasoned.map(k=>C.spiceBuff(p.output,k)).filter(Boolean).map(C.bonusText);
     guide=perks.length?'香料加成　'+perks.join(' · '):'这份搭配只改变风味，没有额外属性。'
   }
   if(!nearby(kind))guide='靠近'+stationName(kind)+'按 F 开始操作。';
   const disabled=!p||missing.length||!nearby(kind)||unsupported&&K.heating(p?.tool);
   return '<section class="cook-counter"><div class="cook-scene"><canvas></canvas><span>'+stationName(kind)+'</span></div>'+
     '<div class="cook-load">'+(slots||'<small>等待放入食材</small>')+'</div>'+specimen+
     '<div class="cook-help" role="status">'+(notice||guide)+'</div>'+
     '<div class="cook-ctrl">'+btn('start',p?p.title:'开始加工','cook-go',disabled)+
     (p?.tool==='roll'&&C.isDough(p.inputs[0])?btn('tool:cut','切面剂子','',disabled):'')+
     (inputs.length?btn('clear',held?'放回'+stationName(carrying.station):'全部拿回'):'')+'</div></section>'+
     (pantryOpen?'<section class="cook-book"><div class="cook-caption"><strong>食材栏</strong><span>背包 ＋ 仓库</span></div>'+
     rack(toolFilter,key=>possible.some(a=>toolFor(a)===key)||!inputs.length&&!!nearby(key==='stir'?'pot':'cuttingBoard'))+
     '<div class="cook-list cook-pantry">'+cards+'</div>'+(seasoning?spiceTray(p.output,counts):'')+
     '<div class="cook-details"><small>点选或拖入食材，再点一次即可拿回。</small></div></section>':'')
 }
 function workspace(counts){
   const tabs=kinds.map(k=>btn('station:'+k,stationName(k),!focus&&kind===k?'chosen':'',!nearby(k))).join('');
   const history=btn('book','食谱册　'+(s.cookbook?.length||0)+' / '+C.bookIds.length,focus?'chosen':'');
   return '<div class="cook-main"><div class="cook-head">'+img('book')+'<h1>海岛厨房</h1><div class="cook-tabs">'+tabs+history+
     (focus?'':btn('pantry',pantryOpen?'收起食材栏':'展开食材栏'))+'</div>'+
     (preview?btn('reset','重置试玩'):'<button class="close" data-go="close" aria-label="离开厨房">×</button>')+
     '</div><div class="cook-layout'+(focus?' reading':pantryOpen?'':' collapsed')+'">'+(focus?book():pantry(counts))+'</div></div>'
 }
 function storage(portion){
   const ready=K.result(portion);
   const targets=kinds.filter(k=>k!==kind&&nearby(k)&&K.compatible(k,[ready]).length);
   return btn('take','收进背包')+targets.map(k=>btn('take:'+k,k==='pot'?'放进煮锅':k==='oven'?'放进烤箱':'放上砧板')).join('')
 }
 function render(){
   if(!playing&&!carrying&&s.kitchen?.done)advance();
   const h=carrying?null:s.kitchen,tool=K.step(h),phase=K.motion(h);
   const ready=K.result(h),active=C.steps[tool],hot=K.heating(tool);
   const o=facility=facility.kind===kind&&api.near(facility)?facility:nearby(kind)||facility;
   const available=kind===o.kind&&(!hot||api.supported(o));
   const title=stationName(kind),current=ready||h?.inputs[0];
   let guide='',controls='',tray='',effect='';
   if(h){
     used=K.materials(s,h);
     seasoned=K.flavor(s,h,used);
     if(!available)guide='需要'+(hot&&kind==='pot'?'灶台上的煮锅':title)+'。请靠近它按 F 继续。';
     else if(ready){
       const meal=C.ids.includes(ready);
       const quality=meal&&ready!=='bread'?K.quality(s,h,used):0;
       if(meal)effect='<small>吃完后替换原有食物增益，持续到死亡。</small>';
       guide=meal?C.bonusText(C.bonus({recipe:ready,quality,spices:seasoned})):
         (K.compatible(kind,[ready]).length?'打开右侧食材栏，选取要搭配的食材。':'可以换用其他厨具，或收进背包。');
       if(C.isSheet(ready))guide='可以留在砧板上切面或包馅，也可以收进背包。';
       if(ready==='smallSheet')guide='打开食材栏，任选一种或两种糜包水饺。';
       if(C.isMince(ready))guide='取整张面饼做包子，取小面饼做水饺，也可以先把馅收进背包。';
       if(C.isRawBun(ready))guide='包子已捏好。送进烤箱烤至金黄，或先收进背包。';
       if(C.isRawDumpling(ready))guide='水饺已经包好，放进煮锅煮熟，也可以先收进背包。';
       if(ready==='cabbageSlices')guide='把白菜丝和生面条一起下锅，还可以加生猪肉片。';
       if(ready==='puddingMix')guide='可以直接送进烤箱，也可以先在砧板台铺上苹果片。';
       if(ready==='appleSlices')guide='苹果片可以留在砧板台包馅、铺料，也可以放进煮锅。';
       if(ready==='dryBread')guide='把烤干面包放到砧板台，前后推拉擀面杖碾成面包糠。';
       if(ready==='breadCrumbs')guide='在砧板上取面粉和生鱿鱼圈或生鳕鱼排，裹好再下锅。';
       if(ready==='codFillets')guide='打开食材栏取面粉裹鱼排，也可以再加面包糠。';
       if(ready==='squidRings')guide='取面粉和面包糠裹好再炸。生圈也可以烤或煮海鲜煲。';
       if(ready==='flouredCod'||C.isBreaded(ready))guide='已经裹好了。放进灶台上的煮锅，加入食用油。';
       if(ready==='friedCod')effect='<small>也可以和面包片一起放到砧板台做鳕鱼汉堡。</small>';
       controls=storage(h)
     }else if(prepHint[phase]){
       guide=prepHint[phase];
       if(phase==='pour')controls=btn('finish','收壶','cook-go',!h.prep.amount)
     }else if(phase==='coat'){
       guide=h.progress?'再点一下食材，裹上面包糠。':active.hint
     }else if(phase==='cut'){
       guide=C.isSheet(h.inputs[0])&&!h.cuts.length?'打开食材栏选一两种糜做包子，或直接下刀切面。':active.hint;
       if(C.minceOf(current))guide=C.isMince(K.cutInfo(h).output)?'已切成'+C.label(C.minceOf(current))+'。可以收刀，或撤回重切。':
         '点击下刀。沿整块食材密密切细，可剁成'+C.label(C.minceOf(current))+'。';
       if(C.isDough(current))guide='在面团上点击分切。收刀后可以擀饺子皮，也可以烤小面包。';
       controls=btn('undo','撤回一刀','',!h.cuts.length)+btn('finish','收刀','cook-go',!h.cuts.length);
       if(C.isDough(current)&&!h.cuts.length&&!drawerOpen)controls+=btn('tool:roll','改用擀面杖')
     }else if(K.manual(phase)){
       guide=active.hint;
       if(phase==='layer'){
         if(h.inputs.includes('tomatoSlices'))guide='轻点番茄片撒上奶酪，铺好后收手。';
         else if(h.inputs.includes('puddingMix'))guide='轻点布丁糊铺上苹果片，铺好后收手。';
         else if(h.inputs.includes('porkChop'))guide='轻点猪排铺上苹果片，铺好后收手。';
         else if(h.inputs.includes('roastPork'))guide='轻点面包片放上烤猪排，铺好后合上三明治。';
         else if(h.inputs.includes('friedCod'))guide='轻点面包片夹入炸鳕鱼排，铺好后合上汉堡。';
         else guide='轻点面包铺上馅料，铺好后收手。'
       }
       controls=btn('finish',manualLabel[phase],'cook-go',!h.progress);
       if(phase==='roll'&&!h.progress&&C.isDough(current)&&!drawerOpen)controls+=btn('tool:cut','切面剂子');
       if(phase==='roll'&&current==='doughPortions')guide=K.resting(h)&&nearby('oven')?
         '推拉擀面杖做饺子皮，或直接放进烤箱烤小面包。':'前后推拉擀面杖，把小面饼擀薄，擀好后收杖。'
     }else if(phase==='fill'){
       guide=K.fillHint(h);
       if(h.progress===0&&h.inputs.includes('cheese')&&!h.inputs.includes('butter')){
         const amount=K.stock(s).butter||0;
         if(!amount)guide='把右边的奶酪拖到面饼上。';
         controls=btn('add:butter',img('butter')+'食材栏 · 取黄油（剩 '+amount+'）','',!amount)
       }
     }else if(hot){
       const drying=K.operation(h).output==='dryBread';
       guide=drying?'等面包烤到深褐色再出炉。':h.lid?'盖锅盖升温更快，揭盖才能观察汤色和搅拌。':active.hint;
       if(C.isRawBun(current))guide='看包子表面的颜色，烤至金黄时出炉。';
       controls=[1,2,3].map(n=>btn('fire:'+n,['小火','中火','大火'][n-1],n===h.fire?'chosen':'')).join('')+
         (tool==='boil'?btn('lid',h.lid?'揭盖':'盖锅盖')+btn('seasoning',seasonOpen?'收起香料':'调味',seasonOpen?'chosen':'',h.lid):'')+
         btn('finish',tool==='bake'?'出炉':tool==='fry'?'捞出':'关火','cook-go',!h.fire);
       if(tool==='boil'&&seasonOpen&&!h.lid)tray=spiceTray(K.operation(h).output,K.stock(s),true)
     }else guide=active.hint;
     if(!ready&&K.resting(h))controls+=storage(h.previous);
     if(pending.length){
       const items=[...onTable(h),...pending];
       const more=K.compatible(kind,items).map(p=>p.inputs.filter(k=>!items.includes(k)).map(C.label).join('、'));
       guide='已取出'+pending.map(C.label).join('、')+'，还需要'+[...new Set(more)].join('或')+'。'
     }
     controls+=btn('cancel',ready||h.previous?'退回原料':'取消加工','cook-cancel')
   }
   const wasPlaying=playing;
   playing=!!h;
   if(o!==lastStation||!wasPlaying&&playing){entered=elapsed;lastStation=o;yaw=tilt=0}
   root.innerHTML=playing?`<div class="cook-main cook-playing${drawerOpen?' with-drawer':''}">
     <canvas aria-label="${title}，${guide}"></canvas>
     <div class="cook-bar">
       ${img(current)}<div><strong>${ready?C.label(ready):h.inputs.map(C.label).join(' ＋ ')}</strong><small>${title}${seasoned.length?' · '+seasoned.map(C.label).join('、'):''}</small></div>
       <div class="cook-stages">${renderSteps(h)}</div>
       ${preview?'':'<button class="close" data-go="close" aria-label="暂停并离开厨房">×</button>'}
     </div>
     <div class="cook-overlay">${tray}<div class="cook-help" role="status">${notice||guide+effect}</div>
       <div class="cook-ctrl">${controls}</div></div>
     <div class="cook-look">右键拖动环顾</div>
     ${drawer(h)}
   </div>`:workspace(K.stock(s));
   root.querySelector('.cook-main').onclick=e=>{
     const b=e.target.closest('[data-cook]');
     if(b&&!b.disabled)go(b.dataset.cook)
   };
   canvas=root.querySelector('canvas');
   if(focus){
     const entry=root.querySelector('.cook-list .selected');
     if(entry){
       const list=entry.parentElement;
       list.scrollTop=entry.offsetTop-list.offsetTop-(list.clientHeight-entry.offsetHeight)/2
     }
   }
   pointer=null;heldId=null;marks=[];look=null;stroke=0;gripped=finishing=false;reach=null;
   if(playing)bindCanvas(!!active&&available&&(!hot||tool==='boil'&&h.fire&&!h.lid));
   if(!focus){
     for(const b of root.querySelectorAll('.cook-pantry button:enabled,.cook-spices button:enabled')){
       b.draggable=true;
       b.ondragstart=e=>e.dataTransfer.setData('text/plain',b.dataset.cook)
     }
     canvas.ondragover=e=>e.preventDefault();
     canvas.ondrop=e=>{
       e.preventDefault();
       const code=e.dataTransfer.getData('text/plain');
       if(!playing&&code.startsWith('item:')&&!inputs.includes(code.slice(5)))go(code)
       else if(!playing&&code.startsWith('spice:')&&!seasoned.includes(code.slice(6)))go(code)
       else if(playing&&/^(mix|reserve|season):/.test(code))go(code)
     }
   }
   draw()
 }
 // A single-input operation on the same counter is ready to use immediately.
 // The first gesture commits to it. Until then, the previous portion can
 // still be stored, moved to a different station, or combined with a filling.
 function advance(){
   const key=K.result(s.kitchen);
   if(!key||!Object.hasOwn(C.intermediates,key)||!K.match(kind,[key]))return;
   const error=api.command(nearby(kind)||facility,'continue',{inputs:[key]});
   if(!error)changedAt=-1
 }
 function useTool(key){
   const h=carrying?null:s.kitchen;
   if(!h){
     if(toolFilter===key)toolFilter='';
     else{
       kind=key==='stir'?'pot':'cuttingBoard';
       toolFilter=key;
       if(toolFor(selection())===key)return go('start')
     }
   }else if(canSwitch(h,key)){
     drawerOpen=false;
     if(h.lid)return go('lid');
     if(h.done)advance();
     else if(toolFor(K.operation(h))!==key){
       if(!K.untouched(h))return go('finish');
       notice=api.command(facility,'combine',{inputs:h.inputs,tool:key})
     }
   }
   render()
 }
 function mix(h,key){
   if(pending.includes(key)){pending=pending.filter(k=>k!==key);return}
   if(!canMix(h,key)||!K.stock(s)[key])return;
   const items=[...onTable(h),...pending,key];
   if(!K.match(kind,items)){pending.push(key);added=key;return}
   notice=api.command(facility,h.done?'continue':'combine',{inputs:items,thickness:h.thickness,catch:h.catch,spices:h.spices});
   if(!notice){
     pending=[];added=key;
     if(!K.compatible(kind,items).some(p=>p.inputs.length>items.length))drawerOpen=false
   }
 }
 function go(code,data={}){
   const [action,id]=code.split(':'),h=s.kitchen;
   const phase=K.motion(h),last=pointer;
   release=null;
   if(action==='gesture'&&phase==='fill'&&marks.length)release={pointer,...K.filling(h,marks)};
   notice='';added='';
   if(action==='reset'&&preview){location.reload();return}
   if(action==='tool')return useTool(id);
   // Keep the source batch intact while the player picks ingredients at
   // another station. Backing out returns to the same counter and portion.
   if(carrying&&(action==='clear'||action==='station'||action==='item'&&id===K.result(carrying))){
     kind=carrying.station;carrying=null;inputs=[];chosen=[];toolFilter='';focus='';
     return render()
   }
   if(action==='take'&&id&&nearby(id)&&Object.hasOwn(C.intermediates,K.result(K.resting(h)))){
     carrying=K.resting(h);added=K.result(carrying);inputs=[added];kind=id;changedAt=elapsed;
     pending=[];reserved=[];chosen=[];pantryOpen=true;drawerOpen=false;seasonOpen=false;
     return render()
   }
   if(action==='drawer')drawerOpen=!drawerOpen;
   else if(action==='pantry')pantryOpen=!pantryOpen;
   else if(action==='mix')mix(h,id);
   else if(action==='reserve'){
     if(reserved.includes(id))reserved=reserved.filter(k=>k!==id);
     else if(K.stock(s)[id]){
       if(K.compatible(kind,[...reserved,id]).length)reserved.push(id);
       else reserved=[id]
     }
   }else if(action==='filter'){
     onlySeafood=id==='seafood';
     if(onlySeafood&&!seafood.includes(focus))focus='codChowder';
     if(onlySeafood&&!usesCatch(previewDish('dumplings')))previewMinces=['codMince']
   }else if(action==='filling'&&C.presets[focus]&&C.isMince(id)){
     if(previewMinces.includes(id)){
       if(previewMinces.length>1)previewMinces=previewMinces.filter(k=>k!==id)
     }else if(previewMinces.length<2)previewMinces.push(id)
   }else if(action==='book'||action==='pick'){
     focus=action==='book'?focus?'':onlySeafood?'codChowder':'tomatoNoodles':id
   }else if(action==='station'){
     if(kind!==id){inputs=[];chosen=[]}
     kind=id;focus='';toolFilter='';pantryOpen=true
   }else if(action==='clear'){inputs=[];chosen=[];toolFilter=''}
   else if(action==='sheet')thickness=Number(id);
   else if(action==='changeCatch'&&selectedCatch){
     const choices=K.catches(s,selectedCatch.k);
     selectedCatch=choices[(choices.findIndex(c=>K.sameCatch(c,selectedCatch))+1)%choices.length]
   }
   else if(action==='seasoning')seasonOpen=!seasonOpen;
   else if(action==='spice'){
     if(chosen.includes(id))chosen=chosen.filter(k=>k!==id);
     else if(C.spices.includes(id)&&!seasoned.includes(id)&&K.stock(s)[id]){
       chosen.push(id);added=id
     }
   }
   else if(action==='item'){
     if(inputs.includes(id))inputs=inputs.filter(k=>k!==id);
     else if(K.stock(s)[id]&&K.compatible(kind,[...inputs,id]).length){
       inputs.push(id);added=id;
       if(toolFilter&&toolFor(selection())===toolFilter)return go('start')
     }
   }else{
     if(action==='start'){data.inputs=inputs;data.tool=selection()?.tool;data.spices=chosen;data.thickness=thickness;data.catch=selectedCatch}
     if(action==='add'||action==='season')data.item=id;
     if(action==='fire')data.level=Number(id);
     const portion=K.resting(h),output=K.result(portion),fresh=output&&C.ids.includes(output)&&!s.cookbook?.includes(C.bookId(output));
     notice=api.command(facility,carrying&&action==='start'?'continue':action,data);
     if(notice)release=null;
     if(!notice){
       if(action==='add'||action==='season')added=id;
       if(['start','cancel','take'].includes(action)){carrying=null;chosen=[];selectedCatch=undefined;toolFilter='';drawerOpen=false;pantryOpen=true}
       if(action!=='fire'&&action!=='lid')pending=[];
       if(['start','lid','cancel','finish','take'].includes(action))seasonOpen=false
     }
     if(!notice&&action==='take'){
       const stock=K.stock(s);
       inputs=reserved.filter(k=>stock[k]);reserved=[];
       thickness=C.hasCrust(output)?portion.thickness:undefined;
       notice=(fresh?'新食谱已收录！':'已收进背包。')+C.label(output)+' ×1';
       if(id&&nearby(id)){
         if(kind!==id)added=output;
         kind=id;inputs=[output];notice=''
       }
     }else if(!notice&&action==='cancel'){inputs=reserved;reserved=[]}
   }
   if(kind!=='pot'||!s.kitchen&&!inputs.length)swirl=flow=pendingTurn=0;
   if(action==='undo')changedAt=-1;
   else if(!notice&&(added||['start','gesture','finish'].includes(action)))changedAt=elapsed;
   if(!notice&&s.kitchen?.done&&(action==='gesture'||action==='finish'))advance();
   Sound.play(action==='take'&&s.kitchen!==h||s.kitchen?.done?'craft':'click');
   render();
   if(action==='gesture'&&phase==='cut'&&last)pointer={...last,down:false}
 }
 function bindCanvas(interactive){
   const h=s.kitchen,phase=K.motion(h),press=phase==='knead',drag=press||phase==='split';
   const point=e=>{
     const rect=canvas.getBoundingClientRect();
     return camera.input(canvas.width*(e.clientX-rect.left)/rect.width,canvas.height*(e.clientY-rect.top)/rect.height)
   };
   const move=e=>{
     if(finishing||heldId!==null&&heldId!==e.pointerId)return;
     if(look){
       yaw=Math.max(-.46,Math.min(.46,look.yaw+(e.clientX-look.x)*.004));
       tilt=Math.max(-.2,Math.min(.18,look.tilt+(e.clientY-look.y)*.002));return
     }
     if(!interactive)return;
     const p=point(e);
     pointer={x:p[0],y:p[1],down:heldId!==null};
     if(pointer.down){
       if(phase==='pour'){
         if(K.hit(p,...K.target(phase)))marks=[p];
         return
       }
       if(K.rolling(phase)){
         if(!gripped&&!K.grip(phase,p))return;
         reach=[50,Math.max(34,Math.min(76,p[1]))];
         if(!gripped){gripped=true;marks=[reach,reach]}
         return
       }
       if(press){
         if(!gripped){
           if(!K.grip(phase,p))return;
           gripped=true;marks=[p];reach=p
         }
         // Cap reach, preserving the direction of a push past the dough.
         const scale=Math.max(1,Math.hypot((p[0]-50)/18,(p[1]-55)/21));
         reach=[50+(p[0]-50)/scale,55+(p[1]-55)/scale];
         // A return stroke before the hands catch up must not erase the push.
         if(!marks[1]||K.travel(phase,marks[0],reach)>K.travel(phase,marks[0],marks[1]))marks[1]=reach;
         return
       }
       if(drag){
         const [x,y,u,v]=K.target(phase,h.progress);
         if(!gripped){
           if(!K.hit(p,x,y))return;
           gripped=true;marks=[p]
         }
         // The shell stops once its two halves are clear of the yolk.
         if(u!==x)p[0]=Math.min(u,p[0]);
         if(v!==y)p[1]=v>y?Math.min(v,p[1]):Math.max(v,p[1]);
         marks[1]=p;
         return
       }
       if((phase==='boil'||phase==='stir')&&marks.length)pendingTurn+=K.turn([marks.at(-1),p]);
       if(marks.length>=512)marks=marks.filter((_,i)=>!(i%2));
       marks.push(p)
     }
   };
   canvas.oncontextmenu=e=>e.preventDefault();
   canvas.onpointerdown=e=>{
     if(heldId!==null||finishing)return;
     if(e.button===2)look={x:e.clientX,y:e.clientY,yaw,tilt};
     else if(e.button!==0||!interactive)return;
     e.preventDefault();heldId=e.pointerId;marks=[];release=null;canvas.setPointerCapture(e.pointerId);move(e)
   };
   canvas.onpointermove=move;
   canvas.onpointerleave=()=>{if(heldId===null&&!finishing)pointer=null};
   canvas.onpointercancel=()=>{heldId=null;pointer=null;marks=[];look=null;stroke=0;gripped=finishing=false};
   canvas.onpointerup=e=>{
     if(e.pointerId!==heldId)return;
     move(e);heldId=null;
     if(look){look=null;pointer=null;return}
     if(phase==='pour')return stopPour();
     if(phase==='boil'){pointer.down=false;marks=[];return}
     if(phase==='stir'&&!K.mixedTurns(marks)){pointer.down=false;marks=[];stroke=0;return}
     if(K.rolling(phase)){
       if(gripped&&reach[1]!==marks[1][1]){finishing=true;return}
       if(stroke)return commitRoll(true);
       pointer=null;marks=[];gripped=false;return
     }
     if(drag){
       if(gripped&&(press?K.travel(phase,marks[0],marks[1])>=11:K.hit(marks.at(-1),70,55))){finishing=true;return}
       pointer=null;marks=[];gripped=false;stroke=0;
       if(press&&h.progress)render();
       return
     }
     go('gesture',{path:marks})
   }
 }
 const pouring=()=>pointer?.down&&K.hit([pointer.x,pointer.y],...K.target('pour'));
 function stopPour(){
   if(!stroke){pointer=null;marks=[];return}
   go('gesture',{path:marks,seconds:stroke*K.pourSeconds})
 }
 function commitRoll(released){
   const data={path:marks,seconds:stroke*C.steps[K.step(s.kitchen)].seconds};
   if(released)return go('gesture',data);
   notice=api.command(facility,'gesture',data);
   if(notice)return render();
   marks=[marks[1],marks[1]];stroke=0
 }
 // Count actual pin travel. Stop at the pointer, so short pushes and pulls
 // work too, and holding still never makes the dough thinner.
 function advanceRoll(dt){
   const y=marks[1][1],delta=reach[1]-y;
   if((y-marks[0][1])*delta<0){
     commitRoll(false);
     if(!gripped)return
   }
   const limit=K.rollDistance*dt/C.steps[K.step(s.kitchen)].seconds;
   marks[1]=Math.abs(delta)<=limit?reach:[50,y+Math.sign(delta)*limit];
   stroke=Math.abs(marks[0][1]-marks[1][1])/K.rollDistance;
   if(finishing&&marks[1]===reach)commitRoll(true)
 }
 // Follow a fast swipe at the speed of the hands. A single press can cover
 // successive push/fold pairs, without rebuilding the canvas between them.
 function advanceHands(dt){
   const h=s.kitchen,phase=K.motion(h);
   if(!pointer?.down)return;
   if(phase==='pour'){
     if(pouring())stroke=Math.min(2-h.prep.amount,stroke+dt/K.pourSeconds);
     return
   }
   if(phase==='stir'){
     stroke=K.mixedTurns(marks);
     if(stroke>=1){
       notice=api.command(facility,'gesture',{path:marks});
       if(notice)return render();
       marks=marks.slice(-1);stroke=0
     }
     return
   }
   if(!gripped)return;
   if(K.rolling(phase))return advanceRoll(dt);
   const end=marks.at(-1),press=phase==='knead';
   const aim=finishing?1:press?Math.min(1,K.travel(phase,marks[0],end)/11):
     K.hit(end,70,55)?1:Math.min(.95,Math.max(0,(end[0]-50)/20));
   const seconds=press?C.steps[phase].seconds:.68;
   stroke=Math.min(aim,stroke+dt/seconds);
   if(stroke<1)return;
   const data={path:marks,seconds};
   if(phase==='split'||finishing)return go('gesture',data);
   notice=api.command(facility,'gesture',data);
   if(notice)return render();
   Sound.play('click');
   marks=[reach,reach];stroke=0
 }

 function draw(){
   const h=playing?s.kitchen:null,phase=K.motion(h),o=facility;
   const operation=K.operation(h),example={inputs:focus?[previewDish()]:inputs,progress:0,heat:0,spices:focus?[]:seasoned,thickness:thickness||undefined};
   const staging=h&&pending.length>0;
   if(staging)example.inputs=[...onTable(h),...pending];
   const ratio=playing?canvas.clientWidth/(canvas.clientHeight||1):16/9;
   const w=Math.round(Math.min(800,640*ratio)),v=Math.round(w/ratio);
   if(w>0&&v>0&&(canvas.width!==w||canvas.height!==v)){canvas.width=w;canvas.height=v}
   const surface=focus?'cuttingBoard':kind;
   const light=.82+.18*Math.max(0,Math.sin((s.minute-360)*Math.PI/720));
   let hand=pointer,prep=h?.prep,action={};
   if(playing&&phase==='pour'&&o.kind===kind){
     prep={...prep,amount:prep.amount+stroke,flowing:pouring()&&prep.amount+stroke<2}
   }else if(phase==='split')prep={...prep,amount:.2+.8*stroke};
   else if(K.rolling(phase)){
     hand=gripped?{x:50,y:marks[1][1],down:true}:null;
     action={stroke}
   }else if(phase==='stir')action={stroke};
   else if(phase==='knead'&&gripped){
     const [[x,y]]=marks,[u,v]=reach;
     hand={x:u,y:v,down:true};
     action={stroke,push:[u-x,v-y]}
   }else if(phase==='fill'&&marks.length){
     action=K.filling(h,marks)
   }
   const showTopping=surface==='oven'&&(h?.inputs||inputs).some(k=>Inventory.isFish(k)||C.isRawBun(k)||
     ['doughPortions','rawApplePie','applePuddingMix','porkChop','applePorkPrep','tunaSteaks','squidRings','bread','breadSlices'].includes(k));
   camera=KitchenView.draw(canvas,{station:surface,facility:o,world:g.w,skin:g.mySkin,active:playing,
     batch:h&&!staging?{...h,spices:seasoned}:example,tool:staging?undefined:operation?.tool,output:operation?.output,done:!staging&&h?.done,added,
     transition:s.reduceFlash?1:Math.min(1,(elapsed-changedAt)/.34),...action,release,
     pointer:hand,prep,marks,swirl,viewYaw:yaw,
     viewPitch:tilt+(showTopping ? .32 : 0),
     light:Math.round(light*20)/20,
     entry:playing&&!s.reduceFlash&&!heldId?Math.max(0,1-(elapsed-entered)*3)**2:0,
     lid:playing&&h.lid,fire:h?.fire||0,time:s.reduceFlash?0:elapsed,supported:api.supported(o)});
   if(K.manual(phase)){
     const finish=root.querySelector('[data-cook="finish"]');
     if(finish)finish.disabled=!h.progress||finishing
   }
 }
 function update(dt){
   if(!api.near(facility))return false;
   elapsed+=dt;age+=dt;
   if(elapsed-changedAt>=.34)release=null;
   if(playing)advanceHands(dt);
   const boiling=K.step(s.kitchen)==='boil';
   const error=api.tick(facility,dt,boiling?marks:undefined);
   if(boiling)marks=marks.slice(-1);
   // The spoon tracks the hand. The broth trails the spoon and coasts to
   // rest. Do not reset the current when the lid or seasoning tray changes.
   if(kind==='pot'){
     flow+=Math.max(-1.5,Math.min(1.5,pendingTurn))*.18;
     const advance=flow*(1-Math.exp(-dt*4.8));
     swirl+=advance;flow-=advance;pendingTurn=0
   }
   if(error){notice=error;render()}
   else if((playing||added)&&age>=1/30){
     age=0;draw();
     if(elapsed-changedAt>=.34)added=''
   }
   return true
 }
 return {render,update}
};
