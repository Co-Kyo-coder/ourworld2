'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

function team(){
  const a=tab(undefined,{seed:1}),b=tab(undefined,{seed:2});
  const pair=link(a,b);
  return {a,b,...pair,start(){a.g.start(a.ctx.Maps[0]);pair.flush()}}
}
function only(client,type){
  assert.equal(client.wire.length,1);
  const packet=JSON.parse(client.wire[0]);
  assert.equal(packet.type,type);
  return packet
}

test('team messages use roster names, reject invalid text and stay out of saves',()=>{
  const {a,b,flush}=team(),chat=a.g.chat;
  for(const text of [undefined,{},' \n\t ','\u200b','长'.repeat(161)]){
    assert.equal(chat.send(text),false);
    a.net.receive({type:'chat',text})
  }
  assert.equal(chat.messages.length,0);
  assert.equal(a.wire.length,0);
  assert(chat.send('  码头\n集合！ '));
  assert.deepEqual(only(a,'chat'),{type:'chat',text:'码头 集合！'});
  flush();
  assert.equal(b.g.chat.messages[0].name,'partner');
  assert.equal(b.g.chat.messages[0].text,'码头 集合！');
  for(let i=0;i<61;i++)a.net.receive({type:'chat',text:'私人消息'+i,name:'假名',mine:true});
  assert.equal(chat.messages.length,60);
  assert.equal(chat.messages[0].text,'私人消息1');
  assert.equal(chat.messages.at(-1).name,'partner');
  assert.equal(chat.messages.at(-1).mine,false);
  a.g.save();
  assert.doesNotMatch(a.storage.get(a.ctx.Game.SAVE),/私人消息|码头 集合/);
  a.net.send=()=>false;
  assert.equal(chat.send('发不出去'),false);
  assert.equal(chat.messages.at(-1).text,'私人消息60')
});

test('visitors see the actual metal on each armour slot, including swaps and removal',()=>{
  const {a,b,host,flush}=team(),h=a.g,v=b.g;
  assert(h.award({ironHelmet:1,steelHelmet:1,ironArmor:1}));
  const wear=(slot,k)=>{
    assert(h.bagOp({action:'wear',slot,id:k&&h.pack().items.find(i=>i.k===k).id}));
    host(.08,{});flush();
    assert.equal(v.playerGear(true)[slot],k)
  };
  wear('head','ironHelmet');wear('body','ironArmor');wear('head','steelHelmet');
  assert.equal(v.playerGear(true).body,'ironArmor');
  wear('body');wear('head')
});

test('visitors see initial finishes, repainting and removal without gaining the host tool',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,tile={x:1,z:2,y:0};
  for(const k of ['terraform','surfaceSand','surfaceStone'])h.action('learn',k);
  h.select('terraform');h.chooseFinish('sand');h.work(tile);
  const {host,flush}=link(a,b);
  assert.equal(v.w.finish(1,2,0),'sand');
  v.select('terraform');assert.notEqual(v.tool,'terraform');
  const world=v.w,island=v.s;
  for(const kind of ['rock','reset']){
    h.chooseFinish(kind);h.work(tile);host(.06,{});flush();
    assert.equal(v.w,world);
    assert.equal(v.s,island);
    assert.equal(v.w.finish(1,2,0),kind==='reset'?undefined:kind);
    assert.equal(Object.keys(v.own.finishes).length,0)
  }
});

test('the guest sees rotated collision bounds and the warehouse turn without its inventory',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  Object.assign(h.own,{objects:[],plots:{}});h.own.learned.push('bench','warehouse');h.changed(true);
  assert(h.award({wood:16,stone:8}));
  h.select('hammer');h.chooseBuild('家具','bench');h.rotatePlacement();
  assert(h.work({x:3,z:1,y:0}));
  const {host,flush}=link(a,b);
  assert.equal(v.w.obstacle(3,1.8)?.turn,1);assert(!v.w.obstacle(3.8,1));
  assert(!v.canTurnPlacement());
  h.select('hammer');h.chooseBuild('设施','warehouse');h.rotatePlacement();h.rotatePlacement();
  assert(h.work({x:-2,z:1,y:0}));host(.06,{});flush();
  const shelf=v.w.obstacle(-2,1);
  assert.equal(shelf.turn,2);assert(!('grid' in shelf))
});

