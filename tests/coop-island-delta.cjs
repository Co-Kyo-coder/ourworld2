'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {tab,link}=require('./coop-fixture.cjs');

function largeIsland(){
  const a=tab(),h=a.g,s=h.own;
  Object.assign(s,{level:12,objects:[],plots:{}});
  h.changed(true);
  for(const {x,z,y} of h.w.tiles.slice(0,1000)){
    s.edits[x+','+z]=h.w.get(x,z).slice();
    s.finishes[[x,z,y]]='grass';
    s.shapes[[x,z,y]]='stairsZ'
  }
  s.finishes['-1,1,0']='sand';s.shapes['-1,1,0']='slab';
  h.changed(true);
  return a
}
function layout(a){
  const layouts=a.wire.map(body=>JSON.parse(body)).filter(m=>m.type==='island');
  assert.equal(layouts.length,1);
  return layouts[0]
}
function sameTerrain(h,v){
  for(const name of ['edits','shapes','finishes']){
    assert.deepEqual(structuredClone(v.s[name]),structuredClone(h.own[name]));
    assert.equal(Object.keys(v.own[name]).length,0)
  }
}

test('a purifier shares only its model and placement, never its clock or collected water',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const o={kind:'waterPurifier',built:true,x:-2,z:1,y:0,turn:1,waterSince:Date.now()-181000,saltOffset:1,saltPhase:1};
  h.own.objects=[o];h.own.plots={};h.changed(true);
  const {host,flush}=link(a,b),remote=v.w;
  const other=v.s.objects.find(f=>f.kind===o.kind);
  assert(other&&other.turn===1&&!('waterSince' in other)&&!('saltOffset' in other)&&!('saltPhase' in other));
  Object.assign(h.p,{x:-2,z:2});Object.assign(v.p,{x:-2,z:2});
  assert.notEqual(v.find(),other);v.interact(other);flush();
  assert(!v.own.bag.waterJug);assert(!h.own.bag.waterJug);
  h.interact(o);assert.equal(h.own.bag.waterJug,1);assert.equal(h.own.bag.salt,2);
  h.share();host(.06,{});
  assert(!a.wire.some(body=>JSON.parse(body).type==='island'));
  flush();assert.equal(v.w,remote)
});

test('a visitor sees worksite assignments and tools but never receives or collects production state',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,s=h.own;
  s.objects=['quarry','lumberyard'].map((kind,i)=>({kind,x:i?2:-2,z:0,y:0,turn:0,built:true}));
  s.plots={};
  const sites=a.ctx.World.worksites(s);
  s.friends=sites.map(o=>({id:s.queue.pop(),job:'idle'}));
  h.changed(true);
  const {host,flush}=link(a,b);
  for(const [i,o] of sites.entries()){
    h.action('worker',i,o.kind,o.site);
    o.workSince-=8*a.ctx.World.siteInterval;
    h.share();host(.06,{});flush();
    assert.equal(v.s.friends[i].site,o.site);
    const other=v.s.objects.find(f=>f.site===o.site);
    assert.equal(other.kind,o.kind);
    assert.equal(other.workSince,undefined);
    assert.equal(other.siteStock,undefined);
    assert.equal(other.siteSeed,undefined);
    Object.assign(v.p,{x:o.x,z:1.6});
    v.interact(other);flush();
    assert.equal(a.ctx.World.siteState(o).goods[a.ctx.World.worksiteRecipes[o.kind].main],8);
  }
  for(let i=0;i<100;i++)v.tick(.05,{});
  assert.equal(v.locals[0].siteJob.tool,'pick');
  assert.equal(v.locals[1].siteJob.tool,'axe');
  Object.assign(h.p,{x:-2,z:1.6});
  h.interact(sites[0]);h.share();host(.06,{});
  assert.equal(a.ctx.World.siteState(sites[0]).goods.stone,0);
  assert(!a.wire.some(body=>JSON.parse(body).type==='island'));
  flush()
});

