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

test('a custom guide retains name, job and phone identity through dress changes, deletion and reload',()=>{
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
  assert.match(g.label(g.find()),/挚友海风/);
  g.useNearby();
  assert.equal(menus.at(-1),'guide');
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

test('the first chapter is driven by play, even if every call goes unanswered',()=>{
  const {g,s,Quests:Q,Phone:P,Maps,menus,storage,Tutorial}=island();
  assert.equal(Tutorial.current(g).id,'gather');
  const first=Q.target(g);
  assert(!Q.claim(g,'first'));
  assert(!Q.claim(g,'settle'));
  assert(!P.connect(s,4));
  const item=g.w.objects.find(o=>o.resource&&o.x===first.x&&o.z===first.z);
  Object.assign(g.p,{x:item.x-1,z:item.z});
  g.interact(item);
  assert.equal(s.harvests,1);
  assert.equal(Q.tracked(s).next.id,'sail');
  assert.equal(Tutorial.current(g).id,'prepare');
  g.start(Maps[0]);assert.equal(menus.at(-1),'gift');assert.equal(s.raids,0);
  assert(P.give(s));assert(!P.give(s));
  const before=structuredClone(s.quests);
  g.start(Maps[0]);assert.equal(P.ringing(s).topic,'landing');
  assert.equal(Q.tracked(s).next.id,'return');
  assert.equal(Tutorial.current(g).id,'search');
  P.tick(s,16,g.run,true);
  assert.equal(P.unread(s),1);
  assert.deepEqual(structuredClone(s.quests),before);
  g.finish(true,'安全撤离');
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

test('callbacks replay the missed topic, call history is capped, and visitors have no phone entry',()=>{
  const {s,g,Phone:P,Maps,storage}=island();
  P.give(s);g.start(Maps[0]);
  assert(P.miss(s));assert(!P.connect(s,4,true));
  const call=P.connect(s,4);
  assert.equal(call.status,'out');assert.equal(call.topic,'landing');
  assert.match(P.message(g,call),/绿色箭头/);
  assert.equal(P.unread(s),0);
  assert(!P.connect(s,2));
  g.run.allies.push({characterId:1,hp:70});
  assert(P.tick(s,11,g.run,true));assert.equal(P.connect(s,4,true).topic,'escort');
  assert(!P.tick(s,11,g.run,true));
  g.finish(true,'安全撤离');
  assert.equal(P.ringing(s).topic,'welcome');assert.equal(P.connect(s,1,true).status,'in');
  assert.equal(P.connect(s,1).status,'out');
  s.day++;assert(P.tick(s,11,null,false));assert.equal(P.connect(s,1,true).topic,'daily');
  for(let i=0;i<30;i++)P.connect(s,4);
  assert.equal(s.phone.calls.length,24);g.save();
  const b=tab(storage);assert.equal(b.g.own.phone.calls.length,24);
  b.g.start(b.ctx.Maps[0]);assert(!b.ctx.Phone.ringing(b.g.own))
});

test('quiet mode is independent of tutorial preferences and a single ringtone serializes new arrivals',()=>{
  const {s,Phone:P,Game}=island();
  s.friends.push({id:1,job:'idle'},{id:s.queue.shift(),job:'idle'});
  P.give(s);s.tutorial.enabled=false;
  P.returned(s,true,[1,2],false);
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

test('co-op uses each player’s own guide and call history',()=>{
  const a=tab(),b=tab();
  a.ctx.Characters.start(a.g,0,2,'杏仁','星铃');
  b.ctx.Characters.start(b.g,0,3,'杏仁','渡鸦');
  a.ctx.Phone.give(a.g.own);
  const {flush}=link(a,b);
  a.g.start(a.ctx.Maps[0]);flush();
  assert(b.ctx.Phone.ready(b.g.own));
  assert(b.ctx.Phone.connect(b.g.own,3,true));
  assert(a.ctx.Phone.ringing(a.g.own));
  a.g.finish(true,'平安归来');flush();
  assert.equal(b.g.own.friends[0].id,3);
  assert.equal(a.g.own.friends[0].id,2);
  assert.equal(a.g.own.phone.calls.at(-1).status,'missed');
  assert.equal(b.g.own.phone.calls.at(-1).status,'in');
});
