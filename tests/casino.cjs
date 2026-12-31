'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./game-fixture.cjs').install();
const C=Casino,I=Inventory,W=World,slot='slotMachine',wheel='roulette';
const island=(day=1)=>({day,trade:W.newTrade(day),blueprints:[],cleared:[]});
const open=s=>Object.assign(s,{blueprints:['weatherLog','portLog'],cleared:['windfarm']});
const piece=(k,fields)=>({k,id:7,n:1,...fields});
const wager=(item,pick,target)=>({type:C.eligible(item),id:item.id,pick,target});
function draw(s,bet,item,ticket,rest=.55){
  const kind=bet.pick?wheel:slot;
  let first=true;
  const result=C.roll(s,kind,bet,item,()=>{
    if(!first)return rest;
    first=false;
    return (ticket+.5)/(kind===slot?100:37)
  });
  assert(!result.error,result.error);
  return result
}
const near=(a,b)=>assert(Math.abs(a-b)<1e-10,a+' != '+b);

test('European wheel has a single zero and the exact red, dozen and line bets',()=>{
  assert.deepEqual(C.wheel,[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]);
  assert.deepEqual(C.numbers('red'),[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
  assert.equal(C.color(0),'green');assert.equal(C.color(15),'black');
  assert.deepEqual(C.numbers('zero'),[0]);
  for(const [group,n] of [['dozen',12],['six',6]]){
    const all=C.picks('art').filter(p=>p.startsWith(group+':')).flatMap(p=>{
      assert.equal(C.numbers(p).length,n);return C.numbers(p)
    });
    assert.deepEqual(all,Array.from({length:36},(_,i)=>i+1))
  }
});

test('every coin stake and every wheel bet pays exactly the advertised total including stake',()=>{
  const s=island();
  for(const amount of [10,50,100]){
    const bet={type:'coins',amount};
    let total=0;
    for(let i=0;i<100;i++){
      const result=draw(s,bet,null,i,i/100);
      const multiplier=i<68?0:i<88?1:i<97?2:i<99?5:40;
      assert.equal(result.coins,multiplier*amount);
      assert.equal(new Set(result.reels).size,i<68?3:i<88?2:1);
      if(i>=88)assert.equal(result.reels[0],i<97?'shell':i<99?'anchor':'beacon');
      total+=result.coins
    }
    assert.equal(total,88*amount);
    assert.equal(C.picks('coins').length,42);
    for(const pick of C.picks('coins')){
      const covered=C.numbers(pick);
      total=0;
      for(let i=0;i<37;i++){
        const result=draw(s,{...bet,pick},null,i);
        assert.equal(result.number,i);
        assert.equal(result.coins,covered.includes(i)?amount*324/(covered.length*10):0);
        assert(Number.isInteger(result.coins));
        total+=result.coins
      }
      assert.equal(total,amount*324/10)
    }
  }
  for(const bet of [{type:'coins',amount:11,pick:'red'},...['six:0','number:0','number:37','dozen:3',''].map(pick=>({type:'coins',amount:10,pick}))]){
    assert(C.roll(s,wheel,bet,null,assert.fail).error)
  }
});

test('only ordinary collectibles and unmounted, unwielded durable weapons at or above 60% qualify',()=>{
  for(const k of W.collectibles)assert.equal(C.eligible(piece(k)),W.tradeArt[k]?'art':null);
  const gun=piece('gun',{quality:2,durability:126});
  assert.equal(C.eligible(gun),'weapon');
  for(const alt of [{durability:125},{durability:211},{quality:4},{quality:5},{mount:'main'},{mount:'sling'},
    {n:2},{k:'knife'},{k:'poisonKnife'},{k:'poisonPotion'},{k:'armor'},{k:'med'}])assert(!C.eligible({...gun,...alt}));
  for(const held of ['weaponId','offhandId'])assert(!C.eligible(gun,{[held]:7}));
  for(const bet of [{type:'art',id:7},{type:'weapon',id:5}])assert(C.roll(island(),slot,bet,gun,assert.fail).error);
  assert(C.roll(island(),wheel,wager(gun,'black'),gun,assert.fail).error);
  const white=piece('sword',{quality:0});
  assert(C.roll(island(),wheel,wager(white,'six:0'),white,assert.fail).error)
});

test('regrading keeps the exact weapon, coating and spell and rounds wear down unless the jackpot repairs it',()=>{
  const s=island(),gun=Object.freeze(piece('gun',{quality:2,durability:168,x:2,y:1}));
  const pull=(i,item=gun)=>draw(s,wager(item),item,i);
  const spin=(pick,n)=>draw(s,wager(gun,pick),gun,n);
  assert.deepEqual(pull(59).rewards,[]);
  assert.deepEqual(pull(60).rewards,[gun]);
  assert.deepEqual(pull(80).rewards,[{...gun,quality:3,durability:240}]);
  assert.deepEqual(pull(95).rewards,[{...gun,quality:4,durability:384}]);
  assert.deepEqual(pull(99).rewards,[{...gun,quality:4,durability:480}]);
  assert.deepEqual(spin('zero',0).rewards,pull(99).rewards);
  assert.deepEqual(spin('dozen:1',24).rewards,pull(80).rewards);
  assert.deepEqual(spin('six:2',18).rewards,pull(80).rewards);
  assert.deepEqual(spin('six:2',19).rewards,[{...gun,quality:1,durability:124}]);
  assert.deepEqual(spin('six:2',0).rewards,[]);
  const staff=piece('staff',{quality:1,spell:'gust',durability:123});
  const sword=piece('sword',{quality:0,coating:3,durability:49});
  assert.deepEqual(pull(99,staff).rewards,[{...staff,quality:3,durability:375}]);
  assert.deepEqual(pull(80,sword).rewards,[{...sword,quality:1,durability:63}])
});

test('both resale and wear-adjusted retail stay below the caps for every valid durability and weapon grade',()=>{
  const s=island(),worst={[slot]:0,[wheel]:0};
  const designs=W.weaponDesigns.filter(k=>I.spec[k].maxDurability);
  assert.equal(designs.length,32);
  for(const k of designs)for(let quality=0;quality<4;quality++){
    const item=piece(k,{quality}),max=I.maxLife(item);
    const picks=C.picks('weapon',item);
    assert.equal(picks.length,[3,9,10,10][quality]);
    // Different colors or numbered groups of the same size pay identically.
    const samples=[undefined,...new Map(picks.map(p=>[C.numbers(p).length,p])).values()];
    for(let d=Math.ceil(max*.6);d<=max;d++){
      item.durability=d;
      for(const pick of samples){
        const kind=pick?wheel:slot,p=C.preview(s,kind,wager(item,pick),item);
        assert(!p.error,p.error);
        const hits=C.numbers(pick).length;
        const weights=pick?(hits===6?[6,30,1]:[hits,37-hits]):
          [[40,20,35,4,1],[50,20,25,4,1],[60,20,15,4,1],[60,20,15,4,1]][quality];
        assert.deepEqual(p.rows.map(r=>r.weight),weights);
        let total=0,retained=0;
        for(const r of p.rows)if(r.code!=='loss'){
          const q=r.quality??quality,life=I.maxLife({k,quality:q});
          total+=r.weight*W.gearBase(k,q)*(r.repair?1:Math.floor(d*life/max)/life);
          retained+=r.weight
        }
        const rtp=Math.max(retained,total/(W.gearBase(k,quality)*d/max))/p.total;
        near(p.rtp,rtp);worst[kind]=Math.max(worst[kind],rtp)
      }
    }
  }
  near(worst[slot],.9644444444444444);near(worst[wheel],36/37)
});

test('collectibles respect permanent progress, boss exclusions, basic recipes and matching plans',()=>{
  const s=island(),blue=piece('porcelainCat'),purple=piece('whale'),gold=piece('starGlobe');
  const list=item=>C.preview(s,wheel,wager(item,'six:2'),item).targets.map(t=>t.k);
  assert(!list(gold).includes('patrolSling'));
  s.blueprints.push('weatherLog','portLog');
  assert(list(gold).includes('patrolSling'));assert(!list(gold).includes('lethalBelt'));
  s.cleared.push('whitebay');assert(list(gold).includes('lethalBelt'));
  assert(!list(blue).includes('dialRunShoes'));assert(list(purple).includes('dialRunShoes'));
  for(const k of ['goldElixir','frostPupil','brokenCuffs','brassKey','nursePinPlan']){
    assert(!list(gold).includes(k));assert(C.roll(s,wheel,wager(gold,'zero',k),gold,assert.fail).error)
  }
  const spin=(item,pick,n,target)=>draw(s,wager(item,pick,target),item,n).rewards;
  const [shoes]=spin(purple,'dozen:1',20,'runShoes');
  assert.equal(shoes.k,'runShoes');assert.equal(shoes.quality,3);assert(I.validAccessory(shoes));
  assert.deepEqual(spin(purple,'six:2',13,'runShoes'),[{k:'runShoesPlan',n:1}]);
  assert.deepEqual(spin(purple,'dozen:1',0,'runShoes'),[]);
  assert.equal(spin(blue,'zero',0)[0].quality,4);
  assert.equal(spin(blue,'red',32)[0].quality,2);
  assert.equal(spin(purple,'zero',0,'runShoes')[0].k,'runShoes');
  const [item,plan]=spin(gold,'zero',0,'lethalBelt');
  assert(I.validAccessory(item));assert.equal(item.quality,4);assert.equal(item.k,'lethalBelt');
  assert.equal(plan.k,'lethalBeltPlan');assert.equal(I.rank(plan.k),3);
  const pull=i=>draw(s,wager(purple),purple,i).rewards;
  assert.deepEqual(pull(39),[]);assert.deepEqual(pull(40),[purple]);
  assert.equal(pull(60)[0].quality,3);assert(W.accessoryPlans.includes(pull(90)[0].k));
  const set=pull(99);
  assert(I.validAccessory(set[0]));assert.equal(set[0].quality,4);assert.equal(set[1].k,set[0].k+'Plan')
});

test('the daily price cap rejects a profitable target before a draw and stale previews do not change the ledger',()=>{
  const s=open(island(730)),item=piece('pocketScope'),bet=wager(item,'dozen:1','goldReel');
  const first=C.preview(s,wheel,bet,item);assert(!first.error);
  s.trade.sales[1].pocketScope=6;
  assert.equal(W.quote(s,item.k).unit,58.24);assert.equal(W.quote(s,'goldReel').unit,230.4);
  const p=C.preview(s,wheel,bet,item);
  assert(p.error);assert(p.targets.find(t=>t.k==='goldReel').disabled);
  assert(C.roll(s,wheel,bet,item,assert.fail).error);
  s.day++;
  const before=structuredClone(s);
  const next=C.preview(s,wheel,wager(item,'dozen:1','runShoes'),item);
  assert(next.signature);assert.notEqual(next.signature,first.signature);assert.deepEqual(s,before)
});

test('the most expensive possible combination stays below 90% even with depressed collateral',()=>{
  const s=open(island(2252));
  for(const k of Object.keys(W.tradeArt))s.trade.sales[1][k]=570;
  assert.equal(W.quote(s,'glassFloat').unit,19.2);
  for(const k of Object.keys(W.tradeArt)){
    const item=piece(k),base=Math.min(W.sell[k],W.quote(s,k).unit);
    for(const pick of [undefined,'red','dozen:0','six:0','zero']){
      const kind=pick?wheel:slot,p=C.preview(s,kind,wager(item,pick),item);
      const choices=p.needsTarget?p.targets.filter(t=>!t.disabled).map(t=>t.k):[null];
      assert(choices.length);
      for(const target of choices){
        const quote=target?C.preview(s,kind,wager(item,pick,target),item):p;
        assert(!quote.error,quote.error);
        const accessory=Math.max(...quote.pool.map(id=>W.sell[id]*1.2));
        const plan=Math.max(...quote.pool.map(id=>W.sell[id+'Plan']*1.2));
        const values={loss:0,refund:base,accessory,plan,set:accessory+plan};
        const worst=quote.rows.reduce((sum,row)=>sum+row.weight*values[row.code],0)/quote.total/base;
        near(quote.rtp,worst);assert(worst<=.9+1e-12)
      }
    }
  }
});

test('missing prices or empty pools block play without consuming randomness',t=>{
  const s=island(),item=piece('vase'),bet=wager(item);
  const old=W.sell.hunterRing;
  try{
    delete W.sell.hunterRing;
    assert(C.roll(s,slot,bet,item,assert.fail).error)
  }finally{W.sell.hunterRing=old}
  t.mock.method(W,'postEligible',()=>false);
  assert(C.roll(s,slot,bet,item,assert.fail).error)
});