test('visitors receive the shape, orientation and restoration of the host block',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,tile={x:1,z:1,y:0};
  for(const k of ['shaping','shapeStairs','shapeSlab','shapeFull'])h.action('learn',k);
  h.select('hammer');h.chooseBuild('塑造','stairs');assert(h.work(tile));
  const {host,flush}=link(a,b);
  assert.equal(v.w.shape(1,1,0),'stairsX');assert.equal(v.w.surface(.6,1,0),-.5);
  v.select('hammer');v.chooseBuild('塑造','full');assert(!v.build);
  for(const kind of ['slab','full']){
    h.chooseBuild('塑造',kind);assert(h.work(tile));host(.06,{});flush();
    assert.equal(v.w.shape(1,1,0),kind==='full'?null:kind);
    assert.equal(Object.keys(v.own.shapes).length,0)
  }
});

test('the home pier and ferry offer one departure from either side and where their ranges overlap',()=>{
  const {g,menus}=tab();
  // Pier only, both footprints in reach, then the shore beside only the boat.
  for(const [x,z] of [[0,7.25],[.8,8.2],[2.2,6.1]]){
    Object.assign(g.p,{x,z,y:g.w.floor(x,z)});
    assert.equal(g.p.y,0);
    const choice=g.interactionChoice();
    assert.equal(choice.count,1,'departure choices at '+x+','+z);
    assert.equal(g.interaction(choice.o).text,'出航');
    assert.equal(choice.previous,null);
    assert.equal(choice.next,null);
    assert.equal(g.interactionChoice(1).o,choice.o);
    g.useNearby();
    assert.equal(menus.pop(),'sail')
  }
});

test('the letter by the pier stays independently selectable until collected',()=>{
  const {g,menus}=tab();
  Object.assign(g.p,{x:0,z:5,y:0});
  const choice=g.interactionChoice();
  assert.equal(choice.count,2);
  assert.equal(choice.o.kind,'paper');
  assert.equal(g.interaction(g.interactionChoice(1).o).text,'出航');
  g.useNearby();
  assert.equal(menus.pop(),'sail');
  assert.equal(g.interactionChoice(-1).o,choice.o);
  g.useNearby();
  assert.equal(menus.pop(),'paper');
  assert.equal(g.interactionChoice().count,1);
  g.useNearby();
  assert.equal(menus.pop(),'sail')
});

test('F selection wraps, follows the selected object, and resets outside its reach',()=>{
  const {g,menus}=tab();
  const left={kind:'sign',x:-1,z:1,y:0,built:true},right={kind:'bench',x:1,z:1,y:0,built:true};
  g.own.objects.push(left,right);g.changed(true);
  assert.equal(g.interactionChoice().count,2);
  const first=g.find(),second=first===left?right:left;
  assert.equal(g.interactionChoice().previous,second);
  assert.equal(g.interactionChoice().next,second);
  assert.equal(g.interactionChoice(-1).o,second);
  assert.equal(g.interactionChoice(1).o,first);
  assert.equal(g.interactionChoice(1).o,second);
  g.p.x=first.x*.18;
  assert.equal(g.find(),second);
  g.useNearby();assert.equal(menus.at(-1),second===left?'help':'house');
  g.p.x=.45;
  assert.equal(g.interactionChoice().count,1);
  assert.equal(g.interactionChoice().previous,null);
  assert.equal(g.interactionChoice().next,null);
  assert.equal(g.find(),first);
  g.p.x=0;assert.equal(g.find(),first);
  g.own.drops.push(...['wood','stone'].map(k=>({x:0,z:1,y:0,manual:true,loot:{[k]:1}})));
  assert(g.find().nearby);
  assert.equal(g.interactionChoice().count,3,'one shared cue for multiple loose stacks');
  const list=g.interactionChoice();
  assert.equal(list.previous,second);assert.equal(list.next,first);
  const selected=g.interactionChoice(1);
  assert.equal(selected.o,first);
  assert(selected.previous.nearby);assert.equal(selected.next,second);
  assert.equal(g.interactionChoice(1).o,selected.next);
  assert.equal(g.interactionChoice(-1).o,first);
  g.useNearby();assert.equal(menus.at(-1),first===left?'help':'house')
});

