window.Interface=(g)=>{
 const $=id=>document.getElementById(id),s=g.own,ui=$('panel'),veil=$('veil'),{db,recipes}=World;
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const ico=k=>`<img draggable="false" src="${Icons.url(k)}">`;
 const btn=(text,go,cls='',disabled=false)=>`<button class="btn ${cls}" data-go="${go}" ${disabled?'disabled':''}>${text}</button>`;
 const tab=id=>`<button class="tab ${page===id?'selected':''}" aria-pressed="${page===id}" data-go="${id}">${ico(icon[id])}${title[id]}</button>`;
 const title={search:'搜刮物资',bag:'个人装备',house:'岛屿管理',craft:'制作',skins:'外观管理',friends:'角色库',newLook:'导入角色',sail:'选择航线',map:'区域地图',journal:'行动记录',help:'航行手册',net:'联机好友',result:'航行记录',leave:'放弃本次行动',settings:'设置与存档',restore:'恢复岛屿存档'};
 const icon={search:'search',bag:'bag',house:'house',craft:'hammer',skins:'shirt',friends:'people',newLook:'shirt',sail:'ship',map:'map',journal:'book',help:'book',net:'people',result:'map',leave:'ship',settings:'gear',restore:'house'};
 const {trees,skills,productionTrees}=World;
 Object.assign(title,{arrival:'潮生岛',gift:'海岛电话',quests:'任务册',phone:'海岛电话',calling:'海岛电话'});
 Object.assign(icon,{arrival:'ship',gift:'phone',quests:'book',phone:'phone',calling:'phone'});
 title.market=db.market;icon.market='coin';
 icon.blastFurnace='blastFurnace';
 title.talk='交谈';title.meet='居民互动';
 let lines=[],line=0;
 for(const [k,tree] of Object.entries(trees)){
   title[k]=db[k]+' · '+tree.name+'科技树';icon[k]=tree.icon
 }
 const grid=html=>'<div class="grid">'+html+'</div>';
 const row=html=>'<div class="row">'+html+'</div>';
 const list=(d,f)=>Object.keys(d).map(f).join('');
 const itemText=(k,label,i)=>{
   const q=Inventory.quality(k,i);
   return q?`<span class="item-name" title="${Inventory.qualityLabel(k,i)}" style="color:${q.color}">${label}</span>`:label
 };
 const gather=(bag)=>'<div class="items">'+(list(bag,k=>bag[k]?`<div class="item">${ico(k)}<span>${itemText(k,db[k])}<small>× ${bag[k]}</small></span></div>`:'')||'<p>暂无物品</p>')+'</div>';
 const card=(k,head,detail,go,active=false,off=false)=>`<button class="recipe ${active?'active':''}" data-go="${go}" ${off?'disabled':''}>${ico(k)}<span>${itemText(k,head)}<small>${detail}</small></span></button>`;
 const keyFor=tool=>Inventory.homeKey(s,tool);
 let stock;
 const materials=()=>stock??=World.materials(s);
 const afford=cost=>World.afford(s,cost,materials());
 const price=(obj,stored=materials())=>list(obj,k=>{
   const n=World.available(s,k,stored);
   return `<span title="随身 ${s.bag[k]||0} · 仓库 ${stored[k]||0}" style="color:${n>=obj[k]?'#b1d9c9':'#ffab83'}">${db[k]} ${n}/${obj[k]}</span>`
 }).replaceAll('</span><span','</span> · <span');
 const jobIcons={farm:'seed',craft:'hammer',trade:'coin'};
 const farmHelp='种地的居民会从仓库取出种子，自动播种、浇水，收获后把作物存回仓库。';
 const canvasName=(i,name=g.skin(i).name)=>`<canvas width="40" height="40" data-skin="${i}"></canvas>${esc(name)}`;
 let page='',saved=null,bar='',avatar=-1,refresh=0,miniTurn=-1,localMap=false,destination=0;
 document.querySelectorAll('[data-icon]').forEach(n=>n.src=Icons.url(n.dataset.icon));
 document.querySelectorAll('[data-texture]').forEach(n=>n.style.setProperty('--texture','url('+Icons.url(n.dataset.texture)+')'));
 const touch=window.matchMedia?.('(pointer:coarse)');
 const steady=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 const fitting={yaw:.39,pitch:.31,pose:'idle',elapsed:0};
 function closeGestures(){
   const menu=$('gestureMenu');
   if(!menu||menu.hidden)return;
   menu.hidden=true;$('gestureToggle').setAttribute('aria-expanded','false')
 }
 function toggleGestures(){
   const menu=$('gestureMenu');
   if(!menu.hidden)return closeGestures();
   if(g.paused||g.reconnect||g.p.hp<=0)return;
   menu.innerHTML=Skins.actionList(g.mySkin).map(({name},i)=>
     '<button data-go="gesture:'+i+'">'+(i<9?'<kbd>'+(i+1)+'</kbd>':'')+esc(name)+'</button>').join('');
   menu.hidden=false;$('gestureToggle').setAttribute('aria-expanded','true')
 }
 function chooseGesture(i){
   const clip=Skins.actionList(g.mySkin)[i];
   if(!clip)return;
   closeGestures();
   if(!g.playGesture(clip.name))notice('请先停下手中的动作',{people:null})
 }
 function wardrobe(actions){
   const clips=Skins.actionList(roster.outfit());
   if(!clips.some(a=>'gesture:'+a.name===fitting.pose)&&fitting.pose.startsWith('gesture:'))fitting.pose='idle';
   return '<div class="fitting">'+
     '<canvas id="modelViewer" width="140" height="118" aria-label="拖动旋转角色模型"></canvas>'+
     '<b>'+esc(roster.outfit().name)+'</b>'+
     '<small>拖动旋转 · 双击复位</small>'+
     row([['idle','站立'],['walk','行走'],['sword','挥剑']].map(([key,label])=>btn(label,'pose:'+key,fitting.pose===key?'primary':'')).join(''))+
     '<select id="gesturePreview" aria-label="预览角色动作"><option value="">预览动作</option>'+
     clips.map(({name})=>'<option value="gesture:'+esc(name)+'"'+(fitting.pose==='gesture:'+name?' selected':'')+'>'+esc(name)+'</option>').join('')+
     '</select>'+row(actions)+'</div>'
 }
 function drawModel(){
   const c=$('modelViewer');if(!c)return;
   const {yaw,pitch,pose,elapsed:t}=fitting,ctx=c.getContext('2d');
   ctx.clearRect(0,0,c.width,c.height);
   const swing=pose==='sword';
   const clip=pose.startsWith('gesture:')&&Skins.actionList(roster.outfit()).find(a=>a.name===pose.slice(8));
   // Leave room for the short sword's trail when looking down.
   const tilt=Math.max(0,pitch-.25);
   const base=swing?Math.round(90-29*tilt):96,scale=swing?1.26-.21*tilt:2.1;
   const radius=swing?32:44,depth=swing?Math.round(9+19*tilt):11;
   Iso.ellipse(ctx,70,base+4,radius,depth,'#14273b');
   Iso.ellipse(ctx,70,base+1,radius,depth,'#426a7d');
   Iso.ellipse(ctx,70,base,radius-3,depth-1,'#2f5267');
   Iso.ellipse(ctx,70,base,swing?14:23,swing?4:6,'#1d3549');
   Skins.draw(ctx,roster.outfit(),70,base,{scale,dx:Math.sin(yaw),dy:Math.cos(yaw),pitch,time:t,
     gesture:clip?.name,gestureTime:clip?t%(clip.duration+.45):0,
     moving:pose==='walk',weapon:swing?'sword':null,...(swing?Combat.preview(t):{})})
 }
 function initModel(){
   const select=$('gesturePreview');
   if(select)select.onchange=()=>{fitting.pose=select.value||'idle';fitting.elapsed=0;render()};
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
   // Show the finished batch under the button so a toast won't cover it on phones.
   if(page==='craft'&&Object.keys(cue).some(k=>cue[k]>0&&Object.hasOwn(World.plans,k))){craftReceipt=t;return}
   const el=document.createElement('div');
   el.setAttribute('aria-label',t);el.innerHTML=feedback(t,cue,brief);
   $('toasts').append(el);while($('toasts').children.length>3)$('toasts').firstChild.remove();
   setTimeout(()=>el.remove(),cue.thermometer!=null?3900:2200)
 }
 const packUI=PackUI(g,ui,{ico,btn,render,notice,esc,openIsland});
 const tools={btn,ico,esc,open,render,notice,page:()=>page};
 const story=window.StoryUI?.(g,{...tools,depart:()=>g.start(Maps[destination])});
 const journal=window.QuestUI?.(g,tools),telephone=window.PhoneUI?.(g,tools);
 let management='jobs',jobFocus;
 let editingName=null;
 const herbalistName=()=>esc(g.residentName(World.herbalist));
 const effectDescription=e=>e.type==='stock'?
   '值守'+(e.station==='market'?'普通贸易站':db[e.station])+'时，每天有 '+e.chance*100+'% 概率额外上架'+db[e.item]+'。':'';
 const herbalistEffect=World.residentEffects(World.herbalist).map(effectDescription).join('');
 function jobEffects(f,post){
   const active=World.activeEffects(s,f,post);
   return World.residentEffects(f.id).map(e=>{
     const on=active.includes(e);
     return `<div class="resident-effect${on?' enabled':''}">${ico(e.item)}<div><strong>${e.name} · ${on?'已生效':'未生效'}</strong><br>${effectDescription(e)}</div></div>`
   }).join('')
 }
 const rescueTip='每次出航，通常 NPC 名单中的第一人有 '+World.rescueChance*100+'% 概率在地表随机出现。靠近按 F 解救，可与关键 NPC 一起护送撤离。';
 ui.addEventListener('keydown',e=>{
   if(e.target.id!=='residentName'||e.isComposing)return;
   if(e.key==='Enter'||e.key==='Escape'){
     e.preventDefault();e.stopPropagation();go(e.key==='Enter'?'saveName':'cancelName')
   }
 });
 function editor(c,status=''){
   return editingName===c.id?`<div class="resident-edit">
     <input id="residentName" aria-label="角色名字" value="${esc(c.name)}" maxlength="12" autocomplete="off">
     ${btn('保存','saveName')}${btn('取消','cancelName','muted')}</div>`:
     `<div class="resident-name">${esc(c.name)}${btn('改名','renameResident:'+c.id,'muted')}${status?'<small>'+status+'</small>':''}</div>`
 }
 const roster=Roster(g,{esc,ico,btn,row,open,page:()=>page,render,notice,wardrobe,download,editor});
 function jobChoices(f,j,shops,shopName){
   return Object.entries(World.jobs).filter(([job])=>job!=='trade'||!shops.length).map(([job,label])=>
     '<button data-go="worker:'+j+':'+job+'" aria-pressed="'+(f.job===job)+'">'+ico(jobIcons[job])+label+'</button>').join('')+
     shops.map(o=>{
       const keeper=World.trader(s,o),code=shops.length>1?'trade:'+o.stall:'trade';
       return '<button class="post'+(o===jobFocus?' focus-post':'')+'" data-go="worker:'+j+':'+code+'" aria-pressed="'+(keeper===f)+'" '+(keeper&&keeper!==f?'disabled':'')+'>'+ico('coin')+shopName(o)+'</button>'
     }).join('')
 }
 function characters(section){
   const card=(i,buttons,active=false,status='',effects='')=>{
     const label=editor(s.characters[i],status);
     return `<div class="avatar ${active?'active':''}">${canvasName(i,'')}${label}<div>${buttons}</div>${effects}</div>`
   };
   const group=items=>'<div class="avatars">'+items.join('')+'</div>';
   const shops=World.markets(s),staffed=shops.filter(o=>World.trader(s,o)).length,farmers=World.jobCount(s,'farm');
   const shopName=o=>db[o.kind]+(shops.length>1?' #'+o.stall:'');
   const residents=s.friends.map((f,j)=>{
     const post=shops.find(o=>o.stall===f.stall);
     const choices=jobChoices(f,j,shops,shopName);
     const status=post?shopName(post):f.job==='trade'?'等候空岗':World.jobs[f.job]||'待安排';
     return card(f.id,`<div class="job-choices" role="group" aria-label="${esc(g.residentName(f.id))}的工作">${choices}</div>`,false,status,jobEffects(f,post))
   });
   const roster=shops.map(o=>{
     const f=World.trader(s,o);
     return '<span class="'+(f?'':'vacant')+'">'+shopName(o)+'（'+o.x+'，'+o.z+'）· '+(f?esc(g.residentName(f.id)):'空岗')+'</span>'
   }).join('');
   const waiting=!World.hasHerbalist(s);
   const jobs=residents.length?`<div class="work-list">
     <div class="work-summary" role="status"><span>种地 ${farmers} 人</span><span>制作速度 +${World.craftBonus(s)}%</span>
       <span class="${staffed&&staffed===shops.length?'':'vacant'}">${!shops.length?'贸易站未建造':shops.length===1?(staffed?'贸易站营业中':'贸易站无人管理'):'营业 '+staffed+' / '+shops.length}</span></div>
     ${roster?'<div class="work-summary roster">'+roster+'</div>':''}${residents.join('')}
     <p>点选岗位安排工作，再点一次可撤下。${farmHelp}${farmers&&!g.has('warehouse')?'还没建仓库，目前只能浇水。':''}每安排 1 人制作，制作速度提高 ${World.craftBonusPerWorker}%。每座贸易站各需 1 人值守。换人时先撤下原店员。</p>
     </div>`:
     '<div class="first-rescue"><div>'+canvasName(World.herbalist,g.residentName(World.herbalist))+'</div>'+
     '<div><strong>还没有常住岛民</strong><p>前往雪松哨站，在曙光港西侧找到'+herbalistName()+'。护送回岛后，就能安排种地、制作和贸易。贸易站需要有人管理才能营业。</p>'+
     row(btn('选择航线','sail','primary')+btn('调整名单','manage:rescue'))+'</div></div>';
   if(section==='jobs')return jobs;
   const queue=s.queue.map((i,q)=>card(i,
     '<small class="sub">'+(q?'排队 '+(q+1):'优先救援')+'</small>'+
     (q?btn('优先','priority:'+i):'')+btn('移出待救','removeCandidate:'+i,'muted'),!q));
   const choices=Characters.list(s).map(c=>c.id);
   const available=choices.flatMap(i=>!Characters.available(s,i)||s.queue.includes(i)?[]:
     [card(i,btn('加入待救','candidate:'+i))]);
   const herbalist=herbalistName();
   const key=waiting?'<div class="key-rescue">'+card(World.herbalist,'',true)+
     '<div><strong>关键 NPC · 雪松哨站</strong><br>成功护送回岛前，每次都在曙光港西侧等候。<br>'+herbalistEffect+'</div></div>':
     '<p>关键 NPC · '+herbalist+'已入住。'+herbalistEffect+'</p>';
   return '<div class="rescue">'+key+'<div class="row spread"><h2>通常 NPC · 待救 '+queue.length+'</h2>'+btn('选择航线','sail')+btn('导入角色','importResident','primary')+'</div>'+
     '<small class="sub">导入 JSON 后可选择仅保存外观，或创建新角色并优先救援。</small>'+
     (queue.length?group(queue):'<p>暂无待救居民。可从下方选择角色加入。</p>')+
     '<p>'+rescueTip+'</p></div><div class="candidates">'+
     (available.length?'<h2>可加入待救名单</h2>'+group(available):'')+'</div>'
 }
 function manageIsland(){
   const jobs=management==='jobs';
   return `<div class="homestead"><section class="island-home">${miniature('cabin')}
     <strong>潮生岛 · ${s.level} 级</strong><small>撤离 ${s.returned} 次　收成 ${s.crops} 次</small>
     <div class="island-tools">${btn(ico('moon')+'休息到清晨','sleep')}${btn(ico('pin')+'返回岛心','home')}${btn(ico('book')+'行动记录','journal')}</div>
     </section><section><div class="tabs">
       <button class="tab" aria-pressed="${jobs}" data-go="manage:jobs">安排工作　${s.friends.length}</button>
       <button class="tab" aria-pressed="${!jobs}" data-go="manage:rescue">居民救援　${s.queue.length+Number(!World.hasHerbalist(s))}</button>
     </div>${characters(management)}</section></div>`+
     (g.has('cabin')?'':'<p>按 '+keyFor('hammer')+' 在「建筑」中重建木屋，即可继续研究岛屿科技。</p>')
 }
 // Locations are in sixths of the board. Only discovered nodes contribute edges and rows.
 const crafts={
   furnace:[1.5,0],stoneArrow:[4.5,0],collector:[.5,0],ironArrow:[3,0],poisonStoneArrow:[5.5,0],
   knife:[.5,1],poisonKnife:[.5,2],poisonIronArrow:[3,1],sword:[1.75,1],bow:[4.25,1],crossbow:[5.4,1],
   saber:[1.75,2],longbow:[3.5,2],fiber:[4.5,2],
   rapier:[.5,3],greatsword:[1.5,3],wildCrossbow:[4,3],fanbow:[5,3],
   dagger:[1,4],spear:[2,4],glaive:[3,4],trident:[4,4],halberd:[5,4],
   mace:[1.5,5],maul:[2.5,5],greataxe:[3.5,5],anchor:[4.5,5]
 };
 const firearms={
   powder:[3,0],ammo:[3,1],
   gun:[1,2],carbine:[3,2],shell:[5,2],rifle:[3,3],shotgun:[5,3]
 };
 const smithRoutes={'工艺树':crafts};
 const factoryRoutes={'火器':firearms};
 const arcana={
   book:[1.5,0],magicBook:[4.5,0],fireball:[1.5,1],castingUnit:[4.5,1],
   frost:[1.5,2],staff:[4.5,2],lightning:[4.5,3]
 };
 const support={wisp:true,sentinel:true,mend:true,barrier:true,slime:true,haste:true};
 const magicRoutes={'法器与攻击':arcana,'召唤与支援':support};
 const boards={smithy:smithRoutes,factory:factoryRoutes,enchant:magicRoutes};
 let routes=smithRoutes;
 const routeFor=k=>Object.keys(routes).find(key=>routes[key][k]);
 let forgeGroup='工艺树',pattern='furnace',previewTime=0;
 const studied=k=>World.knows(s,k);
 const revealed=k=>World.visibleSkill(s,k);
 const techIcon=k=>k==='furnace'&&!World.knows(g.s,k)?'coldFurnace':k;
 function patternButton(k,style=''){
   const known=studied(k),ready=!known&&afford(skills[k].cost);
   const state=known?'已学习':ready?'可学习':'缺材料';
   const rank=World.forgeLevel(s,k);
   const mark=known?(rank?'+'+rank:'✓'):ready?'＋':'·';
   const ignite=k==='furnace'&&!known&&ready;
   return `<button class="pattern ${known?'lit':'open'}" data-go="${ignite?'learn':'pattern'}:${k}"
     ${ignite?'title="点火升级 · '+World.names(skills[k].cost)+'"':''}
     aria-label="${db[k]} · ${state}" aria-pressed="${pattern===k}" style="${style}">
     ${ico(techIcon(k))}<span>${k==='collector'?'采集装置':db[k]}</span><b>${mark}</b></button>`
 }
 function forgeTree(layout,nodes){
   const guns=layout===firearms,magic=page==='enchant',branches=layout===support;
   const shown=k=>nodes.includes(k);
   if(branches){
     // Scrolls are independent. Center each row of up to three learned spells.
     layout={};
     nodes.forEach((k,i)=>{
       const row=Math.floor(i/3),cols=Math.min(3,nodes.length-row*3);
       layout[k]=[(i%3+.5)*6/cols,row]
     })
   }
   if(shown('longbow'))layout={...layout,fiber:[5,2]};
   if(guns&&!shown('shell'))layout={...layout,gun:[1.5,2],carbine:[4.5,2],rifle:[4.5,3]};
   if(nodes.length===1)layout={...layout,[nodes[0]]:[3,0]};
   // A diagram can teach an isolated node several rows ahead of the tree.
   const levels=[...new Set(nodes.map(k=>layout[k][1]))].sort((a,b)=>a-b);
   const rows=levels.length;
   let paths='',cards='';
   for(const k of nodes){
     const [x,level]=layout[k],y=levels.indexOf(level);
     for(const p of skills[k].anyOf||World.parents(k)){
       if(!shown(p)||!studied(p))continue;
       const [u,parentLevel]=layout[p],v=levels.indexOf(parentLevel),mid=(v+1)*100;
       const d=p==='furnace'&&level>=4?'V'+mid+' H4 V'+y*100+' H'+x*100+' V'+(y+.5)*100:
         y===v?'H'+x*100:'V'+mid+' H'+x*100+' V'+(y+.5)*100;
       paths+='<path class="lit" d="M'+u*100+' '+(v+.5)*100+' '+d+'"/>'
     }
     cards+=patternButton(k,'left:'+x/6*100+'%;top:'+(y+.5)/rows*100+'%')
   }
   function symbol(x,y,text){
     return '<i style="left:'+x+'%;top:'+y/rows+'%" aria-hidden="true">'+text+'</i>'
   }
   let markers='';
   if(shown('book')&&shown('magicBook'))markers+=symbol(50,50,'→');
   if(shown('ironArrow'))markers+=symbol(37.5,50,'→')+symbol(62.5,50,'←');
   if(shown('fiber')&&skills.fiber.anyOf.every(studied))markers+=symbol(75,200,'或');
   if(shown('longbow')&&shown('fiber')&&studied('fiber'))markers+=symbol(70.83,(levels.indexOf(2)+.5)*100,'←');
   return `<div class="forge-map${guns||magic?' firearms':''}" style="--rows:${rows}">
     <svg viewBox="0 0 600 ${rows*100}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
     ${markers}${cards}</div>`
 }
 function weaponInfo(k){
   const max=Inventory.spec[k]?.maxDurability;
   if(Inventory.spec[k]?.stage)return Inventory.qualityLabel(k)+' · '+(World.isKnife(k)?'每次投出消耗 1 把':'基础耐久 '+max);
   return max?'耐久 '+max:''
 }
 function upgradePanel(k){
   if(!World.canForge(k)||!studied(k))return '';
   const level=World.forgeLevel(s,k),cost=World.upgradeCost(s,k);
   const before=Inventory.qualityChances(level),after=Inventory.qualityChances(level+1);
   return `<div class="recipe-upgrade">
     <div class="row spread"><strong>配方强化 +${level} / ${World.maxForgeLevel}</strong><small>${s.coins} 金币</small></div>
     <div class="forge-odds">${before.map((p,i)=>`<span style="color:${Inventory.qualities[i].color}">${Inventory.qualities[i].name}<br>${p}%${cost?'<br>→'+after[i]+'%':''}</span>`).join('')}</div>
     ${cost?btn('强化至 +'+(level+1)+'　'+cost+' 金币','upgradeRecipe:'+k,'primary',s.coins<cost):'<strong>已强化至上限</strong>'}
     <small>${cost?'箭头后为强化后概率。':''}只影响此后制作的${db[k]}。</small></div>`
 }
 function forgeDetail(k){
   const node=skills[k],a=World.armory[k],known=studied(k);
   const direct=known&&(node.scroll||World.hidden.includes(k));
   const parents=direct?[]:(node.anyOf||World.parents(k)).filter(revealed);
   const needs=parents.map(id=>skills[id].building!==page?'<span class="met">✓ '+db[skills[id].building]+' · '+db[id]+'</span>':'<button data-go="pattern:'+id+'" class="'+(studied(id)?'met':'')+'">'+(studied(id)?'✓ ':'○ ')+db[id]+'</button>').join(node.anyOf?' 或 ':' ＋ ');
   const stats=weaponInfo(k);
   const info=(a?node.effect+(a.speed?' · 射程 ':World.attacks[k].spinThrow?' · 旋转半径 ':' · 距离 ')+a.reach+' 格':node.effect)+(stats?' · '+stats:'');
   const spell=Combat.magic[k],caster=World.casters.includes(k);
   const note=spell?'消耗 '+spell.cost+' 魔力 · 间隔 '+spell.delay+' 秒':a?.ammo?(a.ammo==='ammo'?'优先使用穿甲弹，其次使用简易弹丸。':'每次消耗 1 发'+db[a.ammo]+'。'):a?.branch==='弓弩'?'每次射击消耗 '+a.pellets+' 支箭，依次使用高爆箭、淬毒铁箭、淬毒石箭、铁箭和石箭。'+(a.pellets>1?'可混用石箭，数量不足时无法齐射。':'无箭时无法射击。'):'';
   const canLearn=!known&&afford(node.cost);
   const learn=known?'':`<div class="forge-action"><small>${price(node.cost)}</small>${btn(k==='furnace'?'点火升级':'学习'+db[k],'learn:'+k,'primary',!canLearn)}</div>`;
   return `<aside class="forge-detail">
     <div class="forge-art">${a||caster||k==='furnace'||k==='sword'?'<canvas id="swing" width="144" height="120"></canvas>':ico(k)}</div>
     <div class="forge-copy"><div class="row spread"><strong>${db[k]}</strong><small>${known?'✓ 已学习':canLearn?'可学习':'材料不足'}</small></div>
     ${packUI.weaponTags(k)}
     <p>${k==='furnace'&&known?'炉火已点燃。在「制作」页制作木炭和铁片。':info}${note?'<br>'+note:''}</p>
     <div class="forge-needs">${parents.length>1?'<small>'+(node.anyOf?'任选一项':'同时需要')+'</small> ':''}${needs||(direct?(spell?'已通过卷轴直接学会':'已通过图纸直接学会'):node.discovery?'采集解锁':'起始工艺')}${node.discovery&&!direct?'<p class="met">✓ 已获得'+db[node.discovery]+'</p>':''}</div>
     ${learn}${upgradePanel(k)}
     ${k==='saber'||k==='collector'||k==='furnace'&&studied('blastFurnace')?'<p class="sub">精钢可在高炉用 2 铁矿和 1 木炭冶炼。</p>':''}
     </div></aside>`
 }
 function forge(){
   routes=boards[page];
   const visible=Object.keys(trees[page].nodes).filter(revealed);
   if(!visible.length)return '<div class="inset no-recipes">'+ico('sulfur')+'<strong>尚未发现火器工艺</strong><p>'+esc(skills.powder.hint(s))+'</p></div>';
   const available=Object.keys(routes).filter(group=>visible.some(k=>routeFor(k)===group));
   if(!available.includes(forgeGroup))forgeGroup=available[0];
   const layout=routes[forgeGroup];
   const ids=Object.keys(layout).filter(k=>visible.includes(k));
   if(!ids.includes(pattern)){pattern=ids[0];previewTime=0}
   const board=forgeTree(layout,ids);
   const tabs=available.map(k=>'<button class="tab '+(k===forgeGroup?'selected':'')+'" data-go="route:'+k+'">'+k+'</button>').join('');
   return `<div class="forge"><div class="forge-board"><div class="tabs">${tabs}<small>已学习 ${ids.filter(studied).length} / ${ids.length}</small></div>
     ${board}<div class="forge-key"><span>✓ 已学习</span><span>＋ 可学习</span><span>· 缺材料</span></div>
     ${page==='factory'&&studied('powder')&&!studied('furnace')?'<p class="sub">在铁匠铺完成冶铁升级后，可继续研究弹药。</p>':''}
     ${page==='enchant'?'<p class="sub">'+(studied('magicBook')?'魔法书自带星辉弹，可研究火球术。其余法术需使用卷轴学习。按 B 装配，按 T 切换。':'回岛后可在背包中使用卷轴提前学会法术，解锁法器后即可装配。')+'</p>':''}
     </div>${forgeDetail(pattern)}</div>`
 }
 function frontView(draw){
   const angle=Iso.turn;
   try{Iso.rotate(-angle);draw()}
   finally{Iso.rotate(angle)}
 }
 function drawPattern(){
   const c=$('swing');if(!c)return;
   const ctx=c.getContext('2d');
   if(pattern==='furnace'){
     // Keep the firebox facing the viewer even when the island camera faces away.
     const model=Buildings.smithyModel(studied(pattern),previewTime)+':preview';
     if(c.dataset.model===model)return;
     c.dataset.model=model;
     ctx.clearRect(0,0,c.width,c.height);
     ctx.imageSmoothingEnabled=false;
     ctx.save();ctx.scale(1.5,1.5);
     frontView(()=>Iso.draw(ctx,model,48,59));
     ctx.restore();
     return
   }
   ctx.clearRect(0,0,c.width,c.height);
   const pose=Combat.preview(previewTime,pattern);
   Skins.draw(ctx,g.mySkin,58,89,{weapon:pattern,dx:.88,dy:.48,pitch:.42,time:previewTime,scale:1.18,
     steady:steady?.matches,reduceFlash:s.reduceFlash,...pose});
   if(pose.flight!=null){
     const travel=pose.flight*World.attacks[pattern].spinThrow.speed;
     Combat.drawArrow(ctx,{kind:pattern,x:travel,z:0,dx:1,dz:0,travel},x=>[58+x*18,69+x*3])
   }
 }
 // Numeric selections are expansion milestones. Building selections use
 // the same IDs as the hammer, so the preview and construction cost agree.
 let islandSelection;
 function openIsland(k){
   if(g.guest||g.run)return;
   const cabin=g.w.objects.find(o=>o.kind==='cabin');
   if(!cabin)return g.notice('请先按 '+keyFor('hammer')+' 在「建筑」中建造木屋');
   islandSelection=Object.hasOwn(trees.cabin.nodes,k)?k:g.expandCost()?s.level+1:s.level;
   open('cabin',cabin)
 }
 function islandTree(){
   const rows=World.islandLevels,facilities=Object.keys(trees.cabin.nodes);
   function progress(id){
     const level=typeof id==='number',node=level?rows[id]:skills[id];
     const known=level?id<=s.level:studied(id),need=level?id-1:node.level;
     const locked=level?need>s.level:!!World.missingSkill(s,id);
     const ready=!known&&!locked&&afford(node.cost);
     const name=level?'岛屿 '+id+' 级':db[id];
     const state=known?(level?'已达成':'已解锁'):locked?level?'需要岛屿 '+need+' 级':World.missingSkill(s,id):ready?(level?'可升级':'可解锁'):'材料不足';
     return {level,node,known,need,locked,ready,name,state}
   }
   const k=islandSelection,{level,node,known,need,locked,ready,name,state}=progress(k);
   function button(id,x,y){
     const {level,known,locked,ready,name,state}=progress(id);
     const mark=known?'✓':locked?ico('lock'):ready?'＋':'·';
     return `<button class="pattern ${level?'milestone ':''}${known?'lit':locked?'locked':'open'}"
       data-go="${level?'level':'pattern'}:${id}" aria-pressed="${k===id}" aria-label="${name} · ${state}"
       style="left:${x/6}%;top:${y/rows.length}%;${World.isMarket(id)?'font-size:clamp(10px,1.05vw,14px)':''}">
       ${level?ico(id===0?'house':'block'):miniature(id)}<span>${level?id+' 级':name}</span><b>${mark}</b></button>`
   }
   let paths='',cards='';
   const line=(d,lit)=>'<path class="'+(lit?'lit':'')+'" d="'+d+'"/>';
   for(const [i,row] of rows.entries()){
     const y=i*100+55,ids=Object.keys(row.nodes);
     if(i)paths+=line('M50 '+(y-100)+'v100',i<=s.level);
     cards+=button(i,50,y);
     let branch='M50 '+y+'h50v-48H'+(600-250/ids.length);
     for(const [j,id] of ids.entries()){
       const x=100+(j+.5)*500/ids.length;
       if(skills[id].requires==='market'){
         const origin=100+(ids.indexOf('market')+.5)*500/ids.length;
         paths+=line('M'+origin+' '+y+'v37H'+x+'V'+y,studied('market'))
       }
       else branch+='M'+x+' '+(y-48)+'v48';
       cards+=button(id,x,y)
     }
     paths+=line(branch,i<=s.level)
   }
   const info=level?(k?'扩展岛屿海岸，可研究':'初始岛屿可研究')+'「'+Object.keys(node.nodes).map(id=>db[id]).join('、')+'」。':node.effect;
   const action=level?btn('扩建至 '+k+' 级','expand:'+k,'primary',!ready):btn('解锁'+name,'learn:'+k,'primary',!ready);
   const details=known?(level?'':btn('前往建造　'+keyFor('hammer'),'construct:'+k,'primary')):
     '<small>'+(level?'扩建':'解锁')+'消耗</small><p>'+price(node.cost)+'</p>'+action+
     (locked?node.requires==='market'&&s.level>=need?btn('查看前置 · 贸易站','pattern:market'):btn('查看下一次扩建','level:'+(s.level+1)):'');
   return `<div class="forge island-tree"><div class="forge-board">
     <div class="tabs"><strong>岛屿等级　${s.level} / ${rows.length-1}</strong><small>已解锁 ${facilities.filter(studied).length} / ${facilities.length}</small></div>
     <div class="forge-map" style="--rows:${rows.length}"><svg viewBox="0 0 600 ${rows.length*100}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>${cards}</div>
     <div class="forge-key"><span>✓ 已解锁</span><span>＋ 可解锁</span><span>· 缺材料</span><span>${ico('lock')} 前置未满足</span></div>
     </div><aside class="forge-detail">
       <div class="forge-art">${level?ico('map'):miniature(k)}</div>
       <div class="forge-copy"><div class="row spread"><strong>${name}</strong><small>${state}</small></div>
       <p>${info}${k==='market'?herbalistName()+herbalistEffect:''}</p>
       ${level?'':'<div class="forge-needs"><button data-go="level:'+need+'" class="'+(s.level>=need?'met':'')+'">岛屿 '+need+' 级</button><p class="sub">每次建造　'+World.names(recipes[k])+'</p></div>'}
       ${node.hint&&!known?'<p class="sub">'+node.hint+'</p>':''}
       ${details?'<div class="forge-action">'+details+'</div>':''}
       </div></aside></div>`
 }
 function emptyStation(kind,message){
   return '<div class="no-recipes">'+miniature(kind)+'<strong>'+message+'</strong></div>'
 }
 function research(){
   if(page==='cabin')return islandTree();
   if(boards[page])return forge();
   const [root,...branches]=Object.keys(trees[page].nodes).filter(revealed);
   if(!root)return emptyStation(page,'暂无可研究的科技');
   function node(k){
     const {name,icon,effect,cost}=skills[k],lit=studied(k);
     return card(icon,name+' <b>'+(lit?'已点亮':'点亮')+'</b>',effect+(lit?'':'<br>'+price(cost)),'learn:'+k,lit,lit||!g.has(page)||!afford(cost))
   }
   const branchView=branches.length?grid(branches.map(node).join('')):'';
   const help={
     gym:'练成强身后可学习两个分支。拆除建筑后保留已学效果。',
     alchemy:'普通贸易站会随萝卜种子一起出售蛇舌草种子。学会炼药 1 级和魔法书后，自动解锁魔力药水。'
   };
   return (help[page]?'<p>'+help[page]+'</p>':'')+'<div class="skill-tree">'+node(root)+branchView+'</div>'
 }
 let workstation,selectedPlan='',batches=1,craftTimer=null,craftReceipt='';
 function canPreview(k){
   return page==='craft'&&g.w.objects.includes(workstation)&&!World.recipeLock(s,k)&&World.recipeStation(k)===workstation.kind
 }
 function maxCraft(k){
   return Math.min(World.maxBatches,...Object.entries(World.plans[k]).map(([id,n])=>Math.floor(World.available(s,id,materials())/n)))
 }
 function craftQueue(orders,now,bonus){
   if(!orders.length)return '';
   const ready=orders.filter(o=>o.end<=now).length;
   return `<div class="orders"><div class="order-summary"><b>制作队列　${orders.length} / ${World.queueSize}</b>
     ${ready?btn('全部收取 · '+ready,'collectAll','chosen'):'<small>离开后继续制作</small>'}</div>
     <div class="order-list">${orders.map((o,i)=>{
       const done=i<ready,working=i===ready,total=World.orderTime(o,bonus);
       const progress=working?`<i style="--time:${total}ms;--delay:${o.end-now-total}ms"></i>`:'';
       return `<div class="order">${ico(o.k)}<div><b>${db[o.k]} ×${o.n*(World.count[o.k]||1)}</b>
         <small>${done?'待收取':working?'制作中':'排队中'}${done?'':' <span data-deadline="'+o.end+'">'+Math.ceil((o.end-now)/1000)+' 秒</span>'}</small>${progress}</div>
         ${btn(done?'收取':'取消',(done?'collect:':'cancelCraft:')+s.orders.indexOf(o),done?'chosen':'muted')}</div>`
     }).join('')}</div></div>`
 }
 function resolveOrders(index,cancel){
   if(page!=='craft'||!g.w.objects.includes(workstation))return;
   const orders=World.ordersAt(s,workstation.kind);
   if(index!==undefined&&!orders.includes(s.orders[index]))return;
   craftReceipt='';
   if(index===undefined){
     const collected=orders.filter(order=>order.end<=Date.now()&&g.resolveOrder(order));
     if(collected.length>1)craftReceipt='已收取 '+collected.length+' 笔成品'
   }else g.resolveOrder(s.orders[index],cancel);
   render()
 }
 function recipeNote(k){
   const stats=weaponInfo(k);
   if(k==='collector')return '远征中按 F 采集，每次消耗 1 点耐久 · '+stats;
   if(World.armory[k])return skills[k].effect+' · '+stats;
   if(k==='manaPotion')return '恢复 '+World.mana.potion+' 点魔力';
   if(World.potions.includes(k)||k==='poisonStoneArrow'||k==='poisonIronArrow')return skills[k].effect;
   const use={
     charcoal:'高炉冶炼精钢的燃料',iron:'用于锻造武器和制作弹药',steel:'用于锻造精钢长刀等武器',
     stoneArrow:'弓弩用箭 · 伤害 +4',ironArrow:'优先于石箭使用 · 伤害 +10',fiber:'用于制作弓弦',
     powder:'用于制作弹丸和霰弹',ammo:'左轮、卡宾枪和步枪通用',shell:'霰弹枪专用 · 每发 5 颗弹丸',
     book:'用于制作魔法书',castingUnit:'用于研究简易法杖',sword:AttackAnimations.describe(World.attacks.sword)
   };
   return [World.casters.includes(k)?'可在背包装配法术':use[k],stats].filter(Boolean).join(' · ')
 }
 function production(){
   const station=workstation.kind;
   const plans=Object.keys(World.plans).filter(k=>World.recipeStation(k)===station);
   if(!plans.length)return emptyStation(station,'暂无可制作的物品');
   const ids=plans.filter(k=>!World.recipeLock(s,k));
   if(!ids.length){
     return '<div class="no-recipes">'+miniature(station)+'<strong>还没有学会配方</strong>'+
       (station==='blastFurnace'?'<p>请在木屋科技树中解锁高炉。</p>':row(btn('去科技树学习','research:'+station,'primary')))+'</div>'
   }
   if(!ids.includes(selectedPlan))selectedPlan=ids.find(k=>afford(World.plans[k]))||ids[0];
   const orders=World.ordersAt(s,station),now=Date.now(),active=orders.find(o=>o.end>now);
   const duration=World.craftTime(s,selectedPlan),bonus=World.craftBonus(s);
   const busy=active?.k===selectedPlan,full=orders.length>=World.queueSize;
   if(active)craftTimer=setTimeout(()=>{Sound.play('craft');render()},Math.min(2147483647,active.end-now));
   const label=k=>db[k]+(World.count[k]?' ×'+World.count[k]:'');
   const recipe=k=>`<button class="plan${afford(World.plans[k])?'':' short'}" data-go="craft:${k}"
     aria-pressed="${k===selectedPlan}">${ico(k)}<span>${itemText(k,label(k))}</span></button>`;
   const groups=new Map();
   for(const k of ids){
     const group=station==='smithy'?skills[k]?.branch||'材料与箭矢':station==='factory'?skills[k]?.branch||'火药与弹药':'';
     if(!groups.has(group))groups.set(group,[]);
     groups.get(group).push(k)
   }
   const recipes=[...groups].map(([group,items])=>
     '<section><h2>'+(group||'已学配方')+'</h2>'+items.map(recipe).join('')+'</section>'
   ).join('');
   const k=selectedPlan,limit=maxCraft(k);
   batches=Math.min(batches,Math.max(1,limit));
   const cost=World.batchCost(k,batches),ready=afford(cost),note=recipeNote(k);
   const missingParts=Object.keys(cost).filter(id=>World.partSources[id]&&World.available(s,id,materials())<cost[id]);
   const output=(World.count[k]||1)*batches;
   const needs=list(cost,id=>{
     const n=World.available(s,id,materials());
     return `<li class="${n<cost[id]?'missing':''}" title="随身 ${s.bag[id]||0} · 仓库 ${materials()[id]||0}">
       ${ico(id)}<span>${db[id]}<b>${n} / ${cost[id]}</b></span></li>`
   });
   const tool=station==='alchemy'?'elixir':station==='enchant'?'magicBook':'hammer';
   return `<div class="workbench">
     <div class="plan-list">${ids.length<=4?miniature(station==='smithy'?Buildings.smithyModel(World.knows(s,'furnace')):station):''}${recipes}</div>
     <section class="craft-detail" aria-busy="${busy}" style="--duration:${Math.max(900,Math.min(2100,duration))}ms">
       <div class="craft-stage" aria-hidden="true">
         ${ico(k)}<div class="craft-pier"><i></i></div>
         ${busy&&!s.reduceFlash?'<span class="making-tool '+tool+'">'+ico(tool)+'</span>':''}
       </div>
       <h2>${itemText(k,label(k))}</h2>
       ${packUI.weaponTags(k)}
       <p>随身 ${s.bag[k]||0}${note?' · '+note.split(' · ').map(part=>'<span>'+part+'</span>').join(' · '):''}</p>
       <h3>所需材料</h3>
       <ul>${needs}</ul>
       ${missingParts.length?'<small class="part-source">'+missingParts.map(id=>db[id]+'　'+World.partSources[id]).join('<br>')+'</small>':''}
       <div class="craft-controls">
         <div class="batch-picker">${btn('−','batches:less','',batches===1)}<b>${batches} 批</b>${btn('＋','batches:more','',batches>=limit)}${btn('最大','batches:max','muted',batches>=limit)}</div>
         ${btn(full?'队列已满':ready?'制作 ×'+output:'材料不足','make:'+k,'primary',full||!ready)}
       </div>
       <small role="status">${craftReceipt?'<strong>✓ '+esc(craftReceipt)+'</strong>':(batches*duration/1000).toFixed(2)+' 秒'+(bonus?' · 制作速度 +'+bonus+'%':'')+' · 优先消耗随身材料，仓库补足'}</small>
     </section>
   </div>${craftQueue(orders,now,bonus)}`
 }
 let marketTab='shelf',marketItem='',marketDay=0,marketFilter='',marketRank;
 const marketTabs={shelf:'今日货架',sell:'出售随身物品',quotes:'全部报价'};
 const trend=change=>`<em class="trend ${change>0?'up':change<0?'down':''}">${change>0?'▲ +':change<0?'▼ ':'— '}${change}%</em>`;
 const forSale=(k,q)=>g.saleItems(k,q).reduce((sum,i)=>sum+i.n,0);
 function market(){
   marketDay=s.day;
   const {station,clerk}=g.counter,arms=station.kind==='armsMarket',field=station.kind==='supplyMarket';
   if(!clerk||World.trader(s,station)!==clerk)return '<p>贸易站无人管理。</p>'+btn('安排工作','house','primary');
   const buying=marketTab==='shelf',all=marketTab==='quotes';
   const lots=World.marketOffers(s,station);
   const specials=World.activeEffects(s,clerk,station).filter(e=>e.type==='stock');
   const stockNote=specials.map(e=>{
     const lot=lots.find(i=>i.k===e.item);
     const state=!lot?'今日未到货':lot.left?'已上架':'已售罄';
     return `<span class="stock-effect">${e.name} · 每日 ${e.chance*100}%</span>${db[e.item]}${state}`
   }).join('<br>');
   const goods=buying?lots:Object.keys(World.sell).filter(k=>all||s.bag[k]||k===marketItem).map(k=>({k,...World.quote(s,k)}));
   const choices=goods.filter(({k})=>!all||db[k].includes(marketFilter));
   const selected=choices.find(item=>item.k===marketItem)||choices[0];
   marketItem=selected?.k||'';
   g.counter.item=marketItem;
   const options=field?'<strong>远行物资商人</strong>':arms?'<strong>第 '+World.currentStage+' 阶段　今日军备</strong>':Object.entries(marketTabs).map(([id,label])=>
     `<button class="tab" aria-pressed="${id===marketTab}" data-go="trade:${id}">${label}</button>`).join('');
   const items=choices.map(({k,n,unit,change,price,left,quality})=>{
     const quantity=buying?' ×'+n:all?'':' ×'+(s.bag[k]||0);
     const stock=buying?(left?arms?Inventory.quality(k,{quality}).name+' · 剩 '+left:'剩 '+left+' 组':'已售罄'):trend(change);
     return `<button class="plan lot${left===0?' short':''}" aria-pressed="${k===marketItem}" data-go="offer:${k}">
       ${ico(k)}<span>${itemText(k,db[k]+quantity,arms?{quality}:undefined)}<small><b>${buying?price:unit} 金</b>　${stock}</small></span></button>`
   }).join('');
   const detail=()=>{
     if(!selected)return '<p>'+(all?'没有匹配的物品。':'背包里没有物品，仓库存货请先取出。')+'</p>';
     const {k,n,unit,change,price,left,limit,pressure,recent,sold}=selected;
     const worn=(s.bag[k]||0)-forSale(k);
     const ranks=Inventory.spec[k].stage?[...new Set(g.saleItems(k).map(i=>Inventory.rank(k,i)))].sort():[];
     if(!ranks.includes(marketRank))marketRank=ranks[0];
     const count=forSale(k,marketRank),copy=arms?selected:marketRank==null||buying?null:{quality:marketRank};
     g.counter.color=Inventory.quality(k,copy)?.color;
     const weapon=arms&&Inventory.spec[k].stage,life=weapon&&Inventory.maxLife(copy);
     const base=k==='sword'?World.swordDamage:World.armory[k]?.damage;
     const bonus=Inventory.damageBonus(copy),pellets=World.armory[k]?.pellets;
     const damage=base?World.scaledDamage(base,bonus)+(pellets>1?' × '+pellets:''):'';
     const info=weapon?Inventory.qualityLabel(k,copy)+'<br>基础伤害 '+damage+(bonus||!base?' (+'+bonus+'%)':'')+' · '+(life?'耐久 '+life:'一次性投掷'):'';
     const needs=World.casters.includes(k)?['magicBook',...(k==='staff'?['staff']:[])].filter(id=>!World.knows(s,id)):[];
     const ammo=World.armory[k]?.ammo;
     const use=needs.length?'施法前需研究'+needs.map(id=>db[id]).join('、'):ammo?(ammo==='ammo'?'使用穿甲弹或简易弹丸':'使用'+db[ammo]):World.armory[k]?.branch==='弓弩'?'使用高爆箭、铁箭或石箭':'';
     const picker=!buying&&ranks.length?'<div class="row">'+ranks.map(q=>
       btn(itemText(k,Inventory.qualities[q].name+' ×'+forSale(k,q),{quality:q}),'saleRank:'+k+':'+q,marketRank===q?'primary':'')).join('')+'</div>':'';
     const target=k+(copy&&!buying?':'+marketRank:'');
     const sale=count?btn('卖 1 件','sell:'+target,'primary',!g.has('market'))+
       (count>1?btn((copy?'卖出同品质':'全卖')+' +'+World.cents(unit)*count/100,'sellAll:'+target,'',!g.has('market')):''):'';
     return `<section class="trade-detail craft-detail">
       <div class="counter-icon">${ico(k)}</div>
       <h2>${itemText(k,db[k],copy)}${buying?' ×'+n:''}</h2>${picker}
       ${info?'<strong class="weapon-grade" style="color:'+g.counter.color+'">'+info+'</strong>':''}
       ${arms||field||World.diagrams.includes(k)?'<p class="stock-description">'+esc(Inventory.spec[k].description)+'</p>':''}
       ${arms&&use?'<strong class="equipment-need">'+use+'</strong>':''}
       <p>${buying?'今日余量 '+left+' / '+limit+' 组　随身 '+(s.bag[k]||0):'可出售 '+count+' 件'+(worn?'　已装备 '+worn+' 件':'')+'　今日已售 '+sold+' 件'}</p>
       <div class="trade-price">${buying?'每组售价':'单件收购价'} <b>${buying?price:unit} 金币</b> ${trend(change)}</div>
       <p>基准价 ${buying?(selected.base??World.shop[k].price):World.sell[k]} 金币${pressure?'　近三天售出 '+recent+' 件，压价 '+pressure+'%':''}</p>
       <div class="row">${buying?btn(!left?'已售罄':s.coins<price?'金币不足':'购买 1 组','buy:'+k,'primary',!left||s.coins<price):
         sale||'<small>'+(worn?'请先卸下装备或切换手持物品':'随身没有该物品')+'</small>'}</div>
       <small>${buying?(Inventory.spec[k].packType&&s.pack.type==='none'?'购入后直接穿戴':'每日零点换货，售罄后需等下次上架'):'今日收购价固定，售出越多，接下来三天价格越低'}</small>
     </section>`
   };
   return `<div class="trade-head"><div class="tabs">${options}</div><b>${chip('coin','',s.coins,' 金币')}</b></div>
     <div class="market"><section class="trade-stock">
       ${all?'<input id="findQuote" type="search" aria-label="查找报价" placeholder="输入物品名" value="'+esc(marketFilter)+'">':''}
       <div class="lots">${items}</div>
       ${buying?'<small>'+(stockNote||(arms||field?'每日零点换货 · 每种限购 '+World.stockMultiplier+' 组 · '+World.planChance*100+'% 概率上架图纸':herbalistName()+herbalistEffect))+'</small>':''}
     </section><div class="counter-pins">
       <button class="clerk-name" data-go="manageClerk" title="安排工作">值守　${esc(g.residentName(clerk.id))}</button>
       ${selected?'<span class="price-tag">'+(buying&&!selected.left?'售罄':(buying?selected.price:selected.unit)+' 金')+'</span>':''}
     </div><div class="offer-pane">${detail()}</div></div>`
 }
 ui.addEventListener('input',e=>{
   if(e.target.id!=='findQuote'||page!=='market'||e.isComposing)return;
   marketFilter=e.target.value;
   const caret=e.target.selectionStart;
   render();$('findQuote').focus({preventScroll:true});$('findQuote').setSelectionRange(caret,caret);
   ui.querySelector('.lots').scrollTop=0
 });
 const shakeLevels=[0,30,60,100];
 function combatSettings(){
   const option=(label,go,on)=>`<button class="btn ${on?'chosen':''}" data-go="${go}" aria-pressed="${on}">${label}</button>`;
   const toggle=(label,key,on)=>`<div><strong>${label}</strong><button class="btn ${on?'chosen':''}" data-go="${key}" aria-label="${label} · ${on?'开':'关'}" aria-pressed="${on}">${on?'开启':'关闭'}</button></div>`;
   return `<div class="preferences">
     ${toggle('音乐与音效','audio',!!s.audio)}
     ${toggle('动态光影','dynamicLighting',s.dynamicLighting!==false)}
     <div><strong>镜头距离</strong>${row(btn('−　缩小','out')+btn('＋　放大','in'))}</div>
     <div role="group" aria-label="命中镜头震动强度"><strong>命中镜头震动</strong>
       <div>${shakeLevels.map(n=>option(n+'%','shake:'+n,(s.shake??100)===n)).join('')}</div>
     </div>
     ${toggle('减少闪光','reduceFlash',!!s.reduceFlash)}
   </div>`
 }
 function voyage(){
   const m=Maps[destination],a=World.armory[s.weapon],i=Inventory.equipped(g.pack(),s.weapon,s.weaponId);
   const key=g.needsHerbalist()&&m.objects.find(o=>o.keyNpc==='herbalist');
   const life=Inventory.maxLife(i);
   const amount=life?' · 耐久 '+Inventory.durability(i)+'/'+life:World.isKnife(s.weapon)?' ×'+s.bag[s.weapon]:'';
   const ammo=a?.ammo?(a.ammo==='ammo'&&s.bag.armorRound?'穿甲弹 ×'+s.bag.armorRound+'　':'')+db[a.ammo]+' ×'+(s.bag[a.ammo]||0):'';
   const arrowCount=World.arrowOrder.reduce((n,k)=>n+(s.bag[k]||0),0);
   const arrows=a?.branch==='弓弩'?World.arrowOrder.filter(k=>s.bag[k]||k==='ironArrow'||k==='stoneArrow').map(k=>db[k]+' ×'+(s.bag[k]||0)).join('　')+
     (arrowCount<a.pellets?'　<strong>需要 '+a.pellets+' 支箭，无法射击</strong>':''):'';
   const routes=Maps.map((map,n)=>`<button class="tab" data-go="destination:${n}" aria-pressed="${n===destination}">${esc(map.name)}${s.cleared.includes(map.id)?' ✓':''}</button>`).join('');
   return `<div class="chart-room">
     <section class="chart"><div class="tabs" role="group" aria-label="目的地">${routes}</div>
       <canvas data-preview="${destination}" width="480" height="400" aria-label="${esc(m.name)}地形"></canvas>
       <small>${m.w} × ${m.h} 格　·　北朝上</small>
     </section>
     <section class="briefing">
       <h2>${esc(m.name)}</h2><p>${esc(m.subtitle)}</p><p>${esc(m.hint)}</p>
        ${key?'<p><strong>关键 NPC · '+herbalistName()+'</strong>　曙光港西侧（'+key.x+'，'+key.z+'），必定出现。'+herbalistEffect+'</p>':''}
       <div class="sail-loadout">
         <button data-go="bag">${ico(s.weapon)}${itemText(s.weapon,db[s.weapon],i)}${amount} ${ico('med')}药膏 ×${s.bag.med||0}<small>调整装备 ›</small></button>
         ${ammo||arrows?'<div>'+ (ammo||arrows)+'</div>':''}
          <div>${btn(ico('people')+'通常 NPC · '+(s.queue.length?esc(g.residentName(s.queue[0])):'无人')+' ›','friends')}${btn('联机好友 ›','net')}</div>
       </div>
       ${btn(ico('ship')+(g.peer?'双人出航':'独自出航'),'go:'+destination,'primary depart',g.peer&&!g.coop)}
       <small>撤离需在绿圈按 F 坚守 2.5 秒。失败或放弃将失去全部携带物品，包括随身栏、背包和护具。${g.peer?'双人需一同到达，双方都能获得本局搜获。':''}</small>
     </section></div>`
 }
 function atlas(r){
   const mark=Quests.target(g);
   const controls=r?row(btn('全图','chart:all',localMap?'':'chosen')+btn('周边','chart:local',localMap?'chosen':'')+'<span id="coords"></span>'):'';
   return `<div class="chart-room"><section class="chart">${controls}<canvas id="atlas" width="520" height="396"></canvas></section>
     <section class="briefing"><h2>${r?esc(g.w.map.name):'潮生岛'}</h2>
     <ul class="legend">${mark?'<li>红旗　'+esc(mark.label)+'（'+Math.round(mark.x)+'，'+Math.round(mark.z)+'）</li>':''}<li>白箭头　我的位置</li>${g.peer?'<li>蓝点　队友</li>':''}
     ${r?'<li>金色菱形　可搜刮物资</li><li>红点　敌人</li><li>'+(r.below?'青色标记　升降机':'绿箭头　撤离点')+'</li>'+(!r.below&&r.found?'<li>青色标记　'+(g.w.map.id==='tideport'?'隔离中心':'检修井')+'</li>':''):''}</ul>
     ${r?'<p>'+(g.w.map.report?'<strong>'+esc(g.w.map.report)+'</strong><br>搜查警戒物资会惊动附近机械。<br>':'')+esc(g.w.map.hint)+'</p>':!g.guest?row(btn('选择航线','sail','primary')+btn('岛屿管理','house')):''}
     </section></div>`
 }
 function content(){
   if(page==='quests')return journal.content();
   if(page==='phone')return telephone.screen();
   if(page==='calling')return telephone.conversation();
   const scene=story?.content(page);
   if(scene!==undefined)return scene;
   if(Object.hasOwn(trees,page))return research();
   const r=g.run,locked=g.guest||!!r;
   switch(page){
     case 'market':return market();
     case 'search':return packUI.search();
     case 'bag':return packUI.view();
     case 'house':return manageIsland();
     case 'craft':return production();
     case 'skins':case 'friends':case 'newLook':return roster.content(page);
     case 'sail':return voyage();
     case 'map':return atlas(r);
     case 'journal':return (s.log.length?'<h2>最近航行</h2>'+s.log.slice(0,4).map(a=>'<p>'+esc(a.map)+' · '+esc(a.reason)+(!a.success?' · 遗失 '+Object.values(a.loot).reduce((n,x)=>n+x,0)+' 件':'')+(a.friend?' · '+esc(a.friend)+' 成为岛民':'')+'</p>').join(''):'')+
       '<h2>行动记录</h2>'+(recent.map(t=>'<p>'+esc(t)+'</p>').join('')||'<p>还没有行动记录。收获、建造或出航后可以在这里回看。</p>');
     case 'help':return (r?'<p><strong>'+esc(g.w.map.name)+'</strong>　'+(g.w.map.report?'<strong>'+esc(g.w.map.report)+'</strong><br>搜查警戒物资会惊动附近机械。<br>':'')+esc(g.w.map.hint)+'</p>':'')+
       `<h2>常用操作</h2>
       <div class="guide-keys"><span><kbd>WASD</kbd> 移动</span><span><kbd>Shift</kbd> 翻滚</span><span><kbd>空格</kbd> 跳跃</span><span><kbd>F</kbd> 互动</span></div>
       <div class="guide"><details name="guide"><summary>${ico('map')}移动、视角与导航</summary>
       <p><strong>视角</strong>　移动鼠标让角色转向，WASD 可横移、后退。按住 Q 向左、E 向右缓慢旋转，松开即停。附近有多个 F 交互目标时，滚轮切换目标，按住 Ctrl 滚轮缩放。其他时候直接滚轮缩放。联机时各自控制视角。</p>
       <p><strong>任务和教学</strong>　按 L 打开任务册，追踪目标或领取奖励。地图上的红旗指向当前目标。跟着金框和挚友的提示操作，点 × 跳过当前提示，也可随时关闭「教学提示」。按 P 使用海岛电话，接听和回拨都不影响任务进度。</p>
       <p><strong>导航</strong>　远征时按 Tab 查看北朝上的全图或周边。沿路灯可走过山口，科考站可直接从南门走入，靠近仪器和物资按 F。被山峰挡住时，按 Q 或 E 转动镜头。</p>
       <p><strong>科考站</strong>　红顶测气象，碟形天线接收短波，蓝色拱顶存放冰芯，十字屋顶提供医疗物资，风机下能找到零件。温度、风速和气压分别以 °C、m/s 和 hPa 计。打开行动记录可回看观测值、物资和电台线索。</p>
       <p><strong>移动</strong>　按任一 Shift 沿移动方向翻滚，原地时向面朝的方向翻滚。每次消耗 32 体力，翻滚期间短暂无敌。按空格跳上家园的一格台阶。</p>
       </details><details name="guide"><summary>${ico('bag')}背包与快捷栏</summary>
       <p><strong>背包</strong>　B 或头像打开个人页。点物品查看详情，再点空格放下。点「移动」可收起浮窗，也可以直接拖动。R 旋转，拆分后选空格，拖到同类物品上可合并。负重上限 30 kg，换包时物品自动转入新包，放不下或超重时无法更换。旧空包优先收入新包，空间或剩余负重不足时留在脚边。空包占 4～8 格，可放进背包、仓库或其他容器。装有物品时须先清空才能收纳。卸下后保留六格随身栏，背包和包内物资留在脚边。靠近按 F 存取、捡起或换上。头盔和盔甲卸下时若放不下，也会掉在脚边。</p>
       <p><strong>装备</strong>　点击模型可转身。左侧可穿戴头盔、盔甲和背包，饰品位暂未开放。回岛后点击「外观」换装。</p>
       <p><strong>出征物品</strong>　按 B，将任意道具或武器拖入出征格，也可先选物品再点格子。右键或连点同格清除。点「清空」或按空格对应的快捷键可切换空手，靠近敌人用左键或 J 出拳。岛上点「全部出征格」可提前配置。</p>
       <p>出征格初始为空，1、2、3、4 在家园和远征时共用。快捷栏用一个拳头代表空位，按任一空位对应的键都能切换空手。每种物品只能绑定一格，重新绑定会清空原格。${keyFor('hammer')} 建造，V 管理岛屿，C 换装，N 联机，Tab 查看区域。</p>
       <p><strong>快速转移</strong>　容器和仓库两侧都有「一键转移」和「一键堆叠」。在「取到背包」或「存入容器」下选择操作。转移会先合并同类物品，再用空格。堆叠只补对面已有的物品堆。批量存入包括随身栏，保留手持武器和穿戴装备。空间或负重不足时，剩余物品留在原处。</p>
       <p><strong>单组操作</strong>　按住 Shift 左键点击物品可快速存取，装备页在背包与随身栏之间转移。容器两侧的物品都能点「丢下」，按选定数量放在脚边。</p>
       <p><strong>木屋</strong>　靠近木屋按 F，或按 V。在「管理」中给已入住居民分配种地、制作或贸易岗位。${farmHelp}每安排 1 人制作，所有设施的制作速度提高 ${World.craftBonusPerWorker}%。切换到「科技树」，点左侧等级扩建岛屿，点右侧设施查看解锁消耗。除木屋外，每种建造项目都要先在这里解锁。</p>
       <p><strong>连续建造</strong>　按 ${keyFor('hammer')} 选中建造锤，在快捷栏上方选分类和物品。点击带锁的项目可查看木屋科技树。数字是随身和仓库材料合计可建的数量。每点一次空地建一件，点「返回」换分类，右键、Esc 或点「×」收锤。搬迁已有设施按 ${keyFor('carry')}，拆除自建设施按 ${keyFor('pick')} 后点击，可取回全部材料。</p>
       <p>在围墙上留一格装门，靠近按 F 开关。开门后圈内仍算室内。清理菜田南边的苹果树与石块可腾出枪械厂的空地。</p>
       <p><strong>仓库</strong>　在木屋科技树中解锁后，按 ${keyFor('hammer')} 建造，每座 120 格。同高度共边的仓库相连，靠近任一座按 F 打开整组。可直接换上仓库中的空包。按 ${keyFor('carry')} 搬迁时物品随仓库移动，清空后可拆除。建造、种植和制作会从已建仓库补足材料。</p>
       <p><strong>道具</strong>　白色普通、绿色优良、蓝色稀有、紫色史诗、金色传说。在背包中选中物品查看模型，选择数量后可丢下。靠近一组地面物品按 F 直接拾取，多组时打开「附近物资」，取走最后一组后自动关闭。地上的背包和残骸可单独打开。</p>
       <p><strong>工艺品</strong>　把描金瓷瓶、翡翠鲸雕或鎏金怀表放进出征格，按对应快捷键或点快捷栏选中。在自己的岛上，左键点空地摆放，按 ${keyFor('carry')} 搬运，靠近按 F 收回。也可在背包中点「放置」。远征时只能丢下，左键仍可攻击。选中后右键丢下 1 件。家园中可连续放置同类物品，直到用完、按 Esc 或切换工具。触屏点空地摆放，点快捷栏上方的「丢下 ×1」或「取消」操作。</p>
       </details><details name="guide"><summary>${ico('search')}搜刮、贸易与科技</summary>
       <p><strong>搜刮</strong>　按 F 打开容器，物品依次显现，已显现的可以立即拿走。点选容器里的物品，可直接穿戴护具、换包、使用药品或取出并手持武器。容器、随身栏和背包可双向拖动，放到同类物品上可堆叠，也可以先选数量再点目标格。未取走的物品留在原处。</p>
       <p><strong>科技与制作</strong>　按 ${keyFor('hammer')} 选择建造，靠近铁匠铺、枪械厂、炼药桌或附魔台按 F。「科技树」显示已学和下一步可研究的节点。选中配方，用「−」「＋」或「最大」设定批数，按「制作」扣料排队。同类设施共用队列，离开后继续制作。未完成可取消退料，完成后点「收取」或「全部收取」，背包装不下的成品会保留。</p>
       <p><strong>贸易站</strong>　每座站各需一名居民值守。靠近空岗按 F 安排工作，营业时按 F 选择「交易」查看柜台，点击姓名牌可以换岗。普通贸易站每天零点轮换 4～6 种限量商品。背包详情和「全部报价」显示单件收购价，涨跌幅以基准价为参照。当天价格固定，卖出的数量会影响接下来三天的行情。手持和穿戴中的装备需先卸下。</p>
       </details><details name="guide"><summary>${ico('sword')}武器、法术与远征</summary>
       <p><strong>远征失败</strong>　死亡或放弃将失去全部携带物品、背包本体与穿戴装备。仓库、金币和已学科技保留。双人倒地可按 F 救援，全队倒下才结算。</p>
       <p><strong>断线重连</strong>　行动暂停 3 分钟，使用原浏览器打开相同地址可继续。超时按放弃处理。访客放弃后岛主可继续，岛主放弃则双方失败。</p>
       <p><strong>武器贸易站</strong>　岛屿升至 1 级后，在木屋科技树依次解锁贸易站和武器贸易站。每座武器站每天零点独立抽取当前阶段的 4 种武器、1 件护具和 1 个背包，每种限购 ${World.stockMultiplier} 组。购买时保留展示品质，配方仍需另行学习。同款传说武器的买价为普通的 20 倍，出售时各品质同价。</p>
       <p><strong>远行物资站</strong>　解锁贸易站后可研究。安排居民值守，每日供应药品、特殊弹药、维修箱、信号弹、应急撤离信标和物资回收气球。远征时在背包使用。室外选中战利品可用气球送回最多 3 件，阵亡后仍能取回。</p>
       <p><strong>武器阶段与品质</strong>　阶段决定怪物掉落的武器范围。制作和搜获的每件武器独立抽取品质，飞刀每批共用一个品质。学习配方后可在对应科技树花金币强化 20 次。制作与购买最高为金色。配方传说概率从 0% 提升至 30%。各档依次为掉落与进货概率、基础伤害加成、耐久上限加成。${Inventory.qualities.slice(0,Inventory.gold+1).map(q=>'<br><span style="color:'+q.color+'">'+q.name+'</span>　'+q.chance+'%　+'+q.damage+'%　+'+q.life+'%').join('')}</p>
       <p><strong>家园练习</strong>　在背包选武器，点「手持」。用左键瞄准或按 J 试招，触屏可点攻击键。练习保留体力和魔力消耗，不扣弹药、飞刀和耐久，不伤害岛民或建筑。按 F 或右键与附近目标互动。</p>
       <p><strong>远征武器耐久</strong>　同种武器可以重复制作，每把单独计算耐久。在背包中点选想用的那一把，再选「手持」。近战每次挥击命中、远程每次发射或成功施法消耗 1 点耐久。耐久耗尽时武器损毁，优先换上同类备用武器，其次是短剑或空手。飞刀每次投出消耗 1 把。</p>
       <p><strong>远征装备</strong>　铁匠铺可从冶铁升级或石箭起步。弓弩每射出一支箭就消耗一支，依次使用高爆箭、淬毒铁箭、淬毒石箭、铁箭和石箭。齐射可混用铁箭和石箭，箭数不足时无法射击。怪物有极低概率掉落第一阶段武器，包括隐藏武器。拿到武器本体不会解锁配方。霜眼和典狱长有小概率掉落武器或弹药图纸。三类贸易站每天各有 ${World.planChance*100}% 概率额外上架一张图纸。可在背包、仓库或远征容器中使用 1 张图纸，立即显示并解锁对应节点。法术卷轴需回岛使用。按自己设置的快捷键切换武器或饮用药水。枪械连射会偏移，停火可恢复。学会魔法书后自带星辉弹，还能在附魔台研究火球术。其余法术只能用卷轴学习。学会法术后，在背包选中魔法书或简易法杖即可装配。按 T 切换法术，左键或 J 施法。</p>
       <p><strong>火器</strong>　从雪松哨站护送${herbalistName()}回岛。${herbalistEffect}岛屿 1 级后，在木屋科技树用《${db.blueprint}》解锁枪械厂，建好后靠近按 F 研究和制作火药、弹药与枪械。收获硝磺后可学习火药。学会火药并在铁匠铺完成冶铁升级后可研究简易弹丸，再学习左轮或卡宾枪。</p>
       <p><strong>出击</strong>　M 选图。左键瞄准攻击，J 自动锁敌。短剑每次向前挥砍。近战武器可连按或按住打出整套动作。精钢长刀依次使出横劈、竖劈、回旋劈。H 用药，靠近绿圈按 F 撤离，队友倒地时靠近按 F 救援。</p>
       <p><strong>${db.anchor}</strong>　${skills.anchor.effect}每次掷出消耗 1 点耐久，撤离前记得捡回。</p>
       <p><strong>弓弩蓄力</strong>　按住左键、J 或触屏攻击键蓄力，松手发射。蓄力越久，箭飞得越快。蓄满时武器闪光并轻颤，继续按住可以等待时机。翻滚或换武器可取消蓄力。</p>
       </details><details name="guide"><summary>${ico('house')}岛屿生活与建造</summary>
       <p><strong>与居民交谈</strong>　靠近按 F，点击头顶气泡或按数字键选择分配工作、聊天。对话时按 F 继续，按 Esc 或走远退出。远征中交谈时请留意周围的敌人。</p>
       <p><strong>居民救援</strong>　关键 NPC ${herbalistName()} 在雪松哨站的曙光港西侧等候，成功护送回岛前每次都会出现。${rescueTip}按 I 或从木屋「居民救援」导入角色 JSON，选择创建角色后排在首位。未遇到或护送失败时，名单保留。按 I 可为任意角色改名、换外观，按 C 可直接为自己换装。每套外观只能由一个人使用。</p>
       <p><strong>搬运</strong>　X，左键拿起工艺品、树木、设施或地表方块，再点一次放下。蓝绿色可放，红色不可放。放下前原位保留，右键、Esc 或换工具取消。物件保留原尺寸，码头和船固定。</p>
       <p><strong>特殊设施</strong>　在木屋科技树中，解锁枪械厂需要《${db.blueprint}》，解锁高炉需要《${db.blastPlan}》，解锁温室需要聚光镜片。材料可放在背包或仓库中。</p>
       <p><strong>高炉与采集</strong>　岛屿 1 级后可研究高炉。按 ${keyFor('hammer')} 单独建造高炉，靠近按 F 冶炼精钢。学会短剑后，可用 1 精钢和 1 木材研究精钢长刀。简易采集装置是铁匠铺的起始工艺，消耗 1 精钢即可解锁。制作后随身携带，远征时靠近资源按 F 开始采集。灌木需 1.2 秒，树木 1.6 秒，石块 2 秒，矿石 2.4 秒。完成一次消耗 1 点耐久，耗尽后装置损坏。移动、攻击、受击或再按 F 会中断采集。</p>
       <p><strong>昼夜与天气</strong>　时钟旁显示当地天气，天气变化约需 12 秒。夜里可沿路灯行动。雨水会浇灌岛上已播种的农田。雨、雪、雾会缩短室外远程辅助瞄准和敌人警戒距离，仍可手动瞄准远处。</p>
       <p><strong>采集与拆除</strong>　${keyFor('pick')} 持镐，左键采集树木、灌木或岩石。松树、苹果树和灌木各掉落 1 份对应种子，也可从普通贸易站购买。完成冶铁升级后，在铁匠铺的「制作」页将铁矿炼成铁片。点击设施拆除，左右键均可。拆初始木屋、工坊和灯塔需在 3 秒内再点一次。主要建筑和自建设施返还材料，初始装饰不返还。</p>
       <p><strong>种田</strong>　${keyFor('hoe')} 开垦，${keyFor('seed')} 播种，重复按 ${keyFor('seed')} 切换白萝卜、心心草和已获得的特殊种子，${keyFor('water')} 浇水。浇水后需 ${World.cropTime/60} 分钟成熟，全程有温室时需 ${World.cropTime/World.greenhouseRate/60} 分钟。木屋休息不会加快生长。按 F 查看长势或收获，右键锄头能复原农田。树木和灌木种子需手动播种，成熟后原地长成，取代这格农田。</p>
       <p><strong>自动种地</strong>　先用锄头开垦农田，把种子存进仓库。居民会轮流播种仓库里有的种子，收获后优先补种原作物。缺种时空田会等到补货，仓库放不下收成时作物会留在田里。远征期间居民照常工作。</p>
       <p><strong>地形</strong>　${keyFor('pick')} 持镐左键下挖，地下右键横挖。选中草土块，像工艺品一样从背包点「放置」或使用快捷格。点击顶面向上堆叠，点击侧面从该层向外铺设，也可沿岸填海。四周有两格高的坑壁时按室内计算视野和光照。按 R 回岛心。</p>
       </details></div>`;
     case 'settings':return '<h2>画面与声音</h2>'+combatSettings()+
       '<h2>岛屿存档</h2><p>'+(g.profile?'岛屿和导入角色保存在当前账号。<strong id="saveStatus">'+esc(g.profile.message)+'</strong>':'游客自动保存到本机。')+' 导出的存档不含好友码和联机账户。</p>'+
       row(btn('导出存档','save')+btn('导入存档','load','',locked||g.peer));
     case 'restore':return '<p>用导入的岛屿覆盖'+(g.profile?'此账号的服务器':'本机')+'存档？当前存档会先下载备份。</p>'+row(btn('取消','settings')+btn('备份并恢复','confirmRestore','warn'));
     case 'net':return online();
     case 'result':{
       const a=s.log[0];return `<div class="return-log">
         ${ico(a.success?'ship':'anchor')}<h1>${esc(a.reason)}</h1><p>${esc(a.map)} · ${a.success?'物资已带回':'随身栏、背包和穿戴装备已遗失，岛上仓库与金币保留'}</p>
         ${a.friend?'<h2>'+esc(a.friend)+' 搬上了小岛</h2><p>按 V 打开「安排工作」，为新居民选择岗位。</p>'+(a.herbalist?'<p>'+herbalistName()+herbalistEffect+'播种浇水，收获硝磺后可研究火药。</p>':''):''}</div>
         <h2>${a.success?'带回物资':'遗失物资'}</h2>${gather(a.loot)}${row(btn(g.guest?'继续做客':'回到岛上','close','primary')+(g.guest?'':btn('岛民','friends')))}`
     }
     case 'leave':return '<p>放弃后将失去全部携带物品，包括随身栏、背包本体、背包内容和护具。'+(g.peer?(g.guest?'岛主可以继续行动。':'两人都会失去携带物品并返回岛屿。'):'')+'</p>'+row(btn('继续行动','close','primary')+btn('确认放弃','abandon','warn'))
   }
   return ''
 }
 function loginPanel(){
   const auth=Net.auth;
   if(!auth?.google)return '';
   const locked=!!(g.run||g.peer||Net.state.room);
   const hint=locked?'结束联机和远征后可切换账号。':auth.account?'换设备登录可找回好友、岛屿进度和导入角色。'+(g.profile?.message||''):
     '登录后岛屿和导入的角色保存到服务器。游客有独立的本机存档。';
   const button=auth.account?btn('退出登录','googleAuth','',auth.busy||locked):
     '<button class="google-login" data-go="googleAuth" '+(auth.busy||locked?'disabled':'')+'>使用 Google 账号登录</button>';
   return '<div class="login-panel"><div class="row"><strong>'+esc(auth.account?.label||(auth.required?'联机账号':'游客'))+'</strong>'+button+'</div>'+
     '<p>'+hint+'</p><div role="status">'+esc(auth.busy?'请稍候…':auth.message)+'</div></div>'
 }
 function online(){
   const n=Net.state;
   if(!n.online&&Net.auth?.google)return '<div class="offline"><div>'+ico('ship')+
     '<h2>'+(Net.auth.required&&!Net.auth.account?'登录后开启联机':'连接联机服务')+'</h2></div><section>'+
     loginPanel()+row(btn('返回游戏','close','primary'))+'</section></div>';
   if(!n.online)return `<div class="offline">
     <div>${ico('ship')}<h2>${location.protocol==='file:'?'当前是离线版':'尚未连接联机服务'}</h2></div>
     <section><h2>邀请好友出航</h2><p>在完整项目目录双击「联机启动.cmd」或运行 <code>node server.cjs</code>。两位玩家在同一局域网打开服务窗口显示的同一个网址。</p>
     <p>互加好友后，申请拜访。岛主同意后就能一起出航。可在存档设置中迁移单机进度。</p>
     ${row(btn('返回游戏','close','primary')+btn('存档设置','settings'))}</section></div>`;
   let html=`<div class="online"><section>${loginPanel()}<strong>我的好友码</strong><code>${esc(n.id)}</code>${row('<input id="nick" aria-label="昵称" maxlength="12" value="'+esc(n.name)+'" placeholder="昵称">'+btn('改名','rename'))}`;
   if(n.room)html+='<h2>'+esc(n.room.peer.name)+(g.guest?' 的岛屿':' 正在做客')+'</h2><p>岛主可按 M 选择双人航线。做客期间可自由参观，家园设施由岛主操作。联机打开菜单时游戏继续运行。</p>'+row(btn('回到游戏','close','primary')+btn(g.run?'放弃行动':'结束联机',g.run?'leave':'net-leave','warn')+(!g.guest&&!g.run?btn('双人出航','sail'):''));
   if(!n.room)html+=row('<input id="code" aria-label="好友码" maxlength="7" inputmode="numeric" placeholder="对方的 7 位好友码">'+btn('添加好友','add','primary'));
   html+='</section><section>';
   for(const [group,label,yes,no] of [['requests','好友申请','accept','decline'],['visits','拜访申请','allow','deny']]){
     if(n[group].length)html+='<h2>'+label+'</h2>';
     html+=n[group].map(a=>row('<b>'+esc(a.name)+'</b>　'+esc(a.id)+btn('同意','net-'+yes+':'+a.id,'primary',!!g.run&&yes==='allow')+btn('拒绝','net-'+no+':'+a.id))).join('')
   }
   return html+'<h2>我的好友</h2>'+(n.friends.map(a=>row('<b>'+esc(a.name)+'</b> '+(a.online?'在线':'离线')+' · '+esc(a.id)+btn('申请拜访','net-visit:'+a.id,'',!a.online||g.run||n.room)+btn('移除','net-remove:'+a.id,'',!!n.room))).join('')||'<p>还没有好友。把好友码告诉一起玩的伙伴。</p>')+'</section></div>'
 }
 function stationTabs(kind){
   const option=(label,key,selected,off=false)=>
     `<button class="btn" data-go="${key}:${kind}" aria-pressed="${selected}" ${off?'disabled':''}>${label}</button>`;
   return '<div class="station-tabs" role="group" aria-label="'+db[kind]+'功能">'+
     (kind==='cabin'?option('管理','management',page==='house'):option('制作','production',page==='craft'))+
     option('科技树','research',page===kind,!g.has(kind))+'</div>'
 }
 function handbook(body){
   const r=g.run;
   return `<div class="handbook"><nav aria-label="游戏菜单">
     ${btn('继续游戏','close','primary')}${tab('help')}${tab('journal')}${tab('settings')}
     ${s.story?tab('quests')+(Phone.ready(s)?tab('phone'):''):''}
     ${!r&&!g.guest?btn(ico('house')+'岛屿管理','house')+tab('friends'):''}
     ${btn(ico('people')+'联机好友','net')}
     ${r?btn('放弃行动','leave','warn'):''}
     </nav><section>${body}</section></div>`
 }
 const chats=[
   ['早上开窗的时候，一只海鸥站在窗台上。','我刚说了声早，它就叼走了我的面包。'],
   ['你听，浪声里夹着叮叮当当的声音。','我把捡来的贝壳串成风铃，挂在了屋檐下。'],
   ['昨晚我在码头看见海面上有两个月亮。','一条鱼跳了起来，把它们都打碎了。'],
   ['今天的风正合适，晒过的被子有股青草味。','等你回来，咱们一起去看落日吧。']
 ];
 const reactions=[['点头','摇头'],['歪头','欢呼'],['歪头','鼓掌'],['点头','挥手']];
 let choosingJob=false,chatIndex=0;
 function react(contact){
   contact.gesture=contact.reactions?.[line]||(line===lines.length-1?'鞠躬':line%2?'点头':'歪头');
   contact.gestureAt=g.t
 }
 function meeting(){
   const {clerk:f,station}=g.counter,name=esc(g.residentName(f.id)),shop=World.isMarket(station.kind);
   const close='<button class="meet-close" data-go="close" aria-label="离开">×</button>';
   if(choosingJob){
     const shops=World.markets(s);
     return '<div class="work-bubble work-list"><strong>'+name+' · 分配工作</strong>'+close+
       '<div class="job-choices">'+jobChoices(f,s.friends.indexOf(f),shops,o=>db[o.kind]+(shops.length>1?' #'+o.stall:''))+
       '</div><div class="row">'+btn('返回','meetBack','muted')+btn('休息','restJob','',f.job==='idle')+'</div></div>'
   }
   const options=shop?[['coin','交易','browse']]:[];
   options.push(['hammer','分配工作','pickJob'],['people','聊天','chatHere'],['heart','赠送礼物','later']);
   return '<div class="bubble-set"><div class="bubble-options">'+options.map(([icon,label,code],i)=>
     '<button data-go="'+code+'" style="--i:'+i+'" '+(code==='later'?'disabled title="暂未开放"':'')+'><kbd>'+(i+1)+'</kbd>'+ico(icon)+label+'</button>').join('')+
     '</div><div class="bubble-name">'+name+close+'</div></div>'
 }
 function pick(n){ui.querySelectorAll('.bubble-options button,.work-bubble .job-choices button')[n-1]?.click()}
 function advanceTalk(){
   if(page!=='talk'||!g.counter)return;
   if(!inRange())return open('');
   if(++line<lines.length){react(g.counter);Sound.play('click');render();return}
   if(g.counter.clerk)return open('meet',g.counter.station);
   g.endTalk(true);open('')
 }
 function inRange(){
   const {station:o,clerk,world}=g.counter,p=g.p;
   if(world!==g.w||p.hp<=0||Math.abs(p.y-(o.y||0))>(g.run?.75:1.5))return false;
   if(Math.hypot(p.x-o.x,p.z-o.z)>(World.isMarket(o.kind)?3.75:3.2))return false;
   if(!clerk)return g.run&&g.talk===o&&g.sight().visible(o);
   if(g.guest||g.run)return false;
   return o.worker!=null?g.locals.includes(o)&&o.characterId===clerk.id:
     g.w.objects.includes(o)&&World.trader(s,o)===clerk
 }
 function render(){
   if(!page)return;
   clearTimeout(craftTimer);craftTimer=null;
   ui.setAttribute?.('data-page',page);
   ui.setAttribute?.('aria-label',title[page]);
   if(page==='meet'){ui.innerHTML=meeting();return}
   if(page==='talk'){
     const last=line===lines.length-1,f=g.counter.clerk;
     const name=f?g.residentName(f.id):g.talk.name,skin=f?g.skin(f.id):Skins.speaker(g.talk);
     ui.innerHTML=`<canvas width="64" height="64" data-speaker aria-hidden="true"></canvas>
       <div class="speech"><strong>${esc(name)}</strong>
       <button class="close" data-go="close" aria-label="离开对话">×</button>
       <div aria-live="polite">${esc(lines[line])}</div>
       <button class="reply" data-go="advance"><kbd>F</kbd> ${last?'结束交谈':'继续'} ▸</button></div>`;
     for(const face of ui.querySelectorAll('[data-speaker]'))
       face.getContext('2d').drawImage(Skins.avatar(skin,last),0,0);
     return
   }
   ui.classList.toggle('packing',page==='bag'||page==='search');
   ui.classList.toggle('searching',page==='search');
   ui.classList.toggle('storing',page==='search'&&!!g.container?.warehouse);
   stock=null;
   const planScroll=page==='craft'?ui.querySelector('.plan-list')?.scrollTop:0;
   const orderScroll=page==='craft'?ui.querySelector('.order-list')?.scrollTop:0;
   const marketScroll=page==='market'?ui.querySelector('.lots')?.scrollTop:0;
   const y=ui.scrollTop,body=content();
   const kind=page==='craft'?workstation.kind:page==='house'?'cabin':page,paired=kind==='cabin'||productionTrees.includes(kind);
   ui.classList.toggle('forging',!!boards[page]||page==='cabin');
   ui.classList.toggle('sailing',page==='sail');
   const heading=page==='newLook'&&roster.editingActions()?'编辑动作':page==='market'?db[g.counter.station.kind]:page==='search'&&g.container?.nearby?'附近物资':page==='search'&&g.container?.warehouse?'仓库':page==='search'&&g.container?.packKey?'地上背包':paired||page==='craft'?db[kind]:title[page];
   const book=['help','settings','journal'].includes(page);
   const controls=page==='bag'?packUI.header():paired?stationTabs(kind):'';
   const topic=`<div class="topic">${ico(book?'book':techIcon(icon[kind]||icon[page]))}<h1>${book?'潮汐小岛':heading}</h1></div>`;
   ui.innerHTML=(page==='arrival'?'':`<header>${topic}${controls}<button class="close" data-go="close" aria-label="关闭">×</button></header>`)+(book?handbook(body):body);
   story?.draw(ui);roster.draw(ui);
   for(const c of ui.querySelectorAll('[data-skin]'))Skins.draw(c.getContext('2d'),g.skin(+c.dataset.skin),20,35,{time:1,scale:.8,pitch:.29,dx:.38,dy:1});
   for(const c of ui.querySelectorAll('[data-loadout]'))packUI.drawHero(c);
   for(const c of ui.querySelectorAll('[data-preview]')){
     const map=Maps[+c.dataset.preview],p={x:map.spawn[0],z:map.spawn[1],dx:1,dz:0};
     const w={map,theme:map.theme,objects:[],exit:{kind:'exit',name:'撤离点',x:map.exit[0],z:map.exit[1]}};
     Mini.draw(c,{w,p,t:0},true)
   }
   if($('atlas'))drawAtlas();
   if(page==='quests'){
     const selected=ui.querySelector('.quest-row[aria-pressed=true]');
     if(selected){
       const nav=selected.parentElement;
       if(nav.scrollWidth>nav.clientWidth)nav.scrollLeft=selected.offsetLeft-nav.offsetLeft-(nav.clientWidth-selected.offsetWidth)/2
     }
   }
   if(page==='skins')initModel();
   if(ui.querySelector('canvas[data-mini]'))drawMiniatures(ui);
   if(boards[page])drawPattern();
   if(planScroll&&page==='craft')ui.querySelector('.plan-list')?.scrollTo(0,planScroll);
   if(orderScroll)ui.querySelector('.order-list')?.scrollTo(0,orderScroll);
   if(marketScroll)ui.querySelector('.lots')?.scrollTo(0,marketScroll);
   ui.scrollTop=y;
   if(page==='bag'||page==='search')packUI.positionDetails()
 }
 function drawAtlas(){
   Mini.draw($('atlas'),g,true,localMap);
   const room=g.w.houseAt?.(g.p.x,g.p.z);
   const {x,z}=g.p;
   if($('coords'))$('coords').textContent='北朝上　'+(room?floorName(room):g.w.map.name)+'　('+Math.round(x)+', '+Math.round(z)+')'
 }
 function floorName(h){
   if(h.decks){
     const tier=g.p.y/World.flight.top+2;
     return h.name+' · '+(Number.isInteger(tier)?h.decks[tier]:
       h.decks[Math.floor(tier)]+' ↔ '+h.decks[Math.ceil(tier)]+' 楼梯')
   }
   if(!h.loft)return h.name;
   return h.name+(g.p.y<.01?' · 一楼':g.p.y<World.flight.top-.01?' · 楼梯':' · 二楼 '+h.loft)
 }
 let returnFocus,fromEquipment=false;
 function open(next,facility){
   closeGestures();
   if(page==='arrival'&&!s.story&&next!=='arrival')return;
   if(next==='arrival'&&s.story)return;
   if(['quests','gift','phone','calling'].includes(next)&&!s.story)return;
   if(next==='calling'&&!telephone?.connected())return;
   if(next==='sail'&&facility?.route){
     const i=Maps.findIndex(m=>m.id===facility.route);if(i>=0)destination=i
   }
   if(next==='phone'&&!Phone.ready(s))return notice('首次出航或申请拜访前可启用海岛电话',{phone:null},'出发前启用电话');
   if(next==='gift'&&(g.run||g.guest))return;
   if(next==='build'){
     if(g.run||g.guest)return;
     if(page)open('');
     return g.select('hammer')
   }
   if(next&&!Object.hasOwn(title,next)&&next!=='close')return;
   if(page==='newLook'&&(!next||next==='close')){
     next=roster.back();
     if(next==='skins')facility=roster.selection()
   }
   if(next==='newLook'&&!roster.hasPending())return;
   if(page==='skins'&&fromEquipment&&(!next||next==='close'))next='bag';
   if(World.isMarket(next))next='market';
   if(Object.hasOwn(trees,next)&&(facility?.kind!==next||!g.w.objects.includes(facility)))return;
   if(next==='market'){
     if(!World.isMarket(facility?.kind)||!g.w.objects.includes(facility))return;
     if(!World.hasTrader(s,facility)){management='jobs';next='house'}
   }
   jobFocus=next==='house'&&World.isMarket(facility?.kind)?facility:null;
   if(next==='craft'&&(!facility||!g.w.objects.includes(facility)||
     !productionTrees.includes(facility.kind)&&facility.kind!=='blastFurnace'))return;
   editingName=null;
   if(next==='search'&&!g.container)return;
   let contact;
   if(next==='meet'||next==='market'||next==='talk'){
     const o=facility||(next==='talk'?g.talk:null);
     if(!o)return;
     const clerk=o.worker!=null?s.friends[o.worker]:World.isMarket(o.kind)?World.trader(s,o):null;
     if(clerk?(g.run||g.guest):!(next==='talk'&&g.run&&o===g.talk))return;
     contact={world:g.w,station:o,clerk};
     choosingJob=false;
     if(next==='talk'){
       line=0;
       if(clerk){
         const i=(clerk.id+s.day+chatIndex++)%chats.length;
         lines=chats[i];contact.reactions=reactions[i]
       }else lines=o.text.split('\n');
       if(!clerk&&!o.used&&o.giftText)lines.push(o.giftText);
       react(contact)
     }
   }
   if(page==='talk'&&g.talk&&next!=='talk')g.endTalk(false);
   ui.classList.toggle('talking',next==='talk');
   if(g.counter){
     ui.inert=false;veil.append?.(ui);
     ui.classList.remove('trading','meeting');
     ui.setAttribute?.('role','dialog');ui.setAttribute?.('aria-modal','true');
     g.counter=null
   }
   ui.classList.remove('forging','sailing');
   if(page==='search'&&next!=='search'){
     if(g.guest&&g.container)g.send('closeBox');
     g.container=null
   }
   clearTimeout(craftTimer);craftTimer=null;batches=1;craftReceipt='';
   if(facility!==workstation)selectedPlan='';
   packUI.reset();ui.classList.remove('packing','searching','storing');
   if(!next||next==='close'){
     page='';story?.onOpen(page);telephone?.onOpen(page);veil.hidden=true;g.paused=false;ui.innerHTML='';
     returnFocus?.focus({preventScroll:true});returnFocus=null;return
   }
   if(!page)returnFocus=document.activeElement;
   if(!g.display||g.run)g.cancelWork();
   if((g.run||g.guest)&&['house','craft','skins','friends','newLook','sail','market',...Object.keys(trees)].includes(next))next=g.run?'map':'net';
   if(next==='house'&&page!=='cabin'&&page!=='house'&&page!=='newLook')management='jobs';
   if(contact){
     if(next==='market'){marketTab='shelf';marketItem=marketFilter='';marketRank=undefined}
     g.counter=contact;
     ui.classList.toggle('trading',next==='market');
     ui.classList.toggle('meeting',next!=='market');
     ui.setAttribute?.('role','region');ui.removeAttribute?.('aria-modal');
     ui.style?.setProperty('--trade-in','0');
     $('hud')?.append?.(ui)
   }
   if(next==='cabin'&&islandSelection==null)islandSelection=s.level;
   workstation=next==='craft'||productionTrees.includes(next)?facility:null;
   fromEquipment=page==='bag'&&next==='skins';
   localMap=false;page=next;roster.enter(page,facility);story?.onOpen(page);telephone?.onOpen(page);
   if(page==='quests')journal?.onOpen();
   veil.hidden=!!g.counter;g.paused=!g.counter;$('toasts').replaceChildren();ui.scrollTop=0;render();
   ui.focus?.({preventScroll:true});Sound.play('click')
 }
 function download(name,data){
   const link=document.createElement('a');link.href=typeof data==='string'?data:URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1200)
 }
 function go(code){
   let [a,k,tool,postId]=code.split(':');
   if(g.counter&&!inRange())return open('');
   if(a==='gestures')return toggleGestures();
   if(a==='gesture')return chooseGesture(+k);
   if(page==='meet'){
     const {station,clerk}=g.counter;
     if(a==='browse'&&World.isMarket(station.kind))return open('market',station);
     if(a==='chatHere')return open('talk',station);
     if(a==='pickJob'||a==='meetBack'){choosingJob=a==='pickJob';render();return}
     if(a==='restJob'&&choosingJob){g.action('worker',s.friends.indexOf(clerk),'idle');return open('')}
   }
   if(story?.action(a,k)||telephone?.action(a,k)||journal?.action(a,k)||roster.action(a,k))return;
   if((k===undefined&&Object.hasOwn(title,a))||a==='close')return open(a);
   if(a.startsWith('net-')){Net.act(a.slice(4),k);return}
   switch(a){
     case 'advance':return advanceTalk();
     case 'manageClerk':if(page==='market')open('house',g.counter.station);return;
     case 'trade':
       if(page!=='market'||g.counter.station.kind!=='market'||!Object.hasOwn(marketTabs,k))return;
       marketTab=k;marketRank=undefined;marketItem=marketFilter='';render();
       ui.querySelector('.lots')?.scrollTo(0,0);return;
     case 'offer':
       if(page!=='market'||!Object.hasOwn(World.sell,k))return;
       marketItem=k;marketRank=undefined;Sound.play('click');render();return;
     case 'saleRank':
       if(page!=='market'||k!==marketItem||!Inventory.validQuality(k,+tool))return;
       marketRank=+tool;render();return;
     case 'sell':case 'sellAll':case 'buy':
       if(page!=='market'||k!==marketItem||(a==='buy')!==(marketTab==='shelf'))return;
       if(s.day!==marketDay){render();return}
       if(a!=='buy'&&Inventory.spec[k].stage&&+tool!==marketRank)return;
       g.action(a,k,marketRank,g.counter.station);render();return;
     case 'management':if(page==='cabin'&&k==='cabin')open('house');return;
     case 'worker':{
       const local=page==='meet'&&choosingJob&&s.friends[+k]===g.counter.clerk;
       if(!(local||page==='friends'||page==='house'&&management==='jobs')||!Object.hasOwn(World.jobs,tool))return;
       const f=s.friends[+k];if(!f)return;
       const post=Number(postId)||undefined;
       const same=f.job===tool&&(!post||post===f.stall);
       g.action('worker',+k,same?'idle':tool,post);
       if(local)return open('');
       render();return
     }
     case 'renameResident':
       if(!['house','friends','skins'].includes(page))return;
       editingName=+k;render();$('residentName')?.select();return;
     case 'saveName':
       if(editingName===null||!g.renameResident(editingName,$('residentName').value))return;
       editingName=null;render();return;
     case 'cancelName':editingName=null;render();return;
     case 'manage':
       if(page!=='house'||!['jobs','rescue'].includes(k))return;
       editingName=null;management=k;render();return;
     case 'island':return openIsland(k);
     case 'level':
       if(page!=='cabin'||!World.islandLevels[Number(k)])return;
       islandSelection=Number(k);render();return;
     case 'expand':
       if(page!=='cabin'||islandSelection!==Number(k))return;
       g.action('expand',k);render();return;
     case 'construct':{
       if(page!=='cabin'||islandSelection!==k||World.buildLock(s,k))return;
       const group=Object.keys(World.buildGroups).find(id=>World.buildGroups[id].includes(k));
       open('build');g.chooseBuild(group,k);return}
     case 'production':
       if(page===k&&productionTrees.includes(k))open('craft',workstation);
       return;
     case 'craft':
       if(!canPreview(k))return;
       selectedPlan=k;batches=1;craftReceipt='';Sound.play('click');render();
       ui.querySelector('.plan[aria-pressed=true]')?.focus({preventScroll:true});
       return;
     case 'batches':
       if(!canPreview(selectedPlan))return;
       batches=k==='max'?Math.max(1,maxCraft(selectedPlan)):Math.max(1,batches+(k==='more'?1:-1));
       craftReceipt='';render();return;
     case 'make':
       if(k!==selectedPlan||!canPreview(k))return;
       craftReceipt='';
       if(g.planCraft(k,batches))batches=1;
       render();return;
     case 'collectAll':return resolveOrders();
     case 'collect':case 'cancelCraft':
       if(/^\d+$/.test(k))resolveOrders(Number(k),a==='cancelCraft');
       return;
     case 'research':
       if(page==='house'&&k==='cabin')return openIsland();
       if(page==='craft'&&workstation.kind===k&&productionTrees.includes(k))open(k,workstation);
       return;
     case 'pack':packUI.command(k);return;
     case 'route':
       if(!Object.hasOwn(routes,k)||k===forgeGroup)return;
       forgeGroup=k;pattern='';previewTime=0;render();return;
     case 'upgradeRecipe':
       if(pattern!==k||skills[k]?.building!==page||!studied(k))return;
       g.action(a,k);render();return;
     case 'pattern':
       if(!trees[page]||!Object.hasOwn(trees[page].nodes,k))return;
       if(page==='cabin'){islandSelection=k;render();return}
       if(!revealed(k))return;
       if(!routes[forgeGroup]?.[k])forgeGroup=routeFor(k);
       pattern=k;previewTime=0;render();return;
     case 'spell':g.bagOp({action:'spell',k,tool});render();return;
     case 'chart':localMap=k==='local';render();return;
     case 'destination':
       if(page==='sail'&&Maps[+k]){destination=+k;render()}
       return;
     case 'pose':fitting.pose=k;fitting.elapsed=0;render();return;
     case 'googleAuth':
       if(['net','arrival'].includes(page)&&!g.run&&!g.peer&&(Net.auth.account||page==='arrival'||g.save()))Net.changeLogin();
       return;
     case 'rename':Net.act('rename',$('nick').value.trim());return;
     case 'add':Net.act('add',$('code').value.trim());return;
     case 'slot':slot(k);return;
     case 'dropCollectible':g.dropCollectible();return;
     case 'cancelDisplay':g.cancelDisplay();return;
     case 'import':if(page==='skins'||page==='arrival')$('inSkin').click();return;
     case 'importResident':if(rescuePage())$('inResident').click();return;
     case 'kit':download('Tidehaven-SkinKit.zip',window.SKIN_KIT);return;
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
     case 'dynamicLighting':s.dynamicLighting=s.dynamicLighting===false;g.save();render();return;
     case 'go':if(page==='sail'&&+k===destination)g.start(Maps[destination]);return;
     case 'abandon':if(!g.run)return;if(g.guest){Net.act('leave');g.settle(false,'主动放弃',g.run.loot)}else g.finish(false,'主动放弃');return;
     case 'buildGroup':return g.chooseBuild(k);
     case 'build':
       if(k&&g.tool==='hammer'&&World.buildGroups[g.buildGroup]?.includes(k)&&World.buildLock(s,k)){
         g.chooseBuild(g.buildGroup);
         return openIsland(k)
       }
       return k?g.chooseBuild(g.buildGroup,k):open('build');
     case 'exitBuild':if(g.tool==='hammer')g.select(s.weapon);return;
     default:
       if(a==='learn'&&(skills[k]?.building!==page||!revealed(k)))return;
       if(a==='learn'&&k==='furnace')pattern=k;
       g.action(a,['priority','candidate','removeCandidate'].includes(a)?Number(k):k);
       if(a==='home'||a==='sleep')open('');else render()
   }
   bar=''
 }
 async function restoreSave(data){
   if(g.restoring)return;
   try{
     for(const skin of Object.values(data.appearances))await PortraitStore.prepare(skin.portrait,!g.profile);
     if(saved!==data||page!=='restore'||g.peer||g.run)return;
     download('Tidehaven-backup.json',s);
     if(g.profile){
       g.restoring=true;ui.inert=true;
       if(!await g.profile.replace(data)){
         g.restoring=false;ui.inert=false;
         notice('未能确认云存档，请刷新检查');return
       }
     }else{
       Game.persist(data);g.restoring=true;
       for(const skin of Object.values(s.appearances))PortraitStore.discard(skin.portrait)
     }
     location.reload()
   }catch{g.restoring=false;ui.inert=false;notice('未能恢复，请检查存档文件和可用空间')}
 }
 const rescuePage=()=>page==='friends'||page==='house'&&management==='rescue';
 $('inResident').onchange=$('inSkin').onchange=async e=>{
   const file=e.target.files[0],source=page,step=s.setup?.step;
   if(!file)return;
   e.target.value='';
   let added;
   try{
     if(file.size>Skins.maxFile)throw Error('角色文件不能超过 3 MiB');
     const model=Skins.parse(await file.text());
     if(document.createElement('canvas').getContext)Skins.avatar(model);
     if(page!==source||g.run||g.guest)return;
     if(source==='arrival'){
       if(s.setup?.step!==step||step===3)return;
       const known=Characters.findLook(s,model),actor=known&&Characters.owner(s,known);
       if(known&&!Characters.starters(s,step===2).includes(actor?.id??known))throw Error('该外观已使用或属于不可选角色');
       if(!known&&model.portrait){
         await PortraitStore.prepare(model.portrait,!g.profile);
         added=model.portrait;
         if(page!==source||s.setup?.step!==step){PortraitStore.discard(added);return}
       }
       const {look}=Characters.importLook(g,model,false);
       added=null;
       story.imported(actor?.id??look)
     }else if(rescuePage()||source==='skins')roster.beginImport(model)
   }catch(err){if(added)PortraitStore.discard(added);notice(err.message)}
 };
 $('inSave').onchange=async e=>{
   const f=e.target.files[0];if(!f)return;e.target.value='';
   try{
     if(f.size>8*1024*1024+Characters.limit*Skins.maxFile)throw Error();
     const raw=JSON.parse(await f.text());
     if(raw?.version!==2)return notice('旧版岛屿存档已停用，请选择新版存档');
     const data=Game.decode(raw);World.home(data);
     saved=data;open('restore')
   }catch{notice('无法读取这份岛屿存档')}
 };
 document.addEventListener('click',e=>{
   let b=e.target.closest('[data-go]');if(b&&!b.disabled)go(b.dataset.go);
   if(e.target===veil)open('')
 });
 function slot(key){packUI.slot(String(key));bar=''}
 const buildingInfo={warehouse:'120 格 · 相邻连通',cabin:'管理与科技树',workshop:'奇趣物件',blastFurnace:'冶炼精钢',
   greenhouse:'作物加速',tower:'扩岛',market:'需要居民负责贸易',armsMarket:'每日轮换武器与装备',supplyMarket:'远行物资商人',woodDoor:'关门遮光',fenceGate:'透光'};
 const miniature=k=>`<canvas data-mini="${k}" aria-hidden="true"></canvas>`;
 function buildButton(k,supplies){
   const cost=recipes[k],lock=World.buildLock(s,k);
   const count=Math.min(...Object.keys(cost).map(id=>Math.floor(World.available(s,id,supplies)/cost[id])));
   const info=buildingInfo[k]||trees[k]?.name;
   const detail=lock||price(cost,supplies);
   const state=lock?'locked':count?'':'short';
   const label=db[k]+'，'+(lock||'可建 '+count+' 件，'+World.names(cost));
   return `<button data-go="build:${k}" class="${state}" aria-pressed="${g.build===k}" aria-label="${label}">
     <span class="build-icon">${miniature(k)}<b>${lock?ico('lock'):count}</b></span>${db[k]}
     <span class="build-note"><strong>${db[k]}${info?' · '+info:''}</strong><span>${detail}</span></span>
   </button>`
 }
 let bindings,displayActions,buildBar,buildStamp;
 function updateBuildBar(supplies){
   buildBar.hidden=g.tool!=='hammer'||g.guest||!!g.run;
   if(buildBar.hidden)return;
   const group=g.buildGroup;
   const stamp=group?JSON.stringify([group,g.build,s.bag,supplies,s.blueprints,s.learned]):'root';
   if(stamp===buildStamp)return;
   buildStamp=stamp;
   const choices=group?'<button data-go="build" class="build-back"><span aria-hidden="true">↩</span>返回</button>'+
     World.buildGroups[group].map(k=>buildButton(k,supplies)).join(''):
     list(World.buildGroups,name=>`<button data-go="buildGroup:${name}">${miniature(World.buildGroups[name][0])}${name}</button>`);
   buildBar.innerHTML=choices+'<button class="build-close" data-go="exitBuild" aria-label="退出建造" title="退出建造 (Esc)">×</button>';
   drawMiniatures(buildBar)
 }
 function drawMiniatures(container){
   frontView(()=>{
     for(const canvas of container.querySelectorAll('canvas[data-mini]')){
       const m=Iso.model(canvas.dataset.mini+':preview');
       canvas.width=m.r*2;canvas.height=m.up+m.down;
       canvas.getContext('2d').drawImage(m.canvas,m.r-m.ox,m.up-m.oy)
     }
   })
 }
 function updateHotbar(supplies=!g.run&&!g.guest&&World.materials(s)){
   // Keep placement controls mounted across inventory and network refreshes.
   if(!bindings){
     const hotbar=$('hotbar');
     hotbar.innerHTML='<div class="build-bar" role="group" aria-label="建造" hidden></div>'+
       '<div class="bar-bindings"></div><div class="display-actions" hidden>'+
       btn('丢下 ×1','dropCollectible')+btn('取消','cancelDisplay')+'</div>';
     buildBar=hotbar.querySelector('.build-bar');
     bindings=hotbar.querySelector('.bar-bindings');
     displayActions=hotbar.querySelector('.display-actions');
   }
   updateBuildBar(supplies);
   const r=g.run,d=g.display;
   if(d&&!g.displaySource())g.cancelDisplay();
   displayActions.hidden=!g.display;
   const next=JSON.stringify([s.belt,s.raidBelt,s.raidExtra,s.bag,supplies&&World.available(s,g.seed,supplies),supplies&&World.available(s,'block',supplies),g.tool,g.seed,s.spell,s.bookSpell,!!r,g.guest,r?.loot,g.display]);
   if(next!==bar){bar=next;bindings.innerHTML=packUI.beltHTML(true,supplies)}
 }
 // Avoid replacing text and restarting transitions on every HUD refresh.
 function setText(node,value){
   if(node.textContent!==value)node.textContent=value
 }
 function meter(k,n,m){
   const node=$(k),value=Math.max(0,Math.min(m,n)),width=value/m*100+'%';
   const text=Math.ceil(value)+' / '+m;
   if(node.style.width===width&&node.nextElementSibling.textContent===text)return;
   node.style.width=width;
   node.classList.toggle('depleted',value<m);
   node.classList.toggle('critical',value<=.25*m);
   setText(node.nextElementSibling,text)
 }
 const bossHints={
   hook:'吊钩 · 侧移',sweep:'机械臂横扫',slam:'液压重砸',crate:'货箱坠落',deploy:'呼叫维修',overheat:'过热 · 趁机攻击',dash:'履带冲撞',steam:'蒸汽泄压',
   nova:'冰震 · 拉开距离',barrage:'冰锥齐射 · 侧移',hail:'落冰 · 走出红圈',overload:'过载 · 趁机攻击'
 };
 function showBoss(e){
   const hud=$('boss');
   if(!e&&hud.hidden)return;
   hud.hidden=!e||!Combat.eyeInView(e,g.p,g.sight());
   if(hud.hidden)return;
   hud.classList.toggle('enraged',!!e.enraged);
   hud.classList.toggle('charging',!!e.charge);
   $('bossName').textContent=e.kind==='warden'?'典狱长':'霜眼';
   $('bossAction').textContent=e.charge?bossHints[e.charge.skill]:e.enraged?'核心过载':e.kind==='warden'?'强制收容':'档案库守卫';
   $('bossValue').textContent=Math.ceil(e.hp)+'/'+e.maxHp;
   $('bossHp').style.width=e.hp/e.maxHp*100+'%'
 }
 const craftFlags=$('craftFlags');
 function updateCraftFlags(){
   const signs=g.view.craftSigns,now=Date.now(),placed=[];
   for(const {kind,x,y,end,duration} of signs){
     const ready=end<=now,text=ready?'待收取':'制作中';
     let flag=craftFlags.children[placed.length];
     if(!flag){flag=document.createElement('div');craftFlags.append(flag)}
     if(flag.dataset.kind!==kind||flag.classList.contains('ready')!==ready){
       flag.dataset.kind=kind;
       flag.className=ready?'craft-flag ready':'craft-flag';
       flag.setAttribute('aria-label',db[kind]+' '+text);
       flag.innerHTML=ico(ready?'check':'hammer')+text+'<i></i>'
     }
     const left=Math.max(44,Math.min(innerWidth-44,Math.round(x*innerWidth)));
     let top=Math.max(42,Math.round(y*innerHeight));
     while(placed.some(p=>Math.abs(p.left-left)<88&&Math.abs(p.top-top)<39))top+=39;
     placed.push({left,top});
     flag.style.transform='translate('+left+'px,'+top+'px)';
     if(!ready)flag.lastElementChild.style.transform='scaleX('+Math.max(0,1-(end-now)/duration)+')'
   }
   while(craftFlags.children.length>placed.length)craftFlags.lastElementChild.remove()
 }
 function promptCue(o,boss){
   if(boss&&o.kind==='container'&&(o.loot?.weatherLog||o.loot?.quarantineLog)){
     const text=boss.kind==='warden'?'先击败典狱长':'先击败霜眼';
     return {icon:'lock',label:text,text,locked:true}
   }
   return g.interaction(o)
 }
 function neighborHint(cue,up){
   return '<span class="interact-neighbor '+(up?'above':'below')+'" aria-hidden="true">'+
     '<span class="scroll-dir">'+(up?'▲':'▼')+'</span>'+chip(techIcon(cue.icon),cue.text,cue.n)+'</span>'
 }
 function canCycleInteraction(){
   return !g.paused&&!g.counter&&!g.view.counterLayout&&!g.reconnect&&g.p.hp>0&&
     !g.display&&!g.confirmBreak&&!g.p.gather&&!g.run?.exiting&&
     (g.run||g.guest||g.tool!=='hammer'&&g.tool!=='carry')
 }
 function cycleInteraction(direction){
   if(!canCycleInteraction())return false;
   if(g.interactionChoice(direction).count<2)return false;
   refresh=0;
   return true
 }
 function update(dt){
   if(g.view.craftSigns?.length||craftFlags?.childElementCount)updateCraftFlags();
   if(g.counter&&!inRange())return open('');
   if(g.counter){
     if(page==='market'&&marketDay!==s.day)render();
     const pins=g.view.counterLayout;
     if(pins&&ui.style){
       const show=Math.min(1,Math.max(0,(pins.amount-.57)/.4));
       ui.style.setProperty('--trade-in',show);
       ui.style.setProperty('--speaker-x',pins.x*100+'vw');
       ui.style.setProperty('--speaker-top',pins.head*100+'dvh');
       ui.style.setProperty('--pin-x',pins.left*100+'vw');
       ui.style.setProperty('--pin-y',pins.top*100+'dvh');
       ui.style.setProperty('--pin-width',pins.span*100+'vw');
       ui.inert=show<.65
     }
   }
   if(page==='bag'||page==='search')packUI.update(dt);
   if(boards[page]){previewTime+=dt;drawPattern()}
   if(page==='newLook')roster.drawImport(dt);
   if(page==='skins'){fitting.elapsed+=Math.min(.05,dt);drawModel()}
   const {p,w,run:r}=g;
   const boss=r?.below&&Combat.frostEye(r.c),charge=boss?.charge;
   // Keep the tell on the combat clock, independent of the slower inventory refresh.
   if(charge)$('bossCast').style.transform='scaleX('+(1-charge.left/charge.total)+')';
   refresh-=dt;
   if(refresh>0&&bar){
     story?.position();
     if(miniTurn!==Iso.turn){miniTurn=Iso.turn;Mini.draw($('mini').querySelector('canvas'),g)}
     return
   }
   miniTurn=Iso.turn;refresh=.09;
   if(!s.story&&!page&&!g.run&&!g.guest&&story)open('arrival');
   journal?.update();telephone?.update();
   if(page==='craft'&&craftTimer!==null){
     const now=Date.now();
     for(const t of ui.querySelectorAll('[data-deadline]'))setText(t,Math.max(0,Math.ceil((t.dataset.deadline-now)/1000))+' 秒')
   }
   showBoss(boss);
   if(page==='search'&&(!g.container||p.hp<=0))open('');
   if(page==='bag'||page==='search')packUI.refresh();
   meter('hp',p.hp,p.maxHp);meter('en',p.energy,100);
   meter('mana',Math.floor(p.mana),World.mana.max);
   const minute=Math.floor(g.s.minute),p2=n=>String(n).padStart(2,'0');
   const clock=$('clock'),weather=World.weather(g.s,w.theme);
   setText(clock.querySelector('b'),'第 '+g.s.day+' 天 · '+weather.name);
   setText(clock.querySelector('time'),p2(Math.floor(minute/60))+':'+p2(minute%60));
   const light=clock.querySelector('img'),src=Icons.url(Vision.daylight(minute)<.5?'moon':'sun');
   if(light.src!==src)light.src=src;
   clock.title=weather.visibility===1?weather.name:w.home?(weather.rain>=.1?'雨水自动浇灌已播种的农田':weather.fog?'浓雾降低室外能见度':weather.name):
     '室外远程辅助瞄准和敌人警戒距离为平时的 '+Math.round(weather.visibility*100)+'%';
   const station=w.roomAt?.(p.x,p.z)||w.houseAt?.(p.x,p.z);
   setText($('mini').querySelector('span'),station?floorName(station):r?w.map.name:g.guest?'好友小岛':'潮生岛');
   Mini.draw($('mini').querySelector('canvas'),g);
   if(page==='map'&&$('atlas'))drawAtlas();
   if(avatar!==g.mySkin){let c=$('portrait').querySelector('canvas'),ctx=c.getContext('2d');ctx.clearRect(0,0,36,36);Skins.draw(ctx,g.mySkin,18,38,{time:1,scale:.88,pitch:.27,dx:.27,dy:1});avatar=g.mySkin}
   const supplies=!r&&!g.guest&&World.materials(s);
   updateHotbar(supplies);
   $('sail').hidden=!!r||g.guest;$('tools').querySelector('i').className=Net.state.requests.length||Net.state.visits.length?'on':'';
   const {o,index,count,previous,next}=g.interactionChoice(),carrying=!r&&!g.guest&&g.tool==='carry';
   const offset=g.view.carryShift||0,prompt=$('prompt');
   prompt.classList.toggle('indoors',!!station&&!g.display);
   prompt.classList.toggle('display-guide',!!g.display);
   prompt.classList.toggle('carry-guide',carrying);
   prompt.style.marginTop=(offset*100)+'vh';
   let hint='',label='';
   if(p.hp<=0)hint=chip('med','等待救援');
   else if(r&&p.gather){
     const a=p.gather;
     label='采集'+db[a.kind]+' · 耐久 '+a.durability+'/'+Inventory.spec.collector.maxDurability;
     hint=chip('collector',label)+'<span class="gather-progress"><i style="width:'+Math.round(a.progress*100)+'%"></i></span>'+
       (touch?.matches?'再按取消':'<kbd>F</kbd>取消')
   }
   else if(r?.exiting)hint=chip('exit','撤离中',+Math.max(0,r.timer).toFixed(1),'秒');
   else if(g.confirmBreak)hint=chip('warning','再点拆除',Math.ceil(g.confirmBreak.until-g.t),'秒');
   else if(g.display){
     const {k,dropOnly}=g.display;
     const verb=k==='block'?'贴面放置':'放置'+db[k];
     const remaining=k==='block'&&supplies?World.available(s,k,supplies):s.bag[k];
     if(dropOnly)label=db[k]+(touch?.matches?' · 点下方按钮丢下':' · 左键攻击 · 右键丢下 · Esc 或 F 取消');
     else label=(touch?.matches?(k==='block'?'点方块':'点空地'):'左键')+verb+' · 剩余 '+remaining+
       (touch?.matches?' · 点取消退出':' · 右键丢下 · Esc 退出');
     hint=chip(k,label)
   }
   else if(!buildBar.hidden)label=g.build?'点击地面建造'+db[g.build]:'选择建造项目';
   else if(carrying){if(offset<=.16)hint=chip(g.carry?.kind==='display'?g.carry.o.k:'carry',g.carry?'放下':'拿起')}
   else if(o&&(r||!g.guest||World.isHomeDoor(o.kind))){
     const cue=promptCue(o,boss);
     label=cue.label;
     hint=(cue.locked||touch?.matches&&o.kind!=='display'?'':'<kbd>F</kbd>')+chip(techIcon(cue.icon),cue.text,cue.n)
   }
   g.interactionMarker=null;
   if(o&&count>1&&canCycleInteraction()){
     g.interactionMarker=o.drop||o.target||o;
     const above=promptCue(previous,boss),below=promptCue(next,boss);
     label+='，第 '+(index+1)+' 个，共 '+count+' 个，上滚切换到'+above.label+'，下滚切换到'+below.label;
     hint=neighborHint(above,true)+hint+'<span class="interact-cycle">滚轮 <b>'+(index+1)+'/'+count+'</b></span>'+neighborHint(below,false)
   }
   if(label)prompt.setAttribute('aria-label',label);else prompt.removeAttribute('aria-label');
   if(hint!==lastHint){prompt.innerHTML=hint;lastHint=hint}
   let status='';
   if(r){
     status=chip('bag','搜获',Object.values(r.loot).reduce((a,b)=>a+b,0))+packUI.weaponStatus();
     const equipped=World.armory[s.weapon];
     if(s.weapon==='anchor'){
       const swing=r.c.hands[Number(!!g.guest)].swing;
       status+=chip('bolt',swing?.spent?'体力耗尽 · 松手掷出':swing?'旋转中 · 松手掷出':'按住旋转')
     }
     if(equipped?.branch==='弓弩'){
       const count=k=>(s.bag[k]||0)+(r.loot[k]||0);
       const arrow=World.arrowOrder.find(k=>count(k));
       const total=World.arrowOrder.reduce((n,k)=>n+count(k),0);
       if(equipped.pellets>1)status+=total<equipped.pellets?chip('warning','箭矢不足',total,'/'+equipped.pellets):chip(arrow,'箭矢',total);
       else status+=total?chip(arrow,db[arrow],count(arrow)):chip('warning','没有箭矢');
       const draw=r.c.hands[Number(!!g.guest)].charge;
       if(draw)status+=draw.level===1?chip(s.weapon,'蓄满 · 松开发射'):chip(s.weapon,'蓄力',Math.floor(draw.level*100),'%')
     }
     const round=equipped?.ammo==='ammo'&&(s.bag.armorRound||r.loot.armorRound)?'armorRound':equipped?.ammo;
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
     for(const k of ['stimulant','adrenaline'])if(p[k]>0)status+=chip(k,db[k],Math.ceil(p[k]),'秒');
     if(!r.below&&r.airdrop)status+=chip('flare','空投',Math.ceil(r.airdrop.left),'秒');
     if(!r.below&&r.beacon)status+=chip('beacon','临时撤离',Math.ceil(r.beacon.left),'秒');
     if(p.stoneSkin>0)status+=chip('stoneSkin','石肤',Math.ceil(p.stoneSkin),'秒');
     if(r.below){
       if(w.map.id==='quarantine')status+=r.signals<2?chip('monitor','授权',r.signals,'/2'):boss?chip('lock','中央收容区'):chip('exit','东北逃生舱已开放');
       else if(r.loot.weatherLog)status+=chip('lift','返回地面');
       else if(r.signals<2)status+=chip('monitor','信号',r.signals,'/2');
       else if(!boss)status+=chip('weatherLog','取走风暴档案');
       else if($('boss').hidden)status+=chip('weatherLog','北侧档案库')
     }
     else if(r.allies.length)for(const a of r.allies)status+=chip('heart',g.residentName(a.characterId),Math.ceil(a.hp));
     else if(!station)status+=chip('exit','绿圈撤离')
   }
   if(p.poisonTicks)status+=chip('poisonPotion','中毒',p.poisonTicks,'秒');
   if(g.peer)status+=chip('people','队友',r?Math.max(0,Math.ceil(g.peer.hp)):null);
   if(status!==lastStatus){$('target').innerHTML=status;lastStatus=status}
   story?.update(o)
 }
 let lastHint='',lastStatus='';
 g.menu=(next,facility)=>{
   if(next==='house'&&facility?.kind==='tower'&&g.has('cabin'))return openIsland();
   open(next==='cabin'?'house':productionTrees.includes(next)?'craft':next,facility)
 };
 g.notice=notice;g.dirty=network=>{
   bar='';
   if(!network)return;
   if(page==='net')render();
   if(page==='arrival'){
     const input=$('castName'),focused=input&&document.activeElement===input;
     render();
     if(input&&$('castName')){
       const current=$('castName');current.value=input.value;
       if(focused){current.focus();current.setSelectionRange(input.selectionStart,input.selectionEnd)}
     }
   }
 };
 return {open,slot,pick,cycleInteraction,toggleGestures,chooseGesture,closeGestures,update,updateHotbar,notice,advanceTalk,rotate:packUI.rotate,get page(){return page}}
};
