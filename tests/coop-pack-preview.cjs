'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {tab,link}=require('./coop-fixture.cjs');

function team(b=tab()){
  const a=tab(),pair=link(a,b);
  a.g.start(a.ctx.Maps[0]);pair.flush();pair.host(.06,{});pair.flush();
  return {a,b,h:a.g,v:b.g,...pair}
}
const item=(pack,k)=>pack.items.find(i=>i.k===k);
function swap(p){
  const a=item(p,'wood'),b=item(p,'stone');
  return {action:'move',id:a.id,k:a.k,n:a.n,rot:a.rot,targetId:b.id,x:b.x,y:b.y,pocket:b.pocket}
}
const receive=(to,from)=>to.net.receive(JSON.parse(from.wire.shift()));

test('guest grid shows consecutive moves before a round trip and rebases on earlier replies',()=>{
  const {a,b,h,v,host,flush}=team(),initial=JSON.stringify(v.pack());
  const events={};
  Object.assign(b.ctx,{performance,addEventListener(){}});
  vm.runInContext(fs.readFileSync(require.resolve('../src/pack-ui.js'),'utf8'),b.ctx);
  const panel={classList:{contains:()=>true},querySelector:()=>true,addEventListener:(k,fn)=>events[k]=fn};
  const ui=b.ctx.PackUI(v,panel,{ico:k=>k,btn:()=>'',esc:k=>k,render(){},notice:assert.fail});
  ui.reset();
  const first=ui.view();
  h.send('loadout'); // An earlier update is still in transit.
  v.bagOp(swap(v.pack()));
  const moved=ui.view();
  assert.notEqual(first,moved);
  assert.equal(JSON.stringify(v.pack()),initial);
  assert.equal(JSON.stringify(h.coop.cargo),initial);
  receive(b,a);
  assert.equal(ui.view(),moved);
  receive(a,b);
  h.send('loadout');
  v.bagOp(swap(v.packPreview)); // Move back before the first reply.
  assert.equal(ui.view(),first);
  receive(b,a);
  assert.equal(ui.view(),first);
  assert.equal(item(v.pack(),'wood').x,2);
  receive(a,b);host(.001,{});
  assert.equal(JSON.parse(a.wire[0]).packAck,2);
  flush();
  assert.equal(v.packPreview,null);
  assert.equal(JSON.stringify(v.pack()),initial);
  assert.equal(JSON.stringify(h.coop.cargo),initial);
  // Shift-click uses the same preview, including both grids' item counts.
  const seed=item(v.pack(),'seed'),dataset={source:'main',object:String(seed.id)};
  events.click({shiftKey:true,preventDefault(){},stopPropagation(){},target:{closest:()=>({dataset})}});
  assert(item(v.packPreview,'seed').pocket);
  assert(!seed.pocket);
  assert.match(ui.view(),new RegExp('data-object="'+seed.id+'" data-source="pocket"'));
  flush();host(.001,{});flush();
  assert.equal(v.packPreview,null);assert(item(v.pack(),'seed').pocket)
});

test('a rejected move is acknowledged even if no cargo changed',()=>{
  const {a,b,h,v,host,flush}=team(),initial=JSON.stringify(v.pack());
  let refreshes=0;v.dirty=()=>refreshes++;
  v.bagOp(swap(v.pack()));assert(v.packPreview);
  const stale=JSON.parse(b.wire.shift());stale.op.targetId++;
  a.net.receive(stale);
  assert.equal(JSON.stringify(h.coop.cargo),initial);
  host(.001,{});
  const reply=a.wire.map(m=>JSON.parse(m)).find(m=>m.type==='frame');
  assert(reply.pack);assert.equal(reply.packAck,1);
  refreshes=0;flush();assert(refreshes);
  assert.equal(v.packPreview,null);assert.equal(JSON.stringify(v.pack()),initial);
  b.net.send=()=>false;
  v.bagOp(swap(v.pack()));assert.equal(v.packPreview,null)
});

