'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
require('./canvas-fixture.cjs')();
const maps=global.Maps=require('./routes-fixture.cjs');

function arena(kind,distance=1.3){
  const c=Combat.create({id:'arena',w:30,h:30});
  const e=Combat.spawn(c,11,10,kind);
  e.cooldown=0;
  const p={x:11,z:10+distance,hp:100,maxHp:100,dx:0,dz:-1,inv:0};
  const env={player:p,weapon:'unarmed',bag:{},solid:()=>false,sound(){},notify(){},drop(){}};
  function step(frames=1){
    while(frames--){
      p.inv=Math.max(0,p.inv-1/60);
      Combat.step(c,1/60,env)
    }
  }
  function release(){
    const q=e.charge;
    assert(q);
    for(let i=0;i<100&&q===e.charge;i++)step();
    assert.notEqual(q,e.charge)
  }
  return {c,p,e,env,step,release}
}

test('bosses accelerate differently but land on the same damage tick',()=>{
  for(const [kind,skill] of [['crawler','claw'],['guard','claw'],['bear','maul'],['warden','slam'],
    ['goldLord','goldSweep'],['frostEye','nova'],['tideGiant','maul']]){
    const motion=left=>Machines.attackMotion({kind,charge:{skill,total:.6,left}});
    const swing=Combat.isBoss(kind)?.6*4/14:.1;
    assert.equal(motion(swing).load,1,kind);
    assert.equal(motion(swing).strike,0,kind);
    assert(motion(swing/2).strike<.35,kind);
    if(Combat.isBoss(kind))assert.equal(motion(swing/2).strike,{warden:.25,goldLord:.125,frostEye:.03125}[kind]);
    const rest=attack=>Machines.attackMotion({kind,lastSkill:skill,attack});
    assert.deepEqual(motion(0),rest(1));
    assert.equal(rest(.93).strike,1);
    assert(rest(.53).settle>0&&rest(.53).strike>.45);
    assert.equal(rest(0).strike+rest(0).settle,0)
  }
});

test('boss contact and recovery follow the same 10:4:10 clock across frame rates',()=>{
  for(const hz of [30,60,120])for(const kind of ['goldLord','warden','frostEye']){
    const {c,e,env,step}=arena(kind,kind==='goldLord'?2:1.3);
    step();
    const total=e.charge.total;
    assert.equal(e.returnSpan,total*10/14);
    for(let i=0;i<Math.ceil(total*hz)+1&&e.charge;i++)Combat.step(c,1/hz,env);
    assert.equal(e.attack,1);
    const start=c.clock;
    while(e.attack&&c.clock-start<2)Combat.step(c,1/hz,env);
    assert(Math.abs(c.clock-start-e.returnSpan)<=1/hz+1e-6)
  }
});

test('spirals rotate in opposite directions and emit separated waves until the cast ends',()=>{
  for(const kind of ['goldLord','frostEye'])for(const fast of [false,true]){
    const {e,c,step,release,p}=arena(kind,9);
    e.enraged=fast;
    step();release();
    p.x+=3;
    const waves=[];
    for(let i=0;i<160;i++){
      const group=c.shots.filter(s=>s.travel===0);
      if(group.length){
        assert.equal(group.length,fast?6:5);
        assert(group.every(s=>s.owner===e.id&&(kind==='goldLord'?s.gilded:s.frost)));
        const prev=waves.at(-1);
        if(prev){
          const s=group[0],turn=prev.dx*s.dz-prev.dz*s.dx;
          assert(kind==='goldLord'?turn>0:turn<0);
          assert(prev.travel>=1);
        }
        waves.push(group[0])
      }
      if(!e.salvo)break;
      step()
    }
    assert.equal(waves.length,fast?12:10);
    assert(!e.salvo)
  }
});

