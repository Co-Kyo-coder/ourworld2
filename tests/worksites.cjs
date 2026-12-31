'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
const wh=require('./warehouse-fixture.cjs');
require('../src/carry.js');

const minute=60000,cycle=3*minute;
const outputs={
  quarry:{main:'stone',tool:'pick',bonuses:{ironOre:65,sulfur:25,magicCrystal:10}},
  lumberyard:{main:'wood',tool:'axe',bonuses:{pineSeed:35,appleSeed:20,bushSeed:20,appleFruit:15,honey:10}}
};
function start(t){
  t.mock.timers.enable({apis:['Date'],now:1800000000000});
  return island()
}
function residents(s,n=1){
  for(let i=0;i<n;i++)s.friends.push({id:s.queue.pop(),job:'idle'})
}
function build(g,kind){
  const s=g.own,skill=World.skills[kind];
  assert(World.isWorksite(kind));
  assert.equal(skill.building,'cabin');
  assert.equal(skill.level,kind==='expeditionPost'?7:4);
  assert(World.jobs[kind]);
  wh.seed(s,skill.cost);
  s.level=skill.level-1;
  g.action('learn',kind);
  assert(World.buildLock(s,kind));
  s.level=skill.level;
  g.action('learn',kind);
  assert.equal(World.buildLock(s,kind),'');
  wh.seed(s,World.recipes[kind]);
  const before=Object.fromEntries(Object.keys(World.recipes[kind]).map(k=>[k,World.available(s,k)]));
  g.select('hammer');
  const group=Object.keys(World.buildGroups).find(id=>World.buildGroups[id].includes(kind));
  assert(group);
  g.chooseBuild(group,kind);
  assert.equal(g.build,kind);
  assert(g.work({x:-2,z:1,y:0}));
  const o=g.w.obstacle(-2,1);
  assert.equal(o.kind,kind);
  for(const [k,n] of Object.entries(World.recipes[kind]))assert.equal(World.available(s,k),before[k]-n);
  assert.deepEqual(World.worksites(s),[o]);
  assert(Number.isSafeInteger(o.site)&&o.site>0);
  Object.assign(g.p,{x:-2,z:2.5});
  return o
}
function provision(g,...kinds){
  const s=g.own;
  s.level=World.skills.quarry.level;
  for(const k of new Set(kinds))s.learned.push(k);
  const sites=kinds.map((kind,i)=>({kind,x:[-2,0,3][i],z:[1,3,3][i],y:0,built:true}));
  s.objects.push(...sites);
  assert.deepEqual(World.worksites(s),sites);
  g.changed(true);
  return sites
}
function assign(g,i,o){
  g.action('worker',i,o.kind,o.site);
  const f=g.own.friends[i];
  assert.equal(f.job,o.kind);
  assert.equal(f.site,o.site);
  assert.equal(World.siteWorker(g.own,o),f);
  assert(Number.isInteger(o.siteSeed)&&o.siteSeed>=0&&o.siteSeed<=0xffffffff)
}
function stock(o,now){
  return Object.fromEntries(Object.entries(World.siteState(o,now).goods).filter(([,n])=>n!==0))
}
const mainCount=o=>World.siteState(o).goods[outputs[o.kind].main]||0;

