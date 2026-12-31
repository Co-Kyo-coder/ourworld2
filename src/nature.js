// Trees, bushes and rocks share the world-space mesh renderer with buildings.
// Ore, small ground details and crops use cached pixel sprites.
(() => {
  "use strict";
  const TAU = Math.PI * 2, SIN = .574, COS = .819;
  const round = Math.round, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const palette = s => s.split(" ").map(hex => {
    const rgb = parseInt(hex, 16);
    return ((rgb >>> 16) | (rgb & 65280) | ((rgb & 255) << 16) | 0xff000000) >>> 0;
  });
  const ink = palette("203446 27433e 4c6787");
  const fir = palette("142f3d 19444b 1c5651 236c59 368557 50a453 7fbb53 b1d869 dcf284");
  const frost = palette("14243a 1e3852 284b65 37667a 577e9e 7b9cbc a6c5d8 d3e7ef f8ffff");
  const spruce = palette("152d38 134043 145451 19675d 2a8066 429775 67b783 8cd087 cae996");
  const rime = palette("172e42 224350 285c63 39757b 5d8e9c 8bb2c2 b9d5e6 e3f0fa ffffff");
  const birch = palette("273543 465163 707985 9daab4 c8cdd0 e6e2d8 f4eee1 fffff9");
  const leaf = palette("193f3d 1a5442 2e7542 499540 6ca836 8cc03b b2d34b d6e960 f4f390");
  const orchard = palette("1d3940 215644 337747 569542 88b03c b4c544 d4dc53 e9e879 fff8a7");
  const autumn = [
    palette("472e37 723337 993733 b5462d d85128 eb6b2c ff8e37 ffa345 ffd264"),
    palette("493731 78422d 985629 b8712b df8c23 fcae29 ffce40 ffe673 fff4af"),
    palette("422c3b 682d3c 883441 a03936 c74233 e84932 f76d37 ff8f49 ffb358")
  ];
  const stone = palette("293649 425368 637588 8495a2 abb8b8 ced5cb e4e6da fff4d4");
  const gem = palette("16344b 134771 14739a 299fc2 33d6dd 7cf5e7 bffff8 ffffff");
  const bark = palette("392d35 5f3c37 865434 a4703f c3894e deac65 f6cf8a ffe3ab");
  const red = palette("6a2532 962936 c03034 e5462e ff6b37 ff9361 ffeaaa");
  const root = palette("753847 983e57 c85965 f27c69 f59c74 e5cfb2 fff3d8 fffff4");
  const gold = palette("80392a b65520 e58822 f8a523 ffd342 ffea74 fff8ba");
  const flowers = [
    palette("8f7232 f6c447 fff9e6 ffffff"),
    palette("ad4b28 f78e16 ffd934 fff485"),
    palette("a74559 e75755 ff8372 ffd8b5"),
    palette("88405e d5527c ff85a4 ffc6bb")
  ];
  const sprites = new Map();
  // Keep wind, interaction and shadows on the same local tree variant.
  function species(w,kind){
    if(w.theme==='snow'&&kind==='pine')return 'snowpine';
    if(w.map?.id==='timberland'||w.map?.id==='nursery')return kind==='pine'?'larch':kind==='apple'?'autumnApple':kind;
    return kind
  }
  function treeKey(kind,variant){
    return 'tree:'+kind+':'+(variant&(kind==='apple'||kind==='autumnApple'?7:15))
  }
  function modelKey(kind,variant){
    return kind==='bush'||kind==='rock'?'nature:'+kind+':'+(variant&7):treeKey(kind,variant)
  }
  // A gust travels across the ground. Nearby crowns move together, with
  // a little independent flutter and a stronger response during storms.
  function wind(o,time,weather){
    const phase=.57*o.x+.24*o.z,seed=Iso.hash(o.x*10,o.z*10,163)*TAU;
    const gust=Math.sin(time*1.72-phase)+.43*Math.sin(time*2.8-phase*.65+seed);
    const strength=1.85+1.1*((weather.rain||0)+(weather.snow||0));
    return clamp(round(gust*strength),-4,4)
  }
  function mesh(key,face,{roots=true}={}){
    const [,kind,id]=key.split(':'),variant=Number(id),form=variant%8;
    const snow=kind==='snowpine',fruit=kind==='apple'||kind==='autumnApple',side=variant<8?-1:1;
    const larch=kind==='larch';
    const colors=kind==='autumnApple'?autumn[form%3===0?0:1]:larch&&form!==1?autumn[variant%3]:
      fruit?(form%3===1?orchard:leaf):snow?(form%2?rime:frost):(form%2?spruce:fir);
    // Foliage palettes above are little-endian RGBA; the mesh takes RGB.
    const rgb=c=>((c&255)<<16)|(c&65280)|((c>>16)&255);
    let seed=0;
    const rand=()=>Iso.hash(variant,++seed,283),wiggle=r=>(rand()*2-1)*r;
    const vec=(p,a,r,h)=>[p[0]+Math.cos(a)*r,p[1]+h,p[2]+Math.sin(a)*r];
    function join(a,b,shade){
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        face([a[i],a[j],b[j],b[i]],rgb(shade(i)))
      }
    }
    function limb(a,b,r,t,p=bark){
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],d=Math.hypot(dx,dy,dz);
      const angle=Math.atan2(dz,dx),u=Math.cos(angle),v=Math.sin(angle),count=r>.095?7:4;
      const ring=(center,w)=>Array.from({length:count},(_,i)=>{
        const q=-i*TAU/count,c=Math.cos(q)*w,s=Math.sin(q)*w;
        return [center[0]-v*c+u*s*dy/d,center[1]-s*Math.hypot(dx,dz)/d,center[2]+u*c+v*s*dy/d]
      });
      const end=ring(b,t);
      join(ring(a,r),end,i=>p[2+(i+variant)%3]);
      face(end,rgb(p[4]))
    }
    // Lobed crowns and individual apples, with irregular rings around a
    // vertical axis. The far clusters disappear behind nearer boughs.
    function cluster(center,r,h,p,bright=0){
      const n=p===red?5:8,phase=rand()*TAU;
      const profile=Array.from({length:n},(_,i)=>[i*TAU/n+phase,1+wiggle(.16),wiggle(.15)]);
      let last;
      for(const [w,y,tone] of [[.08,-.83,0],[.86,-.38,1],[1,.16,3],[.67,.76,5],[.04,1,7]]){
        const ring=profile.map(([a,m,k])=>vec(center,a,r*w*m,h*(y+w*k)));
        if(last)join(last,ring,()=>p[clamp(round(tone+bright+wiggle(.75)),0,p.length-1)]);
        last=ring
      }
      face(last,rgb(p[p.length-1]))
    }
    const twist=rand()*TAU,origin=[0,-.07,0],fork=[0,.55,0];
    if(kind==='bush'){
      const p=variant%3===1?orchard:leaf,scale=1+wiggle(.12);
      const center=[0,.22,0];
      for(let i=0;i<7;i++){
        const a=twist+i*TAU/7,base=vec(center,a,.245*scale,wiggle(.047));
        limb(origin,base,.042,.019);
        cluster(base,(.18+wiggle(.032))*scale,.22,p,-.48)
      }
      for(let i=0;i<4;i++){
        const a=twist+i*TAU/4;
        cluster(vec(center,a,.157*scale,.21+wiggle(.05)),.191*scale,.205,p,.12)
      }
      cluster(vec(center,twist,.059,.34+wiggle(.052)),.177*scale,.18,p,.58);
      return
    }
    if(kind==='rock'){
      // Irregular facets share their edges, including the sloping cap.
      function stoneBlock(base,r,h,n){
        const phase=rand()*TAU,lean=wiggle(.24);
        const rim=Array.from({length:n},(_,i)=>[phase+i*TAU/n+wiggle(.1),1+wiggle(.14),wiggle(.14)]);
        let last;
        for(const [w,y,tone] of [[.79,-.11,0],[1,.19,2],[.85,.66,3],[.49,.96,5]]){
          const offset=vec(base,twist,y*r*lean,h*y);
          const ring=rim.map(([a,d,k])=>vec(offset,a,r*w*d,h*k));
          if(last)join(last,ring,()=>stone[clamp(round(tone+wiggle(.82)),1,6)]);
          last=ring
        }
        const peak=vec(base,twist,.11*r,h*1.07);
        for(let i=0;i<n;i++)face([last[i],last[(i+1)%n],peak],rgb(stone[rand()>.48?6:5]))
      }
      const h=.54+wiggle(.083);
      stoneBlock([0,0,0],.372,h,8);
      stoneBlock(vec(origin,twist,.338,.066),.185,.284,6);
      stoneBlock(vec(origin,twist+2.4,.366,.065),.148,.22,5);
      if(variant%4!==3)for(let i=0;i<3;i++){
        const a=twist+.48*i;
        cluster(vec([0,h*.94,0],a,.136+wiggle(.04),wiggle(.017)),.083,.045,leaf,-2)
      }
      return
    }
    const width=fruit?.204:form===2?.113:.158;
    const trunk=larch&&form%2===0&&side>0?birch:bark;
    limb(origin,fork,width*1.32,width,trunk);
    if(roots)for(let j=0;j<4;j++)limb([0,.27,0],vec(origin,j*TAU/4+twist,width*2.1,.08),width*.59,.031,trunk);
    if(fruit){
      const h=[1.45,1.61,1.81,1.55,2.1,1.39,1.79,1.7][form];
      const r=[.61,.5,.72,.4,.62,.47,.64,.51][form],lean=vec([0,h,0],twist,.22,0);
      limb(fork,lean,width,.11);
      for(let i=0;i<8;i++){
        const a=twist+i*TAU/8,p=vec(lean,a,r+wiggle(.09),wiggle(.2));
        if(i%2===0)limb(fork,p,.106,.047);
        cluster(p,.47+wiggle(.06),.5,colors,-.35);
        const apple=vec(p,a,.475,-.035+wiggle(.19));
        cluster(apple,.135,.14,red,-1.65);
        limb(apple,vec(apple,a,.03,.19),.021,.011)
      }
      for(let i=0;i<4;i++)cluster(vec(lean,twist+i*TAU/4,r*.5,.44+wiggle(.13)),.49,.53,colors,.47);
      if(form%2)cluster(vec(lean,twist,.16,.83),.45,.43,colors,.62);
      return
    }
    if(larch&&form%2===0){
      // Bare lower forks and staggered canopies break up the evergreen spires.
      const top=[2.56,3.09,1.95,2.83][form/2],scale=top/2.73;
      const tip=vec([0,top,0],twist,.18,0);
      limb(fork,tip,.154,.067,trunk);
      for(let i=0;i<8;i++){
        const a=twist+i*2.4,root=vec(fork,twist,.01*i,.35+i*.116*scale);
        const end=vec(tip,a,(.94-.068*i)*scale,(-.78+i*.11+wiggle(.14))*scale);
        limb(root,end,.095,.037,trunk);
        if(i<2&&form===4)continue;
        cluster(end,(.55+wiggle(.08))*scale,.56*scale,colors,i*.12-.85);
        if(i%2)cluster(vec(end,a+.8,.26,.25),.35*scale,.41*scale,colors,.07)
      }
      cluster(tip,.59*scale,.58*scale,colors,.57);
      return
    }
    if(snow&&form===7){
      const wood=side<0?birch:bark,tip=vec(fork,twist,.34,2.62);
      limb(fork,tip,width,.045,wood);
      for(let i=0;i<10;i++){
        const a=twist+i*2.4,root=vec(fork,twist,.03*i,.23+i*.205);
        const elbow=vec(root,a,.55-i*.031,.39+wiggle(.17)),end=vec(elbow,a,.25,.62+wiggle(.2));
        limb(root,elbow,.082,.054,wood);limb(elbow,end,.059,.021,wood);
        for(const s of [-1,1])limb(elbow,vec(elbow,a+s,.31,.35+wiggle(.25)),.042,.013,wood);
        if(i<7)limb(vec(root,a,0,.077),vec(elbow,a,.02,.055),.053,.046,frost.slice(4))
      }
      return
    }
    if(form===6){
      const elbow=vec(fork,twist,.29,.91),tip=vec(elbow,twist,-.12,1.39);
      limb(fork,elbow,width,.12);limb(elbow,tip,.12,.062);
      for(let i=0;i<7;i++){
        const a=twist+i*2.4,end=vec(elbow,a,i===6?.12:.81-i*.052,.18+i*.22);
        limb(elbow,end,.1,.044);
        if(snow){
          cluster(end,.66-i*.028,.28,spruce,-1);
          cluster(vec(end,a,.03,.155),.585-i*.028,.26,colors,1.65)
        }else cluster(end,.61-i*.028,.34,colors,.3)
      }
      return
    }
    const [radius,top,base,widths,lean]=[
      [.91,3.87,.88,[1,.89,.72,.52,.32],.11],
      [.58,4.42,1,[1,.94,.87,.74,.56,.36],.08],
      [.57,2.26,.61,[1,.72,.43],.1],
      [1.1,3.13,.98,[1,.76,.51,.32],.08],
      [.88,3.59,1.32,[1,.81,.56,.4],.77],
      [.66,3.72,1.07,[1,.86,.64,.42],.41],
      null,[.78,3.18,.72,[.84,1,.81,.67,.44],.14]
    ][form];
    function crown(angle,radius,top,base,widths,lean){
      const step=(top-base)/(widths.length+.62);
      const axis=y=>vec([0,y,0],angle,lean*(y-.55)/(top-.55),0);
      limb(fork,axis(top-.24),width,.032);
      for(let j=0;j<widths.length;j++){
        const y=base+j*step,r=widths[j]*radius,rise=step*(j===widths.length-1?1.62:1.93);
        const phase=rand()*TAU,n=20-2*j;
        const ribs=Array.from({length:n},(_,i)=>{
          const a=phase+i*TAU/n,wind=form===4?Math.cos(a-angle)*.39:0;
          return [a,r*((i%2?.72:1)+wiggle(.11)+wind),r*((i%2?.1:-.16)+wiggle(.112))]
        });
        let last;
        for(const [breadth,height,tone] of [[.05,.05,1],[1,0,1],[.9,.13,3],[.65,.32,snow?6:4],[.31,.58,snow?7:5],[.01,1,snow?8:6]]){
          const center=axis(y+rise*height);
          const ring=ribs.map(([a,d,droop])=>vec(center,a,d*breadth,droop*breadth));
          if(last)join(last,ring,i=>colors[clamp(round(tone+wiggle(.92)+j*.21-(form===4&&Math.cos(ribs[i][0]-angle)<0?1:0)),0,8)]);
          last=ring
        }
      }
    }
    if(form===5)crown(twist+Math.PI,.59,top*.79,.94,[1,.77,.49],.68);
    crown(twist,radius+wiggle(.052),top+wiggle(.14),base,widths,lean)
  }

  function bake(kind, variant) {
    let seed = Math.imul(variant + 131, 8243959);
    const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
    const wiggle = n => (rand() * 2 - 1) * n;
    const W = 84, H = 112, ox = W >> 1, oy = H - 12;
    const pixels = new Uint32Array(W * H);
    const depths = new Float32Array(W * H).fill(-Infinity);
    let contour = ink[0];
    function put(x, y, color, depth = 500) {
      x = round(x) + ox;
      y = oy - round(y);
      if (x < 0 || x >= W || y < 0 || y >= H) return;
      const i = x + y * W;
      if (depth < depths[i]) return;
      depths[i] = depth;
      pixels[i] = color;
    }
    function line(x, y, x2, y2, color, depth) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2-x), Math.abs(y2-y))));
      for (let i=0; i<=n; i++) put(x+(x2-x)*i/n, y+(y2-y)*i/n, color, depth);
    }
    function disk(x, y, rx, ry, color, depth) {
      for (let j=-ry; j<=ry; j++) {
        const w = round(rx * Math.sqrt(1 - j*j/(ry*ry)));
        line(x-w, y+j, x+w, y+j, color, depth);
      }
    }
    // Lathe sections. Each vertex is projected before rasterization, retaining
    // its camera depth so a branch can wrap behind the trunk and into the light.
    function project(x, y, z) {
      return [x, y*COS-z*SIN, z*COS+y*SIN];
    }
    function tri(a, b, c, color) {
      const dx1 = b[0]-a[0], dx2 = c[0]-a[0], dy1 = b[1]-a[1], dy2 = c[1]-a[1];
      const det = dx1*dy2-dx2*dy1;
      if (Math.abs(det) < .0001) return;
      const x0 = Math.ceil(Math.min(a[0],b[0],c[0])), x1 = Math.floor(Math.max(a[0],b[0],c[0]));
      const y0 = Math.ceil(Math.min(a[1],b[1],c[1])), y1 = Math.floor(Math.max(a[1],b[1],c[1]));
      for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
        const u = ((x-a[0])*dy2 - (y-a[1])*dx2) / det;
        const v = ((y-a[1])*dx1 - (x-a[0])*dy1) / det;
        if (u >= -.0001 && v >= -.0001 && u+v <= 1.0001)
          put(x,y,color,a[2]+(b[2]-a[2])*u+(c[2]-a[2])*v);
      }
    }
    function lathe(n, rows, vertex, shade) {
      let last;
      for (let j=0; j<rows; j++) {
        const ring = Array.from({length:n}, (_,i) => vertex(i,j));
        if (last) for (let i=0; i<n; i++) {
          const k = (i+1)%n, color = shade(i,j-1);
          tri(last[i],last[k],ring[k],color);
          tri(last[i],ring[k],ring[i],color);
        }
        last = ring;
      }
    }
    function boulder(x, y, z, r, h, crystal = false, p = crystal ? gem : stone) {
      const n=6+(!crystal?2:0), phase=rand()*TAU, drift=crystal ? x*.5+wiggle(2):wiggle(1.2);
      const top=crystal ? .75 : .66;
      const rows = [[-.12,.78],[.16,1],[top,crystal?.98:.81],[1,crystal?0:.41],[1,0]];
      const irreg = Array.from({length:n}, () => 1+wiggle(crystal?.035:.15));
      lathe(n, rows.length, (i,j) => {
        const t=i*TAU/n+phase, width=r*rows[j][1]*irreg[i];
        const ty=rows[j][0];
        return project(x+width*Math.cos(t)+drift*ty, y+h*ty+(j<3&&!crystal?wiggle(1):0), z+width*Math.sin(t));
      }, (i,j) => {
        const light=-Math.cos((i+.5)*TAU/n+phase-.27);
        const index = [1,2.2,4.2,5.8][j]+light*(crystal?2.6:1.52) + wiggle(.36);
        return p[clamp(round(index),0,p.length-1)];
      });
    }
    function ore() {
      boulder(0,0,0,9.4,12+wiggle(1.4));
      boulder(-7,0,3,4.7,6.8);
      boulder(7,0,4,4,5);
      if(kind==="goldVein"){
        // Low, irregular nuggets set into the exposed face, unlike the
        // tall blue crystals on an iron deposit.
        boulder(-6,6,1,4.1,9,false,gold);
        boulder(1,9,-1,5,10,false,gold);
        boulder(7,5,1,3.8,7,false,gold);
        boulder(2,4,7,3.8,6,false,gold);
        boulder(-4,1,8,2.5,4,false,gold);
        const x=round(wiggle(2))-1,y=16;
        line(x-2,y,x+2,y,gold[6]);line(x,y-2,x,y+2,gold[6]);put(x,y,gem[7]);
        return
      }
      boulder(-6,4,1,3.6,12,true);
      boulder(2,7,1,4.7,16,true);
      boulder(8,4,2,3.2,10,true);
      boulder(-2,2,8,2.4,7,true);
    }
    function bloom(x, y, variety) {
      const p=flowers[variety];
      line(x-1,y-1,x+1,y-1,p[0]);
      line(x-1,y,x+1,y,p[2]); put(x,y+1,p[3]); put(x,y,p[1]); put(x,y-1,p[2]);
    }
    function meadow(type) {
      const reed = type==="reed", flower = type==="flowers";
      contour = 0;
      const w=reed?7:flower?6:3;
      for (let i=0; i<(reed?16:flower?11:6); i++) {
        const x=round(wiggle(w)), y=round(wiggle(1)), h=round((2+rand()*3)*(reed?2.6:1));
        const dx=round(x*.4+wiggle(1.4));
        line(x*.77,y,x+dx,y+h,leaf[reed?1:2]);
        line(x*.77-1,y+1,x+dx-1,y+h-1,leaf[4]);
        put(x+dx-1,y+h,leaf[6]);
      }
      if (reed) {
        for (let i=0; i<3; i++) {
          const x = -4+i*4, y = round(15+wiggle(3));
          line(x,0,x,y,leaf[2]); line(x,y-3,x,y,bark[1]); line(x-1,y-2,x-1,y,bark[4]); put(x-1,y+1,bark[6]);
        }
      } else if (flower) {
        const variety=[0,0,1,2,3,0,1,2][variant];
        for (let i=0;i<3;i++) {
          const x=-5+i*5, y=round((i%2===0?4:7)+wiggle(1));
          line(x,0,x,y,leaf[2]); bloom(x,y,i===2 && variant%2===0 ? (variety===0?1:0) : variety);
        }
      }
    }
    // Low, unoutlined details stay visually secondary to collectable props.
    function groundCover(kind){
      contour=0;
      const snow=kind==='frostTwig'||kind==='sedge'||kind==='cones';
      const shadow=snow?frost[6]:leaf[3];
      if(kind==='twig'||kind==='frostTwig'){
        const flip=variant%2?1:-1, length=6+variant%4, ty=(variant%3-1)*3;
        const joint=round(wiggle(2)),bend=round(wiggle(2));
        const lines=[[-length,-ty,joint,bend],[joint,bend,length,ty]];
        if(variant!==3)lines.push([joint,bend,3,ty>0?-4:5]);
        if(variant%3===0)lines.push([joint-3,bend,0,-5],[length-3,ty,length+2,ty+3]);
        for(const [a,b,c,d] of lines)line(a*flip,b-1,c*flip,d-1,shadow);
        for(const [a,b,c,d] of lines)line(a*flip,b,c*flip,d,bark[1]);
        line(-length*flip,-ty+1,joint*flip,bend+1,bark[3]);
        put(-length*flip,-ty+1,bark[6]);
        if(snow)line(-length*flip,-ty+2,(joint-2)*flip,bend+2,frost[8]);
        if(variant===1||variant===6)for(let i=1;i<=5;i++){
          const x=(length-i)*flip;
          const y=ty*(1-i/length);
          line(x,y,x+2*flip,y+1+i%3,fir[i%2?4:3]);line(x,y,x+flip,y-1-i%2,fir[2])
        }
      }else if(kind==='sedge'){
        disk(0,0,5,1,shadow);
        for(let i=-2;i<=2;i++){
          const h=round(5+wiggle(3));
          line(i,0,i*3,h,bark[3]);line(i,1,i*3-1,h,bark[5]);
          if(i%2)line(i*3,h,i*3,h+2,variant%3?bark[2]:red[3])
        }
        line(-4,1,0,1,frost[8])
      }else if(kind==='caps'){
        for(const [x,h] of [[-3,3],[2,5]]){
          disk(x,0,3,1,shadow);line(x,1,x,h,bark[7]);
          disk(x,h,3,2,variant%2?red[2]:bark[3]);line(x-2,h+1,x,h+1,gold[3]);
          put(x+1,h+1,bark[7]);put(x-2,h,bark[7])
        }
      }else{
        const p=kind==='cones'?bark:kind==='shells'?root:stone;
        for(let i=0;i<2+variant%2;i++){
          const x=i*6-5+round(wiggle(2)),y=round(wiggle(3)),r=i?2:3;
          disk(x,y,r+1,1,kind==='shells'?bark[5]:kind==='shingle'?stone[3]:shadow);
          disk(x,y+1,r,2,p[1]);disk(x-1,y+2,r-1,1,p[4]);put(x-1,y+3,p[6]);
          if(kind==='cones'){put(x-1,y+2,p[1]);put(x+1,y+1,p[4]);put(x,y+4,p[2])}
          if(kind==='shells'){put(x,y+1,p[6]);line(x+1,y+1,x+1,y+2,p[5])}
        }
      }
    }
    function crop(herb, stage) {
      contour = ink[1];
      const w=stage===2?8:stage===1?6:4, h=stage===2?11:stage===1?7:4;
      const y = !herb && stage===2?6:1;
      if (!herb && stage===2) {
        disk(0,4,6,4,root[0]);
        disk(0,4,5,4,root[5]);
        disk(-1,4,4,3,root[6]);
        disk(0,6,5,3,root[2]);
        disk(-1,6,4,2,root[3]);
        line(-4,6,-3,7,root[7]); put(-4,5,root[4]); put(0,0,root[7]);
      }
      for (let i=0;i<(stage+1)*2+1;i++) {
        const t = i/((stage+1)*2)*2-1;
        const tx = round(t*w), ty = y + round((1-Math.abs(t)*.55)*h+wiggle(1));
        const sign=t>0?1:-1;
        line(0,y,tx,ty,leaf[1]);
        line(0,y+1,tx,ty+1,leaf[5]);
        line(0,y,tx-sign,ty,leaf[3]);
        if (stage>0) {
          line(tx,ty+2,tx-sign*2,ty-1,leaf[4]);
          line(tx,ty+2,tx-sign,ty+2,leaf[7]);
        }
      }
      if (herb && stage===2) {
        for (let i=0;i<3;i++) {
          const x = -5+i*5, top=round((i===1?20:16)+wiggle(1));
          line(x*.5,3,x,top,leaf[3]);
          if(kind.startsWith('herb')){
            // Pink, two-lobed heartgrass flowers. Sulfur grass has golden spikes.
            for(const s of [-1,1])disk(x+s*2,top,2,2,flowers[3][1]);
            for(let y=0;y<4;y++)line(x-3+y,top-y,x+3-y,top-y,flowers[3][2]);
            put(x-2,top+1,flowers[3][3]);
            continue
          }
          for (let j=0;j<4;j++) {
            const y = top-2*j;
            line(x-2,y,x,y-2,gold[1]); line(x-2,y+1,x,y-1,gold[4]);
            line(x+2,y,x,y-2,gold[0]); line(x+2,y+1,x,y-1,gold[3]);
            put(x-2,y+1,gold[6]); put(x,y,gold[5]);
          }
          put(x,top+2,gold[6]);
        }
      }
    }
    switch (kind) {
      case "goldVein": case "ore": ore(); break;
      case "leaves":{
        contour=0;
        for(let i=0;i<6;i++){
          const x=round(wiggle(8)),y=round(wiggle(4)),dx=i%2?-1:1,p=autumn[(variant+i)%3];
          line(x-1,y-1,x+1,y-1,bark[3]);
          line(x-dx,y-1,x+dx,y+1,p[5]);line(x,y,x+dx*2,y+1,p[7]);put(x-dx,y,p[4])
        }
        break
      }
      case "wheat":{
        contour=0;
        for(let i=-4;i<=4;i++){
          const x=i*2,y=round(wiggle(1)),h=round(7+wiggle(2.5)),a=x+round(wiggle(2));
          line(x,y,a,h-1,bark[2]);line(x-1,y,a-1,h-1,gold[3]);
          line(a-1,h-1,a,h+2,bark[4]);line(a-2,h,a-1,h+3,gold[4]);
          line(a,h+2,a,h+4,gold[5]);put(a-1,h+4,gold[6])
        }
        break
      }
      case "flowers": case "reed": case "grass": meadow(kind); break;
      case "weeds":{
        contour=0;
        disk(0,1,7,2,leaf[1]);
        const scale=.52+.096*variant;
        for(let i=0;i<12+variant;i++){
          const x=round(wiggle(4+variant%4)),y=round(wiggle(1)),u=x+round(x*.54+wiggle(2));
          const h=round((4+rand()*8-Math.abs(x)*.38)*scale),dry=(variant+i)%4===0;
          const dark=dry?bark[2]:orchard[1],light=dry?bark[5]:orchard[4+i%3];
          line(x*.62,y,u,h,dark);line(x*.62-1,y+1,u-1,h-1,light);
          if(variant%3&&i%5===0){
            line(u,h,u+1,h+3,light);line(u+1,h+3,u+2,h+5,bark[4]);put(u+1,h+5,bark[6])
          }else put(u-1,h,light)
        }
        break
      }
      case "frostTwig": case "twig": case "sedge": case "caps":
      case "cones": case "shingle": case "shells": groundCover(kind); break;
      case "tuft":
        contour = ink[2];
        disk(0,2,8,3,frost[5]); disk(-1,3,7,3,frost[7]); disk(-2,5,5,2,frost[8]);
        disk(6,1,4,2,frost[6]); disk(5,2,3,2,frost[8]);
        break;
      case "softWire0": case "softWire1": case "softWire2": {
        const stage=Number(kind.slice(-1));
        crop(true,Math.min(stage,1));
        if(stage)for(const x of [-6,0,6]){
          const h=(stage===2?18:10)-(x?4:0),r=stage+1;
          line(0,2,x,h,frost[5]);disk(x,h,r+1,r+1,frost[4]);disk(x,h+1,r,r,frost[7]);disk(x-1,h+2,1,1,frost[8])
        }
        break
      }
      case "wheat0": case "wheat1": case "wheat2": {
        const stage=Number(kind.slice(-1)),ripe=stage===2;
        contour=ripe?bark[1]:leaf[0];
        for(let i=-2;i<=2;i++){
          const base=i*2,x=(stage?6:3)*i+round(wiggle(.6)),h=5+4*stage-Math.abs(i)*(ripe?2:1)+round(wiggle(1));
          line(base,0,x,h,ripe?bark[3]:leaf[2]);line(base-1,0,x-1,h,ripe?gold[4]:leaf[5]);
          const d=i%2?1:-1,tip=x+3*d;
          line(base,1,tip,h-1,ripe?gold[2]:leaf[4]);line(base,2,tip,h,ripe?gold[5]:leaf[6]);
          if(!stage)continue;
          for(let j=0;j<(ripe?3:1);j++){
            const y=h+2*j;
            line(x,y,x-2,y+2,ripe?gold[3]:leaf[4]);line(x,y,x+2,y+2,ripe?gold[1]:leaf[3]);
            line(x,y+1,x-2,y+3,ripe?gold[5]:leaf[6]);line(x,y+1,x+2,y+3,ripe?gold[4]:leaf[5])
          }
          line(x,h+(ripe?5:1),x,h+(ripe?8:4),ripe?gold[6]:leaf[7])
        }
        break
      }
      case "soybean0": case "soybean1": case "soybean2": {
        const stage=Number(kind.slice(-1)),ripe=stage===2,lean=round(wiggle(1)),h=5+stage*6;
        const greens=ripe?orchard:leaf;
        contour=greens[0];
        line(0,0,lean,h,ripe?bark[3]:greens[2]);line(-1,0,lean-1,h,greens[5]);
        for(let i=0;i<=stage;i++){
          const top=h-i*5;
          for(const s of [-1,1]){
            const x=lean+s*(4+i*2),y=top+round(wiggle(1));
            line(0,top-4,x,y,greens[2]);
            disk(x,y,3,2,greens[2]);disk(x-s,y+1,3,2,greens[4]);
            line(x-2*s,y,x+2*s,y+2,greens[6]);put(x+3*s,y+2,greens[5])
          }
        }
        if(stage){
          disk(lean,h+2,2,3,greens[4]);line(lean-1,h,lean,h+4,greens[6]);
          for(const s of [-1,1]){
            const x=lean+3*s,y=h-3+round(wiggle(1));
            if(!ripe){
              disk(x,y,1,1,flowers[3][2]);put(x,y+1,birch[7]);continue
            }
            for(const [u,v] of [[x,y],[x+s*5,y-4]]){
              line(u,v,u+s*2,v-7,bark[2]);
              for(let j=0;j<3;j++){
                const px=u+j*s,py=v-j*2;
                disk(px,py,2,2,bark[2]);disk(px,py,1,1,gold[3]);put(px-1,py+1,gold[6])
              }
            }
          }
        }
        break
      }
      case "cabbage0": case "cabbage1": case "cabbage2": {
        const stage=Number(kind.slice(-1)),lean=round(wiggle(1));
        contour=leaf[0];
        if(!stage){
          for(const s of [-1,1]){
            disk(4*s+lean,4,3,2,leaf[4]);disk(4*s+lean,5,2,1,leaf[6]);
            line(0,0,4*s+lean,4,spruce[8])
          }
          line(0,0,lean,6,leaf[6]);break
        }
        const ripe=stage===2,h=ripe?16:10;
        // Outer leaves spread sideways before the pale ribs close around the centre.
        disk(0,3,ripe?10:7,3,spruce[2]);
        for(const s of [-1,1]){
          const tip=s*(ripe?9:6),y=round(h*.42+wiggle(1));
          disk(tip,y,4,4,leaf[3]);disk(tip+s,y+2,3,2,leaf[5]);
          line(0,1,tip+s,y+2,spruce[7]);line(tip-s*3,y-1,tip+s,y-1,spruce[6])
        }
        disk(lean,h*.55,ripe?7:4,ripe?8:5,leaf[4]);
        disk(lean,h*.74,ripe?6:3,ripe?6:4,leaf[6]);
        disk(lean-1,h,ripe?4:2,2,leaf[7]);
        for(const s of [-1,1]){
          const x=(ripe?5:3)*s+lean;
          disk(x,h*.54,ripe?3:2,ripe?6:4,spruce[6]);
          line(s,2,x,h-2,spruce[8]);line(s,1,x,h-3,birch[6]);
          if(ripe)line(s*3,7,x+s*2,h-6,spruce[8])
        }
        disk(0,4,ripe?4:2,3,birch[6]);
        line(0,2,lean,h-4,birch[7]);line(-1,3,lean-1,h-5,spruce[8]);
        break
      }
      case "cotton0": case "cotton1": case "cotton2": {
        const stage=Number(kind.slice(-1)),h=4+stage*6;
        contour=leaf[0];
        line(0,0,0,h,bark[3]);
        for(const s of [-1,1]){
          const x=s*(4+stage*2);
          line(0,1,x,3+stage,leaf[2]);
          disk(x,3+stage,3,2,leaf[4]);line(x-s,3+stage,x+s,4+stage,leaf[6]);
          if(!stage)continue;
          line(0,4,x,h-3,bark[3]);
          disk(x,h-4,3,2,leaf[3]);disk(s*2,h-5,2,2,leaf[4])
        }
        if(stage)for(const x of [-1,0,1]){
          const u=x*(4+stage*2),v=h-(x?3:0);
          if(stage===1){disk(u,v,2,2,leaf[3]);disk(u-1,v+1,1,1,leaf[6]);continue}
          disk(u,v,4,2,bark[3]);
          for(const d of [-2,2,0]){
            const top=v+(d?2:5);
            disk(u+d,top,2,2,birch[4]);disk(u+d,top+1,2,2,birch[6]);put(u+d-1,top+2,birch[7])
          }
        }
        break
      }
      case "snakeGrass0": case "snakeGrass1": case "snakeGrass2": {
        const stage=Number(kind.slice(-1)),h=5+stage*5;
        contour=leaf[0];
        line(0,0,0,h,leaf[4]);
        for(const d of [-1,1]){
          for(let j=0;j<=stage;j++){
            const y=1+j*4,x=d*(5+stage-j);
            line(0,y,x,y+4,spruce[4]);line(0,y+1,x,y+4,leaf[6]);
            line(d*2,y+3,x,y+4,leaf[5])
          }
          line(0,h-2,d*3,h+2,leaf[5]);line(0,h-1,d*3,h+3,leaf[7]);
          if(stage===2)disk(d*3,h+3,1,1,leaf[8])
        }
        break
      }
      case "sulfur0": case "sulfur1": case "sulfur2": crop(true, Number(kind.slice(-1))); break;
      case "turnip0": case "turnip1": case "turnip2":
      case "herb0": case "herb1": case "herb2": crop(kind.startsWith("herb"), Number(kind.slice(-1))); break;
      default: return null;
    }
    // Alpha stays binary, including on the outer silhouette.
    let l = W, r = 0, t = H, b = 0;
    const data = new ImageData(W,H), out = new Uint32Array(data.data.buffer);
    for (let y=1; y<H-1; y++) for (let x=1;x<W-1;x++) {
      const i=x+y*W;
      if (pixels[i]) out[i]=pixels[i];
      else if (contour && (pixels[i-1] || pixels[i+1] || pixels[i-W] || pixels[i+W])) out[i]=contour;
      else continue;
      l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
    }
    const canvas=document.createElement("canvas");
    canvas.width=r-l+1; canvas.height=b-t+1;
    canvas.getContext("2d").putImageData(data,-l,-t);
    return {canvas,x:ox-l,y:oy-t,contains(dx,dy){
      const u=ox+Math.floor(dx),v=oy+Math.floor(dy);
      return u>=l&&u<=r&&v>=t&&v<=b&&!!out[u+v*W]
    }};
  }
  function sprite(kind,variant=0,sway=0) {
    if(kind==='pine'||kind==='apple'||kind==='snowpine'||kind==='bush'||kind==='rock'){
      const m=Iso.model(modelKey(kind,variant),sway);
      return {canvas:m.canvas,x:m.ox,y:m.oy,up:m.up}
    }
    variant &= 7;
    const key = kind+":"+variant;
    if (!sprites.has(key)) sprites.set(key,bake(kind,variant));
    return sprites.get(key)
  }
  function draw(ctx,kind,x,y,variant=0,scale=1,sway=0,cover=0) {
    let item=sprite(kind,variant,sway);
    if (!item || !(scale>0)) return;
    if(cover)item=Iso.gild(item,cover);
    const {canvas}=item, smooth=ctx.imageSmoothingEnabled;
    if (smooth) ctx.imageSmoothingEnabled=false;
    ctx.drawImage(canvas,round(x-item.x*scale),round(y-item.y*scale),round(canvas.width*scale),round(canvas.height*scale));
    if (smooth) ctx.imageSmoothingEnabled=true;
  }
  window.Nature = Object.freeze({draw,sprite,mesh,treeKey,modelKey,species,wind});
})();
