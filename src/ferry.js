// A local camera for the crossing. Keep the party and every moving part
// of the hull in the same world coordinates as the boat at home.
window.Ferry=(()=>{
  'use strict';
  const {sin,cos,round,floor,PI,min,max}=Math,{hash}=Iso;
  const clamp=n=>max(0,min(1,n));
  function ease(t,a,b){
    const x=clamp((t-a)/(b-a));
    return x*x*(3-2*x)
  }
  const duration=9.8;
  const weatherLines={
    clear:['今天能数清天上的针脚。','谁把远处的岛擦得这么亮？'],
    rain:['空碗摆在外头，听听能盛几首歌。','小鱼又在屋顶学走路了。'],
    snow:['松枝上长的糖，揣不回家。','脚印睡着了，得给它盖好被子。'],
    fog:['把绳子系紧些，远处要溜走了。','山把自己藏进了袖口。']
  };
  const islandLines={
    trial:['门里只有一台机器，回声却有好多种。','等你按下按钮，空房间就热闹了。'],
    home:['枕头底下那条鱼，今天也没翻身。','地板底下，连回声都踮着脚。'],
    snowpost:['风眨了一只眼，另一只呢？','昨天那声喷嚏，今天又准时打了。'],
    tideport:['一声，两声，剩下的那声含在嘴里。','水里的我呀，唱得比我还像我。'],
    timberland:['树桩上又多了一圈，谁替它长的呀？','叶子都落了，枝头还挂着脚步声。'],
    windfarm:['风歇了，磨盘还在嚼呢。','多摆一只碗，麦穗也要回家吃饭。'],
    goldrealm:['去时挤得没处坐，回来的船却空荡荡。','嘘，岛上有块石头，肚子在咕咕叫。'],
    whitebay:['岸上眨了三下眼，海底只回了两下。','船往东走，影子倒先回了西边。']
  };
  const nonsense=[
    '左脚欠右脚半步，明天再还。','螃蟹横着写的字，要竖着念。',
    '我给星期三缝了个口袋。','船头那位，胡子可不许拿来钓鱼。',
    '勺子睡弯了，正好用来舀汤。','今天的半个哈欠，留给下一个人。'
  ];
  function chooseLine(seed,id,weather){
    // Both crew members know the raid seed. Offset the return roll by half
    // a turn so the round trip never draws twice from the same pool.
    const home=id==='home',roll=(hash(seed,31)+(home?.5:0))%1;
    const pool=(roll<.3?weatherLines[weather]:roll<.6?islandLines[id]:null)||nonsense;
    return '嗒啦啦，'+pool[floor(hash(seed,home?33:32)*pool.length)]
  }
  function caption(t,line){
    return t<2.55||t>=7.49?'':line
  }
  const phase=t=>t<0?'接船':t<1.66?'登船':t<2.55?'离岸':t<7.49?'航行中':t<9?'靠岸':'抵达';
  // Integral of smoothstep. Both the wake and moving scenery start and
  // stop with the same speed as the boat, including the two dock passes.
  function distance(t,a,b){
    const f=clamp((t-a)/(b-a));
    return (b-a)*f*f*f*(1-.5*f)+max(0,t-b)
  }
  // Use the same hull depth test for the gameplay camera and the sea close-up.
  function hullMask(m,ax,ay,y){
    return (pixels,depth,n,ox,oy,unit,tilt,flat)=>{
      const w=m.canvas.width;
      for(let j=0,k=0;j<n;j++)for(let l=0;l<n;l++,k++){
        if(!pixels[k])continue;
        const px=ax-ox+l+m.ox,py=ay-oy+j+m.oy;
        if(px<0||py<0||px>=w||py>=m.canvas.height)continue;
        const height=m.elevation[py*w+px];
        if(height<=y*Iso.Y)continue;
        const d=depth[k]<-999?max(depth[k-1],depth[k+1],depth[k-n],depth[k+n]):depth[k];
        if(height>y*Iso.Y+flat*(tilt*d*unit+flat*(oy-j-.5))+1)pixels[k]=0
      }
    }
  }
  function seat(i,pair){
    return pair?(i?[.63,-.245]:[-.154,.21]):[.19,0]
  }
  // One roll per direction, shared by both clients and independent of dialogue.
  const runsOnWater=(seed,home)=>hash(seed,home?42:41)<.1;
  const stride=t=>(t-3.38)*2.24;
  const extension=t=>ease(t,2.88,3.5)-ease(t,6.65,7.24);
  function gait(t,quiet){
    const amount=extension(t),cycle=stride(t),feet=[];
    const bounce=-cos((cycle-.16)*4*PI)*(quiet?.025:.11);
    const height=(1.17+bounce)*amount;
    for(const front of [-1,1])for(const side of [-1,1]){
      // Diagonal pairs land together. During stance each paw travels back
      // at constant speed. On recovery it folds underneath the hull.
      const beat=cycle+(front===side?0:.5),age=beat-floor(beat);
      const swing=max(0,(age-.36)/.64);
      const step=amount*(swing?-.54*cos(PI*swing)-.27*sin(2*PI*swing):.54-3*age);
      const lift=amount*.43*sin(PI*swing);
      const hip=front*.88-.07,z=side*.49;
      const down=height-lift-.04*amount,d=Math.hypot(step,down);
      const bend=-front*Math.sqrt(max(0,(.66*amount)**2-d*d/4))/(d||1);
      feet.push({hip,z,age,lift,x:hip+step,kneeX:hip+step/2+down*bend,
        kneeY:height+.11*amount-down/2+step*bend})
    }
    return {amount,cycle,height,feet}
  }
  // Render all four articulated legs into the same depth buffer, anchored
  // at the waterline so the paws stay planted while the deck bobs.
  let legBuffer;
  function drawLegs(ctx,cx,water,pose){
    const {amount:a,height,feet}=pose;
    // Match the carved cat on the prow.
    const oak=0x99543a,cedar=0xc77a44,honey=0xeda85d;
    const buf=legBuffer??=Iso.buffer(256,160);
    buf.pixels.fill(0);buf.depth.fill(-1e5);
    const ring=(x,y,z,w,d,c=1,s=0)=>[[-.62,-1],[.62,-1],[1,-.62],[1,.62],[.62,1],[-.62,1],[-1,.62],[-1,-.62]]
      .map(([u,v])=>Iso.coords(x+w*u*a*c,y-w*u*a*s,z+d*v*a,128,120));
    for(const {hip,z,x,kneeX,kneeY,lift} of feet){
      const light=z<0?.68:1;
      function band(lo,hi,color){
        for(let i=0;i<8;i++){
          const j=(i+1)%8;
          const shade=light*[.69,.74,.82,.91,1,.95,.83,.72][i];
          buf.face([lo[i],lo[j],hi[j],hi[i]],Iso.pix(Iso.shade(color,shade)))
        }
        buf.face(hi,Iso.pix(Iso.shade(color,light)))
      }
      // Keep sections perpendicular to each bone, even at full flexion.
      function bone(x0,y0,x1,y1,lower){
        const dx=x1-x0,dy=y1-y0,length=Math.hypot(dx,dy)||1;
        const at=(f,r)=>ring(x0+f*dx,y0+f*dy,z,r,r,dy/length,dx/length);
        if(lower)band(at(-.06,.135),at(1,.155),cedar);
        else band(at(0,.163),at(1,.214),cedar)
      }
      bone(kneeX,kneeY,hip,height+.11*a,false);
      bone(x,lift+.15*a,kneeX,kneeY,true);
      const joint=ring(kneeX,kneeY,z,.17,.17);
      band(ring(kneeX,kneeY-.15*a,z,.092,.092),joint,oak);
      band(joint,ring(kneeX,kneeY+.15*a,z,.09,.09),cedar);
      const pad=ring(x+.08*a,lift+.065*a,z,.24,.185);
      band(ring(x+.08*a,lift,z,.217,.169),pad,oak);
      band(pad,ring(x+.06*a,lift+.22*a,z,.18,.154),cedar);
      for(let j=-1;j<=1;j++){
        const toe=x+(.26-.032*j*j)*a,v=z+j*.119*a;
        band(ring(toe,lift+.035*a,v,.094,.067),ring(toe,lift+.148*a,v,.072,.059),honey)
      }
    }
    ctx.drawImage(buf.finish(true),cx-128,water-120)
  }
  function paint(ctx,t,route){
    const {width:W,height:H}=ctx.canvas;
    const {actors,snow,night,quiet}=route;
    const start=ease(t,1.66,3.08),end=ease(t,7.27,8.54),speed=start-end;
    const travel=distance(t,1.66,3.08)-distance(t,7.27,8.54);
    const left=distance(duration,1.66,3.08)-distance(duration,7.27,8.54)-travel;
    const motion=quiet?.15:1;
    const pan=travel*motion,h=round(H*.446),color=(a,b)=>night?b:a;
    const rect=(x,y,w,d,c)=>{ctx.fillStyle=c;ctx.fillRect(round(x),round(y),round(w),round(d))};
    const range=(v,n)=>v-floor(v/n)*n;
    function gradient(a,b,stops){
      const g=ctx.createLinearGradient(0,a,0,b);
      stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c));
      rect(0,a,W,b-a,g)
    }
    function oval(x,y,w,d,c){
      for(let i=-d;i<=d;i++){
        const q=round(w*Math.sqrt(1-(i/(d+.35))**2));
        rect(x-q,y+i,2*q+1,1,c)
      }
    }
    gradient(0,h,night?['#15203f','#343869','#865d88','#ffb79b']:['#477bbc','#82bddd','#ffd6a0','#ffe6ab']);
    const sunX=round(W*.753-pan*1.3),sunY=round(h*.626);
    if(night)for(let i=0;i<94;i++)rect(hash(i,61)*W,hash(i,62)*h*.66,1,1,sin(t+i)>.1?'#fff6ce':'#bdc6ec80');
    oval(sunX,sunY,29,29,'#fff7bd1f');
    oval(sunX,sunY,24,24,'#ffffbc35');
    oval(sunX,sunY,20,20,color('#fff9cc','#fff6cc'));
    // The small second moon is visible in daylight too.
    oval(sunX+38,sunY-31,7,7,color('#ffeed4b0','#b3e2fb'));
    rect(sunX+35,sunY-33,4,2,'#ffffff45');
    for(let i=0;i<18;i++){
      const x=range(hash(i,8)*(W+150)-pan*(5+i%3)-t*.9,W+150)-75;
      const y=h*(.19+hash(i,12)*.72),r=7+floor(hash(i,13)*23);
      const lit=color('#fff2c9ba','#e69a9f88'),shade=color('#f7cfafcc','#79587c');
      rect(x-r*1.8,y+4,r*3.6,1,lit);
      for(let j=0;j<6;j++){
        const u=x+(hash(i,j,12)-.5)*r*2,v=1+floor(hash(i,j,19)*r*.33);
        rect(u-r*.53,y-v,r,v+1,lit);
        rect(u-r*.58,y-v+2,r*1.2,v,shade)
      }
      rect(x-r*.8,y+7,r*1.48,1,lit)
    }
    // Three layers of distant stacks and headlands.
    for(let layer=0;layer<3;layer++){
      const c=(night?['#976f8c','#65567c','#394366']:['#d4b0a0','#998e9d','#537894'])[layer];
      for(let x=0;x<W;x+=2){
        const u=x+pan*(5+layer*8)+313*layer;
        const ridge=sin(u*.033)+sin(u*.013)*.7+cos(u*.056)*.33+sin(u*.141)*.11+cos(u*.42)*.044;
        const a=round(max(0,ridge+.52-layer*.27)*(14-layer*4));
        if(a)rect(x,h-a,2,a,c)
      }
    }
    gradient(h,H,night?['#9b8093','#40517b','#22385f','#102845']:['#80b5b9','#358bac','#196897','#154373']);
    const shine=color('#fff4bc','#fee3b3');
    for(let i=0;i<130;i++){
      const n=hash(i,91),d=n*n*(H-h);
      const x=sunX+(hash(i,72)-.5)*(27+d*.82)+sin(t*2+i)*4;
      rect(x,h+d,2+hash(i,17)*18,1+(i%5===0),shine+(n<.2?'ce':'5b'))
    }
    // The destination grows out of the horizon as the boat brakes.
    function coast(x,y,r,near){
      const c=near?color('#304d69','#1e2b4a'):color('#476882','#333960');
      const island=near&&route.destination;
      const forest=island==='timberland',farm=island==='windfarm',village=island==='whitebay';
      for(let u=-r;u<=r;u+=2){
        const q=1-(u/r)**2;
        rect(x+u,y-q*13,2,round(q*13)+1,c);
        if(farm)for(let i=1;i<=3;i++){
          const h=round(q*i*4);
          if(h)rect(x+u,y-h,2,2,color('#dab55b','#8f6956'))
        }
      }
      if(island==='goldrealm'){
        const gold=color('#ffda73','#d78c56'),dark=color('#986038','#613251'),tile=color('#b23e42','#722e48');
        for(let u=-r;u<r;u+=3)rect(x+u,y-1-round((1-(u/r)**2)*14),3,2,gold);
        // Tiered towers and a ruby gate rise above the two low harbour walls.
        for(const i of [-4,4,-3,3,-2,2,-1,1,0]){
          const n=Math.abs(i),cx=x+i*12,top=y-[64,45,50,34,26][n],w=n?6:10;
          rect(cx-w,top,2*w,y-top,dark);rect(cx-w,top,3,y-top,gold);
          rect(cx+w-2,top,2,y-top,'#e79840');
          for(let j=1;j<=w+1;j++)rect(cx-w-1+j,top-2*j,2*(w+2-j),2,tile);
          rect(cx,top-w*2-6,1,2*w+7,gold);rect(cx-1,top-w*2-5,3,3,shine);
          for(let l=top;l<y-7;l+=12){
            rect(cx-w-2,l,2*w+4,2,gold);rect(cx-2,l+4,4,6,c);rect(cx-1,l+5,2,4,shine)
          }
        }
        rect(x-6,y-18,12,19,tile);rect(x-4,y-21,8,21,tile);rect(x-1,y-13,2,13,gold);
        rect(x-r,y,2*r,2,gold);rect(x-r+6,y+3,r*2-18,1,shine+'9f');
        return
      }
      for(let j=0;j<18;j++){
        const u=hash(j,51)*r*1.72-r*.86,v=round((1-(u/r)**2)*11);
        const a=x+u,b=y-v,size=floor(8+hash(j,53)*24);
        if(snow||!near){
          rect(a,b-size,2,size+1,c);
          for(let k=0;k<size-3;k+=2){
            const w=round((k%9+k*.6)*.34);
            rect(a-w,b-size+k,2*w+2,3,c);
            if(snow&&near&&k%9<2)rect(a-w,b-size+k,w+2,2,'#ccdfeb')
          }
        }else if(forest){
          const leaf=color(['#ad5650','#ca7543','#bb803d'][j%3],['#553e59','#744452','#865054'][j%3]);
          rect(a,b-size,2,size+1,c);
          oval(a,b-size,8,9,c);oval(a-2,b-size-2,7,8,leaf);
          oval(a+5,b-size+2,4,5,leaf);rect(a-6,b-size-7,4,2,color('#e4ab60','#ad6357'))
        }else if(farm||village){
          if(farm&&j%3)continue;
          const roof=b-5-j%5;
          rect(a,b-1,2,5,c);rect(a+9,b-1,2,5,c);rect(a,roof,11,b-roof+1,c);
          for(let i=0;i<4;i++)rect(a+i-2,roof-2*i,15-2*i,2,color(j%2?'#b56250':'#648394','#44395e'));
          rect(a+2,roof+2,3,2,shine)
        }else{
          const w=7+j%7;
          rect(a,b-size,w,size+1,c);rect(a-2,b-size,w+4,2,'#202f48');
          for(let n=0;n<3;n++)if(hash(j,n)>.4)rect(a+2+n*3,b-size+3,2,2,shine)
        }
      }
      const u=x-r*.45;
      if(farm){
        for(let i=0;i<5;i++)rect(u-6-i,y-43+7*i,13+2*i,8,color('#f5d592','#b08476'));
        for(let i=0;i<7;i++)rect(u-9+i,y-44-i,19-2*i,2,color('#a94d42','#743f50'));
        rect(u-2,y-17,5,9,c);rect(u-3,y-27,6,5,c);rect(u-2,y-26,3,3,shine);
        for(let i=0;i<4;i++){
          const angle=t*.68*motion+PI*i/2,dx=cos(angle),dz=sin(angle);
          for(let j=2;j<=24;j++){
            if(j>8)for(let k=1;k<=4;k++)
              rect(u+j*dx-k*dz,y-40+j*dz+k*dx,2,2,j%6?color('#fff0c3','#c4adc4'):color('#deb073','#957484'));
            rect(u+j*dx,y-40+j*dz,2,2,c)
          }
        }
        oval(u,y-40,3,3,c);rect(u-1,y-41,3,3,shine)
      }else if(forest){
        rect(u-14,y-26,34,17,c);rect(u+12,y-40,5,17,c);
        for(let i=0;i<3;i++){
          rect(u-16+i*11,y-28-i*2,12,4,color('#743c3d','#412e49'));
          rect(u-11+i*11,y-22,6,3,shine);
          for(let j=0;j<4-i;j++)oval(u-8+6*j+3*i,y-7-5*i,3,3,color('#db965c','#925251'))
        }
      }else if(near){
        rect(u-4,y-47,9,39,'#e6c7a1');rect(u-4,y-35,9,9,'#af5347');
        rect(u-6,y-51,13,6,c);rect(u-4,y-50,8,4,village?'#182b49':shine);rect(u-7,y-53,15,2,c);rect(u,y-61,1,8,c);
        if(!village)rect(u-30,y-49,27,1,shine+'99')
      }
      rect(x-r,y,r*2,2,c);rect(x-r+6,y+3,r*2-18,1,shine+'7f')
    }
    coast(W*.13-pan*49,h+5,86,false);
    coast(W*.87+left*92,h+8,103,true);
    for(let i=0;i<6;i++){
      const x=range(W*.044+i*29+hash(i,7)*33-pan*14+t*11,W+48)-24,y=h*(.44+hash(i,3)*.33)+sin(i+t*.8)*4;
      for(const s of [-1,1])for(let j=0;j<5;j++)
        rect(x+j*s,y+sin(i+t*5)*j*.57-sin(j*.75)*1.4,1,1.5,color('#3c5069','#f0deca'))
    }
    for(let i=0;i<425;i++){
      const n=hash(i,7),z=n*n;
      const x=range(hash(i,3)*(W+83)-pan*(30+z*395)-t*(2+z*3),W+83)-64;
      const w=(2+hash(i,18)*10)*(1+z*(1+speed*2));
      const y=h+z*(H-h)+sin(t*1.8+i)*1.2;
      rect(x,y,w,1+z*1.5,i%3===0?'#10396649':i%9===1?'#daf6ee88':'#b3eaff37');
      if(i%4===0)rect(x+w+2,y+1,w*.28,1,'#b9f8f359')
    }

    // Leave space below the wake for the NPC panel on short landscape screens.
    const pose=route.running?gait(t,quiet):null,run=pose?.amount||0;
    const zoom=min(2.5,W/163,H/109)*(1-.25*run),sea=round(H*(.61+.082*ease(innerHeight,320,700))),wave=sin(t*3.1);
    const cx=round(W*(.49+motion*(.068*start-.12*end)));
    const water=sea+round((wave*1.55+speed*(sin(t*10)*2.1-2))*motion*(1-run)-run*zoom);
    const roll=motion*((.013*wave-speed*(.037+.014*sin(t*7)))*(1-run)+(run?.035*sin(pose.cycle*2*PI)*run:0));
    const turn=.096+motion*((actors.length===2?-.045:.076)*speed+.031*sin(t*1.33)+.034*end);
    const pitch=.68+.162*speed;
    Iso.withLens(turn-Iso.turn,pitch,zoom,()=>{
      const project=(x,z,y)=>Iso.project(x,z,y);
      const cy=water-round((pose?.height||0)*Iso.Y);
      const m=Iso.model('boat');
      const foam=color('#eaffef','#bddff6'),aqua=color('#8fe6de','#6baac7');
      oval(cx,water+3,round(zoom*37),11,'#092e5359');
      for(let i=0;i<130*(1-run);i++){
        const f=range(hash(i,88)+t*(.16+speed*.75),1),side=i%2?1:-1;
        const x=cx+zoom*(24-f*(61+speed*97)),y=water+side*(5+f*12)-f*13+hash(i,12)*7;
        rect(x,y,(2+speed*15)*(.37+hash(i,74)),1+hash(i,38)*2,i%3?aqua+'bc':foam)
      }
      if(run){
        for(const {hip,z,age} of pose.feet){
          const [u,v]=project(hip+(.54-3*age)*run,z,0);
          const x=cx+u,y=water+v,r=round((5+age*12)*zoom*run);
          if(age<.8){
            oval(x,y,r,2,'#acfaff7a');
            rect(x-r,y,r*1.4,1,foam)
          }
          for(let j=0;j<22;j++){
            const f=age/(.3+.45*hash(j,101));
            if(f>=1)continue;
            const dx=(hash(j,102)-.72)*(8+f*42),dy=4*f*(1-f)*(3+hash(j,103)*10);
            rect(x+dx*zoom*run,y-dy*zoom*run,1+3*(1-f),2,j%3?foam:aqua)
          }
        }
        drawLegs(ctx,cx,water,pose)
        // A small lip of foam covers the toes only while they bear weight.
        for(const {x,z,age} of pose.feet)if(age<.36){
          const [u,v]=project(x+.08*run,z,0),w=zoom*run;
          for(let j=0;j<12;j++){
            const q=j/11*2-1;
            rect(cx+u+q*9*w,water+v-w*q*q*(1+hash(j,106)*4)*(1-age/.36),3,2,j%3?foam:aqua)
          }
        }
      }
      ctx.save();ctx.translate(cx,cy);ctx.rotate(roll);
      ctx.drawImage(m.canvas,-m.ox,-m.oy);
      // Compare actual rig heights to the hull's elevation buffer. The
      // gunwale covers boots while heads and sleeves remain unobstructed.
      function passenger(skin,i){
        const [x,z]=seat(i,actors.length===2),y=.423;
        const [u,v]=project(x,z,y),ax=round(u),ay=round(v);
        const [hx,hz]=Iso.heading(1,.35);
        Skins.draw(ctx,skin,ax,ay,{time:t+i*.24,scale:zoom*.85,pitch:.26-pitch*.13,
          dx:hx,dy:hz,forward:.055+speed*.23,occlude:hullMask(m,ax,ay,y)
        })
      }
      for(let i=actors.length-1;i>=0;i--)passenger(actors[i],i);
      ctx.restore();
      for(let i=0;i<90*(1-run);i++){
        const f=range(t*(1.17+hash(i,17)*.6)+hash(i,33),1);
        const bow=i<30;
        const x=cx+zoom*((bow?24:-27)+f*(bow?8:-54)*speed+hash(i,4)*7);
        const y=water+(bow?10:-5)+f*7-speed*(6+hash(i,81)*21)*4*f*(1-f)+hash(i,16)*5;
        if(speed>.08||i%5===0)rect(x,y,1+hash(i,47)*speed*5,1+hash(i,41)*2,i%3?foam:aqua)
      }
    })
  }

  // Find room alongside the actual extraction point, including signal flares.
  // The long axis of the boat runs parallel to the beach. Prefer an open
  // approach and keep clear of the old boats moored in the harbour.
  function landing(w,point){
    const x=round(point.x),z=round(point.z);
    const nearby=w.objects.filter(o=>o.berth&&Math.hypot(o.x-x,o.z-z)<6);
    let best,score=-Infinity;
    for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){
      if(!onShore.seaAt(w.map,x+nx,z+nz))continue;
      // In a narrow inlet choose the adjacent sea tile as a last resort.
      best??={x:x+nx,z:z+nz,y:-.57,nx,nz};
      for(const shift of [0,-1,1,-2,2]){
        const gap=nx?2.32:1.72;
        const bx=x+nx*gap+nz*shift,bz=z+nz*gap+nx*shift;
        if(!onShore.seaAt(w.map,bx,bz))continue;
        let value=-Math.abs(shift)*3;
        for(let d=nx?2:1;d<=7;d++)for(let j=-2;j<=2;j++){
          const u=x+nx*d+nz*(shift+j),v=z+nz*d+nx*(shift+j);
          if(w.map.grid[v]?.[u]!=='~')value-=d<=2?12:1
        }
        for(const {berth:[u,v]} of nearby){
          const gap=Math.abs(nx*(bz-v)+nz*(bx-u));
          value-=max(0,4.4-gap)*12
        }
        if(value>score){
          score=value;
          best={x:bx,z:bz,y:-.57,nx,nz}
        }
      }
    }
    const dock=best||{x,z:z+1.72,y:-.57,nx:0,nz:1};
    // Keep the boarding point on the bow half even when the berth had to
    // slide along the beach. The ferryman stands one tile aft of centre.
    const along=dock.nx?point.z-dock.z:point.x-dock.x;
    const forward=along||dock.nx||dock.nz;
    dock.yaw=(dock.nx?1:0)+(forward<0?2:0);
    // A flare can be beside a bridge. Approach along the longest clear
    // channel instead of sailing straight through a neighbouring bank.
    let longest=0;
    for(const bend of [0,.45,-.45,.95,-.95,PI/2,-PI/2]){
      const dx=dock.nx*cos(bend)-dock.nz*sin(bend);
      const dz=dock.nz*cos(bend)+dock.nx*sin(bend);
      let reach=0;
      while(reach<9&&onShore.seaAt(w.map,dock.x+dx*(reach+.25),dock.z+dz*(reach+.25)))reach+=.25;
      if(!dock.path||reach>longest){
        dock.path={dx,dz,reach};longest=reach
      }
      if(reach===9)break
    }
    return dock
  }

  // Freeze independent drawing state before switching worlds. Only these
  // copies move during the cutscene. The game has already saved the outcome.
  function capture(g,pickup=false){
    const {w,run}=g,point=run&&(run.temporaryExit?run.beacon:run.exitPoint)||w.exit;
    // All arrival piers open south. The boat exists only for the voyage.
    const dock=w.home?w.objects.find(o=>o.kind==='boat'):pickup?landing(w,point):
      {x:w.map.spawn[0]-2,z:w.map.spawn[1]+1.68,y:-.57};
    const boat={kind:'boat',yaw:0,x:dock.x,z:dock.z,y:dock.y};
    const gear=[g.playerGear(),g.peer&&g.playerGear(true)],drops=g.groundDrops();
    const person=p=>p&&{...p,gesture:null,gather:null,attack:0,hurt:0,dash:0};
    const scene={...g,p:person(g.p),peer:person(g.peer),paused:true,inputLocked:true,practice:null,
      run:run&&{...run,exiting:false,allies:run.allies.map(person)},
      passage:{boat,vx:0,vz:0},hand:null,remoteHand:null,task:null,carry:null,display:null,
      weapon:null,peerWeapon:null,counter:null,build:null,pointerEvent:null,questMark:null,
      heldWeapon:()=>null,groundDrops:()=>drops,playerGear:peer=>gear[peer?1:0]};
    scene.sight=Vision.create(scene);
    const party=scene.peer?[scene.p,scene.peer]:[scene.p];
    if(scene.guest)party.reverse();
    const people=party.map((p,i)=>({p,from:{x:p.x,z:p.z,y:p.y},seat:seat(i,party.length>1)}));
    return {scene,dock,people,point}
  }

  const landingTime=9.15,stagger=.31,castOffEnd=2.35;
  const landed=people=>landingTime+(people.length===2?stagger:0);
  // Round the end of the pier, then follow the tangent out to sea. Continue
  // the same motion after input resumes without keeping the raid scene alive.
  function castOff(passage,dock,age){
    const radius=1.22,travel=7.1*distance(age,0,1.3);
    const angle=min(PI*.84,travel/radius),straight=travel-radius*angle;
    const c=cos(angle),s=sin(angle),speed=7.1*ease(age,0,1.3);
    Object.assign(passage.boat,{
      x:dock.x+radius*s+straight*c,z:dock.z+radius*(1-c)+straight*s,
      y:dock.y+.045*sin(age*4),yaw:angle*2/PI
    });
    passage.vx=speed*c;passage.vz=speed*s;
    passage.opacity=1-ease(age,1.8,castOffEnd);
    return passage
  }

  function shore(snapshot,t,dt,leaving){
    const {scene,dock,people,point}=snapshot,{w,passage}=scene;
    const {boat}=passage;
    const pickup=leaving&&!w.home;
    const approach=pickup?clamp(-t/1.6):leaving?0:clamp((8.53-t)/.97);
    const depart=leaving?clamp((t-1.66)/.86):0;
    const path=dock.path;
    const reach=approach**2*(pickup?path.reach:4.8),away=depart**2*(pickup?min(4.1,path.reach):4.1);
    const offset=reach+away;
    // Swing the bow in towards shore, then ease alongside for boarding.
    const turn=ease(approach+depart,0,.68);
    // On larger islands the eastern shore extends past the pier. Approach
    // down the original open channel instead of crossing the new land.
    const channel=w.home&&w.level>3;
    if(pickup||w.home){
      const moored=w.home?World.homeBoat.yaw:dock.yaw;
      const outward=w.home?(channel?1:.56):Math.atan2(path.dz,path.dx)*2/PI;
      const heading=outward+(approach?2:0);
      // Take the shorter turn between the channel and either side of the boat.
      boat.yaw=moored+turn*((heading-moored+6)%4-2)
    }else boat.yaw=-turn*.32;
    const angle=boat.yaw*PI/2,c=cos(angle),s=sin(angle);
    const x=dock.x+(w.home?(channel?0:offset*.70):pickup?path.dx*offset:-reach);
    const z=dock.z+(w.home?(channel?offset:offset*.84):pickup?path.dz*offset:reach*.55);
    passage.vx=dt?(x-boat.x)/dt:0;passage.vz=dt?(z-boat.z)/dt:0;
    scene.t+=dt;
    Object.assign(boat,{x,z,y:dock.y+.045*sin(scene.t*2.7)});
    const mix=(a,b,q)=>a+(b-a)*q;
    function move({p,from,seat:[u,v]},i,escort=false){
      const pair=people.length>1,side=pair?(i?.34:-.34):0;
      const delay=escort?-.38:pair&&!i?stagger:0;
      const a=t-delay;
      const step=leaving?ease(a,0,.68):ease(a,landingTime,9.77);
      const jump=clamp((a-(leaving?.68:8.54))/.61);
      const aboard=leaving?jump:1-jump;
      const tx=x+u*c-v*s,tz=z+u*s+v*c;
      let sx,sz;
      if(leaving){
        const edge=w.home?{x:.73,z:dock.z+side}:point;
        sx=mix(w.home?side:from.x,edge.x,step);
        sz=mix(w.home?6.3:from.z,edge.z,step)
      }else{
        sx=mix(w.home?.72:from.x-1.15,from.x,step);
        sz=mix(w.home?dock.z+side:from.z,from.z,step)
      }
      const dx=mix(sx,tx,aboard)-p.x,dz=mix(sz,tz,aboard)-p.z;
      const len=Math.hypot(dx,dz);
      const forward=aboard===1||len<.001;
      const faceX=forward?c:dx/len,faceZ=forward?s:dz/len;
      const lean=aboard===1?.24*min(1,offset):.14;
      Object.assign(p,{x:mix(sx,tx,aboard),z:mix(sz,tz,aboard),
        deckY:mix(w.home?0:from.y,boat.y+.423,aboard),lift:2.88*jump*(1-jump),
        moving:aboard<1&&len>.002,dx:faceX,dz:faceZ,leanX:faceX*lean,leanZ:faceZ*lean})
    }
    people.forEach((o,i)=>move(o,i));
    if(!leaving&&!w.home&&t>=landed(people))castOff(passage,dock,t-landed(people));
    if(pickup)for(const [i,p] of scene.run.allies.entries()){
      p.origin??={x:p.x,z:p.z,y:p.y};
      move({p,from:p.origin,seat:[-.38,i?.35:-.35]},i,true)
    }
    scene.view.draw(scene,dt)
  }

  // Each row is quantised in both axes. The cut is fully opaque as we
  // change cameras halfway through, even on ultra-wide displays.
  function wipe(ctx,q,reverse){
    if(q<=0||q>=1)return;
    const {width:w,height:h}=ctx.canvas,size=5,slant=h*.62;
    const edge=(q*2%1)*(w+slant+80)-40;
    ctx.save();
    if(reverse){ctx.translate(w,0);ctx.scale(-1,1)}
    for(let y=0;y<h;y+=size){
      const x=round((edge-y*.62)/size)*size;
      ctx.fillStyle='#202946';
      if(q<.5)ctx.fillRect(0,y,max(0,x),size);
      else ctx.fillRect(x,y,max(0,w-x),size);
      for(const [d,n,color] of [[-4,5,'#2D3160'],[1,2,'#42899e'],[3,1,'#a2ded6'],[5,1,'#ffe0a3']]){
        ctx.fillStyle=color;ctx.fillRect(x+d*size,y,n*size,size)
      }
    }
    ctx.restore()
  }

  function portrait(canvas){
    // Frame the actual hood and shoulders without the tiller or prow in front.
    Iso.withLens(.36-Iso.turn,1,2,()=>{
      const m=Iso.model('boat:portrait'),[x,y]=Iso.project(-1.05,-.04,1.7);
      canvas.getContext('2d').drawImage(m.canvas,32-m.ox-round(x),32-m.oy-round(y))
    })
  }
  function create(g,clear){
    const panel=document.getElementById('crossing'),canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d');
    const name=panel.querySelector('.passage-title strong'),label=panel.querySelector('small');
    const dialogue=panel.querySelector('aside'),speech=panel.querySelector('.speech>div');
    portrait(panel.querySelector('[data-speaker]'));
    const skip=panel.querySelector('button');
    let route,outbound;
    function begin(map,source,done){
      outbound=null;
      const pair=g.peer?[g.mySkin,g.peerSkin]:[g.mySkin];
      if(g.guest)pair.reverse();
      const seed=(g.run||source.scene.run).seed;
      const line=chooseLine(seed,map.id,World.weather(g.s,map).kind);
      route={actors:pair,source,target:capture(g),done,destination:map.id,snow:map.theme==='snow',
        night:Vision.daylight(g.s.minute)<.4,line,running:runsOnWater(seed,map.id==='home'),
        quiet:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,time:done?-1.6:0};
      clear();document.activeElement?.blur();
      panel.hidden=false;name.textContent=map.name;skip.hidden=g.guest;
      document.getElementById('hud').inert=true;
      render(0)
    }
    function returnHome(source,done){
      const party=g.peer?[g.p,g.peer]:[g.p];
      if(g.guest)party.reverse();
      party.forEach((p,i)=>Object.assign(p,{x:g.peer?(i?.36:-.36):0,z:7.25,y:0,dx:0,dz:-1}));
      begin({id:'home',name:'潮生岛'},source,done)
    }
    function finish(){
      if(!route)return;
      const {done}=route;
      route=null;clear();panel.hidden=true;
      document.getElementById('hud').inert=false;
      done?.()
    }
    function jump(){
      if(route&&!g.guest)finish()
    }
    function render(dt){
      if(!route)return false;
      if(!!g.run===!!route.done||g.reconnect||g.guest&&g.run?.seconds>0){finish();return false}
      const prev=route.time,t=route.time+=dt;
      if(t>=duration){
        if(!route.done){
          const {people,dock}=route.target;
          outbound={w:g.w,dock,passage:route.target.scene.passage,since:g.t-(duration-landed(people))}
        }
        finish();return false
      }
      const ratio=innerWidth/innerHeight;
      const w=round(max(324,min(900,280*ratio))),h=round(w/ratio);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=false}
      const say=caption(t,route.line),step=phase(t);
      if(say!==speech.textContent)speech.textContent=say;
      dialogue.hidden=!say;
      if(label.textContent!==step)label.textContent=step;
      if(route.running&&extension(t)>.65&&floor(stride(t)*2)>floor(stride(prev)*2))Sound.play('pawSplash');
      for(const [when,sfx] of [[-1.46,'surf'],[.68,'jump'],[1.29,'land'],[1.76,'depart'],[2.6,'surf'],[4.16,'surf'],[5.72,'surf'],[7.28,'surf'],[8.54,'jump'],[landingTime,'land']])
        if(prev<when&&t>=when)Sound.play(sfx);
      const first=t<5,cut=first?2.48:7.62;
      const q=clamp((t-cut)/.82+.5);
      panel.style.opacity=1-ease(t,9.4,duration);
      name.parentElement.style.opacity=ease(Math.abs(t-cut),0,.4);
      if(t<2.48||t>=7.62){
        ctx.clearRect(0,0,w,h);
        shore(first?route.source:route.target,t,dt,first)
      }else{
        paint(ctx,t,route);
        // Bake and centre the destination while it is hidden behind the sea.
        if(prev<2.48)shore(route.target,7.62,0,false)
      }
      wipe(ctx,q,!first);
      return true
    }
    function departingBoat(){
      if(!outbound)return null;
      const {w,passage,dock,since}=outbound;
      if(w!==g.w||g.t-since>=castOffEnd){outbound=null;return null}
      return castOff(passage,dock,g.t-since)
    }
    skip.onclick=jump;
    return {capture:()=>capture(g,!!g.run),depart:begin,returnHome,render,jump,finish,departingBoat,
      get active(){return !!route},get returning(){return !!route?.done}}
  }
  return {create,paint,phase,caption,chooseLine,runsOnWater,gait,duration,hullMask}
})();
