// First-person poses. One-handed utensils use mm with the working end at
// the origin and +Z along the handle. Hands keep the player's original rig.
window.KitchenHands=(()=>{
 'use strict';
 const metal={s:'#8aa4b3',m:'#c4d6dc',l:'#f6ffff',d:'#465d72',
   w:'#8a4231',h:'#c27445',b:'#572c2b',g:'#f0bd67'};
 function handle(start,y,length){
   const z=start+length/2;
   return [
     [0,y-22,start,46,44,22,'d'],[0,y-23,start+13,47,46,8,'g'],
     [0,y-19,z,37,38,length,'w'],[0,y+13,z,34,8,length,'h'],
     [0,y-21,start+length,42,42,12,'b'],[0,y-22,start+length-10,43,44,8,'g'],
     [0,y-6,start+37,40,12,12,'g'],[0,y-6,start+length-36,40,12,12,'g']
   ]
 }
 const knife=[
   [0,24,6,15,163,208,'m'],[0,50,-105,14,137,16,'m'],[0,88,-121,14,99,16,'m'],
   [0,0,18,10,24,182,'l'],[0,20,-85,10,30,25,'l'],[0,46,-105,10,42,16,'l'],
   [0,155,-6,17,32,245,'s'],[0,187,-6,17,7,245,'l'],
   [0,147,121,19,40,27,'s'],...handle(136,167,168)
 ];
 const spreader=[
   [0,0,27,70,10,129,'m'],[0,0,-44,47,10,14,'m'],[-32,2,24,8,10,121,'l'],
   [0,0,99,46,10,16,'s'],[0,0,123,26,13,36,'s'],...handle(134,6,165)
 ];
 const bowl=[
   [0,-24,0,74,12,77,'s'],[0,-13,0,72,5,77,'m'],
   ...[-1,1].flatMap(i=>[
     [i*40,-17,0,14,23,61,'m'],[i*49,2,0,9,12,55,'l'],
     [0,-17,i*40,66,23,13,'m'],[0,2,i*49,65,12,9,'l'],
     [i*36,-7,36,12,21,12,'l'],[i*36,-7,-36,12,21,12,'l']
   ])
 ];
 const ladle=[
   [0,0,74,20,16,150,'s'],[-6,15,74,8,4,146,'l'],...handle(145,8,190)
 ];
 const enamel={...metal,w:'#148482',h:'#72ddc4',b:'#174a53'};
 // Open wire mesh lets the player see the oil through the skimmer.
 const skimmer=[
   ...[-1,1].flatMap(s=>[
     [s*66,-9,0,10,14,70,'l'],[0,-9,s*66,70,14,10,'l'],
     ...[-1,1].flatMap(t=>[
       [s*56,-9,t*43,12,14,21,'m'],[s*43,-9,t*56,21,14,12,'m']
     ])
   ]),
   ...[-3,-2,-1,0,1,2,3].flatMap(i=>{
     const u=i*16,w=2*Math.sqrt(64*64-u*u);
     return [[u,-9,0,5,5,w,'m'],[0,-12,u,w,5,5,'s']]
   }),
   [0,-4,105,17,12,82,'s'],[-4,8,105,7,3,82,'l'],...handle(145,4,252)
 ];
 const quilt={fabric:'#f25738',trim:'#af3026',seam:'#ff926e',cuff:'#ffefca',band:'#168886',stud:'#ffba43'};
 // Mirror only the thumb and the cuff button. The stitched side faces the cook.
 const mitts=[-1,1].map(side=>[
   [0,-64,0,121,126,75,'trim'],[0,-62,2,119,134,79,'fabric'],
   [0,72,1,101,17,67,'fabric'],[0,89,1,73,7,54,'seam'],
   [-side*63,-37,1,33,66,57,'fabric'],[-side*75,-5,2,23,43,47,'fabric'],
   [0,-103,0,128,45,86,'cuff'],[0,-98,0,131,9,88,'band'],
   [-side*38,-81,44,15,15,5,'stud'],
   ...Array.from({length:5},(_,i)=>[-1,0,1].map(j=>
     [36*j+(i%2?9:-9),i*26-53,42,11,11,2,'seam'])).flat()
 ]);

 // The wooden drum spins independently of the two darker handles. Stepped
 // rings form a round cross-section in the same block style as the utensils.
 const timber={maple:'#e1984e',grain:'#bc6632',light:'#ffd18a',flour:'#fff7d9',
   walnut:'#8f4227',end:'#632e23',brass:'#edb356'};
 const pinRadius=59;
 const ring=(x,w,r,c)=>[[.98,.2],[.83,.55],[.55,.83],[.2,.98]].map(([y,z])=>
   [x,-r*y,0,w,2*r*y,2*r*z,c]);
 const drum=[
   ...ring(0,474,pinRadius,'maple'),
   ...[-1,1].flatMap(s=>[
     ...ring(s*217,12,60,'grain'),...ring(s*244,14,54,'grain'),...ring(s*254,6,46,'walnut'),
     [s*143,-7,s*58,113,6,3,'light'],[s*105,4,s*58,57,4,3,'grain'],
     [s*88,s*58-1,-4,105,3,5,'light'],[-s*164,s*58-1,4,68,3,4,'grain']
   ]),
   [-48,57,-1,23,3,11,'flour'],[-74,57,5,9,3,6,'flour'],[46,-3,58,16,8,3,'flour']
 ];
 const handles=[-1,1].flatMap(s=>[
   [s*359,-18,0,211,36,36,'walnut'],[s*274,-23,0,13,46,46,'brass'],
   [s*451,-21,0,9,42,42,'brass'],[s*464,-25,0,17,50,50,'end']
 ]);

 // Same pitch, roll, yaw order as mesh.rig. The grip and the hand pivot
 // must move with the utensil even when the blade is tilted.
 function rotate(x,y,z,yaw,pitch,roll){
   const c=Math.cos,s=Math.sin;
   const v=y*c(pitch)-z*s(pitch),w=y*s(pitch)+z*c(pitch);
   const u=x*c(roll)-v*s(roll);
   return [u*c(yaw)+w*s(yaw),x*s(roll)+v*c(roll),w*c(yaw)-u*s(yaw)]
 }
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 // Omit the raised side block in close-up. Match the template exactly so
 // custom hand details using the same palette entry stay visible.
 function gripBoxes(skin,part){
   const boxes=skin.parts[part];
   if(!boxes||boxes.length<2)return boxes;
   const block=Skins.builtins[0].parts[part].find(b=>b[6]==='b');
   const index=block?boxes.findIndex(b=>block.every((v,i)=>b[i]===v)):-1;
   return index<0?boxes:boxes.filter((_,i)=>i!==index)
 }
 function hand(mesh,skin,side,x,y,z,yaw,pitch,roll){
   const boxes=gripBoxes(skin,side<0?'leftHand':'rightHand');
   if(!boxes?.length)return;
   // Imported hands can have different dimensions and off-centre pivots.
   // Centre the visible boxes on the grip without modifying the skin data.
   let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
   for(const [a,b,c,w,h,d] of boxes){
     x0=Math.min(x0,a-w/2);x1=Math.max(x1,a+w/2);
     y0=Math.min(y0,b);y1=Math.max(y1,b+h);
     z0=Math.min(z0,c-d/2);z1=Math.max(z1,c+d/2)
   }
   const size=Math.max(x1-x0,y1-y0,z1-z0);
   const scale=clamp(.035,.14/size,.17/size);
   const [u,v,w]=rotate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,yaw,pitch,roll);
   mesh.rig(boxes,skin.palette,x-u*scale,y-v*scale,z-w*scale,scale,yaw,pitch,roll)
 }
 function pour(mesh,pose,prep,time,bob){
   const {openJug,palette}=ItemModels.doughProps;
   const flowing=prep.flowing,amount=clamp(prep.amount,0,2);
   // Rotate around the lip, keeping the liquid aligned with the flour well.
   const tilt=flowing?1.66+amount*.25:.49;
   const x=flowing?.034:.139,y=(flowing?.214:.322)+bob,z=flowing?0:.018;
   const dx=Math.sin(tilt)*.013,dy=Math.cos(tilt)*.013;
   mesh.rig(openJug,palette,x+13.1*dx,y-13.1*dy,z,.013,0,0,tilt);
   pose(-1,-.338,.099-bob,.18,-.68,-.15,-.21);
   pose(1,x+13*dx+4*dy+.059,y-13*dy+4*dx,z+.041,.91,-.18,.23);
   if(!flowing)return;
   const surface=.059+KitchenFood.waterDepth(amount);
   for(let i=0;i<13;i++){
     const t=i/13,u=x*(1-t),v=y-(y-surface)*t*t;
     const base=y-(y-surface)*((i+1)/13)**2;
     const w=.024-.01*t+.002*Math.sin(time*21-i);
     mesh.box(u,base,0,w,v-base+.002,w,palette.blue);
     mesh.box(u-.004,base,w/2,.006,v-base+.002,.003,palette.sky)
   }
   for(let i=0;i<6;i++){
     const t=(time*3+i*.41)%1,r=.022+t*.042;
     mesh.box(r*Math.sin(i*8),surface+.002+.032*Math.sin(t*Math.PI),r*Math.cos(i*8),.008,.011,.008,palette.sky)
   }
 }
 // Split the inventory egg at its widest band. Both halves pivot at the
 // break, with the player's hands following the two ends of the shell.
 function halfEgg(boxes,side){
   const part=[];
   for(const [x,y,z,w,h,d,c] of boxes){
     const low=y-6.6,high=low+h;
     const a=side<0?low:Math.max(0,low),b=side<0?Math.min(0,high):high;
     if(b>a)part.push([x,a,z,w,b-a,d,c])
   }
   return part
 }
 let shells;
 function crack(mesh,pose,amount,down,bob){
   const {egg,palette}=ItemModels.doughProps;
   shells??=[halfEgg(egg,-1),halfEgg(egg,1)];
   const open=clamp((amount-.2)/.8,0,1);
   const y=.179+bob+.038*open-(!amount&&down?.04:0),z=.091*(1-open);
   for(const side of [-1,1]){
     const tilt=.62*open,x=side*.132*open;
     mesh.rig(shells[side<0?0:1],palette,x,y,z,.013,0,0,-Math.PI/2+side*tilt);
     pose(side,x+side*.176*Math.cos(tilt),y+.158*Math.sin(tilt),z+.016,side*1.12,-.22,side*(.19+tilt*.45))
   }
   if(!amount)return;
   if(open<.13){
     for(let i=-3;i<=3;i++){
       const a=.8+i*.28;
       mesh.box(.005*(i%2),y+.068*Math.sin(a)-.011,z+.068*Math.cos(a),.012,.024,.023,palette.chestnut)
     }
   }else{
     const t=clamp((open-.13)/.72,0,1),height=y-(y-.074)*t*t;
     if(t<1){
       mesh.box(0,height,0,.015,y-height+.01,.022,palette.white);
       mesh.box(0,height-.012,0,.078,.031,.07,palette.cream);
       mesh.box(0,height,0,.057,.038,.059,palette.honey);
       mesh.box(-.008,height+.038,.012,.019,.004,.012,palette.gold)
     }
   }
 }
 function rollDough(mesh,pose,f){
   const [x,surface,z]=KitchenFood.rollContact(f);
   const radius=pinRadius*.001,y=surface+radius;
   // Distance along the board drives rotation, so reversing a stroke
   // unwinds the grain and the flour marks without slipping.
   mesh.rig(drum,timber,x,y,z,.001,0,z/radius,0);
   mesh.rig(handles,timber,x,y,z,.001,0,0,0);
   for(const side of [-1,1]){
     pose(side,x+side*.379,y+.009,z+.008,side*.52,-.05,side*.13)
   }
 }
 // When lifting a filling only the hand on that side leaves the board.
 function wrap(pose,f,bob){
   const released=!f.grab&&f.transition<1&&f.release?.pointer;
   const action=released?{...f,...f.release}:f;
   const grab=(released||f.pointer?.down)&&action.grab;
   const active=grab==='butter'?-1:grab==='cheese'||grab==='appleSlices'?1:action.side||1;
   const contact=grab&&KitchenFood.grip(action);
   for(const side of [-1,1]){
     const rest=f.done?[side*.32,.12+side*bob,.32,side*.56,-.22,side*.27]:
       [side*.317,.105+side*bob,.246,side*.68,-.18,side*.23];
     if(!contact||side!==active){
       pose(side,...rest);
       continue
     }
     const [x,y,z]=contact;
     let grip;
     if(grab==='fold'){
       const lift=Math.sin(Math.PI*(action.stroke||0));
       grip=[x+side*.084,Math.max(.102,y+.038),z+.034,side*(.76+.32*lift),-.19,side*(.21+.32*lift)]
     }else{
       const offset=grab==='cheese'?.13:grab==='appleSlices'?.139:grab==='mince'?.112:.119;
       grip=[x+side*offset,Math.max(.101,y-.006),z+.041,side*1.12,-.18,side*.22]
     }
     if(released){
       // Clear the food on the way back to the near edge of the board.
       const t=f.transition*f.transition*(3-2*f.transition);
       grip=grip.map((v,i)=>v+(rest[i]-v)*t);
       grip[1]+=.066*Math.sin(t*Math.PI)
     }
     pose(side,...grip)
   }
 }
 function draw(mesh,f){
   const {skin,station,tool,pointer:p,time=0}=f;
   if(!skin?.parts)return;
   const down=!!p?.down,bob=.005*Math.sin(2.4*time),pi=Math.PI;
   const pose=(side,x,y,z,turn,pitch,roll)=>hand(mesh,skin,side,x,y,z,pi+turn,pitch,roll);
   if(tool==='knead'&&f.batch?.liquid===''){
     if(f.prep?.item==='waterJug')return pour(mesh,pose,f.prep,time,bob);
     if(f.prep?.item==='egg')return crack(mesh,pose,f.prep.amount,down,bob);
     for(const side of [-1,1])pose(side,side*.32,.115+side*bob,.18,side*.68,-.18,side*.23);
     return
   }
   if(tool==='roll'||tool==='crush')return rollDough(mesh,pose,f);
   if(tool==='coat'||f.done&&f.transition<1&&f.batch?.inputs?.includes('flour')&&
       f.batch.inputs.some(k=>k==='codFillets'||k==='squidRings')){
     const {side,reach,sweep}=KitchenFood.coatMotion(f);
     for(const s of [-1,1]){
       const r=s===side?reach:0;
       pose(s,s*(.32+(.023-.415*sweep)*r),.12+s*bob+(.014+.111*Math.sin(pi*sweep*.74))*r,
         .32-(.352-.057*sweep)*r,s*(.56+.53*r),-.22-.31*r,s*(.27+.54*r*sweep))
     }
     return
   }
   if(tool==='fill'||f.done&&f.release?.grab==='fold'&&f.transition<1)return wrap(pose,f,bob);
   if(tool==='layer'&&f.batch?.inputs?.includes('appleSlices')){
     const {x,carry,lift,reach}=KitchenFood.appleMotion(f);
     pose(-1,-.333,.093+bob,.164,-.69,-.2,-.18);
     pose(1,.33+(x+.104-.33)*reach,.11+bob+(.067+lift-.057*carry)*reach,
       .237-(.211+.09*carry)*reach,.69+.4*reach,-.21,.23);
     return
   }
   if(tool==='layer'&&f.batch?.inputs?.some(k=>k==='roastPork'||k==='friedCod')){
     const {stack,reach,meatX,meatLift,coverX,coverZ,coverLift}=KitchenFood.sandwichMotion(f);
     pose(-1,-.324+(coverX+.102)*reach,.108+bob+(.026+.089*stack+coverLift)*reach,
       .218+(coverZ-.153)*reach,-.68-.36*reach,-.22,-.21);
     pose(1,.324+(meatX-.061)*reach,.108-bob+(.072*stack+meatLift)*reach,
       .218-.15*reach,.68+.36*reach,-.22,.21);
     return
   }
   if(tool==='bake'&&f.fire){
     for(const side of [-1,1])mesh.rig(mitts[side<0?0:1],quilt,side*.338,.083+side*bob,.39,.001,side*.34,-.83,side*.32);
     return
   }
   if(tool==='fry'){
     // Park just over the rim; rotating the basket also moves the wrist.
     const x=.222,z=-.141,y=.067+bob,yaw=.369+bob*2,pitch=-.03,roll=.08;
     const [u,v,w]=rotate(0,.004,.342,yaw,pitch,roll);
     pose(-1,-.338,.099-bob,.104,-.68,-.15,-.21);
     mesh.rig(skimmer,enamel,x,y,z,.001,yaw,pitch,roll);
     pose(1,x+u,y+v,z+w,yaw+.37,-.14,.31);
     return
   }
   if(!tool||tool==='bake'||tool==='boil'&&!f.fire||(station==='pot'&&f.lid)){
     const oven=station==='oven';
     for(const side of [-1,1])pose(side,side*(oven?.35:.32),(oven?.035:.12)+side*bob,
       oven?.34:.32,side*.56,-.22,side*.27);
     return
   }
   const pot=tool==='stir'||tool==='boil';
   const [px,,pz]=p?f.point(p.x,p.y):[.161,0,.044];
   const [x,z]=pot?KitchenFood.ladlePosition(f):[clamp(px,-.31,.31),clamp(pz,-.21,.215)];
   if(tool==='knead'||tool==='layer'){
     const knead=tool==='knead',stroke=f.stroke||0;
     const rise=clamp(((f.batch?.progress||0)+stroke-2)/5,0,1);
     const press=.163+.061*rise-.017*Math.sin(stroke*pi);
     for(const side of [-1,1]){
       if(knead&&!down){
         pose(side,side*.28+(p?x*.19:0),.229+side*bob,.16+(p?z*.27:0),side*.61,-.28,side*.18);
         continue
       }
       const u=!p?side*.25:clamp(x,-.19,.19)+side*(!down?.215:knead?.107:.146);
       const v=down?(knead?press:.174):.237+side*bob;
       pose(side,clamp(u,-.337,.337),v,p?z+.03:.14,
         side*(knead?.61:1.02),down?-.14:-.28,side*(knead?.18:.34))
     }
     return
   }
   // Brace the board or the pot on the left, keeping the gesture visible.
   pose(-1,tool==='cut'?Math.min(-.338,x-.123):-.338,.099+bob,pot?.104:.18,-.68,-.15,-.21);
   let model,y,yaw,pitch,roll,gripY,gripZ,baseX=x,baseZ=z;
   if(tool==='cut'){
     // The cutting edge sits on the selected slice. Lift and cant the knife
     // between cuts so the blade clears even the top crust of a loaf.
     const clearance=f.batch?.inputs?.includes('appleFruit')?.366:
       f.batch?.inputs?.includes('tomato')?.296:f.batch?.inputs?.includes('cabbage')?.254:f.batch?.inputs?.includes('bread')?.215:
       f.batch?.inputs?.includes('porkChop')?.184:.168;
     const lift=down?0:p&&f.batch?.progress?Math.min(1,(f.transition??1)*2):1;
     const raise=(a,b)=>a+(b-a)*lift;
     model=knife;y=raise(.012,clearance+bob);
     yaw=raise(.041-.22*x,.39-1.6*x);pitch=raise(-.086,-.15);roll=raise(-.34+.55*x,-.48);
     gripY=.167;gripZ=.266
   }else if(tool==='spread'){
     model=spreader;y=down?.09:.136+bob;yaw=.91-1.48*x;pitch=down?-.18:-.31;roll=-.11;
     gripY=.006;gripZ=.262
   }else if(pot){
     model=ladle;y=down?-.026:.069+bob;yaw=.87-1.78*x;pitch=down?-.9:-.7;roll=-.16;
     // The bowl stays level in the liquid. The angled shaft joins its rim.
     mesh.rig(bowl,metal,x,y,z,.001,yaw,0,0);
     baseX+=.044*Math.sin(yaw);baseZ+=.044*Math.cos(yaw);
     gripY=.008;gripZ=.307
   }else return;
   mesh.rig(model,metal,baseX,y,baseZ,.001,yaw,pitch,roll);
   const [u,v,w]=rotate(0,gripY,gripZ,yaw,pitch,roll);
   pose(1,baseX+u,y+v,baseZ+w,yaw+.37,-.14,.31)
 }
 return {draw,hand}
})();
