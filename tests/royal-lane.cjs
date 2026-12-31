'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./game-fixture.cjs').install();

function cast(solid=()=>false,hz=60){
  const c=Combat.create({id:'arena',w:40,h:40});
  const king=Combat.spawn(c,12,12,'goldLord');
  king.cooldown=0;
  const p={x:12,z:17,dx:0,dz:-1,hp:1000,maxHp:1000,inv:0};
  const env={solid,player:p,weapon:'unarmed',bag:{},sound(){},notify(){},drop(){}};
  const step=()=>{
    for(const a of [p,env.partner?.player])if(a)a.inv=Math.max(0,a.inv-1/hz);
    Combat.step(c,1/hz,env)
  };
  for(let i=0;i<hz&&!king.charge;i++)step();
  const q=king.charge;
  assert.equal(q.skill,'goldDrive');
  function release(){
    for(let i=0;i<2*hz&&king.charge;i++)step();
    assert(king.rush)
  }
  return {p,king,q,step,release,c,env}
}

const launches=[0,.76,1.54],flights=[.62,.62,.76],takeoffTime=2.76;
test('each echo punches once and stays at its mark until the slam, even in phase two',()=>{
  for(const hz of [30,60,120])for(const fast of [false,true]){
    const {p,king,q,step,release,c,env}=cast(undefined,hz);
    king.enraged=fast;
    const scale=fast?.9:1;
    release();
    const rush=king.rush,launched=c.clock;
    const tracks=[[],[],[]],impacts=new Set(),losses=[];
    for(let i=0;i<Math.ceil(hz*takeoffTime*scale);i++){
      const hits=rush.hit.map(h=>h.length);
      const hp=p.hp;
      step();
      if(hp!==p.hp)losses.push(hp-p.hp);
      for(const f of c.fx)if(f.skill==='goldDrive'&&f.cue==='royalImpact')impacts.add(f);
      // Replay the transmitted pose without any reference to the local player.
      Combat.royalEchoes(JSON.parse(JSON.stringify(king)),()=>false,g=>tracks[g.echo-1].push(g));
      for(const [index,prev] of hits.entries())if(rush.hit[index].length>prev){
        const hit=tracks[index].at(-1);
        assert(hit.progress>.98&&Math.abs(hit.lift-.08)<1e-6);
        assert(Math.hypot(hit.fist.x-p.x,hit.fist.z-p.z)<.21)
      }
    }
    for(const [i,path] of tracks.entries()){
      const hit=path.find(g=>g.travel===1),side=i===1?1:-1;
      assert(hit&&hit.progress===1);
      assert(path.some(g=>g.progress===0&&g.travel>0));
      assert(path.some(g=>g.progress>0&&g.progress<1&&g.travel<1));
      assert(path.some(g=>g.echoRecoil>0));
      const held=(takeoffTime-launches[i]-flights[i])*scale;
      assert(Math.abs(path.filter(g=>g.travel===1).length/hz-held)<=2/hz);
      assert(path.some(g=>side*(g.x-hit.x)>.2),'arc must turn back in');
      assert(side*(hit.x-12)>1);
      assert(Math.hypot(hit.fist.x-p.x,hit.fist.z-p.z)<1e-6);
      assert(Math.abs(Math.hypot(hit.x-p.x,hit.z-p.z)-2.35)<1e-6);
      assert(Math.hypot(hit.x+2.35*hit.dx-p.x,hit.z+2.35*hit.dz-p.z)<1e-6)
    }
    assert.deepEqual([...impacts].map(f=>f.echo),[1,2,3]);
    for(const [i,f] of [...impacts].entries()){
      assert(Math.hypot(f.x-p.x,f.z-p.z)<1e-6);
      assert(Math.abs(f.at-launched-(launches[i]+flights[i])*scale)<1/hz+1e-6)
    }
    assert.deepEqual(rush.hit,[[0],[0],[0]]);
    assert.deepEqual(losses,[6,6,8]);
    const fixed=tracks.map(path=>path.at(-1)),opacity=fixed.map(g=>g.opacity);
    for(let i=0;king.rush&&i<hz*2;i++){
      const visible=[];
      Combat.royalEchoes(king,env.solid,g=>{
        const mark=fixed[g.echo-1];
        assert(g.opacity>=0&&g.opacity<=opacity[g.echo-1]+1e-8);
        if(i===0)assert(g.opacity>.26&&g.opacity<.4);
        if(i/hz>.6)assert(g.opacity<mark.opacity*.76);
        opacity[g.echo-1]=g.opacity;
        assert.equal(g.x,mark.x);assert.equal(g.z,mark.z);
        assert.deepEqual(g.fist,mark.fist);
        visible.push(g.echo)
      });
      assert.deepEqual(visible,[1,2,3]);
      assert.equal(p.hp,980);
      step()
    }
    assert(opacity.every(v=>v<.004),'all three echoes fade before contact');
    assert(!king.rush&&c.fx.some(f=>f.skill==='goldSlam'));
    Combat.royalEchoes(king,env.solid,()=>assert.fail('no echo after touchdown'));
    assert(Math.abs(king.z-(12+q.distance))<.001)
  }
});