test('falling crates, ice and golden spikes keep many separated, locked and reachable marks',()=>{
  for(const [kind,last,skill] of [['warden','hook','crate'],['frostEye','barrage','hail'],['goldLord','goldFan','goldSpire']]){
    const {e,env,p,step,release,c}=arena(kind,6);
    e.lastSkill=last;
    env.solid=x=>x<4;
    step();
    const {marks,radius}=e.charge;
    assert.equal(e.charge.skill,skill);
    assert(marks.length>=10);
    for(const a of marks){
      assert(a.x>=4);
      assert(marks.every(b=>a===b||Math.hypot(a.x-b.x,a.z-b.z)>2*radius))
    }
    p.x+=radius*1.35;
    release();
    assert.equal(p.hp,100);
    assert.equal(c.fx.filter(f=>f.radius===radius).length,marks.length)
  }
});

test('scattered drops pin moving players at cast time, never predict or reroll the marks',t=>{
  let seed=0;
  t.mock.method(Math,'random',()=>seed);
  for(const [kind,last,skill] of [['warden','hook','crate'],['frostEye','barrage','hail'],['goldLord','goldFan','goldSpire']]){
    const cast=(value,hidden=false)=>{
      seed=value;
      const {e,env,p,step,release,c}=arena(kind,6);
      const partner={...p,x:16,z:15};
      env.partner={...env,player:partner};
      if(hidden)env.solid=x=>x>14;
      e.cooldown=.21;e.lastSkill=last;
      for(let i=0;i<40&&!e.charge;i++){p.x+=.04;step()}
      assert.equal(e.charge.skill,skill);
      const positions=[{x:p.x,z:p.z},{x:partner.x,z:partner.z}];
      const {marks}=e.charge;
      assert.deepEqual(marks.slice(0,hidden?1:2),positions.slice(0,hidden?1:2));
      if(hidden)assert(marks.every(m=>m.x<=14));
      const depths=new Set(marks.map(m=>Math.round(10*Math.hypot(m.x-p.x,m.z-p.z))));
      assert(depths.size>6,kind+' must not form concentric rings');
      const saved=JSON.parse(JSON.stringify(marks));
      p.z+=1.5;partner.x-=1.5;step(4);assert.deepEqual(marks,saved);
      release();
      const hits=c.fx.filter(f=>f.radius).map(({x,z})=>({x,z}));
      assert.deepEqual(hits,saved);
      return saved
    };
    const a=cast(.175),b=cast(.926);
    assert.notDeepEqual(a.slice(2),b.slice(2));
    cast(.42,true)
  }
});

test('the outgoing pose survives the first frame of each linked attack',t=>{
  t.mock.method(Skins,'drawRig',(ctx,model,x,y,opt,yaw,span,pivot,draw)=>{
    const parts={};
    draw((id,...coords)=>{(parts[id]??=[]).push(coords)});
    return parts
  });
  for(const [kind,lastSkill,skill,joint] of [['warden','hook','slam','arm'],
    ['frostEye','nova','iceRing','ram'],['goldLord','goldSweep','goldSweep','glove'],
    ['goldLord','goldDrive','goldSweep','glove']]){
    const e={kind,lastSkill,id:1,dx:0,dz:1,attack:.49};
    const pose=()=>Machines.draw({},e,0,0,.4)[joint];
    const prev=pose();assert(prev);
    e.charge={skill,chain:true,reverse:kind==='goldLord',total:.68,left:.68};
    assert.deepEqual(pose(),prev,kind);
    e.charge.left=.38;
    assert.notDeepEqual(pose(),prev,kind)
  }
});

test('flat armour applies before shields, with no hit kick on a roll or full block',()=>{
  assert.equal(World.affixes.defense.unit.trim(),'点');
  for(const raw of [10,40,58])for(const defense of [-2,0,5,8,13])for(const shield of [0,6,75]){
    const {c,p,e,step}=arena('guard');
    Object.assign(p,{defense,shield});
    e.charge={skill:'claw',total:.5,left:.01,damage:raw};
    step();
    const net=Math.max(1,raw-defense);
    assert.equal(p.hp,100-Math.max(0,net-shield));
    assert.equal(p.shield,Math.max(0,shield-net));
    assert.equal(!!c.hands[0].received,net>shield);
    assert(!c.hands[1].received&&!c.hands[0].impact)
  }
  const {p,c,step,release}=arena('warden');
  step();p.inv=2;release();
  assert.equal(p.hp,100);assert(!c.hands[0].received)
});

