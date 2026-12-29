// The float rests at the cast point until the bite. Use its current world
// position both for the line limit and for every pull.
window.Fishing=(()=>{
  'use strict';
  const {sin,cos,hypot,max,min}=Math;
  const castRange=5.5,lineLength=8.5,castTime=.64;
  function water(w,x,z){
    // An excavated column still has a dry floor. The pier has a walkable
    // floor without a column, and the ferry occupies open sea.
    if(!Number.isFinite(x)||!Number.isFinite(z))return false;
    const cell=w.byCell[World.key(Math.round(x),Math.round(z))];
    return (!cell||cell.base===null&&cell.y<0)&&w.floor(x,z)!==0&&!w.obstacle(x,z,0)
  }
  function castError(g,point){
    const {p,w}=g;
    if(!w.home||g.guest||g.run||!World.knows(g.own,'fishingRod'))return '请先在自己的工坊研究鱼竿';
    if(g.task)return '请先完成手上的工作';
    if(p.itemUse||p.dash||p.lift||p.vy)return '站稳后再抛竿';
    if(p.y<0||w.roof(p.x,p.z,p.y)||w.cabinAt(p.x,p.z,p.y))return '请到岸边或码头抛竿';
    if(!point||!water(w,point.x,point.z))return '请把鱼钩抛向水面';
    if(World.dist(p,point)>castRange)return '抛不到这么远，靠近水面再试';
    if(!g.sight().visible(point))return '看不清水面';
    return ''
  }
  function face(p,f){
    const d=World.dist(p,f);
    if(d>.01){p.dx=(f.x-p.x)/d;p.dz=(f.z-p.z)/d}
  }
  function cast(p,{x,z}){
    const f={x,z,origin:{x,z},phase:'waiting',age:0,wait:castTime+1.5+Math.random()*2.7};
    face(p,f);
    return f
  }
  function bite(f){
    const item=Fish.roll(),difficulty=Fish.difficulty(item);
    Object.assign(f,{phase:'hooked',item,difficulty,fish:{x:f.x,z:f.z,dx:1,dz:0,shape:Fish.species[item.k].shape},
      radius:1.06-.45*difficulty,needed:3+Math.round(6*difficulty),pulls:0,
      escape:0,distance:0,swim:Math.random()*Math.PI*2,hookTime:0,reel:0,miss:0})
  }
  function swim(w,p,f,dt){
    const {fish,origin,difficulty:d}=f;
    const len=World.dist(p,origin)||1,ux=(origin.x-p.x)/len,uz=(origin.z-p.z)/len;
    // A fish runs out to sea if left alone, darts sideways on a pull and
    // gradually comes closer to the angler with each successful stroke.
    f.swim+=dt*(2.4+d*2.8+f.reel*7);
    const side=(sin(f.swim)+.23*sin(f.swim*2.4))*(.98+d*.97);
    const away=f.distance*2.2-min(2.5,len*.67)*f.pulls/f.needed+.34*cos(1.6*f.swim);
    const blend=1-Math.exp(-dt*(8+d*5));
    const dx=(origin.x+ux*away-uz*side-f.x)*blend,dz=(origin.z+uz*away+ux*side-f.z)*blend;
    // Slide along irregular shores and the pier instead of crossing land.
    const {x,z}=f;
    if(water(w,x+dx,z))f.x+=dx;
    if(water(w,f.x,z+dz))f.z+=dz;
    // The fish leads the float on a short line. Ease through changes of
    // direction, and pull the fish back under the float at the water's edge.
    const speed=hypot(f.x-x,f.z-z),lead=.64/max(.001,.6*dt,speed);
    const a=f.x+lead*(f.x-x),b=f.z+lead*(f.z-z);
    const u=fish.x+(a-fish.x)*blend,v=fish.z+(b-fish.z)*blend;
    if(water(w,u,v)){fish.x=u;fish.z=v}
    else{fish.x=f.x;fish.z=f.z}
    if(speed>.001){fish.dx=f.x-x;fish.dz=f.z-z}
  }
  function step(g,dt){
    const {p,w,fishing:f}=g;
    if(g.tool!=='fishingRod'||g.guest||g.run||!w.home||p.hp<=0||!water(w,f.x,f.z))return 'cancel';
    if(World.dist(p,f)>lineLength)return 'far';
    face(p,f);
    f.age+=dt;
    if(f.phase==='waiting'){
      if(f.age>=f.wait){bite(f);return 'bite'}
      if(f.age-dt<castTime&&f.age>=castTime)return 'splash';
      return
    }
    f.hookTime+=dt;
    f.reel=max(0,f.reel-dt/.25);
    f.miss=max(0,f.miss-dt/.23);
    f.distance+=dt/(7-3.6*f.difficulty);
    if(f.distance>=1)return 'away';
    swim(w,p,f,dt)
  }
  // The radius is measured along the ground, independent of the camera.
  const inside=(f,cursor)=>World.dist(f,cursor)<=f.radius;
  function reel(f,cursor){
    if(f.phase!=='hooked'||!cursor)return;
    if(!inside(f,cursor)){
      f.miss=1;
      f.escape+=.2+.18*f.difficulty;
      return f.escape>=1?'escaped':'miss'
    }
    f.reel=1;f.miss=0;
    f.distance=max(0,f.distance-.24);
    return ++f.pulls>=f.needed?'caught':'pull'
  }
  // Visitors see the owner's rod and float. Keep the catch, mouse and
  // both failure conditions private to the owner.
  function pose({x,z,phase,age,fish,hookTime,reel,miss}){
    return {x,z,phase,age,fish,hookTime,reel,miss}
  }
  return {castTime,castError,cast,step,reel,inside,pose}
})();
