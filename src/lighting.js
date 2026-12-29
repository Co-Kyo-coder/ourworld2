// Project the visibility field and sun shadows independently of terrain generation.
window.Lighting=(()=>{
 'use strict';
 const {canv,project,Y}=Iso,{seaLevel}=World;
 const {abs,ceil,floor,min,max,round}=Math;
 // Both shadow caches are independent of the animated sails' frame rate.
 function landmarkShadow(o){
   if(o.kind!=='prop'||!Buildings.landmark(o.model))return null;
   return o.model==='windmill'?'prop:windmill:0:tower':Buildings.propModel(o)
 }
 // Sample light in world space, including the sea. Subdivide each tile so
 // shadows follow the viewer continuously and lamp falloff crosses tile edges.
 // Keep vertical faces on their owning tile, even at a fractional camera yaw.
 function lightMap(W,L,ox,oy,ids,heights,cells,cache,highest){
   const Y=Iso.Y;
   const N=5,r=(N-1)/2;
   if(cache.canvas?.width!==W||cache.canvas.height!==L){
     cache.canvas=canv(W,L);
     cache.ctx=cache.canvas.getContext('2d');
     cache.img=cache.ctx.createImageData(W,L);
     cache.pixels=new Uint32Array(cache.img.data.buffer);
     cache.sea=new Uint8Array(W*L)
   }
   const {canvas,ctx,img,pixels,sea}=cache;
   // Painting can replace a texture, but only a new region changes the
   // cell coordinates. Avoid looking through mixed tile/side objects for
   // every screen pixel while turning.
   if(cache.cells!==cells){
     cache.cells=cells;
     cache.xCenters=new Float64Array(cells.length);
     cache.zCenters=new Float64Array(cells.length);
     cache.lit=new Uint8Array(cells.length);
     for(let id=1;id<cells.length;id++){
       cache.xCenters[id]=cells[id].x*N;
       cache.zCenters[id]=cells[id].z*N
     }
   }
   const {xCenters,zCenters}=cache;
   const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
   const [a,b]=Iso.inverse(.5-ox,.5-oy);
   // Include snow peaks as well as the island's deepest tunnels.
   const span=max(128,ceil(highest*Y));
   const left=floor(N*(a+min(0,W*ex)+min(0,L*fx)-span*abs(fx)))-1;
   const top=floor(N*(b+min(0,W*ez)+min(0,L*fz)-span*abs(fz)))-1;
   const stride=ceil(N*(W*abs(ex)+(L+span*2)*abs(fx)))+4;
   const rows=ceil(N*(W*abs(ez)+(L+span*2)*abs(fz)))+4;
   // Under open sky, only sample cells close enough to a light. Terrain
   // uses the owning cell even on vertical faces. Water has no cell ID,
   // so mark the lamp bounds projected onto the water plane separately.
   function outdoors(sight){
     const [ax,ay]=project(1,0),[bx,by]=project(0,1);
     const active=new Set();
     sea.fill(0);
     sight.outdoorLights((x,z,radius)=>{
       if((x+radius)*N<left||(z+radius)*N<top||(x-radius)*N>left+stride||(z-radius)*N>top+rows)return;
       for(let j=round(z-radius);j<=round(z+radius);j++){
         for(let i=round(x-radius);i<=round(x+radius);i++)active.add(j*65536+i)
       }
       const [u,v]=project(x,z,seaLevel),d=radius+.5/N;
       const dx=d*(abs(ax)+abs(bx))+1,dy=d*(abs(ay)+abs(by))+1;
       const x0=max(0,floor(ox+u-dx)),x1=min(W,ceil(ox+u+dx));
       if(x0>=x1)return;
       for(let j=max(0,floor(oy+v-dy));j<min(L,ceil(oy+v+dy));j++)sea.fill(1,j*W+x0,j*W+x1)
     });
     pixels.fill((255-round(255*sight.sun))<<24);
     if(!active.size)return;
     const {lit}=cache;
     for(let i=1;i<cells.length;i++)lit[i]=active.has(cells[i].z*65536+cells[i].x);
     projectSamples(sight,lit)
   }
   let last,keys,alpha,used;
   function projectSamples(sight,lit){
     const {values,side,x:baseX,z:baseZ}=cache;
     for(let j=0,i=0;j<L;j++){
       let x=a+j*fx,z=b+j*fz;
       for(let k=0;k<W;k++,i++,x+=ex,z+=ez){
         const id=ids[i];
         if(lit&&!(id?lit[id]:sea[i]))continue;
         const h=id?heights[i]:seaLevel*Y;
         let u=round((x+h*fx)*N),v=round((z+h*fz)*N);
         if(id){
           const cx=xCenters[id],cz=zCenters[id];
           u=max(cx-r,min(cx+r,u));
           v=max(cz-r,min(cz+r,v))
         }
         if(lit){
           const key=(v-baseZ)*side+u-baseX;
           const light=values[key]||(values[key]=1+round(255*sight.at(u/N,v/N)));
           pixels[i]=(256-light)<<24
         }else{
           const key=keys[i]=(v-top)*stride+u-left;
           if(!alpha[key]){used.push(key);alpha[key]=1}
         }
       }
     }
   }
   function indoors(sight){
     // Indoor line of sight changes as the viewer moves. Keep the full
     // pixel-to-sample lookup while the camera stays inside its padding.
     if(!keys){
       // One ground owns one live projection. A turn discards the lookup
       // but can reuse its storage. Every key is overwritten by the scan.
       if(cache.keys?.length!==W*L)cache.keys=new Uint32Array(W*L);
       if(!cache.alpha||cache.alpha.length<stride*rows)cache.alpha=new Uint32Array(stride*rows);
       else cache.alpha.fill(0,0,stride*rows);
       keys=cache.keys;alpha=cache.alpha;used=[];
       projectSamples(sight,null)
     }
     const samples=cache.values;
     for(const key of used){
       const u=key%stride+left,v=floor(key/stride)+top;
       const i=(v-cache.z)*cache.side+u-cache.x;
       const light=samples[i]||(samples[i]=1+round(255*sight.at(u/N,v/N)));
       alpha[key]=(256-light)<<24
     }
     for(let i=0;i<keys.length;i++)pixels[i]=alpha[keys[i]]
   }
   return (target,sight,x,y)=>{
     if(sight!==last){
       // At a fixed viewpoint only the projection changes during a turn.
       // Keep a bounded square of exact world samples until sight changes.
       const reuse=cache.sight===sight,side=max(stride,rows)*2;
       if(!reuse||left<cache.x||top<cache.z||left+stride>cache.x+cache.side||top+rows>cache.z+cache.side){
         if(cache.side!==side)cache.values=new Uint16Array(side*side);
         else cache.values.fill(0);
         cache.side=side;cache.sight=sight;
         cache.x=left-floor((side-stride)/2);cache.z=top-floor((side-rows)/2)
       }
       if(sight.outdoorLights)outdoors(sight);
       else indoors(sight);
       ctx.putImageData(img,0,0);
       last=sight
     }
     target.drawImage(canvas,x,y)
   }
 }
 // Orthographic shadow map shared by the ground, trees and actors. Work
 // in the sun's projection, so a camera turn needs no new caster geometry.
 function sunlight(w,region,objects,cut,propLift,buffers={}){
   const N=Iso.shadowScale,snow=w.theme==='snow';
   let sun;
   const {cells,topCount,walls}=region;
   let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
   for(let i=1;i<topCount;i++){
     const {x,z}=cells[i];
     x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)
   }
   if(topCount<=1)return null;
   const pad=ceil(2.15*max(5,region.highest))+1;
   const W=(x1-x0+2*pad)*N,L=(z1-z0+2*pad)*N;
   // A block edit needs fresh casters and a full depth clear in advance(),
   // but on a large island the backing store alone costs several MiB.
   if(buffers.width!==W||buffers.height!==L){
     buffers.map=Iso.buffer(W,L,true);buffers.width=W;buffers.height=L
   }
   const map=buffers.map,{depth}=map;
   const point=(x,z,h)=>[(x-x0+pad+h*sun.x)*N,(z-z0+pad+h*sun.z)*N,h];
   function stamp({key,x,z,y}){
     const m=Iso.sunShadow(key,sun),[u,v]=point(x,z,y);
     const left=round(u)-m.ox,top=round(v)-m.oy,stride=m.width;
     const start=max(0,-left),end=min(stride,W-left);
     for(let j=max(0,-top);j<min(m.height,L-top);j++){
       let dest=left+start+(top+j)*W,src=j*stride+start;
       for(let i=start;i<end;i++,src++,dest++){
         const h=m.depth[src]+y;
         if(h>depth[dest])depth[dest]=h
       }
     }
   }
   const casters=[];
   function cast(key,x,z,y=0){
     if(x<x0-12||x>x1+12||z<z0-12||z>z1+12)return;
     casters.push({key,x,z,y})
   }
   for(const o of objects){
     const {x,z,kind:k,y=0}=o;
     if(o.gone||o.storey||o.room||y>cut||w.houseAt?.(x,z))continue;
     const landmark=landmarkShadow(o);
     if(k==='pine'||k==='apple'||k==='bush'||k==='rock'){
       cast(Nature.modelKey(Nature.species(w,k),World.variant(o)),x,z,y)
     }else if(landmark){
       cast(landmark,x,z,y)
     }else if(w.home&&Object.hasOwn(World.recipes,k)){
       cast(Buildings.homeModel(k,w.turnOf(o),o.open),x,z,y+propLift(k,x,z))
     }else if(k==='lamp'&&o.roadside){
       cast(o.broken?'prop:'+o.broken+':'+o.turn:snow?'prop:snowLamp':'prop:quayLamp',x,z,y)
     }else if(o.site||World.size[k]&&k!=='ore'&&k!=='dock'){
       cast(k==='boat'?World.homeBoat.model:o.exterior||k,x,z,y)
     }
   }
   for(const car of w.vehicles||[])cast(car.key,car.x,car.z,w.heightAt(car.x,car.z));
   for(const b of w.houses||[]){
     if(b.style==='liner'||b.x+b.w<x0-12||b.x-b.w>x1+12||b.z+b.d<z0-12||b.z-b.d>z1+12)continue;
     const base=w.heightAt(b.x,b.z);
     Buildings.street(b,snow,false,0,0,(key,x,z,y=0)=>cast(key,x,z,base+y))
   }
   // The angle advances every 1.5 real seconds. Across frames spread
   // the next set of mesh projections over that interval, buildings first.
   // The live depth map stays untouched until its actual clock tick.
   const kinds=[...new Set(casters.map(o=>o.key))];
   let nextSun,remaining=0;
   function prepareShadows(budget){
     if(!remaining)return;
     const until=performance.now()+budget;
     do{
       Iso.sunShadow(kinds[--remaining],nextSun,true)
     }while(remaining&&performance.now()<until)
   }
   function advance(minute){
     // About one pixel of travel on a treetop. Keep geometry and buffers
     // between ticks, even when the player is standing perfectly still.
     const tick=round(minute/3)*3;
     if(sun?.minute===tick)return false;
     sun=Iso.sunAt(tick);
     paletteKeys.fill(0);
     nextSun=Iso.sunAt(tick+3);
     remaining=kinds.length;
     depth.fill(-1e5);
     for(let i=1;i<topCount;i++){
       const {x,z,plane:h,tread,ramp}=cells[i];
       if(ramp){
         const at=(a,b)=>point(x+a,z+b,h+a*ramp.gx+b*ramp.gz);
         map.face([at(-.5,-.5),at(.5,-.5),at(.5,.5),at(-.5,.5)],0,true);
         continue
       }
       const [u,v]=point(tread?.dx>0?x:x-.5,tread?.dz>0?z:z-.5,h);
       const width=tread?.dx?N/2:N,length=tread?.dz?N/2:N;
       for(let j=round(v);j<round(v)+length;j++){
         for(let k=j*W+round(u),end=k+width;k<end;k++)if(depth[k]<h)depth[k]=h
       }
     }
     for(const {x,z,mx,mz,top,bottom,start=-.5,end=.5} of walls){
       // Store the surface nearest the sun. The exit face would leave
       // a bright gap at the foot of the block after the depth bias.
       if(mx*sun.x+mz*sun.z>=0)continue;
       const a=(s,h)=>point(x+s*abs(mz),z+s*abs(mx),h/Y);
       map.face([a(start,top),a(end,top),a(end,bottom),a(start,bottom)],0,true)
     }
     for(const caster of casters)stamp(caster);
     return true
   }
   // Filter visibility comparisons, not heights. A blended height at a
   // roof edge would wrongly shadow points above the eaves.
   function shade(x,z,h){
     const u=(x-x0+pad+h*sun.x)*N-.5,v=(z-z0+pad+h*sun.z)*N-.5;
     if(u<0||v<0||u>=W-1||v>=L-1)return 0;
     const i=(u|0)+(v|0)*W,dx=u-(u|0),dz=v-(v|0),bias=h+.13;
     const a=depth[i]>bias,b=depth[i+1]>bias,c=depth[i+W]>bias,d=depth[i+W+1]>bias;
     if(a===b&&a===c&&a===d)return +a;
     return (a+(b-a)*dx)*(1-dz)+(c+(d-c)*dx)*dz
   }
   // Flat terrain repeats a small palette across the view. Cache only
   // exact full sun and full shadow colours for this sun position. A hash
   // collision replaces an entry, never the colour of a different pixel.
   const paletteKeys=new Uint32Array(4096),palette=new Uint32Array(4096);
   // Recover each visible surface point from the same height buffer used
   // for picking. Preserve texel detail in both sun and cool sky fill.
   function expose(data,width,heights,ox,oy,x=0,z=0,y=0,model=false,sides=null,ids=null,stride=width,offset=0){
     const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1),unit=Iso.Y;
     const warm=sun.warmth*(snow?.24:1),contrast=model?.42:snow?.53:.68;
     const invLength=1/Math.hypot(1,sun.x,sun.z);
     const colors=!model&&width>=32?new Uint32Array(data.buffer,data.byteOffset,data.length/4):null;
     for(let j=0,p=0;p<data.length;j++){
       let wx=x+(.5-ox)*ex+(j+.5-oy)*fx,wz=z+(.5-ox)*ez+(j+.5-oy)*fz;
       for(let k=0,i=offset+j*stride;k<width;k++,i++,p+=4,wx+=ex,wz+=ez){
         const sea=heights[i]===-128||w.home&&ids&&!ids[i];
         if(sea&&model)continue;
         const h=sea?seaLevel:heights[i]/unit;
         const sx=wx+h*unit*fx,sz=wz+h*unit*fz,side=sides&&sides[i];
         let shadow;
         if(side){
           // The entire back face receives sky light only. On the sunlit
           // side, sample just outside the block to avoid self-shadowing
           // from rounded elevations and the four neighbouring depth taps.
           const nx=side%2,nz=(side-nx)/2;
           const cosine=-(nx*sun.x+nz*sun.z)*invLength;
           shadow=cosine<=0?1:1-cosine*(1-shade(sx+nx*1.5/N,sz+nz*1.5/N,y+h))
         }else shadow=shade(sx,sz,y+h);
         if(sea&&!shadow)continue;
         let slot=-1;
         if(colors&&!sea&&!side&&(shadow===0||shadow===1)){
           const color=colors[p>>2];
           slot=(Math.imul(color,0x9e3779b1)>>>21)+2048*shadow;
           if(color&&paletteKeys[slot]===color){colors[p>>2]=palette[slot];continue}
           paletteKeys[slot]=color
         }
         const direct=sea?0:warm*(1-shadow)*(model?.68:1),dark=(sea?.38:side?.46:contrast)*shadow;
         const r=data[p],g=data[p+1],b=data[p+2];
         const light=direct*min(1,(r+g)/310)*min(1,max(.18,.5+(g-b)/138));
         data[p]=r+light*(255-r)*.52+dark*(19-r);
         data[p+1]=g+light*(195-g)*.16+dark*(23-g);
         data[p+2]=b+light*(68-b)*.18+dark*((snow?55:29)-b);
         if(slot>=0)palette[slot]=colors[p>>2]
       }
     }
   }
   const sprites=buffers.sprites??=new WeakMap();
   function drawModel(ctx,o,m,x,y,power){
     let cache=sprites.get(o);
     const angle=Iso.projection();
     if(!cache||cache.img.width!==m.canvas.width||cache.img.height!==m.canvas.height){
       const {width,height}=m.canvas,ctx=canv(width,height).getContext('2d');
       cache={ctx,img:ctx.createImageData(width,height)};
       sprites.set(o,cache)
     }
     if(cache.model!==m||cache.angle!==angle||cache.sun!==sun||cache.yaw!==o.yaw){
       cache.yaw=o.yaw;
       const {img,ctx}=cache;
       new Uint32Array(img.data.buffer).set(m.pixels);
       expose(img.data,img.width,m.elevation,m.ox,m.oy,o.x,o.z,(o.y||0)+propLift(o.kind,o.x,o.z),true);
       ctx.putImageData(img,0,0);cache.model=m;cache.angle=angle;cache.sun=sun
     }
     const a=ctx.globalAlpha;
     if(power<1)ctx.drawImage(m.canvas,x-m.ox,y-m.oy);
     ctx.globalAlpha=a*power;
     ctx.drawImage(cache.ctx.canvas,x-m.ox,y-m.oy);
     ctx.globalAlpha=a
   }
   // Cast each solid box before the camera hides back faces, the legs
   // underneath a pack, etc. The moving pose never enters the terrain cache.
   const radius=112,stride=2*radius,rig=buffers.rig??=Iso.buffer(stride,stride,true);
   const ink=buffers.ink??=canv(stride,stride).getContext('2d'),pose=buffers.pose??=ink.createImageData(stride,stride);
   const silhouette=new Uint32Array(pose.data.buffer);
   function actor(ctx,mask,o,worldU,worldV,x,y,feet,lift,power,clip){
     const [dx,dy]=project(sun.x,sun.z),[ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
     // Centre the scratch image on the body even for low sun and jumps.
     const ox=radius-round(dx*(lift+1)),oy=radius-round(dy*(lift+1));
     let left=stride,right=0,top=stride,bottom=0;
     rig.depth.fill(-1e5);
     function castBox(px,py,pz,sides,unit,tilt,flat){
       // Undo the rig's pitch, then shear the whole box along the light.
       function projectEdge(u,v,d){
         const rise=flat*(tilt*d*unit-flat*v),h=rise/Iso.Y;
         return [u+dx*h,v+rise+dy*h,h]
       }
       const a=projectEdge(px,py,pz);
       const u=ox+a[0]+dx*lift,v=oy+a[1]+dy*lift;
       const ed=sides.map(e=>projectEdge(e[0],e[1],e[2]));
       let l=u,r=u,t=v,b=v;
       for(const e of ed){
         l+=min(0,e[0]);r+=max(0,e[0]);t+=min(0,e[1]);b+=max(0,e[1])
       }
       left=min(left,floor(l));right=max(right,ceil(r));
       top=min(top,floor(t));bottom=max(bottom,ceil(b));
       // One consistently oriented face of each opposite pair covers
       // the projected hexagon, including the sides facing away from us.
       for(let i=0;i<3;i++){
         const normal=ed[i],s=ed[(i+1)%3],q=ed[(i+2)%3];
         const front=s[0]*q[1]<s[1]*q[0];
         const X=u+(front?normal[0]:0),Y=v+(front?normal[1]:0);
         rig.face([[X,Y,0],[X+s[0],Y+s[1],0],[X+s[0]+q[0],Y+s[1]+q[1],0],[X+q[0],Y+q[1],0]],0,true)
       }
     }
     function paintShadow(){
       left=max(0,left);top=max(0,top);right=min(stride,right);bottom=min(stride,bottom);
       const w=right-left,h=bottom-top;
       if(w<=0||h<=0)return;
       // Subtract existing cover at the receiver, not at the camera-facing
       // skin pixels. A canopy already shading the ground stays equally dark.
       for(let j=top;j<bottom;j++)for(let i=left,n=j*stride+i;i<right;i++,n++){
         if(rig.depth[n]<0){silhouette[n]=0;continue}
         const a=i+.5-ox,b=j+.5-oy;
         const cover=shade(o.x+a*ex+b*fx,o.z+a*ez+b*fz,feet);
         silhouette[n]=0x17202a|round(255*(1-cover))<<24
       }
       ink.putImageData(pose,0,0,left,top,w,h);
       const alpha=ctx.globalAlpha;
       ctx.globalAlpha=alpha*power*(snow?.43:.56);
       mask.paint(ctx,worldU,worldV,x,y,feet,max(ox-left,right-ox),oy-top,bottom-oy,
         ()=>ctx.drawImage(ink.canvas,left,top,w,h,x+left-ox,y+top-oy,w,h),null,true);
       ctx.globalAlpha=alpha
     }
     function illuminate(pixels,depth,size,cx,cy,unit,tilt,flat){
       paintShadow();
       for(let j=0,n=0;j<size;j++)for(let i=0;i<size;i++,n++){
         if(!pixels[n]||depth[n]<-999)continue;
         const rise=flat*(tilt*depth[n]*unit+flat*(cy-j-.5)),h=lift+max(0,rise/Iso.Y);
         const a=i-cx+.5,b=j-cy+.5+rise;
         const shadow=shade(o.x+a*ex+b*fx,o.z+a*ez+b*fz,feet+h);
         const c=pixels[n],warm=sun.warmth*power*(1-shadow),k=1-.28*power*shadow;
         const r=min(255,(c&255)*(k+.09*warm)+7*warm);
         const g=min(255,(c>>8&255)*(k+.03*warm)+3*warm);
         pixels[n]=(c&0xff000000)|((c>>16&255)*(k-.06*warm)<<16)|(g<<8)|r
       }
       clip?.(pixels,depth,size,cx,cy,unit,tilt,flat)
     }
     illuminate.castBox=castBox;
     return illuminate
   }
   let {air,glow}=buffers;
   function bloom(lit,ox,oy){
     const {width,height,data}=lit;
     if(air?.width!==width||air.height!==height){
       air=buffers.air=canv(width,height);
       glow=buffers.glow=canv(ceil(width/16),ceil(height/16)).getContext('2d')
     }
     const ctx=air.getContext('2d');
     ctx.clearRect(0,0,width,height);
     // Gather bright patches at low resolution for a warm, diffuse halo.
     // Align the samples to the world to avoid flicker as the camera pans.
     const cols=glow.canvas.width,rows=glow.canvas.height,img=glow.createImageData(cols,rows);
     const sx=(ox&15)-8,sy=(oy&15)-8;
     for(let j=0,p=0;j<rows;j++)for(let i=0;i<cols;i++,p+=4){
       let sum=0;
       for(let v=2;v<16;v+=4)for(let u=2;u<16;u+=4){
         const x=i*16+sx+u,y=j*16+sy+v;
         if(x<0||x>=width||y<0||y>=height)continue;
         const k=4*(x+y*width);
         sum+=max(0,data[k]+data[k+1]-305)
       }
       img.data[p]=255;img.data[p+1]=211;img.data[p+2]=123;
       img.data[p+3]=min(55,sum*.023)*sun.warmth*(snow?.19:1)
     }
     glow.putImageData(img,0,0);
     ctx.drawImage(glow.canvas,sx,sy,cols*16,rows*16);
     return air
   }
   return {advance,prepareShadows,expose,drawModel,actor,bloom}
 }
 return {landmarkShadow,lightMap,sunlight}
})();
