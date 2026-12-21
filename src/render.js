window.View=(()=>{
 const {round:R,abs,min,max,floor,sin,cos,hypot}=Math;
 const {hash,ellipse,project,inverse}=Iso;
 const pal={wood:'#fbbb68',stone:'#b9d2df',med:'#eb6455',core:'#68ffef',iron:'#b1c8df',ammo:'#ffb339'};
 const treeKinds=['pine','apple','bush','ore','rock'];
 const railModel=(kind,open,side)=>kind+':'+(open?'open':'closed')+':'+Number(side);
 function create(canvas){
   const scene=canvas.getContext('2d',{alpha:false}),layer=Iso.canv(1,1);
   const sprites=layer.getContext('2d'),stampLayer=Iso.canv(170,195),stampCtx=stampLayer.getContext('2d');
   stampCtx.imageSmoothingEnabled=false;
   let holdKey,ground,source,slice=10,ox=0,oy=0,cx=0,cz=0,cy=0,zoom=1,shots=[],nearby=[],debris=[],lastSize='';
   let carryOffset=0,station=null,reveal=0,focus=0;
   const smooth=n=>{const t=max(0,min(1,n));return t*t*(3-2*t)};
   function position(){
     const [u,v]=project(cx,cz,cy);
     ox=R(canvas.width/2-u);oy=R(canvas.height*.518-v+carryOffset)
   }
   const screen=(x,z,h=0)=>{let [u,v]=project(x,z,h);return [R(ox+u),R(oy+v)]};
   function look(e,p){
     if(!e||e.pointerType==='touch')return null;
     const rect=canvas.getBoundingClientRect();
     const [cx,cy]=screen(p.x,p.z,p.y+(p.lift||0)+.84);
     const u=(e.clientX-rect.left)*canvas.width/rect.width-cx;
     const v=(e.clientY-rect.top)*canvas.height/rect.height-cy;
     // Ignore the centre of the character, where one pixel can reverse yaw.
     if(hypot(u,v)<5)return null;
     const [x,z]=inverse(u,v),length=hypot(x,z);
     return {x:x/length,z:z/length}
   }
   function pointer(e,feet=0,tunnel=false){
     const rect=canvas.getBoundingClientRect(),u=(e.clientX-(rect.left||0))/rect.width*canvas.width-ox,v=(e.clientY-(rect.top||0))/rect.height*canvas.height-oy;
      const [x,z]=inverse(u,v,feet);
      let hit=nearby.slice().reverse().find(a=>{
        const du=u+ox-a.px,dv=v+oy-a.py;
        if(a.sprite&&!a.sprite.contains(du,dv))return false;
        if(a.model){
          const m=a.model,uu=floor(du)+m.ox,vv=floor(dv)+m.oy;
          if(uu<0||uu>=m.canvas.width||vv<0||vv>=m.canvas.height||m.elevation[uu+vv*m.canvas.width]===-128)return false
        }else if(!a.sprite&&(abs(du)>=a.w||dv<=-a.h||dv>=3))return false;
        return !ground?.mask.covers(u,v,a.py-oy,a.o.y||0,a.model,du,dv)
      });
      const cell=(!tunnel&&ground?.at(u,v))||{x:R(x),z:R(z),y:feet};
      return {...cell,aim:{x,z},o:hit?.o}
   }
   function fx(o,color='#fff4a6',n=10){
     for(let i=0;i<n;i++)debris.push({x:o.x,z:o.z,y:o.y??source?.heightAt?.(o.x,o.z)??0,vx:Math.random()*1.8-.9,vz:Math.random()*1.8-.9,v:Math.random()*3+2,t:0,color})
   }
   function draw(g,dt){
     let ctx=scene;
     const {p,w,s,t,run,ally,peer}=g,under=w.home&&(p.y<0||w.roof(p.x,p.z,p.y));
     const cut=under?p.y+2:max(10,w.peak||0);
     const scale=(under?1.32:1)*zoom;
     const ratio=innerWidth/innerHeight,side=min(760,max(377,363*ratio))/scale;
     const width=R(side),height=R(side/ratio);
     if(lastSize!==width+'-'+height){canvas.width=width;canvas.height=height;lastSize=width+'-'+height;ctx.imageSmoothingEnabled=false}
     const hand=w.home?(g.guest?g.remoteHand:g.hand?.()):null;
     const {job,held}=hand||{},heldId=held&&[held.x,held.z,held.y,held.kind].join(',');
     const load=held&&!treeKinds.includes(held.kind)&&Object.hasOwn(World.size,held.kind)?Iso.model(held.kind):null;
     // Pan up to fit tall loads at close zoom without resizing the object.
     let extra=0;
     if(held&&!g.guest){
       const plant=!load&&treeKinds.includes(held.kind)?Nature.sprite(held.kind,held.variant):null;
       const top=load?load.up+max(0,load.down-3):plant?.up??plant?.y??0;
       const grip=Skins.carryPoint(g.mySkin,{tool:'carry'})[1];
       extra=min(height*.29,max(0,top-grip+7+(p.lift||0)*Iso.Y-height*.518))
     }
     carryOffset+=(extra-carryOffset)*(1-Math.exp(-dt*16));
     if(abs(carryOffset)<.1)carryOffset=0;
     if(w!==source||slice!==cut||!ground||heldId!==holdKey){
       holdKey=heldId;
       ground=Ground.bake(w,s,cut,held);
       if(!source||w.map!==source.map||w.home!==source.home){
         cx=p.x;cz=p.z;cy=p.y;debris=[];station=null;reveal=focus=0
       }
       slice=cut;source=w
     }
     // Track a point in the world so turning never snaps the follow camera.
     const blend=1-Math.exp(-dt*11);
     const feetY=p.y;
     const inside=w.roomAt?.(p.x,p.z),near=w.nearbyStation?.(p.x,p.z);
     if(near&&near!==station){station=near;reveal=focus=0}
     const distance=near?hypot(p.x-near.x,p.z-near.z-3):Infinity;
     const opening=inside?1:smooth((2.55-distance)/1.75);
     reveal+=(opening-reveal)*(1-Math.exp(-dt*18));
     if(reveal>.997)reveal=1;
     if(!opening&&reveal<.003)reveal=0;
     focus+=((inside?1:smooth((1.65-distance)/1.2))-focus)*blend;
     if(!near&&focus<.002){focus=0;station=null}
     // Magnify the persistent scene instead of reallocating the terrain
     // buffer on every frame of the transition. Pointer math uses its rect.
     const magnify=1+focus*max(0,min(.88,width/290-1,height/214-1));
     if(canvas.style)canvas.style.transform=magnify>1.001?'scale('+magnify.toFixed(4)+')':'';
     const lock=focus*.72;
     cx+=(p.x+(station?station.x-p.x:0)*lock-cx)*blend;
     cz+=(p.z+(station?station.z-p.z:0)*lock-cz)*blend;
     cy+=(feetY+focus*.63-cy)*(1-Math.exp(-dt*7));
     position();ground.update(ox,oy,width,height);
     const hover=g.pointerEvent&&!run&&!g.guest?pointer(g.pointerEvent,p.y):null;
     const fill=(x,y,a,b,col)=>{ctx.fillStyle=col;ctx.fillRect(R(x),R(y),a,b)};
     fill(0,0,width,height,w.theme==='snow'?'#185582':'#138fad');
     ctx.drawImage(ground.canvas,ox-ground.ox,oy-ground.oy);
     const snow=w.theme==='snow',lab=w.theme==='lab';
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
     if(w.home&&!under)Reefs.draw(ctx,g,screen,ground,ox,oy,width,height);
     if(snow)for(let j=0;j<160;j++){
       const x=(hash(j,4)*width+t*9+sin(t+j)*4)%width,y=(hash(j,3)*height+t*(7+hash(j,2)*10))%height;
       if(reveal&&station){
         const [i,k]=inverse(x-ox,y-oy,station.y);
         if(abs(i-station.x)<3.5&&abs(k-station.z)<3.5)continue
       }
       fill(x,y,j%6?1:2,1,'#ffffffcf')
     }
     if(w.home&&!under){
       for(let j=0;j<3;j++){
         let x=((t*12+width*.71+j*17)%(width+90))-45,y=height*.135+sin(t*.48+j)*4+j*4;
         for(let i=-5;i<=5;i++){let a=y-abs(i)*(.4+.48*cos(t*4+j));fill(x+i,a+1,1,1,'#407791');fill(x+i,a,1,1,'#fffcea')}
       }
     }
     const sight=g.sight();
     ground.darken(ctx,sight,ox,oy);
     // A sprite's head and its feet share the light at its world position.
     // Sampling the screen behind it would cut off tall models at shadow edges.
     // Batch consecutive sprites at equal brightness. Darken their opaque
     // pixels together, without filtering every pixel-art drawing command.
     let level=255,left=width,right=0,top=height,bottom=0;
     if(!sight.full&&(under||sight.sun<1)){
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
     function illuminate(o,x,y){
       if(sight.full)return true;
       const value=R(255*sight.light(o));
       if(!value)return false;
       if(ctx===stampCtx)flush();
       if(ctx===sprites){
         // A raid prop fits in a small scratch canvas. Compositing a full
         // viewport per lamplit object otherwise dominates dense night scenes.
         if(run&&x!=null){
           flush();ctx=stampCtx;level=value;
           left=x-85;right=x+85;top=y-155;bottom=y+40;
           ctx.translate(-left,-top);
           return true
         }
         if(value!==level)flush();
         level=value;
         // Use the same swept bounds as the viewport culling below. A load
         // in flight or a combat effect may extend beyond its owner's bounds.
         if(x==null||(held||job)&&(o===p||o===peer)){left=top=0;right=width;bottom=height}
         else{
           left=min(left,x-85);right=max(right,x+85);
           top=min(top,y-155);bottom=max(bottom,y+40)
         }
       }
       return true
     }
     function stamp(o,k,z=0){
       if(!sight.inLayer(o))return;
       const body=run&&(k==='player'||k==='peer'||k==='ally'||k==='enemy'||k==='drop');
       const room=body?w.roomAt(o.x,o.z):o.room;
       if(room&&(room!==station||!reveal)&&k!=='player')return;
       const feet=body?w.heightAt(o.x,o.z):o.y||0;
       const [x,y]=screen(o.x,o.z,feet);
       if(o.kind==='station'){
         if(x<-138||y<-82||x>width+138||y>height+199)return
       }else if(x<-85||y<-40||x>width+85||y>height+155)return;
       shots.push({o,k,x,y,feet,sort:project(o.x,o.z)[1]+z})
     }
     shots=[];nearby=[];
     for(const o of ground.objects){
        if(held&&held.kind===o.kind&&held.x===o.x&&held.z===o.z)continue;
        if(o.gone||o.y>cut||under&&o.y>p.y||o.kind==='friend'&&(run?.candidate==null||o.taken)||o.kind==='door'&&o.open&&lab)continue;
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
     if(w.home&&!under)for(const o of Object.values(s.plots))if(o.y<=cut&&o.plant)stamp(o,'crop');
     if(run){
       for(const e of run.c.enemies)stamp(e,'enemy');
       for(const d of run.drops)stamp(d,'drop',-1);
       for(const f of run.c.fx)if(f.type==='dismantle')stamp(f,'drop',-1);
     }
     if(ally&&ally.hp>0)stamp(ally,'ally');
     if(peer)stamp(peer,'peer',.3);
     if(w.home)for(const f of g.locals||[])if(f.y<=cut)stamp(f,'worker');
     stamp(p,'player',.5);
     const [px,py]=screen(p.x,p.z,feetY+(p.lift||0));
     const roomCenter=station&&reveal?screen(station.x,station.z,station.y):null;
     // Keep the model's scale identical at the origin, in hand and at the destination.
     function prop(kind,x,y,variant=0,side=false){
       if(treeKinds.includes(kind))return Nature.draw(ctx,kind,x,y,variant);
       if(kind!=='block'&&!Object.hasOwn(World.size,kind))return;
       if(World.isHomeDoor(kind)||kind==='fence')return Iso.draw(ctx,railModel(kind,held?.open,side),x,y);
       Iso.draw(ctx,kind==='block'?'cargoBlock':kind,x,y)
     }
     function footprint(x,z,y,kind,color){
       const [a,b]=World.size[kind]||[1,1];
       ctx.beginPath();
       for(const [i,j] of [[-a,-b],[a,-b],[a,b],[-a,b]])ctx.lineTo(...screen(x+i/2,z+j/2,y));
       ctx.closePath();ctx.fillStyle=color+'42';ctx.fill();ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke()
     }
     if(held&&!under&&illuminate(held))footprint(held.x,held.z,held.y,held.kind,'#8ad5df');
     if(hover&&w.home&&!g.guest&&!job&&!World.isCombatTool(g.tool)&&g.tool!=='med'&&illuminate(g.workTarget(hover))){
       let {x,z,y}=hover;if(under)y=hover.plane??p.y;
       const build=g.tool==='hammer'&&g.build,move=g.tool==='carry';
       const source=(move||g.tool==='pick')&&!held&&hover.o;
       if(source){x=source.x;z=source.z;y=source.y}
       const kind=build||held?.kind||source?.kind;
       const bad=build?World.buildError(s,w,p,build,x,z):
         held?Carry.check(g,x,z):source?(!Carry.canTake(source)||hypot(x-p.x,z-p.z)>(move?5.25:source.resource?2.5:3.3)):hypot(x-p.x,z-p.z)>3.3;
       if(held)y=kind==='block'?(w.get(x,z)?.at(-1)??-1):w.floor(x,z)??y;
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
       if(kind!=='block'&&!Object.hasOwn(World.size,kind))return;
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
     for(let {o,k,x,y,feet} of shots.sort((a,b)=>a.sort-b.sort)){
       if(!(o.kind==='station'?illuminate(o):illuminate(o,x,y)))continue;
       const u=x-ox,v=y-oy;
       const paint=(r,h,d,draw,mesh,flat)=>ground.mask.paint(ctx,u,v,x,y,feet,r,h,d,draw,mesh,flat);
       const shadow=r=>paint(r+1,5,5,()=>ellipse(ctx,x,y,r,4,'#222d4461'),null,true);
       if(k==='inside'){
         const [vx,vz]=Iso.world(10/22,1);
         const mask=(vz>=-.06?1:0)|(vx<=.06?2:0)|(vz<=.06?4:0)|(vx>=-.06?8:0);
         const name='stationCut'+mask+':'+(o.role||'weather'),m=Iso.model(name);
         ctx.globalAlpha=reveal;
         paint(m.r,m.up,m.down,()=>Iso.draw(ctx,name,x,y),m);
         ctx.globalAlpha=1;
         continue
       }
       const variant=World.variant(o);
       if(k==='crop'){paint(17,23,7,()=>Nature.draw(ctx,o.plant+(o.age>=36?2:o.age>=13?1:0),x,y,variant));continue}
       if(k==='drop'){
         if(o.corpse){
           const progress=o.type==='dismantle'?o.age/o.life:0;
           if(progress<.65)shadow((o.corpse.kind==='guard'?18:13)*(1-progress/.65));
           Machines.drawCorpse(ctx,o.corpse,x,y,ground.mask.actor(u,v,feet,false),progress);
           continue
         }
         shadow(5);
         paint(5,12,5,()=>{let h=y-5+R(sin(t*4));fill(x-3,h-3,7,7,'#294255');fill(x-2,h-2,5,5,pal[Object.keys(o.loot)[0]]||'#ffe39a');fill(x-2,h-2,3,1,'white')});
         continue
       }
       if(k==='enemy'){
         shadow(o.kind==='guard'?14:o.kind==='drone'?8:10);
         Combat.drawEnemy(ctx,o,x,y,run.c.clock??t,ground.mask.actor(u,v,feet,false));
         continue
       }
       if(['player','peer','worker','ally','npc','friend'].includes(k)){
         const hero=k==='player',isActor=hero||k==='peer',skin=k==='npc'?Skins.builtins[3]:k==='friend'?g.skin(run.candidate):hero?g.mySkin:k==='peer'?g.peerSkin:g.skin(o.skin);
         const lift=o.lift||0;
         shadow(max(5,11-R(lift*2)));
         if(lift)y=screen(o.x,o.z,feet+lift)[1];
         const owner=isActor&&w.home&&hero!==!!g.guest;
         const motion=owner&&job,tool=owner?(motion?.tool||(held?'carry':hand?.tool)):null;
         const handState=run&&isActor&&o.hp>0?run.c.hands[hero!==!!g.guest?0:1]:null;
         const swing=handState?.swing;
         const dx=motion?motion.dx:swing?.dx??o.dx??0,dz=motion?motion.dz:swing?.dz??o.dz??1;
         const [dxs,dys]=Iso.heading(dx,dz);
         const leanX=o.leanX||0,leanZ=o.leanZ||0;
         const forward=leanX*dx+leanZ*dz,side=leanX*dz-leanZ*dx;
         const weapon=isActor&&run&&o.hp>0?(hero?g.weapon:g.peerWeapon):null;
         if(o.hp<=0)ctx.globalAlpha=.43;
         const release=motion&&(motion.mode==='place'||motion.mode==='put');
         const pose=Skins.draw(ctx,skin||Skins.builtins[0],x,y,{
           time:t,moving:o.moving,air:min(1,lift*2.6),weapon,wave:k==='friend'||k==='worker',dx:dxs,dy:dys,
           forward:isActor?forward:undefined,side:isActor?side:undefined,
           attack:o.attack||0,kick:handState?.kick||0,stroke:swing?Combat.stroke(handState.combo,o.attack,swing.weapon):null,
           hurt:o.hurt||0,occlude:ground.mask.actor(u,y-oy,feet+lift,hero),
           tool:tool==='carry'&&!held&&!release?null:tool,
           grip:owner&&held?({apple:5.6,pine:5.6,lamp:4.3,sign:4.3,ore:7,rock:7,bush:7})[held.kind]:undefined,
           work:motion&&motion.mode!=='take'?motion.progress:undefined,
           released:!!(release&&motion.progress>=.36)
         });
         if(owner&&(held||release)){
           const anchor=pose.carry||(release&&Skins.carryPoint(skin,{tool,time:t,dx:dxs,dy:dys,forward,side,work:.36}));
           cargo(x,y,anchor)
         }
         ctx.globalAlpha=1;
         if(k==='npc'&&!o.used||k==='friend')marks.push([o,x,y-47,k==='friend'?'#69ffe3':'#ffca4b']);
         if(k==='peer'||k==='ally'){
           fill(x-12,y-45,24,4,'#192b3d');fill(x-11,y-44,R(22*max(0,o.hp)/o.maxHp),2,k==='peer'?'#79ceff':'#78ee9c')
         }
         if(k==='npc'||k==='worker'||k==='friend')nearby.push({o,px:x,py:y,w:16,h:40});
         continue
       }
       let h=({watchpost:132,door:57,station:115,dome:96,boathouse:99,radar:74,fan:46,lift:44,tank:42,console:41,cabin:81,workshop:54,greenhouse:52,tower:106,factory:72,pine:74,apple:61,lamp:46,boat:55})[k]||20;
       const [sx,sz]=World.size[k]||[1,1];
       let a=max(9,abs(project(sx/2,0)[0])+abs(project(0,sz/2)[0]));if(k==='pine'||k==='apple')a=24;if(o.site)a=k==='station'?102:51;
       const used=o.room&&o.used&&({locker:'emptyLocker',firstaid:'emptyAid',recorder:'recording',microscope:'analysed'})[k];
       let name=k==='door'&&!lab?(o.open?'raisedGate':'gate'):k==='crate'&&(o.searched||o.used)?'opencrate':k==='radio'&&o.used?'radioUsed':
         k==='console'&&o.used?'online':lab&&k==='lamp'?'labLamp':
         lab&&k==='radar'?(run.signals===2?'tracking':'forecast'):used||k;
       const side=o.room?Math.sign(o.room.x-o.x):0;
       if(World.isHomeDoor(k)||k==='fence')name=railModel(k,o.open,w.turned.has(o));
       if(k==='station')name=o.exterior;
       if(o.room){
         const facing=k==='bunk'||k==='bedfoot'||k==='shelf'&&o.z===o.room.z-2?0:side;
         name+=':'+(o.room.role||'weather')+':'+facing+(o.used?':used':'')
       }
       const tree=k==='pine'||k==='apple';
       if(tree)name=Nature.treeKey(snow&&k==='pine'?'snowpine':k,variant);
       const model=tree||!treeKinds.includes(k)?Iso.model(name):null;
       const sprite=!model?Nature.sprite(k,variant):null;
       if(tree||World.trees[k]||k==='market'||World.isHomeDoor(k)){h=model.up;a=model.r}
       nearby.push({o,px:x,py:y,w:a,h,model,sprite});
       const hide=abs(x-px)<a+8&&y>=py-2&&y-h<py-9&&k!=='boat';
       if(k==='station'&&o===station)ctx.globalAlpha=(1-reveal)*(hide?.32:1);
       else if(o.room)ctx.globalAlpha=reveal*(hide?.46:1);
       else if(roomCenter&&treeKinds.includes(k)&&abs(x-roomCenter[0])<116&&y>roomCenter[1]-20&&y-h<roomCenter[1]+61)ctx.globalAlpha=1-reveal*.85;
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
       if(!model)paint(44,98,18,()=>Nature.draw(ctx,k,x,y,variant));
       else{
         paint(model.r,model.up,model.down,()=>Iso.draw(ctx,name,x,y+(k==='boat'?R(1.4*sin(t*2)):0)),model);
         if(k==='heater'){
           const [a,b]=screen(o.x+.08*side,o.z-.13*side,o.y+1.2);
           for(let i=0;i<3;i++){
             const f=(t*.58+i/3)%1;
             ellipse(ctx,a+sin(f*6+t)*1.5,b-f*15,1+f,1+f,'rgba(255,247,226,'+(.63*(1-f))+')')
           }
         }
         if(k==='cabin'||k==='factory'){
           let [sx,sy]=k==='cabin'?screen(o.x-.85,o.z-.86,o.y+3.84):screen(o.x-1.05,o.z-.62,o.y+3.45);
           for(let i=0;i<5;i++){
             let f=(t*.32+i*.2)%1;
             ellipse(ctx,sx+12*f+sin(f*9+t)*2,sy-f*24,2+3*f,2+2*f,'rgba(255,250,228,'+(.64*(1-f))+')')
           }
         }
       }
       ctx.globalAlpha=1;
       if(o.room&&o.loot&&!o.used&&reveal>.92)marks.push([o,x,y-model.up-7,k==='locker'||k==='firstaid'?'#ffe779':'#60ffdf']);
       if(k==='crate'&&!o.used||k==='radio'&&!o.used)marks.push([o,x,y-(k==='crate'?23:31),'#ffe779']);
       if(k==='hatch'||k==='lift'||k==='console'&&!o.used)marks.push([o,x,y-(k==='hatch'?16:45),k==='console'?'#ffb34b':'#64fff3']);
     }
     for(let [o,x,y,c] of marks){illuminate(o,x,y);y+=R(sin(t*3)*1.6);for(let j=-4;j<=4;j++){let a=4-abs(j);fill(x-a,y+j,2*a+1,1,'#26415b');if(a)fill(x-a+1,y+j,2*a-1,1,c)}fill(x-1,y-1,2,2,'white')}
     if(ctx===stampCtx)flush();
     if(run)Combat.drawFX(ctx,run.c,(x,z,h=0)=>screen(x,z,h+w.heightAt(x,z)),t,illuminate);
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
     if(sight.sun<1&&!under){
       ctx.save();ctx.globalAlpha=1-sight.sun;
       for(const o of ground.objects){
         if(o.gone||o.kind!=='lamp'&&o.kind!=='tower')continue;
         if(held?.kind===o.kind&&held.x===o.x&&held.z===o.z)continue;
         const [x,y]=screen(o.x,o.z,o.y+(o.kind==='tower'?4.35:lab?.36:1.94));
         if(x<-23||x>width+23||y<-23||y>height+23||!sight.visible(o))continue;
         for(let i=0;i<4;i++)ellipse(ctx,x,y,6+i*5,6+i*4,lab?'#68f5ff18':'#ffd36521')
       }
       ctx.restore()
     }
     if(p.hurt>.1)fill(0,0,width,height,'rgba(255,54,37,'+p.hurt*.15+')');
   }
   function rotate(g,step,defer=false){
     Iso.rotate(step);
     position();
     if(!defer)draw(g,0)
   }
   return {pointer,look,draw,fx,screen,rotate,get carryShift(){return carryOffset/canvas.height},
     zoom:d=>zoom=max(.76,min(1.8,zoom*d)),invalidate:()=>ground=null}
 }
 return {create}
})();
