'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});

function port(...kinds){
  const g=island(),s=g.own;
  s.coins=50000;s.marketSeed=532;
  const shops=kinds.map((kind,i)=>({kind,x:-2+3*i,z:1,y:0,built:true}));
  s.objects.push(...shops);
  for(let i=0;i<2;i++)s.friends.push({id:s.queue.shift(),job:'trade'});
  World.markets(s);
  assert(g.award({weatherLog:1,portLog:1,goldChart:1}));
  return {g,s,shops}
}
const shelves=s=>World.markets(s).map(shop=>World.marketOffers(s,shop));
const tagged=(lot,tag)=>Inventory.spec[lot.k].tags.includes(tag);
function midnight(g){
  const day=g.own.day;
  g.own.minute=1439.99;g.tick(.02,{});
  assert.equal(g.own.day,day+1)
}

test('submitting both lighthouse records adds route goods without replacing daily offers or purchases',()=>{
  const {g,s,shops:[regular,arms]}=port('market','armsMarket','supplyMarket','foodMarket');
  assert.equal(World.marketStage(s),1);
  const initial=shelves(s);
  assert(initial.flat().every(o=>!o.route&&Inventory.spec[o.k].stage===1));
  g.action('chartRoute','portLog');
  assert.equal(World.marketStage(s),1);
  assert.deepEqual(shelves(s),initial);
  const weapon=initial[1].find(o=>World.weapons.includes(o.k));
  g.action('buy',weapon.k,null,arms);
  const today=shelves(s);
  assert.equal(today[1].find(o=>o.k===weapon.k).left,weapon.limit-1);
  const partial=Game.create();
  g.action('chartRoute','weatherLog');
  assert.equal(World.marketStage(s),2);
  const opened=shelves(s);
  for(const [i,lots] of opened.entries()){
    assert.deepEqual(lots.filter(o=>!o.route),today[i]);
    assert.equal(new Set(lots.map(o=>o.k)).size,lots.length);
    assert(lots.every(o=>!o.route||World.storyRoutes.includes(o.route)||o.route==='story'&&tagged(o,'饰品')))
  }
  const [goods,gear,supplies,food]=opened.map(lots=>lots.filter(o=>o.route));
  for(const id of ['timberland','windfarm']){
    assert(goods.some(o=>o.route===id&&(tagged(o,'材料')||tagged(o,'种子'))))
  }
  assert(gear.some(o=>tagged(o,'武器')&&Number.isInteger(o.quality)));
  assert(supplies.some(o=>tagged(o,'弹药')));
  assert(food.some(o=>o.route==='windfarm'&&tagged(o,'食材')&&!tagged(o,'渔获')));
  assert(food.some(o=>o.route==='whitebay'&&tagged(o,'渔获')));
  assert.deepEqual(shelves(Game.create().own),opened);
  const lot=goods[0],owned=s.bag[lot.k]||0;
  partial.action('buy',lot.k,null,World.markets(partial.own)[0]);
  assert.equal(partial.own.coins,s.coins);
  assert.equal(partial.own.bag[lot.k]||0,owned);
  g.action('buy',lot.k,null,regular);
  assert.equal(s.bag[lot.k],owned+lot.n);
  assert.equal(shelves(Game.create().own)[0].find(o=>o.k===lot.k).left,lot.limit-1)
});

