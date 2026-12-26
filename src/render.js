window.View=(()=>{
 const {round:R,abs,min,max,floor,sin,cos,hypot}=Math;
 const {hash,ellipse,project,inverse}=Iso;
 const treeKinds=['pine','apple','bush','ore','rock'];
 const railModel=(kind,open,side)=>kind+':'+(open?'open':'closed')+':'+Number(side);
 function create(canvas){
   const scene=canvas.getContext('2d',{alpha:false}),layer=Iso.canv(1,1);
   const sprites=layer.getContext('2d'),stampLayer=Iso.canv(170,195),stampCtx=stampLayer.getContext('2d');
   stampCtx.imageSmoothingEnabled=false;
   let holdKey,ground,source,ox=0,oy=0,cx=0,cz=0,cy=0,zoom=1,shots=[],nearby=[],debris=[],lastSize='';
   let digging,outline;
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
   let carryOffset=0,station=null,reveal=0,focus=0,houseFocus=0;
   const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
   let kickScene,impactStamp,trauma=0,kickAge=0,kickX=0,kickY=0,dirX=0,dirZ=0;
   function impulse(w,impact,dt,strength){
     kickX=kickY=0;
     if(w!==kickScene){kickScene=w;impactStamp=undefined;trauma=0}
     if(!strength){trauma=0;impactStamp=impact?.at;return}
     // Real frame time keeps the kick short even during a heavy hit stop.
     trauma=max(0,trauma-dt*3.35);kickAge+=dt;
     if(impact&&impact.at!==impactStamp){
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
   function position(){
     kickX=kickY=0;
     const [u,v]=project(cx,cz,cy);
     ox=R(canvas.width/2-u);oy=R(canvas.height*.518-v+carryOffset)
   }
   let screenProject=project;
   const screen=(x,z,h=0)=>{let [u,v]=screenProject(x,z,h);return [R(ox+u),R(oy+v)]};
   // Pick the painted body, not the floor behind a tall enemy. The model
   // renderer shares a scratch buffer, so retain each visible silhouette.
   const targets=[];
   const craftSigns=[];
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
     const [cx,cy]=screen(p.x,p.z,p.y+(p.lift||0)+.84);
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
        return !ground?.mask.covers(u,v,a.py-oy,a.o.y||0,a.model,du,dv)
      });
      // A one-block rim can cover the entire floor. The pick can still
      // dig underfoot, but building always uses the visible face.
      if(digging?.tool==='pick'&&!digging.display&&!tunnel&&!hit&&feet===digging.p.y&&
         R(x)===R(digging.p.x)&&R(z)===R(digging.p.z)){
        return {x:R(x),z:R(z),y:feet,aim:{x,z}}
      }
      const terrain=ground?.at(u,v),level=terrain?.face?.y;
      const cell=terrain&&(!tunnel||level>feet&&level<=feet+2)?terrain:{x:R(x),z:R(z),y:feet};
      return {...cell,aim:{x,z},o:tunnel?undefined:hit?.o}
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
   // One orbit around the live world. Store only the target and travel time,
   // never a picture of the scene. Closing midway reverses the same movement.
   let shopView=null,counterLayout=null;
   // The live lens is temporary. Retain its screen axes for the next input frame.
   function movement(x,y){
     const axis=counterLayout?.right;
     return axis?[axis[0]*x-axis[1]*y,axis[1]*x+axis[0]*y]:Iso.movement(x,y)
   }
   function draw(g,dt){
     const target=g.counter;
     if(shopView?.world!==g.w)shopView=null;
     if(target&&target.station!==shopView?.target.station){
       const o=target.station,dx=g.p.x-o.x,dz=g.p.z-o.z;
       const distance=hypot(dx,dz);
       const [x,z]=distance>.06?Iso.heading(dx,dz):Iso.heading(-g.p.dx,-g.p.dz);
       // Start behind the player, offset to one shoulder. Keep yaw stable when
       // walking past the speaker so that crossing them never flips the controls.
       // Compose the two-shot by rotating the camera, never by displacing
       // a single sprite away from its feet, shadow and depth coordinates.
       const shoulder=Math.asin(min(.86,1.12/max(.01,distance)));
       const angle=Math.atan2(x,z)+shoulder;
       shopView={world:g.w,target,progress:0,age:0,step:Math.atan2(sin(angle),cos(angle))*2/Math.PI,coins:g.s.coins}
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
     const lens={post:v.target.station,mix,scale,unit:scale*Math.hypot(22,10),
       pitch:.588-.463*mix,center:compact?.56:.66,targetSize};
     return Iso.withLens(v.step*mix,mix,scale,()=>drawScene(g,dt,lens))
   }
   function drawScene(g,dt,lens){
     screenProject=lens?Iso.captureProjection():project;
     let ctx=scene;
     const {p,w,s,t,run,peer}=g;
     const combat=run?.c||g.practice;
     const projectShot=(x,z,h=0)=>screen(x,z,h+(run?w.heightAt(x,z):w.floor(x,z,p.y)??p.y));
     const cut=max(10,w.peak||0);
     if(!w.map?.liner&&zoom<.55)zoom=.55;
     const scale=zoom;
     const ratio=innerWidth/innerHeight,side=min(760,max(377,363*ratio))/scale;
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
     const {job,held}=hand||{},heldId=held&&[held.x,held.z,held.y,held.kind].join(',');
     const smithyLit=w.home&&World.knows(s,'furnace');
     const smithy=smithyLit?Buildings.smithyModel(true,t):'smithy';
     const load=held&&!treeKinds.includes(held.kind)&&Object.hasOwn(World.size,held.kind)?Iso.model(held.kind==='smithy'?smithy:held.kind):null;
     // Pan up to fit tall loads at close zoom without resizing the object.
     let extra=0;
     if(held&&!g.guest){
       const plant=!load&&treeKinds.includes(held.kind)?Nature.sprite(held.kind,held.variant):null;
       const top=load?load.up+max(0,load.down-3):plant?.up??plant?.y??0;
       const grip=Skins.carryPoint(g.mySkin,{tool:'carry',gear:g.playerGear()})[1];
       extra=min(height*.29,max(0,top-grip+7+(p.lift||0)*Iso.Y-height*.518))
     }
     carryOffset+=(extra-carryOffset)*(1-Math.exp(-dt*16));
     if(abs(carryOffset)<.1)carryOffset=0;
     const address=w.houseAt?.(p.x,p.z);
     const house=address||null;
     const ship=house?.decks?house:null;
     const dynamic=g.own.dynamicLighting!==false;
     if(w!==source||!ground||heldId!==holdKey||ground.dynamic!==dynamic){
       holdKey=heldId;
       ground=Ground.bake(w,s,cut,held,dynamic);
       if(!source||w.map!==source.map||w.home!==source.home){
         cx=p.x;cz=p.z;cy=p.y;debris=[];station=null;reveal=focus=0
       }
       source=w
     }
     // Track a point in the world so turning never snaps the follow camera.
     const blend=1-Math.exp(-dt*11);
     const feetY=p.y;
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
     const small=address?.w<=6;
     houseFocus+=((small?1:0)-houseFocus)*blend;
     const magnify=1+focus*max(0,min(.88,width/290-1,height/214-1))+
       houseFocus*max(0,min(.6,width/((address?.w||5)*54+80)-1,height/255-1));
     const framing=1+(magnify-1)*(1-amount);
     if(canvas.style)canvas.style.transform=framing>1.001?'scale('+framing.toFixed(4)+')':'';
     const lock=focus*.72;
     cx+=(p.x+(station?station.x-p.x:0)*lock+(small?(address.x-p.x)*houseFocus*.68:0)-cx)*blend;
     cz+=(p.z+(station?station.z-p.z:0)*lock+(small?(address.z-p.z)*houseFocus*.68:0)-cz)*blend;
     cy+=(feetY+focus*.63-cy)*(1-Math.exp(-dt*7));
     position();
     if(lens){
       const [x,y]=screen(post.x,post.z,post.y||0),[heroX]=screen(p.x,p.z,p.y);
       const shift=(x-heroX)*.5;
       ox+=R((width/2+shift-x)*amount);oy+=R((height*lens.center-y)*amount);
       const [left,top]=screen(post.x,post.z+.72,(post.y||0)+.54);
       counterLayout={left:left/width,top:top/height,span:1.97*unit/width,amount,right:Iso.movement(1,0)};
       const [targetX,targetY]=screen(post.x,post.z,post.y||0);
       lens.x=targetX;lens.heroX=screen(p.x,p.z,p.y)[0];
       lens.depth=project(post.x,post.z)[1];lens.heroDepth=project(p.x,p.z)[1];
       counterLayout.x=targetX/width;counterLayout.head=(targetY-unit*2)/height
     }
     const reduceFlash=g.own.reduceFlash||reducedMotion?.matches;
     impulse(w,run?.c.hands[g.guest?1:0]?.impact,dt,reducedMotion?.matches?0:(g.own.shake??100)/100);
     ox+=kickX;oy+=kickY;
     const sight=g.sight(),outdoors=sight.outdoors&&!address&&!lens;
     digging=outdoors&&w.home&&p.y<0?g:null;
     ground.update(ox,oy,width,height,house,p,sight);
     if(lens)ground.mask.beginCloseUp();
     const hover=g.pointerEvent&&!run&&!g.guest&&!lens?pointer(g.pointerEvent,p.y):null;
     const fill=(x,y,a,b,col)=>{ctx.fillStyle=col;ctx.fillRect(R(x),R(y),a,b)};
     fill(0,0,width,height,w.theme==='snow'?'#185582':'#138fad');
     ctx.drawImage(ground.canvas,ox-ground.ox,oy-ground.oy);
     const openSky=sight.outdoors&&!address&&!(w.map?.mine&&w.tile(R(p.x),R(p.z))?.kind==='mine');
     const day=Vision.daylight(s.minute),weather=World.weather(s,w.theme);
     const clouds=(weather.fog||0)+(weather.rain||0)+(weather.snow||0);
     const sunlight=dynamic&&openSky&&!lens?day*max(0,1-clouds):0;
     const sun=sunlight>0&&ground.daylight(ctx,ox,oy,sunlight,s.minute);
     const sway=o=>openSky&&!lens&&!reducedMotion?.matches?Nature.wind(o,t,weather):0;
     const snow=w.theme==='snow',lab=w.theme==='lab',eye=lab&&run&&Combat.frostEye(run.c);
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
     if(w.home)Reefs.draw(ctx,g,screen,ground,ox,oy,width,height);
     if(w.home&&sight.outdoors){
       for(let j=0;j<3;j++){
         let x=((t*12+width*.71+j*17)%(width+90))-45,y=height*.135+sin(t*.48+j)*4+j*4;
         for(let i=-5;i<=5;i++){let a=y-abs(i)*(.4+.48*cos(t*4+j));fill(x+i,a+1,1,1,'#407791');fill(x+i,a,1,1,'#fffcea')}
       }
     }
     ground.darken(ctx,sight,ox,oy);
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
     function illuminate(o,x,y,emissive=false){
       if(sight.full)return true;
       let value=R(255*sight.light(o));
       if(!value)return false;
       // Warning lights are self-lit, but never visible through walls.
       if(emissive||o.type==='iceBurst'||o.kind==='zap'&&o.owner||o.type==='number'||o.type==='spark'&&o.power)value=255;
       if(eye?.alert&&(o===eye||o===p||o===peer))value=max(value,215);
       if(ctx===stampCtx)flush();
       if(ctx===sprites){
         // A raid prop fits in a small scratch canvas. Compositing a full
         // viewport per lamplit object otherwise dominates dense night scenes.
         if(run&&!lens&&x!=null){
           flush();ctx=stampCtx;level=value;
           left=x-85;right=x+85;top=y-155;bottom=y+40;
           ctx.translate(-left,-top);
           return true
         }
         if(value!==level)flush();
         level=value;
         // Use the same swept bounds as the viewport culling below. A load
         // in flight or a combat effect may extend beyond its owner's bounds.
         if(lens||x==null||(held||job)&&(o===p||o===peer)){left=top=0;right=width;bottom=height}
         else{
           left=min(left,x-85);right=max(right,x+85);
           top=min(top,y-155);bottom=max(bottom,y+40)
         }
       }
       return true
     }
     function stamp(o,k,z=0){
       if(!sight.inLayer(o))return;
       const building=w.houseAt?.(o.x,o.z);
       if(building&&building!==house&&k!=='door')return;
       if(ship&&p.y<-.5&&building!==ship)return;
       const layer=ship&&building===ship&&o!==p?ground.shipAlpha(o.x,o.y||0):1;
       if(!layer)return;
       const loft=building?.loft&&building===house;
       const furniture=loft&&(k==='prop'||k==='container'||k==='lamp'||k==='radio'||k==='sign');
       if(loft&&o!==p){
         if(o.y===World.flight.top&&!ground.upstairs(o.z))return;
         if(!furniture&&!(o.y>0)&&ground.deck===1)return
       }
       const body=run&&(k==='player'||k==='peer'||k==='ally'||k==='enemy'||k==='drop'||k==='signal'||k==='arrow');
       const room=body?w.roomAt(o.x,o.z):o.room;
       if(room&&(room!==station||!reveal)&&k!=='player')return;
       const feet=body?o.y??w.heightAt(o.x,o.z):o.y||0;
       const [x,y]=screen(o.x,o.z,feet);
       if(lens&&o===p)counterLayout.hero=[x,y];
       if(o.kind==='station'){
         if(x<-138||y<-82||x>width+138||y>height+199)return
       }else if(x<-85*mult||y<-40*mult||x>width+85*mult||y>height+155*mult)return;
       const person=['player','peer','worker','ally','npc','friend'].includes(k);
       const sort=project(o.x,o.z)[1]+(lens&&person?0:z)+(loft&&feet>0?feet*30:0);
       // Cut away foreground objects only when they are between the lens
       // and the counter. The player and other residents keep their positions.
       let opacity=loft&&o.storey===2?ground.upstairs(o.z):layer;
       if(lens&&!person&&o!==post&&k!=='enemy'&&k!=='arrow'&&sort>min(lens.depth,lens.heroDepth)){
         const reach=k==='apple'||k==='pine'?2.45:(World.size[k]?.[0]||.8)*.5+1.08;
         const gap=min(sort>lens.depth?abs(x-lens.x):Infinity,sort>lens.heroDepth?abs(x-lens.heroX):Infinity)/unit;
         opacity*=1-smooth((amount-.18)/.66)*smooth((reach+.25-gap)*2);
         if(opacity<=.001)return
       }
       shots.push({o,k,x,y,feet,sort,opacity})
     }
     shots=[];nearby=[];targetCount=0;
     for(const o of ground.objects){
        if(o.embedded)continue;
        if(held&&held.kind===o.kind&&held.x===o.x&&held.z===o.z)continue;
        if(o.gone||o.y>cut||o.kind==='friend'&&o.taken||o.kind==='door'&&o.open&&lab)continue;
        const k=o.kind;
        if(k==='station'){
          if(o===station&&reveal)stamp(o,'inside',-61);
          if(o!==station||reveal<1)stamp(o,k,o===station?34*reveal:0);
          continue
        }
        if(k==='hatch'&&!run?.found)continue;
        if(k==='dock'){
          if(!illuminate(o))continue;
          const [x,y]=screen(o.x,o.z),m=Iso.model(k);
          ground.mask.paint(ctx,x-ox,y-oy,x,y,0,m.r,m.up,m.down,()=>Iso.draw(ctx,k,x,y),m);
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
        stamp(o,k)
     }
     if(w.home)for(const o of Object.values(s.plots))if(o.y<=cut&&o.plant)stamp(o,'crop');
     if(run){
       for(const e of run.c.enemies)stamp(e,'enemy');
     }
     if(combat)Combat.eachArrow(combat,o=>stamp(o,'arrow'));
     // Draw the moving joints at the same world depth as the falling body.
     // The final loot position and collision remain authoritative on the host.
     const falls=run?.c.fx.filter(f=>f.type==='fall');
     function stampDrop(d){
       const fall=d.corpse&&falls?.find(f=>f.target===d.target);
       if(!fall)return stamp(d,'drop',-1);
       const t=min(1,max(0,(fall.age-.045)/(fall.contact-.045))),q=1-(1-t)**2;
       stamp({...d,fall,x:fall.x+(d.x-fall.x)*q,z:fall.z+(d.z-fall.z)*q},'drop',-1)
     }
     if(run&&!run.below){
       if(run.beacon)stamp(run.beacon,'signal');
       if(run.airdrop)stamp(run.airdrop,'signal')
     }
     if(run)for(const f of run.c.fx)if(f.type==='dismantle')stampDrop(f);
     for(const d of g.groundDrops())if(run||d.y<=cut)stampDrop(d);
     const movingArt=hover&&!job&&g.carry?.kind==='display';
     const placing=g.display||(movingArt&&g.carry.o);
     const block=hover&&(placing?.k==='block'||g.carry?.kind==='block'&&!job)&&g.blockTarget(hover);
     const preview=block?{...block,k:'block',y:block.y-1,
       valid:g.carry?!Carry.check(g,block.x,block.z,block.y):g.canDisplay(hover)}:
       hover&&placing&&{x:hover.x,z:hover.z,y:hover.y,kind:'display',k:placing.k,preview:true,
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
     stamp(p,'player',.5);
     const [px,py]=screen(p.x,p.z,feetY+(p.lift||0));
     const roomCenter=station&&reveal?screen(station.x,station.z,station.y):null;
     // Keep the model's scale identical at the origin, in hand and at the destination.
     function prop(kind,x,y,variant=0,side=false){
       if(kind==='display'&&World.collectibles.includes(held?.k))return ItemModels.draw(ctx,held.k,x,y-4,{
         yaw:.36-Iso.turn*Math.PI/2,scale:held.k==='whale' ? .98 : 1.12,grounded:true
       });
       if(treeKinds.includes(kind))return Nature.draw(ctx,kind,x,y,variant);
       if(kind!=='block'&&!Object.hasOwn(World.size,kind))return;
       if(World.isHomeDoor(kind)||kind==='fence')return Iso.draw(ctx,railModel(kind,held?.open,side),x,y);
       Iso.draw(ctx,kind==='block'?'cargoBlock':kind==='smithy'?smithy:kind,x,y)
     }
     function footprint(x,z,y,kind,color){
       const [a,b]=World.size[kind]||[1,1];
       ctx.beginPath();
       for(const [i,j] of [[-a,-b],[a,-b],[a,b],[-a,b]])ctx.lineTo(...screen(x+i/2,z+j/2,y));
       ctx.closePath();ctx.fillStyle=color+'42';ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke()
     }
     if(held&&illuminate(held))footprint(held.x,held.z,held.y,held.kind,'#8ad5df');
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
       }else footprint(x,z,y,'display',color)
     }else if(hover&&w.home&&!g.guest&&!job&&(g.tool!=='hammer'||g.build)&&!World.isCombatTool(g.tool)&&g.tool!=='med'&&illuminate(g.workTarget(hover))){
       let {x,z,y}=hover;
       const build=g.tool==='hammer'&&g.build,move=g.tool==='carry';
       const source=(move||g.tool==='pick')&&!held&&hover.o;
       if(source){x=source.x;z=source.z;y=source.y}
       const kind=build||held?.kind||source?.kind;
       const bad=build?g.buildError(hover):
         held?Carry.check(g,x,z):source?(!Carry.canTake(source)||hypot(x-p.x,z-p.z)>(move?5.25:source.resource?2.5:3.3)):hypot(x-p.x,z-p.z)>3.3;
       if(held)y=w.floor(x,z)??y;
       footprint(x,z,y,kind,bad?'#ff785e':move?'#6dffcf':'#fffab1');
       if(build||held){
         const [u,v]=screen(x,z,y);
         ctx.globalAlpha=bad?.22:held?.40:.64;
         const side=(World.isHomeDoor(kind)||kind==='fence')&&w.alongZ(x,z,y,g.carry?.o);
         prop(kind,u,v,held?.variant||0,side);
         ctx.globalAlpha=1
       }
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
       const [u,v]=screen(job.x,job.z,job.y-(kind==='block'?1:0));
       const arc=4*t*(1-t);
       prop(kind,toX+(u-toX)*t,toY+(v-toY)*t-arc*13,variant)
     }
     const marks=[];
     let pennant;
     craftSigns.length=0;
     let trace=false;
     const heads=w.home&&(g.guest?s.crafting:s.orders?.length?World.craftHeads(s):null);
     for(let {o,k,x,y,feet,opacity} of shots.sort((a,b)=>a.sort-b.sort)){
       if(!(o.kind==='station'?illuminate(o):illuminate(o,x,y)))continue;
       const u=x-ox,v=y-oy;
       const paint=(r,h,d,draw,mesh,flat)=>ground.mask.paint(ctx,u,v,x,y,feet,r,h,d,draw,mesh,flat,mesh&&o===post);
       const shadow=r=>paint(r+1,5,5,()=>ellipse(ctx,x,y,r,4,'#222d4461'),null,true);
       const litActor=(clip,lift=0)=>sun?sun.actor(ctx,ground.mask,o,u,v,u+ox,v+oy,feet,lift,sunlight,clip):clip;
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
         if(!World.collectibles.includes(o.k))continue;
         if(!o.preview)nearby.push({o,px:x,py:y,w:12,h:27});
         // A fixed orientation and a low, brass-edged plinth distinguish
         // placed pieces from loose loot even when motion is disabled.
         ctx.save();
         if(o.preview)ctx.globalAlpha=o.valid ? .66 : .26;
         paint(17,11,9,()=>{
           ellipse(ctx,x,y+1,13,5,'#16223270');
           ellipse(ctx,x,y,11,5,'#302439');
           ellipse(ctx,x,y-2,11,5,'#a96337');
           ellipse(ctx,x,y-3,11,5,'#f0bc62');
           ellipse(ctx,x,y-3,9,4,'#463442');
           fill(x-4,y,8,1,'#ffdb8d');
           fill(x-2,y+1,4,1,'#e49e4a')
         },null,true);
         ItemModels.draw(ctx,o.k,x,y-4,{
           yaw:.36-Iso.turn*Math.PI/2,scale:o.k==='whale' ? .98 : 1.12,grounded:true,
           occlude:ground.mask.actor(u,v-4,feet+4/Iso.Y,false)
         });
         ctx.restore();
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
       if(k==='drop'){
         if(o.corpse){
           const fall=o.fall,kind=o.corpse.kind;
           const progress=o.type==='dismantle'?o.age/o.life:0;
           if(progress<.65)shadow((kind==='frostEye'?25:kind==='guard'?18:13)*(1-progress/.65));
           const mask=ground.mask.actor(u,v,feet,false);
           if(fall){
             if(fall.age>=fall.contact){
               let landed=landings.get(w);
               if(!landed)landings.set(w,landed=new Set());
               if(!landed.has(o.target)){
                 landed.add(o.target);
                 if(fall.age-fall.contact<.15)Sound.play(kind==='frostEye'||kind==='guard'?'wreckHeavy':'wreckLight')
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
         paint(18,40,8,()=>{
           ellipse(ctx,x,y,10,4,'#0e2036a0');
           ellipse(ctx,x,y-1,9,3,tint+'c0');
           ellipse(ctx,x,y-1,7,2,'#142538');
           if(rank>=2){
             for(let i=0;i<rank-1;i++){
               const p=(clock*.82+i*.31+phase)%1;
               const px=x+(i%2?-1:1)*(8+sin(p*4+phase+i)*4);
               fill(px,y-3-26*p,rank===4?2:1,2,tint+(p>.74?'69':'da'))
             }
           }
         },null,true);
         const count=min(3,items.length);
         for(let j=0;j<count;j++){
           const shift=R((j-(count-1)/2)*8),lift=3+R(sin(clock*3+phase+j)*1.4);
           ItemModels.draw(ctx,items[j],x+shift,y-lift,{
             yaw:.36-Iso.turn*Math.PI/2+sin(phase+clock*1.35+j)*.22,
             scale:count===1?1:.8,occlude:ground.mask.actor(u+shift,v-lift,feet+lift/Iso.Y,false)
           })
         }
         continue
       }
       if(k==='enemy'){
         shadow(o.kind==='frostEye'?22:o.kind==='bear'?19:o.kind==='guard'?14:o.kind==='alpha'?13:o.kind==='drone'?8:10);
         const occlude=litActor(ground.mask.actor(u,v,feet,false));
         Combat.drawEnemy(ctx,o,x,y,run.c.clock??t,(pixels,depth,size,cx,cy,unit,tilt,flat)=>{
           occlude?.(pixels,depth,size,cx,cy,unit,tilt,flat);
           const marker=targets[targetCount++]??={};
           if(!marker.pixels||marker.pixels.length<pixels.length)marker.pixels=new Uint32Array(pixels.length);
           marker.pixels.set(pixels);
           marker.o=o;marker.size=size;marker.left=x-cx-kickX;marker.top=y-cy-kickY
         },reduceFlash);
         continue
       }
       if(['player','peer','worker','ally','npc','friend'].includes(k)){
         const hero=k==='player',isActor=hero||k==='peer',skin=k==='npc'?Skins.speaker(o):hero?g.mySkin:k==='peer'?g.peerSkin:g.skin(o.characterId);
         const lift=o.lift||0;
         shadow(R(bodyScale*max(5,11-R(lift*2))));
         if(lift)y=screen(o.x,o.z,feet+lift)[1];
         const owner=isActor&&w.home&&hero!==!!g.guest;
         const gathering=run&&isActor&&o.gather;
         const motion=gathering||owner&&job,tool=gathering?'collector':owner?(motion?.tool||(held?'carry':hand?.tool)):null;
         const handState=combat&&isActor&&!gathering&&!motion&&o.hp>0?combat.hands[hero!==!!g.guest?0:1]:null;
         const swing=handState?.swing,contact=handState?.impact;
         const impact=contact&&{...contact,age:max(0,combat.clock-contact.at)};
         const attack=swing?Combat.attackPose(handState,o.attack,combat.clock):o.attack||0;
         const dx=motion?motion.dx:swing?.dx??o.dx??0,dz=motion?motion.dz:swing?.dz??o.dz??1;
         const rolling=isActor&&o.hp>0&&o.dash>0;
         let [dxs,dys]=rolling?Iso.heading(o.dashX,o.dashZ):Iso.heading(dx,dz);
         if(lens&&(o===post||hero&&!o.moving&&!rolling)){
           const [ax,az]=Iso.heading(p.x-post.x,p.z-post.z),length=hypot(ax,az);
           const face=length>.06?[ax/length,az/length]:[-.45,.89],sign=hero?-1:1;
           dxs+=(sign*face[0]-dxs)*amount;dys+=(sign*face[1]-dys)*amount
         }
         const leanX=o.leanX||0,leanZ=o.leanZ||0;
         const forward=leanX*dx+leanZ*dz,side=leanX*dz-leanZ*dx;
         const gear=isActor?g.playerGear(!hero):null;
         const weapon=!isActor||o.hp<=0||gathering?null:run?(hero?g.weapon:g.peerWeapon):swing?.weapon??g.heldWeapon(!hero);
         if(o.hp<=0)ctx.globalAlpha=.43;
         else if(lens)ctx.globalAlpha=opacity;
         const release=motion&&(motion.mode==='place'||motion.mode==='put');
         const clip=ground.mask.actor(u,y-oy,feet+lift,hero,run&&feet%World.flight.top?
           (Math.ceil(feet/World.flight.top)*World.flight.top-.3)*Iso.Y:Infinity,!!lens,outdoors);
         if(hero&&outdoors)trace=true;
         const pose=Skins.draw(ctx,skin||Skins.builtins[0],x,y,{
           time:t,scale:bodyScale,pitch:lens?.pitch,moving:o.moving,air:min(1,lift*2.6),weapon,gear,...(!motion&&!(owner&&held)&&social(o,k)),dx:dxs,dy:dys,
           restraint:o.restraint,measure:o===post?'full':k==='friend',
           roll:rolling?1-o.dash/Game.rollTime:null,steady:reducedMotion?.matches,
           forward:isActor?forward:undefined,side:isActor?side:undefined,
           attack,impact,kick:handState?.kick||0,charge:handState?.charge,reduceFlash,
           stroke:swing?Combat.stroke(handState.combo,attack,swing.weapon,swing):null,
           hurt:(o.hurt||0)*(reduceFlash ? .16 : 1),
           occlude:litActor(hero&&outdoors?playerOutline(x,y,clip):clip,lift),
           tool:weapon||tool==='carry'&&!held&&!release?null:tool,
           grip:owner&&held?({apple:5.6,pine:5.6,lamp:4.3,sign:4.3,ore:7,rock:7,bush:7})[held.kind]:undefined,
           work:motion&&motion.mode!=='take'?motion.progress:undefined,
           drillPitch:gathering&&(gathering.kind==='pine'||gathering.kind==='apple'?0:-.37),
           released:!!(release&&motion.progress>=.36)
         });
         if(o===post)counterLayout.head=(y-pose.height)/height;
         if(owner&&(held||release)){
           const anchor=pose.carry||(release&&Skins.carryPoint(skin,{tool,gear,time:t,dx:dxs,dy:dys,forward,side,work:.36}));
           cargo(x,y,anchor)
         }
         ctx.globalAlpha=1;
         if(o!==post&&(k==='npc'&&!o.used||k==='friend'))marks.push([o,x,y-(pose.height||40)-8,k==='friend'?'#69ffe3':'#ffca4b']);
         if(k==='peer'||k==='ally'){
           fill(x-12,y-45,24,4,'#192b3d');fill(x-11,y-44,R(22*max(0,o.hp)/o.maxHp),2,k==='peer'?'#79ceff':'#78ee9c')
         }
         if(k==='npc'||k==='worker'||k==='friend')nearby.push({o,px:x,py:y,w:o.restraint?24:16,h:pose.height||40});
         continue
       }
       let h=({watchpost:132,door:57,station:115,dome:96,boathouse:99,radar:74,fan:46,lift:44,tank:42,console:41,cabin:81,workshop:54,greenhouse:52,tower:106,factory:72,pine:74,apple:61,lamp:46,boat:55})[k]||20;
       const [sx,sz]=World.size[k]||[1,1];
       let a=max(9,abs(project(sx/2,0)[0])+abs(project(0,sz/2)[0]));if(k==='pine'||k==='apple')a=24;if(o.site)a=k==='station'?102:51;
       const used=o.room&&o.used&&({locker:'emptyLocker',firstaid:'emptyAid',recorder:'recording',microscope:'analysed'})[k];
       let name=k==='door'&&!lab?(o.open?'raisedGate':'gate'):k==='radio'&&o.used?'radioUsed':
         k==='console'&&o.used?'online':lab&&k==='lamp'?'labLamp':
         lab&&k==='radar'?(run.signals===2?'tracking':'forecast'):used||k;
       const side=o.room?Math.sign(o.room.x-o.x):0;
       if(World.isHomeDoor(k)||k==='fence')name=railModel(k,o.open,w.turned.has(o));
       if(k==='station')name=o.exterior;
       if(k==='prop')name='prop:'+o.model+(o.turn?':'+o.turn:'');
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
       const foliage=k==='pine'||k==='apple'||k==='bush',natural=foliage||k==='rock';
       if(natural)name=Nature.modelKey(snow&&k==='pine'?'snowpine':k,variant);
       const model=k==='ore'?null:Iso.model(name,foliage?sway(o):0);
       const sprite=!model?Nature.sprite(k,variant):null;
       if(k==='prop'||k==='container'||o.music||natural||World.trees[k]||World.isMarket(k)||World.isHomeDoor(k)){h=model.up;a=model.r}
       nearby.push({o,px:x,py:y,w:a,h,model,sprite});
       // Use the visible model's projected roof so the HUD follows rotation,
       // zoom and elevation. Hidden or carried buildings never reach this pass.
       if(heads?.[k]&&(k==='blastFurnace'||World.productionTrees.includes(k))&&x>=0&&x<=width&&y>=0&&y-model.up<=height){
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
       if(target&&!job.hit&&['chop','demolish','dig'].includes(job.mode)){
         const wind=job.progress/job.impact;
         x+=R(sin(wind*14)*wind*2);
         y-=R(2*wind*wind)
       }
       if(target&&job.success&&job.mode==='build'){
         const z=min(1,(job.progress-job.impact)/(1-job.impact));
         const rise=1-(1-z)**3+.14*sin(z*Math.PI*2);
         ctx.save();ctx.translate(x,y);
         ctx.scale(1,.1+.9*rise);
         Iso.draw(ctx,name,0,0);ctx.restore();ctx.globalAlpha=1;
         continue
       }
       const art=model||sprite,drawY=y+(k==='boat'?R(1.4*sin(t*2)):0);
       paint(model?.r??44,model?.up??98,model?.down??18,()=>{
         if(model&&sun&&ctx.globalAlpha===1)sun.drawModel(ctx,o,model,x,drawY,sunlight);
         else if(model)ctx.drawImage(model.canvas,x-model.ox,drawY-model.oy);
         else Nature.draw(ctx,k,x,y,variant);
         if(trace&&outline)traceBehind(ctx,art.canvas,x-(art.ox??art.x),drawY-(art.oy??art.y))
       },model);
       if(model){
         if(World.isMarket(k)){
           const clerk=World.trader(s,o);
           if(clerk){
             const focus=o===post?amount:0,rise=.21;
             const shift=focus&&shopView.target.item ? .295*focus : 0;
             const [sx,sy]=screen(o.x-shift,o.z-.24,feet+rise),[dx,dy]=Iso.heading(0,1);
             const mask=ground.mask.actor(sx-ox,sy-oy,feet+rise,false,Infinity,!!focus);
             const age=shopView?.age||0;
             // Compare the clerk with the actual counter, posts and canopy at any yaw.
             const face=Skins.draw(ctx,g.skin(clerk.id),sx,sy,{time:t,measure:focus?'full':false,dx:dx*(1-focus)-.27*focus,dy:dy*(1-focus)+focus,
               scale:bodyScale,pitch:lens?.pitch,...social(o,k),occlude(pixels,depth,size,cx,cy,unit,tilt,flat){
               if(focus)return mask(pixels,depth,size,cx,cy,unit,tilt,flat);
               for(let n=0;n<pixels.length;n++)if(pixels[n]){
                 const j=floor(n/size),a=sx-x+model.ox+n%size-cx,b=sy-y+model.oy+j-cy;
                 if(a<0||a>=model.canvas.width||b<0||b>=model.canvas.height)continue;
                 const d=depth[n]<-999?max(depth[n+1],depth[n-1],depth[n-size],depth[n+size]):depth[n];
                 const h=rise*Iso.Y+flat*(tilt*d*unit+flat*(cy-j-.5));
                 if(model.elevation[b*model.canvas.width+a]>h+.5)pixels[n]=0
               }
               mask?.(pixels,depth,size,cx,cy,unit,tilt,flat)
             }});
             if(focus){counterLayout.x=sx/width;counterLayout.head=(sy-face.height)/height}
             if(focus>.68&&shopView.target.item){
               const [tx,ty]=screen(o.x+.52,o.z+.55,feet+.96);
               const alpha=ctx.globalAlpha;
               ctx.globalAlpha*=smooth((focus-.68)/.3);
               ellipse(ctx,tx,ty,unit*.375,unit*.052,shopView.target.color||'#ffdd96');
               ellipse(ctx,tx,ty-1,unit*.35,unit*.046,'#253546');
               ItemModels.draw(ctx,shopView.target.item,tx,ty-unit*(.04+.018*sin(age*2)),{scale:unit/32,yaw:age*.65+.45});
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
         if(k==='cabin'||k==='factory'||k==='blastFurnace'||k==='smithy'&&smithyLit){
           const [sx,sy]=k==='blastFurnace'?screen(o.x,o.z,o.y+3.44):k==='smithy'?screen(o.x+.5,o.z-.38,o.y+2.79):
             k==='cabin'?screen(o.x-.85,o.z-.86,o.y+3.84):screen(o.x-1.05,o.z-.62,o.y+3.45);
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
         const locked=(o.loot?.weatherLog||o.loot?.quarantineLog)&&eye;
         marks.push([o,x,y-model.up-7,locked||o.event==='alarm'?'#fc5742':o.event==='aid'?'#75ffcb':'#ffe779'])
       }
       if(k==='stairs'||k==='hatch'||k==='lift'||k==='console'&&!o.used)marks.push([o,x,y-(k==='hatch'?16:45),k==='console'?'#ffb34b':'#64fff3']);
     }
     if(sun?.air){
       // Scatter light across the scene before drawing markers and combat FX.
       if(ctx!==scene)flush();
       scene.save();
       scene.globalCompositeOperation='screen';
       scene.globalAlpha=sunlight;
       scene.drawImage(sun.air,ox-ground.ox,oy-ground.oy);
       scene.restore()
     }
     if(pennant){
       const [o,x,y]=pennant;
       if(illuminate(o,x,y))Icons.flag(fill,x,y+R(sin(t*3)))
     }
     for(let [o,x,y,c] of marks){illuminate(o,x,y);y+=R(sin(t*3)*1.6);for(let j=-4;j<=4;j++){let a=4-abs(j);fill(x-a,y+j,2*a+1,1,'#26415b');if(a)fill(x-a+1,y+j,2*a-1,1,c)}fill(x-1,y-1,2,2,'white')}
     if(ctx===stampCtx)flush();
     if(combat&&!(ship&&p.y))Combat.drawFX(ctx,combat,projectShot,t,illuminate,w.solid,sight.visible,reduceFlash,true);
     else if(job&&illuminate(job))Impact.draw(ctx,job,screen,ground,ox,oy);
     debris=debris.filter(d=>{
       d.t+=dt;
       const point={x:d.x+d.vx*d.t,z:d.z+d.vz*d.t};
       if(illuminate(point)){
         const [x,y]=screen(point.x,point.z,d.y+d.v*d.t-7*d.t*d.t);
         fill(x,y,2,2,d.color)
       }
       return d.t<.58
     });
     flush();ctx=scene;
     if(openSky){
       ctx.save();
       // Warm twilight gives way to blue moonlight. Keep combat warnings legible.
       ctx.globalAlpha=.36*(1-day);
       fill(0,0,width,height,'#152958');
       ctx.globalAlpha=.68*day*(1-day);
       fill(0,0,width,height,s.minute<720?'#ffbf88':'#ff7648');
       const {fog,rain,snow}=weather;
       if(fog){
         ctx.globalAlpha=.19*fog;
         fill(0,0,width,height,'#c2dde6');
         ctx.globalAlpha=.055*fog;
         for(let i=0;i<26;i++){
           const x=(hash(i,7)*(width+260)+t*(4+hash(i,2)*9))%(width+260)-130;
           const y=hash(i,6)*height+sin(t*.3+i)*6;
           ellipse(ctx,x,y,75+hash(i,3)*55,7+hash(i,4)*15,'#e5faff')
         }
       }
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
     if(marked&&!g.paused&&!lens&&!marked.gone&&p.hp>0){
       const sprite=nearby.find(item=>item.o===marked);
       const [x,base]=screen(marked.x,marked.z,marked.y??w.heightAt?.(marked.x,marked.z)??0);
       const h=sprite?.sprite?.y??sprite?.h??(marked===peer?38:15);
       const y=max(3,base-R(h)-12+(reducedMotion?.matches?0:R(1.5*sin(t*5))));
       for(let j=0;j<7;j++){
         const a=6-j;
         fill(x-a,y+j,a*2+1,1,'#162633');
         if(j&&a>1)fill(x-a+2,y+j,a*2-3,1,j<3?'#fff7ce':'#ffce5b')
       }
     }
     if(p.hurt>.1&&!reduceFlash)fill(0,0,width,height,'rgba(255,54,37,'+p.hurt*.15+')');
   }
   function rotate(g,step,defer=false){
     Iso.rotate(step);
     position();
     if(!defer)draw(g,0)
   }
   return {pointer,look,draw,fx,screen,rotate,movement,guideBounds,craftSigns,get counterLayout(){return counterLayout},get carryShift(){return carryOffset/canvas.height},
     zoom:d=>zoom=max(source?.map?.liner ? .28 : source?.map?.houses?.length ? .55 : .76,min(1.8,zoom*d)),invalidate:()=>ground=null}
 }
 return {create}
})();