test('a wall or cliff across one bow clips its tell, flight and hits independently',()=>{
  for(const obstruction of ['wall','cliff','closed during wind-up']){
    let blocked=obstruction!=='closed during wind-up';
    const solid=x=>blocked&&obstruction!=='cliff'&&x<=9.9;
    if(obstruction==='cliff')solid.connected=(x,z,u)=>!(x>9.9&&u<=9.9);
    const {king,step,release,c}=cast(solid);
    blocked=true;
    let left=12,right=12;
    Combat.drawRoyalFloor({save(){},restore(){},fillRect(){}},c,(x,z)=>{
      left=Math.min(left,x);right=Math.max(right,x);return [x,z]
    },solid,()=>true,false);
    assert(left>9.9&&left<11&&right<14,'only the first approach is marked');
    release();
    const rush=king.rush;
    for(let i=0;i<Math.ceil(60*takeoffTime);i++){
      Combat.royalEchoes(king,solid,g=>assert(g.x>9.9&&g.fist.x>9.9));
      step()
    }
    assert(rush.echoEnds[0]<1);
    assert.deepEqual(rush.hit,[[],[0],[0]])
  }
});

test('each echo commits independently, then the slam follows a retreat up to the arena boundary',()=>{
  for(const hz of [30,60,120]){
    const {p,king,q,step,release}=cast(undefined,hz);
    release();
    const rush=king.rush;
    let frame=0;
    const until=seconds=>{while(frame/hz<seconds){step();frame++}};
    for(const [i,start] of launches.entries()){
      until(start+.06);
      assert.equal(rush.echoes.length,i+1);
      const birth=rush.echoes[i];
      assert(Math.hypot(birth.x-p.x,birth.z-p.z)<1e-6);
      p.z+=.7;
      until(start+flights[i]*.65);
      const {tx,tz}=rush.echoes[i];
      assert(tz>birth.z+.1&&tz<=p.z+1e-6);
      p.z+=2.3;
      until(start+flights[i]+.05);
      assert.equal(rush.echoes[i].tz,tz);
      let hit;
      Combat.royalEchoes(king,()=>false,g=>{
        if(g.echo===i+1)hit=g
      });
      assert(hit&&hit.progress===1&&Math.hypot(hit.fist.x-tx,hit.fist.z-tz)<1e-6)
    }
    assert.deepEqual(rush.hit,[[],[],[]]);
    until(takeoffTime+1.2);
    assert.equal(king.x,12);
    assert(king.z>20.98&&king.z<=21);
    assert.equal(p.hp,1000)
  }
});

test('an echo keeps its last sighted target behind cover',()=>{
  const {p,king,step,release}=cast(x=>x>13.5&&x<14.5);
  release();
  p.x+=.5;
  for(let i=0;i<10;i++)step();
  const {tx,tz}=king.rush.echoes[0];
  assert(tx>12);
  p.x=16;
  for(let i=0;i<30;i++)step();
  const aim=king.rush.echoes[0];
  assert.equal(aim.tx,tx);assert.equal(aim.tz,tz);
  assert.equal(p.hp,1000)
});

