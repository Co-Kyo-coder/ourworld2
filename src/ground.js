// Per-pixel voxel surfaces, shoreline distance field and projected contact shadows.
window.Ground=(()=>{
 const {hash:H,canv,pix,project,ellipse}=Iso, {key}=World;
 const {abs,round,floor,min,max,sin,cos}=Math;
 const grass=[0x85be50,0x93c852,0x9fcf5c,0x94c950,0xb0d969,0x9dcc55,0xa4d65b,0xbadc68];
 const ice=[0xbecfe6,0xc9d9ed,0xd6e5f5,0xdeedfb,0xe4f2ff,0xeaf6ff,0xe8f4ff,0xf6fdff];
 // Clip only the covered spans of an image. The projected feet give a
 // vertical plane for foliage. Buildings and characters supply surface depth.
 function surface(buf,ox,oy,highest){
   const heights=buf.heights||Iso.elevations(buf,ox,oy),W=buf.canvas.width,H=buf.canvas.height;
   const peak=round(highest*Iso.Y);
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
             ctx.save();ctx.beginPath();ctx.rect(0,0,ctx.canvas.width,ctx.canvas.height);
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
 const T=24,SEA=10,Y=Iso.Y,ceil=Math.ceil;
 function shore(w,snow){
   const xs=w.tiles.map(t=>t.x),zs=w.tiles.map(t=>t.z);
   const x0=min(...xs)-7.5,z0=min(...zs)-7.5;
   const W=round((max(...xs)-x0+7.5)*SEA),L=round((max(...zs)-z0+7.5)*SEA);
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
     const r=H(x>>1,z>>1),d=dist[i]*.61;
     const v=d+.55*min(d,6)*(sin(x*.24+z*.31)+.6*cos(z*.67-x*.16)+r-.4);
     let l=v<2?0:v<6?1:v<14?2:v<24?3:v<43?4:v<76?5:6;
     if(d>30){
       const n=sin(z*.1+x*.058)+sin(z*.21-x*.081)+.6*cos(x*.13+z*.19)+r*.7;
       const fade=max(0,1-min(x,z,W-1-x,L-1-z)/25);
       if(n>1.52+fade*2)l--;if(n<-.95)l++
     }
     color[i]=water[min(6,max(0,l))];
     if(dist[i]&&(d<17||H(x,z)<.006))effects.push({x:x0+(x+.5)/SEA,z:z0+(z+.5)/SEA,d,r})
   }
   return {W,L,x0,z0,color,effects,deep:water[6]}
 }
 function textures(w,cut,s){
   const cave=cut<10,feet=cut-2,cells=[null],deco=[],walls=[],snow=w.theme==='snow';
   const compress=h=>h==null||!cave?h:feet+max(-.4,min(.38,(h-feet)*.28));
   let highest=-Infinity;
   for(const tile of w.tiles){
     let {x,z,kind}=tile,actual=w.visible(x,z,cut),y=compress(actual);if(y==null)continue;
     highest=max(highest,y);
     if(cave)kind=actual>feet?'ceiling':'tunnel';else if(y<0||y<tile.y)kind='rock';
     const soil=w.home?s.plots[key(x,z)]:null;
     if(soil&&soil.y===y)kind=soil.water?'wet':'dirt';
     const tex=new Uint32Array(T*T);
     const id=cells.length;
     cells.push({x,z,y:actual,plane:y,kind,tex,id});
     const edge=[];
     for(const [mx,mz] of [[1,0],[-1,0],[0,1],[0,-1]]){
       const adj=compress(w.visible(x+mx,z+mz,cut))??min(-.57,y-.56);
       edge.push(w.byCell[key(x+mx,z+mz)]?.kind||'sea');
       if(adj<y)walls.push({x:x+mx*.5,z:z+mz*.5,mx,mz,top:y*Y,bottom:adj*Y,id,kind})
     }
     function sample(dx,dz){
       const u=round(575+(x+dx)*22-(z+dz)*10),v=round(450+(x+dx)*6+(z+dz)*13-y*Y);
       const r=H(u,v),rn=H(u>>1,v>>1),fine=H(floor(u/3),floor(v/3)),band=sin(u*.07+v*.17)+sin(u*.21-v*.11)+cos(u*.13+v*.04);
       const edgeDir=abs(dx)>abs(dz)?(dx>0?0:1):(dz>0?2:3);
       const t=.5-max(abs(dx),abs(dz)),n=edge[edgeDir];
       let k=kind;
       if(k==='grass'&&(n==='sand'||n==='path')&&t<(.04+rn*.1+band*.03))k=n;
       if(k==='path'&&n!=='path'&&t<.095+rn*.11+band*.043)k='grass';
       if(k==='grass'&&t<.055&&n==='sea')return pix(0x628f45);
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
         case 'wall':return pix(t<.04?0x526377:t<.095?0xe6f7ff:snow?0xc3d5e3:0x93a29a);
         case 'path':return pix(r<.027?0xb97d44:rn<.08?0xf7d680:band+fine>.4?0xe4b264:0xedc277);
         case 'sand':return pix(r<.03?0xd2995b:band+fine<-.7?0xf4d187:rn<.16?0xf7dc95:0xffe5a1);
         case 'snowpath':return pix(r<.04?0x8da6c8:band+rn<-.1?0xc2cfe2:0xb3c8e0);
         default:{
           let f=min(7,max(0,floor(3.15+band*.95+fine*1.35+rn*.75)));
           if(r<.02)f=0;
           return pix((k==='snow'?ice:grass)[f])
         }
       }

     }
     for(let j=0,i=0;j<T;j++)for(let k=0;k<T;k++)tex[i++]=sample((k+.5)/T-.5,(j+.5)/T-.5);
     if(kind==='grass'||kind==='snow'||kind==='sand'){
       const n=H(x,z,455);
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
   const out=new Uint32Array(T*245);
   for(let dep=0,i=0;dep<245;dep++)for(let u=0;u<T;u++){
     const r=H(u>>1,dep>>1),k=floor(dep+r*2)%19;
     const col=kind==='wall'?((k<2||(u+floor(dep/9)*6)%12===0||k===10)?0x354158:0x6e8194):
       kind==='bridge'?0x905637:kind==='sand'?(k<3?0xf5d493:0xcc9157):
       kind==='snow'||kind==='snowpath'?(k<4?0xa7cced:0x647da2):
       kind==='rock'||kind==='ceiling'||dep>19?(r<.2?0x505371:0x69657f):
       k<3?0x588439:k<5?0x755034:k>15?0x885532:0xb77c42;
     out[i++]=pix(Iso.shade(col,shade*(r>.8?1.08:r<.17?.89:1),(1-shade)*18))
   }
   strips.set(id,out);
   return out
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
   const sea=shore(w,snow),{cells,highest,deco,walls}=textures(w,cut,s);
   const canvas=canv(1,1),shadow=canv(1,1),ctx=canvas.getContext('2d'),sc=shadow.getContext('2d');
   let W=0,L=0,ox=0,oy=0,img,pixels,ids,heights,turn=-1;
   const out={canvas,foam:[],shimmer:[],at,update};
   const buf={canvas};
   function update(left,top,width,height){
     const pad=24,sw=width+pad*2,sh=height+pad*2;
     if(sw!==W||sh!==L){
       W=canvas.width=shadow.width=sw;L=canvas.height=shadow.height=sh;
       sc.imageSmoothingEnabled=ctx.imageSmoothingEnabled=false;
       img=ctx.createImageData(W,L);pixels=new Uint32Array(img.data.buffer);
       ids=new Uint16Array(W*L);heights=buf.heights=new Int8Array(W*L);
     }else if(turn===Iso.turn&&abs(left+pad-ox)<pad&&abs(top+pad-oy)<pad)return;
     turn=Iso.turn;
     out.ox=ox=left+pad;out.oy=oy=top+pad;
     ids.fill(0);heights.fill(-128);
     const [ex,ez]=Iso.inverse(1,0),[fx,fz]=Iso.inverse(0,1);
     const [ax,ay]=project(1,0),[bx,by]=project(0,1);
     // Inverse sample the sea plane. The surf and texture rotate with the land.
     const startX=((.5-ox)*ex+(.5-oy)*fx-sea.x0)*SEA;
     const startZ=((.5-ox)*ez+(.5-oy)*fz-sea.z0)*SEA;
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
       const {x,z,plane,tex}=cells[n],lift=round(plane*Y);
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-plane*Y-.5;
       if(u+tx<0||u-tx>=W||v+ty<0||v-ty>=L)continue;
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
       const {x,z,mx,mz,top,bottom,id,kind}=face;
       if(mx*vx+mz*vz<=1e-8)continue;
       const dx=mx?bx:ax,dy=mx?by:ay;
       const u=ox+ax*x+bx*z-.5,v=oy+ay*x+by*z-.5;
       const x0=max(0,ceil(u-abs(dx)*.5-1e-7)),end=min(W,ceil(u+abs(dx)*.5+1e-7));
       if(x0>=end||v+abs(dy)*.5<bottom||v-abs(dy)*.5>=L+top)continue;
       const tex=strip(kind,mx>0?.77:mx<0?.95:mz>0?1:.84);
       for(let k=x0;k<end;k++){
         const t=(k-u)/dx,y=v+dy*t,src=min(T-1,((t+.5)*T)|0);
         const start=max(0,ceil(y-top-1e-7)),endY=min(L,ceil(y-bottom+1e-7));
         for(let j=start,i=start*W+k;j<endY;j++,i+=W){
           const h=round(y-j);
           if(heights[i]>=h)continue;
           pixels[i]=tex[((top-y+j)|0)*T+src];heights[i]=h;ids[i]=id
         }
       }
     }
     ctx.putImageData(img,0,0);
     const mask=out.mask=surface(buf,ox,oy,highest);
     const {foam,shimmer}=out;
     foam.length=shimmer.length=0;
     for(const e of sea.effects){
       const u=round(e.x*ax+e.z*bx),v=round(e.x*ay+e.z*by+Y*.57);
       if(u+ox<0||u+ox>=W||v+oy<0||v+oy>=L||ids[(v+oy)*W+u+ox])continue;
       if(e.d<17)foam.push([u,v,e.d]);else shimmer.push([u,v,e.r])
     }
     sc.clearRect(0,0,W,L);
     for(const o of w.objects){
       if(o.y>cut||o.gone||cave&&o.y>feet)continue;
       const u=round(ax*o.x+bx*o.z)+ox,v=round(ay*o.x+by*o.z-(o.y||0)*Y)+oy;
       if(u<-95||u>W+65||v<-45||v>L+45)continue;
       const k=o.kind,dims=World.size[k];
       if(!dims&&k!=='crate')continue;
       const tree=k==='pine'||k==='apple',tall=tree||['cabin','factory','greenhouse','tower','workshop','lamp'].includes(k);
       const [a,b]=dims||[.9,.9];
       const width=round(Math.hypot(ax*a,bx*b)*.5),height=max(3,round(Math.hypot(ay*a,by*b)*.5));
       mask.paint(sc,u-ox,v-oy,u,v,o.y||0,tall?89:width+5,tall?38:height+2,tall?42:height+3,()=>{
         if(tall){
           sc.save();sc.translate(u,v);sc.transform(1,0,-.5,-.18,0,0);
         if(tree)Nature.draw(sc,snow?'snowpine':k,0,0,o.variant??round(abs(o.x*5+o.z*7))%8);
           else Iso.draw(sc,k,0,0);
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
     return x>=0&&x<W&&y>=0&&y<L?cells[ids[x+y*W]]:null
   }
   return out
 }
 return {bake,surface}
})();