test('an expedition post shares its stationed resident but keeps rewards and collection with the host',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,s=h.own,W=a.ctx.World;
  const post={kind:'expeditionPost',x:-2,z:0,y:0,turn:0,built:true};
  s.objects=[post];s.plots={};W.worksites(s);
  s.friends=[{id:s.queue.pop(),job:'idle'},{id:s.queue.pop(),job:'idle'}];
  h.changed(true);
  h.action('worker',1,post.kind,post.site);
  assert.equal(W.siteWorker(s,post),s.friends[1]);
  const ring=a.ctx.Inventory.rollAccessory('hunterRing',3,()=>.3);
  post.postStock=[[ring]];post.workProgress=12345;
  assert(post.siteSeed!=null&&post.postProgress&&ring.affixes.length);

  const send=a.net.send;
  let layouts=0;
  a.net.send=m=>{
    if(m.type==='island')layouts++;
    assert.doesNotMatch(JSON.stringify(m),/"(siteSeed|workSince|workProgress|postProgress|postStock|hunterRing|affixes)"/);
    return send(m)
  };
  const {host,flush}=link(a,b);
  assert.equal(layouts,1);
  const other=v.s.objects.find(o=>o.site===post.site);
  assert.equal(other.kind,post.kind);
  assert.equal(b.ctx.World.siteWorker(v.s,other).id,s.friends[1].id);
  for(let i=0;i<100;i++)v.tick(.05,{});
  const resident=v.locals.find(f=>f.characterId===s.friends[1].id);
  assert.equal(resident.job,post.kind);assert.equal(resident.site,post.site);
  assert.equal(resident.siteJob,undefined);

  Object.assign(v.p,{x:post.x,z:1.6});
  assert.notEqual(v.find(),other);v.interact(other);flush();
  a.net.receive({type:'use',scene:'home',x:post.x,z:post.z});
  assert.equal(W.siteState(post).count,1);
  assert(!v.own.bag.hunterRing&&!s.bag.hunterRing);
  Object.assign(h.p,{x:post.x,z:1.6});
  h.interact(post);h.share();host(.06,{});flush();
  assert.equal(W.siteState(post).count,0);
  const claimed=s.pack.items.find(i=>i.k===ring.k);
  assert.equal(claimed.quality,ring.quality);assert.deepEqual(claimed.affixes,ring.affixes);
  assert(!v.own.bag.hunterRing);
  assert.equal(layouts,1)
});

test('an older host layout cannot restore a greenhouse or speed up crop previews',()=>{
  const a=tab(),b=tab(),v=b.g;
  a.g.own.plots={'3,1':{x:3,z:1,y:0,plant:'turnip',age:10,water:true}};
  const send=a.net.send;
  a.net.send=m=>{
    if(m.type==='island'&&m.objects)m.objects.push({kind:'greenhouse',built:true,x:-2,z:1,y:0});
    return send(m)
  };
  link(a,b);
  assert(!v.s.objects.some(o=>o.kind==='greenhouse'));
  assert(!v.w.obstacle(-2,1));
  b.net.receive({type:'island',day:v.s.day,minute:v.s.minute+120});
  assert.equal(v.s.plots['3,1'].age,70);
  assert(!v.own.pausedGreenhouse)
});

test('home crops keep growing during a visit, including background time and guest saves',()=>{
  const a=tab(),b=tab(),v=b.g;
  b.ctx.now=1800000000000;
  vm.runInContext('Date.now=()=>now',b.ctx);
  v.own.plots={'3,1':{x:3,z:1,y:0,plant:'soybean',age:15,water:true}};
  const {flush}=link(a,b);
  b.ctx.now+=60000;v.tick(.05,{});
  v.setCropsAway('hidden',true);
  b.ctx.now+=60000;v.save(true);
  v.setCropsAway('hidden',false);
  b.ctx.now+=60000;v.tick(.05,{});v.save();flush();
  b.net.state({room:null,requests:[],visits:[]});
  assert.equal(v.own.plots['3,1'].age,195);
  assert(v.save());
  assert.equal(b.ctx.Game.create().own.plots['3,1'].age,195)
});

test('a large island moves both ends of a painted block in one small packet',()=>{
  const a=largeIsland(),b=tab(),h=a.g,v=b.g;
  vm.runInContext(fs.readFileSync(require.resolve('../src/carry.js'),'utf8'),a.ctx);
  const {host,flush}=link(a,b),island=v.s;
  sameTerrain(h,v);
  assert.equal(a.ctx.Carry.take(h,{x:-1,z:1,y:0}),'');
  assert.equal(a.ctx.Carry.place(h,-2,1,1),'');
  host(.06,{});
  const m=layout(a);
  assert(!m.full&&!m.edits&&!m.shapes&&!m.finishes);
  assert(Buffer.byteLength(JSON.stringify(m))<512);
  assert.deepEqual(m.cells.shapes,{'-2,1,1':'slab','-1,1,0':null});
  assert.deepEqual(m.cells.finishes,{'-2,1,1':'sand','-1,1,0':null});
  flush();
  assert.equal(v.s,island);
  assert.equal(v.w.floor(-1,1),-1);assert.equal(v.w.floor(-2,1),1);
  assert.equal(v.w.surface(-2,1,1),.5);
  assert.equal(v.w.finish(-2,1,1),'sand');
  sameTerrain(h,v);
  const before=v.w,finishes=v.s.finishes;
  h.own.finishes['-2,1,1']='rock';h.share();
  assert.deepEqual(layout(a).cells,{finishes:{'-2,1,1':'rock'}});
  flush();
  assert.equal(v.w,before);assert.notEqual(v.s.finishes,finishes);
  assert.equal(v.w.finish(-2,1,1),'rock');
  delete h.own.edits['-1,1'];h.changed(true);host(.06,{});
  assert.deepEqual(layout(a).cells.edits,{'-1,1':null});
  flush();
  assert.equal(v.w.floor(-1,1),0);
  sameTerrain(h,v)
});