test('the extra arms slot sells its displayed accessory including rolled attributes once per day per stall',()=>{
  const {g,s,shops:[a,b]}=port('armsMarket','armsMarket','market','foodMarket','supplyMarket');
  s.marketSeed=26;
  const lots=s=>shelves(s).map(items=>items.filter(l=>World.isAccessory(l.k)));
  assert(!lots(s).flat().length);
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  assert.deepEqual(lots(s).map(items=>items.length),[1,1,0,0,0]);
  const [[lot],[other]]=lots(s);
  assert.equal(lot.quality,4);
  assert(Inventory.validAccessory(lot.accessory));
  assert.equal(lot.accessory.quality,lot.quality);
  assert.equal(lot.limit,1);assert.equal(lot.left,1);
  const before=World.cents(s.coins);
  g.action('buy',lot.k,null,a);g.action('buy',lot.k,null,a);
  const saved=Game.create(),item=saved.pack().items.find(i=>i.k===lot.k);
  assert.equal(World.cents(saved.own.coins),before-World.cents(lot.price));
  assert.equal(item.quality,lot.quality);assert.deepEqual(item.affixes,lot.accessory.affixes);
  assert(!World.knows(saved.own,lot.k));
  assert.deepEqual(lots(saved.own).slice(0,2),[[{...lot,left:0}],[other]]);
  g.action('chartRoute','goldChart');
  assert.deepEqual(lots(s).slice(0,2),[[{...lot,left:0}],[other]]);
  midnight(g);
  assert(lots(s).flat().every(o=>o.left===1))
});

test('new accessories use the main charts and all three plan merchants respect the knife upgrade milestones',()=>{
  const {s,shops}=port('market','armsMarket','supplyMarket');
  const designs=Object.keys(World.accessories).filter(k=>Inventory.spec[k].stage===2&&!World.accessories[k].boss);
  const retail=designs.filter(k=>!['knifeMaster','lethalBelt'].includes(k));
  const records=()=>shops.map(o=>World.marketOffers(s,o).find(l=>World.diagrams.includes(l.k)));
  s.blueprints.push('weatherLog','portLog');
  const seedFor=(o,seed)=>seed-193*(o.stall-1);
  for(const [i,o] of shops.entries()){
    s.marketSeed=seedFor(o,1058);s.cleared=[];
    assert.equal(records()[i].k,'knifeMasterPlan');
    s.marketSeed=seedFor(o,992);
    assert.notEqual(records()[i].k,'lethalBeltPlan');
    s.cleared=['goldrealm'];assert.notEqual(records()[i].k,'lethalBeltPlan');
    s.cleared=['timberland'];
    const lot=records()[i];
    assert.equal(lot.k,'lethalBeltPlan');assert.equal(lot.price,200);assert.equal(lot.limit,10)
  }
  const available=new Set(),plans=new Set();
  for(s.marketSeed=0;s.marketSeed<=1500;s.marketSeed++){
    const lots=World.marketOffers(s,shops[1]),acc=lots.filter(o=>o.accessory);
    assert.equal(acc.length,1);
    available.add(acc[0].k);
    for(const {k} of lots)if(World.accessoryPlans.includes(k)&&Inventory.spec[k].stage===2)plans.add(k)
  }
  assert.deepEqual(available,new Set(retail));
  assert.deepEqual(plans,new Set(designs.map(k=>k+'Plan')))
});

test('a daily plan already purchased is not replaced when the first successful return expands the pool',()=>{
  const {g,s,shops:[o]}=port('armsMarket');
  s.marketSeed=992;
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  const [lot]=World.marketOffers(s,o);
  assert(World.diagrams.includes(lot.k)&&lot.k!=='lethalBeltPlan');
  g.action('buy',lot.k,null,o);
  s.cleared.push('whitebay');g.save();
  const loaded=Game.create();
  assert.deepEqual(shelves(loaded.own)[0][0],{...lot,left:lot.left-1})
});

test('route weapons and ammunition retain their displayed grades and quantities at the correct counter',()=>{
  const {g,s,shops:[arms,supply]}=port('armsMarket','supplyMarket');
  s.marketSeed=3;
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  const [weapon,ammo]=shelves(s).map(lots=>lots.find(o=>o.route));
  g.action('buy',ammo.k,null,arms);g.action('buy',weapon.k,null,supply);
  assert.equal(s.coins,50000);
  g.action('buy',weapon.k,null,arms);g.action('buy',ammo.k,null,supply);
  const loaded=Game.create(),piece=loaded.pack().items.find(i=>i.k===weapon.k);
  assert.equal(piece.quality,weapon.quality);
  assert.equal(Inventory.durability(piece),Inventory.maxLife(piece));
  assert.equal(loaded.own.bag[ammo.k],ammo.n);
  const [gear,goods]=shelves(loaded.own);
  assert.equal(gear.find(o=>o.k===weapon.k).left,weapon.limit-1);
  assert.equal(goods.find(o=>o.k===ammo.k).left,ammo.limit-1)
});