const trip=3*60*minute;
test('the cabin unlocks a staffed expedition post, real-time returns stop at eight and resume only after pickup',t=>{
  const g=start(t),s=g.own;
  residents(s,2);
  const post=build(g,'expeditionPost');
  assert.deepEqual(World.size.expeditionPost,[2,2]);
  assert.equal(World.expeditionInterval,trip);
  assert.equal(World.expeditionCapacity,8);
  t.mock.timers.tick(3*trip);
  assert.equal(World.siteState(post).count,0);
  assign(g,0,post);
  g.action('worker',1,post.kind,post.site);
  assert.equal(s.friends[1].job,'idle');
  post.siteSeed=2;
  g.action('sleep');
  const ahead=World.siteState(post,Date.now()+8*trip);
  t.mock.timers.tick(trip-1);
  assert.equal(World.siteState(post).remaining,1);
  t.mock.timers.tick(1);
  assert.equal(World.siteState(post).count,1);
  t.mock.timers.tick(trip/2);
  g.action('worker',0,'idle');
  t.mock.timers.tick(10*trip);
  assert.deepEqual(World.siteState(post).batches,ahead.batches.slice(0,1));
  assert.equal(World.siteState(post).remaining,trip/2);
  assign(g,1,post);
  const loaded=Game.create(),[o]=World.worksites(loaded.own);
  assert.equal(World.siteWorker(loaded.own,o).id,s.friends[1].id);
  t.mock.timers.tick(29*trip+1234);
  const full=World.siteState(o);
  assert(World.siteFull(o)&&full.full);
  assert.equal(full.count,8);
  assert.deepEqual(full,ahead);
  const next=Game.create(),[saved]=World.worksites(next.own);
  assert.deepEqual(World.siteState(saved),ahead);
  Object.assign(next.p,{x:-2,z:2.5});
  next.select('pick');
  next.work({...saved,o:saved});
  assert(next.own.objects.includes(saved));
  const cargo={};
  for(let n=0;n<8&&World.siteState(saved).count;n++){
    next.own.pack=Inventory.empty('survey');next.own.bag={};
    assert(next.interact(saved));
    World.add(cargo,next.own.bag)
  }
  assert.deepEqual(cargo,ahead.goods);
  assert.equal(World.siteState(saved).remaining,trip);
  assert.equal(next.own.returned,0);
  assert.deepEqual(next.own.cleared,[]);
  t.mock.timers.tick(trip-1);
  assert.equal(World.siteState(saved).count,0);
  t.mock.timers.tick(1);
  assert.equal(World.siteState(saved).count,1)
});

test('partial expedition claims preserve rolls and batch count after moving, pausing, saving and reloading',t=>{
  const g=start(t),s=g.own;
  residents(s);
  const o=build(g,'expeditionPost');
  assign(g,0,o);
  const pin=Inventory.rollAccessory('nursePin',3,()=>.4);
  o.postStock=[[{k:'ironOre',n:4},pin],[{k:'sword',n:1,quality:2}]];
  t.mock.timers.tick(trip/2);
  g.select('carry');
  assert.equal(Carry.take(g,{o}),'');
  g.rotatePlacement();
  assert.equal(Carry.place(g,0,3),'');
  Object.assign(g.p,{x:0,z:1.5});
  const fill=goods=>{
    s.pack=Inventory.insert(Inventory.empty('none'),goods).pack;
    s.bag=Inventory.totals(s.pack)
  };
  fill({pass:6});
  const before=structuredClone(o);
  g.interact(o);
  assert.deepEqual(o,before);
  fill({ironOre:Inventory.spec.ironOre.max-1,pass:5});
  assert(g.interact(o));
  assert.equal(s.bag.ironOre,Inventory.spec.ironOre.max);
  assert.equal(World.siteState(o).count,2);
  assert.equal(o.postStock[0][0].n,3);
  g.action('worker',0,'idle');
  const next=Game.create(),[post]=World.worksites(next.own);
  assert.deepEqual(post.postStock,o.postStock);
  assert.equal(World.siteState(post).remaining,trip/2);
  Object.assign(next.p,{x:0,z:1.5});
  next.own.pack=Inventory.empty('survey');next.own.bag={};
  assert(next.interact(post));
  assert.deepEqual(next.own.bag,{ironOre:3,nursePin:1,sword:1});
  const find=k=>next.own.pack.items.find(i=>i.k===k);
  assert.deepEqual(find('nursePin').affixes,pin.affixes);
  assert.equal(find('nursePin').quality,3);
  assert.equal(find('sword').quality,2);
  assert.equal(World.siteState(post).count,0);
  assign(next,0,post);
  next.select('pick');
  assert(next.work({...post,o:post}));
  assert.equal(next.own.friends[0].job,'idle')
});

test('lighthouse progress affects only future expeditions and never grants reserved or boss loot',t=>{
  const g=start(t),s=g.own;
  residents(s);
  const o=build(g,'expeditionPost');
  assign(g,0,o);
  o.siteSeed=123;
  t.mock.timers.tick(trip+minute);
  const first=structuredClone(World.siteState(o).batches[0]);
  assert(first.every(({k})=>Inventory.spec[k].stage===1));
  assert(g.award({portLog:1,weatherLog:1}));
  g.action('chartRoute','portLog');
  assert.equal(World.marketStage(o.postProgress),1);
  g.action('chartRoute','weatherLog');
  assert.equal(World.marketStage(o.postProgress),2);
  assert.equal(World.siteState(o).remaining,trip-minute);
  t.mock.timers.tick(7*trip);
  const [saved]=World.worksites(Game.create().own),{batches}=World.siteState(saved);
  assert.deepEqual(batches[0],first);
  assert(batches.flat().some(({k})=>Inventory.spec[k].stage===2));
  for(const k of ['goldElixir','frostPupil','brokenCuffs','goldChart','goldIngot','blueprint','weatherLog','lethalBelt','lethalBeltPlan']){
    assert(!World.postEligible(k,s),k)
  }
  assert(World.postEligible('knifeMaster',s));
  s.cleared.push('timberland');
  assert(World.postEligible('lethalBelt',s))
});

