// A world-space density field. The camera samples the air down to each
// visible surface, including water, raised terrain and animated models.
window.Atmosphere=(()=>{
 const {min,max,round,floor,ceil}=Math;
 const smooth=t=>t*t*(3-2*t);
 const mix=(a,b,t)=>a+(b-a)*t;
 const random=new Float32Array(32**3);
 for(let i=0;i<random.length;i++)random[i]=Iso.hash(i,73,41);
 // Every camera ray crosses the same set of heights. Interpolate the
 // vertical axis once per layer, independent of camera position and yaw.
 function slice(y,values=new Float64Array(1024)){
   const k=floor(y),f=smooth(y-k),a=(k&31)*1024,b=((k+1)&31)*1024;
   for(let i=0;i<1024;i++)values[i]=mix(random[a+i],random[b+i],f);
   return values
 }
 function noise(x,z,values){
   const i=floor(x),j=floor(z),fx=smooth(x-i),fz=smooth(z-j);
   const a=(j&31)*32,b=((j+1)&31)*32,u=i&31,v=(i+1)&31;
   return mix(mix(values[a+u],values[a+v],fx),mix(values[b+u],values[b+v],fx),fz)
 }
 function density(x,z,layer,t){
   // Low banks drift slowly. Finer eddies move through them at a different speed.
   const mass=noise(.24*x-.045*t+8,.24*z+.021*t+4,layer.mass);
   const detail=noise(.61*x-.088*t,.61*z+.065*t,layer.detail);
   const bank=smooth(max(0,min(1,(mass*.72+detail*.28-.31)*2.65)));
   return (.1+2.12*bank*bank)*layer.fade
 }
 // Preserve a clear space around the player. Apply the distance falloff
 // to the integrated column, so foreground air cannot hide the player.
 const distance=new Float32Array(6401),opacity=new Uint8Array(2048);
 for(let i=0;i<distance.length;i++)distance[i]=max(0,Math.sqrt(i/16)-1.65)**2*.025*256;
 for(let i=0;i<opacity.length;i++)opacity[i]=round(248*(1-Math.exp(-i/256)));
 const ceiling=6,bottom=-5,layers=(ceiling-bottom)*2;
 const banks=Array.from({length:layers},(_,i)=>{
   const y=ceiling-.25-i*.5;
   return {y,mass:slice(.36*y+6),fade:smooth(min(1,max(0,(ceiling-y)/5)))}
 });
 function create(){
   let W,L,ctx,img,pixels,surface,terrain,ox,oy,sea,unit,ex,ez,fx,fz;
   const colours=new Uint32Array(256);
   let step,cols,rows,stride,volume,previous,thickness,view,lastTick,lastX,lastY,angle;
   let lastPX,lastPZ,paletteDay,paletteChanged=false,storm=0;
   let slices,sliceTime;
   function begin(ground,w,day,tide=0){
     const {width,height}=ground.canvas;
     if(W!==width||L!==height){
       W=width;L=height;
       ctx=Iso.canv(W,L).getContext('2d');
       img=ctx.createImageData(W,L);pixels=new Uint32Array(img.data.buffer);
       surface=new Int16Array(W*L);previous=new Int16Array(W*L);
       thickness=new Float32Array(W*L);
       step=max(8,ceil(Math.sqrt(W*L/4400)));
       cols=ceil(W/step)+1;rows=ceil(L/step)+1;stride=cols*rows;
       volume=new Float32Array(stride*(layers+1));view=null
     }
     ox=ground.ox;oy=ground.oy;unit=Iso.Y;sea=w.home?0:World.seaLevel*unit;
     [ex,ez]=Iso.inverse(1,0);[fx,fz]=Iso.inverse(0,1);
     terrain=ground.mask.heights;surface.set(terrain);
     // Dense banks pick up more of the diffuse skylight.
     if(paletteDay===day&&storm===tide)return;
     // The rain column changes opacity even if the rounded colour stays put.
     if(storm!==tide)paletteChanged=true;
     paletteDay=day;storm=tide;
     for(let i=0;i<256;i++){
       const light=smooth(i/255)*(.47+.53*day);
       const r=mix(45+day*78+light*63,9+day*8+light*27,storm);
       const g=mix(71+day*86+light*55,24+day*14+light*47,storm);
       const b=mix(99+day*77+light*47,57+day*19+light*53,storm);
       const colour=round(r)|round(g)<<8|round(b)<<16;
       if(colours[i]!==colour){colours[i]=colour;paletteChanged=true}
     }
   }
   // Orthographic rays are parallel. Integrate half-block intervals from
   // above the bank towards the ground. Each slice stores the optical depth
   // to that height. A higher surface stops the integral earlier.
   function integrate(time){
     slices??=banks.map(bank=>({...bank,detail:new Float64Array(1024)}));
     if(time!==sliceTime){
       for(const layer of slices)slice(.85*layer.y+.012*time,layer.detail);
       sliceTime=time
     }
     const dx=fx*unit,dz=fz*unit;
     const ds=.082*min(2.6,Math.hypot(1,dx,dz));
     for(let j=0;j<rows;j++){
       let x=(.5-ox)*ex+(j*step+.5-oy)*fx,z=(.5-ox)*ez+(j*step+.5-oy)*fz;
       for(let i=0;i<cols;i++,x+=ex*step,z+=ez*step){
         let n=j*cols+i;
         // A thin veil remains above the low banks on distant high ground.
         let depth=volume[n]=.35;
         for(let l=0;l<layers;l++){
           const layer=slices[l],y=layer.y;
           depth+=ds*density(x+dx*y,z+dz*y,layer,time);
           n+=stride;volume[n]=depth
         }
       }
     }
   }
   function sample(n,u,v){
     return mix(mix(volume[n],volume[n+1],u),mix(volume[n+cols],volume[n+cols+1],u),v)
   }
   // Use a private height buffer. Writing into the picking buffer here
   // would make a tree or a moving character change the buildable tile.
   function model(m,u,v,feet){
     const x=u+ox,y=v+oy,lift=round(feet*unit),stride=m.canvas.width;
     const start=max(-m.r,-x),end=min(m.r,W-x);
     for(let j=max(-m.up,-y);j<min(m.down,L-y);j++){
       let n=x+start+(y+j)*W,s=m.ox+start+(m.oy+j)*stride;
       for(let i=start;i<end;i++,n++,s++){
         const h=m.elevation[s];
         if(h!==-128&&m.pixels[s]&&terrain[n]<=lift+max(0,h))surface[n]=lift+h
       }
     }
   }
   function actor(clip,u,v,feet){
     return (ink,depth,size,cx,cy,scale,tilt,flat)=>{
       clip?.(ink,depth,size,cx,cy,scale,tilt,flat);
       const x=u+ox-cx,y=v+oy-cy;
       for(let j=max(0,-y);j<min(size,L-y);j++){
         for(let i=max(0,-x);i<min(size,W-x);i++){
           const n=j*size+i;
           if(!ink[n])continue;
           const rise=depth[n]<-999?cy-j:flat*(tilt*depth[n]*scale+flat*(cy-j-.5));
           const dest=(y+j)*W+x+i;
           surface[dest]=max(terrain[dest],round(feet*unit+rise))
         }
       }
     }
   }
   function draw(target,left,top,p,strength,time=0){
     // Reuse the volume between weather updates. Resolve moving silhouettes
     // at native resolution every frame, without touching the picking mask.
     const tick=floor(time*10);
     if(view!==terrain||tick!==lastTick||ox!==lastX||oy!==lastY||angle!==Iso.projection()){
       integrate(tick/10);previous.fill(-32768);
       view=terrain;lastX=ox;lastY=oy;angle=Iso.projection();lastTick=tick
     }
     // The player controls distance falloff. When stationary only changed
     // silhouettes need resolving between volume or palette updates.
     const samePalette=!paletteChanged,steady=samePalette&&lastPX===p.x&&lastPZ===p.z;
     lastPX=p.x;lastPZ=p.z;paletteChanged=false;
     // Unlike low fog the downpour extends above the ridges. Keep the
     // same clear space around the player, even up on a terrace.
     const rainColumn=2.35*storm;
     let first=L,last=-1;
     for(let j=0,n=0;j<L;j++){
       // Most rows remain untouched between volume samples. Skip them
       // before advancing a pair of world coordinates for every pixel.
       if(steady){
         const end=n+W;
         let k=n;
         while(k<end&&previous[k]===surface[k])k++;
         if(k===end){n=end;continue}
       }
       if(first===L)first=j;
       last=j;
       let x=(.5-ox)*ex+(j+.5-oy)*fx-p.x,z=(.5-ox)*ez+(j+.5-oy)*fz-p.z;
       const row=floor(j/step),v=j/step-row;
       for(let i=0;i<W;i++,n++,x+=ex,z+=ez){
         if(steady&&previous[n]===surface[n])continue;
         const h=surface[n]===-128?sea:surface[n];
         const a=x+fx*h,b=z+fz*h;
         // All table indices are clamped nonnegative. Truncation floors
         // these values, and adding half a unit rounds the opacity.
         const path=distance[min(6400,16*(a*a+b*b))|0];
         if(!path){pixels[n]=0;previous[n]=surface[n];thickness[n]=0;continue}
         let rgb=pixels[n]&0xffffff;
         if(previous[n]!==surface[n]||!thickness[n]){
           const depth=max(0,min(layers,(ceiling-h/unit)*2)),k=min(layers-1,depth)|0;
           const col=i/step|0,u=i/step-col,id=k*stride+row*cols+col;
           thickness[n]=mix(sample(id,u,v),sample(id+stride,u,v),depth-k);
           previous[n]=surface[n];
           rgb=colours[min(255,thickness[n]*84)|0]
         }else if(!samePalette)rgb=colours[min(255,thickness[n]*84)|0];
         const alpha=opacity[min(2047,path*(thickness[n]+rainColumn)+.5)|0];
         pixels[n]=rgb|alpha<<24
       }
     }
     if(last>=first)ctx.putImageData(img,0,0,0,first,W,last-first+1);
     target.save();target.globalAlpha=strength;target.drawImage(ctx.canvas,left-ox,top-oy);target.restore()
   }
   return {begin,model,actor,draw}
 }
 return {create}
})();