test('the first F prompt after gathering still has both wheel previews',()=>{
  const {g}=tab();
  const tree={kind:'apple',resource:true,x:0,z:0,y:0};
  g.own.objects.push({kind:'sign',x:-1,z:1,y:0,built:true},
    {kind:'bench',x:1,z:1,y:0,built:true},tree);
  g.changed(true);
  const before=g.own.bag.wood||0;
  assert.equal(g.interactionChoice(-1).o,tree);
  g.useNearby();
  for(let i=0;i<87;i++)g.tick(1/60,{holdWork:true});
  assert.equal(g.own.bag.wood,before);
  const choice=g.interactionChoice();
  assert.equal(choice.count,2);
  for(const target of [choice.o,choice.previous,choice.next])assert(g.interaction(target).text);
  assert.notEqual(choice.o,choice.next);
  assert.equal(g.interactionChoice(1).o,choice.next);
  assert.equal(g.interactionChoice(-1).o,choice.o);
  g.tick(1.1,{});
  assert.equal(g.own.bag.wood,before+4)
});

test('visitors can choose either gate but cannot interact with other home objects',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const gates=[0,2].map(z=>({kind:'fenceGate',x:1,z,y:0,built:true}));
  h.own.objects.push(...gates,{kind:'sign',x:2,z:1,y:0,built:true});h.changed(true);
  const {flush,host,guest}=link(a,b);
  Object.assign(h.peer,{x:1,z:1});Object.assign(v.p,{x:1,z:1});
  assert.equal(v.interactionChoice().count,2);
  const chosen=v.interactionChoice(1).o;
  v.useNearby();flush();
  assert.equal(gates.find(o=>o.open).z,chosen.z);
  host(.06,{});flush();guest(.06,{});
  assert.equal(v.find().z,chosen.z);
  assert(v.find().open)
});

test('raid guest selection survives a fresh snapshot and the host rejects stale targets',()=>{
  const {a,b,host,guest,flush,start}=team();
  start();const h=a.g,v=b.g,{x,z,y}=h.peer;
  const piles=[.2,.5].map((dx,i)=>({x:x+dx,z,y,corpse:{kind:'crawler'},name:'corpse '+i,loot:{stone:1}}));
  h.run.drops.push(...piles);
  Object.assign(v.p,{x,z,y});
  const sync=()=>{host(.06,{});flush();guest(.06,{});flush()};
  sync();
  assert.equal(v.interactionChoice().count,2);
  assert.equal(v.interactionChoice(1).o.drop.name,piles[1].name);
  piles[0].x=x+.1;sync();
  assert.equal(v.find().drop.name,piles[1].name);
  v.useNearby();flush();
  assert.equal(v.container.name,piles[1].name);
  v.closeSearch();flush();
  v.useNearby();h.run.drops.pop();flush();
  assert(!v.container,'the host must not open the remaining pile instead')
});

test('peers can play skin gestures and clear them on interruption',()=>{
  const a=tab(),b=tab();
  const actions=[{name:'行礼',duration:1,frames:[{t:0},{t:.5,head:[0,0,0,0,-20,0]},{t:1}]}];
  b.ctx.Characters.importLook(b.g,{...b.g.mySkin,actions},false);
  const {flush,host,guest}=link(a,b);
  assert.equal(a.g.peerSkin.actions[0].name,'行礼');
  assert(b.g.playGesture('行礼'));flush();
  assert.equal(a.g.peer.gesture.name,'行礼');
  assert(a.g.playGesture('鼓掌'));
  a.g.tick(.03,{});host(.06,{});flush();guest(.06,{});
  assert.equal(b.g.p.gesture.name,'行礼');
  assert.equal(b.g.peer.gesture.name,'鼓掌');
  a.g.tick(.03,{x:1,z:0});host(.06,{});flush();guest(.06,{});
  assert(!b.g.peer.gesture)
});

