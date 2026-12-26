// Block tops, vertical sides and models share a height buffer for picking
// and occlusion. Expeditions only prepare the region around the viewer.
window.Ground=(()=>{
 const {hash:H,canv,pix,project,ellipse}=Iso, {key}=World;
 const {abs,round,floor,min,max,sin,cos}=Math;
 const grass=[0x78ac47,0x85b94d,0x8fc350,0x98c954,0x9fcf5c,0xa5d45b,0xafd966,0xbadc68];
 const ice=[0xbecfe6,0xc9d9ed,0xd6e5f5,0xdeedfb,0xe4f2ff,0xeaf6ff,0xeff9ff,0xf6fdff];
 const packed=[0x8da6c8,0x9fb8d6,0xaac2dd,0xb1c9e3,0xb7cde7,0xbdd3eb,0xc4d9ef,0xcfe1f5];
 const earth=[0xb97d44,0xce9651,0xdca75d,0xe4b264,0xeab96b,0xedc277,0xf1cb81,0xf7d680];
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
   return {paint,actor,covers,beginCloseUp}
 }
 // Store texture samples in world space once. A camera turn only changes
 // the projection of these samples and the visible faces in the viewport.
 const T=24,Y=Iso.Y,ceil=Math.ceil,seas=new WeakMap();
 function shore(w,snow){
   if(w.theme==='lab')return {x0:0,z0:0,W:0,L:0,SEA:1,deep:pix(0x080d17),effects:[]};
   if(w.map&&seas.has(w.map))return seas.get(w.map);
   const SEA=w.home?10:5;
   const {left,top,width,height}=World.bounds(w);
   const margin=7.5,x0=left-margin,z0=top-margin;
   const W=round((width-1+2*margin)*SEA),L=round((height-1+2*margin)*SEA);
   const water=(snow?[0xf4feff,0x9bdbef,0x68afcf,0x4696bf,0x297aa8,0x236895,0x185582]:
     [0xfffce0,0x9ef3da,0x69e3cf,0x3accc5,0x1cb8bf,0x11a4b6,0x138fad]).map(pix);
   const dist=new Uint16Array(W*L).fill(600),color=new Uint32Array(W*L),effects=[];
   for(const t of w.tiles){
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
   const result={W,L,x0,z0,color,effects:w.home?effects:[],nearby,deep:water[6],SEA};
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
 function roadSamples(w,x,z,y){
   function road(i,j){
     const t=w.home?w.byCell[key(i,j)]:w.tile(i,j);
     if(t?.y!==y)return 0;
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
 function pathColor(snow,coverage,{r,rn,fine,band},shore,dx,dz){
   const base=snow?ice:grass,path=snow?packed:earth;
   const tone=band*.85+(fine-.5)*1.4+(rn-.5)*.9;
   let col=base[r<.018?0:max(1,min(7,floor(4.2+tone)))];
   if(shore){
     const n=shore[abs(dx)>abs(dz)?(dx>0?0:1):(dz>0?2:3)],t=.5-max(abs(dx),abs(dz));
     if(!n&&t<.055)col=0x628f45;
     if(n?.kind==='sand'&&t<.04+rn*.1+band*.03)col=0xffe5a1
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
 function fieldTexture(w,cell,damage){
   const {x,z,y,kind}=cell,tex=new Uint32Array(T*T),noise={};
   const rock=kind==='glacier'||kind==='crag',snow=w.theme==='snow';
   const road=rock?null:roadSamples(w,x,z,y);
   const trail=kind==='grass'&&!w.home&&w.tile(x,z)?.footpath;
   const transition=!w.home&&!rock&&verge(w,x,z);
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
   const shore=w.home&&[w.byCell[key(x+1,z)],w.byCell[key(x-1,z)],w.byCell[key(x,z+1)],w.byCell[key(x,z-1)]];
   for(let j=0,i=0;j<T;j++){
     const dz=(j+.5)/T-.5;
     const [a,b,c]=weights[j];
     const left=road&&a*road[0]+b*road[3]+c*road[6];
     const mid=road&&a*road[1]+b*road[4]+c*road[7];
     const right=road&&a*road[2]+b*road[5]+c*road[8];
     for(let k=0;k<T;k++,i++){
       const dx=(k+.5)/T-.5;
       const {r,rn,fine,band}=surfaceNoise(noise,x+dx,z+dz,y);
       if(rock){
         const vein=band*.65+rn+fine*.45;
         tex[i]=pix(snow?(vein<-.7?0x7289a8:vein<-.36?0x96b4d0:vein<.2?0xc2def0:vein<.78?0xe2f5ff:0xf7fdff):
           fine+band*.31<.3?0x6c8385:rn<.42?0x88a088:0xacb997);
         continue
       }
       const [l,m,h]=weights[k],coverage=left*l+mid*m+right*h;
       let col=pathColor(snow,coverage,noise,shore,dx,dz);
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
       tex[i]=pix(col)
     }
   }
   return tex
 }
 function textures(w,cut,s,tiles=w.tiles,atlas=null,objects=w.objects,damage){
   const cells=[null],deco=[],walls=[],snow=w.theme==='snow',port=w.map?.id==='tideport';
   const grove=new Set(),clear=new Set(),noise={};
   for(const o of objects){
     const tree=o.kind==='pine'||o.kind==='apple',x=round(o.x),z=round(o.z);
     if(o.portrait==='yu')deco.push({x:x+1,z:z+1,y:o.y,kind:'herb2',v:2,scale:.76});
     const range=tree?2:w.home?1:o.loot||o.kind==='exit'?1:0;
     for(let i=x-range;i<=x+range;i++)for(let j=z-range;j<=z+range;j++){
       const t=w.home?w.byCell[key(i,j)]:w.tile(i,j);
       if(!t)continue;
       if(tree&&(x!==i||z!==j))grove.add(t);
       else if(!w.home||World.overlaps(i,j,'tile',o))clear.add(t)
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
     highest=max(highest,y);
     if(y<0||y<tile.y)kind='rock';
     const soil=w.home?s.plots[key(x,z)]:null;
     if(soil&&soil.y===y)kind=soil.water?'wet':'dirt';
     const id=cells.length;
     const deck=port&&timber(tile);
     const sideMaterial=deck?'jetty':port&&kind==='quaypath'?'masonry':kind;
     const edge=[];
     let mask=0;
     for(const [mx,mz] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const adjacent=w.visible(x+mx,z+mz,cut);
       const adj=adjacent??min(-.57,y-.56);
       const neighbour=w.home?w.byCell[key(x+mx,z+mz)]:w.tile(x+mx,z+mz);
       const n=neighbour?.kind||'sea';
       edge.push(n);
       if(kind==='rug'||kind==='wall'||kind==='bridge')mask=mask*2+(n===kind?0:1);
       if(w.home){
         const col=w.get(x,z),other=w.get(x+mx,z+mz);
         for(let h=y;col.includes(h);h--){
           if(adjacent!=null&&h<=adjacent&&other.includes(h))continue;
           const top=h,bottom=adjacent==null?max(adj,h-1):h-1;
           if(top<=bottom)continue;
           walls.push({x:x+mx*.5,z:z+mz*.5,mx,mz,top:top*Y,bottom:bottom*Y,id,kind:h<0?'rock':sideMaterial,level:h})
         }
         continue
       }
       // The near lip can become lower than its neighbour in the mine cutaway.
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
     let tex=null;
     if(!fieldKinds.has(kind)){
       const tag=trim||landing||w.theme==='lab'||kind==='quaypath'||kind==='avenue'||kind==='bridge'||kind==='mine'||kind==='compass'||kind==='saloon'?tile:
         atlas&&kind+(kind==='rug'?tile.room?.role:tile.stripe||'')+':'+mask+':'+floor(H(x,z,19)*(mask?3:24));
       tex=atlas?.get(tag);
       if(!tex){
         tex=new Uint32Array(T*T);
         for(let j=0,i=0;j<T;j++)for(let k=0;k<T;k++){
           const dz=(j+.5)/T-.5;
           const f=landing?weight(landing.road,...weights[j],...weights[k]):transition&&weight(transition,...weights[j],...weights[k]);
           tex[i++]=trim&&abs(z+dz-w.map.liner.z)>widths[k]-.075?0:sample((k+.5)/T-.5,dz,f)
         }
         atlas?.set(tag,tex)
       }
     }
     cells.push({x,z,y,plane:y,kind,tex,id});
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
           let wet=k==='wet',furrow=abs((dz+.5)*4%1-.5);
           return pix(t<.058?(wet?0x593636:0x985838):furrow<.14?(wet?0x663e34:0xa96a3f):r<.12?(wet?0x90533a:0xd6975e):wet?0x754237:0xc6804c)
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
           if(!q.junction){
             if(q.walk&&margin>.36&&abs(u-round(u))<.47&&abs(v*1.67-round(v*1.67))<.31&&!faded)return pix(r<.19?0xc3c8b9:0xf4ebd0);
             if(!q.walk&&q.r===2&&v<.074&&u%3.5<1.94&&!faded)return pix(0xffc665);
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
     if(kind==='grass'||kind==='snow'||kind==='sand'){
       const n=H(x,z,455);
       // Fixed world seeds make the same fallen bough reappear after a
       // chunk reload. These sprites never enter collision or network lists.
       if(!tile.porch&&!clear.has(tile)&&(!tile.footpath||abs(tile.footpath.across)>1.7)){
         const roll=H(x,z,322),coast=kind==='sand'||edge.includes('sea'),wood=grove.has(tile);
         let detail;
         if(coast&&roll<.34)detail=kind==='sand'?'shells':'shingle';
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
   const topCount=cells.length;
   if(w.home)for(const wall of walls){
     const cell=cells[wall.id];
     wall.id=cells.length;
     cells.push({...cell,face:{dx:wall.mx,dz:wall.mz,y:wall.level}})
   }
   return {cells,topCount,highest,deco,walls}
 }
 // Material strips run down the sides of blocks. They are shared by all
 // columns and lit per side, independent of the direction of rotation.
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
       kind==='seam'?(seam<3?0xb0c9df:seam<6?0x61738b:(seam+u*.34)%13<2?0x2c2f49:r<.25?0x5e6074:0x434860):
       kind==='crag'?(seam<4?0x81995c:seam%16<3?0x484d64:0x7a7d89):
       kind==='bulkhead'?(dep<2?0xabc5d0:dep<5?0x213548:dep===5?0x86ced6:
         dep<8||dep>21?0x263448:dep===8?0x8da6b9:dep>19?0x475671:
         u<2?0x2b3e52:u===2?0x93aaba:u<6?0x596d83:dep>14&&dep<18&&u>9&&u<20?0x384859:0x6b8198):
       kind==='wall'?((k<2||(u+floor(dep/9)*6)%12===0||k===10)?0x354158:0x6e8194):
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
 // Sample light in world space, including the sea. Subdivide each tile so
 // shadows follow the viewer continuously and lamp falloff crosses tile edges.
 // Keep vertical faces on their owning tile, even at a fractional camera yaw.
 function lightMap(W,L,ox,oy,ids,heights,cells,cache,highest){
   const Y=Iso.Y;
   const N=5,r=(N-1)/2,canvas=canv(W,L),ctx=canvas.getContext('2d');
   const img=ctx.createImageData(W,L),pixels=new Uint32Array(img.data.buffer);
   const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
   const [a,b]=Iso.inverse(.5-ox,.5-oy);
   // Include snow peaks as well as the island's deepest tunnels.
   const span=max(128,ceil(highest*Y));
   const left=floor(N*(a+min(0,W*ex)+min(0,L*fx)-span*abs(fx)))-1;
   const top=floor(N*(b+min(0,W*ez)+min(0,L*fz)-span*abs(fz)))-1;
   const stride=ceil(N*(W*abs(ex)+(L+span*2)*abs(fx)))+4;
   const rows=ceil(N*(W*abs(ez)+(L+span*2)*abs(fz)))+4;
   const keys=new Uint32Array(W*L),alpha=new Uint32Array(stride*rows),used=[];
   for(let j=0,i=0;j<L;j++){
     let x=a+j*fx,z=b+j*fz;
     for(let k=0;k<W;k++,i++,x+=ex,z+=ez){
       const t=cells[ids[i]],h=t?heights[i]:-.57*Y;
       let u=round((x+h*fx)*N),v=round((z+h*fz)*N);
       if(t){
         u=max(t.x*N-r,min(t.x*N+r,u));
         v=max(t.z*N-r,min(t.z*N+r,v))
       }
       const key=keys[i]=(v-top)*stride+u-left;
       if(!alpha[key]){used.push(key);alpha[key]=1}
     }
   }
   let last;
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
       const samples=cache.values;
       for(const key of used){
         const u=key%stride+left,v=floor(key/stride)+top;
         const i=(v-cache.z)*cache.side+u-cache.x;
         const light=samples[i]||(samples[i]=1+round(255*sight.at(u/N,v/N)));
         alpha[key]=(256-light)<<24
       }
       for(let i=0;i<keys.length;i++)pixels[i]=alpha[keys[i]];
       ctx.putImageData(img,0,0);
       last=sight
     }
     target.drawImage(canvas,x,y)
   }
 }
 // A soft core, a finer split ray and a broad halo. The long axis runs
 // from the canopy to the sunlit patch, fading at both ends.
 let shaft;
 function lightShaft(){
   if(shaft)return shaft;
   shaft=canv(96,144);
   const ctx=shaft.getContext('2d'),img=ctx.createImageData(96,144);
   for(let j=0,i=0;j<144;j++)for(let k=0;k<96;k++,i+=4){
     const t=j/144,u=(k-48)/(27+18*t),fall=sin(Math.PI*t);
     const glow=Math.exp(-4*u*u),core=Math.exp(-36*u*u),split=Math.exp(-170*(u+.38)**2);
     img.data[i]=255;img.data[i+1]=215;img.data[i+2]=126;
     img.data[i+3]=255*fall*(.4*glow+.48*core+.25*split)
   }
   ctx.putImageData(img,0,0);
   return shaft
 }
 // Orthographic shadow map shared by the ground, trees and actors. Work
 // in the sun's projection, so a camera turn needs no new caster geometry.
 function sunlight(w,region,objects,cut){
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
   const map=Iso.buffer(W,L,true),{depth}=map;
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
   const trees=[],casters=[];
   function cast(key,x,z,y=0){
     if(x<x0-12||x>x1+12||z<z0-12||z>z1+12)return;
     casters.push({key,x,z,y})
   }
   for(const o of objects){
     const {x,z,kind:k,y=0}=o;
     if(o.gone||o.storey||o.room||y>cut||w.houseAt?.(x,z))continue;
     if(k==='pine'||k==='apple'||k==='bush'||k==='rock'){
       if(k==='pine'||k==='apple')trees.push(o);
       cast(Nature.modelKey(snow&&k==='pine'?'snowpine':k,World.variant(o)),x,z,y)
     }else if(k==='fence'||World.isHomeDoor(k)){
       cast(k+':'+(o.open?'open':'closed')+':'+Number(!!w.turned?.has(o)),x,z,y)
     }else if(k==='lamp'&&o.roadside){
       cast(o.broken?'prop:'+o.broken+':'+o.turn:snow?'prop:snowLamp':'prop:quayLamp',x,z,y)
     }else if(o.site||World.size[k]&&k!=='ore'&&k!=='dock'){
       cast(o.exterior||k,x,z,y)
     }
   }
   for(const car of w.vehicles||[])cast(car.key,car.x,car.z);
   for(const b of w.houses||[]){
     if(b.style==='liner'||b.x+b.w<x0-12||b.x-b.w>x1+12||b.z+b.d<z0-12||b.z-b.d>z1+12)continue;
     Buildings.street(b,snow,false,0,0,cast)
   }
   function advance(minute){
     // About one pixel of travel on a treetop. Keep geometry and buffers
     // between ticks, even when the player is standing perfectly still.
     const tick=round(minute/3)*3;
     if(sun?.minute===tick)return false;
     sun=Iso.sunAt(tick);
     depth.fill(-1e5);
     for(let i=1;i<topCount;i++){
       const {x,z,plane:h}=cells[i];
       if(!h)continue;
       const [u,v]=point(x-.5,z-.5,h);
       for(let j=round(v);j<round(v)+N;j++){
         for(let k=j*W+round(u),end=k+N;k<end;k++)if(depth[k]<h)depth[k]=h
       }
     }
     for(const {x,z,mx,mz,top,bottom} of walls){
       if(mx*sun.x+mz*sun.z<=0)continue;
       const a=(s,h)=>point(x+s*mz,z+s*mx,h/Y);
       map.face([a(-.5,top),a(.5,top),a(.5,bottom),a(-.5,bottom)],0,true)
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
     return (a+(b-a)*dx)*(1-dz)+(c+(d-c)*dx)*dz
   }
   // Recover each visible surface point from the same height buffer used
   // for picking. Preserve texel detail in both sun and cool sky fill.
   function expose(data,width,heights,ox,oy,x=0,z=0,y=0,model=false){
     const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1),unit=Iso.Y;
     const warm=sun.warmth*(snow?.24:1),contrast=model?.42:snow?.53:.68;
     for(let j=0,i=0;i<heights.length;j++){
       let wx=x+(.5-ox)*ex+(j+.5-oy)*fx,wz=z+(.5-ox)*ez+(j+.5-oy)*fz;
       for(let k=0;k<width;k++,i++,wx+=ex,wz+=ez){
         const sea=heights[i]===-128;
         if(sea&&model)continue;
         const h=sea?(w.home?0:-.57):heights[i]/unit;
         const shadow=shade(wx+h*unit*fx,wz+h*unit*fz,y+h);
         if(sea&&!shadow)continue;
         const direct=sea?0:warm*(1-shadow)*(model?.68:1),dark=(sea?.38:contrast)*shadow;
         const p=4*i,r=data[p],g=data[p+1],b=data[p+2];
         const light=direct*min(1,(r+g)/310)*min(1,max(.18,.5+(g-b)/138));
         data[p]=r+light*(255-r)*.52+dark*(19-r);
         data[p+1]=g+light*(195-g)*.16+dark*(23-g);
         data[p+2]=b+light*(68-b)*.18+dark*((snow?55:29)-b)
       }
     }
   }
   const sprites=new WeakMap();
   function drawModel(ctx,o,m,x,y,power){
     let cache=sprites.get(o);
     const angle=Iso.projection();
     if(!cache||cache.img.width!==m.canvas.width||cache.img.height!==m.canvas.height){
       const {width,height}=m.canvas,ctx=canv(width,height).getContext('2d');
       cache={ctx,img:ctx.createImageData(width,height)};
       sprites.set(o,cache)
     }
     if(cache.model!==m||cache.angle!==angle||cache.sun!==sun){
       const {img,ctx}=cache;
       new Uint32Array(img.data.buffer).set(m.pixels);
       expose(img.data,img.width,m.elevation,m.ox,m.oy,o.x,o.z,o.y||0,true);
       ctx.putImageData(img,0,0);cache.model=m;cache.angle=angle;cache.sun=sun
     }
     const a=ctx.globalAlpha;
     if(power<1)ctx.drawImage(m.canvas,x-m.ox,y-m.oy);
     ctx.globalAlpha=a*power;
     ctx.drawImage(cache.ctx.canvas,x-m.ox,y-m.oy);
     ctx.globalAlpha=a
   }
   // Project the articulated pose before terrain clipping. The depth
   // channel separates vertical rise from motion towards the viewer.
   const radius=96,stride=2*radius;
   const ink=canv(stride,stride).getContext('2d'),pose=ink.createImageData(stride,stride);
   const silhouette=new Uint32Array(pose.data.buffer);
   function actor(ctx,mask,o,worldU,worldV,x,y,feet,lift,power,clip){
     return (pixels,depth,size,cx,cy,unit,tilt,flat)=>{
       const [dx,dy]=project(sun.x,sun.z),[ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
       let left=radius,right=-radius,top=radius,bottom=-radius;
       silhouette.fill(0);
       for(let j=0,n=0;j<size;j++)for(let i=0;i<size;i++,n++){
         if(!pixels[n]||depth[n]<-999)continue;
         const rise=flat*(tilt*depth[n]*unit+flat*(cy-j-.5)),h=lift+max(0,rise/Iso.Y);
         const a=i-cx+.5,b=j-cy+.5+rise;
         const shadow=shade(o.x+a*ex+b*fx,o.z+a*ez+b*fz,feet+h);
         const c=pixels[n],warm=sun.warmth*power*(1-shadow),k=1-.28*power*shadow;
         const r=min(255,(c&255)*(k+.09*warm)+7*warm);
         const g=min(255,(c>>8&255)*(k+.03*warm)+3*warm);
         pixels[n]=(c&0xff000000)|((c>>16&255)*(k-.06*warm)<<16)|(g<<8)|r;
         if(shadow>.5)continue;
         const u=floor(a+dx*h),v=floor(b+dy*h);
         if(u<1-radius||u>=radius-1||v<1-radius||v>=radius-1)continue;
         const p=(v+radius)*stride+u+radius;
         silhouette[p]=silhouette[p+1]=silhouette[p+stride]=silhouette[p+stride+1]=0xff212017;
         left=min(left,u);right=max(right,u+2);top=min(top,v);bottom=max(bottom,v+2)
       }
       if(right>left){
         const w=right-left,h=bottom-top,a=ctx.globalAlpha;
         ink.putImageData(pose,0,0,left+radius,top+radius,w,h);
         ctx.globalAlpha=a*power*(snow?.43:.56);
         mask.paint(ctx,worldU,worldV,x,y,feet,max(-left,right),-top,bottom,
           ()=>ctx.drawImage(ink.canvas,left+radius,top+radius,w,h,x+left,y+top,w,h),null,true);
         ctx.globalAlpha=a
       }
       clip?.(pixels,depth,size,cx,cy,unit,tilt,flat)
     }
   }
   // Look for gaps beside actual crowns. Only clear rays reaching land
   // make a shaft, and denser groves catch more of the scattered light.
   const gaps=[];
   for(const tree of trees){
     const {x,z}=tree,seed=H(x*10,z*10,95);
     let density=0;
     for(const t of trees)density+=max(0,1-((t.x-x)**2+(t.z-z)**2)/25);
     if(density<1.5)continue;
     gaps.push({tree,seed,side:seed>.5?1:-1,power:min(1,density*.17)})
   }
   let air,glow;
   function scatter(lit,ox,oy){
     const {width,height,data}=lit;
     if(air?.width!==width||air.height!==height){
       air=canv(width,height);
       glow=canv(ceil(width/16),ceil(height/16)).getContext('2d')
     }
     const ctx=air.getContext('2d'),[dx,dy]=project(sun.x,sun.z,-1),len=Math.hypot(dx,dy);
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
     ctx.save();
     const dist=Math.hypot(sun.x,sun.z);
     for(const {tree,seed,side,power} of gaps){
       const offset=side*(1.14+seed*.54)/dist;
       const a=tree.x+sun.x*1.75+sun.z*offset,b=tree.z+sun.z*1.75-sun.x*offset;
       const cell=w.home?w.byCell[key(round(a),round(b))]:w.tile(round(a),round(b));
       if(!cell||cell.house||cell.room||cell.kind==='mine')continue;
       const [u,v]=project(a,b,cell.y),x=u+ox,y=v+oy;
       if(x<-340||x>width+340||y<-145||y>height+300)continue;
       const clear=1-shade(a,b,cell.y);
       if(!clear)continue;
       const r=side*(.77+seed*.94),span=4.6+seed*2.8;
       ctx.globalAlpha=power*clear*(snow?.19:.57)*min(1,len/29);
       ctx.setTransform(dy*r/len,-dx*r/len,dx*span/144,dy*span/144,x,y);
       ctx.drawImage(lightShaft(),-48,-114)
     }
     ctx.restore();
     return air
   }
   return {advance,expose,drawModel,actor,scatter}
 }
 // One mutable screen buffer per world. A small border lets the camera
 // track the player without redrawing the terrain until it reaches an edge.
 function bake(w,s,cut,held,dynamic=true){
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
   const sea=shore(w,snow),{SEA}=sea,atlas=w.home?null:new Map();
   const patches=new Map(),damage=snow||w.map?.id==='tideport'?fractures(w):null;
   let region=w.home?textures(w,cut,s):null,anchorX,anchorZ,reach;
   const canvas=canv(1,1),shadow=canv(1,1),ctx=canvas.getContext('2d',{willReadFrequently:true}),sc=shadow.getContext('2d');
   let W=0,L=0,ox=0,oy=0,img,pixels,ids,heights,turn=-1,lighting,sun,exposed=false;
   const out={canvas,dynamic,foam:[],shimmer:[],objects:w.objects,at,update,darken,daylight};
   const buf={canvas},cache={};
   let effects=sea.effects;
   function daylight(target,left,top,power,minute){
     sun??=sunlight(w,region,out.objects,cut);
     if(!sun)return;
     if(sun.advance(minute)||!exposed){
       const lit=ctx.getImageData(0,0,W,L);
       sun.expose(lit.data,W,heights,ox,oy);
       sc.putImageData(lit,0,0);
       sun.air=sun.scatter(lit,ox,oy);
       exposed=true
     }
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
   function update(left,top,width,height,house=null,viewer,sight){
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
     const here=w.map?.mine&&viewer&&w.tile(round(viewer.x),round(viewer.z));
     const mine=here?.kind==='mine'?here:null;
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
       W=canvas.width=shadow.width=sw;L=canvas.height=shadow.height=sh;
       sc.imageSmoothingEnabled=ctx.imageSmoothingEnabled=false;
       img=ctx.createImageData(W,L);pixels=new Uint32Array(img.data.buffer);
       ids=new Uint16Array(W*L);heights=buf.heights=new Int16Array(W*L);
       if(w.levels)buf.tops=new Int16Array(ceil(W/16)*ceil(L/16));
     }else if(turn===view&&abs(left+pad-ox)<pad&&abs(top+pad-oy)<pad)return;
     turn=view;lighting=null;exposed=false;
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
     const {cells,highest,deco,walls}=region;
     ids.fill(0);heights.fill(-128);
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
     const seaV=.5-oy-(w.home?0:.57*Y);
     const startX=((.5-ox)*ex+seaV*fx-sea.x0)*SEA;
     const startZ=((.5-ox)*ez+seaV*fz-sea.z0)*SEA;
     const stepx=ex*SEA,stepz=ez*SEA;
     for(let j=0,i=0;j<L;j++){
       let u=startX+j*fx*SEA,v=startZ+j*fz*SEA;
       for(let k=0;k<W;k++,i++,u+=stepx,v+=stepz){
         pixels[i]=u>=0&&v>=0&&u<sea.W&&v<sea.L?sea.color[(v|0)*sea.W+(u|0)]:sea.deep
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
       if(!tex){
         const id=x+z*65536;
         tex=patches.get(id);
         if(!tex){
           if(patches.size>=3072)patches.delete(patches.keys().next().value);
           tex=fieldTexture(w,cell,damage);
           patches.set(id,tex)
         }
       }
       const endY=min(L,ceil(v+ty+1e-7));
       for(let j=max(0,ceil(v-ty-1e-7));j<endY;j++){
         const dy=j-v,cx=u-fx*dy*sx,cz=u-fz*dy*sz;
         const x0=max(0,ceil(max(cx-rx,cz-rz)-1e-7)),end=min(W,ceil(min(cx+rx,cz+rz)+1e-7));
         let a=((x0-u)*ex+dy*fx+.5)*T,b=((x0-u)*ez+dy*fz+.5)*T;
         for(let k=x0,i=j*W+x0;k<end;k++,i++,a+=ex*T,b+=ez*T){
           if(heights[i]>lift)continue;
           const pixel=tex[min(T-1,b|0)*T+min(T-1,a|0)];
           if(!pixel)continue;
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
       const insideY=floorTiles?.get(key(x+mx*.5,z+mz*.5));
       const bias=insideY!=null&&face.level>insideY?floorBias(insideY):0;
       const dx=mx?bx:ax,dy=mx?by:ay;
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-.5;
       const x0=max(0,ceil(u-abs(dx)*.5-1e-7)),end=min(W,ceil(u+abs(dx)*.5+1e-7));
       if(x0>=end||v+abs(dy)*.5<bottom||v-abs(dy)*.5>=L+top)continue;
       const tex=strip(kind==='wall'&&w.theme==='lab'?'bulkhead':kind,mx>0?.77:mx<0?.95:mz>0?1:.84);
       for(let k=x0;k<end;k++){
         const t=(k-u)/dx,y=v+dy*t,src=min(T-1,((t+.5)*T)|0);
         const start=max(0,ceil(y-top-1e-7)),endY=min(L,ceil(y-bottom+1e-7));
         for(let j=start,i=start*W+k;j<endY;j++,i+=W){
           const h=round(y-j)+bias;
           if(heights[i]>=h)continue;
           pixels[i]=tex[(((top-y+j)/heightRatio)|0)*T+src];heights[i]=h;ids[i]=id
         }
       }
     }
     // Restore physical heights before lighting and sprite depth tests.
     if(floorTiles)for(let i=0;i<heights.length;i++){
       if(heights[i]>priority/2)heights[i]-=round(heights[i]/priority)*priority;
       else if(!ids[i])heights[i]=-128
     }
     // Bake the visible walls into the same height buffer as the terrain.
     // This also clips walking feet, arrows and cursor targets at the correct
     // depth on a diagonal, independently of sprite sorting.
     let peak=highest,faded=false,section=false;
     const focusX=viewer?ox+ax*viewer.x+bx*viewer.z:0,focusY=viewer?oy+ay*viewer.x+by*viewer.z-14:0;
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
       const m=Iso.model(key),stride=m.canvas.width;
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
           pixels[dest]=m.pixels[src];heights[dest]=h
         }
       }
       peak=max(peak,13)
     }
     for(const o of out.objects){
       if(o.embedded)structure('prop:'+o.model,o.x,o.z);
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
       structure(car.key+state,car.x,car.z)
     }
     if(w.map?.liner)Buildings.hull(w.map.liner,structure);
     for(const b of w.houses||[]){
       const u=ax*b.x+bx*b.z+ox,v=ay*b.x+by*b.z+oy;
       const margin=b.style==='liner'?4:1;
       const rx=abs(ax)*(b.w+margin)+abs(bx)*(b.d+margin),ry=abs(ay)*(b.w+margin)+abs(by)*(b.d+margin);
       if(u+rx<0||u-rx>W||v+ry<0||v-ry>L+260)continue;
       faded=foreground.has(b);
       Buildings.street(b,snow,b===house,vx,vz,structure)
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
           heights.fill(-128);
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
       const u=round(e.x*ax+e.z*bx),v=round(e.x*ay+e.z*by+Y*.57);
       if(shipStep<0||u+ox<0||u+ox>=W||v+oy<0||v+oy>=L||heights[(v+oy)*W+u+ox]!==-128)continue;
       if(e.d<17)foam.push([u,v,e.d]);else shimmer.push([u,v,e.r])
     }
     // Short contact shadows remain under diffuse skylight and at night.
     sc.clearRect(0,0,W,L);
     for(const o of out.objects){
       if(o.y>cut||o.gone||o.storey||shipStep<0||floorTiles&&sight&&!sight.inLayer(o))continue;
       const u=round(ax*o.x+bx*o.z)+ox,v=round(ay*o.x+by*o.z-(o.y||0)*Y)+oy;
       if(u<-95||u>W+65||v<-45||v>L+45)continue;
       const k=o.kind,dims=World.size[k];
       if(!dims&&k!=='container')continue;
       const [a,b]=o.site?[3,3]:dims||[.9,.9];
       const width=round(Math.hypot(ax*a,bx*b)*.5),height=max(3,round(Math.hypot(ay*a,by*b)*.5));
       const tree=k==='pine'||k==='apple';
       const tall=!dynamic&&(tree||o.site||w.theme!=='lab'&&['cabin','factory','greenhouse','tower','workshop','lamp','gym','alchemy','smithy','blastFurnace','enchant','market','armsMarket','supplyMarket'].includes(k));
       mask.paint(sc,u-ox,v-oy,u,v,o.y||0,tall?89:width+5,tall?38:height+2,tall?42:height+3,()=>{
         if(tall){
           sc.save();sc.translate(u,v);
           if(tree){
             const key=Nature.treeKey(snow&&k==='pine'?'snowpine':k,World.variant(o));
             const m=Iso.treeShadow(key),a=m.scale;
             sc.transform(ax/a,ay/a,bx/a,by/a,0,0);
             sc.drawImage(m.canvas,-m.ox,-m.oy)
           }else{
             sc.transform(1,0,-.5,-.18,0,0);
             Iso.draw(sc,o.broken?'prop:'+o.broken+':'+o.turn:k,0,0)
           }
           sc.restore()
         }
         ellipse(sc,dynamic?u:u+3,v+1,width,height,'#112f47')
       },null,true)
     }
     sc.globalCompositeOperation='source-in';sc.fillStyle=snow?'#132b58':'#123741';sc.fillRect(0,0,W,L);
     sc.globalCompositeOperation='source-over';
     ctx.globalAlpha=snow?.32:.29;ctx.drawImage(shadow,0,0);ctx.globalAlpha=1;
     for(const d of deco){
       if(shipStep<0)break;
       if(floorTiles&&sight&&!sight.inLayer(d))continue;
       const u=round(ax*d.x+bx*d.z),v=round(ay*d.x+by*d.z-d.y*Y);
       if(u+ox<-16||u+ox>=W+16||v+oy<-8||v+oy>=L+20)continue;
       mask.paint(ctx,u,v,u+ox,v+oy,d.y,16,20,8,()=>Nature.draw(ctx,d.kind,u+ox,v+oy,d.v,d.scale))
     }
   }
   function at(u,v){
     const x=floor(u+ox),y=floor(v+oy);
     if(x<0||x>=W||y<0||y>=L)return null;
     return region.cells[ids[x+y*W]]
   }
   return out
 }
 return {bake,surface,silhouette}
})();
