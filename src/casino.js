// A quote is also the complete outcome table. The game commits the roll
// before the client plays its reels or wheel. No balance or pack edits here.
window.Casino=(()=>{
 'use strict';
 const I=Inventory,W=World;
 const wheel=Object.freeze([0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]);
 const color=n=>n===0?'green':wheel.indexOf(n)%2?'red':'black';
 const range=(n,start=0)=>Array.from({length:n},(_,j)=>j+start);
 const colors=['red','black'],dozens=range(3).map(j=>'dozen:'+j),sixes=range(6).map(j=>'six:'+j);
 const singles=range(36,1).map(j=>'number:'+j);
 const groups=new Map([['zero',[0]]]);
 for(const k of colors)groups.set(k,range(36,1).filter(n=>color(n)===k));
 for(const [keys,count] of [[dozens,12],[sixes,6],[singles,1]]){
   keys.forEach((key,j)=>groups.set(key,range(count,j*count+1)))
 }
 for(const cells of groups.values())Object.freeze(cells);
 const numbers=pick=>groups.get(pick)??[];
 function picks(type,item){
   if(type==='coins')return [...colors,...dozens,'zero',...singles];
   if(type==='art')return [...colors,...dozens,...sixes,'zero'];
   if(type!=='weapon'||!item)return [];
   const q=I.rank(item.k,item);
   return [...(q<2?colors:dozens),...(q?sixes:[]),'zero']
 }
 function eligible(i,s){
   if(!i||i.n!==1||i.mount||i.contents!==undefined||i.id!=null&&(i.id===s?.weaponId||i.id===s?.offhandId))return null;
   if(Object.hasOwn(W.tradeArt,i.k))return 'art';
   if(I.spec[i.k]?.group==='weapon'&&I.spec[i.k].maxDurability&&I.graded(i.k)&&
      I.validQuality(i.k,i.quality)&&I.rank(i.k,i)<I.gold&&I.validCondition(i)&&
      I.durability(i)*5>=I.maxLife(i)*3)return 'weapon';
   return null
 }
 const reels=['miss','pair','shell','anchor','beacon'];
 const grade=q=>I.qualities[q].name;
 function change(item,row){
   const next={...item,quality:row.quality},max=I.maxLife(next);
   next.durability=row.repair?max:Math.floor(I.durability(item)*max/I.maxLife(item));
   return next
 }
 function weaponRows(p,item,hits){
   const q=I.rank(item.k,item),loss={code:'loss',label:'武器碎掉'};
   function up(quality,repair=false){
     return {code:'upgrade',quality,repair,label:'升至'+grade(quality)+(repair?'并修满耐久':'')}
   }
   if(!hits){
     const one=[35,25,15,15][q],two=Math.min(q+2,I.gold);
     p.rows=[{...loss,weight:75-one},{code:'refund',label:'原样退回',weight:20},
       {...up(q+1),weight:one},{...up(two),weight:4},{...up(two,true),weight:1}]
   }else{
     const win=hits===1?up(I.gold,true):up(q+1);
     p.rows=[{...win,weight:hits}];
     if(hits===6)p.rows.push({code:'downgrade',quality:q-1,label:'降至'+grade(q-1),weight:30});
     p.rows.push({...loss,weight:hits===6?1:37-hits})
   }
   // Even when a lower grade costs less to buy, the trader pays the same.
   // Both valuations must pass independently, including any free repairs.
   const value=i=>W.gearBase(i.k,I.rank(i.k,i))*I.durability(i)/I.maxLife(i);
   let survives=0,expected=0;
   for(const row of p.rows)if(row.code!=='loss'){
     survives+=row.weight;
     expected+=row.weight*value(row.code==='refund'?item:change(item,row))
   }
   p.rtp=Math.max(survives,expected/value(item))/p.total
 }
 function coinRows(p,amount,hits){
   const loss={code:'loss',label:'输掉 '+amount+' 金币'};
   function pay(coins,weight){
     return {code:coins===amount?'refund':'coins',label:'返还 '+coins+' 金币',coins,weight}
   }
   p.rows=hits?[pay(amount*324/(10*hits),hits),{...loss,weight:37-hits}]:
     [{...loss,weight:68},pay(amount,20),pay(amount*2,9),pay(amount*5,2),pay(amount*40,1)];
   p.rtp=p.rows.reduce((sum,r)=>sum+r.weight*(r.coins??0),0)/(p.total*amount)
 }
 function prizeLabel({code,quality},k){
   if(code==='plan')return k?W.db[k+'Plan']:'随机饰品图纸';
   return (k?grade(quality)+' · '+W.db[k]:'随机'+grade(quality)+'饰品')+(code==='set'?'和配套图纸':'')
 }
 const priced=k=>Number.isFinite(W.sell[k])&&W.sell[k]>0;
 function artRows(p,s,item,hits,target,bid){
   const q=I.rank(item.k,item),loss={code:'loss',label:'失去藏品'};
   if(!hits){
     p.rows=[{...loss,weight:40},{code:'refund',label:'退回原藏品',weight:20},
       {code:'accessory',quality:q,weight:30},{code:'plan',weight:9},{code:'set',quality:I.gold,weight:1}]
   }else{
     p.needsTarget=hits===12||hits===6||hits===1&&q>2;
     const code=hits===6?'plan':hits===1&&q===I.gold?'set':'accessory';
     p.rows=[{code,weight:hits,quality:hits===6?undefined:hits===1?I.gold:q},{...loss,weight:37-hits}]
   }
   const candidates=Object.keys(W.accessories).filter(k=>W.postEligible(k,s)&&W.postEligible(k+'Plan',s)&&
     (q>2||!Object.keys(W.accessories[k].make).some(W.isAccessory)));
   if(candidates.some(k=>!priced(k)||!priced(k+'Plan')))return '奖品报价不完整';
   const stake=W.cents(Math.min(W.sell[item.k],bid)),limit=stake*p.total;
   // Use the high bid even for a prize the player might hold until a later
   // day. Sum the most expensive eligible result of each reel pattern.
   const top=k=>Math.round(W.sell[k]*120);
   const costs=(k,plan)=>({accessory:top(k),plan,set:top(k)+plan,loss:0,refund:stake});
   const weighted=values=>p.rows.reduce((sum,r)=>sum+r.weight*values[r.code],0);
   const maxPlan=Math.max(0,...candidates.map(k=>top(k+'Plan')));
   p.pool=[];
   for(const k of candidates){
     const expected=weighted(costs(k,hits?top(k+'Plan'):maxPlan));
     const disabled=expected*10>limit*9;
     if(p.needsTarget)p.targets.push({k,disabled});
     if(!disabled&&(!p.needsTarget||!target||target===k))p.pool.push(k)
   }
   for(const r of p.rows)if(!r.label)r.label=prizeLabel(r,p.needsTarget&&p.pool.includes(target)?target:null);
   if(!p.pool.length)return p.needsTarget&&target?'该奖品不可选，请重新选择':'没有符合本局条件的奖品';
   const maxPiece=Math.max(...p.pool.map(top)),plan=Math.max(...p.pool.map(k=>top(k+'Plan')));
   p.rtp=weighted({loss:0,refund:stake,accessory:maxPiece,plan,set:maxPiece+plan})/limit;
   if(p.needsTarget&&!target)return '请选择奖品'
 }
 function preview(s,kind,bet,item){
   const slot=kind==='slotMachine',p={rows:[],total:slot?100:37,targets:[],needsTarget:false};
   const fail=error=>({...p,error});
   const {type,amount,pick,id,target}=bet??{};
   if(!W.isCasino(kind))return fail('无效的游乐设施');
   if(type==='coins'){
     if(![10,50,100].includes(amount))return fail('请选择下注金额')
   }else if(!type||eligible(item,s)!==type||item.id!==id)return fail('请选择可下注的物品');
   if(!slot&&!picks(type,item).includes(pick))return fail('请选择轮盘押法');
   const hits=slot?0:numbers(pick).length;
   let bid;
   if(type==='coins')coinRows(p,amount,hits);
   else{
     if(!priced(item.k)||!s?.trade)return fail('没有收购价');
     // quote() advances stale ledgers. A preview cannot advance the island.
     const market=s.day===s.trade.day?s:{...s,trade:{...s.trade,sales:[...s.trade.sales]}};
     bid=W.quote(market,item.k)?.unit;
     if(!Number.isFinite(bid)||bid<=0)return fail('没有收购价');
     if(type==='weapon')weaponRows(p,item,hits);
     else{
       const error=artRows(p,s,item,hits,target,bid);
       if(error)return fail(error)
     }
   }
   if(slot)p.rows.forEach((r,j)=>r.symbol=reels[j]);
   const cap=type==='coins'?(slot ? .88 : 32.4/37):type==='art' ? .9 : slot ? .9645 : .973;
   if(!(p.rtp>0&&p.rtp<=cap+1e-12)||p.rows.reduce((n,r)=>n+r.weight,0)!==p.total)return fail('本局无法结算，请重新选择');
   p.signature=JSON.stringify([kind,type,amount,pick,target,item,bid,item?s.day:null,p.rows,p.pool,p.targets]);
   return p
 }
 function spin(symbol,random){
   if(symbol!=='pair'&&symbol!=='miss')return [symbol,symbol,symbol];
   const icons=reels.slice(2);
   for(let i=2;i>0;i--){
     const j=Math.floor(random()*(i+1));
     [icons[i],icons[j]]=[icons[j],icons[i]]
   }
   if(symbol==='pair'){
     const j=Math.floor(random()*3);
     icons[j]=icons[(j+1)%3]
   }
   return icons
 }
 function roll(s,kind,bet,item,random=Math.random){
   const p=preview(s,kind,bet,item);
   if(p.error)return {error:p.error};
   let rowIndex,number;
   if(kind==='slotMachine'){
     let ticket=random()*100;
     rowIndex=p.rows.findIndex(r=>(ticket-=r.weight)<0)
   }else{
     number=Math.floor(random()*37);
     rowIndex=numbers(bet.pick).includes(number)?0:number===0?p.rows.length-1:1
   }
   const row=p.rows[rowIndex],{code,label,coins=0}=row,rewards=[];
   const result={code,label,coins,rewards,rowIndex};
   if(number==null)result.reels=spin(row.symbol,random);
   else result.number=number;
   if(code==='refund'&&bet.type!=='coins')rewards.push({...item});
   else if(code==='upgrade'||code==='downgrade')rewards.push(change(item,row));
   else if(['accessory','plan','set'].includes(code)){
     const k=p.needsTarget?bet.target:W.rollLootItem(W.marketRules.accessory,
       {ids:p.pool,stage:W.marketStage(s),progress:s,random});
     if(!k)return {error:'没有符合本局条件的奖品'};
     if(code!=='plan')rewards.push(I.rollAccessory(k,row.quality,random));
     if(code!=='accessory')rewards.push({k:k+'Plan',n:1});
     result.label=prizeLabel(row,k)
   }
   return result
 }
 return {preview,roll,eligible,picks,wheel,color,numbers}
})();