test('an incompatible peer is stopped at the handshake before starting an expedition',()=>{
  for(const role of ['host','guest']){
    const {ctx,g,net,notices}=tab(),actions=[];
    net.act=action=>actions.push(action);
    ctx.Coop(g,net);
    net.state({room:{role,peer:{name:'partner'}},requests:[],visits:[]});
    net.receive({type:role==='host'?'ready':'owner',skin:ctx.Skins.builtins[0],pack:g.own.pack});
    assert.deepEqual(actions,['leave']);
    assert.match(notices.at(-1),/版本/);
    assert(!g.run&&!g.coop)
  }
});

test('a single handshake sends the island and models once, then only changed sections',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g;
  const model=structuredClone(a.ctx.Skins.builtins[0]);model.name='小潮';model.palette.G='#123456';
  const {id}=a.ctx.Characters.importLook(h,model,true,model.name);
  h.own.friends.push({id:h.own.queue.shift(),job:'idle'});
  const sent=[],send=a.net.send;
  a.net.send=m=>{sent.push(m.type);send(m)};
  const {flush}=link(a,b);
  assert.deepEqual(sent,['owner','island','model']);
  assert.equal(v.skin(id).name,'小潮');
  const world=v.w;
  h.share();assert.equal(a.wire.length,0);
  h.renameResident(id,'海星');
  const patch=only(a,'island');
  assert(!patch.full&&!patch.objects&&!patch.plots&&!patch.edits);
  flush();
  assert.equal(v.residentName(id),'海星');
  assert.equal(v.w,world);
  assert.equal(v.own.friends.length,0);
  h.own.objects.push({kind:'fence',x:1,z:2,y:0,built:true});
  h.share();assert(only(a,'island').objects);flush();
  assert.notEqual(v.w,world);
  assert.equal(v.residentName(id),'海星');
  assert.equal(v.w.obstacle(1,2).kind,'fence')
});

test('home attacks replicate from both players and stay out of the next expedition',()=>{
  const {a,b,host,guest,flush,start}=team();
  guest(.06,{attack:true,tap:true,aim:{x:0,z:5}});flush();
  a.g.tick(.03,{attack:true,tap:true});
  host(.06,{});flush();
  assert(a.g.practice.hands.every(h=>h.swing));
  assert.deepEqual(structuredClone(b.g.practice.hands),structuredClone(a.g.practice.hands));
  start();assert(!a.g.practice&&!b.g.practice);
  assert(!a.g.run.c.hands.some(h=>h.swing))
});

test('ten seconds of idle play throttle clock-only updates on the island and during a raid',()=>{
  for(const raid of [false,true]){
    const {a,b,start,host,guest,flush}=team();
    if(raid)start();
    let frames=0,inputs=0,full=0,bytes=0,first=0;
    for(let i=0;i<600;i++){
      const dt=1/60,input={look:{x:0,z:-1}};
      host(dt,{});guest(dt,input);a.g.tick(dt,{});b.g.tick(dt,input);
      for(const body of a.wire){
        const m=JSON.parse(body);
        if(m.type!=='frame')continue;
        first||=Buffer.byteLength(body);bytes+=Buffer.byteLength(body);frames++;
        if(m.full)full++;
        else assert(!m.pack&&!m.supplies&&!m.flags&&!m.enemies)
      }
      inputs+=b.wire.length;
      flush()
    }
    assert(frames>=40&&frames<=55);
    assert(full>=4&&full<=6);
    assert(inputs>=40&&inputs<=55);
    assert(bytes<first*181*.15);
    if(raid){
      assert(Math.abs(a.g.run.seconds-b.g.run.seconds)<.25);
      assert.deepEqual(structuredClone(b.g.run.pack),structuredClone(a.g.coop.cargo))
    }
  }
});

