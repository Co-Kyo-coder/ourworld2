'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fixture=require('./canvas-fixture.cjs');
fixture();
const map=require('../maps/06-goldrealm.json');
const palace=map.houses.find(o=>o.style==='palace');
const ctx=document.createElement('canvas').getContext('2d');

test('gold leaf changes the finish of an item, never its geometry or the source sprite',()=>{
  for(const key of ['prop:seats','container:safe:0:closed','guideLamp',Nature.modelKey('pine',1)]){
    const raw=Iso.model(key),before=raw.pixels.slice();
    const changed=[182,157,134,112,92].map(z=>{
      const f=Iso.gild(raw,Iso.goldCover(112,z));
      assert.equal(f.elevation,raw.elevation);
      let n=0;
      for(let i=0;i<before.length;i++){
        assert.equal(!!before[i],!!f.pixels[i]);
        n+=before[i]!==f.pixels[i]
      }
      return n
    });
    assert(changed[0]>0,key);
    assert(changed[0]<changed[1]&&changed[1]<changed[2]&&changed[2]<changed[3],key);
    assert.equal(changed[3],changed[4]);
    assert.deepEqual(raw.pixels,before)
  }
});

test('the keep opens on all three approaches, with a raised throne, cut walls and separate spires',()=>{
  const outer=[],inner=[];
  Buildings.street(palace,false,false,1,1,(id,x,z,h)=>outer.push({id,x,z,h}));
  Buildings.street(palace,false,true,1,1,id=>inner.push(id));
  assert.equal(outer.filter(({id})=>id.startsWith('palace:arch:')).length,3);
  assert(outer.some(({id,h})=>id==='palace:crown'&&h>15));
  assert(inner.every(id=>/^palace:(gallery|sill|tribute):/.test(id)));
  assert(inner.some(id=>id.startsWith('palace:gallery:')));
  assert(inner.some(id=>id.startsWith('palace:sill:')));
  const all=new Set([...outer.map(o=>o.id),...inner,'prop:goldThrone','prop:goldSpire','palace:column']);
  for(const key of all){
    const m=Iso.model(key);
    assert(m.up>0&&m.r>0,key);
    assert(m.r<=m.ox&&m.up<m.oy,key)
  }
  assert(Iso.model('prop:goldThrone').up>118);
  for(const bell of ['sunBell','moonBell']){
    const key='prop:'+bell+':0:';
    assert.notDeepEqual(Iso.model(key+'lit').pixels,Iso.model(key+'quiet').pixels)
  }
});

test('tribute stays clear of combat, gates and loot, and only far walls carry banners',()=>{
  const heaps=[];
  for(const [vx,vz] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
    const next=[];
    Buildings.street(palace,false,true,vx,vz,(id,x,z)=>{
      const [,kind,side]=id.split(':');
      if(kind==='tribute'){
        assert(Math.hypot(x-palace.x,z-palace.z)>8);
        assert(Math.abs(x-palace.x)>2.5&&Math.abs(z-palace.z)>4);
        for(const o of map.objects)if(o.kind==='radio'||o.kind==='container')
          assert(Math.hypot(x-o.x,z-o.z)>2.25);
        next.push([id,x,z])
      }else assert.equal(kind,[-vz,vx,vz,-vx][side]>0?'sill':'gallery')
    });
    if(!heaps.length)heaps.push(...next);
    else assert.deepEqual(next,heaps);
    Iso.rotate(1);
    for(const id of new Set(next.map(([id])=>id))){
      const m=Iso.model(id);
      assert(m.r>0&&m.r<=m.ox&&m.up<m.oy);
      assert(Math.max(...m.elevation)<=1.3*Iso.Y)
    }
  }
  assert.equal(new Set(heaps.map(([id])=>id)).size,3);
  assert(heaps.length>=20);
  Buildings.street(palace,false,false,0,0,id=>assert(!/^palace:(tribute|gallery):/.test(id)))
});

