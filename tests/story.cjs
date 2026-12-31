'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');

test('first entry resumes on step two and enforces the exclusions in the chooser',()=>{
  const device=storage=>{
    const {ctx,g,storage:local}=tab(storage);
    ctx.Coop(g);
    const input={value:''};
    ctx.Net.auth={};ctx.document={getElementById:id=>id==='castName'?input:{querySelector:()=>null}};
    require('node:vm').runInContext(require('node:fs').readFileSync(require.resolve('../src/story-ui.js'),'utf8'),ctx);
    let page='arrival';
    const ui=ctx.StoryUI(g,{btn:t=>t,ico:()=>'',esc:t=>t,page:()=>page,render(){},notice:assert.fail,
      open(id){page=id;ui.onOpen(id)},depart:()=>g.start(ctx.Maps[0])});
    return {g,ctx,ui,local,input,body:()=>ui.content(page)};
  };
  const a=device();
  assert.match(a.body(),/选择你的角色/);
  a.ui.action('cast','2');a.input.value='暮星';a.ui.action('confirmCast');
  const b=device(a.local);
  assert.match(b.body(),/谁是你的挚友/);
  assert.doesNotMatch(b.body(),/cast:(2|1)"/);
  assert.match(b.body(),/cast:3"/);
  assert.equal(b.ui.action('cast','1'),false);
  b.ui.action('cast','3');b.input.value='渡鸦';b.ui.action('confirmCast');
  assert.match(b.body(),/开始冒险/);
  assert.equal(b.g.own.playerId,null);
  const c=device(b.local);
  assert.match(c.body(),/暮星/);
  c.ui.action('recast');assert.match(c.body(),/谁是你的挚友/);
  c.input.value='渡鸦';c.ui.action('confirmCast');c.ui.action('beginStory');
  assert.equal(c.body(),undefined);
  const title={},body={},frame={style:{}},card={style:{setProperty(){}},offsetWidth:290,offsetHeight:94,dataset:{}};
  let portrait;
  const canvas={getContext:()=>({clearRect(){},drawImage(face){portrait=face}})};
  const box={querySelector:q=>({strong:title,span:body,canvas,aside:card,'.guide-frame':frame})[q]};
  const elements={mentorTip:box,incoming:{hidden:true},boss:{hidden:true},panel:{}};
  Object.assign(c.ctx,{innerWidth:960,innerHeight:640});
  c.ctx.Skins.avatar=skin=>skin;
  c.ctx.document.getElementById=id=>elements[id];
  let x=190;
  c.g.view.guideBounds=()=>({left:x,top:180,width:48,height:39});
  c.ui.update();c.g.t+=45;c.ui.update();
  assert.equal(box.hidden,false);assert.equal(title.textContent,'渡鸦');
  assert.equal(portrait,c.ctx.Characters.face(c.g.own,3));
  assert.match(body.textContent,/WASD/);
  const pos=frame.style.transform;
  x+=35;c.ui.position();assert.notEqual(frame.style.transform,pos);
  c.ui.action('dismissTip');c.ui.update();assert(box.hidden);
  assert(c.g.own.tutorial.seen.includes('gather'));
  assert.equal(c.g.own.playerId,2);
  assert.equal(c.g.own.characters[2].name,'暮星');
  assert.equal(c.g.own.friends[0].id,3);
  assert.equal(c.ctx.Quests.tracked(c.g.own).next.id,'gather');
});

test('key roles cannot be selected, cloned by renaming a JSON, or assigned to a second person',()=>{
  const {ctx:{Characters:C,Game,Skins,World},g}=tab();
  const key=World.herbalist,s=g.own;
  assert.throws(()=>C.start(g,0,1,'我','小芽'));
  assert.throws(()=>C.start(g,1,2,'我','小星'));
  assert.throws(()=>C.start(g,0,0,'我','小星'));
  const copy=structuredClone(Skins.builtins[key]);copy.name='青叶';
  copy.parts.head.reverse();copy.palette.G=copy.palette.G.toUpperCase();
  assert.equal(C.importLook(g,copy,false).look,'bud');
  assert.throws(()=>C.importLook(g,copy,true,copy.name));
  assert.throws(()=>C.dress(g,0,'bud'));
  C.start(g,0,2,'我','小星');
  C.rename(g,key,'青芽');C.dress(g,key,'lagoon');
  C.dress(g,s.playerId,'bud');
  assert.equal(s.story.friend,2);
  assert.deepEqual(Array.from(s.queue),[3]);
  assert(!World.hasHerbalist(s));
  s.friends.unshift({id:key,job:'farm'});
  assert(World.hasHerbalist(s));
  assert.throws(()=>C.start(g,0,3,'我','小鸦'));
  const bad=structuredClone(s);bad.story.friend=key;
  assert.throws(()=>Game.decode(bad),/存档/);
  const duplicate=structuredClone(s);duplicate.characters[key].look='bell';
  assert.throws(()=>Game.decode(duplicate));
  assert.equal(Game.decode(structuredClone(s)).friends[0].job,'farm');
});

test('a custom friend acts like a resident and retains name, job and phone identity through dress changes, deletion and reload',()=>{
  const {ctx:{Characters:C,Phone,Skins},g,storage,menus}=tab();
  const s=g.own;
  const create=(i,color)=>{
    const skin=structuredClone(Skins.builtins[i]);skin.palette.G=color;
    return C.importLook(g,skin,false).look
  };
  const player=create(2,'#345678'),guide=create(3,'#123456');
  C.start(g,player,guide,'阿海','海风');
  const id=s.story.friend;
  assert(!s.queue.includes(id));
  g.tick(.1,{});
  assert.equal(g.find()?.worker,0);
  assert(g.locals[0].goal);
  assert.match(g.label(g.find()),/交谈 · 海风/);
  g.useNearby();
  assert.equal(menus.at(-1),'meet');
  assert(g.renameResident(id,'回声'));
  g.action('worker',0,'farm');
  Phone.give(s);Phone.connect(s,id);
  s.friends.unshift({id:1,job:'idle'});
  assert.throws(()=>C.removeLook(g,guide));
  C.dress(g,id,'peach');C.removeLook(g,guide);
  assert.throws(()=>C.dress(g,s.playerId,'peach'));
  const h=tab(storage).g;
  const f=C.resident(h.own,h.own.story.friend);
  assert.equal(h.own.phone.calls[0].who,id);
  assert.equal(h.residentName(f.id),'回声');
  assert.equal(h.skin(f.id).name,'桃花雨');
  assert.equal(f.job,'farm');
});

test('v1 islands are ignored and failed saves leave all assignments intact',()=>{
  const old=JSON.stringify({version:1,coins:999999});
  const {ctx:{Characters:C,Game},g}=tab(new Map([['tidehaven.island.v1',old]]));
  assert.equal(g.own.version,2);
  assert.notEqual(g.own.coins,999999);
  assert.throws(()=>Game.decode(JSON.parse(old)));
  const before=structuredClone(g.own);
  g.save=()=>false;
  assert.throws(()=>C.start(g,0,4,'我','挚友'));
  assert.throws(()=>C.dress(g,1,'peach'));
  assert.deepEqual(structuredClone(g.own),before);
});

function island(){
  const a=tab(),s=a.g.own;
  a.ctx.Characters.start(a.g,0,4,'杏仁','小满');
  return {...a,s,...a.ctx}
}

test('skin gestures update in place, survive reload and cancel on movement',()=>{
  const {g,s,Skins,Characters:C,storage}=island();
  const actions=[{name:'问好',duration:1,frames:[{t:0},{t:.4,head:[0,0,1,0,-20,0]},{t:1}]}];
  const skin=Skins.parse(JSON.stringify({...g.mySkin,actions}));
  assert(C.importLook(g,skin,false).existing);
  assert.equal(Skins.builtins[0].actions,undefined);
  assert.equal(g.mySkin.actions[0].name,'问好');
  assert(!g.playGesture('不存在'));assert(g.playGesture('问好'));
  g.tick(.04,{});assert(g.p.gesture.time>0);
  g.tick(.04,{x:1,z:0});assert(!g.p.gesture);
  const m=structuredClone(skin);m.palette.G='#123456';
  const {look}=C.importLook(g,m,false);
  C.dress(g,4,look);
  const job=s.friends[0].job;
  m.actions[0].name='欢呼';
  assert(C.importLook(g,m,false).existing);
  assert.equal(Object.keys(s.appearances).length,1);
  const b=tab(storage);
  assert.equal(b.g.mySkin.actions[0].name,'问好');
  assert.equal(b.g.skin(4).actions[0].name,'欢呼');
  assert.equal(b.g.own.characters[4].name,'小满');
  assert.equal(b.g.own.friends[0].job,job);
  C.importLook(g,{...skin,actions:[]},false);
  assert(!g.playGesture('问好'));assert(g.playGesture('挥手'));
  for(let i=0;i<45;i++)g.tick(.04,{});
  assert(!g.p.gesture)
});

test('tutorial points to real controls and supports quest and step speakers',()=>{
  const {g,s,Tutorial:T,Quests:Q,Phone:P,Maps}=island();
  const target=(page,visited={},near)=>T.current(g,page,near,visited)?.target;
  const first=Q.tracked(s);
  assert.equal(T.speaker(s,first).id,s.story.friend);
  first.guide=1;
  assert.equal(T.speaker(s,first).id,1);
  assert.equal(T.speaker(s,first,{guide:0}).id,0);
  assert.equal(target('',{},{resource:true}),'interact');
  s.harvests++;
  assert.equal(target(''),'#portrait');
  assert.equal(target('bag'),'.pack-item.piece-sword');
  assert.equal(target('bag',{equip:true}),'[data-go="pack:mount-main"]');
  assert.equal(target('',{bag:true}),'#sail');
  assert.equal(target('sail',{route:true}),'.depart:enabled');
  assert.equal(target('gift'),'[data-go="takePhone"]');
  assert(!target('settings'));
  P.give(s);g.start(Maps[0]);
  assert.equal(target(''),'#mini');assert.equal(target('map'),'#atlas');
  assert.equal(target('',{map:true}),'container');
  assert.equal(target('',{},{kind:'container'}),'interact');
  assert.equal(target('search'),'[data-go="pack:takeAll"]:enabled');
  assert.equal(T.current(g,'',{kind:'exit'}).id,'exit');
  g.finish(true,'安全撤离');
  assert.equal(target('quests'),'[data-go="claimQuest:first"]');
  assert(Q.claim(g,'first'));assert.equal(target('quests'),'[data-go="questGo:settle"]');
  assert.match(target('house'),/job-choices/);
  s.tutorial.enabled=false;assert(!target('house'));
  assert(T.valid(s.tutorial))
});

test('guide cards stay on screen and outside the indicated control',()=>{
  const {Tutorial:T}=island();
  for(const [W,H,w,h] of [[390,844,252,94],[740,360,252,84],[1280,780,306,96]]){
    for(const left of [6,W/2-32,W-70])for(const top of [6,H/2-23,H-52]){
      const a=T.layout({left,top,width:64,height:46},w,h,W,H);
      assert(a.left>=0&&a.top>=0&&a.left+w<=W&&a.top+h<=H);
      assert(a.left>=a.l+a.w||a.left+w<=a.l||a.top>=a.t+a.h||a.top+h<=a.t)
    }
  }
});

test('the first chapter is driven by play, without tutorial calls',()=>{
  const {g,s,Quests:Q,Phone:P,Maps,menus,storage,Tutorial}=island();
  assert.equal(Tutorial.current(g).id,'gather');
  const first=Q.target(g);
  assert(!Q.claim(g,'first'));
  assert(!Q.claim(g,'settle'));
  assert(!P.connect(s,4));
  const item=g.w.objects.find(o=>o.resource&&o.x===first.x&&o.z===first.z);
  Object.assign(g.p,{x:item.x-1,z:item.z});
  g.interact(item);
  assert.equal(s.harvests,0);
  assert.equal(Q.tracked(s).next.id,'gather');
  g.tick(g.task.duration,{holdWork:true});
  assert.equal(s.harvests,1);
  assert.equal(Q.tracked(s).next.id,'sail');
  assert.equal(Tutorial.current(g).id,'prepare');
  g.start(Maps[0]);assert.equal(menus.at(-1),'gift');assert.equal(s.raids,0);
  assert(P.give(s));assert(!P.give(s));
  const before=structuredClone(s.quests);
  g.start(Maps[0]);assert(!P.ringing(s));
  assert.equal(Q.tracked(s).next.id,'return');
  assert.equal(Tutorial.current(g).id,'search');
  assert(!P.tick(s,16,g.run));
  assert.equal(P.unread(s),0);
  assert.deepEqual(structuredClone(s.quests),before);
  g.finish(true,'安全撤离');
  assert.equal(P.ringing(s).topic,'home');
  assert(P.tick(s,16,null));assert.equal(P.unread(s),1);
  assert(Q.tracked(s).done);
  assert(!Q.list(s)[1].locked);
  assert(Q.list(s)[2].locked);
  const calls=structuredClone(s.phone);
  const save=g.save;g.save=()=>false;
  assert.equal(Q.claim(g,'first'),false);assert.equal(s.coins,0);assert.equal(s.quests.track,'first');
  g.save=save;
  assert(Q.claim(g,'first'));assert(!Q.claim(g,'first'));assert.equal(s.coins,30);
  assert.equal(s.quests.track,'settle');
  assert.deepEqual(structuredClone(s.phone),calls);
  const other=tab(storage);
  assert.equal(other.g.own.coins,30);
  assert(!other.ctx.Quests.claim(other.g,'first'));
  assert.equal(other.ctx.Phone.unread(other.g.own),1)
});

test('earlier work counts after unlock, route progress survives failure and a cargo reward requires a successful trip',()=>{
  const {g,s,Phone:P,Quests:Q,Maps}=island();
  s.tutorial.enabled=false;
  g.action('worker',0,'farm');g.action('worker',0,'idle');
  assert(s.quests.worked);
  s.crops=3;s.level=1;
  assert(Q.list(s).find(t=>t.id==='fields').done);
  assert(!Q.claim(g,'settle'));
  P.give(s);
  g.start(Maps[0]);assert(!P.ringing(s));
  g.changeFloor(true);assert(Q.list(s).find(t=>t.id==='cave').done);
  g.run.loot.wood=4;g.finish(false,'失利');
  assert.equal(s.quests.cargo,0);assert(!Q.tracked(s).done);
  g.start(Maps[1]);g.run.loot.stone=4;g.finish(true,'安全撤离');
  assert.equal(s.quests.cargo,4);assert(Q.claim(g,'cargo'));
  assert.equal(Q.tracked(s).next.id,'gather');
  s.harvests++;
  assert(Q.list(s)[1].done);assert(!Q.list(s)[2].locked);
  assert.equal(Q.list(s)[2].next.id,'snowpost');
  g.start(Maps[0]);g.finish(true,'安全撤离');
  assert(Q.list(s)[2].done)
});

test('lighthouse quest tracks either island and keeps the optional pages separate',()=>{
  const {g,s,Phone:P,Quests:Q,Maps,Game}=island();
  P.give(s);s.quests.track='lostRoute';
  const pages=()=>Q.list(s).find(t=>t.id==='missingPages');
  assert(!pages());
  g.start(Maps[1]);assert.equal(Q.objective(g,Q.tracked(s)).id,'tideport');
  g.run.loot.quarantineLog=1;g.finish(false,'失利');assert(!pages());
  g.start(Maps[1]);g.run.loot.quarantineLog=1;g.finish(true,'安全撤离');
  assert(pages().done);assert.equal(Q.tracked(s).completed,0);
  g.start(Maps[1]);g.changeFloor(true);
  assert.equal(Q.target(g).point.kind,'console');
  g.run.loot.portLog=1;
  assert.equal(Q.objective(g,Q.tracked(s)).id,'return');
  assert.equal(Q.target(g).point.kind,'lift');
  g.finish(true,'安全撤离');g.action('chartRoute','portLog');
  assert.equal(Q.tracked(s).completed,1);
  assert(g.award({weatherLog:1}));
  assert.equal(Q.target(g).point.kind,'tower');
  g.action('chartRoute','weatherLog');
  assert(Q.tracked(s).done);assert(Q.claim(g,'lostRoute'));
  assert(!Q.claim(g,'lostRoute'));assert(Q.claim(g,'missingPages'));
  const saved=Game.decode(structuredClone(s));
  assert(saved.quests.pages&&saved.quests.claimed.includes('lostRoute'))
});

test('legacy tutorial calls retire on load without dropping social calls or quest progress',()=>{
  const {s,Game,Phone:P}=island();P.give(s);
  s.phone.calls.push({who:4,topic:'landing',day:1,status:'ring',left:9},{who:4,topic:'retry',day:1,status:'missed',unread:true});
  s.phone.queue.push({who:4,topic:'escort'},{who:4,topic:'underground'},{who:4,topic:'daily'});
  const saved=Game.decode(structuredClone(s));
  assert(!P.ringing(saved));assert.equal(saved.phone.calls.length,2);
  assert.equal(P.connect(saved,4).topic,'chat');
  assert(P.tick(saved,11,null));assert.equal(P.ringing(saved).topic,'daily');
  assert.deepEqual(structuredClone(saved.quests),structuredClone(s.quests));
});

test('underground trips and failed raids trigger the right guide steps',()=>{
  const {s,g,Maps,Phone:P,Tutorial}=island();P.give(s);s.harvests=1;
  g.start(Maps[0]);g.changeFloor(true);
  assert.equal(Tutorial.current(g).id,'underground');assert(!P.tick(s,11,g.run));
  g.finish(false,'失利');assert.equal(Tutorial.current(g).id,'retry');
  assert(!P.ringing(s));assert.equal(s.phone.queue.length,0);
});

test('callbacks replay the missed topic, call history is capped, and visitors have no phone entry',()=>{
  const {s,g,Phone:P,Maps,storage}=island();
  P.give(s);s.day++;assert(P.tick(s,1,null));
  assert(P.miss(s));assert(!P.connect(s,4,true));
  const call=P.connect(s,4);
  assert.equal(call.status,'out');assert.equal(call.topic,'daily');
  assert.match(P.message(g,call),/位居民/);
  assert.equal(P.unread(s),0);
  assert(!P.connect(s,2));
  g.start(Maps[0]);g.run.allies.push({characterId:1,hp:70});
  assert(!P.tick(s,11,g.run));assert(!P.ringing(s));
  g.finish(true,'安全撤离');
  assert.equal(P.ringing(s).topic,'welcome');assert.equal(P.connect(s,1,true).status,'in');
  assert.equal(P.connect(s,1).status,'out');
  s.day++;assert(P.tick(s,11,null));assert.equal(P.connect(s,P.ringing(s).who,true).topic,'daily');
  for(let i=0;i<30;i++)P.connect(s,4);
  assert.equal(s.phone.calls.length,24);g.save();
  const b=tab(storage);assert.equal(b.g.own.phone.calls.length,24);
  b.g.start(b.ctx.Maps[0]);assert(!b.ctx.Phone.ringing(b.g.own))
});

test('quiet mode is independent of tutorial preferences and a single ringtone serializes new arrivals',()=>{
  const {s,Phone:P,Game}=island();
  s.friends.push({id:1,job:'idle'},{id:s.queue.shift(),job:'idle'});
  P.give(s);s.tutorial.enabled=false;
  P.returned(s,true,[1,2]);
  assert.equal(P.ringing(s).who,1);assert.equal(s.phone.queue[0].who,2);
  assert(P.connect(s,1,true));assert(!P.tick(s,5,null,false));
  assert(P.tick(s,5,null,false));assert.equal(P.ringing(s).who,2);
  P.silence(s);assert(!P.ringing(s));assert.equal(P.unread(s),1);
  s.day++;P.tick(s,11,null,false);assert.equal(P.unread(s),2);
  assert(!s.tutorial.enabled);assert(s.phone.quiet);
  const bad=structuredClone(s);bad.phone.calls[0].who=s.playerId;
  assert.throws(()=>Game.decode(bad));
  const q=structuredClone(s);q.quests.claimed=['cargo','cargo'];
  assert.throws(()=>Game.decode(q))
});

test('co-op uses each player’s own residents and call history',()=>{
  const a=tab(),b=tab();
  a.ctx.Characters.start(a.g,0,2,'杏仁','星铃');
  b.ctx.Characters.start(b.g,0,3,'杏仁','渡鸦');
  a.ctx.Phone.give(a.g.own);
  const {flush}=link(a,b);
  a.g.start(a.ctx.Maps[0]);flush();
  assert(b.ctx.Phone.ready(b.g.own));
  assert(!b.ctx.Phone.ringing(b.g.own));assert(!a.ctx.Phone.ringing(a.g.own));
  assert(b.ctx.Phone.connect(b.g.own,3));
  a.g.finish(true,'平安归来');flush();
  assert.equal(b.g.own.friends[0].id,3);
  assert.equal(a.g.own.friends[0].id,2);
  assert.equal(a.ctx.Phone.ringing(a.g.own).who,2);
  assert.equal(b.g.own.phone.calls.at(-1).status,'out');
  assert.equal(b.g.own.phone.calls.at(-1).who,3);
});
