// A perspective pass over the island's own voxel meshes. World geometry is
// cached separately from the food and the player's articulated gloves.
window.KitchenView=(()=>{
 'use strict';
 const {sin,cos,abs,min,max,floor,ceil}=Math;
 const buffers=new WeakMap();
 const near=.055;
 function rotation(yaw,pitch,roll){
   const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll);
   return (x,y,z)=>{
     const a=y*cp-z*sp,b=y*sp+z*cp,c=x*cr-a*sr;
     return [c*cy+b*sy,x*sr+a*cr,b*cy-c*sy]
   }
 }
 function camera(w,h,station,yaw=0,tilt=0,entry=0){
   const oven=station==='oven',center=oven?.111:station==='pot'?-.04:.056;
   const angle=(oven?.116:.773)+tilt+entry*.065,dist=(oven?1.19:1.03)+entry*.245;
   const sp=sin(angle),cp=cos(angle),c=cos(yaw),s=sin(yaw);
   const lens=min(w/(oven?1.39:1.24),h/(oven?.87:.82))*(oven?1.19:1.03);
   const eye=[dist*cp*s,center+dist*sp,dist*cp*c];
   const local=([x,y,z])=>{
     const back=x*s+z*c;
     return [x*c-z*s,back*sp-(y-center)*cp,dist-(y-center)*sp-back*cp]
   };
   function screen([x,y,z]){
     const inv=1/z;
     return [w/2+lens*x*inv,h/2+lens*y*inv,inv]
   }
   // Map gestures to the actual work plane, including at oblique head angles.
   const point=(x,y,height=0)=>[(x-50)*.0132,height,(y-55)*.0098];
   const actionY=station==='pot'?.004:.082;
   function project(x,y){return screen(local(point(x,y,actionY)))}
   function input(x,y){
     const a=(x-w/2)/lens,b=(y-h/2)/lens,t=(eye[1]-actionY)/max(.02,sp+cp*b);
     const back=dist*cp+t*(b*sp-cp);
     const u=50+(a*t*c+back*s)/.0132,v=55+(back*c-a*t*s)/.0098;
     return [min(100,max(0,u)),min(100,max(0,v))]
   }
   return {local,screen,input,project,point,eye}
 }
 function allocate(canvas,w,h){
   const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
   const b={image,ctx,pixels:new Uint32Array(image.data.buffer),depth:new Float32Array(w*h)};
   buffers.set(canvas,b);return b
 }
 // Depth is reciprocal camera distance, which interpolates linearly on screen.
 function renderer(b,camera,light){
   const {pixels,depth,image:{width:w,height:h}}=b;
   function triangle([x,y,z],[u,v,t],[a,d,e],color){
     const l=max(0,ceil(min(x,u,a))),r=min(w-1,floor(max(x,u,a)));
     const top=max(0,ceil(min(y,v,d))),bottom=min(h-1,floor(max(y,v,d)));
     if(r<l||bottom<top)return;
     const ax=u-x,ay=v-y,bx=a-x,by=d-y,den=ax*by-ay*bx;
     if(abs(den)<1e-7)return;
     const ia=by/den,ib=-bx/den,ja=-ay/den,jb=ax/den;
     for(let row=top;row<=bottom;row++){
       let i=(l-x)*ia+(row-y)*ib,j=(l-x)*ja+(row-y)*jb,k=row*w+l;
       for(let col=l;col<=r;col++,i+=ia,j+=ja,k++){
         if(i<-.00001||j<-.00001||i+j>1.00001)continue;
         const q=z+(t-z)*i+(e-z)*j;
         if(q>=depth[k]){depth[k]=q;pixels[k]=color}
       }
     }
   }
   function face(points,col){
     let p=points.map(camera.local);
     if(p.some(v=>v[2]<near)){
       const clipped=[];
       let a=p.at(-1);
       for(const v of p){
         if((v[2]<near)!==(a[2]<near)){
           const t=(near-a[2])/(v[2]-a[2]);
           clipped.push([a[0]+(v[0]-a[0])*t,a[1]+(v[1]-a[1])*t,near])
         }
         if(v[2]>=near)clipped.push(v);
         a=v
       }
       if(clipped.length<3)return;
       p=clipped
     }
     const [a,b,c]=points,dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
     const nx=dy*w-dz*v,ny=dz*u-dx*w,nz=dx*v-dy*u;
     const eye=camera.eye,front=(eye[0]-a[0])*nx+(eye[1]-a[1])*ny+(eye[2]-a[2])*nz;
     const shine=(front<0?-1:1)*(-.46*nx+.86*ny+.27*nz)/(Math.hypot(nx,ny,nz)||1);
     const color=Iso.shade(col,(.76+.278*shine)*light,3);
     const rgb=(0xff000000|((color&255)<<16)|(color&65280)|(color>>16))>>>0;
     const q=p.map(camera.screen);
     for(let j=2;j<q.length;j++)triangle(q[0],q[j-1],q[j],rgb)
   }
   function cuboid(x,y,z,w,h,d,color,transform){
     const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2,t=y+h;
     let corners=[[l,y,a],[r,y,a],[r,y,b],[l,y,b],[l,t,a],[r,t,a],[r,t,b],[l,t,b]];
     if(transform)corners=corners.map(transform);
     const [X,Y,Z]=camera.eye;
     function quad(i,j,k,m){face([corners[i],corners[j],corners[k],corners[m]],color)}
     if(transform||X<l)quad(0,3,7,4);
     if(transform||X>r)quad(1,2,6,5);
     if(transform||Y>t)quad(4,5,6,7);
     if(transform||Y<y)quad(0,1,2,3);
     if(transform||Z>b)quad(3,2,6,7);
     if(transform||Z<a)quad(0,1,5,4)
   }
   function rig(boxes,palette,x,y,z,scale=1,yaw=0,pitch=0,roll=0){
     const rotate=rotation(yaw,pitch,roll);
     const transform=p=>{
       const [i,j,k]=rotate(...p);
       return [x+i*scale,y+j*scale,z+k*scale]
     };
     for(const [u,v,w,a,b,c,key] of boxes)
       cuboid(u,v,w,a,b,c,palette[key]||key,transform)
   }
   return {face,box:cuboid,rig}
 }
 // Use a station's local axes so cooking is viewed from its front even after
 // it has been carried and rotated. Surrounding furniture stays in world space.
 function island(mesh,f){
   const {world,facility:o,station,supported}=f;
   const turn=world.turnOf(o),board=station==='cuttingBoard',oven=station==='oven',pot=station==='pot';
   const ox=board?.119:0,oz=oven?.10:board?.013:0;
   const top=board?1.003:oven?.325:pot?.334+(supported?World.stoveTop:0):World.stoveTop;
   const local=(x,z)=>{
     const [u,v]=World.offset((4-turn)%4,x-o.x,z-o.z);
     return [u-ox,v-oz]
   };
   function model(key,x,y,z,natural=false){
     const geometry={
       box:(a,b,c,w,h,d,color)=>mesh.box(x+a,y+b,z+c,w,h,d,color),
       face:(p,col)=>mesh.face(p.map(([a,b,c])=>[x+a,y+b,z+c]),col)
     };
     if(natural)Nature.mesh(key,geometry.face);
     else Buildings.make(key,geometry)
   }
   const base=(o.y||0)+top;
   mesh.box(0,World.seaLevel-base-.06,-6,40,.05,30,'#348da4');
   for(const tile of world.tiles){
     const [x,z]=local(tile.x,tile.z);
     if(z>2||z< -11||abs(x)>9)continue;
     const ground=world.surface(tile.x,tile.z,tile.y)-base;
     const finish=world.finish(tile.x,tile.z,tile.y);
     const col=({sand:'#eaba7d',path:'#c29a6a',grass:'#83b966',wood:'#ad7852',stone:'#929ca4'})[finish||tile.kind]||'#8bb874';
     mesh.box(x,ground-2.02,z,1,2,1,'#976448');
     mesh.box(x,ground-.13,z,1,.13,1,Iso.shade(col,.91+.12*Iso.hash(tile.x,tile.z,37)));
     for(let j=0;j<7;j++){
       const a=Iso.hash(tile.x,tile.z,21+j),b=Iso.hash(tile.x,tile.z,48+j);
       mesh.box(x+(a-.5)*.85,ground,z+(b-.5)*.9,.052+a*.08,.006,.038,Iso.shade(col,.84+.34*b))
     }
   }
   for(const q of world.objects){
     if(q===o)continue;
     const [x,z]=local(q.x,q.z),turns=(world.turnOf(q)+4-turn)%4;
     if(q.kind!=='largeCabin'&&(z>1.6||z< -9||abs(x)>8||abs(x)<.53&&z>.52))continue;
     const natural=['pine','apple','bush','rock','ore'].includes(q.kind);
     const key=natural?Nature.modelKey(q.kind==='ore'?'rock':q.kind,World.variant(q)):Buildings.homeModel(q.kind,turns,q.open);
     const lift=q.kind==='pot'&&world.objects.some(p=>p.kind==='stove'&&p.x===q.x&&p.z===q.z)?World.stoveTop:0;
     model(key,x,(q.y||0)-base+lift,z,natural)
   }
   model(station+((board||oven||pot&&!f.lid)?':working':''),-ox,-(pot?.334:top),-oz)
 }
 // Opposite samples cancel a planar slope. A nearer surface on just one
 // side darkens the joint between a glove, the food and the board.
 function contact(b){
   const {pixels,depth,image:{width:w}}=b;
   for(let i=8*w;i<depth.length-8*w;i++){
     const z=depth[i];
     if(z<.43)continue;
     const a=depth[i-3]+depth[i+3]-2*z,b0=depth[i-w*3]+depth[i+w*3]-2*z;
     const c=depth[i-7*w+5]+depth[i+7*w-5]-2*z,d=depth[i-7*w-5]+depth[i+7*w+5]-2*z;
     const occlusion=min(.27,(max(0,min(.08,a))+max(0,min(.08,b0))+
       max(0,min(.06,c))+max(0,min(.06,d)))*1.55);
     if(occlusion<.005)continue;
     const p=pixels[i],factor=1-occlusion;
     pixels[i]=0xff000000|((p&255)*factor)|(((p>>8&255)*factor)<<8)|(((p>>16&255)*(1-occlusion*.84))<<16)
   }
 }
 function draw(canvas,frame){
   const {station,facility,world,skin,viewYaw=0,viewPitch=0,entry=0}=frame;
   const {width:w,height:h}=canvas;
   let b=buffers.get(canvas);
   if(!b||b.image.width!==w||b.image.height!==h)b=allocate(canvas,w,h);
   const cam=camera(w,h,station,viewYaw,viewPitch,entry);
   const light=frame.light??1;
   const mesh=renderer(b,cam,light);
   const key=[station,frame.lid,frame.supported,viewYaw,viewPitch,entry,light].join('/');
   if(b.world!==world||b.facility!==facility||b.key!==key){
     b.pixels.fill(0xffffc38d);b.depth.fill(0);
     island(mesh,frame);
     b.base=b.pixels.slice();b.staticDepth=b.depth.slice();b.world=world;b.facility=facility;b.key=key
   }else{b.pixels.set(b.base);b.depth.set(b.staticDepth)}
   const f={...frame,point:cam.point,skin};
   if(!f.lid&&station!=='stove')KitchenFood.draw(mesh,f);
   if(f.active)KitchenHands.draw(mesh,f.done?{...f,tool:undefined}:f);
   contact(b);
   b.ctx.putImageData(b.image,0,0);
   return cam
 }
 return {draw,camera}
})();