test('every rolled or fixed rare item gets exactly one independent 50% check and no replacement',t=>{
  const grade=Inventory.lootQuality;
  let check=false,cutoff=0,rare=[],ordinary=[],draw=0;
  t.mock.method(Inventory,'lootQuality',(k,stage,rng)=>{
    const q=grade(k,stage,rng);
    assert(!check);
    check=q>=2;
    (check?rare:ordinary).push(k);
    return q
  });
  const random=()=>{
    if(check){check=false;return cutoff}
    return Iso.hash(158,draw++,31)
  };
  const seen=new Set();
  for(const progress of [{},{blueprints:['weatherLog','portLog']}]){
    for(let n=0;n<160;n++){
      rare=[];ordinary=[];cutoff=n%2?.5:.499999;
      const items=World.expeditionReward(progress,random);
      assert(!check);
      for(const k of rare)seen.add(Inventory.graded(k));
      assert.equal(items.length,1+ordinary.length+(cutoff<.5?rare.length:0));
      assert(items.filter(i=>Inventory.spec[i.k].tags.includes('药品')).length<=1);
      for(const i of items){
        assert(World.postEligible(i.k,progress));
        assert(i.n>=1&&i.n<=Inventory.spec[i.k].max);
        if(cutoff===.5)assert(Inventory.rank(i.k,i)<2);
        if(World.isAccessory(i.k))assert(Inventory.validAccessory(i))
      }
    }
  }
  assert.equal(seen.size,2)
});

test('import rejects oversized, forged, or cross-stage expedition rewards and orphaned clocks',t=>{
  const g=start(t),s=g.own;
  residents(s);
  const o=build(g,'expeditionPost');
  assign(g,0,o);
  o.postStock=[[{k:'iron',n:2}]];
  assert.doesNotThrow(()=>Game.decode(structuredClone(s)));
  for(const change of [
    p=>p.postStock=Array(9).fill(p.postStock[0]),
    p=>p.postStock=[[]],
    p=>p.postStock=[[{k:'goldOre',n:1}]],
    p=>p.postStock=[[{k:'weatherLog',n:1}]],
    p=>p.postStock=[[{k:'sword',n:1,quality:5}]],
    p=>p.postStock=[[{k:'nursePin',n:1,quality:2,affixes:[]}]],
    p=>p.postStock[0][0].n=10000,
    p=>p.postProgress.blueprints.push('portLog'),
    p=>delete p.siteSeed,
    p=>delete p.workSince,
    p=>p.workProgress=trip
  ]){
    const copy=structuredClone(s);
    change(World.worksites(copy)[0]);
    assert.throws(()=>Game.decode(copy))
  }
});

