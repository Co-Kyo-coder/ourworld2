// The map keeps the world's yaw but removes the camera's vertical compression.
window.Mini = (()=>{
  'use strict';
  const R=Math.round, cache=new WeakMap(), unit=10;
  const sea='#185774', ink='#142e44', white='#fffef0';
  const paint={
    sand:0xf2d089,path:0xe1ad6b,bridge:0xc38b58,wall:0x52647b,
    snow:0xcbe7ee,snowpath:0x91bdcf,grass:0x91c977
  };

  // Both maps share a north-up texture. A fixed bounding circle keeps the atlas
  // scale and its centre stable for every heading, including fractional turns.
  function terrain(w){
    const bounds=w.tiles.concat(w.objects);
    const xs=bounds.map(o=>o.x),zs=bounds.map(o=>o.z);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
    const cx=(left+right)/2,cz=(top+bottom)/2;
    const reach=Math.max(...bounds.map(o=>Math.hypot(o.x-cx,o.z-cz)))+.75;
    const off=unit*10;
    const cw=Math.ceil((right-left)*unit+2*off),ch=Math.ceil((bottom-top)*unit+2*off);
    const x0=off-left*unit,y0=off-top*unit;
    const canvas=document.createElement('canvas');
    canvas.width=cw; canvas.height=ch;
    const ctx=canvas.getContext('2d'), img=ctx.createImageData(cw,ch);
    const pixels=new Uint32Array(img.data.buffer), map=w.byCell;
    const snow=w.theme==='snow',dock=w.objects.find(o=>o.kind==='dock');
    const get=(x,y)=>map[R((x+.5-x0)/unit)+','+R((y+.5-y0)/unit)];
    const rim=3;
    for(let y=0;y<ch;y++) for(let x=0;x<cw;x++){
      let tile=get(x,y), c;
      const noise=Iso.hash(x,y);
      if(tile){
        c=paint[tile.kind]||paint.grass;
        if(tile.kind==='grass'){
          if(tile.y>0)c=tile.y>1?0x5e995b:0x70ad5b;
          else if(tile.y<0)c=0x936e55;
        }
        if(tile.kind==='bridge')c=((x+2*y)%5)?0xd5a568:0xad734b;
        if(!get(x,y+1)||!get(x+1,y))c=snow?0x7aaac1:0x628762;
        else if(!get(x,y-1)||!get(x-1,y))c=snow?0xf7ffff:0xffdf96;
        else if(tile.kind==='wall'){
          if(get(x,y-1)?.kind!=='wall')c=0x8799ad;
          else if(get(x,y+1)?.kind!=='wall')c=0x283c58;
        } else if(noise<.12)c-=0x080403;
      }else if(get(x-rim,y)||get(x+rim,y)||get(x,y-rim)||get(x,y+rim)){
        c=snow?0x68b0cd:0x57c4ba;
      }else if(get(x-rim*2,y)||get(x+rim*2,y)||get(x,y-rim*2)||get(x,y+rim*2)){
        c=snow?0x367da6:0x25879b;
      }else{
        c=0x185774;
        const wave=y%3===0&&Iso.hash(Math.floor((x+y*3)/4),y);
        if(wave>.965)c=0x397f90;
        else if(wave>.91)c=0x16516c;
      }
      if(dock){
        const a=Math.abs((x+.5-x0)/unit-dock.x);
        const b=(y+.5-y0)/unit-dock.z;
        if(a<.9&&Math.abs(b)<2)c=a>.75||Math.abs(b)>1.9?0x774634:Math.floor((b+2)*unit)%4===0?0xb6774d:0xe0ae6f;
      }
      pixels[y*cw+x]=0xff000000 | ((c&255)<<16) | (c&0xff00) | (c>>>16);
    }
    ctx.putImageData(img,0,0);
    return {canvas,x0,y0,cx,cz,reach};
  }
  const colors={
    k:ink,w:white,b:'#90503e',c:'#ffd78e',o:'#ff9c3e',y:'#ffe454',r:'#df5146',s:'#ff8f57',
    t:'#216452',g:'#38915e',l:'#84bf64',v:'#f44b4e',u:'#62b6ff',m:'#69ffca',p:'#c480ff',
    f:'#158758',a:'#54ff90',d:'#455569',h:'#92a9bd',i:'#d5e8eb',q:'#36d6e7'
  };
  // Shapes anchored on the centre of the corresponding tile.
  const shapes={
    pine:['..t..','.tgt.','.ggt.','tggtt','..b..'],
    snow:['..d..','.wid.','.idd.','dttdd','..d..'],
    fruit:['.ttt.','tlrgt','tggtt','.ttt.','..b..'],
    hut:['...k...','..ksk..','.kssrk.','kssrrrk','krrbbrk','.kwcck.','.kwdbk.','.kkkkk.'],
    tower:['..r..','.krk.','kcyck','kkkkk','.kwk.','.krk.','kwrwk','kkkkk'],
    boat:['...k...','..kwk..','..kwrk.','.kwkrwk','kwwkwwk','kkkkkkk','.kccbk.','..kkk..'],
    crate:['kkkkkkk','kcyyyok','koooobk','kkkykkk','kookobk','kkkkkkk'],
    empty:['kkkkkkk','khhhddk','kkkkkkk','khddhdk','kkkkkkk'],
    door:['.kkk.','koook','kokok','kkkkk','kyyyk','kykyk','kkkkk'],
    open:['..kkk','..khk','..k..','kkkkk','khhhk','kkkkk'],
    radio:['.k...k.','..k.k..','kkkkkkk','kqqqdhk','kqqqdhk','kkkkkkk'],
    friend:['.kk.kk.','kmmkmmk','kwmmmmk','kmmmmmk','.kmmmk.','..kmk..','...k...'],
    npc:['.kkk.','kpppk','kpwpk','.kkk.','kpppk','kkkkk'],
    exit:['..kkkkk..','.kaaaaak.','kafawafak','kafwwwfak','kawwwwwak','kaffwffak','kaffwffak','.kaaaaak.','..kkkkk..'],
    north:['k...k','kk..k','kk..k','k.k.k','k..kk','k..kk','k...k']
  };
  const buildings={cabin:'木屋',workshop:'工坊',tower:'灯塔',greenhouse:'温室',factory:'枪械厂',boat:'出航'};
  function draw(canvas,g,large=false){
    const {w,p,run}=g,W=canvas.width,H=canvas.height;
    let data=cache.get(w);
    if(!data){data=terrain(w);cache.set(w,data)}
    const ctx=canvas.getContext('2d'),[C,S]=Iso.heading(1,0);
    const k=large?Math.min(W-34,H-32)/(2*data.reach):5.15;
    const cx=large?data.cx:p.x,cz=large?data.cz:p.z;
    const pos=o=>[R(W/2+(C*(o.x-cx)-S*(o.z-cz))*k),R(H/2+(S*(o.x-cx)+C*(o.z-cz))*k)];
    const box=(x,y,a,b,c)=>{ctx.fillStyle=c;ctx.fillRect(R(x),R(y),a,b)};
    ctx.save();ctx.imageSmoothingEnabled=false;
    box(0,0,W,H,sea);
    ctx.save();
    ctx.transform(C*k/unit,S*k/unit,-S*k/unit,C*k/unit,W/2+.5,H/2+.5);
    ctx.drawImage(data.canvas,-data.x0-cx*unit,-data.y0-cz*unit);
    ctx.restore();
    function sprite(id,x,y,zoom=1){
      const lines=shapes[id];
      const left=x-Math.floor(lines[0].length*zoom/2),top=y-Math.floor(lines.length*zoom/2);
      for(let j=0;j<lines.length;j++)for(let i=0;i<lines[j].length;i++){
        const c=colors[lines[j][i]];
        if(c)box(left+i*zoom,top+j*zoom,zoom,zoom,c);
      }
    }
    const dot=(x,y,c,r=2)=>{
      box(x-r-1,y-r,2*r+3,2*r+1,ink);box(x-r,y-r-1,2*r+1,2*r+3,ink);
      box(x-r,y-r+1,2*r+1,2*r-1,c);box(x-r+1,y-r,2*r-1,2*r+1,c);
      box(x-1,y-1,1,1,white);
    };
    if(w.home)for(const plot of Object.values(g.s?.plots||{})){
      const [x,y]=pos(plot),r=Math.max(1,Math.floor(k*.4));
      box(x-r,y-r,r*2,r*2,'#ac7647');
      if(plot.plant)box(x-1,y-1,3,3,plot.plant==='turnip'?white:'#ffd647');
    }
    const visible=w.objects.filter(o=>!o.gone&&(o.kind!=='friend'||(!o.taken&&run?.candidate!=null)));
    const reserve=[],labels=[], annotated=new Set();
    for(const o of visible){
      const [x,y]=pos(o),knd=o.kind;
      if(knd==='pine'||knd==='apple')sprite(knd==='apple'?'fruit':w.theme==='snow'?'snow':'pine',x,y,large&&k>8?2:1);
      if(knd==='rock'||knd==='ore'||knd==='bush'){
        const bush=knd==='bush';
        box(x-2,y-1,4,3,bush?'#24684c':'#5e7385');box(x-1,y-2,3,2,bush?'#4f9864':knd==='ore'?colors.q:'#a9bfd0');
      }
    }
    const zoom=large?2:1;
    // Move both glyphs around the rim. Leave room for the location tag below it.
    const radius=Math.min(W,H)/2;
    const clearance=dy=>Math.max(0,dy-.7)/.3;
    const northRadius=radius-18-7*clearance(-C);
    const nx=large?W-21:R(W/2+northRadius*S),ny=large?21:R(H/2-northRadius*C);
    const ax=R(nx+9*S),ay=R(ny-9*C);
    reserve.push([Math.min(nx,ax)-7,Math.min(ny,ay)-7,Math.abs(nx-ax)+15,Math.abs(ny-ay)+15]);
    function label(x,y,text,priority){
      if(!large||!text||annotated.has(text))return;
      annotated.add(text);labels.push({x,y,text,priority});
    }
    for(const o of visible){
      let [x,y]=pos(o), id=o.kind, used=o.used||o.open;
      if(buildings[id]){
        label(x,y,buildings[id],id==='boat'?0:2); if(!['tower','boat'].includes(id))id='hut';
      }else if(id==='npc'){label(x,y,o.name.split(' · ')[0],1)}
      else if(id==='friend'){label(x,y,'待救援',1)}
      else if(id==='radio'){label(x,y,o.name,3);if(used)id='empty'}
      else if(id==='crate'){if(used)id='empty'}
      else if(id==='door'){label(x,y,o.name,1);if(used)id='open'}
      else if(id==='exit'){
        label(x,y,'撤离点',0);
        if(!large){
          // Use the unrounded bearing so crossing north never snaps the marker.
          const [dx,dy]=Iso.heading(o.x-p.x,o.z-p.z);
          const length=Math.hypot(dx,dy)||1;
          const alignment=Math.min(1,Math.max(0,((dx*S-dy*C)/length-.85)/.09));
          const outer=radius-10-8*clearance(dy/length);
          const reach=outer+(northRadius-13-outer)*alignment;
          const ratio=Math.min(k,Math.max(1,reach)/length);
          x=R(W/2+dx*ratio);y=R(H/2+dy*ratio);
        }
      }else continue;
      reserve.push([x-8,y-8,16,16]);
      if(id==='exit'){
        const d=zoom*5+R(1+Math.sin((g.t||0)*4));
        ctx.fillStyle='#33ff8c77';ctx.fillRect(x-d,y-d,2*d+1,2*d+1);
      }
      sprite(id,x,y,zoom);
    }
    for(const e of run?.c.enemies||[])if(e.hp>0){
      const [x,y]=pos(e);dot(x,y,colors.v,large?3:2);reserve.push([x-4,y-4,9,9]);
    }
    for(const e of g.locals||[])sprite('friend',...pos(e));
    if(g.peer&&g.peer.hp!==0)dot(...pos(g.peer),colors.u,large?4:2);
    if(g.ally?.hp>0)sprite('friend',...pos(g.ally),zoom);
    const [px,py]=pos(p);
    if(large){
      reserve.push([px-10,py-10,21,21]);
      ctx.font='bold 12px "Microsoft YaHei", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      for(const {x,y,text,priority} of labels.sort((a,b)=>a.priority-b.priority)){
        const a=Math.ceil(ctx.measureText(text).width/2)+4,b=9;
        for(const [dx,dy] of [[0,-21],[0,21],[a+12,0],[-a-12,0],[a+5,-20],[-a-5,-20],[a+5,20],[-a-5,20]]){
          const xx=x+dx,yy=y+dy;
          if(xx<a+2||xx>W-a-2||yy<b+2||yy>H-b-2)continue;
          if(reserve.some(([i,j,w,h])=>xx+a>i&&xx-a<i+w&&yy+b>j&&yy-b<j+h))continue;
          box(xx-a,yy-b+1,a*2,b*2-2,'#122f44e8');
          ctx.fillStyle=priority===0?'#9affbf':white;ctx.fillText(text,xx,yy);
          reserve.push([xx-a-1,yy-b-1,a*2+2,b*2+2]);break;
        }
      }
    }
    // Player heading in world coordinates. Inverse-sample a white, ink-edged chevron.
    const [dx,dy]=Iso.heading(p.dx||0,p.dz??1),norm=Math.hypot(dx,dy);
    const arrow=(x,y,vx,vy,s,c)=>{
      const r=Math.ceil(s*9);
      for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
        const a=(i*vx+j*vy)/s,b=Math.abs((i*vy-j*vx)/s);
        if(a>=-3-b*.44&&a<=9-b*2)box(x+i,y+j,1,1,a>=-1-b*.44&&a<=6-b*2?c:ink);
      }
    };
    arrow(px,py,norm?dx/norm:S,norm?dy/norm:-C,large?1.3:1,white);
    arrow(ax,ay,S,-C,.76,'#ff5d4e');
    box(nx-4,ny-5,9,11,ink);
    for(let j=0;j<7;j++)for(let i=0;i<5;i++)if(shapes.north[j][i]==='k')box(nx-2+i,ny-3+j,1,1,white);
    ctx.restore();
  }
  return {draw};
})();
