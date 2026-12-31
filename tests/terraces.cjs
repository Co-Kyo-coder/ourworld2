'use strict';
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();
const maps=require('./routes-fixture.cjs');
for(const map of maps)for(const below of map.basement?[false,true]:[false]){
  const g=Game.create();
  require('./route-research.cjs')(g,map);
  g.start(map);
  if(below)g.changeFloor(true);
  g.run.c.enemies=[];
  const {w,p}=g,m=w.map;
  for(const o of w.objects)if(o.kind==='door')o.open=true;
  assert.deepEqual(new Set(m.inclines.map(f=>f.kind)),new Set(['nursery','millvale'].includes(m.id)?[]:['stairs','ramp']));
  for(const h of w.houses){
    const base=w.heightAt(h.x,h.z);
    if(h.loft||h.decks)assert.equal(base,0);
    for(let j=-h.d;j<=h.d;j++)for(let i=-h.w;i<=h.w;i++)
      assert.equal(w.heightAt(h.x+i,h.z+j),base,h.name)
  }
  for(const {x,z,dx,dz,width,length,low,high} of m.inclines){
    const id=[m.id,x,z].join();
    for(let j=-Math.floor(width/2);j<width/2;j++){
      const at=i=>({x:x+i*dx-j*dz,z:z+i*dz+j*dx});
      let last=at(-1);
      for(let i=0;i<=length;i++){
        const q=at(i);
        assert(!w.solid(q.x,q.z)&&!w.solid(last.x,last.z),id);
        assert(w.connected(last.x,last.z,q.x,q.z),id);
        assert(w.connected(q.x,q.z,last.x,last.z),id);
        last=q
      }
    }
    // Move through both ends in the live simulation without jumping.
    for(const dir of [1,-1]){
      const i=dir>0?-1:length;
      Object.assign(p,{x:x+i*dx,z:z+i*dz,y:dir>0?low:high,lift:0,vy:0});
      for(let n=0;n<Math.round((length+1)*30/3.95);n++){
        const prev=p.y;
        g.tick(1/30,{x:dir*dx,z:dir*dz});
        assert(p.lift===0&&p.vy===0&&Math.abs(p.y-prev)<.14,id);
        assert.equal(p.y,w.heightAt(p.x,p.z),id);
      }
      assert.equal(p.y,dir>0?high:low,id)
    }
  }
  console.log(m.name,m.inclines.length,'flights traversed both ways');
}
// Walk out of the port authority and onto the liner, then retrace the same
// lane without a jump or teleport. Check both edges as well as the centre.
{
  const g=Game.create();g.start(maps.find(m=>m.id==='tideport'));
  const {w,p,run}=g;
  run.c.enemies=[];
  const hall=w.houses.find(h=>h.name==='港务大楼');
  const gate=hall.z+hall.d,deck=w.map.liner.z-7;
  for(const x of [hall.x-1,hall.x,hall.x+1]){
    assert.equal(w.heightAt(x,gate+1),4);
    assert.equal(w.tile(x,gate+2).incline?.run.kind,'stairs');
    assert.equal(w.tile(x,gate+6).kind,'gangway');
    assert.equal(w.heightAt(x,gate+6),0);
    Object.assign(p,{x,z:gate-1,y:4,lift:0,vy:0});
    for(const dir of [1,-1]){
      const goal=dir>0?deck:gate-1;
      for(let n=0;n<300&&(goal-p.z)*dir>.04;n++){
        const prev=p.y;
        g.tick(1/60,{x:0,z:dir});
        assert(p.lift===0&&p.vy===0&&Math.abs(p.y-prev)<.08);
        assert.equal(p.y,w.heightAt(p.x,p.z))
      }
      assert(Math.abs(p.z-goal)<.1,'port authority stair lane '+x);
      assert.equal(p.y,dir>0?0:4)
    }
  }
}
// Start directly across a retaining wall. Followers must use the nearby
// stairs instead of walking through the cliff or taking a permanent detour.
{
  const g=Game.create();g.start(maps[1]);
  const {p,w,run}=g;
  run.c.enemies=[];
  Object.assign(p,{x:116,z:173,y:2});
  const ally={...p,x:116,z:178,y:0,hp:70};
  run.allies=[ally];
  let climbed=false;
  for(let n=0;n<300;n++){
    const y=ally.y;
    g.tick(1/60,{});
    if(ally.y>0&&ally.y<2)climbed=true;
    assert(Math.abs(ally.y-y)<.1);
    assert.equal(ally.y,w.heightAt(ally.x,ally.z))
  }
  assert(climbed&&World.dist(p,ally)<1);
  run.allies=[];
  p.inv=12;
  const enemy=Combat.spawn(run.c,116,178,'hound');
  enemy.alert=12;
  let height=0;
  for(let n=0;n<350;n++){
    g.tick(1/60,{});
    const y=w.heightAt(enemy.x,enemy.z);
    assert(Math.abs(y-height)<.1);
    height=y
  }
  assert(height===2&&World.dist(p,enemy)<1.5)
}
