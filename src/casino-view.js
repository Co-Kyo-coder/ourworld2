// Moving parts for the two island models. Dimensions here are in tile units.
// A roll supplies the final symbols or pocket before the first frame is drawn.
window.CasinoView=(()=>{
 'use strict';
 const {sin,cos,PI,min,max,abs,floor}=Math,T=PI*2;
 const gold='#f7ad3e',shine='#ffe684',brass='#ab5b29',ivory='#fff4cd',ink='#1f2436';
 const clamp=t=>min(1,max(0,t)),ease=t=>1-(1-clamp(t))**3;
 function camera(w,h,slot){
   const pitch=slot?.148:.985,yaw=slot?.121:0,sp=sin(pitch),cp=cos(pitch),c=cos(yaw),s=sin(yaw);
   const d=slot?1.68:2.33,y0=slot?1.165:1.17,z0=slot?.30:0;
   const scale=slot?min(w/1.28,h/1.75):min(w/2.08,h/1.95);
   const cy=h*.5-(slot?0:.14*scale),lens=d*scale;
   const eye=[d*cp*s,y0+d*sp,z0+d*cp*c];
   function local([x,y,z]){
     y-=y0;z-=z0;
     const back=x*s+z*c;
     return [x*c-z*s,back*sp-y*cp,d-y*sp-back*cp]
   }
   function screen([x,y,z]){return [w*.5+x*lens/z,cy+y*lens/z,1/z]}
   // Eye-space particle positions, with independent depth and rotation.
   function fromEye(x,y,z){
     const u=x*h/lens,v=(y*h-cy)/lens,a=v*sp-cp;
     return [eye[0]+z*(u*c+a*s),eye[1]-z*(v*cp+sp),eye[2]+z*(a*c-u*s)]
   }
   return {local,screen,eye,fromEye,aspect:w/h}
 }
 function ball(mesh,x,y,z,r,color,n=10){
   const point=(angle,p)=>[x+r*cos(p)*sin(angle),y+r*sin(p),z+r*cos(p)*cos(angle)];
   for(let j=0;j<6;j++){
     const a=PI*(j-3)/6,b=a+PI/6;
     for(let i=0;i<n;i++){
       const u=T*i/n,v=T*(i+1)/n;
       mesh.face([point(u,a),point(v,a),point(v,b),point(u,b)],color)
     }
   }
 }
 // Each track is a strip between two concentric rings. Raised lips and the
 // inclined wood beneath the ball are part of the same depth-tested mesh.
 const polar=(a,r,y)=>[sin(a)*r,y,cos(a)*r];
 function strip(mesh,count,r,y,R,Y,colors,start=0){
   for(let j=0;j<count;j++){
     const a=start+T*j/count,b=start+T*(j+1)/count;
     mesh.face([polar(a,r,y),polar(b,r,y),polar(b,R,Y),polar(a,R,Y)],colors[j%colors.length])
   }
 }
 function table(mesh){
   strip(mesh,48,.87,1.008,.87,1.148,['#572f2d','#603333','#703d2e']);
   strip(mesh,48,.878,1.124,.878,1.155,[gold,shine,gold]);
   strip(mesh,48,.878,1.155,.82,1.157,['#ad5d36','#b36837']);
   strip(mesh,48,.82,1.157,.808,1.16,[shine]);
   strip(mesh,48,.808,1.16,.793,1.081,[brass]);
   strip(mesh,48,.794,1.081,.716,1.069,['#70372c','#86412e']);
   strip(mesh,48,.716,1.069,.703,1.082,[gold]);
   for(let i=0;i<16;i++){
     const [x,y,z]=polar(i*T/16,.845,1.159);
     mesh.box(x-.001,y,z,.019,.004,.019,shine)
   }
 }
 const font=['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
 function digits(mesh,n,a,col){
   const text=String(n),u=cos(a),v=sin(a),scale=.0112,orient=u<0?-1:1;
   const dot=(x,y)=>{
     const t=(x-(text.length*4-1)*.5)*scale*orient,r=.626+(y-2.5)*scale*1.31*orient;
     return [v*r+u*t,1.099,u*r-v*t]
   };
   for(let j=0;j<text.length;j++)for(let y=0;y<5;y++){
     const mask=font[text[j]][y];
     for(let x=0;x<3;x++)if(mask&(4>>x)){
       const l=x+4*j;
       mesh.face([dot(l,y),dot(l+1,y),dot(l+1,y+1),dot(l,y+1)],col)
     }
   }
 }
 function wheel(mesh,f,t){
   const order=Casino.wheel,step=T/order.length,landed=order.indexOf(f.result?.number);
   const end=landed<0?PI:landed*step;
   const remaining=(PI*5-end)*(1-clamp((t-.05)/.95))**2.2,phase=end+remaining;
   const bets=Casino.numbers(f.bet?.pick);
   strip(mesh,37,.709,1.082,.478,1.082,[brass],phase-step*.5);
   for(let i=0;i<order.length;i++){
     const n=order[i],a=phase-i*step,l=a-step*.488,r=a+step*.488;
     const color=n===0?'#09ad71':i%2?'#df3234':'#191e30';
     const band=(inner,outer,y,col)=>mesh.face([polar(l,inner,y),polar(r,inner,y),polar(r,outer,y),polar(l,outer,y)],col);
     band(.481,.706,1.09,color);
     band(.575,.579,1.096,gold);
     if(bets.includes(n))band(.68,.706,1.096,shine);
     if(f.elapsedWin!=null&&i===landed)band(.483,.577,1.10,gold);
     digits(mesh,n,a,ivory);
     const lip=(d,Y)=>polar(a+step*d,.482,Y);
     mesh.face([lip(.47,1.122),lip(.53,1.122),polar(r+.009,.575,1.122),polar(r,.575,1.122)],gold);
     mesh.face([lip(.47,1.09),lip(.47,1.122),polar(r,.575,1.122),polar(r,.575,1.09)],brass)
   }
   strip(mesh,37,.49,1.093,.474,1.128,[gold,shine],phase);
   strip(mesh,37,.474,1.128,.438,1.139,['#57302b','#663129'],phase);
   strip(mesh,37,.438,1.139,.418,1.141,[gold],phase);
   strip(mesh,37,.418,1.141,.16,1.238,['#993f2a','#a04a2d','#a95431'],phase);
   strip(mesh,37,.16,1.238,0,1.238,[brass],phase);
   strip(mesh,24,.132,1.237,.094,1.272,[gold,shine],phase);
   strip(mesh,16,.094,1.27,.059,1.373,[gold,brass],phase);
   for(let j=0;j<4;j++){
     const a=phase+PI*(j+.5)/2;
     mesh.box(0,1.302,.15,.038,.034,.31,gold,([x,y,z])=>[x*cos(a)+z*sin(a),y,z*cos(a)-x*sin(a)]);
     ball(mesh,...polar(a,.287,1.325),.041,shine,6)
   }
   ball(mesh,0,1.388,0,.076,gold);
   ball(mesh,0,1.449,0,.035,'#e84631',7);
   if(f.elapsedWin!=null){
     for(let i=0;i<32;i++){
       const c=f.reduced||((i+floor(f.elapsedWin*13))%5)<3?shine:'#ed5129';
       ball(mesh,...polar(i*T/32,.842,1.163),.017,c,5)
     }
   }
   if(landed<0)return;
   // The ball circles against the drum, falls inwards, bounces on the brass
   // separators, then travels with the pocket until both come to rest.
   const drop=clamp((t-.60)/.30),start=.96;
   const arc=remaining-(PI*5-end+T*4-start)*(1-clamp((t-.05)/.83))**2;
   const r=.754-.225*drop+.012*sin(drop*PI*5);
   const h=1.116+.022*drop+abs(sin(PI*3*drop))*(1-drop)*.089;
   const [x,y,z]=polar(arc,r,h);
   ball(mesh,x,y,z,.046,'#ffffff');
   if(f.skin&&t<.17){
     const exit=ease((t-.05)/.12);
     KitchenHands.hand(mesh,f.skin,1,.723+exit*.65,1.208+exit*.15,.47+exit*.5,-.41,.26,-.53)
   }
 }
 // Pixel motifs follow the curved strip rather than floating on the glass.
 const patterns={
   shell:['.....ooo.....','..oooaaaooo..','.oabboaboaao.','oababoabobbao','obabooabooabo','obbaobbbobbao','oabbababaabbo','.oabbaaaabbo.','..oabbabbbo..','...oaaaaao...','...obbbbbo...','....ooooo....'],
   anchor:['.....ooo.....','....oaaao....','....oa.ao....','.....oao.....','..ooooooooo..','..baabaaabb..','.....oao.....','oo...oao...oo','oao..oao..oao','oabooooooobao','.oaaabbbaaao.','..oooaaaooo..','.....ooo.....'],
   beacon:['......o......','.....oao.....','....oaaao....','...ooooooo...','....obobo....','...ooooooo...','....oaaao....','....obbao....','...oabbbbo...','...oaaabbo...','...obbaaao...','..ooooooooo..','.ooooooooooo.']
 };
 const paints={shell:{o:'#7e312e',a:'#fa6344',b:'#ffb563'},anchor:{o:'#173c53',a:'#207e8b',b:'#59cbbd'},beacon:{o:'#742831',a:'#e32732',b:'#ffbe47'}};
 const symbols=Object.keys(patterns);
 function reel(mesh,x,key,t){
   const phase=(1-t)**2*T*2;
   const point=(u,a,r)=>[x+u,1.15+sin(a)*r,.075+cos(a)*r];
   const patch=(u,v,a,b,r,c)=>mesh.face([point(u,a,r),point(v,a,r),point(v,b,r),point(u,b,r)],c);
   for(let j=-10;j<10;j++){
     patch(-.1,.1,j*.08,(j+1)*.08,.308,abs(j+.5)>8?'#d19a5b':abs(j+.5)>6?'#f0c77d':ivory)
   }
   for(let p=-16;p<=1;p++){
     const center=phase+p*.82;
     if(abs(center)>1.14)continue;
     const type=symbols[(symbols.indexOf(key)+p+18)%3],art=patterns[type];
     for(let row=0;row<art.length;row++){
       const a=center+(.5*art.length-row)*.046;
       if(abs(a)>.799)continue;
       const line=art[row];
       for(let i=0;i<line.length;){
         const k=line[i],first=i;
         while(line[i]===k)i++;
         if(k!=='.')patch((first-6.5)*.0134,(i-6.5)*.0134,a,a-.046,.31,paints[type][k])
       }
     }
   }
 }
 function cabinet(mesh){
   const B=mesh.box;
   for(const s of [-1,1]){
     for(const j of [-1,1])B(-.064+s*.111,1.15+j*.216-.05,.315,.014,.10,.03,brass);
     B(-.064+s*.11,.937,.339,.01,.425,.018,brass);
     for(let j=0;j<4;j++){
       const u=-.064+s*(.345-j*.008);
       B(u,1.107+j*.011,.389,.018,.088-j*.022,.013,'#f34328')
     }
     B(-.064+s*.363,.254,.352,.04,.44,.055,brass);
     B(-.064+s*.363,.276,.382,.014,.4,.012,gold);
     for(const y of [.305,.627,.895,1.426])B(-.064+s*.366,y,.39,.02,.02,.02,shine)
   }
   for(const y of [.871,1.423])B(-.064,y,.292,.745,.023,.047,shine);
   for(let j=0;j<4;j++)B(.084,.847,.357+j*.012,.119,.005,.006,j%2?ink:brass);
   B(-.218,.87,.378,.152,.007,.083,'#ff9f4a');
   B(-.064,.595,.397,.47,.015,.031,brass);
   B(-.064,.564,.397,.41,.012,.031,gold)
 }
 function slots(mesh,f,t){
   const finals=f.result?.reels||symbols;
   for(let j=0;j<3;j++)reel(mesh,-.284+j*.22,finals[j],clamp((t-.09)/(.56+.175*j)));
   const pull=sin(PI*clamp((t-.045)/.33))**2,a=.20+1.08*pull;
   const x=.466,y=.802+.554*cos(a),z=-.078+.554*sin(a);
   mesh.box(.421,.742,-.078,.14,.088,.091,brass);
   ball(mesh,x,.802,-.078,.062,gold,7);
   mesh.box(x,0,0,.043,.556,.043,ivory,([u,v,w])=>[u,.802+v*cos(a)-w*sin(a),-.078+w*cos(a)+v*sin(a)]);
   ball(mesh,x,y,z,.081,'#ed3931');
   ball(mesh,x-.024,y+.045,z+.052,.022,'#ffac6b',6);
   if(f.skin&&t<.47){
     const exit=1-ease(t/.11)+ease((t-.30)/.17);
     KitchenHands.hand(mesh,f.skin,1,x+.038+exit*.42,y-.02-exit*.26,z+.041+exit*.37,.23,-.45+a,-.28)
   }
   const win=f.elapsedWin;
   for(let j=0;j<11;j++){
     const active=win!=null||t<1;
     const lit=!active||f.reduced||((j+floor((win??t*2)*9))%4)<2;
     const u=-.064+(j-5)*.072;
     ball(mesh,u,1.535,.281,.021,lit?'#fff996':'#cb5427',5)
   }
 }
 const paper=['#ff5663','#ffd042','#52f9ed','#ff8ac8','#fff6cc','#ab8aff','#76e773'];
 function celebrate(mesh,cam,{elapsedWin:t,big,reduced}){
   const rnd=(j,k)=>Iso.hash(j,k,big?213:971),aspect=cam.aspect;
   function fleck(x,y,z,u,v,w,col){
     const P=(a,b)=>cam.fromEye(x+a*u-b*v*w,y+a*v+b*u*w,z);
     mesh.face([P(-1,-1),P(1,-1),P(1,1),P(-1,1)],col)
   }
   // Two confetti cannons, with staggered bursts, gravity and slowly tumbling
   // strips. Cosmetic randomness never consumes a gameplay roll.
   const count=reduced?34:big?182:92;
   for(let i=0;i<count;i++){
     const a=t-.34*rnd(i,0)-(big&&i%3===1?1.03:0);
     if(a<0)continue;
     const side=i%2?1:-1,z=.65+rnd(i,1)*.37;
     const x=side*aspect*(.47-(.09+.46*rnd(i,2))*a)+.062*sin(a*5+i)*a;
     const y=.92-(1.4+.97*rnd(i,3))*a+1.12*a*a;
     if(y>1.04||y<-.04)continue;
     const size=(.008+.012*rnd(i,4))*(big?1.15:1),ang=i+a*(3+7*rnd(i,5));
     fleck(x,y,z,size*cos(ang),size*sin(ang),.06+.37*abs(sin(6*a+i)),paper[i%paper.length])
   }
   if(reduced)return;
   // Rockets blossom into short golden trails around the win panel.
   for(let j=0;j<(big?8:4);j++){
     const age=(t-j*(big?.33:.51))/.74;
     if(age<0||age>=1)continue;
     const x=(j%2?1:-1)*(.16+.2*rnd(j,6))*aspect,y=.18+rnd(j,7)*.41;
     const r=(.12+.12*rnd(j,8))*ease(age);
     for(let k=0;k<20;k++){
       const a=T*k/20+j,u=cos(a),v=sin(a),len=(1-age)*.035;
       const d=r*(k%2?.68:1);
       fleck(x+d*u,y+d*v+.13*age*age,.78,u*len,v*len,.096,k%3?shine:paper[j%paper.length])
     }
   }
   for(let i=0;i<30;i++){
     const a=t*1.6+i*.829,l=.031*max(0,sin(T*a))**5*min(1,(big?3.4-t:2.6-t)*3);
     if(l<.004)continue;
     const x=(rnd(i,10)-.5)*aspect,y=rnd(i,11)-t*.016;
     fleck(x,y,.56,l,0,.13,ivory);
     fleck(x,y,.56,0,l*1.48,.10,shine)
   }
 }
 function draw(canvas,kind,f){
   const ratio=(canvas.clientWidth||640)/(canvas.clientHeight||420);
   const w=Math.round(min(768,max(392,396*ratio),640*ratio)),h=Math.round(w/ratio);
   if(!w||!h)return;
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   const slot=kind==='slotMachine',cam=camera(w,h,slot);
   KitchenView.scene(canvas,{...f,station:kind,fullModel:true},cam,kind,mesh=>{
     Buildings.make(kind+':working',mesh);
     if(slot)cabinet(mesh);else table(mesh)
   },mesh=>{
     if(slot)slots(mesh,f,f.progress);else wheel(mesh,f,f.progress);
     if(f.elapsedWin!=null)celebrate(mesh,cam,f)
   })
 }
 return {draw}
})();
