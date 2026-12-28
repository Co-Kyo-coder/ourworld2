'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tab,link}=require('./coop-fixture.cjs');
const research=require('./route-research.cjs');
const maps=global.Maps=require('./routes-fixture.cjs');
const {island,saves}=require('./game-fixture.cjs').install({persist:true});

function stand(g,{x,y,z},dx=0,dz=0){
  Object.assign(g.p,{x:x+dx,y,z:z+dz})
}

test('each field paper can be read once and is then available only in the memoir',()=>{
  const ids=new Set();
  for(const m of maps){
    const g=island(),opened=[];
    g.menu=(id,p)=>{if(id==='paper')opened.push(p)};
    research(g,m);g.start(m);
    for(const level of [m,m.basement].filter(Boolean)){
      if(level!==m)g.changeFloor(true);
      assert(g.w.papers.length,level.name);
      const pack=structuredClone(g.run.pack),loot=structuredClone(g.run.loot);
      for(const o of g.w.papers){
        assert(!ids.has(o.id),o.id);ids.add(o.id);
        assert.doesNotMatch(o.text+(o.note||''),/深渊之母|原海|母源|锚点|封印|小满/);
        if(o.text.includes('\t')){
          const [head,...rows]=o.text.split('\n').map(line=>line.split('\t'));
          assert(head.length>1&&rows.length&&rows.every(row=>row.length===head.length&&row.every(Boolean)),o.id)
        }
        stand(g,o);
        assert(!g.w.deckSolid(o.x,o.z,o.y),o.id);
        assert.equal(g.w.footing(g.p,o.x,o.z),o.y,o.id);
        for(const minute of [720,0]){
          g.s.minute=minute;
          assert([[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dz])=>{
            stand(g,o,dx,dz);
            return g.w.footing(g.p,g.p.x,g.p.z)===o.y&&g.find()===o
          }),o.id+' at '+minute)
        }
        assert.match(g.interaction(o).text,/^阅读/);
        g.useNearby();
        assert.equal(opened.at(-1),o,o.id);
        assert(World.hasReadPaper(g.own,o));
        assert(!g.nearbyTargets().includes(o));
        assert(g.w.papers.includes(o),'a personal read must not delete the original')
      }
      assert.deepEqual(g.run.pack,pack);
      assert.deepEqual(g.run.loot,loot)
    }
  }
  assert.equal(ids.size,39)
});

test('each sign has a title and can still be read in daylight or at night',()=>{
  for(const m of maps){
    const g=island();
    research(g,m);g.start(m);
    for(const level of [m,m.basement].filter(Boolean)){
      if(level!==m)g.changeFloor(true);
      for(const o of g.w.objects.filter(entry=>entry.kind==='sign')){
        assert(o.name?.trim()&&o.text.trim(),level.name+' '+o.x+','+o.z);
        assert.doesNotMatch(o.text,/的入口在左侧|按 F|路线已记录/);
        for(const minute of [720,0]){
          g.s.minute=minute;
          assert([[0,1],[0,-1],[1,0],[-1,0],[0,0]].some(([dx,dz])=>{
            stand(g,o,dx,dz);
            const {x,y,z}=g.p;
            return g.w.footing(g.p,x,z)===y&&!g.w.deckSolid(x,z,y)&&g.find()===o
          }),o.name+' at '+minute)
        }
      }
    }
  }
});

test('signs show their own directions on either client without changing shared progress',()=>{
  const a=tab(),b=tab(),team=link(a,b);
  a.g.start(a.ctx.Maps[0]);team.flush();
  const shared=a.g.w.objects.find(o=>o.kind==='sign'&&o.name==='白帆湾地面站');
  const index=a.g.w.objects.indexOf(shared);
  assert.match(shared.text,/西侧.+急救箱\n.+东侧.+弹药/);
  const before=structuredClone(shared);
  for(const [player,other] of [[b,a],[a,b]]){
    const {g}=player,o=g.w.objects[index],shown=[];
    g.menu=(id,item)=>shown.push([id,item]);
    stand(g,o);assert.equal(g.find(),o);
    const messages=other.notices.length;
    g.useNearby();team.flush();
    assert.deepEqual(shown,[['sign',o]]);
    assert.equal(other.notices.length,messages);
    assert.equal(g.find(),o);
    assert.deepEqual(structuredClone(shared),before);
    assert(!g.inputLocked);
    assert(!g.own.readPapers.length)
  }
});

test('a letter and a field record survive a failed trip and reload as private ids only',()=>{
  const g=island(),letter=g.w.papers[0];
  stand(g,letter,0,-1);assert.equal(g.find(),letter);
  g.useNearby();g.useNearby();
  g.start(maps[0]);
  const page=g.w.papers[0];
  stand(g,page);g.useNearby();g.useNearby();
  g.finish(false,'返航');
  const h=Game.create();
  assert.deepEqual(h.own.readPapers,[letter.id,page.id]);
  stand(h,letter);assert(!h.nearbyTargets().some(o=>o.kind==='paper'));
  h.start(maps[0]);stand(h,page);
  assert(!h.nearbyTargets().some(o=>o.kind==='paper'));
  const unread=h.w.papers[1];
  stand(h,unread);assert.equal(h.find(),unread);
  assert(!saves.get(Game.SAVE).includes(page.name))
});

test('the reader cannot reach through an intervening wall or another storey',()=>{
  const g=island(),m=maps.find(m=>m.papers.some(p=>p.y===3));
  research(g,m);g.start(m);
  const page=g.w.papers.find(p=>p.y===3);
  stand(g,page);assert(g.nearbyTargets().includes(page));
  g.p.y=0;assert(!g.nearbyTargets().includes(page));
  stand(g,page,0,1);
  g.w.deckSolid=(_x,z)=>Math.abs(z-page.z-.5)<.1;
  assert(!g.nearbyTargets().includes(page))
});

test('guests read locally without opening a sheet for the host or consuming a shared item',()=>{
  const a=tab(),b=tab(),team=link(a,b);
  a.g.start(a.ctx.Maps[0]);team.flush();
  const page=b.g.w.papers[0];
  stand(b.g,page);b.g.useNearby();team.flush();
  assert.equal(b.menus.at(-1),'paper');
  assert.deepEqual([...b.g.own.readPapers],[page.id]);
  assert(!b.g.nearbyTargets().includes(page));
  Object.assign(a.g.peer,{x:page.x,y:page.y,z:page.z});
  assert(!a.g.nearbyTargets(a.g.peer).some(o=>o.kind==='paper'));
  a.g.interact(null,true,'paper:'+page.id);
  assert(!a.menus.includes('paper'));
  assert(!a.g.own.readPapers?.length);
  stand(a.g,page);a.g.useNearby();
  assert.equal(a.menus.at(-1),'paper')
});