test('firearms arrive on their own routes, retain their grade and never teach the factory recipe',()=>{
  const {g,s,shops:[arms]}=port('armsMarket');
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  for(const [k,route] of [['patrolRifle','timberland'],['reefShotgun','whitebay'],['giltPistol','goldrealm']]){
    if(route==='goldrealm')g.action('chartRoute','goldChart');
    let lot;
    for(let d=0;d<90&&!lot;d++){
      lot=World.marketOffers(s,arms).find(o=>o.route===route&&o.k===k);
      if(!lot)midnight(g)
    }
    assert(lot,k);
    const before=World.cents(s.coins);
    g.action('buy',k,null,arms);
    const loaded=Game.create(),piece=loaded.pack().items.find(i=>i.k===k);
    assert.equal(World.cents(loaded.own.coins),before-World.cents(lot.price));
    assert.equal(piece.quality,lot.quality);
    assert.equal(piece.durability,Inventory.maxLife(piece));
    assert(!World.knows(loaded.own,k))
  }
});

test('second-stage cartridges use independent per-counter limits and never sell before charting',()=>{
  const {g,s,shops:[a,b]}=port('supplyMarket','supplyMarket');
  const stock={giltRound:[12,54],giltShell:[5,48]};
  for(const k of Object.keys(stock))g.action('buy',k,null,a);
  assert.equal(s.coins,50000);
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  for(const [k,[n,price]] of Object.entries(stock)){
    const before=s.coins,at=state=>shelves(state).map(lots=>lots.find(o=>o.k===k).left);
    assert.deepEqual(at(s),[3,3]);
    for(let i=0;i<4;i++)g.action('buy',k,null,a);
    assert.equal(s.coins,before-3*price);
    assert.equal(s.bag[k],3*n);
    assert.deepEqual(at(Game.create().own),[0,3]);
    g.action('buy',k,null,b);
    assert.equal(s.bag[k],4*n);
    assert.deepEqual(at(s),[0,2])
  }
  midnight(g);
  for(const lots of shelves(s))for(const k of Object.keys(stock))assert.equal(lots.find(o=>o.k===k).left,3)
});

test('gold bars require the submitted gold chart, share island stock and refill at midnight',()=>{
  const {g,s,shops:[a,b]}=port('market','market');
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  assert.equal(s.bag.goldChart,1);
  const before=shelves(s);
  assert(before.flat().every(o=>o.k!=='goldIngot'&&o.route!=='goldrealm'));
  const balance=World.cents(s.coins);
  g.action('buy','goldIngot',null,a);
  assert.equal(World.cents(s.coins),balance);assert(!s.bag.goldIngot);
  g.action('chartRoute','goldChart');
  const opened=shelves(s);
  assert.deepEqual(opened.map(lots=>lots.filter(o=>o.route!=='goldrealm')),before);
  const gold=lots=>lots.find(o=>o.k==='goldIngot'),lot=gold(opened[0]);
  assert.equal(lot.route,'goldrealm');assert(lot.price>lot.unit&&lot.limit>0);
  assert.deepEqual(gold(opened[1]),lot);
  for(const k of ['goldChart','cursedGold','goldElixir','goldElixirPlan']){
    assert(!opened.flat().some(o=>o.k===k));
    g.action('buy',k,null,a);assert(!s.bag[k])
  }
  for(let i=0;i<lot.limit;i++)g.action('buy',lot.k,null,i%2?a:b);
  g.action('buy',lot.k,null,a);
  assert.equal(World.cents(s.coins),balance-lot.limit*World.cents(lot.price));
  assert.equal(s.bag.goldIngot,lot.n*lot.limit);
  const loaded=Game.create();
  assert.equal(loaded.own.bag.goldIngot,s.bag.goldIngot);
  assert(shelves(loaded.own).every(lots=>gold(lots).left===0));
  midnight(loaded);
  assert(shelves(loaded.own).every(lots=>gold(lots).left===gold(lots).limit))
});