test('continuous movement still sends each 55 ms snapshot and a stop immediately',()=>{
  const {a,b,start,host,guest,flush}=team();
  start();
  let sent=0;
  for(let i=0;i<120;i++){
    a.g.peer.x+=.01;
    host(1/60,{});
    sent+=a.wire.length;
    flush()
  }
  assert.equal(sent,36);
  guest(.06,{x:1});const first=only(b,'input');flush();
  // The same direction now contributes another interval of movement.
  guest(.06,{x:1});const held=only(b,'input');flush();
  assert.equal(held.id,first.id+1);
  assert.deepEqual(held.moves,[[.06,1,0]]);
  guest(.06,{x:0});flush();assert.equal(a.g.remote.x,0)
});

test('in-place changes, cleared lists, missing deltas and floor changes converge',()=>{
  const {a,b,start,host,flush}=team();
  start();
  const h=a.g,v=b.g;
  const frame=()=>{host(.06,{});return only(a,'frame')};
  assert(frame().full);flush();
  const box=h.w.flags.find(i=>h.w.objects[i].kind==='container');
  h.w.objects[box].used=true;frame();flush();
  assert(v.w.objects[box].used);
  h.w.objects[box].used=false;frame();flush();
  assert(!v.w.objects[box].used);
  const visible=v.run.c.enemies;
  assert(visible.length>1);
  const target=h.run.c.enemies.find(e=>e.id===visible[0].id);
  target.hp--;h.run.seconds++;
  const update=frame();
  assert.equal(update.updates.length,1);assert(!update.enemies);
  flush();assert.equal(v.run.c.enemies[0].hp,target.hp);
  target.x+=200;
  assert.equal(frame().enemies.length,visible.length-1);
  flush();assert(!v.run.c.enemies.some(e=>e.id===target.id));
  h.run.c.enemies=[];h.run.c.fx=[{x:h.peer.x,z:h.peer.z,type:'blast'}];
  frame();flush();assert.equal(v.run.c.enemies.length,0);assert.equal(v.run.c.fx.length,1);
  h.run.c.fx.length=0;frame();flush();assert.equal(v.run.c.fx.length,0);
  h.run.signals=1;frame();a.wire.shift();
  h.run.seconds=42;h.run.timer=2;frame();flush();
  assert.notEqual(v.run.seconds,42);
  host(2,{});assert(only(a,'frame').full);flush();
  assert.equal(v.run.signals,1);assert.equal(v.run.seconds,42);
  for(const below of [true,false]){
    h.changeFloor(below);
    assert(frame().full);flush();
    assert.equal(v.run.below,below);assert.equal(v.w.map.id,h.w.map.id)
  }
});

test('backpressure skips superseded positions, retaining taps, releases and ordered actions',()=>{
  const {a,b,start,host,guest,flush}=team();
  start();host(.06,{});flush();
  a.net.backlogged=b.net.backlogged=true;
  guest(.02,{tap:true,jump:true,aim:{x:12,z:8}});
  for(let i=0;i<10;i++){
    a.g.peer.x++;host(.06,{});guest(.06,{x:1})
  }
  assert.equal(a.wire.length+b.wire.length,0);
  b.g.send('closeBox');only(b,'closeBox');flush();
  a.net.backlogged=b.net.backlogged=false;
  host(.01,{});guest(.01,{x:1});
  assert.equal(only(a,'frame').b.x,a.g.peer.x);
  assert(only(b,'input').tap);flush();
  assert(a.g.remote.jump&&a.g.remote.tap);assert.equal(a.g.remote.aim.x,12);
  a.g.tick(1/60,{});assert(!a.g.remote.jump&&!a.g.remote.tap);
  guest(.06,{});assert.equal(only(b,'input').x,0);flush();
  assert(!a.g.remote.jump&&!a.g.remote.tap&&!a.g.remote.x);
  guest(.06,{attack:true});flush();assert(a.g.remote.attack);
  guest(.06,{cancelAttack:true});flush();assert(a.g.remote.cancelAttack&&!a.g.remote.attack)
});

