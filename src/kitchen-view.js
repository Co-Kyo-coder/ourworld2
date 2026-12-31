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
 function camera(w,h,station,yaw=0,tilt=0,entry=0,reading=false){
   // A longer lens keeps the block proportions close to the island camera.
   const focal=1.45,cy=h*(reading?.365:.5);
   const oven=station==='oven',center=oven?.111:station==='pot'?-.04:.056;
   const angle=(oven?.116:.773)+tilt+entry*.065,dist=((oven?1.19:1.03)+entry*.245)*focal;
   const sp=sin(angle),cp=cos(angle),c=cos(yaw),s=sin(yaw);
   const lens=focal*min(w/(oven?1.39:1.24),h/(oven?.87:.82))*(oven?1.19:1.03);
   const eye=[dist*cp*s,center+dist*sp,dist*cp*c];
   const local=([x,y,z])=>{
     const back=x*s+z*c;
     return [x*c-z*s,back*sp-(y-center)*cp,dist-(y-center)*sp-back*cp]
   };
   function screen([x,y,z]){
     const inv=1/z;
     return [w/2+lens*x*inv,cy+lens*y*inv,inv]
   }
   // Map gestures to the actual work plane, including at oblique head angles.
   const point=(x,y,height=0)=>[(x-50)*.0132,height,(y-55)*.0098];
   const actionY=station==='pot'?.004:.082;
   function project(x,y){return screen(local(point(x,y,actionY)))}
   function input(x,y){
     const a=(x-w/2)/lens,b=(y-cy)/lens,t=(eye[1]-actionY)/max(.02,sp+cp*b);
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
     const sun=(front<0?-1:1)*(-.15*nx+.24*ny+.12*nz)/(Math.hypot(nx,ny,nz)||1);
     const level=sun>.205?1.04:sun>.065?.91:sun>-.045?.79:sun>-.19?.65:.55;
     const rgb=Iso.pix(Iso.shade(col,level*light,max(0,1-level)*20));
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
   const top=f.fullModel?0:board?1.003:oven?.325:pot?.334+(supported?World.stoveTop:0):World.stoveTop;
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
     if(f.fullModel&&z>.5&&q.kind!=='largeCabin')continue;
     if(q.kind!=='largeCabin'&&(z>1.6||z< -9||abs(x)>8||abs(x)<.53&&z>.52))continue;
     const natural=['pine','apple','bush','rock','ore'].includes(q.kind);
     const key=natural?Nature.modelKey(q.kind==='ore'?'rock':q.kind,World.variant(q)):Buildings.homeModel(q.kind,turns,q.open);
     const lift=q.kind==='pot'&&world.objects.some(p=>p.kind==='stove'&&p.x===q.x&&p.z===q.z)?World.stoveTop:0;
     model(key,x,(q.y||0)-base+lift,z,natural)
   }
   if(f.fullModel)return;
   model(station+((board||oven||pot&&!f.lid)?':working':''),-ox,-(pot?.334:top),-oz);
   if(f.counter)worktop(mesh,station,supported)
 }
 // Extra joinery only visible in the close-up, in the same local coordinates
 // and depth buffer as the food. Keep the work plane at y=0 for gestures.
 function worktop({box:B,face},station,supported){
   const oven=station==='oven',board=station==='cuttingBoard';
   const teal='#2b7479',jade='#58b4aa',cream='#ffe4ac',ochre='#dc8542',oak='#945036',rim='#59323a';
   if(oven){
     // Brass reveal, enamel screws, and a lip around the inset oven glass.
     for(const s of [-1,1]){
       B(s*.471,-.081,.267,.011,.535,.04,ochre);
       B(s*.398,-.06,.53,.013,.007,.39,'#b96637');
       B(0,-.06,.53+s*.19,.796,.007,.011,ochre);
       for(const v of [.008,.37])B(s*.435,v,.288,.024,.023,.012,ochre)
     }
     return
   }
   // Service shelf with deep green ceramic tiles and a rail for the jars.
   const y=board?-.085:station==='pot'?-.33:-.031;
   const z=board?-.494:-.64;
   B(0,y-.086,z,1.93,.085,.34,oak);
   B(0,y-.026,z,1.93,.027,.332,'#c67b48');
   B(0,y,z-.135,1.94,.322,.05,'#214554');
   for(let i=-5;i<=5;i++){
     const x=i*.175;
     for(const j of [0,1]){
       const v=y+.008+j*.151;
       B(x,v,z-.107,.168,.145,.018,(i+j)%2?'#387d80':'#408a87');
       B(x,v+.132,z-.096,.154,.008,.005,'#69b9a7');
       if((i+j)%2===0){
         B(x,v+.035,z-.096,.022,.072,.005,cream);
         B(x,v+.052,z-.096,.056,.038,.007,cream);
         B(x,v+.062,z-.09,.017,.017,.005,teal)
       }
     }
   }
   B(0,y+.309,z-.134,1.998,.032,.078,oak);
   B(0,y+.319,z-.093,1.98,.012,.008,ochre);
   B(0,y,z-.094,1.93,.027,.031,rim);
   // Turn a glazed jar with a separate lip, cork and label.
   function jar(x,base,depth,r,h,color){
     let prev;
     for(const [v,radius,c] of [[0,.81,rim],[.11,.95,rim],[.74,1,color],[.84,.78,color],
       [.87,.77,cream],[.94,.85,oak],[1,.85,ochre],[1,0,'#e9ac65']]){
       const ring=Array.from({length:10},(_,i)=>{
         const a=(i+.5)*Math.PI/5;
         return [x+sin(a)*radius*r,base+h*v,depth+cos(a)*radius*r]
       });
       if(prev)for(let i=0;i<10;i++){const j=(i+1)%10;face([prev[i],prev[j],ring[j],ring[i]],c)}
       prev=ring
     }
     B(x,base+.245*h,depth+r*.93,.86*r,.39*h,.01,cream);
     B(x,base+.327*h,depth+r, .32*r,.218*h,.008,color);
     B(x-.038,base+.59*h,depth+r*.84,.013,.014,.009,'#ffe7bc')
   }
   jar(.487,y,z+.022,.095,.228,teal);
   jar(.668,y,z+.079,.077,.17,'#b83e33');
   jar(.325,y,z+.064,.065,.135,'#cc722a');
   // Earthenware flowerpot and shoots, well behind the working hands.
   const px=-.535,pz=z+.028;
   B(px,y,pz,.167,.128,.167,'#bd4d31');
   B(px,y+.088,pz,.196,.049,.196,ochre);
   B(px,y+.137,pz,.172,.004,.172,rim);
   for(let i=0;i<11;i++){
     const dx=cos(i*2.4),dz=sin(i*2.4),length=.093+.131*Iso.hash(i,4,1);
     for(let j=0;j<4;j++){
       const d=(j+1)*.031,a=px+dx*d,b=pz+dz*d;
       B(a,y+.14+length*j*.234,b,.045,length*.36,.044,['#34654b','#568f46','#75aa50','#94c956'][j])
     }
   }
   for(let i=0;i<4;i++){
     const x=-.288;
     B(x,y+i*.022,z+.044,.172,.014,.158,i%2?cream:teal);
     B(x,y+i*.022+.014,z+.044,.186,.007,.171,i%2?'#fff0d4':jade)
   }
   if(!board){
     if(station==='pot'&&!supported)return;
     // A pair of short timber side rests, leaving the burner clear.
     for(const s of [-1,1]){
       B(.724*s,y-.068,-.046,.454,.07,.841,rim);
       for(let i=0;i<4;i++)B(.725*s,y,-.36+i*.209,.451,.025,.204,i%2?'#a76139':'#bb7647');
       for(let i=0;i<2;i++)B(.7*s,y+.025,-.376+i*.029,.35,.004,.012,'#efa450')
     }
     return
   }
   // Juice groove, narrow grain runs and the stitched edge of the tea towel.
   for(let i=0;i<72;i++){
     const x=Iso.hash(i,1,2)*.818-.409,d=Iso.hash(i,2,4)*.08+.014;
     const light=abs(x)<.048||abs(abs(x)-.271)<.048;
     B(x,.001,Iso.hash(i,5,7)*.45-.225,.003+Iso.hash(i,8,1)*.005,.0005,d,light?'#f4b978':'#f8d795')
   }
   for(const s of [-1,1]){
     B(0,.001,s*.286,.84,.001,.007,'#d99556');
     B(.42*s,.001,0,.007,.001,.575,'#d99556');
     B(.412*s,.001,0,.005,.001,.56,'#fff2c8');
     B(0,.001,s*.278,.824,.001,.004,'#fff3cf');
     B(-.641,-.06,.277+s*.108,.25,.004,.024,teal);
     B(-.641,-.06,.277+s*.083,.25,.005,.009,'#f9f4da')
   }
   for(let i=0;i<4;i++)B(-.731+i*.06,-.06,.255,.009,.005,.36,jade)
 }
 // Reciprocal depth is affine across each face. Look for actual steps,
 // discounting the normal slope of a receding table or wall. Far edges get
 // one pixel of cool ink and contact shadows are limited to two tones.
 function ink(b){
   const {pixels,depth,image:{width:w}}=b;
   for(let row=w;row<depth.length-w;row+=w)for(let x=1;x<w-1;x++){
     const i=row+x,z=depth[i];
     if(!z)continue;
     const l=depth[i-1],r=depth[i+1],u=depth[i-w],d=depth[i+w];
     const unit=z*z,edge=max(l+r,u+d)-2*z;
     const p=pixels[i];
     if(edge>.072*unit){
       // Same slate ink as the island silhouettes. Tint the fine internal
       // lines towards the local material instead of outlining every quad.
       pixels[i]=edge>.21*unit?0xff40382a:
         0xff221912+((p&0xfefefe)>>>1);
       continue
     }
     const shade=x>=4&&x<w-4&&row>=4*w&&row<depth.length-4*w?
       max(depth[i-4]+depth[i+4],depth[i-4*w]+depth[i+4*w])-2*z:0;
     // Short directional shadows under the rim, fingers and lifted utensils.
     const shadow=row>=8*w&&x>=14&&(depth[i-3*w-5]>z*1.028||
       depth[i-5*w-9]>z*1.056||depth[i-8*w-14]>z*1.09);
     let a=1,bias=0;
     if(edge>.023*unit||shade>.15*unit)a=.72;
     else if(shadow||shade>.046*unit)a=.86;
     else if(z-min(l,u)>.042*unit)bias=20;
     else continue;
     const red=min(255,(p&255)*a+bias),green=min(255,(p>>8&255)*a+bias);
     const blue=min(255,(p>>16&255)*a+bias*.76+24*(1-a));
     pixels[i]=0xff000000|(blue<<16)|(green<<8)|red
   }
 }
 // First-person stations share the perspective rasterizer, depth buffer and
 // surrounding island. Only moving parts need a new mesh on every frame.
 function scene(canvas,frame,cam,key,background,foreground){
   const {facility,world}=frame;
   const {width:w,height:h}=canvas;
   let b=buffers.get(canvas);
   if(!b||b.image.width!==w||b.image.height!==h)b=allocate(canvas,w,h);
   const mesh=renderer(b,cam,frame.light??1);
   if(b.world!==world||b.facility!==facility||b.key!==key){
     b.pixels.fill(0xffffc38d);b.depth.fill(0);
     island(mesh,frame);
     // At a wall the station camera may be outside the cabin. The cutaway
     // keeps its walls behind the working model, including its moving parts.
     if(frame.fullModel)b.depth.fill(0);
     if(background)background(mesh);
     b.base=b.pixels.slice();b.staticDepth=b.depth.slice();b.world=world;b.facility=facility;b.key=key
   }else{b.pixels.set(b.base);b.depth.set(b.staticDepth)}
   foreground(mesh);
   ink(b);
   b.ctx.putImageData(b.image,0,0);
   return cam
 }
 function draw(canvas,frame){
   const {station,viewYaw=0,viewPitch=0,entry=0,light=1}=frame;
   const cam=camera(canvas.width,canvas.height,station,viewYaw,viewPitch,entry,frame.reading);
   const key=[station,frame.lid,frame.supported,frame.counter,frame.reading,viewYaw,viewPitch,entry,light].join('/');
   return scene(canvas,frame,cam,key,null,mesh=>{
     const f={...frame,point:cam.point};
     if(!f.lid&&station!=='stove')KitchenFood.draw(mesh,f);
     if(f.active)KitchenHands.draw(mesh,f.done?{...f,tool:undefined}:f)
   })
 }
 // The rack uses the kitchen's mesh renderer at a fixed viewing angle. Reuse
 // island furniture directly, and frame the hand tools in their own units.
 // Yaw, pitch, roll and distance. The buildings use tile units.
 const poses={
   cuttingBoard:[-.54,.62,0,4],pot:[-.28,.56,0,4],oven:[-.51,.39,0,4],stove:[-.49,.62,0,4],recipeStand:[-.32,.6,0,4],
   roll:[.38,.35,.74],cut:[-.35,.29,.46],spread:[-.27,.95,.46],stir:[-.21,.85,.56],fry:[-.21,1,.52],
   lid:[0,.56,-.19],hand:[.44,.29,-.34],mitt:[-.41,.33,.33],fire:[-.34,.36,0]
 };
 const rackImages=new Map();
 function utensil(g,key){
   const {box:B,face}=g;
   const dark='#263950',steel='#7191a8',ice='#c8e2e9',white='#f7ffff',cream='#ffefca',
     gold='#ffba43',brass='#b86431',walnut='#713a2d',red='#f25738',teal='#168886';
   // A turned profile can run along either the pin's axle or a bowl's axis.
   function turn(profile,axle=false){
     let prev;
     for(const [y,r,col] of profile){
       const ring=Array.from({length:12},(_,i)=>{
         const a=(i+.5)*Math.PI/6,x=r*sin(a),z=r*cos(a);
         return axle?[y,x,z]:[x,y,z]
       });
       if(prev)for(let i=0;i<12;i++){
         const j=(i+1)%12;
         face([prev[i],prev[j],ring[j],ring[i]],col)
       }
       prev=ring
     }
   }
   if(key==='roll'){
     turn([[-8,0],[-8,2.6,walnut],[-7.5,3.1,brass],[-6.8,3.1,gold],[-6.5,3.1,walnut],
       [6.5,3.1,'#ffaf58'],[6.8,3.1,walnut],[7.5,3.1,gold],[8,2.6,brass],[8,0,walnut]],true);
     for(const s of [-1,1]){
       turn([[8*s,0],[8*s,1.52,gold],[8.8*s,1.52,gold],[9*s,1.08,walnut],[12*s,1.32,'#b95836'],
         [12.45*s,1.32,gold],[12.9*s,1.12,walnut],[12.9*s,0,brass]],true);
       B(s*3.7,.2*s,3,3.8,.34,.12,'#cb753d');
       B(s*2.4,2.97,-.25,4,.12,.47,cream)
     }
     B(1.3,1.75,2.45,5,.21,.2,'#ffd280');
     B(-3,1.18,2.74,2,.21,.2,'#ffdc8c');
     return
   }
   if(key==='lid'){
     turn([[-1,0],[-1,9,dark],[-.5,9.4,steel],[.36,9.4,cream],[.36,8.55,gold],[1.3,7.9,'#be362a'],
       [3.3,5.3,red],[3.77,3.5,'#ff8453'],[3.77,0,red],[3.77,1.9,dark],[4.8,1.5,dark],
       [4.8,2.7,brass],[6,2.7,gold],[6.4,2.2,cream],[6.4,0,gold]]);
     B(-4,2.6,3.8,1.45,.74,.9,'#ffd794');
     B(-5.15,2,3.8,.73,.67,.66,'#ffa269');
     return
   }
   if(key==='cut'||key==='spread'||key==='stir'||key==='fry'){
     const cut=key==='cut',start=cut?1:11;
     // Polished wood with a gilt ferrule, a wrapped end and brass rivets.
     B(start+4,-1.16,0,8,2.32,2.33,cut?walnut:key==='fry'?teal:'#a44431');
     B(start+4,1,0,8,.32,1.86,cut?'#ca7246':key==='fry'?'#7ae2be':'#f88542');
     for(const x of [start,start+8]){
       B(x,-1.3,0,1,2.6,2.6,dark);
       B(x+.72,-1.3,0,.55,2.6,2.6,gold)
     }
     for(const x of [start+2.25,start+6.65])B(x,-.36,0,.72,.72,2.46,gold);
     if(cut){
       B(0,-1,0,2.5,2,1.5,steel);
       B(-6.75,-5.9,0,12.7,7.4,1.32,ice);
       B(-6.75,.88,0,12.8,.61,1.5,steel);
       B(-6.75,1.49,0,12.8,.18,1.3,white);
       B(-6,-6.95,0,11.2,1.1,1.1,white);
       B(-11.68,-6.46,0,1,.6,1.1,white);
       B(-13.37,-4.68,0,.56,6.08,1.2,ice);
       B(-11.15,-1.24,.64,1.2,1.2,.2,dark);
       B(-11.15,-1.5,.64,1.2,.27,.2,white);
       for(const x of [-8.1,-5.6])face([[x-2,-5.86,.69],[x,.84,.69],[x+1.1,.84,.69],[x-.9,-5.86,.69]],white);
     }else if(key==='spread'){
       // Rounded offset blade beside a curl of berry preserve on the tip.
       B(2.2,-.45,0,11,.88,5.3,ice);
       B(-3.8,-.45,0,1.3,.88,3.85,ice);
       B(-4.6,-.45,0,.51,.88,2.27,ice);
       B(2.2,.28,-2.37,11,.23,.64,white);
       B(3.6,.425,.12,4.4,.06,.42,white);
       B(8.2,-.45,0,1.1,.88,3.3,steel);
       B(9.9,-.45,0,2.5,1,1.47,steel);
       B(-2.1,.43,.06,3.56,.54,2.96,'#ab273e');
       B(-1.9,.97,.26,2.77,.5,2.15,'#e94856');
       B(-1.15,1.47,.15,1.15,.15,.8,'#ffae81');
       B(.25,.43,.64,1.15,.39,.87,'#e94856')
     }else{
       B(8,-.64,0,6,1.24,1.46,steel);
       B(8,.6,-.11,6,.15,1,white);
       if(key==='stir'){
         turn([[-4,0],[-4,2,dark],[-3.1,4,steel],[-.7,5.7,ice],[.22,5.7,steel],[.22,4.93,white],
           [-.8,4.7,ice],[-2.6,3.24,steel],[-3,1.54,dark],[-3,0,steel]])
       }else{
         turn([[-1.5,5.05],[-.4,6.42,steel],[.27,6.42,ice],[.27,5.72,white],[-1.5,5.05,steel]]);
         for(let i=-3;i<=3;i++){
           const p=i*1.43,w=Math.sqrt(28-p*p)*2;
           B(p,-1.5,0,.55,.37,w,ice);B(0,-1.61,p,w,.36,.55,steel)
         }
       }
     }
     return
   }
   if(key==='mitt'||key==='hand'){
     const mitt=key==='mitt',cloth=mitt?red:cream,trim=mitt?'#b02d31':'#c89468';
     B(0,0,0,9,7,4,trim);B(0,.6,0,8.8,6.6,4.42,cloth);
     const s=mitt?-1:1;
     B(5.1*s,2,0,2.4,4.76,3.29,cloth);
     B(5.9*s,4.6,0,2.07,3,3,cloth);
     if(mitt){
       B(0,6,0,8.8,4.3,4.42,cloth);B(.3,10,0,7,1.35,3.5,cloth);B(.3,11.35,0,4,.45,3,'#ff9479');
       for(let i=-2;i<=2;i++)for(let j=0;j<5;j++)if((i+j)%2===0)
         B(i*1.73,2+j*1.65,2.22,.81,.81,.1,'#ff9673')
     }else{
       for(let i=0;i<4;i++){
         const x=i*2.22-3.33,h=[3.3,4.56,5.3,4.21][i];
         B(x,7,0,1.93,h,3.7,cream);B(x,6.98+h,0,1.77,.31,3.2,white)
       }
       B(0,1,2.22,5.5,.57,.1,'#e3b481')
     }
     B(0,-3.1,0,10.2,3.9,5,mitt?cream:teal);
     B(0,-2.87,0,10.5,.58,5.3,mitt?teal:gold);
     B(0,.67,0,10.45,.61,5.2,mitt?cream:'#75e6c3');
     B(2.6*s,-1.88,2.55,1.68,1.66,.37,brass);B(2.6*s,-1.55,2.7,1.25,1.25,.39,gold);
     return
   }
   if(key==='fire'){
     turn([[-2.5,0],[-2.5,5,dark],[-2.08,5.4,steel],[-.47,6,dark],[0,6,gold],[0,4.5,brass],[0,0,dark]]);
     const tongue=(z,depth,col,heights)=>{
       for(const [i,h] of heights.entries())B(i-(heights.length-1)/2,0,z,1,h,depth,col)
     };
     tongue(0,4,red,[4,7,5,6,8,10,12,7,5,7,8,4]);
     tongue(2.2,2,'#ff952c',[4,3,6,4,5,8,5,3,5,3]);
     tongue(3.25,1.4,'#ffef75',[2,3,5,2,3,2]);
     B(-3,9,0,1.3,1.5,1.3,gold);B(3,10,0,1.2,1.7,1.2,'#ffa537');
     return
   }
   Buildings.make(key,g)
 }
 function tool(canvas,key){
   if(!Object.hasOwn(poses,key))return;
   const {width:w,height:h}=canvas;
   if(!w||!h)return;
   const cached=rackImages.get(key);
   if(cached?.width===w&&cached.height===h)return canvas.getContext('2d').putImageData(cached,0,0);
   const [yaw,pitch,roll,dist=65]=poses[key];
   const sx=sin(yaw),cx=cos(yaw),sy=sin(pitch),cy=cos(pitch),sr=sin(roll),cr=cos(roll);
   const eye=[dist*sx*cy,dist*sy,dist*cx*cy];
   function local([x,y,z]){
     const u=cx*x-sx*z,d=sx*x+cx*z,v=cy*y-sy*d;
     return [u*cr-v*sr,-u*sr-v*cr,dist-(d*cy+y*sy)]
   }
   // Fit the true projected mesh so a thin handle still reaches both sides.
   let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
   function include(p){
     const [x,y,z]=local(p);
     left=min(left,x/z);right=max(right,x/z);top=min(top,y/z);bottom=max(bottom,y/z)
   }
   utensil({face:p=>p.forEach(include),box(x,y,z,a,b,c){
     for(const u of [x-a/2,x+a/2])for(const v of [y,y+b])for(const t of [z-c/2,z+c/2])include([u,v,t])
   }},key);
   const zoom=.90*min(w/(right-left),h/(bottom-top));
   const ox=(w-1-(left+right)*zoom)/2,oy=(h-1-(top+bottom)*zoom)/2;
   const screen=([x,y,z])=>[ox+zoom*x/z,oy+zoom*y/z,1/z];
   const b=allocate(canvas,w,h);
   utensil(renderer(b,{eye,local,screen},1.09),key);
   // One-pixel silhouette, matching Iso.buffer's sprite outline.
   const d=b.depth;
   for(let i=w+1;i<d.length-w-1;i++){
     if(!d[i]&&(d[i-w]||d[i+w]||d[i+1]||d[i-1]))b.pixels[i]=0xff40382a
   }
   b.ctx.putImageData(b.image,0,0);
   rackImages.set(key,b.image)
 }
 return {draw,camera,tool,scene}
})();