for(const [kind,{main,bonuses}] of Object.entries(outputs)){
  const keys=[main,...Object.keys(bonuses)];
  test(kind+' requires research and a resident, stores output offline and preserves rolls across collections',t=>{
    const g=start(t),s=g.own;
    residents(s);
    const o=build(g,kind);
    assert.deepEqual(World.worksiteRecipes[kind],outputs[kind]);
    assert.equal(World.siteInterval,cycle);
    assert.equal(World.siteCapacity,256);
    assert.equal(World.siteBonusChance,.125);
    t.mock.timers.tick(9*cycle);
    assert.deepEqual(stock(o),{});
    assert(!World.siteWorker(s,o));
    assert.equal(o.siteSeed,undefined);
    assign(g,0,o);
    o.siteSeed=0xf0cafe12;
    g.action('sleep');
    assert.deepEqual(stock(o),{});
    const before={...s.bag},stored=keys.map(k=>wh.count(s,k));
    const uninterrupted=stock(o,Date.now()+32*cycle);
    t.mock.timers.tick(cycle-1);
    assert.deepEqual(stock(o),{});
    assert.equal(World.siteState(o).remaining,1);
    t.mock.timers.tick(1+6*cycle+minute);
    const first=stock(o);
    assert.equal(first[main],7);
    assert.deepEqual(keys.map(k=>wh.count(s,k)),stored);
    assert.deepEqual(s.bag,before);
    g.interact(o);
    assert.deepEqual(stock(o),{});
    for(const k of keys)assert.equal((s.bag[k]||0)-(before[k]||0),first[k]||0);
    assert.equal(World.siteState(o).remaining,2*minute);
    t.mock.timers.tick(25*cycle-minute);
    const next=Game.create(),[saved]=World.worksites(next.own);
    assert.equal(saved.site,o.site);
    assert.equal(saved.siteSeed,o.siteSeed);
    assert.equal(World.siteWorker(next.own,saved).id,s.friends[0].id);
    assert.equal(mainCount(saved),25);
    assert.deepEqual(stock(World.worksites(Game.create().own)[0]),stock(saved));
    assert.deepEqual([next.own.day,next.own.minute],[s.day,s.minute]);
    assert.deepEqual(keys.map(k=>wh.count(next.own,k)),stored);
    Object.assign(next.p,{x:-2,z:2.5});
    next.interact(saved);
    assert.deepEqual(stock(saved),{});
    const final=Game.create().own;
    for(const k of keys)assert.equal((final.bag[k]||0)-(before[k]||0),uninterrupted[k]||0);
    assert.deepEqual(stock(World.worksites(final)[0]),{})
  });

  test(kind+' rolls at most one weighted bonus per cycle and reading the stock never rerolls it',()=>{
    // Fixed seeds make the probability checks reproducible across machines and runs.
    const o={kind,workSince:1000,siteSeed:0xffffffff},copy=structuredClone(o);
    const at=i=>stock(o,o.workSince+i*cycle);
    let prev={},hits=0;
    const groups=new Set();
    for(let i=1;i<=256;i++){
      const goods=at(i);
      assert.equal(goods[main],i);
      assert.deepEqual(at(i),goods);
      let extra=0;
      for(const k of Object.keys(bonuses)){
        const diff=(goods[k]||0)-(prev[k]||0);
        assert(diff===0||diff===1);
        extra+=diff
      }
      assert(extra<=1);
      hits+=extra;
      if(i%8===0){groups.add(hits);hits=0}
      prev=goods
    }
    assert(groups.has(0)&&[...groups].some(n=>n>1));
    assert.deepEqual(o,copy);
    const totals={};
    for(let i=0;i<256;i++){
      o.siteSeed=Math.imul(i,0x9e3779b9)>>>0;
      const goods=at(256);
      for(const [k,n] of Object.entries(goods)){
        assert(keys.includes(k));
        if(k!==main)totals[k]=(totals[k]||0)+n
      }
    }
    const count=Object.values(totals).reduce((sum,n)=>sum+n,0);
    assert(Math.abs(count/(256*256)-World.siteBonusChance)<.01);
    for(const [k,weight] of Object.entries(bonuses))assert(Math.abs(totals[k]/count-weight/100)<.03,k)
  });

  test(kind+' one offline run matches arbitrary partial collections and save boundaries',t=>{
    const g=start(t);
    residents(g.own);
    const [o]=provision(g,kind);
    assign(g,0,o);
    o.siteSeed=0;
    const offline=structuredClone(o),collected={};
    for(const duration of [cycle-1,1,13*cycle+minute,26*cycle,110*cycle-minute,106*cycle]){
      t.mock.timers.tick(duration);
      const goods=stock(o),taken={};
      for(const [k,n] of Object.entries(goods)){
        taken[k]=Math.ceil(n/2);
        collected[k]=(collected[k]||0)+taken[k]
      }
      World.settleSite(o,true,Date.now(),taken);
      const expected=stock(offline),remaining=stock(o);
      for(const k of keys)assert.equal((remaining[k]||0)+(collected[k]||0),expected[k]||0,k);
      assert(g.save());
      const [restored]=World.worksites(Game.create().own);
      assert.equal(restored.siteSeed,o.siteSeed);
      assert.deepEqual(stock(restored),remaining)
    }
    assert.equal(mainCount(offline),256);
    World.settleSite(offline,true,Date.now());
    assert.equal(o.siteSeed,offline.siteSeed)
  })
}

