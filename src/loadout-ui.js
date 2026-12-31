// An open station keeps only selection state. The island owns all stock and equipment.
window.LoadoutUI=function(g,station,helpers){
 'use strict';
 const {ico,btn,esc,packUI}=helpers,s=g.own,I=Inventory,{db}=World;
 const icons={weapon:'sword',gear:'armor',aid:'med',ammo:'ammo',accessory:'accessoryBench',pack:'bag',food:'bread',tool:'collector'};
 const sites={all:'全部',store:'仓库',market:'武器贸易站',pack:'随身'};
 const positions={main:'主手',off:'副手',sling:'背挂'};
 let group='weapon',source='all',weapon='',selection='',amount=1,slot='',receipt='',error=false;
 let day,stock,rows,current;
 const key=r=>r.source==='market'?'m'+r.shop.stall+'-'+r.item.k:r.source+(r.index??'')+'-'+r.item.id;
 const name=i=>i.dish?esc(Cooking.name(i.dish)):db[i.k]+(i.coating?
   (World.attacks[i.k]?.mode==='melee'?' · 附毒剩余 '+i.coating+' 次':' · 整组附毒'):'');
 const art=i=>ico(i.dish?.recipe||i.k);
 const tint=i=>`style="color:${I.quality(i.k,i)?.color||'var(--cream)'}"`;
 const mounted=mount=>I.mounted(s.pack,mount);
 const carried=k=>s.bag[k]||0;
 const loaded=k=>World.ammoFor(k)?.reduce((n,id)=>n+carried(id),0);
 const stored=k=>stock.rows.reduce((n,r)=>n+(r.source==='store'&&r.item.k===k?r.item.n:0),0);
 const ranged=()=>[...new Set([s.weapon,...Object.keys(positions).map(m=>mounted(m)?.k)].filter(k=>World.ammoFor(k)))];
 function tab(label,cmd,selected){
   return `<button class="fit-tab" aria-pressed="${selected}" data-go="fit:${cmd}">${label}</button>`
 }
 function origin(row){
   if(row.store&&stock.stores>1)return '仓库 '+(row.index+1);
   if(row.shop&&stock.shops>1)return '武器贸易站 '+row.shop.stall;
   return sites[row.source]
 }
 function condition(i){
   if(!I.maxLife(i))return '';
   return (i.k==='med'?'药量 ':'耐久 ')+I.durability(i)+'/'+I.maxLife(i)
 }
 function summary(){
   const p=s.pack,bag=I.packs[p.type],used=I.load(p),limit=I.capacity(p);
   function item(label,i,cmd,extra=''){
     const text=label+' · '+(i?name(i):'空位')+(extra?' · 选取适配弹药':'');
     return `<button class="fit-slot" data-go="fit:${cmd}" title="${text}" aria-label="${text}">
       <small>${label}</small>${i?art(i)+`<b ${tint(i)}>${name(i)}</b>`:'<span>空位</span>'}${extra}</button>`
   }
   const guns=Object.entries(positions).map(([mount,label])=>{
     const i=mounted(mount),n=loaded(i?.k);
     if(mount==='off'&&World.weaponTags[mounted('main')?.k]?.[2]==='双手')return '';
     return item(label,i,n==null?'group:weapon':'ammo:'+i.k,n==null?'':`<em class="${n?'':'empty'}">${n} ${World.armory[i.k].ammo?'发':'支'} ›</em>`)
   }).join('');
   const accessories=I.accessorySlots.map((a,j)=>{
     const i=p.accessories?.[a];
     return `<button data-go="fit:accessory:${a}" aria-label="饰品位 ${j+1} ${i?db[i.k]:'空'}" title="${i?db[i.k]:'空饰品位'}">${i?ico(i.k):'＋'}</button>`
   }).join('');
   return `<aside class="fit-current">
     <div class="fit-hero"><canvas data-loadout="front" width="128" height="128"></canvas>
       <div><strong>当前配装</strong><span>防护 ${I.defense(p,g.p)}</span><span>负重 ${I.kg(used)} / ${I.kg(limit)} kg</span>
       <div class="fit-meter"><i style="width:${100*used/limit}%"></i></div></div></div>
     <div class="fit-slots">${guns}${item('头部',I.gearItem(p,'head'),'group:gear')}${item('身体',I.gearItem(p,'body'),'group:gear')}
       ${item('背包',bag.key&&{k:bag.key},'group:pack')}</div>
     <div class="fit-jewels">${accessories}</div>
     <div class="fit-supplies">${['aid','ammo'].map(group=>{
       const total=p.items.reduce((n,i)=>n+(I.spec[i.k].group===group?i.n:0),0);
       return tab(ico(icons[group])+I.groupNames[group]+' '+total,'group:'+group,false)
     }).join('')}</div></aside>`
 }
 function ammoFilters(){
   if(group!=='ammo')return '';
   const keys=ranged();
   if(weapon&&!keys.includes(weapon))keys.push(weapon);
   if(!keys.length)return '';
   return '<nav class="fit-ammo" aria-label="适配武器">'+tab('全部弹药','ammo:all',!weapon)+
     keys.map(k=>tab(ico(k)+db[k],'ammo:'+k,k===weapon)).join('')+'</nav>'
 }
 function option(row,j){
   const i=row.item,lot=row.lot;
   const line=lot?`${lot.price} 金 · ${lot.left?'余 '+lot.left:'售罄'}`:condition(i)||`已带 ${carried(i.k)}`;
   return `<button class="fit-choice" data-go="fit:pick:${j}" aria-pressed="${row===current}">
     ${art(i)}<span><b ${tint(i)}>${name(i)}${i.n>1?' ×'+i.n:''}</b>
     <small>${origin(row)}</small><small class="${lot?'fit-price':''}">${line}</small></span></button>`
 }
 function empty(){
   if(source==='market'&&!stock.open)return stock.shops?'武器贸易站暂无店员，请在木屋安排居民负责贸易。':'建造武器贸易站并安排店员后，这里会显示今日货架。';
   if(source==='market')return '武器贸易站今天没有这类货物。';
   if(source==='store'&&!stock.stores)return '建造仓库后，即可从这里取用物资。';
   if(weapon)return '暂无适配'+db[weapon]+'的弹药。';
   return '暂无可选的'+I.groupNames[group]+'。'
 }
 function ammunition(k){
   const ids=World.ammoFor(k)?.filter(id=>World.uncoated(id)===id||carried(id)||stored(id));
   if(!ids)return '';
   return `<section class="fit-rounds"><strong>适配弹药</strong><small>随身 ${loaded(k)} · 仓库 ${ids.reduce((n,id)=>n+stored(id),0)}</small>
     <p>${ids.map(id=>db[id]).join(' → ')}</p>${group==='weapon'?btn('选取适配弹药 ›','fit:ammo:'+k):''}</section>`
 }
 function actions(row){
   const i=row.item,{k}=i,lot=row.lot,personal=row.source==='pack';
   const blocked=lot&&(!lot.left||lot.price>s.coins);
   const equip=['weapon','gear','pack','accessory'].includes(group);
   let picker='',primary='';
   if(group==='weapon'){
     const off=World.weaponTags[k]?.[2]==='单手'&&World.weaponTags[mounted('main')?.k]?.[2]!=='双手';
     if(!positions[slot]||slot==='off'&&!off)slot='main';
     picker=Object.entries(positions).filter(([key])=>key!=='off'||off).map(([key,label])=>tab(label,'slot:'+key,key===slot)).join('')
   }else if(group==='accessory'){
     if(!slot)slot=I.accessorySlot(s.pack,k)||'acc1';
     picker=I.accessorySlots.map((a,j)=>tab(s.pack.accessories?.[a]?ico(s.pack.accessories[a].k):j+1,'slot:'+a,a===slot)).join('')
   }else if(!lot&&i.n>1){
     picker=btn('单件','fit:count:one','',amount<=1)+btn('−','fit:count:less','',amount<=1)+`<b>${amount} / ${i.n}</b>`+btn('＋','fit:count:more','',amount>=i.n)+btn('整组','fit:count:max','',amount===i.n)
   }
   const charge=lot?' · '+lot.price+' 金':'';
   if(equip)primary=btn((lot?'买入并装备':'装备')+(group==='weapon'?'到'+positions[slot]:'')+charge,'fit:equip','primary',blocked);
   const binding=Loadout.shortcut(s,k);
   if(group==='aid')primary=btn(binding?(personal?'绑定':'装入并绑定')+'出征格 '+esc(g.bindings.slot(binding.key)):'出征格已满','fit:bind','primary',!binding);
   const take=personal?'存回仓库':lot?'买入背包':'装入背包';
   const move=btn(take+(amount>1?' ×'+amount:'')+charge,'fit:'+(personal?'deposit':'carry'),primary?'':'primary',blocked||personal&&!stock.stores);
   return `<div class="fit-controls">${picker?'<div class="fit-picker">'+picker+'</div>':''}${primary}${move}</div>`
 }
 function detail(){
   if(!current)return ammunition(weapon);
   const {item:i,lot}=current,{k}=i,def=I.spec[k],bag=I.packs[def.packType];
   const stats=[condition(i),def.slot?'减伤 '+(I.durability(i)?I.pieceDefense(i):0):'',bag?`容量 ${bag.w}×${bag.h} · 减重 ${bag.relief}%`:'',I.kg(def.g*amount)+' kg'];
   const affixes=i.affixes?.map(line=>esc(packUI.lineText(line))).join(' · ');
   const note=lot?(!lot.left?'今日已售罄':lot.price>s.coins?'金币不足':`今日余 ${lot.left} ${lot.n>1?'组':'件'}`):'随身 '+carried(k)+' · 仓库 '+stored(k);
   return `<div class="fit-item">${art(i)}<div><small>${origin(current)} · ${I.quality(k,i)?.name||''}</small>
     <h2 ${tint(i)}>${name(i)}${i.n>1?' ×'+i.n:''}</h2><span>${note}</span></div></div>
     <div class="fit-stats">${stats.filter(Boolean).join(' · ')}</div>
     ${actions(current)}
     ${group==='weapon'?ammunition(k):''}
     ${affixes?'<p class="fit-affixes">'+affixes+'</p>':''}
     ${packUI.damagePanel(k,i,false)}
     ${def.description&&group!=='weapon'?'<p>'+esc(def.description)+'</p>':''}
     ${packUI.itemTags(k)}`
 }
 function view(){
   day=s.day;stock=Loadout.catalog(s);
   const ids=group==='ammo'&&World.ammoFor(weapon);
   rows=stock.rows.filter(r=>(source==='all'||r.source===source)&&I.spec[r.item.k].group===group&&(!ids||ids.includes(r.item.k)));
   if(ids)rows.sort((a,b)=>ids.indexOf(a.item.k)-ids.indexOf(b.item.k));
   current=rows.find(r=>key(r)===selection)||rows.find(r=>r.store)||rows.find(r=>r.lot?.left!==0)||rows[0];
   const id=current?key(current):'';
   if(selection!==id){selection=id;amount=current?.item.n||1}
   if(current)amount=Math.min(amount,current.item.n);
   const tabs=Loadout.groups.map(k=>tab(ico(icons[k])+I.groupNames[k],'group:'+k,group===k)).join('');
   const sources=Object.entries(sites).map(([id,label])=>tab(label,'source:'+id,id===source)).join('');
   return `<nav class="fit-groups" aria-label="物资分类">${tabs}</nav>
     <div class="fit-layout">${summary()}
       <section class="fit-catalog"><nav class="fit-sources" aria-label="物资来源">${sources}</nav>${ammoFilters()}
       <div class="fit-list">${rows.map(option).join('')||'<p>'+empty()+'</p>'}</div></section>
       <section class="fit-detail">${detail()}</section>
     </div><footer class="fit-footer"><output role="status" class="${error?'empty':''}">${esc(receipt||'选择物品查看详情，点击已装备的枪械或弓弩可取弹药。')}</output>
       <small>仓库 ${stock.stores} 座　武器贸易站 ${stock.open}/${stock.shops} 营业</small></footer>`
 }
 function choose(next,filter=''){
   group=next;weapon=filter;source='all';selection=slot=''
 }
 function command(cmd,value){
   receipt='';error=false;
   if(cmd==='group'&&Loadout.groups.includes(value))choose(value,value==='ammo'?ranged()[0]||'':'');
   else if(cmd==='ammo'&&(value==='all'||World.ammoFor(value)))choose('ammo',value==='all'?'':value);
   else if(cmd==='accessory'&&I.accessorySlots.includes(value)){choose('accessory');slot=value}
   else if(cmd==='source'&&Object.hasOwn(sites,value)){source=value;selection=''}
   else if(cmd==='pick'&&rows[+value]){
     const row=rows[+value];
     selection=key(row);amount=row.item.n;
     if(group==='accessory')slot=I.accessorySlot(s.pack,row.item.k)||slot
   }else if(!current)return;
   else if(cmd==='slot')slot=value;
   else if(cmd==='count'&&!current.lot)amount=Math.max(1,Math.min(current.item.n,value==='one'?1:value==='max'?current.item.n:amount+(value==='more'?1:-1)));
   else if(['equip','carry','deposit','bind'].includes(cmd)){
     const {item,lot}=current;
     const n=cmd==='equip'?item.n:amount;
     const result=g.prepareExpedition(station,current,cmd,n,slot||undefined);
     error=!!result.error;
     const verb=cmd==='deposit'?'已存回':cmd==='equip'?'已装备':'已装入';
     receipt=result.error||(result.key?db[item.k]+'已绑定出征格 '+g.bindings.slot(result.key):
       verb+' '+(item.dish?Cooking.name(item.dish):db[item.k])+' ×'+n+(lot?' · 花费 '+lot.price+' 金':''));
     if(!error&&cmd==='equip'&&World.ammoFor(item.k))choose('ammo',item.k)
   }
 }
 return {view,command,get expired(){return day!==s.day}}
};
