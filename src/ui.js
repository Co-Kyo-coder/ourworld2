window.Interface=(g,clearInput)=>{
 const $=id=>document.getElementById(id),s=g.own,ui=$('panel'),veil=$('veil'),{db,recipes}=World;
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const ico=k=>`<img draggable="false" src="${Icons.url(k)}">`;
 const btn=(text,go,cls='',disabled=false)=>`<button class="btn ${cls}" data-go="${go}" ${disabled?'disabled':''}>${text}</button>`;
 const tab=id=>`<button class="tab ${page===id?'selected':''}" aria-pressed="${page===id}" data-go="${id}">${ico(icon[id])}${title[id]}</button>`;
 const title={search:'搜刮物资',bag:'个人装备',house:'岛屿管理',craft:'制作',skins:'外观管理',friends:'角色库',newLook:'导入角色',sail:'选择航线',map:'区域地图',journal:'行动记录',help:'航行手册',net:'联机好友',result:'航行记录',leave:'放弃本次行动',settings:'设置与存档',restore:'恢复岛屿存档',clearSave:'清空存档'};
 const icon={search:'search',bag:'bag',house:'house',craft:'hammer',skins:'shirt',friends:'people',newLook:'shirt',sail:'ship',map:'map',journal:'book',help:'book',net:'people',result:'map',leave:'ship',settings:'gear',restore:'house',clearSave:'gear'};
 const {trees,skills,productionTrees,directProduction}=World;
 Object.assign(title,{tower:'灯塔 · 航线科技树',arrival:'潮生岛',gift:'海岛电话',quests:'任务册',phone:'海岛电话',calling:'海岛电话'});
 Object.assign(icon,{tower:'map',arrival:'ship',gift:'phone',quests:'book',phone:'phone',calling:'phone'});
 title.paper='拾得的纸页';title.folio='回忆录';icon.paper='book';icon.folio='memoir';
 title.summoner='怪物召唤器';icon.summoner='monitor';
 if(g.bindings){title.bindings='按键绑定';icon.bindings='brassKey'}
 title.market=db.market;icon.market='coin';
 title.loadoutStation=db.loadoutStation;icon.loadoutStation='loadoutStation';
 for(const k of ['slotMachine','roulette','grassNest']){title[k]=db[k];icon[k]=k}
 title.kitchen='海岛厨房';
 let kitchen,loadout,casino;
 for(const k of Object.keys(directProduction))icon[k]=k;
 title.talk='交谈';title.meet='居民互动';
 let lines=[],line=0;
 for(const [k,tree] of Object.entries(trees)){
   title[k]=db[k]+' · '+tree.name+'科技树';icon[k]=tree.icon
 }
 const row=html=>'<div class="row">'+html+'</div>';
 const list=(d,f)=>Object.keys(d).map(f).join('');
 const itemText=(k,label,i)=>{
   if(Inventory.preparedFood(k))return label;
   if(i?.quality==null&&Inventory.graded(k)&&!World.exclusiveWeapon(k))
     return World.weapons.includes(k)?'<span title="'+Inventory.qualityLabel(k)+'">'+label+'</span>':label;
   const q=Inventory.quality(k,i);
   return q?`<span class="item-name" title="${Inventory.qualityLabel(k,i)}" style="color:${q.color}">${label}</span>`:label
 };
 const gather=(bag)=>'<div class="items">'+(list(bag,k=>bag[k]?`<div class="item">${ico(k)}<span>${itemText(k,db[k])}<small>× ${bag[k]}</small></span></div>`:'')||'<p>暂无物品</p>')+'</div>';
 const keyHint=text=>g.bindings?.hint?.(text)??text;
 const hot=key=>key==='WASD'?keyHint(key):key?.length===1?g.bindings?.slot?.(key)??key:g.bindings?.label(key)??key;
 const keyFor=tool=>hot(Inventory.homeKey(s,tool));
 let stock;
 const materials=()=>stock??=World.materials(s);
 const afford=cost=>World.afford(s,cost,materials());
 const price=(obj,stored=materials())=>list(obj,k=>{
   const n=World.available(s,k,stored);
   return `<span title="随身 ${World.carriedMaterial(s,k)} · 仓库 ${stored[k]||0}" style="color:${n>=obj[k]?'#b1d9c9':'#ffab83'}">${db[k]} ${n}/${obj[k]}</span>`
 }).replaceAll('</span><span','</span> · <span');
 const jobIcons={farm:'seed',craft:'hammer',trade:'coin'};
 const farmHelp='种地的居民会从仓库取出种子，自动播种、浇水，收获后把作物存回仓库。';
 const canvasName=(i,name=g.skin(i).name)=>`<canvas width="40" height="40" data-skin="${i}"></canvas>${esc(name)}`;
 let page='',saved=null,avatar=-1,refresh=0,miniTurn=-1,localMap=false,destination=0;
 document.querySelectorAll('[data-icon]').forEach(n=>n.src=Icons.url(n.dataset.icon));
 document.querySelectorAll('[data-texture]').forEach(n=>n.style.setProperty('--texture','url('+Icons.url(n.dataset.texture)+')'));
 const touch=window.matchMedia?.('(pointer:coarse)');
 const fishingGuide=()=>((!touch?.matches&&studied('fishingRod'))?'按 '+keyFor('fishingRod')+' 选鱼竿，':'从家园工具栏选鱼竿，')+
   (touch?.matches?'点水面抛竿。鱼上钩后，直接多次点按浮标收线。':
     '左键点击水面抛竿。鱼上钩后，移动鼠标，让水面上的圆圈套住浮标，多次点击左键收线。');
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
   if(g.inputLocked||g.reconnect||g.p.hp<=0)return;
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
   if(cue.transcript===true)return '<span class="transcript">'+esc(t)+'</span>';
   const entries=Object.entries(cue).slice(0,6);
   if(!brief&&entries.length&&entries.every(([k,n])=>Number.isFinite(n)&&n>0&&Object.hasOwn(db,k))){
     return entries.map(([k,n])=>chip(k,db[k]+' ×',n)).join('')
   }
   if(Number.isFinite(cue.thermometer)){
     return Object.entries(units).map(([k,unit])=>chip(k,'',cue[k],unit)).join('')
   }
   const caption=brief||String(t).split(/[，。！]/,1)[0];
   const icon=entries[0]?.[0]||'book';
   return chip(icon,caption)
 }
 function notice(t,cue={warning:null},brief){
   if(t&&recent[0]!==t){recent.unshift(String(t));if(recent.length>30)recent.pop()}
   if(cue==null||typeof cue!=='object')return;
   // Show the finished batch under the button so a toast won't cover it on phones.
   if(page==='craft'&&Object.keys(cue).some(k=>cue[k]>0&&Object.hasOwn(World.plans,k))){craftReceipt=t;return}
   const el=document.createElement('div'),toasts=$('toasts');
   if(cue.transcript===true)toasts.querySelector?.('.transcript')?.parentElement.remove();
   el.setAttribute('aria-label',t);el.innerHTML=feedback(t,cue,brief);
   toasts.append(el);while(toasts.children.length>3)toasts.firstChild.remove();
   setTimeout(()=>el.remove(),cue.transcript===true?Math.min(12000,3500+t.length*125):cue.thermometer!=null?3900:Math.min(5500,2200+Math.max(0,(brief||t||'').length-12)*80))
 }
 const packUI=PackUI(g,ui,{ico,btn,render,notice,esc,openIsland});
 const chat=window.ChatUI?.(g,()=>{clearInput?.();closeGestures()});
 const tools={btn,ico,esc,open,render,notice,godButton,page:()=>page};
 if(g.canGodMode())$('storyTools')?.insertAdjacentHTML('beforeend',godButton());
 function refreshKeyLabels(){
   if(!g.bindings)return;
   for(const button of document.querySelectorAll('#hud [data-hotkey]')){
     const key=g.bindings.label(button.dataset.hotkey);
     const name=button.dataset.keyName??=button.getAttribute('aria-label').split(' ')[0];
     button.setAttribute('aria-label',name+' '+key);
     const cap=button.querySelector('kbd');
     if(cap)cap.textContent=key;
     if(button.id==='use')button.textContent=key
   }
   for(const button of document.querySelectorAll('#storyTools .god-switch')){
     button.title='上帝模式 · '+hot('F8');
     button.querySelector('kbd').textContent=hot('F8')
   }
 }
 refreshKeyLabels();
 let giftBelow=false;
 const story=window.StoryUI?.(g,{...tools,depart:()=>{
   if(waitingForLink())return open('net');
   if(!giftBelow)return g.start(Maps[destination]);
   if(!g.canTravelAll())return open('sail');
   g.startBelow(Maps[destination])
 }});
 const journal=window.QuestUI?.(g,tools),telephone=window.PhoneUI?.(g,tools);
 let management='jobs',jobFocus,siteRefreshAt=Infinity;
 let editingName=null;
 const herbalistName=()=>esc(g.residentName(World.herbalist));
 const effectDescription=e=>e.type==='stock'?
   '值守'+(e.station==='market'?'普通贸易站':db[e.station])+'时，每天有 '+e.chance*100+'% 概率上架'+db[e.item]+'。':'';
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
   const pet=page==='grassNest';
   return editingName===c.id?`<div class="resident-edit">
     <input id="residentName" aria-label="${pet?'宠物':'角色'}名字" value="${esc(c.name)}" maxlength="12" autocomplete="off">
     ${btn('保存','saveName')}${btn('取消','cancelName','muted')}</div>`:
     `<div class="resident-name">${esc(c.name)}${btn('改名',(pet?'renamePet:':'renameResident:')+c.id,'muted')}${status?'<small>'+status+'</small>':''}</div>`
 }
 const roster=Roster(g,{esc,ico,btn,row,open,page:()=>page,render,notice,wardrobe,download,editor});
 // Both the cabin and the conversation bubble use the same physical posts.
 // Keep market and worksite IDs separate, even when both start at 1.
 function jobPosts(){
   const shops=World.markets(s),sites=World.worksites(s);
   const posts=shops.map(o=>({o,worker:World.trader(s,o),icon:'coin',
     code:shops.length>1?'trade:'+o.stall:'trade',label:db[o.kind]+(shops.length>1?' #'+o.stall:'')}));
   for(const o of sites)posts.push({o,worker:World.siteWorker(s,o),icon:o.kind,
     code:o.kind+':'+o.site,label:db[o.kind]+' #'+o.site});
   const focus=posts.findIndex(p=>p.o===jobFocus);
   if(focus>0)posts.unshift(posts.splice(focus,1)[0]);
   return {shops,sites,posts}
 }
 function jobChoices(f,j,{shops,posts}){
   const general=Object.entries(World.jobs).filter(([job])=>!World.isWorksite(job)&&(job!=='trade'||!shops.length));
   return general.map(([job,label])=>
     '<button data-go="worker:'+j+':'+job+'" aria-pressed="'+(f.job===job)+'">'+ico(jobIcons[job])+label+'</button>').join('')+
     posts.map(({o,worker,code,label,icon})=>{
       const hint=label+'（'+o.x+'，'+o.z+'）· '+(worker?esc(g.residentName(worker.id)):'空岗');
       return '<button class="post'+(o===jobFocus?' focus-post':'')+(World.isWorksite(o.kind)?' site-choice':'')+'" data-go="worker:'+j+':'+code+'" aria-pressed="'+(worker===f)+'" title="'+hint+'" '+(worker&&worker!==f?'disabled':'')+'>'+ico(icon)+label+'</button>'
     }).join('')
 }
 const siteChance=World.siteBonusChance*100+'%';
 const siteDrops=kind=>Object.entries(World.worksiteRecipes[kind].bonuses).map(([id,weight])=>db[id]+' '+weight+'%').join('、');
 const returnTime=ms=>ms>0?'距返程 '+expansionTime(ms):'已返程';
 function siteStock(o,worker){
   const now=Date.now(),{goods,full,remaining,count}=World.siteState(o,now),next=now+remaining;
   if(worker&&!full&&remaining>0)siteRefreshAt=Math.min(siteRefreshAt,next);
   const items=keys=>keys.filter(k=>goods[k]>0).map(k=>'<span style="display:inline-block">'+db[k]+' ×'+goods[k]+'</span>').join('　');
   if(o.kind==='expeditionPost'){
     const status=full?'<strong class="vacant">已满，暂停远征</strong>':!worker?'暂停远征，请安排 1 人驻扎':
       '<span data-return-at="'+next+'">'+returnTime(remaining)+'</span>';
     const cargo=Object.keys(goods);
     return (worker?' 驻扎':'')+' · '+status+' · 待领取 '+count+'/'+World.expeditionCapacity+' 批'+
       (count?' · 到招募站按 '+hot('F')+' 领取<details class="post-cargo"'+(count===1?' open':'')+'>'+
         '<summary>物资清单 · '+cargo.length+' 种</summary>'+items(cargo)+'</details>':'')
   }
   const {main,bonuses}=World.worksiteRecipes[o.kind],extras=items(Object.keys(bonuses));
   return ' · '+db[main]+' '+(goods[main]||0)+'/'+World.siteCapacity+(full?' · 已满':'')+(extras?'<br>'+extras:'')
 }
 function characters(section){
   const card=(i,buttons,active=false,status='',effects='')=>{
     const label=editor(s.characters[i],status);
     return `<div class="avatar ${active?'active':''}">${canvasName(i,'')}${label}<div>${buttons}</div>${effects}</div>`
   };
   const group=items=>'<div class="avatars">'+items.join('')+'</div>';
   siteRefreshAt=Infinity;
   const jobsHere=jobPosts(),{shops,sites,posts}=jobsHere;
   const staffed=shops.filter(o=>World.trader(s,o)).length,farmers=World.jobCount(s,'farm');
   const residents=s.friends.map((f,j)=>{
     const post=posts.find(p=>p.worker===f),choices=jobChoices(f,j,jobsHere);
     const status=post?.label||(f.job==='trade'?'等候空岗':World.jobs[f.job]||'待安排');
     return card(f.id,`<div class="job-choices" role="group" aria-label="${esc(g.residentName(f.id))}的工作">${choices}</div>`,false,status,jobEffects(f,post?.o))
   });
   const roster=posts.map(({o,worker,label})=>{
     const stock=World.isWorksite(o.kind)?siteStock(o,worker):'';
     return '<section class="'+(worker?'':'vacant')+'">'+label+'（'+o.x+'，'+o.z+'）· '+(worker?esc(g.residentName(worker.id)):'空岗')+stock+'</section>'
   }).join('');
   const waiting=!World.hasHerbalist(s);
   const jobs=residents.length?`<div class="work-list">
     <div class="work-summary" role="status"><span>种地 ${farmers} 人</span><span>制作速度 +${World.craftBonus(s)}%</span>
       <span class="${staffed&&staffed===shops.length?'':'vacant'}">${!shops.length?'贸易站未建造':shops.length===1?(staffed?'贸易站营业中':'贸易站无人管理'):'营业 '+staffed+' / '+shops.length}</span></div>
     ${roster?'<div class="work-summary roster">'+roster+'</div>':''}${residents.join('')}
     <p>点选岗位安排工作，再点一次可撤下。${farmHelp}${farmers&&!g.has('warehouse')?'还没建仓库，目前只能浇水。':''}每安排 1 人制作，制作速度提高 ${World.craftBonusPerWorker}%。每座贸易站各需 1 人值守。${sites.length?'每座生产场地安排 1 人，离线也会工作。到现场按 '+hot('F')+' 领取产物。':''}换人时先撤下原来的居民。</p>
     </div>`:
     '<div class="first-rescue"><div>'+canvasName(World.herbalist,g.residentName(World.herbalist))+'</div>'+
     '<div><strong>还没有常住岛民</strong><p>前往雪松哨站，在曙光港西侧找到'+herbalistName()+'。护送回岛后，就能安排工作。'+
     (jobFocus?.kind==='expeditionPost'?'远征招募站空岗时暂停远征，需要安排 1 人驻扎。':'贸易站需要有人管理才能营业。')+'</p>'+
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
     '<p>'+keyHint(rescueTip)+'</p></div><div class="candidates">'+
     (available.length?'<h2>可加入待救名单</h2>'+group(available):'')+'</div>'
 }
 const indoorCabin=()=>g.w.cabinAt?.(g.p.x,g.p.z,g.p.y);
 const islandCabin=()=>indoorCabin()||g.w.objects.find(o=>World.isCabin(o.kind));
 function manageIsland(){
   const jobs=management==='jobs';
   return `<div class="homestead"><section class="island-home">${miniature(islandCabin()?.kind||'cabin')}
     <strong>潮生岛 · ${s.level} 级</strong><small>撤离 ${s.returned} 次　收成 ${s.crops} 次${s.expansionEnd?'<br><span id="expansionStatus">'+expansionStatus(s.expansionEnd-Date.now())+'</span>':''}</small>
     <div class="island-tools">${btn(ico('moon')+'休息到清晨','sleep')}${btn(ico('pin')+'返回岛心','home')}${btn(ico('book')+'行动记录','journal')}</div>
     </section><section><div class="tabs">
       <button class="tab" aria-pressed="${jobs}" data-go="manage:jobs">安排工作　${s.friends.length}</button>
       <button class="tab" aria-pressed="${!jobs}" data-go="manage:rescue">居民救援　${s.queue.length+Number(!World.hasHerbalist(s))}</button>
     </div>${characters(management)}</section></div>`+
     (g.has('cabin')?'':'<p>按 '+keyFor('hammer')+' 在「建筑」中重建木屋，即可继续研究岛屿科技。</p>')
 }
 // Locations are in sixths of the board. Only discovered nodes contribute edges and rows.
 const crafts={
   furnace:[1.5,0],stoneArrow:[4.5,0],collector:[.5,0],ironArrow:[3,0],
   knife:[.5,1],sword:[1.75,1],torch:[3,1],bow:[4.25,1],crossbow:[5.4,1],
   saber:[1.75,2],longbow:[3.5,2],fiber:[4.5,2],
   rapier:[.5,3],greatsword:[1.5,3],wildCrossbow:[4,3],fanbow:[5,3],
   dagger:[1,4],spear:[2,4],glaive:[3,4],trident:[4,4],halberd:[5,4],
   mace:[1.5,5],maul:[2.5,5],greataxe:[3.5,5],anchor:[4.5,5]
 };
 const firearms={
   powder:[3,0],ammo:[3,1],
   gun:[1,2],carbine:[3,2],shell:[5,2],rifle:[3,3],shotgun:[5,3]
 };
 const protection={ironHelmet:[1.5,0],ironArmor:[4.5,0],steelHelmet:[1.5,1],steelArmor:[4.5,1],
   reefHelmet:[.8,2],giltHelmet:[2.2,2],reefArmor:[3.8,2],giltArmor:[5.2,2]};
 const routeWeapons={timberAxe:[1.5,0],windBow:[4.5,0],reefSpear:[1.5,1],giltSaber:[4.5,1]};
 const smithRoutes={'工艺树':crafts,'防具':protection,'二阶段武器':routeWeapons};
 const secondFirearms={giltRound:[2,0],giltShell:[5,0],giltPistol:[1,1],patrolRifle:[3,1],reefShotgun:[5,1]};
 const factoryRoutes={'火器':firearms,'二阶段火器':secondFirearms};
 const arcana={
   book:[1.5,0],magicBook:[4.5,0],fireball:[1.5,1],castingUnit:[4.5,1],
   frost:[1.5,2],staff:[4.5,2],gust:[1.5,3],lightning:[4.5,3]
 };
 const support={wisp:true,sentinel:true,mend:true,barrier:true,slime:true,haste:true,refresh:true};
 const magicRoutes={'法器与攻击':arcana,'召唤与支援':support};
 const accessoryNodes=Object.fromEntries(Object.keys(World.accessories).map(k=>[k,true]));
 // Short branches use the same layout as weapon research, with their
 // children spaced evenly on the row following the parent.
 function branchLayout(kind){
   const ids=Object.keys(trees[kind].nodes),layout={};
   let row=0;
   for(const root of ids.filter(k=>!skills[k].requires)){
     layout[root]=[3,row++];
     const children=ids.filter(k=>skills[k].requires===root);
     children.forEach((k,i)=>{layout[k]=[(i+.5)*6/children.length,row]});
     row++
   }
   return layout
 }
 const boards={
   smithy:smithRoutes,factory:factoryRoutes,enchant:magicRoutes,accessoryBench:{饰品配方:accessoryNodes},
   alchemy:{药水配方:branchLayout('alchemy')},gym:{练体:branchLayout('gym')},
   workshop:{家园工具:{...branchLayout('workshop'),fishingRod:[5,0]}}
 };
 let routes=smithRoutes;
 const routeFor=k=>Object.keys(routes).find(key=>routes[key][k]);
 let forgeGroup='工艺树',pattern='furnace',previewTime=0;
 const studied=k=>World.knows(s,k);
 const revealed=k=>World.visibleSkill(s,k);
 const techIcon=k=>k==='furnace'&&!World.knows(g.s,k)?'coldFurnace':k;
 // Use the same node, diagram and inspection pane for all research stations.
 // Diagrams use 600 units across and 100 per row, independent of screen size.
 function treeButton({action,selected,name,label=name,art,state,known,locked,ready,pending,rank,x,y,rows,style='',cls='',hint='',describedBy=''}){
   const mark=known?(rank?'+'+rank:'✓'):locked?ico('lock'):ready?'＋':pending?'':'·';
   return `<button class="pattern ${known?'lit':locked?'locked':'open'} ${cls}" data-go="${action}"
     ${hint?'title="'+esc(hint)+'"':''}${describedBy?' aria-describedby="'+esc(describedBy)+'"':''} aria-label="${esc(name)} · ${esc(state)}" aria-pressed="${selected}"
     style="left:${x/6}%;top:${y/rows}%;${style}">${art}<span>${esc(label)}</span><b>${mark}</b></button>`
 }
 const treePath=(d,lit)=>'<path class="'+(lit?'lit':'')+'" d="'+d+'"/>';
 function treeDetails(art,name,state,content){
   return `<aside class="forge-detail"><div class="forge-art">${art}</div>
     <div class="forge-copy"><div class="row spread"><strong>${esc(name)}</strong><small>${esc(state)}</small></div>
     ${content}</div></aside>`
 }
 function treeView({heading,count,rows,paths,cards,wide=false,legend,hint='',detail,cls=''}){
   return `<div class="forge ${cls}"><div class="forge-board">
     <div class="tabs">${heading}<small>${count}</small></div>
     <div class="forge-map${wide?' wide':''}" style="--rows:${rows}">
       <svg viewBox="0 0 600 ${rows*100}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>
       ${cards}</div>
     <div class="forge-key">${legend.map(text=>'<span>'+text+'</span>').join('')}</div>
     ${hint?'<p class="sub">'+hint+'</p>':''}</div>${detail}</div>`
 }
 const skillName=k=>db[k]||skills[k].name;
 const visibleNode=k=>page==='workshop'||revealed(k);
 function skillState(k){
   const training=World.gymTraining(s,k);
   if(training){
     const {level,cost,coins}=training;
     const ready=!!cost&&s.coins>=coins&&afford(cost);
     const state=!cost?'已满级':s.coins<coins?'金币不足':!ready?'缺材料':level?'可升级':'可学习';
     return {known:!cost,ready,state,training}
   }
   const known=studied(k),locked=!known&&!revealed(k),ready=!known&&!locked&&afford(skills[k].cost);
   const state=known?'已学习':locked?World.missingSkill(s,k):ready?'可学习':'缺材料';
   return {known,locked,ready,state}
 }
 function patternButton(k,x,y,rows){
   const progress=skillState(k),ignite=k==='furnace'&&progress.ready,training=progress.training;
   const name=training?skillName(k)+' '+training.level+'/'+World.maxGymLevel:skillName(k);
   return treeButton({...progress,action:(ignite?'learn:':'pattern:')+k,selected:pattern===k,
     name,label:k==='collector'?'采集装置':name,cls:page==='workshop'&&!skills[k].requires?'root':'',art:ico(techIcon(skills[k].icon||k)),
     rank:World.forgeLevel(s,k),x,y,rows,hint:ignite?'点火升级 · '+World.names(skills[k].cost):''})
 }
 function forgeTree(layout,nodes){
   const guns=layout===firearms,magic=page==='enchant',branches=layout===support||layout===accessoryNodes;
   const shown=k=>nodes.includes(k);
   if(branches){
     // Scrolls and independent plans only take a slot after learning.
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
       if(!shown(p))continue;
       const [u,parentLevel]=layout[p],v=levels.indexOf(parentLevel),mid=(v+1)*100;
       const d=p==='furnace'&&level>=4?'V'+mid+' H4 V'+y*100+' H'+x*100+' V'+(y+.5)*100:
         y===v?'H'+x*100:'V'+mid+' H'+x*100+' V'+(y+.5)*100;
       paths+=treePath('M'+u*100+' '+(v+.5)*100+' '+d,studied(p))
     }
     cards+=patternButton(k,x*100,(y+.5)*100,rows)
   }
   function symbol(x,y,text){
     return '<i style="left:'+x+'%;top:'+y/rows+'%" aria-hidden="true">'+text+'</i>'
   }
   let markers='';
   if(shown('book')&&shown('magicBook'))markers+=symbol(50,50,'→');
   if(shown('ironArrow'))markers+=symbol(37.5,50,'→')+symbol(62.5,50,'←');
   if(shown('fiber')&&skills.fiber.anyOf.every(studied))markers+=symbol(75,200,'或');
   if(shown('longbow')&&shown('fiber')&&studied('fiber'))markers+=symbol(70.83,(levels.indexOf(2)+.5)*100,'←');
   return {rows,paths,cards:markers+cards,wide:page==='factory'||magic||branches||layout===protection||page==='gym'||page==='alchemy'}
 }
 function weaponInfo(k){
   if(k==='med')return '药量 '+World.salve.capacity;
   if(k==='poisonPotion')return '每次投掷消耗 1 瓶';
   if(World.isAccessory(k))return '';
   const max=Inventory.spec[k]?.maxDurability;
   if(Inventory.gearSlot(k))return '基础耐久 '+max+' · 随机品质';
   if(Inventory.spec[k]?.group==='weapon'){
     const wear=World.isKnife(k)?'每次投出消耗 1 把':'基础耐久 '+max;
     return Inventory.qualityLabel(k)+' · '+wear+(k==='torch'?' · '+Inventory.spec[k].description:'')
   }
   return max?'耐久 '+max:''
 }
 function upgradePanel(k){
   if(!World.canForge(k)||!studied(k))return '';
   const level=World.forgeLevel(s,k),cost=World.upgradeCost(s,k);
   const before=Inventory.qualityChances(level),after=Inventory.qualityChances(level+1);
   return `<div class="recipe-upgrade">
     <strong>配方强化 +${level} / ${World.maxForgeLevel}</strong>
     <div class="forge-odds">${before.map((p,i)=>`<span style="color:${Inventory.qualities[i].color}">${Inventory.qualities[i].name}<br>${p}%${cost?'<br><span class="next-odds">'+after[i]+'%</span>':''}</span>`).join('')}</div>
     ${cost?btn('强化至 +'+(level+1)+'　'+cost+' 金币','upgradeRecipe:'+k,'primary',s.coins<cost):'<strong>已强化至上限</strong>'}
     <small>${cost?'下排为强化后的概率。':''}只影响此后制作的${db[k]}。</small></div>`
 }
 function gymDetail(k,{level,cost,coins},state,ready){
   const node=skills[k],pack=g.pack();
   const cap=node.stat==='hp'?World.health(s,pack):node.stat==='mana'?World.maxMana(pack,s):World.maxEnergy(pack,s);
   const steps=Array.from({length:World.maxGymLevel},(_,i)=>'<i class="'+(i<level?'done':i===level?'next':'')+'"></i>').join('');
   return treeDetails(ico(node.icon),node.name+' '+level+'/'+World.maxGymLevel,state,`
     <div class="gym-progress" aria-hidden="true">${steps}</div>
     <p>每级${node.effect}<br>当前上限 <b>${cap}</b>${cost?' → <b class="gym-next">'+(cap+node.gain)+'</b>':''}</p>
     ${cost?`<div class="forge-action"><small>${price(cost)}</small>
       ${btn('升至 '+(level+1)+' 级　'+coins+' 金币','learn:'+k,'primary',!ready)}</div>`:''}`)
 }
 function forgeDetail(k){
   const node=skills[k],a=World.armory[k],{known,state,ready,training}=skillState(k);
   if(training)return gymDetail(k,training,state,ready);
   const accessory=World.isAccessory(k);
   const direct=known&&(node.scroll||World.hidden.includes(k)||accessory);
   const parents=direct?[]:(node.anyOf||World.parents(k)).filter(revealed);
   const needs=parents.map(id=>skills[id].building!==page?'<span class="met">✓ '+db[skills[id].building]+' · '+skillName(id)+'</span>':'<button data-go="pattern:'+id+'" class="'+(studied(id)?'met':'')+'">'+(studied(id)?'✓ ':'○ ')+skillName(id)+'</button>').join(node.anyOf?' 或 ':' ＋ ');
   const stats=weaponInfo(k);
   const detail=a?(a.speed?'射程 ':World.attacks[k].spinThrow?'旋转半径 ':'距离 ')+a.reach+' 格':
     WeaponDamage.toxicArrow(k)?Inventory.spec[k].description:keyHint(node.effect);
   const info=accessory?World.accessories[k].description:detail+(stats?' · '+stats:'');
   const spell=Combat.magic[k],caster=World.casters.includes(k);
   const note=spell?'消耗 '+Combat.spellCost(k,g.pack())+' 魔力 · 间隔 '+spell.delay+' 秒':a?.branch==='弓弩'?'每次射击消耗 '+a.pellets+' 支箭，依次使用高爆箭、铁箭和石箭，同类优先使用附毒箭。'+(a.pellets>1?'可混用石箭，数量不足时无法齐射。':'无箭时无法射击。'):'';
   const learn=known?'':`<div class="forge-action"><small>${price(node.cost)}</small>${btn(k==='furnace'?'点火升级':'学习'+skillName(k),'learn:'+k,'primary',!ready)}</div>`;
   const art=a||caster||accessory||Inventory.gearSlot(k)||k==='furnace'||k==='sword'?'<canvas id="swing" width="144" height="120"></canvas>':ico(node.icon);
   return treeDetails(art,page==='alchemy'?node.name:skillName(k),known?'✓ 已学习':state,`
     ${packUI.itemTags(k)}
     ${packUI.damagePanel(k)}
     <p>${k==='furnace'&&known?'炉火已点燃。在「制作」页制作木炭和铁片。':info}${note?'<br>'+note:''}</p>
     <div class="forge-needs">${parents.length>1?'<small>'+(node.anyOf?'任选一项':'同时需要')+'</small> ':''}${needs||(direct?(spell?'已通过卷轴直接学会':'已通过图纸直接学会'):node.discovery?'采集解锁':'起始工艺')}${node.discovery&&!direct?'<p class="met">✓ 已获得'+db[node.discovery]+'</p>':''}</div>
     ${accessory?'<p class="sub">品质决定附加属性。白、绿、蓝、紫、金依次有 '+Inventory.affixCount.join('、')+' 条。金色随机翻倍一条，腐蚀涂层也可能翻倍。</p>':''}
     ${learn}${upgradePanel(k)}
     ${k==='saber'||k==='furnace'&&studied('blastFurnace')?'<p class="sub">高炉每炼 1 精钢消耗 1 木炭，铁矿和铁片共需 2 份。</p>':''}
     `)
 }
 function emptyAccessoryBench(){
   return '<div class="no-recipes">'+miniature('accessoryBench')+'<strong>尚未学习饰品配方</strong>'+
     '<p>搜到的饰品可直接穿戴。使用对应图纸后，即可在这里装配饰品、强化配方。</p></div>'
 }
 function forge(){
   routes=boards[page];
   const visible=Object.keys(trees[page].nodes).filter(visibleNode);
   if(!visible.length&&page==='accessoryBench')return emptyAccessoryBench();
   if(!visible.length)return '<div class="inset no-recipes">'+ico('sulfur')+'<strong>尚未发现火器工艺</strong><p>'+esc(skills.powder.hint(s))+'</p></div>';
   const available=Object.keys(routes).filter(group=>visible.some(k=>routeFor(k)===group));
   if(!available.includes(forgeGroup))forgeGroup=available[0];
   const layout=routes[forgeGroup];
   const ids=Object.keys(layout).filter(k=>visible.includes(k));
   if(!ids.includes(pattern)){pattern=ids[0];previewTime=0}
   const board=forgeTree(layout,ids);
   const tabs=available.map(k=>'<button class="tab '+(k===forgeGroup?'selected':'')+'" data-go="route:'+k+'">'+k+'</button>').join('');
   const legend=page==='gym'?['✓ 已学完','＋ 可学习或升级','· 材料或金币不足']:
     page==='accessoryBench'?['✓ 已学习','＋ 配方强化等级']:['✓ 已学习','＋ 可学习','· 缺材料'];
   if(page==='workshop')legend.push(ico('lock')+' 前置未满足');
   let hint='';
   if(layout===protection)hint=studied('steelHelmet')||studied('steelArmor')?
     '精钢防具可继续研究潮纹防具。鎏金防具还需在木屋科技树解锁冶金炉。':'棉花种子会在普通贸易站随机上架。精钢由高炉冶炼。';
   if(layout===routeWeapons)hint='猎弓解锁风车猎弓。冶铁升级和高炉解锁林卫长斧、破浪长枪。精钢长刀和冶金炉解锁鎏金弯刀。';
   if(page==='factory'&&studied('powder')&&!studied('furnace'))hint='在铁匠铺完成冶铁升级后，可继续研究弹药。';
   if(page==='factory'&&(studied('ammo')||studied('shell'))&&!studied('metallurgy'))hint='岛屿 '+islandNodes.metallurgy.level+' 级并研究高炉后，在木屋解锁冶金炉，即可研究二阶段弹药。';
   if(layout===secondFirearms)hint='学会鎏金弹后，左轮可继续研究鎏金手铳，卡宾枪可继续研究林巡步枪。'+
     (studied('shell')?'短管霰弹枪和鎏金霰弹可解锁潮汐猎铳。':'');
   if(page==='enchant')hint=studied('magicBook')?'魔法书自带星辉弹，可研究火球术。其余法术需使用卷轴学习。按 '+hot('B')+' 在背包里给每件法器装配一个法术。':'回岛后可在背包中使用卷轴提前学会法术，解锁法器后即可装配。';
   if(page==='gym')hint=(studied('vitality')?'':'强身达到 1 级后解锁其余分支。')+
     '强身、凝神、耐力各可升至 '+World.maxGymLevel+' 级。材料和金币逐级增加，拆除健身房后保留效果。';
   if(page==='alchemy')hint='蛇舌草种子会在普通贸易站随机上架。学会炼药 1 级和魔法书后，自动解锁魔力药水。';
   if(page==='workshop'&&pattern==='fishingRod'){
     hint=(studied(pattern)?'':'学会后')+fishingGuide()+(touch?.matches?'切换道具可收回鱼钩。':'右键或 Esc 收回鱼钩。')
   }else if(page==='workshop'){
     const shape=pattern==='shaping'||skills[pattern].requires==='shaping';
     hint=shape?(studied('shaping')?'按 '+keyFor('hammer')+' 选建造锤，进入「塑造」。':'先研究塑造，再解锁方块形状。'):
       (studied('terraform')?'按 '+keyFor('terraform')+' 选改造枪，按住可连续改造。':'先研究改造枪，再解锁地表外观。');
     hint+='只在研究时消耗材料，外观和形状可以自由搭配。'
   }
   return treeView({...board,heading:tabs,count:(page==='gym'?'已点亮 ':'已学习 ')+ids.filter(studied).length+' / '+ids.length,
     legend,hint,detail:forgeDetail(pattern),cls:page==='gym'?'gym-tree':page==='accessoryBench'?'accessory-tree':''})
 }
 function frontView(draw){
   const angle=Iso.turn;
   try{Iso.rotate(-angle);draw()}
   finally{Iso.rotate(angle)}
 }
 function drawPattern(){
   const c=$('swing');if(!c)return;
   const ctx=c.getContext('2d');
   const slot=Inventory.gearSlot(pattern);
   if(slot){
     const yaw=.38+(steady?.matches?0:previewTime*.82);
     ctx.clearRect(0,0,c.width,c.height);
     Skins.draw(ctx,g.mySkin,72,106,{gear:{back:'none',[slot]:pattern},dx:Math.sin(yaw),dy:Math.cos(yaw),
       pitch:.34,time:previewTime,scale:2,steady:steady?.matches});
     return
   }
   if(World.isAccessory(pattern)){
     if(c.dataset.model===pattern&&steady?.matches)return;
     c.dataset.model=pattern;
     ctx.clearRect(0,0,c.width,c.height);
     ItemModels.draw(ctx,pattern,72,108,{scale:4,yaw:.36+(steady?.matches?0:previewTime*.86)});
     return
   }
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
 // The starting cabin appears in the diagram but never needs to be learned.
 const islandNodes={cabin:{level:0,effect:'初始建筑。靠近按 F 管理岛屿、研究科技，也可以按 V 打开管理页。'},...trees.cabin.nodes};
 const cabinSize=World.size.largeCabin.join('×');
 const facilities=Object.keys(islandNodes);
 // Rows show the required island level. Cross-level prerequisites link
 // directly to their own row from the inspection pane.
 const islandRows=World.islandLevels.map(row=>Object.keys(row.nodes));
 islandRows[0].unshift('cabin');
 let islandSelection;
 function expansionTime(ms,compact=false){
   const seconds=Math.ceil(ms/1000),hours=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60;
   if(compact)return (hours?hours+':':'')+String(minutes).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
   return [hours&&hours+' 小时',minutes&&minutes+' 分钟',seconds%60&&seconds%60+' 秒'].filter(Boolean).join(' ')
 }
 function expansionStatus(left){
   return (s.level+1)+' 级扩建 · '+(left>0?'剩余 '+expansionTime(left):page==='house'?'请到科技树确认':'待确认')
 }
 function openIsland(k){
   if(g.guest||g.run)return;
   const cabin=islandCabin();
   if(!cabin)return g.notice('请先按 '+keyFor('hammer')+' 在「建筑」中建造木屋');
   islandSelection=Object.hasOwn(islandNodes,k)?k:g.expandCost()?s.level+1:s.level;
   if(page==='cabin')return render();
   open('cabin',cabin)
 }
 function islandTree(){
   const rows=World.islandLevels;
   const remaining=(s.expansionEnd||0)-Date.now(),waiting=remaining>0;
   if(waiting)panelTimer=setTimeout(render,Math.min(remaining,2147483647));
   // Facility tiers keep their own rows. Continue the coast upgrades in
   // alternating directions so the next level always adjoins the last one.
   const tiers=islandRows.findLastIndex(ids=>ids.length)+1;
   const columns=5,height=tiers+Math.ceil((rows.length-tiers)/columns);
   function progress(id){
     const level=typeof id==='number',node=level?rows[id]:islandNodes[id];
     const known=level?id<=s.level:studied(id),need=level?id-1:node.level;
     const locked=level?need>s.level:!known&&!!World.missingSkill(s,id);
     const pending=level&&id===s.level+1&&!!s.expansionEnd;
     const ready=pending?!waiting:!known&&!locked&&afford(node.cost);
     const name=level?'岛屿 '+id+' 级':db[id];
     const state=pending?(waiting?'扩建中':'待确认'):known?(level?'已达成':'已解锁'):locked?level?'需要岛屿 '+need+' 级':World.missingSkill(s,id):ready?(level?'可升级':'可解锁'):'材料不足';
     return {level,node,known,need,locked,ready,name,state,pending}
   }
   const k=islandSelection,{level,node,known,need,locked,ready,name,state,pending}=progress(k);
   function button(id,x,y,row){
     const status=progress(id);
     const {level,name,pending}=status;
     return treeButton({...status,action:(level?'level:':'pattern:')+id,selected:k===id,x,y,rows:height,
       label:pending?(waiting?expansionTime(remaining,true):status.state):level?id+' 级':name,
       describedBy:pending?'expansionStatus':'',art:level?ico(id===0?'house':'block'):miniature(id),cls:level?'milestone':'',
       style:level?'':'--columns:'+islandRows[row].length+';'})
   }
   let paths='',cards='',previous;
   for(const [i,ids] of islandRows.entries()){
     const step=Math.max(0,i-tiers),line=Math.floor(step/columns);
     const column=line%2?columns-1-step%columns:step%columns;
     const hub=50+column*500/(columns-1),y=Math.min(i,tiers+line)*100+55;
     if(i)paths+=treePath('M'+previous+'L'+hub+' '+y,i<=s.level);
     previous=hub+' '+y;
     cards+=button(i,hub,y);
     if(!ids.length)continue;
     let branch='M50 '+y+'h50v-48H'+(600-250/ids.length);
     for(const [j,id] of ids.entries()){
       const x=100+(j+.5)*500/ids.length;
       branch+='M'+x+' '+(y-48)+'v48';
       cards+=button(id,x,y,i)
     }
     paths+=treePath(branch,i<=s.level)
   }
   const unlocks=level&&Object.keys(node.nodes).map(id=>db[id]).join('、');
   const area=level&&World.landArea(k);
   const info=level?'天然陆地 '+area+' 格'+(k?'（增加 '+(area-World.landArea(k-1))+' 格）':'')+'。'+
     (unlocks?'可研究「'+unlocks+'」。':''):keyHint(node.effect);
   const action=level?btn('开始扩建至 '+k+' 级','expand:'+k,'primary',!ready):btn('解锁'+name,'learn:'+k,'primary',!ready);
   const prerequisite=s.level<need?btn('查看下一次扩建','level:'+(s.level+1)):'';
   const parent=node.requires,met=parent&&studied(parent);
   const parentLink=parent?`<button data-go="island:${parent}" class="${met?'met':''}">${met?'✓':'查看'}前置 · ${db[parent]}</button>`:'';
   const upgrades=level&&Object.keys(node.nodes).filter(id=>islandNodes[id].requires)
     .map(id=>btn('查看'+db[id],'island:'+id,'primary')).join('');
   const details=known?(level?upgrades:btn('前往建造　'+keyFor('hammer'),'construct:'+k,'primary')):
     pending?'<p>材料已支付。'+(waiting?'离线也会计时，到时请回这里确认。':'确认后增加陆地并提升岛屿等级。')+'</p>'+
       btn('确认扩建至 '+k+' 级','confirmExpand:'+k,'primary',waiting):
     (level?'<p>耗时 '+expansionTime(node.duration)+'，离线计时，到时需确认。</p>':'')+
     '<small>'+(level?'扩建':'解锁')+'消耗</small><p>'+price(node.cost)+'</p>'+action+prerequisite;
   return treeView({cls:'island-tree',heading:'<strong>岛屿等级　'+s.level+' / '+(rows.length-1)+'</strong>',
     count:s.expansionEnd?'<span id="expansionStatus">'+expansionStatus(remaining)+'</span>':
       '已解锁 '+facilities.filter(studied).length+' / '+facilities.length,rows:height,paths,cards,
     legend:['✓ 已解锁','＋ 可解锁','· 缺材料',ico('lock')+' 前置未满足'],
     detail:treeDetails(level?ico('map'):miniature(k),name,state,`
       ${pending&&waiting?'<div id="expansionRemaining" role="timer">剩余 '+expansionTime(remaining)+'</div>':''}
       <p>${info}${k==='market'?herbalistName()+herbalistEffect:''}</p>
       ${level?'':'<div class="forge-needs"><button data-go="level:'+need+'" class="'+(s.level>=need?'met':'')+'">岛屿 '+need+' 级</button>'+parentLink+'<p class="sub">每次建造　'+World.names(recipes[k])+'</p></div>'}
       ${node.hint&&!known?'<p class="sub">'+node.hint+'</p>':''}
       ${details?'<div class="forge-action">'+details+'</div>':''}
       `)})
 }
 function emptyStation(kind,message){
   return '<div class="no-recipes">'+miniature(kind)+'<strong>'+message+'</strong></div>'
 }
 function research(){
   return page==='cabin'?islandTree():forge()
 }
 let workstation,selectedPlan='',batches=1,panelTimer=null,craftReceipt='',waterAt=Infinity;
 function canPreview(k){
   return page==='craft'&&g.w.objects.includes(workstation)&&!World.recipeLock(s,k)&&World.recipeStation(k)===workstation.kind
 }
 const ingredientCount=(k,id)=>World.available(s,id,materials())+
   (k==='steel'&&id==='ironOre'?World.available(s,'iron',materials()):0);
 function maxCraft(k){
   return Math.min(World.maxBatches,...Object.entries(World.plans[k]).map(([id,n])=>Math.floor(ingredientCount(k,id)/n)))
 }
 // Only read the saved rolls once an order has actually finished.
 function finishedGrades(o){
   if(!o.qualities?.length)return '';
   const counts=new Map();
   for(const q of o.qualities)counts.set(q,(counts.get(q)||0)+(World.count[o.k]||1));
   return [...counts.keys()].sort((a,b)=>b-a).map(q=>
     itemText(o.k,Inventory.qualities[q].name+' ×'+counts.get(q),{quality:q})).join(' ')
 }
 function craftQueue(orders,now,bonus){
   if(!orders.length)return '';
   const ready=orders.filter(o=>o.end<=now).length;
   return `<div class="orders"><div class="order-summary"><b>制作队列　${orders.length} / ${World.queueSize}</b>
     ${ready?btn('全部收取 · '+ready,'collectAll','chosen'):'<small>离开后继续制作</small>'}</div>
     <div class="order-list">${orders.map((o,i)=>{
       const done=o.end<=now,working=i===ready,total=World.orderTime(o,bonus);
       const grades=done&&finishedGrades(o);
       const progress=working?`<i style="--time:${total}ms;--delay:${o.end-now-total}ms"></i>`:'';
       return `<div class="order">${ico(o.k)}<div><b>${World.names(World.craftOutput(o.k,o.n))}</b>
         <small${grades?' style="white-space:normal"':''}>${done?'待收取':working?'制作中':'排队中'}${grades?' · '+grades:done?'':' <span data-deadline="'+o.end+'">'+Math.ceil((o.end-now)/1000)+' 秒</span>'}</small>${progress}</div>
         ${btn(done?'收取':'取消',(done?'collect:':'cancelCraft:')+s.orders.indexOf(o),done?'chosen':'muted')}</div>`
     }).join('')}</div></div>`
 }
 function resolveOrders(index,cancel){
   if(page!=='craft'||!g.w.objects.includes(workstation))return;
   const orders=World.ordersAt(s,workstation.kind);
   if(index!==undefined&&!orders.includes(s.orders[index]))return;
   craftReceipt='';
   if(index===undefined){
     const receipts=[];
     for(const order of orders)if(order.end<=Date.now()&&g.resolveOrder(order))receipts.push(craftReceipt);
     if(receipts.length>1)craftReceipt=receipts.join('　')
   }else g.resolveOrder(s.orders[index],cancel);
   render()
 }
 function recipeNote(k){
   if(k==='med')return '每罐 '+World.salve.capacity+' 点药量 · 每秒消耗 '+World.salve.rate+' 点 · 可分次涂抹';
   if(World.isAccessory(k))return World.accessories[k].description;
   if(Inventory.gearSlot(k))return '基础减伤 '+Inventory.spec[k].defense+' 点 · '+weaponInfo(k)+' · 重量 '+Inventory.kg(Inventory.spec[k].g)+' kg';
   const stats=weaponInfo(k);
   if(k==='collector')return '远征中按 '+hot('F')+' 采集，每次消耗 1 点耐久 · '+stats;
   if(World.armory[k]||k==='sword')return stats;
   if(k==='manaPotion')return '恢复 '+World.mana.potion+' 点魔力';
   if(World.potions.includes(k))return skills[k].effect;
   if(WeaponDamage.toxicArrow(k))return Inventory.spec[k].description;
   const use={
     flour:'每份小麦可磨成 1 份面粉',
     soyMilk:'每份生大豆加 1 壶清水研磨 · 豆浆加盐下锅可做豆腐',
     soyMeal:'先用烤箱烤大豆 · 每批同时产出豆粕和食用油各 1 份',
     charcoal:'用于制作火把，也可给高炉和冶金炉添火',iron:'用于锻造武器和制作弹药',steel:'优先使用铁矿，缺少的部分用铁片等量补齐',
     goldIngot:'可熔铸鎏金钢，或装配淘金客的镜片、黄金国永生药',auricSteel:'用于锻造鎏金装备、制作二阶段枪械和弹药、装配饰品',
     stoneArrow:'弓弩用箭 · 伤害 +4',ironArrow:'优先于石箭使用 · 伤害 +10',fiber:'用于制作弓弦',
     powder:'用于制作弹丸和霰弹',ammo:'手枪和步枪通用',shell:'霰弹枪专用 · 每发 5 颗弹丸',
     giltRound:'手枪和步枪通用 · 每发伤害 +'+World.roundBonus.giltRound,
     giltShell:'霰弹枪专用 · 每发 5 颗弹丸 · 每颗伤害 +'+World.roundBonus.giltShell,
     book:'用于制作魔法书',castingUnit:'用于研究简易法杖'
   };
   return [World.casters.includes(k)?'可在背包里装配一个法术':use[k],stats].filter(Boolean).join(' · ')
 }
 function craftOdds(k){
   const armour=Inventory.gearSlot(k),level=World.forgeLevel(s,k);
   const odds=Inventory.qualityChances(level).map((p,i)=>{
     const q=Inventory.qualities[i];
     const piece=armour&&{k,quality:i};
     const hint=piece?' title="减伤 '+Inventory.pieceDefense(piece)+' 点 · 耐久 '+Inventory.maxLife(piece)+'"':'';
     return '<span style="color:'+q.color+'"'+hint+'>'+q.name+'<br>'+p+'%</span>'
   }).join('');
   const note=armour?'完工后可在制作队列查看每件防具的品质。':'每条附加属性有 '+Inventory.corrosionChance*100+'% 概率成为负值「腐蚀涂层」。';
   return '<div class="accessory-odds"><small>配方 +'+level+' · 每件独立抽取品质</small><div class="forge-odds">'+odds+'</div><small>'+note+'</small></div>'
 }
 const materialSources={...World.partSources,waterJug:'海水净化器产出的清水可直接用，也可到食品售货铺购买。',
   heartwood:'第二阶段工具台、背包，或普通贸易站的落叶林场来货。',flaxCord:'第二阶段工具台、背包，或普通贸易站的风车农庄来货。',
   reefPearl:'第二阶段补给背包、样品柜，或普通贸易站的白沙渔村来货。',
   goldOre:'携带简易采集装置，在第二阶段的岛屿上采集金矿石。',auricSteel:'在冶金炉熔铸精钢、金锭和具魔结晶。'};
 function production(){
   const station=workstation.kind;
   const plans=Object.keys(World.plans).filter(k=>World.recipeStation(k)===station);
   const tank=plans.some(k=>World.plans[k].waterJug)?World.purifierSupply(s):null;
   waterAt=tank?.nextAt??Infinity;
   if(station==='workshop')return '<div class="no-recipes">'+miniature(station)+'<strong>环境改造与塑造</strong>'+
     '<p>在科技树解锁环境改造枪和建造锤的塑造功能。</p>'+row(btn('查看科技树','research:workshop','primary'))+'</div>';
   if(!plans.length)return emptyStation(station,'暂无可制作的物品');
   const ids=plans.filter(k=>!World.recipeLock(s,k));
   if(!ids.length){
     if(station==='accessoryBench')return emptyAccessoryBench();
     return '<div class="no-recipes">'+miniature(station)+'<strong>还没有学会配方</strong>'+
       (directProduction[station]?'<p>请在木屋科技树中解锁'+db[station]+'。</p>':row(btn('去科技树学习','research:'+station,'primary')))+'</div>'
   }
   if(!ids.includes(selectedPlan))selectedPlan=ids.find(k=>maxCraft(k)>0)||ids[0];
   const orders=World.ordersAt(s,station),now=Date.now(),active=orders.find(o=>o.end>now);
   const duration=World.craftTime(s,selectedPlan),bonus=World.craftBonus(s);
   const busy=active?.k===selectedPlan,full=orders.length>=World.queueSize;
   if(active)panelTimer=setTimeout(()=>{Sound.play('craft');render()},Math.min(2147483647,active.end-now));
   const label=k=>Object.keys(World.craftOutput(k)).map(id=>db[id]+(World.count[id]?' ×'+World.count[id]:'')).join(' ＋ ');
   const recipe=k=>`<button class="plan${maxCraft(k)?'':' short'}" data-go="craft:${k}"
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
   const cost=World.batchCost(k,batches),ready=batches<=limit,note=recipeNote(k);
   const parts=Object.keys(cost),missingParts=parts.filter(id=>materialSources[id]&&World.available(s,id,materials())<cost[id]);
   const goods=World.craftOutput(k,batches),products=Object.keys(goods),assembly=parts.some(World.isAccessory);
   const costTitle=!assembly?'所需材料':parts.every(World.isAccessory)?'消耗饰品':'消耗饰品和材料';
   const title=products.length===1?itemText(k,label(k)):products.map(id=>itemText(id,db[id]+' ×'+goods[id])).join(' ＋ ');
   const carried=products.length===1?s.bag[k]||0:products.map(id=>db[id]+' ×'+(s.bag[id]||0)).join('　');
   const makeLabel=k==='soyMeal'?'榨油':station==='mill'?'研磨':station==='metallurgy'?'冶炼':'制作';
   const needs=list(cost,id=>{
     const n=ingredientCount(k,id),smelting=k==='steel'&&id==='ironOre';
     const alt=id==='goldIngot'?World.available(s,'cursedGold',materials()):0;
     let hint='随身 '+World.carriedMaterial(s,id)+' · 仓库 '+(materials()[id]||0),preview='';
     if(alt)hint+=' · 可代用巫诅之金 '+alt;
     if(id==='waterJug'&&tank?.count){
       hint+=' · 海水净化器 '+tank.count;
       preview='<small>含净化器 '+tank.count+' 壶</small>'
     }
     if(smelting){
       const ore=World.available(s,id,materials()),plates=n-ore;
       hint='铁矿 '+ore+' · 铁片 '+plates+' · 优先消耗铁矿';
       preview='<small>铁矿 '+ore+' · 铁片 '+plates+'</small>'
     }
     if(World.isAccessory(id)){
       const used=World.assemblyInputs(s,id,cost[id]),grades={};
       for(const {item,store} of used){
         const q=Inventory.quality(id,item);
         grades[item.quality]=(grades[item.quality]||0)+1;
         hint+='\n'+[store?'仓库':'随身',q.name,...item.affixes.map(packUI.lineText)].join(' · ')
       }
       if(used.length)preview='<small>'+list(grades,i=>itemText(id,Inventory.qualities[i].name+' ×'+grades[i],{quality:+i})+' ')+'</small>';
       else if(World.wearing(s.pack,id))preview='<small>已佩戴，需先卸下</small>'
     }
     return `<li class="${n<cost[id]?'missing':''}" title="${esc(hint)}">
       ${ico(id)}<span>${smelting?'铁矿或铁片':alt?'金锭或巫诅之金':id==='med'?'满罐药膏':db[id]}<b>${n} / ${cost[id]}</b>${preview}</span></li>`
   });
   const tool=station==='alchemy'?'elixir':station==='enchant'?'magicBook':station==='mill'?Object.keys(cost)[0]:'hammer';
   return `<div class="workbench${station==='accessoryBench'?' accessory-craft':''}">
     <div class="plan-list">${ids.length<=4?miniature(station==='smithy'?Buildings.smithyModel(World.knows(s,'furnace')):station):''}${recipes}</div>
     <section class="craft-detail" aria-busy="${busy}" style="--duration:${Math.max(900,Math.min(2100,duration))}ms">
       <div class="craft-stage" aria-hidden="true">
         ${ico(k)}<div class="craft-pier"><i></i></div>
         ${busy&&!s.reduceFlash?'<span class="making-tool '+tool+'">'+ico(tool)+'</span>':''}
       </div>
       <h2>${title}</h2>
       ${packUI.itemTags(k)}
       ${packUI.damagePanel(k)}
       <p>随身 ${carried}${note?' · '+note.split(' · ').map(part=>'<span>'+part+'</span>').join(' · '):''}</p>
       ${World.isAccessory(k)||Inventory.gearSlot(k)?craftOdds(k):''}
       <h3>${costTitle}</h3>
       <ul>${needs}</ul>
       ${cost.goldIngot?'<small class="part-source">金锭可在冶金炉炼制，开通黄金乡后也可在普通贸易站购买。制作时优先用巫诅之金等量抵扣金锭。</small>':''}
       ${missingParts.length?'<small class="part-source">'+missingParts.map(id=>db[id]+'　'+materialSources[id]).join('<br>')+'</small>':''}
       <div class="craft-controls">
         <div class="batch-picker">${btn('−','batches:less','',batches===1)}<b>${batches} 批</b>${btn('＋','batches:more','',batches>=limit)}${btn('最大','batches:max','muted',batches>=limit)}</div>
         ${btn(full?'队列已满':ready?makeLabel+' ×'+goods[k]:'材料不足','make:'+k,'primary',full||!ready)}
       </div>
       <small role="status">${craftReceipt?'<strong>✓ '+esc(craftReceipt)+'</strong>':(batches*duration/1000).toFixed(2)+' 秒'+(bonus?' · 制作速度 +'+bonus+'%':'')+(assembly?' · 优先消耗低品质，已佩戴的饰品不参与':cost.waterJug?' · 清水依次取自背包、仓库和净化器':' · 优先消耗随身材料，仓库补足')}</small>
     </section>
   </div>${craftQueue(orders,now,bonus)}`
 }
 let marketTab='shelf',marketItem='',marketDay=0,marketFilter='',marketRank;
 const marketTabs={shelf:n=>'今日货架 · '+n+' 种',sell:'出售随身物品',quotes:'全部报价'};
 const trend=change=>`<em class="trend ${change>0?'up':change<0?'down':''}">${change>0?'▲ +':change<0?'▼ ':'— '}${change}%</em>`;
 const forSale=(k,q)=>g.saleItems(k,q).reduce((sum,i)=>sum+i.n,0);
 function market(){
   marketDay=s.day;
   const {station,clerk}=g.counter,arms=station.kind==='armsMarket',field=station.kind==='supplyMarket',food=station.kind==='foodMarket';
   if(!clerk||World.trader(s,station)!==clerk)return '<p>贸易站无人管理。</p>'+btn('安排工作','house','primary');
   const buying=marketTab==='shelf',all=marketTab==='quotes';
   const lots=World.marketOffers(s,station);
   const specials=World.activeEffects(s,clerk,station).filter(e=>e.type==='stock');
   const stockNote=specials.map(e=>{
     const lot=lots.find(i=>i.k===e.item);
     const state=!lot?'今日未到货':lot.left?'已上架':'已售罄';
     return `<span class="stock-effect">${e.name} · 每日 ${e.chance*100}%</span>${db[e.item]}${state}`
   }).join('<br>');
   const giltLimit=field&&lots.find(lot=>lot.k==='giltRound')?.limit;
   const stockRule=arms?'每款装备 2～3 件，飞刀按组出售':'维修箱限购 2 只，'+(giltLimit?'鎏金弹药各 '+giltLimit+' 组，':'')+'其他每种 '+World.stockMultiplier+' 组';
   const catchLimit=food&&lots.find(lot=>lot.catch)?.limit;
   const restock=food?(catchLimit?'渔获每种限购 '+catchLimit+' 份，其他食材每种 ':'每种食材每天供应 ')+World.stockMultiplier+' 份':
     arms||field?'每日零点换货 · '+stockRule+' · '+World.planChance*100+'% 概率上架图纸':stockNote||herbalistName()+herbalistEffect;
   const goods=buying?lots:Object.keys(World.sell).filter(k=>World.acceptsSale(station.kind,k)&&
     (all||s.bag[k]||k===marketItem)).map(k=>({k,...World.quote(s,k)}));
   const seafood=['鱼获','海鲜'].some(label=>label.includes(marketFilter));
   const choices=goods.filter(({k})=>!all||db[k].includes(marketFilter)||(seafood&&Inventory.isFish(k))||
     Inventory.spec[k].tags.some(tag=>tag.includes(marketFilter)));
   const selected=choices.find(item=>item.k===marketItem)||choices[0];
   marketItem=selected?.k||'';
   g.counter.item=marketItem;
   const salve=marketItem==='med',fish=Inventory.isFish(marketItem);
   const copies=(salve||fish)&&!buying?g.saleItems(marketItem):[];
   const bid=selected&&!buying?World.saleValue(selected.unit,copies[0]):null;
   const options=arms?`<strong>第 ${World.marketStage(s)} 阶段 · 今日军备</strong>`:
     food||field?`<strong>${food?'食品售货铺 · 食材与香料':'远行物资商人'} · 今日 ${lots.length} 种</strong>`:
     Object.entries(marketTabs).map(([id,label])=>
       `<button class="tab" aria-pressed="${id===marketTab}" data-go="trade:${id}">${id==='shelf'?label(lots.length):label}</button>`).join('');
   const stockUnit=k=>food?'份':k==='med'?'罐':k==='goldIngot'?'锭':World.diagrams.includes(k)?'张':'组';
   const items=choices.map(({k,n,unit,change,price,left,quality,route})=>{
     const quantity=buying?' ×'+n:all?'':' ×'+(s.bag[k]||0);
     const stock=buying?(left?arms?Inventory.quality(k,{quality}).name+' · 剩 '+left:'剩 '+left+' '+stockUnit(k):'已售罄'):trend(change);
     const origin=route?'<span class="stock-effect">'+esc(route==='story'?'白鸥号':window.Maps?.find(m=>m.id===route)?.name||'航线')+'来货</span>':'';
     return `<button class="plan lot${left===0?' short':''}" aria-pressed="${k===marketItem}" data-go="offer:${k}">
       ${ico(k)}<span>${itemText(k,db[k]+quantity,buying&&arms?{quality}:undefined)}<small>${origin}<b>${buying?price:(k==='med'?'满罐 ':Inventory.isFish(k)?'起价 ':'')+unit} 金</b>　${stock}</small></span></button>`
   }).join('');
   const detail=()=>{
     if(!selected)return '<p>'+(all?'没有匹配的物品。':buying?'今日暂无货物。':'背包里没有物品。仓库存货可在仓库内直接出售。')+'</p>';
     const {k,n,unit,change,price,left,limit,pressure,recent,sold}=selected;
     const pieceUnit=salve?'罐':fish?Fish.species[k].unit:k==='goldIngot'?'锭':'件';
     const saleUnit=arms&&n===1?(World.diagrams.includes(k)?'张':'件'):stockUnit(k);
     const worn=(s.bag[k]||0)-forSale(k);
     const ranks=!buying&&Inventory.graded(k)?[...new Set(g.saleItems(k).map(i=>Inventory.rank(k,i)))].sort():[];
     if(!ranks.includes(marketRank))marketRank=ranks[0];
     const count=forSale(k,marketRank),copy=buying?(arms?selected.accessory??selected:null):marketRank==null?null:g.saleItems(k,marketRank)[0];
     g.counter.color=Inventory.quality(k,copy)?.color;
     const weapon=copy&&World.weapons.includes(k),life=weapon&&Inventory.maxLife(copy);
     const piece=World.isAccessory(k)?copy:null;
     const preview=piece?.affixes?.length?'<small>'+(buying?'附加属性':'下一件售出')+'<br>'+piece.affixes.map(line=>
       '<span style="color:'+(line.value<0?'#ff9d9d':'#b1d9c9')+'">'+esc(packUI.lineText(line))+'</span>').join('<br>')+'</small>':'';
     const info=copy&&Inventory.gearSlot(k)?Inventory.qualityLabel(k,copy)+'<br>'+
       (Inventory.durability(copy)?'减伤 '+Inventory.pieceDefense(copy)+' 点':'已损坏 · 减伤 0 点')+' · 耐久 '+Inventory.durability(copy)+'/'+Inventory.maxLife(copy):
       k==='poisonPotion'?weaponInfo(k):weapon?Inventory.qualityLabel(k,copy)+' · '+(life?'耐久 '+(buying?'':Inventory.durability(copy)+'/')+life:'投出后可回收'):Inventory.qualityLabel(k,copy);
     const needs=World.casters.includes(k)?['magicBook',...(k==='staff'?['staff']:[])].filter(id=>!World.knows(s,id)):[];
     const use=needs.length?'施法前需研究'+needs.map(id=>db[id]).join('、'):World.armory[k]?.branch==='弓弩'?'使用高爆箭、铁箭或石箭':'';
     const picker=!buying&&ranks.length?'<div class="row">'+ranks.map(q=>
       btn(itemText(k,Inventory.qualities[q].name+' ×'+forSale(k,q),{quality:q}),'saleRank:'+k+':'+q,marketRank===q?'primary':'')).join('')+'</div>':'';
     const target=k+(copy&&!buying?':'+marketRank:'');
     const total=copies.length?copies.reduce((sum,i)=>sum+World.cents(World.saleValue(unit,i)),0):World.cents(unit)*count;
     const sale=count?btn('卖 1 '+pieceUnit,'sell:'+target,'primary')+
       (count>1?btn((copy?'卖出同品质':'全卖')+' +'+total/100,'sellAll:'+target):''):'';
     const priceLabel=buying?'每'+saleUnit+'售价':salve?(copies.length?'这罐':'满罐')+'收购价':fish?(copies.length?'这'+pieceUnit+'收购价':'最低收购价'):'单件收购价';
     const note=!buying?'今日收购价固定，售出越多，接下来三天价格越低':food?'每日零点补货，食材可在普通贸易站出售':
       k==='goldIngot'?'全岛共享库存，每日零点补货':Inventory.spec[k].packType&&s.pack.type==='none'?'购入后直接穿戴':'每日零点换货，售罄后需等下次上架';
     return `<section class="trade-detail craft-detail">
       <div class="counter-icon">${ico(k)}</div>
       <h2>${itemText(k,db[k],copy)}${buying?' ×'+n:''}</h2>${picker}
       <strong class="weapon-grade" style="color:${g.counter.color}">${info}</strong>
       ${selected.catch?'<p>'+Fish.size(selected.catch)+'</p>':''}
       ${packUI.itemTags(k)}
       ${weapon||k==='poisonPotion'||WeaponDamage.toxicArrow(k)?packUI.damagePanel(k,copy):''}
       ${preview}
       ${salve&&copies.length?'<p>优先出售药量最少的一罐 · 药量 '+Inventory.durability(copies[0])+'/'+World.salve.capacity+'</p>':
         fish&&copies.length?'<p>优先出售估价最低的一'+pieceUnit+' · '+Fish.size(copies[0])+'</p>':
         selected.route||salve||fish||arms||field||food||World.diagrams.includes(k)||World.isAccessory(k)||buying&&Object.hasOwn(World.crops,k)?'<p class="stock-description">'+esc(keyHint(Inventory.spec[k].description))+'</p>':''}
       ${arms&&use?'<strong class="equipment-need">'+use+'</strong>':''}
       <p>${buying?'今日余量 '+left+' / '+limit+' '+saleUnit+'　随身 '+(s.bag[k]||0):'可出售 '+count+' '+pieceUnit+(worn?'　已装备 '+worn+' 件':'')+'　今日已售 '+sold+' '+pieceUnit}</p>
       <div class="trade-price">${priceLabel} <b>${buying?price:bid} 金币</b> ${trend(change)}</div>
       <p>${World.collectibles.includes(k)?'工艺品 · ':salve?'满罐':''}基准价 ${buying?(selected.base??World.shop[k].price):World.sell[k]} 金币${pressure?'　近三天售出 '+recent+' '+pieceUnit+'，压价 '+pressure+'%':''}</p>
       <div class="row">${buying?btn(!left?'已售罄':s.coins<price?'金币不足':'购买 1 '+saleUnit,'buy:'+k,'primary',!left||s.coins<price):
         sale||'<small>'+(worn?'请先卸下装备或切换手持物品':'随身没有该物品')+'</small>'}</div>
       <small>${note}</small>
     </section>`
   };
   return `<div class="trade-head"><div class="tabs">${options}</div><b>${chip('coin','',s.coins,' 金币')}</b></div>
     <div class="market"><section class="trade-stock">
       ${all?'<input id="findQuote" type="search" aria-label="查找报价" placeholder="输入物品名或标签" value="'+esc(marketFilter)+'">':''}
       <div class="lots">${items}</div>
       ${buying?'<small>'+restock+'</small>':''}
     </section><div class="counter-pins">
       <button class="clerk-name" data-go="manageClerk" title="安排工作">值守　${esc(g.residentName(clerk.id))}</button>
       ${selected?'<span class="price-tag">'+(buying&&!selected.left?'售罄':(buying?selected.price:bid)+' 金')+'</span>':''}
     </div><div class="offer-pane">${detail()}</div></div>`
 }
 ui.addEventListener('input',e=>{
   if(e.target.id!=='findQuote'||page!=='market'||e.isComposing)return;
   marketFilter=e.target.value;
   const caret=e.target.selectionStart;
   render();$('findQuote').focus({preventScroll:true});$('findQuote').setSelectionRange(caret,caret);
   ui.querySelector('.lots').scrollTop=0
 });
 const shakeLevels=[0,30,60,100],volumeLevels=[0,25,50,75,100];
 const volume=key=>volumeLevels.includes(s[key])?s[key]:100;
 function applyVolumes(){
   Sound.levels?.(volume('effectsVolume'),volume('musicVolume'))
 }
 applyVolumes();
 function godButton(){
   if(!g.canGodMode())return '';
   return `<button class="god-switch" data-go="godMode" aria-label="上帝模式" aria-pressed="${g.godMode}" title="上帝模式 · ${hot('F8')}">${ico('barrier')}上帝模式<b>${g.godMode?'开':'关'}</b><kbd>${hot('F8')}</kbd></button>`
 }
 function toggleGodMode(){
   if(!g.canGodMode())return;
   g.setGodMode(!g.godMode);
   // Leave the character name field and its selection intact during setup.
   for(const button of document.querySelectorAll('.god-switch')){
     button.setAttribute('aria-pressed',String(g.godMode));
     button.querySelector('b').textContent=g.godMode?'开':'关'
   }
   notice(g.godMode?'上帝模式已开启':'上帝模式已关闭',{barrier:null});
   if(page==='settings'||page==='sail')render()
 }
 function saveSettings(){
   const locked=saveLocked();
   const source=g.profile?'岛屿和导入角色保存在当前账号。<strong id="saveStatus">'+esc(g.profile.message)+'</strong>':'游客自动保存到本机。';
   return '<h2>岛屿存档</h2><p>'+source+' 导出的存档不含好友码和联机账户。</p>'+
     row(btn('导出存档','save')+btn('导入存档','load','',locked)+btn('清空存档','clearSave','warn',locked))+
     (locked?'<p>请先结束远征和联机，回到自己的岛屿后再导入或清空存档。</p>':'')
 }
 let bindingTarget=null,bindingFeedback='';
 function bindingPage(){
   const groups=new Map(),contents=new Map();
   for(const belt of ['raidBelt',g.run?'raidExtra':'belt']){
     Inventory.keysFor(s,belt).forEach((slot,j)=>{
       const k=s[belt]?.[j];
       contents.set(slot,db[k])
     })
   }
   for(const {code,name,group,slot} of g.bindings.actions){
     if(!groups.has(group))groups.set(group,[]);
     const waiting=bindingTarget?.code===code,key=waiting?'请按键':g.bindings.label(code);
     const item=contents.get(slot);
     groups.get(group).push(`<button class="binding-key" data-go="bindKey:${esc(code)}" aria-pressed="${waiting}">
       <span>${esc(name)}${item?' · '+esc(item):''}</span><kbd>${esc(key)}</kbd></button>`)
   }
   const tip=bindingTarget?'请为「'+bindingTarget.name+'」按下新键，按 Esc 取消。':'点击动作，再按下一个键。若已占用，两项操作会互换按键。';
   return `<div class="binding-heading"><h2>按键绑定</h2>${btn('恢复默认','resetBindings')}</div>
     <p class="binding-note">按键设置仅保存在本机。<kbd>Esc</kbd> 和 <kbd>Enter</kbd> 固定不变。</p>
     <div class="binding-tip" role="status" aria-live="polite">${esc(bindingFeedback||tip)}</div>
     ${[...groups].map(([group,buttons])=>`<h3 class="binding-group">${esc(group)}</h3>
       <div class="binding-keys" role="group" aria-label="${esc(group)}">${buttons.join('')}</div>`).join('')}`
 }
 function updateBindings(focus,feedback='',saved=true){
   refreshKeyLabels();
   buildStamp=null;
   bindingFeedback=feedback+(saved?'':' 无法保存到本机，改动仅本次有效。');
   const top=ui.querySelector('.handbook>section')?.scrollTop;
   render();
   if(top)ui.querySelector('.handbook>section').scrollTop=top;
   ui.querySelector('[data-go="'+focus+'"]')?.focus?.({preventScroll:true})
 }
 function captureKey(e){
   if(packUI.selectingSpell)return true;
   if(page!=='bindings'||!bindingTarget)return false;
   e.preventDefault();
   if(e.repeat||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey||
      e.shiftKey&&!['ShiftLeft','ShiftRight'].includes(e.code))return true;
   const {code,name}=bindingTarget,focus='bindKey:'+code;
   if(e.code==='Escape'){
     bindingTarget=null;
     updateBindings(focus,'已取消更改。');
     return true
   }
   const old=g.bindings.label(code);
   const result=g.bindings.bind(code,e.code);
   if(result.error)updateBindings(focus,result.error+' 按 Esc 取消。');
   else{
     bindingTarget=null;
     const label=g.bindings.label(code);
     const message=result.swapped?'已互换　'+name+' '+label+' · '+result.swapped+' '+old:'「'+name+'」已绑定到 '+label+'。';
     updateBindings(focus,message,result.saved)
   }
   return true
 }
 function settings(){
   const option=(label,go,on)=>`<button class="btn ${on?'chosen':''}" data-go="${go}" aria-pressed="${on}">${label}</button>`;
   const volumeRow=(label,key)=>`<div role="group" aria-label="${label}"><strong>${label}</strong>${
     row(volumeLevels.map(n=>option(n+'%',key+':'+n,volume(key)===n)).join(''))
   }</div>`;
   const toggle=(label,key,on)=>`<div><strong>${label}</strong><button class="btn ${on?'chosen':''}" data-go="${key}" aria-label="${label} · ${on?'开':'关'}" aria-pressed="${on}">${on?'开启':'关闭'}</button></div>`;
   const offline=g.canGodMode()?`<h2>离线游玩</h2>
     <div class="preferences"><div>
       <strong>上帝模式　<kbd>${hot('F8')}</kbd></strong>
       <button class="btn ${g.godMode?'chosen':''}" data-go="godMode" aria-label="上帝模式" aria-pressed="${g.godMode}">${g.godMode?'已开启':'已关闭'}</button>
     </div></div>
     <p>免疫伤害，生命、体力和魔力保持全满。可临时前往所有地图，重新打开游戏后自动关闭。</p>`:'';
   const recording=g.trace?`<h2>联机诊断</h2>
     <div class="preferences">${toggle('联机卡顿记录','coopTrace',g.trace.enabled)}</div>
     <p>${g.trace.enabled?'仅在本机保留最近 10 分钟的性能数据。联机时按 <kbd>'+hot('F9')+'</kbd> 标记，在「联机好友」导出。':
       '已停止采集和标记。'+(g.trace.available?'已有记录仍可在「联机好友」导出。':'')}</p>`:'';
   return `${offline}${saveSettings()}${recording}<h2>画面与声音</h2><div class="preferences">
     ${toggle('音乐与音效','audio',!!s.audio)}
     ${volumeRow('音效音量','effectsVolume')}
     ${volumeRow('音乐音量','musicVolume')}
     ${toggle('动态光影','dynamicLighting',s.dynamicLighting!==false)}
     <div><strong>镜头距离</strong>${row(btn('−　缩小','out')+btn('＋　放大','in'))}</div>
     <div role="group" aria-label="命中镜头震动强度"><strong>命中镜头震动</strong>
       <div>${shakeLevels.map(n=>option(n+'%','shake:'+n,(s.shake??100)===n)).join('')}</div>
     </div>
     ${toggle('减少闪光','reduceFlash',!!s.reduceFlash)}
   </div>`
 }
 const chartSources=['落叶林场 · 索道值班室','风车农庄 · 泵站图纸室','白沙渔村 · 海图室']
   .map(place=>'<span class="chart-source">'+place+'</span>').join('　');
 let chartSelection;
 function routeTree(){
   const open=World.storyOpen(s),gold=open&&World.charted(s,'goldChart');
   const total=Number(World.charted(s,'weatherLog'))+Number(World.charted(s,'portLog'));
   const rows=4,nodes=[];
   function documentNode(id,x,y,source){
     const known=World.charted(s,id),count=World.available(s,id),locked=id==='goldChart'&&!open;
     const ready=!known&&count>0&&!locked;
     const state=known?'已收录':locked?'需先拼合航图':ready?'可提交':'待带回';
     const action=known?'':`<div class="forge-action"><small>持有 ${count} / 1 · 优先使用背包，其次仓库</small>
       ${btn('提交 ×1','chartRoute:'+id,'primary',!ready)}</div>`;
     nodes.push({id,x,y,name:db[id],art:ico(id),state,known,ready,locked,
       content:'<p>'+source+'</p><div class="forge-needs">'+(id==='goldChart'?'开通黄金乡，普通贸易站上架金锭和矿材，武器贸易站增售鎏金装备':'白鸥号航图　'+total+' / 2')+'</div>'+action})
   }
   function island(id,icon,x,y){
     const map=Maps.find(m=>m.id===id),reason=World.routeLock(map,s),known=!reason;
     nodes.push({id,x,y,name:map.name,art:ico(icon),state:known?'已开通':'未开通',known,locked:!known,
       content:`<p>${esc(reason||map.hint)}</p><div class="forge-action">${btn('查看航线','chartSail:'+id,'primary',!known)}</div>`})
   }
   documentNode('weatherLog',150,50,'雪松哨站 · 地下气象研究院<br>击败霜眼后搜查档案柜。');
   documentNode('portLog',450,50,'青苔旧港 · 地下隔离中心<br>击败典狱长后搜查档案柜。');
   nodes.push({id:'atlas',x:300,y:150,name:'白鸥号航图',art:ico('map'),known:open,locked:!open,state:open?'已拼合':total+' / 2',
     content:'<p>'+(open?'两张图在灯下重合，铅笔线绕过风眼，分向三座岛。各商铺已收到三岛的货物。':'分别提交风暴档案和封存航线图，同时开通下方三条航线。各商铺随即上架三岛的货物。')+'</p><p>拼合后，远征招募站也能带回第二阶段物资。武器贸易站每天另售 1 件二阶段饰品。</p>'});
   World.storyRoutes.forEach((id,i)=>island(id,['wood','seed','ship'][i],100+i*200,250));
   documentNode('goldChart',150,350,'以下任一处可取得图纸<br>'+chartSources);
   island('goldrealm','goldIngot',450,350);
   const current=nodes.find(n=>n.id===chartSelection)||nodes.find(n=>n.ready)||nodes.find(n=>!n.known)||nodes[2];
   chartSelection=current.id;
   const cards=nodes.map(n=>treeButton({...n,rows,selected:n===current,action:'routeNode:'+n.id})).join('');
   const paths=treePath('M150 50V100H300V150',World.charted(s,'weatherLog'))+
     treePath('M450 50V100H300V150',World.charted(s,'portLog'))+
     treePath('M300 150V250M100 250V200H500V250',open)+
     treePath('M100 250V300H500V250M300 250V300M150 300V350',open)+treePath('M150 350H450',gold);
   return treeView({heading:'<strong>消失的航线</strong>',count:'已收录 '+World.routeItems.filter(id=>World.charted(s,id)).length+' / '+World.routeItems.length,
     rows,paths,cards,wide:true,legend:['✓ 已开通或收录','＋ 可提交','· 待带回',ico('lock')+' 前置未满足'],
     hint:g.peer?'联机出航需要双方各自在家园开通航线。':'资料可分次提交。开通新航线后，商铺立即进货。',
     detail:treeDetails(current.art,current.name,current.state,current.content)})
 }
 function routeList(){
   const stages=new Map();
   Maps.forEach((map,n)=>{
     const stage=map.trial?'离线':'阶段 '+(map.stage??1);
     if(!stages.has(stage))stages.set(stage,[]);
     const cleared=s.cleared.includes(map.id)?'<span aria-label="已撤离">✓</span>':'';
     const locked=g.routeAccess(map).lock;
     stages.get(stage).push(`<button class="tab${map.id==='goldrealm'?' gold-route':''}" data-go="destination:${n}" aria-pressed="${n===destination}">${locked?ico('lock'):''}${esc(map.name)}${cleared}</button>`)
   });
   return [...stages].map(([stage,buttons])=>`<div class="route-stage" role="group" aria-label="${stage}">
     <b aria-hidden="true">${stage}</b><div>${buttons.join('')}</div></div>`).join('')
 }
 const monsterGroups=['机械','野兽','大涨潮','黄金乡','首领'];
 const monsterGroup=k=>Combat.isBoss(k)?4:k.startsWith('gold')?3:Combat.tideKinds.includes(k)?2:Combat.wild.has(k)?1:0;
 let monsterTab=0;
 function summoner(){
   const c=g.run.c,full=c.enemies.length>=g.trialLimit,boss=Combat.frostEye(c);
   const tabs=monsterGroups.map((name,i)=>`<button class="tab" aria-pressed="${monsterTab===i}" data-go="monsterTab:${i}">${name}</button>`).join('');
   const cards=Object.entries(Combat.types).filter(([k])=>monsterGroup(k)===monsterTab).map(([k,{name,hp}])=>{
     const n=c.enemies.filter(e=>e.kind===k).length;
     return btn(`<canvas width="88" height="80" data-monster="${k}" aria-hidden="true"></canvas>
       <span>${esc(name)}<small>生命 ${hp}</small></span>${n?'<b>×'+n+'</b>':''}`,
       'summon:'+k,n?'present':'',full||boss&&Combat.isBoss(k))
   }).join('');
   const tip=full?'场地已满，可清场后重新召唤。':monsterTab===4?'每次只能挑战一位首领。':'点击怪物即可召唤，可重复选择。';
   return `<div class="monster-controls">
     <div class="row spread"><strong aria-live="polite">场上 ${c.enemies.length} / ${g.trialLimit}</strong>
       ${btn('返回家园','endTrial')}${btn('清场回血','clearMonsters')}${btn(c.enemies.length?'开始战斗':'回到大厅','close','primary')}</div>
     <nav aria-label="怪物类别">${tabs}</nav></div>
     <p>战斗已暂停　·　${tip}</p><div class="monster-list">${cards}</div>`
 }
 function drawMonsters(){
   const preview=Combat.create({enemies:[]});
   for(const canvas of ui.querySelectorAll('canvas[data-monster]')){
     const e=Combat.spawn(preview,0,0,canvas.dataset.monster);
     const ctx=canvas.getContext('2d');
     ctx.translate(44,63);
     if(Combat.isBoss(e.kind))ctx.scale(.64,.64);
     Machines.draw(ctx,e,0,0,0)
   }
 }
 function tideAdvisory(map,sky){
   if(!sky.tideId)return '';
   return map.stage>=2?'蓝雨里，提防缝脊猎犬、肉蕊花和抱臂巨躯。':'蓝雨里，提防幽帆鳐、鸣灯水母和裂潮螯。'
 }
 function voyage(){
   const m=Maps[destination],a=World.armory[s.weapon],i=Inventory.equipped(g.pack(),s.weapon,s.weaponId);
   const {lock,temporary}=g.routeAccess(m);
   const key=g.needsHerbalist()&&m.objects.find(o=>o.keyNpc==='herbalist');
   const life=Inventory.maxLife(i);
   const amount=life?' · 耐久 '+Inventory.durability(i)+'/'+life:World.throwable(s.weapon)?' ×'+s.bag[s.weapon]:'';
   const ammo=a?.ammo?World.ammoOrder[a.ammo].filter(k=>s.bag[k]||k===a.ammo).map(k=>db[k]+' ×'+(s.bag[k]||0)).join('　'):'';
   const arrowCount=World.arrowOrder.reduce((n,k)=>n+(s.bag[k]||0),0);
   const arrows=a?.branch==='弓弩'?World.arrowOrder.filter(k=>s.bag[k]||k==='ironArrow'||k==='stoneArrow').map(k=>db[k]+' ×'+(s.bag[k]||0)).join('　')+
     (arrowCount<a.pellets?'　<strong>需要 '+a.pellets+' 支箭，无法射击</strong>':''):'';
   const {hp,damage}=Combat.stageStats(m.stage);
   const forecast=World.weather(g.s,m);
   const threat=m.stage>1?`<div class="route-threat">敌人生命 +${Math.round(100*(hp-1))}%　伤害 +${Math.round(100*(damage-1))}%</div>`:'';
   return `<div class="chart-room">
     <section class="chart"><div class="routes" role="group" aria-label="目的地">${routeList()}</div>
       <canvas data-preview="${destination}" width="480" height="400" aria-label="${esc(m.name)}地形"></canvas>
       <small>${m.w} × ${m.h} 格　·　北朝上　·　当地天气 <b id="destinationWeather">${forecast.name}</b><span id="destinationTide">${tideAdvisory(m,forecast)}</span></small>
     </section>
     <section class="briefing">
       <h2>${esc(m.name)}</h2>${threat}<p>${esc(m.subtitle)}</p>
       ${lock?`<div class="gold-route-hint"><strong>${ico('tower')}${lock}</strong>
         <p>${m.id==='goldrealm'&&World.storyOpen(s)?'图纸任选一处取得，带回后在灯塔提交。<br>'+chartSources:'雪松哨站 · 霜眼守卫的风暴档案<br>青苔旧港 · 典狱长封存的航线图'}</p></div>`:'<p>'+esc(m.hint)+'</p>'}${m.id==='goldrealm'&&!lock?'<p class="gold-warning">黄金诅咒 · 每层降低 2% 攻速和移速，上限 20 层。返航后解除。黄金卿免疫。</p>':''}
        ${key?'<p><strong>关键 NPC · '+herbalistName()+'</strong>　曙光港西侧（'+key.x+'，'+key.z+'），必定出现。'+herbalistEffect+'</p>':''}
       <div class="sail-loadout">
         <button data-go="bag">${ico(s.weapon)}${itemText(s.weapon,db[s.weapon],i)}${amount} ${ico('med')}药膏 ×${s.bag.med||0}<small>调整装备 ›</small></button>
         ${ammo||arrows?'<div>'+ (ammo||arrows)+'</div>':''}
          ${m.trial?'':'<div>'+btn(ico('people')+'通常 NPC · '+(s.queue.length?esc(g.residentName(s.queue[0])):'无人')+' ›','friends')+btn('联机好友 ›','net')+'</div>'}
       </div>
       ${btn(lock?ico('lock')+'航线未开通':ico('ship')+(temporary?'临时出航 · 免解锁':g.peer?'双人出航':'独自出航'),'go:'+destination,'primary depart',!!lock||g.peer&&!g.coop)}
       ${g.canTravelAll()&&m.basement?row(btn(ico('lift')+'直达'+esc(m.basement.name),'below:'+destination)):''}
       <small>${m.trial?'靠近召唤器按 '+hot('F')+' 选择怪物。试玩期间使用临时存档，倒下、离开或刷新后恢复原有装备和物品，战利品不会带回。':
         '绿圈内按 '+hot('F')+' 坚守 2.5 秒撤离。失败或放弃会失去全部随身物品、背包、护具和饰品。'+(g.awayGuest?'独自出航会结束本次拜访。':g.peer?'双人需一同到达，各自带回自己拿到的物资。':'')}</small>
     </section></div>`
 }
 function atlas(r){
   const mark=Quests.target(g);
   const controls=r?row(btn('全图','chart:all',localMap?'':'chosen')+btn('周边','chart:local',localMap?'chosen':'')+'<span id="coords"></span>'):'';
   return `<div class="chart-room"><section class="chart">${controls}<canvas id="atlas" width="520" height="396"></canvas></section>
     <section class="briefing"><h2>${r?esc(g.w.map.name):'潮生岛'}</h2>
     <ul class="legend">${mark?'<li>红旗　'+esc(mark.label)+'（'+Math.round(mark.x)+'，'+Math.round(mark.z)+'）</li>':''}<li>白箭头　我的位置</li>${g.peer?'<li>蓝点　队友</li>':''}
     ${r?'<li>金色菱形　可搜刮物资</li><li>红点　敌人</li><li>'+(r.c.grove?'青色标记　林间木门':r.below?'青色标记　升降机':'绿箭头　撤离点')+'</li>'+(!r.below&&r.found?'<li>青色标记　'+(g.w.hatch?.deerGate?'林间木门':g.w.map.id==='tideport'?'隔离中心':'检修井')+'</li>':''):''}</ul>
     ${r?'<p>'+(g.w.map.report?'<strong>'+esc(g.w.map.report)+'</strong><br>搜查警戒物资会惊动附近机械。<br>':'')+esc(g.w.map.hint)+'</p>':!g.guest?row(btn('选择航线','sail','primary')+btn('岛屿管理','house')):''}
     </section></div>`
 }
 // Use the same paper and marginalia in the field and in the memoir.
 // Resolve saved IDs against the current maps, never reveal undiscovered entries.
 let reading;
 const paperMark={letter:'信',ledger:'簿',notice:'告'};
 function paperBody(text){
   if(!text.includes('\t'))return '<div class="paper-text">'+esc(text)+'</div>';
   const [head,...rows]=text.split('\n').map(line=>line.split('\t'));
   return '<table><thead><tr>'+head.map(label=>'<th scope="col">'+esc(label)+'</th>').join('')+
     '</tr></thead><tbody>'+rows.map(cells=>'<tr>'+cells.map(value=>'<td>'+esc(value)+'</td>').join('')+
       '</tr>').join('')+'</tbody></table>'
 }
 function paperSheet({form,place,name,text,note}){
   return `<article class="paper-sheet ${form}">
     <div class="paper-source"><i aria-hidden="true">${paperMark[form]}</i>${esc(place)}</div>
     <h2>${esc(name)}</h2>
     ${paperBody(text)}
     ${note?'<div class="paper-note">'+esc(note)+'</div>':''}
   </article>`
 }
 function paperIndex(){
   const groups=[];
   function add(name,papers){
     const pages=papers?.filter(o=>World.hasReadPaper(s,o));
     if(pages?.length)groups.push({name,pages})
   }
   add('潮生岛',World.homePapers);
   for(const m of window.Maps||[]){
     add(m.name,m.papers);
     if(m.basement)add(m.basement.name,m.basement.papers)
   }
   return groups
 }
 function folio(){
   const groups=paperIndex(),pages=groups.flatMap(group=>group.pages);
   if(!pages.length)return `<div class="memoir-empty">${ico('memoir')}<strong>还没有收录纸页</strong>
     <p>靠近闪着微光的信件、账册或告示，按 <kbd>${hot('F')}</kbd> 阅读。<br>读过的纸页会收进这本回忆录。</p></div>`;
   const current=pages.find(p=>p.id===reading?.id)||pages.find(p=>p.id===s.readPapers.at(-1))||pages[0];
   const i=pages.indexOf(current);
   const entries=groups.map(({name,pages})=>`<div class="paper-group"><h2>${esc(name)}</h2>${pages.map(p=>
     `<button data-go="reread:${esc(p.id)}" aria-current="${p===current}"><i>${paperMark[p.form]}</i>${esc(p.name)}</button>`).join('')}</div>`).join('');
   const turn=(label,p)=>btn(label,p?'reread:'+p.id:'','',!p);
   return `<div class="memoir">
     <nav aria-label="回忆录目录">${entries}</nav>
     <div class="memoir-page" aria-live="polite">${paperSheet(current)}
       <div class="paper-actions">${turn('‹ 上一篇',pages[i-1])}<small>第 ${i+1} / ${pages.length} 篇</small>${turn('下一篇 ›',pages[i+1])}</div>
     </div></div>`
 }
 let returnReceipt;
 function returnHeading(){
   const count=g.returnCargo?.count||0,guest=g.guest;
   const noStore=!guest&&!World.warehouses(s).length;
   let note;
   if(returnReceipt?.error)note=returnReceipt.error;
   else if(returnReceipt){
     const {moved,left,shipped}=returnReceipt;
     note=shipped?'已寄出 '+moved+' 件，回家后到岛心按 '+hot('F')+' 打开快递盒':
       '已入库 '+moved+' 件'+(left?'，仓库空间不足，剩余 '+left+' 件留在背包里':'')
   }else if(!count)note='没有可转移的物资';
   else if(noStore)note='尚未建造仓库，物资留在背包里';
   else note='本次收获可转移 '+count+' 件，'+(guest?'回家后到岛心取件':'保留手持和穿戴装备');
   const action=returnReceipt?.moved?ico('check'):
     btn(ico(guest?'parcel':'warehouse')+(guest?'快递回家':'一键入库'),'transferReturn','chosen',!count||noStore);
   return `<div class="return-cargo"><div><h2>带回物资</h2><small role="status">${esc(note)}</small></div>${action}</div>`
 }
 let nestNight;
 function nestView(){
   const id=workstation.petId,pet=Pets.get(s,id),now=Date.now(),state=Pets.status(pet,now);
   const count=World.available(s,'petEgg'),active=Pets.follower(s);
   nestNight=Pets.night(s);
   const portrait=(kind,sleep=false)=>`<canvas data-pet="${kind}" width="96" height="88" data-sleep="${sleep}" aria-hidden="true"></canvas>`;
   const info=kind=>`<strong>${Pets.species[kind].name}</strong><small>${Pets.effect(kind)}</small>`;
   const timer=end=>`<time data-pet-end="${end}">${expansionTime(end-now,true)}</time>`;
   let body='';
   if(!pet){
     body=`<div class="nest-focus">${ico('petEgg')}<div><h2>空草窝</h2>
       <p>背包和仓库中有 ${count} 枚蛋。孵化需要 30 分钟，离线也计时。</p></div>
       ${btn('放入蛋孵化','pet:incubate','primary',!count)}</div>`;
     const waiting=(s.pets||[]).map((p,i)=>{
       if(!p.leaveAt)return '';
       const away=Pets.status(p,now)==='away';
       return `<div class="nest-focus">${portrait(p.kind)}<div><strong>${esc(Pets.nameOf(p))}</strong>
         <small>${p.name?Pets.species[p.kind].name+' · ':''}${Pets.effect(p.kind)}</small>
         <p>第 ${i+1} 只 · ${away?'已离岛':'距离岛 '+timer(p.leaveAt)}</p></div>
         ${btn(away?'召回入住':'安置到这里','pet:settle:'+(i+1),'primary')}</div>`
     }).join('');
     if(waiting)body+='<h2>需要新窝的宠物</h2>'+waiting;
     body+='<h2>可能孵出</h2><div class="nest-kinds">'+Pets.kinds.map(k=>'<div>'+portrait(k)+info(k)+'</div>').join('')+'</div>'
   }else if(state==='egg'){
     body=`<div class="nest-focus">${ico('petEgg')}<div><h2>孵化中 · 还有 ${timer(pet.hatchAt)}</h2>
       <progress max="${Pets.hatchTime}" value="${Pets.hatchTime-pet.hatchAt+now}"></progress>
       <p>破壳后会自动入住。孵化期间可以搬迁草窝。</p></div></div>`
   }else{
     const chosen=s.petFollower===id;
     body=`<div class="nest-focus">${portrait(pet.kind,nestNight)}
       <div>${editor({id,name:Pets.nameOf(pet)})}
         <small>${pet.name?Pets.species[pet.kind].name+' · ':''}${Pets.effect(pet.kind)}</small>
         <p>第 ${id} 只 · ${nestNight?'正在窝里睡觉':chosen?'跟随中':'在草窝附近活动'}</p></div>
       ${editingName!==null?'':chosen?btn('留在家里','pet:rest'):btn(active?'切换跟随':'带上它','pet:follow','primary')}</div>`
   }
   return `<section class="nest-panel">${body}
     <h2>${active?'当前携带 · '+esc(Pets.nameOf(Pets.get(s,s.petFollower)))+'　'+Pets.effect(active):'尚未携带宠物'}</h2>
     <p>只能携带一只。没带上的宠物白天在自己的草窝附近活动。宠物不参战，远征失败也不会丢失。每天 21:00 回窝，04:00 醒来，睡觉期间加成保留。</p>
     <p>拆窝后，宠物会在岛上等 24 小时（现实时间）。可在空草窝重新安置，离岛后也能召回。</p>
     ${!pet?'<p>远征保险柜和空投各有 0.5% 的机会出现蛋。食品售货铺的鸡蛋只能用来做菜。</p>':''}</section>`
 }
 function content(){
   if(page==='paper')return paperSheet(reading)+`<div class="paper-actions">
     ${btn(ico('memoir')+'已收入回忆录 ›','folio')}${btn('<kbd>'+hot('F')+'</kbd> 收好','close','primary')}</div>`;
   if(page==='folio')return folio();
   if(page==='quests')return journal.content();
   if(page==='phone')return telephone.screen();
   if(page==='calling')return telephone.conversation();
   const scene=story?.content(page);
   if(scene!==undefined)return scene;
   if(Object.hasOwn(trees,page))return research();
   const r=g.run;
   switch(page){
     case 'market':return market();
     case 'loadoutStation':return loadout.view();
     case 'grassNest':return nestView();
     case 'search':return packUI.search();
     case 'bag':return packUI.view();
     case 'house':return manageIsland();
     case 'craft':return production();
     case 'skins':case 'friends':case 'newLook':return roster.content(page);
     case 'tower':return routeTree();
     case 'sail':return voyage();
     case 'summoner':return summoner();
     case 'map':return atlas(r);
     case 'journal':return (s.log.length?'<h2>最近航行</h2>'+s.log.slice(0,4).map(a=>'<p>'+esc(a.map)+' · '+esc(a.reason)+(!a.success?' · 遗失 '+Object.values(a.loot).reduce((n,x)=>n+x,0)+' 件':'')+(a.friend?' · '+esc(a.friend)+' 成为岛民':'')+'</p>').join(''):'')+
       '<h2>行动记录</h2>'+(recent.map(t=>'<p>'+esc(t).replaceAll('\n','<br>')+'</p>').join('')||'<p>还没有行动记录。收获、建造或出航后可以在这里回看。</p>');
     case 'help':return '<p><strong>纸质文件</strong>　靠近闪着微光的信件、账册和告示，按 '+hot('F')+' 阅读，再按 '+hot('F')+' 收好。纸页不占背包，可在「回忆录」里按地点重读。</p>'+(r?'<p><strong>'+esc(g.w.map.name)+'</strong>　'+(g.w.map.report?'<strong>'+esc(g.w.map.report)+'</strong><br>搜查警戒物资会惊动附近机械。<br>':'')+esc(g.w.map.hint)+'</p>':'')+
       `<h2>常用操作</h2>
       <div class="guide-keys"><span><kbd>${hot('WASD')}</kbd> 移动</span><span><kbd>${hot('ShiftLeft')}</kbd> 翻滚</span><span><kbd>${hot('Space')}</kbd> 跳跃</span><span><kbd>${hot('F')}</kbd> 互动</span></div>
       <div class="guide"><details name="guide"><summary>${ico('map')}移动、视角与导航</summary>
       <p><strong>队伍聊天</strong>　联机后按 Enter 或点左下角「聊天」，再按 Enter 发送，按 Esc 取消。家园和远征共用聊天记录，退出房间后清空。打字时游戏照常进行。</p>
       <p><strong>视角</strong>　移动鼠标让角色转向，${hot('WASD')} 可横移、后退。按住 ${hot('Q')} 向左、${hot('E')} 向右缓慢旋转，松开即停。附近有多个 ${hot('F')} 交互目标时，滚轮切换目标，按住 Ctrl 滚轮缩放。其他时候直接滚轮缩放。联机时各自控制视角。</p>
       <p><strong>任务和教学</strong>　按 ${hot('L')} 打开任务册，追踪目标或领取奖励。地图上的红旗指向当前目标。跟着金框和挚友的提示操作，点 × 跳过当前提示，也可随时关闭「教学提示」。按 ${hot('P')} 使用海岛电话，接听和回拨都不影响任务进度。</p>
       <p><strong>航线</strong>　在家园按 ${hot('M')} 选岛。在家园灯塔按 ${hot('F')}，提交风暴档案和封存航线图，开通第二阶段的三座剧情岛。离线上帝模式可临时前往全部地图。✓ 表示已从该岛成功撤离。阶段越高，敌人的生命和伤害越高。每次出航随机开放一条临时通路，并标出两处额外物资。</p>
       <p><strong>导航</strong>　远征时按 ${hot('Tab')} 查看北朝上的全图或周边。沿石阶和斜坡上下高地，到海边绿圈撤离。科考站可从南门走入，靠近仪器和物资按 ${hot('F')}。被山峰挡住时，按 ${hot('Q')} 或 ${hot('E')} 转动镜头。</p>
       <p><strong>科考站</strong>　红顶测气象，碟形天线接收短波，蓝色拱顶存放冰芯，十字屋顶提供医疗物资，风机下能找到零件。温度、风速和气压分别以 °C、m/s 和 hPa 计。打开行动记录可回看观测值、物资和电台线索。</p>
       <p><strong>移动</strong>　按 ${hot('ShiftLeft')} 或 ${hot('ShiftRight')} 沿移动方向翻滚，原地时向面朝的方向翻滚。基础消耗 32 点体力，佩戴磨损的登山扣后降至 24 点，翻滚期间短暂无敌。按 ${hot('Space')} 跳上家园的一格台阶。</p>
       </details><details name="guide"><summary>${ico('bag')}背包与快捷栏</summary>
       <p><strong>背包</strong>　${hot('B')} 或头像打开个人页。单击物品查看详情，拖到空格移动。长按物品进入多选，点选多组物品后可批量丢下或售出。先调数量再拖动可拆分，拖动时按 ${hot('R')} 旋转。整组拖到另一件上可互换位置，同类物品优先堆叠。把背包或随身栏里的物品拖到面板外松手即可丢在脚边。负重上限 30 kg，换包时物品自动转入新包，放不下或超重时无法更换。旧空包优先收入新包，空间或剩余负重不足时留在脚边。空包占 4～8 格，可放进背包、仓库或其他容器。装有物品时须先清空才能收纳。卸下后保留六格随身栏，背包和包内物资留在脚边。靠近按 ${hot('F')} 存取、捡起或换上。头盔和盔甲卸下时若放不下，也会掉在脚边。</p>
       <p><strong>装备</strong>　点击模型可转身。左侧可穿戴头盔、盔甲和背包。饰品栏可穿戴 6 件不同的饰品，同名只能装备一件。回岛后点击「外观」换装。</p>
       <p><strong>黄金乡</strong>　在落叶林场索道值班室、风车农庄泵站图纸室或白沙渔村海图室搜查档案柜，带回一张航线图纸交给家园灯塔，即可开通这条支线。受黄金诅咒的生物每层降低 2% 攻速和移速，最高 20 层，死亡时掉落巫诅之金。它可以等量替代金锭。黄金卿免疫黄金诅咒。搜查他的遗骸可取得黄金国永生药和 1 块巫诅之金。</p>
       <p><strong>饰品装配桌</strong>　岛屿 ${islandNodes.accessoryBench.level} 级后在木屋科技树解锁，用建造锤在「生产」中建造。远征可搜到成品或图纸，贸易站偶尔出售图纸。成品可直接穿戴，使用图纸才会学会配方。装配桌的科技树可强化配方，最高 +${World.maxForgeLevel}。</p>
       <p><strong>合成饰品</strong>　按配方消耗两件指定饰品，部分配方还需材料。先卸下要用的饰品，装配时优先消耗低品质原件。成品只占 1 个饰品栏，重新随机品质和附加属性。拼合白鸥号航图后可找到暗器大师。从任意一座二阶段剧情岛成功撤离后，还能找到致命毒刀带。这两件饰品及其图纸都不需要开通黄金乡。</p>
       <p><strong>饰品品质</strong>　固有效果不随品质变化。白、绿、蓝、紫、金分别有 ${Inventory.affixCount.join('、')} 条随机附加属性。每条有 ${Inventory.corrosionChance*100}% 概率变成负值，称为「腐蚀涂层」。传说饰品随机翻倍一条，包括负值。合成品与原件同穿时，重复能力取较强的一项，附加属性可叠加。</p>
       <p><strong>固定挂位</strong>　按 ${hot('1')} 取用腰挂，按 ${hot('2')} 取用背挂。要换武器，按 ${hot('B')} 打开背包，将武器拖到主手、副手或背挂。左侧两个快捷格自动显示挂位上的武器，不能直接替换、换位或清空。</p>
       <p><strong>出征物品</strong>　${hot('3')}、${hot('4')} 在家园和远征时共用。把背包里的道具或武器拖到物品格即可绑定。每种物品只能绑定一格。拖动同栏的两个物品格可换位，右键或连点同格可清除。岛上点「全部出征格」可提前配置。点「清空物品格」会保留腰挂和背挂。</p>
       <p>点拳头图标或按任一空物品格对应的键切换空手，靠近敌人用左键或 ${hot('J')} 出拳。${keyFor('hammer')} 建造，${hot('V')} 管理岛屿，${hot('C')} 换装，${hot('N')} 联机，${hot('Tab')} 查看区域。</p>
       <p><strong>一键整理</strong>　「整理背包」合并同类物品，按类别排列，随身栏和已穿戴装备保持原位。「整理仓库」从打开的仓库开始整理整组相连仓库。不同品质或加工状态的物品会分开存放。</p>
       <p><strong>快速转移</strong>　容器和仓库两侧都有「一键转移」和「一键堆叠」。在「取到背包」或「存入容器」下选择操作。转移会先合并同类物品，再用空格。堆叠只补对面已有的物品堆。批量存入包括随身栏，保留手持武器和穿戴装备。空间或负重不足时，剩余物品留在原处。</p>
       <p><strong>单组操作</strong>　按住 Shift 左键点击物品可快速存取，装备页在背包与随身栏之间转移。容器两侧的物品都能点「丢下」，按选定数量放在脚边。</p>
       <p><strong>木屋</strong>　靠近木屋按 ${hot('F')}，或按 ${hot('V')}。在「管理」中安排种地、制作、贸易、采石、伐木和远征工作。${farmHelp}每安排 1 人制作，所有设施的制作速度提高 ${World.craftBonusPerWorker}%。切换到「科技树」，点等级节点支付材料，开始扩建。离线时照常计时，到时回到该节点点「确认扩建」才会升级。每行列出该等级可研究的设施。点设施查看解锁消耗，点前置设施可跳到对应等级。除木屋外，每种建造项目都要先在这里解锁。</p>
       <p><strong>大木屋</strong>　岛屿升至 ${islandNodes.largeCabin.level} 级后，在科技树对应等级一行解锁。用建造锤在「建筑」中选大木屋，找一块 ${cabinSize} 格的平地，正门外留一格同高度的空地。从正门走进去，靠近工作台按 ${hot('F')} 打开管理和科技树。按 ${keyFor('hammer')} 选「家具」布置房间，按 ${keyFor('carry')} 搬动家具。</p>
      <p><strong>连续建造</strong>　按 ${keyFor('hammer')} 选中建造锤，在快捷栏上方选分类和物品。点击带锁的项目可查看木屋科技树。数字是随身和仓库材料合计可建的数量。按 ${hot('R')} 或点「旋转」顺时针转 90°，每点一次空地按当前朝向建一件。点「返回」换分类，右键、Esc 或点「×」收锤。搬迁已有设施按 ${keyFor('carry')}，拆除自建设施按 ${keyFor('pick')} 后点击，可取回全部材料。</p>
       <p>在围墙上留一格装门，靠近按 ${hot('F')} 开关。开门后圈内仍算室内。清理菜田南边的苹果树与石块可腾出枪械厂的空地。</p>
       <p><strong>采石场与伐木场</strong>　岛屿 ${islandNodes.quarry.level} 级后，在木屋科技树解锁，在「生产」中选择，找 2×2 格平地建造。到空岗按 ${hot('F')} 安排 1 名居民，也可在木屋或交谈时分配。采石场产${db.stone}，伐木场产${db.wood}，每隔现实时间 ${World.siteInterval/60000} 分钟产 1 份。离线也会生产。主产物存满 ${World.siteCapacity} 份后暂停，到现场按 ${hot('F')} 收取。</p>
       <p><strong>额外收获</strong>　每产出 1 份主产物，都有 ${siteChance} 的概率额外获得 1 份物品。触发时按下列比例随机选一种。<br>采石场　${siteDrops('quarry')}<br>伐木场　${siteDrops('lumberyard')}</p>
       <p><strong>草窝与宠物</strong>　岛屿 1 级后在木屋研究草窝，从「设施」中建造。远征保险柜和空投各有 0.5% 的机会出现蛋。靠近草窝按 ${hot('F')} 放入蛋，现实时间 30 分钟后自动孵化。每窝一只，最多携带一只。搬迁保留绑定，拆除后宠物在岛上等 24 小时，离岛后可在空窝召回。</p>
       <p><strong>潮汐老虎机和船长轮盘</strong>　研究贸易站后，在木屋科技树依次解锁 ${islandNodes.slotMachine.level} 级的老虎机和 ${islandNodes.roulette.level} 级的轮盘。在「设施」里建好，靠近按 ${hot('F')}。押金币赢金币，押收藏工艺品赢饰品或图纸，押武器有机会升品，也可能永久失去这把武器。各押法长期平均都会亏损。背包装不下的奖品可回原机器领取。</p>
       <p><strong>远征装配站</strong>　岛屿 ${islandNodes.loadoutStation.level} 级后在木屋科技树解锁，在「生产」中建造。靠近按 ${hot('F')} 从全岛仓库取用装备和补给，也能按当天售价向有人值守的武器贸易站购买。装备枪械或弓弩后自动列出适配弹药，也可点击主手、副手或背挂的武器补充弹药。选择「随身」可把多余物品存回仓库。</p>
       <p><strong>远征招募站</strong>　岛屿 ${islandNodes.expeditionPost.level} 级后在木屋科技树解锁，在「生产」中选择，找 2×2 格平地建造。到空岗按 ${hot('F')} 或在木屋安排 1 人驻扎，每 ${expansionTime(World.expeditionInterval)} 完成一次远征，离线也计时。木屋可查看返程时间和带回的物资。空岗或存满 ${World.expeditionCapacity} 批物资后暂停，到招募站按 ${hot('F')} 领取。</p>
       <p><strong>驻扎收获</strong>　居民能带回灯塔已开放阶段的物资，拼合白鸥号航图后增加第二阶段物资。每次收获略少于亲自远征，稀有及以上品质的物品获取概率减半，不会带回专属物品。</p>
       <p><strong>仓库</strong>　在木屋科技树中解锁后，按 ${keyFor('hammer')} 建造，每座 120 格。同高度共边的仓库相连，靠近任一座按 ${hot('F')} 打开整组。可直接换上仓库中的空包。按 ${keyFor('carry')} 搬迁时物品随仓库移动，清空后可拆除。建造、种植和制作会从已建仓库补足材料。</p>
       <p><strong>道具</strong>　白色普通、绿色优良、蓝色稀有、紫色史诗、金色传说。在背包中选中物品查看模型，选择数量后可丢下。靠近一组地面物品按 ${hot('F')} 直接拾取，多组时打开「附近物资」，取走最后一组后自动关闭。地上的背包和残骸可单独打开。</p>
       <p><strong>工艺品</strong>　把描金瓷瓶、翡翠鲸雕或鎏金怀表放进出征格，按对应快捷键或点快捷栏选中。在自己的岛上，左键点空地摆放，按 ${keyFor('carry')} 搬运，靠近按 ${hot('F')} 收回。也可在背包中点「放置」。摆件按背包里的原始宽高占地，框内各格须平整、空闲。旧位置放不下的摆件会装进单格木箱，收回背包后恢复原物。远征时只能丢下，左键仍可攻击。选中后右键丢下 1 件。家园中可连续放置同类物品，直到用完、按 Esc 或切换工具。触屏点空地摆放，点快捷栏上方的「丢下 ×1」或「取消」操作。</p>
       </details><details name="guide"><summary>${ico('search')}搜刮、贸易与科技</summary>
       <p><strong>远征安全</strong>　查看背包、搜刮或阅读时，敌人仍会攻击。被击中时会自动关闭页面，即使护盾挡住了伤害。</p>
     <p><strong>搜刮</strong>　按 ${hot('F')} 打开容器，物品依次显现，已显现的可以立即拿走。点选容器里的物品，可直接穿戴护具、换包、使用药品或取出并手持武器。容器、随身栏和背包之间可双向拖动。整组拖到另一件物品上，双方都放得下就能互换，同类物品优先堆叠。未取走的物品留在原处。</p>
       <p><strong>科技与制作</strong>　按 ${keyFor('hammer')} 选择建造，靠近铁匠铺、枪械厂、炼药桌、附魔台或饰品装配桌按 ${hot('F')}。「科技树」显示已学和下一步可研究的节点。选中配方，用「−」「＋」或「最大」设定批数，按「制作」扣料排队。同类设施共用队列，离开后继续制作。未完成可取消退料，完成后点「收取」或「全部收取」，背包装不下的成品会保留。</p>
       <p><strong>贸易站</strong>　每座站各需一名居民值守。靠近空岗按 ${hot('F')} 安排工作，营业时按 ${hot('F')} 选择「交易」查看柜台，点击姓名牌可以换岗。只有普通贸易站有人值守时，才能在自己的岛上出售物品。背包、随身栏和仓库都可直接出售。点物品可调节出售数量，长按可多选，核对清单和总价后再确认。普通贸易站每天零点随机上架 ${World.marketSlots} 种常规商品。每种种子都单独抽取，有时一颗也没有。图纸和硝磺草种子上架时各占 1 格。背包详情和「全部报价」显示单件收购价，涨跌幅以基准价为参照。当天价格固定，卖出的数量会影响接下来三天的行情。手持和穿戴中的装备需先卸下。</p>
       <p><strong>航线来货</strong>　在灯塔拼合白鸥号航图后，各商铺立即增设货位。普通贸易站新到硬芯木、亚麻绳和潮纹珠，武器贸易站可抽到林卫长斧、风车猎弓、破浪长枪、林巡步枪、潮汐猎铳和潮纹防具。远行物资站供应鎏金弹和鎏金霰弹，每种每天限购 3 组。开通黄金乡后，再增加金矿、金锭、鎏金钢、鎏金弯刀、鎏金手铳和鎏金防具。专属物品不会上架。离线上帝模式的临时通行不解锁货源。</p>
       <p><strong>健身房</strong>　岛屿 ${islandNodes.gym.level} 级后可研究。按 ${hot('F')} 打开练体科技树。先练强身 1 级，再选分支。强身提升生命上限，凝神提升魔力上限，耐力提升体力上限，各可升至 ${World.maxGymLevel} 级。每次升级都要消耗材料和金币，最后两级的费用逐级翻倍。</p>
       </details><details name="guide"><summary>${ico('sword')}武器、法术与远征</summary>
       <p><strong>安全撤离</strong>　结算时点「一键入库」，将本次收获存入全岛仓库，放不下的留在背包。做客时可点「快递回家」，每次单独装一盒。回到自己的岛后，在岛心按 ${hot('F')} 开盒，取空后盒子消失。手持、挂装和穿戴装备都会保留。</p>
       <p><strong>远征失败</strong>　死亡或放弃将失去全部携带物品、背包本体与穿戴装备。仓库、金币和已学科技保留。双人倒地可按 ${hot('F')} 救援，全队倒下才结算。</p>
       <p><strong>断线重连</strong>　访客掉线后，岛主可继续游戏、换层或撤离。访客可在 3 分钟内用原浏览器打开相同地址重连。岛主掉线时远征暂停。超时按放弃处理，岛主放弃则双方失败。</p>
       <p><strong>武器贸易站</strong>　岛屿升至 ${islandNodes.armsMarket.level} 级后，在木屋科技树依次解锁贸易站和武器贸易站。每座武器站每天零点从已开放的阶段中抽取 4 种武器、1 件护具和 1 个背包，航线来货另算。白鸥号带来的饰品每款限购 1 件。闲置装备由普通贸易站收购。武器、护具和背包每款每天有 2～3 件，飞刀为 2～3 组，每组 6 把。购买时保留展示品质，配方仍需另行学习。同款传说武器或防具的买价为普通的 20 倍，出售时各品质同价。</p>
       <p><strong>药膏</strong>　按 ${hot('H')} 优先使用药量最少的一罐，也可在背包或容器中选一罐涂抹。每罐 ${World.salve.capacity} 点药量，每秒消耗 ${World.salve.rate} 点，剩余药膏可下次再用。在炼药桌用心心草和棉花制作。</p>
       <p><strong>用药和维修</strong>　期间可半速移动，不能攻击、跳跃或翻滚。按 Esc 或点击进度条可停止，受击也会中断。药水和急救包开封即消耗。打开背包或容器时战斗照常进行。</p>
       <p><strong>装备维修</strong>　在背包中选择维修箱，修理手持武器、已戴头盔或身穿盔甲。头盔每次受击损耗 1 点，盔甲损耗 2 点，耐久耗尽时失去防护，修好后恢复。</p>
       <p><strong>远行物资站</strong>　岛屿升至 ${islandNodes.supplyMarket.level} 级并解锁贸易站后可研究。安排居民值守，每天零点从 11 种常规物资中抽取 6 种，其中药品最多 1 种。航线来货另算。三款维修箱各限购 2 只，在家园和远征中都能用。每只自带 100 点耐久，装备品质越高，转化率越低。室外选中战利品可用气球送回最多 3 件，阵亡后仍能取回。</p>
       <p><strong>防具品质</strong>　铁匠铺每件防具单独抽取品质，完工后在制作队列揭晓。防具品质影响耐久上限和减伤。稀有、史诗防具每击多减 1 点，传说多减 2 点。每张配方可在铁匠铺的「防具」页单独强化。</p>
       <p><strong>武器阶段与品质</strong>　地图或商铺的阶段高于武器时，掉落或进货更容易出现高品质武器。制作和搜获的每件武器独立抽取品质，飞刀每批共用一个品质。学习配方后可在对应科技树花金币强化 20 次。制作与购买最高为金色。配方传说概率从 0% 提升至 30%。各档依次为同阶段进货概率、基础伤害加成、耐久上限加成。${Inventory.qualities.slice(0,Inventory.gold+1).map((q,i)=>'<br><span style="color:'+q.color+'">'+q.name+'</span>　'+Inventory.marketChances[0][i]+'%　+'+q.damage+'%　+'+q.life+'%').join('')}</p>
       <p><strong>武器伤害</strong>　背包显示当前装备和弹药下的伤害，已计入品质、食物和饰品加成。物理伤害与对应的近战或远程加成相加。法术伤害加成影响攻击法术、召唤物和火把的燃烧。毒伤属于炼金伤害，按整段计算，重复中毒只刷新时间。穿甲、叠层和对中毒目标增伤等效果在命中时判定，敌人的护甲会影响最终伤害。</p>
       <p><strong>第二阶段卷轴</strong>　在二阶段地图的档案柜里可以找到两种新卷轴，带回岛上使用。裂风术消耗 16 魔力，向前扇形射出三道风刃，贴近时可同时击中一个目标。回气术消耗 18 魔力，为自己和 4 格内的队友恢复 30 点体力，墙壁会阻挡法术。体力都满时不会消耗魔力。</p>
       <p><strong>武器挂位</strong>　腰挂（${hot('1')}）可放两把单手武器或一把双手武器。精钢长刀和鎏金弯刀都占用双手。背挂（${hot('2')}）可放任意一把武器。挂位不占背包格，按原重计算。从容器或附近物资中也能直接装备到挂位。</p>
       <p><strong>双持</strong>　左键或 ${hot('J')} 用主手，右键或 ${hot('K')} 用副手。双近战或双手枪同时按住两键可交替攻击，连续换手时攻速提高 10%。双持时按 ${hot('F')} 互动，单持时也能右键互动。</p>
       <p><strong>家园练习</strong>　在背包选武器，装备到挂位或点「临时手持」。用鼠标瞄准或按 ${hot('J')} 试招，触屏可点攻击键和副手键。练习保留体力和魔力消耗，攻击不扣弹药、飞刀和耐久，不伤害岛民或建筑。</p>
       <p><strong>火把</strong>　在铁匠铺完成冶铁升级后，用 1 份木材学习火把，再用 1 份木炭和 1 份木材制作。${Inventory.spec.torch.description}挥击命中时造成物理伤害，并使敌人持续受到魔法伤害。再次命中会刷新燃烧时间。</p>
       <p><strong>远征武器耐久</strong>　同种武器可以重复制作，每把单独计算耐久。近战每次挥击命中、远程每次发射或成功施法消耗 1 点耐久。耐久耗尽后，优先用包里的同类武器补位。没有备用武器时，双持会保留另一把。飞刀每次投出消耗 1 把。</p>
       <p><strong>剧毒药水</strong>　单手炼金投掷物，可装在主手、副手或背挂，也可以临时手持。快捷键取用后，按住对应的攻击键连续投掷，每 ${World.poison.delay} 秒投 1 瓶。射程 ${World.poison.range} 格，落地后形成半径 ${World.poison.radius} 格的毒水滩，持续 ${World.poison.poolSeconds} 秒。滩内敌人每秒受到 ${WeaponDamage.poolDamage(g.pack())} 点炼金伤害。点「饮用（中毒）」会让自己中毒。</p>
       <p><strong>附毒</strong>　在背包里把剧毒药水拖到武器或箭矢上，每次用 1 瓶。近战冷兵器接下来 ${World.poison.attacks} 次攻击附毒，挂位上的武器也能直接附毒。飞刀和箭矢整组附毒。绿色「毒」标记旁的数字表示剩余攻击次数。</p>
       <p><strong>回收飞刀和箭矢</strong>　命中敌人或墙壁时可能损坏，飞刀品质越高越不易损坏。靠近未损坏的飞刀或箭矢按 ${hot('F')} 拾取，回收后附毒消失。饰品额外投出的飞刀无法回收。</p>
       <p><strong>远征装备</strong>　铁匠铺可从冶铁升级或石箭起步。弓弩依次使用高爆箭、铁箭和石箭，同类优先使用附毒箭。齐射可混用铁箭和石箭，箭数不足时无法射击。怪物有极低概率掉落符合地图阶段的武器或饰品，第二阶段还有机会掉落潮纹或鎏金防具。拿到成品不会解锁配方。霜眼和典狱长有小概率掉落武器或弹药图纸。普通贸易站、武器贸易站和远行物资站每天各有 ${World.planChance*100}% 概率上架一种武器、弹药或饰品图纸。可在背包、仓库或远征容器中使用 1 张图纸，立即显示并解锁对应节点。法术卷轴需回岛使用。按自己设置的快捷键切换武器或使用药水。枪械连射会偏移，停火可恢复。</p>
       <p><strong>装配法术</strong>　学会魔法书后自带星辉弹，还能在附魔台研究火球术。其余法术只能用卷轴学习。按 ${hot('B')} 打开背包，选中简易法杖或魔法书，点击「更换法术」，从弹窗中选择已学法术。每件法器独立记忆，换手时法术跟着法器走。拿出法器后，快捷栏上方显示已装法术和耗魔。主手用左键或 ${hot('J')} 施法，副手用右键或 ${hot('K')} 施法。</p>
       <p><strong>火器</strong>　从雪松哨站护送${herbalistName()}回岛。${herbalistEffect}岛屿 ${islandNodes.factory.level} 级后，在木屋科技树用《${db.blueprint}》解锁枪械厂，建好后靠近按 ${hot('F')} 研究和制作火药、弹药与枪械。收获硝磺后可学习火药。学会火药并在铁匠铺完成冶铁升级后可研究简易弹丸，再学习左轮或卡宾枪。</p>
       <p><strong>二阶段火器</strong>　解锁冶金炉后，在枪械厂用简易弹丸或简易霰弹子弹的工艺继续研究鎏金弹药。学会对应弹药和基础枪械后，可研究林巡步枪、潮汐猎铳或鎏金手铳。新旧枪械可以共用同类弹药。手枪和步枪依次使用穿甲弹、鎏金弹、简易弹丸。霰弹枪优先使用鎏金霰弹，用尽后改用简易霰弹子弹。</p>
       <p><strong>出击</strong>　${hot('M')} 选图。左键瞄准攻击，${hot('J')} 自动锁敌。短剑每次向前挥砍。近战武器可连按或按住打出整套动作。精钢长刀依次使出横劈、竖劈、回旋劈。${hot('H')} 用药，靠近绿圈按 ${hot('F')} 撤离，队友倒地时靠近按 ${hot('F')} 救援。</p>
       <p><strong>${db.anchor}</strong>　${keyHint(skills.anchor.effect)}每次掷出消耗 1 点耐久，撤离前记得捡回。</p>
       <p><strong>弓弩蓄力</strong>　按住左键、${hot('J')} 或触屏攻击键蓄力，松手发射。蓄力越久，箭飞得越快。蓄满时武器闪光并轻颤，继续按住可以等待时机。佩戴猎人的扳指或护林人指环时，满蓄力远程伤害提高 80%。翻滚或换武器可取消蓄力。</p>
       </details><details name="guide"><summary>${ico('house')}岛屿生活与建造</summary>
       <p><strong>与居民交谈</strong>　靠近按 ${hot('F')}，点击头顶气泡或按数字键选择分配工作、聊天。对话时按 ${hot('F')} 继续，按 Esc 或走远退出。远征中交谈时请留意周围的敌人。</p>
       <p><strong>居民救援</strong>　关键 NPC ${herbalistName()} 在雪松哨站的曙光港西侧等候，成功护送回岛前每次都会出现。${keyHint(rescueTip)}按 ${hot('I')} 或从木屋「居民救援」导入角色 JSON，选择创建角色后排在首位。未遇到或护送失败时，名单保留。按 ${hot('I')} 可为任意角色改名、换外观，按 ${hot('C')} 可直接为自己换装。每套外观只能由一个人使用。</p>
      <p><strong>搬运</strong>　按 ${keyFor('carry')}，左键拿起工艺品、树木、设施或地表方块，再点一次放下。搬起设施后，按 ${hot('R')} 或点「旋转」调整朝向，也能转好后原地放下。蓝绿色可放，红色不可放。右键、Esc 或换工具取消，物件留在原位并保留原朝向。码头和船固定。</p>
       <p><strong>特殊设施</strong>　在木屋科技树中，${islandNodes.factory.level} 级的枪械厂需要《${db.blueprint}》，${islandNodes.blastFurnace.level} 级的高炉需要《${db.blastPlan}》。材料可放在背包或仓库中。</p>
       <p><strong>冶金炉</strong>　岛屿升至 ${islandNodes.metallurgy.level} 级并研究高炉后，可在木屋科技树用 6 金矿、4 精钢和 2 精密核心解锁冶金炉。带上简易采集装置，前往第二阶段岛屿采集金矿石。三座主线岛每处产 2 金矿，黄金乡每处产 3 金矿。每 3 金矿和 2 木炭炼成 1 金锭，每 2 精钢、1 金锭和 1 具魔结晶熔铸成 1 鎏金钢。</p>
       <p><strong>高炉与采集</strong>　岛屿 ${islandNodes.blastFurnace.level} 级后可研究高炉。按 ${keyFor('hammer')} 单独建造高炉，靠近按 ${hot('F')} 冶炼精钢。每份精钢消耗 1 木炭和 2 铁矿，铁矿不足时可用铁片等量代替。学会短剑后，可用 1 精钢和 1 木材研究精钢长刀。简易采集装置是铁匠铺的起始工艺，消耗 1 铁片即可解锁。用 1 木材和 8 铁片制作。随身携带后，远征时靠近资源按 ${hot('F')} 开始采集。完成后材料落在地上，靠近再按 ${hot('F')} 拾取。灌木需 1.2 秒，树木 1.6 秒，石块 2 秒，矿石 2.4 秒。完成一次消耗 1 点耐久，耗尽后装置损坏。移动、攻击、受击或再按 ${hot('F')} 会中断采集。</p>
       <p><strong>昼夜与天气</strong>　各岛天气独立变化，每种天气持续 4～8 个游戏小时，交替时渐变约 12 秒。出航前可在航线图查看当地天气。家园下雨时自动浇灌已播种的农田。雨、雪、雾会缩短室外远程辅助瞄准和敌人警戒距离，仍可手动瞄准远处。</p>
       <p><strong>采集与拆除</strong>　${keyFor('pick')} 持镐，按住左键或靠近按住 ${hot('F')} 采集树木、灌木或岩石。圆环填满后完成，提前松开或移动会取消。家园里的材料会先散落在地，再自动飞入背包。松树、苹果树和灌木各掉落 1 份对应种子，也可从普通贸易站购买。完成冶铁升级后，在铁匠铺的「制作」页将铁矿炼成铁片。按住左键或右键拆除设施。初始木屋、工坊和灯塔需要先点一下，再于 3 秒内按住同一目标。主要建筑和自建设施返还材料，初始装饰不返还。</p>
       <p><strong>厨房家具</strong>　按 ${keyFor('hammer')} 选「厨房家具」，可在大木屋内或户外布置砧板台、烤箱、煮锅、灶台和食谱架。用 ${keyFor('carry')} 能单独搬动煮锅。落地的锅可以搅拌，放到灶台上才能开火。</p>
       <p><strong>备料与工具</strong>　靠近厨具按 ${hot('F')}。第一人称视角下，顶部列出可用工具，右侧的食材栏随时可以展开。点选食材或拖到台上，其他材料可先放到「下一份备料」。同一块砧板上可以连续加工，想带走时再点「收进背包」。</p>
       <p><strong>和面与擀面</strong>　按住面粉中央倒水，松手暂停，可以反复添水。倒好点「收壶」。水过多或过少，做成料理时才扣分。加好水或鸡蛋就能直接揉面。点「收手」自动拿起擀面杖，前后推拉。点「收杖」后可直接下刀切面，或放入馅料做夹心面包、苹果派。每棵苹果树能采到 2 个苹果，食品售货铺也有卖。</p>
       <p><strong>白菜与切糜</strong>　白菜切丝可以煮白菜面，加入生猪肉片做白菜猪肉面。把白菜、番茄、豆腐、猪排、金鳍金枪鱼、鳕鱼或鱿鱼从头到尾密密切细，可剁成糜。下刀次数不限，收刀前可以撤回。面食和苹果不会切成糜。</p>
       <p><strong>豆腐</strong>　豆浆和盐各取 1 份，放进煮锅开火搅拌，关火后取出豆腐。盐可直接用海水净化器里的存货。上砧板粗切成块，可以配番茄片、白菜丝或猪肉糜下锅，也可以加对虾和鸡蛋煮羹，或加食用油炸。剁成豆腐糜可包馅，配猪肉糜和鸡蛋能烤豆腐肉饼。</p>
       <p><strong>面剂子与水饺</strong>　揉好面团后，换菜刀切面剂子。收刀后可以送进烤箱烤小面包，或擀成小面饼。从食材栏任选一种或两种糜，拖到小面饼中央。双馅先放左边，再放右边。将面皮两侧捏合，包好的生水饺下锅煮熟。食谱册的「水饺」页可以试配馅料，不消耗食材。</p>
       <p><strong>烤包子</strong>　用擀面杖把面团或鸡蛋面团整个擀成厚度适中的面饼。收杖后直接从食材栏取一两种糜，放在中央。拢起两侧面皮，在顶部捏紧收口，生包子就做好了。放进烤箱，等面皮烤至金黄时出炉。</p>
       <p><strong>火候与评分</strong>　煮制时按住锅内画圈搅拌。看食物颜色和气泡判断火候，自行决定何时关火或出炉。火候不足或加热过久会降低评分，过火时自动停火并保留成品。食谱册列出推荐香料，取出成品后点亮食谱。料理增益持续到死亡，每次只保留一份。</p>
       <p><strong>海鲜</strong>　家园钓到的渔获都能做菜，食谱册里点「海鲜」查看做法。同种渔获默认先用估价最低的，备料时可按尺寸和重量切换。</p>
       <p><strong>油炸海鲜</strong>　在砧板台把鱿鱼切圈或把鳕鱼切成鱼排。加面粉和面包糠，轻点食材裹粉，再点一次裹糠。鱼排可以只裹粉，鱿鱼圈必须裹糠。锅里只放裹好的食材和食用油，不用搅拌，炸到金黄时点「捞出」。炸鳕鱼排和面包片叠在一起就能做鳕鱼汉堡。</p>
       <p><strong>面包糠</strong>　将普通面团、鸡蛋面团、烤面包或面包片烤至深褐色，得到烤干面包。放上砧板台，用擀面杖来回碾碎，点「收杖」得到面包糠。</p>
       <p><strong>食品售货铺</strong>　岛屿 ${islandNodes.foodMarket.level} 级后，在木屋科技树先研究贸易站，再解锁食品售货铺。指派居民看店后可购买面粉、清水、牛奶、盐、食用油等食材，每日补货。开通风车农庄和白沙渔村后，还会有农产品和渔获。选中渔获可查看尺寸和重量。</p>
       <p><strong>海水净化器</strong>　岛屿 ${islandNodes.waterPurifier.level} 级后可在木屋科技树解锁。用建造锤在「生产」中选择，放在户外平地上。现实时间每 ${World.purifierInterval/60000} 分钟产 1 壶清水，每 ${World.saltInterval/60000} 分钟产 1 份盐，离线照常生产。可存 ${World.purifierCapacity} 壶水和 ${World.saltCapacity} 份盐。水满后暂停，盐满后仍能净水。厨房可直接取用水和盐，磨盘、炼药桌也能直接用水。先用背包和仓库里的存货，再从全岛净化器补足。靠近按 ${hot('F')} 收取，背包装不下的留在净化器里。在炼药桌每酿 1 瓶药水消耗 1 壶清水，制作药膏无需用水。</p>
       <p><strong>磨盘</strong>　在「生产」中选择磨盘，建在户外平地上。靠近按 ${hot('F')} 选择研磨或榨油。每份小麦磨成 1 份面粉，1 份生大豆和 1 壶清水磨成 1 份豆浆。先把大豆放进烤箱烤熟，再用磨盘榨油，每份可同时领取 1 份豆粕和 1 份食用油。</p>
       <p><strong>种田</strong>　${keyFor('hoe')} 开垦，${keyFor('water')} 浇水。小麦种子、白菜种子和大豆种子会在普通贸易站随机上架。每株可收获 2 份对应食材和 1 颗种子。按 ${hot('B')} 把种子拖到蓝绿色出征格 ${hot('3')}、${hot('4')}，按对应键或点格子选中，再点空田播种。靠近空田按 ${hot('F')} 也能播下所选种子。浇水后需 ${World.cropTime/60} 分钟成熟。离线期间，浇过水的作物会继续生长到成熟。居民会在上线后继续收获和播种。木屋休息不会加快生长。按 ${hot('F')} 查看长势或收获，右键锄头能复原农田。树木和灌木种子需手动播种，成熟后原地长成，取代这格农田。</p>
       <p><strong>自动种地</strong>　先用锄头开垦农田，把种子存进仓库。居民会轮流播种仓库里有的种子，收获后优先补种原作物。缺种时空田会等到补货，仓库放不下收成时作物会留在田里。远征期间居民照常工作。</p>
       <p><strong>钓鱼</strong>　到工坊学习鱼竿。${fishingGuide()}点空了鱼容易挣脱，等太久鱼会游远。越名贵、个头越大的鱼越难钓。抛竿后可以走动，切换道具或离浮标太远会自动收回鱼钩。${touch?.matches?'':'也可以按右键或 Esc 主动收回。'}家园还能钓到章鱼、鱿鱼和虾蟹。在普通贸易站的「全部报价」中搜索「海鲜」可查看全部渔获的价格。</p>
       <p><strong>方块塑造</strong>　到工坊研究塑造和对应形状。按 ${keyFor('hammer')} 选建造锤，点「塑造」，选形状后左键敲击方块。楼梯从你站的一侧向上，换边再敲可以转向。台阶为半格高，选完整方块可恢复原形。塑造保留原有外观。</p>
       <p><strong>环境改造</strong>　靠近工坊按 ${hot('F')}，在科技树研究改造枪，再分别解锁外观。${studied('terraform')?'按 '+keyFor('terraform')+' 选枪，':'解锁后从家园工具栏选枪，'}选中外观后点击方块，或按住左键拖动，连续改造。选择「还原」也能连续恢复原貌。改造不消耗材料，不影响挖掘产出。右键、Esc 或点 × 收枪。</p>
      <p><strong>地形</strong>　${keyFor('pick')} 持镐，按住左键下挖，在地下按住右键横挖。选中草土块，像工艺品一样从背包点「放置」或使用快捷格。点击顶面向上堆叠，点击侧面从该层向外铺设，也可沿岸填海。四周有两格高的坑壁时按室内计算视野和光照。未建造或搬运设施时，按 ${hot('R')} 回岛心。</p>
       </details></div>`;
     case 'settings':return settings();
     case 'bindings':return bindingPage();
     case 'clearSave':{
       const label=window.Net?.auth?.account?.label;
       const target=g.profile?(label?'账号「'+esc(label)+'」的云存档':'当前账号的云存档'):'本机游客存档';
       return '<h2>确定清空'+target+'？</h2>'+
         '<p>第 '+s.day+' 天 · 岛屿 '+s.level+' 级</p>'+
         '<p>岛上的建筑、物品、居民、导入角色和游戏进度都会清空。你将回到角色选择页。</p>'+
         '<p>'+(g.profile?'本机游客存档':'云存档')+'、账号和联机好友都会保留。</p>'+
         '<p class="save-warning" role="status" id="clearStatus">清空后无法撤销。需要保留进度，请先导出备份。</p>'+
         row(btn('取消','settings','primary')+btn('导出备份','save')+btn('确认清空','confirmClear','warn'))
     }
     case 'restore':return '<p>用导入的岛屿覆盖'+(g.profile?'此账号的服务器':'本机')+'存档？当前存档会先下载备份。</p>'+row(btn('取消','settings')+btn('备份并恢复','confirmRestore','warn'));
     case 'net':return online();
     case 'result':{
       const a=s.log[0];return `<div class="return-log">
         ${ico(a.success?'ship':'anchor')}<h1>${esc(a.reason)}</h1><p>${esc(a.map)} · ${a.success?'物资已带回':'随身栏、背包和穿戴装备已遗失，岛上仓库与金币保留'}</p>
         ${a.success&&World.routeItems.some(id=>a.loot[id]&&!World.charted(s,id))?'<p>航线资料已带回，前往家园灯塔提交。</p>':''}
         ${a.success&&a.loot.quarantineLog?'<p>隔离记录已归档 · 缺失的七页</p>':''}
         ${a.friend?'<h2>'+esc(a.friend)+' 搬上了小岛</h2><p>按 '+hot('V')+' 打开「安排工作」，为新居民选择岗位。</p>'+(a.herbalist?'<p>'+herbalistName()+herbalistEffect+'播种浇水，收获硝磺后可研究火药。</p>':''):''}</div>
         ${a.success?returnHeading():'<h2>遗失物资</h2>'}${gather(a.loot)}${row(btn(g.guest?'继续做客':'回到岛上','close','primary')+(g.guest?'':btn('岛民','friends')))}`
     }
     case 'leave':return '<p>放弃后将失去全部携带物品，包括随身栏、背包本体、背包内容、护具和饰品。'+(g.peer?(g.guest?'岛主可以继续行动。':'两人都会失去携带物品并返回岛屿。'):'')+'</p>'+row(btn('继续行动','close','primary')+btn('确认放弃','abandon','warn'))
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
 let visitMode='p2p';
 function waitingForLink(){
   const room=window.Net?.state?.room;
   return !g.awayGuest&&room?.mode==='p2p'&&(!g.peer||room.link!=='open'||room.away)
 }
 function visitorControls(){
   if(g.run||!g.peer||!g.visitorPermissions)return '';
   const option=(key,title)=>{
     const on=g.visitorPermissions[key],state=on?'允许':'禁止';
     const label='<span>'+title+'</span><b>'+state+'</b>';
     return g.guest?'<div class="visit-rule">'+label+'</div>':
       '<button class="visit-rule" role="switch" aria-checked="'+on+'" aria-label="'+title+'" data-go="permission:'+key+'">'+label+'</button>'
   };
   return '<div class="visit-permissions" role="group" aria-label="本次拜访权限"><strong>本次拜访权限</strong>'+
     option('drop','访客丢下背包物品')+option('pickup','访客拾取地面物品')+'</div>'
 }
 function roomPanel(room){
   const name=esc(room.peer.name),direct=room.mode==='p2p';
   const mode=direct?'P2P 直连':'服务器中转';
   if(g.awayGuest||waitingForLink()&&!g.run){
     const failed=!room.away&&room.link==='failed';
     const status=room.away?'等待好友重新上线':failed?'直连失败':'正在建立直连…';
     const hint=failed?'<p>'+esc(room.reason||'暂时无法连接好友，请检查网络后重试。')+'</p>':'';
     return '<h2>'+name+'</h2><div role="status" class="link-status">'+mode+' · '+status+'</div>'+hint+
       (g.awayGuest?'<p>访客重连期间，你可以继续游戏。</p>':'')+
       row((g.awayGuest?btn('回到游戏','close','primary'):'')+(failed?btn('重试直连','net-retry','primary'):'')+btn('退出房间','net-leave','warn'))
   }
   return '<h2>'+name+(g.guest?' 的岛屿':' 正在做客')+'</h2><div class="link-status">'+mode+' · <span id="linkLatency">测量延迟中…</span></div>'+
     visitorControls()+'<p>按 <kbd>Enter</kbd> 聊天。'+(g.run?'':'岛主按 <kbd>'+hot('M')+'</kbd> 选择航线。')+'</p>'+
     row(btn('回到游戏','close','primary')+btn(g.run?'放弃行动':'结束联机',g.run?'leave':'net-leave','warn')+
       (!g.guest&&!g.run?btn('双人出航','sail','',!g.coop):''))
 }
 function diagnostics(){
   const d=g.trace;
   if(!d?.available)return '';
   const hint=d.recording?'卡顿时按 <kbd>'+hot('F9')+'</kbd> 标记。保留最近 10 分钟。':'';
   return '<div class="coop-trace"><strong id="traceStatus">'+d.label+'</strong>'+
     '<p>'+hint+'请在刷新或开始下一次联机记录前导出。只记录性能数据，不会自动上传。</p>'+
     row(btn('导出卡顿记录','exportTrace')+(d.recording?btn('标记刚才的卡顿','markTrace'):''))
     +'</div>'
 }
 function online(){
   const n=Net.state;
   if(!n.online&&Net.auth?.google)return '<div class="offline"><div>'+ico('ship')+
     '<h2>'+(Net.auth.required&&!Net.auth.account?'登录后开启联机':'连接联机服务')+'</h2></div><section>'+
     loginPanel()+row(btn('返回游戏','close','primary'))+diagnostics()+'</section></div>';
   if(!n.online)return `<div class="offline">
     <div>${ico('ship')}<h2>${Net.standalone?'当前是离线版':'尚未连接联机服务'}</h2></div>
     <section><h2>邀请好友出航</h2><p>在完整项目目录双击「联机启动.cmd」或运行 <code>node server.cjs</code>。两位玩家在同一局域网打开服务窗口显示的同一个网址。</p>
     <p>互加好友后，申请拜访。岛主同意后就能一起出航。可在存档设置中迁移单机进度。</p>
     ${row(btn('返回游戏','close','primary')+btn('存档设置','settings'))}${diagnostics()}</section></div>`;
   let html=`<div class="online"><section>${loginPanel()}<strong>我的好友码</strong><input id="friendCode" readonly aria-label="我的好友码" value="${esc(n.id)}">${row('<input id="nick" aria-label="昵称" maxlength="12" value="'+esc(n.name)+'" placeholder="昵称">'+btn('改名','rename'))}`;
   if(n.room)html+=roomPanel(n.room);
   if(!n.room)html+=row('<input id="code" aria-label="好友码" maxlength="7" inputmode="numeric" placeholder="对方的 7 位好友码">'+btn('添加好友','add','primary'));
   html+='</section><section>'+diagnostics();
   if(n.room||!n.visits.length)visitMode='p2p';
   if(!n.room&&(n.friends.length||n.visits.length))html+='<p class="link-note">岛主选择联机方式。P2P 直连时，双方可能看到彼此的公网 IP。</p>';
   for(const [group,label,yes,no] of [['requests','好友申请','accept','decline'],['visits','拜访申请','allow','deny']]){
     if(n[group].length)html+='<h2>'+label+'</h2>';
     if(group==='visits'&&n.visits.length&&!n.room){
       const choice=(mode,text)=>`<button class="btn ${visitMode===mode?'chosen':''}" aria-pressed="${visitMode===mode}" data-go="visitMode:${mode}">${text}</button>`;
       html+='<div class="row visit-mode" role="group" aria-label="联机方式">'+choice('p2p','P2P 直连')+choice('relay','服务器中转')+'</div>'
     }
     html+=n[group].map(a=>row('<b>'+esc(a.name)+'</b>　'+esc(a.id)+btn('同意','net-'+yes+':'+a.id,'primary',!!g.run&&yes==='allow')+btn('拒绝','net-'+no+':'+a.id))).join('')
   }
   return html+'<h2>我的好友</h2>'+(n.friends.map(a=>row('<b>'+esc(a.name)+'</b> '+(a.online?'在线':'离线')+' · '+esc(a.id)+btn('申请拜访','net-visit:'+a.id,'',!a.online||g.run||n.room)+btn('移除','net-remove:'+a.id,'',!!n.room))).join('')||'<p>还没有好友。把好友码告诉一起玩的伙伴。</p>')+'</section></div>'
 }
 function stationTabs(kind,name){
   const option=(label,key,selected,off=false)=>
     `<button class="btn" data-go="${key}:${kind}" aria-pressed="${selected}" ${off?'disabled':''}>${label}</button>`;
   return '<div class="station-tabs" role="group" aria-label="'+name+'功能">'+
     (kind==='cabin'?option('管理','management',page==='house'):option('制作','production',page==='craft'))+
     option('科技树','research',page===kind,!g.has(kind))+'</div>'
 }
 function handbook(body){
   const r=g.run;
   return `<div class="handbook"><nav aria-label="游戏菜单">
     ${btn('继续游戏','close','primary')}${tab('help')}${tab('journal')}${tab('folio')}${tab('settings')}${g.bindings?tab('bindings'):''}
     ${s.story?tab('quests')+(Phone.ready(s)?tab('phone'):''):''}
     ${!r&&!g.guest?btn(ico('house')+'岛屿管理','house')+tab('friends'):''}
     ${btn(ico('people')+'联机好友','net')}
     ${r?g.w.map?.trial?btn('结束试玩','endTrial'):btn('放弃行动','leave','warn'):''}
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
     return '<div class="work-bubble work-list"><strong>'+name+' · 分配工作</strong>'+close+
       '<div class="job-choices">'+jobChoices(f,s.friends.indexOf(f),jobPosts())+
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
   clearTimeout(panelTimer);panelTimer=null;
   const parcel=page==='search'&&g.container?.parcel;
   ui.setAttribute?.('data-page',page);
   ui.setAttribute?.('aria-label',parcel?'快递盒':title[page]);
   if(page==='kitchen'){kitchen.render();return}
   if(casino){ui.innerHTML=casino.view();casino.bind();return}
   if(page==='meet'){ui.innerHTML=meeting();return}
   if(page==='talk'){
     const last=line===lines.length-1,f=g.counter.clerk;
     const name=f?g.residentName(f.id):g.talk.name,skin=f?g.skin(f.id):Skins.speaker(g.talk);
     ui.innerHTML=`<canvas width="64" height="64" data-speaker aria-hidden="true"></canvas>
       <div class="speech"><strong>${esc(name)}</strong>
       <button class="close" data-go="close" aria-label="离开对话">×</button>
       <div aria-live="polite">${esc(lines[line])}</div>
       <button class="reply" data-go="advance"><kbd>${hot('F')}</kbd> ${last?'结束交谈':'继续'} ▸</button></div>`;
     for(const face of ui.querySelectorAll('[data-speaker]'))
       face.getContext('2d').drawImage(Skins.avatar(skin,last),0,0);
     return
   }
   ui.classList.toggle('packing',page==='bag'||page==='search');
   ui.classList.toggle('searching',page==='search');
   ui.classList.toggle('storing',page==='search'&&!!g.container?.warehouse);
   stock=null;
   const memoirScroll=page==='folio'?ui.querySelector('.memoir nav')?.scrollTop:0;
   const planScroll=page==='craft'?ui.querySelector('.plan-list')?.scrollTop:0;
   const orderScroll=page==='craft'?ui.querySelector('.order-list')?.scrollTop:0;
   const marketScroll=page==='market'?ui.querySelector('.lots')?.scrollTop:0;
   const forging=!!trees[page]||page==='tower';
   const treeContainer=page==='cabin'?'.island-tree .forge-board':'.forge';
   const treeScroll=forging?ui.querySelector(treeContainer)?.scrollTop:0;
   const islandCard='.island-tree .pattern[aria-pressed="true"]';
   const previousCard=page==='cabin'&&ui.querySelector(islandCard)?.dataset.go;
   const y=ui.scrollTop,body=content();
   const kind=page==='craft'?workstation.kind:page==='house'?'cabin':page,paired=kind==='cabin'||productionTrees.includes(kind);
   ui.classList.toggle('forging',forging);
   ui.classList.toggle('sailing',page==='sail');
   const displayKind=kind==='cabin'?islandCabin()?.kind||kind:kind;
   const heading=page==='newLook'&&roster.editingActions()?'编辑动作':page==='market'?db[g.counter.station.kind]:parcel?'快递盒':page==='search'&&g.container?.nearby?'附近物资':page==='search'&&g.container?.warehouse?'仓库':page==='search'&&g.container?.packKey?'地上背包':paired||page==='craft'?db[displayKind]:title[page];
   const book=['help','settings','journal','bindings'].includes(page);
   const controls=page==='bag'?packUI.header():page==='sail'?godButton():paired?stationTabs(kind,heading):'';
   const topic=`<div class="topic">${ico(book?'book':parcel?'parcel':techIcon(icon[kind]||icon[page]))}<h1>${book?'潮汐小岛':heading}</h1></div>`;
   const inventory=page==='bag'&&(!g.guest||g.run||g.visitorPermissions?.drop)||page==='search'&&g.container?.warehouse;
   const balance=forging||page==='loadoutStation'?`<output class="forge-balance">${ico('coin')}金币 <b>${s.coins.toLocaleString('zh-CN')}</b></output>`:
     inventory?`<div class="pack-hint"><small>长按物品多选</small>${g.canSellHere()?
       '<output title="可在此出售物品" aria-label="金币余额">'+ico('coin')+s.coins.toLocaleString('zh-CN')+'</output>':''}</div>`:'';
   ui.innerHTML=(page==='arrival'?'':`<header>${topic}${controls}${balance}<button class="close" data-go="close" aria-label="关闭">×</button></header>`)+(book?handbook(body):body);
   story?.draw(ui);roster.draw(ui);
   if(page==='summoner')drawMonsters();
   if(page==='grassNest')for(const c of ui.querySelectorAll('[data-pet]')){
     PetModels.draw(c.getContext('2d'),48,66,{kind:c.dataset.pet,sleeping:c.dataset.sleep==='true'},0,
       {scale:2.25,yaw:.48,steady:true})
   }
   for(const c of ui.querySelectorAll('[data-skin]'))Skins.draw(c.getContext('2d'),g.skin(+c.dataset.skin),20,35,{time:1,scale:.8,pitch:.29,dx:.38,dy:1});
   for(const c of ui.querySelectorAll('[data-loadout]'))packUI.drawHero(c);
   for(const c of ui.querySelectorAll('[data-preview]')){
     const map=Maps[+c.dataset.preview],p={x:map.spawn[0],z:map.spawn[1],dx:1,dz:0};
     const w={map,theme:map.theme,objects:map.trial?map.objects.filter(o=>o.summoner):[],exit:{kind:'exit',name:map.exitName||'撤离点',x:map.exit[0],z:map.exit[1]}};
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
   if(page==='folio'){
     const index=ui.querySelector('.memoir nav');
     if(index){
       index.scrollTop=memoirScroll||0;
       const current=index.querySelector('[aria-current="true"]');
       if(current)current.scrollIntoView({block:'nearest',inline:'nearest'})
     }
   }
   if(page==='skins')initModel();
   if(ui.querySelector('canvas[data-mini]'))drawMiniatures(ui);
   if(boards[page])drawPattern();
   if(planScroll&&page==='craft')ui.querySelector('.plan-list')?.scrollTo(0,planScroll);
   if(orderScroll)ui.querySelector('.order-list')?.scrollTo(0,orderScroll);
   if(marketScroll)ui.querySelector('.lots')?.scrollTo(0,marketScroll);
   if(treeScroll)ui.querySelector(treeContainer)?.scrollTo(0,treeScroll);
   ui.scrollTop=y;
   if(page==='cabin'){
     const selected=ui.querySelector(islandCard);
     if(selected&&selected.dataset.go!==previousCard)selected.scrollIntoView({block:'nearest',inline:'nearest'})
   }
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
 function saveLocked(){
   return !!(g.run||g.guest||g.peer||g.reconnect||g.restoring||window.Net?.state?.room)
 }
 function open(next,facility){
   if(next==='summoner'&&!g.atSummoner())return;
   if(g.restoring&&ui.inert)return;
   if(next==='kitchen'&&!g.kitchen.near(facility))return;
   if(next==='grassNest'&&!g.nearNest(facility))return;
   if(World.isCasino(next)&&(facility?.kind!==next||!g.nearCasino(facility)))return;
   signpost=null;
   if(next==='clearSave'&&(page!=='settings'||saveLocked()))return;
   closeGestures();
   if(page==='arrival'&&!s.story&&next!=='arrival')return;
   if(next==='arrival'&&s.story)return;
   if(next==='paper'){
     if(!facility||!World.hasReadPaper(s,facility))return;
     reading=facility
   }
   if(['quests','gift','phone','calling'].includes(next)&&!s.story)return;
   if(next==='calling'&&!telephone?.connected())return;
   if((next==='tower'||next==='loadoutStation')&&(g.run||g.guest||facility?.kind!==next||!g.w.objects.includes(facility)))return;
   if(next==='sail'&&waitingForLink())next='net';
   if(next==='net'&&page!=='net')visitMode='p2p';
   if(next==='sail'&&facility?.route){
     const i=Maps.findIndex(m=>m.id===facility.route);if(i>=0)destination=i
   }
   if(next==='phone'&&!Phone.ready(s))return notice('出航或拜访前可启用电话。',{phone:null},'出发前启用电话');
   if(next==='gift'&&(g.run||g.guest))return;
   if(next==='gift')giftBelow=!!facility?.below;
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
   if(Object.hasOwn(trees,next)){
     const matches=next==='cabin'?World.isCabin(facility?.kind):facility?.kind===next;
     if(!matches||!g.w.objects.includes(facility))return
   }
   if(next==='market'){
     if(!World.isMarket(facility?.kind)||!g.w.objects.includes(facility))return;
     if(!World.hasTrader(s,facility)){management='jobs';next='house'}
   }
   jobFocus=next==='house'&&(World.isMarket(facility?.kind)||World.isWorksite(facility?.kind))?facility:null;
   if(jobFocus)management='jobs';
   if(next==='craft'&&(!facility||!g.w.objects.includes(facility)||
     !productionTrees.includes(facility.kind)&&!directProduction[facility.kind]))return;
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
   if(page==='result'&&next!=='result'){
     returnReceipt=null;g.dismissReturn()
   }
   if(page==='kitchen'&&s.kitchen?.fire)g.save();
   clearTimeout(panelTimer);panelTimer=null;batches=1;craftReceipt='';
   if(facility!==workstation)selectedPlan='';
   bindingTarget=null;bindingFeedback='';
   packUI.reset();ui.classList.remove('packing','searching','storing');
   loadout=next==='loadoutStation'?LoadoutUI(g,facility,{ico,btn,esc,packUI}):null;
   casino=World.isCasino(next)?CasinoUI(g,facility,{ico,esc,ui,render}):null;
   if(!next||next==='close'){
     page='';story?.onOpen(page);telephone?.onOpen(page);veil.hidden=true;g.paused=g.modal=false;ui.innerHTML='';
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
   if(next==='tower')chartSelection=null;
   if(next==='cabin'&&islandSelection==null)islandSelection=s.level;
   workstation=next==='craft'||next==='grassNest'||casino||productionTrees.includes(next)?facility:null;
   kitchen=next==='kitchen'?KitchenUI(g,ui,facility):null;
   fromEquipment=page==='bag'&&next==='skins';
   localMap=false;page=next;roster.enter(page,facility);story?.onOpen(page);telephone?.onOpen(page);
   if(page==='quests')journal?.onOpen();
   // Gameplay panels own the controls while the world clock keeps ticking.
   // A conversation still allows walking away from the speaker.
   g.modal=!g.counter;
   g.paused=['arrival','result','restore','clearSave','summoner'].includes(page);
   veil.hidden=!!g.counter;$('toasts').replaceChildren();ui.scrollTop=0;render();
   if(jobFocus)ui.querySelector('button.focus-post')?.scrollIntoView({block:'nearest'});
   ui.focus?.({preventScroll:true});Sound.play('click')
 }
 function download(name,data){
   const link=document.createElement('a');link.href=typeof data==='string'?data:URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1200)
 }
 function go(code){
   if(code==='stopUse'){g.cancelItemUse();return}
   if(g.restoring&&ui.inert)return;
   let [a,k,tool,postId]=code.split(':');
   if(g.counter&&!inRange())return open('');
   if(a==='reread'&&page==='folio'){
     const p=paperIndex().flatMap(group=>group.pages).find(item=>item.id===k);
     if(p){reading=p;render();Sound.play('click')}
     return
   }
   if(a==='gestures')return toggleGestures();
   if(a==='pet'){
     if(page==='grassNest'&&g.petAction(workstation,k,+tool))render();
     return
   }
   if(a==='casino'){
     if(casino){casino.command(k,tool);render()}
     return
   }
   if(a==='gesture')return chooseGesture(+k);
   if(a==='fit'){
     if(!loadout)return;
     const keep=['pick','count','slot','carry','deposit'].includes(k);
     const scroll=keep&&ui.querySelector('.fit-list')?.scrollTop;
     loadout.command(k,tool);render();
     if(scroll)ui.querySelector('.fit-list')?.scrollTo(0,scroll);
     return
   }
   if(page==='meet'){
     const {station,clerk}=g.counter;
     if(a==='browse'&&World.isMarket(station.kind))return open('market',station);
     if(a==='chatHere')return open('talk',station);
     if(a==='pickJob'||a==='meetBack'){choosingJob=a==='pickJob';render();return}
     if(a==='restJob'&&choosingJob){g.action('worker',s.friends.indexOf(clerk),'idle');return open('')}
   }
   if(story?.action(a,k)||telephone?.action(a,k)||journal?.action(a,k)||roster.action(a,k))return;
   if((k===undefined&&Object.hasOwn(title,a))||a==='close')return open(a);
   if(a==='visitMode'){
     if(page==='net'&&!Net.state.room&&['p2p','relay'].includes(k)){
       visitMode=k;render();
       ui.querySelector('.visit-mode [aria-pressed=true]')?.focus({preventScroll:true})
     }
     return
   }
   if(a==='net-allow'){
     if(page==='net'&&!g.run&&!Net.state.room&&Net.state.visits.some(p=>p.id===k))Net.act('allow',k,visitMode);
     return
   }
   if(a==='permission'){
     if(page==='net'&&!g.run&&!g.guest&&g.visitorPermissions&&Object.hasOwn(g.visitorPermissions,k)){
       if(g.setVisitorPermission(k,!g.visitorPermissions[k]))
         ui.querySelector('[data-go="permission:'+k+'"]')?.focus({preventScroll:true})
     }
     return
   }
   if(a==='coopTrace'&&page==='settings'&&g.trace){
     const top=ui.querySelector('.handbook>section')?.scrollTop;
     if(!g.trace.setEnabled(!g.trace.enabled))notice('无法保存到本机，本次设置仍然生效');
     render();
     if(top)ui.querySelector('.handbook>section').scrollTop=top;
     ui.querySelector('[data-go="coopTrace"]')?.focus?.({preventScroll:true});
     return
   }
   if(a==='exportTrace'&&page==='net'){
     const report=g.trace?.report();
     if(report)download('OurWorld2-'+report.mode+'-'+report.role+'-'+Date.now()+'.json',report);
     return
   }
   if(a==='markTrace'&&page==='net'){
     if(g.trace?.mark())notice('已标记卡顿');
     return
   }
   if(a==='net-retry'){
     const room=Net.state.room;
     if(page==='net'&&room?.mode==='p2p'&&!room.away&&room.link==='failed')Net.act('retry');
     return
   }
   if(a.startsWith('net-')){Net.act(a.slice(4),k);return}
   switch(a){
     case 'transferReturn':
       if(page!=='result'||!g.returnCargo)return;
       returnReceipt=g.transferReturn();render();return;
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
       if(a!=='buy'&&Inventory.graded(k)&&+tool!==marketRank)return;
       g.action(a,k,marketRank,g.counter.station);render();return;
     case 'management':if(page==='cabin'&&k==='cabin')open('house');return;
     case 'worker':{
       const local=page==='meet'&&choosingJob&&s.friends[+k]===g.counter.clerk;
       if(!(local||page==='friends'||page==='house'&&management==='jobs')||!Object.hasOwn(World.jobs,tool))return;
       const f=s.friends[+k];if(!f)return;
       const post=Number(postId)||undefined,site=World.isWorksite(tool);
       if(site&&!World.worksites(s).some(o=>o.kind===tool&&o.site===post))return;
       const same=f.job===tool&&(!post||post===(site?f.site:f.stall));
       g.action('worker',+k,same?'idle':tool,post);
       if(local)return open('');
       render();return
     }
     case 'renamePet':
       if(page!=='grassNest'||workstation.petId!==+k||Pets.status(Pets.get(s,+k))!=='home')return;
       editingName=+k;render();$('residentName')?.select();return;
     case 'renameResident':
       if(!['house','friends','skins'].includes(page))return;
       editingName=+k;render();$('residentName')?.select();return;
     case 'saveName':
       if(editingName===null)return;
       if(page==='grassNest'){
         if(!g.renamePet(workstation,editingName,$('residentName').value))return
       }else if(!g.renameResident(editingName,$('residentName').value))return;
       editingName=null;render();return;
     case 'cancelName':editingName=null;render();return;
     case 'manage':
       if(page!=='house'||!['jobs','rescue'].includes(k))return;
       editingName=null;management=k;render();return;
     case 'island':return openIsland(k);
     case 'level':
       if(page!=='cabin'||!World.islandLevels[Number(k)])return;
       islandSelection=Number(k);render();return;
     case 'expand':case 'confirmExpand':
       if(page!=='cabin'||islandSelection!==Number(k))return;
       g.action(a,k);render();return;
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
     case 'upgradeRecipe':{
       if(pattern!==k||skills[k]?.building!==page||!studied(k))return;
       const detailScroll=ui.querySelector('.forge-detail')?.scrollTop;
       g.action(a,k);render();
       if(detailScroll)ui.querySelector('.forge-detail')?.scrollTo(0,detailScroll);
       return
     }
     case 'pattern':
       if(!trees[page]||!Object.hasOwn(page==='cabin'?islandNodes:trees[page].nodes,k))return;
       if(page==='cabin'){islandSelection=k;render();return}
       if(!visibleNode(k))return;
       if(!routes[forgeGroup]?.[k])forgeGroup=routeFor(k);
       pattern=k;previewTime=0;render();return;
     case 'spell':packUI.chooseSpell(k,tool,Number(postId));return;
     case 'chart':localMap=k==='local';render();return;
     case 'routeNode':
       if(page==='tower'){chartSelection=k;render()}return;
     case 'chartRoute':
       if(page==='tower'&&chartSelection===k){g.action(a,k);render()}return;
     case 'chartSail':
       if(page==='tower'&&chartSelection===k&&[...World.storyRoutes,'goldrealm'].includes(k)&&!World.routeLock({id:k},s))open('sail',{route:k});
       return;
     case 'destination':
       if(page==='sail'&&Maps[+k]){
         destination=+k;render();
         ui.querySelector('.route-stage [aria-pressed=true]')?.focus({preventScroll:true})
       }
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
     case 'save':download('Tidehaven-save.json',g.homeSnapshot(true));return;
     case 'load':if(page==='settings'&&!saveLocked())$('inSave').click();return;
     case 'bindKey':{
       if(page!=='bindings')return;
       const target=g.bindings.actions.find(action=>action.code===k);
       if(!target)return;
       bindingTarget=bindingTarget===target?null:target;
       return updateBindings(code)
     }
     case 'resetBindings':{
       if(page!=='bindings')return;
       bindingTarget=null;
       return updateBindings(code,'已恢复默认按键。',g.bindings.reset().saved)
     }
     case 'confirmRestore':if(saved)replaceSave(saved);return;
     case 'confirmClear':replaceSave(null);return;
     case 'in':case 'out':g.view.zoom(a==='in'?1.12:1/1.12);return;
     case 'audio':s.audio=!s.audio;Sound.set(s.audio);g.save();render();return;
     case 'effectsVolume':case 'musicVolume':
       if(page!=='settings'||!k||!volumeLevels.includes(+k))return;
       s[a]=+k;applyVolumes();
       if(a==='effectsVolume'&&s.audio&&s[a])Sound.play('click');
       g.save();render();return;
     case 'godMode':return toggleGodMode();
     case 'endTrial':
       if(g.run&&g.w.map?.trial)g.finish(false,'结束试玩');
       return;
     case 'monsterTab':case 'clearMonsters':case 'summon':
       if(page!=='summoner'||!g.atSummoner())return;
       if(a==='monsterTab'&&monsterGroups[+k])monsterTab=+k;
       if(a==='clearMonsters')g.clearMonsters();
       if(a==='summon'&&!g.summonMonster(k))return;
       Sound.play('click');render();
       ui.querySelector('[data-go="'+code+'"]')?.focus({preventScroll:true});
       return;
     case 'shake':
       if(!shakeLevels.includes(+k))return;
       s.shake=+k;g.save();render();return;
     case 'reduceFlash':s.reduceFlash=!s.reduceFlash;g.save();render();return;
     case 'dynamicLighting':s.dynamicLighting=s.dynamicLighting===false;g.save();render();return;
     case 'go':case 'below':
       if(waitingForLink())return open('net');
       if(page!=='sail'||+k!==destination||g.routeAccess(Maps[destination]).lock)return;
       if(a==='below')return g.startBelow(Maps[destination]);
       return g.start(Maps[destination]);
     case 'abandon':if(!g.run)return;if(g.guest){Net.act('leave');g.settle(false,'主动放弃',g.run.loot)}else g.finish(false,'主动放弃');return;
     case 'finish':return g.chooseFinish(k);
     case 'buildGroup':return g.chooseBuild(k);
    case 'rotatePlacement':return g.rotatePlacement();
    case 'cancelCarry':if(g.carry)g.cancelWork();return;
     case 'build':
       if(k&&g.tool==='hammer'&&World.buildGroups[g.buildGroup]?.includes(k)&&World.buildLock(s,k)){
         g.chooseBuild(g.buildGroup);
         return openIsland(k)
       }
       return k?g.chooseBuild(g.buildGroup,k):open('build');
     case 'exitBuild':if(g.tool==='hammer'||g.tool==='terraform')g.select(s.weapon);return;
     default:
       if(a==='learn'&&(skills[k]?.building!==page||!revealed(k)))return;
       if(a==='learn'&&k==='furnace')pattern=k;
       g.action(a,['priority','candidate','removeCandidate'].includes(a)?Number(k):k);
       if(a==='home'||a==='sleep')open('');else render()
   }
   refresh=0
 }
 // Only a deliberate confirmation on the matching page may replace an island.
 async function replaceSave(data){
   const clear=data===null;
   const allowed=()=>!saveLocked()&&(clear?page==='clearSave':page==='restore'&&saved===data);
   if(!allowed())return;
   const status=clear&&$('clearStatus');
   function failed(message){
     g.restoring=false;ui.inert=false;
     if(status)status.textContent=message;
     else notice(message)
   }
   try{
     if(!clear){
       for(const skin of Object.values(data.appearances))await PortraitStore.prepare(skin.portrait,!g.profile);
       if(!allowed())return;
       download('Tidehaven-backup.json',g.homeSnapshot(true))
     }
     // Lock autosaves before touching storage, including pagehide during reload.
     g.restoring=true;ui.inert=true;
     if(status)status.textContent='正在清空存档…';
     if(g.profile){
       // An empty cloud island keeps account ownership and does not trigger guest migration.
       const replacement=clear?Inventory.prepare(World.initial()):data;
       if(!await g.profile.replace(replacement))return failed('未能确认云存档状态，请刷新后检查。')
     }else{
       if(clear)localStorage.removeItem(Game.SAVE);
       else Game.persist(data);
       await Promise.allSettled(Object.values(s.appearances).map(async skin=>PortraitStore.discard(skin.portrait)))
     }
   }catch{
     return failed(clear?'未能清空存档，请检查存储权限或网络连接。':'未能恢复，请检查存档文件和可用空间')
   }
   location.reload()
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
 function slot(key){packUI.slot(String(key));refresh=0}
 const siteBuildInfo=kind=>'2×2 格 · 1 人 · '+db[World.worksiteRecipes[kind].main]+'上限 '+World.siteCapacity+' 份 · '+siteChance+' 额外收获';
 const buildingInfo={warehouse:'120 格 · 相邻连通',cabin:'管理与科技树',largeCabin:'岛屿 '+islandNodes.largeCabin.level+' 级 · '+cabinSize+' 格 · 进屋使用工作台',workshop:'环境改造与塑造',accessoryBench:'装配饰品与强化配方',...directProduction,
   waterPurifier:'清水每 '+World.purifierInterval/60000+' 分钟 1 壶，存 '+World.purifierCapacity+' 壶 · 盐每 '+World.saltInterval/60000+' 分钟 1 份，存 '+World.saltCapacity+' 份',
   quarry:siteBuildInfo('quarry'),lumberyard:siteBuildInfo('lumberyard'),
   expeditionPost:'2×2 格 · 驻扎 1 人 · 每 '+expansionTime(World.expeditionInterval)+'远征一次 · 上限 '+World.expeditionCapacity+' 批',
   loadoutStation:'2×2 格 · 远征配装与补给 · 连接仓库和武器贸易站',
   slotMachine:'1×1 格 · 投入金币、收藏工艺品或武器，摇动拉杆开奖',
   grassNest:'1×1 格 · 孵化、携带或召回宠物',
   roulette:'2×2 格 · 红黑单零轮盘 · 可指定饰品或图纸',
   pot:'带锅盖 · 放上灶台可煮制、油炸',stove:'可放一口煮锅',recipeStand:'查看食谱收藏和做法',cuttingBoard:'切配、和面、碾碎与叠放',oven:'烘烤面包、甜点、肉类和海鲜',
   tower:'航线科技树',market:'需要居民负责贸易',foodMarket:'常备食材，零点补货',armsMarket:'每日轮换武器与装备',supplyMarket:'远行物资商人',woodDoor:'关门遮光',fenceGate:'透光'};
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
 let bindings,displayActions,buildBar,buildStamp,spellBar,spellStamp;
 function updateSpellBar(){
   const hands=[];
   if(World.casters.includes(s.weapon))hands.push({tool:s.weapon,label:'主手',off:false});
   if(World.casters.includes(s.offhand))hands.push({tool:s.offhand,label:'副手',off:true});
   const hidden=!hands.length||!!g.display||g.p.hp<=0||!!g.p.itemUse||!g.run&&g.heldWeapon()!==s.weapon;
   setHidden(spellBar,hidden);
   if(hidden)return;
   const pack=g.pack();
   for(const hand of hands){
     const k=World.spellFor(s,hand.tool,hand.off,pack);
     if(World.knows(s,hand.tool)&&World.canCast(s,k)){
       hand.spell=k;
       hand.cost=g.godMode?0:Combat.spellCost(k,pack)
     }
   }
   const stamp=JSON.stringify(hands);
   if(spellStamp!==stamp){
     spellStamp=stamp;
     spellBar.innerHTML=hands.map(({label,spell})=>
       `<div class="spell-row" role="group" aria-label="${label}法术">${ico(spell||'lock')}
         <span class="spell-current"></span><span class="spell-cost"></span></div>`).join('')
   }
   spellBar.querySelectorAll('.spell-row').forEach((row,index)=>{
     const {label,spell,cost}=hands[index],meter=row.querySelector('.spell-cost');
     setText(row.querySelector('.spell-current'),label+' · '+(spell?db[spell]:'尚未学习'));
     setText(meter,spell?cost+' 魔力':'无法施法');
     meter.classList.toggle('short',!spell||cost>g.p.mana)
   })
 }
 function rotateButton(){
   const turn=g.carry?g.carry.turn:g.buildTurn;
   return '<button class="build-turn" data-go="rotatePlacement" title="顺时针旋转 90° ('+hot('R')+')">'+
     '<span aria-hidden="true">'+(turn==null?'↻':turn*90+'°')+'</span>'+(touch?.matches?'':hot('R')+' ')+'旋转</button>'
 }
 function shapeButton(kind){
   const {skill,name,effect}=kind?World.shapes[kind]:{skill:'shaping',name:'塑造',effect:'改变方块的形状'};
   const locked=!studied(skill),hint=locked?'前往工坊研究'+name:effect;
   const action=kind?'build:'+kind:'buildGroup:塑造';
   const active=kind?' aria-pressed="'+(g.build===kind)+'"':'';
   return '<button class="finish-choice'+(locked?' locked':'')+'" data-go="'+action+'"'+active+' aria-label="'+name+'，'+hint+'">'+
     '<span class="finish-icon">'+ico(skill)+(locked?'<b>'+ico('lock')+'</b>':'')+'</span>'+name+
     '<span class="build-note"><strong>'+name+'</strong>'+hint+'</span></button>'
 }
 function surfaceBar(){
   const choice=(id,name,art,locked=false)=>{
     const hint=locked?'前往工坊研究'+name:id==='reset'?'按住拖动可连续还原':'按住拖动可连续改造';
     return `<button class="finish-choice${locked?' locked':''}" data-go="finish:${id}" aria-pressed="${g.finishType===id}" aria-label="${name}，${hint}">
       <span class="finish-icon">${art}${locked?'<b>'+ico('lock')+'</b>':''}</span>${name}
       <span class="build-note"><strong>${name}</strong>${hint}</span></button>`
   };
   const choices=Object.entries(World.surfaces).map(([id,{skill,name}])=>choice(id,name,ico(skill),!studied(skill)));
   return choices.join('')+choice('reset','还原','↶')+
     '<button class="build-close" data-go="exitBuild" aria-label="收起环境改造枪" title="收枪 (Esc)">×</button>'
 }
 function buildMenuStamp(group,supplies){
   if(!group)return 'root'+studied('shaping');
   const state=[group,g.build,g.buildTurn];
   if(group==='塑造'){
     for(const {skill} of Object.values(World.shapes))state.push(studied(skill))
   }else{
     for(const k of World.buildGroups[group]){
       const lock=World.buildLock(s,k);
       state.push(lock);
       if(lock)continue;
       // The tooltip distinguishes carried and stored ingredients even when
       // the total stays constant. Substitutes can also change availability.
       for(const id of Object.keys(recipes[k])){
         state.push(World.carriedMaterial(s,id),supplies[id]||0,World.available(s,id,supplies))
       }
     }
   }
   return JSON.stringify(state)
 }
 function updateBuildBar(supplies){
   const painting=g.tool==='terraform',turnable=g.canTurnPlacement(),carrying=g.tool==='carry'&&turnable;
   setHidden(buildBar,!painting&&!carrying&&g.tool!=='hammer'||g.guest||!!g.run);
   if(buildBar.hidden)return;
   if(carrying){
     const stamp='carry:'+g.carry.turn;
     if(stamp!==buildStamp){
       buildStamp=stamp;
       buildBar.innerHTML=rotateButton()+'<button data-go="cancelCarry" title="取消搬运 (Esc)">取消</button>'
     }
     return
   }
   if(painting){
     const stamp=JSON.stringify(['terraform',g.finishType,...Object.values(World.surfaces).map(({skill})=>studied(skill))]);
     if(stamp!==buildStamp){buildBar.innerHTML=surfaceBar();buildStamp=stamp}
     return
   }
   const group=g.buildGroup;
   const stamp=buildMenuStamp(group,supplies);
   if(stamp===buildStamp)return;
   buildStamp=stamp;
   const choices=group?'<button data-go="build" class="build-back"><span aria-hidden="true">↩</span>返回</button>'+
     (group==='塑造'?Object.keys(World.shapes).map(shapeButton):World.buildGroups[group].map(k=>buildButton(k,supplies))).join(''):
     list(World.buildGroups,name=>`<button data-go="buildGroup:${name}">${miniature(World.buildGroups[name][0])}${name}</button>`)+shapeButton();
   buildBar.innerHTML=choices+(turnable?rotateButton():'')+'<button class="build-close" data-go="exitBuild" aria-label="退出建造" title="退出建造 (Esc)">×</button>';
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
 function updateHotbar(){
   // Keep placement controls mounted across inventory and network refreshes.
   if(!bindings){
     const hotbar=$('hotbar');
     hotbar.innerHTML='<div class="build-bar" role="group" aria-label="建造、塑造与环境改造" hidden></div>'+
       '<div class="spell-bar" role="group" aria-label="已装配法术" hidden></div>'+
       '<div class="bar-bindings"></div><div class="display-actions" hidden>'+
       btn('丢下 ×1','dropCollectible')+btn('取消','cancelDisplay')+'</div>';
     buildBar=hotbar.querySelector('.build-bar');
     spellBar=hotbar.querySelector('.spell-bar');
     bindings=hotbar.querySelector('.bar-bindings');
     displayActions=hotbar.querySelector('.display-actions');
   }
   if(g.display&&!g.displaySource())g.cancelDisplay();
   // A recipe list, block placement and the belt can share one live count.
   // Ordinary tools, shaping and painting do not require a warehouse scan.
   const recipesVisible=g.tool==='hammer'&&g.buildGroup&&g.buildGroup!=='塑造';
   const supplies=!g.run&&!g.guest&&(recipesVisible||g.display?.k==='block')?World.materials(s):null;
   updateBuildBar(supplies);
   updateSpellBar();
   setHidden(displayActions,!g.display);
   packUI.updateBelt(bindings,supplies);
   return supplies
 }
 // Avoid replacing text and restarting transitions on every HUD refresh.
 function setText(node,value){
   if(node.textContent!==value)node.textContent=value
 }
 function setHidden(node,value){
   if(node.hidden!==value)node.hidden=value
 }
 const hudLatency=$('hudLatency');
 function updateLatency(){
   const {online,room}=Net.state;
   const active=online&&room?.link==='open'&&!room.away&&!g.reconnect;
   if(hudLatency)setHidden(hudLatency,!active);
   if(!active)return;
   const ms=Net.latency();
   if(hudLatency){
     const level=ms==null?'':ms<100?'good':ms<200?'fair':'slow';
     if(hudLatency.className!==level)hudLatency.className=level;
     setText(hudLatency,(ms??'--')+' ms')
   }
   const panel=page==='net'&&$('linkLatency');
   if(panel)setText(panel,ms==null?'测量延迟中…':'往返 '+ms+' ms');
   const status=page==='net'&&$('traceStatus');
   if(status&&g.trace)setText(status,g.trace.label)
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
   goldDrive:'王拳突进 · 横避三拳',goldSweep:'黄金横扫 · 翻滚或绕背',
   goldFan:'金箭齐射 · 顺势绕行',goldSpire:'黄金地刺 · 走出标记',goldRing:'王座震击 · 贴近或远离',coronation:'加冕 · 进入狂暴',
   hook:'吊钩 · 侧移',sweep:'机械臂横扫',slam:'液压重砸',crate:'货箱坠落',deploy:'呼叫维修',overheat:'过热 · 趁机攻击',dash:'履带冲撞',steam:'蒸汽泄压',
   iceRing:'冰环 · 靠近霜眼',nova:'冰震 · 拉开距离',barrage:'冰锥齐射 · 侧移',hail:'落冰 · 走出红圈',overload:'过载 · 趁机攻击'
 };
 function bossAction(e){
   if(e.kind==='quixote')return Mill.hint(e.mill)||'停转 · 靠近塔基反击';
   if(e.kind==='seven')return Seven.hints[e.seven?.skill]||(e.recovery>0?'收势 · 可反击':e.enraged?'血肉牵角':'林间育幼场');
   if(e.charge?.skill==='reinforce')return '召唤援军 · '+e.charge.sites.length+' 只';
   if(e.charge?.skill==='goldSweep'&&e.charge.reverse)return '反手重扫 · 留意停顿';
   if(e.charge)return bossHints[e.charge.skill];
   if(e.rush)return e.kind==='warden'?bossHints.dash:Combat.royalLeap(e.rush)>0?'国王跃砸 · 避开晶浪':bossHints.goldDrive;
   if(e.salvo)return e.kind==='goldLord'?bossHints.goldFan:bossHints.barrage;
   if(e.followUp)return '留意追击';
   if(e.recovery>.25)return '收招 · 可反击';
   if(e.kind==='goldLord'){
     return e.enraged?'王冠燃烧':'埃尔德里奇'
   }
   if(Combat.braced(e))return '正面装甲 · 绕背';
   return e.enraged?'核心过载':e.kind==='warden'?'强制收容':'档案库守卫'
 }
 function showBoss(e){
   const hud=$('boss');
   if(!e&&hud.hidden)return;
   setHidden(hud,!e||!Combat.eyeInView(e,g.p,g.sight()));
   if(hud.hidden)return;
   hud.classList.toggle('enraged',!!e.enraged);
   hud.classList.toggle('charging',!!(e.charge||e.seven||e.mill));
   hud.classList.toggle('gilded',e.kind==='goldLord');
   hud.classList.toggle('warden',e.kind==='warden');
   hud.classList.toggle('exposed',e.charge?.skill==='overload'||e.charge?.skill==='overheat');
   setText($('bossName'),e.kind==='goldLord'?'黄金卿':Combat.types[e.kind].name);
   setText($('bossAction'),bossAction(e));
   setText($('bossValue'),Math.ceil(e.hp)+'/'+e.maxHp);
   $('bossHp').style.width=e.hp/e.maxHp*100+'%'
 }
 const craftFlags=$('craftFlags');
 function updateCraftFlags(){
   const signs=g.view.craftSigns,now=Date.now(),placed=[];
   for(const sign of signs){
     const {kind,x,y,end,duration}=sign;
     const tank=kind==='waterPurifier'?World.purifierState(sign,now):null;
     const ready=tank?tank.full:end<=now;
     const text=tank?'清水 '+tank.count+' 壶 · 盐 '+tank.salt+' 份':ready?'待收取':'制作中';
     let flag=craftFlags.children[placed.length];
     if(!flag){flag=document.createElement('div');craftFlags.append(flag)}
     if(flag.dataset.kind!==kind||flag.dataset.label!==text){
       flag.dataset.kind=kind;flag.dataset.label=text;
       flag.className=ready?'craft-flag ready':'craft-flag';
       flag.setAttribute('aria-label',db[kind]+' '+text);
       const face=tank?'<span>'+ico('waterJug')+tank.count+'</span><span>'+ico('salt')+tank.salt+'</span>':ico(ready?'check':'hammer')+text;
       flag.innerHTML=face+'<i></i>'
     }
     const left=Math.max(44,Math.min(innerWidth-44,Math.round(x*innerWidth)));
     let top=Math.max(42,Math.round(y*innerHeight));
     while(placed.some(p=>Math.abs(p.left-left)<88&&Math.abs(p.top-top)<39))top+=39;
     placed.push({left,top});
     flag.style.transform='translate('+left+'px,'+top+'px)';
     if(!ready){
       const progress=tank?1-tank.remaining/World.purifierInterval:Math.max(0,1-(end-now)/duration);
       flag.lastElementChild.style.transform='scaleX('+progress+')'
     }
   }
   while(craftFlags.children.length>placed.length)craftFlags.lastElementChild.remove()
 }
 function promptCue(o,boss){
   if(boss&&o.kind==='container'&&(o.loot?.weatherLog||o.loot?.portLog)){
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
   return !g.inputLocked&&!g.counter&&!g.view.counterLayout&&!g.reconnect&&g.p.hp>0&&
     !g.p.itemUse&&!g.display&&!g.fishing&&!g.confirmBreak&&!g.task?.hold&&!g.p.gather&&!g.run?.exiting&&
     (g.run||g.guest||g.tool!=='hammer'&&g.tool!=='carry'&&g.tool!=='terraform')
 }
 function cycleInteraction(direction){
   if(!canCycleInteraction())return false;
   if(g.interactionChoice(direction).count<2)return false;
   refresh=0;
   return true
 }
 let wasUsing=false;
 function updateUse(){
   const el=$('itemUse'),u=g.p.itemUse;
   // Return movement controls when the action starts, including after
   // host confirmation. The player can still reopen the bag during use.
   if(u&&!wasUsing&&(page==='bag'||page==='search'))open('');
   wasUsing=!!u;
   if(!el)return;
   setHidden(el,!u);
   if(!u)return;
   const icon=el.querySelector('img'),key=u.dish?.recipe||u.k;
   if(icon.dataset.item!==key){
     icon.dataset.item=key;icon.src=Icons.url(key)
   }
   const label=u.k==='med'?'涂抹药膏　药量 '+u.left+'/'+World.salve.capacity:
     u.slot?'修理'+db[u.target]+'　+'+u.done+' / '+u.amount:
     u.dish?'食用'+Cooking.name(u.dish):u.k==='bread'?'食用'+db[u.k]:'使用'+db[u.k];
   const left=Math.max(0,u.duration-u.elapsed).toFixed(1);
   setText(el.querySelector('strong'),label+'　'+left+' 秒');
   el.querySelector('i').style.transform='scaleX('+Math.min(1,u.elapsed/u.duration)+')';
   setText(el.querySelector('b'),touch?.matches?'停止':'Esc 停止')
 }
 function drawMini(){
   miniTurn=Iso.turn;
   Mini.draw($('mini').querySelector('canvas'),g)
 }
 function update(dt){
   updateUse();
   if(page==='kitchen'&&!kitchen.update(dt))return open('');
   if(casino){
     if(!g.nearCasino(workstation))return open('');
     if(casino.expired)render();
     casino.frame(dt)
   }
   if(loadout?.expired)render();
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
   const boss=r&&Combat.frostEye(r.c),charge=boss?.charge;
   // Keep the tell on the combat clock, independent of the slower inventory refresh.
   if(boss?.mill)$('bossCast').style.transform='scaleX('+(boss.mill.t/Mill.span[boss.mill.skill])+')';
   else if(boss?.seven)$('bossCast').style.transform='scaleX('+(boss.seven.t/Seven.span[boss.seven.skill])+')';
   else if(charge)$('bossCast').style.transform='scaleX('+(1-charge.left/charge.total)+')';
   refresh-=dt;
   if(refresh>0){
     story?.position();
     if(miniTurn!==Iso.turn)drawMini();
     return
   }
   refresh=.09;
   if(page==='grassNest'){
     if(!g.nearNest(workstation))return open('');
     const now=Date.now();
     if(editingName===null&&nestNight!==Pets.night(s))render();
     for(const clock of ui.querySelectorAll('[data-pet-end]')){
       const left=clock.dataset.petEnd-now;
       if(left<=0){render();break}
       setText(clock,expansionTime(left,true));
       const bar=ui.querySelector('.nest-panel progress');
       if(bar)bar.value=Pets.hatchTime-left
     }
   }
   updateLatency();
   if(!s.story&&!page&&!g.run&&!g.guest&&story)open('arrival');
   journal?.update();telephone?.update();
   if(page==='house'&&management==='jobs'){
     const now=Date.now();
     if(editingName===null&&now>=siteRefreshAt)render();
     for(const t of ui.querySelectorAll('[data-return-at]'))setText(t,returnTime(t.dataset.returnAt-now))
   }
   if(page==='craft'&&Date.now()>=waterAt)render();
   if((page==='cabin'||page==='house')&&s.expansionEnd){
     const left=s.expansionEnd-Date.now();
     if(page==='cabin'&&(left>0)!==(panelTimer!==null))render();
     else{
       setText($('expansionStatus'),expansionStatus(left));
       if(page==='cabin'&&left>0){
         setText(ui.querySelector('.milestone[aria-describedby="expansionStatus"] span'),expansionTime(left,true));
         const detail=$('expansionRemaining');
         if(detail)setText(detail,'剩余 '+expansionTime(left))
       }
     }
   }
   if(page==='craft'&&panelTimer!==null){
     const now=Date.now();
     for(const t of ui.querySelectorAll('[data-deadline]'))setText(t,Math.max(0,Math.ceil((t.dataset.deadline-now)/1000))+' 秒')
   }
   showBoss(boss);
   if(page==='search'&&(!g.container||p.hp<=0))open('');
   if(page==='bag'||page==='search')packUI.refresh();
   const pack=g.pack();
   meter('hp',p.hp,p.maxHp);meter('en',p.energy,World.maxEnergy(pack,s));
   meter('mana',Math.floor(p.mana),World.maxMana(pack,s));
   updateClock(w);
   const station=w.roomAt?.(p.x,p.z)||w.houseAt?.(p.x,p.z),cabin=indoorCabin();
   setText($('mini').querySelector('span'),cabin?db[cabin.kind]:station?floorName(station):r?w.map.name:g.guest?'好友小岛':'潮生岛');
   drawMini();
   if(page==='map'&&$('atlas'))drawAtlas();
   if(avatar!==g.mySkin){
     const ctx=$('portrait').querySelector('canvas').getContext('2d');
     ctx.clearRect(0,0,36,36);
     Skins.draw(ctx,g.mySkin,18,38,{time:1,scale:.88,pitch:.27,dx:.27,dy:1});
     avatar=g.mySkin
   }
   const supplies=updateHotbar();
   setHidden($('sail'),!!r||g.guest);
   $('tools').querySelector('i').className=Net.state.requests.length||Net.state.visits.length?'on':'';
   const target=updatePrompt(station,boss,supplies);
   updateStatus(station,boss,pack);
   story?.update(target,!!signpost)
 }
 function updateClock(w){
   const minute=Math.floor(g.s.minute),p2=n=>String(n).padStart(2,'0');
   if(page==='sail'){
     const map=Maps[destination],forecast=World.weather(g.s,map);
     setText($('destinationWeather'),forecast.name);
     setText($('destinationTide'),tideAdvisory(map,forecast))
   }
   const clock=$('clock'),weather=World.weather(g.s,w.map);
   const warning=weather.kind==='tideWarning';
   clock.classList.toggle('tide-warning',warning);
   clock.classList.toggle('high-tide',weather.kind==='highTide');
   setText(clock.querySelector('b'),warning?'大涨潮 · '+weather.seconds+' 秒后':'第 '+g.s.day+' 天 · '+weather.name);
   setText(clock.querySelector('time'),p2(Math.floor(minute/60))+':'+p2(minute%60));
   const light=clock.querySelector('img'),src=Icons.url(warning?'warning':weather.kind==='highTide'||Vision.daylight(minute)<.5?'moon':'sun');
   if(light.src!==src)light.src=src;
   clock.title=warning?'大涨潮将至，蓝雨会遮挡视野':weather.kind==='highTide'?
     '大涨潮 · 蓝雨遮挡视野，留意从四周靠近的生物':
     weather.visibility===1?weather.name:w.home?(weather.rain>=.1?'雨水自动浇灌已播种的农田':weather.fog?'浓雾降低室外能见度':weather.name):
     '室外远程辅助瞄准和敌人警戒距离为平时的 '+Math.round(weather.visibility*100)+'%';
 }
 function updatePrompt(station,boss,supplies){
   const {p,run:r}=g;
   const {o,index,count,previous,next}=g.interactionChoice(),carrying=!r&&!g.guest&&g.tool==='carry';
   const offset=g.view.carryShift||0,prompt=$('prompt');
   prompt.classList.toggle('indoors',!!station&&!g.display);
   prompt.classList.toggle('display-guide',!!g.display);
   prompt.classList.toggle('carry-guide',carrying);
   prompt.style.marginTop=(offset*100)+'vh';
   if(signpost&&(o!==signpost||page||p.hp<=0||p.gather||r?.exiting))signpost=null;
   prompt.classList.toggle('reading-sign',!!signpost);
   let hint='',label='';
   if(p.hp<=0)hint=chip('med','等待救援');
   else if(p.itemUse||g.fishing)hint='';
   else if(r&&p.gather){
     const a=p.gather;
     label='采集'+(g.w.objects[a.index]?.name||db[a.kind])+' · 耐久 '+a.durability+'/'+Inventory.spec.collector.maxDurability;
     hint=chip('collector',label)+'<span class="gather-progress"><i style="width:'+Math.round(a.progress*100)+'%"></i></span>'+
       (touch?.matches?'再按取消':'<kbd>'+hot('F')+'</kbd>取消')
   }
   else if(r?.exiting)hint=chip('exit','撤离中',+Math.max(0,r.timer).toFixed(1),'秒');
   else if(g.task?.hold)hint='';
   else if(g.confirmBreak)hint=chip('warning','再按住拆除',Math.ceil(g.confirmBreak.until-g.t),'秒');
   else if(g.display){
     const {k,dropOnly}=g.display;
     const {w,h}=World.displayArea(g.display);
     const verb=k==='block'?'贴面放置':'放置'+db[k]+(w*h>1?'（'+w+'×'+h+' 格）':'');
     const remaining=k==='block'&&supplies?World.available(s,k,supplies):s.bag[k];
     if(dropOnly)label=db[k]+(touch?.matches?' · 点下方按钮丢下':' · 左键攻击 · 右键丢下 · Esc 或 '+hot('F')+' 取消');
     else label=(touch?.matches?(k==='block'?'点方块':'点空地'):'左键')+verb+' · 剩余 '+remaining+
       (touch?.matches?' · 点取消退出':' · 右键丢下 · Esc 退出');
     hint=chip(k,label)
   }
   else if(!buildBar.hidden&&g.tool==='terraform')label=g.finishType==='reset'?'点击或按住拖动还原外观':
     g.finishType?'点击或按住拖动改为'+World.surfaces[g.finishType].name:'到工坊研究地表外观';
   else if(!buildBar.hidden&&g.buildGroup==='塑造')label=g.build?'点击方块塑造成'+World.shapes[g.build].name:'选择方块形状';
   else if(!buildBar.hidden&&(carrying?g.carry.kind:g.build)==='pot')label='点击灶台或地面放置煮锅';
   else if(!buildBar.hidden&&carrying)label='点击地面放下'+db[g.carry.kind];
   else if(!buildBar.hidden)label=g.build?'点击地面建造'+db[g.build]:'选择建造项目';
   else if(carrying){if(offset<=.16)hint=chip(g.carry?.kind==='display'?g.carry.o.k:'carry',g.carry?'放下':'拿起')}
   else if(signpost){
     const name=signpost.name||'路牌';
     label=name+'，'+signpost.text+'，再按 '+hot('F')+' 收起';
     hint='<span class="sign-copy" role="status"><strong>'+ico('map')+esc(name)+
       '<small><kbd>'+hot('F')+'</kbd> 收起</small></strong>'+esc(signpost.text)+'</span>'
   }
   else if(o&&(r||!g.guest||World.isHomeDoor(o.kind)||o.drop&&g.visitorPermissions?.pickup)){
     const cue=promptCue(o,boss);
     const hold=!r&&o.resource?'按住':'';
     label=hold?hold+' '+hot('F')+' '+cue.label:cue.label;
     hint=hold+(cue.locked||touch?.matches&&o.kind!=='display'?'':'<kbd>'+hot('F')+'</kbd>')+chip(techIcon(cue.icon),cue.text,cue.n)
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
   return o
 }
 function updateStatus(station,boss,pack){
   const {p,w,run:r}=g;
   let status='';
   if(r){
     status+=chip('bag','搜获',Object.values(r.loot).reduce((a,b)=>a+b,0))+packUI.weaponStatus();
     const equipped=World.armory[s.weapon],held=r.c.hands[Number(!!g.guest)];
     const pose=g.guest&&g.coopView?g.coopView.hands[1]:held;
     if(held?.tasselUntil>r.c.clock&&World.hasAccessory(pack,'captainTassel'))status+=chip('captainTassel','剑穗',held.tassel,'/5');
     if(p.hp<p.maxHp&&World.hasAccessory(pack,'pocketHeater'))status+=chip('pocketHeater','回暖');
     if(p.cuffsCd>0&&World.hasAccessory(pack,'brokenCuffs'))status+=chip('brokenCuffs','反击冷却',Math.ceil(p.cuffsCd),'秒');
     if(p.trailTime>0&&World.wearing(pack,'trailBracer'))status+=chip('trailBracer','近战加速',Math.ceil(p.trailTime),'秒');
     if(World.hasAccessory(pack,'frostPupil'))status+=chip('frostPupil','小霜眼');
     if(s.weapon==='anchor'){
       const swing=pose.swing;
       status+=chip('bolt',swing?.spent?'体力耗尽 · 松手掷出':swing?'旋转中 · 松手掷出':'按住旋转')
     }
     const count=k=>(s.bag[k]||0)+(r.loot[k]||0);
     if(equipped?.branch==='弓弩'){
       const arrow=World.arrowOrder.find(k=>count(k));
       const total=World.arrowOrder.reduce((n,k)=>n+count(k),0);
       if(equipped.pellets>1)status+=total<equipped.pellets?chip('warning','箭矢不足',total,'/'+equipped.pellets):chip(arrow,'箭矢',total);
       else status+=total?chip(arrow,db[arrow],count(arrow)):chip('warning','没有箭矢');
       const coated=arrow&&WeaponDamage.coatedArrows(pack,arrow);
       if(coated)status+=chip('poisonPotion','附毒',coated,'支');
       const draw=pose.charge;
       if(draw)status+=draw.level===1?chip(s.weapon,'蓄满 · 松开发射'):chip(s.weapon,'蓄力',Math.floor(draw.level*100),'%')
     }
     if(equipped?.ammo||World.armory[s.offhand]?.ammo){
       const round=WeaponDamage.ammoFor(equipped?.ammo?s.weapon:s.offhand,count);
       status+=chip(round,db[round],count(round))
     }
     if(g.weapon==='unarmed')status+=chip('unarmed','空手');
     if(p.haste>0)status+=chip('haste','神行术',Math.ceil(p.haste),'秒');
     if(p.shield>0||p.ward>0)status+=chip('barrier','护盾',Math.ceil((p.shield||0)+(p.ward||0)));
     const summon=r.c.summons.find(a=>a.slot===Number(g.guest));
     if(summon)status+=chip(summon.kind,db[summon.kind],Math.ceil(summon.life),'秒');
     for(const k of ['stimulant','adrenaline'])if(p[k]>0)status+=chip(k,db[k],Math.ceil(p[k]),'秒');
     if(!r.below&&r.airdrop)status+=chip('flare','空投',Math.ceil(r.airdrop.left),'秒');
     if(!r.below&&r.beacon)status+=chip('beacon','临时撤离',Math.ceil(r.beacon.left),'秒');
     if(p.stoneSkin>0)status+=chip('stoneSkin','石肤',Math.ceil(p.stoneSkin),'秒');
     if(r.below){
       if(w.map.id==='millvale')status+=chip('lift','南梯返回西岭磨坊');
       if(w.map.id==='nursery')status+=chip('lift','南门返回鹿鸣岭');
       else if(w.map.id==='quarantine')status+=r.signals<2?chip('monitor','授权',r.signals,'/2'):boss?chip('lock','中央收容区'):r.loot.portLog?chip('lift','东北升降机通往西岸'):chip('portLog','取走封存航线图');
       else if(r.loot.weatherLog)status+=chip('lift','返回地面');
       else if(r.signals<2)status+=chip('monitor','信号',r.signals,'/2');
       else if(!boss)status+=chip('weatherLog','取走风暴档案');
       else if($('boss').hidden)status+=chip('weatherLog','北侧档案库')
     }
     else if(r.allies.length)for(const a of r.allies)status+=chip('heart',g.residentName(a.characterId),Math.ceil(a.hp));
     else if(!station)status+=chip('exit','绿圈撤离')
   }
   if(!r&&!g.guest&&!g.display&&g.tool==='fishingRod'){
     const tap=touch?.matches;
     const hint=g.fishing?.phase==='hooked'?(tap?'多次点按浮标收线':'圈住浮标，多次点击左键收线'):
       g.fishing?(tap?'等鱼上钩':'等鱼上钩 · 右键或 Esc 收线'):(tap?'点水面抛竿':'左键点击水面抛竿');
     status+=chip('fishingRod',hint)
   }
   const meal=World.activeFood(s);
   if(meal)status+='<span class="cue meal-buff" title="'+esc(Cooking.name(meal))+' · 持续到死亡">'+
     ico(meal.recipe)+'<span>'+esc(Cooking.bonusText(World.foodBonus(s)))+'</span></span>';
   if(p.running)status+=chip(World.hasAccessory(pack,'dialRunShoes')?'dialRunShoes':'runShoes','奔跑');
   if(p.goldCurse)status+=chip('cursedGold','黄金诅咒',p.goldCurse,'层 · 攻速和移速 −'+(p.goldCurse*2)+'%');
   if(p.poisonTicks)status+=chip('poisonPotion','中毒',p.poisonTicks,'秒');
   if(g.peer)status+=chip('people','队友',r?Math.max(0,Math.ceil(g.peer.hp)):null);
   if(status!==lastStatus){$('target').innerHTML=status;lastStatus=status}
 }
 let lastHint='',lastStatus='',signpost=null;
 g.menu=(next,facility)=>{
   chat?.close();
   // Expand the interaction hint in place. Leaving range or switching
   // targets folds it away without ever locking movement or pausing combat.
   if(next==='sign'){
     signpost=signpost===facility?null:facility;
     if(signpost)notice((signpost.name||'路牌')+'\n'+signpost.text,null);
     refresh=0;
     return
   }
   signpost=null;
   if(!next&&!page)return closeGestures();
   open(World.isCabin(next)?'house':next!=='workshop'&&productionTrees.includes(next)?'craft':next,facility)
 };
 g.notice=notice;g.dirty=network=>{
   refresh=0;
   if(!network)return;
   if(page==='net'||page==='result')render();
   if(page==='arrival'){
     const input=$('castName'),focused=input&&document.activeElement===input;
     render();
     if(input&&$('castName')){
       const current=$('castName');current.value=input.value;
       if(focused){current.focus();current.setSelectionRange(input.selectionStart,input.selectionEnd)}
     }
   }
 };
 return {chat,open,slot,pick,captureKey,cycleInteraction,toggleGodMode,toggleGestures,chooseGesture,closeGestures,update,updateHotbar,notice,advanceTalk,rotate:packUI.rotate,cancelBatch:packUI.cancelBatch,get page(){return page}}
};