test('Whitebay seafood keeps the displayed size when bought and sells out per stall across reloads',()=>{
  const {g,s,shops:[a]}=port('foodMarket','foodMarket');
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  const catches=s=>shelves(s).map(lots=>lots.find(o=>o.route==='whitebay'&&Fish.isFish(o.k)));
  const [lot,other]=catches(s),{k,price}=lot;
  assert.equal(lot.limit,1);assert.equal(lot.n,1);
  assert(Fish.valid(k,lot.catch));
  assert.deepEqual(catches(Game.create().own),[lot,other]);
  const balance=World.cents(s.coins);
  g.action('buy',k,null,a);g.action('buy',k,null,a);
  assert.equal(World.cents(s.coins),balance-World.cents(price));
  const loaded=Game.create(),item=loaded.pack().items.find(i=>i.k===k);
  assert.equal(loaded.own.bag[k],1);
  assert(Fish.valid(k,item));
  assert.equal(item.mm,lot.catch.mm);assert.equal(item.g,lot.catch.g);
  const [sold,untouched]=catches(loaded.own);
  assert.equal(sold.left,0);assert.deepEqual(untouched,other);
  midnight(loaded);
  assert(catches(loaded.own).every(o=>o.left===1&&Fish.valid(o.k,o.catch)))
});

test('all shops respect tags, route locks and exclusive sources over a year of daily draws',()=>{
  const {s}=port('market','armsMarket','supplyMarket','foodMarket');
  s.cleared=['timberland','goldrealm'];
  assert.equal(World.marketStage(s),1);
  assert.equal(World.quote(s,'goldIngot').price,null);
  assert(shelves(s).flat().every(lot=>!lot.route));
  s.blueprints.push('weatherLog','portLog','goldChart');
  const seen=new Set(),banned=new Set(['goldChart','goldElixir','goldElixirPlan','cursedGold',
    'frostPupilPlan','brokenCuffsPlan',...World.scrolls,...Object.keys(World.partSources)]);
  for(s.day=1;s.day<=365;s.day++){
    const counters=shelves(s);
    for(const lots of counters){
      assert.equal(new Set(lots.map(l=>l.k)).size,lots.length);
      assert(lots.filter(l=>tagged(l,'药品')).length<=1);
      for(const lot of lots){
        const {k}=lot,d=Inventory.spec[k];
        assert(d.stage<=World.marketStage(s)&&!banned.has(k)&&!tagged(lot,'任务物品'),k);
        assert(!World.exclusiveWeapon(k)&&!World.accessories[k]?.exclusive,k);
        assert(Number.isFinite(lot.price)&&lot.price>0&&lot.n>=1,k);
        if(lot.route)seen.add(k);
        if(lot.catch)assert(Fish.valid(k,lot.catch)&&lot.price>World.saleValue(lot.unit,lot.catch))
      }
    }
    const [regular,arms,supply,food]=counters;
    assert.equal(regular.length,13);
    assert(arms.filter(l=>tagged(l,'武器')).length>=7);
    assert.equal(arms.filter(l=>tagged(l,'防具')).length,3);
    assert.equal(supply.filter(l=>tagged(l,'战斗辅助')).length,9);
    assert(food.every(l=>tagged(l,'食材')));
    assert.equal(food.filter(l=>tagged(l,'渔获')).length,1)
  }
  for(const k of ['ironOre','wire','scrap','wireSeed','cotton','magicCrystal','goldIngot','shell','stoneArrow',
    'ironArrow','wheat','soybean','turnip','greataxe','trident','heartwood','flaxCord','reefPearl','goldOre','auricSteel',
    'patrolRifle','reefShotgun','giltPistol','giltRound','giltShell',
    'timberAxe','windBow','reefSpear','giltSaber','reefHelmet','reefArmor','giltHelmet','giltArmor',...Object.keys(Fish.species)])assert(seen.has(k),k)
});