test('a resident can change sites, but a site never accepts two residents or the wrong job',t=>{
  const g=start(t),s=g.own;
  residents(s,2);
  const [a,b,c]=provision(g,'quarry','quarry','lumberyard');
  assert.equal(new Set([a.site,b.site,c.site]).size,3);
  assign(g,0,a);
  g.action('worker',1,'quarry',a.site);
  g.action('worker',1,'quarry',c.site);
  g.action('worker',1,'lumberyard',9999);
  assert.equal(s.friends[1].job,'idle');
  assert.equal(World.siteWorker(s,a),s.friends[0]);
  assert(!World.siteWorker(s,b)&&!World.siteWorker(s,c));
  t.mock.timers.tick(2*cycle);
  assign(g,0,b);
  assert(!World.siteWorker(s,a));
  assign(g,1,c);
  t.mock.timers.tick(3*cycle);
  assert.deepEqual([a,b,c].map(mainCount),[2,3,3]);
  g.action('worker',0,'idle');
  assert(!World.siteWorker(s,b));
  assert.equal(s.friends[0].site,undefined);
  t.mock.timers.tick(cycle);
  const restored=Game.create().own;
  assert.deepEqual(World.worksites(restored).map(mainCount),[2,3,4]);
  assert.equal(restored.friends[0].job,'idle')
});

test('vacancy pauses partial cycles and replacing a worker cannot reroll any bonus',t=>{
  const g=start(t),s=g.own;
  residents(s,2);
  const [o]=provision(g,'lumberyard');
  assign(g,0,o);
  o.siteSeed=0xbacca123;
  const uninterrupted=structuredClone(o);
  t.mock.timers.tick(7*cycle+minute);
  const earned=stock(o);
  g.action('worker',0,'craft');
  assert(!World.siteWorker(s,o));
  assert.equal(s.friends[0].site,undefined);
  const seed=o.siteSeed;
  t.mock.timers.tick(24*60*minute);
  const next=Game.create(),[saved]=World.worksites(next.own);
  assert.equal(mainCount(saved),7);
  assert.deepEqual(stock(saved),earned);
  assert.equal(World.siteState(saved).remaining,2*minute);
  assign(next,1,saved);
  assert.equal(saved.siteSeed,seed);
  t.mock.timers.tick(2*minute-1);
  assert.deepEqual(stock(saved),earned);
  t.mock.timers.tick(1);
  assert.equal(mainCount(saved),8);
  t.mock.timers.tick(200*cycle);
  assert.deepEqual(stock(saved),stock(uninterrupted,uninterrupted.workSince+208*cycle))
});

test('save validation rejects duplicate workers, mismatched sites, unattended clocks and invalid stock',t=>{
  const g=start(t),s=g.own;
  residents(s,2);
  const [a]=provision(g,'quarry','lumberyard');
  assign(g,0,a);
  a.siteSeed=0xffffffff;
  a.siteStock={stone:256,ironOre:256,sulfur:256,magicCrystal:256};
  assert.doesNotThrow(()=>Game.decode(structuredClone(s)));
  for(const mutate of [
    (o,b)=>b.site=o.site,
    (o,b,f)=>f[0].site=b.site,
    (o,b,f)=>Object.assign(f[1],{site:o.site,job:o.kind}),
    (o,b)=>b.workSince=Date.now(),
    o=>delete o.workSince,
    o=>o.siteStock={stone:257},
    o=>o.siteStock={magicCrystal:257},
    o=>o.siteStock={sulfur:-1},
    o=>o.siteStock={ironOre:.5},
    o=>o.siteStock={wood:1},
    o=>o.siteStock={pineSeed:1},
    o=>o.siteSeed=-1,
    o=>o.siteSeed=.5,
    o=>o.siteSeed=0x100000000,
    o=>o.sitePhase=8,
    o=>o.workProgress=cycle
  ]){
    const bad=structuredClone(s);
    mutate(...World.worksites(bad),bad.friends);
    assert.throws(()=>Game.decode(bad))
  }
});

