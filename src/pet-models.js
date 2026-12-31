// Version 1 is data only. Box coordinates use the same bottom-centred
// convention as Skins. Joint names provide the motion, never imported code.
window.PetModels=(()=>{
  'use strict';
  const {sin,cos,atan2}=Math;
  const joints=['body','head','eyes','closed','tail','leftWing','rightWing','lf','rf','lb','rb'];
  const xyz=a=>a.every(x=>Number.isFinite(x)&&Math.abs(x)<=20);
  function parse(json){
    const fail=()=>{throw Error('宠物模型格式无效')};
    if(typeof json!=='string'||json.length>32768)fail();
    const {version,palette,parts,pivots,hover=false}=JSON.parse(json);
    if(version!==1||typeof hover!=='boolean'||!palette||!pivots||!parts?.body?.length||
      Object.keys(palette).length>32||Object.entries(palette).some(([k,v])=>
        !/^[a-z][a-zA-Z0-9]{0,15}$/.test(k)||typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v)))fail();
    let count=0;
    for(const [key,boxes] of Object.entries(parts)){
      const pivot=pivots[key];
      if(!joints.includes(key)||!Array.isArray(pivot)||pivot.length!==3||!xyz(pivot)||!Array.isArray(boxes))fail();
      for(const box of boxes){
        if(++count>160||!Array.isArray(box)||box.length!==7||!xyz(box.slice(0,6))||
          box.slice(3,6).some(n=>n<=0)||typeof box[6]!=='string'||!Object.hasOwn(palette,box[6]))fail()
      }
    }
    return {version,palette,parts,pivots,hover}
  }
  const pair=f=>[-1,1].flatMap(f);
  const base={ink:'#24243b',milk:'#fff6dc',pink:'#ff9684',gold:'#ffba36',red:'#e64b40',teal:'#159b9a'};
  function rig(colors,hover=false){
    const parts={},pivots={},data={version:1,palette:{...base,...colors},parts,pivots,hover};
    function put(k,x,y,z,...boxes){parts[k]=boxes;pivots[k]=[x,y,z]}
    function eyes(x,y,z){
      const [a,b,c]=pivots.head;
      put('eyes',a,b,c,...pair(s=>[[s*x,y,z,1.32,2,.64,'ink'],[s*x-.15,y+1,z+.35,.66,.72,.22,'milk']]));
      put('closed',a,b,c,...pair(s=>[[s*x,y+.25,z,1.95,.58,.5,'ink']]))
    }
    function paws(x,h,z,fur,foot){
      for(const s of [-1,1])for(const f of [-1,1])
        put((s<0?'l':'r')+(f<0?'b':'f'),x*s,h,z*f,[0,-h,0,2,h,2,fur],[0,-h,.35,2.15,1.22,2.8,foot])
    }
    return {put,eyes,paws,finish:()=>parse(JSON.stringify(data))}
  }
  function chick(){
    const {put,eyes,finish}=rig({sun:'#ffcf33',down:'#ffeb66',bill:'#ff8532'});
    put('body',0,2,-1,[0,0,0,8,6,8,'sun'],[0,1,2,7,4,5,'down']);
    put('tail',0,5,-4,[0,0,-1,3,2,3,'down']);
    put('head',0,6,1,[0,0,0,9,7,8,'down'],[0,1,4.5,3.6,1.6,2,'bill'],[0,.5,4.4,2.6,.7,1.4,'red'],
      [0,7,0,1.5,2,3,'red'],[0,7,-2,1.5,1.1,1.8,'red'],...pair(s=>[[s*3.42,1.2,4,1.6,.94,.44,'pink']]));
    eyes(2.55,2.55,4);
    for(const s of [-1,1]){
      put(s<0?'lf':'rf',s*2,2,0,[0,-2,.55,2.4,1.2,3.5,'bill'],[0,-1,0,1.4,1.5,1.4,'bill']);
      put(s<0?'leftWing':'rightWing',s*4,6,-1,[s*.7,-2.7,0,2.2,3.5,5,'down'],[s*.6,-1,-2,2,2,3,'milk'])
    }
    return finish()
  }
  function croc(){
    const {put,eyes,paws,finish}=rig({scale:'#65bf66',scute:'#28765c',belly:'#e3ed97'});
    put('body',0,1.4,-1,[0,0,0,7,4.7,10,'scale'],[0,0,0,7.15,1.5,9,'belly'],
      ...pair(s=>[-4,-1,2].map(z=>[1.65*s,4.65,z,1.55,1.3,1.65,'scute'])));
    put('head',0,2,4.7,[0,0,0,9,5,5,'scale'],[0,0,4,8,1.1,6,'belly'],[0,1.3,4,8,2,6,'scale'],
      ...pair(s=>[[2.7*s,4,1,3,3,3,'scale'],[s*2.5,3.25,6,1.25,.6,1,'scute'],
        [s*2.9,.85,7,.94,1.4,.66,'milk']]));
    eyes(2.7,4.25,2.5);
    paws(3.6,3.1,3,'scale','scute');
    put('tail',0,2,-5,[0,0,-2,5,3,5,'scale'],[0,.2,-5,3,2,3.5,'scale'],[0,.4,-7,1.7,1.6,3,'scute'],
      [0,3,-2,1.7,1.3,2,'scute']);
    return finish()
  }
  function mammal(cat){
    const {put,eyes,paws,finish}=rig(cat?{fur:'#ec9144',dark:'#ac4e33'}:{fur:'#cb804d',dark:'#6f4237'});
    put('body',0,2.4,-1,[0,0,0,7,5.8,9,'fur'],[0,.1,2.4,6,4,4.6,'milk'],
      [0,1.9,3.6,7.4,1.6,2,cat?'teal':'red'],[0,1,4.8,1.7,2,1,'gold']);
    paws(2.3,3.6,3,'fur','milk');
    put('head',0,5.5,3.7,[0,0,0,10,7,7.6,'fur'],[0,.1,3.8,cat?6:6.5,2.8,cat?1.2:3,'milk'],
      [0,1.9,cat?4.6:5.3,2,1.25,1,cat?'pink':'ink'],
      ...(cat?[
        ...pair(s=>[[s*3.5,7,0,3,2,3,'fur'],[s*3.9,9,0,1.9,1.3,2.6,'dark'],[s*3.5,7,1.5,1.6,1.8,.42,'pink'],
          [s*4.34,1.8,3.8,3.5,.44,.55,'milk'],[s*4.4,.8,3.8,3,.44,.55,'milk']]),
        ...[-2,0,2].map(x=>[x,5.6,2,1.1,1.65,4,'dark'])
      ]:[
        [0,2,3.76,1.7,5,.5,'milk'],[2.65,2.2,3.7,4,4.4,.6,'dark'],[0,-.94,4.55,1.55,1.7,1,'pink'],
        ...pair(s=>[[5.35*s,1.65,.2,2.6,5.6,5.2,'dark'],[5.55*s,.5,.8,2.4,2,3.9,'dark']])
      ]));
    eyes(2.77,3,cat?3.86:4.1);
    put('tail',0,5,-5,[0,0,-1,2.2,2,3,'fur'],[0,1,-2.1,2,cat?5:2,2,cat?'dark':'fur'],
      [0,cat?5:2,-2.4,2.1,2.5,2.2,'milk']);
    return finish()
  }
  function serpent(){
    const {put,eyes,finish}=rig({jade:'#1cb498',aqua:'#7affdf',blue:'#2465b4',deep:'#1d5268'},true);
    put('body',0,1,0,[0,2,1,5,5,5,'jade'],[0,2,3,3.6,5,2,'milk'],[0,0,-2,4,4,5,'jade'],
      [0,5,1,5.6,1,5.2,'gold']);
    put('head',0,6,2,[0,0,0,8,5,7,'jade'],[0,-.2,2,7,1.7,5,'milk'],[0,1,3,6.7,1,3.5,'aqua'],
      [0,4.8,0,2,2,4,'gold'],[0,6,-1,1.8,2,3,'red'],
      ...pair(s=>[[s*4,2,-1,2,3,4,'blue'],[s*4.5,4,-2,1.5,2.6,3,'aqua']]));
    eyes(2.4,2.25,3.5);
    put('tail',0,1,-3,[0,0,-2,3,3,5,'jade'],[0,1,-5,2.6,3,3,'aqua'],[0,3,-7,2,2,3,'gold']);
    for(const s of [-1,1])put(s<0?'leftWing':'rightWing',s*2,6,0,
      [s*2,0,0,5,1.8,4,'gold'],[s*4,.25,-1,4,1.35,6,'milk'],[s*6,.76,-2,4,1.14,6,'aqua'],
      [s*8,1.32,-3,3.6,1.1,5,'blue'],[s*3,-.5,-4,2.3,1.4,4,'deep']);
    return finish()
  }
  const models={chick:chick(),croc:croc(),dog:mammal(false),cat:mammal(true),serpent:serpent()};
  function draw(ctx,x,y,a,time,{occlude,scale=1,steady=false,measure=false,model=models[a.kind],yaw=atan2(...Iso.heading(a.dx,a.dz))}={}){
    const t=steady?0:time+(a.id||0)*.47,sleep=a.sleeping,step=a.moving&&!sleep?sin(15*t):0;
    const blink=sleep||!steady&&t%3.6>3.44;
    const bounce=sleep ? .14*sin(2*t) : .16*sin(3*t)+.66*Math.abs(step)+(model.hover?3+.84*sin(4*t):0);
    const opt={occlude,scale,pitch:.49,measure};
    if(sleep)opt.reaction=(_,x,y,z)=>[x,y*.64,z];
    return Skins.drawRig(ctx,model,x,y,opt,yaw,56,.63,joint=>{
      for(const key of Object.keys(model.parts)){
        if(key===(blink?'eyes':'closed'))continue;
        const [u,v,w]=model.pivots[key];
        const face=['head','eyes','closed'].includes(key),wing=key.endsWith('Wing'),leg=key.length===2;
        const lean=leg?(key==='lf'||key==='rb'?1:-1)*step*.43:face?(sleep?-.38:.07*cos(3*t)) :0;
        const roll=wing?(key==='leftWing'?-1:1)*(sleep?-.52:.38*sin(9*t)):face&&sleep ? .18 : 0;
        const turn=key==='tail'&&!sleep ? .43*sin(7*t) : 0;
        joint(key,u,v+(leg?0:bounce),w,yaw+turn,lean,roll)
      }
    })
  }
  // Follow the owner's recent footsteps around corners. This visual trail
  // resets on a warp or floor change and never enters the combat simulation.
  const trails=new WeakMap();
  function follow(g,owner,kind){
    const {w}=g,{x,y,z,dx,dz}=owner;
    let path=trails.get(owner);
    if(!path||path.world!==w||path.kind!==kind||g.t-path.t>.5||
       Math.hypot(x-path.last.x,z-path.last.z)>2){
      let start={x,y,z};
      for(const [a,b] of [[-dx,-dz],[dz,-dx],[-dz,dx],[dx,dz]]){
        const u=x+a*.87,v=z+b*.87;
        if(w.home?w.floor(u,v,y)!==y||w.obstacle(u,v):w.deckSolid(u,v,y))continue;
        start={x:u,y,z:v};break
      }
      path={world:w,kind,points:[start],last:start};
      trails.set(owner,path)
    }
    path.t=g.t;
    const q=path.points;
    if(Math.hypot(x-path.last.x,z-path.last.z)>.045){
      path.last={x,y,z};q.push(path.last)
    }
    let left=.87;
    for(let i=q.length-1;i>0;i--){
      const a=q[i-1],b=q[i],u=b.x-a.x,v=b.z-a.z,d=Math.hypot(u,v);
      if(d>=left){
        q.splice(0,i-1);
        return {kind,x:b.x-u*left/d,z:b.z-v*left/d,y:left>d/2?a.y:b.y,
          dx:u/d,dz:v/d,moving:owner.moving}
      }
      left-=d
    }
    return {...q[0],kind,dx,dz}
  }
  // The shared island clock selects the same short walks on both clients.
  // Keep the route out of the save and follow clear segments back at dusk.
  const walks=new WeakMap();
  function planWalk(g,nest,trip){
    const {w}=g,{x,y,z,petId:id}=nest,room=w.cabinAt(x,z,y);
    const free=(u,v)=>w.floor(u,v,y)===y&&!w.shape(Math.round(u),Math.round(v),y)&&
      w.cabinAt(u,v,y)===room&&!w.obstacle(u,v,.16);
    const points=[];
    // Step out on the open side of the nest. The nest itself is solid.
    for(const side of [0,1,-1,2]){
      const [dx,dz]=World.offset(((nest.turn||0)+side+4)%4,0,1);
      if(free(x+.67*dx,z+.67*dz)&&free(x+dx,z+dz)){
        points.push({x:x+dx,z:z+dz,dx,dz});break
      }
    }
    const seed=trip+g.s.day*32;
    for(let step=0;step<4&&points.length;step++){
      const start=points.at(-1),angle=Iso.hash(id,seed,step)*Math.PI*2;
      let best;
      for(let i=0;i<8;i++){
        const a=angle+i*Math.PI/4,dx=sin(a),dz=cos(a);
        // Probe the whole leg, including thin fences between grid centres.
        for(let j=1;j<=14;j++){
          const u=start.x+dx*j*.1,v=start.z+dz*j*.1;
          if(Math.hypot(u-x,v-z)>2.5||!free(u,v))break;
          if(j>=6&&(!best||j>best.length))best={x:u,z:v,dx,dz,length:j}
        }
        if(best?.length===14)break
      }
      if(!best)break;
      points.push(best)
    }
    const path={points,trip,world:w,rev:g.rev,day:g.s.day,id,x,y,z,turn:nest.turn};
    walks.set(nest,path);
    return path
  }
  function roam(g,nest,a){
    // 04:00–21:00 spans 510 simulation seconds. Allow a second at
    // either end for climbing out of, or settling back into, the nest.
    const age=(g.s.minute-240)/2,edge=Math.min(age,510-age);
    const rounds=18+a.id%7,phase=Math.max(0,Math.min(1,(age-1)/508))*rounds;
    const trip=Math.floor(phase);
    let path=walks.get(nest);
    if(!path||path.world!==g.w||path.rev!==g.rev||path.day!==g.s.day||path.trip!==trip||
       path.id!==a.id||path.x!==a.x||path.z!==a.z||path.y!==a.y||path.turn!==nest.turn)
      path=planWalk(g,nest,trip);
    const {points}=path;
    if(!points.length)return a;
    if(edge<1){
      const {dx,dz}=points[0],sign=age<1?1:-1;
      return {...a,x:a.x+dx*edge,z:a.z+dz*edge,dx:dx*sign,dz:dz*sign,moving:true,nested:edge<.55}
    }
    a.nested=false;
    if(points.length===1)return Object.assign(a,points[0]);
    const legs=points.length-1,progress=(phase-trip)*legs*2,i=Math.floor(progress);
    const back=i>=legs,index=back?2*legs-i:i;
    const from=points[index],to=points[index+(back?-1:1)];
    const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz);
    const t=Math.min(1,(progress-i)*508/(2*legs*rounds)*1.1/d);
    return {...a,x:from.x+dx*t,z:from.z+dz*t,dx:dx/d,dz:dz/d,moving:t<1}
  }
  function scene(g,held){
    const {s,own,w,guest,p,peer}=g,out=[],sleeping=Pets.night(s);
    const host=guest?peer:p,visitor=guest?p:peer;
    if(!sleeping){
      const kind=guest&&!w.home?g.hostPet:Pets.follower(s);
      const other=guest?Pets.follower(own):g.coop?.petKind;
      if(host&&Pets.known(kind))out.push({...follow(g,host,kind),name:Pets.get(s,s.petFollower)?.name});
      if(visitor&&Pets.known(other))out.push({...follow(g,visitor,other),name:guest?Pets.get(own,own.petFollower)?.name:undefined})
    }
    if(!w.home||!s.pets?.length)return out;
    const now=Date.now();
    for(const nest of s.objects){
      if(!nest.petId||nest.kind!=='grassNest'||held?.kind===nest.kind&&held.x===nest.x&&held.z===nest.z)continue;
      const {x,y,z,petId:id}=nest,pet=Pets.get(s,id);
      if(!Pets.known(pet?.kind)||!sleeping&&s.petFollower===id)continue;
      const egg=Pets.status(pet,now)==='egg';
      const angle=(nest.turn||0)*Math.PI/2;
      const a={id,kind:pet.kind,name:pet.name,x,y,z,dx:-sin(angle),dz:cos(angle),nested:true,egg,sleeping};
      out.push(egg||sleeping?a:roam(g,nest,a))
    }
    // A new building may already cover the previous nest. Wait on the
    // nearest open tile, keeping the original location in the save.
    for(const pet of s.pets){
      if(!Pets.known(pet?.kind)||Pets.status(pet,now)!=='waiting')continue;
      const {kind,x,z}=pet;
      if(!Number.isFinite(x)||!Number.isFinite(z))continue;
      for(const [i,j] of [[0,0],[0,1],[-1,0],[1,0],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]]){
        const u=x+i,v=z+j,y=w.floor(u,v);
        if(y==null||w.obstacle(u,v)||out.some(a=>Math.hypot(a.x-u,a.z-v)<.65))continue;
        out.push({kind,name:pet.name,x:u,y,z:v,dx:.5,dz:1});break
      }
    }
    return out
  }
  return {models,parse,draw,scene}
})();