test('gilded equipment waits for the gold chart without replacing the two existing catalogues',()=>{
  const {g,s,shops:[regular,arms]}=port('market','armsMarket');
  for(const id of ['weatherLog','portLog'])g.action('chartRoute',id);
  const locked=['goldOre','goldIngot','auricSteel','giltHelmet','giltArmor','giltSaber','giltPistol'];
  const before=shelves(s),balance=s.coins;
  for(const k of locked){
    assert(!before.flat().some(l=>l.k===k));
    g.action('buy',k,null,World.shop[k]?regular:arms);
    assert.equal(s.coins,balance)
  }
  const first=structuredClone(s);
  for(let i=0;i<100;i++){
    first.day++;
    assert(shelves(first).flat().every(l=>!locked.includes(l.k)))
  }
  g.action('chartRoute','goldChart');
  const after=shelves(s);
  assert.deepEqual(after.map(lots=>lots.filter(l=>l.route!=='goldrealm')),before);
  assert.deepEqual(shelves(Game.create().own),after);
  const piece=after[1].find(l=>l.route==='goldrealm'&&Inventory.gearSlot(l.k));
  assert(['giltHelmet','giltArmor'].includes(piece.k));
  g.action('buy',piece.k,null,arms);
  const item=g.pack().items.find(i=>i.k===piece.k);
  assert.equal(item.quality,piece.quality);
  const slot=Inventory.gearSlot(item.k);
  assert(g.bagOp({action:'wear',id:item.id,slot}));
  assert.equal(Game.create().pack().gear[slot],item.k);
  assert(!World.knows(s,item.k))
});

test('empty rules stay empty and a mixed weapon catalogue draws stages before IDs',()=>{
  const {s,shops:[arms]}=port('armsMarket');
  const {spec}=Inventory,rules=World.marketRules;
  const original=rules.armsMarket;
  try{
    spec.staff.stage=3;
    rules.armsMarket=[{weight:1,all:['战斗用品','武器','远程'],exclude:['冷兵器','热兵器','法器']}];
    assert(!World.armsShelf(s,arms).some(l=>tagged(l,'武器')));
    rules.armsMarket=original;
    for(s.day=1;s.day<=30;s.day++)assert(World.armsShelf(s,arms).every(l=>spec[l.k].stage===1));
    s.blueprints.push('weatherLog','portLog');
    let higher=0;
    for(;s.day<=1030;s.day++){
      const lots=World.armsShelf(s,arms);
      assert(lots.every(l=>spec[l.k].stage<=2));
      if(spec[lots[0].k].stage===2)higher++
    }
    assert(higher>590&&higher<710,'expected 65% stage-two first picks, got '+higher+'/1000')
  }finally{
    rules.armsMarket=original;
    spec.staff.stage=1
  }
});

test('shop grade odds are independent of forge levels, fixed items and expedition tuning',()=>{
  const odds=[[55,27,12,5,1],[35,30,22,10,3],[18,27,30,19,6],[8,20,35,27,10]];
  for(const [gap,row] of odds.entries()){
    assert.notEqual(Inventory.lootChances[gap],Inventory.marketChances[gap]);
    const counts=[0,0,0,0,0];
    for(let i=0;i<100;i++)counts[Inventory.marketQuality('helmet',gap+1,()=>(i+.5)/100)]++;
    assert.deepEqual(counts,row)
  }
  assert.equal(Inventory.marketQuality('goldIngot',2,()=>assert.fail()),Inventory.rank('goldIngot'));
  const {s,shops:[arms]}=port('armsMarket');
  const old=World.armsShelf(s,arms);
  s.blueprints.push('weatherLog','portLog');
  assert.deepEqual(World.armsShelf(s,arms).filter(l=>!l.route),old);
  s.day++;
  const gear=World.armsShelf(s,arms);
  for(const [i,lot] of gear.entries()){
    if(!Inventory.graded(lot.k))continue;
    const roll=Iso.hash(s.day,arms.stall*193+s.marketSeed+i,893);
    assert.equal(lot.quality,Inventory.marketQuality(lot.k,2,()=>roll))
  }
  assert.throws(()=>Game.decode({...structuredClone(s),trade:{...s.trade,gearStage:3}}))
});
