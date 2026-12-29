// The minimap follows the camera. Expedition charts keep north at the top.
window.Mini = (()=>{
  'use strict';
  const R=Math.round, cache=new WeakMap();
  const sea='#185774', ink='#142e44', white='#fffef0';
  const paint={
    sand:0xf2d089,path:0xe1ad6b,bridge:0xc38b58,wall:0x52647b,rock:0x908c9b,paving:0xbec2be,planks:0xb97a4c,
    snow:0xcbe7ee,snowpath:0x91bdcf,grass:0x91c977,steel:0x627c92,guide:0x69d8d1
  };
  // Build the expedition chart directly from the grid. Menu previews don't
  // construct a simulation, and one compact chart serves all zoom levels.
  function chart(map){
    const beach=map.id==='whitebay'?Ground.sandBanks(map):null;
    const unit=3,canvas=document.createElement('canvas'),lab=map.theme==='lab',snow=map.theme==='snow';
    canvas.width=map.w*unit;canvas.height=map.h*unit;
    const ctx=canvas.getContext('2d'),img=ctx.createImageData(canvas.width,canvas.height);
    const pixels=new Uint32Array(img.data.buffer);
    // Decode each height once, in row order. The shading pass needs only
    // earlier neighbours and the terrace pass reuses the same levels.
    const levels=new Uint8Array(map.w*map.h);
    for(let z=0;z<map.h;z++)for(let x=0;x<map.w;x++){
      const row=map.grid[z],c=row[x],light=Iso.hash(x,z);
      const up=map.grid[z-1]?.[x],down=map.grid[z+1]?.[x],left=row[x-1],right=row[x+1];
      const edge=up==='~'||down==='~'||left==='~'||right==='~';
      const shore=c==='~'&&!lab&&(up&&up!=='~'||down&&down!=='~'||left&&left!=='~'||right&&right!=='~');
      const cell=z*map.w+x;
      const height=levels[cell]=parseInt(map.elevation?.[z][x]||'0',36);
      const west=x?levels[cell-1]:0,north=z?levels[cell-map.w]:0;
      const slope=Math.max(-2,Math.min(2,2*height-north-west));
      let col=c==='~'?(lab?0x0f1f30:shore?0x48abbc:light>.96?0x226681:0x185774):
        c==='H'?(snow?0xc55131:0x23516c):c==='i'?0xf4c37d:
        c==='^'?(snow?(height>=19?0xe3f4ff:height>=14?0x92b3d2:0x547697):0x526572):
        c==='#'?(lab?0x253549:0x455975):c==='='?0xdb9959:c===':'?(lab?paint.guide:snow?0x809fb9:0xe8be74):
        lab?paint.steel:edge?(snow?0xecfdff:0xffdf94):snow?(light<.3?0xc5d8e9:0xd6e7f1):(light<.25?0x75ac6c:0x85b972);
      if(map.id==='goldrealm'&&c!=='~'){
        const r=Math.hypot(x-112,z-92);
        if(c==='.')col=r<26?0xf3c344:r<55?(light<.5?0xe6ac45:0xd39443):light<.26?0xefce63:0x839458;
        if(c==='H')col=r<26?0x962d37:0x9b5741;
        if(c==='i')col=r<26?0xffea99:0xffc076;
        if(c===':')col=r<27?0xc17b32:0xffe29d
      }
      if(map.crossing&&Math.abs(z-map.crossing.z)<=1&&Math.abs(x-map.crossing.x)<18&&c==='=')col=0x5ff3d6;
      if(c===':'&&map.id==='tideport')col=0xbac0ae;
      if(c==='.'&&!edge&&map.id==='timberland')col=light<.25?0x9e7f43:0xb4a24f;
      if(c==='.'&&!edge&&map.id==='windfarm')col=light<.25?0x9aae4c:0xb4c762;
      if(c==='.'&&beach)col=!height&&beach[z*map.w+x]<=5?0xffedb9:light<.25?0x589e6c:0x6cbc8c;
      if(map.liner&&c!=='~'){
        const a=x-map.liner.x,b=Math.abs(z-map.liner.z);
        if(Math.abs(a)<=42&&b<=8&&c!=='='){
          col=edge?0x263955:c==='#'?0x347484:c===':'?0xf4c37d:
            b<2&&(Math.abs(a+10)<2||Math.abs(a-5)<2)?0xc54a35:
            Math.abs(a)<26&&b<5?0xfff6d5:0xd49a64
        }
      }
      if(c==='f'||map.ice&&x>=map.ice[0]&&x<=map.ice[2]&&z>=map.ice[1]&&z<=map.ice[3])col=0x74ccec;
      if(c==='F')col=0x99553f;
      if(c==='m')col=0xb7a386;
      if(map.elevation&&(c==='.'||c==='^'))col=Iso.shade(col,c==='^'?1+slope*.12:.92+height*.009+slope*.026,0);
      // The HUD paints solid sea underneath. On an open chart let deep
      // water fall away so the island silhouette is the edge of the map.
      if(col===0x185774)continue;
      const packed=Iso.pix(col);
      for(let j=0;j<unit;j++){
        const i=(z*unit+j)*canvas.width+x*unit;
        for(let k=0;k<unit;k++)pixels[i+k]=packed
      }
    }
    ctx.putImageData(img,0,0);
    if(map.id==='timberland')for(const o of map.objects){
      if(o.kind!=='pine'&&o.kind!=='apple')continue;
      ctx.fillStyle=o.kind==='apple'?'#bd572c':'#da8127';
      ctx.fillRect(o.x*unit-1,o.z*unit-1,unit+2,unit+2)
    }
    for(const [x,z,u,v] of map.fields||[])for(let i=x;i<=u;i++){
      ctx.fillStyle=i%2?'#d99c32':'#f6ce5c';
      ctx.fillRect(i*unit,z*unit,unit,(v-z+1)*unit)
    }
    if(map.id==='tideport'){
      for(const [x,z,u,v] of map.footpaths||[]){
        ctx.strokeStyle='#d8bd80';ctx.lineWidth=2*unit;ctx.beginPath();
        ctx.moveTo((x+.5)*unit,(z+.5)*unit);ctx.lineTo((u+.5)*unit,(v+.5)*unit);ctx.stroke()
      }
      ctx.fillStyle='#657784';
      for(const [x,z,u,v,r] of map.roads||[]){
        for(let i=Math.min(x,u)-r;i<=Math.max(x,u)+r;i++)for(let j=Math.min(z,v)-r;j<=Math.max(z,v)+r;j++)
          if(map.grid[j]?.[i]===':')ctx.fillRect(i*unit,j*unit,unit,unit)
      }
    }
    if(map.inclines?.length){
      // A dark retaining edge separates terraces even across a paved road.
      // Leave a bright opening at the foot of each climb.
      const level=(x,z)=>levels[z*map.w+x];
      ctx.fillStyle='#1b304989';
      for(let z=0;z<map.h;z++)for(let x=0;x<map.w;x++){
        const y=level(x,z);
        if(!y||!'.:'.includes(map.grid[z][x]))continue;
        for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
          if(!'.:'.includes(map.grid[z+b]?.[x+a])||level(x+a,z+b)>=y)continue;
          ctx.fillRect(unit*x+(a>0?2:0),unit*z+(b>0?2:0),a?1:unit,b?1:unit)
        }
      }
      for(const {kind,x,z,dx,dz,length,width} of map.inclines){
        for(let i=0;i<length;i++)for(let j=-Math.floor(width/2);j<width/2;j++){
          const a=(x+i*dx-j*dz)*unit,b=(z+i*dz+j*dx)*unit;
          ctx.fillStyle=kind==='stairs'?'#745339':'#466573';
          ctx.fillRect(a,b,unit,unit);
          ctx.fillStyle=kind==='stairs'?'#ffdc85':'#a5e7e6';
          ctx.fillRect(a,b,dx?2:unit,dz?2:unit)
        }
      }
    }
    const exits=map.objects?.filter(o=>o.kind==='exit'||o.kind==='lift')||[];
    return {canvas,unit,exits,x0:unit/2,y0:unit/2,cx:(map.w-1)/2,cz:(map.h-1)/2}
  }

  // Both maps share a north-up texture. A fixed bounding circle keeps the atlas
  // scale and its centre stable for every heading, including fractional turns.
  function terrain(w){
    const unit=10;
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
    const ctx=canvas.getContext('2d');
    // One padded grid for the shore lookups. Store the visible colour on a
    // private tile so painting never changes World.home's underlying material.
    const stride=Math.ceil(cw/unit)+4,ix=R(x0/unit)+2,iz=R(y0/unit)+2;
    const index=(x,z)=>(z+iz)*stride+x+ix;
    const map=new Array(stride*(Math.ceil(ch/unit)+4)).fill(null);
    for(const tile of w.tiles){
      const {x,z,y}=tile;
      map[index(x,z)]={y,kind:w.finish?.(x,z,y)||tile.kind}
    }
    const snow=w.theme==='snow',dock=w.objects.find(o=>o.kind==='dock');
    // Every shore pixel probes up to nine neighbours. Map each axis to
    // cells once, including the outer rim and fractional texture origins.
    const rim=3,pad=2*rim;
    const columns=new Int32Array(cw+2*pad),rows=new Int32Array(ch+2*pad);
    for(let x=-pad;x<cw+pad;x++)columns[x+pad]=R((x+.5-x0)/unit)+ix;
    for(let y=-pad;y<ch+pad;y++)rows[y+pad]=(R((y+.5-y0)/unit)+iz)*stride;
    const get=(x,y)=>map[rows[y+pad]+columns[x+pad]];
    function color(x,y){
      let tile=get(x,y), c;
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
        } else if(Iso.hash(x,y)<.12)c-=0x080403;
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
      return c===0x185774?0:0xff000000 | ((c&255)<<16) | (c&0xff00) | (c>>>16)
    }
    function drawRegion(img,left,top){
      const pixels=new Uint32Array(img.data.buffer);
      let i=0;
      for(let y=top;y<top+img.height;y++)for(let x=left;x<left+img.width;x++)pixels[i++]=color(x,y);
      ctx.putImageData(img,left,top)
    }
    drawRegion(ctx.createImageData(cw,ch),0,0);
    // A stroke changes only the visible tops. Reuse the same 10x10 stamp
    // and sample absolute pixels so edges, noise and the dock line up.
    const stamp=ctx.createImageData(unit,unit);
    function repaint(){
      for(const {x,z,y,kind} of w.tiles){
        const tile=map[index(x,z)],next=w.finish(x,z,y)||kind;
        if(tile.kind===next)continue;
        tile.kind=next;
        drawRegion(stamp,Math.ceil(x0-.5)+(x-.5)*unit,Math.ceil(y0-.5)+(z-.5)*unit)
      }
    }
    return {canvas,x0,y0,cx,cz,reach,unit,repaint};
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
    windmill:['kw.....wk','kwk...kwk','.kwk.kwk.','..kkokk..','.kwwkwwk.','kwkwwwkwk','wk.rrr.kw','..kwbwk..','..kkkkk..'],
    sawmill:['...kk...','.kkhhkk.','kdhwwhdk','.khkkhk.','kdhwwhdk','kkkkkkkk','kococock','kkkkkkkk'],
    lighthouse:['...k...','..krk..','.krrrk.','kywwwyk','.kkkkk.','..kwk..','..krk..','.kwwwk.','.krrrk.','kkkkkkk'],
    locked:['..kkk..','.kwwwk.','.kw.kw.','kkkkkkk','kooyook','kookook','kkkkkkk'],
    tower:['..r..','.krk.','kcyck','kkkkk','.kwk.','.krk.','kwrwk','kkkkk'],
    boat:['..kkk.....','.kdhdkk..k','.kdkkkocco','.kdddkckck','kccccbocob','.kqtrwttk.','..kkkkkk..'],
    container:['...k...','..kyk..','.kywyk.','kywwwyk','.kywyk.','..kyk..','...k...'],
    empty:['..k..','.khk.','khkhk','.khk.','..k..'],
    door:['.kkk.','koook','kokok','kkkkk','kyyyk','kykyk','kkkkk'],
    open:['..kkk','..khk','..k..','kkkkk','khhhk','kkkkk'],
    radio:['.k...k.','..k.k..','kkkkkkk','kqqqdhk','kqqqdhk','kkkkkkk'],
    hatch:['kkkkkkk','kqqqqqk','kqkkkqk','kqwwkqk','kqkkkqk','kqqqqqk','kkkkkkk'],
    palace:['.........y.........','........kyk........','....k...krk...k....','...kyk.krrrk.kyk...','..kyrkkkyyykkkryk..','..kyykywycywykyyk..','k.kcykykykykykyck.k','ykkyyyyyyyyyyyyykky','kykykkkkkkkkkkkykyk','kycywrwyryrwywrycyk','kykyyyyyyyyyyyyykyk','kykkkcyyrrryyckkkyk','kyywycyrvvvrycywyyk','kyykycyrvvvrycykyyk','kkkkkkkkkkkkkkkkkkk'],
    goldLord:['....k....','k..kyk..k','kykkykkyk','kyyyyyyyk','.kyyryyk.','.kyyyyyk.','.kkkkkkk.'],
    goldSpire:['...k...','..kyk..','.kywyk.','.kyyyk.','kyyyyyk','kkkykkk','..kkk..'],
    frostEye:['k..kkk..k','kkkkkkkkk','kqqiiqqqk','kkkvvvkkk','kivwyvvik','kkkvvvkkk','.kqiiiqk.','..kkkkk..'],
    friend:['.kk.kk.','kmmkmmk','kwmmmmk','kmmmmmk','.kmmmk.','..kmk..','...k...'],
    npc:['.kkk.','kpppk','kpwpk','.kkk.','kpppk','kkkkk'],
    exit:['..kkkkk..','.kaaaaak.','kafawafak','kafwwwfak','kawwwwwak','kaffwffak','kaffwffak','.kaaaaak.','..kkkkk..'],
    north:['w...w','ww..w','ww..w','w.w.w','w..ww','w..ww','w...w']
  };
  // Precompute the opaque runs once. All pixels in a marker are disjoint,
  // so we can batch by colour without changing the order of nearby markers.
  function compile(lines){
    const batches=new Map();
    for(let y=0;y<lines.length;y++){
      const row=lines[y];
      for(let x=0;x<row.length;){
        const start=x,c=colors[row[x++]];
        while(x<row.length&&row[x]===row[start])x++;
        if(!c)continue;
        if(!batches.has(c))batches.set(c,[]);
        batches.get(c).push(start,y,x-start)
      }
    }
    return {w:lines[0].length,h:lines.length,batches:[...batches]}
  }
  const markers=Object.fromEntries(Object.entries(shapes).map(([id,lines])=>[id,compile(lines)]));
  function sprite(ctx,id,x,y,scale=1){
    const {w,h,batches}=markers[id];
    const left=x-Math.floor(w*scale/2),top=y-Math.floor(h*scale/2);
    for(const [color,runs] of batches){
      ctx.fillStyle=color;
      for(let i=0;i<runs.length;i+=3)ctx.fillRect(left+runs[i]*scale,top+runs[i+1]*scale,runs[i+2]*scale,scale)
    }
  }
  // Inverse-sample a chevron, emitting a rectangle per connected row span.
  function arrow(box,x,y,vx,vy,s,c){
    const r=Math.ceil(s*9);
    for(let j=-r;j<=r;j++){
      let start,color;
      for(let i=-r;i<=r;i++){
        const a=(i*vx+j*vy)/s,b=Math.abs((i*vy-j*vx)/s);
        const next=a>=-3-b*.44&&a<=9-b*2?(a>=-1-b*.44&&a<=6-b*2?c:ink):null;
        if(next===color)continue;
        if(color)box(x+start,y+j,i-start,1,color);
        start=i;color=next
      }
      if(color)box(x+start,y+j,r+1-start,1,color)
    }
  }
  const buildings=new Set(['warehouse','cabin','largeCabin','workshop','tower','greenhouse','factory','gym',...World.buildGroups.生产,'market','armsMarket','supplyMarket','foodMarket','boat']);
  function draw(canvas,g,large=false,zoomIn=false){
    const {w,p:actor,run}=g,W=canvas.width,H=canvas.height;
    const opened=w.openHouse?.(actor.x,actor.z,run?.c.enemies);
    const p=actor;
    // The sailing menu is a static route preview. Live maps keep the chart
    // and the return route but never reveal unseen actors and loot.
    const sight=g.sight?.(),seen=o=>{
      const house=w.houseAt?.(o.x,o.z);
      if(house&&house!==opened&&o.kind!=='door')return false;
      if((house?.loft||house?.decks)&&Math.abs((o.y||0)-p.y)>World.flight.top/2)return false;
      return !sight||sight.inLayer(o)&&sight.visible(o)
    };
    const key=w.map||w,atlas=large&&!!w.map,overview=atlas&&!zoomIn;
    let data=cache.get(key);
    if(!data){
      data=w.map?chart(w.map):terrain(w);
      if(w.home)data.finishes=g.s?.finishes;
      cache.set(key,data)
    }else if(w.home&&data.finishes!==g.s?.finishes){
      data.repaint();
      data.finishes=g.s?.finishes
    }
    const ctx=canvas.getContext('2d'),[C,S]=atlas?[1,0]:Iso.heading(1,0),{unit}=data;
    const k=atlas?(zoomIn?Math.max(9,W/54):Math.min((W-26)/w.map.w,(H-26)/w.map.h)):large?Math.min(W-34,H-32)/(2*data.reach):5.15;
    const cx=large&&!zoomIn?data.cx:p.x,cz=large&&!zoomIn?data.cz:p.z;
    const pos=o=>{
      return [R(W/2+(C*(o.x-cx)-S*(o.z-cz))*k),R(H/2+(S*(o.x-cx)+C*(o.z-cz))*k)]
    };
    const box=(x,y,a,b,c)=>{ctx.fillStyle=c;ctx.fillRect(R(x),R(y),a,b)};
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(large&&w.theme!=='lab')ctx.clearRect?.(0,0,W,H);
    else box(0,0,W,H,w.theme==='lab'?'#0f1f30':sea);
    ctx.save();
    ctx.transform(C*k/unit,S*k/unit,-S*k/unit,C*k/unit,W/2+.5,H/2+.5);
    ctx.drawImage(data.canvas,-data.x0-cx*unit,-data.y0-cz*unit);
    ctx.restore();
    const dot=(x,y,c,r=2)=>{
      box(x-r-1,y-r,2*r+3,2*r+1,ink);box(x-r,y-r-1,2*r+1,2*r+3,ink);
      box(x-r,y-r+1,2*r+1,2*r-1,c);box(x-r+1,y-r,2*r-1,2*r+1,c);
      box(x-1,y-1,1,1,white);
    };
    if(w.home)for(const plot of Object.values(g.s?.plots||{})){
      if(!seen(plot))continue;
      const [x,y]=pos(plot),r=Math.max(1,Math.floor(k*.4));
      box(x-r,y-r,r*2,r*2,'#ac7647');
      if(plot.plant)box(x-1,y-1,3,3,plot.plant==='turnip'?white:plot.plant==='cotton'?'#fff3dc':plot.plant==='wheat'?'#ffe992':plot.plant==='cabbage'?'#d9f4a3':plot.plant==='soybean'?'#ffb65e':plot.plant==='snakeGrass'?'#a4ef61':plot.plant==='softWire'?'#89dfff':plot.plant==='herb'?'#ff8bb1':'#ffd647');
    }
    const visible=w.near?w.near(actor.x,actor.z,large?36:16):w.objects;
    const room=w.roomAt?.(p.x,p.z);
    const contacts=[];
    // Paint scenery below contacts in a single traversal. The island overview
    // does not show resources, so it also needs no sight rays for them.
    for(const o of visible){
      const id=o.kind;
      if(o.gone||o===w.exit||id==='hatch'||o.room&&o.room!==room||id==='friend'&&o.taken)continue;
      if(w.near&&(Math.abs(o.x-p.x)>=(large?29:16)||Math.abs(o.z-p.z)>=(large?23:16)))continue;
      const tree=id==='pine'||id==='apple',resource=tree||id==='rock'||id==='ore'||id==='bush';
      if(resource&&overview)continue;
      if(id!=='boat'&&!seen(o))continue;
      if(resource){
        const [x,y]=pos(o);
        if(tree)sprite(ctx,id==='apple'?'fruit':w.theme==='snow'?'snow':'pine',x,y,large&&k>8?2:1);
        else{
          box(x-2,y-1,4,3,id==='bush'?'#24684c':'#5e7385');
          box(x-1,y-2,3,2,id==='bush'?'#4f9864':id==='ore'?colors.q:'#a9bfd0')
        }
        if(!o.room&&!o.site)continue
      }
      contacts.push(o)
    }
    if(w.exit)contacts.push(w.exit);
    for(const o of data.exits||[])if(!contacts.some(v=>v.kind===o.kind&&o.x===v.x&&o.z===v.z))contacts.push(o);
    if(run&&!run.below){
      if(run.beacon)contacts.push(run.beacon);
      if(run.airdrop)contacts.push({...run.airdrop,kind:'radio',name:'空投途中'});
      for(const d of run.drops||[])if(d.airdrop)contacts.push({...d,kind:'radio',name:'信号空投'})
    }
    if(w.hatch&&run?.found)contacts.push(w.hatch);
    const reserve=[],labels=[], annotated=new Set();
    const zoom=large&&(!overview||W>400)?2:1;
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
    if(atlas&&!overview)for(const b of w.map.houses||[]){
      label(...pos(b),b.name+(b.floors===2?' · 二层':''),b.floors===2?1:3)
    }
    if(opened?.decks&&!overview){
      const floor=R(p.y/World.flight.top)+2;
      for(const [i,x] of opened.flights.entries()){
        if(floor!==i&&floor!==i+1)continue;
        const up=floor===i,[u,v]=pos({x,z:opened.z-opened.d+1.25});
        sprite(ctx,'hatch',u,v);label(u,v,(up?'上行 · ':'下行 · ')+opened.decks[up?i+1:i],0)
      }
    }
    if(atlas)for(const place of w.map.places||[]){
      const [x,y]=pos(place);
      if(x<0||x>W||y<0||y>H)continue;
      if(overview&&w.map.id==='goldrealm'&&place.name==='黄金城堡'){
        sprite(ctx,'palace',x,y,zoom);
        reserve.push([x-10*zoom,y-8*zoom,20*zoom,16*zoom])
      }else if(place.icon&&markers[place.icon]){
        sprite(ctx,place.icon,x,y,zoom);
        reserve.push([x-9,y-10,18,20])
      }else if(place.event){
        box(x-4,y-4,9,9,ink);box(x-3,y-3,7,7,place.event==='alarm'?'#fc5742':'#75ffcb')
      }else{box(x-2,y-2,5,5,ink);box(x-1,y-1,3,3,'#fff3c8')}
      label(x,y,place.name,place.event?0:place.icon?1:2)
    }
    for(const o of contacts){
      let [x,y]=pos(o), id=o.kind, used=o.used||o.open;
      if(o.room){
        if(!o.loot||overview||!large)continue;
        id=used?'empty':id==='firstaid'||id==='locker'?'container':'radio'
      }else if(o.site){
        if(o===room)continue;
        if(overview)continue;
        label(x,y,({station:o.name||'科考站',dome:'观测站',boathouse:'吊装棚',watchpost:'岗楼'})[id],2);
        id='hut'
      }else if(buildings.has(id)){
        label(x,y,id==='boat'?'出航':World.db[id],id==='boat'?0:2); if(!['tower','boat'].includes(id))id='hut';
      }else if(id==='npc'){label(x,y,o.name.split(' · ')[0],1)}
      else if(id==='friend'){label(x,y,o.keyNpc?g.residentName(o.characterId):'待救援',1)}
      else if(id==='radio'){label(x,y,o.name,3);if(used)id='empty'}
      else if(id==='container'){if(used)id='empty'}
      else if(id==='door'){label(x,y,o.name,1);if(used)id='open'}
      else if(id==='console'){id=used?'empty':'radio';label(x,y,used?'已启动':'仪器',1)}
      else if(id==='stairs'){label(x,y,o.name,1);id='hatch'}
      else if(id==='hatch'){label(x,y,w.map.id==='tideport'?'隔离中心':'检修井',0)}
      else if(id==='exit'||id==='lift'){
        if(id==='lift')id='hatch';
        const locked=o.needs&&(!w.missing||w.missing(o).length);
        if(locked)id='locked';
        label(x,y,o.name+(locked?' · 未开放':''),locked?1:0);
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
      sprite(ctx,id,x,y,zoom);
    }
    // The whistle reports only a direction and position, even behind closed doors.
    if(run&&!overview&&World.hasAccessory(run.pack,'rescueWhistle')){
      for(const o of visible)if(o.rareCache&&!o.used&&!o.searched&&Math.hypot(o.x-p.x,o.z-p.z)<=15){
        const [x,y]=pos(o);
        for(let dy=-5;dy<=5;dy++){
          const n=5-Math.abs(dy);
          box(x-n,y+dy,2*n+1,1,ink);
          if(n)box(x-n+1,y+dy,2*n-1,1,'#53eaff')
        }
        box(x-1,y-1,3,3,white);
        label(x,y,'稀有物资',1)
      }
    }
    // Keep navigation and the party visible, but don't reveal distant
    // hostiles through the blue rain on either the inset or the atlas.
    const tide=run&&sight?.outdoors&&!w.sheltered?.(p.x,p.z)?World.weather(g.s,w.map).tide:0;
    const detection=tide?36-30*tide:Infinity;
    for(const e of run?.c.enemies||[])if(e.hp>0&&Math.abs(e.x-p.x)<36&&Math.abs(e.z-p.z)<36&&
        (!tide||Math.hypot(e.x-p.x,e.z-p.z)<=detection)&&seen(e)){
      const [x,y]=pos(e);
      if(e.kind==='goldLord'){
        sprite(ctx,'goldLord',x,y,zoom);label(x,y,'黄金卿',1);
        reserve.push([x-5*zoom,y-5*zoom,10*zoom,10*zoom])
      }else if(e.kind==='frostEye'||e.kind==='warden'){
        sprite(ctx,'frostEye',x,y,zoom);label(x,y,e.kind==='warden'?'典狱长':'霜眼',1);
        reserve.push([x-5*zoom,y-5*zoom,10*zoom,10*zoom])
      }else{
        dot(x,y,colors.v,large?3:2);reserve.push([x-4,y-4,9,9])
      }
    }
    for(const e of g.locals||[])if(seen(e))sprite(ctx,'friend',...pos(e));
    if(g.peer&&g.peer.hp!==0&&seen(g.peer))dot(...pos(g.peer),colors.u,large?4:2);
    for(const ally of run?.allies||[])if(ally.hp>0&&seen(ally))sprite(ctx,'friend',...pos(ally),zoom);
    const task=g.own?.quests&&(large?Quests.target(g):g.questMark);
    if(task){
      let [x,y]=pos(task);
      if(!large){
        const dx=x-W/2,dy=y-H/2,ratio=Math.min(1,(radius-15)/Math.max(1,Math.hypot(dx,dy)));
        x=R(W/2+dx*ratio);y=R(H/2+dy*ratio)
      }
      Icons.flag(box,x,y,large?2:1);
      reserve.push([x-2,y-(large?26:13),large?22:12,large?27:14]);
      label(x,y,task.label,0)
    }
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
    // Player heading in world coordinates.
    const [dx,dy]=atlas?[p.dx||0,p.dz??1]:Iso.heading(p.dx||0,p.dz??1),norm=Math.hypot(dx,dy);
    arrow(box,px,py,norm?dx/norm:S,norm?dy/norm:-C,large?1.3:1,white);
    arrow(box,ax,ay,S,-C,.76,'#ff5d4e');
    box(nx-4,ny-5,9,11,ink);
    sprite(ctx,'north',nx,ny);
    ctx.restore();
  }
  return {draw};
})();