test('an off-axis target on the first curved flank is swept even between long ticks',()=>{
  for(const hz of [5,30,120]){
    const {p,king,step,release,env}=cast(undefined,hz);
    release();
    const other={...p,x:9.5,z:13.5};
    env.partner={...env,player:other};
    for(let i=0;i<hz*.7;i++)step();
    assert.deepEqual(king.rush.hit[0].slice().sort(),[0,1]);
    assert.equal(other.hp,994)
  }
});

test('the king reaches the seal in .40s, draws back for .48s and strikes after a .26s drop',()=>{
  for(const hz of [30,60,100,120])for(const fast of [false,true]){
    const {king,step,release,c,q,p}=cast(undefined,hz);
    king.enraged=fast;
    p.x+=4.6;
    release();
    const {x,z}=king,takeoff=takeoffTime*(fast?.9:1);
    p.inv=takeoff;
    let i=0;
    for(;i<5*hz&&king.rush;i++){
      const air=Math.round((i/hz-takeoff)*1000)/1000,pose=Combat.royalJump(king.rush);
      if(air<0)assert.equal(pose.t,0);
      if(air>0&&air<.4)assert(pose.height>0&&pose.height<5.1);
      if(pose.t<.08)assert.equal(king.z,z);
      if(air>.4&&air<.88){
        assert(pose.height>5&&!pose.fall);
        if(air<.45)assert(pose.overhead<.5);
        if(air>.8)assert(pose.overhead>.9);
        // Enter the seal after the echoes have passed.
        if(Combat.royalLocked(king.rush)){p.x=x+6;p.z=z+q.distance}
      }
      if(air>.88)assert(pose.fall>0&&pose.height<5.1);
      if(air>.4){
        assert(Math.abs(king.x-(x+4.6))<1e-6);
        assert(Math.abs(king.z-z-q.distance)<1e-6)
      }
      assert(!c.fx.some(f=>f.skill==='goldSlam'));
      assert.equal(p.hp,1000);
      step()
    }
    assert.equal(i,Math.ceil((takeoff+1.14)*hz-1e-8));
    assert(p.hp<1000);
    const slam=c.fx.find(f=>f.skill==='goldSlam');
    assert.equal(slam.z,king.z);
    assert.equal(slam.x,king.x)
  }
});

test('the seal follows a visible sidestep through early hover and stays on the host and guest landing',()=>{
  for(const cover of [false,true]){
    const {king,p,step,release,env,c}=cast(undefined,100);
    release();
    const q=king.rush;
    for(let i=0;i<276;i++)step();
    p.x+=2;
    if(cover)env.solid=x=>x>13.3;
    const start=structuredClone(king);
    for(let i=0;i<20;i++)step();
    const guest=CoopPoses({}).enemy(king,start,king,.5);
    assert(Math.abs(guest.rush.landing.x-(cover?12:13))<1e-6);
    for(let i=0;i<20;i++)step();
    assert(Math.abs(q.landing.x-(cover?12:14))<1e-6);
    p.x=15.5;
    for(let i=0;i<22;i++)step();
    assert(Combat.royalLocked(q));
    const x=cover?12:15.5,z=12+q.distance;
    assert(Math.abs(q.landing.x-x)<1e-6);
    assert(Math.abs(q.landing.z-z)<1e-6);
    p.x=6;
    let edge=0;
    const ctx={save(){},restore(){},fillRect(u,v,w){
      if(this.fillStyle==='#ed4144')edge=Math.max(edge,Math.hypot(u+(w>>1),v+(w>>1)))
    }};
    Combat.drawRoyalFloor(ctx,c,(u,v)=>[(u-x)*20,(v-z)*20],env.solid,()=>true,false);
    assert(Math.abs(edge-4.6*20)<1);
    for(let i=0;i<52;i++){
      assert(Math.abs(king.x-x)<1e-6&&Math.abs(king.z-z)<1e-6);
      step()
    }
    const slam=c.fx.find(f=>f.skill==='goldSlam');
    assert(Math.abs(slam.x-x)<1e-6&&Math.abs(slam.z-z)<1e-6)
  }
});