test('legacy stock includes all old earnings and the last promised bonus survives a pickup and reload',t=>{
  const g=start(t),s=g.own;
  residents(s,2);
  const sites=provision(g,'quarry','lumberyard');
  sites.forEach((o,i)=>assign(g,i,o));
  const old=structuredClone(s);
  for(const o of World.worksites(old)){
    delete o.siteSeed;
    o.sitePhase=5;
    o.workProgress=minute;
    o.siteStock=o.kind==='quarry'?{stone:10,ironOre:3}:{wood:9,pineSeed:2}
  }
  // Nine cycles before the old save award one bonus and leave six of eight
  // towards the next. The first new offline cycle should bring that to seven.
  t.mock.timers.tick(9*cycle+minute);
  old.cropSavedAt=Date.now();
  t.mock.timers.tick(minute);
  const upgraded=Game.decode(structuredClone(old)),sitesNow=World.worksites(upgraded);
  assert.deepEqual(sitesNow.map(o=>o.siteStock),[{stone:19,ironOre:4},{wood:18,pineSeed:3}]);
  assert.deepEqual(sitesNow.map(o=>stock(o)),[{stone:20,ironOre:4},{wood:19,pineSeed:3}]);
  for(const o of sitesNow){
    assert.equal(o.workSince,old.cropSavedAt);
    assert.equal(World.siteState(o).remaining,cycle);
    World.settleSite(o,true,Date.now(),stock(o));
    assert.deepEqual(stock(o),{})
  }
  t.mock.timers.tick(cycle);
  const restored=World.worksites(Game.decode(structuredClone(upgraded)));
  assert.deepEqual(restored.map(o=>stock(o)),[{stone:1,ironOre:1},{wood:1,pineSeed:1}]);
  for(const o of restored){
    const seed=o.siteSeed;
    World.settleSite(o,true,Date.now(),stock(o));
    assert.equal(o.sitePhase,undefined);
    assert.equal(o.siteSeed,seed)
  }
  t.mock.timers.tick(128*cycle);
  for(const o of restored)assert.deepEqual(stock(o),stock({kind:o.kind,siteSeed:o.siteSeed,workSince:o.workSince}))
});

test('a legacy full bin discards pre-save overflow and rolls only cycles since the old save',t=>{
  const g=start(t);
  residents(g.own);
  const [o]=provision(g,'quarry');
  assign(g,0,o);
  delete o.siteSeed;
  o.siteStock={stone:60,ironOre:2};
  o.sitePhase=4;
  t.mock.timers.tick(380*cycle+minute);
  const old=structuredClone(g.own);
  old.cropSavedAt=Date.now();
  t.mock.timers.tick(128*cycle);
  const load=()=>World.worksites(Game.decode(structuredClone(old)))[0];
  const saved=load();
  assert.deepEqual(saved.siteStock,{stone:64,ironOre:3});
  assert.equal(saved.workProgress,0);
  assert(Number.isInteger(saved.siteSeed));
  assert.equal(load().siteSeed,saved.siteSeed);
  const fresh=stock({kind:'quarry',workSince:old.cropSavedAt,siteSeed:saved.siteSeed});
  assert.deepEqual(stock(saved),{...fresh,stone:192,ironOre:(fresh.ironOre||0)+3});
  assert.deepEqual(stock(load()),stock(saved))
});

test('a full primary bin pauses all rolls and partial pickups preserve uncollected goods on reload',t=>{
  const g=start(t),s=g.own;
  residents(s);
  const [o]=provision(g,'quarry');
  assign(g,0,o);
  o.siteSeed=0x13579bdf;
  o.siteStock={ironOre:2,sulfur:1,magicCrystal:1};
  const full=stock(o,Date.now()+256*cycle);
  Object.assign(g.p,{x:-2,z:2.5});
  t.mock.timers.tick(2*24*60*minute+minute);
  assert.equal(full.stone,256);
  assert.deepEqual(stock(o),full);
  assert(World.siteState(o).full);
  s.pack=Inventory.insert(Inventory.empty('none'),{pass:6}).pack;
  s.bag=Inventory.totals(s.pack);
  g.interact(o);
  assert.deepEqual(stock(o),full);
  // Leave room for one ore and no stone. The primary stock still pauses production.
  s.pack=Inventory.insert(Inventory.empty('none'),{ironOre:Inventory.spec.ironOre.max-1,pass:5}).pack;
  s.bag=Inventory.totals(s.pack);
  g.interact(o);
  assert.equal(s.bag.ironOre,Inventory.spec.ironOre.max);
  const leftover={...full,ironOre:full.ironOre-1};
  assert.deepEqual(stock(o),leftover);
  const seed=o.siteSeed;
  t.mock.timers.tick(8*cycle);
  assert.deepEqual(stock(o),leftover);
  assert.deepEqual(stock(World.worksites(Game.create().own)[0]),leftover);
  s.pack=Inventory.insert(Inventory.empty('none'),{stone:Inventory.spec.stone.max-1,pass:4}).pack;
  s.bag=Inventory.totals(s.pack);
  g.interact(o);
  assert.equal(s.bag.stone,Inventory.spec.stone.max);
  assert.equal(o.siteSeed,seed);
  assert.deepEqual(stock(o),{...leftover,stone:255});
  assert.equal(World.siteState(o).remaining,cycle);
  t.mock.timers.tick(cycle-1);
  assert.equal(mainCount(o),255);
  t.mock.timers.tick(1);
  assert.equal(mainCount(o),256)
});