test('each guard has a distinct articulated pose and attack arc at every camera bearing',()=>{
  const rigs={goldGuardian:['dash','rake'],goldDigger:['twinCut','goldFan'],
    goldRider:['dash','lance'],goldLord:['goldRing','goldFan','goldSpire','coronation']};
  for(const [kind,skills] of Object.entries(rigs)){
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,actor={id:1,kind,dx:Math.sin(a),dz:Math.cos(a),stride:1.32};
      let frame;
      const capture=(pixels,depth,n)=>{
        let count=0,near=-Infinity,far=Infinity;
        for(let j=0;j<pixels.length;j++)if(pixels[j]){
          assert(j%n>0&&j%n<n-1&&j>=n&&j<n*(n-1),'clipped '+kind+' '+i);
          if(depth[j]<-1e5)continue;
          near=Math.max(near,depth[j]);far=Math.min(far,depth[j]);count++
        }
        assert(count>90&&near-far>1,kind);
        frame=pixels.slice()
      };
      Machines.draw(ctx,actor,0,0,.4,capture);
      const idle=frame;
      for(const skill of skills){
        Machines.draw(ctx,{...actor,charge:{skill,left:.035,total:1}},0,0,.4,capture);
        assert.notDeepEqual(frame,idle,kind+' '+skill)
      }
      Machines.draw(ctx,{...actor,moving:true},0,0,.4,capture);assert.notDeepEqual(frame,idle);
      Machines.drawFall(ctx,actor,{age:.16,contact:.3,at:1},0,0,capture);
      Machines.drawCorpse(ctx,actor,0,0,capture);
      assert.notDeepEqual(frame,idle)
    }
  }
});

test('the full-height royal rig fits its light buffer with raised hands and a falling cape',()=>{
  const poses=new Set();
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const e={kind:'goldLord',id:1,dx:Math.sin(a),dz:Math.cos(a),stride:1,alert:1};
    function capture(pixels,depth,n,u,v){
      let x0=n,x1=0,y0=n,y1=0;
      for(let j=0;j<pixels.length;j++)if(pixels[j]){
        const x=j%n,y=Math.floor(j/n);
        x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
      }
      assert(x0>=u-112&&x1<u+112&&y0>=v-174&&y1<v+72);
      if(!i&&!e.charge)assert(x1-x0>=110&&v-y0>=100);
      if(!i&&e.charge)poses.add(Buffer.from(pixels.buffer).toString('base64'))
    }
    Machines.draw(ctx,e,0,0,.5,capture);
    for(const skill of ['goldFan','goldRing','goldSpire','coronation']){
      e.enraged=skill==='coronation';e.charge={skill,total:1,left:.05};
      Machines.draw(ctx,e,0,0,.5,capture)
    }
    if(!i)assert.equal(poses.size,4);
    for(const age of [.25,.55,.83])Machines.drawFall(ctx,e,{age,contact:.86,at:1},0,0,capture)
  }
});

test('the king plants his feet, keeps a high and low guard, then opens both hands to cast',t=>{
  const [dx,dz]=Iso.movement(0,1);
  const e={kind:'goldLord',id:1,dx,dz};
  let joints;
  t.mock.method(Skins,'drawRig',(...args)=>{
    joints={};
    const pose=args[8];
    pose((part,x,y,z,yaw,pitch,roll)=>(joints[part]??=[]).push({x,y,z,yaw,pitch,roll}))
  });
  function frame(time,charge){
    Machines.draw(ctx,{...e,charge},0,0,time);
    return joints
  }
  const idle=frame(.31);
  for(const time of [.31,1.38,2.72]){
    const {body,face,paw,finger,seal}=frame(time);
    assert.deepEqual(paw,idle.paw);
    assert(paw[0].z-paw[1].z>4);
    assert(Math.abs(face[0].yaw)<.01&&Math.abs(body[0].yaw)>.15);
    assert(finger.some(p=>p.x<0&&p.y>seal[0].y));
    assert(finger.some(p=>p.x>0&&p.y<body[0].y))
  }
  for(const skill of ['goldDrive','goldSweep','goldSpire','goldRing','goldFan','coronation']){
    assert.deepEqual(frame(.31,{skill,total:1,left:1}),idle,skill+' should start from guard')
  }
  const cast=frame(.31,{skill:'goldRing',total:1,left:.05});
  assert(cast.finger.every(p=>p.y>cast.seal[0].y));
  assert.deepEqual(cast.paw,idle.paw)
});