test('a rejected layout backs off, coalesces edits and retries without a new revision',()=>{
  const a=largeIsland(),b=tab(),h=a.g,v=b.g;
  const {host,flush}=link(a,b),send=a.net.send;
  let attempts=0;
  a.net.send=m=>{
    if(m.type==='island'&&++attempts===1)return false;
    return send(m)
  };
  h.own.edits['-2,1']=[-5,-4,-3,-2,-1,0,1];h.changed(true);host(.06,{});
  assert.equal(attempts,1);
  h.own.edits['-3,1']=[-5,-4,-3,-2,-1];h.changed(true);
  const advance=()=>{h.tick(.05,{});host(.05,{})};
  for(let i=0;i<3;i++)advance();
  assert.equal(attempts,1);
  for(let i=0;i<4;i++)advance();
  assert.equal(attempts,2);
  assert.deepEqual(Object.keys(layout(a).cells.edits).sort(),['-2,1','-3,1']);
  flush();sameTerrain(h,v);
  for(const side of [a,b])side.net.state({room:null,requests:[],visits:[]});
  let joined;
  a.net.send=m=>{if(m.type==='island')joined=m;return send(m)};
  link(a,b);
  assert(joined.full&&joined.edits&&!joined.cells);sameTerrain(h,v)
});

test('age alone does not resend fields on a terrain edit, watering includes the current age',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  h.own.plots={'3,1':{x:3,z:1,y:0,plant:'turnip',age:2,water:false}};
  const {flush}=link(a,b);
  h.own.plots['3,1'].age=3;
  h.own.edits['-2,1']=[-5,-4,-3,-2,-1];h.share();
  const m=layout(a);
  assert(!m.plots&&!m.cells&&m.edits);flush();
  h.own.plots['3,1'].water=true;h.share();
  assert.equal(layout(a).plots['3,1'].age,3);
  flush();assert(v.s.plots['3,1'].water)
});

test('a valid saved coast retains bedrock, empty cells and dormant columns across expansion',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const data=structuredClone(h.own);
  data.edits={'17,13':[-5,6],'-1,1':[],'20,14':[-5,-4,-3,-2,-1,0]};
  Object.assign(h.own,a.ctx.Game.decode(data));h.changed(true);
  const {flush}=link(a,b);
  sameTerrain(h,v);
  assert.equal(v.w.floor(17,13),6);
  assert.equal(v.w.get(-1,1),undefined);
  assert.equal(v.w.get(20,14),undefined);
  h.own.level=12;h.changed(true);h.share();flush();
  assert.equal(v.w.floor(20,14),0)
});

test('malformed terrain never partly overwrites a visit or the guest save',()=>{
  const a=tab(),b=tab(),v=b.g;
  link(a,b);
  const island=v.s,world=v.w,{edits,finishes,day}=island;
  for(const invalid of [
    {cells:null},{cells:[]},{cells:{edits:[]}}, {cells:{pack:{}}},
    {edits:{},cells:{edits:{}}},{edits:{'-2,1':null}},{shapes:{'-2,1,0':'stairs'}},
    {cells:{edits:{'-2,1':[0,1]},finishes:{'-2,1,1':'invalid'}}},
    {cells:{edits:{'-2,1':[1,0]}}},{cells:{edits:{'-2,1':[-6]}}},
    {cells:{edits:{'-2,1':[7]}}},{cells:{edits:{'1,1,1':[0]}}},{cells:{edits:{'999,1':[0]}}},
    {cells:{finishes:{'999,1,0':'rock'}}},{cells:{shapes:{constructor:null}}},
    {cells:JSON.parse('{"edits":{"__proto__":[0]}}')},
    {...island,full:true,cells:{edits:{'-2,1':[0]}}}
  ]){
    b.net.receive({type:'island',...invalid,day:day+1});
    assert.equal(v.s,island);assert.equal(v.s.day,day);
    assert.equal(v.s.edits,edits);assert.equal(v.s.finishes,finishes);
    assert.equal(v.w,world);assert.equal(Object.keys(v.own.edits).length,0)
  }
});
