// Grid gestures share the same placement checks as the host simulation.
window.PackUI=(g,ui,helpers)=>{
 'use strict';
 const {ico,btn,render,notice,esc}=helpers;
 const s=g.own,I=Inventory,{spec,packs,shape,kg,load,limit,cells}=I,{db}=World;
 let focus,storageKey,placing,turn,quantity,swap,drag,prev,skip,choosing,raidView;
 const active=()=>ui.classList.contains('packing')&&!!ui.querySelector('.pack-grid');
 const home=()=>!g.run&&!g.guest;
 const canDisplay=k=>home()&&World.collectibles.includes(k);
 const zonePack=z=>z==='box'?g.container?.grid:g.pack();
 const bounds=z=>z==='box'?I.box:z==='pocket'?I.pocket:packs[g.pack().type];
 const tool=k=>k==='seed'?g.seed:k;
 const count=k=>(s.bag[k]||0)+(g.run?.loot[k]||0);
 const sharedCount=i=>spec[i.k].maxDurability?(i.shared?1:0):(g.run?.loot[i.k]||0);
 const selected=k=>I.equipped(g.pack(),k,k===s.weapon?s.weaponId:undefined);
 const inHand=i=>i.k===s.weapon&&selected(i.k)?.id===i.id;
 const condition=i=>spec[i.k].maxDurability?' · 耐久 '+I.durability(i)+'/'+spec[i.k].maxDurability:'';
 function wearMeter(k,remaining,label='耐久'){
   const max=spec[k]?.maxDurability;
   if(!max)return '';
   const value=remaining??max,fraction=value/max;
   return `<span class="weapon-wear${fraction<=.2?' low':''}" style="--left:${100*fraction}%">
     <span class="wear-reading">${label}${label?' ':''}${value}/${max}</span></span>`
 }
 function weaponStatus(){
   // The combat hand may have switched to a sword after the last round.
   const k=g.weapon;
   if(k==='knife')return '<span class="cue held-weapon">'+ico(k)+'飞刀<b>×'+count(k)+'</b></span>';
   if(!spec[k]?.maxDurability)return '';
   const i=selected(k);
   return i?'<span class="cue held-weapon" aria-label="'+db[k]+condition(i)+'">'+ico(k)+wearMeter(k,I.durability(i))+'</span>':''
 }
 const tint=(k,style='')=>I.quality(k)?`data-quality="${spec[k].quality}" style="--tint:${I.quality(k).color};${style}"`:'';
 const qualityName=k=>I.quality(k)?' · '+I.quality(k).name:'';
 const previewModel=k=>`<canvas class="item-model" width="112" height="112" data-model="${k}" aria-hidden="true"></canvas>`;
 const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 // Discovery is local to the viewer and keyed by the original stack ID.
 // Rerendering the grid, splitting a known stack or moving it never restarts the search.
 const searches=new Map();
 let expedition,scan,elapsed=0,model,lastPaint=0,rear=false;
 function discover(box){
   if(expedition!==g.run){searches.clear();expedition=g.run}
   scan=searches.get(box.key);
   if(!scan){
     const ids=box.manual?[]:[...box.grid.items].sort((a,b)=>a.y-b.y||a.x-b.x).map(i=>i.id);
     scan={pending:new Set(ids),total:ids.length,wait:.15,lit:new Map()};
     searches.set(box.key,scan)
   }
   for(const id of scan.pending)if(!box.grid.items.some(i=>i.id===id))scan.pending.delete(id)
 }
 const pending=id=>scan?.pending.has(id);
 const upcoming=()=>scan.pending.values().next().value;
 function progress(){
   return scan.pending.size?'搜寻 '+(scan.total-scan.pending.size)+' / '+scan.total:cells(g.container.grid)+' / '+I.box.w*I.box.h+' 格'
 }
 function update(dt){
   elapsed+=dt;
   const c=ui.querySelector('[data-model]');
   if(c&&(c!==model||!reduceMotion?.matches&&elapsed-lastPaint>=1/30)){
     model=c;lastPaint=elapsed;
     const ctx=c.getContext('2d');
     ctx.clearRect(0,0,c.width,c.height);
     ItemModels.draw(ctx,c.dataset.model,56,96,{yaw:.36+(reduceMotion?.matches?0:elapsed*.86),scale:3.25})
   }
   const box=g.container;
   if(!scan?.pending.size||!box||window.document?.hidden)return;
   scan.wait-=dt;
   if(scan.wait>0||prev!==stamp())return;
   const id=upcoming(),i=box.grid.items.find(item=>item.id===id);
   if(!i)return;
   const slot=ui.querySelector('[data-hidden-id="'+id+'"]');
   if(!slot)return;
   const q=I.quality(i.k);
   scan.wait=q.wait;
   scan.pending.delete(id);scan.lit.set(id,elapsed);
   // Replace only the discovered stack. Drag gestures on earlier items stay live.
   slot.outerHTML=tile(i,'box');
   const next=ui.querySelector('[data-hidden-id="'+upcoming()+'"]');
   if(next)next.classList.add('scanning');
   ui.querySelector('[data-progress]').textContent=progress();
   const info=ui.querySelector('.last-find');
   info.textContent=q.name+' · '+db[i.k]+(i.n>1?' ×'+i.n:'');
   info.style.color=q.color;
   Sound.play('reveal'+spec[i.k].quality)
 }
 function reset(){
   scan?.lit.clear();
   scan=model=null;rear=false;
   if(!g.run){searches.clear();expedition=null}
   focus=storageKey=drag=swap=null;raidView=placing=turn=choosing=false;quantity=skip=0
 }
 function tell(t){notice(t,{bag:null},t)}
 function stamp(){return JSON.stringify([g.pack(),s.storage,s.storageDurability,s.weapon,s.weaponId,s.spell,s.bookSpell,!!g.p.stoneSkin,g.run?.loot,g.p.hp,g.container])}
 function refresh(){if(active()&&!drag&&prev!==stamp())render()}
 function current(){
   if(placing&&s.storage[storageKey])return {k:storageKey,n:Math.min(spec[storageKey].max,s.storage[storageKey]),rot:false};
   if(!focus||focus.zone==='box'&&pending(focus.id))return;
   if(focus.zone==='gear')return {k:g.pack().gear[focus.id],n:1,rot:false};
   return zonePack(focus.zone)?.items.find(i=>i.id===focus.id)
 }
 function pick(zone,id){
   placing=turn=choosing=false;storageKey=swap=null;
   focus=zone?{zone,id}:null;
   quantity=current()?.n||0
 }
 function groups(edit=false){
   if(g.guest&&!g.run)return [];
   return home()&&!(edit&&raidView)?['belt','raidBelt']:['raidBelt','raidExtra']
 }
 function address(key){
   const group=groups(true).find(a=>I.keys[a].includes(key));
   return group&&{group,index:I.keys[group].indexOf(key)}
 }
 function beltHTML(hud=false){
   const display=hud&&g.display;
   const displayKey=display&&(display.key??I.keys.raidBelt[s.raidBelt.indexOf(display.k)]);
   const buttons=groups(!hud).map(group=>{
     const island=group==='belt';
     const slots=s[group].map((v,j)=>{
       const key=I.keys[group][j],k=island?tool(v):v;
       const off=k&&!island&&!count(k);
       if(hud&&group==='raidExtra'&&(!k||off))return '';
       const n=!k?null:World.armory[k]?.ammo&&count(k)?count(World.armory[k].ammo):
         World.armory[k]?.branch==='弓弩'&&count(k)?count('stoneArrow')+count('ironArrow'):
         spec[k]?.max>1?(island?World.available(s,k):count(k)):null;
       const label=!k?(hud?'切换空手':'空位 · 可绑定物品'):db[k]+(
         island&&v==='seed'?' · 再按换种':World.casters.includes(k)&&g.run&&s.weapon===k?' · 再按切换法术':'');
       const active=display?key===displayKey&&k===display.k:hud&&k===g.tool&&(island||World.weapons.includes(k));
       const cls=[active?'active':'',!hud&&swap===key?'swap':'',off?'missing':'',!k?'empty':''].join(' ');
       return `<button class="${cls}" ${tint(k)} ${hud?'data-go="slot:'+key+'"':'data-belt="'+key+'"'} aria-label="${label} ${key}" title="${label}${qualityName(k)}">
         <b>${key}</b>${k?ico(k):'<span>＋</span>'}${n===null?'':'<em>'+n+'</em>'}</button>`
     }).join('');
     if(!slots)return '';
     return `<div class="bar-part bar-${group}" aria-label="${island?'家园工具':'出征物品'}">${slots}</div>`
   }).join('');
   if(hud)return buttons+(g.guest&&!g.run?'<div class="bar-part"><button data-go="bag">'+ico('bag')+'</button></div>':'');
   if(!buttons)return '';
   const full=g.run||raidView;
   const hint=swap?(address(swap).group==='belt'?'点家园格交换':'点另一格交换 · 再点清除'):focus?'点出征格绑定所选物品':'拖入物品 · 右键清格';
   return `<div class="belt-title"><strong>${full?'出征物品':'家园工具 / 出征物品'}</strong><small>${hint}</small>
     <div class="belt-actions">${home()?btn(raidView?'返回家园栏':'全部出征格','pack:toggleRaid'):''}
     ${full?btn('清空','pack:clearRaid'):''}</div></div><div class="belt">${buttons}</div>`
 }
 function slot(key){
   const group=groups().find(a=>I.keys[a].includes(key));
   if(!group&&!(g.run&&key==='T'))return;
   if(g.display)g.cancelDisplay();
   if(g.run&&key==='T'){
     if(!World.casters.includes(s.weapon))return;
     if(!World.knows(s,s.weapon))return tell('法器尚未学习，无法施法');
     const known=World.spells.filter(id=>World.canCast(s,id));
     return g.bagOp({action:'spell',k:known[(known.indexOf(World.spellFor(s))+1)%known.length]})
   }
   const k=s[group][I.keys[group].indexOf(key)];
   if(group==='belt'){
     if(k==='seed'&&g.tool===g.seed){
       const seeds=World.seedChoices(s);
       g.seed=seeds[(seeds.indexOf(g.seed)+1)%seeds.length];
       tell(db[g.seed])
     }
     return g.select(tool(k))
   }
   if(k&&!count(k))return tell('未携带'+db[k]);
   if(k==='med')return g.heal();
   if(World.casters.includes(k)&&g.run&&s.weapon===k)return slot('T');
   if(!k||World.weapons.includes(k))return g.bagOp({action:'equip',k:k||'unarmed',id:k?selected(k)?.id:undefined});
   const id=g.pack().items.find(i=>i.k===k)?.id;
   if(World.collectibles.includes(k))return id==null?tell('未携带'+db[k]):g.selectCollectible(k,id,key);
   if(World.potions.includes(k))return g.bagOp({action:'drink',id});
   if(spec[k].group==='gear'){
     const slot=Object.keys(I.gearSlots).find(a=>I.gearSlots[a]===k);
     return g.bagOp({action:'wear',slot,id:g.pack().gear[slot]?undefined:id})
   }
   tell(db[k]+' ×'+count(k))
 }
 function saveBelt(disarm=false){
   pick(null);
   if(disarm&&s.weapon!=='unarmed'){
     g.bagOp({action:'equip',k:'unarmed'});
     // Guest bindings are local even when the host handles the weapon change.
     if(g.guest)g.changed()
   }else{g.changed();Sound.play('click')}
   render()
 }
 function bind(key,k){
   const dest=address(key);
   if(!dest||dest.group==='belt'||k!==null&&(!Object.hasOwn(spec,k)||!count(k)))return;
   const list=s[dest.group],old=list[dest.index];
   list[dest.index]=k;
   const slots=[...s.raidBelt,...s.raidExtra];
   saveBelt(old===s.weapon&&!slots.includes(s.weapon)||!slots.some(Boolean))
 }
 function exchange(a,b){
   const x=address(a),y=address(b);
   swap=null;
   if(!x||!y||(x.group==='belt')!==(y.group==='belt')){tell('请在同栏内换位');render();return}
   const left=s[x.group],right=s[y.group];
   [left[x.index],right[y.index]]=[right[y.index],left[x.index]];
   g.changed();Sound.play('click');render()
 }
 function grid(zone){
   const p=zonePack(zone),b=bounds(zone);
   const items=p.items.filter(i=>!!i.pocket===(zone==='pocket'));
   return `<div class="pack-grid" data-zone="${zone}" style="--cols:${b.w};--rows:${b.h}">
     ${Array.from({length:b.w*b.h},(_,n)=>`<div class="pack-cell" style="grid-area:${Math.floor(n/b.w)+1}/${n%b.w+1}" data-cell="${n}"></div>`).join('')}
     ${items.map(i=>tile(i,zone)).join('')}<div class="pack-shadow" hidden></div></div>`
 }
 function tile(i,zone){
   const {w,h}=shape(i),area=`grid-area:${i.y+1}/${i.x+1}/span ${h}/span ${w};`;
   if(zone==='box'&&pending(i.id)){
     return `<div class="pack-unknown ${upcoming()===i.id?'scanning':''}" data-hidden-id="${i.id}" style="${area}" aria-label="待搜寻">?</div>`
   }
   const name=db[i.k]+qualityName(i.k)+' ×'+i.n+condition(i),chosen=focus?.zone===zone&&focus.id===i.id;
   const age=zone==='box'?elapsed-(scan.lit.get(i.id)??-Infinity):Infinity;
   // Let the glow trail into the next slot without extending the scan timer.
   const span=I.quality(i.k).wait+.1,fresh=age<span;
   const style=area+(fresh?`--span:${span}s;--elapsed:-${age}s;`:'');
   const art={sword:'packedSword',wood:'packedWood',stone:'packedStone'};
   return `<button class="pack-item piece-${i.k} ${spec[i.k].group} ${chosen?'picked':''} ${i.rot?'rotated':''} ${fresh?'new-find':''}"
     data-object="${i.id}" data-source="${zone}" ${zone==='box'?'data-loot="'+i.k+'"':''} aria-label="${name}" aria-pressed="${chosen}" ${tint(i.k,style)}
     title="${name} · ${w}×${h} · ${kg(i.n*spec[i.k].g)} kg · ${spec[i.k].max===1?'不可堆叠':'每组 '+spec[i.k].max+' 件'}${World.sell[i.k]?' · 每件 '+World.sell[i.k]+' 金币':''}">
     ${ico(art[i.k]||i.k)}${spec[i.k].max>1?'<b>'+i.n+'</b>':''}${zone!=='box'&&inHand(i)?'<i></i>':''}
     ${spec[i.k].maxDurability?wearMeter(i.k,I.durability(i),''):''}${fresh?'<span class="find-fx" aria-hidden="true"></span>':''}</button>`
 }
 function right(){
   const p=g.pack(),b=packs[p.type],weight=load(p),worn=p.type!=='none';
   return `<section class="personal-grid">
     <div class="cargo"><strong>${ico('bag')}随身物品</strong><span class="${weight>limit*.86?'heavy':''}">${kg(weight)} / ${limit/1000} kg</span></div>
     <div class="weight"><i style="width:${100*weight/limit}%" class="${weight>limit*.86?'heavy':''}"></i></div>
     <div class="zone-head"><strong>随身栏</strong><small>${cells(p,true)} / 6 格</small></div>
     ${grid('pocket')}
     <div class="zone-head"><strong>${worn?b.name:'背包未装备'}</strong><small>${worn?cells(p,false)+' / '+b.w*b.h+' 格 · 减重 '+b.relief+'%':''}</small></div>
     ${worn?grid('main'):'<div class="no-pack">'+ico('bag')+'仅使用随身栏</div>'}
   </section>`
 }
 function equipment(){
   const p=g.pack(),b=packs[p.type],weapon=selected(s.weapon);
   const gear=Object.entries(I.gearSlots).map(([slot,k])=>{
     const worn=p.gear[slot],available=p.items.some(i=>i.k===k);
     const hint=worn?db[k]+' · '+(slot==='head'?10:20)+'% 减伤':available?'装备'+db[k]:'未装备';
     return `<button class="gear-slot ${worn?'worn':''}" data-gear="${slot}" ${worn?'data-source="gear"':''} data-go="pack:gear-${slot}" title="${worn?'点击卸下，或拖到空格':hint}">
       <span ${tint(k)}>${ico(k)}</span><div>${slot==='head'?'头部':'盔甲'}<small>${hint}</small></div><b>${worn?'卸下':available?'装备':'＋'}</b></button>`
   }).join('');
   return `<div class="gear-summary"><button class="loadout-face" data-go="pack:turnHero" title="查看${rear?'正面':'背面'}" aria-label="查看${rear?'正面':'背面'}"><canvas width="80" height="80" data-loadout="${rear?'back':'front'}"></canvas></button>
      <div><strong>${esc(g.mySkin.name)}</strong><small>${db[s.weapon]}${s.weapon==='knife'?' ×'+count(s.weapon):''} · 减伤 ${I.defense(p)+(g.p.stoneSkin>0?30:0)}%</small>
      ${weapon&&spec[s.weapon].maxDurability?wearMeter(s.weapon,I.durability(weapon)):''}</div></div>
     <div class="gear-slots">${gear}
       <button class="gear-slot ${p.type==='none'?'':'worn'}" data-gear="back" data-go="pack:bags" ${home()?'':'disabled'}>
         <span>${ico(b.icon)}</span><div>背包<small>${b.name}${p.type==='none'?'':' · '+b.w+'×'+b.h}</small></div><b>${home()?'更换':'已锁定'}</b></button>
     </div>`
 }
 function choices(){
   return `<div class="bag-picker">${Object.entries(packs).filter(([type])=>type!=='none').map(([type,b])=>
     `<button data-go="pack:type-${type}" class="pack-choice ${g.pack().type===type?'wearing':''}">
       ${ico(b.icon)}<span>${b.name}<small>${b.w}×${b.h} 格 · 减重 ${b.relief}%</small></span></button>`).join('')}
     ${btn('卸下背包 · 包内物资入库','pack:type-none','',g.pack().type==='none')}
     <small>随身栏不变。手持武器入库后切换为空手。</small></div>`
 }

 function warehouse(){
   const keys=Object.keys(s.storage).filter(k=>s.storage[k]>0);
   if(!keys.includes(storageKey))storageKey=keys[0]||'';
   const k=storageKey;
   return `<div class="warehouse">
     <div class="stock-grid">${keys.map(key=>`<button data-stock="${key}" ${tint(key)} data-go="pack:stock-${key}" aria-label="${db[key]}${qualityName(key)}" title="${db[key]}${qualityName(key)}" class="${key===k?'picked':''}">${ico(key)}<b>${s.storage[key]}</b></button>`).join('')||'<small>仓库是空的</small>'}</div>
     ${k?`<div class="stock-meta" ${tint(k)}>${previewModel(k)}<div>${db[k]}${qualityName(k)}<small>${spec[k].w}×${spec[k].h} · ${kg(spec[k].g)} kg / 件</small>
     ${wearMeter(k,s.storageDurability?.[k]?.[0],s.storage[k]>1?'下一把耐久':'耐久')}</div></div>
     <div class="pack-buttons">${btn('取一组','pack:withdraw','primary')}${btn('取 1 件','pack:single','',s.storage[k]<2)}</div>`:''}
     ${k?'<div class="pack-buttons">'+btn(placing?'取消摆放':'手动摆放','pack:place',placing?'primary':'')+btn('旋转 R','pack:turn',turn?'primary':'',!placing||spec[k].w===spec[k].h)+'</div>':''}
     ${placing?'<small>点选空格放下 · '+(turn?'已旋转':'原方向')+'</small>':btn('材料全部入库','pack:unload')}
     <small>Shift＋左键快速存取。家园可直接使用仓库材料，出征时不会带上。</small></div>`
 }

 function description(k){
   if(k==='knife')return '一次性武器，每次投出消耗 1 把 · 伤害 '+World.armory[k].damage;
   if(World.casters.includes(k))return World.knows(s,k)?'已装配'+db[World.spellFor(s,k)]:'尚未学习，无法施法';
   if(World.scrolls.includes(k))return '带回后可在附魔台学习';
   if(World.diagrams.includes(k))return '带回后可在铁匠铺研究';
   const info={
     sword:'横劈、竖劈、回旋劈',helmet:'减伤 10%',armor:'减伤 20%',
     castingCore:'用于制作施术单元',magicCrystal:'用于学习闪电术',
     wireSeed:'按 9 切换播种，收获细软钢丝',sulfurSeed:'按 9 切换播种，收获硝磺，不返种',
     manaPotion:'恢复 '+World.mana.potion+' 魔力'
   };
   return info[k]||World.skills[k]?.effect
 }
 function details(i,search){
   if(!i||!i.k||placing)return search?'<div class="loot-controls">Shift＋左键快速转移 · 点选拆分 · R 旋转</div>':
     '<div class="pack-hint">Shift＋左键在随身栏和背包间转移</div>';
   const {k,n}=i,def=spec[k],{w,h}=shape({...i,rot:i.rot!==turn});
   const info=description(k);
   const action=(text,key,off=false,on=false)=>btn(text,'pack:'+key,on?'primary':'',off);
   return `<div class="loot-controls">
     <div class="loot-current" ${tint(k)}>${previewModel(k)}<div><strong>${db[k]}${qualityName(k)}</strong>
       ${def.maxDurability?wearMeter(k,I.durability(i)):''}
       <small>${w}×${h} · ${kg(def.g*quantity)} kg${info?' · '+info:''}${World.sell[k]?' · 贸易站 '+World.sell[k]*quantity+' 金币':''}</small></div></div>
     ${n>1?`<div class="loot-amount">${action('−','less',quantity===1)}${action(quantity+' / '+n,'amount',false,quantity<n)}${action('＋','more',quantity===n)}</div>`:''}
     <div class="item-actions">
       ${!search&&g.run&&quantity>sharedCount(i)?'<small>丢下的自带物品须在撤离前取回</small>':''}
       ${w!==h?action('旋转 R','turn',false,turn):''}
       ${search?'':[
         def.group==='weapon'?(inHand(i)&&(g.run||g.tool===k)?action('空手','unarmed'):action('手持','equip',false,true)):'',
         def.group==='gear'?action('穿戴','wear',false,true):'',
         k==='med'?action('使用 +45','heal',g.p.hp>=g.p.maxHp,true):'',
         World.potions.includes(k)?action('饮用','drink',k==='stoneSkin'&&!g.run,true):'',
         World.casters.includes(k)&&World.knows(s,k)?World.spells.filter(id=>World.canCast(s,id)).map(id=>btn(db[id],'spell:'+id+':'+k,id===World.spellFor(s,k)?'chosen':'')).join(''):'',
         canDisplay(k)?action('放置','display',false,true):'',
         home()?action('入库 ×'+quantity,'store'):'',
         g.run||home()?action('丢下 ×'+quantity,'leave'):''
       ].join('')}
     </div></div>`
 }
 function pageItems(){
   prev=stamp();
   const i=current();
   if(focus&&(!i?.k||focus.zone==='gear'))pick(null);
   else if(i)quantity=Math.min(i.n,quantity||i.n);
   return current()
 }
 function view(){
   const i=pageItems(),stock=home()&&storageKey!=null;
   const tabs=`<div class="pack-tabs">
     <button data-go="pack:info" class="${!stock&&!choosing?'here':''}">装备</button>
     ${home()?`<button data-go="pack:stock" class="${stock?'here':''}">仓库</button><button data-go="skins">衣橱</button>`:''}</div>`;
   return `<div class="inventory-columns"><section class="personal-side">${tabs}
     ${stock?warehouse():choosing?choices():equipment()+details(i,false)}
     </section>${right()}</div>${beltHTML()}<div class="loot-ghost" hidden></div>`
 }
 function search(){
   const box=g.container;if(!box)return '';
   discover(box);
   const i=pageItems();
   return `<div class="inventory-columns"><section class="loot-source${s.reduceFlash?' dim-finds':''}">
       <div class="cargo"><strong>${ico('chest')}${esc(box.name)}</strong><b data-progress>${progress()}</b></div>
       ${grid('box')}
       <div class="last-find" role="status" aria-live="polite"></div>
       <small class="loot-note">${hint()}</small>
     </section>${right()}</div>${details(i,true)}<div class="loot-ghost" hidden></div>`
 }
 function hint(){
   if(focus&&focus.zone!=='box'&&current()&&quantity>sharedCount(current()))return '放入的自带物资需在撤离前取回';
   if(!g.container?.grid.items.length)return '容器已空 · 可放入物品';
   return g.peer?'队伍共享搜获 · 放回后双方扣除':'未取走的物品留在容器中'
 }
 function equip(slot,id){
   const worn=g.pack().gear[slot];
   if(id==null&&!worn){
     id=g.pack().items.find(i=>i.k===I.gearSlots[slot])?.id;
     if(!id)return tell('未携带对应装备')
   }
   g.bagOp({action:'wear',slot,id});pick(null);render()
 }
 function command(key){
   const i=current(),id=i?.id;
   if(key==='toggleRaid'){raidView=!raidView;swap=null;render();return}
   if(key==='clearRaid'){
     s.raidBelt.fill(null);s.raidExtra.fill(null);
     return saveBelt(true)
   }
   if(key==='turnHero'){rear=!rear;render();return}
   if(key==='turn')return rotate();
   if(i&&['less','more','amount'].includes(key)){
     quantity=key==='amount'?(quantity===1?i.n:1):Math.max(1,Math.min(i.n,quantity+(key==='more'?1:-1)));
     render();return
   }
   if(key==='place'){placing=!placing;turn=false;quantity=0;render();return}
   if(key.startsWith('gear-'))return equip(key.slice(5));
   if(key==='wear'&&i)return equip(Object.keys(I.gearSlots).find(a=>I.gearSlots[a]===i.k),id);
   placing=turn=false;
   if(key==='info')pick(null);
   else if(key==='bags'){pick(null);choosing=true}
   else if(key==='stock'||key.startsWith('stock-')){pick(null);storageKey=key.slice(6)}
   else if(key.startsWith('type-')){
     if(g.bagOp({action:'change',type:key.slice(5)}))pick(null)
   }else if(key==='withdraw'||key==='single')g.bagOp({action:'withdraw',k:storageKey,one:key==='single'});
   else if(key==='unarmed')g.bagOp({action:'equip',k:'unarmed'});
   else if(key==='heal')g.heal(false,id);
   else if(key==='display'){
     if(canDisplay(i?.k)&&g.bagOp({action:'display',k:i.k,id}))return g.menu('')
   }
   else if(key==='leave'&&g.peer&&g.run&&i&&sharedCount(i)&&ui.querySelector('[data-go="pack:leave"]')?.textContent!=='确认放下'){
     ui.querySelector('[data-go="pack:leave"]').textContent='确认放下';
     tell('双方都会放下搜获');return
   }else{
     if(g.bagOp({action:key,id,k:i?.k,n:quantity})&&key==='leave')pick(null)
   }
   render()
 }
 // Prepare the same placement for live feedback and for the actual drop.
 function placement(zone,x,y){
   const i=current(),source=focus?.zone;
   if(!i?.k)return {error:'物资已变化'};
   const op={id:focus?.id,k:i.k,n:quantity,rot:i.rot!==turn,x,y,pocket:zone==='pocket'};
   const p=g.pack();
   if(placing)return {plan:I.place(p,i.k,i.n,x,y,op.rot,op.pocket),op:{...op,action:'withdraw',manual:true}};
   if(source==='gear')return {plan:I.wear(p,focus.id,null,op),op:{action:'wear',slot:focus.id,position:op}};
   if(source==='box'||zone==='box'){
     const box=g.container;
     if(!box||prev!==stamp())return {error:'物资已变化'};
     if(zone==='box'&&scan?.pending.size){
       const size=shape({...i,rot:op.rot});
       if(box.grid.items.some(j=>pending(j.id)&&x<j.x+shape(j).w&&x+size.w>j.x&&y<j.y+shape(j).h&&y+size.h>j.y))return {error:'该位置正在搜寻'}
     }
     op.key=box.key;op.rev=box.rev;
     op.action=source===zone?'sort':zone==='box'?'put':'take';
     if(op.action==='put'&&i.k==='sulfurSeed')return {error:'硝磺草种子只能在岛上入库'};
     if(op.action==='put'&&i.k==='sword')return {error:'短剑只能在岛上入库'};
     const plan=op.action==='sort'?I.move(box.grid,op):I.transfer(zonePack(source),zonePack(zone),op);
     return {op,plan,loot:true}
   }
   op.action='move';return {op,plan:I.move(p,op)}
 }
 function put(zone,x,y){
   if(!current()?.k){render();return}
   const {error,op,plan,loot}=placement(zone,x,y);
   if(error||plan.error){
     tell(error||plan.error);
     if(focus?.zone==='gear'||error)pick(null)
   }else{
     const ok=loot?g.takeLoot(op):g.bagOp(op);
     if(placing){placing=turn=false}
     else if(ok&&op.action==='move')pick(zone,plan.id);
     else pick(null)
   }
   render()
 }
 function rotate(){
   const i=current();
   if(!active()||!i?.k||spec[i.k].h===spec[i.k].w)return;
   turn=!turn;
   if(drag?.moving)return preview(drag.x,drag.y);
   if(!placing&&turn&&quantity===i.n&&placement(focus.zone,i.x,i.y).plan?.pack)return put(focus.zone,i.x,i.y);
   render()
 }
 function targetAt(x,y){
   const el=document.elementFromPoint(x,y),grid=el?.closest('[data-zone]');
   if(!grid)return {el};
   const zone=grid.dataset.zone,b=bounds(zone),rect=grid.getBoundingClientRect();
   const u=(x-rect.left)*b.w/rect.width,v=(y-rect.top)*b.h/rect.height;
   const i=current(),size=shape({...i,rot:i.rot!==turn});
   const match=zonePack(zone).items.find(a=>a.id===+el.closest('[data-object]')?.dataset.object);
   if(match&&match.k===i.k&&spec[i.k].max>1&&(zone!==focus?.zone||match.id!==focus.id)){
     return {grid,zone,x:match.x,y:match.y,...shape(match)}
   }
   const local=drag?.moving&&zone===focus?.zone;
   return {grid,zone,x:local?Math.round(u-drag.fx*size.w):Math.floor(u),
     y:local?Math.round(v-drag.fy*size.h):Math.floor(v),...size}
 }
 function hidePreview(){
   for(const el of ui.querySelectorAll('.pack-shadow,.loot-ghost'))el.hidden=true;
   const note=ui.querySelector('.loot-note');
   if(note){note.textContent=hint();note.classList.remove('bad')}
 }
 function preview(cx,cy){
   hidePreview();
   const i=current();if(!i?.k)return;
   const {zone,grid,x,y,w,h}=targetAt(cx,cy);
   if(!grid){
     if(drag?.moving){
       const ghost=ui.querySelector('.loot-ghost');
       ghost.hidden=false;ghost.innerHTML=ico(i.k);
       ghost.style.transform=`translate(${cx-23}px,${cy-23}px)`
     }
     return
   }
   const {plan,error}=placement(zone,x,y),bad=error||plan?.error;
   const b=bounds(zone),shadow=grid.querySelector('.pack-shadow');
   shadow.hidden=false;shadow.classList.toggle('bad',!!bad);
   shadow.classList.toggle('rotated',i.rot!==turn);
   shadow.style.cssText=`left:${100*x/b.w}%;top:${100*y/b.h}%;width:${100*w/b.w}%;height:${100*h/b.h}%`;
   shadow.innerHTML=ico(i.k);shadow.dataset.amount=bad?'×':plan.stack?'+'+plan.n:quantity;
   const note=ui.querySelector('.loot-note');
   if(note){
     note.classList.toggle('bad',!!bad);
     if(!bad&&zone==='box'&&focus.zone!=='box'&&plan.n>sharedCount(i)){
       note.textContent=db[i.k]+' ×'+plan.n+' · 撤离前记得取回';return
     }
     note.textContent=bad||db[i.k]+' ×'+plan.n+' · '+(plan.stack?'合并':zone==='box'?'放入容器':zone==='pocket'?'放入随身栏':'放入背包')
   }
 }
 function cancel(){
   if(!drag)return;
   drag=null;pick(null);render()
 }
 function quickTransfer(a){
   const {stock,source,object}=a.dataset;
   const i=stock?null:zonePack(source)?.items.find(i=>i.id===+object);
   const warehouse=home()&&storageKey!=null;
   pick(null);
   if(warehouse){
     storageKey=stock||i?.k||'';
     if(stock)g.bagOp({action:'withdraw',k:stock,quick:true});
     else if(i)g.bagOp({action:'store',id:i.id})
   }else if(i&&g.container){
     if(source==='box'&&pending(i.id))return;
     if(source!=='box'&&scan?.pending.size)return tell('搜寻中，可拖入空格');
     const {key,rev}=g.container;
     g.takeLoot({action:source==='box'?'take':'put',key,rev,id:i.id,k:i.k,n:i.n,quick:true})
   }else if(i)g.bagOp({action:'quickMove',id:i.id,k:i.k});
   render()
 }
 ui.addEventListener('pointerdown',e=>{
   if(!active()||e.button||drag)return;
   const a=e.target.closest('[data-source],[data-belt]');
   if(!a)return;
   if(g.container&&prev!==stamp()){render();return}
   const r=a.getBoundingClientRect();
   drag={el:a,id:a.dataset.gear||+a.dataset.object,zone:a.dataset.source,slot:a.dataset.belt,
     pointer:e.pointerId,x:e.clientX,y:e.clientY,fx:(e.clientX-r.left)/r.width,fy:(e.clientY-r.top)/r.height}
 });
 // Keep a quick swipe over a grid from swallowing the next tap as a scroll stop.
 ui.addEventListener('touchmove',e=>{
   if(drag?.moving&&e.cancelable)e.preventDefault()
 },{passive:false});
 window.addEventListener('pointermove',e=>{
   if(!active())return;
   const x=e.clientX,y=e.clientY;
   if(!drag){
     if(e.pointerType==='mouse'&&current())preview(x,y);
     return
   }
   if(drag.pointer!==e.pointerId)return;
   if(!drag.moving){
     if(Math.hypot(x-drag.x,y-drag.y)<4)return;
     drag.moving=true;drag.el.classList.add('held-item');
     if(drag.slot)swap=drag.slot;
     else if(focus?.id!==drag.id||focus.zone!==drag.zone)pick(drag.zone,drag.id)
   }
   drag.x=x;drag.y=y;
   if(!drag.slot)preview(x,y)
 });
 window.addEventListener('pointerup',e=>{
   const d=drag;
   if(!d||d.pointer!==e.pointerId)return;
   if(!d.moving){drag=null;return}
   skip=performance.now()+80;
   const target=current()?.k&&!d.slot?targetAt(e.clientX,e.clientY):{el:document.elementFromPoint(e.clientX,e.clientY)};
   drag=null;
   const slot=target.el?.closest('[data-belt]')?.dataset.belt;
   if(slot){
     if(d.slot)return exchange(d.slot,slot);
     const k=current()?.k;
     if(k&&address(slot)?.group!=='belt')return bind(slot,k);
     const index=s.belt.indexOf(Object.hasOwn(World.crops,k)?'seed':k);
     if(index>=0)return exchange(I.keys.belt[index],slot);
     tell('请拖到出征物品栏')
   }
   const gear=target.el?.closest('[data-gear]')?.dataset.gear;
   if(gear&&d.zone&&d.zone!=='gear'){
     if(I.gearSlots[gear]===current()?.k)return equip(gear,d.id);
     tell('装备不匹配')
   }
   if(target.grid)return put(target.zone,target.x,target.y);
   swap=null;pick(null);render()
 });
 window.addEventListener('pointercancel',cancel);
 window.addEventListener('blur',cancel);
 ui.addEventListener('pointerleave',()=>{if(!drag)hidePreview()});
 ui.addEventListener('click',e=>{
   if(!active())return;
   if(performance.now()<skip){e.stopPropagation();return}
   const a=e.target.closest('[data-object],[data-cell],[data-belt],[data-stock]');
   if(!a)return;
   if(g.container&&prev!==stamp()){pick(null);render();return}
   if(e.shiftKey&&!e.button&&(a.dataset.object||a.dataset.stock)){
     e.preventDefault();e.stopPropagation();return quickTransfer(a)
   }
   if(a.dataset.stock)return;
   if(a.dataset.belt){
     if(address(a.dataset.belt)?.group!=='belt'){
       if(focus&&current()?.k)return bind(a.dataset.belt,current().k);
       if(swap===a.dataset.belt)return bind(swap,null)
     }
     if(swap)return exchange(swap,a.dataset.belt);
     swap=a.dataset.belt;render();return
   }
   const zone=a.closest('[data-zone]').dataset.zone;
   if(a.dataset.object){
     const id=+a.dataset.object,i=zonePack(zone).items.find(a=>a.id===id);
     if(focus?.zone===zone&&focus.id===id)pick(null);
     else if(i&&focus&&i.k===current()?.k&&spec[i.k].max>1)return put(zone,i.x,i.y);
     else pick(zone,id);
     render();return
   }
   if(!current())return;
   const n=+a.dataset.cell,w=bounds(zone).w;
   put(zone,n%w,Math.floor(n/w))
 });
 ui.addEventListener('contextmenu',e=>{
   const key=e.target.closest('[data-belt]')?.dataset.belt;
   if(key){e.preventDefault();if(!drag)bind(key,null);return}
   const a=e.target.closest('[data-object]');
   if(!a)return;
   e.preventDefault();
   if(!drag)pick(a.dataset.source,+a.dataset.object);
   rotate()
 });
 return {view,search,reset,command,rotate,refresh,update,slot,beltHTML,weaponStatus}
};
