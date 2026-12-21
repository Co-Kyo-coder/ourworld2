window.Interface=(g)=>{
 const $=id=>document.getElementById(id),s=g.own,ui=$('panel'),veil=$('veil'),{db,recipes,tech}=World;
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const ico=k=>`<img draggable="false" src="${Icons.url(k)}">`;
 const btn=(text,go,cls='',disabled=false)=>`<button class="btn ${cls}" data-go="${go}" ${disabled?'disabled':''}>${text}</button>`;
 const tab=(id,text)=>`<button class="tab ${page===id?'selected':''}" data-go="${id}">${text}</button>`;
 const title={search:'搜刮物资',bag:'个人装备',house:'岛屿管理',craft:'制作',build:'建造设施',skins:'角色衣橱',friends:'岛民与救援',sail:'选择航线',map:'区域地图',journal:'行动记录',help:'航行手册',net:'联机好友',result:'航行记录',leave:'放弃本次行动',settings:'设置与存档',restore:'恢复岛屿存档'};
 const icon={search:'chest',bag:'bag',house:'house',craft:'hammer',build:'hammer',skins:'shirt',friends:'people',sail:'ship',map:'map',journal:'book',help:'book',net:'people',result:'map',leave:'ship',settings:'gear',restore:'house'};
 const {trees,skills,sell,shop}=World;
 title.market=db.market;icon.market='coin';
 title.talk='交谈';
 let lines=[],line=0;
 for(const [k,tree] of Object.entries(trees)){
   title[k]=db[k]+' · '+tree.name+'科技树';icon[k]=tree.icon
 }
 const tabs=(...ids)=>'<div class="tabs">'+ids.map(t=>tab(t,title[t])).join('')+'</div>';
 const grid=html=>'<div class="grid">'+html+'</div>';
 const row=html=>'<div class="row">'+html+'</div>';
 const list=(d,f)=>Object.keys(d).map(f).join('');
 const itemText=(k,label)=>{
   const q=Inventory.quality(k);
   return q?`<span class="item-name" title="${q.name}" style="color:${q.color}">${label}</span>`:label
 };
 const gather=(bag)=>'<div class="items">'+(list(bag,k=>bag[k]?`<div class="item">${ico(k)}<span>${itemText(k,db[k])}<small>× ${bag[k]}</small></span></div>`:'')||'<p>暂无物品</p>')+'</div>';
 const card=(k,head,detail,go,active=false,off=false)=>`<button class="recipe ${active?'active':''}" data-go="${go}" ${off?'disabled':''}>${ico(k)}<span>${itemText(k,head)}<small>${detail}</small></span></button>`;
 const price=obj=>list(obj,k=>{
   const n=World.available(s,k);
   return `<span title="随身 ${s.bag[k]||0} · 仓库 ${s.storage[k]||0}" style="color:${n>=obj[k]?'#b1d9c9':'#ffab83'}">${db[k]} ${n}/${obj[k]}</span>`
 }).replaceAll('</span><span','</span> · <span');
 const workers={wood:'伐木',stone:'采石',farm:'务农'};
 const canvasName=i=>`<canvas width="40" height="40" data-skin="${i}"></canvas>${esc(g.originalSkin(i).name)}`;
 let page='',saved=null,bar='',avatar=-1,refresh=0,miniTurn=-1,localMap=false;
 let deletingSkin=null,wardrobeScroll=0;
 document.querySelectorAll('[data-icon]').forEach(n=>n.src=Icons.url(n.dataset.icon));
 const touch=window.matchMedia?.('(pointer:coarse)');
 const fitting={yaw:.39,pitch:.31,pose:'idle',elapsed:0};
 function wardrobe(){
   return '<div class="wardrobe"><div class="fitting"><b>'+esc(g.mySkin.name)+'</b>'+
     '<canvas id="modelViewer" width="140" height="118" aria-label="拖动旋转角色模型"></canvas>'+
     '<small>拖动旋转 · 双击复位</small>'+
     row([['idle','站立'],['walk','行走'],['sword','挥剑']].map(([key,label])=>btn(label,'pose:'+key,fitting.pose===key?'primary':'')).join(''))+
     '</div>'
 }
 function drawModel(){
   const c=$('modelViewer');if(!c)return;
   const {yaw,pitch,pose,elapsed:t}=fitting,ctx=c.getContext('2d');
   ctx.clearRect(0,0,c.width,c.height);
   const swing=pose==='sword';
   // Leave room for the overhead cut and for the near side of the spin
   // when looking down. Keep the framing steady throughout all three cuts.
   const tilt=Math.max(0,pitch-.25);
   const base=swing?Math.round(90-29*tilt):96,scale=swing?1.26-.21*tilt:2.1;
   const radius=swing?32:44,depth=swing?Math.round(9+19*tilt):11;
   Iso.ellipse(ctx,70,base+4,radius,depth,'#14273b');
   Iso.ellipse(ctx,70,base+1,radius,depth,'#426a7d');
   Iso.ellipse(ctx,70,base,radius-3,depth-1,'#2f5267');
   Iso.ellipse(ctx,70,base,swing?14:23,swing?4:6,'#1d3549');
   Skins.draw(ctx,g.mySkin,70,base,{scale,dx:Math.sin(yaw),dy:Math.cos(yaw),pitch,time:t,
     moving:pose==='walk',weapon:swing?'sword':null,...(swing?Combat.preview(t):{})})
 }
 function initModel(){
   const c=$('modelViewer');if(!c)return;
   let drag;
   c.onpointerdown=e=>{
     if(!e.isPrimary)return;
     c.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,...fitting}
   };
   c.onpointermove=e=>{
     if(!drag||!c.hasPointerCapture(e.pointerId))return;
     fitting.yaw=drag.yaw+(e.clientX-drag.x)*.022;
     fitting.pitch=Math.min(1.25,Math.max(-.12,drag.pitch+(e.clientY-drag.y)*.012));
     drawModel()
   };
   c.onlostpointercapture=()=>drag=null;
   c.ondblclick=()=>{fitting.yaw=.39;fitting.pitch=.31;drawModel()};
   drawModel()
 }
 const recent=[];
 const actions={
   dropped:['bag','查看物资'],firstaid:['med','搜查急救箱'],locker:['chest','搜查补给柜'],recorder:['monitor','读取气象数据'],
   microscope:['flask','分析冰芯'],receiver:['monitor','检查接收机'],freezer:['flask','取出样品'],
   monitor:['heart','取医疗物资'],dynamo:['bolt','拆取零件'],crate:['chest','搜刮物资'],
   hatch:['lift','进入研究院'],lift:['lift','返回地面'],door:['lock','开门'],exit:['exit','撤离'],
   npc:['people','交谈'],radio:['monitor','收听电台'],sign:['map','查看路牌'],friend:['heart','救援'],revive:['med','扶起队友'],
   boat:['ship','出航'],dock:['ship','出航'],tower:['house','扩建岛屿'],
   cabin:['moon','回屋休息'],bench:['moon','休息'],factory:['gun','制作弹药'],greenhouse:['seed','查看温室'],
   lamp:['carry','查看路灯'],fence:['carry','查看木栅栏'],pine:['axe','伐木'],apple:['axe','采集苹果树'],
   bush:['herb','采集灌木'],rock:['pick','采石'],ore:['pick','采矿']
 };
 function interaction(o){
   if(o.kind==='display')return [o.k,g.label(o)];
   if(World.isHomeDoor(o.kind))return [o.kind,g.label(o)];
   if(productionTrees.includes(o.kind))return [techIcon(icon[o.kind]),db[o.kind]+' · 制作 / 科技树'];
   if(trees[o.kind])return [techIcon(icon[o.kind]),trees[o.kind].name+'科技树'];
   if(o.kind==='market')return ['coin','买卖物品'];
   if(o.drop?.corpse)return ['bag','搜索尸体'];
   if(o.drop?.manual){
     const k=Object.keys(o.drop.loot).find(key=>o.drop.loot[key]>0);
     if(k)return [k,(g.run&&!o.drop.gift?'查看':'拾取')+db[k]+' ×',o.drop.loot[k]]
   }
   if(o.kind==='crate'&&o.searched&&!o.used)return ['chest','继续搜刮'];
   if(o.worker!=null)return ['people','安排工作'];
   if(o.age!=null)return !o.plant?['seed','播种']:o.age>=36?[o.plant,'收获'+db[o.plant]]:!o.water?['water','浇水']:['sun','查看长势'];
   if(o.kind==='console')return ['monitor',o.used?'查看仪器':'启动仪器'];
   return actions[o.kind]||['house','互动']
 }
 function chip(icon,label,n,unit=''){
   return '<span class="cue">'+ico(icon)+esc(label)+(Number.isFinite(n)?'<b>'+n+unit+'</b>':'')+'</span>'
 }
 const units={thermometer:'°C',wind:' m/s',gauge:' hPa'};
 function feedback(t,cue,brief){
   const entries=Object.entries(cue).slice(0,6);
   if(!brief&&entries.length&&entries.every(([k,n])=>Number.isFinite(n)&&n>0&&Object.hasOwn(db,k))){
     return entries.map(([k,n])=>chip(k,db[k]+' ×',n)).join('')
   }
   if(Number.isFinite(cue.thermometer)){
     return Object.entries(units).map(([k,unit])=>chip(k,'',cue[k],unit)).join('')
   }
   const caption=brief||String(t).split(/[，。！]/,1)[0];
   const icon=entries[0]?.[0]||'book';
   const limit=World.weapons.includes(icon)&&cue[icon]===0?20:12;
   return chip(icon,caption.length<=limit?caption:'查看行动记录')
 }
 function notice(t,cue={warning:null},brief){
   if(t&&recent[0]!==t){recent.unshift(String(t));if(recent.length>30)recent.pop()}
   if(cue==null||typeof cue!=='object')return;
   const el=document.createElement('div');
   el.setAttribute('aria-label',t);el.innerHTML=feedback(t,cue,brief);
   $('toasts').append(el);while($('toasts').children.length>3)$('toasts').firstChild.remove();
   setTimeout(()=>el.remove(),cue.thermometer!=null?3900:2200)
 }
 const packUI=PackUI(g,ui,{ico,btn,render,notice,esc});
 function characters(people){
   const models=[...Skins.builtins,...s.custom];
   const card=(i,buttons,active=false)=>`<div class="avatar ${active?'active':''}">${canvasName(i)}<div>${buttons}</div></div>`;
   const group=items=>'<div class="avatars">'+items.join('')+'</div>';
   if(!people){
     if(deletingSkin){
       const i=models.indexOf(deletingSkin);
       return '<div class="inset skin-confirm">'+canvasName(i)+'<h2>从衣橱删除这款皮肤？</h2><p>'+
         (s.skin===i?'你会换回默认皮肤「'+esc(Skins.builtins[0].name)+'」。':'')+
         (s.queue.includes(i)?'该角色也会从待救名单中移除。':'')+
         (s.friends.some(f=>f.skin===i)?'已入住的岛民会保留原来的外观和工作。':'')+
         '删除后需要重新导入才能穿戴。</p>'+row(btn('取消','cancelDelete')+btn('确认删除','deleteSkin','warn'))+'</div>'
     }
     return wardrobe()+group(models.map((v,i)=>{
       const worn=s.skin===i;
       return card(i,btn(worn?'已穿戴':'穿戴','skin:'+i,worn?'chosen':'')+
         (i>=Skins.builtins.length?btn('删除皮肤','askDelete:'+i,'warn'):''),worn)
     }))+'</div>'
   }
   const queue=s.queue.map((i,q)=>card(i,
     '<small class="sub">'+(q?'排队 '+(q+1):'下次遇到')+'</small>'+
     (q?btn('优先','priority:'+i):'')+btn('移出待救','removeCandidate:'+i),!q));
   const residents=s.friends.map((f,j)=>card(f.skin,btn('工作 · '+workers[f.job],'worker:'+j,'chosen')));
   const available=models.flatMap((v,i)=>s.queue.includes(i)||s.friends.some(f=>f.skin===i)?[]:
     [card(i,btn('加入待救','candidate:'+i))]);
   const seedInfo=World.hasHerbalist(s)?'芽芽已入住，贸易站供应硝磺草种子。':'护送芽芽回岛后，贸易站会出售硝磺草种子。可将她排到待救名单首位。';
   return '<p class="inset">'+seedInfo+'</p><h2>待救名单 · '+queue.length+'</h2>'+
     (queue.length?group(queue):'<p>暂无待救居民。可从下方选择角色加入。</p>')+
     (available.length?'<h2>可加入待救名单</h2>'+group(available):'')+
     (residents.length?'<h2>常住岛民</h2>'+group(residents)+
       '<p>点击岗位可轮换。每 40 秒，伐木和采石各产出 2 份材料。务农会自动浇水并提供种子。</p>':'')
 }
 // Locations are in sixths of the board. Only discovered nodes contribute edges and rows.
 const crafts={
   furnace:[1.5,0],stoneArrow:[4.5,0],ironArrow:[3,0],
   knife:[.5,1],blastFurnace:[1.5,1],sword:[2.5,1],bow:[4,1],crossbow:[5,1],
   rapier:[.5,2],saber:[1.5,2],greatsword:[2.5,2],longbow:[3.5,2],fiber:[4.5,2],
   wildCrossbow:[4,3],fanbow:[5,3]
 };
 const firearms={
   powder:[1.5,0],furnace:[4.5,0],ammo:[3,1],
   gun:[1,2],carbine:[3,2],shell:[5,2],rifle:[3,3],shotgun:[5,3]
 };
 const smithRoutes={'工艺树':crafts,'火器':firearms,'其他武器':null};
 const arcana={
   book:[1.5,0],magicBook:[4.5,0],fireball:[1.5,1],castingUnit:[4.5,1],
   frost:[1.5,2],staff:[4.5,2],lightning:[4.5,3]
 };
 const support={magicBook:[3,0],wisp:[1.5,1],sentinel:[1.5,2],mend:[4.5,1],barrier:[4.5,2],slime:[0,1],haste:[0,1]};
 const magicRoutes={'法器与攻击':arcana,'召唤与支援':support};
 let routes=smithRoutes;
 const routeFor=k=>Object.keys(routes).find(key=>routes[key]?.[k])||'其他武器';
 let forgeGroup='工艺树',pattern='furnace',previewTime=0;
 const studied=k=>World.knows(s,k);
 const revealed=k=>World.visibleSkill(s,k);
 const techIcon=k=>k==='furnace'&&!World.knows(g.s,k)?'coldFurnace':k;
 function patternButton(k,style=''){
   const known=studied(k),blocked=World.missingSkill(s,k),ready=World.afford(s,skills[k].cost);
   const state=known?'已学习':blocked?'未解锁':ready?'可学习':'缺材料';
   const mark=known?'✓':blocked?'':ready?'＋':'·';
   const ignite=k==='furnace'&&!known&&ready;
   return `<button class="pattern ${known?'lit':blocked?'locked':'open'}" data-go="${ignite?'learn':'pattern'}:${k}"
     ${ignite?'title="点火升级 · '+World.names(skills[k].cost)+'"':''}
     aria-label="${db[k]} · ${state}" aria-pressed="${pattern===k}" style="${style}">
     ${ico(techIcon(k))}<span>${db[k]}</span><b>${mark}</b></button>`
 }
 function forgeTree(layout,nodes){
   const guns=layout===firearms,magic=page==='enchant',branches=layout===support;
   if(branches){
     layout={...layout};
     const row=nodes.filter(k=>layout[k][1]===1);
     row.forEach((k,i)=>layout[k]=[(i+.5)*6/row.length,1]);
     for(const k of ['sentinel','barrier'])layout[k]=[layout[skills[k].requires][0],2]
   }
   if(layout===crafts&&revealed('longbow'))layout={...layout,fiber:[5,2]};
   if(guns&&!revealed('shell'))layout={...layout,gun:[1.5,2],carbine:[4.5,2],rifle:[4.5,3]};
   const rows=1+Math.max(...nodes.map(k=>layout[k][1]));
   let paths='',cards='';
   for(const k of nodes){
     const [x,y]=layout[k];
     for(const p of skills[k].anyOf||World.parents(k)){
       if(!layout[p])continue;
       const [u,v]=layout[p],mid=(v+y+1)*50;
       const d=y===v?'H'+x*100:'V'+mid+' H'+x*100+' V'+(y+.5)*100;
       paths+='<path class="'+(studied(p)?'lit':'')+'" d="M'+u*100+' '+(v+.5)*100+' '+d+'"/>'
     }
     cards+=patternButton(k,'left:'+x/6*100+'%;top:'+(y+.5)/rows*100+'%')
   }
   return `<div class="forge-map${guns||magic?' firearms':''}${branches&&nodes.length===7?' four':''}" style="--rows:${rows}">
     <svg viewBox="0 0 600 ${rows*100}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
     ${magic?(branches?'':`<i style="left:50%;top:${50/rows}%" aria-hidden="true">→</i>`):guns?`<i style="left:50%;top:${100/rows}%" aria-hidden="true">＋</i>`:`
     <i style="left:37.5%;top:${50/rows}%" aria-hidden="true">→</i>
     <i style="left:62.5%;top:${50/rows}%" aria-hidden="true">←</i>
     <i style="left:75%;top:${200/rows}%" aria-hidden="true">或</i>
     ${revealed('longbow')?`<i style="left:70.83%;top:${250/rows}%" aria-hidden="true">←</i>`:''}`}
     ${cards}</div>`
 }
 function weaponInfo(k){
   const max=Inventory.spec[k]?.maxDurability;
   return k==='knife'?'每次投出消耗 1 把':max?'耐久 '+max:''
 }
 function forgeDetail(k){
   const node=skills[k],a=World.armory[k],known=studied(k),blocked=World.missingSkill(s,k);
   const parents=node.anyOf||World.parents(k),found=node.discovery&&s.blueprints.includes(node.discovery);
   const needs=parents.map(id=>'<button data-go="pattern:'+id+'" class="'+(studied(id)?'met':'')+'">'+(studied(id)?'✓ ':'○ ')+db[id]+'</button>').join(node.anyOf?' 或 ':' ＋ ');
   const stats=weaponInfo(k);
   const info=(a?node.effect+(a.speed?' · 射程 ':' · 距离 ')+a.reach+' 格':node.effect)+(stats?' · '+stats:'');
   const spell=Combat.magic[k],caster=World.casters.includes(k);
   const note=spell?'消耗 '+spell.cost+' 魔力 · 间隔 '+spell.delay+' 秒':a?.ammo?'每次消耗 1 发'+db[a.ammo]+'。':a?.branch==='弓弩'?'每次射击消耗 '+a.pellets+' 支箭，优先使用铁箭。'+(a.pellets>1?'可混用石箭，数量不足时无法齐射。':'无箭时无法射击。'):'';
   const hint=k==='powder'&&World.hasHerbalist(s)?'芽芽已入住。到贸易站买硝磺草种子，按 9 切换播种，浇水后收获硝磺。':node.hint;
   const learn=known?'':`<div class="forge-action"><small>${price(node.cost)}</small>${btn(k==='furnace'?'点火升级':'学习'+db[k],'learn:'+k,'primary',!!blocked||!World.afford(s,node.cost))}</div>`;
   return `<aside class="forge-detail">
     <div class="forge-art">${a||caster||k==='furnace'||k==='sword'?'<canvas id="swing" width="144" height="120"></canvas>':ico(k)}</div>
     <div class="forge-copy"><div class="row spread"><strong>${db[k]}</strong><small>${known?'✓ 已学习':blocked?'未解锁':World.afford(s,node.cost)?'可学习':'材料不足'}</small></div>
     <p>${k==='furnace'&&known?'炉火已点燃。按 G 制作木炭和铁片。':info}${note?'<br>'+note:''}</p>
     <div class="forge-needs">${parents.length>1?'<small>'+(node.anyOf?'任选一项':'同时需要')+'</small> ':''}${needs||(node.discovery?'采集解锁':'起始工艺')}${node.discovery?'<p class="'+(found?'met':'')+'">'+(found?'✓ 已获得'+db[node.discovery]:hint)+'</p>':''}</div>
     ${learn}
     ${k==='lightning'?'<p class="sub">开采地表矿石或地下铁矿有机会获得具魔结晶。</p>':''}
     ${known&&k==='furnace'?'<p class="sub">木炭可在高炉中与铁矿一起冶炼精钢。</p>':''}
     </div></aside>`
 }
 function forge(){
   routes=page==='enchant'?magicRoutes:smithRoutes;
   if(!Object.hasOwn(routes,forgeGroup))forgeGroup=Object.keys(routes)[0];
   const layout=routes[forgeGroup];
   const ids=(layout?Object.keys(layout):Object.keys(trees.smithy.nodes).filter(k=>routeFor(k)===forgeGroup)).filter(revealed);
   if(!ids.includes(pattern))pattern=ids[0];
   const groups=[...new Set(ids.map(k=>skills[k].branch))];
   const board=layout?forgeTree(layout,ids):groups.map(name=>'<section><h2>'+name+'</h2><div class="forge-list">'+
     ids.filter(k=>skills[k].branch===name).map(k=>patternButton(k)).join('')+'</div></section>').join('');
   const tabs=Object.keys(routes).map(k=>'<button class="tab '+(k===forgeGroup?'selected':'')+'" data-go="route:'+k+'">'+k+'</button>').join('');
   return `<div class="forge"><div class="forge-board"><div class="tabs">${tabs}<small>已学习 ${ids.filter(studied).length} / ${ids.length}</small></div>
     ${board}<div class="forge-key"><span>✓ 已学习</span><span>＋ 可学习</span><span>· 缺材料</span><span>未解锁</span></div>
     ${page==='enchant'?'<p class="sub">法术学会后在背包装配。按 T 切换，左键或 J 施法。每人可维持一个召唤物。</p>':''}
     </div>${forgeDetail(pattern)}</div>`
 }
 function drawPattern(){
   const c=$('swing');if(!c)return;
   const a=World.armory[pattern],ctx=c.getContext('2d');
   if(pattern==='furnace'){
     // Keep the firebox facing the viewer even when the island camera faces away.
     const model=Buildings.smithyModel(studied(pattern),previewTime)+':preview';
     if(c.dataset.model===model)return;
     c.dataset.model=model;
     const angle=Iso.turn;
     ctx.clearRect(0,0,c.width,c.height);
     ctx.imageSmoothingEnabled=false;
     ctx.save();ctx.scale(1.5,1.5);
     try{Iso.rotate(-angle);Iso.draw(ctx,model,48,59)}
     finally{Iso.rotate(angle);ctx.restore()}
     return
   }
   const duration=Math.max(.42,a?.delay||.6),t=previewTime%(duration+.56),attack=Math.max(0,1-t/duration);
   ctx.clearRect(0,0,c.width,c.height);
   Skins.draw(ctx,g.mySkin,58,89,{weapon:pattern,attack,dx:.88,dy:.48,pitch:.42,time:previewTime,scale:1.18,
     ...(a?{stroke:a.motion?Combat.stroke(0,attack,pattern):null,kick:(a.kick||0)*Math.exp(-12*t)}:pattern==='sword'?Combat.preview(previewTime):{})})
 }
 function research(){
   const [root,...branches]=Object.keys(trees[page].nodes);
   function node(k){
     const {name,icon,effect,cost,requires}=skills[k];
     const lit=World.knows(s,k),locked=requires&&!World.knows(s,requires);
     const state=lit?'已点亮':locked?'需要'+(requires==='elixir'?'炼药 1 级':skills[requires].name):'点亮';
     return card(icon,name+' <b>'+state+'</b>',effect+(lit?'':'<br>'+price(cost)),'learn:'+k,lit,lit||locked||!g.has(page)||!World.afford(s,cost))
   }
   if(page==='smithy'||page==='enchant')return forge();
   const paths=[...new Set(branches.map(k=>skills[k].branch).filter(Boolean))];
   const branchView=paths.length?'<div class="grid paths'+(paths.length===3?' triple':'')+'">'+paths.map(label=>
     '<section><h2>'+label+'</h2>'+branches.filter(k=>skills[k].branch===label).map(node).join('')+'</section>'
   ).join('')+'</div>':grid(branches.map(node).join(''));
   const help={
     gym:'练成强身后可学习两个分支。拆除建筑后保留已学效果。',
     alchemy:'按 G 制作已学药水。学会炼药 1 级和魔法书后，自动解锁魔力药水。'
   };
   return '<p>'+help[page]+'</p><div class="skill-tree">'+node(root)+branchView+'</div>'
 }
 const productionTrees=['smithy','alchemy','enchant'];
 let station;
 function production(){
   const sections=Object.fromEntries(productionTrees.map(id=>[id,[]]));
   if(g.has('factory'))sections.factory=[];
   for(const k of Object.keys(World.plans)){
     if(World.recipeLock(s,k))continue;
     sections[World.recipeStation(k)].push(k);
     if(sections.factory&&World.cartridges.includes(k))sections.factory.push(k)
   }
   if(!sections[station]){
     const learned=Object.keys(sections).filter(id=>sections[id].length);
     station=learned.find(g.has)||learned[0]||productionTrees.find(g.has)||'smithy'
   }
   const categoryTabs=list(sections,id=>`<button class="tab ${station===id?'selected':''}" data-go="production:${id}" aria-pressed="${station===id}">${db[id]} <small>${sections[id].length}</small></button>`);
   const ids=sections[station],source=station==='factory'?'smithy':station;
   const header='<div class="tabs production-tabs">'+categoryTabs+'</div>';
   if(!ids.length){
     const hint=!g.has(source)?'按 7 建造'+db[source]+'，再去科技树学习配方。':station==='factory'?'在铁匠铺的科技树学习弹药配方。':'点击上方「科技树」学习配方。';
     return header+'<div class="inset no-recipes">'+ico(techIcon(icon[source]))+'<strong>暂无已解锁配方</strong><p>'+hint+'</p></div>'
   }
   const built=g.has(station);
   const recipe=k=>{
     const cost=World.plans[k];
     const count=World.count[k]?' ×'+World.count[k]:'';
     const label=db[k]+count+(World.potions.includes(k)?' · 随身 '+(s.bag[k]||0):'');
     const effect=World.potions.includes(k)?(k==='manaPotion'?'恢复 '+World.mana.potion+' 点魔力':skills[k].effect):weaponInfo(k);
     return card(k,label,(effect?effect+'<br>':'')+price(cost),'craft:'+k,false,!built||!World.afford(s,cost))
   };
   const groups=new Map();
   for(const k of ids){
     const group=station==='smithy'?skills[k]?.branch||'材料与弹药':'';
     if(!groups.has(group))groups.set(group,[]);
     groups.get(group).push(k)
   }
   return header+'<div class="production"><p class="sub">'+(built?'点击配方制作，优先消耗随身材料，缺少时从仓库补足。':'需要重新建造'+db[station]+'才能制作。')+'</p>'+
     [...groups].map(([label,items])=>(groups.size>1?'<h2>'+label+'</h2>':'')+grid(items.map(recipe).join(''))).join('')+'</div>'
 }
 function market(){
   const open=g.has('market');
   const goods=list(sell,k=>{
     const n=s.bag[k]||0;
     if(!n)return '';
     return '<div class="row spread inset"><div class="item">'+ico(k)+'<span>'+itemText(k,db[k])+' ×'+n+'<small>每件 '+sell[k]+' 金币</small></span></div>'+
       row(btn('卖 1 件','sell:'+k,'',!open)+(n>1?btn('全卖 +'+n*sell[k],'sellAll:'+k,'primary',!open):''))+'</div>'
   });
   return '<div class="row spread"><strong>随身可售物品</strong>'+chip('coin','余额 ',s.coins,' 金币')+'</div>'+
     (goods||'<p class="inset">搜查物资箱和怪物残骸，带回废零件、漆皮、旧线圈或珍贵工艺品。仓库里的物品请先按 B 取出。</p>')+
     '<h2>购买补给</h2>'+(World.hasHerbalist(s)?'<p>芽芽已供货。硝磺草收获后不返种。</p>':'<p>按 I 将芽芽排到待救名单首位，护送她回岛后可购买硝磺草种子。</p>')+grid(list(shop,k=>{
       if(!World.inStock(s,k))return '';
       const {n,price}=shop[k];
       return card(k,db[k]+' ×'+n,'购买 · '+price+' 金币　随身 '+(s.bag[k]||0),'buy:'+k,false,!open||s.coins<price)
     }))
 }
 const shakeLevels=[0,30,60,100];
 function combatSettings(){
   const option=(label,go,on)=>`<button class="btn ${on?'chosen':''}" data-go="${go}" aria-pressed="${on}">${label}</button>`;
   return `<div class="inset combat-settings">
     <div role="group" aria-label="命中镜头震动强度"><strong>命中镜头震动</strong>
       <div>${shakeLevels.map(n=>option(n+'%','shake:'+n,(s.shake??100)===n)).join('')}</div>
     </div>
     ${option('减少闪光 · '+(s.reduceFlash?'开':'关'),'reduceFlash',!!s.reduceFlash)}
   </div>`
 }
 function content(){
   if(Object.hasOwn(trees,page))return research();
   const r=g.run,locked=g.guest||!!r;
   switch(page){
     case 'market':return market();
     case 'search':return packUI.search();
     case 'bag':return packUI.view();
     case 'house':return `<h2>潮生岛 · 扩建 ${s.level} / 3</h2><p>已撤离 ${s.returned} 次　收成 ${s.crops} 次　常住岛民 ${s.friends.length} 人</p>`+grid(card('sun','休息到清晨','恢复生命，推进生产与生长','sleep')+card('block','扩大岛屿',s.level===3?'已经满级':price(g.expandCost()),'expand','',s.level===3)+card('people','安排岛民工作','伐木、采石或自动浇水','friends')+card('pin','返回岛心','离开洞穴或回到出生点','home'))+`<h2>最近航行</h2>${s.log.slice(0,4).map(a=>'<p>'+esc(a.map)+' · '+esc(a.reason)+(a.friend?' · '+esc(a.friend)+' 成为岛民':'')+'</p>').join('')||'<p>按 M 开始第一次航行。</p>'}`;
     case 'craft':return production();
     case 'build':return '<p>选中设施后，持锤左键建造，右键取消。搬迁已有设施按 X，拆除自建设施按 4 后点击，可取回全部材料。</p><p>在围墙上留一格装门，靠近按 F 开关。开门后圈内仍算室内。</p>'+grid(list(recipes,k=>{
       const missing=tech[k]&&!s.blueprints.includes(tech[k]);
       const info=trees[k]?.name||{cabin:'休息',workshop:'仅装饰',factory:'制作弹药',greenhouse:'作物加速',tower:'扩岛',market:'买卖物品',woodDoor:'关门遮光',fenceGate:'透光'}[k];
       return card(techIcon(icon[k])||({factory:'gun',greenhouse:'herb',workshop:'hammer',lamp:'sun',tower:'pin',woodDoor:k,fenceGate:k,fence:'wood',bench:'wood',sign:'wood'})[k]||'house',db[k]+(info?' · '+info:''),missing?'寻找'+db[tech[k]]:price(recipes[k]),'build:'+k,false,missing)
     }))+'<p>先清理菜田下方的苹果树与石块，可腾出枪械厂的空地。</p>';
     case 'skins':case 'friends':{
       const people=page==='friends';
       if(!people&&deletingSkin)return characters(false);
       return tabs('skins','friends')+(people?'<p>将角色加入待救名单。每局会遇到排在最前的候选人，按 F 邀请同行，护送到撤离点。联机遇到岛主选的人物，成功后双方各自解救名单首位。</p>':'<p>导入皮肤后会自动穿戴。选择站立、行走或挥剑可预览角色动作。</p>')+
       row(btn('导入皮肤 JSON','import','primary')+btn('下载皮肤开发包','kit')+btn('导出当前皮肤','exportSkin'))+
       characters(people)
     }
     case 'sail':{
       const a=World.armory[s.weapon],i=Inventory.equipped(g.pack(),s.weapon,s.weaponId);
       const life=i&&Inventory.spec[i.k].maxDurability;
       const amount=life?' · 耐久 '+Inventory.durability(i)+'/'+life:s.weapon==='knife'?' ×'+s.bag.knife:'';
       const ammo=a?.ammo?db[a.ammo]+' ×'+(s.bag[a.ammo]||0):'';
       const iron=s.bag.ironArrow||0,stone=s.bag.stoneArrow||0;
       const arrows=a?.branch==='弓弩'?'铁箭 ×'+iron+'　石箭 ×'+stone+
         (iron+stone<a.pellets?'　<strong>需要 '+a.pellets+' 支箭，无法射击</strong>':''):'';
       return `<p>装备 ${db[s.weapon]}${amount}　药膏 ×${s.bag.med||0}　${ammo||arrows}</p>`+
       '<div class="mapgrid">'+Maps.map((m,i)=>`<div class="mapcard"><canvas data-preview="${i}" width="360" height="300"></canvas><h2>${esc(m.name)}${s.cleared.includes(m.id)?' ✓':''}</h2><p>${m.w} × ${m.h} 格　${esc(m.subtitle)}</p><small class="sub">${esc(m.hint)}</small>${btn(g.peer?'双人出航':'独自出航','go:'+i,'primary',g.peer&&!g.coop)}</div>`).join('')+'</div>'+
       row(btn('待救 · '+(s.queue.length?esc(g.skin(s.queue[0]).name):'无人'),'friends')+btn('调整装备','bag')+btn('联机好友','net'))+'<p>倒下或放弃将丢失本次搜获。到绿色撤离点按 F 坚守 2.5 秒。双人组队需一同到达，双方都能获得本局搜获。</p>'}
     case 'map':return (r?row(btn('全图','chart:all',localMap?'':'chosen')+btn('周边','chart:local',localMap?'chosen':'')+'<span id="coords"></span>'):'')+
       '<canvas id="atlas" class="bigmap" width="520" height="396"></canvas><p>白箭头是你，蓝点是队友。金箱可搜刮，红点为敌人。'+(r?.below?'青色标记是返回地面的升降机。':'绿箭头可撤离。'+(r?.found?'青色标记是检修井。':''))+'</p>'+(r?'<p>'+esc(g.w.map.hint)+'</p>':!g.guest?row(btn('出航','sail','primary')+btn('岛屿管理','house')):'');
     case 'journal':return tabs('help','journal','settings')+(recent.map(t=>'<p>'+esc(t)+'</p>').join('')||'<p>暂无记录</p>');
     case 'help':return tabs('help','journal','settings')+(r?'<p><strong>'+esc(g.w.map.name)+'</strong>　'+esc(g.w.map.hint)+'</p>':'')+
       `<div class="inset"><p><strong>WASD 移动　Shift 翻滚　空格 跳跃　F 互动</strong></p>
       <p><strong>视角</strong>　移动鼠标让角色转向，WASD 可横移、后退。按住 Q 向左、E 向右缓慢旋转，松开即停。滚轮缩放。联机时各自控制视角。</p>
       <p><strong>导航</strong>　远征时按 Tab 查看北朝上的全图或周边。沿路灯可走过山口，科考站可直接从南门走入，靠近仪器和物资按 F。被山峰挡住时，按 Q 或 E 转动镜头。</p>
       <p><strong>科考站</strong>　红顶测气象，碟形天线接收短波，蓝色拱顶存放冰芯，十字屋顶提供医疗物资，风机下能找到零件。温度、风速和气压分别以 °C、m/s 和 hPa 计。打开行动记录可回看观测值、物资和电台线索。</p>
       <p><strong>移动</strong>　按任一 Shift 沿移动方向翻滚，原地时向面朝的方向翻滚。每次消耗 32 体力，翻滚期间短暂无敌。按空格跳上家园的一格台阶。</p>
       <p><strong>背包</strong>　B 或头像打开个人页。卸下背包后保留六格随身栏，包内物资转入仓库。拖动或点选后点空格放置，R 旋转，拆分后选空格，拖到同类物品上可合并。负重上限 30 kg，换包会改变格数和减重。岛上仓库不占随身负重。</p>
       <p><strong>出征物品</strong>　按 B，将任意道具或武器拖入出征格，也可先选物品再点格子。右键或连点同格清除。点「清空」或按空格对应的快捷键可切换空手，靠近敌人用左键或 J 出拳。岛上点「全部出征格」可提前配置。</p>
       <p>出征格初始为空，1、2、3、8 与家园右栏共用。每格都能放任意物品，可以同时放三把剑。家园左栏 7 建造。G 制作，C 换装，N 联机，Tab 查看区域。</p>
       <p><strong>快速转移</strong>　按住 Shift 左键点击物品。打开容器时快速存取，仓库页快速入库或取出，装备页在背包与随身栏之间转移。家园建造、种植和制作会自动从仓库补足材料。</p>
       <p><strong>道具</strong>　白色普通、绿色优良、蓝色稀有、紫色史诗、金色传说。在背包中选中物品查看模型，选择数量后可丢下。武器可手持，头盔和护甲可穿戴。靠近地面物品按 F 取回。</p>
       <p><strong>工艺品</strong>　把描金瓷瓶、翡翠鲸雕或鎏金怀表放进出征格，按对应快捷键或点快捷栏选中。在自己的岛上，左键点空地摆放，靠近按 F 收回。也可在背包中点「放置」。远征时只能丢下，左键仍可攻击。选中后右键丢下 1 件，Esc 或 F 取消。触屏点空地摆放，点快捷栏上方的「丢下 ×1」或「取消」操作。</p>
       <p><strong>搜刮</strong>　按 F 打开容器，物品依次显现，已显现的可以立即拿走。容器、随身栏和背包可双向拖动，放到同类物品上可堆叠，也可以先选数量再点目标格。未取走的物品留在原处。</p>
       <p><strong>科技与贸易</strong>　按 7 选择建造，靠近铁匠铺、炼药桌或附魔台按 F，默认打开制作页。切到「科技树」学习配方，回到「制作」消耗材料。按 G 可直接打开制作页。按 V 管理岛屿。搜查物资箱和怪物残骸，点选杂物或工艺品查看售价，撤离后到贸易站换金币、买补给。</p>
       <p><strong>武器耐久</strong>　同种武器可以重复制作，每把单独计算耐久。在背包中点选想用的那一把，再选「手持」。近战每次挥击命中、远程每次发射或成功施法消耗 1 点耐久。耐久耗尽时武器损毁，优先换上同类备用武器，其次是短剑或空手。飞刀每次投出消耗 1 把。</p>
       <p><strong>远征装备</strong>　铁匠铺可从冶铁升级或石箭起步。弓弩每射出一支箭就消耗一支，优先使用铁箭。齐射可混用铁箭和石箭，箭数不足时无法射击。搜查物资箱、补给柜与守卫残骸，带回稀有武器或图纸可发现新工艺。按自己设置的快捷键切换武器或饮用药水。枪械连射会偏移，停火可恢复。在附魔台研究书和魔法书。学会法术后，在背包选中魔法书或简易法杖即可装配。按 T 切换法术，左键或 J 施法。</p>
       <p><strong>搬运</strong>　X，左键拿起树木、设施或地表方块，再点一次放下。蓝绿色可放，红色不可放。放下前原位保留，右键、Esc 或换工具取消。物件保留原尺寸，码头和船固定。</p>
       <p><strong>采集与拆除</strong>　4 持镐，左键采集树木或岩石。完成冶铁升级后，按 G 将铁矿炼成铁片。点击设施拆除，左右键均可。拆初始木屋、工坊和灯塔需在 3 秒内再点一次。主要建筑和自建设施返还材料，初始装饰不返还。</p>
       <p><strong>种田</strong>　6 开垦，9 播种，重复按 9 切换白萝卜、心心草和已获得的特殊种子，0 浇水。36 秒后按 F 收获，也可以进木屋休息。右键锄头能复原农田。</p>
       <p><strong>地形</strong>　4 持镐左键下挖，地下右键横挖。5 举起方块，左键堆土或填海，右键补平。地下自动剖开顶层，按 R 回岛心。</p>
       <p><strong>火器</strong>　按 I 把芽芽排在待救名单首位。护送她回岛后，到贸易站购买硝磺草种子。收获硝磺后，在铁匠铺的「火器」页学习火药。学会火药并完成冶铁升级后可研究简易弹丸，再学习左轮或卡宾枪。</p>
       <p><strong>出击</strong>　M 选图。左键瞄准攻击，J 自动锁敌。短剑连按或按住可使出横劈、竖劈、回旋劈。H 用药，靠近绿圈按 F 撤离，队友倒地时靠近按 F 救援。</p></div>`+
       row(btn('继续游戏','close','primary')+(r&&!g.guest?btn('放弃行动','leave','warn'):!locked?btn('岛屿管理','house'):'')+btn('联机好友','net'));
     case 'settings':return tabs('help','journal','settings')+`<h2>潮汐小岛 · Tidehaven</h2><p>本机自动存档。离线版与联机网址使用各自的浏览器存储，可在这里导出后互相迁移。好友码与联机账户不包含在存档中。</p>`+
       row(btn('音乐与音效 · '+(s.audio?'开':'关'),'audio')+btn('缩小','out')+btn('放大','in'))+
       combatSettings()+row(btn('导出存档','save')+btn('导入存档','load','',locked||g.peer)+btn('操作说明','help'));
     case 'restore':return '<p>用导入的岛屿覆盖本机存档？当前存档会先下载备份。</p>'+row(btn('取消','settings')+btn('备份并恢复','confirmRestore','warn'));
     case 'net':return online();
     case 'result':{
       const a=s.log[0];return `<div class="inset"><h1>${esc(a.reason)}</h1><p>${esc(a.map)} · ${a.success?'物资已入库':'本次搜获未能带回'}</p>${a.friend?'<h2>'+esc(a.friend)+' 搬上了小岛</h2>'+(a.herbalist?'<p>贸易站已上架硝磺草种子。播种浇水，收获硝磺后可研究火药。</p>':''):''}</div><h2>${a.success?'带回物资':'遗失物资'}</h2>${gather(a.loot)}${row(btn(g.guest?'继续做客':'回到岛上','close','primary')+(g.guest?'':btn('岛民','friends')))}`
     }
     case 'leave':return '<p>放弃行动会丢失所有本局搜获，同行者也会返回岛屿。</p>'+row(btn('继续行动','close','primary')+btn('确认放弃','abandon','warn'))
   }
   return ''
 }
 function online(){
   const n=Net.state;if(!n.online)return `<div class="inset"><h2>${location.protocol==='file:'?'当前是离线版':'尚未连接联机服务'}</h2><p>在完整项目目录双击「联机启动.cmd」或运行 <code>node server.cjs</code>。两位玩家在同一局域网打开服务窗口显示的同一个网址。</p><p>互加好友后，一方申请拜访，岛主同意就可以一起出航。单机进度可通过设置中的存档导入导出迁移。</p></div>${row(btn('存档设置','settings')+btn('返回','close','primary'))}`;
   let html=`<div class="inset"><b>我的好友码　<code>${esc(n.id)}</code></b>${row('<input id="nick" maxlength="12" value="'+esc(n.name)+'" placeholder="昵称">'+btn('改名','rename'))}</div>`;
   if(n.room)html+='<h2>'+esc(n.room.peer.name)+(g.guest?' 的岛屿':' 正在做客')+'</h2><p>岛主可按 M 选择双人航线。做客期间可自由参观，家园设施由岛主操作。联机打开菜单时游戏继续运行。</p>'+row(btn('回到游戏','close','primary')+btn('结束联机','net-leave','warn')+(!g.guest&&!g.run?btn('双人出航','sail'):''));
   if(!n.room)html+=row('<input id="code" maxlength="7" inputmode="numeric" placeholder="对方的 7 位好友码">'+btn('添加好友','add','primary'));
   for(const [group,label,yes,no] of [['requests','好友申请','accept','decline'],['visits','拜访申请','allow','deny']]){
     if(n[group].length)html+='<h2>'+label+'</h2>';
     html+=n[group].map(a=>row('<b>'+esc(a.name)+'</b>　'+esc(a.id)+btn('同意','net-'+yes+':'+a.id,'primary',!!g.run&&yes==='allow')+btn('拒绝','net-'+no+':'+a.id))).join('')
   }
   return html+'<h2>我的好友</h2>'+(n.friends.map(a=>row('<b>'+esc(a.name)+'</b> '+(a.online?'在线':'离线')+' · '+esc(a.id)+btn('申请拜访','net-visit:'+a.id,'',!a.online||g.run||n.room)+btn('移除','net-remove:'+a.id,'',!!n.room))).join('')||'<p>还没有好友。把上面的好友码告诉一起玩的伙伴。</p>')
 }
 function stationTabs(kind){
   const option=(label,key,selected,off=false)=>
     `<button class="btn${selected?' primary':''}" data-go="${key}:${kind}" aria-pressed="${selected}" ${off?'disabled':''}>${label}</button>`;
   return '<div class="station-tabs" role="group" aria-label="'+db[kind]+'功能">'+
     option('制作','production',page==='craft')+option('科技树','research',page===kind,!g.has(kind))+'</div>'
 }
 function advanceTalk(){
   if(page!=='talk'||!g.talk)return;
   if(++line<lines.length){Sound.play('click');render();return}
   g.endTalk(true);open('')
 }
 function render(){
   if(!page)return;
   if(page==='talk'){
     const last=line===lines.length-1;
     ui.innerHTML=`<canvas width="48" height="48" data-speaker aria-hidden="true"></canvas>
       <div class="speech"><strong>${esc(g.talk.name)}</strong>
       <button class="close" data-go="close" aria-label="离开对话">×</button>
       <div aria-live="polite">${esc(lines[line])}</div>
       <button class="reply" data-go="advance"><kbd>F</kbd> ${last?'结束交谈':'继续'} ▸</button></div>`;
     for(const face of ui.querySelectorAll('[data-speaker]'))
       Skins.draw(face.getContext('2d'),Skins.builtins[3],24,59,{scale:1.37,pitch:.12,dx:.27,dy:1});
     return
   }
   ui.classList.toggle('packing',page==='bag'||page==='search');
   ui.classList.toggle('searching',page==='search');
   const y=ui.scrollTop,body=content();
   const kind=page==='craft'?station:page,paired=productionTrees.includes(kind);
   ui.classList.toggle('forging',kind==='smithy'||kind==='enchant');
   const heading=paired?db[kind]:title[page];
   ui.innerHTML=`<header><div class="topic">${ico(techIcon(icon[kind]||icon[page]))}<h1>${heading}</h1></div>${paired?stationTabs(kind):''}<button class="close" data-go="close" aria-label="关闭">×</button></header>`+body;
   for(const c of ui.querySelectorAll('[data-skin]'))Skins.draw(c.getContext('2d'),g.originalSkin(+c.dataset.skin),20,35,{time:1,scale:.8,pitch:.29,dx:.38,dy:1});
   for(const c of ui.querySelectorAll('[data-loadout]'))Skins.draw(c.getContext('2d'),g.mySkin,40,67,{
     time:1,scale:1.29,pitch:.3,dx:.48,dy:c.dataset.loadout==='back'?-1:1,weapon:s.weapon==='unarmed'?null:s.weapon,gear:g.playerGear()
   });
   for(const c of ui.querySelectorAll('[data-preview]')){
     const map=Maps[+c.dataset.preview],p={x:map.spawn[0],z:map.spawn[1],dx:1,dz:0};
     const w={map,theme:map.theme,objects:[],exit:{kind:'exit',name:'撤离点',x:map.exit[0],z:map.exit[1]}};
     Mini.draw(c,{w,p,t:0},true)
   }
   if($('atlas'))drawAtlas();
   if(page==='skins')initModel();
   if(page==='smithy'||page==='enchant')drawPattern();
   ui.scrollTop=y
 }
 function drawAtlas(){
   Mini.draw($('atlas'),g,true,localMap);
   if($('coords'))$('coords').textContent='北朝上　'+g.w.map.name+'　('+Math.round(g.p.x)+', '+Math.round(g.p.z)+')'
 }
 function open(next,facility,category){
   if(next&&!Object.hasOwn(title,next)&&next!=='close')return;
   if((Object.hasOwn(trees,next)||next==='market')&&(!g.has(next)||facility?.kind!==next||!g.w.objects.includes(facility)))return;
   deletingSkin=null;
   if(next==='search'&&(!g.run||!g.container))return;
   if(next==='talk'){
     if(!g.talk||!g.run)return;
     line=0;lines=g.talk.text.split('\n');
     if(!g.talk.used)lines.push(g.talk.giftText)
   }else if(page==='talk'&&g.talk)g.endTalk(false);
   ui.classList.toggle('talking',next==='talk');
   if(page==='search'&&next!=='search'){
     if(g.guest&&g.container)g.send('closeBox');
     g.container=null
   }
   packUI.reset();ui.classList.remove('packing','searching');
   if(!next||next==='close'){page='';veil.hidden=true;g.paused=false;ui.innerHTML='';return}
   g.cancelWork();
   if((g.run||g.guest)&&['house','craft','build','skins','friends','sail','market',...Object.keys(trees)].includes(next))next=g.run?'map':'net';
   if(next==='craft'){
     const nearby=facility?.kind||g.find()?.kind;
     station=category||(productionTrees.includes(page)?page:nearby)
   }
   localMap=false;page=next;veil.hidden=false;g.paused=true;$('toasts').replaceChildren();ui.scrollTop=0;render();Sound.play('click')
 }
 function download(name,data){
   const link=document.createElement('a');link.href=typeof data==='string'?data:URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1200)
 }
 function go(code){
   let [a,k,tool]=code.split(':');
   if((k===undefined&&Object.hasOwn(title,a))||a==='close')return open(a);
   if(a.startsWith('net-')){Net.act(a.slice(4),k);return}
   switch(a){
     case 'advance':return advanceTalk();
     case 'production':
       if(productionTrees.includes(k)||k==='factory'&&g.has('factory'))open('craft',null,k);
       return;
     case 'research':
       if(page==='craft'&&station===k&&productionTrees.includes(k))open(k,g.w.objects.find(o=>o.kind===k));
       return;
     case 'pack':packUI.command(k);return;
     case 'route':
       if(!Object.hasOwn(routes,k)||k===forgeGroup)return;
       forgeGroup=k;pattern='';previewTime=0;render();return;
     case 'pattern':
       if(!trees[page]||!Object.hasOwn(trees[page].nodes,k)||!revealed(k))return;
       if(!routes[forgeGroup]?.[k])forgeGroup=routeFor(k);
       pattern=k;previewTime=0;render();return;
     case 'spell':g.bagOp({action:'spell',k,tool});render();return;
     case 'chart':localMap=k==='local';render();return;
     case 'pose':fitting.pose=k;fitting.elapsed=0;render();return;
     case 'rename':Net.act('rename',$('nick').value.trim());return;
     case 'add':Net.act('add',$('code').value.trim());return;
     case 'slot':slot(k);return;
     case 'dropCollectible':g.dropCollectible();return;
     case 'cancelDisplay':g.cancelDisplay();return;
     case 'import':$('inSkin').click();return;
     case 'askDelete':
       wardrobeScroll=ui.scrollTop;
       deletingSkin=s.custom[Number(k)-Skins.builtins.length];
       render();ui.scrollTop=0;return;
     case 'cancelDelete':case 'deleteSkin':{
       const index=s.custom.indexOf(deletingSkin);
       if(a==='deleteSkin'&&index>=0)g.action('deleteSkin',Skins.builtins.length+index);
       deletingSkin=null;render();ui.scrollTop=wardrobeScroll;return}
     case 'kit':download('Tidehaven-SkinKit.zip',window.SKIN_KIT);return;
     case 'exportSkin':download('Tidehaven-'+g.mySkin.name+'.json',g.mySkin);return;
     case 'save':download('Tidehaven-save.json',s);return;
     case 'load':$('inSave').click();return;
     case 'confirmRestore':
       if(!saved||g.peer||g.run)return;
       restoreSave(saved);return;
     case 'in':case 'out':g.view.zoom(a==='in'?1.12:1/1.12);return;
     case 'audio':s.audio=!s.audio;Sound.set(s.audio);g.save();render();return;
     case 'shake':
       if(!shakeLevels.includes(+k))return;
       s.shake=+k;g.save();render();return;
     case 'reduceFlash':s.reduceFlash=!s.reduceFlash;g.save();render();return;
     case 'go':g.start(Maps[+k]);return;
     case 'abandon':if(!g.guest)g.finish(false,'主动放弃');return;
     case 'heal':g.heal();break;
     case 'build':g.build=k;g.tool='hammer';open('');notice('点击空地建造'+db[k]+'，右键取消',null);break;
     default:
       if(a==='learn'&&k==='furnace')pattern=k;
       g.action(a,['skin','worker','priority','candidate','removeCandidate'].includes(a)?Number(k):k);
       if(a==='home'||a==='sleep')open('');else render()
   }
   bar=''
 }
 async function restoreSave(data){
   try{
     for(const skin of data.custom)await PortraitStore.prepare(skin.portrait);
     if(saved!==data||page!=='restore'||g.peer||g.run)return;
     download('Tidehaven-backup.json',s);Game.persist(data);g.restoring=true;
     for(const skin of s.custom)PortraitStore.discard(skin.portrait);
     location.reload()
   }catch{notice('未能恢复，请检查存档文件和本机空间')}
 }
 $('inSkin').onchange=async e=>{
   const f=e.target.files[0];if(!f)return;e.target.value='';
   try{
     if(f.size>Skins.maxFile)throw Error('皮肤文件不能超过 3 MiB');
     if(s.custom.length>=Game.maxCustom)throw Error('本机已存 '+Game.maxCustom+' 个自定义角色');
     const queue=page==='friends',skin=Skins.parse(await f.text());
     await PortraitStore.prepare(skin.portrait);
     if(s.custom.length>=Game.maxCustom||g.run||g.guest){
       PortraitStore.discard(skin.portrait);throw Error('衣橱不可用或已满')
     }
     const previous=s.skin;
     s.custom.push(skin);const id=s.custom.length+Skins.builtins.length-1;
     if(queue){s.queue.unshift(id);g.changed()}else g.action('skin',id);
     if(g.failed){
       s.custom.pop();PortraitStore.discard(skin.portrait);
       if(queue)s.queue.shift();else g.action('skin',previous);
       throw Error('存档空间不足，皮肤未导入')
     }
     render();notice('已导入 '+skin.name,{shirt:null,check:null})
   }catch(err){notice(err.message)}
 };
 $('inSave').onchange=async e=>{
   const f=e.target.files[0];if(!f)return;e.target.value='';
   try{
     if(f.size>3500000+Game.maxCustom*Skins.maxFile)throw Error();
     const data=Game.decode(JSON.parse(await f.text()));World.home(data);
     saved=data;open('restore')
   }catch{notice('无法读取这份岛屿存档')}
 };
 document.addEventListener('click',e=>{
   let b=e.target.closest('[data-go]');if(b&&!b.disabled)go(b.dataset.go);
   if(e.target===veil)open('')
 });
 function slot(key){packUI.slot(String(key));bar=''}
 let bindings,displayActions;
 function updateHotbar(){
   // Keep the two action buttons mounted across inventory and network refreshes.
   if(!bindings){
     const hotbar=$('hotbar');
     hotbar.innerHTML='<div class="bar-bindings"></div><div class="display-actions" hidden>'+
       btn('丢下 ×1','dropCollectible')+btn('取消','cancelDisplay')+'</div>';
     bindings=hotbar.querySelector('.bar-bindings');
     displayActions=hotbar.querySelector('.display-actions')
   }
   const r=g.run,d=g.display;
   if(d&&!g.pack().items.some(i=>i.id===d.id&&i.k===d.k))g.cancelDisplay();
   displayActions.hidden=!g.display;
   const next=JSON.stringify([s.belt,s.raidBelt,s.raidExtra,s.bag,!r&&s.storage,g.tool,g.seed,s.spell,s.bookSpell,!!r,g.guest,r?.loot,g.display]);
   if(next!==bar){bar=next;bindings.innerHTML=packUI.beltHTML(true)}
 }
 const bossHints={
   nova:'冰震 · 拉开距离',barrage:'冰锥齐射 · 侧移',hail:'落冰 · 走出红圈',overload:'过载 · 趁机攻击'
 };
 function showBoss(e){
   const hud=$('boss');
   if(!e&&hud.hidden)return;
   hud.hidden=!e||!Combat.eyeInView(e,g.p,g.sight());
   if(hud.hidden)return;
   hud.classList.toggle('enraged',!!e.enraged);
   hud.classList.toggle('charging',!!e.charge);
   $('bossAction').textContent=e.charge?bossHints[e.charge.skill]:e.enraged?'核心过载':'档案库守卫';
   $('bossValue').textContent=Math.ceil(e.hp)+'/'+e.maxHp;
   $('bossHp').style.width=e.hp/e.maxHp*100+'%'
 }
 function update(dt){
   if(page==='talk'&&(!g.talk||!g.run||g.p.hp<=0))open('');
   if(page==='bag'||page==='search')packUI.update(dt);
   if(page==='smithy'||page==='enchant'){previewTime+=dt;drawPattern()}
   if(page==='skins'){fitting.elapsed+=Math.min(.05,dt);drawModel()}
   const {p,w,run:r}=g;
   const boss=r?.below&&Combat.frostEye(r.c),charge=boss?.charge;
   // Keep the tell on the combat clock, independent of the slower inventory refresh.
   if(charge)$('bossCast').style.transform='scaleX('+(1-charge.left/charge.total)+')';
   refresh-=dt;
   if(refresh>0&&bar){
     if(miniTurn!==Iso.turn){miniTurn=Iso.turn;Mini.draw($('mini').querySelector('canvas'),g)}
     return
   }
   miniTurn=Iso.turn;refresh=.09;
   showBoss(boss);
   if(page==='search'&&(!g.container||p.hp<=0))open('');
   if(page==='bag'||page==='search')packUI.refresh();
   const meter=(k,n,m)=>{$(k).style.width=Math.max(0,n/m*100)+'%';$(k).nextElementSibling.textContent=Math.ceil(Math.max(0,n))+' / '+m};
   meter('hp',p.hp,p.maxHp);meter('en',p.energy,100);
   meter('mana',Math.floor(p.mana),World.mana.max);
   const minute=Math.floor(g.s.minute),p2=n=>String(n).padStart(2,'0');
   const clock=$('clock');clock.querySelector('b').textContent='第 '+g.s.day+' 天';clock.querySelector('time').textContent=p2(Math.floor(minute/60))+':'+p2(minute%60);
   clock.querySelector('img').src=Icons.url(minute>1080||minute<370?'moon':'sun');
   const station=w.roomAt?.(p.x,p.z);
   $('mini').querySelector('span').textContent=station?station.name:r?w.map.name:p.y<0?'地下 '+(-p.y)+' 层':g.guest?'好友小岛':'潮生岛';
   Mini.draw($('mini').querySelector('canvas'),g);
   if(page==='map'&&$('atlas'))drawAtlas();
   if(avatar!==s.skin){let c=$('portrait').querySelector('canvas'),ctx=c.getContext('2d');ctx.clearRect(0,0,36,36);Skins.draw(ctx,g.mySkin,18,38,{time:1,scale:.88,pitch:.27,dx:.27,dy:1});avatar=s.skin}
   updateHotbar();
   $('sail').hidden=!!r||g.guest;$('tools').querySelector('i').className=Net.state.requests.length||Net.state.visits.length?'on':'';
   const o=g.find(),carrying=!r&&!g.guest&&g.tool==='carry';
   const offset=g.view.carryShift||0,prompt=$('prompt');
   prompt.classList.toggle('indoors',!!station&&!g.display);
   prompt.classList.toggle('display-guide',!!g.display);
   prompt.style.marginTop=(offset*100)+'vh';
   let hint='',label='';
   if(p.hp<=0)hint=chip('med','等待救援');
   else if(r?.exiting)hint=chip('exit','撤离中',+Math.max(0,r.timer).toFixed(1),'秒');
   else if(g.confirmBreak)hint=chip('warning','再点拆除',Math.ceil(g.confirmBreak.until-g.t),'秒');
   else if(g.display){
     const {k,dropOnly}=g.display;
     label=touch?.matches?(dropOnly?db[k]+' · 点下方按钮丢下':'点空地放置'+db[k]+' · F 取消'):
       (dropOnly?db[k]+' · 左键攻击':'左键放置'+db[k])+' · 右键丢下 · Esc 或 F 取消';
     hint=chip(k,label)
   }
   else if(g.build)hint=chip('hammer','放置'+db[g.build]);
   else if(carrying){if(offset<=.16)hint=chip('carry',g.carry?'放下':'拿起')}
   else if(boss&&o?.kind==='crate'&&o.loot?.weatherLog){
     label='先击败霜眼';hint=chip('lock',label)
   }else if(o&&(r||!g.guest||World.isHomeDoor(o.kind))){
     label=g.label(o);
     hint=(touch?.matches&&o.kind!=='display'?'':'<kbd>F</kbd>')+chip(...interaction(o))
   }
   if(label)prompt.setAttribute('aria-label',label);else prompt.removeAttribute('aria-label');
   prompt.innerHTML=hint;
   let status='';
   if(r){
     status=chip('bag','搜获',Object.values(r.loot).reduce((a,b)=>a+b,0))+packUI.weaponStatus();
     const equipped=World.armory[s.weapon];
     if(equipped?.branch==='弓弩'){
       const count=k=>(s.bag[k]||0)+(r.loot[k]||0);
       const arrow=count('ironArrow')?'ironArrow':'stoneArrow';
       const total=count('ironArrow')+count('stoneArrow');
       if(equipped.pellets>1)status+=total<equipped.pellets?chip('warning','箭矢不足',total,'/'+equipped.pellets):chip(arrow,'箭矢',total);
       else status+=total?chip(arrow,db[arrow],count(arrow)):chip('warning','没有箭矢')
     }
     const round=equipped?.ammo;
     if(round)status+=chip(round,db[round],(s.bag[round]||0)+(r.loot[round]||0));
     if(g.weapon==='unarmed')status+=chip('unarmed','空手');
     if(World.casters.includes(s.weapon)&&!World.knows(s,s.weapon))status+=chip(s.weapon,'未学习 · 无法施法');
     else if(World.casters.includes(s.weapon)){
       const spell=World.spellFor(s);
       status+=chip(spell,db[spell]+' · T 切换',Combat.magic[spell].cost,' 魔力')
     }
     if(p.haste>0)status+=chip('haste','神行术',Math.ceil(p.haste),'秒');
     if(p.shield>0)status+=chip('barrier','护盾',p.shield);
     const summon=r.c.summons.find(a=>a.slot===Number(g.guest));
     if(summon)status+=chip(summon.kind,db[summon.kind],Math.ceil(summon.life),'秒');
     if(p.stoneSkin>0)status+=chip('stoneSkin','石肤',Math.ceil(p.stoneSkin),'秒');
     if(r.below){
       if(r.loot.weatherLog)status+=chip('lift','返回地面');
       else if(r.signals<2)status+=chip('monitor','信号',r.signals,'/2');
       else if(!boss)status+=chip('weatherLog','取走风暴档案');
       else if($('boss').hidden)status+=chip('weatherLog','北侧档案库')
     }
     else if(g.ally)status+=chip('heart','护送',Math.ceil(g.ally.hp));
     else if(!station)status+=chip('exit','绿圈撤离')
   }
   if(g.peer)status+=chip('people','队友',r?Math.max(0,Math.ceil(g.peer.hp)):null);
   $('target').innerHTML=status;
 }
 g.menu=(next,facility)=>open(productionTrees.includes(next)?'craft':next,facility);
 g.notice=notice;g.dirty=(network)=>{bar='';if(network&&page==='net')render()};
 return {open,slot,update,notice,advanceTalk,rotate:packUI.rotate,get page(){return page}}
};
