window.View=(()=>{
 const {round:R,abs,min,max,floor,sin,cos,hypot}=Math;
 const {hash,ellipse,project,inverse}=Iso;
 const treeKinds=['pine','apple','bush','ore','rock'];
 const scenery=new Set([...treeKinds,'prop','container','lamp','sign','radio','vehicle','door','dust']);
 // Uniform scale keeps the original proportions. A tall two-cell piece has
 // more headroom than a wide one. Rotating a stack never changes its model.
 const artSizes=new Map(World.collectibles.map(k=>{
   const {w,h}=Inventory.spec[k];
   if(w>1&&h>1)return [k,{scale:1.8,r:17,lift:6}];
   if(w>1)return [k,{scale:1.32,r:13,lift:5}];
   if(h>1)return [k,{scale:1.38,r:10,lift:5}];
   return [k,{scale:.76,r:7,lift:3}]
 }));
 artSizes.set('packedArt',{scale:.94,r:10,lift:4});
 const artModel=o=>o.packed?'packedArt':o.k;
 // Keep the landing points in world space. Rotation, zoom and extra redraws
 // while paused must not reroll them or consume the island's random stream.
 const landingsByBatch=new WeakMap();
 function scatter(batch,w){
   const cached=landingsByBatch.get(batch);
   if(cached)return cached;
   const {x,y,z,items}=batch;
   // A building can refund hundreds of parts. Draw these as stacks, giving
   // every material a place before repeating any of them.
   const keys=Object.keys(items).filter(k=>items[k]>0&&Inventory.spec[k]),pieces=[];
   for(let n=0;n<10;n++){
     const before=pieces.length;
     for(const k of keys)if(items[k]>n&&(n===0||pieces.length<10))pieces.push(k);
     if(before===pieces.length)break
   }
   const seed=hash(R(x*8),R(z*8),R(y*8));
   const pile=pieces.map((k,i)=>{
     const a=Iso.TAU*(seed+i/pieces.length),r=hash(i,R(seed*65536),9);
     let reach=.69+.38*r+(i%2)*.19;
     let px=x,pz=z,h=y;
     for(let j=0;j<3;j++,reach*=.58){
       const u=x+cos(a)*reach,v=z+sin(a)*reach,f=w.floor(u,v,y);
       if(f==null||abs(f-y)>1||w.obstacle(u,v,.06))continue;
       px=u;pz=v;h=w.surface(u,v,f);break
     }
     const tint=k==='seed'||k==='spore'||k.endsWith('Seed')||k==='turnip'?'#93ffae':
       k==='wood'||k==='block'||k==='charcoal'?'#ffc363':'#84e3ff';
     return {k,x:px,y:h,z:pz,a,r,tint,delay:pieces.length===1?1:i/(pieces.length-1)}
   });
   landingsByBatch.set(batch,pile);
   return pile
 }
 function create(canvas){
   const scene=canvas.getContext('2d',{alpha:false}),layer=Iso.canv(1,1);
   const sprites=layer.getContext('2d'),stampLayer=Iso.canv(224,246),stampCtx=stampLayer.getContext('2d');
   stampCtx.imageSmoothingEnabled=false;
   let holdKey,ground,source,ox=0,oy=0,cx=0,cz=0,cy=0,zoom=1,shots=[],nearby=[],debris=[],lastSize='';
   let homePlayer,digging,outline,atmosphere,royalLayer,landed;
   const halos={};
   function landFish({x,z},k,at){landed={x,z,k,at}}
   function firelight(ctx,x,y,r,power,kind='fire'){
     if(!halos[kind]){
       const halo=halos[kind]=Iso.canv(64,64);
       const ink=halo.getContext('2d'),glow=ink.createRadialGradient(32,32,0,32,32,32);
       if(kind==='wisp'){
         glow.addColorStop(0,'#c0ffefdf');glow.addColorStop(.26,'#6effdcb0');
         glow.addColorStop(.57,'#18edce55');glow.addColorStop(1,'#0abbbd00')
       }else{
         glow.addColorStop(0,'#fff7a7db');glow.addColorStop(.26,'#ffad3ea0');
         glow.addColorStop(.57,'#ff6a1648');glow.addColorStop(1,'#ff590000')
       }
       ink.fillStyle=glow;ink.fillRect(0,0,64,64)
     }
     ctx.save();ctx.globalAlpha*=power;ctx.globalCompositeOperation='screen';
     ctx.drawImage(halos[kind],x-r,y-r,2*r,2*r);
     ctx.restore()
   }
   // Save the pose before terrain clipping. Props drawn after the player can
   // then mask this silhouette with their own opaque pixels, including gaps.
   function playerOutline(x,y,clip){
     return (pixels,depth,size,cx,cy,...args)=>{
       if(outline?.size!==size){
         const ctx=Iso.canv(size,size).getContext('2d'),image=ctx.createImageData(size,size);
         outline={ctx,image,size,pose:new Uint32Array(pixels.length),ink:new Uint32Array(image.data.buffer)}
       }
       outline.pose.set(pixels);
       outline.x=x-cx;outline.y=y-cy;outline.ready=false;
       clip?.(pixels,depth,size,cx,cy,...args)
     }
   }
   function traceBehind(ctx,art,x,y){
     const {size,pose,ink,image}=outline;
     const dx=x-outline.x,dy=y-outline.y;
     if(dx>=size||dy>=size||dx+art.width<=0||dy+art.height<=0)return;
     if(!outline.ready){
       for(let i=0;i<pose.length;i++)ink[i]=pose[i]?Ground.silhouette(pose,i,size):0;
       outline.ready=true
     }
     const mask=outline.ctx;
     mask.putImageData(image,0,0);
     mask.globalCompositeOperation='destination-in';
     mask.drawImage(art,dx,dy);
     ctx.drawImage(mask.canvas,outline.x,outline.y)
   }
   // The cape and raised gauntlets have moving gaps. Use the same live
   // depth-tested silhouette as pointer picking, never the boss's bounding box.
   function traceBehindKing(ctx,marker){
     const {size,pose,ink,image}=outline;
     const dx=R(outline.x-marker.left-kickX),dy=R(outline.y-marker.top-kickY);
     const n=marker.size;
     if(dx>=n||dy>=n||dx+size<=0||dy+size<=0)return;
     ink.fill(0);
     for(let v=max(0,-dy);v<min(size,n-dy);v++)for(let u=max(0,-dx);u<min(size,n-dx);u++){
       const i=v*size+u;
       if(pose[i]&&marker.pixels[(v+dy)*n+u+dx])ink[i]=Ground.silhouette(pose,i,size)
     }
     outline.ctx.putImageData(image,0,0);
     outline.ready=false;
     ctx.drawImage(outline.ctx.canvas,outline.x,outline.y)
   }
   let carryOffset=0,station=null,reveal=0,focus=0,houseFocus=0;
   // Local presentation follows the visible encounter. No camera, music
   // or scenery timers travel in the host snapshot.
   let encounter,wide=0;
   function arena(ctx,w,c,boss,p,sight,projectShot,quiet){
     if(encounter&&(encounter.world!==w||!c||c.clock<encounter.last))encounter=null;
     const seen=boss&&Combat.eyeInView(boss,p,sight);
     if(seen){
       if(!encounter||encounter.id!==boss.id||encounter.kind!==boss.kind){
         const {x,z}=boss.anchor||boss;
         encounter={world:w,id:boss.id,kind:boss.kind,x,z,start:c.clock}
       }
       encounter.last=c.clock;
       if(boss.enraged)encounter.phase??=c.clock
     }
     // A short break behind a pillar should not restart the score.
     if(encounter&&c.clock-encounter.last>1.45)encounter=null;
     const a=encounter;
     Sound.encounter?.(a?.kind,a?.phase!=null);
     if(!a||a.kind==='seven'||a.kind==='quixote'||!sight.visible(a))return;
     const gold=a.kind==='goldLord',ice=a.kind==='frostEye';
     const age=c.clock-a.start,second=a.phase!=null;
     const fade=1-smooth((c.clock-a.last-.18)/1.23);
     const t=second?c.clock-a.phase:age;
     const rise=smooth(t/(gold?2:1.2)),pulse=quiet?0:sin(age*5);
     ctx.save();
     // A perimeter of recessed lights, behind all warnings and bodies.
     const count=gold?16:12;
     for(let i=0;i<count;i++){
       const b=i*Iso.TAU/count,dx=cos(b),dz=sin(b);
       const r=gold?7.5:5.6,x=a.x+r*dx,z=a.z+r*dz;
       if(!sight.visible({x,z})||w.solid(x,z)||!Combat.royalReach(a,{x,z},w.solid))continue;
       const [u,v]=projectShot(x,z,.05);
       const lit=smooth((age-i/count*.7)*3);
       ctx.globalAlpha=fade*lit*(.46+(second?.33*rise:.04)+pulse*.075);
       const color=gold?'#ffe487':ice?'#9aecff':second?'#ff673c':'#ffbf52';
       if(!quiet&&second&&ctx.createRadialGradient){
         const halo=ctx.createRadialGradient(u,v,0,u,v,24);
         halo.addColorStop(0,color+'a0');halo.addColorStop(1,color+'00');
         ctx.globalAlpha*=rise;ctx.fillStyle=halo;ctx.fillRect(u-24,v-24,48,48)
       }
       if(gold){
         const span=3+R(3*rise);
         for(let j=-span;j<=span;j++){
           const d=span-abs(j);
           ctx.fillStyle='#77313c';ctx.fillRect(u-d-1,v+j,2*d+3,1);
           ctx.fillStyle=d<2?color:'#d3812d';ctx.fillRect(u-d,v+j,2*d+1,1)
         }
         ctx.fillStyle='#fffac5';ctx.fillRect(u-1,v-2,3,5)
       }else{
         ctx.fillStyle='#182b42';ctx.fillRect(u-6,v-2,12,5);
         ctx.fillStyle=color;
         for(let j=-4;j<=4;j+=4)ctx.fillRect(u+j-1,v-1,3,3)
       }
       if(!quiet&&second&&ice){
         ctx.fillStyle='#cefaff';
         for(let j=0;j<3;j++){
           const f=(age*.9+hash(i,j))%1;
           ctx.globalAlpha=fade*rise*.65*sin(Math.PI*f);
           ctx.fillRect(R(u+55*f-26),R(v-52+f*46+j*8),6,1)
         }
       }
     }
     ctx.restore()
   }
   const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
   let kickScene,impactStamp,trauma=0,kickAge=0,kickX=0,kickY=0,dirX=0,dirZ=0;
   function impulse(w,impact,dt,strength){
     kickX=kickY=0;
     if(w!==kickScene){kickScene=w;impactStamp=undefined;trauma=0}
     if(!strength){trauma=0;impactStamp=impact?.at;return}
     // Real frame time keeps the kick short even during a heavy hit stop.
     trauma=max(0,trauma-dt*3.35);kickAge+=dt;
     if(impact&&(impactStamp===undefined||impact.at>impactStamp)){
       impactStamp=impact.at;kickAge=0;
       dirX=impact.dx;dirZ=impact.dz;
       const base=impact.dead ? .83 : impact.heavy ? .71 : impact.light ? .32 : impact.melee ? .55 : .46;
       trauma=min(.94,trauma*.34+base*min(1.1,.63+.37*impact.power))
     }
     if(!trauma)return;
     const [x,y]=Iso.heading(dirX,dirZ),size=10*trauma*trauma*strength;
     const back=size*cos(kickAge*76),side=size*.31*sin(kickAge*107);
     kickX=R(-x*back+y*side);kickY=R(-y*back-x*side)
   }
   const smooth=n=>{const t=max(0,min(1,n));return t*t*(3-2*t)};
   // Three tremors, with quiet intervals to aim between them. Use the same
   // camera offset as hit reactions so the cursor stays on its world target.
   function tideQuake(progress,time,strength){
     const pulse=(peak,span)=>smooth(1-abs(progress-peak)/span);
     const size=strength*(3.7*pulse(.045,.065)+2.7*pulse(.49,.087)+4.6*pulse(.91,.09));
     kickX+=R(size*(sin(time*47)+.33*sin(time*81)));
     kickY+=R(size*(.68*cos(time*53)+.26*sin(time*92)))
   }
   // Frequent short shivers, capped at one world-buffer pixel per axis.
   function tideShiver(sky,strength){
     const t=sky.tideAge,n=Math.floor(t/1.8),age=t-1.8*n-.38*hash(n,208);
     const span=.75+.59*hash(n,209);
     if(age<=0||age>=span)return;
     const size=1.19*Math.sqrt(strength)*sky.tide*smooth(sky.tideLeft)*sin(Math.PI*age/span);
     kickX+=R(size*sin(t*43+3*sin(t*4)));
     kickY+=R(size*.87*cos(t*57))
   }
   function tideSky(ctx,width,height,warning,tide){
     // A violet front closes over the horizon before the rain turns blue.
     // Leave the centre open for silhouettes and combat telegraphs.
     const x=width*.5,y=height*.46,r=hypot(x,height*.54);
     function shade(amount,centre,rim){
       if(!amount)return;
       const gradient=ctx.createRadialGradient(x,y,r*.1,x,y,r);
       gradient.addColorStop(0,centre);
       gradient.addColorStop(1,rim);
       ctx.globalAlpha=amount;
       ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height)
     }
     ctx.save();
     shade(warning,'#6636a54f','#260d5edb');
     shade(tide,'#183d851a','#020e30bc');
     ctx.restore()
   }
   function tideRain(ctx,fill,width,height,amount,time,px,py){
     const steady=reducedMotion?.matches;
     const count=min(610,Math.ceil(width*height/(steady?1260:620)));
     const t=steady?0:time;
     // The broadest drops are closest to the lens, with a narrow cobalt
     // highlight so the indigo streaks stay visible against night skies.
     for(let i=0;i<count;i++){
       const speed=hash(i,31),near=speed>.73;
       const fall=t*(202+speed*174);
       const x=(hash(i,36)*width+fall*.29)%width,y=(hash(i,37)*(height+14)+fall)%(height+14)-14;
       const gap=(x-px)**2+(y-py+19)**2;
       ctx.globalAlpha=(.45+.5*speed)*amount*(gap<1800?.29:1);
       const h=near?4:3;
       fill(x,y,1,h,'#123e98');
       fill(x+1,y+h,near?2:1,h,'#091f67');
       fill(x+2,y+h*2,near?2:1,h-1,near?'#2556bd':'#1642a0');
       if(near)fill(x+3,y+h*2+2,1,2,'#6697f3')
     }
   }
   function position(){
     kickX=kickY=0;
     const [u,v]=project(cx,cz,cy);
     ox=R(canvas.width/2-u);oy=R(canvas.height*.518-v+carryOffset)
   }
   let screenProject=project;
   const screen=(x,z,h=0)=>{let [u,v]=screenProject(x,z,h);return [R(ox+u),R(oy+v)]};
   function fixturePoint(o,x,z,h){
     const [dx,dz]=World.offset(o.turn,x,z);
     return screen(o.x+dx,o.z+dz,(o.y||0)+h)
   }
   // Pick the painted body, not the floor behind a tall enemy. The model
   // renderer shares a scratch buffer, so retain each visible silhouette.
   const targets=[];
   const craftSigns=[];
   const chatHeads={mine:null,peer:null},mineHead={},peerHead={},barOffset=45;
   // Use the painted pose (after clipping), including jumps and camera shake.
   // A cabin may also scale the canvas around its centre after rasterization.
   function chatHead(hero,x,y,h,width,height,scale){
     const u=.5+(x/width-.5)*scale,feet=.5+(y/height-.5)*scale;
     if(u<0||u>=1||feet<=0||feet-h*scale/height>=1)return;
     const head=hero?mineHead:peerHead;
     head.x=u;
     head.y=feet-(hero?h:max(h,barOffset))*scale/height;
     head.feet=feet;
     if(hero)chatHeads.mine=head;
     else chatHeads.peer=head
   }
   let targetCount=0;
   const landings=new WeakMap();
   function targetAt(x,y){
     for(let i=targetCount-1;i>=0;i--){
       const t=targets[i],u=floor(x-t.left),v=floor(y-t.top);
       if(t.o.hp>0&&u>=0&&v>=0&&u<t.size&&v<t.size&&t.pixels[v*t.size+u])return t.o
     }
   }
   function look(e,p){
     if(!e||e.pointerType==='touch')return null;
     const rect=canvas.getBoundingClientRect();
     const [cx,cy]=screen(p.x,p.z,(source?.surface?.(p.x,p.z,p.y)??p.y)+(p.lift||0)+.84);
     const px=(e.clientX-rect.left)*canvas.width/rect.width;
     const py=(e.clientY-rect.top)*canvas.height/rect.height;
     const target=targetAt(px,py);
     const u=px-cx+kickX,v=py-cy+kickY;
     // Ignore the centre of the character, where one pixel can reverse yaw.
     if(!target&&hypot(u,v)<5)return null;
     const [x,z]=target?[target.x-p.x,target.z-p.z]:inverse(u,v),length=hypot(x,z);
     if(length<.001)return null;
     return {x:x/length,z:z/length}
   }
   function pointer(e,feet=0,tunnel=false){
     const rect=canvas.getBoundingClientRect(),u=(e.clientX-(rect.left||0))/rect.width*canvas.width-ox,v=(e.clientY-(rect.top||0))/rect.height*canvas.height-oy;
      const target=targetAt(u+ox,v+oy);
      const [x,z]=target?[target.x,target.z]:inverse(u+kickX,v+kickY,feet);
      let hit=nearby.slice().reverse().find(a=>{
        const du=u+ox-a.px,dv=v+oy-a.py;
        if(a.sprite&&!a.sprite.contains(du,dv))return false;
        if(a.model){
          const m=a.model,uu=floor(du)+m.ox,vv=floor(dv)+m.oy;
          if(uu<0||uu>=m.canvas.width||vv<0||vv>=m.canvas.height||m.elevation[uu+vv*m.canvas.width]===-128)return false
        }else if(!a.sprite&&(abs(du)>=a.w||dv<=-a.h||dv>=3))return false;
        return !ground?.mask.covers(u,v,a.py-oy,a.feet??a.o.y??0,a.model,du,dv)
      });
      // A one-block rim can cover the entire floor. The pick can still
      // dig underfoot, but building always uses the visible face.
      if(digging?.tool==='pick'&&!digging.display&&!tunnel&&!hit&&feet===digging.p.y&&
         R(x)===R(digging.p.x)&&R(z)===R(digging.p.z)){
        return {x:R(x),z:R(z),y:feet,aim:{x,z}}
      }
      const terrain=ground?.at(u,v),level=terrain?.face?.y;
      const cell=terrain&&(!tunnel||level>feet&&level<=feet+2)?terrain:{x:R(x),z:R(z),y:feet};
      const tile={...cell,aim:{x,z},o:tunnel?undefined:hit?.o};
      if(homePlayer?.tool==='fishingRod'){
        // Sea level lies below the walkable plane, so even the next tile
        // can be wrong if we use the building cursor for a cast.
        const point=tile.cursor=FishingView.cursor(ground,u,v,terrain);
        tile.sea=terrain||hit||Reefs.occupies(source,point.x,point.z)?null:point
      }
      return tile
   }
   // Reuse this frame's visible, pickable sprites for the tutorial. The canvas
   // may also be magnified by CSS inside a building.
   function guideBounds(kind,p){
     let best,dist=Infinity;
     for(const a of nearby){
       const {o,px,py,w,h,model,sprite}=a;
       if(kind==='resource'?!o.resource:o.kind!==kind||o.used)continue;
       const d=World.dist(o,p);
       if(d>=dist||px<0||px>=canvas.width||py<0||py>=canvas.height)continue;
       dist=d;
       best=sprite?{left:px-sprite.x,top:py-sprite.y,width:sprite.canvas.width,height:sprite.canvas.height}:
         {left:px-w,top:py-h,width:2*w,height:h+(model?.down||4)}
     }
     if(!best)return;
     const r=canvas.getBoundingClientRect(),sx=r.width/canvas.width,sy=r.height/canvas.height;
     return {left:r.left+best.left*sx,top:r.top+best.top*sy,width:best.width*sx,height:best.height*sy}
   }
   function fx(o,color='#fff4a6',n=10){
     for(let i=0;i<n;i++)debris.push({x:o.x,z:o.z,y:o.y??source?.heightAt?.(o.x,o.z)??0,vx:Math.random()*1.8-.9,vz:Math.random()*1.8-.9,v:Math.random()*3+2,t:0,color})
   }
   // Keep each footfall in world space, including on turns and camera orbits.
   // Use actual travel, since the player can aim opposite the way they run.
   const runners=new WeakMap(),footfalls=[];
   function kickDust(o,feet,t){
     const step=floor(t*17/Math.PI);
     let last=runners.get(o);
     if(!last){last={};runners.set(o,last)}
     const fresh=last.t==null||t-last.t>.1;
     const vx=fresh?o.leanX:o.x-last.x,vz=fresh?o.leanZ:o.z-last.z;
     last.x=o.x;last.z=o.z;last.t=t;
     if(step===last.step)return;
     const speed=hypot(vx,vz);
     if(!(speed>.00001))return;
     last.step=step;
     footfalls.push({x:o.x,z:o.z,y:o.y,feet,dx:vx/speed,dz:vz/speed,t,step})
   }
   // One orbit around the live world. Store only the target and travel time,
   // never a picture of the scene. Closing midway reverses the same movement.
   let shopView=null,counterLayout=null;
   // On a hostile hit return control immediately, even during the turn.
   function cancelConversation(){shopView=counterLayout=null}
   // The live lens is temporary. Retain its screen axes for the next input frame.
   function movement(x,y){
     const axis=counterLayout?.right;
     return axis?[axis[0]*x-axis[1]*y,axis[1]*x+axis[0]*y]:Iso.movement(x,y)
   }
   // At eye level even a building several streets away can cover both
   // speakers. Test the two parallel camera rays once on entry, not each
   // time a player steps across the other person's screen position.
   function conversationTurn(w,p,o){
     const dx=p.x-o.x,dz=p.z-o.z,distance=hypot(dx,dz);
     const [vx,vz]=Iso.movement(0,1),start=Math.atan2(vx,vz);
     const axis=distance>.06?Math.atan2(dx,dz):start;
     const shoulder=distance>.06?Math.asin(min(.86,1.12/distance)):0;
     const blocks=[];
     function add(b,width,depth,height,weight){
       if(abs(b.x-o.x)>width+42||abs(b.z-o.z)>depth+42)return;
       blocks.push({x:b.x,z:b.z,width,depth,top:height+(b.y??w.heightAt?.(b.x,b.z)??0),weight})
     }
     const inside=w.houseAt?.(p.x,p.z);
     for(const b of w.houses||[])if(b!==inside)add(b,b.w+1,b.d+1,b.w>10?11:b.loft?7:4,1);
     for(const b of w.vehicles||[])add(b,b.w/2+.38,b.d/2+.38,2.5,1);
     // Home furnishings and trees can also be faded by the normal actor
     // pass. Prefer a clear patch but never sacrifice both faces for one.
     for(const b of w.home?w.objects:w.near(o.x,o.z,10)){
       if(b===o||b.gone||b.open||abs(b.x-o.x)>12||abs(b.z-o.z)>12)continue;
       const size=World.dimensions(b.kind,w.home?w.turnOf(b):0);
       if(size&&b.kind!=='dock')add(b,size[0]/2+.7,size[1]/2+.7,3,.014);
       if(b.site===true)add(b,3,3,5,.04)
     }
     function blocked(a,x,z,rise){
       let cost=0;
       // Orthographic rays rise by about 0.126 tiles per horizontal tile
       // with the close lens, and more during the initial overhead turn.
       const ix=1/(x||1e-9),iz=1/(z||1e-9),feet=a.y||0;
       for(const b of blocks){
         const u=(b.x-a.x)*ix,v=(b.z-a.z)*iz,rx=b.width*abs(ix),rz=b.depth*abs(iz);
         const depth=max(0,u-rx,v-rz);
         if(depth>min(40,u+rx,v+rz))continue;
         const cover=b.top-feet-depth*rise;
         if(cover>.18)cost=max(cost,b.weight*min(1,cover/1.7)*min(1,7/depth))
       }
       for(let d=.75;d<38;d+=.75){
         const u=a.x+d*x,v=a.z+d*z,h=w.home?w.get(u,v)?.at(-1):w.heightAt(u,v);
         if(h>feet+.45+rise*d)return max(cost,min(1,(h-feet-rise*d)/1.7))
       }
       return cost
     }
     let best=Infinity,turn=0;
     for(let i=0;i<64;i++){
       const offset=shoulder+i*Iso.TAU/64,angle=axis+offset;
       const arc=Math.atan2(sin(angle-start),cos(angle-start));
       const gap=distance*sin(offset);
       const x=sin(angle),z=cos(angle);
       let score=blocked(p,x,z,.126)+blocked(o,x,z,.126);
       score+=max(0,min(distance*.86,1.12)-abs(gap))*2;
       score+=abs(arc)*.01;
       // Prefer a view over the player's shoulder with the speaker facing
       // us. A clear reverse angle still beats looking through a wall.
       if(distance>.06)score+=(1-cos(offset-shoulder))*.05+(gap<0?.35:0)+
         max(0,.4-cos(offset))*.88+(cos(offset)<0?.1:0);
       if(score>=best)continue;
       const mid=start+arc*.5;
       score+=.04*(blocked(p,sin(mid),cos(mid),.53)+blocked(o,sin(mid),cos(mid),.53));
       if(score<best){best=score;turn=arc}
     }
     return turn*2/Math.PI
   }
   function draw(g,dt,portraitY=0){
     if(portraitY)return drawScene(g,dt,null,portraitY);
     const target=g.counter;
     if(shopView?.world!==g.w)shopView=null;
     if(target&&target.station!==shopView?.target.station){
       const step=conversationTurn(g.w,g.p,target.station);
       shopView={world:g.w,target,progress:0,age:0,step,coins:g.s.coins}
     }else if(target)shopView.target=target;
     const v=shopView;
     counterLayout=null;
     if(!v)return drawScene(g,dt);
     const steady=reducedMotion?.matches;
     v.progress=steady?+!!target:max(0,min(1,v.progress+(target?dt/.68:-dt/.48)));
     if(!v.progress&&!target){shopView=null;return drawScene(g,dt)}
     if(!steady)v.age+=dt;
     if(v.coins!==g.s.coins){v.coins=g.s.coins;v.greet=v.age}
     const mix=smooth(v.progress);
     const compact=innerWidth<=700&&innerWidth<=innerHeight||innerWidth<=600;
     const ratio=innerWidth/innerHeight;
     const targetSize=compact?min(246,460*ratio):min(620,318*ratio);
     const unit=min(.18/ratio,compact?.202:.151);
     const scale=1+(targetSize*unit/Math.hypot(22,10)-1)*mix;
     const tilt=smooth((v.progress-.2)/.8);
     const lens={post:v.target.station,mix,scale,unit:scale*Math.hypot(22,10),
       pitch:.588-.463*tilt,center:compact?.56:.66,targetSize};
     return Iso.withLens(v.step*smooth(v.progress/.82),tilt,scale,()=>drawScene(g,dt,lens))
   }
   function drawScene(g,dt,lens,portraitY=0){
     screenProject=lens?Iso.captureProjection():project;
     let ctx=scene;
     const {p,w,s,t,run,peer}=g;
     if(chatHeads.mine||chatHeads.peer)chatHeads.mine=chatHeads.peer=null;
     const bubbles=!!(peer&&!portraitY&&!lens&&!g.passage&&!g.crossing?.active&&
       g.chat?.available&&g.chat.bubbleUntil>performance.now());
     const golden=w.map?.id==='goldrealm';
     function flake(pixels,size,cover){
       for(let i=0;i<pixels.length;i++)if(pixels[i])pixels[i]=Iso.goldLeaf(pixels[i],i%size,i/size|0,cover)
     }
     function goldMask(o,clip){
       if(!golden)return clip;
       const cover=Iso.goldCover(o.x,o.z);
       return (pixels,depth,size,...rest)=>{
         flake(pixels,size,cover);
         clip?.(pixels,depth,size,...rest)
       }
     }
     const voyage=g.passage||g.crossing?.departingBoat();
     const ferry=voyage&&Iso.withLens(voyage.boat.yaw,0,1,()=>Iso.model('boat'));
     const combat=g.passage?null:(g.guest&&g.coopView)||run?.c||g.practice;
     const projectShot=(x,z,h=0,absolute=false)=>screen(x,z,absolute?h:h+(run?w.heightAt(x,z):w.floor(x,z,p.y)??p.y));
     const cut=max(10,w.peak||0);
     if(!w.map?.liner&&!golden&&!combat?.grove&&zoom<.55)zoom=.55;
     const boss=combat&&Combat.frostEye(combat);
     const rotor=boss?.kind==='quixote'?boss:combat?.mill?.fall?combat.mill:null;
     const nearMill=rotor&&!lens&&hypot(rotor.x-p.x,rotor.z-p.z)<22;
     const stag=boss?.kind==='seven'&&boss;
     const king=boss?.kind==='goldLord'&&boss;
     const ceremony=king?.charge?.skill==='coronation';
     const action=king&&(king.rush?.distance||king.charge?.skill==='goldDrive'||ceremony);
     const engage=king&&!lens&&!portraitY&&Combat.eyeInView(king,p,g.sight());
     // Render to one stable, wider buffer throughout a royal fight.
     // Magnification changes only the CSS scale, including pointer picking.
     const widen=engage&&!reducedMotion?.matches;
     wide=widen?wide+((action?1:0)-wide)*(1-Math.exp(-dt*(action?7:4))):0;
     const frameMill=nearMill&&(!rotor.fall||combat.clock-rotor.fall.at<2.4);
     const scale=frameMill?min(zoom,.69):stag&&combat.grove?min(zoom,!stag.alert||stag.seven?.skill==='wake' ? .94 : .72):widen?min(zoom,1.02):zoom;
     const ratio=innerWidth/innerHeight,baseWidth=min(760,max(377,363*ratio))/scale;
     const side=combat?.grove?min(baseWidth,ratio*795,1010):baseWidth;
     const viewSize=lens?side+(lens.targetSize-side)*lens.mix:side;
     const width=R(viewSize),height=R(viewSize/ratio);
     const amount=lens?.mix||0,unit=lens?.unit||24,mult=lens?.scale||1;
     const {post}=lens||{};
     const bodyScale=mult*(1-.12*amount);
     function social(o,k){
       if(o.gesture)return {gesture:o.gesture.name,gestureTime:o.gesture.time};
       if(reducedMotion?.matches||o.moving||o.restraint)return;
       if(o===post&&g.counter){
         const age=shopView.age;
         if(g.counter.gesture)return {gesture:g.counter.gesture,gestureTime:max(0,t-g.counter.gestureAt)};
         if(shopView.greet!=null)return {gesture:'鞠躬',gestureTime:age-shopView.greet};
         return {gesture:'挥手',gestureTime:max(0,age-.32)}
       }
       if(k!=='worker'&&!o.keyNpc)return;
       const phase=t+(o.characterId??0)*3.91;
       const elapsed=phase%7;
       if(elapsed<2)return {gesture:['挥手','歪头','点头','欢呼'][floor(phase/7)%4],gestureTime:elapsed}
     }
     if(lastSize!==width+'-'+height){canvas.width=width;canvas.height=height;lastSize=width+'-'+height;ctx.imageSmoothingEnabled=false}
     const hand=w.home?(g.guest?g.remoteHand:g.hand?.()):null;
     const fishing=g.guest?hand?.fishing:g.fishing;
     let rodTip;
     const {job,held}=hand||{},heldId=held&&[held.x,held.z,held.y,held.kind].join(',');
     const smithyLit=w.home&&World.knows(s,'furnace');
     const smithy=smithyLit?Buildings.smithyModel(true,t):'smithy';
     const furnaceLit=kind=>kind==='blastFurnace'||kind==='metallurgy'||kind==='smithy'&&smithyLit;
     const load=held&&!treeKinds.includes(held.kind)&&Object.hasOwn(World.size,held.kind)?
       Iso.model(Buildings.homeModel(held.kind==='smithy'?smithy:held.kind,held.turn,held.open)):null;
     // Pan up to fit tall loads at close zoom without resizing the object.
     let extra=0;
     if(held&&!g.guest){
       const plant=!load&&treeKinds.includes(held.kind)?Nature.sprite(held.kind,held.variant):null;
       const top=load?load.up+max(0,load.down-3):plant?.up??plant?.y??0;
       const grip=Skins.carryPoint(g.mySkin,{tool:'carry',gear:g.playerGear()})[1];
       extra=min(height*.29,max(0,top-grip+7+(p.lift||0)*Iso.Y-height*.518))
     }
     // The carried shell is only a preview. Show the furniture left at
     // its old position, even if the player walks through that footprint.
     function cabinOf(o){
       const room=w.cabinAt?.(o.x,o.z,o.y);
       if(room&&held?.kind===room.kind&&held.x===room.x&&held.z===room.z)return;
       return room
     }
     const cabin=cabinOf(p);
     const address=cabin||w.houseAt?.(p.x,p.z);
     // Leave room above the crown for the boss bar, including after a camera turn.
     if(engage){
       const [,dy]=project(king.x-p.x,king.z-p.z);
       extra=min(height*.226,max(0,149-dy-height*.39))
       if(widen&&action){
         // Follow the same seal as the floor warning, even during steering.
         const q=king.rush||king.charge;
         const mark=q.landing||{x:(q.x??king.x)+king.dx*(q.distance||0),z:(q.z??king.z)+king.dz*(q.distance||0)};
         const [,end]=project(mark.x-p.x,mark.z-p.z);
         const need=ceremony?211:264;
         extra=max(extra,min(height*.24,max(0,need-height*.518-min(dy,end))))
       }
     }
     if(stag&&combat.grove)extra=46;
     if(frameMill)extra=rotor.fall?32:74;
     if(w.map?.id==='millvale')extra=48;
     if(portraitY)extra=portraitY;
     carryOffset+=(extra-carryOffset)*(1-Math.exp(-dt*(king?7:16)));
     if(abs(carryOffset)<.1)carryOffset=0;
     const house=address||null;
     const ship=house?.decks?house:null;
     const dynamic=g.own.dynamicLighting!==false;
     if(w!==source||!ground||heldId!==holdKey||ground.dynamic!==dynamic){
       const start=g.trace?.active?performance.now():null;
       holdKey=heldId;
       if(held||ground?.dynamic!==dynamic||!ground.rebuild?.(w,s,cut,g.fieldJobs))
         ground=Ground.bake(w,s,cut,held,dynamic,g.fieldJobs);
       g.trace?.cost('terrain',start);
       if(!source||w.map!==source.map||w.home!==source.home){
         atmosphere=null;
         cx=p.x;cz=p.z;cy=w.surface?.(p.x,p.z,p.y)??p.y;debris=[];footfalls.length=0;station=null;reveal=focus=0
       }
       source=w
     }
     // Track a point in the world so turning never snaps the follow camera.
     const blend=1-Math.exp(-dt*11);
     const feetY=w.surface?.(p.x,p.z,p.y)??p.y;
     const inside=w.roomAt?.(p.x,p.z),near=w.nearbyStation?.(p.x,p.z);
     if(near&&near!==station){station=near;reveal=focus=0}
     const distance=near?hypot(p.x-near.x,p.z-near.z-3):Infinity;
     // A doorway can attract the camera without exposing the room outside.
     reveal=inside?reveal+(1-reveal)*(1-Math.exp(-dt*18)):0;
     if(reveal>.997)reveal=1;
     focus+=((inside?1:smooth((1.65-distance)/1.2))-focus)*blend;
     if(!near&&focus<.002){focus=0;station=null}
     // Magnify the persistent scene instead of reallocating the terrain
     // buffer on every frame of the transition. Pointer math uses its rect.
     const small=!!cabin||address?.w<=6;
     houseFocus+=((small?1:0)-houseFocus)*blend;
     const magnify=1+focus*max(0,min(.88,width/290-1,height/214-1))+
       houseFocus*max(0,min(.6,width/((address?.w||5)*54+80)-1,height/255-1));
     const framing=(1+(magnify-1)*(1-amount))*(1+(stag?0:zoom/scale-1)*(1-wide));
     const canvasScale=canvas.style&&framing>1.001?framing.toFixed(4):'';
     if(canvas.style)canvas.style.transform=canvasScale?'scale('+canvasScale+')':'';
     const lock=focus*.72;
     // Keep both ends of the line in view while walking along the shore.
     const cast=g.fishing?.origin,pan=cast?min(.48,g.fishing.age*.75):0;
     const focusBoss=frameMill?rotor:stag;
     const track=frameMill?.48:stag&&combat.grove&&!lens ? .44 : 0;
     cx+=(p.x+(track?(focusBoss.x-p.x)*track:0)+(station?station.x-p.x:0)*lock+(small?(address.x-p.x)*houseFocus*.68:0)+(cast?(cast.x-p.x)*pan:0)-cx)*blend;
     cz+=(p.z+(track?(focusBoss.z-p.z)*track:0)+(station?station.z-p.z:0)*lock+(small?(address.z-p.z)*houseFocus*.68:0)+(cast?(cast.z-p.z)*pan:0)-cz)*blend;
     // At the widest zoom, frame both the approach and the lantern atop
     // the keep. Keep combat and the cutaway on the usual floor plane.
     const skyline=golden&&!address&&zoom<.55?
       12*smooth((.55-zoom)/.27)*smooth((42-hypot(p.x-112,p.z-92))/18):0;
     cy+=(feetY+focus*.63+skyline-cy)*(1-Math.exp(-dt*7));
     position();
     if(lens){
       const [x,y]=screen(post.x,post.z,post.y||0),[heroX]=screen(p.x,p.z,p.y);
       const shift=(x-heroX)*.5;
       ox+=R((width/2+shift-x)*amount);oy+=R((height*lens.center-y)*amount);
       const [left,top]=fixturePoint(post,0,.72,.54);
       counterLayout={left:left/width,top:top/height,span:1.97*unit/width,amount,right:Iso.movement(1,0)};
       const [targetX,targetY]=screen(post.x,post.z,post.y||0);
       lens.x=targetX;lens.heroX=screen(p.x,p.z,p.y)[0];
       lens.depth=project(post.x,post.z)[1];lens.heroDepth=project(p.x,p.z)[1];
       counterLayout.x=targetX/width;counterLayout.head=(targetY-unit*2)/height
     }
     const reduceFlash=g.own.reduceFlash||reducedMotion?.matches;
     const shake=reducedMotion?.matches?0:(g.own.shake??100)/100;
     const day=Vision.daylight(s.minute),weather=World.weather(s,w.map);
     const localHand=run?.c.hands[g.guest?1:0];
     const outgoing=localHand?.impact,incoming=localHand?.received;
     impulse(w,incoming&&(!outgoing||incoming.at>=outgoing.at)?incoming:outgoing,dt,shake);
     if(shake&&weather.warning)tideQuake(weather.warning,t,shake);
     if(shake&&weather.kind==='highTide')tideShiver(weather,shake);
     if(shake&&combat)for(const f of combat.fx){
       const echo=f.skill==='goldDrive'&&f.echo,span=echo?.14:.23;
       if(f.age>=span||!(echo||f.warden==='slam'||f.skill==='goldSlam'))continue;
       const near=smooth(1-hypot(f.x-p.x,f.z-p.z)/(echo?5:9));
       const force=echo?(echo===3?4:3):f.warden?5:7;
       if(near&&g.sight().visible(f))
         kickY+=R(shake*near*force*(1-f.age/span)**2*cos(f.age*68))
     }
     if(shake&&nearMill)kickY+=R(shake*MillView.quake(rotor.mill));
     if(shake&&stag)kickY+=R(shake*SevenView.quake(stag.seven));
     ox+=kickX;oy+=kickY;
     const sight=g.sight(),outdoors=sight.outdoors&&!address&&!lens;
     homePlayer=w.home&&!g.guest?g:null;
     digging=outdoors&&w.home&&p.y<0?g:null;
     const groundStart=g.trace?.active?performance.now():null;
     ground.update(ox,oy,width,height,house,p,sight,lens);
     g.trace?.cost('ground',groundStart);
     if(lens)ground.mask.beginCloseUp();
     const hover=g.pointerEvent&&!run&&!g.guest&&!lens?pointer(g.pointerEvent,p.y):null;
     const hasBottle=g.own.weapon==='poisonPotion'||g.own.offhand==='poisonPotion';
     const aimingPoison=hasBottle&&!g.inputLocked&&!lens&&!g.passage&&p.hp>0&&!p.itemUse&&!p.gather&&(run||g.heldWeapon());
     if(canvas.style)canvas.style.cursor=aimingPoison||g.tool==='fishingRod'?'crosshair':'';
     const fill=(x,y,a,b,col)=>{ctx.fillStyle=col;ctx.fillRect(R(x),R(y),a,b)};
     fill(0,0,width,height,w.theme==='snow'?'#185582':'#138fad');
     ctx.drawImage(ground.canvas,ox-ground.ox,oy-ground.oy);
     const openSky=sight.outdoors&&!cabin&&!w.sheltered?.(p.x,p.z);
     const tide=openSky?(weather.tide||0):0;
     const warning=weather.kind==='highTide'?1-(weather.tide||0):
       smooth((weather.warning||0)*(reduceFlash?6:18));
     // Overcast skies soften the light while retaining outdoor shadows.
     const fog=openSky?(weather.fog||0):0;
     const clouds=.52*fog+.65*(weather.rain||0)+.6*(weather.snow||0);
     const sunlight=dynamic&&openSky&&!lens?(.36+.64*day)*(1-clouds):0;
     const sunStart=g.trace?.active?performance.now():null;
     const sun=sunlight>0?ground.daylight(ctx,ox,oy,sunlight,s.minute,fog===1||!day):null;
     g.trace?.cost('light',sunStart);
     const mist=fog?(atmosphere??=Atmosphere.create()):null;
     if(mist)mist.begin(ground,w,day,tide);
     if(w.home&&outdoors&&fog>.28&&!reducedMotion?.matches)
       Reefs.shadows(ctx,s,ground,ox,oy,width,height,fog);
     const sway=o=>openSky&&!lens&&!reducedMotion?.matches?
       max(-4,min(4,Nature.wind(o,t,weather)+(stag?R(SevenView.quake(stag.seven)):0))):0;
     const snow=w.theme==='snow',lab=w.theme==='lab',eye=lab&&run&&Combat.frostEye(combat||run.c);
     for(let i=0;i<ground.foam.length;i++){
       let [x,y,d]=ground.foam[i];if(x+ox<0||x+ox>width||y+oy<0||y+oy>height)continue;
       if(abs(d-6-3*sin(t*1.9+x*.097+y*.07))<1)fill(x+ox,y+oy,2,1,'#e5fffab0');
     }
     for(const [x,y,v] of ground.shimmer){
       let a=x+ox+4*sin(t*.7+v*7),b=y+oy;if(a<0||a>width||b<0||b>height)continue;
       let pulse=sin(t*2.1+v*46+x*.023);
       if(pulse>.985){fill(a,b-2,1,5,'#edffff');fill(a-2,b,5,1,'#edffff')}
       else if(pulse>.15)fill(a,b,R(2+v*6),1,pulse>.82?'#c5fffd':'#9aede979');
       else if(pulse<-.35)fill(a,b,R(2+v*5),1,'#0a57792b');
     }
     if(golden&&!reducedMotion?.matches){
       // Reflections are pinned to terrain samples, including the steps.
       // Occlusion comes from the same depth mask used when picking loot.
       for(let i=Math.floor(p.x/3)-11;i<=Math.floor(p.x/3)+11;i++)
       for(let j=Math.floor(p.z/3)-11;j<=Math.floor(p.z/3)+11;j++){
         const cycle=(t*.34+hash(i,j,120))%1;
         if(cycle>.114)continue;
         const a=3*i+hash(i,j,16)*3,b=3*j+hash(i,j,71)*3;
         if(!w.tile(R(a),R(b))||hash(i,j,12)>Iso.goldCover(a,b)+.26)continue;
         const h=w.heightAt(a,b),[u,v]=screen(a,b,h);
         if(u<0||u>=width||v<0||v>=height||ground.mask.covers(u-ox,v-oy,v-oy,h+.08))continue;
         const r=R(3*sin(cycle*Math.PI/.114));
         fill(u-r,v,1+2*r,1,'#fff6bf');fill(u,v-r-1,1,3+2*r,'#fffad6')
       }
     }
     if(w.home)Reefs.draw(ctx,g,screen,ground,ox,oy,width,height);
     if(w.home&&sight.outdoors&&!tide&&!warning){
       for(let j=0;j<3;j++){
         let x=((t*12+width*.71+j*17)%(width+90))-45,y=height*.135+sin(t*.48+j)*4+j*4;
         for(let i=-5;i<=5;i++){let a=y-abs(i)*(.4+.48*cos(t*4+j));fill(x+i,a+1,1,1,'#407791');fill(x+i,a,1,1,'#fffcea')}
       }
     }
     // Paint the wake into the water before lighting and sprite compositing.
     if(voyage){
       const {boat,vx,vz,opacity=1}=voyage,length=hypot(vx,vz);
       const speed=min(1,length/5);
       if(speed>.03)for(let i=0;i<40;i++){
         const f=(i/40+t*.92)%1,side=(i%2?1:-1)*(.52+f*.95);
         const d=.08+f*.57,scale=side/length;
         const u=boat.x-vx*d-vz*scale,v=boat.z-vz*d+vx*scale;
         if(w.home?w.floor(u,v,0)!=null:w.tile(R(u),R(v)))continue;
         const [x,y]=screen(u,v,-.48);
         ctx.globalAlpha=opacity*speed*(1-f*.75);
         fill(x,y,2+speed*(1-f)*5,1+i%2,i%3?'#b5f4efad':'#edfff8')
       }
       ctx.globalAlpha=1
     }
     ground.darken(ctx,sight,ox,oy);
     if(hover?.cursor&&g.tool==='fishingRod')FishingView.aim(ctx,ground,ox,oy,g,hover);
     let royal=null;
     arena(ctx,w,combat,boss,p,sight,projectShot,reduceFlash);
     if(nearMill)MillView.floor(ctx,combat,rotor,projectShot,reducedMotion?.matches);
     if(combat?.grove||stag)SevenView.floor(ctx,combat,stag,projectShot,reducedMotion?.matches);
     if(aimingPoison||combat?.pools?.length){
       const solid=w.home?Combat.practiceSolid(w,p):w.solid;
       const aim=aimingPoison&&g.pointerEvent&&pointer(g.pointerEvent,p.y).aim;
       const target=aimingPoison&&Combat.poisonArc(run?.c,{player:p,solid,building:w,visible:sight.visible,
         visibility:a=>w.sheltered?.(a.x,a.z)?1:weather.visibility},aim);
       Combat.drawPoisonFloor(ctx,combat,projectShot,solid,sight.visible,reduceFlash||reducedMotion?.matches,w.heightAt,target)
     }
     // Casts, airborne weapons and impacts can outlive one another on any map.
     if(combat){
       Combat.drawRoyalFloor(ctx,combat,projectShot,w.solid,sight.visible,reduceFlash);
       royalLayer??=RoyalMesh.create();
       const grove=combat.grove?(point,buf,strip)=>SevenView.mesh(combat,stag,point,buf,reducedMotion?.matches,sight,projectShot,strip):null;
       const geometry=nearMill?(point,buf)=>MillView.mesh(combat,rotor,point,buf,reduceFlash,w.heightAt(rotor.x,rotor.z),w.heightAt):grove;
       if(royalLayer.build(combat,w,sight,ox,oy,width,height,reduceFlash,geometry))royal=royalLayer
     }
     // A sprite's head and its feet share the light at its world position.
     // Sampling the screen behind it would cut off tall models at shadow edges.
     // Batch consecutive sprites at equal brightness. Darken their opaque
     // pixels together, without filtering every pixel-art drawing command.
     let level=255,left=width,right=0,top=height,bottom=0;
     if(!sight.full&&(!sight.outdoors||sight.sun<1)){
       if(layer.width!==width||layer.height!==height){
         layer.width=width;layer.height=height;sprites.imageSmoothingEnabled=false
       }
       ctx=sprites
     }
     function flush(){
       const w=right-left,h=bottom-top;
       if(w<=0||h<=0)return;
       const stamp=ctx===stampCtx;
       if(stamp)ctx.resetTransform();
       const a=stamp?0:left,b=stamp?0:top;
       if(level<255){
         ctx.save();ctx.globalCompositeOperation='source-atop';
         ctx.globalAlpha=1-level/255;ctx.fillStyle='#000';ctx.fillRect(a,b,w,h);
         ctx.restore()
       }
       scene.drawImage(ctx.canvas,a,b,w,h,left,top,w,h);
       ctx.clearRect(a,b,w,h);
       ctx=sprites;
       left=width;right=0;top=height;bottom=0
     }
     const ambient=R(255*sight.sun);
     function illuminate(o,x,y,emissive=false,batch=false,minimum=0,rise=0){
       if(sight.full)return true;
       let value=R(255*sight.light(o));
       if(!value)return false;
       value=max(minimum,value);
       // Warning lights are self-lit, but never visible through walls.
       if(emissive||o.type==='iceBurst'||o.kind==='zap'&&o.owner||o.type==='number'||o.type==='spark'&&o.power)value=255;
       if(eye?.alert&&(o===eye||o===p||o===peer)||king?.alert&&(o===king||o===p||o===peer))value=max(value,215);
       if(ctx===stampCtx)flush();
       if(ctx===sprites){
         // Consecutive pieces of scenery share the outdoor light, especially
         // in rain and snow. Keep isolated lamps and moving actors separate
         // so their local shadows never land under an earlier batch.
         if(run&&!lens&&x!=null&&!(batch&&sight.outdoors&&value===ambient)){
           flush();ctx=stampCtx;level=value;
           if(o.seven?.skill==='lash'){
             if(stampLayer.width<592){stampLayer.width=592;stampLayer.height=472;ctx.imageSmoothingEnabled=false}
             left=x-296;right=x+296;top=y-260;bottom=y+212
           }else if(o.kind==='seven'||o.corpse?.kind==='seven'||o.kind==='goldLord'||o.corpse?.kind==='goldLord'){
             // The contact shadow fades before the ground leaves this
             // fixed-size stamp. High jumps need no taller light buffer.
             left=x-112;right=x+112;top=y-174-rise;bottom=y+72-rise
           }else{left=x-85;right=x+85;top=y-155;bottom=y+40}
           ctx.translate(-left,-top);
           return true
         }
         if(value!==level)flush();
         level=value;
         // Use the same swept bounds as the viewport culling below. A load
         // in flight or a combat effect may extend beyond its owner's bounds.
         if(lens||x==null||(held||job)&&(o===p||o===peer)){left=top=0;right=width;bottom=height}
         else{
           const large=o.kind==='largeCabin',r=large?140:85;
           left=min(left,x-r);right=max(right,x+r);
           top=min(top,y-(large?160:155));bottom=max(bottom,y+(large?84:40))
         }
       }
       return true
     }
     function stamp(o,k,z=0,alpha=1){
       if(!sight.inLayer(o))return;
       if(w.home&&k!=='largeCabin'){
         const room=cabinOf(o);
         if(room&&room!==cabin)return
       }
       const building=w.houseAt?.(o.x,o.z);
       if(building&&building!==house&&k!=='door')return;
       if(ship&&p.y<-.5&&building!==ship)return;
       const layer=ship&&building===ship&&o!==p?ground.shipAlpha(o.x,o.y||0):1;
       if(!layer)return;
       const loft=building?.loft&&building===house;
       if(k==='paper'&&(loft||ship)&&abs(p.y-o.y)>1)return;
       const furniture=loft&&(k==='prop'||k==='container'||k==='lamp'||k==='radio'||k==='sign');
       if(loft&&o!==p){
         if(o.y===World.flight.top&&!ground.upstairs(o.z))return;
         if(!furniture&&!(o.y>0)&&ground.deck===1)return
       }
       const body=run&&(k==='player'||k==='peer'||k==='ally'||k==='enemy'||k==='drop'||k==='signal'||k==='arrow'||k==='sentinel'||k==='summon'||k==='pet'||k==='pupil'||k==='paper'||k==='dust'||k==='afterimage');
       const room=body?w.roomAt(o.x,o.z):o.room;
       if(room&&(room!==station||!reveal)&&k!=='player')return;
       const feet=o.deckY??(body?o.y??w.heightAt(o.x,o.z):w.home&&['player','peer','worker','drop','sentinel','summon','pet','afterimage'].includes(k)?
         w.surface(o.x,o.z,o.y||0):(o.y||0)+ground.propLift(k,o.x,o.z));
       const centre=k==='display'?World.displayArea(o):o;
       const [x,y]=screen(centre.x,centre.z,feet);
       const lift=k==='enemy'&&o.kind==='seven'?o.air||0:k==='enemy'&&o.kind==='goldLord'&&o.rush?.distance?
         (o.echo?o.lift:Combat.royalJump(o.rush,y).height):0;
       if(lens&&o===p)counterLayout.hero=[x,y];
       if(o.kind==='largeCabin'){
         if(x<-140||y<-84||x>width+140||y>height+160)return
       }else if(o.kind==='station'){
         if(x<-138||y<-82||x>width+138||y>height+199)return
       }else if(o.kind==='seven'||o.corpse?.kind==='seven'||o.kind==='goldLord'||o.corpse?.kind==='goldLord'){
         const airY=y-R(lift*Iso.Y);
         if(o.seven?.skill==='lash'){
           if(x<-296||y<-212||x>width+296||y>height+260)return
         }else if(x<-112||airY<-72||x>width+112||airY>height+174)return
       }else if(x<-85*mult||y<-40*mult||x>width+85*mult||y>height+155*mult)return;
       const person=['player','peer','worker','ally','npc','friend'].includes(k);
       const sort=project(centre.x,centre.z)[1]+(lens&&person?0:z)+(loft&&feet>0?feet*30:0);
       // Cut away foreground objects only when they are between the lens
       // and the counter. The player and other residents keep their positions.
       let opacity=loft&&o.storey===2?ground.upstairs(o.z):layer;
       if(k==='paper'&&room)opacity*=reveal;
       if(lens&&!person&&o!==post&&k!=='enemy'&&k!=='arrow'&&sort>min(lens.depth,lens.heroDepth)){
         const reach=k==='apple'||k==='pine'?2.45:(World.dimensions(k,o.turn)?.[0]||.8)*.5+1.08;
         const gap=min(sort>lens.depth?abs(x-lens.x):Infinity,sort>lens.heroDepth?abs(x-lens.heroX):Infinity)/unit;
         opacity*=1-smooth((amount-.18)/.66)*smooth((reach+.25-gap)*2);
         if(opacity<=.001)return
       }
       shots.push({o,k,x,y,feet,sort,lift,opacity:opacity*alpha})
     }
     shots=[];nearby=[];targetCount=0;
     if(reducedMotion?.matches||g.passage)footfalls.length=0;
     while(footfalls.length&&t-footfalls[0].t>=.6)footfalls.shift();
     for(const f of footfalls){
       for(let i=0;i<3;i++){
         const age=(t-f.t-i*.04)/(.6-i*.115);
         if(age<0||age>=1)continue;
         const r=hash(f.step,i,19),spread=1-(1-age)**2;
         const side=((f.step+i)%2?1:-1)*(i===2?.07:(.16+(.59+r*.24)*spread));
         const back=i===2?.1*spread:.24+(.42+r*.21)*spread;
         const x=f.x-f.dx*back+f.dz*side,z=f.z-f.dz*back-f.dx*side;
         const deckY=f.feet+.06+(.57+r*.33)*age;
         const size=mult*(1-i*.22)*(.94+.18*r)*(.81+.42*sin(Math.PI*age));
         const flip=project(x-f.x,z-f.z)[0]<0;
         stamp({x,y:f.y,z,deckY,size,age,flip},'dust',-1,1-smooth((age-.33)/.67))
       }
     }
     for(const o of ground.objects){
        if(o===cabin)continue;
        if(o.embedded||g.passage&&(o.kind==='boat'||o.kind==='exit'))continue;
        if(held&&held.kind===o.kind&&held.x===o.x&&held.z===o.z)continue;
        if(o.gone||o.y>cut||o.kind==='friend'&&o.taken||o.kind==='door'&&o.open&&lab)continue;
        const k=o.kind;
        if(k==='station'){
          if(o===station&&reveal)stamp(o,'inside',-61);
          if(o!==station||reveal<1)stamp(o,k,o===station?34*reveal:0);
          continue
        }
        if(k==='hatch'&&!run?.found||o.raincoat||o.quixote&&nearMill)continue;
        if(k==='dock'){
          if(!illuminate(o))continue;
          const [x,y]=screen(o.x,o.z),m=Iso.model(k);
          ground.mask.paint(ctx,x-ox,y-oy,x,y,0,m.r,m.up,m.down,()=>Iso.draw(ctx,k,x,y),m);
          mist?.model(m,x-ox,y-oy,0);
          continue
        }
        if(k==='exit'){
          if(!illuminate(o))continue;
          let [x,y]=screen(o.x,o.z,o.y);
          ground.mask.paint(ctx,x-ox,y-oy,x,y,o.y,28,15,15,()=>{
            ellipse(ctx,x,y,27,14,'#14766d8c');ellipse(ctx,x,y,24,12,'#a0ffca');ellipse(ctx,x,y,22,11,'#45c399');
            fill(x-1,y-6,3,11,'#f8ffe2');for(let i=0;i<6;i++)fill(x-i,y-6+i,2*i+1,1,'#f8ffe2');
          },null,true);
          for(let i=0;i<12;i++)fill(x+20*cos(i*2.4),y+9*sin(i*2.4)-(i*5+t*14)%30,1,4,'#b4ffe4');
          continue
        }
        // Pots can predate their stove in the saved object list.
        stamp(o,k,k==='pot'?.01:0)
     }
     // The map is shared. Only stamp pages still present for this reader.
     if(w.papers)for(const o of w.papers)if(o.y<=cut&&!World.hasReadPaper(g.own,o))stamp(o,'paper',-4);
     if(w.home)for(const o of Object.values(s.plots)){
       if(o.y>cut||!o.plant)continue;
       // Reveal a fresh sprout as the grains land. A long detour or a
       // conversation must not leave a productive field looking empty.
       const task=g.fieldJobs.size&&g.fieldJobs.get(World.key(o.x,o.z));
       if(!task?.sow||o.age>45)stamp(o,'crop')
     }
     if(run){
       for(const e of (combat||run.c).enemies)if(e.opacity!==0){
         stamp(e,'enemy',0,e.opacity);
         if(e.kind==='goldLord'&&e.rush?.distance)
           Combat.royalEchoes(e,w.solid,ghost=>stamp(ghost,'enemy',0,ghost.opacity*(e.opacity??1)))
       }
     }
     if(combat){
       Combat.eachArrow(combat,o=>stamp(o,'arrow'));
       for(const f of combat.fx)if(f.type==='afterimage')stamp(f,'afterimage',-.5);
       for(const a of combat.summons){
         if(a.kind==='sentinel')stamp(a,'sentinel',-.5);
         else if(!lens&&!portraitY&&(a.kind==='slime'||a.kind==='wisp')){
           // The wisp follows its caster over ledges. A slime stands on its own tile.
           const owner=(a.slot===Number(!!g.guest)?p:peer)||p;
           if(a.kind==='wisp'){
             const deckY=w.home?w.surface(owner.x,owner.z,owner.y):owner.y;
             stamp({...a,y:owner.y,deckY},'summon',-.5)
           }else{
             const y=a.y??(w.home?w.floor(a.x,a.z,owner.y)??owner.y:w.heightAt(a.x,a.z));
             stamp({...a,y},'summon',-.5)
           }
         }
       }
     }
     // Draw the moving joints at the same world depth as the falling body.
     // The final loot position and collision remain authoritative on the host.
     const falls=run?.c.fx.filter(f=>f.type==='fall');
     function stampDrop(d){
       const fall=d.corpse&&falls?.find(f=>f.target===d.target);
       if(!fall)return stamp(d,'drop',-1);
       const t=min(1,max(0,(fall.age-.045)/(fall.contact-.045))),q=1-(1-t)**2;
       stamp({...d,fall,x:fall.x+(d.x-fall.x)*q,z:fall.z+(d.z-fall.z)*q},'drop',-1)
     }
     if(voyage)stamp(voyage.boat,'boat',-36,voyage.opacity);
     if(!g.passage&&run&&!run.below){
       if(run.beacon)stamp(run.beacon,'signal');
       if(run.airdrop)stamp(run.airdrop,'signal')
     }
     if(run)for(const f of run.c.fx)if(f.type==='dismantle')stampDrop(f);
     for(const d of g.groundDrops())if(run||(d.y??0)<=cut)stampDrop(d);
     if(w.home&&!g.guest&&g.homeLoot?.length){
       const steady=reducedMotion?.matches;
       const dx=p.dash?p.dashX:p.dx,dz=p.dash?p.dashZ:p.dz;
       const bagX=p.x-dx*.28,bagZ=p.z-dz*.28,bagY=feetY+(p.lift||0)+(p.dash ? .54 : .86);
       for(const batch of g.homeLoot){
         const age=batch.age/batch.duration;
         if(!(age>=0&&age<1))continue;
         for(const part of scatter(batch,w)){
           const {k,x,y,z,a,r,tint,delay}=part;
           const fly=max(0,(age-.435-.135*delay)/.43);
           if(fly>=1)continue;
           const scale=.72*mult*(1-.25*smooth(fly/.48))*(1-.8*smooth((fly-.65)/.35));
           if(steady){
             stamp({x,y,z,k,tint,scale,yaw:a},'material',-1,1-smooth(fly));
             continue
           }
           // A short toss, one much smaller bounce, then a staggered pickup.
           const toss=min(1,age/(.235+r*.07)),bounce=min(1,max(0,(age-.235-r*.07)/.098));
           const rise=(1-toss)*.26+4*toss*(1-toss)*(.53+r*.45)+.5*bounce*(1-bounce);
           const yaw=a+3.6*toss+2.1*fly;
           if(!fly){
             const u=batch.x+(x-batch.x)*toss,v=batch.z+(z-batch.z)*toss;
             stamp({x:u,y,z:v,k,tint,scale,yaw,deckY:batch.y+(y-batch.y)*toss+rise},'material',-1);
             continue
           }
           // Evaluate the head and tail against the same moving pack. Sampling
           // by time rather than by frame keeps the ribbon length independent of FPS.
           const arc=t=>{
             const bend=4*t*(1-t);
             return {x:x+(bagX-x)*t+cos(a)*.42*bend,z:z+(bagZ-z)*t+sin(a)*.42*bend,
               y:y+(bagY-y)*t+(1.05+.68*r)*bend}
           };
           const at=arc(fly);
           // The arch rises above the floor but stays on the same indoor layer.
           stamp({x:at.x,y:p.y,z:at.z,deckY:at.y,k,tint,scale,yaw,arc,fly},'material',.3,1-smooth((fly-.88)/.12))
         }
       }
     }
     const movingArt=hover&&!job&&g.carry?.kind==='display';
     const placing=g.display||(movingArt&&g.carry.o);
     const block=hover&&(placing?.k==='block'||g.carry?.kind==='block'&&!job)&&g.blockTarget(hover);
     const preview=block?{...block,k:'block',y:block.y-1,
       valid:g.carry?!Carry.check(g,block.x,block.z,block.y):g.canDisplay(hover)}:
       hover&&placing&&{x:hover.x,z:hover.z,y:hover.y,kind:'display',k:placing.k,packed:placing.packed,preview:true,
         valid:movingArt?!Carry.check(g,hover.x,hover.z):g.canDisplay(hover)};
     if(w.home){
       for(const d of s.displays||[]){
         if(held?.kind==='display'&&held.x===d.x&&held.z===d.z)continue;
         if(d.y<=cut)stamp(d,'display')
       }
       if(preview&&preview.k!=='block')stamp(preview,'display',1)
     }
     for(const ally of run?.allies||[])if(ally.hp>0)stamp(ally,'ally');
     if(peer)stamp(peer,'peer',.3);
     if(w.home)for(const f of g.locals||[])if(f.y<=cut&&!f.stall)stamp(f,'worker');
     if(!portraitY&&!lens&&!g.passage)for(const a of PetModels.scene(g,held)){
       if(!w.home||a.y<=cut)stamp(a,'pet',a.nested?1:0)
     }
     if(!portraitY)stamp(p,'player',.5);
     const heroGear=g.playerGear(),peerGear=peer&&g.playerGear(true);
     // An orbit can cross behind its wearer. Sort by the aircraft's own
     // ground position and keep the same patrol clock across practice swings.
     if(!g.passage&&!lens&&!portraitY){
       if(run){
         for(const eye of combat?.pupils||[])stamp(eye,'pupil')
       }else{
         for(const actor of [p,peer]){
           if(!actor||actor.hp<=0||!(actor===peer?peerGear:heroGear)?.frostPupil)continue;
           const slot=Number((actor===peer)!==!!g.guest);
           const eye=Combat.pupilPose(actor,slot,reducedMotion?.matches?0:t);
           if(cabinOf(eye)!==cabinOf(actor)){eye.x=actor.x;eye.z=actor.z}
           eye.deckY=w.surface(actor.x,actor.z,actor.y);
           stamp(eye,'pupil')
         }
       }
     }
     const [px,py]=screen(p.x,p.z,feetY+(p.lift||0));
     const roomCenter=station&&reveal?screen(station.x,station.z,station.y):null;
     // The world light stays steady and cached. Only the visible firebox
     // flickers, at the same depth as its model, before foreground sprites.
     function furnaceMouth(kind,x,y,feet,turn){
       const front=Iso.heading(...World.offset(turn,0,1))[1],smith=kind==='smithy';
       const facing=smooth((smith?front:abs(front))*3);
       if(!facing)return;
       const h=smith?.91:.79,r=R(unit*(smith?1.24:1.07));
       const [dx,dy]=project(...World.offset(turn,smith?.42:0,smith?.61:Math.sign(front)*1.01),h);
       const u=x+R(dx),v=y+R(dy);
       const flame=reduceFlash?1:.94+.04*sin(t*8)+.02*sin(t*17);
       const power=flame*facing*(1-.48*sight.sun);
       const draw=()=>firelight(ctx,u,v,r,power);
       if(feet==null)return draw();
       ground.mask.paint(ctx,u-ox,v-oy,u,v,feet+h,r,r,r,draw,null,true)
     }
     // Keep the model's scale identical at the origin, in hand and at the destination.
     function drawArt(k,x,y,{scale,lift},occlude){
       return ItemModels.draw(ctx,k,x,y-lift,{yaw:.36-Iso.turn*Math.PI/2,scale,grounded:true,occlude})
     }
     function prop(kind,x,y,variant=0,turn=held?.turn,paint){
       if(kind==='display'&&artSizes.has(held?.k)){
         const k=artModel(held);
         return drawArt(k,x,y,artSizes.get(k))
       }
       if(kind!=='block'&&!Object.hasOwn(World.size,kind))return;
       const name=kind==='block'?'cargoBlock':kind==='smithy'?smithy:kind;
       const key=treeKinds.includes(kind)?null:Buildings.homeModel(name,turn,held?.open);
       const draw=()=>key?Iso.draw(ctx,key,x,y):Nature.draw(ctx,kind,x,y,variant);
       if(paint){
         const m=kind==='ore'?null:Iso.model(key||Nature.modelKey(kind,variant));
         paint(m?.r??44,m?.up??98,m?.down??18,draw,m)
       }else draw();
       if(held&&ctx.globalAlpha===1&&furnaceLit(kind))furnaceMouth(kind,x,y,null,turn)
     }
     function footprint(x,z,y,kind,color,turn,display){
       let [a,b]=World.dimensions(kind,turn)||[1,1];
       if(kind==='display')({x,z,w:a,h:b}=World.displayArea(display,x,z));
       ctx.beginPath();
       for(const [i,j] of [[-a,-b],[a,-b],[a,b],[-a,b]])ctx.lineTo(...screen(x+i/2,z+j/2,y));
       ctx.closePath();ctx.fillStyle=color+'42';ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke()
     }
     function shapeOutline({x,z,y,kind},color,preview=false){
       const stair=World.stairDirs[kind];
       const {dx,dz}=stair||{dx:1,dz:0};
       const point=(u,v,h)=>screen(x+u*dx-v*dz,z+u*dz+v*dx,y+h);
       function face(corners,tint){
         ctx.beginPath();
         for(const corner of corners)ctx.lineTo(...point(...corner));
         ctx.closePath();ctx.fillStyle=tint;ctx.fill();
         ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke()
       }
       const tread=(a,b,h)=>face([[a,-.5,h],[a,.5,h],[b,.5,h],[b,-.5,h]],color+'54');
       if(!stair)return tread(-.5,.5,kind==='slab'?-.5:0);
       tread(-.5,0,-.5);
       face([[0,-.5,-.5],[0,.5,-.5],[0,.5,0],[0,-.5,0]],color+'38');
       tread(0,.5,0);
       if(preview){
         // Keep the uphill arrow flat so it stays readable from behind.
         ctx.beginPath();
         for(const [u,v] of [[-.28,-.07],[.03,-.07],[.03,-.2],[.34,0],[.03,.2],[.03,.07],[-.28,.07]]){
           ctx.lineTo(...point(u,v,.1))
         }
         ctx.closePath();ctx.strokeStyle='#142d38';ctx.lineWidth=2;ctx.stroke();
         ctx.lineWidth=1;ctx.fillStyle='#fff8cd';ctx.fill()
       }
     }
     if(held&&illuminate(held))footprint(held.x,held.z,held.y+ground.propLift(held.kind,held.x,held.z),held.kind,'#8ad5df',held.originTurn,held);
     if(preview){
       const {x,z,y}=preview;
       const color=preview.valid?'#63ffd0':'#ff725b';
       if(preview.k==='block'){
         ctx.globalAlpha=preview.valid ? .65 : .25;
         prop('block',...screen(x,z,y));
         ctx.globalAlpha=1;
         footprint(x,z,y+1,'block',color)
         if(hover.face){
           const {dx,dz}=hover.face;
           ctx.beginPath();
           for(const [t,h] of [[-.5,0],[.5,0],[.5,1],[-.5,1]]){
             ctx.lineTo(...screen(x-dx*.5+dz*t,z-dz*.5+dx*t,y+h))
           }
           ctx.closePath();ctx.stroke()
         }
       }else footprint(x,z,y,'display',color,0,preview)
     }else if(hover&&w.home&&!g.guest&&!job&&g.tool==='hammer'&&g.buildGroup==='塑造'&&g.build){
       const target=g.shapeTarget(hover);
       if(w.get(target.x,target.z)?.includes(target.y)&&illuminate(target)){
         shapeOutline(target,g.buildError(hover)?'#ff785e':'#72ffda',true)
       }
     }else if(hover&&w.home&&!g.guest&&!job&&g.tool==='terraform'){
       const target=g.finishTarget(hover),{x,z,y}=target;
       if(w.get(x,z)?.includes(y)&&illuminate(target)){
         const color=g.finishError(target)?'#ff785e':'#68ffce',shape=w.shape(x,z,y);
         if(shape)shapeOutline({...target,kind:shape},color);
         else if(hover.face){
           const {dx,dz}=hover.face;
           ctx.beginPath();
           for(const [t,h] of [[-.5,0],[.5,0],[.5,1],[-.5,1]])ctx.lineTo(...screen(x+dx*.5+dz*t,z+dz*.5+dx*t,y-h));
           ctx.closePath();ctx.fillStyle=color+'50';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke()
         }else footprint(x,z,y,'block',color)
       }
     }else if(hover&&w.home&&!g.guest&&!job&&(g.tool!=='hammer'||g.build)&&!World.isCombatTool(g.tool)&&g.tool!=='fishingRod'&&g.tool!=='med'&&illuminate(g.workTarget(hover))){
       const build=g.tool==='hammer'&&g.build,move=g.tool==='carry';
       let {x,z,y}=build?g.workTarget(hover):hover;
       const source=!held&&(move?Carry.target(g,hover):g.tool==='pick'&&hover.o);
       if(source){x=source.x;z=source.z;y=source.y}
       if(held)({x,z,y}=Carry.destination(g,hover));
       const kind=build||held?.kind||source?.kind;
       const turn=source?w.turnOf(source):kind?g.placementTurn(hover):0;
       const distance=source?.kind==='display'?World.displayDistance(source,p):hypot(x-p.x,z-p.z);
       const bad=build?g.buildError(hover):
         held?Carry.check(g,x,z):source?(!Carry.canTake(source)||distance>(move?5.25:World.breakReach(source))):distance>3.3;
       const color=bad?'#ff785e':move?'#6dffcf':'#fffab1';
       const lift=ground.propLift(kind,x,z);
       if(kind==='display')footprint(x,z,y,kind,color,turn,source);
       else if(build||held||lift){
         // Sort ghosts with the scenery, just above a stove at the same tile.
         // The placement pass never registers a pointer target.
         stamp({x,z,y,kind,color,turn,bad,deckY:y+lift},'placement',.02)
       }else{
         const shape=!kind&&w.shape(x,z,y);
         if(shape)shapeOutline({x,z,y,kind:shape},color);
         else footprint(x,z,y,kind,color,turn)
       }
     }
     function drawPlacement({x,z,deckY:y,kind,color,turn,bad},u,v,paint){
       // The footprint and arrow lie on the support plane. Only the model
       // can rise above a foreground ledge or a cutaway cabin wall.
       const r=Math.ceil((Math.hypot(...World.size[kind])+1)*unit/2)+2;
       const flat=draw=>paint(r,r,r,draw,null,true);
       flat(()=>footprint(x,z,y,kind,color,turn));
       if(g.tool!=='hammer'&&!held)return;
       ctx.globalAlpha=bad?.22:held?.40:.64;
       prop(kind,u,v,held?.variant||0,turn,paint);
       ctx.globalAlpha=1;
       if(g.canTurnPlacement())flat(()=>{
         // Mark the front even when the roof hides the doorway from this angle.
         const face=World.size[kind][1]/2;
         ctx.beginPath();
         for(const [i,j] of [[-.24,.06],[.24,.06],[0,.41]]){
           const [dx,dz]=World.offset(turn,i,face+j);
           ctx.lineTo(...screen(x+dx,z+dz,y))
         }
         ctx.closePath();ctx.lineWidth=2;ctx.strokeStyle='#142d38';ctx.stroke();
         ctx.lineWidth=1;ctx.fillStyle=color;ctx.fill()
       })
     }
     function cargo(x,y,anchor){
       const take=job?.mode==='take',place=job?.mode==='place'||job?.mode==='put';
       const kind=held?.kind||(place&&job.kind);
       if(!kind||place&&job.hit)return;
       if(kind!=='block'&&kind!=='display'&&!Object.hasOwn(World.size,kind))return;
       const variant=held?.variant||0;
       const rim=kind==='block'?max(0,Iso.model('cargoBlock').down-3):load?max(0,load.down-3):0;
       const toX=x+(anchor?.[0]||0),toY=y+(anchor?.[1]??-43)-rim;
       if(!place&&!take){prop(kind,toX,toY,variant);return}
       if(place&&job.progress<.36){
         if(job.mode==='put')prop(kind,toX,toY,variant);
         return
       }
       const t=take?1-min(1,job.progress*1.2):min(1,(job.progress-.36)/(job.impact-.36));
       const target=kind==='display'&&held?World.displayArea(held,job.x,job.z):job;
       const [u,v]=screen(target.x,target.z,job.y-(kind==='block'?1:0)+ground.propLift(kind,job.x,job.z));
       const arc=4*t*(1-t);
       prop(kind,toX+(u-toX)*t,toY+(v-toY)*t-arc*13,variant)
     }
     const marks=[];
     let pennant,petLabel,petCursor;
     craftSigns.length=0;
     let trace=false;
     const heads=w.home&&(g.guest?s.crafting:s.orders?.length?World.craftHeads(s):null);
     for(let {o,k,x,y,feet,opacity,lift:flight} of shots.sort((a,b)=>a.sort-b.sort)){
       const rim=tide&&(k==='player'||k==='peer'||k==='ally'||k==='enemy')?R(193*tide):0;
       if(!(o.kind==='station'?illuminate(o):illuminate(o,x,y,k==='summon'&&o.kind==='wisp',scenery.has(k),rim,R(flight*Iso.Y))))continue;
       const u=x-ox,v=y-oy;
       const paint=(r,h,d,draw,mesh,flat)=>ground.mask.paint(ctx,u,v,x,y,feet,r,h,d,draw,mesh,flat,mesh&&o===post);
       if(k==='placement'){
         drawPlacement(o,x,y,paint);
         continue
       }
       const shadow=r=>paint(r+1,5,5,()=>ellipse(ctx,x,y,r,4,'#222d4461'),null,true);
       const litActor=(clip,lift=0,shadowPower=1)=>{
         if(mist)clip=mist.actor(clip,u,y-oy,feet+lift);
         if(royal)clip=royal.actor(x,y,feet+lift,k==='player'||k==='peer'||o.kind==='frostEye',clip);
         // A low sun can throw the shadow well outside the sprite stamp.
         return sun&&shadowPower?sun.actor(scene,ground.mask,o,u,v,u+ox,v+oy,feet,lift,sunlight*shadowPower,clip):clip
       };
       if(k==='dust'){
         const r=Math.ceil(11*o.size);
         ctx.globalAlpha=opacity;
         paint(r,r,r,()=>Impact.puff(ctx,x,y,o,snow));
         ctx.globalAlpha=1;
         continue
       }
       if(k==='vehicle'){
         // The car mesh already lives in the terrain depth buffer.
         const top={sedan:1.46,ambulance:2.45,boxTruck:3.3,flatbed:2.12}[o.model];
         if(!o.used)marks.push([o,x,y-R(top*Iso.Y)-7,o.searched?'#99ded6':'#ffe779']);
         continue
       }
       if(k==='inside'){
         const [vx,vz]=Iso.world(10/22,1);
         const mask=(vz>=-.06?1:0)|(vx<=.06?2:0)|(vz<=.06?4:0)|(vx>=-.06?8:0);
         const name='stationCut'+mask+':'+(o.role||'weather')+':'+(o.kit||0),m=Iso.model(name);
         ctx.globalAlpha=reveal;
         paint(m.r,m.up,m.down,()=>Iso.draw(ctx,name,x,y),m);
         ctx.globalAlpha=1;
         continue
       }
       const variant=World.variant(o);
       if(k==='crop'&&World.isSapling(o.plant)){
         paint(22,44,10,()=>Nature.draw(ctx,o.plant,x,y,variant,(o.plant==='bush'?.44:.18)*(1+o.age/World.cropTime),sway(o)));
         continue
       }
       if(k==='crop'){paint(17,23,7,()=>Nature.draw(ctx,o.plant+(o.age>=World.cropTime?2:o.age>=World.cropTime/3?1:0),x,y,variant));continue}
       if(k==='display'){
         const model=artModel(o),size=artSizes.get(model);
         if(!size)continue;
         const {r,lift,scale}=size,depth=R(r*.46),shine=R(r*.36);
         // A fixed orientation and a low, brass-edged plinth distinguish
         // placed pieces from loose loot even when motion is disabled.
         ctx.save();
         if(o.preview)ctx.globalAlpha=o.valid ? .66 : .26;
         paint(r+3,depth+lift,depth+2,()=>{
           ellipse(ctx,x,y+1,r+2,depth,'#16223270');
           ellipse(ctx,x,y,r,depth,'#302439');
           ellipse(ctx,x,y-lift+2,r,depth,'#a96337');
           ellipse(ctx,x,y-lift+1,r,depth,'#f0bc62');
           ellipse(ctx,x,y-lift+1,r-2,depth-1,'#463442');
           fill(x-shine,y,2*shine,1,'#ffdb8d');
           fill(x-shine+2,y+1,2*shine-4,1,'#e49e4a')
         },null,true);
         const pose=drawArt(model,x,y,size,ground.mask.actor(u,v-lift,feet+lift/Iso.Y,false));
         if(!o.preview)nearby.push({o,px:x,py:y,w:r+Math.ceil(2*scale)+1,h:pose.height+lift+1});
         ctx.restore();
         continue
       }
       if(k==='pet'){
         const lift=o.nested ? .19 : 0;
         if(!sun&&!o.nested)shadow(8);
         y-=R(lift*Iso.Y);
         const occlude=litActor(ground.mask.actor(u,y-oy,feet+lift,false),lift,.68);
         ctx.globalAlpha=opacity;
         if(o.egg)ItemModels.draw(ctx,'petEgg',x,y,{scale:.8,grounded:true,occlude,yaw:.4-Iso.turn*Math.PI/2});
         else{
           // Hovering a pet never intercepts a click on the tile or nest.
           if(!petCursor&&w.home&&o.name&&g.pointerEvent&&!g.inputLocked){
             const rect=canvas.getBoundingClientRect(),e=g.pointerEvent;
             petCursor=[(e.clientX-rect.left)*width/rect.width,(e.clientY-rect.top)*height/rect.height]
           }
           const measure=!!(petCursor&&typeof o.name==='string'&&o.name&&abs(petCursor[0]-x)<12&&abs(petCursor[1]-y+8)<16);
           const pose=PetModels.draw(ctx,x,y,o,t,{steady:reducedMotion?.matches,occlude,measure});
           if(measure&&pose.height&&petCursor[1]>y-pose.height-2&&petCursor[1]<y+4)
             petLabel={x,y:y-pose.height-5,text:o.name}
         }
         ctx.globalAlpha=1;
         continue
       }
       if(k==='summon'){
         const wisp=o.kind==='wisp',pose=Summons.pose(o,t,reducedMotion?.matches,combat.clock);
         const {lift}=pose;
         const overlap=wisp&&y>py&&y-py<24?1-smooth(abs(x-px)/13):0;
         ctx.globalAlpha=opacity*(1-.52*overlap);
         if(wisp)paint(6,3,3,()=>ellipse(ctx,x,y,5,2,'#162c473b'),null,true);
         else shadow(9-R(5*lift));
         y-=R(lift*Iso.Y);
         const clip=ground.mask.actor(u,y-oy,feet+lift,false);
         if(wisp&&!ground.mask.covers(u,y-oy,y-oy,feet+lift)){
           const r=19,power=(reduceFlash ? .7 : .7+.05*sin(pose.t*5))*(1-.6*sight.sun);
           ground.mask.paint(ctx,u,y-oy,x,y,feet+lift,r,r,r,()=>firelight(ctx,x,y,r,power,'wisp'),null,true)
         }
         Summons.draw(ctx,x,y,o,pose,litActor(clip,lift,wisp?0:.72),reduceFlash);
         ctx.globalAlpha=1;
         continue
       }
       if(k==='pupil'){
         const lift=o.h??3;
         ctx.globalAlpha=opacity;
         if(!sun)paint(6,3,3,()=>ellipse(ctx,x,y,5,2,'#162c473b'),null,true);
         y-=R(lift*Iso.Y);
         const clip=ground.mask.actor(u,y-oy,feet+lift,false);
         Combat.drawPupil(ctx,x,y,run?combat.clock:t,o,litActor(clip,lift,.66),reduceFlash,reducedMotion?.matches);
         ctx.globalAlpha=1;
         continue
       }
       if(k==='sentinel'){
         // A transient spell, never a selectable building or a terrain edit.
         const name=Buildings.sentinelModel(reduceFlash?0:t),m=Iso.model(name);
         const overlap=abs(x-px)<m.r+6&&y>py+1&&y-m.up<py-8;
         ctx.globalAlpha=opacity*(overlap?.38:1);
         shadow(13);
         if(mist&&!overlap)mist.model(m,u,v,feet);
         if(royal&&!overlap)royal.prop(m,x,y,feet);
         paint(m.r,m.up,m.down,()=>Iso.draw(ctx,name,x,y),m);
         ctx.globalAlpha=1;
         continue
       }
       if(k==='arrow'){
         Combat.drawArrow(ctx,o,projectShot,reduceFlash);
         continue
       }
       if(k==='signal'){
         const rescue=o===run.beacon,glow=rescue?'#68ffca':'#ff9558';
         paint(60,110,36,()=>{
           const radius=rescue?57:18;
           ellipse(ctx,x,y,radius,radius*.59,glow+'48');
           for(let j=0;j<32;j++){
             const a=j*Math.PI/16+t*.28;
             fill(x+radius*cos(a),y+radius*.59*sin(a),2,2,glow)
           }
           ItemModels.draw(ctx,rescue?'beacon':'flare',x,y,{yaw:t*.5,scale:1});
           if(!rescue){
             const h=18+min(80,o.left*24);
             ellipse(ctx,x,y-h-10,13,7,'#f7d5aa');
             for(const d of [-1,1])for(let i=0;i<10;i++)fill(x+d*(10-i*.7),y-h-9+i,1,2,'#fbf2d8');
             fill(x-6,y-h,13,9,'#563743');fill(x-5,y-h+1,11,6,'#ed9a43');fill(x-1,y-h,3,9,'#ffe4a4')
           }
         },null,true);
         continue
       }
       if(k==='material'){
         const alpha=ctx.globalAlpha;
         if(!o.fly){
           const [sx,sy]=screen(o.x,o.z,o.y);
           ground.mask.paint(ctx,sx-ox,sy-oy,sx,sy,o.y,8,4,4,()=>{
             ctx.globalAlpha=opacity*.68;
             ellipse(ctx,sx,sy,6,3,'#132540a8');
             ellipse(ctx,sx,sy-1,4,1,o.tint)
           },null,true)
         }else{
           let tx,ty;
           for(let i=0;i<=14;i++){
             const q=i/14,pt=o.arc(max(0,o.fly-(1-q)*.56));
             const [a,b]=screen(pt.x,pt.z,pt.y);
             const by=b-R(5*mult);
             if(i&&!ground.mask.covers(a-ox,by-oy,b-oy,pt.y)){
               const n=max(abs(a-tx),abs(by-ty));
               ctx.globalAlpha=opacity*Math.sqrt(q)*(reduceFlash ? .42 : .96);
               const size=q<.33?1:q<.60?2:3;
               // The tail can reach below the item's usual night-light bounds.
               if(ctx===sprites){
                 left=min(left,a-2);right=max(right,a+3);
                 top=min(top,by-2);bottom=max(bottom,by+3)
               }
               for(let j=1;j<=n;j++){
                 const xx=tx+(a-tx)*j/n,yy=ty+(by-ty)*j/n;
                 fill(xx-(size>>1),yy-(size>>1),size,size,o.tint);
                 if(size>1&&!reduceFlash)fill(xx,yy,1,1,'#fff5d1')
               }
             }
             tx=a;ty=by
           }
         }
         ctx.globalAlpha=opacity;
         ItemModels.draw(ctx,o.k,x,y-1,{scale:o.scale,yaw:o.yaw-Iso.turn*Math.PI/2,
           occlude:ground.mask.actor(u,v-1,feet+1/Iso.Y,false)});
         ctx.globalAlpha=alpha;
         continue
       }
       if(k==='drop'){
         if(o.parcel){
           const m=Iso.model('parcel');
           shadow(12);
           if(mist)mist.model(m,u,v,feet);
           paint(m.r,m.up,m.down,()=>Iso.draw(ctx,'parcel',x,y),m);
           marks.push([o,x,y-m.up-7,'#75ffcb']);
           continue
         }
         if(o.corpse?.kind==='quixote'){
           Iso.draw(ctx,'millCore',x,y);
           continue
         }
         if(o.corpse){
           const fall=o.fall,kind=o.corpse.kind;
           const progress=o.type==='dismantle'?o.age/o.life:0;
           if(progress<.65)shadow((kind==='goldLord'?40:kind==='frostEye'?25:kind==='guard'||kind==='goldRider'?18:13)*(1-progress/.65));
           const mask=goldMask(o,ground.mask.actor(u,v,feet,false));
           if(fall){
             if(fall.age>=fall.contact){
               let landed=landings.get(w);
               if(!landed)landings.set(w,landed=new Set());
               if(!landed.has(o.target)){
                 landed.add(o.target);
                 if(fall.age-fall.contact<.15)Sound.play(Combat.isBoss(kind)||kind==='guard'||kind==='goldRider'?'wreckHeavy':'wreckLight')
               }
             }
             Machines.drawFall(ctx,o.corpse,fall,x,y,mask,reduceFlash,reducedMotion?.matches)
           }else Machines.drawCorpse(ctx,o.corpse,x,y,mask,progress);
           continue
         }
         // Ground items share the inspection model and the scene's depth mask.
         const items=Object.keys(o.loot).filter(id=>o.loot[id]>0&&Inventory.spec[id]);
         if(!items.length)continue;
         const key=items[0],copy=o.grid?.items.find(i=>i.k===key)||o;
         const rank=Inventory.rank(key,copy),tint=Inventory.quality(key,copy).color;
         const phase=hash(o.x*100,o.z*100)*6.28,clock=reducedMotion?.matches?0:t;
         const count=min(3,items.length),r=count===1?artSizes.get(key)?.r??10:10;
         const depth=R(r*.4);
         paint(max(18,r+5),40,depth+1,()=>{
           ellipse(ctx,x,y,r,depth,'#0e2036a0');
           ellipse(ctx,x,y-1,r-1,depth-1,tint+'c0');
           ellipse(ctx,x,y-1,r-3,depth-2,'#142538');
           if(rank>=2){
             for(let i=0;i<rank-1;i++){
               const p=(clock*.82+i*.31+phase)%1;
               const px=x+(i%2?-1:1)*(r-2+sin(p*4+phase+i)*4);
               fill(px,y-3-26*p,rank===4?2:1,2,tint+(p>.74?'69':'da'))
             }
           }
         },null,true);
         for(let j=0;j<count;j++){
           const shift=R((j-(count-1)/2)*8),lift=3+R(sin(clock*3+phase+j)*1.4);
           const dish=items[j]==='dish'&&(o.grid?.items.find(i=>i.k==='dish')||o).dish;
           ItemModels.draw(ctx,dish?.recipe||items[j],x+shift,y-lift,{
             yaw:.36-Iso.turn*Math.PI/2+sin(phase+clock*1.35+j)*.22,
             scale:(artSizes.get(items[j])?.scale??1)*(count===1?1:.8),
             occlude:goldMask(o,ground.mask.actor(u+shift,v-lift,feet+lift/Iso.Y,false))
           })
         }
         continue
       }
       if(k==='afterimage'){
         // Replay the saved strike with the original facing and weapon. Keep
         // the ghost behind its owner, never in the picking or shadow pass.
         const skin=!!o.slot===!!g.guest?g.mySkin:g.peerSkin;
         const [dx,dy]=Iso.heading(o.dx,o.dz);
         const wind=min(1,max(0,(o.age-.84)/.16)),recover=max(0,(o.age-1-o.span)/.25);
         const phase=(8*wind+3*o.cut+10*recover)/21,attack=1-phase;
         const clip=ground.mask.actor(u,v,feet,false);
         ctx.globalAlpha=opacity*(.2+.4*sin(phase*Math.PI))*min(1,(o.life-o.age)*8);
         Skins.draw(ctx,skin||Skins.builtins[0],x,y,{
           time:t,scale:bodyScale,dx,dy,weapon:o.weapon,handSide:o.side,attack,reduceFlash,
           stroke:Combat.stroke(o.combo,attack,o.weapon),
           occlude(pixels,...rest){
             clip?.(pixels,...rest);
             for(let i=0;i<pixels.length;i++)if(pixels[i]){
               const color=pixels[i],light=(color>>>8&255)>>1;
               pixels[i]=(color&0xff000000)|0xff0000|((107+light)<<8)|(59+light)
             }
           }
         });
         ctx.globalAlpha=1;
         continue
       }
       if(k==='enemy'){
         if(o.kind==='quixote')continue;
         const lift=flight;
         const contact=o.echo?0:max(0,1-lift*Iso.Y/64);
         ctx.globalAlpha=opacity*contact;
         if(contact)shadow(o.kind==='goldLord'?12+22*contact:o.kind==='frostEye'?22:o.kind==='bear'||o.kind==='tideGiant'||o.kind==='goldRider'?19:
           o.kind==='guard'||o.kind==='goldGuardian'?14:o.kind==='alpha'?13:o.kind==='drone'?8:10);
         ctx.globalAlpha=opacity;
         y-=R(lift*Iso.Y);
         const clip=ground.mask.actor(u,y-oy,feet+lift,false);
         const occlude=litActor((pixels,depth,size,cx,cy,unit,tilt,flat)=>{
           if(o.goldCurse&&!o.kind.startsWith('gold'))flake(pixels,size,.06+o.goldCurse*.018);
           clip?.(pixels,depth,size,cx,cy,unit,tilt,flat);
           if(o.echo){
             // Small, stable flecks break off the silhouette as it fades.
             if(o.dissolve>0&&!reducedMotion?.matches){
               const threshold=o.dissolve*.67;
               for(let i=0;i<pixels.length;i++)if(pixels[i]&&hash((i%size)>>2,(i/size)>>2,o.echo)<threshold)pixels[i]=0
             }
             return
           }
           const marker=targets[targetCount++]??={};
           if(!marker.pixels||marker.pixels.length<pixels.length)marker.pixels=new Uint32Array(pixels.length);
           marker.pixels.set(pixels);
           marker.o=o;marker.size=size;marker.left=x-cx-kickX;marker.top=y-cy-kickY;
           if(o.burn&&o.hp>0)Skins.burning(pixels,size,cx,reduceFlash?null:t+o.id*.3)
         },lift,contact);
         Combat.drawEnemy(ctx,o,x,y,combat?.clock??run.c.clock??t,occlude,reduceFlash,reducedMotion?.matches);
         ctx.globalAlpha=1;
         if(trace&&outline&&o===king&&targets[targetCount-1]?.o===king)traceBehindKing(ctx,targets[targetCount-1]);
         continue
       }
       if(['player','peer','worker','ally','npc','friend'].includes(k)){
         const hero=k==='player',isActor=hero||k==='peer',skin=k==='npc'?Skins.speaker(o):hero?g.mySkin:k==='peer'?g.peerSkin:g.skin(o.characterId);
         const lift=o.lift||0;
         if(!sun)shadow(R(bodyScale*max(5,11-R(lift*2))));
         else if(lift<.4)paint(8,3,3,()=>{
           const a=ctx.globalAlpha;
           ctx.globalAlpha=a*(1-lift/.4);
           ellipse(ctx,x,y,7,2,'#222d4436');
           ctx.globalAlpha=a
         },null,true);
         if(lift)y=screen(o.x,o.z,feet+lift)[1];
         const owner=isActor&&w.home&&hero!==!!g.guest;
         const gathering=run&&isActor&&o.gather;
         const working=k==='worker'&&o!==post?(o.fieldJob?.mode?o.fieldJob:o.siteJob):null;
         const motion=gathering||working||owner&&job;
         const itemUse=isActor&&o.hp>0&&!motion&&!(owner&&held)?o.itemUse:null;
         const tool=itemUse?null:gathering?'collector':working?working.tool:owner?(motion?.tool||(held?'carry':hand?.tool)):null;
         const handState=combat&&isActor&&!itemUse&&!motion&&o.hp>0?combat.hands[hero!==!!g.guest?0:1]:null;
         const swing=handState?.swing,contact=handState?.impact,action=handState?.pose;
         const clock=action?.clock??combat?.clock,phase=action?.attack??o.attack??0;
         const impact=contact&&{...contact,age:max(0,clock-contact.at)};
         const attack=swing?Combat.attackPose(handState,phase,clock):phase;
         const dx=motion?motion.dx:swing?.dx??action?.dx??o.dx??0,dz=motion?motion.dz:swing?.dz??action?.dz??o.dz??1;
         const rolling=isActor&&o.hp>0&&o.dash>0;
         const running=isActor&&o.running&&o.moving&&o.hp>0&&!rolling&&!motion&&!(owner&&held);
         if(running&&!lift&&!o.vy&&!g.passage&&!reducedMotion?.matches)kickDust(o,feet,t);
         let [dxs,dys]=rolling?Iso.heading(o.dashX,o.dashZ):Iso.heading(dx,dz);
         if(lens&&(o===post||hero&&!o.moving&&!rolling)){
           const [ax,az]=Iso.heading(p.x-post.x,p.z-post.z),length=hypot(ax,az);
           const face=length>.06?[ax/length,az/length]:[-.45,.89],sign=hero?-1:1;
           // Open the speaker's stance towards the lens in a side shot.
           // Keep looking left/right at the other person as they walk past.
           if(o===post)face[1]=max(.68,face[1]);
           dxs+=(sign*face[0]-dxs)*amount;dys+=(sign*face[1]-dys)*amount
         }
         const leanX=o.leanX||0,leanZ=o.leanZ||0;
         const forward=leanX*dx+leanZ*dz,side=leanX*dz-leanZ*dx;
         const gear=isActor?(hero?heroGear:peerGear):null;
         // weapon / weapon2 identify the players. A swing, on the other
         // hand, identifies the actual blade, including a left-hand strike.
         const handSide=(attack||swing)&&(swing?.side??handState?.side)===1?1:0;
         const weapon=!isActor||o.hp<=0||gathering||itemUse?null:action?.weapon??(run?(hero?g.weapon:g.peerWeapon):
           handSide?g.heldWeapon(!hero):swing?.weapon??g.heldWeapon(!hero));
         const offhand=weapon&&(attack||swing?handState?.offhand:gear?.mounts?.offhand);
         const torchLit=(weapon==='torch'||offhand==='torch')&&g.torchLit(!hero);
         if(o.hp<=0)ctx.globalAlpha=.43;
         else if(lens)ctx.globalAlpha=opacity;
         const release=motion&&(motion.mode==='place'||motion.mode==='put');
         const deck=run&&w.houseAt(o.x,o.z);
         let clip=ground.mask.actor(u,y-oy,feet+lift,hero,(deck?.loft||deck?.decks)&&feet%World.flight.top?
           (Math.ceil(feet/World.flight.top)*World.flight.top-.3)*Iso.Y:Infinity,!!lens,outdoors);
         if(g.passage&&(isActor||k==='ally')){
           const {boat}=g.passage,terrain=clip;
           const [bx,by]=screen(boat.x,boat.z,boat.y);
           const hull=Ferry.hullMask(ferry,x-bx,y-by,feet+lift-boat.y);
           clip=(...args)=>{terrain?.(...args);hull(...args)}
         }
         if(hero&&(outdoors||king)&&!g.passage)trace=true;
         const pose=Skins.draw(ctx,skin||Skins.builtins[0],x,y,{
           time:t,scale:bodyScale,pitch:lens?.pitch,moving:o.moving,running,air:min(1,lift*2.6),weapon,gear,itemUse,...(!itemUse&&!motion&&!(owner&&held)&&social(o,k)),dx:dxs,dy:dys,
           restraint:o.restraint,measure:o===post?'full':k==='friend'||bubbles&&isActor,
           roll:rolling?1-o.dash/Game.rollTime:null,steady:reducedMotion?.matches,
           terrainAim:motion?.mode==='terraform'?{reach:World.dist(motion,o),height:w.surface(motion.x,motion.z,motion.y)-feet}:null,
           waterReach:working?.mode==='water'?World.dist(working,o):undefined,
           forward:working?sin(working.progress*Math.PI)*.8:isActor?forward:undefined,side:isActor?side:undefined,
           attack,handSide,offhand,impact,kick:handState?.kick||0,charge:handState?.charge,reduceFlash,
           torchLit,firelight:torchLit&&((dx,dy,rise)=>{
             const a=x+dx,b=y+dy,r=R(22*bodyScale);
             const power=(reduceFlash?.63:.63+.04*sin(t*11)+.03*sin(t*17))*(1-.5*sight.sun);
             ground.mask.paint(ctx,a-ox,b-oy,a,b,feet+lift+rise/Iso.Y,r,r,r,()=>firelight(ctx,a,b,r,power),null,true)
           }),
           stroke:swing?Combat.stroke(handState.combo,attack,swing.weapon,swing):null,
           hurt:(o.hurt||0)*(reduceFlash ? .16 : 1),
           occlude:litActor(hero&&trace?playerOutline(x,y,clip):clip,lift),
           tool:weapon||tool==='carry'&&!held&&!release?null:tool,
           grip:owner&&held?({apple:5.6,pine:5.6,lamp:4.3,sign:4.3,ore:7,rock:7,bush:7})[held.kind]:undefined,
           fishing:owner?fishing:null,reel:owner&&fishing?.reel,
           work:owner&&fishing?min(1,fishing.age/Fishing.castTime):motion&&motion.mode!=='take'?(motion.swing??motion.progress):undefined,
           drillPitch:gathering&&(gathering.kind==='pine'||gathering.kind==='apple'?0:-.37),
           released:!!(release&&motion.progress>=.36)
         });
         if(bubbles&&isActor&&pose.height>0)chatHead(hero,x,y,pose.height,width,height,+canvasScale||1);
         if(owner&&fishing&&pose.rodTip)rodTip=[x+pose.rodTip[0],y+pose.rodTip[1]];
         if(o===post)counterLayout.head=(y-pose.height)/height;
         if(owner&&(held||release)){
           const anchor=pose.carry||(release&&Skins.carryPoint(skin,{tool,gear,time:t,dx:dxs,dy:dys,forward,side,work:.36}));
           cargo(x,y,anchor)
         }
         ctx.globalAlpha=1;
         if(o!==post&&(k==='npc'&&!o.used||k==='friend'))marks.push([o,x,y-(pose.height||40)-8,k==='friend'?'#69ffe3':'#ffca4b']);
         if(k==='peer'||k==='ally'){
           fill(x-12,y-barOffset,24,4,'#192b3d');fill(x-11,y-barOffset+1,R(22*max(0,o.hp)/o.maxHp),2,k==='peer'?'#79ceff':'#78ee9c')
         }
         if(k==='npc'||k==='worker'||k==='friend')nearby.push({o,px:x,py:y,w:o.restraint?24:16,h:pose.height||40});
         continue
       }
       let h=({watchpost:132,door:57,station:115,dome:96,boathouse:99,radar:74,fan:46,lift:44,tank:42,console:41,cabin:81,workshop:54,tower:106,factory:72,pine:74,apple:61,lamp:46,boat:55})[k]||20;
       const turn=w.home?w.turnOf(o):0;
       const [sx,sz]=World.dimensions(k,turn)||[1,1];
       let a=max(9,abs(project(sx/2,0)[0])+abs(project(0,sz/2)[0]));if(k==='pine'||k==='apple')a=24;if(o.site===true)a=k==='station'?102:51;
       const used=o.room&&o.used&&({locker:'emptyLocker',firstaid:'emptyAid',recorder:'recording',microscope:'analysed'})[k];
       let name=k==='door'&&!lab?(o.open?'raisedGate':'gate'):k==='radio'&&o.used?'radioUsed':
         k==='console'&&o.used?'online':lab&&k==='lamp'?'labLamp':
         lab&&k==='radar'?(run.signals===2?'tracking':'forecast'):used||k;
       const side=o.room?Math.sign(o.room.x-o.x):0;
       if(k==='station')name=o.exterior;
       if(o.summoner)name='online';
       if(o.millBrake)name=o.used?'millBrake:open':'millBrake';
       if(o.millGate||k==='lift'&&w.map?.id==='millvale')name='millHatch';
       if(o.deerGate)name=Buildings.homeModel('woodDoor',0,false);
       if(k==='lift'&&combat?.grove)name='nurseryGate';
       if(k==='boat'&&!ferry)name=World.homeBoat.model;
       if(k==='prop')name=o.quixote?'prop:windmill:0:3':Buildings.propModel(o,reducedMotion?.matches||lens?0:t,o.model==='millDrive'?w.objects.some(a=>a.millBrake&&a.used):w.beaconRadio?.used);
       if(k==='paper')name='paper:'+o.form;
       const bell=golden&&k==='radio'&&(o.grant==='sunBell'||o.grant==='moonBell');
       if(bell)name='prop:'+o.grant+':0:'+(o.used?'lit':'quiet');
       if(k==='lamp'&&o.roadside)name=o.broken?'prop:'+o.broken+':'+o.turn:snow?'prop:snowLamp':'prop:quayLamp';
       if(k==='sign'&&o.lit)name='sign:lit';
       if(k==='container')name='container:'+o.model+':0:'+(o.used?'empty':o.searched?'open':'closed');
       if(o.model==='drill'&&w.minePower?.searched)name='prop:drillOn'+(reducedMotion?.matches?0:Math.floor(t*9)%4);
       if(o===w.minePower)name=o.searched?'prop:powered':'prop:switchbox';
       if(o.music)name='prop:piano';
       if(w.minePower&&k==='lamp'&&w.tile(o.x,o.z)?.kind==='mine')name='prop:pitLight';
       else if(run&&k==='lamp'&&(o.low||w.tile(o.x,o.z)?.kind==='planks'))name=o.park?'pathLamp':'guideLamp';
       if(k==='smithy')name=smithy;
       if(o.room){
         const facing=k==='bunk'||k==='bedfoot'||k==='shelf'&&o.z===o.room.z-2?0:side;
         name+=':'+(o.room.role||'weather')+':'+facing+(o.used?':used':'')
       }
       if(o===post&&amount>.68&&shopView.target.item)name=k+':display';
       if(w.home)name=Buildings.homeModel(name,turn,o.open);
       const foliage=k==='pine'||k==='apple'||k==='bush',natural=foliage||k==='rock';
       if(natural)name=Nature.modelKey(Nature.species(w,k),variant);
       if(golden&&k==='prop'&&o.model==='pier'&&w.houseAt(o.x,o.z)?.style==='palace')name='palace:column';
       // The generic stamp bounds fit tall buildings. Use the actual swept
       // bounds before rotating foliage. Leave room for drifting leaves.
       let raw;
       if(run&&natural&&!lens){
         const margin=w.map?.id==='timberland'?44:0;
         raw=Iso.visibleModel(name,x+margin,y+margin,width+2*margin,height+2*margin,foliage?sway(o):0);
         if(!raw)continue
       }else if(k==='boat'&&ferry)raw=ferry;
       else if(k!=='ore')raw=Iso.model(name,foliage?sway(o):0);
       // Keep both mineral colours legible under the kingdom's gold finish.
       const cover=golden&&k!=='ore'&&!bell&&name!=='palace:column'&&k!=='boat'&&o.model!=='goldThrone'&&o.model!=='goldSpire'&&Iso.goldCover(o.x,o.z);
       const model=raw&&cover?Iso.gild(raw,cover):raw;
       const spriteKind=o.gold?'goldVein':k;
       const sprite=!model?Nature.sprite(spriteKind,variant):null;
       if(name==='nurseryGate'||k==='prop'||k==='container'||k==='paper'||o.music||bell||natural||World.trees[k]||k==='largeCabin'||k==='waterPurifier'||k==='grassNest'||k==='loadoutStation'||World.isCasino(k)||World.isMarket(k)||World.isWorksite(k)||World.isHomeDoor(k)){h=model.up;a=model.r}
       if(!g.passage&&o!==voyage?.boat)nearby.push({o,px:x,py:y,feet,w:a,h,model,sprite});
       // Use the visible model's projected roof so the HUD follows rotation,
       // zoom and elevation. Hidden or carried buildings never reach this pass.
       if(k==='waterPurifier'&&!g.guest&&World.dist(g.p,o)<=5&&x>=0&&x<=width&&y>=0&&y-model.up<=height){
         craftSigns.push({kind:k,x:x/width,y:(y-model.up)/height,waterSince:o.waterSince,saltPhase:o.saltPhase,saltOffset:o.saltOffset})
       }
       if(heads?.[k]&&(World.directProduction[k]||World.productionTrees.includes(k))&&x>=0&&x<=width&&y>=0&&y-model.up<=height){
         const {end,duration}=heads[k];
         if(Number.isFinite(end)&&Number.isFinite(duration)&&duration>0)
           craftSigns.push({kind:k,x:x/width,y:(y-model.up)/height,end,duration})
       }
       const hide=!outdoors&&abs(x-px)<a+8&&y>=py-2&&y-h<py-9&&k!=='boat';
       if(k==='station'&&o===station)ctx.globalAlpha=(1-reveal)*(hide?.32:1);
       else if(o.room)ctx.globalAlpha=reveal*(hide?.46:1);
       else if(!outdoors&&roomCenter&&treeKinds.includes(k)&&abs(x-roomCenter[0])<116&&y>roomCenter[1]-20&&y-h<roomCenter[1]+61)ctx.globalAlpha=1-reveal*.85;
       else if(lens||opacity<1)ctx.globalAlpha=opacity*(hide?.32+.68*amount:1);
       else if(hide)ctx.globalAlpha=.32;
       const target=job&&job.kind===k&&job.x===o.x&&job.z===o.z;
       if(target&&job.hold&&!job.hit&&!reducedMotion?.matches){
         const recoil=max(0,1-abs(job.swing-.55)*4);
         x+=R(sin(job.swing*21)*recoil*2);
         y-=R(2*recoil)
       }
       if(target&&job.success&&job.mode==='build'){
         const z=min(1,(job.progress-job.impact)/(1-job.impact));
         const rise=1-(1-z)**3+.14*sin(z*Math.PI*2);
         ctx.save();ctx.translate(x,y);
         ctx.scale(1,.1+.9*rise);
         Iso.draw(ctx,name,0,0);ctx.restore();ctx.globalAlpha=1;
         continue
       }
       const art=model||sprite,drawY=y+(k==='boat'&&!voyage?R(1.4*sin(t*2)):0);
       if(mist&&model&&ctx.globalAlpha>.5)mist.model(model,x-ox,drawY-oy,feet);
       if(royal&&model&&ctx.globalAlpha>.5)royal.prop(model,x,drawY,feet);
       paint(model?.r??44,model?.up??98,model?.down??18,()=>{
         if(model&&sun&&ctx.globalAlpha===1)sun.drawModel(ctx,o,model,x,drawY,sunlight);
         else if(model)ctx.drawImage(model.canvas,x-model.ox,drawY-model.oy);
         else Nature.draw(ctx,spriteKind,x,y,variant,1,0,cover);
         if(o.model==='lighthouse'&&w.beaconRadio?.used&&!reducedMotion?.matches){
           // The lens glints only when it rotates past the visible panes.
           const dx=sin(t*.88),dz=cos(t*.88),facing=Iso.heading(dx,dz)[1];
           if(facing>.34){
             const [u,v]=screen(o.x+.74*dx,o.z+.74*dz,feet+6);
             const r=R(2+4*facing);
             ellipse(ctx,u,v,r,3,'#fffbd3');
             fill(u-r,v-1,2*r,2,'#fff');fill(u-1,v-4,2,8,'#fff')
           }
         }
         if(trace&&outline)traceBehind(ctx,art.canvas,x-(art.ox??art.x),drawY-(art.oy??art.y))
       },model);
       // A local, depth-tested glint distinguishes a page from loose debris.
       if(k==='paper'){
         const wave=reduceFlash?0:sin(t*2.7+o.x+o.z);
         const cy=y-model.up-6+R(wave*2);
         paint(7,model.up+14,1,()=>{
           fill(x-1,cy-5,3,11,'#194059');
           fill(x-4,cy-1,9,3,'#194059');
           fill(x,cy-4,1,9,'#69f4e3');
           fill(x-3,cy,7,1,'#69f4e3');
           fill(x-1,cy-1,3,3,'#fffed9');
           if(wave<.4)fill(x+5,cy-4,2,2,'#75efda')
         })
       }
       if(w.map?.id==='timberland'&&openSky&&!lens&&!reducedMotion?.matches&&
         (k==='apple'||k==='pine'&&variant%8!==1)){
         // A leaf drifts from the crown to the ground in world space.
         const age=(t*.14+hash(o.x,o.z,138))%1;
         if(age<.43){
           const f=age/.43,phase=variant+f*11;
           const [u,v]=screen(o.x+.3+.92*f+.3*sin(phase),o.z+.34+.21*cos(phase),feet+2.03*(1-f));
           const d=R(cos(phase));
           ground.mask.paint(ctx,u-ox,v-oy,u,v,feet+2.03*(1-f),3,3,3,()=>{
             fill(u-1,v,3,1,'#c15127');fill(u+d,v-1,2,1,'#ffcb56')
           })
         }
       }
       if(model){
         if(furnaceLit(k))furnaceMouth(k,x,y,feet,turn);
         if(World.isMarket(k)){
           const clerk=World.trader(s,o);
           if(clerk){
             const focus=o===post?amount:0,rise=.21;
             const shift=focus&&shopView.target.item ? .295*focus : 0;
             const [sx,sy]=fixturePoint(o,-shift,-.24,rise),[dx,dy]=Iso.heading(...World.offset(turn,0,1));
             const mask=ground.mask.actor(sx-ox,sy-oy,feet+rise,false,Infinity,!!focus);
             const age=shopView?.age||0;
             // Compare the clerk with the actual counter, posts and canopy at any yaw.
             const clipClerk=focus?mask:(pixels,depth,size,cx,cy,unit,tilt,flat)=>{
               for(let n=0;n<pixels.length;n++)if(pixels[n]){
                 const j=floor(n/size),a=sx-x+model.ox+n%size-cx,b=sy-y+model.oy+j-cy;
                 if(a<0||a>=model.canvas.width||b<0||b>=model.canvas.height)continue;
                 const d=depth[n]<-999?max(depth[n+1],depth[n-1],depth[n-size],depth[n+size]):depth[n];
                 const h=rise*Iso.Y+flat*(tilt*d*unit+flat*(cy-j-.5));
                 if(model.elevation[b*model.canvas.width+a]>h+.5)pixels[n]=0
               }
               mask?.(pixels,depth,size,cx,cy,unit,tilt,flat)
             };
             // The clerk stands above and behind the stall origin. Only pixels
             // that survived the counter and terrain masks stop the fog ray.
             const face=Skins.draw(ctx,g.skin(clerk.id),sx,sy,{time:t,measure:focus?'full':false,dx:dx*(1-focus)-.27*focus,dy:dy*(1-focus)+focus,
               scale:bodyScale,pitch:lens?.pitch,...social(o,k),
               occlude:mist?mist.actor(clipClerk,sx-ox,sy-oy,feet+rise):clipClerk});
             if(focus){counterLayout.x=sx/width;counterLayout.head=(sy-face.height)/height}
             if(focus>.68&&shopView.target.item){
               const [tx,ty]=fixturePoint(o,.52,.55,.96);
               const alpha=ctx.globalAlpha;
               ctx.globalAlpha*=smooth((focus-.68)/.3);
               ellipse(ctx,tx,ty,unit*.375,unit*.052,shopView.target.color||'#ffdd96');
               ellipse(ctx,tx,ty-1,unit*.35,unit*.046,'#253546');
               const itemY=R(ty-unit*(.04+.018*sin(age*2)));
               ItemModels.draw(ctx,shopView.target.item,tx,itemY,{scale:unit/32,yaw:age*.65+.45,
                 occlude:mist?.actor(null,tx-ox,itemY-oy,feet+.96+(ty-itemY)/Iso.Y)});
               ctx.globalAlpha=alpha
             }
           }
         }
         if(k==='heater'){
           const [a,b]=screen(o.x+.08*side,o.z-.13*side,o.y+1.2);
           for(let i=0;i<3;i++){
             const f=(t*.58+i/3)%1;
             ellipse(ctx,a+sin(f*6+t)*1.5,b-f*15,1+f,1+f,'rgba(255,247,226,'+(.63*(1-f))+')')
           }
         }
         if(World.isCabin(k)||k==='factory'||furnaceLit(k)){
           const [sx,sy]=k==='blastFurnace'||k==='metallurgy'?screen(o.x,o.z,o.y+3.44):k==='smithy'?fixturePoint(o,.5,-.38,2.79):
             k==='largeCabin'?fixturePoint(o,-2.8,-1.2,4.95):
             k==='cabin'?fixturePoint(o,-.85,-.86,3.84):fixturePoint(o,-1.05,-.62,3.45);
           for(let i=0;i<5;i++){
             let f=(t*.32+i*.2)%1;
             ellipse(ctx,sx+12*f+sin(f*9+t)*2,sy-f*24,2+3*f,2+2*f,'rgba(255,250,228,'+(.64*(1-f))+')')
           }
         }
       }
       ctx.globalAlpha=1;
       if((ship||w.houseAt?.(o.x,o.z)?.loft)&&Math.abs(p.y-feet)>1)continue;
       if(w.home&&o===g.questMark?.point)pennant=[o,x,y-(model?.up??h)-2];
       if(o.room&&o.loot&&!o.used&&reveal>.92)marks.push([o,x,y-model.up-7,k==='locker'||k==='firstaid'?'#ffe779':'#60ffdf']);
       if(k==='container'&&!o.used||k==='radio'&&!o.used){
         const locked=(o.loot?.weatherLog||o.loot?.portLog)&&eye;
         marks.push([o,x,y-model.up-7,locked||o.event==='alarm'?'#fc5742':o.event==='aid'?'#75ffcb':'#ffe779'])
       }
       if(k==='stairs'||k==='hatch'||k==='lift'||k==='console'&&!o.used)marks.push([o,x,y-(k==='hatch'?16:name==='nurseryGate'?29:45),k==='console'?'#ffb34b':'#64fff3']);
     }
     if(sun?.air&&fog<1){
       // Apply the soft glow of bright surfaces before markers and combat FX.
       if(ctx!==scene)flush();
       scene.save();
       scene.globalCompositeOperation='screen';
       scene.globalAlpha=sunlight*day*(1-fog);
       scene.drawImage(sun.air,ox-ground.ox,oy-ground.oy);
       scene.restore()
     }
     if(mist){
       if(ctx!==scene)flush();
       mist.draw(scene,ox,oy,p,fog,reducedMotion?.matches?0:t)
     }
     if(warning||tide){
       if(ctx!==scene)flush();
       tideSky(scene,width,height,warning*(openSky?1:.55),tide)
     }
     if(pennant){
       const [o,x,y]=pennant;
       if(illuminate(o,x,y))Icons.flag(fill,x,y+R(sin(t*3)))
     }
     for(let [o,x,y,c] of marks){illuminate(o,x,y,false,true);y+=R(sin(t*3)*1.6);for(let j=-4;j<=4;j++){let a=4-abs(j);fill(x-a,y+j,2*a+1,1,'#26415b');if(a)fill(x-a+1,y+j,2*a-1,1,c)}fill(x-1,y-1,2,2,'white')}
     if(ctx===stampCtx)flush();
     if(royal){
       if(ctx!==scene)flush();
       royal.draw(scene,ground.mask)
     }
     if(combat?.grove||stag){
       if(ctx!==scene)flush();
       SevenView.effects(scene,combat,stag,projectShot,reducedMotion?.matches)
     }
     if(combat&&!(ship&&p.y))Combat.drawFX(ctx,combat,projectShot,t,illuminate,w.solid,sight.visible,reduceFlash,true);
     if(job&&illuminate(job))Impact.draw(ctx,job,screen,ground,ox,oy);
     if(w.home)for(const farmer of g.locals){
       const a=farmer.fieldJob;
       if(a?.hit&&farmer!==post&&sight.visible(farmer)&&illuminate(a)){
         Impact.draw(ctx,a,screen,ground,ox,oy)
       }
     }
     debris=debris.filter(d=>{
       d.t+=dt;
       const point={x:d.x+d.vx*d.t,z:d.z+d.vz*d.t};
       if(illuminate(point)){
         const [x,y]=screen(point.x,point.z,d.y+d.v*d.t-7*d.t*d.t);
         fill(x,y,2,2,d.color)
       }
       return d.t<(d.life??.58)
     });
     flush();ctx=scene;
     if(openSky){
       ctx.save();
       // Warm twilight gives way to blue moonlight. Keep combat warnings legible.
       ctx.globalAlpha=.36*(1-day);
       fill(0,0,width,height,'#152958');
       ctx.globalAlpha=.68*day*(1-day)*(1-tide)*(1-warning);
       fill(0,0,width,height,s.minute<720?'#ffbf88':'#ff7648');
       const rain=max(0,(weather.rain||0)-tide),snow=weather.snow;
       if(rain||snow){
         const intensity=rain||snow;
         ctx.globalAlpha=(rain?.12:.08)*intensity;
         fill(0,0,width,height,rain?'#1d5280':'#cceaff');
         const count=min(320,Math.ceil(width*height/1350));
         for(let i=0;i<count;i++){
           const speed=hash(i,2),x=(hash(i,4)*width+t*(rain?41:12)+sin(t+i)*3)%width;
           const y=(hash(i,3)*height+t*(rain?185+speed*90:14+speed*20))%height;
           ctx.globalAlpha=(.28+speed*.45)*intensity;
           if(rain){
             fill(x,y,1,3,'#bcdef7');fill(x+1,y+3,1,2,'#dbf6ff')
           }else fill(x,y,i%6?1:2,i%6?1:2,'#ffffff')
         }
       }
       if(tide)tideRain(ctx,fill,width,height,tide,t,px,py);
       // One full-screen flash, fading out before even the nearest thunder.
       if(!reduceFlash&&weather.lightning?.age<.34){
         const age=weather.lightning.age;
         ctx.globalAlpha=.72*smooth(age/.04)*(1-smooth((age-.06)/.28));
         fill(0,0,width,height,'#ecf7ff')
       }
       ctx.restore()
     }
     if(sight.sun<1){
       ctx.save();ctx.globalAlpha=1-sight.sun;
       function glow(o,h){
         const [x,y]=screen(o.x,o.z,h);
         if(x<-23||x>width+23||y<-23||y>height+23||!sight.visible(o))return;
         if(ground.mask.covers(x-ox,y-oy,y-oy,h+.26))return;
         for(let i=0;i<4;i++)ellipse(ctx,x,y,6+i*5,6+i*4,lab?'#68f5ff18':'#ffd36521')
       }
       for(const lamp of w.bridgeLights||[])if(lamp.y)glow(lamp,lamp.y+.1);
       for(const o of ground.objects){
         if(o.model==='lighthouse'&&w.beaconRadio?.used){
           glow(o,o.y+6);
           continue
         }
         if(o.gone||o.broken||o.kind!=='lamp'&&o.kind!=='tower'&&!o.lit)continue;
         const room=w.houseAt?.(o.x,o.z);
         if(room&&room!==house||o.room&&o.room!==station)continue;
         if(room?.decks&&(room!==ship||Math.abs(o.y-p.y)>1.5))continue;
         if(room?.loft&&(o.storey===2&&!ground.upstairs(o.z)||Math.abs(o.y-p.y)>1.5))continue;
         if(held?.kind===o.kind&&held.x===o.x&&held.z===o.z)continue;
         glow(o,o.y+(o.kind==='tower'?4.35:o.roadside?2.28:o.park?.76:o.lit?1.22:w.map?.mine&&w.tile(o.x,o.z)?.kind==='mine'?1.1:lab||o.low?.36:1.94))
       }
       ctx.restore()
     }
     if(petLabel){
       ctx.save();ctx.textAlign='center';ctx.font='bold 11px "Microsoft YaHei",sans-serif';
       const {text}=petLabel,half=Math.ceil(ctx.measureText(text).width/2)+5;
       const x=max(half,min(width-half,petLabel.x)),y=max(15,petLabel.y);
       fill(x-half,y-13,half*2,17,'#102635ed');
       ctx.fillStyle='#ffecaf';ctx.fillText(text,x,y);
       ctx.restore()
     }
     if(ship&&address===ship&&p.y%World.flight.top===0){
       const floor=p.y/World.flight.top+2;
       ctx.save();ctx.textAlign='center';ctx.font='bold 12px "Microsoft YaHei",sans-serif';
       for(const [i,x] of ship.flights.entries()){
         if(floor!==i&&floor!==i+1)continue;
         const up=floor===i,z=ship.z-ship.d+1.25;
         const [a,b]=screen(x,z,p.y+(up?3.8:2.4));
         const u=R(a),v=R(b)-10;
         if(abs(px-u)<47&&abs(py-v-16)<36)continue;
         const text=(up?'↑ ':'↓ ')+ship.decks[up?i+1:i];
         fill(u-32,v-12,64,19,'#102635df');
         ctx.fillStyle=up?'#b2ffe5':'#ffe2a1';ctx.fillText?.(text,u,v+2)
       }
       ctx.restore()
     }
     // The surviving clip cuts out before the passengers reach the end of the pier.
     if(run?.filmUntil>run?.seconds&&!run.below&&w.map.id==='tideport'){
       const tick=floor((8-run.filmUntil+run.seconds)*6),x=width-184,y=42;
       ctx.save();
       fill(x-3,y-3,170,94,'#14222d');fill(x,y,164,88,'#577073');
       for(let i=0;i<44;i++)fill(x+hash(i,tick>>2)*144,y+hash(i,7)*86,10,1,'#829495');
       for(let j=0;j<10;j++)fill(x+j*14,y+45,13,24,'#a8b4ac');
       for(let j=0;j<7;j++){
         const u=x+5+j*12+tick*.88;
         fill(u,y+38,5,11,'#273238');fill(u+.5,y+33,4,4,'#283942');
         for(const d of [-1,1])fill(u+1+d*(tick%2?2:1),y+49,2,5,'#273238')
       }
       for(let i=0;i<88;i+=3)fill(x,y+i,164,1,'#12232c50');
       if(tick>39)for(let i=0;i<170;i++)fill(x+hash(i,tick)*135,y+hash(tick,i)*87,23,2,'#b4c7c7aa');
       ctx.fillStyle='#e4f7ed';ctx.font='10px monospace';ctx.fillText('C-07   03:17:0'+floor(tick/6),x+7,y+13);
       ctx.restore()
     }
     // The indicator follows the selected object even when two cues have the same text.
     const marked=g.interactionMarker;
     if(marked&&!g.inputLocked&&!lens&&!marked.gone&&p.hp>0){
       const sprite=nearby.find(item=>item.o===marked);
       const anchor=marked.kind==='display'?World.displayArea(marked):marked;
       const [x,base]=screen(anchor.x,anchor.z,sprite?.feet??marked.y??w.heightAt?.(marked.x,marked.z)??0);
       const h=sprite?.sprite?.y??sprite?.model?.up??sprite?.h??(marked===peer?38:15);
       const y=max(3,base-R(h)-12+(reducedMotion?.matches?0:R(1.5*sin(t*5))));
       for(let j=0;j<7;j++){
         const a=6-j;
         fill(x-a,y+j,a*2+1,1,'#162633');
         if(j&&a>1)fill(x-a+2,y+j,a*2-3,1,j<3?'#fff7ce':'#ffce5b')
       }
     }
     if(fishing&&!lens)FishingView.draw(ctx,fishing,rodTip,screen,reducedMotion?.matches);
     if(landed){
       const progress=(t-landed.at)/.72;
       if(!w.home||g.guest||lens||progress>=1||reducedMotion?.matches)landed=null;
       else FishingView.land(ctx,screen,landed,progress,p,feetY)
     }
     if(job?.hold&&!g.guest)Impact.progress(fill,job,px,max(12,py-55));
     if(p.hurt>.1&&!reduceFlash)fill(0,0,width,height,'rgba(255,54,37,'+p.hurt*.15+')');
   }
   function rotate(g,step,defer=false){
     Iso.rotate(step);
     position();
     if(!defer)draw(g,0)
   }
   return {pointer,look,draw,fx,landFish,screen,rotate,movement,guideBounds,craftSigns,chatHeads,cancelConversation,get counterLayout(){return counterLayout},get carryShift(){return carryOffset/canvas.height},
     zoom:d=>zoom=max(source?.map?.liner||source?.map?.id==='goldrealm'||source?.map?.id==='nursery' ? .28 : source?.map?.houses?.length ? .55 : .76,min(1.8,zoom*d)),invalidate:()=>ground=null}
 }
 return {create}
})();