test('a hostile hit interrupts only the struck player and invalidates pending loot requests',()=>{
  const {a,b,start,flush}=team();
  start();
  const h=a.g,v=b.g,c=h.run.c;
  c.enemies=[];
  const box=h.w.objects.find(o=>o.kind==='container'&&!o.needs&&!o.alarm&&o.y===0);
  box.loot={wood:1};
  const at={x:box.x,z:box.z+1,y:0};
  for(const p of [h.p,h.peer,v.p])Object.assign(p,at);
  h.useNearby();v.useNearby();flush();
  assert(h.container&&v.container&&h.coop.searchKey);
  const {key,rev,grid}=v.container;
  const item=grid.items[0];
  const grab=()=>v.send('takeLoot',{op:{action:'take',key,rev,k:item.k,id:item.id,n:1,quick:true}});
  function hit(p){
    c.fx.push({type:'hazard',x:p.x,z:p.z,radius:.2,age:0,life:.03,damage:9});
    h.tick(.02,{})
  }
  h.p.x+=.4;
  const cargo=JSON.stringify(h.coop.cargo);
  hit(h.peer);
  assert(!h.coop.searchKey&&h.container);
  assert.equal(only(a,'interrupt').scene,h.w.map.id);
  grab();flush();
  assert.equal(JSON.stringify(h.coop.cargo),cargo);
  assert.equal(b.menus.at(-1),'');assert(!v.container);
  assert.equal(a.menus.at(-1),'search');
  v.useNearby();flush();
  assert.equal(b.menus.at(-1),'search');
  hit(h.p);flush();
  assert.equal(a.menus.at(-1),'');assert(!h.container);
  assert.equal(b.menus.at(-1),'search');assert(v.container&&h.coop.searchKey)
});

test('a rejected send never advances the baseline or consumes a latched button',()=>{
  const {a,b,start,host,guest,flush}=team();
  start();host(.06,{});
  const first=only(a,'frame');flush();
  const send=a.net.send,sendInput=b.net.send;
  a.net.send=b.net.send=()=>false;
  a.g.run.signals=1;
  host(.06,{});guest(.06,{jump:true});
  assert.equal(a.wire.length+b.wire.length,0);
  a.net.send=send;b.net.send=sendInput;
  host(.06,{});guest(.06,{});
  assert.equal(only(a,'frame').seq,first.seq+1);
  assert(only(b,'input').jump);
  flush();assert.equal(b.g.run.signals,1)
});

test('a visitor sees fresh farm work without replaying the initial fields',()=>{
  const a=tab(),b=tab(),h=a.g,v=b.g,s=h.s;
  s.friends=[{id:s.queue.shift(),job:'farm'}];
  s.plots={'1,1':{x:1,z:1,y:0,plant:null,age:0,water:false},
    '2,1':{x:2,z:1,y:0,plant:'turnip',age:0,water:true}};
  const box={kind:'warehouse',x:-7,z:0,y:0,built:true};
  box.grid=a.ctx.Inventory.insert(a.ctx.Inventory.storeGrid(),{spore:1}).pack;
  s.objects=[box];h.changed(true);
  const {host,flush}=link(a,b);
  v.tick(.02,{});assert.equal(v.fieldJobs.size,0);
  h.tick(.02,{});host(.06,{});flush();v.tick(.02,{});
  assert.equal(v.fieldJobs.size,1);
  assert.equal(v.locals[0].fieldJob.plant,'herb');
  for(let i=0;i<10;i++)v.tick(.02,{});
  assert.equal(v.locals[0].fieldJob.tool,'spore');
  for(let i=0;i<60;i++)v.tick(.02,{});
  assert.equal(v.locals[0].fieldJob.mode,'water');
  for(let i=0;i<60;i++)v.tick(.02,{});
  assert.equal(v.fieldJobs.size,0);
  // Water a player-sown crop without replaying a seed toss or the last visit.
  s.plots['2,1'].water=false;
  h.tick(.02,{});host(.06,{});flush();v.tick(.02,{});
  assert.deepEqual([...v.fieldJobs.keys()],['2,1']);
  assert.equal(v.fieldJobs.get('2,1').sow,false);
  assert.equal(v.fieldJobs.get('2,1').water,true)
});