function reconnect({a,b,v,flush}){
  for(const away of [true,false]){
    for(const [client,role] of [[a,'host'],[b,'guest']])
      client.net.state({online:true,requests:[],visits:[],room:{role,peer:{name:'partner'},away,remaining:180000}});
    assert.equal(v.packPreview,null);
    flush()
  }
}

test('reconnecting discards unconfirmed previews and restarts guest numbering',()=>{
  const pair=team(),{b,h,v,host,flush}=pair,initial=JSON.stringify(v.pack());
  v.bagOp(swap(v.pack()));assert(v.packPreview);b.wire.length=0;
  reconnect(pair);
  assert.equal(JSON.stringify(v.pack()),initial);
  v.bagOp(swap(v.pack()));assert.equal(JSON.parse(b.wire[0]).id,1);
  flush();host(.001,{});flush();
  assert.equal(v.packPreview,null);
  assert.equal(item(v.pack(),'wood').x,2);
  assert.equal(JSON.stringify(h.coop.cargo),JSON.stringify(v.pack()))
});

function knives(){
  const b=tab(),v=b.g;
  assert(v.award({knife:7},{},false,3));
  assert(v.award({knife:2},{},false,1));
  const first=item(v.pack(),'knife');
  const held=v.bagOp({...first,action:'move',x:4,y:5,n:3});
  assert(v.bagOp({action:'equip',k:'knife',id:held}));
  v.own.raidBelt[0]='knife';v.own.raidCopies={knife:first.id};
  return {b,held,shortcut:first.id}
}

test('guest organization previews only the main bag and rebinds merged knives on confirmation',()=>{
  const {b,held,shortcut}=knives(),{h,v,flush,host}=team(b);
  const before=JSON.stringify(v.pack()),island=JSON.stringify(h.pack());
  assert(v.bagOp({action:'organize'}));
  assert.deepEqual(JSON.parse(b.wire[0]),{type:'pack',id:1,op:{action:'organize'}});
  const preview=v.packPreview;
  assert.equal(preview.items.find(i=>i.id===held).n,7);
  assert.equal(preview.items.find(i=>i.k==='knife'&&i.quality===1).n,2);
  const pockets=p=>structuredClone(p.items.filter(i=>i.pocket));
  assert.deepEqual(pockets(preview),pockets(v.pack()));
  assert.equal(JSON.stringify(v.pack()),before);
  assert.equal(JSON.stringify(h.coop.cargo),before);
  assert.equal(v.own.raidCopies.knife,shortcut);
  flush();host(.001,{});flush();
  assert.equal(v.packPreview,null);
  assert.equal(JSON.stringify(v.pack()),JSON.stringify(preview));
  assert.equal(JSON.stringify(h.coop.cargo),JSON.stringify(preview));
  assert.equal(JSON.stringify(h.pack()),island);
  assert.equal(h.coop.weaponId,held);
  assert.equal(v.own.weaponId,held);
  assert.equal(v.own.raidCopies.knife,held)
});

test('guest organization can settle in the extraction result before the next frame',()=>{
  const {b,held}=knives(),{h,v,flush}=team(b);
  v.bagOp({action:'organize'});flush();
  assert(v.packPreview);
  h.finish(true,'撤离');flush();
  assert(!v.run);assert.equal(v.packPreview,null);
  assert.equal(v.own.raidCopies.knife,held);
  assert.equal(v.pack().items.find(i=>i.id===held).n,7)
});

test('a reconnect keeps the shortcut when the host merged the stacks but the reply never arrived',()=>{
  const {b,held}=knives(),pair=team(b),{v,flush}=pair;
  v.bagOp({action:'organize'});flush();
  assert(v.packPreview);
  reconnect(pair);
  assert.equal(v.own.raidCopies.knife,held);
  assert.equal(v.pack().items.find(i=>i.id===held).n,7)
});
