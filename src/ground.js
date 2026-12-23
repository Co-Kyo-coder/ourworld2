// Block tops, vertical sides and models share a height buffer for picking
// and occlusion. Expeditions only prepare the region around the viewer.
window.Ground=(()=>{
 const {hash:H,canv,pix,project,ellipse}=Iso, {key}=World;
 const {abs,round,floor,min,max,sin,cos}=Math;
 const grass=[0x78ac47,0x85b94d,0x8fc350,0x98c954,0x9fcf5c,0xa5d45b,0xafd966,0xbadc68];
 const ice=[0xbecfe6,0xc9d9ed,0xd6e5f5,0xdeedfb,0xe4f2ff,0xeaf6ff,0xeff9ff,0xf6fdff];
 const packed=[0x8da6c8,0x9fb8d6,0xaac2dd,0xb1c9e3,0xb7cde7,0xbdd3eb,0xc4d9ef,0xcfe1f5];
 const earth=[0xb97d44,0xce9651,0xdca75d,0xe4b264,0xeab96b,0xedc277,0xf1cb81,0xf7d680];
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
   function paint(ctx,u,v,x,y,feet,r,up,down,draw,model=null,flat=false){
     const level=round(feet*Iso.Y);
     if(peak<=level)return draw();
     const U=round(u)+ox,V=round(v)+oy;
     if(tops&&!overlaps(U,V,r,up,down,level))return draw();
     let clipped=false;
     const x0=max(-r,-U),x1=min(r,W-U);
     const y0=max(-up,-V,model||flat?-up:level-peak);
     for(let j=y0;j<min(down,H-V);j++){
       const row=U+(V+j)*W,plane=flat?0:max(0,-j);
       const meshRow=model?(model.oy+j)*model.canvas.width+model.ox:0;
       let start;
       for(let i=x0;i<=x1;i++){
         let hidden=false;
         if(i<x1&&heights[row+i]>level){
           const m=model?model.elevation[meshRow+i]:-128;
           hidden=heights[row+i]>level+(m===-128?plane:max(0,m))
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
   // The local character renderer already has a per-pixel joint depth buffer.
   // Convert its visible points to the same height units used by the terrain.
   function actor(u,v,feet,hero){
     const level=round(feet*Iso.Y);
     if(peak<=level)return null;
     return (pixels,depth,size,cx,cy,unit,tilt,flat)=>{
       let occluded=0,solid=0;
       const left=ox+u-cx,top=oy+v-cy;
       for(let j=0,n=0;j<size;j++){
         const row=left+(top+j)*W;
         for(let i=0;i<size;i++,n++){
           if(!pixels[n])continue;
           solid++;
           const h=heights[row+i];
           if(h<=level)continue;
           // The one-pixel outline follows the nearest adjacent surface, so
           // the edge of a hidden blade cannot float on top of the wall.
           const d=depth[n]<-999?max(depth[n+1],depth[n-1],depth[n+size],depth[n-size]):depth[n];
           const rise=flat*(tilt*d*unit+flat*(cy-j-.5));
           if(h>level+max(0,rise)+.55){
             occluded++;
             pixels[n]=hero?1:0
           }
         }
       }
       // Reserve a faint, single-colour silhouette for a mostly hidden player.
       if(hero&&occluded){
         const show=occluded>=solid*.64;
         for(let i=0;i<pixels.length;i++)if(pixels[i]===1){
           const edge=!pixels[i+1]||!pixels[i-1]||!pixels[i+size]||!pixels[i-size];
           pixels[i]=show?(edge?0xb8fffde8:0x39ffebb0):0
         }
       }
     }
   }
   return {paint,actor,covers}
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
     const r=H(x>>1,z>>1),d=dist[i]*6.1/SEA;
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
 const fieldKinds=new Set(['grass','snow','path','snowpath','glacier','crag']);
 const weights=Array.from({length:T},(_,i)=>{
   const t=(i+.5)/T;
   return [.5*(1-t)**2,.5+t*(1-t),.5*t*t]
 });
 function roadSamples(w,x,z,y){
   function road(i,j){
     const t=w.home?w.byCell[key(i,j)]:w.tile(i,j);
     return t?.y===y&&(t.kind==='snowpath'||t.kind==='path'||t.kind==='bridge')?1:0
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
 function fieldTexture(w,cell){
   const {x,z,y,kind}=cell,tex=new Uint32Array(T*T),noise={};
   const rock=kind==='glacier'||kind==='crag',snow=w.theme==='snow';
   const base=snow?ice:grass,path=snow?packed:earth;
   const road=rock?null:roadSamples(w,x,z,y);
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
       const tone=band*.85+(fine-.5)*1.4+(rn-.5)*.9;
       let col=base[r<.018?0:max(1,min(7,floor(4.2+tone)))];
       if(shore){
         const n=shore[abs(dx)>abs(dz)?(dx>0?0:1):(dz>0?2:3)],t=.5-max(abs(dx),abs(dz));
         if(!n&&t<.055)col=0x628f45;
         if(n?.kind==='sand'&&t<.04+rn*.1+band*.03)col=0xffe5a1
       }
       if(coverage>.04){
         const jitter=band*.036+(fine-.5)*.14+(rn-.5)*.11+(r-.5)*.09;
         const wear=coverage+jitter;
         const lane=path[r<.026?0:max(1,min(7,floor(4.3+tone*.8+(r-.5)*.8)))];
         col=blend(col,lane,snow?(wear-.23)/.5:(wear-.3)/.4)
       }
       tex[i]=pix(col)
     }
   }
   return tex
 }
 function textures(w,cut,s,tiles=w.tiles,atlas=null,objects=w.objects){
   const cave=cut<10,feet=cut-2,cells=[null],deco=[],walls=[],snow=w.theme==='snow';
   const grove=new Set(),clear=new Set(),noise={};
   for(const o of objects){
     const tree=o.kind==='pine'||o.kind==='apple',x=round(o.x),z=round(o.z);
     const range=tree?2:w.home?1:o.loot||o.kind==='exit'?1:0;
     for(let i=x-range;i<=x+range;i++)for(let j=z-range;j<=z+range;j++){
       const t=w.home?w.byCell[key(i,j)]:w.tile(i,j);
       if(!t)continue;
       if(tree&&(x!==i||z!==j))grove.add(t);
       else if(!w.home||World.overlaps(i,j,'tile',o))clear.add(t)
     }
   }
   const compress=h=>h==null||!cave?h:feet+max(-.4,min(.38,(h-feet)*.28));
   let highest=-Infinity;
   for(const tile of tiles){
     let {x,z,kind}=tile,actual=w.visible(x,z,cut),y=compress(actual);if(y==null)continue;
     highest=max(highest,y);
     if(cave)kind=actual>feet?'ceiling':'tunnel';else if(y<0||y<tile.y)kind='rock';
     const soil=w.home?s.plots[key(x,z)]:null;
     if(soil&&soil.y===y)kind=soil.water?'wet':'dirt';
     const id=cells.length;
     const edge=[];
     let mask=0;
     for(const [mx,mz] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const adj=compress(w.visible(x+mx,z+mz,cut))??min(-.57,y-.56);
       const neighbour=w.home?w.byCell[key(x+mx,z+mz)]:w.tile(x+mx,z+mz);
       const n=neighbour?.kind||'sea';
       edge.push(n);
       if(kind==='rug'||kind==='wall'||kind==='bridge')mask=mask*2+(n===kind?0:1);
       if(adj<y)walls.push({x:x+mx*.5,z:z+mz*.5,mx,mz,top:y*Y,bottom:adj*Y,id,kind})
     }
     // Man-made materials can reuse tiles. Continuous surfaces are
     // sampled only when they actually intersect the viewport.
     let tex=null;
     if(!fieldKinds.has(kind)){
       const tag=w.theme==='lab'||kind==='iceLake'||kind==='quaypath'?tile:atlas&&kind+(kind==='rug'?tile.room?.role:'')+':'+mask+':'+floor(H(x,z,19)*(mask?3:24));
       tex=atlas?.get(tag);
       if(!tex){
         tex=new Uint32Array(T*T);
         for(let j=0,i=0;j<T;j++)for(let k=0;k<T;k++)tex[i++]=sample((k+.5)/T-.5,(j+.5)/T-.5);
         atlas?.set(tag,tex)
       }
     }
     cells.push({x,z,y:actual,plane:y,kind,tex,id});
     function sample(dx,dz){
       const {r,rn,fine,band}=surfaceNoise(noise,x+dx,z+dz,y);
       const edgeDir=abs(dx)>abs(dz)?(dx>0?0:1):(dz>0?2:3);
       const t=.5-max(abs(dx),abs(dz)),n=edge[edgeDir];
       const k=kind;
       switch(k){
         case 'wet':case 'dirt':{
           let wet=k==='wet',furrow=abs((dz+.5)*4%1-.5);
           return pix(t<.058?(wet?0x593636:0x985838):furrow<.14?(wet?0x663e34:0xa96a3f):r<.12?(wet?0x90533a:0xd6975e):wet?0x754237:0xc6804c)
         }
         case 'ceiling':{
           let metal=H(x,z,feet+1)>.76&&Math.hypot(dx+.1,dz-.13)<.18;
           return pix(metal?(rn<.42?0x415f79:r<.18?0xd6e8fa:0x77aabe):t<.03?0x42415d:band+rn<-.2?0x575672:fine<.3?0x77718a:0x67647e)
         }
         case 'tunnel':return pix(r<.08?0x958486:rn<.1?0xc7ae93:band<-.18?0xe4bb87:0xeecf99);
         case 'rock':return pix(r<.07?0x676782:band<-.7?0x8a8794:rn<.18?0xb0a6a2:0x99939c);
         case 'bridge':return pix((dz+.5)*4%1<.11?0x694738:abs(dx)>.42&&n!=='bridge'?0xffce7b:r<.1?0xc98c50:0xe0aa67);
         case 'clinicEdge':case 'clinicTile':case 'hallTile':{
           const tile=min(t,abs(dx),abs(dz));
           if(tile<.022)return pix(k==='hallTile'?0x677778:0x669894);
           if(k==='clinicEdge')return pix(abs(dx)<.23?0x47a19a:0xb9d8ca);
           const dark=(dx<0)!==(dz<0);
           return pix(k==='hallTile'?dark?0x8a9b95:0x9bacab:dark?0xb7d8d2:0xcce6d8)
         }
         case 'curb':return pix(t<.08?0x505e61:floor((dx+dz+1)*3)%2?0x37495a:0xe6ae50);
         case 'carpet':return pix(abs(dz)>.41?0xe3b879:abs(abs(dx)+abs(dz)-.45)<.05?0xb65e4d:0x963f45);
         case 'iceLake':{
           const fracture=abs(sin(x*.96+dx+sin(z+dz)*.32+(z+dz)*.57));
           return pix(fracture<.025?0xe0fafa:band>.35?0x93d4e1:rn<.18?0x9cdeea:0x79b9d5)
         }
         case 'quaypath':{
           const seam=min(abs((x+dx+.5)%3),abs((z+dz+.5)%2));
           return pix(seam<.04?0x485d61:seam<.08?0xa6a991:band<-.6?0x657b68:r<.12?0x738689:rn<.14?0x849396:0x889994)
         }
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

     }
     if(kind==='grass'||kind==='snow'||kind==='sand'){
       const n=H(x,z,455);
       // Fixed world seeds make the same fallen bough reappear after a
       // chunk reload. These sprites never enter collision or network lists.
       if(!tile.porch&&!clear.has(tile)){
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
   return {cells,highest,deco,walls}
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
       kind==='crag'?(seam<4?0x81995c:seam%16<3?0x484d64:0x7a7d89):
       kind==='bulkhead'?(dep<2?0xabc5d0:dep<5?0x213548:dep===5?0x86ced6:
         dep<8||dep>21?0x263448:dep===8?0x8da6b9:dep>19?0x475671:
         u<2?0x2b3e52:u===2?0x93aaba:u<6?0x596d83:dep>14&&dep<18&&u>9&&u<20?0x384859:0x6b8198):
       kind==='wall'?((k<2||(u+floor(dep/9)*6)%12===0||k===10)?0x354158:0x6e8194):
       kind==='planks'||kind==='foundation'?(k<3?0xd49d5f:0x64403b):
       kind==='bridge'?0x905637:kind==='sand'?(k<3?0xf5d493:0xcc9157):
       kind==='snow'||kind==='snowpath'?(dep<3?0xd6ecfb:dep<8?0x9dbfe1:0x6f90b6):
       kind==='rock'||kind==='ceiling'||dep>19?(r<.2?0x505371:0x69657f):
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
 // One mutable screen buffer per world. A small border lets the camera
 // track the player without redrawing the terrain until it reaches an edge.
 function bake(w,s,cut,held){
   // The carried prop is absent from the display, never from the saved island.
   if(held&&w.home){
     const old=w;
     if(held.kind==='block'){
       const col=w.get(held.x,held.z)||[];
       w={...old,visible:(x,z,h)=>old.visible(x,z,x===held.x&&z===held.z?min(h,held.y-1):h)};
       if(col.length===1)w.tiles=old.tiles.filter(t=>t.x!==held.x||t.z!==held.z)
     }else w={...old,objects:old.objects.filter(o=>o.kind!==held.kind||o.x!==held.x||o.z!==held.z)}
   }
   const snow=w.theme==='snow',cave=cut<10,feet=cut-2;
   const sea=shore(w,snow),{SEA}=sea,atlas=w.home?null:new Map();
   const patches=new Map();
   let region=w.home?textures(w,cut,s):null,anchorX,anchorZ,reach;
   const canvas=canv(1,1),shadow=canv(1,1),ctx=canvas.getContext('2d'),sc=shadow.getContext('2d');
   let W=0,L=0,ox=0,oy=0,img,pixels,ids,heights,turn=-1,lighting;
   const out={canvas,foam:[],shimmer:[],objects:w.objects,at,update,darken};
   const buf={canvas},cache={};
   let effects=sea.effects;
   function darken(target,sight,left,top){
     if(sight.full||!w.home&&sight.brightArea(reach+ceil(Math.hypot(anchorX-sight.px,anchorZ-sight.pz))))return;
     lighting??=lightMap(W,L,ox,oy,ids,heights,region.cells,cache,region.highest);
     lighting(target,sight,left-ox,top-oy)
   }
   function update(left,top,width,height){
     const pad=24,sw=width+pad*2,sh=height+pad*2;
     const heightRatio=Iso.Y/19.5,Y=Iso.Y,view=Iso.projection();
     if(sw!==W||sh!==L){
       W=canvas.width=shadow.width=sw;L=canvas.height=shadow.height=sh;
       sc.imageSmoothingEnabled=ctx.imageSmoothingEnabled=false;
       img=ctx.createImageData(W,L);pixels=new Uint32Array(img.data.buffer);
       ids=new Uint16Array(W*L);heights=buf.heights=new Int16Array(W*L);
       if(w.levels)buf.tops=new Int16Array(ceil(W/16)*ceil(L/16));
     }else if(turn===view&&abs(left+pad-ox)<pad&&abs(top+pad-oy)<pad)return;
     turn=view;lighting=null;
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
         region=textures(w,cut,s,tiles,atlas,props);
         out.objects=props.filter(inside);
         if(sea.nearby)effects=sea.nearby(x,z,reach)
       }
     }
     const {cells,highest,deco,walls}=region;
     ids.fill(0);heights.fill(-128);
     const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
     const [ax,ay]=project(1,0),[bx,by]=project(0,1);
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
     for(let n=1;n<cells.length;n++){
       const cell=cells[n],{x,z,plane}=cell,lift=round(plane*Y);
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-plane*Y-.5;
       if(u+tx<0||u-tx>=W||v+ty<0||v-ty>=L)continue;
       let tex=cell.tex;
       if(!tex){
         const id=x+z*65536;
         tex=patches.get(id);
         if(!tex){
           if(patches.size>=3072)patches.delete(patches.keys().next().value);
           tex=fieldTexture(w,cell);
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
           heights[i]=lift;ids[i]=n;
           pixels[i]=tex[min(T-1,b|0)*T+min(T-1,a|0)]
         }
       }
     }
     // A vertical face projects to one continuous span per screen column.
     const [vx,vz]=Iso.world(10/22,1);
     for(const face of walls){
       const {x,z,mx,mz,id,kind}=face;
       const top=face.top*heightRatio,bottom=face.bottom*heightRatio;
       if(mx*vx+mz*vz<=1e-8)continue;
       const dx=mx?bx:ax,dy=mx?by:ay;
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-.5;
       const x0=max(0,ceil(u-abs(dx)*.5-1e-7)),end=min(W,ceil(u+abs(dx)*.5+1e-7));
       if(x0>=end||v+abs(dy)*.5<bottom||v-abs(dy)*.5>=L+top)continue;
       const tex=strip(kind==='wall'&&w.theme==='lab'?'bulkhead':kind,mx>0?.77:mx<0?.95:mz>0?1:.84);
       for(let k=x0;k<end;k++){
         const t=(k-u)/dx,y=v+dy*t,src=min(T-1,((t+.5)*T)|0);
         const start=max(0,ceil(y-top-1e-7)),endY=min(L,ceil(y-bottom+1e-7));
         for(let j=start,i=start*W+k;j<endY;j++,i+=W){
           const h=round(y-j);
           if(heights[i]>=h)continue;
           pixels[i]=tex[(((top-y+j)/heightRatio)|0)*T+src];heights[i]=h;ids[i]=id
         }
       }
     }
     ctx.putImageData(img,0,0);
     const mask=out.mask=surface(buf,ox,oy,highest);
     const {foam,shimmer}=out;
     foam.length=shimmer.length=0;
     for(const e of effects){
       const u=round(e.x*ax+e.z*bx),v=round(e.x*ay+e.z*by+Y*.57);
       if(u+ox<0||u+ox>=W||v+oy<0||v+oy>=L||ids[(v+oy)*W+u+ox])continue;
       if(e.d<17)foam.push([u,v,e.d]);else shimmer.push([u,v,e.r])
     }
     sc.clearRect(0,0,W,L);
     for(const o of out.objects){
       if(o.y>cut||o.gone||cave&&o.y>feet)continue;
       const u=round(ax*o.x+bx*o.z)+ox,v=round(ay*o.x+by*o.z-(o.y||0)*Y)+oy;
       if(u<-95||u>W+65||v<-45||v>L+45)continue;
       const k=o.kind,dims=World.size[k];
       if(!dims&&k!=='crate')continue;
       const tree=k==='pine'||k==='apple',tall=tree||o.site||w.theme!=='lab'&&['cabin','factory','greenhouse','tower','workshop','lamp','gym','alchemy','smithy','blastFurnace','enchant','market','armsMarket','supplyMarket'].includes(k);
       const [a,b]=o.site?[3,3]:dims||[.9,.9];
       const width=round(Math.hypot(ax*a,bx*b)*.5),height=max(3,round(Math.hypot(ay*a,by*b)*.5));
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
             Iso.draw(sc,k,0,0)
           }
           sc.restore()
         }
         ellipse(sc,u+3,v+1,width,height,'#112f47')
       },null,true)
     }
     sc.globalCompositeOperation='source-in';sc.fillStyle=snow?'#132b58':'#123741';sc.fillRect(0,0,W,L);
     sc.globalCompositeOperation='source-over';
     ctx.globalAlpha=snow?.32:.29;ctx.drawImage(shadow,0,0);ctx.globalAlpha=1;
     for(const d of deco){
       const u=round(ax*d.x+bx*d.z),v=round(ay*d.x+by*d.z-d.y*Y);
       if(u+ox<-16||u+ox>=W+16||v+oy<-8||v+oy>=L+20)continue;
       mask.paint(ctx,u,v,u+ox,v+oy,d.y,16,20,8,()=>Nature.draw(ctx,d.kind,u+ox,v+oy,d.v))
     }
   }
   function at(u,v){
     const x=floor(u+ox),y=floor(v+oy);
     if(x<0||x>=W||y<0||y>=L)return null;
     return region.cells[ids[x+y*W]]
   }
   return out
 }
 return {bake,surface}
})();