test('ice ring punishes a retreat, preserves the clear centre, and cannot pass through cover',()=>{
  for(const move of ['stay','back','wall','far']){
    const {e,p,step,release,env}=arena('frostEye');
    step();assert.equal(e.charge.skill,'nova');
    p.z=13.5;release();step(Math.ceil(e.returnSpan*60)+1);
    assert.equal(e.charge.skill,'iceRing');
    if(move==='back')p.z=11;
    if(move==='far')p.z=16;
    if(move==='wall')env.solid=(x,z)=>z>=12&&z<12.6;
    release();
    assert.equal(p.hp,move==='stay'?56:100);
    assert(e.recovery>.7&&!e.followUp)
  }
});

test('a hook into a slam costs 57 HP in steel and never follows a sidestep or a roll behind',()=>{
  for(const response of ['stay','side','back','behind']){
    const {e,p,step,release}=arena('warden',4);
    p.defense=8;step();assert.equal(e.charge.skill,'hook');
    if(response==='side')p.x+=1;
    release();
    if(response!=='side')p.z+=p.pushZ;
    if(response==='behind')p.z=9;
    step(Math.ceil(e.returnSpan*60)+1);
    if(response==='side'||response==='behind'){
      assert(!e.charge&&!e.followUp&&e.recovery>.15);
      assert.equal(p.hp,response==='side'?100:84);
    }else{
      assert.equal(e.charge.skill,'slam');
      if(response==='back')p.z=9;
      release();assert.equal(p.hp,response==='back'?84:43);
      assert(e.recovery>.8)
    }
  }
});

test('enraged ring can punish the inside only with a separately telegraphed frontal attack',()=>{
  for(const behind of [false,true]){
    const {p,e,step,release}=arena('goldLord',2);
    e.enraged=true;step();assert.equal(e.charge.skill,'goldRing');
    p.z=behind?9.2:10.8;release();step(Math.ceil(e.returnSpan*60)+1);
    assert.equal(p.hp,100);
    if(behind)assert(!e.charge&&!e.followUp);
    else assert(e.charge?.skill==='goldSweep'&&e.charge.left>.24)
  }
});

// Use actual maps, weapon durability, stamina, healing, pushback and roll
// windows. Isolate the boss at the start, but allow its reinforcements.
test('even steel with three salves cannot trade blows, timed rolls still win without healing',()=>{
  for(const map of maps.slice(0,2))for(const hz of [30,60,120])for(const dodge of [false,true]){
    const g=Game.create(document.createElement('canvas'));
    for(const [slot,k] of [['head','steelHelmet'],['body','steelArmor']]){
      assert(g.award({[k]:1}));
      assert(g.bagOp({action:'wear',slot,id:g.pack().items.find(i=>i.k===k).id}))
    }
    assert(g.award({saber:1}));g.action('equip','saber');
    g.start(map);g.changeFloor(true);
    const c=g.run.c,b=Combat.frostEye(c),p=g.p;
    c.enemies=[b];Object.assign(p,{x:b.x,z:b.z+1.25,y:g.w.heightAt(b.x,b.z)});
    assert.equal(Inventory.defense(g.pack()),8);
    assert.equal(g.own.weapon,'saber');assert.equal(g.own.bag.med,3);
    let last;
    for(let i=0;i<45*hz&&g.run&&b.hp>0;i++){
      const x=b.x-p.x,z=b.z-p.z,q=b.charge;
      const roll=dodge&&q&&q!==last&&q.left<.15&&!['reinforce','overheat','overload','steam','iceRing'].includes(q.skill);
      if(roll)last=q;
      const step=roll||Math.hypot(x,z)>1.38;
      if(!dodge&&p.hp<=55)g.heal();
      g.tick(1/hz,{x:step?x:0,z:step?z:0,attack:true,dash:!!roll,look:{x,z},aim:{x:b.x,z:b.z}})
    }
    assert.equal(b.hp===0,dodge,b.kind+' at '+hz+'Hz');
    assert.equal(!!g.run,dodge)
  }
});