test('a full bonus bin cannot block production or overflow into another bin',t=>{
  const g=start(t);
  residents(g.own);
  const [o]=provision(g,'quarry');
  assign(g,0,o);
  o.siteSeed=0x5eed;
  const baseline=structuredClone(o);
  o.siteStock={ironOre:256};
  t.mock.timers.tick(200*cycle);
  assert(stock(baseline).ironOre>0);
  assert.equal(mainCount(o),200);
  assert.deepEqual(stock(o),{...stock(baseline),ironOre:256});
  assert(!World.siteState(o).full)
});

test('moving a staffed site preserves its assignment and output, dismantling releases its worker',t=>{
  const g=start(t),s=g.own;
  residents(s);
  const o=build(g,'lumberyard'),id=o.site;
  assign(g,0,o);
  o.siteSeed=0x1badcafe;
  o.siteStock={pineSeed:1,appleSeed:2,bushSeed:3,appleFruit:1,honey:2};
  const expected=stock(o,Date.now()+8*cycle);
  t.mock.timers.tick(7*cycle+minute);
  g.select('carry');
  assert.equal(Carry.take(g,{o}),'');
  g.rotatePlacement();
  assert.equal(Carry.place(g,0,3),'');
  t.mock.timers.tick(2*minute);
  const next=Game.create(),moved=next.w.obstacle(0,3);
  assert.equal(moved.site,id);
  assert.equal(World.siteWorker(next.own,moved).id,s.friends[0].id);
  assert.deepEqual(stock(moved),expected);
  Object.assign(next.p,{x:0,z:1.5});
  const before={...next.own.bag};
  next.select('pick');
  assert(next.work({...moved,o:moved}));
  next.finishHomeLoot();
  const after=Game.create().own;
  for(const k of Object.keys(outputs.lumberyard.bonuses))assert.equal(after.bag[k],(before[k]||0)+expected[k]);
  assert.equal(after.bag.wood,(before.wood||0)+World.recipes.lumberyard.wood+8);
  assert.equal(after.friends[0].job,'idle');
  assert.equal(after.friends[0].site,undefined);
  assert.deepEqual(World.worksites(after),[])
});

test('an imported island at the worksite ID limit can still build and reload',t=>{
  const g=start(t);
  const [a]=provision(g,'lumberyard');
  g.own.lastSite=999999999;
  const b={kind:'quarry',x:0,z:3,y:0,built:true};
  g.own.learned.push('quarry');
  g.own.objects.push(b);
  assert.deepEqual(World.worksites(g.own),[a,b]);
  assert.notEqual(a.site,b.site);
  assert(g.save());
  assert.equal(World.worksites(Game.create().own).length,2)
});

function plot(g,{water=true,age=0}={}){
  const s=g.own;
  s.plots={'3,1':{x:3,z:1,y:0,plant:'soybean',water,age}};
  g.changed(true);
  assert(g.save())
}
function loadCrop(){
  const g=Game.create();
  return {g,p:g.own.plots['3,1']}
}
test('offline crops keep previous growth without fast-forwarding the calendar or double-crediting a reload',t=>{
  const g=start(t),{day,minute:clock}=g.own;
  plot(g,{age:15});
  t.mock.timers.tick(3*minute);
  const first=loadCrop();
  assert.equal(first.p.age,195);
  assert.equal(loadCrop().p.age,195);
  assert(first.g.save());
  t.mock.timers.tick(minute);
  assert.equal(loadCrop().p.age,255);
  t.mock.timers.tick(24*60*minute);
  const final=loadCrop();
  assert.equal(final.p.age,World.cropTime);
  assert.deepEqual([final.g.own.day,final.g.own.minute],[day,clock]);
  assert(!final.g.own.bag.soybean);
  assert.equal(final.p.plant,'soybean')
});