test('a guest blends the steering mark and shows the next echo only after launch',()=>{
  const {king,p,step,release}=cast();
  release();
  const poses=CoopPoses({});
  const a=structuredClone(king);
  p.x+=.4;
  for(let i=0;i<6;i++)step();
  const guest=poses.enemy(king,a,king,.5);
  assert.equal(guest.rush.echoes[0].x,12);
  assert.equal(guest.rush.echoes[0].tx,12.2);
  assert.equal(a.rush.echoes[0].tx,12);
  assert.equal(king.rush.echoes[0].tx,12.4);
  for(let i=6;i<43;i++)step();
  const prev=structuredClone(king);
  for(let i=0;i<6;i++)step();
  const visible=t=>{
    const ids=[];
    Combat.royalEchoes(poses.enemy(king,prev,king,t),()=>false,g=>ids.push(g.echo));
    return ids
  };
  assert.deepEqual(visible(.25),[1]);
  assert.deepEqual(visible(.75),[1,2])
});

test('a legacy mid-rush save retains its original locked lane, hit and takeoff time',()=>{
  const {king,p,step,release}=cast();
  release();
  const rush=king.rush;
  delete rush.echoes;
  delete rush.landing;
  Object.assign(rush,{total:1.86,left:1.86,echoEnds:[1,1,1]});
  for(let i=0;i<22;i++)step();
  assert.equal(p.hp,980);
  p.x=18;
  for(let i=22;i<55;i++)step();
  assert.equal(Combat.royalLeap(rush),0);
  assert.deepEqual(rush.hit,[[0],[],[]]);
  step();
  assert(Combat.royalLeap(rush)>0)
});

test('a reloaded jump and an interpolated guest share the host’s airborne clock',()=>{
  const {king,step,release}=cast();
  release();
  const poses=CoopPoses({});
  for(let i=0;i<Math.ceil((takeoffTime+.55)*60);i++)step();
  const a=structuredClone(king);
  for(let i=0;i<3;i++)step();
  const host=Combat.royalJump(king.rush);
  king.rush=JSON.parse(JSON.stringify(king.rush));
  assert.deepEqual(Combat.royalJump(king.rush),host);
  for(let i=0;i<3;i++)step();
  const guest=poses.enemy(king,a,king,.5);
  assert(Math.abs(Combat.royalJump(guest.rush).t-host.t)<1e-8)
});

test('view height only changes altitude, never the takeoff, fall or hit clocks',()=>{
  for(const groundY of [95,190,740,1260]){
    let visibleDescent=0;
    for(let frame=0;frame<=60;frame++){
      const q={distance:5,total:2,left:1-frame/60};
      const {height,...phase}=Combat.royalJump(q,groundY);
      const {height:base,...host}=Combat.royalJump(q);
      assert.deepEqual(phase,host);
      assert(height>=0&&height<=base);
      const y=groundY-Math.round(height*Iso.Y);
      if(frame===0||frame===60)assert.equal(y,groundY);
      if(frame>=27&&frame<=39){
        assert(y>=Math.min(groundY,163));
        if(groundY>=263)assert.equal(height,base)
      }
      if(phase.fall&&y>0&&y<groundY)visibleDescent++
    }
    if(groundY>163)assert(visibleDescent>=7);
    else assert.equal(visibleDescent,0);
  }
});

test('a fixed warning boundary surrounds a shrinking timer throughout the airborne phase',()=>{
  const {king,release,c}=cast();
  release();
  const q=king.rush;
  king.z=q.z+q.distance;
  for(const quiet of [true,false]){
    let last=Infinity;
    for(const t of [.21,.55,.78,.95]){
      q.left=q.total*(1-t)/2;
      let timer=0,edge=0;
      const ctx={save(){},restore(){},fillRect(x,y,w){
        const radius=Math.hypot(x+(w>>1),y+(w>>1));
        if(this.fillStyle==='#ff8343')timer=Math.max(timer,radius);
        if(this.fillStyle==='#ed4144')edge=Math.max(edge,radius)
      }};
      Combat.drawRoyalFloor(ctx,c,(x,z)=>[(x-king.x)*20,(z-king.z)*20],()=>false,()=>true,quiet);
      assert(Math.abs(edge-4.6*20)<1);
      assert(Math.abs(timer-edge*(1-t))<1.5);
      assert(timer>0&&timer<last);
      last=timer
    }
  }
});
