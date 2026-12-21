// Integer grams. A layout is plain data so the host can validate a guest's
// moves and old saves can be upgraded without rebuilding the island.
window.Inventory=(()=>{
 'use strict';
 const pocket={name:'随身栏',w:6,h:1};
 const box={name:'容器',w:6,h:6};
 const packs={
   none:{name:'未装备',w:0,h:0,relief:0,icon:'bag'},
   canvas:{name:'帆布行囊',w:6,h:6,relief:15,icon:'bag'},
   trail:{name:'轻行背包',w:5,h:5,relief:30,icon:'trailPack'},
   survey:{name:'科考背包',w:8,h:6,relief:5,icon:'surveyPack'}
 };
 const limit=30000;
 const spec={},item=(k,w,h,max,g,group)=>spec[k]={w,h,max,g,group};
 item('sword',3,1,1,1150,'weapon');
 for(const [k,{size:[w,h,g]}] of Object.entries(World.armory))item(k,w,h,k==='knife'?20:1,g,'weapon');
 item('book',1,1,8,180,'material');
 item('magicBook',2,2,1,560,'weapon');
 item('staff',3,1,1,950,'weapon');
 item('castingUnit',1,1,8,250,'material');
 item('castingCore',1,1,10,120,'rare');
 item('magicCrystal',1,1,12,100,'rare');
 for(const k of World.scrolls)item(k,1,1,5,40,'rare');
 for(const k of ['elixir','vigor','stoneSkin','manaPotion'])item(k,1,1,5,180,'aid');
 for(const k of ['stoneArrow','ironArrow'])item(k,1,1,36,k==='stoneArrow'?25:35,'supply');
 for(const k of World.diagrams)item(k,1,1,5,40,'rare');
 item('wireSeed',1,1,20,10,'nature');
 item('softWire',1,1,15,50,'nature');
 item('fiber',1,1,15,100,'material');
 item('charcoal',1,1,20,100,'material');
 item('ingot',1,1,15,250,'material');
 item('steel',1,1,15,400,'material');
 item('ammo',1,1,30,20,'supply');
 item('shell',1,1,20,40,'supply');
 item('powder',1,1,20,80,'material');
 item('sulfurSeed',1,1,20,10,'nature');
 item('sulfur',1,1,20,70,'material');
 item('med',1,1,5,150,'aid');
 item('wood',2,1,20,220,'material');
 item('stone',2,1,20,350,'material');
 item('ironOre',1,1,15,250,'material');
 item('iron',1,1,15,250,'material');
 item('block',2,2,16,200,'nature');
 item('seed',1,1,20,10,'nature');
 item('spore',1,1,20,10,'nature');
 item('herb',1,1,10,60,'nature');
 item('turnip',1,1,8,220,'nature');
 item('core',1,1,1,500,'rare');
 item('brassKey',1,1,1,80,'rare');
 item('pass',1,1,1,40,'rare');
 item('blueprint',2,1,1,100,'rare');
 item('lens',1,1,1,350,'rare');
 item('weatherLog',2,1,1,250,'rare');
 item('scrap',1,1,20,160,'junk');
 item('lacquer',1,1,20,40,'junk');
 item('wire',1,1,15,100,'junk');
 item('vase',1,2,1,480,'rare');
 item('whale',2,1,1,620,'rare');
 item('watch',1,1,1,120,'rare');
 item('helmet',2,2,1,850,'gear');
 item('armor',2,3,1,2600,'gear');
 // Quality belongs to the item type. Stacks, prices and drop chances stay independent.
 const qualities=[
   {name:'普通',color:'#e2edf5',wait:.19},
   {name:'优良',color:'#70ef9f',wait:.23},
   {name:'稀有',color:'#66c4ff',wait:.31},
   {name:'史诗',color:'#d399ff',wait:.42},
   {name:'传说',color:'#ffd05c',wait:.56}
 ];
 const tiers=[
   'wood stone ironOre charcoal block seed spore herb turnip stoneArrow scrap lacquer ammo sword',
   'iron ingot wire wireSeed softWire fiber sulfurSeed sulfur powder med ironArrow shell book knife bow dagger mace spear helmet elixir',
   'steel core brassKey pass lens castingCore magicCrystal castingUnit vigor manaPotion stoneSkin armor gun crossbow saber glaive maul greataxe carbine vase blastPlan',
   'blueprint magicBook staff slimeScroll hasteScroll wildCrossbow longbow fanbow shotgun rapier trident halberd anchor whale wildCrossbowPlan longbowPlan fanbowPlan shellPlan rapierPlan',
   'rifle greatsword riflePlan greatswordPlan weatherLog watch'
 ];
 tiers.forEach((list,rank)=>{
   for(const k of list.split(' '))spec[k].quality=rank
 });
 const quality=k=>qualities[spec[k]?.quality];
 const lifeByQuality=[80,100,120,150,180];
 for(const k of World.weapons){
   if(k==='knife')continue;
   spec[k].maxDurability=lifeByQuality[spec[k].quality]*(k==='carbine'?2:1)
 }
 const durability=i=>spec[i?.k]?.maxDurability ? i.durability??spec[i.k].maxDurability : undefined;
 function initWeapon(i){
   if(spec[i.k].maxDurability)i.durability??=spec[i.k].maxDurability;
   return i
 }
 function equipped(p,k,id){
   return p?.items.find(i=>i.k===k&&i.id===id)||p?.items.find(i=>i.k===k)
 }
 const gearSlots={head:'helmet',body:'armor'};
 const home=['pick','block','hoe','hammer','seed','water','carry'];
 const keys={belt:['4','5','6','7','9','0','X'],raidBelt:['1','2','3','8'],raidExtra:['4','5','6','7','9','0','X','Z']};
 function raidSlots(s){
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
       return typeof k==='string'&&Object.hasOwn(spec,k)?k:null
     })
   }
   s.raidBelt=read('raidBelt',['sword','gun','bow','med']);
   s.raidExtra=read('raidExtra',['saber','maul','spear','staff','elixir','vigor','stoneSkin','manaPotion']);
   if(legacy&&s.weapon==='sword'&&!s.raidBelt.some(Boolean)&&!s.raidExtra.some(Boolean))s.weapon='unarmed';
   s.raidBeltVersion=1;
   delete s.raidAuto
 }
 const empty=(type='canvas')=>({type,next:1,items:[],gear:{}});
 const copy=p=>({...p,gear:{...p.gear},items:p.items.map(i=>({...i}))});
 const shape=({k,rot})=>{
   const {w,h}=spec[k];
   return rot?{w:h,h:w}:{w,h}
 };
 const area=(p,small)=>p.type==='box'?box:small?pocket:packs[p.type];
 const gearMass=p=>Object.values(p.gear||{}).reduce((n,k)=>n+spec[k].g,0);
 const grams=p=>p.items.reduce((n,i)=>n+i.n*spec[i.k].g,gearMass(p));
 // Only weight physically inside the equipped bag receives its reduction.
 const unitLoad=(p,k,small)=>spec[k].g*(small?100:100-(packs[p.type]?.relief||0));
 const load=p=>p.items.reduce((n,i)=>n+unitLoad(p,i.k,i.pocket)*i.n,gearMass(p)*100)/100;
 const defense=p=>(p?.gear?.head?10:0)+(p?.gear?.body?20:0);
 const cells=(p,small)=>p.items.reduce((n,i)=>n+(small==null||!!i.pocket===small?spec[i.k].w*spec[i.k].h:0),0);
 const kg=n=>String(Math.ceil(n/10)/100);
 function totals(p){
   const result={};
   for(const i of p.items)result[i.k]=(result[i.k]||0)+i.n;
   for(const k of Object.values(p.gear||{}))result[k]=(result[k]||0)+1;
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
   if(!p||(container?p.type!=='box':!Object.hasOwn(packs,p.type))||!Array.isArray(p.items)||
      p.items.length>(container?box.w*box.h:54)||!Number.isSafeInteger(p.next)||p.next<1||p.next>1e9)return false;
   if(p.gear!=null&&(typeof p.gear!=='object'||Array.isArray(p.gear)||
     Object.entries(p.gear).some(([slot,k])=>container||!Object.hasOwn(gearSlots,slot)||gearSlots[slot]!==k)))return false;
   const seen=new Set();
   for(const i of p.items){
     if(!i||typeof i.k!=='string'||!Object.hasOwn(spec,i.k)||!Number.isSafeInteger(i.id)||i.id<1||i.id>=p.next||seen.has(i.id)||
        !Number.isInteger(i.n)||i.n<1||i.n>spec[i.k].max||typeof i.rot!=='boolean'||
        (i.pocket!==undefined&&typeof i.pocket!=='boolean')||(container&&i.pocket))return false;
     if(i.durability!==undefined&&(!Number.isInteger(i.durability)||i.durability<1||
        !spec[i.k].maxDurability||i.durability>spec[i.k].maxDurability))return false;
     seen.add(i.id)
   }
   if(p.items.some(i=>!fits(p,i,i))||!container&&load(p)>limit)return false;
   if(!counts)return true;
   const bag=totals(p);
   return Object.keys({...bag,...counts}).every(k=>(bag[k]||0)===(counts[k]||0))
 }
 function slot(p,i,small=false){
   const {w,h}=area(p,small);
   i.pocket=small;
   for(i.y=0;i.y<h;i.y++)for(i.x=0;i.x<w;i.x++)if(fits(p,i))return true;
   return false
 }
 function checked(p,more={}){
   return p.type!=='box'&&load(p)>limit?{error:'超出负重上限'}:{pack:p,...more}
 }
 // Shift-click fills partial stacks first. For moves within one pack, only
 // the difference between the two zones counts against the weight limit.
 function quickInsert(pack,k,n,sourceId){
   if(!Object.hasOwn(spec,k)||!Number.isInteger(n)||n<1||n>spec[k].max)return {error:'物品无效'};
   const p=copy(pack),box=p.type==='box',source=p.items.find(i=>i.id===sourceId);
   if(sourceId!=null&&(!source||source.k!==k||source.n<n||box))return {error:'物品已变化'};
   const zones=source?[!source.pocket]:box?[false]:[false,true];
   const origin=source?unitLoad(p,k,source.pocket):0;
   let free=box?Infinity:Math.round((limit-load(p))*100),left=n,heavy=false,target;
   function fill(i){
     const cost=unitLoad(p,k,i.pocket)-origin;
     const room=Math.min(left,spec[k].max-i.n);
     const amount=cost>0?Math.min(room,Math.floor(free/cost)):room;
     if(amount<room)heavy=true;
     if(amount>0)target=i;
     i.n+=amount;left-=amount;free-=amount*cost
   }
   for(const i of p.items)if(i.k===k&&zones.includes(!!i.pocket))fill(i);
   for(const small of zones){
     if(!left)break;
     const i={k,n:0,rot:false};
     if(!slot(p,i,small)){
       if(spec[k].w===spec[k].h)continue;
       i.rot=true;
       if(!slot(p,i,small))continue
     }
     fill(i);
     if(!i.n)continue;
     if(source&&!left&&source.n===n){
       // A complete move keeps the selected weapon or throwing stack's ID.
       Object.assign(source,i);
       return checked(p,{n,id:source.id})
     }
     i.id=p.next++;p.items.push(initWeapon(i))
   }
   if(left===n)return {error:heavy?'超出负重上限':'连续空格不足'};
   if(source)take(p,k,n-left,source.id);
   // If the entire source merged, the last unit now lives in the target.
   return checked(p,spec[k].max===1||source?.n===0?{n,id:target.id}:{n:n-left})
 }
 function insert(pack,goods){
   const p=copy(pack);
   for(let [k,n] of Object.entries(goods)){
     if(!Object.hasOwn(spec,k)||!Number.isSafeInteger(n)||n<0)return {error:'物品无效'};
     const {max}=spec[k];
     for(const i of p.items)if(i.k===k&&i.n<max){
       const take=Math.min(n,max-i.n);i.n+=take;n-=take;
       if(!n)break
     }
     while(n>0){
       const i={id:p.next++,k,n:Math.min(n,max),rot:false};
       if(!slot(p,i)&&(p.type==='box'||!slot(p,i,true)))return {error:'连续空格不足'};
       p.items.push(initWeapon(i));n-=i.n
     }
   }
   return checked(p)
 }
 function place(pack,k,n,x,y,rot,small=false){
   if(!Object.hasOwn(spec,k)||!Number.isInteger(n)||n<1||n>spec[k].max||typeof rot!=='boolean'||
      typeof small!=='boolean'||small&&pack.type==='box')return {error:'物品无效'};
   const p=copy(pack),i={id:p.next++,k,n,x,y,rot,pocket:small};
   if(!fits(p,i))return {error:'这里放不下'};
   p.items.push(initWeapon(i));
   return checked(p,{id:i.id,n})
 }
 function at(pack,x,y,small=false,except){
   return pack.items.find(i=>{
     const {w,h}=shape(i);
     return i.id!==except&&!!i.pocket===small&&x>=i.x&&x<i.x+w&&y>=i.y&&y<i.y+h
   })
 }
 function receive(pack,{k,n,x,y,rot,pocket:small=false}){
   if(!Object.hasOwn(spec,k)||!Number.isInteger(n)||n<1||n>spec[k].max||
      !Number.isInteger(x)||!Number.isInteger(y)||typeof rot!=='boolean')return {error:'物品无效'};
   const hit=at(pack,x,y,small);
   if(!hit)return place(pack,k,n,x,y,rot,small);
   if(hit.k!==k||spec[k].max===1)return {error:'格子已占用'};
   const amount=Math.min(n,spec[k].max-hit.n);
   if(!amount)return {error:'该组已满'};
   const p=copy(pack);
   p.items.find(i=>i.id===hit.id).n+=amount;
   return checked(p,{id:hit.id,n:amount,stack:hit})
 }
 function take(p,k,n=1,id){
   for(let j=p.items.length-1;j>=0&&n>0;j--){
     const i=p.items[j];
     if(i.k!==k||id!=null&&i.id!==id)continue;
     const d=Math.min(n,i.n);
     i.n-=d;n-=d;
     if(!i.n)p.items.splice(j,1)
   }
   return n===0
 }
 function exchange(p,cost,goods){
   const next=copy(p);
   for(const [k,n] of Object.entries(cost))if(!take(next,k,n))return {error:'材料不足'};
   return insert(next,goods)
 }
 function move(pack,{id,x,y,rot,n,pocket:small=false}){
   const p=copy(pack),i=p.items.find(a=>a.id===id);
   if(!i||!Number.isInteger(n)||n<1||n>i.n||typeof rot!=='boolean'||typeof small!=='boolean'||
      !Number.isInteger(x)||!Number.isInteger(y)||small&&p.type==='box')return {error:'物品已变动'};
   const dest=at(p,x,y,small,id);
   if(dest&&dest.k===i.k&&spec[i.k].max>1){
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
   const result=op.quick?quickInsert(to,i.k,op.n):receive(to,op);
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
   if(load(p)>limit)return {error:'换包后会超重'};
   if(p.items.every(i=>fits(p,i,i)))return {pack:p};
   const order=p.items.filter(i=>!i.pocket).sort((a,b)=>spec[b.k].w*spec[b.k].h-spec[a.k].w*spec[a.k].h);
   p.items=p.items.filter(i=>i.pocket);
   for(const i of order){
     if(!slot(p,i))return {error:'新背包装不下'};
     p.items.push(i)
   }
   return {pack:p}
 }
 function unequipBag(pack){
   const p=copy(pack),stored={};
   p.type='none';p.items=p.items.filter(i=>i.pocket);
   for(const i of pack.items)if(!i.pocket)stored[i.k]=(stored[i.k]||0)+i.n;
   return checked(p,{stored})
 }
 function wear(pack,slot,id,position){
   if(!Object.hasOwn(gearSlots,slot))return {error:'无效装备槽'};
   const p=copy(pack),k=gearSlots[slot];
   if(id!=null){
     if(p.gear[slot]||!take(p,k,1,id))return {error:'装备不匹配'};
     p.gear[slot]=k;
     return checked(p)
   }
   if(!p.gear[slot])return {error:'未装备'};
   delete p.gear[slot];
   return position?place(p,k,1,position.x,position.y,position.rot,position.pocket):insert(p,{[k]:1})
 }
 function prepare(s){
   const belt=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every(k=>a.includes(k))?a:[...b];
   s.belt=belt(s.belt?.filter?.(k=>home.includes(k)),home);
   raidSlots(s);
   if(!s.storage)s.storage={};
   const first=!s.pack;
   if(first&&!s.bag.sword&&!s.storage.sword)s.bag.sword=1;
   if(!valid(s.pack,s.bag)){
     // v1 counted items without a size limit. Reserve the equipped weapon
     // first and keep every excess unit in the island store.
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
     for(const k of new Set(['sword',s.weapon,'med','ammo','pass','brassKey',...Object.keys(s.bag)])){
       if(!s.bag[k]||!Object.hasOwn(spec,k))continue;
       let n=s.bag[k]-(reserved[k]||0);
       while(n){
         const count=Math.min(n,spec[k].max);
         const result=insert(s.pack,{[k]:count});
         if(!result.pack)break;
         s.pack=result.pack;n-=count
       }
       if(n){s.storage[k]=(s.storage[k]||0)+n;s.bag[k]-=n}
     }
   }
   s.pack.gear??={};
   for(const i of s.pack.items)initWeapon(i);
   const held=equipped(s.pack,s.weapon,s.weaponId);
   if(held)s.weaponId=held.id;
   else{s.weapon='unarmed';delete s.weaponId}
   return s
 }
 return {packs,pocket,box,spec,qualities,quality,durability,equipped,gearSlots,limit,home,keys,empty,copy,shape,grams,load,defense,cells,kg,totals,valid,insert,quickInsert,place,receive,exchange,take,move,transfer,change,unequipBag,wear,prepare};
})();