test('the four eyes and shell turn with the king, and his cape drapes as one sheet',t=>{
  let rig,parts,omit;
  const draw=Skins.drawRig;
  t.mock.method(Skins,'drawRig',(...args)=>{
    rig=args[4].facets;
    parts=args[1].parts;
    if(omit){
      const hidden=omit==='seal'?{seal:[]}:{face:parts.face.filter(box=>box!==omit)};
      args[1]={...args[1],parts:{...parts,...hidden}}
    }
    return draw(...args)
  });
  const [dx,dz]=Iso.movement(0,1);
  const e={kind:'goldLord',id:1,dx,dz};
  // Compare real depth-tested pixels with each ornament removed. Hidden
  // boxes or a screen-space decal would fail the front/rear comparison.
  function frame(angle,hidden){
    const [dx,dz]=Iso.movement(Math.sin(angle),Math.cos(angle));
    let result;
    omit=hidden;
    Machines.draw(ctx,{...e,dx,dz},0,0,.31,(pixels,depth,n,u)=>{
      result={pixels:pixels.slice(),n,u}
    });
    omit=null;
    return result
  }
  function red({pixels,n,u},angle,hidden){
    const other=frame(angle,hidden).pixels,x=[];
    for(let i=0;i<pixels.length;i++){
      const p=pixels[i],r=p&255;
      if(p!==other[i]&&r>128&&r>2*((p>>8)&255)&&r>((p>>16)&255))x.push(i%n-u)
    }
    return x
  }
  const front=frame(0),back=frame(Math.PI);
  const {face,seal}=parts,{train}=rig;
  assert(!rig.face&&!rig.seal);
  const eyes=face.filter(box=>box[6]==='eye');
  assert.equal(eyes.length,4);
  assert.equal(new Set(eyes.map(box=>box[1])).size,2);
  for(const eye of eyes){
    const glow=red(front,0,eye);
    assert(glow.length>=3&&glow.every(x=>x*eye[0]>0),'hidden or misplaced eye');
    assert.equal(red(back,Math.PI,eye).length,0)
  }
  const shellDepth=seal.flatMap(box=>[box[2]-box[5]/2,box[2]+box[5]/2]);
  assert(Math.max(...shellDepth)-Math.min(...shellDepth)>4);
  const stone=red(front,0,'seal');
  assert(stone.length>60);
  assert.equal(red(back,Math.PI,'seal').length,0);
  // The tip of the asymmetric shell can still cross the body's midline.
  const center=xs=>xs.reduce((sum,x)=>sum+x,0)/xs.length;
  for(const angle of [-.63,.63]){
    const shell=red(frame(angle),angle,'seal');
    const shift=(center(shell)-center(stone))*Math.sign(angle);
    assert(shell.length>30&&shift>5,'the shell should turn with the chest')
  }
  // Ignore the raised clasp and trace the underlying fabric edge to edge.
  const cloth=train.faces.filter(f=>['twilight','velvet','violet','amethyst'].includes(f[3]));
  const links=train.points.map(()=>new Set());
  for(const [a,b,c] of train.faces){
    links[a].add(b).add(c);links[b].add(a).add(c);links[c].add(a).add(b)
  }
  const seen=new Set([cloth[0][0]]);
  for(const i of seen)for(const next of links[i])seen.add(next);
  assert(cloth.every(([a])=>seen.has(a)),'detached cloth panel');
  const idle=train.points.map(p=>p.slice());
  Machines.draw(ctx,{...e,dx:dz,dz:-dx,charge:{skill:'goldSpire',total:1,left:.05}},0,0,.83);
  assert.deepEqual(train.points[0],idle[0]);
  assert(train.points.some((p,i)=>p[2]<idle[i][2]-6));
  assert(train.screen.flat().every(Number.isFinite));
  Machines.draw(ctx,e,0,0,.31);
  assert.deepEqual(train.points,idle)
});