test('validating a profile leaves crops untouched and old saves never gain retroactive growth',t=>{
  const g=start(t);
  plot(g,{age:20});
  const snapshot=structuredClone(g.own);
  t.mock.timers.tick(minute);
  const read=()=>Game.decode(structuredClone(snapshot));
  assert.equal(read().plots['3,1'].age,20);
  const resume=()=>Game.create(null,{profile:{island:read(),save(){}}});
  assert.equal(resume().own.plots['3,1'].age,80);
  delete snapshot.cropSavedAt;
  assert.equal(resume().own.plots['3,1'].age,20)
});

test('old greenhouses stay archived, free their footprint and no longer boost crop growth',t=>{
  const g=start(t);
  plot(g);
  const old={kind:'greenhouse',x:-2,z:1,y:0,turn:1,built:true};
  g.own.level=7;
  g.own.learned.push('greenhouse','workshop');
  g.own.objects.push(old);
  g.own.plots['4,1']={x:4,z:1,y:0,plant:'wheat',water:false,age:0};
  assert(g.save());
  t.mock.timers.tick(10*minute);
  const {g:restored,p}=loadCrop(),dry=restored.own.plots['4,1'];
  assert.deepEqual(restored.own.pausedGreenhouse,{learned:true,objects:[old]});
  assert.deepEqual(restored.own.learned,['workshop']);
  assert(!restored.has('greenhouse'));
  assert(!restored.w.obstacle(old.x,old.z));
  assert.equal(p.age,600);
  assert.equal(dry.age,0);
  assert(!dry.water);
  assert(restored.save());
  t.mock.timers.tick(20*minute);
  const next=loadCrop();
  assert.deepEqual(next.g.own.pausedGreenhouse,restored.own.pausedGreenhouse);
  assert.equal(next.p.age,1800);
  next.g.tick(60,{});
  assert.equal(next.p.age,1860);
  t.mock.timers.tick(21*minute);
  assert.equal(loadCrop().p.age,World.cropTime)
});

test('hidden frames, a later pagehide and returning to the same tab credit the same time once',t=>{
  const g=start(t);
  plot(g,{age:20});
  g.setCropsAway('hidden',true);
  t.mock.timers.tick(4*minute);
  g.tick(.1,{});
  assert.equal(g.own.plots['3,1'].age,20);
  g.setCropsAway('hidden',true);
  assert(g.save(true));
  t.mock.timers.tick(minute);
  assert.equal(loadCrop().p.age,320);
  g.setCropsAway('hidden',false);
  g.setCropsAway('hidden',false);
  assert.equal(g.own.plots['3,1'].age,320);
  assert(g.save());
  assert.equal(loadCrop().p.age,320)
});

test('a sapling which matured offline waits for the player to step away',t=>{
  const g=start(t);
  plot(g);
  g.own.plots['3,1'].plant='pine';
  assert(g.save());
  t.mock.timers.tick(60*minute);
  const {g:next,p}=loadCrop();
  assert.equal(p.age,World.cropTime);
  Object.assign(next.p,{x:3,z:1});
  next.tick(.1,{});
  assert.equal(next.own.plots['3,1'],p);
  next.p.x=0;
  next.tick(.1,{});
  assert.equal(next.own.plots['3,1'],undefined);
  assert.equal(next.w.obstacle(3,1).kind,'pine')
});

test('a farmer resumes a single mature harvest and replant after a long absence',t=>{
  const g=start(t);
  wh.building(g.own);
  residents(g.own);
  g.action('worker',0,'farm');
  plot(g,{water:false,age:World.cropTime-10});
  t.mock.timers.tick(48*60*minute);
  const {g:next,p}=loadCrop();
  assert(p.water);
  assert.equal(p.age,World.cropTime);
  assert.equal(wh.count(next.own,'soybean'),0);
  next.tick(.1,{});
  assert.equal(wh.count(next.own,'soybean'),2);
  assert.equal(p.plant,'soybean');
  assert(p.water&&p.age<1);
  assert(next.save());
  const again=loadCrop();
  again.g.tick(.1,{});
  assert.equal(wh.count(again.g.own,'soybean'),2)
});
