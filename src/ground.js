// Block tops, vertical sides and models share a height buffer for picking
// and occlusion. Expeditions only prepare the region around the viewer.
window.Ground=(()=>{
 const {hash:H,canv,pix,project,ellipse}=Iso, {key}=World;
 const {abs,round,floor,min,max,sin,cos}=Math;
 const grass=[0x78ac47,0x85b94d,0x8fc350,0x98c954,0x9fcf5c,0xa5d45b,0xafd966,0xbadc68];
 const ice=[0xbecfe6,0xc9d9ed,0xd6e5f5,0xdeedfb,0xe4f2ff,0xeaf6ff,0xeff9ff,0xf6fdff];
 const packed=[0x8da6c8,0x9fb8d6,0xaac2dd,0xb1c9e3,0xb7cde7,0xbdd3eb,0xc4d9ef,0xcfe1f5];
 const soilColors={dirt:[0x985838,0xa96a3f,0xd6975e,0xc6804c],wet:[0x593636,0x663e34,0x90533a,0x754237]};
 const soak=new Map(soilColors.dirt.map((c,i)=>[pix(c)>>>0,pix(soilColors.wet[i])]));
 const earth=[0xb97d44,0xce9651,0xdca75d,0xe4b264,0xeab96b,0xedc277,0xf1cb81,0xf7d680];
 const landPalettes={
   goldrealm:{base:[0x32444a,0x3e554c,0x506349,0x637443,0x6a8048,0x76904f,0x8c9757,0xa6a75c],
     lane:[0x6d4551,0x805451,0x956253,0xa57753,0xb79060,0xc69e6d,0xd9b478,0xe3c27e]},
   timberland:{base:[0x827334,0x92843b,0xa29840,0xaba248,0xb4ab50,0xc0b454,0xccba59,0xd7c461],
     lane:[0x89553a,0x9f6342,0xb47a4d,0xc38654,0xcf975f,0xdaaa6e,0xe6b578,0xf1ca89]},
   windfarm:{base:[0x829a36,0x93a03d,0xa3b143,0xaebf4b,0xbcc85b,0xc5d062,0xccd972,0xd4dd7d],lane:earth},
   whitebay:{base:[0x529250,0x61a856,0x68b458,0x73c464,0x7dcc71,0x88d375,0x93de7c,0xa4e986],
     lane:[0x986749,0xb68054,0xc69164,0xcea372,0xd9ad7b,0xe4b981,0xeabb88,0xf2c793]}
 };
 // Use the same translucent silhouette for terrain and foreground props.
 function silhouette(pixels,i,size){
   const edge=!pixels[i+1]||!pixels[i-1]||!pixels[i+size]||!pixels[i-size];
   return edge?0xb8fffde8:0x39ffebb0
 }
 // Clip only the covered spans of an image. The projected feet give a
 // vertical plane for foliage. Buildings and characters supply surface depth.
 function surface(buf,ox,oy,highest){
   const heights=buf.heights||Iso.elevations(buf,ox,oy),W=buf.canvas.width,H=buf.canvas.height;
   const peak=round(highest*Iso.Y);
   // A distant mountain would otherwise force a per-pixel occlusion test
   // for every tuft of grass and shadow on the visible plain.
   const stride=Math.ceil(W/16),tops=buf.tops;
   if(tops){
     tops.fill(-128);
     for(let j=0,i=0;j<H;j++){
       const row=(j>>4)*stride;
       for(let k=0;k<W;k++,i++){
         const id=row+(k>>4);
         if(heights[i]>tops[id])tops[id]=heights[i]
       }
     }
   }
   function overlaps(x,y,r,up,down,level){
     const lastX=min(W-1,x+r)>>4,lastY=min(H-1,y+down)>>4;
     for(let j=max(0,y-up)>>4;j<=lastY;j++)for(let i=max(0,x-r)>>4;i<=lastX;i++){
       if(tops[j*stride+i]>level)return true
     }
     return false
   }
   function covers(u,v,footV,feet,model,du,dv){
     const i=floor(u+ox),j=floor(v+oy);
     if(i<0||i>=W||j<0||j>=H)return false;
     const m=model?.elevation[(floor(dv)+model.oy)*model.canvas.width+floor(du)+model.ox];
     return heights[i+j*W]>round(feet*Iso.Y)+max(0,m!=null&&m!==-128?m:footV-v)+.5
   }
   let people;
   function paint(ctx,u,v,x,y,feet,r,up,down,draw,model=null,flat=false,shareDepth=false){
     const level=round(feet*Iso.Y),layer=shareDepth&&people;
     if(!layer&&peak<=level)return draw();
     const U=round(u)+ox,V=round(v)+oy;
     if(!layer&&tops&&!overlaps(U,V,r,up,down,level))return draw();
     let clipped=false;
     const x0=max(-r,-U),x1=min(r,W-U);
     const y0=max(-up,-V,model||flat?-up:level-peak);
     for(let j=y0;j<min(down,H-V);j++){
       const row=U+(V+j)*W,plane=flat?0:max(0,-j);
       const meshRow=model?(model.oy+j)*model.canvas.width+model.ox:0;
       let start;
       for(let i=x0;i<=x1;i++){
         let hidden=false;
         if(i<x1&&(layer||heights[row+i]>level)){
           const m=model?model.elevation[meshRow+i]:-128;
           hidden=heights[row+i]>level+(m===-128?plane:max(0,m));
           // The counter can be drawn either before or after a passing player.
           if(layer&&!hidden&&m!==-128){
             const h=level+m-.5;
             if(layer[row+i]>h)hidden=true;
             else layer[row+i]=h
           }
         }
         if(hidden){if(start===undefined)start=i}
         else if(start!==undefined){
           if(!clipped){
             ctx.save();ctx.beginPath();ctx.rect(x-ctx.canvas.width,y-ctx.canvas.height,ctx.canvas.width*2,ctx.canvas.height*2);
             clipped=true
           }
           ctx.rect(x+start,y+j,i-start,1);start=undefined
         }
       }
     }
     if(clipped)ctx.clip('evenodd');
     draw();
     if(clipped)ctx.restore()
   }
   // Terrain can be cached for several frames. Moving silhouettes must be
   // cleared every frame and never written back to the terrain/picking mask.
   function beginCloseUp(){
     if(!buf.people||buf.people.length<W*H)buf.people=new Float32Array(W*H);
     people=buf.people;
     people.fill(-Infinity,0,W*H)
   }
   // The local character renderer already has a per-pixel joint depth buffer.
   // Convert its visible points to the same height units used by the terrain.
   function actor(u,v,feet,hero,ceiling=Infinity,close=false,outdoors=false){
     const level=round(feet*Iso.Y),layer=close&&people;
     if(!layer&&peak<=level)return null;
     return (pixels,depth,size,cx,cy,unit,tilt,flat)=>{
       let occluded=0,solid=0;
       const left=ox+u-cx,top=oy+v-cy;
       for(let j=0,n=0;j<size;j++){
         const row=left+(top+j)*W;
         for(let i=0;i<size;i++,n++){
           if(!pixels[n])continue;
           solid++;
           if(left+i<0||left+i>=W||top+j<0||top+j>=H)continue;
           const at=row+i,h=heights[at];
           if(!layer&&(h<=level||h>=ceiling))continue;
           // The one-pixel outline follows the nearest adjacent surface, so
           // the edge of a hidden blade cannot float on top of the wall.
           const d=depth[n]<-999?max(depth[n+1],depth[n-1],depth[n+size],depth[n-size]):depth[n];
           const rise=flat*(tilt*d*unit+flat*(cy-j-.5));
           // At a fixed screen pixel a higher point is closer to the lens.
           // Keep fractions here: at eye level a whole tile of depth may
           // separate the projected feet by only a few pixels.
           if(layer&&layer[at]>level+rise){
             pixels[n]=0
           }else if(h<ceiling&&h>level+max(0,rise)+.55){
             occluded++;
             pixels[n]=hero?1:0
           }else if(layer)layer[at]=level+rise
         }
       }
       // Outside, even a low bank keeps its real shape over the player.
       if(hero&&occluded){
         const show=outdoors||occluded>=solid*.64;
         for(let i=0;i<pixels.length;i++)if(pixels[i]===1){
           pixels[i]=show?silhouette(pixels,i,size):0
         }
       }
     }
   }
   return {paint,actor,covers,beginCloseUp,heights}
 }
 // Store texture samples in world space once. A camera turn only changes
 // the projection of these samples and the visible faces in the viewport.
 const T=24,Y=Iso.Y,ceil=Math.ceil,seas=new WeakMap();
 const {seaLevel}=World,{landmarkShadow,lightMap,sunlight}=Lighting;
 // When a house is moved or an inland block dug out, the coastline
 // normally does not change. Compare occupied cells, including offshore
 // fill at sea level, before rebuilding the full water distance field.
 const homeSeas=new WeakMap();
 function homeShore(w,s){
   const bounds=World.bounds(w),{left,top,width,height}=bounds;
   const previous=homeSeas.get(s),mask=new Uint8Array(width*height);
   for(const t of w.tiles){
     if(t.base!==null||w.get(t.x,t.z).includes(0))mask[(t.z-top)*width+t.x-left]=1
   }
   if(previous&&left===previous.left&&top===previous.top&&width===previous.width&&height===previous.height&&
      mask.every((value,i)=>value===previous.mask[i]))return previous.sea;
   const sea=shore(w,false,bounds,mask);
   homeSeas.set(s,{...bounds,mask,sea});
   return sea
 }
 function shore(w,snow,bounds,mask){
   if(w.theme==='lab')return {x0:0,z0:0,W:0,L:0,SEA:1,deep:pix(0x080d17),effects:[]};
   if(w.map&&seas.has(w.map))return seas.get(w.map);
   const SEA=w.home?10:5;
   const {left,top,width,height}=bounds||World.bounds(w);
   const margin=7.5,x0=left-margin,z0=top-margin;
   const W=round((width-1+2*margin)*SEA),L=round((height-1+2*margin)*SEA);
   const water=(snow?[0xf4feff,0x9bdbef,0x68afcf,0x4696bf,0x297aa8,0x236895,0x185582]:
     [0xfffce0,0x9ef3da,0x69e3cf,0x3accc5,0x1cb8bf,0x11a4b6,0x138fad]).map(pix);
   const dist=new Uint16Array(W*L).fill(600),color=new Uint32Array(W*L),effects=[];
   for(const t of w.tiles){
     // Only a block crossing the waterline displaces the sea. Excavated
     // inland tiles stay dry even when their floor lies below sea level.
     if(mask&&!mask[(t.z-top)*width+t.x-left])continue;
     const x=round((t.x-.5-x0)*SEA),z=round((t.z-.5-z0)*SEA);
     for(let j=z;j<z+SEA;j++)dist.fill(0,j*W+x,j*W+x+SEA)
   }
   for(let i=W+1;i<dist.length;i++)dist[i]=min(dist[i],dist[i-1]+3,dist[i-W]+3,dist[i-W-1]+4,dist[i-W+1]+4);
   for(let i=dist.length-W-2;i>0;i--)dist[i]=min(dist[i],dist[i+1]+3,dist[i+W]+3,dist[i+W+1]+4,dist[i+W-1]+4);
   for(let z=0,i=0;z<L;z++)for(let x=0;x<W;x++,i++){
     if(!dist[i]){color[i]=water[0];continue}
     const r=H(x>>1,z>>1);
     let d=dist[i]*6.1/SEA;
     if(snow&&d<25&&x>=6&&x<W-6&&z>=6&&z<L-6){
       // Wind-packed ice softens the steps around a snowy bank. Keep
       // the walkable rim and the vertical faces at their actual positions.
       const blur=(dist[i-6]+dist[i+6]+dist[i-W*6]+dist[i+W*6])*1.525/SEA;
       d=max(.1,d*.34+blur*.66+1.61*sin(.41*x+.54*z)+1.16*cos(.49*x-.15*z)+r*1.9-4.1);
       const floe=sin(x*.68-z*.39)+cos(z*.91+x*.33)+.44*sin(.95*x+z*.76);
       if(d<6.5||d<17&&floe>1.63){
         color[i]=pix(d<4.3?0xe0f3fa:d<5.4||floe>1.97?0xbde7f5:0x8bc6dd);
         continue
       }
     }
     const v=d+.55*min(d,6)*(sin(x*.24+z*.31)+.6*cos(z*.67-x*.16)+r-.4);
     let l=v<2?0:v<6?1:v<14?2:v<24?3:v<43?4:v<76?5:6;
     if(d>30){
       const n=sin(z*.1+x*.058)+sin(z*.21-x*.081)+.6*cos(x*.13+z*.19)+r*.7;
       const fade=max(0,1-min(x,z,W-1-x,L-1-z)/25);
       if(n>1.52+fade*2)l--;if(n<-.95)l++
     }
     color[i]=water[min(6,max(0,l))];
     if(d<17||H(x,z)<.6/(SEA*SEA))effects.push({x:x0+(x+.5)/SEA,z:z0+(z+.5)/SEA,d,r})
   }
   // Index sea glints separately. A turn must not project the entire coastline.
   const bands=new Map();
   if(!w.home)for(const e of effects){
     const id=floor(e.x/16)+floor(e.z/16)*65536;
     if(!bands.has(id))bands.set(id,[]);
     bands.get(id).push(e)
   }
   function nearby(x,z,r){
     const out=[];
     for(let j=floor((z-r)/16);j<=floor((z+r)/16);j++)for(let i=floor((x-r)/16);i<=floor((x+r)/16);i++){
       const band=bands.get(i+j*65536);if(band)out.push(...band)
     }
     return out
   }
   const result={W,L,x0,z0,color,water:w.home?dist:null,effects:w.home?effects:[],nearby,deep:water[6],SEA};
   if(w.map)seas.set(w.map,result);
   return result
 }
 // A quadratic spline gives neighbouring blocks the same road coverage
 // and tangent along their shared edge. Only the paint crosses the edge.
 const fieldKinds=new Set(['grass','snow','path','snowpath','glacier','crag','iceLake']);
 const weights=Array.from({length:T},(_,i)=>{
   const t=(i+.5)/T;
   return [.5*(1-t)**2,.5+t*(1-t),.5*t*t]
 });
 const sill=t=>t.kind==='planks'||t.kind==='clinicTile'||t.kind==='guide';
 // Buried finishes still paint exposed sides, but cannot spill their
 // path or sand fringe onto the grass at the foot of the column.
 function exposedFinish(w,x,z,y){
   const kind=w.home&&w.finish?.(x,z,y);
   return kind&&!w.get(x,z)?.includes(y+1)?kind:undefined
 }
 function roadSamples(w,x,z,y){
   const slope=!w.home&&w.tile(x,z)?.incline;
   function road(i,j){
     const t=w.home?w.byCell[key(i,j)]:w.tile(i,j);
     const finish=exposedFinish(w,i,j,y);
     if(finish)return +(finish==='path');
     if(!t||t.y!==y&&!slope&&!t.incline)return 0;
     if(t.kind==='snowpath'||t.kind==='path'||t.kind==='bridge')return 1;
     return w.theme==='snow'&&sill(t) ? .8 : 0
   }
   const values=[];
   for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++){
     const c=road(i,j);
     // Smooth the stair steps of wide diagonal trails. Preserve the
     // narrower, single-block paths between buildings on the home island.
     values.push(w.home?c:(6*c+road(i-1,j)+road(i+1,j)+road(i,j-1)+road(i,j+1))*.1)
   }
   return values
 }
 function blend(a,b,t){
   if(t<=0)return a;
   if(t>=1)return b;
   // Retain distinct pixel-art tones at the verge.
   const k=round(t*t*(3-2*t)*6)/6,q=1-k;
   return ((a>>16)*q+(b>>16)*k)<<16|((a>>8&255)*q+(b>>8&255)*k)<<8|((a&255)*q+(b&255)*k)|0
 }
 // Sample in world coordinates so adjacent tiles and rotated views agree.
 // Reuse a scratch object across pixels instead of allocating for each sample.
 function surfaceNoise(out,x,z,y){
   const u=round(575+x*22-z*10),v=round(450+x*6+z*13-y*Y);
   out.r=H(u,v);out.rn=H(u>>1,v>>1);out.fine=H(floor(u/3),floor(v/3));
   out.band=sin(u*.07+v*.17)+sin(u*.21-v*.11)+cos(u*.13+v*.04);
   return out
 }
 // The snow blown onto the deck has the same colour and degree of
 // compaction as the approach. Sample both from the same world coordinates.
 function pathColor(snow,coverage,{r,rn,fine,band},shore,dx,dz,palette){
   const base=palette?palette.base:snow?ice:grass,path=palette?palette.lane:snow?packed:earth;
   const tone=band*.85+(fine-.5)*1.4+(rn-.5)*.9;
   let col=base[r<.018?0:max(1,min(7,floor(4.2+tone)))];
   if(shore){
     const n=shore[abs(dx)>abs(dz)?(dx>0?0:1):(dz>0?2:3)],t=.5-max(abs(dx),abs(dz));
     if(n==='sea'&&t<.055)col=0x628f45;
   }
   if(coverage<=.04)return col;
   const wear=coverage+band*.036+(fine-.5)*.14+(rn-.5)*.11+(r-.5)*.09;
   const lane=path[r<.026?0:max(1,min(7,floor(4.3+tone*.8+(r-.5)*.8)))];
   return blend(col,lane,snow?(wear-.23)/.5:(wear-.3)/.4)
 }
 // Distance to the exposed bank, including the corners of steps in a
 // diagonal shoreline. Seaward edges and the insides of rooms stay clear.
 function snowLanding(w,tile){
   const {x,z,y}=tile,banks=[];
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
     const t=w.tile(x+i,z+j);
     if(t?.y===y&&(t.kind==='snow'||t.kind==='snowpath'||t.kind==='iceLake'))banks.push([i,j])
   }
   if(!banks.length)return;
   return {banks,road:roadSamples(w,x,z,y)}
 }
 function driftEdge(landing,tile,dx,dz,noise,coverage,road){
   let d=1,along;
   for(const [i,j] of landing.banks){
     const u=max(0,abs(i-dx)-.5),v=max(0,abs(j-dz)-.5);
     const r=u*u+v*v;
     if(r<d){d=r;along=i?tile.z+dz:tile.x+dx}
   }
   if(d===1)return;
   d=Math.sqrt(d);
   const {r,rn,fine,band}=noise,x=tile.x+dx,z=tile.z+dz;
   const bridge=tile.kind==='bridge';
   const wave=.11*sin(x*2.34+z*.92)+.094*cos(z*2.89-x*.63);
   const plank=road?road.along+dx*road.dx+dz*road.dz:z;
   const end=H(floor(plank*2.5),floor(along*.83),893);
   const spread=bridge?.39+wave+.27*(end-.5):.21+wave*.52;
   const depth=d-max(.088,spread+.073*band+.12*(fine-.5)+.08*(rn-.5));
   if(depth<0){
     const snow=pathColor(true,coverage,noise);
     if(depth<-.08)return snow;
     return blend(snow,rn<.37?0xb2c6da:0xf4fbff,.67)
   }
   if(depth<.052)return rn<.27?0xd4deea:0x71869b;
   if(depth<.26&&r<.24-depth*.88)return rn<.42?0xabbacd:0xe9f5fc;
   if(!bridge&&depth<.139){
     const metal=tile.kind!=='planks';
     return depth<.1?(metal?0x4a6170:0x754d3b):(metal?0xb3c8ce:0xdaaa72)
   }
 }
 // Dock boards are laid across the direction of travel. Keep the timber
 // joints and grain in world space, including the ends over the stone lip.
 const girder=t=>t.road?.r===2&&t.z<110;
 const timber=t=>t?.kind==='bridge'&&!t.pontoon&&!girder(t);
 const boardsAlongZ=t=>t.road?!!t.road.dx:t.z<60;
 function dockBoard(u,v,{r,rn,band}){
   const row=(v+.5)*2.5,j=floor(row),across=row-j;
   const run=u+H(j,31)*3.8,i=floor(run/3.8),along=run-i*3.8;
   const tone=H(i,j,823);
   if(across<.094||along<.055)return 0x704435;
   if(across<.2||along<.111)return tone<.32?0xd59a68:0xf5c689;
   if(abs(across-.55)<.119&&min(along,3.8-along)<.205)return rn<.64?0x774938:0x9c6744;
   const grain=sin(across*19+sin(u*2+j)*1.04+band*.23);
   if(grain>.84&&rn<.46)return 0xb17b56;
   if(grain<-.83&&r<.52)return 0xe5b985;
   return tone<.15?0xb37956:tone<.42?0xc48b60:tone<.81?0xd79f6b:0xe1af78
 }
 // Each joint is shared by the two neighbouring tiles. Measure inward
 // from the same line on either side, so a long board can overlap the
 // paving and a short one can expose the stone underneath it.
 function dockJoints(w,tile,edge){
   const wood=timber(tile);
   if(wood?!edge.includes('quaypath')&&!edge.includes('avenue'):!edge.includes('bridge'))return;
   const joints=[];
   for(const [mx,mz] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const t=w.tile(tile.x+mx,tile.z+mz);
     if(!t||t.y!==tile.y)continue;
     const deck=wood?tile:t,land=wood?t:tile;
     if(!timber(deck)||land.kind!=='quaypath'&&land.kind!=='avenue')continue;
     const vertical=boardsAlongZ(deck);
     joints.push({mx,mz,wood,vertical,end:vertical?!!mz:!!mx,road:!!land.road,
       seed:mx?tile.x*2+mx:tile.z*2+mz})
   }
   return joints.length?joints:null
 }
 function dockJoint(joints,x,z,dx,dz,noise){
   let side,dist=1;
   for(const e of joints){
     const d=.5-dx*e.mx-dz*e.mz;
     if(d<dist){dist=d;side=e}
   }
   if(dist>.88)return;
   const {mx,seed,wood,vertical,end,road}=side,{r,rn,fine,band}=noise;
   const u=x+dx,v=z+dz,along=(mx?v:u)+.5;
   const block=floor(along),slot=along-block;
   const stone=H(block,seed,561),board=H(floor(along*2.5),seed,571);
   const reach=end?(board-.46)*.71:(stone-.51)*.58;
   const depth=(wood?dist:-dist)+reach;
   if(depth>.54)return;
   const chip=.062*(fine-.5)+.037*(r-.5)+.026*band;
   const damp=band*.21+.63*fine+.44*rn;
   if(depth>chip+.041){
     // Worn end grain, iron fastenings and damp timber.
     const col=dockBoard(vertical?v:u,vertical?u:v,noise);
     if(end&&abs(depth-.166)<.048&&abs(along*2.5%1-.54)<.117)return 0x553d34;
     if(depth<chip+.101)return rn<.46?0xbf8759:0xe2b07a;
     if(damp>.98+depth*1.47)return rn<.34?0x899444:0x6b713d;
     return blend(col,0x7f593e,(.55-depth)*1.12)
   }
   if(depth>chip-.058)return damp>1.04?0x515839:0x563e34;
   // Individual capstones, with a broken bevel, chips and pockets of
   // lichen. Lose the back edge in the surrounding cobbles.
   const back=(wood?dist:-dist)+(road?.32:.46)+.28*(stone-.5)+chip;
   const corner=min(slot,1-slot);
   const rim=min(back,corner+.024*band,chip-depth-.058);
   const moss=damp+.36*stone;
   if(back<-.18)return;
   if(moss>.98+max(0,rim)*1.84&&back>-.136)
     return r<.14?0xabb95a:rn<.53?0x61713d:0x82964b;
   if(back<0)return r<.135?rn<.45?0x84765a:0xc6b995:undefined;
   if(rim<.033||corner+back<.121+chip)return rn<.42?0x5f594b:0x736850;
   if(rim<.094)return rn<.33?0xb4a48a:0xd7c9a4;
   if(r<.12)return 0xa89a7e;
   return stone<.25?0xb6aa8c:stone<.65?0xbdb59d:0xa1a38d
 }
 // Index cracks by tile. A single fissure can cross several cells, and
 // both its geometry and the plants growing out of it survive camera turns.
 function fractures(w){
   const lines=new Map();
   function line(x,z,u,v,width,skid=false){
     const dx=u-x,dz=v-z,len=dx*dx+dz*dz;
     if(!len)return;
     const seg={x,z,dx,dz,len,width,skid};
     for(let j=round(min(z,v)-width);j<=round(max(z,v)+width);j++)
       for(let i=round(min(x,u)-width);i<=round(max(x,u)+width);i++){
         const id=i+j*65536;
         if(!lines.has(id))lines.set(id,[]);
         lines.get(id).push(seg)
       }
   }
   if(w.map?.id==='tideport'){
     for(const o of w.objects)if(o.portrait==='yu'){
       line(o.x+.28,o.z+.7,o.x+1,o.z+1,.076);
       line(o.x+1,o.z+1,o.x+1.47,o.z+1.7,.056);
       line(o.x+1,o.z+1,o.x+1.58,o.z+.81,.052)
     }
     for(const {x,z,kind,road,vehicle} of w.tiles){
       if(kind!=='avenue'&&kind!=='quaypath'||vehicle||road?.walk)continue;
       const seed=H(x,z,713);
       if(seed>(road?.junction?.037:road?.092:.022))continue;
       const angle=H(x,z,714)*6.28;
       for(let ray=0;ray<(seed<.035?3:2);ray++){
         let u=x,v=z;
         for(let j=0;j<4;j++){
           const a=angle+ray*2.57+1.47*(H(x+j,z,ray)-.5);
           const p=u+.46*cos(a),q=v+.46*sin(a);
           line(u,v,p,q,.074-.012*j);
           if(j===1)line(u,v,u+.51*cos(a+1.18),v+.51*sin(a+1.18),.038);
           u=p;v=q
         }
       }
     }
     return lines
   }
   for(const o of w.objects){
     if(!o.embedded)continue;
     const {x,z}=o;
     if(o.model==='airframe'){
       for(const s of [-1,1])for(let i=0;i<9;i++){
         const u=x+3+2*i,v=z+s*1.17-.27*i;
         line(u,v,u+2,v-.27,.27-i*.021,true)
       }
     }
     for(let i=0;i<10;i++){
       const a=i*.628+H(i,x)*.45,n=3+floor(H(i,z)*5);
       let u=x,v=z;
       for(let j=0;j<n;j++){
         const angle=a+(H(i,j,x)-.5)*1.16,step=.7+H(i,j,z)*.83;
         const p=u+cos(angle)*step,q=v+sin(angle)*step;
         line(u,v,p,q,.118-.075*j/n);
         if(j===n-3)line(u,v,u+cos(angle+1.04),v+sin(angle+1.04),.047);
         u=p;v=q
       }
     }
   }
   return lines
 }
 const weight=(t,a,b,c,l,m,h)=>a*(l*t[0]+m*t[1]+h*t[2])+b*(l*t[3]+m*t[4]+h*t[5])+c*(l*t[6]+m*t[7]+h*t[8]);
 // Sample the same softened footprint on both sides of a material boundary.
 // A whole brick can survive beyond the nominal edge, or be missing inside it.
 function verge(w,x,z){
   const snow=w.theme==='snow',surface=snow?'mine':'quaypath';
   if(snow?!w.map?.mine:w.map?.id!=='tideport')return;
   const samples=[];
   let hard=false,soft=false;
   for(let j=z-2;j<=z+2;j++)for(let i=x-2;i<=x+2;i++){
     const k=w.tile(i,j)?.kind;
     if(k===surface)hard=true;
     if(snow?k==='snow'||k==='snowpath':k==='grass')soft=true;
     samples.push(+(k===surface||k==='avenue'))
   }
   if(!hard||!soft)return;
   const values=[];
   for(let j=1;j<=3;j++)for(let i=1;i<=3;i++){
     const n=i+j*5;
     values.push((samples[n]*4+2*(samples[n-5]+samples[n+5]+samples[n-1]+samples[n+1])+
       samples[n-6]+samples[n-4]+samples[n+4]+samples[n+6])/16)
   }
   return values
 }
 function wornEdge(snow,amount,u,v,noise,base){
   const {r,rn,band,fine}=noise;
   const swell=sin(u*1.94+v*.75)+.79*cos(v*2.32-u*.81);
   const mix=amount+(snow?.102:.148)*swell+.05*band+.15*(fine-.5)+.09*(rn-.5);
   if(snow){
     const grit=H(floor(u*8),floor(v*9));
     if(mix>.74)return grit<.048?0x98909a:r<.064?0x474456:band+grit*.47<.03?0x575363:rn<.18?0x86777a:0x716976;
     if(mix>.52||mix>.25&&grit<mix*.49)return grit<.13?0x514959:rn<.47?0x877f8a:0xa09697;
     if(mix>.35)return rn<.14?0xabb6c6:0xc6d1dd;
     return base
   }
   const row=floor((v+.5)*2),col=u+.5+row%2*.5,brick=H(floor(col),row);
   const edge=mix+.56*(brick-.51);
   const rim=min(col%1,1-col%1,(v+.5)%.5,.5-(v+.5)%.5);
   if(edge>.73&&amount>.5)return null;
   if(edge>.44&&rim>.035+.08*(.67-edge)&&fine+edge>.65){
     const warm=v>=112.5&&v<167.5||v<54.5;
     return rim<.095?(rn<.36?0x7a6753:0xd6bb90):warm?0xbe9677:0x9ea48c
   }
   if(mix>.39){
     if(rn<.13)return fine<.51?0x74644b:0xc1b089;
     return fine<.29?0x768342:band<-.27?0x8c984a:rn<.53?0xa69a61:0xb2a76a
   }
   return mix>.28?rn<.065?0xa99763:0x8bb34d:base
 }
 // Distance from water in whole tiles. Interpolate it like path coverage so
 // the high-tide line stays continuous around inlets and under camera turns.
 const beaches=new WeakMap();
 function sandBanks(map){
   if(beaches.has(map))return beaches.get(map);
   const {grid,w,h}=map,d=new Uint8Array(w*h);
   for(let j=0,n=0;j<h;j++)for(let i=0;i<w;i++,n++){
     if(grid[j][i]!=='~')d[n]=1+min(i?d[n-1]:0,j?d[n-w]:0,6)
   }
   for(let j=h-1,n=d.length-1;j>=0;j--)for(let i=w-1;i>=0;i--,n--){
     d[n]=min(d[n],1+(i<w-1?d[n+1]:0),1+(j<h-1?d[n+w]:0))
   }
   beaches.set(map,d);
   return d
 }
 // Only cache raw, immutable terrain. Blended joins use a private copy
 // and watered plots have their own mutable textures. At most 9 MiB of
 // pixel data can survive a rebuild, even after repeated digging.
 const homeTiles=new Map();
 function rememberTile(id,tex){
   if(homeTiles.size>=4096)homeTiles.delete(homeTiles.keys().next().value);
   homeTiles.set(id,tex)
 }
 function fieldTexture(w,cell,damage){
   const {x,z,y,kind}=cell;
   const rock=kind==='glacier'||kind==='crag',snow=w.theme==='snow';
   const road=rock?null:roadSamples(w,x,z,y);
   let tileId;
   if(w.home){
     // Nine path samples, the painted centre and four exposed sea edges
     // completely determine the grassy texture at this layer.
     let bits=+cell.paintedPath;
     for(const value of road)bits=bits*2+value;
     for(const edge of cell.edge)bits=bits*2+(edge==='sea');
     tileId=cell.layerKey+':'+bits;
     const cached=homeTiles.get(tileId);
     if(cached)return cached
   }
   const tex=new Uint32Array(T*T),noise={};
   const tile=!w.home&&w.tile(x,z),incline=tile?.incline;
   const trail=kind==='grass'&&!w.home&&w.tile(x,z)?.footpath;
   const transition=!w.home&&!rock&&verge(w,x,z);
   const palette=landPalettes[w.map?.id],banks=cell.bank;
   let frozen,shadow,cracks;
   if(snow&&!rock){
     const tiles=[],shade=[];
     for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++){
       tiles.push(+(w.tile(i,j)?.kind==='iceLake'));
       shade.push(+(w.map.grid[j]?.[i]==='F'))
     }
     if(tiles.includes(1)){
       frozen=tiles;shadow=shade;cracks=damage.get(x+z*65536)
     }
   }
   const shore=w.home&&cell.edge;
   for(let j=0,i=0;j<T;j++){
     const dz=(j+.5)/T-.5;
     const [a,b,c]=weights[j];
     const left=road&&a*road[0]+b*road[3]+c*road[6];
     const mid=road&&a*road[1]+b*road[4]+c*road[7];
     const right=road&&a*road[2]+b*road[5]+c*road[8];
     for(let k=0;k<T;k++,i++){
       const dx=(k+.5)/T-.5;
       const height=incline?y+incline.grade*(incline.run.dx*dx+incline.run.dz*dz):y;
       const {r,rn,fine,band}=surfaceNoise(noise,x+dx,z+dz,height);
       if(rock){
         const vein=band*.65+rn+fine*.45;
         tex[i]=pix(snow?(vein<-.7?0x7289a8:vein<-.36?0x96b4d0:vein<.2?0xc2def0:vein<.78?0xe2f5ff:0xf7fdff):
           fine+band*.31<.3?0x6c8385:rn<.42?0x88a088:0xacb997);
         continue
       }
       const [l,m,h]=weights[k],coverage=left*l+mid*m+right*h;
       // Give an isolated painted path a dirt centre while keeping the same
       // spline value on either side of its boundary with grass.
       const centre=cell.paintedPath?min(1,1.6-3.2*max(abs(dx),abs(dz))):0;
       let wear=max(coverage,centre);
       if(incline){
         // A meandering compressed centre, with windblown shoulders. Fade
         // back into the original path at both ends of the flight.
         const {run,i,j}=incline,{width,length}=run;
         const along=i+.5+dx*run.dx+dz*run.dz;
         const across=j+floor(width/2)+.5+dz*run.dx-dx*run.dz-width/2;
         const drift=abs(across+.16*sin(along*1.37+run.x)+band*.065);
         const bank=max(0,min(1,(drift-width*.5+.69)*1.54));
         const weight=min(1,along*1.4,(length-along)*1.4);
         wear+=weight*(max(wear,snow?.62:.56)*(1-bank*.87)-wear)
       }
       let col=pathColor(snow,wear,noise,shore,dx,dz,palette);
       if(banks){
         const dist=weight(banks,a,b,c,l,m,h),d=dist+.28*band+.32*(fine-.5)+.35*(rn-.5);
         const foam=dist+.13*band+.15*(fine-.5);
         const sand=foam<1?0xe4c298:foam<1.13?0xf4d7a8:r<.018?0xd5af81:r>.97?0xfffff1:
           band+fine<-.23?0xf7debb:rn<.28?0xffebc4:0xfff2d1;
         col=blend(col,sand,min(1,(4.85-d)*1.28)*(1-.83*wear))
       }
       if(cell.crop){
         // Broad sunlit crowns alternate with narrow furrows of bare earth.
         const edge=abs(dx+.026*band+.06*(rn-.5));
         const soil=edge>.445?0x8a5738:edge>.365?0xb47337:edge>.3?0xd59732:
           r<.063?0xc68527:r>.945?0xffef9d:band+fine<-.4?0xdba038:rn<.39?0xf3b93e:0xfbc950;
         col=blend(soil,col,wear)
       }
       if(transition){
         const f=weight(transition,a,b,c,l,m,h);
         if(f>.015)col=wornEdge(snow,f,x+dx,z+dz,noise,col)??(snow?0x716976:0xb6a67a)
       }
       if(trail){
         const u=trail.along+dx*trail.dx+dz*trail.dz;
         const v=trail.across+dz*trail.dx-dx*trail.dz-.29*sin(u*.62)-.12*cos(u*1.13);
         const edge=abs(v)+.11*band+.18*(fine-.5)+.12*(r-.5);
         if(edge<1.68){
           const soil=r<.049?0x927344:r>.948?0xe6cb8f:rn<.3?0xbd985e:0xd0ae71;
           col=blend(col,edge>1.13?0xb0a554:soil,(1.68-edge)*2.64);
           // Each row has its own offsets and clipped corners. Half-buried
           // side stones alternate with bare earth and grass intrusions.
           const j=floor(u*1.24),a=u*1.24-j-.5,h=H(j,31,8),k=H(j,77,5);
           const b=v+.4*(h-.5)+a*.15*(k-.5);
           const side=abs(b)>.59,stone=side?abs(b)-.834:b;
           const w=side?.21:.42+k*.153,d=side?.255:.403+h*.055;
           const lip=min(w-abs(stone),d-abs(a),w+d-.17-abs(a)-abs(stone));
           if(lip>0&&(!side||b>0&&k>.34||b<0&&h>.48)){
             col=lip<.055?0x79684f:lip<.116?(a<0?0xf0dab1:0x9a896c):
               r<.067?0xae9e81:side||h<.32?0xb9ac95:k>.55?0xdac8a6:0xcfc3a8
           }
         }
       }
       if(frozen){
         const cover=weight(frozen,a,b,c,l,m,h)+(fine-.5)*.092+.026*band;
         if(cover>.12){
           const u=x+dx,v=z+dz;
           const ripple=sin(u*.68+v*.34)+cos(v*.77-u*.37)+.35*sin(v*2.5+u*.96);
           const vein=sin(u*.54+v*2.4+.45*sin(u*1.7))+ripple*.28+band*.08;
           let blue=ripple<-.9?0x659ac6:ripple<.22?0x73b4d8:ripple<1.3?0x82c6e0:0x99d6ec;
           if(vein>1.24)blue=blend(blue,0xe7faff,(vein-1.24)*1.3);
           if(r<.014)blue=0xc0eafa;
           if(cracks)for(const s of cracks){
             const ex=u-s.x,ez=v-s.z,t=max(0,min(1,(ex*s.dx+ez*s.dz)/s.len));
             const gap=(ex-t*s.dx)**2+(ez-t*s.dz)**2;
             if(gap>s.width*s.width)continue;
             const center=gap<s.width*s.width*.3;
             blue=s.skid?(center?0x5983a6:rn>.36?0xcbe5f5:0x8baccc):center?0x42799d:0xd8f8ff
           }
           const depth=weight(shadow,a,b,c,l,m,h);
           if(depth>.03)blue=blend(blue,0x325574,min(.91,depth*1.25));
           const rim=cover<.44?0xf8fdff:cover<.54?0x86afce:0xb9e6f4;
           col=blend(col,blend(rim,blue,(cover-.65)*3.05),(cover-.12)*4.3)
         }
       }
       if(incline?.run.kind==='stairs')col=treadColor(tile,w.theme,dx,dz,col,noise);
       tex[i]=pix(col)
     }
   }
   if(tileId)rememberTile(tileId,tex);
   return tex
 }
 // Work in world texels, before projection or lighting. Mix only touching
 // treads, leaving the actual block IDs and cliff silhouettes untouched.
 function mixPair(a,i,b,j,f){
   // Both texels are opaque. Strip alpha before mixing the packed channels.
   const l=a[i]&0xffffff,r=b[j]&0xffffff;
   a[i]=0xff000000|blend(l,r,f);
   b[j]=0xff000000|blend(r,l,f)
 }
 function softenJoins(w,cells,atlas){
   const tops=new Map(),half=T/2;
   for(let i=1;i<cells.length;i++){
     const cell=cells[i];
     if(cell.id===i&&cell.kind!=='dirt'&&cell.kind!=='wet')tops.set(cell.layerKey,cell)
   }
   function writable(c){
     // Keep the raw texture pristine for later changes to neighbouring tiles.
     if(!c.mixed){
       let raw=atlas.get(c.layerKey);
       if(!raw){raw=fieldTexture(w,c);atlas.set(c.layerKey,raw)}
       c.tex=raw.slice();c.mixed=true;
       if(c.tread)cells[c.id+1].tex=c.tex
     }
     return c.tex
   }
   function join(a,b,alongX){
     if(!b||a.kind===b.kind)return;
     // Grass and earth paths already share one continuous coverage function.
     if(fieldKinds.has(a.kind)&&fieldKinds.has(b.kind))return;
     const da=alongX?1:T,step=alongX?T:1;
     for(const sign of [-1,1]){
       const t=sign*.25;
       const ha=w.surface(a.x+(alongX ? .25 : t),a.z+(alongX ? t : .25),a.y);
       const hb=w.surface(b.x+(alongX ? -.25 : t),b.z+(alongX ? t : -.25),b.y);
       if(ha!==hb)continue;
       const left=writable(a),right=writable(b),start=sign<0?0:half;
       for(let j=start;j<start+half;j++){
         const q=j*step,noise=(H(a.x*T+(alongX?T:j),a.z*T+(alongX?j:T),81)-.5)*.10;
         for(let d=0;d<3;d++){
           mixPair(left,q+(T-1-d)*da,right,q+d*da,.44-.115*d+noise)
         }
       }
     }
   }
   for(const cell of tops.values()){
     const {x,z,y}=cell;
     join(cell,tops.get(World.finishKey(x+1,z,y)),true);
     join(cell,tops.get(World.finishKey(x,z+1,y)),false)
   }
 }
 // Continue the surface under the stairs. Wind fills the outer treads
 // with snow, while wear exposes stone towards the centre of park steps.
 function treadColor(tile,theme,u,v,base,{band,rn,fine}){
   const {run,i,j}=tile.incline,{dx,dz,width}=run;
   const s=i+.5+u*dx+v*dz,t=j+floor(width/2)+.5+v*dx-u*dz;
   const edge=min(t,width-t)+band*.09+(fine-.5)*.19;
   const nose=s*2%1;
   const snow=theme==='snow',lab=theme==='lab';
   if(snow){
     const fill=blend(base,0xe6f3fa,(.57-edge)*1.7);
     if(edge<.18)return fill;
     if(nose<.12)return blend(fill,0xf4fcff,rn*.45+.34);
     if(nose>.85)return blend(fill,0x7794b3,.31+fine*.31);
     return fill
   }
   if(!lab){
     const seam=(t+floor(2*s)*.5)%1.5;
     const stone=seam<.045?0x69736d:band<-.8?0x909987:rn<.35?0xa5a69b:0xb1b4a8;
     const park=tile.kind==='grass';
     base=blend(base,stone,park?(edge-.06)*2.4:tile.kind==='avenue'?.64:.26);
     if(park&&edge<.3)return base
   }
   return nose<.12?blend(base,lab?0xafd5dc:0xe3dbc7,.57):
     nose>.88?blend(base,lab?0x223c50:0x58605b,.52):base
 }
 function edgeHeight(t,u,v,base){
   if(!t?.incline)return base;
   const {run,grade}=t.incline,d=u*run.dx+v*run.dz;
   return t.y+grade*(run.kind==='stairs'?(d<0?0:.5):d)
 }
 function textures(w,cut,s,tiles=w.tiles,atlas=null,objects=w.objects,damage,base){
   const cells=[null],walls=[],dry=[],snow=w.theme==='snow',port=w.map?.id==='tideport';
   let deco=[],column;
   const details=[deco],columns=w.home?new Map():null;
   const woodland=w.map?.id==='timberland'||w.map?.id==='nursery',beach=w.map?.id==='whitebay'&&sandBanks(w.map);
   const grove=base?.grove||new Set(),clear=base?.clear||new Set(),noise={};
   // As in expedition houses, wood and the runner are ordinary floor
   // tiles. Keep them local to this bake so moving the house reveals the
   // original island surface, including any painted finishes.
   const cabinTiles=base?.cabinTiles||new Map();
   if(!base)for(const o of objects){
     const tree=o.kind==='pine'||o.kind==='apple',x=round(o.x),z=round(o.z);
     if(o.portrait==='yu')deco.push({x:x+1,z:z+1,y:o.y,kind:'herb2',v:2,scale:.76});
     if(o.kind==='largeCabin'){
       const {d}=World.cabinRoom;
       World.cabinTiles(o,(i,j,u,v)=>{
         const tile=w.byCell[key(i,j)];
         if(tile)cabinTiles.set(tile,abs(u)<=1&&v>=0&&v<d?'rug':'planks')
       });
       continue
     }
     const range=tree?2:w.home?1:o.loot||o.kind==='exit'?1:0;
     for(let i=x-range;i<=x+range;i++)for(let j=z-range;j<=z+range;j++){
       const t=w.home?w.byCell[key(i,j)]:w.tile(i,j);
       if(!t)continue;
       if(tree&&(x!==i||z!==j))grove.add(t);
       else if(!w.home||w.intersects(i,j,'tile',o))clear.add(t)
     }
   }
   // A sideways extension can leave an open gap. Keep the floor below it
   // visible and pickable instead of drawing the whole column as solid.
   if(w.home){
     const layers=[];
     for(const tile of tiles){
       const {x,z}=tile,top=w.visible(x,z,cut),col=w.get(x,z);
       if(top==null)continue;
       layers.push(tile);
       for(let i=1;i<col.length&&col[i]<=top;i++){
         if(col[i]-col[i-1]>1)layers.push({...tile,layer:col[i-1]})
       }
     }
     tiles=layers
   }
   let highest=-Infinity;
   for(const tile of tiles){
     let {x,z,kind}=tile,y=tile.layer??w.visible(x,z,cut);if(y==null)continue;
     if(w.home&&tile.layer==null){
       column={first:cells.length,wall:walls.length,group:details.length};
       columns.set(tile,column);
       details.push(deco=[])
     }
     highest=max(highest,y);
     if(y<0||y<tile.y)kind='rock';
     const natural=kind,finish=w.home&&w.finish?.(x,z,y);
     if(finish)kind=finish;
     const soil=w.home?s.plots[key(x,z)]:null;
     if(soil&&soil.y===y)kind='dirt';
     const id=cells.length;
     const shape=w.home&&w.shape?.(x,z,y),stair=shape&&World.stairDirs[shape];
     const deck=port&&timber(tile);
     const bank=beach&&!y&&(kind==='grass'||kind==='path')&&beach[x+z*w.map.w];
     const sideMaterial=bank&&bank<4?'sand':deck?'jetty':port&&['quaypath','avenue'].includes(kind)?'masonry':
       w.theme==='lab'?'bulkhead':snow&&y>0&&['snow','snowpath'].includes(kind)?'glacier':kind;
     if(tile.layer==null&&cabinTiles.has(tile))kind=cabinTiles.get(tile);
     const riser=snow?'snowStep':w.theme==='lab'?'steelStep':'paving';
     const edge=[];
     let mask=0;
     for(const [mx,mz] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const adjacent=w.visible(x+mx,z+mz,cut);
       const neighbour=w.home?w.byCell[key(x+mx,z+mz)]:w.tile(x+mx,z+mz);
       const n=cabinTiles.get(neighbour)||exposedFinish(w,x+mx,z+mz,y)||neighbour?.kind||'sea';
       edge.push(n);
       if(kind==='rug'||kind==='wall'||kind==='bridge')mask=mask*2+(n===kind?0:1);
       if(w.home){
         const col=w.get(x,z),other=w.get(x+mx,z+mz);
         // A block placed offshore can cover water without filling the
         // column below it. Never expose the bank down to bedrock there.
         const shoreEdge=adjacent==null||neighbour.base===null;
         for(let h=y;col.includes(h);h--){
           const touching=adjacent!=null&&h<=adjacent&&other.includes(h);
           const neighbourShape=touching&&w.shape?.(x+mx,z+mz,h);
           if(touching&&!neighbourShape)continue;
           const bottom=shoreEdge?max(seaLevel,h-1):h-1;
           if(h<=bottom)break;
           // A finish belongs to one block, including when its top is buried.
           const side=h===y?kind:w.finish?.(x,z,h)||(h<0?'rock':natural);
           const wall={x:x+mx*.5,z:z+mz*.5,mx,mz,id,kind:side,level:h};
           if(!neighbourShape&&!(h===y&&shape)){
             walls.push({...wall,top:h*Y,bottom:bottom*Y});
             continue
           }
           // A stair can expose only half of a neighbour's side. Sample
           // both sides of the shared edge at the centre of each half.
           for(const t of [-.25,.25]){
             const a=wall.x+t*abs(mz),b=wall.z+t*abs(mx);
             const high=w.surface(a-mx*.25,b-mz*.25,h);
             const low=neighbourShape?w.surface(a+mx*.25,b+mz*.25,h):bottom;
             if(high>low)walls.push({...wall,top:high*Y,bottom:low*Y,start:t-.25,end:t+.25})
           }
         }
         continue
       }
       // The near lip can become lower than its neighbour in the mine cutaway.
       const adj=adjacent??min(seaLevel,y-.56);
       if(tile.incline||neighbour?.incline){
         if(tile.incline&&tile.incline.run===neighbour?.incline?.run&&
            (tile.incline.run.kind==='ramp'||tile.incline.i===neighbour.incline.i))continue;
         // Only exposed flanks need subdivision. End faces have constant height.
         const along=t=>t?.incline&&(t.incline.run.dx*mz||t.incline.run.dz*mx);
         const slices=along(tile)||along(neighbour)?T/2:1;
         for(let k=0;k<slices;k++){
           const start=k/slices-.5,end=(k+1)/slices-.5,t=(start+end)/2;
           const a=t*abs(mz),b=t*abs(mx);
           const high=edgeHeight(tile,a+mx*.5,b+mz*.5,y);
           const low=edgeHeight(neighbour,a-mx*.5,b-mz*.5,adj);
           if(high>low+1e-6)walls.push({x:x+mx*.5,z:z+mz*.5,mx,mz,top:high*Y,bottom:low*Y,id,
             kind:tile.incline?.run.kind==='stairs'&&!along(tile)?riser:sideMaterial,start,end})
         }
         continue
       }
       if(kind!=='promenade'&&!tile.cuts&&(adj<y||w.map?.mine&&y>0&&adj>0))walls.push({x:x+mx*.5,z:z+mz*.5,mx,mz,top:y*Y,bottom:adj*Y,id,kind:sideMaterial})
     }
     // Trim the corners of the last plank to the curved steel hull. Using
     // whole square tiles here lets them poke out through the sloping bow.
     const trim=kind==='promenade'&&edge.includes('sea');
     let widths;
     if(trim){
       const {sections,x:cx}=w.map.liner;
       widths=Array.from({length:T},(_,i)=>{
         const a=x-cx+(i+.5)/T-.5;
         const n=sections.findIndex(([u])=>u>=a);
         if(n<=0)return 0;
         const [u,r]=sections[n-1],[v,s]=sections[n];
         return r+(s-r)*(a-u)/(v-u)
       })
     }
     // Man-made materials can reuse tiles. Continuous surfaces are
     // sampled only when they actually intersect the viewport.
     const paved=kind==='quaypath'||kind==='avenue';
     const joints=port&&(deck||paved)&&dockJoints(w,tile,edge);
     const transition=(kind==='quaypath'||kind==='mine')&&verge(w,x,z);
     // A short platform follows the shoreline, even at a bend in the trail.
     const platform=snow&&kind==='bridge'&&w.map?.landings?.some(([a,b,c,d])=>x>=a&&x<=c&&z>=b&&z<=d);
     const bridgeRoad=platform?null:tile.road;
     const landing=snow&&(kind==='bridge'||sill(tile))&&snowLanding(w,tile);
     const cracks=paved&&damage?.get(x+z*65536);
     const sink=paved&&H(x,z,713)<.035&&cracks&&!tile.road?.walk;
     const weed=paved&&H(x,z,318);
     const kerb=paved&&edge.map(e=>e===(tile.road?'quaypath':'avenue')?.5:3);
     const layerKey=w.home?World.finishKey(x,z,y):null;
     const incline=tile.incline,steps=incline?.run.kind==='stairs';
     let tex=null;
     if(!fieldKinds.has(kind)){
       const tag=w.home?layerKey:trim||landing||w.theme==='lab'||kind==='quaypath'||kind==='avenue'||kind==='bridge'||kind==='mine'||kind==='compass'||kind==='saloon'?tile:
         atlas&&kind+(kind==='rug'?tile.room?.role:tile.stripe||'')+':'+mask+':'+floor(H(x,z,19)*(mask?3:24));
       const reusable=!w.home||kind!=='dirt'&&kind!=='wet';
       if(reusable)tex=atlas?.get(tag);
       const tileId=w.home&&reusable?layerKey+':'+kind+(kind==='rug'?':'+mask:''):null;
       if(!tex&&tileId)tex=homeTiles.get(tileId);
       if(!tex){
         tex=new Uint32Array(T*T);
         for(let j=0,i=0;j<T;j++)for(let k=0;k<T;k++){
           const dz=(j+.5)/T-.5;
           const f=landing?weight(landing.road,...weights[j],...weights[k]):transition&&weight(transition,...weights[j],...weights[k]);
           const dx=(k+.5)/T-.5;
           const color=trim&&abs(z+dz-w.map.liner.z)>widths[k]-.075?0:sample(dx,dz,f);
           // pix swaps red and blue for the canvas buffer. Swap them back
           // before applying local wear to an existing paving or steel tile.
           tex[i++]=steps?pix(treadColor(tile,w.theme,dx,dz,pix(color&0xffffff)&0xffffff,noise)):color
         }
         if(tileId)rememberTile(tileId,tex)
       }
       if(reusable)atlas?.set(tag,tex)
     }
     const cell={x,z,y,plane:shape==='slab'?y-.5:y,kind,tex,id};
     if(bank&&bank<=6){
       cell.bank=[];
       for(let j=z-1;j<=z+1;j++)for(let i=x-1;i<=x+1;i++)cell.bank.push(beach[i+j*w.map.w]||0)
     }
     if(incline){
       const {run,grade}=incline,{dx,dz}=run;
       if(steps){
         cells.push({...cell,tread:{dx:-dx,dz:-dz}},{...cell,plane:y+grade*.5,tread:{dx,dz}});
         walls.push({x,z,mx:-dx,mz:-dz,top:(y+grade*.5)*Y,bottom:y*Y,id,kind:riser,riser:true})
       }else cells.push({...cell,ramp:{gx:dx*grade,gz:dz*grade}});
       continue
     }
     if(w.home){
       cell.layerKey=layerKey;
       if(!tex){cell.edge=edge;cell.paintedPath=finish==='path'}
     }
     cells.push(cell);
     if(stair){
       // Both treads use one texture in block coordinates. Keep their
       // integer layer for tools, and their own plane for depth and light.
       const dx=-stair.dx||0,dz=-stair.dz||0;
       cell.tread=stair;
       cells.push({...cell,plane:y-.5,tread:{dx,dz}});
       walls.push({x,z,mx:dx,mz:dz,top:y*Y,bottom:(y-.5)*Y,id,kind,level:y,riser:true})
     }
     if(column){column.end=cells.length;column.wallEnd=walls.length}
     if(soil&&soil.y===y)dry.push({cell,soil,id:key(x,z)});
     function sample(dx,dz,coverage){
       const {r,rn,fine,band}=surfaceNoise(noise,x+dx,z+dz,y);
       const edgeDir=abs(dx)>abs(dz)?(dx>0?0:1):(dz>0?2:3);
       const t=.5-max(abs(dx),abs(dz)),n=edge[edgeDir];
       const k=kind;
       if(tile.cuts)for(const c of tile.cuts)if(c.d+c.nx*dx+c.nz*dz<0)return 0;
       if(landing){
         const col=driftEdge(landing,tile,dx,dz,noise,coverage,bridgeRoad);
         if(col!=null)return pix(col)
       }
       if(joints&&!tile.vehicle){
         const col=dockJoint(joints,x,z,dx,dz,noise);
         if(col!=null)return pix(col)
       }
       switch(k){
         case 'gangway':{
           const a=dx*tile.stripe;
           return pix(a>.35?0x283f56:a>.22?0xffbf4d:(dz+.5)*4%1<.14?0x395163:rn<.22?0x8babb1:0xa5c3c1)
         }
         case 'promenade':{
           const row=floor((dz+.5)*4);
           return pix((dz+.5)*4%1<.09?0x9c684d:row%2?rn<.32?0xd49763:0xe1aa74:r<.08?0xc88854:0xe7b883)
         }
         case 'saloon':{
           const a=abs(x+dx-tile.house.x),b=abs(z+dz-tile.house.z);
           const edge=max(2.5-a,1.5-b),d=Math.hypot(a,b);
           if(d<2.3)return pix(d>2.19||d<1.98&&d>1.86?0xf6c575:d<1.8&&
             (min(a,b)+max(a,b)*.175<.31||abs(a-b)+(a+b)*.2<.41)?0xffe5a0:0x983642);
           return pix(edge<.08?0x643241:edge<.16||edge>.29&&edge<.36?0xf6be72:
             edge<.31?0x923744:abs(abs(dx)+abs(dz)-.5)<.04?0xc5634d:0xa13e41)
         }
         case 'mine':{
           // Measure in world coordinates, including at the two turnouts.
           let tie=0,rail=0;
           for(const s of tile.rails||[]){
             const u=x+dx-s.x,v=z+dz-s.z,l=u*s.dx+v*s.dz;
             if(l<-.16||l>s.len+.16)continue;
             const a=abs(u*s.dz-v*s.dx),bar=abs(a-.346);
             if(bar<.082)rail=bar<.032?0xe2d1aa:bar<.052?0x997263:0x302e37;
             if(a<.56&&abs((l+s.offset)*2.2-round((l+s.offset)*2.2))<.22)
               tie=a>.45?0x392a29:rn<.25?0x66352c:0x975339
           }
           if(rail||tie)return pix(rail||tie);
           if(transition&&coverage<.99)return pix(wornEdge(true,coverage,x+dx,z+dz,noise,ice[round(4+band)]));
           if(n==='seam'&&t<.16+fine*.1)return pix(t<.07?0x29283b:0x434050);
           const q=H(floor((x+dx)*8),floor((z+dz)*9));
           return pix(q<.048?0x98909a:r<.064?0x474456:band+q*.47<.03?0x575363:rn<.18?0x86777a:0x716976)
         }
         case 'seam':return pix(band+fine<.09?0x68829a:rn<.36?0x99adc1:0xc8dfec);
         case 'compass':{
           const a=x+dx-tile.house.x,b=z+dz-tile.house.z,r=Math.hypot(a,b);
           if(r<2.94){
             const u=max(abs(a),abs(b)),v=min(abs(a),abs(b));
             if(r>2.54)return pix(r>2.85||r<2.66?0x284464:0xe2ac59);
             if(u+v*4<2.54)return pix(a*b>0?0xffda86:0xfff1cb);
             if(u*3-v*2<1.47)return pix(0xe08b57);
             return pix(0x276279)
           }
           return pix(min(t,abs(dx),abs(dz))<.022?0x677778:0x9bacab)
         }
         case 'wet':case 'dirt':{
           const furrow=abs((dz+.5)*4%1-.5);
           return pix(soilColors[k][t<.058?0:furrow<.14?1:r<.12?2:3])
         }
         case 'rock':return pix(r<.07?0x676782:band<-.7?0x8a8794:rn<.18?0xb0a6a2:0x99939c);
         case 'bridge':{
           const q=bridgeRoad;
           const u=q?q.along+dx*q.dx+dz*q.dz:platform?z+dz:tile.pontoon||z<60?x+dx:z+dz;
           const v=q?abs(q.across+dz*q.dx-dx*q.dz):0;
           const plank=u*2.5,board=floor(plank),joint=plank-board;
           if(snow){
             const rim=q&&v>q.r-.12+.12*band;
             const drift=band*.16+fine*.34+rn*.31+(rim?.59:0)+.26*cos(u*1.24+v*.7);
             if(drift>.86)return pix(drift>1.02?0xf4fbff:0xc0d6e8);
             return pix(joint<.096?0x513a39:joint<.2?0xe9c399:board%3===0?0xad795a:rn<.34?0x926a54:0xc59670)
           }
           if(girder(tile)){
             if(v>1.84)return pix(v>2.3?0x294253:v<1.97?0xffd181:joint<.11?0x64504a:0xcd946a);
             if(abs(v-.88)<.07)return pix(r<.14?0x374459:0x99b5b4);
             return pix(joint<.09?0x39475b:joint<.18?0xa1aba3:board%2?0x7b8989:0x727d82)
           }
           if(q&&z>=132&&z<=136&&v>1.44)return pix(v>2.28?0x693f39:v<1.58?0xffdb81:joint<.11?0x77514b:0xd9ad82);
           if(t<.13&&n==='sea')return pix(tile.pontoon?0xea642c:0x714438);
           if(deck)return pix(boardsAlongZ(tile)?dockBoard(z+dz,x+dx,noise):dockBoard(x+dx,z+dz,noise));
           return pix(joint<.092?0x694534:joint<.176?0xffda91:
             tile.pontoon?0xd3ab77:board%3===0?0xd79960:r<.07?0xb7774f:rn<.25?0xc78c5e:0xe7b579)
         }
         case 'avenue':case 'quaypath':{
           if(tile.vehicle){
             const car=tile.vehicle,a=abs(x+dx-car.x),b=abs(z+dz-car.z);
             const rim=min(car.w/2-a,car.d/2-b);
             if(rim>.045+rn*.1)return pix(rim>.34?0x262e38:0x424749)
           }
           const q=tile.road;
           const a=x+dx,b=z+dz;
           const lip=min(kerb[0]-dx,kerb[1]+dx,kerb[2]-dz,kerb[3]+dz);
           if(transition&&coverage<.986&&lip>.34){
             const c=wornEdge(false,coverage,a,b,noise,grass[round(4+band)]);
             if(c!=null)return pix(c)
           }
           // Low spots collect soil along both sides of the kerb. Break
           // the stripe and drain paint wherever the asphalt has lifted.
           const wet=sin(a*1.27+b*.53)+cos(b*1.64-a*.71)+.48*band+.68*(fine-.5);
           const moss=wet+(rn-.5)*.59-lip*2;
           if(moss>.34&&!q?.walk)return pix(moss<.57?rn<.21?0xa29873:0x736e54:
             moss<.96?rn<.37?0x5b713d:0x718344:r<.14?0xadbf53:fine<.45?0x617f3e:0x899e48);
           if(sink){
             const hole=dx*dx*(.75+weed)+dz*dz*(1.44-weed*.55)+band*.029+.048*(rn-.5);
             if(hole<.162){
               if(hole>.114)return pix(fine<.31?0x424040:rn<.52?0x777667:0x8b8a7b);
               if(weed<.38)return pix(hole>.073?0x373e43:rn<.16?0x877e63:0x655b4e);
               return pix(r<.085?0x9eae53:rn<.16?0x514d3b:fine<.45?0x566137:0x747e3c)
             }
           }
           if(cracks)for(const s of cracks){
             const u=a-s.x,v=b-s.z,t=max(0,min(1,(u*s.dx+v*s.dz)/s.len));
             const dist=(u-t*s.dx)**2+(v-t*s.dz)**2;
             const width=s.width*(.85+.4*fine);
             if(dist<width*width)return pix(wet>.67?rn<.28?0x8da448:0x485c32:q?0x2e353e:0x645c4f);
             if(dist<width*width*2.9&&rn<.67)return pix(q?0x777b79:0xb2a07e)
           }
           if(!q)return paving(lip);
           const u=q.along+dx*q.dx+dz*q.dz,v=abs(q.across+dz*q.dx-dx*q.dz);
           const margin=q.r+.5-v,industrial=x>=184;
           const faded=r<.092||rn+.105*band<.181||wet< -2;
           if(lip<.14)return pix(lip<.056?0x344052:0x424d56);
           if(lip<.24&&lip>.16&&!faded)return pix(industrial?0xe2a952:0xdaceb1);
           if(!q.junction&&!steps){
             if(q.walk&&!incline&&margin>.36&&abs(u-round(u))<.47&&abs(v*1.67-round(v*1.67))<.31&&!faded)return pix(r<.19?0xc3c8b9:0xf4ebd0);
             if((!q.walk||incline)&&q.r===2&&v<.074&&u%3.5<1.94&&!faded)return pix(0xffc665);
             if(lip<.5&&u%7>6.2)return pix(lip<.18||lip>.43||u*8%1<.39?0x344151:0x788489)
           }
           const shade=band*.12+.32*fine+.36*rn+.082*wet;
           if(wet>2.14)return pix(rn<.24?0x777967:wet>2.47?0x686b53:0x5e695e);
           return pix(r<.022?0x758189:shade<.12?0x545f6a:shade<.39?0x586571:shade<.75?0x5b6974:0x626e79)
         }
         case 'clinicEdge':case 'clinicTile':case 'hallTile':{
           const tile=min(t,abs(dx),abs(dz));
           if(tile<.022)return pix(k==='hallTile'?0x677778:0x669894);
           if(k==='clinicEdge')return pix(abs(dx)<.23?0x47a19a:0xb9d8ca);
           const dark=(dx<0)!==(dz<0);
           return pix(k==='hallTile'?dark?0x8a9b95:0x9bacab:dark?0xb7d8d2:0xcce6d8)
         }
         case 'curb':return pix(t<.08?0x505e61:floor((dx+dz+1)*3)%2?0x37495a:0xe6ae50);
         case 'carpet':return pix(abs(dz)>.41?0xe3b879:abs(abs(dx)+abs(dz)-.45)<.05?0xb65e4d:0x963f45);
         case 'steel':case 'guide':{
           if(w.theme==='lab'){
             // Large staggered steel plates, lit route edges and drainage
             // channels follow the room perimeter across navigation cells.
             const b=z+dz+.5,a=x+dx+.5+(floor(b/2)%2)*1.5;
             const sx=abs(a%3-1.5),sz=abs(b%2-1),seam=min(1.5-sx,1-sz);
             if(n==='wall'&&t<.18)return pix(t<.04?0x142439:t<.12?(floor((dx+dz+1)*14)%2?0x223747:0x40546a):0x94adc0);
             if(k==='guide'&&n!=='guide'&&t<.21)return pix(t<.05?0x192e44:t<.125?0x70eee6:0x33787e);
             if(seam<.028)return pix(0x35485c);
             if(seam<.065)return pix(0x8aa9bb);
             if(sx>1.33&&sz>.83)return pix(0x46576e);
             const streak=H(floor(a*2),floor(b*24));
             return pix(k==='guide'?(streak<.13?0x406574:0x486f80):streak<.13?0x627c90:rn<.13?0x70889d:0x6c859a)
           }
           const seam=min(abs(dx),abs(dz));
           const bolt=abs(abs(dx)-.38)<.04&&abs(abs(dz)-.38)<.04;
           return pix(t<.035?0x263849:bolt?0xccdae1:k==='guide'&&seam<.055?0x60f7e6:
             t<.075?0x899dae:k==='guide'?0x397981:rn<.16?0x5b7389:0x627c92)
         }
         case 'paving':{
           // Offset alternate courses by half a stone. Local coordinates keep
           // the joints aligned on both sides of the island origin.
           const row=floor((dz+.5)*2),a=dx+.5+row*.5;
           const u=a-floor(a),v=dz+.5-row*.5,edge=min(u,1-u,v,.5-v);
           const stone=H(x+floor(a),z*2+row,302);
           if(edge<.036||min(u,1-u)+min(v,.5-v)<.117)return pix(0x606776);
           if(u<.077||v<.077)return pix(0xe4e0ce);
           if(edge<.077)return pix(0x888d96);
           return pix(r<.035?0x979aa0:rn<.11?0xd3d4c8:stone<.34?0xb8bbbc:stone<.65?0xc9c8bd:0xb2babb)
         }
         case 'planks':{
           const grain=floor((dz+.5)*T),row=floor(grain/8);
           const joint=(floor((dx+.5)*T)+row*11)%24;
           return pix(grain%8===0||!joint?0x8e593d:grain%8===1?0xe4b474:
             (joint===2||joint===22)&&grain%8===4?0x774432:r<.08?0xb67449:row%2?0xc98c58:0xd39a60)
         }
         case 'rug':{
           const border=n!=='rug'&&t<.21,diamond=abs(dx)+abs(dz);
           if(tile.room?.role==='rescue')return pix(border?0xf5c99a:min(abs(dx),abs(dz))<.076&&diamond<.32?0xffefce:0xb74c43);
           if(tile.room?.role==='relay')return pix(border?0x628da9:diamond<.14?0x7ccee9:0x304779);
           return pix(border?(t<.06?0x423b48:t<.12?0xe2af61:0x24505a):
             abs(diamond-.28)<.045?0x67b7ad:diamond<.12?0xecc67a:r<.2?0x326970:0x2a626c)
         }
         case 'foundation':return pix(rn>.4?0x758396:0x65748c);
         case 'wall':{
           const rim=n==='wall'?1:t;
           if(w.map?.id==='millvale'){
             const joint=floor((x+dx+z+dz)*18)%19;
             return pix(rim<.05?0x382832:rim<.17?(joint?0x9d603b:0x583439):rim<.25?0x532f28:
               rn<.1?0x2e2527:rn<.45?0x241e22:0x211c22)
           }
           if(w.theme==='lab'){
             const caution=floor((x+dx+z+dz)*5)%2===0;
             return pix(rim<.05?0x13273c:rim<.14?(caution?0xf7b351:0x27344a):
               rim<.2?0x8296a6:rim<.24?0x253344:0x415369)
           }
           return pix(rim<.04?0x526377:rim<.095?0xe6f7ff:snow?0xc3d5e3:0x93a29a)
         }
         case 'sand':return pix(r<.03?0xd2995b:band+fine<-.7?0xf4d187:rn<.16?0xf7dc95:0xffe5a1);
       }
       function paving(rim){
         const a=x+dx+.5,b=z+dz+.5;
         if(rim<.42)return pix(rim<.058?0x46525d:rim<.13?0xffedc6:rim>.35||t<.04?0x817f79:0xd8c6a4);
         if(n==='sea'&&t<.28)return pix(t<.09?0x414654:0xb8b29c);
         if(x>=184){
           if((z===112||z===129)&&x>=185&&x<=225&&abs(dz)<.27)
             return pix(floor((a+b)*2)%2?0x434553:0xe5aa45);
           return pix(min(a%2,b%2)<.05?0x646e78:rn<.21?0x8e9697:band<0?0x9ca4a1:0xa4aaa5)
         }
         const warm=z>=113&&z<=167||z<55;
         const row=floor(b*2),col=a+(row%2)*.5,seam=min(col%1,b%.5);
         const stone=H(floor(col),row);
         if(seam<.066&&band+.66*rn+stone>.77)return pix(rn<.24?0x849245:0x637340);
         if(seam<.032)return pix(warm?0x957a67:0x748580);
         if(seam<.065)return pix(warm?0xebc49e:0xd6d5ba);
         if(band<-.83&&rn<.44)return pix(0x8d966e);
         return pix(warm?(stone<.18?0xc79376:stone<.62?0xd5ab88:0xdcb797):
           stone<.23?0xa6b0a5:stone<.66?0xb7bfb0:0xb1b6a8)
       }
     }
     if(paved&&!tile.vehicle&&!tile.road?.walk&&!tile.road?.junction&&!clear.has(tile)){
       // Short tufts root in the seam on the stone side of the sill.
       if(joints&&!tile.road&&H(x,z,693)>.77){
         const {mx,mz}=joints[0],slip=(H(x,z,609)-.5)*.72;
         deco.push({x:x+.38*mx+slip*mz,z:z+.38*mz+slip*mx,y,
           kind:weed<.3?'shingle':'weeds',v:floor(weed*6),scale:.67})
       }
       // Seed clumps along lifted paving and at the centre of actual
       // fractures. Nothing here participates in collision or targeting.
       const side=kerb.indexOf(.5),wild=transition&&transition[4]<.9;
       const onCrack=cracks&&H(x,z,713)<(tile.road?.092:.022);
       if(onCrack||wild&&weed<.8||side>=0&&weed<.35||!tile.road&&weed<.045){
         const u=onCrack?0:side===0?.364:side===1?-.364:0;
         const v=onCrack?0:side===2?.364:side===3?-.364:0;
         const count=wild?4:onCrack||side>=0?3:1;
         for(let i=0;i<count;i++){
           const a=H(x,z,243+i),b=H(x,z,251+i);
           deco.push({x:x+u+(a-.5)*.67,z:z+v+(b-.5)*.68,y,
             kind:!i&&(wild||side>=0||sink)?'weeds':'grass',v:floor(H(x,z,389+i)*8)})
         }
       }
     }
     if(!shape&&(kind==='grass'||kind==='snow'||kind==='sand'&&!finish)){
       const n=H(x,z,455);
       if(kind==='grass'&&w.map?.fields?.some(([a,b,u,v])=>x>=a&&x<=u&&z>=b&&z<=v)){
         cell.crop=true;
         if(!clear.has(tile))for(const i of [-1,1])deco.push({x:x+.1*(n-.5),z:z+.24*i,y,
           kind:'wheat',v:floor(H(x,z,46+i)*8),scale:.84+.22*n});
         continue
       }
       if(bank&&bank<4){
         if(!clear.has(tile)&&n<.18)deco.push({x,z,y,kind:n<.13?'shells':'shingle',v:floor(H(x,z,346)*8)});
         continue
       }
       // Fixed world seeds make the same fallen bough reappear after a
       // chunk reload. These sprites never enter collision or network lists.
       if(!tile.porch&&!clear.has(tile)&&(!tile.footpath||abs(tile.footpath.across)>1.7)){
         const roll=H(x,z,322),coast=kind==='sand'||edge.includes('sea'),wood=grove.has(tile);
         let detail;
         if(coast&&roll<.34)detail=kind==='sand'?'shells':'shingle';
         else if(woodland&&roll>(wood?.29:.81))detail='leaves';
         else if(roll<(wood?.115:.029))detail=snow?'frostTwig':'twig';
         else if(wood&&roll<.166)detail=snow?'cones':'caps';
         else if(snow&&roll>.935)detail='sedge';
         else if(roll>.977)detail='shingle';
         if(detail){
           deco.push({x:x+H(x,z,41)*.36-.18,z:z+H(x,z,42)*.36-.18,y,kind:detail,v:floor(n*8)});
           continue
         }
       }
       for(let j=0;j<(kind==='grass'?3:1);j++){
         const k=H(x,z,j+5);
         if((kind==='grass'&&k<.52)||(kind!=='grass'&&k<.89))continue;
         deco.push({x:x+H(x,z,j+27)*.8-.4,z:z+H(x,z,j+97)*.8-.4,y,
           kind:kind==='snow'?'tuft':kind==='sand'?'reed':k>.9?'flowers':'grass',v:floor(n*8)});
       }
     }

   }
   // Wall pixels use the same depth test and ID buffer as horizontal tops.
   // Other tools still see the owning tile; placement also gets the hit face.
   if(w.home){
     softenJoins(w,cells,atlas);
     softenSides(w,walls)
   }
   const topCount=cells.length;
   if(w.home)for(const wall of walls){
     const cell=cells[wall.id];
     wall.id=cells.length;
     const face={dx:wall.mx,dz:wall.mz,y:wall.level};
     if(wall.riser)face.riser=true;
     cells.push({...cell,kind:wall.kind,face})
   }
   return {cells,topCount,highest,details,walls,dry,columns,grove,clear,cabinTiles}
 }
 // A finish changes colours and grass tufts, never geometry. Keep the
 // original IDs for picking, including split stairs and buried side faces.
 function paintColumns(w,cut,s,region,atlas,previous){
   const targets=new Set(),sample=new Set();
   for(const id of new Set([...Object.keys(previous||{}),...Object.keys(s.finishes||{})])){
     if(previous?.[id]===s.finishes?.[id])continue;
     const [x,z,y]=id.split(',').map(Number);
     // Only a change to path coverage alters raw textures next door.
     // Include the joins around those textures and read one more ring
     // to reproduce their outer edges and corners.
     const native=w.byCell[key(x,z)];
     const road=kind=>kind?kind==='path':native?.y===y&&native.kind==='path';
     const radius=road(previous?.[id])!==road(s.finishes?.[id])?2:1;
     const reach=radius+1;
     for(let i=x-reach;i<=x+reach;i++)for(let j=z-reach;j<=z+reach;j++){
       const tile=w.byCell[key(i,j)];
       if(!region.columns.has(tile))continue;
       const d=max(abs(x-i),abs(z-j));
       sample.add(tile);
       if(d<=radius)targets.add(tile);
       if(d<radius)atlas.delete(World.finishKey(i,j,y))
     }
   }
   // Preserve the original order: two joins can touch the same corner texel.
   const tiles=[...sample].sort((a,b)=>region.columns.get(a).first-region.columns.get(b).first);
   const patch=textures(w,cut,s,tiles,atlas,null,null,region);
   const dirty=[];
   for(const tile of targets){
     const from=patch.columns.get(tile),to=region.columns.get(tile);
     region.details[to.group]=patch.details[from.group];
     for(let n=from.first;n<from.end;n++){
       const id=to.first+n-from.first,cell=patch.cells[n];
       // Watering owns the plot and its existing texture.
       if(cell.kind==='dirt')continue;
       cell.id+=to.first-from.first;
       region.cells[id]=cell;
       dirty.push(id)
     }
     for(let n=from.wall;n<from.wallEnd;n++){
       const index=to.wall+n-from.wall,id=region.topCount+index;
       const face=patch.walls[n],cell=patch.cells[face.id];
       cell.id+=to.first-from.first;
       face.id=id;
       region.walls[index]=face;
       region.cells[id]=cell;
       dirty.push(id)
     }
   }
   return dirty
 }
 // A placed block changes the number of visible tops and wall faces. Keep
 // the unaffected columns, then number their faces again in world order
 // (including the two treads of a stair and any floor below an overhang).
 function islandLayout(w,s){
   const edits={},plots={};
   for(const id in s.edits)edits[id]=s.edits[id].join(',');
   for(const id in s.plots)plots[id]=s.plots[id].y*2+!!s.plots[id].water;
   return {edits,shapes:{...s.shapes},finishes:{...s.finishes},plots,
     props:JSON.stringify(w.objects.map(o=>[o.kind,o.x,o.z,o.y,w.turnOf(o),o.portrait]))}
 }
 function editColumns(w,cut,s,atlas,old,region,before,after){
   if(before.props!==after.props)return;
   const changed=new Set();
   for(const name of ['edits','shapes','finishes','plots']){
     const a=before[name],b=after[name];
     for(const id in a)if(a[id]!==b[id])changed.add(id);
     for(const id in b)if(!Object.hasOwn(a,id))changed.add(id)
   }
   if(!changed.size||changed.size>32)return;
   const targets=new Set(),sample=new Set();
   for(const id of changed){
     const [x,z]=id.split(',').map(Number);
     if(!Number.isInteger(x)||!Number.isInteger(z)||World.outside(x,z,w.level,1))return;
     // A path/shore sample comes from the first ring. A softened join
     // reaches the second. Read a final ring to finish the outer edges.
     for(let i=x-3;i<=x+3;i++)for(let j=z-3;j<=z+3;j++){
       const address=key(i,j),tile=w.byCell[address];
       if(tile)sample.add(tile);
       if(abs(i-x)>2||abs(j-z)>2)continue;
       targets.add(address);
       const col=region.columns.get(old.byCell[address]);
       if(col)for(let n=col.first;n<col.end;n++)atlas.delete(region.cells[n].layerKey)
     }
   }
   const tiles=w.tiles.filter(t=>sample.has(t));
   const patch=textures(w,cut,s,tiles,atlas);
   const cells=[null],walls=[],faces=[],columns=new Map(),details=[patch.details[0]];
   let highest=-Infinity;
   for(const tile of w.tiles){
     const id=key(tile.x,tile.z),replace=targets.has(id),from=replace?patch:region;
     const col=from.columns.get(replace?tile:old.byCell[id]);
     if(!col)continue;
     const first=cells.length,wall=walls.length,group=details.length,offset=first-col.first;
     for(let n=col.first;n<col.end;n++){
       const cell=from.cells[n];
       cell.id+=offset;cells.push(cell);highest=max(highest,cell.y)
     }
     for(let n=col.wall;n<col.wallEnd;n++){
       const face=from.walls[n],cell=from.cells[face.id];
       cell.id+=offset;walls.push(face);faces.push(cell)
     }
     details.push(from.details[col.group]);
     columns.set(tile,{first,end:cells.length,wall,wallEnd:walls.length,group})
   }
   const topCount=cells.length;
   for(let i=0;i<walls.length;i++){walls[i].id=cells.length;cells.push(faces[i])}
   const dry=region.dry.filter(d=>!targets.has(d.id)).concat(patch.dry.filter(d=>targets.has(d.id)));
   // A peer can receive a new plot table with unchanged furrows.
   for(const d of dry)d.soil=s.plots[d.id];
   return {...patch,cells,topCount,highest,walls,details,columns,dry}
 }
 // Material strips run down the sides of blocks. They are shared by all
 // columns and lit per side, independent of the direction of rotation.
 function sideTexture(w,{kind,mx,mz}){
   const side=w.home&&kind==='path'?'earthPath':w.home&&kind==='planks'?'timber':
     kind==='wall'&&w.theme==='lab'?'bulkhead':kind;
   return strip(side,mx>0?.77:mx<0?.95:mz>0?1:.84)
 }
 // Only join exposed coplanar faces. Keep stair risers, corners and the
 // outer silhouette sharp, and never edit a shared material strip.
 function softenSides(w,walls){
   const faces=new Map();
   const id=(x,z,h,normal)=>x+','+z+','+h+','+normal;
   for(const a of walls)if(!a.riser&&a.start==null&&a.kind!=='dirt'){
     faces.set(id(a.x,a.z,a.level,a.mx+2*a.mz),a)
   }
   const rows=ceil(Y);
   const copy=a=>a.tex??=sideTexture(w,a).slice(0,rows*T);
   for(const a of faces.values()){
     const {x,z,level,mx,mz}=a,normal=mx+2*mz;
     const b=faces.get(id(x+abs(mz),z+abs(mx),level,normal));
     if(b&&b.kind!==a.kind&&a.top===b.top&&a.bottom===b.bottom){
       const left=copy(a),right=copy(b);
       for(let q=0;q<rows*T;q+=T)for(let d=0;d<2;d++)mixPair(left,q+T-1-d,right,q+d,.39-d*.16)
     }
     const above=faces.get(id(x,z,level+1,normal));
     if(above&&above.kind!==a.kind&&above.bottom===a.top){
       const low=copy(a),high=copy(above);
       for(let i=0;i<T;i++)for(let d=0;d<2;d++)mixPair(low,i+d*T,high,i+(rows-1-d)*T,.39-d*.16)
     }
   }
 }
 const strips=new Map();
 function strip(kind,shade){
   const id=kind+':'+shade;
   if(strips.has(id))return strips.get(id);
   const out=new Uint32Array(T*300);
   for(let dep=0,i=0;dep<300;dep++)for(let u=0;u<T;u++){
     const r=H(u>>1,dep>>1),k=floor(dep+r*2)%19;
     const seam=dep+sin(u*.38+dep*.08)*2+r*2;
     const col=kind==='glacier'?(seam<5?0xe8faff:seam<10?0xb2dcf6:seam<16?0x749ac4:
       (seam+u*.17)%23<3?0x425370:r<.27?0x526d91:0x6585a0):
       kind==='steelStep'?(dep===0?0x86a4b1:dep<3?0x364e60:r<.25?0x435e71:0x4a687e):
       kind==='snowStep'?(seam<2.4?0xd7ecf8:seam<4.5?0xb0cde5:r<.38?0x91b1ce:0x9ebfd9):
       kind==='seam'?(seam<3?0xb0c9df:seam<6?0x61738b:(seam+u*.34)%13<2?0x2c2f49:r<.25?0x5e6074:0x434860):
       kind==='crag'?(seam<4?0x81995c:seam%16<3?0x484d64:0x7a7d89):
       kind==='bulkhead'?(dep<2?0xabc5d0:dep<5?0x213548:dep===5?0x86ced6:
         dep<8||dep>21?0x263448:dep===8?0x8da6b9:dep>19?0x475671:
         u<2?0x2b3e52:u===2?0x93aaba:u<6?0x596d83:dep>14&&dep<18&&u>9&&u<20?0x384859:0x6b8198):
       kind==='wall'?((k<2||(u+floor(dep/9)*6)%12===0||k===10)?0x354158:0x6e8194):
       kind==='paving'?(dep%10===0||(u+12*floor(dep/10))%24===0?0x495567:
         dep%10===1?0xc4c8be:r<.4?0x878995:0x9499a2):
       kind==='timber'?(dep%6===0?0x623939:dep%6===1?0xe5a863:
         (u===2||u===21)&&dep%6===3?0x553435:r<.24?0x9f5c3d:0xb87546):
       kind==='earthPath'?(k<3?0xd59c52:k<5?0x91613a:k>15?0x805033:0xaf7040):
       kind==='planks'||kind==='foundation'?(k<3?0xd49d5f:0x64403b):
       kind==='masonry'?(dep<1?0xd4ceab:dep<3?0x8c927d:dep===3?0x505956:
         dep+r*2>9?r<.38?0x476350:0x52695e:(u+floor(dep/7)*11)%24<2||dep===7?0x535b58:r<.44?0x8a8a74:0x999882):
       kind==='jetty'?(dep<2?0xb6784b:dep<3?0x553834:u<4?dep<6?0x875037:0x573933:
         dep>8?0x493331:dep===6?0x633d30:dep<6?0x945132:0x7b4937):
       kind==='gangway'?0x30465c:kind==='bridge'?0x905637:kind==='sand'?(k<3?0xf5d493:0xcc9157):
       kind==='snow'||kind==='snowpath'||kind==='iceLake'?(seam<6?0xe0f3fa:seam<9?0xc1e2f0:0x98bed7):
       kind==='rock'||dep>19?(r<.2?0x505371:0x69657f):
       k<3?0x588439:k<5?0x755034:k>15?0x885532:0xb77c42;
     out[i++]=pix(Iso.shade(col,shade*(r>.8?1.08:r<.17?.89:1),(1-shade)*18))
   }
   strips.set(id,out);
   return out
 }
 // Hammered tiles, an eight-rayed sun and inlaid borders lead from all
 // three gates to the throne. Pattern coordinates stay on the floor.
 function royalTile(hall,x,z,tex){
   const u=x-hall.x,v=z-hall.z,leaf=new Uint32Array(T*T);
   for(let j=0,i=0;j<T;j++)for(let k=0;k<T;k++,i++){
     const a=abs(u+(k+.5)/T-.5),b=abs(v+(j+.5)/T-.5);
     const r=Math.sqrt(a*a+b*b),q=max(a,b),p=min(a,b);
     const ray=min(q+3*p,(a+b+3*abs(a-b))*.707);
     const grain=H(x*T+k,z*T+j,318),tile=(u+v)&1;
     const seam=!j||!k;
     let c=seam?0x8d512c:tile?0xbd7931:0xcc8b3c;
     if(r<6.35){
       // Eight turquoise lozenges, split rays and a ruby set in antique
       // gold. Keep this recessed seal dimmer than the attacks above it.
       const axis=min(p,abs(a-b)*.707),gem=abs(r-5.55)+axis*.67;
       if(r>4.75)c=r>6.24||r<4.88?0x582733:r>6.08||r<5.01?0xe4b14d:
         gem<.26?0x397d7e:gem<.40?0xf7c561:axis<1.31&&abs(gem-.65)<.074?0xb47939:0x62323d;
       else if(r<1.14)c=r>1.03?0x572934:r>.84?0xd49340:r>.68?0x592235:
         a+b<.58?0xb54d39:0x7a2b3c;
       else c=ray<4.31?(p*2.414>q?0xd99b41:0xb57232):ray<4.54?0xf4c55c:
         ray<4.72?0x652e32:r<4.41?0x873f2c:0xaa6331
     }else if(a<2.53||b<1.66){
       const edge=a<2.53?2.53-a:1.66-b;
       const braid=abs(edge-.4)+abs(q-round(q))*.55;
       c=edge<.1?0x582035:edge<.21||edge>.59&&edge<.66?0xe5af4e:
         braid<.11?0xffd272:braid<.19||edge<.59?0x652039:
         abs(a-round(a))+abs(b-round(b))<.092?0xc76746:0x942b40
     }else if(abs(q+p-round(q+p))<.035)c=0xda9e42;
     leaf[i]=tex[i]?pix(grain<.035?Iso.shade(c,.91):grain>.958?Iso.shade(c,1.08):c):0
   }
   return leaf
 }
 function goldTile(w,x,z,tex){
   const hall=w.houseAt(x,z);
   if(hall?.style==='palace')return royalTile(hall,x,z,tex);
   const amount=Iso.goldCover(x,z),leaf=new Uint32Array(T*T);
   for(let j=0,i=0;j<T;j++)for(let k=0;k<T;k++,i++)leaf[i]=Iso.goldLeaf(tex[i],T*x+k,T*z+j,amount);
   return leaf
 }
 // One mutable screen buffer per world. A small border lets the camera
 // track the player without redrawing the terrain until it reaches an edge.
 function bake(w,s,cut,held,dynamic=true,fieldJobs){
   // The carried prop is absent from the display, never from the saved island.
   if(held&&w.home){
     const old=w;
     if(held.kind==='block'){
       const col=w.get(held.x,held.z)||[];
       w={...old,visible:(x,z,h)=>old.visible(x,z,x===held.x&&z===held.z?min(h,held.y-1):h)};
       if(col.length===1)w.tiles=old.tiles.filter(t=>t.x!==held.x||t.z!==held.z)
     }else w={...old,objects:old.objects.filter(o=>o.kind!==held.kind||o.x!==held.x||o.z!==held.z)}
   }
   const snow=w.theme==='snow';
   let sea=w.home?homeShore(w,s):shore(w,snow);
   const {SEA}=sea,atlas=new Map(),gold=w.map?.id==='goldrealm';
   const patches=w.home?atlas:new Map(),damage=snow||w.map?.id==='tideport'?fractures(w):null;
   let finishes=w.home&&s.finishes;
   let region=w.home?textures(w,cut,s,w.tiles,atlas):null,anchorX,anchorZ,reach;
   const canvas=canv(1,1),shadow=canv(1,1),ctx=canvas.getContext('2d',{willReadFrequently:true});
   const contact=w.home&&dynamic?canv(1,1):shadow,sc=contact.getContext('2d'),litCtx=shadow.getContext('2d');
   let W=0,L=0,ox=0,oy=0,img,pixels,ids,heights,sides,texels,turn=-1,lighting,sun,lit,relight;
   // A pot keeps the integer floor address for saves and collision. Derive
   // its visible support after excluding any stove currently being carried.
   const stoves=new Set();
   if(w.home)for(const o of w.objects)if(o.kind==='stove')stoves.add(key(o.x,o.z));
   const propLift=(kind,x,z)=>kind==='pot'&&stoves.has(key(x,z))?World.stoveTop:0;
   const out={canvas,dynamic,foam:[],shimmer:[],objects:w.objects,at,update,darken,daylight,propLift};
   const buf={canvas},cache={},sunBuffers=w.home?{}:undefined;
   let effects=sea.effects,pan,albedo,history;
   function rememberLight(dx,dy){
     history??={heights:new Int16Array(W*L),sides:new Int8Array(W*L),
       ids:w.home?new Uint16Array(W*L):null,colors:new Uint32Array(W*L)};
     const old=history;
     old.left=max(0,dx);old.right=min(W,W+dx);
     old.top=max(0,dy);old.bottom=min(L,L+dy);old.shift=dy*W+dx;
     old.heights.set(heights);old.sides.set(sides);old.ids?.set(ids);
     old.lit=new Uint32Array(lit.data.buffer);
     // Exchange the unlit buffers instead of reading the canvas twice.
     const spare=old.colors;old.colors=albedo;albedo=spare;
     return old
   }
   // Reuse overlap only when depth, face and decorated colour still agree.
   // Shade the exposed edges and changed runs with the paint-patch path.
   function exposePan(old){
     const pixels=new Uint32Array(lit.data.buffer);
     for(let y=0,row=0;y<L;y++,row+=W){
       let start=0;
       if(y>=old.top&&y<old.bottom)for(let x=old.left;x<old.right;x++){
         const i=row+x,prev=i-old.shift;
         if(pixels[i]!==old.colors[prev]||heights[i]!==old.heights[prev]||
            sides[i]!==old.sides[prev]||old.ids&&ids[i]!==old.ids[prev])continue;
         if(start<x)strip(row,y,start,x);
         pixels[i]=old.lit[prev];
         start=x+1
       }
       if(start<W)strip(row,y,start,W)
     }
     function strip(row,y,left,right){
       const data=lit.data.subarray((row+left)*4,(row+right)*4);
       sun.expose(data,right-left,heights,ox-left,oy-y,0,0,0,false,sides,ids,W,row+left)
     }
   }
   function daylight(target,left,top,power,minute,diffuse=false){
     sun??=sunlight(w,region,out.objects,cut,propLift,sunBuffers);
     if(!sun)return;
     const changed=sun.advance(minute),repainting=!lit;
     if(changed||!lit){
       if(lit&&albedo&&!relight){
         // Only the sun moved. The original colours are still in memory.
         new Uint32Array(lit.data.buffer).set(albedo)
       }else{
         lit=ctx.getImageData(0,0,W,L);
         if(sides){
           albedo??=new Uint32Array(W*L);
           albedo.set(new Uint32Array(lit.data.buffer))
         }
       }
       if(!changed&&pan)exposePan(pan);
       else sun.expose(lit.data,W,heights,ox,oy,0,0,0,false,sides,ids);
       litCtx.putImageData(lit,0,0);
       sun.air=diffuse?null:sun.bloom(lit,ox,oy);
     }else if(relight){
       albedo=null;
       const [x,y,width,height]=relight,patch=ctx.getImageData(x,y,width,height);
       sun.expose(patch.data,width,heights,ox-x,oy-y,0,0,0,false,sides,ids,W,y*W+x);
       litCtx.putImageData(patch,x,y);
       // Bloom samples a coarse grid aligned to the world, across patch edges.
       for(let j=0,n=4*width;j<height;j++){
         lit.data.set(patch.data.subarray(j*n,j*n+n),4*((y+j)*W+x))
       }
       sun.air=diffuse?null:sun.bloom(lit,ox,oy)
     }else if(!diffuse&&!sun.air){
       sun.air=sun.bloom(lit,ox,oy)
     }
     // A continuous turn invalidates the lit image every frame. Still prepare
     // the next sun angle so the clock tick doesn't rebuild every caster at once.
     if(!changed)sun.prepareShadows(repainting?.25:.55);
     if(history)history.lit=null;
     relight=pan=null;
     target.globalAlpha=power;
     target.drawImage(shadow,left-ox,top-oy);
     target.globalAlpha=1;
     return sun
   }
   function darken(target,sight,left,top){
     if(sight.full||!w.home&&sight.brightArea(reach+ceil(Math.hypot(anchorX-sight.px,anchorZ-sight.pz))))return;
     lighting??=lightMap(W,L,ox,oy,ids,heights,region.cells,cache,region.highest);
     lighting(target,sight,left-ox,top-oy)
   }
   let floorTiles,floorY,opened,deck=0,foreground=new Set(),mineCell,shipStep=0,previous;
   const parked=(w.vehicles||[]).map(car=>({car,state:''}));
   let conversation;
   let layout;
   if(w.home&&!held){
     layout=islandLayout(w,s);
     out.rebuild=(next,state,height,jobs)=>{
       if(!next.home||state!==s||height!==cut||next.level!==w.level)return false;
       const after=islandLayout(next,s);
       const edited=editColumns(next,cut,s,atlas,w,region,layout,after);
       if(!edited)return false;
       region=edited;w=next;out.objects=w.objects;layout=after;fieldJobs=jobs;finishes=s.finishes;
       sea=homeShore(w,s);effects=sea.effects;
       // Reproject depth, shadows and picking together. Keep the large
       // screen buffers, but do not translate light across a new caster.
       turn=-1;sun=floorTiles=lighting=lit=pan=relight=null;
       return true
     }
   }
   function update(left,top,width,height,house=null,viewer,sight,lens){
     let dirty;
     if(w.home&&finishes!==s.finishes){
       dirty=paintColumns(w,cut,s,region,atlas,finishes);
       finishes=s.finishes;
       if(layout)layout.finishes={...finishes}
     }
     // Keep the growth clock independent of the can. Recolour just the
     // watered furrows and reuse the terrain, sea and shadow caches.
     if(w.home)for(let i=region.dry.length-1;i>=0;i--){
       const {cell,soil,id}=region.dry[i];
       if(!soil.water||fieldJobs?.get(id)?.water)continue;
       cell.kind='wet';
       for(let j=0;j<cell.tex.length;j++)cell.tex[j]=soak.get(cell.tex[j]);
       region.dry.splice(i,1);turn=-1
     }
     // The host and guest draw from the same two replicated search flags.
     for(const slot of parked){
       const o=slot.car.storage,state=o.used?':empty':o.searched?':searched':'';
       if(slot.state!==state){slot.state=state;turn=-1}
     }
     // Adjacent steps share the same opening. Track the actual height of
     // each floor so the near rim cannot cover a higher landing or its walls.
     if(w.home&&viewer){
       const x=round(viewer.x),z=round(viewer.z),y=viewer.y;
       const indoors=(a,b,h)=>sight?.enclosed?.(a,b)||w.roof(a,b,h);
       const inside=indoors(x,z,y);
       if(inside&&(floorY!==y||floorTiles?.get(key(x,z))!==y)){
         floorY=y;floorTiles=new Map([[key(x,z),y]]);turn=-1;
         const queue=[[x,z]];
         for(const [i,j] of queue){
           for(const [a,b] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]]){
             const id=key(a,b);
             if(floorTiles.has(id)||!w.get(a,b))continue;
             const h=w.floor(a,b,y);
             if(h==null||!indoors(a,b,h))continue;
             floorTiles.set(id,h);queue.push([a,b])
           }
         }
       }else if(!inside&&floorTiles){floorTiles=null;turn=-1}
     }
     const pad=24,sw=width+pad*2,sh=height+pad*2;
     const heightRatio=Iso.Y/19.5,Y=Iso.Y,view=Iso.projection();
     // The ordinary terrain cache can pan by its spare pad. A conversation
     // cutaway also follows the speakers when they move within that pad.
     if(lens&&(parked.length||w.houses?.length)){
       const p=lens.post,c=conversation;
       if(!c||c.post!==p||abs(viewer.x-c.x)+abs(viewer.z-c.z)+abs(p.x-c.px)+abs(p.z-c.pz)>.3){
         conversation={post:p,x:viewer.x,z:viewer.z,px:p.x,pz:p.z};turn=-1
       }
     }else if(conversation){conversation=null;turn=-1}
     const reveal=house?.loft?round(16*max(0,min(1,((viewer?.y||0)/World.flight.top-.15)/.85))):0;
     if(deck!==reveal){deck=reveal;turn=-1}
     const ship=house?.decks?house:null,step=ship?round((viewer?.y||0)*16/World.flight.top):0;
     if(shipStep!==step){shipStep=step;turn=-1}
     const tier=step/16,direction=Math.sign(tier),transition=abs(tier)%1;
     const stairX=ship?.flights[floor(tier)+2];
     // West is always the low landing. Follow the stairs across the screen,
     // exposing the far landing before the player reaches the last tread.
     const nextMix=x=>min(8,max(0,4+(transition-.5)*32+max(-9,min(9,(x-stairX)*direction*2))));
     out.shipAlpha=(x,y)=>{
       const t=y/World.flight.top;
       if(!transition)return Number(Math.abs(t-tier)<.51);
       if(t%1)return Number(Math.abs(t-tier)<.75);
       if(t===Math.trunc(tier))return 1-nextMix(x)/8;
       return t===Math.trunc(tier)+direction?nextMix(x)/8:0
     };
     // Open the cutaway from the back wall to the front, keeping the
     // platform visible and the room below intact at every intermediate step.
     const coverage=z=>{
       const cover=max(0,min(1,(deck/16*1.49-.07-(z/house.d+1)*.5)/.34));
       return z+house.d<World.flight.front-.08?cover:cover*max(0,min(1,(deck-9)/5))
     };
     out.deck=deck/16;
     out.upstairs=z=>deck===16?1:deck?coverage(z-house.z):0;
     const here=(w.map?.mine||w.map?.id==='millvale')&&viewer&&w.tile(round(viewer.x),round(viewer.z));
     const mine=here?.kind==='mine'||w.map?.id==='millvale'?here:null;
     if(mineCell!==mine){mineCell=mine;turn=-1}
     // From inside a building, a neighbouring roof can hide the room.
     // Trace the camera ray through the player's column. Only
     // rebake when the set of intervening buildings actually changes.
     if(viewer&&w.houses?.length){
       const next=new Set(),[x,z]=Iso.inverse(0,Y);
       if(house)for(let h=.5;h<=12;h+=.5){
         const b=w.houseAt(viewer.x+x*h,viewer.z+z*h);
         if(b&&b!==house&&h<=(b.w>6?12:b.floors===2?8:5.5))next.add(b)
       }
       if(next.size!==foreground.size||[...next].some(b=>!foreground.has(b)))turn=-1;
       foreground=next
     }
     if(opened!==house){
       opened=house;turn=-1
     }
     if(sw!==W||sh!==L){
       pan=albedo=history=null;
       W=canvas.width=shadow.width=sw;L=canvas.height=shadow.height=sh;
       if(contact!==shadow){contact.width=W;contact.height=L}
       sc.imageSmoothingEnabled=ctx.imageSmoothingEnabled=false;
       img=ctx.createImageData(W,L);pixels=new Uint32Array(img.data.buffer);
       ids=new Uint16Array(W*L);heights=buf.heights=new Int16Array(W*L);
       if(w.home)texels=new Uint16Array(W*L);
       if(dynamic)sides=new Int8Array(W*L);
       // A tall building on one side of the island should not force every
       // bush on the other side through a per-pixel occlusion test.
       if(w.levels||w.home)buf.tops=new Int16Array(ceil(W/16)*ceil(L/16));
     }else if(turn===view&&abs(left+pad-ox)<pad&&abs(top+pad-oy)<pad){
       if(dirty?.length)repaint(dirty,sight);
       return
     }else{
       const dx=left+pad-ox,dy=top+pad-oy;
       // Only a translation of the last lit frame can share its samples.
       // A changed region creates a new sun, forcing a full exposure.
       pan=turn===view&&lit&&albedo&&!relight&&!dirty?.length&&!house&&!floorTiles&&!mine&&
         abs(dx)<W/2&&abs(dy)<L/2&&Number.isInteger(dx)&&Number.isInteger(dy)?
         rememberLight(dx,dy):null
     }
     turn=view;lighting=lit=relight=null;
     out.ox=ox=left+pad;out.oy=oy=top+pad;
     if(!w.home){
       // The circumscribed world-space circle also covers tall sprites and
       // every intermediate camera yaw. Spare tiles absorb follow-camera drift.
       const [x,z]=Iso.inverse(W/2-ox,L/2-oy);
       const radius=ceil(Math.hypot((W/2+100)/24,(L/2+max(156,(w.peak||0)*Y+20))/14))+2;
       if(!region||Math.hypot(x-anchorX,z-anchorZ)+radius>reach){
         anchorX=x;anchorZ=z;reach=radius+8;
         const inside=o=>(o.x-x)**2+(o.z-z)**2<=reach*reach;
         const tiles=w.near(x,z,reach,'tiles').filter(inside);
         const props=w.near(x,z,reach+2);
         region=textures(w,cut,s,tiles,atlas,props,damage);sun=null;
         out.objects=props.filter(inside);
         if(sea.nearby)effects=sea.nearby(x,z,reach)
       }
     }
     const {cells,highest,walls}=region;
     ids.fill(0);heights.fill(-128);sides?.fill(0);
     const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
     const [ax,ay]=project(1,0),[bx,by]=project(0,1);
     // Cut a shallow notch only in rock between the camera and the
     // miner. The walkable grid, ray tests and far wall remain unchanged.
     function lip(x,z,h){
       if(!mine||h<=0)return h;
       const dx=x-mine.x,dz=z-mine.z,side=abs(dx*ax+dz*bx),front=dx*ay+dz*by;
       if(front<=0||side>=86||front>=150)return h;
       return min(h,.54+max(0,(side-40)/10,(front-70)/14))
     }
     // Inverse sample the sea plane. The surf and texture rotate with the land.
     const seaV=.5-oy+seaLevel*Y,waterHeight=round(seaLevel*Y);
     const startX=((.5-ox)*ex+seaV*fx-sea.x0)*SEA;
     const startZ=((.5-ox)*ez+seaV*fz-sea.z0)*SEA;
     const stepx=ex*SEA,stepz=ez*SEA;
     // The same water test as the foam pass, with a soft falloff in the shallows.
     // u,v are relative to the projected origin, not the padded ground canvas.
     if(w.home)out.seaCoverage=(u,v)=>{
       const x=u+ox,y=v+oy,i=y*W+x;
       if(x<0||y<0||x>=W||y>=L||ids[i]||heights[i]!==waterHeight)return 0;
       const a=startX+x*stepx+y*fx*SEA,b=startZ+x*stepz+y*fz*SEA;
       if(a<0||b<0||a>=sea.W||b>=sea.L)return 1;
       return min(1,max(0,(sea.water[(b|0)*sea.W+(a|0)]/SEA-1)*.31))
     };
     for(let j=0,i=0;j<L;j++){
       let u=startX+j*fx*SEA,v=startZ+j*fz*SEA;
       for(let k=0;k<W;k++,i++,u+=stepx,v+=stepz){
         const index=u>=0&&v>=0&&u<sea.W&&v<sea.L?(v|0)*sea.W+(u|0):-1;
         pixels[i]=index<0?sea.deep:sea.color[index];
         // Write ocean depth without making the surface a pickable block.
         if(sea.water&&(index<0||sea.water[index]))heights[i]=waterHeight
       }
     }
     // Intersect each horizontal scan line with the two tile-coordinate
     // intervals. Texture, elevation and cursor IDs share the exact coverage.
     const tx=.5*(abs(ax)+abs(bx)),ty=.5*(abs(ay)+abs(by));
     const sx=abs(ex)>1e-11?1/ex:1e11,sz=abs(ez)>1e-11?1/ez:1e11;
     const rx=abs(sx)*.5,rz=abs(sz)*.5;
     // The player's level must also stay pickable when a step is in
     // front of it. Resolve actual depth within each group of surfaces.
     const priority=4096;
     const floorBias=y=>y>floorY?priority:2*priority;
     for(let n=1;n<region.topCount;n++){
       const cell=cells[n],{x,z}=cell,plane=lip(x,z,cell.plane);
       const interior=floorTiles?.get(key(x,z))===cell.y;
       const lift=round(plane*Y)+(interior?floorBias(cell.y):0);
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-plane*Y-.5;
       if(u+tx<0||u-tx>=W||v+ty<0||v-ty>=L)continue;
       // Indoor light reaches the inner wall, not the topsoil above a ceiling.
       const hidden=floorTiles&&!interior&&sight&&!sight.outdoors&&!sight.inLayer(cell);
       let tex=cell.tex;
       if(!tex||gold){
         // A floating block and the floor underneath can both be painted.
         const id=w.home?cell.layerKey:x+z*65536;
         tex=patches.get(id);
         if(!tex){
           if(!w.home&&patches.size>=(gold?max(3072,W*L/225):3072))patches.delete(patches.keys().next().value);
           tex=cell.tex||fieldTexture(w,cell,damage);
           if(gold)tex=goldTile(w,x,z,tex);
           patches.set(id,tex)
         }
       }
       if(cell.ramp){
         // Invert the projected inclined plane. Both texture and depth
         // use the exact point under the pixel, including at oblique yaw.
         const {gx,gz}=cell.ramp,dyX=ay-gx*Y,dyZ=by-gz*Y;
         const det=ax*dyZ-bx*dyX;
         if(abs(det)<1e-7)continue;
         const span=(abs(dyX)+abs(dyZ))*.5;
         const right=min(W,ceil(u+tx)),bottom=min(L,ceil(v+span));
         for(let j=max(0,ceil(v-span));j<bottom;j++)for(let k=max(0,ceil(u-tx));k<right;k++){
           const a=((k-u)*dyZ-(j-v)*bx)/det,b=((j-v)*ax-(k-u)*dyX)/det;
           if(abs(a)>.5000001||abs(b)>.5000001)continue;
           const h=round((plane+a*gx+b*gz)*Y),index=j*W+k;
           if(heights[index]>h)continue;
           heights[index]=h;ids[index]=n;
           pixels[index]=tex[min(T-1,((b+.5)*T)|0)*T+min(T-1,((a+.5)*T)|0)]
         }
         continue
       }
       const {tread}=cell;
       const ux=tread?.dx?u+tread.dx*sx*.25:u,uz=tread?.dz?u+tread.dz*sz*.25:u;
       const halfX=tread?.dx?rx*.5:rx,halfZ=tread?.dz?rz*.5:rz;
       const endY=min(L,ceil(v+ty+1e-7));
       for(let j=max(0,ceil(v-ty-1e-7));j<endY;j++){
         const dy=j-v,cx=ux-fx*dy*sx,cz=uz-fz*dy*sz;
         const x0=max(0,ceil(max(cx-halfX,cz-halfZ)-1e-7)),end=min(W,ceil(min(cx+halfX,cz+halfZ)+1e-7));
         let a=((x0-u)*ex+dy*fx+.5)*T,b=((x0-u)*ez+dy*fz+.5)*T;
         for(let k=x0,i=j*W+x0;k<end;k++,i++,a+=ex*T,b+=ez*T){
           if(heights[i]>lift)continue;
           const sample=min(T-1,b|0)*T+min(T-1,a|0),pixel=tex[sample];
           if(!pixel)continue;
           if(texels)texels[i]=sample;
           heights[i]=lift;ids[i]=hidden?0:n;pixels[i]=hidden?0xff000000:pixel
         }
       }
     }
     // A vertical face projects to one continuous span per screen column.
     const [vx,vz]=Iso.world(10/22,1);
     for(const face of walls){
       const {x,z,mx,mz,id,kind}=face;
       if(mx*vx+mz*vz<=1e-8)continue;
       const top=mine?lip(x-mx*.5,z-mz*.5,face.top/19.5)*Y:face.top*heightRatio;
       const bottom=mine?lip(x+mx*.5,z+mz*.5,face.bottom/19.5)*Y:face.bottom*heightRatio;
       if(top<=bottom)continue;
       const insideY=floorTiles?.get(face.riser?key(x,z):key(x+mx*.5,z+mz*.5));
       // A riser or a wall beside a slab can share the floor's integer
       // layer. Bring it through the cutaway along with the tread.
       const indoor=insideY!=null&&(face.riser?face.level===insideY:face.level>=insideY);
       const bias=indoor?floorBias(insideY):0;
       const dx=mx?bx:ax,dy=mx?by:ay;
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-.5;
       const a=dx*(face.start??-.5),b=dx*(face.end??.5);
       const x0=max(0,ceil(u+min(a,b)-1e-7)),end=min(W,ceil(u+max(a,b)+1e-7));
       if(x0>=end||v+abs(dy)*.5<bottom||v-abs(dy)*.5>=L+top)continue;
       const tex=face.tex||sideTexture(w,face),amount=gold&&Iso.goldCover(x,z);
       for(let k=x0;k<end;k++){
         const t=(k-u)/dx,y=v+dy*t,src=min(T-1,((t+.5)*T)|0);
         const start=max(0,ceil(y-top-1e-7)),endY=min(L,ceil(y-bottom+1e-7));
         for(let j=start,i=start*W+k;j<endY;j++,i+=W){
           const h=round(y-j)+bias;
           if(heights[i]>=h)continue;
           const sample=(((top-y+j)/heightRatio)|0)*T+src;
           if(texels)texels[i]=sample;
           pixels[i]=amount?Iso.goldLeaf(tex[sample],src,x*T+z*T+h,amount):tex[sample];
           heights[i]=h;ids[i]=id;
           if(sides)sides[i]=mx+2*mz
         }
       }
     }
     // Restore physical heights before lighting and sprite depth tests.
     if(floorTiles)for(let i=0;i<heights.length;i++){
       if(heights[i]>priority/2)heights[i]-=round(heights[i]/priority)*priority;
       else if(!ids[i]&&heights[i]!==waterHeight)heights[i]=-128
     }
     // Bake the visible walls into the same height buffer as the terrain.
     // This also clips walking feet, arrows and cursor targets at the correct
     // depth on a diagonal, independently of sprite sorting.
     let peak=highest,faded=false,section=false;
     const focusX=viewer?ox+ax*viewer.x+bx*viewer.z:0,focusY=viewer?oy+ay*viewer.x+by*viewer.z-14:0;
     // A wall or parked car may still cross the view during the orbit or
     // in narrow alleys. Fade only pixels in front of the two speakers.
     // Adding a pixel's elevation to its row recovers its ground depth.
     const speakers=conversation&&[viewer,lens.post].map(o=>{
       const depth=oy+ay*o.x+by*o.z;
       return {x:ox+ax*o.x+bx*o.z,y:depth-(o.y||0)*Y-lens.unit,depth}
     });
     function cutaway(x,y,h){
       let dist=1;
       for(const a of speakers)if(y+h>a.depth){
         const dx=(x-a.x)/(lens.unit*1.8),dy=(y-a.y)/(lens.unit*2.25);
         dist=min(dist,dx*dx+dy*dy)
       }
       return round(8*min(1,(1-dist)*1.8)*min(1,lens.mix*2))
     }
     function structure(key,x,z,y=0,upper=false){
       if(upper&&!deck)return;
       const lift=round(y*Y);
       const u=round(ax*x+bx*z)+ox,v=round(ay*x+by*z)+oy-lift;
       const rail=key.startsWith('post:')||key.startsWith('span:');
       if(rail&&(u<-100||u>W+100||v<-100||v>L+175))return;
       const hull=rail||key.startsWith('liner:hull:')||key.startsWith('liner:boat:');
       const run=key.startsWith('liner:companionway:');
       const atTop=run?tier-y/World.flight.top:0;
       if(key.startsWith('liner:')&&(u<-185||u>W+185||v<-150||v>L+300))return;
       const palace=key.startsWith('palace:');
       const m=Iso.structureModel(key,u,v,W,L,gold&&!palace&&Iso.goldCover(x,z));
       if(!m)return;
       const stride=m.canvas.width;
       const start=max(-m.r,-u),end=min(m.r,W-u);
       for(let j=max(-m.up,-v);j<min(m.down,L-v);j++){
         let dest=(v+j)*W+u+start,src=(m.oy+j)*stride+m.ox+start;
         for(let i=start;i<end;i++,dest++,src++){
           if(!m.pixels[src])continue;
           const h=max(section?-127:hull?-100:0,m.elevation[src]+lift);
           if(run&&atTop>.5&&h<lift+Y*World.flight.top){
             // Look through the well rather than drawing lower treads over
             // the carpet on the deck above it.
             const dz=j+World.flight.top*Y,margin=(1-min(1,atTop))*10;
             if(abs(i*ez+dz*fz)>.8+margin||abs(i*ex+dz*fx)>1.87+margin)continue
           }
           if(h<heights[dest]&&!run)continue;
           if(upper&&deck<16){
             const localZ=ez*i+fz*(j+h-lift);
             const mix=round(coverage(localZ)*8);
             if(!mix)continue;
             if(mix<8){
               pixels[dest]=0xff000000|(((pixels[dest]&0xf8f8f8)>>>3)*(8-mix)+((m.pixels[src]&0xf8f8f8)>>>3)*mix);
               continue
             }
           }
           if(speakers&&!section){
             const fade=cutaway(u+i,v+j,h);
             if(fade){
               if(fade<8)pixels[dest]=0xff000000|(((pixels[dest]&0xf8f8f8)>>>3)*fade+((m.pixels[src]&0xf8f8f8)>>>3)*(8-fade));
               continue
             }
           }
           if(faded){
             // Keep the lower facade legible while revealing the street
             // around the player. The mask includes the camera's spare pad.
             const dx=u+i-focusX,dy=v+j-focusY,dist=dx*dx+.9*dy*dy;
             if(dist<9900){
               const base=pixels[dest],roof=m.pixels[src],a=max(2,round((dist-2600)/912)),b=8-a;
               pixels[dest]=0xff000000|(((base&0xf8f8f8)>>>3)*b+((roof&0xf8f8f8)>>>3)*a);
               continue
             }
           }
           pixels[dest]=m.pixels[src];heights[dest]=h;
           if(sides)sides[dest]=0
         }
       }
       peak=max(peak,palace?y+m.up/Y:13)
     }
     // Reuse the expedition room, transforming the camera into the
     // building's local axes before choosing which walls to cut away.
     if(w.home&&house?.kind==='largeCabin'){
       const turn=w.turnOf(house),[u,v]=World.offset(-turn,vx,vz);
       const room={x:house.x,z:house.z,...World.cabinRoom};
       Buildings.street(room,false,true,u,v,(key,x,z)=>structure(Buildings.homeModel(key,turn),x,z,house.y))
     }
     for(const o of out.objects){
       if(o.embedded)structure('prop:'+o.model,o.x,o.z,o.y);
       if(o.berth){
         const [x,z,turn,boat]=o.berth;
         structure('liner:boat:'+turn+':'+boat,x,z);
         structure('liner:hawser:'+(x-o.x)+':'+(z-o.z),o.x,o.z)
       }
     }
     for(const [x,z,side,mouth] of w.map?.mine?.frames||[]){
       const [u,v]=project(x,z);
       if(u+ox<-145||u+ox>W+145||v+oy<-105||v+oy>L+184)continue;
       const dx=u+ox-focusX,dy=v+oy-focusY;
       const near=mine&&abs(dx)<84&&dy>5&&dy<125;
       const tunnel=mouth&&(!mine||(side?mine.x<x+1:mine.z>z-1));
       if(!near)structure('pitArch:'+(tunnel?'mouth':'brace')+':'+(side?-1:0),x,z)
     }
     for(const rail of w.rails||[])structure(rail.key,rail.x,rail.z);
     for(const {car,state} of parked){
       const [u,v]=project(car.x,car.z);
       if(u+ox<-110||u+ox>W+110||v+oy<-76||v+oy>L+146)continue;
       structure(car.key+state,car.x,car.z,w.heightAt(car.x,car.z))
     }
     if(w.map?.liner)Buildings.hull(w.map.liner,structure);
     for(const b of w.houses||[]){
       const u=ax*b.x+bx*b.z+ox,v=ay*b.x+by*b.z+oy;
       const margin=b.style==='liner'?4:1;
       const rx=abs(ax)*(b.w+margin)+abs(bx)*(b.d+margin),ry=abs(ay)*(b.w+margin)+abs(by)*(b.d+margin);
       if(u+rx<0||u-rx>W||v+ry<0||v-ry>L+(b.style==='palace'?32*Y:260))continue;
       faded=foreground.has(b);
       const base=w.heightAt(b.x,b.z);
       Buildings.street(b,snow,b===house,vx,vz,(key,x,z,y=0,upper)=>structure(key,x,z,base+y,upper))
     }
     if(ship){
       faded=false;section=true;
       const level=shipStep/16,depth=abs(level);
       // Keep the stair mesh and the player in world coordinates throughout.
       // Blend adjacent decks without accumulating opacity at panel seams.
       for(let i=1;i<=Math.ceil(depth);i++){
         const changing=i>depth;
         if(changing){
           if(previous?.length!==pixels.length)previous=new Uint32Array(pixels.length);
           previous.set(pixels)
         }
         if(level<0){
           // The near side of the hull is sectioned away below the waterline.
           heights.fill(-128);sides?.fill(0);
           for(let j=0;j<pixels.length;j++)pixels[j]=0xff180f0b+((pixels[j]&0xfcfcfc)>>>2)
         }
         Buildings.cabin(ship,Math.sign(level)*i,vx,vz,structure);
         if(changing)for(let row=0,j=0;row<L;row++){
           let x=(row-oy+level*World.flight.top*Y)*fx-ox*ex;
           for(let col=0;col<W;col++,j++,x+=ex){
             const mix=round(nextMix(x));
             if(!mix)pixels[j]=previous[j];
             else if(mix<8)pixels[j]=0xff000000|(((previous[j]&0xf8f8f8)>>>3)*(8-mix)+((pixels[j]&0xf8f8f8)>>>3)*mix)
           }
         }
       }
       for(const [i,x] of ship.flights.entries()){
         const base=i-2;
         if(!out.shipAlpha(x,base*World.flight.top)&&!out.shipAlpha(x,(base+1)*World.flight.top))continue;
         if(level-base>.67)structure('liner:well',x,ship.z-ship.d+1.25,(base+1)*World.flight.top);
         structure('liner:companionway:'+Number(base<0)+':'+Math.sign(vz),x,ship.z-ship.d+1.25,base*World.flight.top)
       }
     }
     ctx.putImageData(img,0,0);
     const mask=out.mask=surface(buf,ox,oy,peak);
     const {foam,shimmer}=out;
     foam.length=shimmer.length=0;
     for(const e of effects){
       const u=round(e.x*ax+e.z*bx),v=round(e.x*ay+e.z*by-Y*seaLevel);
       if(shipStep<0||u+ox<0||u+ox>=W||v+oy<0||v+oy>=L)continue;
       const at=(v+oy)*W+u+ox;
       if(w.home?ids[at]||heights[at]!==waterHeight:heights[at]!==-128)continue;
       if(e.d<17)foam.push([u,v,e.d]);else shimmer.push([u,v,e.r])
     }
     // Short contact shadows remain under diffuse skylight and at night.
     sc.clearRect(0,0,W,L);
     for(const o of out.objects){
       if(o===house||o.y>cut||o.gone||o.storey||shipStep<0||floorTiles&&sight&&!sight.inLayer(o))continue;
       if(propLift(o.kind,o.x,o.z))continue;
       const u=round(ax*o.x+bx*o.z)+ox,v=round(ay*o.x+by*o.z-(o.y||0)*Y)+oy;
       const large=o.kind==='largeCabin';
       if(large?u<-200||u>W+150||v<-60||v>L+60:u<-95||u>W+65||v<-45||v>L+45)continue;
       const k=o.kind,landmark=landmarkShadow(o);
       const dims=landmark?[3,3]:World.dimensions(k,w.home?w.turnOf(o):0);
       if(!dims&&k!=='container')continue;
       // Expedition landmarks use a flag. A home worksite's numerical
       // assignment ID must not enlarge its contact shadow to three tiles.
       const [a,b]=o.site===true?[3,3]:dims||[.9,.9];
       const width=round(Math.hypot(ax*a,bx*b)*.5),height=max(3,round(Math.hypot(ay*a,by*b)*.5));
       const tree=k==='pine'||k==='apple';
       const tall=!dynamic&&(tree||o.site||landmark||w.theme!=='lab'&&(World.isMarket(k)||['cabin','largeCabin','factory','loadoutStation','slotMachine','tower','workshop','lamp','gym','alchemy','smithy','blastFurnace','metallurgy','enchant'].includes(k)));
       mask.paint(sc,u-ox,v-oy,u,v,o.y||0,tall?(large?200:89):width+5,tall?max(38,height+2):height+2,tall?max(42,height+3):height+3,()=>{
         if(tall){
           sc.save();sc.translate(u,v);
           if(tree){
             const key=Nature.treeKey(Nature.species(w,k),World.variant(o));
             const m=Iso.treeShadow(key),a=m.scale;
             sc.transform(ax/a,ay/a,bx/a,by/a,0,0);
             sc.drawImage(m.canvas,-m.ox,-m.oy)
           }else{
             sc.transform(1,0,-.5,-.18,0,0);
             Iso.draw(sc,w.home?Buildings.homeModel(k,w.turnOf(o)):landmark||(o.broken?'prop:'+o.broken+':'+o.turn:k),0,0)
           }
           sc.restore()
         }
         ellipse(sc,dynamic?u:u+3,v+1,width,height,'#112f47')
       },null,true)
     }
     sc.globalCompositeOperation='source-in';sc.fillStyle=snow?'#132b58':'#123741';sc.fillRect(0,0,W,L);
     sc.globalCompositeOperation='source-over';
     decorate(sight)
   }
   function decorate(sight,x=0,y=0,right=W,bottom=L){
     const [ax,ay]=project(1,0),[bx,by]=project(0,1),Y=Iso.Y,mask=out.mask;
     ctx.globalAlpha=snow?.32:.29;ctx.drawImage(contact,0,0);ctx.globalAlpha=1;
     for(const group of region.details)for(const d of group){
       if(shipStep<0)break;
       if(floorTiles&&sight&&!sight.inLayer(d))continue;
       const u=round(ax*d.x+bx*d.z),v=round(ay*d.x+by*d.z-d.y*Y);
       if(u+ox<x-16||u+ox>=right+16||v+oy<y-8||v+oy>=bottom+20)continue;
       mask.paint(ctx,u,v,u+ox,v+oy,d.y,16,20,8,()=>Nature.draw(ctx,d.kind,u+ox,v+oy,d.v,d.scale,0,gold&&Iso.goldCover(d.x,d.z)))
     }
   }
   // Each visible home pixel keeps its block ID and texture coordinate.
   // Recolour the same samples, preserving depth, cutaways and camera padding.
   function repaint(dirty,sight){
     const [ax,ay]=project(1,0),[bx,by]=project(0,1);
     const dx=ceil((abs(ax)+abs(bx))/2)+17,dy=ceil((abs(ay)+abs(by))/2)+21;
     let left=W,top=L,right=0,bottom=0;
     const textures=new Array(region.cells.length);
     for(const id of dirty){
       const cell=region.cells[id],face=region.walls[id-region.topCount];
       const u=ox+round(ax*cell.x+bx*cell.z),v=oy+round(ay*cell.x+by*cell.z-(face?.level??cell.plane)*Iso.Y);
       left=min(left,u-dx);right=max(right,u+dx);
       top=min(top,v-dy);bottom=max(bottom,v+dy+ceil(Iso.Y));
       textures[id]=face?face.tex||sideTexture(w,face):cell.tex||atlas.get(cell.layerKey)||null
     }
     left=max(0,left);top=max(0,top);right=min(W,right);bottom=min(L,bottom);
     if(left>=right||top>=bottom)return;
     for(let y=top;y<bottom;y++)for(let i=y*W+left,end=y*W+right;i<end;i++){
       const id=ids[i];
       let tex=textures[id];
       if(tex===undefined)continue;
       if(!tex){
         const cell=region.cells[id];
         tex=textures[id]=atlas.get(cell.layerKey)||fieldTexture(w,cell);
         atlas.set(cell.layerKey,tex)
       }
       pixels[i]=tex[texels[i]]
     }
     const rect=[left,top,right-left,bottom-top];
     ctx.putImageData(img,0,0,...rect);
     ctx.save();ctx.beginPath();ctx.rect(...rect);ctx.clip();
     decorate(sight,left,top,right,bottom);
     ctx.restore();
     // Several strokes may arrive between daylight passes.
     if(relight)lit=null;
     relight=rect
   }
   function at(u,v){
     const x=floor(u+ox),y=floor(v+oy);
     if(x<0||x>=W||y<0||y>=L)return null;
     return region.cells[ids[x+y*W]]
   }
   return out
 }
 return {bake,surface,silhouette,sandBanks}
})();