test('royal spells have moving 3D facets, obey depth and never modify combat state',t=>{
  const layer=RoyalMesh.create(),make=Iso.buffer;
  let buf;
  t.mock.method(Iso,'buffer',(...args)=>buf=make(...args));
  const w={heightAt:()=>2,solid:()=>false},sight={visible:()=>true};
  const e={kind:'goldLord',hp:100,x:12,z:12,dx:0,dz:1};
  const hit={type:'goldBloom',skill:'goldSpire',x:12,z:12,radius:1.24,life:.8,age:.24};
  const c={enemies:[e],fx:[hit],shots:[]};
  const draw=(quiet=false)=>{
    const [u,v]=Iso.project(12,12,2);
    return layer.build(c,w,sight,200-u,192-v,400,300,quiet)
  };
  const start=structuredClone(c);
  assert(draw());
  const full=buf.pixels.slice();
  assert(full.filter(Boolean).length>1000);
  assert(new Set(full).size>=10);
  const high=()=>buf.depth.reduce((a,b)=>Math.max(a,b),0)/Iso.Y;
  assert(high()>6.8);
  const over=buf.depth.findIndex(d=>d>5*Iso.Y);
  const clip=feet=>layer.actor(over%400,Math.floor(over/400),feet,false)([1],[0],1,0,0,1,0,1);
  clip(2);assert(buf.pixels[over]);
  clip(9);assert(!buf.pixels[over]);
  layer.draw(ctx,{covers:()=>true});
  assert(!buf.pixels.some(Boolean));
  const turn=Iso.turn;
  try{
    Iso.rotate(.57);
    assert(draw());
    assert.notDeepEqual(buf.pixels,full);
    assert.deepEqual(c,start)
  }finally{Iso.rotate(turn-Iso.turn)}
  hit.age=.736;
  assert(draw(true));assert(high()<3);
  hit.skill='goldRing';hit.inner=1.05;hit.radius=3.6;hit.age=.24;
  assert(draw());assert(high()>4);
  c.fx.length=0;
  assert(!draw());
  for(const skill of ['goldFan','coronation','goldSpire']){
    e.charge={skill,total:1,left:.37,marks:[{x:12,z:14}]};
    assert(draw(true));assert(buf.pixels.some(Boolean));
  }
  delete e.charge;
  for(const quiet of [false,true]){
    e.rush={left:2,total:5,radius:.9};
    assert(draw(quiet));assert(buf.pixels.some(Boolean));
    delete e.rush;
    for(const reverse of [false,true]){
      c.fx=[{type:'goldBloom',skill:'goldSweep',reverse,dx:0,dz:1,x:12,z:12,radius:reverse?3.55:3.15,
        halfAngle:reverse?1.55:1.22,age:.14,life:.32}];
      assert(draw(quiet));assert(buf.pixels.some(Boolean))
    }
    c.fx.length=0
  }
  c.shots.push({gilded:true,owner:1,x:12,z:15,dx:0,dz:1});
  assert(draw());assert(buf.pixels.some(Boolean));
  sight.visible=()=>false;
  assert(!draw())
});

test('live terrain, dynamic light, both walls, throne and all guards can share a view',()=>{
  const g=Game.create(ctx.canvas);
  require('./route-research.cjs')(g,{stage:2,id:'goldrealm'});
  g.start(map);
  assert(g.run);
  for(const [x,z] of [[112,178],[112,112],[112,90],[103,84],[112,89]]){
    Object.assign(g.p,{x,z,y:g.w.heightAt(x,z)});
    g.view.draw(g,1);
    Iso.rotate(.28)
  }
});
