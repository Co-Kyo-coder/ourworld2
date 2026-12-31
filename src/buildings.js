// Tide settlement. All dimensions in tiles, origin at ground level, front faces +Z.
(() => {
  'use strict';
  const ink = '#283345', iron = '#53647a', slate = '#798d9f';
  const bark = '#593438', oak = '#99543a', cedar = '#c77a44', honey = '#eda85d', pine = '#ffcd84';
  const pearl = '#fff7dc', butter = '#ffe5ae', sand = '#e9bf81', gold = '#ffbc37';
  const cherry = '#b53031', coral = '#ee4d31', teal = '#188483', mint = '#72dbbf';
  const add = (a,b,k = 1) => a.map((v,i) => v + b[i]*k);
  const cross = ([a,b,c],[x,y,z]) => [b*z-c*y,c*x-a*z,a*y-b*x];
  const unit = a => a.map(n => n/Math.hypot(...a));
  const tau = Math.PI*2;
  const cabinBeam=.45;
  const winterFinish=wear=>wear==='frost'||wear==='blizzard'||wear==='collapse';

  // Eight reusable flame poses keep the mesh cache bounded during play.
  const smithyModel=(lit,t=0)=>lit?'smithy:lit:'+Math.floor(t*10)%8:'smithy';
  // The crystal travels four native pixels. Keep only five poses per yaw.
  const sentinelModel=t=>'sentinel:'+Math.round(2*Math.sin(t*3.6));
  // Keep the yaw separate from pose keys (e.g. fire frames and open hinges).
  function homeModel(name,turn,open){
    if(name==='fence'||World.isHomeDoor(name))name+=open?':open':':closed';
    return turn&3?'home:'+(turn&3)+':'+name:name
  }
  const landmark=model=>model==='sawmill'||model==='windmill'||model==='lighthouse'||model==='goldSpire';
  // The four sails repeat after a quarter turn. Only the pose index enters
  // the mesh key so that a long expedition cannot grow the cache.
  function propModel(o,time=0,on=false){
    const key='prop:'+o.model;
    if(o.model==='windmill'){
      const phase=(3*o.x+o.z)&15;
      return key+':0:'+((Math.floor(time*10)+phase)%16)
    }
    if(o.model==='millDrive'&&on)return key+':0:'+Math.floor(time*13)%24;
    if(o.model==='lighthouse'&&on)return key+':0:lit';
    return key+(o.turn?':'+o.turn:'')
  }

  // Sweep the plating along the same stations used by the deck generator.
  // Short repeated sections keep the yaw cache independent of vessel length.
  function hull({x,z,sections,gangways},draw){
    for(const side of [-1,1]){
      for(let i=1;i<sections.length;i++){
        const [a,r,h]=sections[i-1],[b,t,k]=sections[i];
        const gap=gangways.some(([u,s,w])=>s===side&&Math.abs((a+b)/2-u)<w/2);
        const n=Math.ceil((b-a)/5),dx=(b-a)/n,dz=(t-r)/n;
        for(let j=0;j<n;j++){
          const u=a+(j+.5)*dx,v=r+(j+.5)*dz;
          const style=gap?'gate':a===30?'anchor':'rail';
          draw(['liner','hull',side,dx,dz,h+(k-h)*j/n,h+(k-h)*(j+1)/n,style].join(':'),x+u,z+side*v)
        }
      }
    }
    for(const [u,s,w,length] of gangways){
      for(const sign of [-1,1])for(let i=0;i<length;i+=2)
        draw('liner:gangrail',x+u+sign*(w/2-.07),z+s*(9.5+i))
    }
    draw('liner:mainmast',x-32,z);
    draw('liner:foremast',x+32,z)
  }

  // The cutaway keeps the actual deck height. Only the plating between the
  // two occupied decks dissolves as the camera follows a companionway.
  function cabin(b,tier,vx,vz,draw){
    const {x,z,w,d}=b,y=tier*World.flight.top;
    for(let i=-24;i<=24;i+=4){
      draw('liner:floor:'+tier,x+i,z,y);
      for(const s of [-1,1])draw('liner:bulkhead:'+s+':'+tier+':'+Number(s*vz>0),x+i,z+s*d,y)
    }
    for(const s of [-1,1])draw('liner:crosswall:'+s+':'+tier+':'+Number(s*vx>0),x+s*w,z,y)
  }
  function linerHouse(b,open,vx,vz,draw){
    const {x,z,w,d}=b;
    const part=(key,i=0,j=0,y=0)=>draw('liner:'+key,x+i,z+j,y);
    for(const s of [-1,1]){
      const side=open&&s*vz>0?'sill':'windows';
      const end=open&&s*vx>0?'sill':'end';
      for(const sign of [-1,1]){
        for(let j=0;j<6;j++)part(side+':'+s,sign*(4.5+j*4),s*d);
        part(end+'X:'+s,w*s,sign*3.75)
      }
      if(!open){
        part('entrance:'+s,0,s*d);
        for(const u of [-17,-8,8,17])part('tender:'+s,u,s*6.42,2.85)
      }
    }
    if(open)return;
    for(let i=-24;i<=24;i+=4){
      part('roof',i,0,2.76);
      if(i>=-20&&i<=16)part('sunroom',i,0,3.16)
    }
    for(const i of [-10,5])part('funnel',i,0,5.71);
    for(const i of [-18,-3,12])part('vent',i,0,5.71);
    part('wheelhouse',20,0,3.16);
    part('skylight',-24,0,3.16)
  }

  // The keep is assembled from short wall/roof spans. Its interior gets
  // the same yaw-dependent section planes as the other expedition halls.
  function palace(b,open,vx,vz,draw){
    const {x,z,w,d,gates}=b;
    const part=(id,u,v,h=0)=>draw('palace:'+id,x+u,z+v,h);
    for(let side=0;side<4;side++){
      const span=(side%2?d:w)+.5,door=gates[side]/2;
      const low=open&&[-vz,vx,vz,-vx][side]>0;
      const bay=(type,u,r)=>part([type,side,r].join(':'),[u,w,u,-w][side],[-d,u,d,u][side]);
      if(door&&!open)bay('arch',0,door*2);
      const n=Math.ceil((span-door)/3.8),length=(span-door)/n;
      for(let j=0;j<n;j++)for(const sign of [-1,1]){
        bay(low?'sill':open?'gallery':'wall',sign*(door+(j+.5)*length),length)
      }
    }
    if(open){
      // These shallow banks of tribute are baked into the hall floor. Leave
      // the centre, gates, chests and physician's radio free on every bearing.
      for(const s of [-1,1]){
        for(const [u,v,kind] of [[2.63,-12.6,1],[4.37,-9.55,0],[7.24,-9.12,1],
          [6.4,-7.89,2],[10.95,-12.82,0],[9.96,-4.95,0],[10.2,5.05,1],
          [7.14,10.18,0],[5.02,11.45,1],[14.7,10.41,2],[15.69,-4.32,1]]){
          part('tribute:'+kind,s*u,v)
        }
      }
      return
    }
    // Lead every ridge to the central lantern rather than covering the
    // thirty-seven tile keep in a single full-sized rotating texture.
    const u=(2*w+.75)/7,v=(2*d+.75)/7;
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      part('roof:'+u+':'+v,i*u,j*v,4.87)
    }
    for(const a of [-1,1])for(const b of [-1,1]){
      part('bastion',a*(w-1.22),b*(d-1.22));
      part('steeple',a*(w-1.22),b*(d-1.22),6.39);
      part('crown',a*6.4,b*5.1,5.19)
    }
    for(const s of [-1,1]){
      for(const i of [-1,1]){
        part('crown',i*(w-1.2),s*6.3,5.19);
        part('finial',s*9.9,i*(d-1.2),5.19)
      }
      part('finial',s*5.1,d-.92,5.19);
      part('finial',s*5.1,-d+.92,5.19)
    }
    part('sanctum',0,0,5.19);
    part('lantern',0,0,11.46);
    part('crown',0,0,16.42)
  }

  // The same signed camera vector controls side walls in small rooms and
  // the arcades around large public halls. Positive faces are nearest.
  function street(b,snow,open,vx,vz,draw){
    const {x,z,w,d,style}=b;
    if(style==='palace')return palace(b,open,vx,vz,draw);
    if(style==='liner')return linerHouse(b,open,vx,vz,draw);
    const sides=[-vz,vx,vz,-vx];
    const wear=winterFinish(b.wear)===snow?b.wear:undefined;
    const phase=wear?Math.floor(Iso.hash(x,z,571)*4):0;
    function scatter(){
      if(!open||!wear)return;
      // Cycle through the arrangements of repeated spills within a room.
      const next={};
      for(const [model,dx,dz,turn=0,floor=1] of b.debris||[]){
        const upper=floor===2;
        const variant=next[model]??(phase%3);
        next[model]=(variant+1)%3;
        draw('debris:'+model+':'+turn+':'+variant,x+dx,z+dz,upper?World.flight.top:0,upper)
      }
    }
    if(w<=6){
      const cut=sides.reduce((n,v,i)=>v<.05?n|1<<i:n,0);
      const key=open?'room:'+cut+':1':'house:'+(b.floors||1)+':'+Number(snow);
      const finish=wear?':'+wear+':'+phase:'';
      const interior=style==='clinic'||style==='largeCabin'?style:'wood';
      draw(key+':'+w+':'+(open?interior:style)+finish,x,z);
      if(open&&b.floors===2){
        draw('flight:'+w+':'+(vz>0?1:-1),x,z);
        draw('deck:'+w,x,z,0,true);
        draw('room:'+cut+':0:'+w+':wood'+finish,x,z,World.flight.top,true)
      }
      scatter();
      return
    }
    // The south portico, clerestory and each wing have separate swept
    // bounds. Repeat the roof trusses along Z rather than caching a
    // building-sized sprite at every zoom level.
    const double=b.floors===2,height=double?World.flight.top:0;
    if(!open){
      const run=2*d+1.46,n=Math.ceil(run/4.5),depth=run/n;
      for(let j=0;j<n;j++){
        const v=z-run/2+(j+.5)*depth;
        draw(['vaultRoof',style,depth].join(':'),x,v,height);
        for(const s of [-1,1]){
          const patch=wear&&(j+phase+(s>0?2:0))%4===1;
          draw(['wingRoof',style,depth,w,s].join(':')+(patch?':worn':''),x+s*(w+5.6)/2,v,height)
        }
      }
      for(const s of [-1,1])draw('gable:'+style+':'+s,x,z+s*(d+.52),height);
      draw('portico:'+style,x,z+d,0);
      if(style==='polar')draw('skyDome',x-9.5,z+2,height+4.6);
      if(style==='clinic')draw('helipad',x+10,z,height+4.68);
      for(const s of [-1,1])draw('plantRoom:'+style,x+s*(w-3.4),z-d+3.2,height+4.37)
    }else if(double){
      draw('flight:'+w+':'+(vz>0?1:-1)+':'+d,x,z);
      draw('deck:'+w+':'+d,x,z,0,true)
    }
    for(let side=0;side<4;side++){
      const extent=(side%2?d:w)+.5;
      const gate=b.gates?.[side]??(side===2?3:side===0&&style!=='clinic'?5:0);
      const mid=side===0?b.northOffset||0:0;
      const low=open&&sides[side]>0;
      function bay(offset,span,type,upper=false){
        let mark='';
        if(wear&&type!=='gate'){
          const n=Iso.hash(Math.round(offset*2),side+4*Number(upper),x);
          const edge=Math.abs(offset)>extent-span;
          if(snow){
            // Leave the glazing over the stairwell intact.
            const stairs=side===0&&Math.abs(offset)<World.flight.half+span/2;
            if(!stairs&&n<.29)mark=n<.052&&!upper?'boards':'broken'
          }else mark=(edge&&!upper||n<.11)?'ivy':n<.23?'broken':n<.32&&!upper?'boards':'salt'
        }
        const finish=mark?':'+mark+(open&&mark!=='salt'?':inside'+(snow?':'+Math.round(offset*4):''):''):'';
        draw(['arcade',style,side,span,type].join(':')+finish,
          x+[offset,w,offset,-w][side],z+[-d,offset,d,offset][side],upper?height:0,upper&&open)
      }
      function row(a,b,upper=false){
        const n=Math.max(1,Math.round((b-a)/3.5)),span=(b-a)/n;
        for(let i=0;i<n;i++)bay(a+(i+.5)*span,span,low?'low':'window',upper)
      }
      if(gate){
        row(-extent,mid-gate/2);row(mid+gate/2,extent);
        if(!open&&side!==2)bay(mid,gate,'gate')
      }else row(-extent,extent)
      if(double)row(-extent,extent,true)
    }
    scatter()
  }

  function make(model,g) {
    const parts=model.split(':');
    let turn=0;
    if(parts[0]==='home'){
      turn=Number(parts[1]);parts.splice(0,2)
    }
    const [kind,role='weather',option,used]=parts;
    const kit=Number(option)||0;
    const B = (...args) => g.box(...args);
    const Q = (...args) => g.face(...args);
    // Rotate boxes and polygon faces together
    // about the centre of the occupied rectangle, independently of camera yaw.
    if(kind==='vehicle'||turn){
      const n=turn||kit,out=g,c=[1,0,-1,0][n],s=[0,1,0,-1][n];
      g={
        box(x,y,z,w,h,d,color){out.box(x*c-z*s,y,x*s+z*c,s?d:w,h,s?w:d,color)},
        face(points,color){out.face(points.map(([x,y,z])=>[x*c-z*s,y,x*s+z*c]),color)}
      };
    }
    const streetModel=['house','room','arcade','vaultRoof','wingRoof','portico','gable','plantRoom','skyDome','helipad','palace'].includes(kind);
    const accent=({weather:'#bb5036',relay:'#405991',ice:'#288caa',wind:'#e6932b',rescue:'#33947b'})[role];
    // Fit the snow cabin's original gables and weather mast to its walkable
    // footprint. The platform meets the floor at the doorstep.
    if(kind==='station'){
      const out=g,up=y=>y<=.62?y*.2:.124+(y-.62)*1.35;
      g={
        box(x,y,z,w,h,d,c){out.box(x*2.12,up(y),(z+.15)*2.46,w*2.12,up(y+h)-up(y),d*2.46,c)},
        face(points,c){out.face(points.map(([x,y,z])=>[x*2.12,up(y),(z+.15)*2.46]),c)}
      }
    }
    // Models normally face +Z. The two rows of equipment instead face
    // each other across the aisle, including the hinges and opened lids.
    const facing=streetModel||kind==='vehicle'||kind==='post'||kind==='span'||kind==='liner'||kind==='flight'||kind==='deck'||kind==='smithy'||kind==='station'||kind.startsWith('stationCut')?0:option!=null?Number(option):
      ['locker','emptyLocker','microscope','analysed'].includes(kind)?-1:['heater','firstaid','emptyAid'].includes(kind)?1:0;
    if(facing){
      const out=g;
      g={
        box(x,y,z,w,h,d,c){out.box(z*facing,y,-x*facing,d,h,w,c)},
        face(points,c){out.face(points.map(([x,y,z])=>[z*facing,y,-x*facing]),c)}
      }
    }
    // Join two corresponding, counterclockwise rings. The last point meets the first.
    function shell(a,b,color,caps = true) {
      for (let i = 0; i < a.length; i++) {
        const j = (i+1)%a.length;
        Q([a[i],a[j],b[j],b[i]],Array.isArray(color) ? color[i%color.length] : color);
      }
      if (caps) {
        const c = Array.isArray(color) ? color[0] : color;
        for (let n = 1; n < a.length-1; n++) {
          Q([a[0],a[n+1],a[n]],c);
          Q([b[0],b[n],b[n+1]],c);
        }
      }
    }
    // Square section timbers, cables and diagonal braces.
    function beam(a,b,t,color) {
      const d = unit(add(b,a,-1));
      const u = unit(cross(Math.abs(d[1]) < .99 ? [0,1,0] : [0,0,1],d));
      const v = cross(d,u);
      const ends = p => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) => add(add(p,u,i*t/2),v,j*t/2));
      shell(ends(a),ends(b),color);
    }
    function ring(x,y,z,r,n = 8) {
      return Array.from({length:n},(_,i) => {
        const a = tau*(i-.5)/n;
        return [x+Math.sin(a)*r,y,z+Math.cos(a)*r];
      });
    }
    const cone = (x,y,z,r,R,h,c,n) => shell(ring(x,y,z,r,n),ring(x,y+h,z,R,n),c);
    const drum = (x,y,z,r,h,c,n) => cone(x,y,z,r,r,h,c,n);
    const disk = (x,y,z,r,c,n = 10) => {
      const p = ring(0,0,0,r,n).map(([u,,v]) => [x+u,y-v,z]);
      for (let i = 1; i < n-1; i++) Q([p[0],p[i],p[i+1]],c);
    };
    function pennant(x,y,z,h,w,c = coral) {
      B(x,y,z,.045,h,.045,ink);
      B(x,y+h,z,.09,.09,.09,gold);
      const k = y+h-.045;
      Q([[x,k-.42*w,z],[x+.52*w,k-.45*w,z+.08],[x+.52*w,k-.04*w,z+.08],[x,k,z]],c);
      Q([[x+.52*w,k-.45*w,z+.08],[x+w,k-.15*w,z-.02],[x+.52*w,k-.04*w,z+.08]],c === teal ? '#48c0aa' : cherry);
    }
    if(kind==='palace'||kind==='prop'&&(role==='goldThrone'||role==='goldSpire'||role==='sunBell'||role==='moonBell')){
      // A warm reflected midtone separates polished ribs from the darker
      // beaten gold. Rubies and wine enamel punctuate the metallic surfaces.
      const bright='#ffed9d',sun='#ffcc52',ochre='#d08a2e',warm='#a25c26',dusk='#703725',
        recess='#3b2030',glass='#781631',red='#d42939',rose='#ff8961';
      const pair=[-1,1],metal=[ochre,sun,'#ebb443',warm],ruby=[red,'#95203c','#b52b3f',glass];
      function jewel(x,y,z,r){
        cone(x,y-r,z,0,r*.65,r,glass,6);
        cone(x,y,z,r*.65,0,r,[rose,red,glass,red],6)
      }
      const velvet='#581535',violet='#321f45',azure='#105b76',aqua='#49d4cb';
      if(role==='tribute'){
        // Minted coins have a copper edge, a polished face and an offset
        // strike. Share three meshes across all heaps, including their scatter.
        const coin=(x,y,z,n,i)=>{
          const h=.078*n,r=.113+i%4*.014;
          drum(x,y,z,r,h,[warm,ochre,dusk,ochre],7);
          for(let j=1;j<n;j++)drum(x,y+.078*j,z,r+.007,.027,sun,7);
          drum(x,y+h,z,r,.024,[bright,'#ffe373',sun,'#ffda50'][i%4],7);
          B(x-.036,y+h+.024,z,.07,.008,.082,i%3?ochre:pearl)
        };
        function bar(x,y,z){
          const row=(w,h,d)=>[[x-w,h,z+d],[x+w,h,z+d],[x+w,h,z-d],[x-w,h,z-d]];
          B(x,y,z,.74,.051,.38,dusk);
          shell(row(.36,y+.045,.19),row(.304,y+.19,.14),[ochre,warm,ochre,warm]);
          B(x,y+.19,z,.61,.022,.276,bright);
          B(x,y+.21,z,.17,.009,.086,warm);
          B(x,y+.21,z+.129,.57,.014,.028,pearl)
        }
        if(kit!==2){
          // A scalloped bed of old gold shows through gaps in the loose coins.
          const skirt=(r,y)=>ring(0,y,0,r,16).map(([x,h,z],i)=>[x*(1.36+i%3*.1),h,z]);
          shell(skirt(1.07,.017),skirt(.81,.17),[warm,ochre,dusk,warm]);
          shell(skirt(.81,.17),skirt(.45,.45),[ochre,'#f5ab29',sun,ochre]);
          if(kit===0)cone(.24,.45,-.08,.58,.21,.39,metal,10);
          for(let i=0;i<35;i++){
            const a=i*2.39996,r=Math.sqrt((i+.2)/35);
            const x=1.5*r*Math.sin(a),z=r*Math.cos(a);
            if(kit===1&&Math.abs(z+.09)<.31&&Math.abs(x)<1.1)continue;
            const y=(r>.78?.08:r>.49?.24:.42)+(kit===0?Math.max(0,.34-.65*Math.hypot(x-.24,z+.08)):0);
            coin(x,y,z,1+(i*7%4),i)
          }
          if(kit===1){
            for(let i=0;i<3;i++)for(let j=0;j<3-i;j++){
              bar((j-1+i*.5)*.80,.394+.222*i,-.09)
            }
            bar(0,.3,.34);bar(.76,.19,.51)
          }else{
            for(const [x,y,z] of [[-.58,.48,-.06],[.74,.34,.43]]){
              drum(x,y,z,.237,.086,sun);
              cone(x,y+.08,z,.202,.096,.23,[azure,aqua,teal,'#92ffe9'],6)
            }
            jewel(.23,.94,-.16,.296)
          }
        }
        for(let i=0;i<20;i++){
          const a=i*2.4,r=(kit===2?.24:1)+i%7*.054;
          coin(1.48*r*Math.sin(a),.022,r*Math.cos(a),i%6?1:3,i)
        }
        if(kit===2)bar(.36,.02,.35);
        return
      }
      if(role==='column'){
        // Replace only the existing pier mesh, preserving its footprint,
        // interaction mask and automatic fade when the player walks behind it.
        B(0,0,0,1.06,.18,1.06,dusk);
        B(0,.18,0,1,.14,1,sun);
        drum(0,.32,0,.5,.24,velvet);
        cone(0,.56,0,.52,.36,.31,metal);
        drum(0,.84,0,.383,1.79,[warm,ochre,dusk,ochre]);
        for(let j=0;j<8;j++){
          const x=Math.sin(j*tau/8),z=Math.cos(j*tau/8);
          drum(x*.337,.81,z*.337,.066,1.82,j%2?bright:sun,5);
          beam([x*.3,2.52,z*.3],[x*.63,3.12,z*.63],.1,sun)
        }
        for(const h of [.52,.83,2.44,2.65,3.06])drum(0,h,0,h>3?.59:.46,.092,bright);
        cone(0,2.74,0,.39,.57,.32,violet);
        for(const [x,z] of [[0,1],[0,-1],[1,0],[-1,0]])jewel(x*.51,2.88,z*.51,.21);
        B(0,3.15,0,1.14,.14,1.14,warm);
        B(0,3.29,0,1.17,.087,1.17,sun);
        drum(0,3.38,0,.49,.084,azure);
        cone(0,3.46,0,.34,.1,.38,[azure,teal,aqua,'#a9fae6'],6);
        return
      }
      if(role==='sunBell'||role==='moonBell'){
        const moon=role==='moonBell',lit=used==='lit';
        const enamel=moon?'#40317a':glass,glow=moon?'#94f5ff':'#fff09c';
        B(0,0,0,1.59,.24,.92,dusk);B(0,.19,0,1.52,.13,.87,sun);
        for(const s of pair){
          B(s*.62,.3,0,.18,1.65,.25,warm);B(s*.62,.3,.14,.079,1.65,.08,sun);
          B(s*.62,1.65,0,.27,.16,.34,bright);cone(s*.62,1.97,0,.16,0,.47,sun,6)
        }
        B(0,1.77,0,1.58,.24,.34,sun);B(0,1.82,.16,1.51,.12,.061,enamel);
        drum(0,1.47,0,.092,.33,dusk);
        cone(0,1.27,0,.37,.13,.28,metal,10);cone(0,.92,0,.41,.37,.36,ochre,10);
        cone(0,.76,0,.52,.41,.17,sun,10);drum(0,.95,0,.42,.21,enamel,10);
        drum(0,.66,0,.079,.18,warm);drum(0,.52,0,.13,.19,lit?glow:sun);
        disk(0,1.94,.27,.39,warm,12);disk(0,1.94,.29,.33,enamel,12);
        disk(0,1.94,.31,.217,glow,10);
        if(moon)disk(.086,2.02,.32,.176,enamel,10);
        else for(let i=0;i<8;i++){
          const a=i*tau/8;
          B(Math.cos(a)*.28,1.912+Math.sin(a)*.28,.31,.053,.055,.046,sun)
        }
        if(lit)for(const s of pair)B(s*.62,.39,.18,.08,1.26,.053,glow);
        return
      }
      if(role==='goldThrone'){
        // The red runner climbs the dais. A chased gold sun surrounds a
        // fluted backrest, with two winged lions guarding the armrests.
        for(let i=0;i<3;i++){
          const w=4.19-.39*i,d=3.04-.36*i,h=.18*i;
          B(0,h,0,w,.17,d,dusk);
          B(0,h+.136,0,w+.023,.048,d+.053,i===2?bright:sun);
          B(0,h,.56,1.47,.19,d-1.03,glass);
          for(const s of pair)B(s*.65,h,.56,.066,.2,d-1.01,bright)
        }
        B(0,.55,0,2.86,.54,1.91,violet);
        for(let i=-4;i<=4;i++)B(.303*i,.57,.96,.135,.47,.08,ochre);
        B(0,1.05,.08,2.81,.17,1.88,sun);
        B(0,1.2,.14,1.9,.25,1.71,glass);
        B(0,1.43,.14,1.85,.06,1.68,red);
        const cy=3.36;
        for(let i=-7;i<=7;i++){
          const a=i*.252,x=Math.sin(a),y=Math.cos(a);
          const end=i%2?2.09:i?2.48:2.97;
          const tip=[x*end,cy+y*end,-1.12],rib=[x*1.82,cy+y*1.82,-.86];
          for(const s of pair){
            Q([[x*1.4,cy+y*1.4,-1.15],[x*1.79+y*.172*s,cy+y*1.79-x*.172*s,-1.12],tip,rib],
              s===1?ochre:bright)
          }
          beam(rib,tip,.057,sun)
        }
        for(const [r,z,c] of [[1.77,-1.13,ochre],[1.7,-1.092,bright],[1.59,-1.06,violet],
          [1.33,-1.03,sun],[1.25,-1,azure],[1.14,-.97,violet]])disk(0,cy,z,r,c,24);
        for(let i=-6;i<=6;i++){
          const a=i*.252,x=Math.sin(a),y=Math.cos(a);
          jewel(x*1.47,cy+y*1.47,-.97,.145)
        }
        B(0,1.19,-.77,2.33,2.52,.36,sun);
        B(0,1.36,-.56,1.94,2.21,.22,velvet);
        for(let i=-2;i<=2;i++){
          B(.333*i,1.49,-.4,.309,2.1-.086*Math.abs(i),.16,i%2?'#a81e45':red);
          for(let j=0;j<3;j++)B(.333*i,1.84+j*.57+.22*(i&1),-.298,.064,.071,.07,sun)
        }
        for(const s of pair){
          const x=1.21*s;
          B(x,1.16,.095,.54,.78,1.86,warm);
          B(x,1.83,.095,.61,.15,1.98,bright);
          B(x,.62,.88,.42,.96,.41,ochre);
          B(x,.56,.9,.63,.21,.53,sun);
          B(x,1.33,1.04,.75,.68,.46,dusk);
          B(x,1.46,1.12,.62,.48,.43,sun);
          B(x,1.58,1.34,.49,.135,.061,recess);
          B(x,1.36,1.41,.27,.26,.17,bright);
          for(const q of pair){
            B(x+.148*q,1.612,1.38,.094,.08,.057,red);
            cone(x+.252*q,1.91,1.02,.153,.021,.28,sun,5)
          }
          for(let i=0;i<4;i++){
            const a=[s*1.37,1.11,-.48+i*.26],b=[s*(2.42-i*.166),3.55-i*.45,-1+i*.33];
            Q([a,b,[b[0]-.31*s,b[1]-.72,b[2]-.07],[a[0],a[1]+.7,a[2]]],i%2?sun:ochre);
            beam(a,b,.075,bright)
          }
          drum(s*1.04,1.24,-.47,.14,2.39,bright,6);
          cone(s*1.04,3.61,-.47,.24,0,.91,metal,6);
          beam([0,4.26,-.47],[s*1.06,3.57,-.47],.145,bright)
        }
        disk(0,3.8,-.45,.589,ochre);
        disk(0,3.8,-.4,.508,bright);
        disk(0,3.8,-.36,.443,velvet);
        jewel(0,3.81,-.24,.553);
        return
      }
      if(role==='goldSpire'){
        for(let n=0;n<3;n++)B(0,.23*n,0,2.77-.32*n,.24,2.77-.32*n,n===1?dusk:sun);
        cone(0,.69,0,1.34,.76,1.41,metal,8);
        drum(0,2.06,0,1.07,.29,bright);
        cone(0,2.35,0,.95,.71,.36,dusk);
        jewel(0,3.58,0,.94);
        for(let i=0;i<6;i++){
          const a=i*tau/6,u=Math.sin(a),v=Math.cos(a);
          beam([.7*u,2.51,.7*v],[.93*u,3.55,.93*v],.17,sun);
          beam([.93*u,3.55,.93*v],[.54*u,4.44,.54*v],.14,bright)
        }
        drum(0,4.37,0,.71,.16,sun);
        cone(0,4.53,0,.68,.2,.98,metal);
        drum(0,5.43,0,.35,.14,bright);
        cone(0,5.57,0,.24,0,.99,sun,6);
        return
      }
      if(role==='roof'){
        const w=kit,d=+used;
        B(0,0,0,w+.044,.34,d+.044,warm);
        for(let i=-2;i<=2;i++)B(0,.31,i*d/5,w,.103,d/5-.043,ochre);
        for(const s of pair)B(s*(w-.11)*.5,.4,0,.11,.09,d,sun);
        return
      }
      if(role==='arch'||role==='sill'||role==='wall'||role==='gallery'){
        const span=+used,side=kit;
        // Draw the same relief facing the outward normal of each wall.
        const out=g,c=[-1,0,1,0][side],s=[0,1,0,-1][side];
        g={
          box(x,y,z,w,h,d,color){out.box(c*x+s*z,y,c*z-s*x,s?d:w,h,s?w:d,color)},
          face(p,color){out.face(p.map(([x,y,z])=>[c*x+s*z,y,c*z-s*x]),color)}
        };
        if(role==='arch'){
          const half=span/2,top=side===2?7.26:6.18;
          B(0,top-.28,0,span+1,.56,1.21,dusk);
          B(0,top+.26,0,span+1.42,.18,1.64,bright);
          for(const sign of pair){
            const a=sign*(half+.34);
            B(a,0,.38,1.09,top,1.68,warm);
            B(a,.43,1.14,.73,top+.3,.53,sun);
            B(a,1.2,1.38,.43,top-1.15,.08,ochre);
            B(a,0,.44,1.48,.76,2.06,dusk);
            B(a,.72,.44,1.51,.16,2.12,bright);
            cone(a,top+.47,.61,.98,.61,.48,metal);
            cone(a,top+.95,.61,.61,0,2.4,sun);
            // A pair of curved gilded blades flanks the long south arch.
            if(side===2)for(let j=0;j<3;j++){
              const x=sign*(half+1.53+j*.94),y=3.61-j*.62;
              const lo=[x,.36,1.37],mid=[x+sign*1.36,y,1.92],tip=[x+sign*1.11,top+.84-j*1.42,1.14];
              Q([lo,mid,tip],ochre);Q([lo,mid,[x+sign*2.04,y,1.29],tip],sun);
              beam(mid,tip,.102,bright)
            }
            const p=[sign*half,top*.49,.64],q=[sign*half*.76,top*.76,.64],r=[0,top,.64];
            Q([p,q,r,[sign*half,top,.64]],glass);
            beam(p,q,.26,sun);beam(q,r,.26,bright)
          }
          disk(0,top+.11,.92,1.24,dusk,12);
          disk(0,top+.11,.94,1.02,sun,12);
          jewel(0,top+.11,1.21,.96);
          return
        }
        B(0,0,0,span+.04,.53,.93,dusk);
        B(0,.51,0,span+.04,.16,1.01,sun);
        if(role==='sill')return;
        B(0,.67,0,span+.04,4.45,.48,warm);
        B(0,4.81,0,span+.07,.32,.97,dusk);
        B(0,5.11,0,span+.11,.22,1.1,sun);
        if(role==='gallery'){
          // Hang the banners only on the far walls. Their pleats, stitched
          // hem and sun pendants face into the room, toward negative local Z.
          B(0,.68,-.25,span,4.11,.087,violet);
          B(0,4.53,-.37,span,.099,.24,ochre);
          B(0,.85,-.36,span,.13,.25,ochre);
          for(const sign of pair){
            const x=sign*span*.454;
            B(x,.65,-.38,.249,4.13,.34,ochre);
            B(x,.74,-.57,.088,3.81,.06,bright);
            for(const y of [.74,1.02,4.16,4.32])B(x,y,-.44,.34,.11,.48,sun);
            beam([x,3.11,-.42],[sign*.49,4.46,-.42],.087,sun);
            beam([x,3.56,-.42],[sign*.79,4.48,-.42],.079,ochre);
            jewel(sign*span*.342,2.6,-.36,.39)
          }
          const d=span*.247;
          B(0,4.28,-.68,d*2+.47,.102,.11,bright);
          for(let i=-3;i<=3;i++){
            const x=i*d/3,z=i%2?-.611:-.714,h=1.03+Math.abs(i)*.158;
            B(x,h,z,d/3+.03,4.22-h,.117,i%2?glass:'#aa1c41');
            B(x,h,z,.219,.091,.17,sun);
            if(!(i%2))B(x,4.19,-.69,.12,.23,.22,ochre)
          }
          for(const s of pair){
            B(s*d,1.49,-.79,.08,2.74,.079,sun);
            beam([s*d,1.65,-.8],[0,1.18,-.8],.064,bright);
            beam([s*d,3.95,-.8],[0,3.75,-.8],.071,bright)
          }
          for(let j=0;j<8;j++){
            const a=tau*j/8,x=Math.sin(a),y=Math.cos(a),r=j%2?.485:.654;
            beam([x*.29,2.712+y*.29,-.827],[x*r,2.712+y*r,-.827],.085,sun)
          }
          disk(0,2.712,-.84,.38,bright);
          disk(0,2.712,-.88,.276,azure);
          disk(0,2.712,-.9,.172,aqua);
          return
        }
        for(const s of pair){
          B(s*span*.46,.66,0,.28,4.19,.91,sun);
          B(s*span*.46,4.53,0,.46,.3,1,bright);
          B(s*span*.32,5.31,0,span*.29,.48,.68,ochre);
          B(s*span*.32,5.77,0,span*.3,.12,.73,sun);
          for(const sign of pair){
            const x=sign*.205*span,z=s*.253;
            B(x,1.22,z,span*.29,2.16,.058,recess);
            B(x,1.44,z*1.14,span*.21,1.89,.051,glass);
            B(x,1.61,z*1.21,.09,1.61,.068,rose);
            Q([[x-.144*span,3.36,z],[x,4.02,z],[x+.144*span,3.36,z]],recess);
            for(const q of pair)beam([x,4.04,z*1.34],[x+.156*q*span,3.35,z*1.34],.104,sun)
          }
          B(0,1.13,s*.33,span*.8,.18,.24,ochre)
        }
        return
      }
      if(role==='bastion'){
        drum(0,0,0,2.11,6.42,metal,10);
        for(const y of [.28,1.02,5.12,5.83])drum(0,y,0,2.37,.21,y===5.12?dusk:sun,10);
        return
      }
      const hall=role==='sanctum',lantern=role==='lantern',small=role==='finial';
      const r=hall?7.06:lantern?4.33:small?1.28:role==='steeple'?2.67:2.29;
      const h=hall?6.3:lantern?4.98:small?2.51:4.02,n=hall?16:lantern?12:8;
      drum(0,0,0,r,h*.16,metal,n);
      cone(0,h*.16,0,r,.86*r,h*.12,sun,n);
      drum(0,h*.27,0,r*.855,h*.63,hall?dusk:ruby,n);
      const bays=ring(0,0,0,.86*r,n);
      for(const [x,,z] of bays){
        const a=[x,.25*h,z],b=[x,.89*h,z];
        beam(a,b,small?.15:.26,sun);
        cone(x,.83*h,z,small?.13:.34,0,h*.38,bright,5);
        if(hall||lantern){
          const u=x*.92+z*.2,v=z*.92-x*.2;
          beam([u,.29*h,v],[u,.75*h,v],.43,recess);
          beam([u*1.02,.33*h,v*1.02],[u*1.02,.73*h,v*1.02],.16,rose)
        }
      }
      drum(0,h*.82,0,r,.09*h,metal,n);
      cone(0,h*.91,0,r,.88*r,.1*h,sun,n);
      if(!hall&&!lantern){
        // Radial gold ribs divide the ruby enamel on the narrow spires.
        const tip=small?2.77:4.93;
        cone(0,h,0,.91*r,.035,tip,ruby,n);
        for(const [x,,z] of bays)beam([1.06*x,h,1.06*z],[0,h+tip,0],.103,sun);
        drum(0,h+tip-.16,0,.23,.27,bright);
        cone(0,h+tip+.08,0,.195,0,.81,sun,6)
      }
      return
    }
    function planter(x,y,z,w = .54,flower = coral) {
      B(x,y,z,w-.06,.19,.28,oak);
      B(x,y+.16,z,w,.085,.34,cedar);
      B(x,y+.245,z,w-.07,.02,.29,bark);
      const n = Math.round(w/.15);
      for (let i = 0; i < n; i++) {
        const a = x+w*((i+.5)/n-.5), b = y+.28+.04*((i*2)%3), d = z+(i%2 ? .045 : -.04);
        B(a,y+.24,d,.155,b-y-.15,.19,i%2 ? '#50933b' : '#81be3a');
        B(a+.013,b+.065,d,.105,.105,.11,i%3 ? flower : pearl);
        if (!(i%2)) B(a-.045,b,d+.1,.09,.075,.08,gold);
      }
    }
    function lantern(x,y,z) {
      B(x,y,z,.21,.075,.21,ink);
      B(x,y+.075,z,.198,.24,.184,'#ffb334');
      B(x,y+.1,z,.138,.17,.193,'#fffac5');
      B(x,y+.31,z,.25,.07,.25,ink);
      cone(x,y+.38,z,.16,.045,.1,iron,4);
    }
    function chimney(x,y,z,h) {
      B(x,y,z,.43,h-.22,.44,'#b75339');
      for (const s of [-1,1]) for (let i=0;i<5;i++) {
        B(x+(i%2 ? .095 : -.095),y+h-.41-.18*i,z+.22*s,.2,.12,.03,i%2 ? '#e38654' : '#934034');
        B(x+.215*s,y+h-.47-.18*i,z+(i%2 ? -.095 : .095),.03,.11,.2,i%2 ? '#974035' : '#dd7449');
      }
      B(x,y+h-.29,z,.5,.1,.51,bark);
      B(x,y+h-.19,z,.6,.17,.59,'#d05c37');
      B(x,y+h-.02,z,.35,.02,.33,ink);
    }
    function porthole(x,y,z,r,side=1) {
      disk(x,y,z,r,bark);
      disk(x,y,z+.018*side,r*.8,honey);
      disk(x,y,z+.035*side,r*.66,'#ffef96');
      B(x,y-.69*r,z+.055*side,.053,1.38*r,.042,oak);
      B(x,y-.028,z+.06*side,1.4*r,.055,.045,oak);
    }

    function cabin() {
      const wall = .91;
      B(0,.01,-.19,3.51,.27,2.32,'#746268');
      B(0,.23,-.19,3.44,.14,2.27,bark);
      B(0,.37,-.19,3.32,1.56,2.2,butter);
      for (const z of [wall,-1.29]) Q([[-1.66,1.93,z],[1.66,1.93,z],[0,3.34,z]],pearl);
      for (const s of [-1,1]) {
        B(1.595*s,.27,wall,.145,1.79,.16,oak);
        B(1.595*s,.27,-1.23,.145,1.79,.16,oak);
        B(1.66*s,1.77,-.19,.16,.24,2.4,bark);
        B(1.66*s,.35,-.19,.1,.14,2.21,cedar);
      }
      B(0,1.9,wall,3.51,.16,.18,oak);
      for (const s of [-1,1]) {
        beam([1.53*s,1.94,wall+.015],[0,3.3,wall+.015],.12,oak);
        B(s*.61,2,wall,.085,.72,.12,cedar);
        B(s*.94,2,wall,.075,.42,.12,cedar);
      }
      B(0,2.03,wall,.105,1.2,.12,oak);
      porthole(0,2.51,wall+.081,.37);
      B(0,2.102,wall+.065,.89,.08,.22,cedar);

      // The garden-facing gable has its own transom and paired bay windows.
      B(0,1.9,-1.298,3.51,.16,.156,oak);
      B(0,.31,-1.31,.124,2.96,.128,oak);
      B(0,.352,-1.311,3.33,.14,.117,cedar);
      porthole(0,2.505,-1.379,.345,-1);
      for (const s of [-1,1]) {
        beam([1.53*s,1.94,-1.306],[0,3.3,-1.306],.12,oak);
        B(s*.65,2,-1.311,.088,.704,.125,cedar);
        const x=s*.78;
        B(x,.757,-1.32,.854,.89,.113,bark);
        B(x,.834,-1.38,.71,.742,.043,'#ffce62');
        B(x,.928,-1.406,.616,.571,.021,'#fff6b0');
        B(x,.803,-1.427,.068,.818,.05,oak);
        B(x,1.205,-1.427,.765,.068,.049,oak);
        B(x,1.646,-1.359,.984,.081,.197,honey);
        for (const dir of [-1,1]) B(x+dir*.516,.785,-1.343,.165,.836,.105,teal);
        planter(x,.564,-1.405,.871,s===1?'#ff738c':'#ff9b40');
      }

      // Sea-green shutters and flower boxes.
      for (const s of [-1,1]) {
        const x = s*1.015;
        B(x,.79,.95,.735,.91,.1,bark);
        B(x,.855,1.009,.62,.78,.07,'#ffcc50');
        B(x,.92,1.046,.52,.55,.028,'#fff7b5');
        B(x,.83,1.067,.061,.82,.06,oak);
        B(x,1.25,1.071,.64,.059,.06,oak);
        for (const dir of [-1,1]) {
          const u = x+dir*.446;
          B(u,.83,.955,.18,.825,.115,teal);
          for (let i=0;i<4;i++) B(u,.907+i*.193,1.021,.175,.052,.04,'#55c4aa');
        }
        B(x,1.695,.978,.816,.081,.18,honey);
        planter(x,.581,1.107,.79,s === 1 ? '#ff6d4c' : '#ff6177');
      }
      for (const side of [-1,1]) for (let i=0;i<2;i++) {
        const z = i*1.04-.716;
        B(1.675*side,.84,z,.088,.87,.733,bark);
        B(1.727*side,.91,z,.045,.735,.603,'#ffda76');
        B(1.753*side,.92,z,.052,.702,.06,oak);
        B(1.754*side,1.255,z,.052,.061,.6,oak);
        B(1.741*side,.81,z,.25,.097,.86,honey);
        for (const s of [-1,1]) B(1.677*side,.86,z+s*.43,.09,.825,.15,teal);
      }
      // Door, tiny transom and awning.
      B(0,.24,.956,.894,1.495,.18,bark);
      for (let n=0;n<5;n++) B((n-2)*.145,.278,1.051,.14,1.334,.066,n%2 ? '#218782' : '#299b90');
      B(0,.385,1.092,.716,.075,.045,'#14626b');
      B(0,.935,1.092,.716,.055,.045,'#14626b');
      porthole(0,1.283,1.104,.234);
      B(.249,.784,1.119,.091,.106,.116,gold);
      B(0,1.724,1.075,1.19,.107,.53,bark);
      for (let i=0;i<7;i++) B((i-3)*.17,1.813,1.104,.163,.081,.59,i%2 ? '#ed5f3d' : '#fc7547');
      B(-.504,1.547,1.146,.062,.183,.41,ink);
      lantern(-.504,1.083,1.322);
      B(0,.03,1.204,2.93,.162,.529,bark);
      for (let i=0;i<12;i++) B((i-5.5)*.249,.189,1.187,.243,.09,.575,i%3 ? honey : '#d99155');
      B(0,0,1.571,1.28,.141,.27,'#b7a18e');
      for (const s of [-1,1]) {
        B(s*1.423,.248,1.354,.126,.413,.125,oak);
        B(s*1.423,.66,1.354,.16,.068,.16,pine);
        B(s*1.103,.474,1.354,.66,.097,.108,cedar);
        B(s*.797,.248,1.354,.109,.375,.115,oak);
      }
      // Two slopes, staggered rows of clay tiles, shadow under the lip of each course.
      for (const s of [-1,1]) {
        const point = (u,z,v=0) => [u*s,3.498-.865*u+v,z];
        const plane = (a,b,z,Z,v,c) => Q([point(a,z,v),point(a,Z,v),point(b,Z,v),point(b,z,v)],c);
        plane(0,1.974,-1.52,1.207,-.116,bark);
        B(s*1.917,1.652,-.156,.124,.163,2.778,bark);
        for (let i=0;i<8;i++) {
          const a = .245*i, b = a+.249, z = -1.531, Z = 1.245;
          for (let j=0;j<9;j++) {
            const t = z+(j-(i%2)*.5)*.347;
            if(t>=Z-.01) break;
            const c = ['#ed5032','#e8492b','#ed5330','#ff6a3d','#e54329','#f7592c','#ef5535'][(i*5+j*3+(s+1)*i+j*i)%7];
            const l = Math.max(z,t), r = Math.min(Z,t+.347);
            Q([point(a,l,.009),point(a,r,.009),point(b,r,.056),point(b,l,.056)],c);
            if ((j*3+i*5)%4 === 1)
              Q([point(b-.092,l,.046),point(b-.092,l+.048,.046),point(b,l+.048,.061),point(b,l,.061)],'#ff8554');
          }
          Q([point(b,z,.056),point(b,Z,.056),point(b,Z,-.025),point(b,z,-.025)],i===7 ? '#9b3230' : '#c13b27');
        }
        beam([0,3.434,1.209],[s*1.96,1.744,1.209],.186,bark);
        beam([0,3.422,1.304],[s*1.96,1.729,1.304],.091,pine);
        beam([0,3.174,1.069],[s*1.56,1.847,1.069],.075,cedar);
        beam([0,3.434,-1.483],[s*1.96,1.744,-1.483],.162,bark);
        beam([0,3.422,-1.562],[s*1.96,1.729,-1.562],.079,pine);
      }
      for (let i=0;i<8;i++) B(0,3.436,-1.386+i*.358,.241,.163,.353,i%3 ? '#fc6d3a' : '#ff8b4c');
      chimney(-.85,2.426,-.86,1.414);
      pennant(0,3.579,1.238,.59,.72,teal);
    }

    function cabinDesk(z){
      // Built-in writing desk against the back wall. A rolled chart,
      // two ledgers and a lit reading lamp identify the management point.
      for(const s of [-1,1]){
        B(s*.68,.03,z,.26,.72,.67,bark);
        B(s*.68,.14,z,.29,.08,.71,cedar);
        B(s*.38,.48,z,.7,.23,.72,oak);
        B(s*.38,.51,z+.37,.63,.17,.055,cedar);
        B(s*.38,.565,z+.414,.15,.062,.05,gold);
      }
      B(0,.71,z,1.8,.09,.9,bark);
      B(0,.8,z,1.8,.075,.9,honey);
      B(0,.875,z,.88,.018,.67,pearl);
      B(0,.893,z,.72,.012,.55,'#349ebd');
      B(-.06,.905,z+.04,.37,.018,.24,'#a5d574');
      B(.06,.905,z-.09,.21,.018,.18,butter);
      B(.09,.923,z-.04,.095,.038,.095,coral);
      for(const s of [-1,1])B(s*.427,.893,z,.074,.067,.72,butter);
      for(let i=0;i<2;i++){
        const x=.66-.044*i,y=.875+i*.12;
        B(x,y,z-.12,.33,.12,.43,i?teal:cherry);
        B(x,y+.03,z-.11,.335,.06,.39,pearl)
      }
      lantern(-.65,.875,z-.17);
    }

    function largeCabin() {
      const pair=[-1,1],{w,d,wall,post,door:gap}=World.cabinRoom;
      const span=w+.39,eave=d+.4,ridge=4.56,windowX=(w+gap)/2+.11;
      B(0,0,0,2*w,.012,2*d,'#392733');
      for(let i=0;i<5;i++)
        B(0,.012,d-.61-i*.32,1.51+i*.28,.013,.307,['#bc7444','#945336','#794339','#633738','#4c3034'][i]);
      B(0,0,d,1.48,.034,.99,cedar);
      B(0,.034,d,1.23,.018,.76,teal);
      for(const s of pair)B(0,.052,d+s*.265,1.23,.013,.055,butter);
      for(let side=0;side<4;side++){
        const end=side%2,front=side===2,r=end?w:d;
        const p=wallPlane(side,r),sash=wallPlane(side,r-.3);
        const spans=front?pair.map(s=>[s*(w+gap)/2,w-gap]):[[0,2*(end?d:w)]];
        for(const [u,width] of spans){
          p(u,0,0,width,.21,wall,'#70606a');
          p(u,.21,0,width,.105,cabinBeam,bark);
          p(u,.315,0,width,1.99,wall,butter);
          p(u,.32,.18,width,.14,.11,oak);
          p(u,2.08,0,width,.19,cabinBeam,bark);
          p(u,2.26,0,width,.09,cabinBeam,honey)
        }
        if(end){
          Q([p.point(-d-.2,2.25,.19),p.point(d+.2,2.25,.19),p.point(0,ridge-.07,.19)],pearl);
          for(const s of pair){
            beam(p.point((d-.08)*s,.42,.2),p.point((d-.43)*s,1.98,.2),.14,oak);
            beam(p.point((d-.55)*s,2.29,.21),p.point(.11*s,ridge-.65,.21),.11,cedar);
            casement(sash,s*1.39,.55,1.04,bark,false,teal)
          }
          p(0,2.29,.2,.14,ridge-2.53,.14,oak);
          p(0,.34,.18,.18,1.79,.14,oak)
        }else{
          for(const s of pair){
            casement(sash,windowX*s,.55,1.04,bark,false,teal);
            p(s*1.26,.34,.17,.14,1.79,.13,oak)
          }
          if(!front){
            p(0,.34,.18,.19,1.79,.14,oak);
            for(const s of pair)beam(p.point(0,1.05,.2),p.point(s*1.26,2.11,.2),.13,oak)
          }
        }
      }
      for(const s of pair){
        for(const t of pair){
          B(w*s,0,d*t,post,.31,post,bark);
          B(w*s,.31,d*t,post,2.03,post,oak);
          B(w*s,.41,d*t,post,.072,post,honey)
        }
        B((gap+.12)*s,0,d,.24,2.19,cabinBeam,bark);
        B((gap+.12)*s,.34,d,.24,.095,.48,honey);
        B(.82*s,.44,d+.19,.15,1.69,.16,oak);
        beam([s*.78,1.72,d+.17],[s*.39,2.12,d+.17],.135,oak);
        lantern(.82*s,1.26,d+.365);
        planter(windowX*s,.33,d+.295,1.25,s>0?'#ff6177':coral)
      }
      // Stagger the courses on the long roof. The entrance gable meets
      // both slopes of the roof above a deep, permanently open doorway.
      const clay=['#ff7146','#e95134','#ee5535','#ff6238','#ed5030','#f85d39'];
      for(const s of pair){
        const at=(x,v,h=0)=>[x,ridge-(ridge-2.21)*v/eave+h,s*v];
        B(0,2.09,(eave-.07)*s,2*span-.04,.15,.17,bark);
        const rows=Math.round(eave/.3);
        for(let i=0;i<rows;i++){
          const a=i*eave/rows,b=(i+1)*eave/rows;
          for(let x=-span-(i%2)*.245,j=0;x<span;x+=.49,j++){
            const u=Math.max(x,-span),v=Math.min(x+.49,span);
            Q([at(u,a),at(v,a),at(v,b,.058),at(u,b,.058)],clay[(i*5+j*7+i*j)%clay.length])
          }
          Q([at(-span,b,.058),at(span,b,.058),at(span,b,-.035),at(-span,b,-.035)],cherry)
        }
        for(const t of pair){
          beam(at(t*(span-.06),0,-.08),at(t*(span-.06),eave,-.08),.18,bark);
          beam(at(t*span,0),at(t*span,eave),.092,pine)
        }
        const dormer=(u,z,h=0)=>[s*1.32*u,3.77-1.53*u+h,z];
        for(let i=0;i<5;i++){
          const a=i/5,b=(i+1)/5;
          Q([dormer(a,.12),dormer(a,eave),dormer(b,eave,.05),dormer(b,.12,.05)],clay[i]);
          Q([dormer(b,.12,.05),dormer(b,eave,.05),dormer(b,eave),dormer(b,.12)],cherry)
        }
        beam([0,3.73,d+.37],[1.34*s,2.19,d+.37],.176,bark);
        beam([0,3.77,d+.45],[1.34*s,2.23,d+.45],.084,pine)
      }
      const count=Math.round(2*span/.4),step=2*span/count;
      for(let i=0;i<count;i++)B((i+.5)*step-span,ridge-.045,0,step-.007,.162,.287,i%3?coral:'#ff8544');
      B(0,2.03,d,2.6,.23,cabinBeam,bark);
      B(0,2.22,d+.26,2.62,.083,.16,honey);
      Q([[-1.3,2.24,d+.22],[0,3.75,d+.22],[1.3,2.24,d+.22]],pearl);
      B(0,2.28,d+.24,.135,1.25,.096,oak);
      porthole(0,2.79,d+.32,.427);
      chimney(-.7*w,3.37,-.4*d,1.58);
      pennant(0,3.73,d+.22,.88,.92,teal)
    }

    function workshop() {
      B(0,.012,0,2.55,.12,1.921,oak);
      for (let i=0;i<7;i++) B(0,.13,(i-3)*.27,2.54,.068,.264,i%3 ? honey : cedar);
      B(0,.188,-.796,2.359,1.762,.118,'#834b36');
      for(let i=0;i<7;i++) {
        B(0,.24+i*.24,-.731,2.255,.215,.055,i%2 ? cedar : '#b5693b');
        B(0,.24+i*.24,-.864,2.255,.215,.055,i%2 ? cedar : '#b5693b');
      }
      B(0,.215,-.908,2.39,.123,.085,bark);
      B(0,1.798,-.908,2.39,.123,.085,bark);
      B(0,.295,-.911,.117,1.545,.081,oak);
      for (const s of [-1,1]) {
        beam([1.066*s,1.79,-.913],[.034*s,.343,-.913],.101,honey);
        B(s*1.135,.189,-.901,.131,1.695,.095,oak);
        for (const z of [-.775,.622]) {
          B(s*1.135,.177,z,.138,z<0 ? 2.125 : 1.714,.157,oak);
          B(s*1.135,.19,z,.193,.177,.192,bark);
        }
        B(s*1.132,.223,-.17,.12,.626,1.387,teal);
        beam([s*1.128,2.259,-.952],[s*1.128,1.814,.726],.131,bark);
      }
      // Backboard tools, forged axe and wood saw.
      B(0,1.415,-.68,2.109,.092,.121,bark);
      for (let i=0;i<4;i++) {
        const x = i*.439-.68;
        B(x,1.05,-.591,.064,.536,.103,pine);
        B(x-.015,1.481,-.588,i%2 ? .31 : .235,i%2 ? .125 : .191,.154,iron);
        if (!(i%2)) B(x+.09,1.465,-.58,.085,.212,.17,pearl);
      }
      for (const x of [-.887,.887]) B(x,.18,.137,.227,.57,.656,bark);
      B(0,.45,.123,1.7,.138,.454,cedar);
      B(0,.72,.147,2.2,.112,.95,oak);
      B(0,.829,.154,2.237,.088,1.014,pine);
      // Steel anvil.
      B(-.491,.915,.282,.578,.072,.399,iron);
      B(-.499,.986,.287,.287,.167,.244,ink);
      B(-.486,1.135,.28,.627,.131,.344,iron);
      B(-.486,1.259,.28,.655,.051,.353,slate);
      Q([[-.152,1.178,.436],[.061,1.287,.436],[-.152,1.287,.436]],iron);
      for(let i=0;i<3;i++) B(.505,.92+.076*i,.047,.599,.076,.27,i%2 ? slate : iron);
      beam([.149,.963,.619],[.771,.963,.49],.084,'#c25630');
      B(.771,.916,.483,.17,.15,.318,ink);
      B(.771,.915,.626,.174,.158,.104,slate);
      // Canvas awning with folded scallops.
      for(let i=0;i<9;i++) {
        const x = (i-4)*.29, c = i%2 ? pearl : '#f5a020';
        Q([[x-.145,2.39,-1],[x-.145,2.279,-.258],[x+.145,2.279,-.258],[x+.145,2.39,-1]],c);
        Q([[x-.145,2.279,-.258],[x-.145,2.039,.365],[x+.145,2.039,.365],[x+.145,2.279,-.258]],c);
        B(x,1.925,.365,.29,.116,.066,c);
        B(x,1.84,.366,.196,.09,.064,c);
      }
      B(0,2.337,-.983,2.687,.115,.116,oak);
      B(1.13,1.698,.734,.053,.171,.315,ink);
      lantern(1.13,1.227,.868);
      B(-.829,.227,.636,.502,.437,.223,teal);
      B(-.829,.385,.75,.19,.093,.052,gold);
      // A hammer hangs over the front edge of the workbench.
      B(-.231,.263,.718,.088,.535,.103,cedar);
      B(-.231,.653,.735,.371,.134,.156,iron);
      B(-.076,.63,.735,.095,.198,.174,slate);
      // Firewood at the foot of the bench.
      for (let i=0;i<5;i++) B(.599,.193+i*.057,.738,.84-i*.04,.055,.302,i%2 ? cedar : sand);
    }

    function platform(w,d) {
      B(0,.01,0,w,.13,d,bark);
      for(let i=0;i<6;i++)B(0,.14,d*(i-2.5)/6,w,.07,d/6-.008,i%2?cedar:honey);
    }
    function accessoryBench(){
      // Walnut drawers, brass corners and a recessed turquoise cutting mat.
      platform(2,1.2);
      for(const side of [-1,1]){
        const x=side*.69;
        B(x,.21,0,.49,.62,.85,bark);
        for(let i=0;i<3;i++){
          const y=.24+i*.192;
          B(x,y,0,.44,.17,.91,i===1?oak:cedar);
          B(x,y+.07,.48,.13,.055,.05,gold)
        }
        B(side*.9,.21,-.38,.08,1.24,.1,oak);
        B(side*.9,1.43,-.38,.1,.1,.12,gold)
      }
      B(0,.38,-.29,1.6,.1,.15,oak);
      B(0,.81,0,1.98,.13,1.08,oak);
      B(0,.94,0,2,.07,1.12,honey);
      B(0,1.01,.17,1,.02,.64,'#14535b');
      B(0,1.03,.17,.94,.02,.58,teal);
      // Precision pliers, loose stones, and two rows of parts bins.
      for(const s of [-1,1]){
        beam([.31+s*.066,1.08,.4],[.31-s*.043,1.08,.08],.04,s>0?iron:pearl);
        B(.66,1.01,.18+s*.14,.31,.1,.26,bark);
        B(.66,1.11,.18+s*.14,.29,.02,.23,cedar);
        for(let j=0;j<2;j++)B(.58+.15*j,1.13,.18+s*.14,.1,.07,.13,s<0?mint:j?gold:coral)
      }
      drum(-.06,1.05,.23,.15,.055,gold);
      cone(-.06,1.105,.23,.13,.08,.115,'#52d5ea',6);
      B(0,1.1,-.41,1.81,.37,.1,bark);
      B(0,1.46,-.41,1.97,.07,.21,cedar);
      for(let j=0;j<5;j++){
        const x=j*.24-.36;
        B(x,1.15,-.345,.21,.24,.08,j%2?teal:oak);
        B(x,1.24,-.29,.11,.055,.04,butter)
      }
      // The open brass lens frame catches the light above the left drawer.
      drum(-.71,1.01,.23,.15,.07,iron);
      beam([-.71,1.08,.23],[-.49,1.36,.19],.068,gold);
      const rim=ring(0,0,0,.248,12).map(([x,,z])=>[x-.37,1.56+z,.19]);
      rim.forEach((a,i)=>beam(a,rim[(i+1)%rim.length],.061,i<6?gold:pine));
      beam([-.54,1.58,.19],[-.44,1.72,.19],.047,pearl);
      // Articulated enamel lamp with a warm diffuser.
      drum(.77,1.01,-.21,.145,.1,iron);
      beam([.77,1.1,-.21],[.85,1.79,-.17],.075,iron);
      beam([.85,1.79,-.17],[.39,2,.04],.068,gold);
      B(.85,1.72,-.17,.14,.14,.14,gold);
      cone(.39,1.72,.04,.269,.108,.25,teal);
      drum(.39,1.97,.04,.085,.086,iron);
      drum(.39,1.674,.04,.272,.049,gold);
      cone(.39,1.6,.04,.091,.207,.075,'#fff3aa');
    }
    function gym() {
      platform(2.4,1.6);
      for(const x of [-1.04,1.04]){
        B(x,.21,-.48,.15,1.95,.16,oak);
        B(x,.21,-.48,.24,.25,.26,iron);
        beam([x,.3,.34],[x,1.12,-.48],.12,cedar);
        beam([x,1.6,-.48],[x*.56,2.11,-.48],.1,cedar)
      }
      B(0,2.06,-.48,2.36,.15,.19,bark);
      B(-.46,2.06,-.48,.82,.16,.2,slate);
      // Heavy bag suspended by a pair of straps.
      for(const i of [-1,1])beam([.58,2.1,-.48],[.58+i*.18,1.73,-.35],.05,ink);
      drum(.58,.52,-.35,.31,1.23,cherry);
      for(const h of [.56,1.57])drum(.58,h,-.35,.322,.11,ink);
      drum(.58,1.28,-.35,.32,.14,pearl);
      B(-.38,.21,.28,.29,.31,.89,iron);
      B(-.38,.52,.28,.48,.14,.96,teal);
      B(-.38,1.01,.16,1.56,.095,.09,pearl);
      for(const i of [-1,1]){
        const x=-.38+i*.49;
        B(x,.21,.16,.08,.82,.1,iron);
        B(x+i*.1,.78,.16,.16,.54,.49,ink);
        B(x+i*.22,.86,.16,.1,.38,.36,slate);
      }
    }
    function alchemy() {
      for(const x of [-.74,.74])for(const z of [-.32,.32])B(x,0,z,.18,.79,.16,oak);
      B(0,.13,0,1.62,.09,.75,cedar);
      B(0,.68,0,1.78,.14,.9,bark);
      B(0,.82,0,1.84,.075,.96,pine);
      B(0,.38,.04,.69,.52,.93,teal);
      B(0,.45,.51,.48,.05,.03,gold);
      B(0,.65,.52,.28,.08,.03,pearl);B(0,.55,.52,.085,.28,.03,pearl);
      for(const x of [-.78,.78])B(x,.88,-.37,.08,.74,.1,oak);
      B(0,1.52,-.34,1.75,.085,.32,cedar);
      function bottle(x,y,z,r,c){
        cone(x,y,z,r*.72,r,r*.9,c);cone(x,y+r*.9,z,r,r*.45,r*.65,c);
        drum(x,y+r*1.55,z,r*.42,r*.64,pearl);drum(x,y+r*2.19,z,r*.48,r*.28,oak)
      }
      [coral,teal,gold,'#9974ef',mint].forEach((c,i)=>bottle((i-2)*.29,1.61,-.34,.11+.025*(i%2),c));
      bottle(-.54,.9,.12,.21,teal);bottle(-.15,.9,.17,.14,coral);
      cone(.45,.9,.04,.2,.36,.35,iron);drum(.45,1.24,.04,.38,.08,slate);
      drum(.45,1.32,.04,.31,.02,'#8aec65');beam([.48,1.24,.04],[.76,1.8,.08],.09,pine)
    }
    function blastFurnace(){
      B(0,0,0,1.94,.19,1.94,ink);
      B(0,.19,0,1.82,.18,1.82,slate);
      drum(0,.37,0,.89,1.15,oak,12);
      cone(0,1.52,0,.88,.47,1.07,cedar,12);
      for(const [y,r] of [[.37,.94],[1.25,.95],[1.53,.91],[2.02,.73],[2.52,.54]]){
        drum(0,y,0,r,.14,iron,12);drum(0,y+.12,0,r+.01,.045,slate,12)
      }
      drum(0,2.68,0,.46,.62,iron,12);drum(0,3.24,0,.55,.18,ink,12);
      drum(0,3.42,0,.39,.02,coral,12);
      for(const side of [-1,1]){
        B(side*.76,.59,0,.26,1.56,.32,ink);
        B(side*.68,2.1,0,.42,.22,.32,honey);
        for(const y of [.73,1.86])B(side*.76,y,0,.34,.13,.4,gold);
        B(0,.5,side*.84,1,.72,.18,ink);
        B(0,.56,side*.94,.75,.49,.04,coral);
        B(0,.56,side*.97,.64,.29,.03,gold);
        for(const x of [-.26,0,.26])B(x,.53,side*.99,.06,.6,.05,iron)
      }
    }
    function metallurgy(){
      // Two casting mouths share the blast furnace's height and light anchors.
      const enamel='#225764',brass='#ce8332',molten='#ffef88';
      B(0,0,0,1.98,.18,1.98,ink);
      B(0,.18,0,1.9,.13,1.9,slate);
      drum(0,.31,0,.84,1.12,enamel,12);
      cone(0,1.43,0,.84,.63,.66,teal,12);
      cone(0,2.09,0,.63,.35,.32,enamel,12);
      drum(0,2.41,0,.34,.96,ink,10);
      for(const [y,r] of [[.31,.88],[1.3,.91],[1.94,.73],[2.32,.48],[2.69,.38],[3.24,.44]]){
        drum(0,y,0,r,.14,brass,12);
        drum(0,y+.11,0,r+.015,.05,gold,12)
      }
      drum(0,3.4,0,.34,.03,ink,12);
      drum(0,3.43,0,.25,.01,coral,12);
      for(const side of [-1,1]){
        const x=.83*side,z=.86*side;
        // Copper ducts bend back into the chimney above the reservoir.
        drum(x,.34,0,.14,1.83,brass);
        for(const y of [.44,1.22,2.04])drum(x,y,0,.17,.12,ink);
        beam([x,2.17,0],[.46*side,2.54,0],.2,honey);
        B(.4*side,2.44,0,.26,.2,.22,brass);
        B(0,.38,z,1.12,.84,.2,ink);
        B(0,.59,.97*side,.74,.46,.045,coral);
        B(0,.6,.996*side,.55,.27,.025,molten);
        for(const edge of [-1,1])B(edge*.45,.44,.97*side,.11,.7,.06,brass);
        B(0,1.1,.93*side,1.09,.1,.12,gold);
        B(0,.43,.96*side,.92,.11,.11,slate);
        B(0,.54,.96*side,.65,.04,.12,gold);
        for(const j of [-1,1])beam([0,1.87,.71*side],[.23*j,1.66,.79*side],.075,gold);
        for(const j of [-1,1])beam([0,1.46,.86*side],[.23*j,1.66,.79*side],.075,gold)
      }
    }
    function smithy() {
      B(0,.01,0,2.4,.2,1.8,iron);
      B(.42,.21,-.27,1.29,1.43,1.07,'#944338');
      chimney(.5,1.68,-.38,1.11);
      for(const y of [.32,1.49])B(.42,y,-.23,1.44,.16,1.2,ink);
      B(.42,1.65,-.23,1.27,.14,1.04,slate);
      B(.42,.49,.29,.94,.85,.12,ink);
      B(.42,.48,.45,1.17,.13,.65,iron);
      if(role==='lit'){
        const phase=kit*tau/8;
        B(.42,.61,.37,.76,.45,.12,kit%3?coral:'#e93820');
        B(.42,.61,.53,.87,.07,.37,'#ff841d');
        B(.5,2.79,-.38,.28,.012,.26,kit%4?coral:gold);
        for(let i=0;i<5;i++){
          const x=.10+i*.16,offset=i*2.3;
          const height=.72-.17*Math.abs(i-2)+.12*Math.sin(phase+offset)+.05*Math.sin(2*phase-offset);
          const lean=.085*Math.sin(phase*2+offset);
          shell(ring(x,.64,.5,.14,5),ring(x+lean,.64+height,.48,.012,5),i%2?'#ff9523':'#ffbe2e');
          cone(x,.65,.62,.1,.011,height*.62,i%2?'#ffec74':'#fff6b9',5)
        }
      }else{
        B(.42,.61,.38,.76,.52,.08,'#151c28');
        for(let i=0;i<5;i++)B(.1+i*.16,.61,.51,.15,i%2?.09:.06,.22,i%2?'#404854':ink)
      }
      for(const i of [-1,1])for(let j=0;j<4;j++)B(.42+i*.56,.56+j*.23,.32,.21,.2,.23,j%2?oak:cedar);
      drum(-.64,.21,.25,.41,.48,oak);drum(-.64,.61,.25,.43,.08,bark);
      B(-.64,.69,.25,.74,.1,.52,ink);B(-.64,.79,.25,.38,.25,.34,iron);
      B(-.64,1.04,.25,.94,.21,.42,ink);B(-.64,1.25,.25,.96,.055,.43,slate);
      for(let i=0;i<4;i++)B(-.71,.21+.1*i,-.55,.79-i*.08,.095,.36,i%2?slate:iron)
    }
    function enchant() {
      const purple='#7344ac',glow='#7efff7';
      drum(0,.01,0,.77,.2,ink);drum(0,.21,0,.65,.08,gold);
      cone(0,.29,0,.54,.39,.54,purple);drum(0,.83,0,.62,.17,ink);
      drum(0,1,0,.59,.055,gold);drum(0,1.055,0,.49,.04,'#47266f');
      for(const x of [-.56,.56])for(const z of [-.56,.56]){
        drum(x,0,z,.14,.81,iron,5);drum(x,.81,z,.15,.09,gold,5);
        cone(x,.9,z,.12,.01,.28,glow,5)
      }
      cone(0,1.26,0,.01,.36,.39,['#6745ba','#9b79ff'],6);
      cone(0,1.65,0,.36,.01,.66,['#9e8aff','#ddbcff',glow],6);
      for(const i of [-1,1]){
        B(.21*i,1.09,.33,.43,.07,.41,cherry);
        beam([0,1.17,.33],[.37*i,1.25,.33],.1,butter);
        B(.21*i,1.16,.33,.35,.07,.36,pearl)
      }
    }
    function market() {
      const arms=kind==='armsMarket',field=kind==='supplyMarket',food=kind==='foodMarket';
      const cloth=food?'#559837':field?'#394568':arms?'#aa3741':teal,trim=food?butter:field?'#f8aa45':arms?'#ffd786':pearl;
      platform(2.2,1.4);
      for(const x of [-.96,.96]){
        B(x,.2,-.55,.14,2.58,.15,oak);
        B(x,.26,-.55,.18,.18,.18,bark);
        beam([x,2.15,-.58],[x,2.54,.23],.09,honey);
        B(x,2.48,-.1,.13,.13,.91,cedar);
        for(const y of [.52,2.02,2.19])B(x,y,-.55,.16,.065,.17,gold)
      }
      B(0,2.42,-.56,2.2,.27,.14,bark);
      B(0,.24,-.62,2.02,.57,.1,oak);
      for(const x of [-.93,.93]){
        B(x,2.01,.05,.035,.5,.035,ink);
        lantern(x,1.66,.05)
      }
      for(let i=0;i<11;i++){
        const x=(i-5)*.214,c=i%2?trim:cloth;
        Q([[x-.107,2.88,-.73],[x-.107,2.56,.29],[x+.107,2.56,.29],[x+.107,2.88,-.73]],c);
        B(x,2.43,.29,.214,.14,.056,c);
        B(x,2.38,.29,.164,.06,.056,c);
        B(x,2.37,.30,.16,.026,.06,gold)
      }
      // The fold-up felt display keeps merchandise readable against the shoreline.
      if(role==='display'){
        B(.52,.92,.32,.76,.88,.06,bark);
        B(.52,.93,.36,.72,.85,.04,honey);
        B(.52,.94,.39,.69,.81,.03,arms?'#283956':'#225758');
        for(const x of [.22,.82])for(const y of [.98,1.71])disk(x,y,.412,.023,gold,6)
      }
      // Open service bay between the rear screen and the front counter.
      B(0,.21,.45,2.04,.62,.38,bark);
      for(let i=-5;i<=5;i++)B(i*.18,.25,.65,.17,.56,.04,i%2?oak:'#ab633e');
      for(const y of [.23,.74])B(0,y,.68,2.11,.08,.06,bark);
      B(0,.82,.43,2.19,.11,.55,honey);
      B(0,.85,.715,2.18,.038,.034,butter);
      B(0,.3,.71,.78,.45,.05,cloth);
      B(0,.29,.74,.8,.033,.035,gold);
      if(food){
        // Tomato medallion and a matching sign high on the striped awning.
        for(const [y,z,r] of [[.51,.76,.18],[2.61,.34,.24]]){
          disk(0,y,z,r,pearl);disk(0,y,z+.02,r*.78,cherry);
          disk(-r*.07,y+r*.08,z+.04,r*.69,coral);
          for(const d of [-1,1])beam([0,y+r*.56,z+.06],[d*r*.6,y+r*.88,z+.06],r*.25,'#326236');
          disk(-r*.29,y+r*.23,z+.06,r*.16,butter,6)
        }
        B(-.77,.93,.43,.46,.14,.38,cedar);
        B(-.77,1.03,.43,.5,.055,.41,pine);
        for(let i=0;i<5;i++){
          const x=-.77+((i%2)-.5)*.21*(i===4?0:1),z=i===4?.43:.35+.16*(i>>1),y=i===4?1.19:1.07;
          drum(x,y,z,.105,.14,i%3?coral:gold,7);
          drum(x,y+.14,z,.045,.04,'#528535',5)
        }
        if(role!=='display'){
          for(const [x,z] of [[.86,.28],[.69,.42]]){
            drum(x,.93,z,.108,.27,pearl);
            drum(x,1.19,z,.065,.091,pearl);
            drum(x,1.28,z,.08,.046,teal)
          }
          B(.9,.93,.54,.23,.14,.19,gold);
          B(.9,1.07,.54,.23,.015,.19,butter)
        }
      }else if(field){
        B(0,.37,.77,.10,.32,.04,pearl);B(0,.48,.77,.32,.10,.04,pearl);
        for(const d of [-1,1]){
          if(role==='display'&&d>0)continue;
          B(.8*d,.93,.33,.34,.25,.3,'#58634a');
          B(.8*d,1.16,.33,.38,.05,.32,'#e49232');
          B(.8*d,.97,.49,.05,.15,.02,pearl);
          B(.8*d,1.02,.49,.16,.05,.02,pearl)
        }
      }else if(arms){
        for(const d of [-1,1]){
          beam([-.16*d,.36,.76],[.18*d,.70,.76],.053,pearl);
          beam([-.04*d,.36,.78],[-.16*d,.48,.78],.036,gold);
          if(role==='display'&&d>0)continue;
          B(d*.83,.93,.38,.31,.15,.29,iron);
          B(d*.83,1.05,.39,.24,.07,.24,slate);
          B(d*.83,.985,.54,.24,.045,.025,ink);
          B(d*.83,.94,.57,.04,.13,.03,gold)
        }
      }else{
        disk(0,.54,.76,.175,gold);disk(0,.54,.78,.084,oak,4);
        for(const d of [-1,1]){
          if(role==='display'&&d>0)continue;
          B(d*.82,.93,.36,.39,.12,.38,oak);
          for(let j=0;j<4;j++)drum(d*.82+(j%2-.5)*.16,1.04,.29+(j>>1)*.15,.094,j===1?.21:.15,d<0?coral:'#a6d74b',6)
        }
      }
      for(const x of [-.94,.94])for(const y of [.27,.78])disk(x,y,.725,.035,gold,6)
    }

    function factory() {
      B(0,0,0,3.29,.231,2.428,iron);
      B(0,.22,-.076,3.147,1.73,2.138,'#ba6748');
      for (const x of [-1.51,1.51]) for (const z of [-1.039,.957]) {
        B(x,.21,z,.197,1.82,.194,iron);
        B(x,.21,z,.244,.247,.241,ink);
      }
      for (const x of [-1.03,.99]) {
        B(x,.709,1.053,.69,.906,.166,ink);
        B(x,.775,1.137,.571,.779,.051,'#ff762a');
        for (let i=0;i<3;i++) B(x,.93+i*.231,1.164,.609,.059,.074,bark);
        B(x,.74,1.17,.059,.838,.062,iron);
        B(x,.604,1.078,.844,.12,.279,slate);
      }
      B(0,.21,1.059,1.152,1.463,.197,ink);
      for (let i=0;i<9;i++) B(0,.231+i*.146,1.167,.962,.133,.103,i%2 ? iron : '#48546a');
      B(0,.215,1.208,.96,.094,.08,gold);
      B(0,.019,1.169,1.31,.135,.407,slate);
      for(const side of [-1,1]) for(const z of [-.71,-.22,.27,.76]) {
        B(1.573*side,.719,z,.08,.97,.399,ink);
        B(1.622*side,.79,z,.049,.844,.298,'#ffc241');
        B(1.664*side,1.277,z,.043,.063,.32,iron);
      }
      // Service side with a louvred furnace vent and a return pipe.
      B(0,.256,-1.155,2.935,.096,.122,ink);
      B(-.585,.652,-1.161,1.109,.956,.118,ink);
      B(-.585,.751,-1.226,.932,.756,.056,'#ff9737');
      for(let i=0;i<4;i++) B(-.585,.839+i*.187,-1.269,1.055,.094,.084,iron);
      B(.736,.354,-1.185,.936,.936,.16,slate);
      B(.736,.414,-1.269,.811,.788,.046,iron);
      B(.736,1.301,-1.199,1.048,.088,.255,ink);
      B(.736,.818,-1.3,.389,.139,.052,gold);
      B(0,1.596,-1.223,2.874,.127,.133,iron);
      for(const x of [-1.285,.139,1.285]) B(x,1.56,-1.223,.104,.203,.18,honey);
      // Corrugated iron roof with a raised spine.
      B(0,1.877,-.026,3.425,.154,2.455,ink);
      for (const s of [-1,1]) {
        const z = s*1.239-.026;
        Q([[-1.696,2,z],[1.696,2,z],[1.696,2.4,-.026],[-1.696,2.4,-.026]],'#497587');
        Q([[s*1.696,2,-1.265],[s*1.696,2,1.213],[s*1.696,2.4,-.026]],iron);
        for (let i=-4;i<5;i++) beam([i*.401,2.425,-.026],[i*.401,2.014,z],.064,'#6d919b');
      }
      B(0,2.355,-.026,3.469,.13,.161,iron);
      B(.57,2.01,.624,1.138,.286,.484,ink);
      B(.57,2.286,.624,1.196,.097,.54,slate);
      for(let i=0;i<5;i++) B(.147+.214*i,2.127,.871,.137,.122,.033,gold);
      for (const [x,z,h] of [[-1.05,-.62,3.45],[-.528,-.62,2.973]]) {
        drum(x,2.086,z,.254,.311,ink);
        drum(x,2.345,z,.167,h-2.403,iron);
        drum(x,h-.422,z,.181,.153,'#f6aa36');
        drum(x,h-.149,z,.225,.149,slate);
        drum(x,h,z,.143,.014,ink);
      }
      // Brass gunsmith sign.
      B(0,1.492,1.262,1.432,.697,.145,oak);
      B(0,1.547,1.343,1.334,.609,.061,ink);
      B(-.092,1.834,1.396,.719,.119,.071,gold);
      B(.345,1.901,1.396,.466,.065,.065,pearl);
      B(-.462,1.752,1.396,.198,.155,.073,honey);
      beam([-.117,1.871,1.396],[.082,1.647,1.396],.092,gold);
      B(-.031,1.952,1.396,.211,.065,.067,sand);
    }

    function greenhouse() {
      B(0,.012,0,3.174,.247,2.448,'#bc6642');
      B(0,.239,0,3.223,.134,2.469,honey);
      B(0,.361,0,3.094,1.277,2.273,'#5cc2b1');
      for (const s of [-1,1]) {
        Q([[-1.547,1.63,1.137*s],[1.547,1.63,1.137*s],[0,2.57,1.137*s]],'#85e0cc');
        B(1.55*s,.344,0,.095,1.326,2.366,'#77d4b4');
        B(1.55*s,1.57,0,.16,.109,2.451,butter);
      }
      for (const side of [-1,1]) {
        B(0,1.57,1.15*side,3.162,.093,.121,butter);
        for (let i=-3;i<4;i++) {
          const x = i*.516;
          B(x,.362,1.161*side,.068,2.188-Math.abs(x)*.607,.081,pearl);
          if (i===3) break;
          const a = x+.258;
          B(a,.4,1.143*side,.453,.626,.03,'#35756e');
          for (let j=0;j<3;j++) B(a+(j-1)*.141,.405,1.163*side,.133,.221+((i+j+4)%3)*.12,.028,
            ['#5f9c42','#8bc94d','#b8d759'][(i+j+5)%3]);
          B(a,.978,1.164*side,.516,.06,.068,butter);
          beam([a-.2,1.201,1.147*side],[a+.042,1.515,1.147*side],.062,'#c1faea');
        }
      }
      for(const side of [-1,1]) for(let i=0;i<5;i++) {
        const z = -1.128+i*.564;
        B(1.619*side,.356,z,.087,1.284,.083,pearl);
        if (i===4) break;
        B(1.602*side,.371,z+.282,.034,.563,.511,'#458e74');
        for(let j=0;j<3;j++) B(1.62*side,.372,z+.124+j*.157,.044,.236+((i+j)%3)*.131,.146,
          j%2 ? '#bdda50' : '#7ec345');
        B(1.618*side,.953,z+.282,.068,.081,.563,pearl);
      }
      // Glazed sloping roof. Reflections run across the panes behind the muntins.
      const point = (s,u,z,k=0) => [s*u,2.596-u*.611+k,z];
      for (const s of [-1,1]) {
        for(let i=0;i<4;i++) {
          const z = -1.229+i*.6145;
          for(let j=0;j<3;j++) {
            const u = j*.552;
            Q([point(s,u,z),point(s,u,z+.616),point(s,u+.553,z+.616),point(s,u+.553,z)],
              ['#7fdaca','#6dcdc1','#84e5dc','#9be8cf'][(i+j*3)%4]);
            if ((i+j*2)%4===1) Q([point(s,u,z+.353,.01),point(s,u,z+.545,.01),
              point(s,u+.552,z+.236,.01),point(s,u+.552,z+.044,.01)],'#c7fff1');
          }
        }
        for (let i=0;i<5;i++) {
          const z = -1.229+i*.6145;
          beam(point(s,0,z,.02),point(s,1.663,z,.02),i%4===0 ? .105 : .066,pearl);
        }
        for(let i=1;i<=3;i++) {
          const [x,y] = point(s,i*.552,0);
          B(x,y-.035,0,.068,.092,2.51,pearl);
        }
      }
      B(0,2.536,0,.182,.157,2.605,pearl);
      B(0,.228,1.222,.901,1.436,.119,teal);
      B(0,.853,1.294,.719,.655,.041,'#85ebcd');
      B(0,.254,1.32,.071,1.296,.052,mint);
      B(0,1.183,1.316,.731,.063,.052,pearl);
      B(.119,.631,1.339,.078,.074,.062,gold);
      B(0,.022,1.289,1.16,.207,.361,sand);
      for(const s of [-1,1]) {
        planter(s*1.017,.103,1.311,.975,s===1 ? '#fc5d38' : '#ffcf30');
        beam([0,1.743,1.252],[.191*s,2.038,1.252],.138,s===1 ? '#38895e' : '#83b52a');
      }
    }

    function sentinel() {
      const lift=(Number(role)||0)*.05,core=1.98+lift;
      const steel='#405576',rim='#a5bcd1',bronze='#863e32',copper='#ffa43e',spark='#fff9ac';
      // A ballasted foot with four brass-capped outriggers.
      drum(0,0,0,.53,.16,ink);
      cone(0,.16,0,.55,.41,.17,steel);
      drum(0,.32,0,.42,.075,rim);
      const arms=[[1,0],[-1,0],[0,1],[0,-1]];
      for(const [x,z] of arms){
        B(x*.43,.02,z*.43,.27,.2,.27,ink);
        B(x*.43,.22,z*.43,.23,.1,.23,slate);
        B(x*.44,.32,z*.44,.12,.065,.12,gold)
      }
      // Dark ceramic between the three copper windings.
      drum(0,.39,0,.245,.66,ink);
      for(const y of [.43,.63,.83]){
        drum(0,y,0,.33,.07,bronze);
        drum(0,y+.07,0,.36,.055,copper)
      }
      drum(0,1,0,.41,.12,steel);
      cone(0,1.12,0,.42,.32,.12,rim);
      drum(0,1.24,0,.26,.07,ink);
      drum(0,1.31,0,.145,.085,gold);
      // Forked crown and insulators. The two arcs bend as the gem rises.
      for(const [x,z] of arms){
        const point=(r,h)=>[x*r,h,z*r];
        beam(point(.29,1.06),point(.54,1.32),.145,steel);
        B(x*.54,1.28,z*.54,.14,.28,.14,ink);
        B(x*.54,1.45,z*.54,.19,.1,.19,gold);
        B(x*.54,1.55,z*.54,.11,.14,.11,spark);
        if(lift<0?z:x){
          const arc=[point(.54,1.69),point(.32,1.78+lift),point(.44,1.92+lift),point(.15,core)];
          for(let i=1;i<arc.length;i++)beam(arc[i-1],arc[i],.042,spark)
        }
      }
      const waist=ring(0,core,0,.27,6);
      shell(ring(0,core-.38,0,.024,6),waist,['#ffa625','#e77325',gold],false);
      shell(waist,ring(0,core+.41,0,.018,6),[spark,'#ffbf28','#fffbd6'],false);
      for(const [x,z] of arms)B(x*.21,core-.02,z*.21,.075,.15,.075,'#fffef3')
    }
    function tower() {
      drum(0,.007,0,1.046,.172,iron);
      drum(0,.172,0,.972,.152,slate);
      cone(0,.314,0,.89,.805,.799,cherry);
      cone(0,1.113,0,.805,.713,.868,pearl);
      cone(0,1.981,0,.713,.631,.772,coral);
      cone(0,2.753,0,.631,.545,.81,pearl);
      B(0,.303,.801,.603,.877,.144,ink);
      for(let i=0;i<4;i++) B((i-1.5)*.107,.33,.887,.103,.738,.055,i%2 ? teal : '#3fa18c');
      B(0,1.134,.829,.654,.101,.292,iron);
      B(0,.139,.929,.83,.112,.407,sand);
      B(.117,.611,.936,.067,.092,.075,gold);
      for (const side of [-1,1]) for (let i=0;i<3;i++) {
        const y = 1.436+i*.78, r = (.709-i*.077)*side;
        const x = i%2 ? r : 0, z = i%2 ? 0 : r;
        B(x,y,z,i%2 ? .138 : .255,.367,i%2 ? .254 : .139,ink);
        B(x*1.025,y+.051,z*1.025,i%2 ? .158 : .134,.238,i%2 ? .131 : .158,'#ffbd50');
      }
      cone(0,3.507,0,.553,.808,.207,iron);
      drum(0,3.703,0,.912,.123,ink,12);
      drum(0,3.821,0,.885,.079,slate,12);
      drum(0,3.895,0,.574,.158,ink);
      drum(0,4.049,0,.521,.653,['#ffdd56','#ffab25','#ffe16a','#fff7ad']);
      drum(0,4.232,0,.524,.177,'#fff9bc');
      const rail = ring(0,4.247,0,.846,12);
      rail.forEach(([x,y,z],i) => {
        B(x,3.841,z,.049,.423,.048,ink);
        beam([x,y,z],rail[(i+1)%rail.length],.059,ink);
      });
      for(const [x,y,z] of ring(0,3.941,0,.519,8)) B(x,y,z,.063,.817,.062,iron);
      drum(0,4.696,0,.626,.091,ink);
      drum(0,4.785,0,.751,.104,cherry);
      cone(0,4.884,0,.752,.116,.448,coral);
      drum(0,5.328,0,.124,.103,iron);
      drum(0,5.425,0,.073,.166,gold);
    }


    // The ferryman and the prow are built in the hull's local frame.
    // Their outlines, feet and shadows follow every turn of the boat.
    function ferryman(){
      const cloth='#2D3160',night='#1c2047',edge='#464c83',trim='#c49353';
      const P=(u,y,v)=>[-1.05+v*.90-u*.436,.47+y,-.04+v*.436+u*.90];
      const hoop=(y,r,d,v=0)=>ring(0,0,0,1,10).map(([a,,b])=>P(a*r,y,b*d+v));
      const hem=hoop(.03,.40,.35,-.07),waist=hoop(.54,.256,.226);
      shell(hem,hoop(.1,.393,.34,-.07),night);
      shell(hoop(.1,.393,.34,-.07),waist,[cloth,cloth,night,cloth,cloth]);
      shell(waist,hoop(.92,.365,.26),cloth);
      shell(hoop(.57,.267,.245),hoop(.65,.292,.255),night);
      // Overlapping shoulder cape and gloved hands around a short tiller.
      for(const side of [-1,1]){
        beam(P(.29*side,.86,0),P(.34*side,.59,.19),.21,cloth);
        beam(P(.34*side,.59,.19),P(.20*side,.65,.39),.205,cloth);
        beam(P(.20*side,.65,.39),P(.15*side,.65,.45),.145,night);
        Q([P(.12*side,.52,.21),P(.31*side,.1,.144),P(.15*side,.1,.25)],night)
      }
      beam(P(-.36,.64,.44),P(.36,.64,.44),.057,honey);
      beam(P(0,.64,.44),P(0,.01,.54),.076,bark);
      shell(hoop(.77,.459,.354),hoop(.805,.456,.35),edge);
      shell(hoop(.805,.456,.35),hoop(1.04,.295,.262),cloth);
      beam(P(0,.81,.36),P(0,.87,.372),.092,trim);
      // The recessed opening has no eyes or exposed skin.
      const contour=[[-.74,-1],[-1,-.65],[-1,.31],[-.78,.73],[-.28,1],[.28,1],[.78,.73],[1,.31],[1,-.65],[.74,-1]];
      const hood=(v,r,h,y)=>contour.map(([a,b])=>P(a*r,y+b*h,v));
      const brim=hood(.355,.449,.418,1.344);
      shell(hood(-.49,.115,.118,1.566),hood(-.29,.396,.377,1.37),night);
      shell(hood(-.29,.396,.377,1.37),hood(.15,.477,.435,1.36),cloth);
      shell(hood(.15,.477,.435,1.36),brim,cloth);
      shell(brim,hood(.39,.37,.333,1.327),edge,false);
      shell(hood(.39,.37,.333,1.327),hood(.365,.335,.298,1.317),night,false);
      Q(hood(.36,.34,.305,1.317),'#000000');
    }
    function catProw(){
      const P=(u,y,v=0)=>[1.46+v,.96+y,u];
      const shape=[[-.29,-.315],[-.451,-.16],[-.451,.19],[-.402,.48],[-.166,.267],
        [.166,.267],[.402,.48],[.451,.19],[.451,-.16],[.29,-.315]];
      const rim=(v,s)=>shape.map(([u,y])=>P(u*s,y*s,v));
      // Concave ears, bevelled cheeks and dark incised details.
      shell(rim(-.23,.76),rim(.025,1),oak,false);
      shell(rim(.025,1),rim(.117,.89),cedar,false);
      for(const [v,s,c] of [[-.23,.76,oak],[.117,.89,honey]]){
        const p=rim(v,s);
        p.forEach((a,i)=>Q([P(0,0,v),a,p[(i+1)%p.length]],c))
      }
      for(const side of [-1,1]){
        const at=(u,y,v=.13)=>P(side*u,y,v);
        Q([at(.224,.21),at(.344,.333),at(.354,.15)],oak);
        beam(at(.186,.087),at(.186,-.023),.073,'#462a29');
        beam(at(.08,-.104),at(.132,-.087),.032,bark);
        beam(at(0,-.06),at(.08,-.104),.036,bark);
        for(const j of [-1,1])beam(at(.224,-.059+j*.037),at(.37,-.064+j*.081),.025,oak);
        for(const i of [0,.123])beam(at(.21+i,.19,.065),at(.21+i,.09,-.127),.028,bark)
      }
      Q([P(-.069,.009,.16),P(.069,.009,.16),P(0,-.075,.16)],bark);
      for(const u of [-.087,0,.087])beam(P(u,.231,.123),P(u,.147,.123),.04,cedar);
      B(1.438,.61,0,.221,.19,.38,bark);
      B(1.459,.595,0,.234,.081,.399,gold)
    }
    function boat() {
      const hull=[[-1.56,.50],[-1.04,.795],[.28,.834],[1.086,.57],[1.79,0],
        [1.086,-.57],[.28,-.834],[-1.04,-.795],[-1.56,-.50]];
      const strake=(s,y)=>hull.map(([x,z])=>[x*s,y+.073*x*x,z*s]);
      const band=(s,y,t,h,c)=>shell(strake(s,y),strake(t,h),c,false);
      band(.75,-.19,.85,.03,ink);
      band(.85,.03,.88,.099,pearl);
      band(.88,.099,.942,.286,'#205476');
      band(.942,.286,.957,.323,bark);
      band(.957,.323,.979,.452,teal);
      band(.979,.452,1,.523,cedar);
      band(1,.523,.89,.523,pine);
      band(.89,.523,.847,.304,oak);
      const floor=strake(.86,.308);
      floor.forEach((p,i)=>Q([[0,.308,0],p,floor[(i+1)%floor.length]],cedar));
      for(let i=-5;i<=5;i++){
        const x=i*.22;
        B(x,.344,0,.211,.073,1.29-.42*Math.max(0,x),i%2?honey:'#de9655')
      }
      B(-1.045,.412,0,.56,.06,1.14,oak);
      B(-1.54,.09,0,.107,.62,.139,oak);
      for(const side of [-1,1]){
        for(const x of [-1.05,-.42,.24,.91]){
          const z=(x>.6?.558:.767)*side;
          B(x,.223+.071*x*x,z,.062,.26,.07,bark);
          B(x,.43+.071*x*x,z,.069,.057,.09,gold)
        }
        drum(-1.3,.625,side*.526,.058,.13,honey);
      }
      disk(-.77,.36,.818,.19,pearl);
      B(-.77,.173,.829,.083,.372,.035,coral);
      B(-.77,.319,.829,.38,.082,.035,coral);
      disk(-.77,.36,.854,.099,ink);
      lantern(1.04,.598,.44);
      catProw();
      ferryman()
    }

    function dock() {
      for (const s of [-1,1]) B(s*.717,-.257,0,.169,.18,4.017,bark);
      for (let i=0;i<15;i++) {
        const z = (i-7)*.267;
        B(0,-.139,z,1.966+.023*(i%4),.139,.251,[honey,'#dc995a','#d98d54','#e9a762',honey][i%5]);
        for (const s of [-1,1]) B(s*.731,0,z,.045,.008,.049,bark);
        if (i%3) B((i%2-.5)*.654,.001,z+.052,.237+i%4*.082,.008,.024,cedar);
      }
      for (const s of [-1,1]) {
        for(let i=0;i<3;i++) {
          const z = (i-1)*1.811;
          drum(s*.949,-.574,z,.153,1.025,oak);
          drum(s*.949,.444,z,.154,.048,pine);
          drum(s*.949,.491,z,.08,.008,honey);
          drum(s*.949,.216,z,.164,.103,sand);
        }
        for (let i=0;i<2;i++) {
          if (i===1 && s===1) continue;
          const z=(i-1)*1.811;
          for(let j=0;j<4;j++) {
            const point = k => [s*.949,.289-.149*Math.sin(k*Math.PI/4),z+1.811*k/4];
            beam(point(j),point(j+1),.04,'#f9db9a');
          }
        }
      }
    }

    function fence() {
      for(const y of [.182,.451]) B(0,y,0,1,.118,.091,y>.3 ? honey : cedar);
      for(const x of [-.5,.5]) {
        B(x,0,.016,.135,.642,.155,cedar);
        B(x,.637,.016,.158,.069,.176,pine);
        B(x,.49,.101,.044,.046,.018,oak);
      }
    }
    // The three-tile opening on the deer trail. Both leaves swing out
    // toward the pass, leaving a walkable gap on the return marker.
    function nurseryGate(){
      for(const s of [-1,1]){
        const x=s*1.5;
        B(x,0,0,.27,1.48,.27,oak);
        B(x,.04,0,.34,.23,.34,'#60504a');
        B(x,.27,0,.31,.09,.31,ink);
        B(x,1.26,0,.3,.095,.3,bark);
        B(x,1.44,0,.35,.1,.35,cedar);
        B(x,1.54,0,.24,.07,.24,honey);
        for(const f of [-1,1])B(x+s*.045,.38,f*.14,.064,.79,.021,cedar);
        const a=s<0?.96:1.13;
        const p=(u,h,v=0)=>[x-s*(.12+u*Math.cos(a)-v*Math.sin(a)),h,u*Math.sin(a)+v*Math.cos(a)];
        for(const h of [.29,.96]){
          B(x-s*.14,h-.06,0,.18,.15,.24,iron);
          beam(p(.03,h),p(1.32,h),.145,h>.5?honey:cedar);
          beam(p(.03,h,-.08),p(.32,h,-.08),.067,ink)
        }
        for(const u of [.1,.68,1.25])beam(p(u,.15),p(u,1.12),.12,cedar);
        beam(p(.14,.31,.08),p(1.23,.94,.08),.095,pine);
        beam(p(1.25,.69),p(1.25,.82),.157,iron)
      }
    }
    function homeDoor(low,open){
      const height=low?.84:2.05;
      for(const x of [-.447,.447]){
        B(x,0,0,.132,height,.18,oak);
        B(x,0,0,.156,.17,.21,iron);
        B(x,height-.06,0,.165,.082,.22,pine);
        B(x,height-.16,0,.142,.061,.19,teal)
      }
      if(!low){
        B(0,height-.08,0,1.07,.14,.25,cedar);
        B(0,height+.06,0,1.12,.069,.28,teal);
        B(0,height-.04,0,.18,.10,.27,gold)
      }
      // Swing the panel, straps and handle together around the left jamb.
      function leaf(x,y,z,w,h,d,c){
        if(open)B(-.38+z,y,.38-x,d,h,w,c);
        else B(x,y,z,w,h,d,c)
      }
      for(const y of [.17,height-.32]){
        B(-.386,y,0,.092,.14,.21,ink);
        leaf(0,y,0,.76,.111,.121,low?honey:iron)
      }
      if(low){
        for(const x of [-.31,0,.31])leaf(x,.093,0,.085,.61,.084,cedar);
        if(open)beam([-.30,.19,.68],[-.30,.58,.08],.07,pine);
        else beam([-.30,.19,.08],[.30,.58,.08],.07,pine)
      }else{
        leaf(0,.029,0,.757,1.93,.068,bark);
        for(let i=-2;i<=2;i++)leaf(i*.151,.046,0,.138,1.9,.098,i%2?cedar:honey);
        for(const y of [.19,1.75])for(const x of [-.29,.29])leaf(x,y,0,.045,.06,.146,gold)
      }
      const latch=low?.51:.9;
      leaf(.255,latch,0,.116,.18,.147,ink);
      leaf(.255,latch+.045,0,.09,.087,.235,gold)
    }
    // Coral upholstery, cream piping and a pair of sea-green cushions.
    function sofa(){
      for(const side of [-1,1]){
        for(const z of [-.32,.32])B(side*.79,0,z,.14,.18,.14,bark);
        B(side*.84,.28,.02,.22,.42,.86,cherry);
        B(side*.84,.66,.02,.24,.09,.87,'#ff9865');
        B(side*.36,.34,.105,.705,.18,.69,'#ffab78');
        B(side*.36,.465,.448,.685,.034,.023,butter);
        B(side*.36,.52,-.255,.70,.44,.24,coral);
        B(side*.36,.729,-.124,.055,.053,.027,gold);
        B(side*.528,.51,-.052,.284,.31,.145,teal);
        B(side*.528,.55,.027,.284,.065,.015,mint)
      }
      B(0,.132,0,1.84,.192,.89,oak);
      B(0,.276,.433,1.81,.053,.045,honey);
      B(0,.29,-.365,1.85,.675,.21,cherry);
      B(0,.93,-.316,1.856,.066,.293,'#ff9568')
    }
    function chair(){
      for(const side of [-1,1]){
        B(.279*side,0,.276,.095,.43,.095,oak);
        B(.279*side,0,-.28,.095,1.06,.095,cedar);
        B(.119*side,.56,-.28,.078,.44,.067,honey)
      }
      B(0,.37,0,.74,.115,.71,cedar);
      B(0,.469,.045,.665,.074,.581,teal);
      B(0,.523,.045,.638,.048,.56,mint);
      B(0,.932,-.28,.731,.145,.102,honey);
      B(0,1.06,-.28,.755,.061,.119,pine)
    }
    function bench() {
      for (const s of [-1,1]) {
        for (const z of [-.19,.19]) B(s*.603,0,z,.107,.348,.109,iron);
        beam([s*.603,.312,-.185],[s*.603,.843,-.311],.095,iron);
        B(s*.617,.279,0,.125,.115,.566,bark);
      }
      for(let i=0;i<3;i++) B(0,.369,(i-1)*.186,1.611,.086,.161,i%2 ? honey : cedar);
      B(0,.576,-.192,1.615,.139,.085,cedar);
      B(0,.752,-.236,1.615,.136,.086,honey);
    }
    function oven(){
      for(const x of [-.43,.43])for(const z of [-.31,.29]){
        B(x,0,z,.15,.16,.15,ink);
        B(x,.05,z,.161,.036,.161,honey)
      }
      if(role==='working'){
        // Leave a real opening between the enamel base, sides and roof.
        B(0,.11,-.055,1.11,.125,.82,teal);
        B(0,.765,-.055,1.11,.235,.82,teal);
        B(0,.235,-.416,1.11,.53,.098,teal);
        B(0,.235,-.35,.9,.53,.04,'#3e2630');
        B(0,.235,-.002,.9,.027,.712,ink);
        B(0,.75,-.002,.9,.015,.712,ink);
        for(const s of [-1,1]){
          B(s*.5,.235,-.006,.11,.53,.722,teal);
          B(s*.435,.244,-.004,.055,.51,.713,'#623238');
          B(s*.438,.252,.367,.078,.516,.038,ink);
          for(const y of [.296,.473,.63]){
            B(s*.404,y,.006,.035,.024,.61,'#9b5d47');
            B(s*.4,y+.022,.006,.023,.009,.604,'#dc8c52')
          }
          B(s*.501,.236,.359,.038,.533,.012,'#309f90');
          B(s*.52,.236,.357,.012,.535,.012,mint);
          for(const y of [.296,.473,.63])B(s*.436,y,.387,.028,.03,.013,slate)
        }
        B(0,.75,.367,.93,.048,.038,ink);
        B(0,.752,.385,.776,.011,.01,iron);
        // Running-bond firebricks catch more of the glow near the elements.
        for(let j=0;j<3;j++){
          const y=.296+j*.147;
          for(let i=0;i<4+j%2;i++){
            const x=(i-1.5-j%2*.5)*.195;
            const tone=['#a5482a','#85372e','#692f2f'][j];
            B(x,y,-.323,.183,.134,.02,i%2?tone:['#933d26','#793328','#602b2e'][j]);
            B(x,y+.002,-.313,.169,.009,.005,j?'#9e4934':'#e78439')
          }
        }
        for(const z of [-.21,-.034,.144]){
          B(0,.261,z,.726,.017,.062,'#b43824');
          B(0,.278,z,.686,.008,.039,'#ff762a');
          B(0,.286,z,.586,.006,.013,gold)
        }
        // Rack centre (0,.325,.10) is also the origin for the food model.
        for(const z of [-.14,.34])B(0,.295,z,.796,.03,.02,slate);
        for(let i=-5;i<=5;i++){
          B(i*.075,.305,.10,.019,.02,.496,'#bdabb0');
          B(i*.075,.305,.349,.018,.018,.009,iron)
        }
        B(0,.295,.353,.8,.012,.01,iron);
        // The door folds down around its lower hinge, glass facing up.
        B(0,.186,.63,.954,.07,.529,ink);
        B(0,.256,.63,.796,.008,.36,'#54323a');
        B(0,.264,.63,.754,.005,.315,'#8b4934');
        for(const x of [-.37,.37]){
          B(x,.198,.37,.098,.089,.084,iron);
          B(x,.284,.37,.054,.01,.046,honey);
          B(x*1.18,.256,.637,.047,.009,.433,iron);
          for(const z of [.448,.813])B(x*1.18,.265,z,.028,.008,.028,honey)
        }
        for(let i=0;i<5;i++){
          B(-.246+i*.036,.269,.535+i*.039,.064,.002,.042,'#ae6240');
          B(.149+i*.029,.269,.632+i*.03,.036,.002,.031,'#ab5939')
        }
        B(0,.102,.819,.8,.084,.069,gold)
      }else{
        B(0,.11,-.055,1.11,.89,.82,teal);
        // A warm window recessed behind the brass door pull.
        B(0,.269,.374,.954,.529,.083,ink);
        B(0,.313,.414,.826,.333,.023,'#c4793d');
        B(0,.333,.429,.775,.294,.022,'#9b3f27');
        B(0,.363,.441,.749,.104,.02,coral);
        B(0,.381,.447,.554,.112,.019,honey);
        B(0,.482,.447,.432,.056,.019,butter);
        B(-.295,.517,.445,.094,.038,.02,'#f69853');
        B(-.218,.554,.445,.108,.037,.02,'#f69853');
        for(const s of [-1,1]){
          B(.359*s,.684,.43,.092,.073,.058,honey);
          B(.344*s,.239,.407,.122,.075,.049,iron)
        }
        B(0,.691,.467,.794,.064,.061,gold);
        B(0,.744,.472,.723,.016,.053,butter)
      }
      B(0,.15,-.048,1.16,.063,.86,mint);
      B(0,.208,-.046,1.14,.022,.845,'#0e575d');
      B(0,.82,-.045,1.16,.214,.88,butter);
      B(0,.803,-.045,1.16,.027,.88,honey);
      B(0,1.024,-.041,1.19,.068,.91,pearl);
      // A slatted cooling rack sits beside the flue.
      for(const x of [-.054,.368])B(x,1.092,0,.053,.035,.567,iron);
      for(let i=-2;i<=2;i++)B(.157,1.122,.124*i,.612,.039,.062,slate);
      for(const s of [-1,1]){
        for(let i=0;i<3;i++){
          B(s*.555,.55+i*.074,-.179,.026,.042,.34,ink);
          B(s*.56,.537+i*.074,-.179,.028,.011,.338,mint)
        }
        B(s*.546,.232,.309,.045,.563,.045,mint);
        B(s*.433,.833,-.479,.075,.147,.021,honey);
        B(s*.36,.865,.43,.137,.133,.087,ink);
        B(s*.36,.892,.477,.041,.082,.041,gold)
      }
      disk(0,.93,.406,.094,oak);
      disk(0,.93,.409,.077,coral);
      B(-.021,.933,.411,.044,.041,.012,butter);
      for(const x of [-.41,-.14,.14,.41])B(x,.39,-.47,.12,.296,.026,ink);
      drum(-.32,1.092,-.246,.137,.324,iron);
      drum(-.32,1.263,-.246,.148,.049,honey);
      drum(-.32,1.398,-.246,.185,.082,ink);
      drum(-.32,1.48,-.246,.122,.009,'#171933')
    }
    function cuttingBoard(){
      for(const s of [-1,1]){
        for(const z of [-.302,.302]){
          B(s*.605,0,z,.137,.784,.139,oak);
          B(s*.605,0,z,.157,.094,.161,bark);
          B(s*.605,.091,z,.157,.037,.161,honey);
          B(s*.605,.5,z,.15,.077,.157,cedar)
        }
        B(s*.675,.271,0,.029,.14,.61,cedar);
        for(const z of [-.303,.303])B(s*.69,.307,z,.016,.057,.053,gold);
        B(s*.31,.581,.357,.591,.197,.072,teal);
        B(s*.31,.743,.391,.536,.023,.013,mint);
        B(s*.31,.644,.397,.216,.069,.026,bark);
        B(s*.31,.657,.418,.166,.054,.053,gold);
        B(s*.31,.697,.441,.14,.015,.012,butter)
      }
      for(const z of [-.194,0,.194])B(0,.104,z,1.32,.071,.183,cedar);
      // Store spare cutting boards and a glazed crock under the drawers.
      for(let i=0;i<3;i++)B(-.229,.175+i*.061,.012,.454,.059,.379,i%2?cedar:honey);
      B(-.247,.175,.012,.063,.201,.392,bark);
      B(.278,.175,.023,.274,.235,.272,teal);
      B(.278,.371,.023,.298,.061,.292,mint);
      B(.278,.431,.023,.236,.048,.233,honey);
      B(.278,.223,.162,.119,.102,.017,butter);
      B(0,.571,0,1.35,.232,.72,bark);
      B(0,.789,0,1.492,.093,.891,oak);
      for(let i=-2;i<=2;i++)B(0,.882,.178*i,1.492,.034,.174,i%2?'#c77841':'#d98e4d');
      for(const s of [-1,1]){
        // Copper straps wrap the corners, clear of the cutting surface.
        for(const t of [-1,1]){
          if(role==='working'&&t<0)continue;
          B(s*.682,.801,t*.394,.129,.116,.104,bark);
          B(s*.682,.815,t*.395,.12,.104,.104,honey);
          B(s*.678,.919,t*.394,.042,.006,.042,oak);
          B(s*.678,.844,t*.445,.032,.04,.008,oak)
        }
        for(let i=0;i<3;i++){
          B(s*.636,.916,-.257+i*.079,.122-i*.023,.002,.009,i%2?cedar:honey);
          B(s*(.139+.081*i),.916,.387+i*.015,.124,.002,.006,i%2?cedar:honey)
        }
      }
      // A dark lower bevel makes the maple block stand proud of the worktop.
      B(.119,.916,.013,.914,.032,.645,bark);
      B(.119,.924,.013,.91,.036,.638,honey);
      B(.119,.916,.013,.892,.082,.622,butter);
      for(const x of [-.193,.078,.349])B(x,.929,.013,.093,.074,.624,pine);
      if(role!=='working'){
        B(.212,1,-.045,.337,.216,.051,'#92b3c3');
        B(.212,1,-.045,.34,.05,.055,pearl);
        B(.212,1.197,-.045,.34,.034,.055,iron);
        B(.104,1.129,-.045,.032,.048,.057,iron);
        B(.433,1.132,-.045,.134,.077,.066,iron);
        beam([.45,1.17,-.045],[.704,1.319,-.045],.092,bark);
        beam([.454,1.173,-.045],[.499,1.2,-.045],.098,gold);
        for(const x of [.559,.652])B(x,1.155+(x-.45)*.587,-.045,.031,.031,.097,honey);
        cone(-.112,1,.113,.066,.118,.142,pearl);
        drum(-.112,1.132,.113,.121,.038,coral);
        for(const s of [-1,1])beam([-.112,1.119,.113],[-.112+s*.105,1.285,.088],.073,s<0?'#52944c':'#9ac746')
      }
      // Fold a striped towel over the front edge.
      B(-.522,.916,.268,.252,.026,.364,mint);
      B(-.522,.499,.436,.252,.428,.027,mint);
      for(const y of [.551,.645]){
        B(-.522,y,.441,.256,.05,.018,teal);
        B(-.522,y+.055,.441,.256,.017,.018,butter)
      }
      for(let i=0;i<4;i++)B(-.612+i*.061,.468,.436,.034,.043,.026,butter)
    }
    function recipeStand(){
      for(const s of [-1,1]){
        B(.44*s,0,-.28,.128,1.215,.13,oak);
        B(.44*s,0,.16,.128,.886,.13,oak);
        for(const z of [-.28,.16]){
          B(.44*s,0,z,.161,.089,.162,bark);
          B(.44*s,.089,z,.156,.035,.156,honey);
          B(.44*s,.604,z,.144,.066,.148,teal)
        }
        B(.44*s,.11,-.06,.15,.085,.63,cedar);
        beam([.44*s,.3,.16],[.44*s,1.02,-.28],.072,honey);
        B(.44*s,.696,.226,.056,.057,.027,gold)
      }
      B(0,.12,-.06,.88,.074,.52,cedar);
      B(0,.126,.199,.887,.045,.023,honey);
      B(0,.65,.16,.88,.132,.086,oak);
      B(0,.68,.204,.36,.074,.025,gold);
      // Bound volumes have gilt bands on their spines, visible from the front.
      for(const [i,c] of [cherry,teal,coral,iron].entries()){
        const x=i*.122-.305,h=[.354,.405,.296,.339][i];
        B(x,.194,0,.117,h,.342,c);
        B(x,.21,.172,.105,.033,.016,honey);
        B(x,.113+h,.172,.105,.038,.016,butter)
      }
      // Work in the sloping plane of the lectern so the book and tabs sit flush.
      function plank(x,y,z,w,h,d,color){
        const rim=t=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([i,j])=>{
          const v=z+d*j/2;
          return [x+w*i/2,1.04+.8*t-.6*v,-.065+.6*t+.8*v]
        });
        shell(rim(y),rim(y+h),color)
      }
      plank(0,-.044,0,1.163,.044,.839,bark);
      plank(0,0,0,1.22,.086,.89,cedar);
      plank(0,.086,.39,1.22,.108,.085,honey);
      plank(0,.165,.435,1.175,.025,.013,pine);
      for(const x of [-.546,.546]){
        plank(x,.086,.39,.092,.114,.098,bark);
        plank(x,.113,.439,.047,.052,.013,gold)
      }
      plank(0,.086,-.037,1.08,.042,.76,teal);
      plank(0,.128,-.037,.082,.036,.75,oak);
      for(const s of [-1,1]){
        plank(.26*s,.128,-.037,.478,.062,.698,sand);
        plank(.26*s,.161,-.037,.485,.01,.702,butter);
        plank(.26*s,.19,-.037,.478,.02,.698,pearl);
        plank(.056*s,.21,-.037,.061,.009,.698,butter);
        plank(.27*s,.21,-.296,.316,.012,.054,s<0?teal:cherry)
      }
      // A tomato illustration, two columns of notes and three index tabs.
      plank(-.27,.21,-.067,.24,.014,.16,coral);
      plank(-.27,.224,-.067,.16,.012,.23,coral);
      plank(-.27,.236,-.166,.153,.012,.068,'#539440');
      plank(-.34,.237,-.09,.045,.012,.044,butter);
      for(let i=0;i<5;i++){
        const z=i*.1-.17;
        plank(.256,.21,z,i%2?.229:.31,.012,.036,iron);
        if(i>2)plank(-.27,.21,z,.28,.012,.036,oak)
      }
      for(const [i,c] of [coral,gold,mint].entries())plank(.547,.153,.16*i-.224,.118,.027,.104,c);
      plank(0,.2,.24,.07,.027,.44,cherry);
      plank(0,.227,.431,.078,.02,.055,gold)
    }
    function pot(){
      // The rolled enamel edge and the copper foot stay on the pot with or
      // without its lid. Leave the mouth clear for the working ingredients.
      const at=(y,r)=>ring(0,y,0,r,12);
      drum(0,0,0,.227,.027,ink,12);
      shell(at(.027,.227),at(.099,.294),cherry,false);
      shell(at(.099,.294),at(.119,.297),'#cc3a28',false);
      shell(at(.119,.297),at(.248,.297),coral,false);
      shell(at(.248,.297),at(.265,.298),'#ff8148',false);
      shell(at(.265,.298),at(.286,.32),ink,false);
      shell(at(.286,.32),at(.313,.32),'#364359',false);
      shell(at(.313,.32),at(.326,.32),honey,false);
      shell(at(.326,.32),at(.334,.312),pine,false);
      shell(at(.334,.312),at(.334,.282),butter,false);
      // Paired glints in the glaze and a little anchor on the front.
      B(-.162,.191,.238,.021,.047,.012,'#ffad71');
      B(-.139,.222,.248,.021,.016,.012,butter);
      B(0,.139,.287,.018,.091,.007,butter);
      B(0,.196,.287,.058,.016,.008,butter);
      B(0,.139,.287,.081,.017,.008,butter);
      for(const s of [-1,1])B(s*.042,.15,.287,.016,.024,.008,butter);
      if(role==='working'){
        const steel=['#566a80','#687d91','#607488','#52667d','#566a80','#728fa3',
          '#647b92','#53667f','#62778c','#5a7086','#637a93','#778da3'];
        shell(at(.334,.282),at(.315,.277),'#d1aa77',false);
        shell(at(.315,.277),at(.293,.277),'#36455c',false);
        shell(at(.293,.277),at(.132,.27),steel,false);
        shell(at(.132,.27),at(.102,.227),'#96aabd',false);
        drum(0,.1,0,.23,.002,iron,12);
        // Capacity marks sit just inside the back wall.
        for(let i=0;i<5;i++){
          const y=.157+i*.026;
          B(-.029,y,-.26-i*.001,.044+(i%2?0:.034),.007,.006,'#bdcfda')
        }
      }
      for(const s of [-1,1]){
        for(const z of [-.076,.076]){
          B(.339*s,.213,z,.14,.055,.049,iron);
          B(.345*s,.254,z,.038,.018,.049,honey);
          B(.4*s,.299,z,.038,.006,.031,gold)
        }
        B(.399*s,.208,0,.098,.076,.241,ink);
        B(.399*s,.28,0,.092,.019,.224,'#47566b');
        B(.416*s,.298,-.02,.009,.005,.101,slate)
      }
      if(role==='working')return;
      drum(0,.334,0,.323,.032,butter,12);
      shell(at(.366,.316),at(.39,.289),cherry,false);
      shell(at(.39,.289),at(.459,.167),'#ff6739',false);
      cone(0,.459,0,.167,.112,.021,'#ff9253',12);
      drum(0,.475,0,.077,.047,ink);
      drum(0,.522,0,.091,.048,gold);
      cone(0,.57,0,.091,.07,.019,butter);
      B(-.133,.442,.114,.055,.019,.034,butter);
      B(-.176,.423,.111,.029,.024,.032,'#ffb673')
    }
    function stove(){
      const top=World.stoveTop;
      B(0,0,0,.924,.074,.924,ink);
      B(0,.074,0,.955,.069,.955,iron);
      B(0,.143,0,.894,.508,.894,'#733c36');
      // Stagger the firebrick joints, including on the back of the hearth.
      for(let i=0;i<3;i++){
        const y=.156+i*.168;
        for(const s of [-1,1]){
          const edge=i===1?.339:.225,w=i===1?.207:.434;
          B(edge*s,y,0,w,.149,.92,s===1?'#be5035':'#cc623b');
          B(.449*s,y,edge*s,.03,.149,w,'#ae4c38');
          B(.449*s,y,-edge*s,.03,.149,w,cedar)
        }
        if(i===1){
          B(0,y,0,.433,.149,.92,cedar);
          B(0,y,0,.928,.149,.433,'#c45938')
        }
      }
      // Recessed firebox, iron lintel and broken tongues of flame.
      B(0,.125,.463,.586,.362,.051,ink);
      B(0,.486,.463,.445,.065,.052,ink);
      B(0,.174,.49,.46,.268,.009,'#7c2523');
      B(0,.172,.491,.423,.095,.013,coral);
      for(const [x,h] of [[-.128,.149],[-.042,.219],[.045,.125],[.129,.196]]){
        B(x,.202,.496,.071,h,.006,'#ff7932');
        B(x,.19,.498,.062,h*.63,.004,gold)
      }
      B(0,.128,.487,.644,.049,.026,slate);
      B(0,top-.19,0,.962,.041,.962,ink);
      B(0,top-.149,0,.987,.057,.987,iron);
      // The pot rests on four raised bars, never on the glowing coals.
      drum(0,top-.092,0,.397,.036,ink,12);
      drum(0,top-.056,0,.338,.009,'#812b2b',12);
      const hot=ring(0,top-.045,0,.278,12);
      shell(ring(0,top-.04,0,.321,12),hot,'#ff7638',false);
      shell(hot,ring(0,top-.033,0,.217,12),[coral,gold,'#e75323'],false);
      drum(0,top-.047,0,.214,.016,bark);
      for(const [x,z,w,glow] of [[-.09,-.074,.099,coral],[.023,.07,.118,gold],[.092,-.054,.081,coral],[-.089,.062,.089,gold]]){
        B(x,top-.031,z,w,.012,.095,glow===gold?cherry:ink);
        B(x,top-.019,z-.013,w*.61,.007,.037,glow)
      }
      for(const s of [-1,1]){
        for(const t of [-1,1]){
          B(s*.385,top-.092,t*.385,.112,.019,.112,ink);
          B(s*.385,top-.073,t*.385,.067,.019,.067,honey);
          B(s*.385,top-.054,t*.385,.021,.003,.051,oak)
        }
        B(s*.478,top-.091,0,.02,.007,.91,slate);
        B(0,top-.091,s*.478,.91,.007,.02,slate);
        B(s*.286,top-.086,0,.315,.072,.103,ink);
        B(0,top-.086,s*.286,.103,.072,.315,ink);
        B(s*.286,top-.014,0,.304,.014,.078,iron);
        B(0,top-.014,s*.286,.078,.014,.304,iron);
        B(s*.263,.39,.489,.034,.034,.015,honey)
      }
    }
    function waterPurifier(){
      const x=-.127,z=-.074,filter=.35,aqua='#91f2ff',blue='#237bc9';
      // Enamel pump housing, recessed drip tray and a red-handled brass tap.
      B(0,0,0,.946,.092,.87,ink);
      B(0,.092,0,.919,.068,.848,pearl);
      B(0,.16,-.105,.904,.305,.613,teal);
      B(x,.167,.206,.456,.292,.032,ink);
      B(x,.16,.331,.444,.044,.256,iron);
      for(let i=-2;i<=2;i++)B(x+i*.079,.204,.338,.04,.015,.192,slate);
      B(x,.359,.315,.097,.087,.238,honey);
      B(x,.302,.428,.116,.118,.109,gold);
      B(x,.446,.339,.058,.067,.063,iron);
      B(x,.493,.339,.251,.061,.073,coral);
      for(let j=0;j<3;j++)B(.307,.215+j*.073,.207,.168,.029,.026,ink);

      // Use broad blue facets and a pale meniscus to read as glass at island scale.
      const tank=(y,r)=>ring(x,y,z,r);
      drum(x,.465,z,.351,.099,pearl);
      shell(tank(.564,.328),tank(.633,.329),blue,false);
      shell(tank(.633,.329),tank(1.002,.329),
        ['#34bdf1','#299cdd',blue,'#37c3f1','#36aad9','#2692d4','#5bdcfb','#239edb'],false);
      shell(tank(1.002,.329),tank(1.041,.329),aqua,false);
      shell(tank(1.041,.329),tank(1.135,.329),'#c9eaef',false);
      for(const s of [-1,1]){
        B(x-.076*s,.848,z+.303*s,.047,.226,.011,pearl);
        B(x+.067*s,.708,z+.303*s,.05,.051,.011,aqua)
      }
      drum(x,1.135,z,.355,.071,teal);
      cone(x,1.206,z,.342,.29,.072,pearl);
      drum(x,1.278,z,.125,.074,iron);

      // Intake at the back. A copper elbow feeds the tank from the filter.
      B(.252,0,-.444,.099,.351,.092,iron);
      B(.252,.269,-.42,.142,.116,.152,honey);
      for(let i=0;i<3;i++)B(-.283+i*.12,.211,-.414,.062,.157,.02,ink);
      drum(filter,.465,z,.14,.131,ink);
      drum(filter,.596,z,.117,.414,pearl);
      for(const y of [.59,.92])drum(filter,y,z,.129,.065,honey);
      drum(filter,1.01,z,.142,.082,teal);
      B(filter,1.092,z,.086,.309,.095,cedar);
      B((x+filter)/2,1.329,z,filter-x,.082,.088,honey);
      for(const u of [x,filter])B(u,1.322,z,.12,.108,.117,gold)
    }
    function grassNest(){
      cone(0,0,0,.31,.46,.15,[oak,cedar,honey],12);
      drum(0,.15,0,.42,.026,sand,12);
      for(let layer=0;layer<3;layer++){
        const y=.12+layer*.06,r=.42-layer*.014;
        const strand=i=>{
          const a=(i+layer*.5)*tau/12;
          return [r*Math.sin(a),y+.02*(i%2),r*Math.cos(a)]
        };
        for(let i=0;i<12;i++)beam(strand(i),strand(i+1),.079,[honey,cedar,pine,sand][(i+layer)%4])
      }
      for(const side of [-1,1]){
        beam([.24*side,.19,-.32],[.45*side,.38,-.2],.072,'#7faa47');
        beam([.22*side,.2,-.31],[.32*side,.44,-.37],.06,'#aad259')
      }
      B(0,.13,.43,.18,.14,.04,teal);
      B(0,.17,.46,.065,.065,.024,butter)
    }
    function slotMachine(){
      const navy='#203750',x=-.064;
      // An inset plinth leaves room on the right for the lever and its pivot.
      B(x,0,0,.84,.12,.84,navy);
      B(x,.12,0,.85,.05,.85,gold);
      B(x,.17,-.02,.79,.6,.74,cherry);
      B(x,.77,-.075,.79,.77,.61,navy);
      for(const s of [-1,1]){
        const side=x+s*.384;
        B(side,.17,-.08,.055,1.38,.6,cherry);
        for(const z of [-.368,.212])B(side,.17,z,.062,1.38,.045,gold);
        for(const y of [.38,1.27])B(side,y,-.085,.088,.062,.37,coral)
      }
      // The shell, anchor and lighthouse sit on three curved ivory reels.
      B(x,.84,.222,.75,.62,.09,gold);
      B(x,.884,.268,.69,.53,.045,ink);
      if(role!=='working'){
        const rim=angle=>[1.15+.307*Math.sin(angle),.075+.307*Math.cos(angle)];
        for(const u of [x-.22,x,x+.22])for(let i=-2;i<2;i++){
          const [y,z]=rim(i*.45),[v,w]=rim((i+1)*.45);
          Q([[u-.095,y,z],[u+.095,y,z],[u+.095,v,w],[u-.095,v,w]],i===-2?sand:i===1?butter:pearl)
        }
        disk(x-.22,1.17,.385,.08,coral,7);
        B(x-.22,1.05,.382,.106,.076,.02,cherry);
        B(x,1.05,.383,.043,.224,.02,teal);
        B(x,1.19,.383,.12,.034,.02,teal);
        for(const s of [-1,1])beam([x,1.046,.39],[x+s*.076,1.11,.39],.034,teal);
        B(x+.22,1.036,.383,.104,.18,.02,cherry);
        B(x+.22,1.108,.395,.106,.05,.018,pearl);
        B(x+.22,1.216,.383,.158,.05,.02,coral)
      }
      // Scalloped marquee, brass bulbs and a ruby set into the crest.
      B(x,1.485,-.067,.843,.1,.674,gold);
      for(let i=-2;i<=2;i++){
        const h=.312-.062*Math.abs(i);
        B(x+i*.151,1.585,-.103,.151,h,.45,teal);
        B(x+i*.151,1.585+h,-.103,.151,.055,.47,gold);
        disk(x+i*.151,1.585+h-.066,.134,.042,i?pearl:coral)
      }
      disk(x,1.695,.145,.116,gold);
      disk(x,1.695,.151,.078,cherry);
      // A brass anchor and louvres distinguish the service side after rotation.
      B(x,1.04,-.385,.067,.353,.034,gold);
      B(x,1.283,-.385,.291,.047,.034,gold);
      disk(x,1.401,-.405,.074,gold);
      for(const s of [-1,1])beam([x,1.046,-.397],[x+s*.215,1.198,-.397],.062,gold);
      for(let i=0;i<3;i++)B(x,.312+i*.118,-.396,.492,.061,.038,navy);
      // Payout chute, coin lip, illuminated start key and ball handle.
      B(x,.278,.348,.528,.36,.065,navy);
      B(x,.28,.419,.588,.074,.145,gold);
      for(const i of [-1,0,1])drum(x+i*.153,.354,.411,.067,i?.048:.098,butter);
      B(x,.713,.038,.824,.072,.84,gold);
      B(x,.785,.36,.718,.032,.205,teal);
      B(x-.154,.817,.379,.201,.052,.111,coral);
      B(x+.148,.817,.379,.157,.028,.067,ink);
      B(.365,.711,-.082,.155,.163,.174,gold);
      if(role==='working')return;
      beam([.394,.81,-.082],[.394,1.333,-.311],.063,pearl);
      cone(.394,1.302,-.311,.057,.106,.108,cherry);
      cone(.394,1.41,-.311,.106,.053,.091,coral)
    }
    function roulette(){
      const felt='#14735d',brass='#cf832b';
      for(const s of [-1,1])for(const t of [-1,1]){
        const x=s*.785,z=t*.785;
        B(x,0,z,.213,.155,.213,bark);
        B(x,.155,z,.15,.514,.15,oak);
        B(x,.197,z,.184,.078,.184,gold);
        B(x,.57,z,.212,.113,.212,cedar)
      }
      B(0,.654,0,1.854,.163,1.854,bark);
      B(0,.817,0,1.968,.072,1.968,gold);
      B(0,.889,0,1.989,.094,1.989,oak);
      B(0,.983,0,1.868,.026,1.868,felt);
      for(const [x,z,n,c] of [[-.756,.754,4,coral],[-.524,.807,2,'#4b91cf'],[.794,-.77,3,teal]]){
        for(let i=0;i<n;i++){
          drum(x,1.009+i*.066,z,.11,.066,c);
          if(i)drum(x,1.009+i*.066,z,.111,.019,pearl)
        }
        drum(x,1.009+n*.066,z,.063,.012,pearl)
      }
      if(role==='working')return;
      // Keep all 37 pockets visible from above. The green pocket faces the player.
      drum(0,1.009,0,.852,.123,[bark,oak],24);
      drum(0,1.132,0,.864,.043,gold,24);
      drum(0,1.175,0,.793,.019,bark,24);
      const outer=ring(0,1.199,0,.721,37),inner=ring(0,1.196,0,.46,37);
      for(let i=0;i<37;i++){
        const j=(i+1)%37;
        Q([outer[i],outer[j],inner[j],inner[i]],i===0?'#2be995':i%2?'#f04436':'#15192a')
      }
      drum(0,1.194,0,.462,.033,gold,24);
      cone(0,1.227,0,.421,.128,.126,[cedar,oak],16);
      drum(0,1.35,0,.122,.158,brass);
      for(const s of [-1,1]){
        beam([.328*s,1.465,-.328],[-.328*s,1.465,.328],.053,gold);
        for(const t of [-1,1])drum(.328*s,1.417,.328*t,.067,.091,butter)
      }
      cone(0,1.488,0,.148,.073,.132,gold);
      cone(.52,1.194,.525,.04,.082,.072,'#dbebe8');
      cone(.52,1.266,.525,.082,.033,.068,pearl);
    }
    function loadoutStation(){
      const navy='#203750',steel='#91bbcb',silver='#cfe9e7',jade='#24b7a4',olive='#606f42';
      platform(1.96,1.96);
      // Brass-bound rack with crossed braces on the back.
      B(0,.31,-.705,1.73,1.75,.142,navy);
      for(const s of [-1,1]){
        const x=.852*s;
        B(x,.21,-.71,.15,1.94,.19,cedar);
        for(const y of [.21,1.9])B(x,y,-.71,.192,.155,.225,iron);
        beam([-.77*s,.4,-.81],[.77*s,1.99,-.81],.084,oak);
        beam([x,.3,-.07],[x,.88,-.68],.104,oak)
      }
      B(0,2.05,-.71,1.96,.107,.263,gold);
      B(0,2.157,-.71,1.96,.058,.263,honey);
      // Repeat the breastplate badge on the shield hung on the back.
      for(const s of [-1,1]){
        for(const [r,z,col] of [[1,-.865,gold],[.84,-.888,s>0?teal:jade]]){
          const edge=.505*s*r;
          Q([[0,1.21-.624*r,z],[edge,1.21-.255*r,z],[edge,1.21+.55*r,z],[0,1.21+.55*r,z]],col)
        }
        beam([0,1.15,-.932],[.292*s,1.43,-.932],.089,butter)
      }
      // The helmet and breastplate share a stand above the working surface.
      B(0,.72,-.42,.19,1.65,.18,oak);
      B(0,1.8,-.414,1.02,.114,.177,cedar);
      for(let i=0;i<3;i++)B(0,1.05+.162*i,-.355,.59+.07*i,.2,.381,i===1?teal:jade);
      B(0,1.52,-.344,.73,.413,.46,teal);
      B(0,1.9,-.344,.49,.156,.352,iron);
      for(const s of [-1,1]){
        B(s*.397,1.725,-.346,.23,.24,.435,steel);
        B(s*.397,1.96,-.346,.25,.067,.464,silver);
        beam([0,1.592,-.098],[.299*s,1.823,-.098],.084,gold)
      }
      B(0,2.04,-.35,.543,.196,.5,steel);
      B(0,2.223,-.35,.545,.112,.514,navy);
      B(0,2.335,-.35,.619,.086,.585,gold);
      cone(0,2.421,-.35,.358,.194,.209,[steel,silver,steel,slate]);
      B(0,2.111,-.081,.073,.262,.05,gold);
      B(0,2.608,-.35,.161,.123,.165,gold);
      beam([0,2.699,-.236],[0,2.805,-.644],.164,coral);
      beam([0,2.803,-.632],[0,2.54,-.874],.149,cherry);
      // Sword to the left, long gun with a hardwood stock to the right.
      for(const s of [-1,1])for(const y of [1.046,1.676])
        B(s*.692,y,-.522,.186,.093,.258,iron);
      B(-.687,.87,-.396,.13,.932,.086,silver);
      B(-.687,1.774,-.396,.354,.086,.13,gold);
      B(-.687,1.86,-.396,.085,.372,.094,coral);
      B(-.687,2.229,-.396,.142,.12,.142,gold);
      B(.706,.77,-.377,.23,.458,.18,cedar);
      B(.706,1.228,-.377,.137,.668,.137,iron);
      B(.706,1.896,-.377,.088,.448,.088,ink);
      for(const y of [1.202,1.787,2.326])B(.706,y,-.377,.17,.09,.167,gold);
      B(.822,1.394,-.377,.161,.131,.102,iron);
      B(.889,1.289,-.377,.112,.421,.126,slate);
      // A field kit and an open ammunition tin leave the centre mat clear.
      B(0,.21,.372,1.735,.458,.77,bark);
      B(0,.668,.372,1.868,.129,.927,honey);
      B(0,.797,.382,1.735,.034,.811,navy);
      for(const s of [-1,1]){
        B(.428*s,.26,.763,.795,.348,.067,cedar);
        B(.428*s,.399,.81,.243,.076,.066,gold);
        B(.562+s*.142,.831,.394,.066,.302,.444,ink)
      }
      B(-.56,.831,.395,.551,.39,.416,cherry);
      B(-.56,1.18,.395,.574,.105,.44,coral);
      for(const [w,d] of [[.297,.095],[.095,.297]]){
        B(-.56,1.285,.395,w,.021,d,pearl);
        B(-.56,1.055-d/2,.617,w,d,.035,pearl)
      }
      B(.562,.831,.394,.514,.292,.408,olive);
      for(let i=-1;i<=1;i++){
        const x=.562+i*.159;
        drum(x,1.123,.394,.069,.19,gold,6);
        cone(x,1.313,.394,.07,.025,.111,coral,6)
      }
    }
    function expeditionPost(){
      const navy='#19436a',blue='#237ec2',sky='#49b5e1',canvas='#729549';
      platform(1.96,1.96);
      // The short sail shelters the noticeboard, leaving the chart and
      // the resident in front of the +Z edge clear from above.
      for(const s of [-1,1]){
        const x=.825*s;
        B(x,.21,-.775,.136,1.602,.14,oak);
        B(x,.21,-.775,.206,.195,.205,iron);
        for(const y of [.37,1.55,1.69])B(x,y,-.775,.164,.067,.16,honey);
        beam([x,1.24,-.75],[x,1.643,-.075],.077,cedar);
        beam([x,1.816,-.86],[x,1.627,.065],.09,oak);
        const sail=(u,z)=>[s*u,2.14-.48*u-.2*z,z];
        for(const [u,v,col] of [[0,.36,sky],[.36,.75,blue],[.75,.84,pearl],[.84,.98,blue]]){
          Q([sail(u,-.98),sail(u,.09),sail(v,.09),sail(v,-.98)],col);
          const a=sail(u,.09),b=sail(v,.09);
          Q([a,b,add(b,[0,-.124,0]),add(a,[0,-.124,0])],navy);
          beam(a,b,.044,pine)
        }
        // A stitched compass rose follows each pitch of the sail.
        const stitch=(x,z)=>add(sail(.445+x,z-.426),[0,.012,0]);
        for(const d of [-1,1]){
          Q([stitch(0,.395*d),stitch(-.103,0),stitch(.102,0)],d<0?butter:pearl);
          Q([stitch(.256*d,0),stitch(0,-.105),stitch(0,.104)],pearl)
        }
      }
      B(-.725,1.517,.095,.036,.193,.036,ink);
      lantern(-.725,1.098,.095);
      // A brass-capped mast and a notched, two-fold signal flag.
      B(0,.21,-.766,.087,2.86,.09,cedar);
      B(0,3.05,-.766,.148,.132,.146,gold);
      Q([[0,3,-.77],[.51,2.93,-.635],[.51,2.49,-.635],[0,2.56,-.77]],coral);
      for(const y of [2.49,2.93])
        Q([[.51,y,-.635],[.95,y+.045,-.696],[.717,2.725,-.664],[.51,2.71,-.635]],cherry);
      for(const s of [-1,1]){
        const z=-.709+s*.018;
        Q([[.245,2.954,z],[.345,2.74,z+.027],[.245,2.642,z],[.146,2.74,z-.027]],butter)
      }
      B(0,.79,-.762,1.59,.817,.153,bark);
      for(const y of [.77,1.565])B(0,y,-.762,1.674,.078,.204,cedar);
      for(const s of [-1,1]){
        B(-.18,.935,-.762+s*.082,.873,.56,.025,sand);
        B(-.18,.991,-.762+s*.097,.772,.445,.014,'#85ddd7');
        for(const [x,y] of [[-.455,1.13],[-.336,1.203],[.014,1.32]])
          B(x,y,-.762+s*.11,.186,.122,.027,teal);
        B(.458,1.038,-.762+s*.087,.312,.406,.026,pearl);
        B(.458,1.37,-.762+s*.116,.086,.087,.034,coral);
        for(const y of [1.131,1.229])B(.46,y,-.762+s*.103,.192,.036,.021,oak)
      }
      // Rolled chart, marked crossing and a pocket compass on the trestle.
      for(const x of [-.767,.253])for(const z of [.25,.742])B(x,.21,z,.122,.56,.127,oak);
      B(-.257,.737,.493,1.325,.134,.816,bark);
      B(-.257,.871,.493,1.351,.066,.843,honey);
      B(-.372,.937,.524,.838,.062,.624,butter);
      for(const x of [-.79,.047])B(x,.94,.524,.089,.103,.67,pearl);
      for(const [x,z] of [[-.593,.394],[-.456,.366],[-.182,.719]])B(x,1,z,.173,.015,.151,teal);
      for(let j=0;j<3;j++)B(-.547+.106*j,1,.497+.074*j,.055,.027,.055,coral);
      drum(.229,.937,.561,.148,.076,gold);
      drum(.229,1.013,.561,.103,.018,navy);
      beam([.172,1.041,.619],[.292,1.041,.493],.041,coral);
      // Leather pack with a strapped bedroll beside the table.
      B(.689,.21,.423,.458,.53,.46,oak);
      B(.689,.593,.465,.502,.164,.498,cedar);
      B(.689,.261,.701,.342,.251,.121,honey);
      B(.689,.746,.426,.595,.187,.274,canvas);
      for(const x of [.534,.844]){
        B(x,.497,.725,.067,.262,.04,bark);
        B(x,.74,.426,.068,.213,.305,bark);
        B(x,.532,.751,.081,.06,.037,gold)
      }
    }
    // Both work faces are just behind the +Z rim, within reach of a
    // resident standing outside it. Keep the stroke above the timber clear.
    function lumberyard(){
      const spruce='#125758',fir='#22786c',green='#41a481';
      platform(1.96,1.96);
      // An open-sided drying rack. Planked ends and crossed rear bracing
      // leave the end grain visible from both sides of the island.
      for(const s of [-1,1]){
        B(.844*s,0,-.48,.228,.31,.85,bark);
        for(const z of [-.817,-.139]){
          B(.844*s,.211,z,.146,z<-.5?1.65:1.425,.142,oak);
          B(.844*s,.266,z,.177,.156,.175,iron);
          B(.844*s,1.412,z,.179,.107,.183,honey)
        }
        for(const y of [.475,1.056])B(.853*s,y,-.479,.101,.149,.688,cedar);
        beam([.844*s,1.199,-.847],[.844*s,1.625,-.095],.081,honey);
        beam([.78*s,.365,-.891],[-.742*s,1.54,-.891],.073,cedar)
      }
      for(const z of [-.722,-.23])B(0,.21,z,1.843,.135,.157,oak);
      for(let row=0;row<3;row++)for(let i=0;i<3-row;i++){
        const x=.479*(i-1+row*.5);
        rawLog(x,.57+row*.403,-.432,.25,.379+.031*((row+i)%3))
      }
      B(0,1.56,-.091,1.871,.14,.133,bark);
      B(0,1.8,-.819,1.871,.134,.138,bark);
      for(let i=-3;i<=3;i++){
        const x=.28*i;
        const course=(y,z,c)=>{
          Q([[x-.14,y,z],[x-.14,y-.166,z+.51],[x+.14,y-.166,z+.51],[x+.14,y,z]],c);
          B(x,y-.236,z+.507,.277,.075,.05,spruce)
        };
        course(1.876,-.481,i%2?fir:green);
        course(2.054,-.97,i%2?green:fir)
      }
      B(0,2.016,-.94,1.954,.087,.086,spruce);
      B(0,1.541,.01,.37,.104,.075,honey);
      for(const s of [-1,1]){
        B(s*.838,1.615,.053,.106,.12,.053,gold);
        beam([s*.838,1.721,.01],[s*.838,2.081,-.939],.046,pine)
      }
      // A split blank sits on a bark-covered chopping block.
      const z=.612;
      cone(0,.21,z,.371,.302,.38,[oak,bark,'#814335',cedar,bark,oak],10);
      drum(0,.59,z,.302,.023,honey,10);
      drum(0,.613,z,.232,.009,pine);
      drum(0,.622,z,.174,.281,[oak,cedar,oak,bark]);
      drum(0,.903,z,.167,.021,butter);
      B(.038,.924,z,.031,.005,.291,oak);
      // Spare broad axe, planks bound for shipping, and fresh chips.
      const x=-.651;
      drum(x,.21,.523,.198,.261,oak);
      drum(x,.471,.523,.197,.032,pine);
      beam([x+.073,.251,.424],[x-.045,1.185,.752],.098,honey);
      B(x+.036,.49,.516,.112,.074,.111,teal);
      B(x-.024,.998,.703,.413,.138,.139,iron);
      B(x-.13,.968,.706,.206,.204,.156,slate);
      B(x-.239,.912,.706,.079,.299,.163,pearl);
      B(x+.065,1.024,.779,.071,.076,.032,gold);
      for(let j=0;j<4;j++){
        B(.672+j%2*.034,.21+j*.115,.503,.419,.106,.802-j*.033,j%2?honey:cedar);
        B(.672+j%2*.034,.23+j*.115,.911-j*.0165,.414,.079,.023,pine)
      }
      B(.689,.216,.578,.467,.477,.097,teal);
      B(.689,.693,.578,.211,.032,.099,mint);
      for(const [u,v] of [[-.522,.853],[-.412,.757],[.368,.28],[.251,.921],[-.281,.231],[-.749,.782]])
        B(u,.211,v,.12,.036,.069,u<-.5?honey:butter)
    }
    function quarry(){
      const granite='#92a3ae',chalk='#d4ddd7',blue='#40617b';
      // The near ledge is split along a row of iron wedges. Vary the
      // chamfers so unworked stone reads differently from dressed slabs.
      function stone(x,y,z,w,h,d,c){
        const a=w/2,b=d/2,t=Math.min(w,h,d)*.24;
        const edge=(v,s)=>[[-a+t,b],[a-t,b],[a,b-t],[a,-b+t],[a-t,-b],[-a+t,-b],[-a,-b+t],[-a,b-t]]
          .map(([u,k])=>[x+u*s,v,z+k*s]);
        const bottom=edge(y,1),shoulder=edge(y+h-t*.56,1),top=edge(y+h,.82);
        shell(bottom,shoulder,[c,slate,c,iron,c,slate,c,iron],false);
        shell(shoulder,top,[chalk,granite,slate,granite],false);
        Q(top,c)
      }
      B(0,0,0,1.959,.154,1.948,ink);
      B(0,.154,0,1.942,.073,1.945,iron);
      for(const s of [-1,1]){
        B(s*.885,.202,0,.133,.125,1.912,oak);
        for(const z of [-.84,.84])B(s*.885,.275,z,.164,.091,.174,honey)
      }
      stone(-.095,.227,.491,1.012,.662,.859,granite);
      stone(-.621,.227,.532,.502,.391,.627,slate);
      stone(.665,.227,.41,.418,.316,.347,granite);
      stone(.608,.227,.789,.303,.192,.239,slate);
      B(-.17,.89,.551,.041,.009,.626,blue);
      B(-.17,.683,.923,.041,.124,.013,blue);
      B(-.108,.636,.923,.153,.05,.013,blue);
      B(-.052,.421,.923,.041,.216,.013,blue);
      for(const [u,y] of [[.092,.696],[-.309,.499],[.142,.401]])B(u,y,.92,.094,.054,.017,slate);
      for(let i=0;i<3;i++){
        const z=.318+i*.188;
        B(-.17,.895,z,.058,.108,.067,ink);
        B(-.17,.981,z,.089,.047,.089,gold)
      }
      for(let i=0;i<3;i++){
        B(-.091+i%2*.032,.227+i*.184,-.439,.607,.179,.867,i%2?slate:granite);
        B(-.091+i%2*.032,.367+i*.184,-.439,.607,.039,.87,chalk)
      }
      // Iron-shod derrick and a hand winch, with the cable passing over
      // the mast and jib before descending onto the bucket's bail.
      const x=-.659,z=-.458;
      B(x,.227,z,.409,.21,.78,bark);
      B(x,.437,z,.215,1.878,.218,cedar);
      for(const side of [-1,1])beam([x,.444,z+side*.352],[x,1.242,z],.104,oak);
      for(const y of [.445,1.175,1.808,2.215])B(x,y,z,.279,.116,.27,iron);
      B(x,2.331,z,.264,.054,.268,gold);
      beam([x,1.728,z],[.694,2.114,z],.152,honey);
      beam([x,1.205,z],[.389,2.012,z],.095,oak);
      beam([x,2.291,z],[.608,2.156,z],.045,bark);
      const winch=(u,y,r)=>{
        B(u,y-r*.53,z,r*1.18,r*1.06,.445,ink);
        for(const s of [-1,1]){
          disk(u,y,z+s*.218,r,ink);
          disk(u,y,z+s*.232,r*.794,cedar);
          disk(u,y,z+s*.246,r*.41,gold)
        }
      };
      winch(x,1.039,.25);winch(.583,2.111,.145);
      beam([x,1.039,z+.267],[x-.109,1.196,z+.267],.054,iron);
      B(x-.109,1.15,z+.342,.087,.091,.189,coral);
      B(x-.083,1.043,z+.142,.045,1.205,.043,bark);
      beam([x-.083,2.248,z+.142],[x,2.291,z],.045,bark);
      const u=.593;
      B(u,1.383,z,.052,.74,.058,ink);
      B(u,1.276,z,.119,.134,.121,gold);
      for(const s of [-1,1])beam([u,1.319,z],[u+.247*s,.934,z],.044,iron);
      cone(u,.565,z,.218,.276,.357,teal);
      for(const y of [.566,.891])drum(u,y,z,y<.7?.234:.29,.064,ink);
      for(const s of [-1,1]){
        B(u,.661,z+s*.231,.076,.224,.056,honey);
        B(u,.785,z+s*.259,.062,.062,.027,butter)
      }
      stone(u-.076,.94,z-.05,.258,.159,.21,slate);
      stone(u+.087,.94,z+.045,.195,.116,.175,granite);
      for(const [a,b] of [[-.699,.893],[.374,.818],[.764,.097],[-.402,-.014],[.401,.135]])
        stone(a,.228,b,.139,.088,.122,granite)
    }
    function mill(){
      for(const x of [-.328,.328])for(const z of [-.38,.205])B(x,0,z,.157,.365,.155,oak);
      B(0,.292,-.093,1.071,.137,.957,cedar);
      drum(0,.429,-.093,.504,.184,slate,12);
      drum(0,.613,-.093,.445,.05,ink,12);
      drum(0,.663,-.093,.472,.222,['#b3bfbd','#9baaa9','#a4adad'],12);
      // Grooves radiate out from the grain inlet on the runner stone.
      for(let i=0;i<8;i++){
        const a=i*tau/8,u=Math.sin(a),v=Math.cos(a);
        beam([.16*u,.88,.16*v-.093],[.422*u,.88,.422*v-.093],.039,slate)
      }
      drum(0,.885,-.093,.152,.019,ink);
      cone(0,.905,-.093,.116,.043,.088,gold);
      drum(.316,.885,-.176,.077,.35,oak);
      drum(.316,1.027,-.176,.088,.247,honey);
      B(0,.466,.421,.304,.074,.242,oak);
      B(0,0,.433,.549,.198,.327,cedar);
      B(0,.198,.433,.457,.051,.241,pearl)
    }
    function lamp() {
      drum(0,0,0,.189,.134,ink);
      cone(0,.126,0,.137,.078,.369,iron);
      drum(0,.481,0,.061,1.245,ink);
      drum(0,1.511,0,.095,.082,gold);
      drum(0,1.683,0,.231,.088,ink,4);
      cone(0,1.762,0,.184,.239,.361,'#ffcf45',4);
      B(0,1.773,0,.175,.28,.297,'#fffbc4');
      drum(0,2.108,0,.301,.078,ink,4);
      cone(0,2.183,0,.297,.049,.201,teal,4);
      drum(0,2.379,0,.06,.088,gold);
    }
    function wreck(paint,damage,state){
      const searched=!!state,empty=state==='empty';
      const [body,trim]={
        ivory:['#e4d3ae','#fff2d0'],white:['#dfe9e1','#fffdf0'],saffron:['#dd8227','#ffc562'],
        ocean:['#278689','#62c4bb'],brick:['#b7372c','#f27145'],plum:['#565e84','#939bbd']
      }[paint];
      const rubber='#181f2b',metal='#95a5aa',silver='#cfdbca',rust='#934529',oxide='#d27033';
      const glass='#29475b',sky='#69a3ad',black='#101c2b',moss='#899444';
      const car=role==='sedan',aid=role==='ambulance',truck=!car&&!aid;
      const broken=damage==='glass',open=damage==='engine',old=damage==='rust';
      const length=car?1.9:aid?2.39:3.34,width=car?.87:aid?.96:1.26;
      const tyre=truck?.51:aid?.39:.346,base=truck?.58:.32,sill=truck?1.37:aid?1.08:.88;
      const axle=car?1.23:aid?1.57:2.43,side=fn=>{for(const s of [-1,1])fn(s)};
      // Bevel the corners of the panels instead of stacking square blocks.
      function panel(x,y,w,h,r,c,b=.115){
        const rim=(k,t)=>{
          const a=w/2-t,d=r-t;
          return [[-a+b,-d],[a-b,-d],[a,b-d],[a,d-b],[a-b,d],[b-a,d],[-a,d-b],[-a,b-d]]
            .map(([u,v])=>[x+u,k,v])
        };
        shell(rim(y,0),rim(y+h,.034),c)
      }
      function chips(x,y,z,scale=1){
        B(x,y,z,.29*scale,.026,.17*scale,rust);
        B(x+.16*scale,y,z+.042*scale,.18*scale,.028,.24*scale,oxide);
        B(x-.18*scale,y,z-.066*scale,.078*scale,.027,.083*scale,bark)
      }
      // Oil under the sump, a scattering of glass and weeds growing up
      // against the rims keep the damage readable even from above.
      function spill(x,z,r,c){
        const p=ring(x,.018,z,r,11);
        for(let i=0;i<p.length;i++){
          const q=p[i],k=1+.21*Math.sin(i*5);
          q[0]=x+(q[0]-x)*k;q[2]=z+(q[2]-z)*k*.8
        }
        for(let i=0;i<p.length;i++)Q([[x,.018,z],p[i],p[(i+1)%p.length]],c)
      }
      spill(length-.36,open?.57:-.47,open?.92:.68,'#39373c');
      spill(length+.23,open?.87:-.44,.206,'#4c4140');
      for(let j=0;j<(broken?8:4);j++){
        const x=length-.9+Math.sin(j*9)*.89,z=width+.21+.28*Math.cos(j*5);
        Q([[x,.024,z],[x+.16,.024,z+.04],[x-.063,.024,z+.114]],broken?j%2?sky:silver:rust)
      }
      for(const s of [-1,1]){
        const x=(s===1?-axle:axle)+(old?.32:-.37);
        for(let j=0;j<(old?8:4);j++){
          const a=x+.36*Math.sin(j*7),b=s*(width+.06+.17*Math.cos(j*3));
          const h=(old?.35:.18)+.126*Math.sin(j*5);
          beam([a,.012,b],[a+.193*Math.cos(j),h,b+s*.12],.093,j%2?moss:'#536c3e')
        }
      }
      function wheel(x,s,flat){
        const r=tyre,z=s*(width+(truck?.075:.06)),h=r*(flat?.81:1);
        const ring=(d,k)=>Array.from({length:12},(_,i)=>{
          const a=tau*i/12;return [x+r*k*Math.cos(a),Math.max(.018,h+r*k*Math.sin(a)),z+d*s]
        });
        shell(ring(-.29,1),ring(0,1),rubber);
        shell(ring(0,.96),ring(.047,.81),'#31323c');
        disk(x,h,z+s*.053,r*.6,old&&x<0?rust:metal,10);
        disk(x,h,z+s*.06,r*.39,ink,8);
        disk(x,h,z+s*.066,r*.19,old?oxide:silver,6);
        if(flat)B(x,.012,z-s*.115,.61,.082,.37,rubber)
      }
      function cab(back,front,roofBack,roofFront,top,r){
        const low=sill+.024,high=top-.09;
        const ring=(a,b,y,w)=>[[a,y,-w],[b,y,-w],[b,y,w],[a,y,w]];
        shell(ring(back,front,low,r),ring(roofBack,roofFront,high,r-.1),[glass,sky,glass,'#3f697e']);
        const screen=(p,t)=>[front+(roofFront-front)*t+.009,low+(high-low)*t,(r-.1*t)*p];
        Q([screen(-.78,.14),screen(-.48,.14),screen(.09,.95),screen(-.24,.95)],'#a5cdd0');
        Q([screen(-1,.01),screen(1,.01),screen(1,.18),screen(-1,.18)],glass);
        if(broken){
          const hit=screen(.28,.58);
          for(const [u,v] of [[.86,.88],[-.21,.31],[.37,.05],[.08,.97],[.72,.41]])
            beam(hit,screen(u,v),.039,'#d8f1e4');
          Q([screen(.023,.5),screen(.33,.24),screen(.61,.67),screen(.14,.86)],black)
        }
        side(s=>{
          beam([front,low,r*s],[roofFront,high,s*(r-.1)],.092,trim);
          beam([back,low,r*s],[roofBack,high,s*(r-.1)],.106,body);
          const window=(x,t)=>[x,low+(high-low)*t,s*(r+.012-.1*t)];
          const mid=car?-.25:back+.2;
          if(car)beam(window(mid,.01),window(mid,.99),.093,body);
          if(broken){
            Q([window(mid+.05,.05),window(front-.11,.05),window(roofFront-.08,.93),window(mid+.05,.93)],black);
            Q([window(mid+.05,.05),window(mid+.34,.05),window(mid+.11,.46)],sky)
          }else Q([window(mid+.09,.25),window(mid+.23,.25),window(mid+.39,.93),window(mid+.21,.93)],sky);
          B(mid+.14,sill-.184,s*width,.21,.06,.05,silver);
          B(mid-.04,base+.1,s*(width-.012),.038,sill-base-.11,.038,ink);
          if(!old||s===1){
            beam(window(front-.24,.14),[front-.18,low+.14,s*(r+.17)],.052,ink);
            B(front-.2,low+.12,s*(r+.17),.126,truck?.264:.118,.18,iron)
          }
        });
        panel((roofFront+roofBack)/2,high-.03,roofFront-roofBack+.17,.14,r-.035,trim);
        if(old)chips(roofBack+.32,top+.016,-.24,1.07)
      }
      // Chassis, bumpers, a bent grille and mismatched lights.
      B(0,base-.12,0,length*1.91,.26,width*1.71,rubber);
      panel(0,base,length*2,sill-base,width,body);
      side(s=>{
        B(length*s,base-.04,0,.112,.149,width*1.98,iron);
        B(length*s,base+.07,0,.121,.061,width*1.96,silver);
        B(.02,base+.02,s*width,length*1.69,.106,.052,old?rust:ink);
        B(0,sill-.092,s*(width-.014),length*1.82,.073,.044,trim);
        wheel(axle,s,open&&s===1);wheel(-axle,s,old&&s===-1);
        if(truck)wheel(-axle+1.085,s,false);
        const lamp=width*.69;
        B(length,sill-.31,s*lamp,.078,.218,width*.43,ink);
        B(length+.046,sill-.274,s*lamp,.034,.134,width*.33,broken&&s<0?rubber:butter);
        B(-length-.024,base+.16,s*lamp,.091,.181,width*.38,coral);
        B(-length-.076,base+.16,s*lamp,.021,.061,width*.37,gold);
        for(const [u,v,w] of [[-.57,.09,.29],[-.32,.11,.16],[.34,.14,.21],[.48,.08,.31]]){
          B(u,base+v,s*width,w,old?.15:.089,.057,v>.1?oxide:rust)
        }
      });
      B(length-.017,base+.154,0,.107,sill-base-.232,width*.83,black);
      for(let i=0;i<(truck?4:2);i++)B(length+.044,base+.18+i*.107,0,.048,.043,width*.75,metal);
      B(length+.076,base-.026,0,.038,.134,.39,pine);
      function hood(back){
        const n=length-back;
        if(!open){
          panel(back+n/2,sill-.016,n,.092,width-.05,body);
          chips(back+n*.56,sill+.079,-.28,old?1.32:.75);
          return
        }
        B(back+n*.5,sill,0,n,.05,width*1.62,black);
        B(back+n*.5,sill+.051,.14,n*.45,.157,.64,iron);
        for(let i=0;i<4;i++)B(back+n*.48,sill+.19,i*.124-.067,n*.36,.052,.055,metal);
        const tip=back+n*.67,y=sill+.77*n;
        side(s=>{
          beam([back,sill,s*(width-.07)],[tip,y,s*(width-.07)],.087,body);
          beam([back+n*.84,sill,s*.57],[tip,y-.04,s*.57],.033,rust)
        });
        const flap=(z,h)=>[h?tip:back,h?y:sill+.025,z*(width-.088)];
        Q([flap(-1,0),flap(-1,1),flap(1,1),flap(1,0)],body);
        beam(flap(-1,1),flap(1,1),.083,trim)
      }
      if(car){
        cab(-1.31,.99,-.85,.51,1.48,.808);hood(.97);
        if(searched){
          B(-1.596,sill,0,.59,.024,1.54,black);
          side(s=>{
            B(-1.604,sill,s*.797,.57,.079,.114,trim);
            beam([-1.32,sill,s*.731],[-1.55,1.59,s*.731],.086,body);
            beam([-1.75,sill,s*.675],[-1.5,1.46,s*.675],.044,metal)
          });
          Q([[-1.32,sill,-.74],[-1.55,1.59,-.74],[-1.55,1.59,.74],[-1.32,sill,.74]],iron);
          B(-1.55,1.55,0,.107,.082,1.57,trim);
          B(-1.61,1.46,0,.058,.117,.36,ink);
          if(!empty){
            B(-1.698,sill+.026,-.18,.306,.207,.76,cedar);
            side(s=>B(-1.698,sill+.026,-.18+s*.22,.317,.22,.078,sand))
          }
        }else{
          panel(-1.58,sill-.025,.61,.112,.811,body);
          if(old||broken)chips(-1.58,sill+.09,.25,.79)
        }
        B(-1.92,.49,0,.048,.146,.41,butter);
        if(old){
          for(const [x,z] of [[.04,.49],[-.2,.62],[-.42,.48]])B(x,1.506,z,.27,.067,.22,moss)
        }
        return
      }
      // Fold the rear leaves out on either side of the opening. Leave
      // the centre clear for the player standing up against the sill.
      function openRear(x,y,w,h,color){
        B(x,y,0,.073,h,w*2,black);
        B(x-.07,y,0,.25,.09,w*2,metal);
        for(let i=1;i<=3;i++)B(x-.046,y+h*.225*i,0,.038,.041,w*1.93,'#2b3947');
        B(x-.086,y+h-.125,0,.112,.11,w*1.98,iron);
        if(!empty){
          if(aid){
            B(x-.111,y+.11,-.39,.147,.92,.628,iron);
            for(const offset of [.17,.619]){
              B(x-.209,y+offset,-.39,.109,.325,.53,pearl);
              B(x-.27,y+offset+.124,-.39,.024,.083,.267,coral);
              B(x-.27,y+offset+.039,-.39,.024,.243,.086,coral)
            }
            B(x-.17,y+.18,.366,.106,.181,.625,teal);
            B(x-.17,y+.369,.366,.131,.11,.625,pearl)
          }else{
            for(const [z,height] of [[-.63,.79],[.32,.48]]){
              B(x-.141,y+.095,z,.208,height,.837,cedar);
              for(const s of [-1,1])B(x-.255,y+.095,z+s*.26,.042,height,.081,sand);
              B(x-.156,y+.095+height,z,.219,.068,.912,honey)
            }
          }
        }
        side(s=>{
          const z=s*w;
          B(x-.34,y,z,.74,h,.094,color);
          B(x-.684,y,z,.091,h,.135,iron);
          B(x-.34,y+h-.08,z,.76,.08,.114,silver);
          B(x-.51,y+.48,z-s*.057,.074,.35,.049,metal);
          if(aid){
            B(x-.342,y+.72,z,.499,.53,.12,glass);
            B(x-.34,y+.19,z,.736,.219,.131,coral)
          }else B(x-.31,y,z+s*.073,.078,h,.087,silver)
        })
      }
      if(aid){
        cab(.5,1.89,.52,1.44,2.06,.92);hood(1.86);
        panel(-.954,1.04,2.864,1.285,.985,body);
        panel(-.954,2.30,2.918,.135,1,trim);
        B(-.954,2.443,0,.36,.026,1.26,coral);B(-.954,2.445,0,1.26,.026,.36,coral);
        B(.89,2.08,0,.28,.122,1.47,ink);
        side(s=>{
          B(.89,2.202,.442*s,.268,.127,.548,s>0?coral:'#2395d8');
          B(.87,2.329,.428*s,.147,.026,.31,s>0?'#ffab68':'#8ce4ef');
          B(-.014,.763,s*.965,4.49,.26,.049,coral);
          B(-.94,1.276,s*.972,.266,.875,.053,coral);
          B(-.94,1.577,s*.977,.89,.272,.053,coral);
          for(const a of [-2.11,.205])B(a,2.18,s*.934,.224,.137,.095,coral);
          for(let j=0;j<6;j++)B(-2+j*.168,.824,s*.993,.084,.114,.02,j%2?pearl:gold);
          if(searched)return;
          B(-2.387,1.286,s*.428,.052,.638,.706,ink);
          B(-2.417,1.348,s*.428,.022,.504,.584,glass);
          B(-2.402,.758,s*.458,.044,.26,.912,coral);
          B(-2.439,1.052,s*.102,.036,.128,.086,silver)
        });
        if(searched)openRear(-2.414,.601,.854,1.645,body);
        else B(-2.428,.62,0,.043,1.644,.047,iron);
        B(-2.377,.183,0,.244,.119,1.75,ink);
        chips(-1.96,2.439,.53,1.28);chips(-.234,2.439,-.55,.86);
        side(s=>{
          for(const [x,h] of [[-2.107,.38],[-1.96,.17],[-.21,.22],[.04,.44]]){
            B(x,1.019,s*.986,.14,h,.044,rust);
            B(x+.05,1.02,s*1.011,.069,h*.62,.029,oxide)
          }
          B(-1.961,1.892,s*.981,.4,.082,.059,iron)
        });
        if(broken&&!searched){
          B(-2.466,1.533,.415,.036,.299,.36,black);
          beam([-2.48,1.759,.637],[-2.48,1.317,.218],.041,silver);
          B(-1.83,2.443,-.37,.36,.068,.22,moss)
        }
        return
      }
      // Cab-over diesels. Tandem axles sit under either a corrugated box
      // or a weathered stake bed with rope lashed over a canvas cover.
      B(1.03,base-.08,0,4.36,.29,2.38,ink);
      panel(2.216,.85,2.274,.52,1.267,body);
      cab(1.17,3.28,1.18,3.02,2.64,1.22);
      B(1.35,2.656,0,.16,.1,2.33,body);
      B(.97,.84,-1.03,.146,2.11,.16,rubber);
      chips(2.419,2.66,.67,1.56);
      if(open){
        B(3.366,1.01,0,.073,.361,1.69,rubber);
        for(let i=-2;i<=2;i++)B(3.418,1.05,i*.288,.058,.21,.125,metal);
        Q([[3.428,1.34,-.89],[3.87,1.62,-.89],[3.87,1.62,.89],[3.428,1.34,.89]],body);
        beam([3.87,1.62,-.89],[3.87,1.62,.89],.1,trim)
      }
      side(s=>{
        B(.22,.376,s*1.17,1.116,.47,.232,iron);
        for(const i of [-1,1])B(.22+i*.39,.373,s*1.195,.08,.49,.241,silver);
        B(1.497,.349,s*1.25,.704,.116,.209,metal);
        B(2.801,2.674,s*.92,.166,.129,.189,gold)
      });
      B(-1.16,.929,0,4.47,.228,2.698,ink);
      if(role==='boxTruck'){
        const panelColor=paint==='ocean'?'#a35132':'#518184';
        B(-1.164,1.112,0,4.403,2.014,2.54,panelColor);
        side(s=>{
          for(let i=0;i<13;i++){
            const x=-3.09+i*.319;
            B(x,1.172,s*1.28,.098,1.878,.102,paint==='ocean'?'#c87248':'#78a4a0');
            if(i%4===1)B(x,1.2,s*1.342,.112,.29+.12*(i%3),.032,rust)
          }
          for(const x of [-1.96,-1.35,-.74]){
            for(const i of [-1,1])beam([x,2.15+.38*i,s*1.357],[x+.36,2.15,s*1.357],.126,butter)
          }
          for(const [x,h] of [[-2.91,.67],[-2.73,.38],[.421,.58],[.6,.94]]){
            B(x,3.112-h,s*1.318,.138,h,.068,rust);
            B(x+.03,3.1-h*.7,s*1.357,.09,h*.66,.05,oxide)
          }
          for(const x of [-3.319,.986])B(x,1.118,s*1.26,.151,2.037,.166,ink);
          if(searched)return;
          B(-3.397,1.23,s*.63,.072,1.818,1.153,panelColor);
          B(-3.449,1.25,s*.45,.065,1.792,.091,silver)
        });
        if(searched)openRear(-3.387,1.175,1.165,1.9,panelColor);
        B(-1.164,3.129,0,4.493,.101,2.697,metal);
        for(let i=0;i<9;i++)B(-3.11+i*.48,3.23,0,.092,.041,2.44,silver);
        chips(-2.76,3.264,.81,2);chips(.48,3.266,-.69,1.45);
        if(old)for(let i=0;i<7;i++){
          B(-2.64+.28*i,3.271,.9+.11*Math.sin(i*4),.36,.046,.43,moss);
          B(-2.64+.28*i,2.8+.14*Math.sin(i*5),1.354,.148,.42,.085,'#688037')
        }
        return
      }
      for(let i=0;i<8;i++)B(-1.15,1.127,-1.13+i*.322,4.37,.1,.308,cedar);
      side(s=>{
        for(const y of [1.25,1.49])B(-1.16,y,s*1.274,4.4,.194,.13,oak);
        for(const x of [-3.29,-1.93,-.53,.94])B(x,1.132,s*1.334,.107,.653,.124,iron)
      });
      if(searched){
        B(-3.397,.77,0,.127,.475,2.53,cedar);
        for(let i=0;i<4;i++)B(.54-i*.22,1.231,0,.22,.27+.05*(i%2),2.1,i%2?'#648875':'#89a181');
        if(!empty){
          for(let j=0;j<4;j++)B(-1.63,1.233,-.57+.38*j,2.21,.237,.35,metal);
          for(const x of [-2.25,-.86])B(x,1.232,0,.11,.268,1.52,iron)
        }
        side(s=>beam([-.36,1.246,s*.71],[-2.82,1.246,s*.48],.074,sand));
        return
      }
      B(-3.307,1.212,0,.12,.475,2.53,cedar);
      B(-.66,1.217,0,2.83,.394,2.216,'#386260');
      panel(-.66,1.607,2.73,.472,1.058,'#648875',.23);
      panel(-.66,2.067,2.37,.226,.874,'#89a181',.216);
      Q([[-1.42,2.304,.1],[-.91,2.304,.37],[-.551,2.304,.226],[-.94,2.304,-.16]],'#33454a');
      Q([[-.94,2.304,-.16],[-.55,2.304,.226],[-.24,2.304,-.59]],'#465855');
      for(const y of [1.22,1.35])drum(-2.67,y,0,.441,.13,rubber,10);
      drum(-2.67,1.48,0,.242,.025,iron,10);
      for(const x of [-1.54,.21]){
        B(x,2.288,0,.091,.056,1.76,sand);
        side(s=>beam([x,2.316,.863*s],[x,1.181,s*1.372],.072,sand))
      }
    }
    function sign() {
      if(role==='lit')lantern(0,1.026,0);
      B(0,0,0,.129,1.026,.132,oak);
      B(0,.525,.043,.77,.421,.143,oak);
      B(0,.562,.12,.783,.346,.045,honey);
      B(-.036,.691,.156,.435,.077,.041,bark);
      Q([[.058,.587,.183],[.262,.732,.183],[.058,.881,.183]],bark);
    }
    // The two vault openings run along X, with masonry at x ± 1.
    function door() {
      B(0,0,0,1,1.35,.214,bark);
      for(let i=-2;i<=2;i++) B(i*.168,.038,0,.144,1.19,.245,i%2 ? '#b3643e' : cedar);
      for(const x of [-.456,.456]) B(x,0,0,.088,1.278,.33,ink);
      B(0,1.232,0,1,.118,.376,iron);
      B(0,1.289,0,.306,.061,.401,gold);
      for(const y of [.127,.538,1.02]) B(0,y,0,.942,.089,.302,iron);
      for(const side of [-1,1]) {
        const z=side*.174;
        B(0,.436,z,.414,.414,.068,ink);
        B(0,.48,side*.213,.319,.328,.057,gold);
        B(0,.746,side*.235,.299,.062,.042,'#ffe68b');
        B(0,.56,side*.252,.069,.139,.043,bark);
        B(0,.647,side*.252,.121,.085,.046,ink);
        for(const x of [-.357,.357]) B(x,.551,z,.053,.057,.055,slate);
      }
    }
    function gate(open){
      for(const s of [-1,1]){
        B(s*.93,0,0,.86,2.27,1.13,iron);
        for(const d of [-1,1]){
          B(s*.94,.13,d*.59,.66,1.83,.14,slate);
          B(s*.64,.13,d*.65,.16,1.96,.16,ink);
          B(s*1.17,.95,d*.69,.14,.74,.08,coral);
          lantern(s*.98,1.27,d*.78)
        }
      }
      B(0,2.05,0,2.96,.3,1.54,ink);
      B(0,2.35,0,3.12,.16,1.65,slate);
      B(0,2.51,0,3.18,.09,1.69,pearl);
      for(let i=-6;i<=6;i++)B(i*.2,2.12,.77,.2,.16,.04,i%2?gold:ink);
      if(!open){
        B(0,0,0,1,2.08,.27,ink);
        for(let j=0;j<10;j++)B(0,j*.2,0,.94,.161,.32,j===4?coral:iron);
        B(0,.74,.19,.48,.56,.16,ink);
        B(0,.81,.29,.3,.28,.06,gold);
        B(0,1.09,.29,.17,.12,.05,pearl)
      }
      B(0,1.93,.36,.7,.1,.26,open?'#47ffbc':coral)
    }
    function watchpost(){
      for(const s of [-1,1]){
        for(const x of [-.97,.97]){
          B(x,0,s*.97,.25,2.88,.25,iron);
          B(x,0,s*.97,.41,.55,.38,slate);
          beam([x,.36,s*.94],[-x,2.55,s*.94],.128,cedar)
        }
        for(const z of [-1,1])beam([s*.96,.44,z], [s*.96,2.58,-z],.12,oak)
      }
      B(0,2.58,0,2.89,.28,2.89,ink);B(0,2.86,0,2.96,.12,2.96,honey);
      B(0,2.98,0,2.05,.58,2.05,coral);B(0,3.56,0,2,.83,2,'#ffc363');
      for(const s of [-1,1]){
        for(let i=-1;i<=1;i++){
          B(i,3.51,s, .105,.94,.11,ink);B(s,3.51,i,.11,.94,.105,ink);
          B(i*1.38,2.98,s*1.38,.075,.48,.075,iron);
          B(s*1.38,2.98,i*1.38,.075,.48,.075,iron)
        }
        B(0,3.45,s*1.38,2.84,.068,.075,sand);
        B(s*1.38,3.45,0,.075,.068,2.84,sand)
      }
      B(0,4.38,0,2.62,.18,2.62,ink);
      shell([[-1.36,4.56,1.36],[1.36,4.56,1.36],[1.36,4.56,-1.36],[-1.36,4.56,-1.36]],
        [[-.51,5,.51],[.51,5,.51],[.51,5,-.51],[-.51,5,-.51]],teal);
      B(0,5,0,1.1,.12,1.1,pearl);
      pennant(0,5.1,0,1.04,.88)
    }
    function radio(used) {
      const signal=used ? '#34485d' : '#51ffda';
      B(0,0,0,.817,.117,.57,ink);
      B(0,.102,0,.751,.481,.486,slate);
      B(0,.567,0,.804,.076,.544,iron);
      B(-.081,.647,-.035,.325,.121,.074,ink);
      B(-.081,.649,-.035,.213,.055,.089,slate);
      // Two control panels share the same on/off state.
      for(const side of [-1,1]) {
        B(0,.141,side*.254,.662,.377,.068,ink);
        B(-.089*side,.23,side*.292,.361,.214,.045,signal);
        if(!used) B(-.135*side,.359,side*.314,.228,.047,.023,'#d3fff0');
        for(let i=0;i<2;i++) B(.206*side,.219+i*.151,side*.296,.098,.085,.084,i ? honey : slate);
        for(let i=0;i<3;i++) B(.38*side,.191+i*.115,0,.026,.061,.317,ink);
      }
      B(.269,.63,-.111,.14,.117,.137,ink);
      B(.269,.724,-.111,.063,.59,.062,iron);
      B(.269,1.29,-.111,.14,.145,.137,used ? bark : '#ff4635');
      B(.269,1.403,-.111,.109,.053,.109,used ? iron : '#ffb869');
    }
    // A lifted tile keeps its turf, root band and darker, packed underside.
    function cargoBlock() {
      B(0,0,0,1,.14,1,'#885532');
      B(0,.14,0,1,.56,1,'#b77c42');
      B(0,.70,0,1,.10,1,'#755034');
      B(0,.80,0,1,.14,1,'#62943f');
      B(0,.94,0,1,.06,1,'#99c951');
      for (const s of [-1,1]) {
        // Colour patches lie flush on each side so the cube remains square.
        const patch=(a,y,w,h,c)=>{
          const p=[[a,y],[a+w,y],[a+w,y+h],[a,y+h]];
          Q(p.map(([u,v])=>[s*u,v*1.22,s*.5]),c);
          Q(p.map(([u,v])=>[s*.5,v*1.22,-s*u]),c);
        };
        patch(-.34,.58,.12,.13,'#578139');
        patch(-.14,.63,.18,.05,'#62943f');
        patch(.17,.54,.09,.15,'#578139');
        patch(.26,.61,.12,.09,'#62943f');
        patch(-.27,.25,.13,.1,'#925730');
        patch(-.16,.42,.09,.07,'#dd9e5e');
        patch(-.05,.17,.07,.06,'#e1a966');
        patch(.08,.36,.14,.08,'#925730');
        patch(.29,.23,.07,.09,'#d79550');
      }
      for (const [x,z,w,d,c] of [
        [-.32,-.22,.12,.08,'#85b649'],[-.22,-.28,.06,.08,'#badc68'],
        [.13,-.17,.15,.09,'#b1d85d'],[.21,-.24,.07,.08,'#b1d85d'],
        [-.25,.13,.14,.1,'#badc68'],[.05,.21,.09,.06,'#7fb548']
      ]) Q([[x,1,z],[x+w,1,z],[x+w,1,z+d],[x,1,z+d]],c);
    }
    // Instruments on the roof are built around their own axes, so the cups
    // and windsock keep their shape when the camera passes behind the ridge.
    function weatherMast(x,y,z){
      drum(x,y,z,.055,1.63,ink,6);
      for(let i=0;i<3;i++){
        const a=tau*i/3+.32,u=x+.42*Math.cos(a),v=z+.42*Math.sin(a);
        beam([x,y+1.58,z],[u,y+1.58,v],.047,slate);
        cone(u,y+1.5,v,.072,.126,.17,iron,6)
      }
      const hoop=i=>ring(0,0,0,.19-.02*i,8).map(([u,,v])=>[x+.06+.24*i,y+1.15+u-.022*i*i,z+v+.06*i]);
      for(let i=0;i<5;i++)shell(hoop(i),hoop(i+1),i%2?pearl:coral,false)
    }
    // The four specialist stations use the same walkable foundation but
    // have their own roof sections, facade, plant and roof equipment.
    // Side and sign refer to the same world-facing bay on the scaled
    // station shell and its full-size interior. The front panels of the
    // rescue and wind stations are signs and louvres, not glazing.
    function stationBreak(side,u){
      if(role==='weather')return side===2&&u*(kit?-1:1)>0||kit===1&&side===1&&u>0;
      if(role==='relay')return side===2&&u>0||side===3&&u<0;
      if(role==='ice')return side===2&&u<0||side===1&&u>0;
      if(role==='wind')return side===3&&u>0||side===1&&u<0;
      return role==='rescue'&&side===3&&u<0
    }
    function stationFracture(side,u,y,v,w,h){
      const pt=(x,t,d=0)=>side===2?[u+x*w,y+t*h,v+d]:[(side===1?1:-1)*(v+d),y+t*h,u+x*w];
      Q([pt(-.5,0),pt(.5,0),pt(.5,1),pt(-.5,1)],'#1c3043');
      Q([pt(-.5,0,.01),pt(-.14,0,.01),pt(-.04,.35,.01),pt(-.5,.68,.01)],'#6394aa');
      Q([pt(-.5,1,.01),pt(.5,1,.01),pt(.5,.62,.01),pt(.14,.88,.01),pt(-.2,.79,.01)],'#99c8de');
      for(const [a,b,k] of [[-.16,.06,.24],[.12,.32,.4],[.3,.49,.61]]){
        Q([pt(a,0,.02),pt(b,0,.02),pt(b-.06,k,.02)],'#90c5d7');
        Q([pt(a,0,.025),pt(a+.086,0,.025),pt(b-.06,k,.025)],'#e3fdff')
      }
      beam(pt(-.48,.55,.036),pt(.46,.43,.036),.043,iron);
      beam(pt(-.46,.009,.044),pt(.37,.056,.044),.079,'#d5ebfc');
      for(const i of [-.31,-.22,.36]){
        const l=i>0?.19:i<-.26?.28:.12;
        cone(...pt(i,-l,.062),.004,.036,l*h,'#aed8ee',5)
      }
    }
    function polarModule(){
      B(0,.24,-.1,3.13,.38,2.87,iron);
      B(0,.62,-.16,2.88,1.64,2.45,accent);
      for(const s of [-1,1]){
        const x=s*1.45;
        B(x,.75,-.16,.08,.22,2.5,ink);
        for(const z of [-1.36,-.16,1.04]){
          B(x,.62,z,.15,1.7,.11,slate);
          for(const y of [.7,1.99])B(x,y,z,.18,.14,.17,gold)
        }
        for(const z of [-.77,.44]){
          B(x,1.18,z,.09,.76,.91,ink);
          if(stationBreak(s>0?1:3,z)){
            stationFracture(s>0?1:3,z,1.26,1.53,.81,.6);
            B(x,1.12,z,.24,.12,.99,pearl);
            continue
          }
          B(x,1.26,z,.12,.6,.81,role==='ice'?'#81dbea':'#ffc870');
          B(x,1.48,z,.14,.36,.81,role==='ice'?'#c3ffff':butter);
          B(x,1.19,z,.16,.75,.067,iron);B(x,1.12,z,.24,.12,.99,pearl)
        }
        B(1*s,1.08,1.08,.67,.78,.12,ink);
        if(role==='rescue'){
          B(s,1.13,1.17,.59,.67,.07,pearl);
          B(s,1.38,1.23,.46,.17,.046,cherry);B(s,1.22,1.23,.17,.49,.046,cherry)
        }else if(role==='wind'){
          for(let j=0;j<5;j++)B(s,1.15+j*.14,1.17,.58,.07,.14,slate)
        }else if(stationBreak(2,s)){
          stationFracture(2,s,1.17,1.2,.56,.6)
        }else{
          B(s,1.17,1.17,.56,.6,.07,'#feb454');
          B(s,1.37,1.21,.56,.4,.041,butter);
          B(s,1.17,1.23,.06,.62,.08,iron)
        }
        B(s*.49,.62,1.16,.12,1.55,.19,iron);
        B(s*.87,.63,1.25,.49,.29,.35,kit===1?cedar:slate);
        B(s*.87,.92,1.25,.52,.07,.39,pearl)
      }
      B(0,.62,1.12,.94,1.5,.17,ink);B(0,.63,1.22,.75,1.33,.075,role==='wind'?teal:coral);
      B(0,1.38,1.28,.55,.42,.07,'#90dcea');B(.22,1.05,1.29,.16,.06,.07,gold);
      B(0,2.05,1.26,1.28,.11,.55,ink);B(0,2.16,1.26,1.31,.09,.55,pearl);
      for(let i=0;i<3;i++)B(0,.2*i,1.69-.145*i,1.05,.2,.22,i===1?gold:slate);
      lantern(-.49,1.47,1.39);
      if(role==='ice'){
        // Barrel vault with transverse steel ribs and a glazed end cap.
        const arc=(z,r)=>Array.from({length:13},(_,i)=>[1.57*r*Math.cos(i*tau/24),2.24+1.19*r*Math.sin(i*tau/24),z]);
        shell(arc(-1.51,1),arc(1.18,1),['#b8d8f0','#e8f6ff',pearl,'#e2f5ff']);
        for(const z of [-1.52,-.62,.28,1.16])shell(arc(z,1.034),arc(z+.069,1.034),accent,false);
        porthole(0,2.74,1.21,.32,1);
        for(const x of [-.6,.6])drum(x,2.9,-.87,.18,.7,iron);
      }else if(role==='wind'){
        // High western edge of a single-pitch metal roof.
        const panel=(z)=>[[-1.56,2.24,z],[-1.56,3.24,z],[1.56,2.4,z],[1.56,2.24,z]];
        shell(panel(-1.56),panel(1.21),iron);
        for(let i=0;i<11;i++){
          const z=-1.56+i*.25;
          beam([-1.61,3.27,z],[1.61,2.42,z],.245,i%4?pearl:'#a5becf')
        }
        const x=-.76+.22*kit;
        drum(x,2.9,-.32,.12,1.94,slate);drum(x,4.62,-.32,.14,.22,coral);
        for(let i=0;i<3;i++){
          const a=i*tau/3+kit*.41,pt=r=>[x+Math.sin(a)*r,4.78+Math.cos(a)*r,-.16];
          beam(pt(0),pt(.94),.132,pearl);beam(pt(.94),pt(1.16),.12,coral)
        }
        disk(x,4.78,-.05,.18,iron)
      }else{
        B(0,2.26,-.16,3.2,.21,2.87,ink);
        B(0,2.47,-.16,3.21,.17,2.89,'#dfedfb');
        if(role==='relay'){
          // Mount the dish from the surface radar on the roof platform.
          brokenSkylight(.76,2.65,.19,.85,1.25,1);
          const out=g,dx=kit*.24-.5;
          g={
            box(x,y,z,w,h,d,c){out.box(dx+x,2.64+y,z-.35,w,h,d,c)},
            face(points,c){out.face(points.map(([x,y,z])=>[dx+x,2.64+y,z-.35]),c)}
          };
          antenna();g=out;
          for(const x of [-1.46,1.46]){
            for(const z of [-1.46,-.24,1.04])B(x,2.64,z,.067,.37,.067,iron);
            B(x,3,-.21,.08,.08,2.55,gold)
          }
        }else{
          B(0,2.64,-.16,2.66,.26,2.28,teal);B(0,2.9,-.16,2.75,.13,2.36,pearl);
          B(0,3.03,-.16,1.68,.046,.54,cherry);B(0,3.03,-.16,.54,.046,1.68,cherry);
          weatherMast(-1.11,2.96,-.88)
        }
      }
      // Different field kits are legible from the approach to the door.
      if(kit===1){
        for(const x of [-1.19,-.82]){
          drum(x,.65,1.33,.184,.91,teal);drum(x,1.23,1.33,.19,.12,pearl);drum(x,1.56,1.33,.078,.096,gold)
        }
        pennant(1.44,1.93,.91,1.68,.89,coral)
      }else if(kit===2){
        for(const x of [.87,1.33])B(x,.54,1.29,.088,2.45,.085,iron);
        for(let i=0;i<9;i++)B(1.1,.7+i*.27,1.3,.5,.074,.091,gold);
        B(-1.39,1.94,.86,.15,1.31,.15,ink);drum(-1.39,3.25,.86,.14,.29,coral)
      }
    }
    // Raised survey cabin. The coastal version has a loading gantry, a
    // tiled roof and a net loft instead of the alpine snow cap and mast.
    function fieldHouse(snow){
      if(snow&&role!=='weather')return polarModule();
      const trim=snow?'#ab352b':'#235777',paint=snow?'#ef5932':'#299999';
      const roof=snow?'#963340':'#1c536b';
      for(const x of [-1.26,0,1.26])for(const z of [-1.1,1.02]){
        B(x,0,z,.24,.46,.24,iron);
        B(x,0,z,.35,.12,.34,slate)
      }
      B(0,.34,0,3.1,.18,2.8,ink);B(0,.52,0,3.04,.1,2.76,sand);
      B(0,.62,-.18,2.85,1.64,2.24,paint);
      for(const s of [-1,1]){
        const x=1.43*s;
        B(x,1.72,-.18,.05,.24,2.24,butter);
        B(x,.64,-.18,.08,.14,2.31,trim);
        for(const z of [-1.26,.91])B(x,.6,z,.12,1.67,.14,trim);
        for(const z of [-.64,.23]){
          B(x,1.05,z,.086,.84,.78,ink);
          if(snow&&stationBreak(s>0?1:3,z)){
            stationFracture(s>0?1:3,z,1.14,1.51,.63,.65);
            B(x,1.01,z,.23,.093,.91,pearl);
            continue
          }
          B(x,1.14,z,.12,.65,.63,'#ffbd57');
          B(x,1.32,z,.143,.47,.55,'#ffeb96');
          B(x,1.08,z,.167,.75,.065,trim);
          B(x,1.01,z,.23,.093,.91,pearl)
        }
        // Snow hangs irregularly past the edge of the corrugated roof.
        const panel=(u,v,a,b,h,col)=>{
          const pt=(d,z)=>[s*d,3.56-.81*d+h,z];
          Q([pt(u,a),pt(v,a),pt(v,b),pt(u,b)],col)
        };
        panel(0,1.68,-1.57,1.24,0,roof);
        for(let i=0;i<10;i++){
          const a=-1.57+i*.281,edge=1.58-.12*((i*7+(s+1))%4);
          panel(.025,snow?edge:1.67,a,a+.282,.075,snow?(i%3?'#e6f5ff':'#c7ddf5'):(i%3?'#337891':'#408fad'));
          if(snow&&i%3===0)cone(1.64*s,1.95,a,.012,.061,.27,'#c8e9ff',5);
          if(!snow)beam([0,3.62,a],[s*1.67,2.27,a],.062,teal)
        }
        for(const z of [-1.56,1.24]){
          beam([0,3.56,z],[1.69*s,2.2,z],.155,roof);
          if(snow)beam([0,3.65,z],[1.51*s,2.43,z],.106,pearl)
        }
        B(1.63*s,2.14,-.16,.12,.16,2.9,ink);
        B(.99*s,1.02,.97,.64,.87,.13,ink);
        if(snow&&stationBreak(2,s))stationFracture(2,.99*s,1.14,1.08,.5,.65);
        else{
          B(.99*s,1.14,1.05,.5,.65,.06,'#ffde77');
          B(.99*s,1.12,1.11,.055,.73,.072,trim);
          B(.99*s,1.44,1.11,.53,.055,.073,trim)
        }
        B(.99*s,.95,1.04,.78,.12,.31,snow?pearl:cedar);
        B(1.37*s,.62,1.34,.091,.59,.093,iron);
        B(.98*s,1.14,1.34,.89,.071,.088,sand);
        B(.58*s,.61,1.34,.085,.56,.088,iron)
      }
      for(const z of [-1.31,.95]){
        Q([[-1.44,2.23,z],[1.44,2.23,z],[0,3.52,z]],trim);
        B(0,2.1,z,2.91,.16,.15,butter);
        porthole(0,2.64,z+(z>0?.08:-.08),.293,z>0?1:-1)
      }
      B(0,3.56,-.16,.18,.15,2.91,snow?pearl:slate);
      B(0,.62,1,.93,1.46,.22,ink);B(0,.64,1.14,.71,1.29,.076,snow?teal:cedar);
      B(0,1.26,1.19,.44,.46,.07,'#89e0ea');B(.23,.99,1.21,.084,.105,.06,gold);
      for(let j=0;j<3;j++)B(0,.18*j,1.74-.155*j,1.04,.18,.24,j===1?oak:cedar);
      lantern(.51,1.63,1.18);
      if(snow){
        weatherMast(.38,3.25,-.56);
        if(kit===1)pennant(-.11,3.62,.64,1.25,.87,teal);
        if(kit===2)for(const x of [-.85,-.4])drum(x,2.61,.56,.125,1.51,iron);
        drum(-1.08,2.48,-.7,.135,1.16,iron);
        drum(-1.08,3.55,-.7,.203,.13,ink);
        B(-1.26,.1,1.49,.47,.4,.33,coral)
      }else{
        B(1.34,0,1.53,.17,3.26,.17,oak);
        beam([1.34,2.34,1.53],[.64,3.16,1.53],.13,honey);
        B(.86,3.1,1.53,1.6,.18,.18,cedar);
        drum(.21,2.15,1.53,.038,1,ink,6);
        lantern(.21,1.74,1.53);
        pennant(-1.02,2.64,-.53,1.5,.86,coral)
      }
    }
    // Local u follows a wall and v points outwards. The windows can be
    // reversed to show the same frames from the aisle in a cutaway.
    function wallPlane(side,r,inside=false,depth=1){
      const sign=side===0||side===3?-1:1;
      function point(u,y,v){
        const a=sign*(r+(inside?-v:v)*depth);
        return side%2?[a,y,u]:[u,y,a]
      }
      const panel=(u,y,v,w,h,t,col)=>B(...point(u,y,v),side%2?t*depth:w,h,side%2?w:t*depth,col);
      panel.point=point;
      return panel
    }
    // Use the window's inward normal even when the camera cuts away the
    // wall. Large pieces stay by the sill, small splinters fly further.
    // A low windblown ridge piles up at the sill, then fans into a
    // broken lip. Keep the whole pile on the floor beside the stairwell.
    function snowPile(face,u,width,seed,loft){
      const wind=Iso.hash(seed,3,97)-.5;
      const scale=.66+.35*Iso.hash(seed,7,13);
      const pt=(x,y,z)=>{
        const a=u+Math.max(-.5,Math.min(.5,x+wind*(z-.72)*.48))*width;
        return face.point(loft?Math.sign(u)*Math.max(World.flight.half+.061,a*Math.sign(u)):a,y,z)
      };
      const colors=['#e9f7ff','#f9fdff','#d2e9fa','#accce6'];
      let last;
      for(let i=0;i<=12;i++){
        const a=(i-6)/6,f=Math.sqrt(1-a*a),k=Iso.hash(i,seed,923);
        const h=(.065+f*(.21+.16*k))*scale,len=.23+f*(.52+k*.59)*scale;
        const row=[pt(a*.45,.049,.45),pt(a*.46,h,.592),pt(a*.49,h*.65,.59+len*.45),
          pt(a*.5,.074,.61+len*.92),pt(a*.49,.028,.65+len)];
        if(last)for(let j=0;j<4;j++)
          Q([last[j],row[j],row[j+1],last[j+1]],colors[j]);
        last=row;
        if(k>.47&&i>0&&i<12){
          const z=.66+len+.12*Iso.hash(seed,i,53);
          Q([pt(a*.45-.058,.038,z),pt(a*.45,.065,z-.09),pt(a*.45+.096,.038,z+.051),
            pt(a*.45,.036,z+.131)],'#e3f4ff')
        }
      }
    }
    function glassFall(face,u,width,seed,loft=false,winter=false){
      if(winter)snowPile(face,u,width,seed,loft);
      for(let i=0;i<13;i++){
        const n=Iso.hash(i,seed,34),k=Iso.hash(i,seed,13);
        const x=u+(n-.5)*width*(winter?.72:i<6?.73:.88),z=winter?1.21+.5*k+.35*n:.81+.52*k+(i<6?0:.78*n);
        const r=(i<6?.122:.052)+.092*Iso.hash(i,seed,12);
        if(loft&&Math.abs(x)<World.flight.half+1.4*r&&z<World.flight.front+1.4*r)continue;
        const a=6.28*k,c=Math.cos(a)*r,s=Math.sin(a)*r;
        const pt=(dx,dz,h)=>face.point(x+dx*c-dz*s,h,z+dz*c+dx*s);
        Q([pt(-1,-.62,.041),pt(.72,-.8,.041),pt(.35,1.23,.041)],'#376174');
        Q([pt(-1,-.62,.052),pt(.74,-.8,.052),pt(.35,.99,.087)],winter?i%3?'#59a7bd':'#386888':i%3?'#85c7ca':'#64a4b5');
        Q([pt(-1,-.62,.061),pt(-.34,-.38,.068),pt(.35,.99,.097)],'#effff2')
      }
    }
    // Shards, boards and remaining muntins use the same local wall axes
    // from both sides of a cutaway. The original wall stays solid.
    function casement(p,u,y,width,frame,inside=false,shade=false,wear){
      const broken=wear==='broken'||wear==='boards';
      p(u,y,.39,width+.2,1.44,.18,frame);
      p(u,y+.11,.5,width,1.2,.09,ink);
      if(broken){
        const half=width/2-.079,flip=wear==='boards'?-1:1;
        const at=(a,b,v=.616)=>p.point(u+flip*a*half,y+b,v);
        p(u,y+.17,.557,2*half,1.09,.077,inside?'#30495a':'#182434');
        p(u-flip*half*.5,y+.2,.597,half,.61,.032,'#4f7580');
        p(u,y+.91,.597,half*2,.29,.032,'#86a9ae');
        for(const [a,b,h] of [[0,.32,.54],[.32,.48,.31],[.71,1,.62]]){
          Q([at(a,.2),at(b,.2),at(b-.05,h)],'#87bac0');
          Q([at(a,.2,.62),at(a+.07,.2,.62),at(b-.05,h,.62)],'#def2d8')
        }
        Q([at(.02,.82),at(.51,.82),at(.15,.6)],'#7a9ba7');
        Q([at(.42,1.18),at(.13,.92),at(.83,.92)],'#263745');
        beam(at(-.84,.77),at(-.53,.55),.047,ink);
        beam(at(-.53,.55),at(-.7,.19),.045,ink);
        beam(at(-.53,.55),at(-.09,.42),.049,'#c4e1d6');
        p(u,y+.48,.64,.09,.77,.08,frame);
        if(wear==='boards'){
          for(const [lo,hi] of [[.14,.63],[.84,.66]]){
            beam(at(-1.18,lo,.77),at(1.18,hi,.77),.174,'#784737');
            beam(at(-1.18,lo+.064,.828),at(1.18,hi+.064,.828),.079,'#c38b57');
            for(const s of [-1,1])p(u+s*half,y+(s>0?lo:hi),.865,.064,.061,.04,ink)
          }
        }
      }else{
        p(u,y+.2,.56,width-.16,1,.07,inside?'#7cb9d9':wear?'#45616c':'#ffad51');
        p(u,y+.49,.6,width-.16,.71,.055,inside?'#c4efff':wear?'#8dafb2':'#ffea98');
        p(u,y+.14,.64,.085,1.12,.075,frame)
      }
      p(u,y+.85,.64,width-.12,.087,.08,frame);
      p(u,y-.06,.54,width+.39,.15,.46,inside?cedar:wear?'#b6ad91':pearl);
      p(u,y+1.4,.47,width+.32,.12,.29,frame);
      if(shade)for(const s of [-1,1]){
        const a=u+s*(width/2+.31);
        p(a,y+.03,.43,.34,1.32,.14,shade);
        for(const j of [.17,1.08])p(a,y+j,.515,.32,.08,.05,frame)
      }
    }
    // Staggered fans of leaves follow a branching stem, with the longest
    // strands by the masonry corner and short runners hanging from the eave.
    function ivy(p,u,y,dir,height,spread,seed){
      const leaf=(x,h,v,r,tint)=>{
        const pt=(a,b,d=0)=>p.point(x+r*a,h+r*b,v+d);
        Q([pt(-1,.22),pt(-.22,.8),pt(.94,.45),pt(.73,-.37),pt(.04,-1),pt(-.71,-.47)],'#234d38');
        Q([pt(-.93,.22,.022),pt(-.22,.86,.026),pt(.85,.47,.024),pt(.17,-.5,.04)],tint);
        Q([pt(-.77,.37,.037),pt(-.18,.88,.039),pt(.11,.47,.042)],'#a3bc50')
      };
      for(let j=0;j<5;j++){
        const x=u+dir*spread*j/4;
        const length=height*(1-.152*j)*(.78+.22*Iso.hash(seed,j,70));
        const n=Math.ceil(length/.243);
        let a=x,b=y;
        for(let i=0;i<n;i++){
          const k=Iso.hash(i,j,seed),h=y-length*(i+1)/n;
          const c=x+dir*(.19*Math.sin(i*.76+j)+.18*(k-.5)),v=.75+.038*j;
          Q([p.point(a-.043,b,v),p.point(a+.043,b,v),p.point(c+.033,h,v),p.point(c-.033,h,v)],'#364b2e');
          const r=(.153+.134*k)*(1-.43*i/n);
          leaf(c+(i%2?.1:-.1),h+.119,v+.038,r,k>.62?'#719636':k>.26?'#487e39':'#34623b');
          if(i<3||k>.75)leaf(c+(i%2?-.17:.17),h+.21,v+.114,r*.81,'#648c38');
          a=c;b=h
        }
      }
    }
    function arcade(style,side,width,type,wear,open){
      const p=wallPlane(side,0),q=wallPlane(side,0,true);
      const clinic=style==='clinic',hall=style==='seats';
      const band=clinic?'#228c81':hall?'#256280':style==='polar'?'#b6432b':'#924036';
      if(type==='gate'){
        p(0,3.25,0,width+.7,.35,1.5,ink);
        p(0,3.6,0,width+.77,.14,1.62,gold);
        p(0,3.74,0,width+.5,.32,1.4,band);
        p(0,3.81,0,1.65,1.53,1.48,pearl);
        if(clinic){
          p(0,4.36,.78,1.09,.36,.12,cherry);p(0,4,.78,.36,1.1,.12,cherry)
        }else{
          p(0,3.96,.78,1.28,1.2,.1,band);
          p(0,4.12,.85,.89,.88,.09,pearl);
          p(.13,4.52,.92,.33,.095,.08,ink);p(0,4.52,.92,.09,.34,.08,ink)
        }
        for(const s of [-1,1]){
          p(s*(width/2+.18),0,.22,.37,3.55,1.1,band);
          p(s*(width/2+.18),2.24,.83,.34,.5,.23,butter)
        }
        return
      }
      p(0,0,0,width,.36,.93,iron);
      p(0,.36,0,width,.14,1,band);
      if(open&&(wear==='broken'||wear==='boards')){
        const polar=style==='polar';
        const seed=side+(wear==='boards'?6:0)+Number(parts[7]||0);
        glassFall(q,0,Math.min(width-(polar?1.9:.82),2.12),seed,false,polar)
      }
      if(type==='low')return;
      p(0,.5,0,width,2.7,.75,clinic?'#deeee4':style==='polar'?'#e89656':'#edc593');
      for(const face of [p,q]){
        casement(face,0,1,width-.82,band,face===q,false,wear);
        face(0,2.74,.4,width,.2,.18,band)
      }
      p(-width/2,.4,0,.26,2.89,1,band);
      p(0,3.04,0,width,.21,1.24,ink);p(0,3.25,0,width,.15,1.41,pearl);
      p(0,3.4,0,width,.26,1.24,band);
      p(0,3.66,0,width,.09,.94,slate);
      if(wear==='ivy'&&!open)ivy(p,-width*.41,3.36,1,3.21,width*.57,side+4)
    }
    // Missing glazing over the machine halls leaves the steel trusses
    // visible below the remaining triangles of dirty glass.
    function brokenSkylight(x,y,z,w,d,flip){
      const at=(u,v,h=0)=>[x+u*w*flip,y+h,z+d*v];
      B(x,y,z,w,.02,d,'#202e39');
      for(const v of [-.26,.19])B(x,y+.02,z+d*v,w,.054,.092,'#80533c');
      beam(at(-.44,-.46,.053),at(.43,.41,.053),.059,iron);
      for(const s of [-1,1]){
        Q([at(-.49*s,-.5*s,.11),at(.49*s,-.5*s,.11),at(-.49*s,-.23*s,.11)],'#749ba3');
        Q([at(-.49*s,-.25*s,.11),at(-.14*s,-.39*s,.11),at(-.49*s,.06*s,.11)],'#b5d8d4');
        B(x+s*w/2,y,z,.059,.147,d,'#754432')
      }
    }
    function streetHouse(w,style,mask,flag,floors,wear,phase){
      const d=w-1,inside=!floors,snow=!inside&&flag,clinic=style==='clinic';
      const cabin=inside&&style==='largeCabin'?World.cabinRoom:null;
      const industrial=['engine','barracks','timber'].includes(style);
      const flat=industrial||clinic;
      const tones={
        lodge:['#c65c3e','#763947','#e99954'],cafe:['#bd4837','#733744','#f1bd70'],
        books:['#467e97','#273e64','#9ac9be'],clinic:['#329b91','#285266','#e4f3df'],
        shop:['#269887','#174e5b','#ffe1a4'],nets:['#307f93','#1e405e','#69bdaf'],
        timber:['#96704c','#583d42','#ce8044'],barracks:['#537575','#2f4450','#8eac95'],
        engine:['#416889','#283e59','#92b4bd']
      };
      const [color,trim,plaster]=tones[style]||tones.lodge;
      const winter=winterFinish(wear),faded=wear==='salt'||wear==='frost';
      const ruin=wear==='ruin'||wear==='collapse',storm=wear==='storm'||wear==='blizzard'||ruin;
      const green=!winter&&(wear==='ivy'||ruin),wind=phase%2?1:-1;
      const tile=wear?Iso.shade(color,faded?.87:.72,21):color;
      const paint=wear?Iso.shade(plaster,faded?.84:.74,19):plaster;
      const wood=industrial?iron:bark,wall=snow&&!clinic&&!industrial?cedar:paint;
      const roofY=2.92+(floors===2?2.42:0),rise=industrial?1.35:1.95;
      const ridge=roofY+rise,eave=d+.74,span=w+.73;
      function pane(side,s,upper){
        if(!wear)return;
        const exposed=s===(side%2?1:wind),roll=Iso.hash(side,s,phase+(upper?79:22));
        if(winter){
          const gust=upper?-wind:wind;
          if(side===2&&s===gust)return ruin?'boards':'broken';
          if(side===0&&s===-gust)return 'broken';
          if((!faded&&side===(gust>0?3:1)&&s===1)||(ruin&&side%2&&roll<.43))return 'broken';
          return
        }
        if(faded)return roll<.51?'salt':undefined;
        if(wear==='boards'&&exposed)return 'boards';
        if(ruin&&side===2&&!upper&&!exposed)return 'boards';
        if((storm&&exposed)||roll<(green?.28:.18))return 'broken';
        return 'salt'
      }
      for(let side=0;side<4;side++){
        const long=side%2===0,r=long?d:w,len=long?w:d;
        // Keep the same window and trim layout on the cabin's thinner
        // walls. Only their relief changes, never the length of a panel.
        const frame=wallPlane(side,r,inside),face=cabin?wallPlane(side,r,true,cabinBeam):frame;
        const door=side===2&&(!inside||flag),low=inside&&!(mask&(1<<side));
        const gap=cabin?.door??1.5;
        const spans=door?[[-(len+gap)/2,len-gap],[(len+gap)/2,len-gap]]:[[0,len*2]];
        for(const [u,width] of spans){
          frame(u,0,0,width,.29,cabin?.wall??.92,ink);
          frame(u,.29,0,width,.16,cabin?cabinBeam:.96,wood);
          if(low){
            face(u,.45,0,width,.06,.72,cedar);
            face(u,.51,.26,width,.025,.075,honey);
            for(let j=1;j<width/2;j++)face(u-width/2+j*2,.515,0,.046,.024,.7,oak);
            continue
          }
          const h=inside?2.72:roofY;
          frame(u,.45,0,width,h-.45,cabin?.wall??.74,inside?clinic?'#d9efe5':'#ffe1b0':wall);
          for(let j=0;j<(inside?3:6);j++)
            face(u,.46+j*(inside?.18:.36),cabin?.43:.38,width,inside?.16:.05,.062,inside?j%2?wood:oak:Iso.shade(wall,.78));
          face(u,inside?.98:.68,.42,width,.09,.16,inside?cedar:trim);
          frame(u,h-.23,0,width,.21,cabin?cabinBeam:.94,wood);
          face(u,h-.06,0,width,.08,1,inside?oak:pearl);
          if(inside){
            face(u,h+.02,0,width,.06,.75,cedar);
            face(u,h+.08,.28,width,.026,.08,honey)
          }
        }
        if(!low&&(inside||!door)){
          if(!inside&&side%2&&!flat){
            const s=side===1?1:-1;
            Q([[s*(r+.36),roofY-.05,-eave],[s*(r+.36),ridge,0],[s*(r+.36),roofY-.05,eave]],trim);
            face(0,roofY+.14,.41,.16,rise-.21,.14,pearl);
            for(const j of [-1,1])face(j*1.02,roofY+.12,.41,.12,(rise-.11)*(1-1.02/eave),.13,cedar)
          }
          if(!door)face(0,.35,.38,.22,(inside?2.68:roofY)-.35,.26,wood);
        }
        for(const s of [-1,1]){
          // The upstairs windows line up with the facade below, even
          // though the interior wall on this floor has no doorway.
          const front=door||wear&&side===2;
          const u=s*(front?(len+gap)/2:len*.53);
          const width=front?Math.min(2,len-gap-.92):Math.min(1.89,len*.46);
          const glass=pane(side,s,inside&&!flag);
          if(inside&&(glass==='broken'||glass==='boards'))
            glassFall(face,u,width,phase*16+side*2+s+flag*8,!flag&&side===0,winter);
          if(low)continue;
          if(door)face((gap+.13)*s,0,0,.26,2.77,1,wood);
          casement(face,u,inside?1.09:.94,width,wood,inside,!inside&&!industrial&&len>=4?tile:false,glass);
          if(!inside&&floors===2)casement(face,u,3.27,width,trim,false,false,pane(side,s,true));
          if(!inside&&snow){
            face(u,2.47,.54,width+.42,.13,.42,'#e5f7ff');
            if(glass||floors===2&&pane(side,s,true)){
              const y=glass?.98:3.31;
              face(u,y,.71,width+.13,.102,.27,'#e2f3ff');
              for(const j of [-.34,-.25,.39]){
                const h=.22+.31*Iso.hash(side,Math.floor(j*100),phase);
                cone(...face.point(u+j*width,y-h,.78),.01,.078,h,'#aed8ee',5)
              }
            }
          }
          else if(!inside&&door&&!industrial){
            if(!wear||faded)planter(u,.6,d+.73,width+.04,style==='shop'?gold:coral);
            else{
              face(u,.57,.714,width,.18,.31,'#744333');
              face(u,.745,.72,width,.051,.31,'#45372b');
              for(let i=0;i<8;i++){
                const a=u+width*(i-3.5)*.112,k=Iso.hash(i,s,phase);
                beam(face.point(a,.78,.81),face.point(a+k*.27-.14,.85+k*.32,.91),.081,
                  green?i%2?'#608e3b':'#8da444':i%2?'#947335':'#ae8d4c')
              }
            }
          }
          if(!inside&&wear){
            // Exposed bricks at the base and streaks under the drip edge.
            for(let i=0;i<6;i++){
              const k=Iso.hash(side*9+i,s,phase);
              const a=s*(len-.39-k*.94);
              const h=.19+.68*k;
              face(a,roofY-.13-h,.444,.082+.069*k,h,.024,industrial?'#815039':'#847551');
              face(a,.48+i%3*.131,.431,.31,.115,.048,i%2?'#97644c':'#785448')
            }
            if(door?s!==wind:side!==2&&s===wind){
              const a=s*(len-.57),point=(t,h)=>face.point(a+t*s,h,.478);
              beam(point(0,2.71),point(-.31,2.38),.058,bark);
              beam(point(-.31,2.38),point(-.16,2.21),.052,bark);
              beam(point(-.16,2.21),point(-.28,1.81),.048,bark)
            }
          }
        }
        if(low)continue;
        if(!inside&&green){
          // Wrap two adjacent planes around the same corner. The darkest
          // foliage stays away from the front door and its two lanterns.
          const end=side%2?(side===1?wind:-wind):side===2?wind:-wind;
          ivy(face,end*(len-.06),roofY+.108,-end,roofY-.14,Math.min(len*.52,2.6),phase+side*11)
        }
        if(inside){
          if(!door){
            face(0,1.43,.57,.46,.7,.33,wood);
            face(0,1.55,.65,.47,.42,.35,'#ffe28c');
            face(0,2.12,.61,.59,.1,.45,iron)
          }
        }else if(floors===2){
          face(0,2.73,0,len*2,.2,1.05,trim);face(0,2.93,0,len*2,.094,1.12,pearl);
          face(0,3,0,2.98,2.25,.73,paint);
          if(long)casement(face,0,3.25,1.76,wood,false,false,wear&&!winter?'salt':undefined)
        }
      }
      for(const s of [-1,1])for(const t of [-1,1]){
        const high=!inside||mask&((s>0?2:8)|(t>0?4:1)),h=high?(inside?2.75:roofY):.5;
        function post(y,size,height,color){
          const a=cabin?.post??size;
          B(w*s,y,d*t,a,height,a,color)
        }
        post(0,.81,h,wood);post(0,.96,.35,iron);
        post(h-.15,.95,.2,trim);post(h+.05,.88,.09,inside?honey:pearl);
        if(high)post(.55,.86,.13,industrial?slate:cedar)
      }
      if(inside){
        if(cabin)cabinDesk(1-d);
        return
      }
      if(flat){
        // Service roofs carry a raised skylight, exhaust ducts and perimeter
        // flashing. Barracks have a signal flag, dispensaries a landing cross.
        const cap=snow?'#e7f5ff':wear?'#738384':'#8197a3';
        B(0,roofY,0,span*2,.22,eave*2,trim);
        B(0,roofY+.22,0,span*2-.16,.13,eave*2-.16,cap);
        for(const s of [-1,1]){
          B(0,roofY+.34,s*d,2*w+.26,.18,.2,tile);
          B(s*w,roofY+.34,0,.25,.18,2*d,tile);
          for(let i=-1;i<=1;i++)B(s*(w-.61),roofY+.35,i*.65,.91,.29,.48,slate)
        }
        B(0,roofY+.35,0,1.47*w,.61,1.29*d,tile);
        B(0,roofY+.96,0,1.5*w,.16,1.34*d,trim);
        B(0,roofY+1.12,0,1.5*w,.11,1.34*d,snow||clinic?'#edfaff':slate);
        if(wear){
          for(const s of [-1,1])for(let i=0;i<16;i++){
            const f=Iso.hash(i,s,phase),r=Iso.hash(s,i,w);
            const x=s*(w-.32-i*.061),z=s*(d-.33-.79*f);
            B(x,roofY+.35,z,.31+r*.48,.026,.15+.21*f,winter?r<.53?'#93a5b4':'#bcd6e4':r<.31?'#495b58':r<.63?'#6c783f':'#8e5c40');
            B(-s*w*.61+r,roofY+1.23,z*.6,.48,.026,.24,winter?r<.46?'#60768a':'#b5cfde':r<.49?'#915536':'#516063')
          }
        }
        if(clinic){
          B(0,roofY+1.23,0,2.64,.08,.82,cherry);B(0,roofY+1.23,0,.82,.08,2.64,cherry);
          B(0,roofY-.34,d+.65,2.97,.9,.35,teal);
          B(0,roofY-.02,d+.84,.77,.26,.1,pearl);B(0,roofY-.28,d+.84,.26,.77,.1,pearl)
        }else{
          for(let i=-2;i<=2;i++){
            const x=i*w*.236;
            B(x,roofY+1.23,0,w*.22,.075,d*.76,iron);
            if(wear&&(i===wind||storm&&i===0||ruin&&i===-wind*2))
              brokenSkylight(x,roofY+1.31,0,w*.19,d*.69,wind);
            else{
              B(x,roofY+1.31,0,w*.19,.033,d*.69,wear?'#69939e':'#82bdd2');
              B(x,roofY+1.35,-d*.19,w*.19,.013,d*.14,wear?'#9cb5b4':'#b2e6f2')
            }
            B(x,roofY+.51,d*.65,w*.19,.32,.1,wear?'#455662':butter)
          }
          for(const i of [0,1]){
            const x=w*.59-.61*i,z=-d*.49;
            drum(x,roofY+1.2,z,.22,1.24-i*.51,iron);drum(x,roofY+2.38-i*.51,z,.29,.15,ink);
            drum(x,roofY+1.49,z,.23,.15,coral)
          }
        }
        if(style==='barracks')pennant(-w*.68,roofY+1,-.58,2.3,1.31);
      }else pitchedRoof();
      function pitchedRoof(){
        // Horizontal courses overlap down each pitched roof. Snow is a
        // continuous cap with short overhangs, exposing the dark fascia.
        const top=snow?'#e6f5ff':tile;
        for(const s of [-1,1]){
          const slope=(x,v,h=0)=>[x,ridge-rise*v/eave+h,s*v];
          const n=snow?(storm?6:4):7;
          // Omit sections of tile courses over a sunken loft. The edges
          // of each course, battens and rafters have separate depths.
          const breach=storm&&(s===1||ruin);
          const center=(s===1?wind:-wind)*w*(s===1?.59:.49);
          const scale=(ruin?1.12:.89)*(s===1?1:.73)*w/4;
          const pattern=(phase+w+(ruin?1:0)+(s<0?2:0))%4;
          const missing=breach&&[
            [[-.76,.26],[-1,.62],[-.55,.93],[-.19,.55],null],
            [null,[-.6,.16],[-.86,.43],[-.51,1],[.11,.88]],
            [[-.49,.21],[-1,.66],[-.95,.93],[-.41,.82],[-.59,.05]],
            [null,[.18,.82],[-.62,.95],[-.97,.5],[-.41,.08]]
          ][pattern];
          if(breach){
            const left=center-scale*1.23,right=center+scale*1.23;
            const a=.08*eave,b=.94*eave;
            Q([slope(left,a,-.28),slope(right,a,-.28),slope(right,b,-.28),slope(left,b,-.28)],'#1e222e');
            for(let i=0;i<6;i++){
              const v=eave*(i+1)/7;
              Q([slope(left,v,-.263),slope(right,v,-.263),slope(right,v+.089,-.263),slope(left,v+.089,-.263)],'#392f33')
            }
            for(const k of [-.62,.16,.85]){
              const x=center+scale*k;
              const stop=ruin&&k===.16?eave*.44:b;
              beam(slope(x,a,-.14),slope(x,stop,-.14),.152,'#75422f');
              beam(slope(x-.034,a,-.064),slope(x-.034,stop,-.064),.056,'#c0834f');
              if(stop<b)beam(slope(x+.176,eave*.64,-.118),slope(x,b,-.12),.13,oak)
            }
            const brace=(x,v)=>slope(center+x*scale,v*eave,-.113);
            beam(brace(-1.1,.63),brace(.29,.66),.124,'#936140');
            beam(brace(-.39,.37),brace(1.03,.37),.102,'#865337');
            beam(brace(-.79,.34),brace(.44,.73),.112,'#8c5537')
          }
          for(let j=0;j<n;j++){
            const a=eave*j/n,b=eave*(j+1)/n;
            const col=snow?['#f4fbff','#ebf7ff','#deeffc','#d4e8f9'][Math.floor(j*4/n)]:Iso.shade(tile,j%2?.93:1.04);
            function course(l,r){
              Q([slope(l,a),slope(r,a),slope(r,b,.075),slope(l,b,.075)],col);
              Q([slope(l,b),slope(r,b),slope(r,b,.075),slope(l,b,.075)],snow?'#bad5ee':trim)
            }
            const cut=missing&&missing[j-1];
            const l=cut?center+scale*cut[0]:span;
            const r=cut?center+scale*cut[1]:span;
            course(-span,l);
            if(cut){
              course(r,span);
              for(const [x,sign] of [[l,1],[r,-1]]){
                const tip=x+sign*(.08+.25*Iso.hash(j,sign,phase));
                const split=a+(b-a)*(.22+.56*Iso.hash(sign,j,w));
                Q([slope(x,a),slope(tip,split,.085),slope(x,b,.075)],snow?'#ecf9ff':Iso.shade(tile,.86,19));
                Q([slope(tip,split,.085),slope(x,b,.075),slope(x,b,-.07)],snow?'#95b4ce':trim);
                Q([slope(x,a),slope(x,b,.075),slope(x,b,-.21),slope(x,a,-.25)],bark);
                if(j%2===0)beam(slope(x,a,-.073),slope(tip+.16*sign,a,-.051),.087,cedar)
              }
              // Lifted, overlapping tiles near the fracture cast a thin
              // dark lip. Vary the angle independently on each course.
              const k=Iso.hash(j,phase,21),x=j%2?l-.43:r+.43;
              const slip=(dx,t,h)=>slope(x+dx+(t-.5)*(k-.5)*.6,a+t*(b-a)+dx*.22,h);
              Q([slip(-.28,.13,.091),slip(.28,.13,.091),slip(.28,.96,.18),slip(-.28,.96,.18)],snow?'#9cb4c8':Iso.shade(tile,.81,17));
              if(snow)Q([slip(-.28,.13,.108),slip(.28,.13,.108),slip(.12,.74,.176),slip(-.27,.48,.15)],'#d7edff');
              Q([slip(-.28,.96,.18),slip(.28,.96,.18),slip(.28,.96,.092),slip(-.28,.96,.092)],trim)
            }
            if(!snow&&!industrial)for(let i=-w;i<=w;i++){
              const x=i+(j%2?.39:-.04);
              if(x>l&&x<r)continue;
              Q([slope(x,a,.012),slope(x+.043,a,.012),slope(x+.043,b,.088),slope(x,b,.088)],trim);
              if(!wear)continue;
              const k=Iso.hash(i,j+s*17,phase);
              const end=Math.min(span,x+.97,l>x?l:span);
              if(k<.41&&end-x>.17){
                const tint=Iso.shade(tile,k<.16?.71:1.015,k<.16?4:13);
                Q([slope(x+.051,a,.016),slope(end,a,.016),slope(end,b,.09),slope(x+.051,b,.09)],tint)
              }
              if(k>.77&&end-x>.75){
                Q([slope(x+.11,b,.111),slope(x+.32,b-.19,.11),slope(x+.428,b,.111)],trim);
                Q([slope(x+.54,b-.1,.106),slope(x+.73,b-.14,.098),slope(x+.72,b-.07,.106)],'#ac925c')
              }
            }
          }
          if(wear&&!winter){
            // Moss creeps up the courses from a damp gutter, with shorter
            // fingers on the dry side. It wraps to the corner vines below.
            const direction=wind*s;
            const count=green?64:faded?9:23;
            for(let j=0;j<count;j++){
              const k=Iso.hash(j,s,phase+13),f=Iso.hash(phase,j,s+17);
              const x=direction*(w+.21-j/count*w*.64);
              const v=eave-.147-k*k*(green?1.64:.63)*(1-j/count);
              if(breach&&Math.abs(x-center)<scale&&v<eave*.869)continue;
              const r=.09+f*.18;
              patch(x,v,r,.106,f<.45?'#394d37':'#536238');
              if(!faded&&k>.25)patch(x-.042,v-.054,r*.72,.134,green?k>.67?'#809636':'#648533':'#848044')
            }
            function patch(x,v,r,h,c){
              Q([slope(x-r,v,h),slope(x-.06,v-r*.7,h),slope(x+r,v-.04,h),
                slope(x+.7*r,v+r*.67,h),slope(x-r*.6,v+r*.6,h)],c)
            }
          }
          if(industrial||snow)for(let i=-w;i<=w;i+=2){
            if(breach&&Math.abs(i-center)<scale)continue;
            beam(slope(i,0,.07),slope(i,eave,.07),.105,snow?'#f2fcff':slate)
          }
          for(const t of [-1,1]){
            beam(slope(span*t,0),slope(span*t,eave),.23,trim);
            beam(slope(span*t,0,.15),slope(span*t,eave,.15),.12,snow?pearl:tile)
          }
          B(0,roofY-.26,s*eave,span*2,.28,.19,trim);
          B(0,roofY,s*eave,span*2,.13,.23,top);
          for(let i=-w;i<=w;i++){
            B(i,roofY-.4,s*(eave-.19),.15,.19,.49,wood);
            if(snow){
              B(i,roofY-.08-(i%2?.09:0),s*(eave+.06),.84,.23,.28,'#e5f5ff');
              if(i%2)cone(i+.13,roofY-.54,s*(eave+.06),.01,.105,.43,'#99cbe7',5)
            }
          }
        }
        B(0,ridge,0,2*span+.22,.22,.32,snow?'#f3fcff':trim);
        // A projecting gable breaks the ridge above the entrance.
        const z=d+.85,base=roofY+.04,peak=ridge+.28;
        Q([[-1.76,base,z],[1.76,base,z],[0,peak,z]],trim);
        for(const s of [-1,1]){
          Q([[0,peak,z+.13],[1.9*s,base,z+.13],[1.9*s,base,.1],[0,peak,.1]],top);
          beam([0,peak,z+.14],[1.94*s,base,z+.14],.17,pearl);
          beam([0,peak,z+.28],[1.94*s,base,z+.28],.105,wood);
          B(s*1.49,0,d+.52,.2,2.66,.28,trim);
          lantern(s*1.54,1.64,d+.83)
        }
        B(0,base-.14,z,3.8,.18,.27,wood);
        porthole(0,base+.77,z+.05,.51);
        chimney(-w*.63,ridge-1.02,-.86,1.98);
        if(snow)B(-w*.63,ridge+.95,-.86,.66,.14,.65,pearl);
        if(style==='nets')pennant(w*.61,ridge-.33,0,1.72,1.35);
      }
      B(0,0,d,2.96,2.78,.73,trim);B(0,.07,d+.36,2.68,2.44,.09,ink);
      for(const s of [-1,1]){
        B(s*.59,.08,d+.43,1.12,2.29,.11,industrial?slate:tile);
        B(s*.59,1.04,d+.49,.86,1.12,.08,wood);
        B(s*.59,1.12,d+.55,.68,.95,.07,wear&&!faded?'#6b8989':'#ffc771');
        B(s*.59,1.58,d+.59,.72,.067,.08,wood);
        B(s*.59,.23,d+.51,.83,.51,.1,trim);B(s*.17,.87,d+.6,.14,.14,.12,gold)
      }
      B(0,0,d+.59,2.97,.1,.75,slate);
      if(floors===2){
        B(0,2.8,d+.66,3.69,.19,1.22,wood);
        for(let i=-5;i<=5;i++)B(i*.335,2.93,d+1.18,.086,.66,.09,trim);
        B(0,3.55,d+1.18,3.56,.1,.16,pearl)
      }
      if(flat){
        for(const s of [-1,1]){
          B(s*1.52,0,d+.52,.21,2.71,.28,trim);
          lantern(s*1.52,1.67,d+.73)
        }
        B(0,2.57,d+.9,3.84,.18,1.05,trim);B(0,2.75,d+.9,3.88,.11,1.08,snow?pearl:tile);
      }else if(style==='books'){
        for(const s of [-1,1]){
          B(1.69*s,.16,d+.81,.3,2.47,.31,pearl);
          B(1.69*s,2.45,d+.81,.49,.23,.51,butter)
        }
        B(0,2.65,d+.84,4.09,.19,.81,pearl)
      }else if(w>=5||style==='cafe'||style==='shop'){
        for(let i=-4;i<=4;i++){
          const x=i*.47,color=i%2?wear?'#d5c9a7':pearl:tile;
          if(storm&&(i===3*wind||ruin&&i===-wind)){
            Q([[x-.24,2.8,d+.38],[x+.24,2.8,d+.38],[x+.24,2.66,d+.76],[x-.16,2.28,d+1.24]],color);
            Q([[x-.21,2.35,d+1.13],[x-.13,2.39,d+1.1],[x-.15,1.98,d+1.24]],color);
            continue
          }
          Q([[x-.24,2.8,d+.38],[x+.24,2.8,d+.38],[x+.24,2.45,d+1.35],[x-.24,2.45,d+1.35]],color);
          B(x,2.22,d+1.35,.47,.24,.13,color)
        }
      }
    }
    // Spans terminate at the shared corner posts. Build the entire cutaway
    // in one depth buffer so the cap, timber and plaster meet at every yaw.
    function stationWall(side,low){
      function panel(u,y,d,w,h,t,color){
        const v=d-3;
        if(side===0)B(u,y,v,w,h,t,color);
        if(side===1)B(-v,y,u,t,h,w,color);
        if(side===2)B(-u,y,-v,w,h,t,color);
        if(side===3)B(v,y,-u,t,h,w,color)
      }
      for(const [u,w] of side===2?[[-1.68,1.92],[1.68,1.92]]:[[0,5.28]]){
        panel(u,0,0,w,.16,.69,ink);
        panel(u,.16,0,w,.14,.71,oak);
        if(low)panel(u,.30,0,w,.04,.69,cedar);
        if(low)continue;
        panel(u,.3,0,w,2.12,.61,accent);
        panel(u,.3,.32,w,2.12,.07,role==='weather'?'#ffda98':role==='rescue'?'#e2f2df':'#c0d9df');
        for(let j=0;j<4;j++)panel(u,.31+j*.145,.395,w,.12,.12,role==='weather'?(j%2?oak:cedar):(j%2?iron:accent));
        panel(u,.9,.38,w,.095,.18,bark);
        panel(u,2.33,0,w,.18,.68,bark);
        panel(u,2.51,0,w,.082,.71,role==='weather'?honey:accent);
        for(const x of [u-w/2+.09,u+w/2-.09])panel(x,.23,.15,.2,2.17,.57,oak)
      }
      const face=wallPlane(side,3,true);
      for(const s of [-1,1]){
        const u=s*(side===2?1.68:1.4);
        if(stationBreak(side,u))glassFall(face,u,1.58,side*6+s+kit*29,false,true)
      }
      if(low)return;
      const windowAt=u=>{
        const offset=side>=2?-u:u;
        if(stationBreak(side,offset)){
          casement(face,offset,.91,1.48,oak,true,false,'broken');
          face(offset,.9,.72,1.54,.12,.25,'#e2f2ff');
          return
        }
        panel(u,1.03,.42,1.69,1.18,.09,ink);
        panel(u,1.15,.48,1.48,.94,.08,'#74b9d8');
        panel(u,1.15,.54,1.44,.34,.04,'#d3efff');
        for(let i=0;i<5;i++)panel(u-.53+i*.23,1.49,.54,.16,.05+.045*(i%3),.04,pearl);
        panel(u,1.11,.58,.083,1.02,.06,oak);panel(u,1.65,.58,1.53,.074,.06,oak);
        panel(u,1,.48,1.9,.12,.34,cedar)
      };
      if(side===0&&role==='ice'){
        windowAt(-1.4);windowAt(1.4);
        for(let i=-2;i<=2;i++){
          const x=.16*i;
          panel(x,1.03,.51,.117,1.17,.12,iron);
          panel(x,1.89-.053*i*i,.58,.11,.225+.053*i*i,.09,i%2?mint:pearl)
        }
      }else if(side===0&&role==='rescue'){
        panel(0,1.3,.42,3.35,.98,.18,teal);
        for(const i of [-1,0,1]){
          panel(i*1.08,1.36,.57,1.02,.84,.13,pearl);
          if(!i){
            panel(0,1.69,.66,.58,.18,.06,cherry);
            panel(0,1.49,.66,.18,.58,.06,cherry)
          }else{
            panel(i*.74,1.57,.68,.074,.31,.052,slate);
            for(const j of [0,1,2])panel(i*1.24,1.86+.096*j,.66,.46,.046,.045,iron)
          }
        }
      }else if(side===0&&role==='wind'){
        panel(0,1.34,.46,4.6,.96,.1,ink);
        for(let j=0;j<2;j++)panel(0,1.96+.18*j,.56,4.43,.076,.086,j?gold:coral);
        for(let i=-4;i<=4;i++){
          const x=i*.46;
          panel(x,1.55,.61,.089,.63,.07,pearl);
          panel(x,1.5,.61,.205,.25,.097,i%2?mint:honey);
          panel(x,2.09,.61,.22,.09,.1,slate)
        }
      }else if(side===0&&role==='relay'){
        panel(0,1.22,.42,4.7,1.03,.15,ink);
        for(let i=-7;i<=7;i++){
          panel(i*.29,1.32,.54,.037,.85,.044,teal);
          panel(i*.29,1.81+.16*Math.sin(i*.69),.58,.3,.063,.043,mint)
        }
        for(const x of [-1.61,.13,1.5]){
          panel(x,1.46,.61,.054,.53,.046,coral);panel(x,1.98,.61,.16,.16,.061,gold)
        }
      }else if(side===0){
        // Isobar chart, hanging clipboard and two rows of sample bottles.
        panel(0,1.02,.42,2.9,1.18,.12,oak);panel(0,1.1,.5,2.69,1.02,.06,'#345870');
        for(let i=-6;i<=6;i++){
          panel(i*.17,1.59+Math.sin(i*.72)*.19,.55,.17,.065,.04,mint);
          panel(i*.17,1.82+Math.cos(i*.58)*.14,.55,.19,.047,.04,gold)
        }
        panel(-2.07,1.34,.45,.65,.78,.09,pearl);panel(-2.07,2,.52,.25,.15,.05,slate);
        for(let i=0;i<3;i++)panel(-2.09,1.48+.15*i,.51,.39,.048,.045,iron);
        for(const y of [1.17,1.7]){
          panel(2.06,y,.5,1.05,.085,.32,oak);
          for(let i=0;i<4;i++)panel(1.7+i*.24,y+.09,.54,.15,.22+.09*(i%2),.16,[teal,pearl,coral,gold][i])
        }
      }else if(side===2){
        windowAt(-1.68);windowAt(1.68)
      }else{
        windowAt(-1.4);windowAt(1.4);
        panel(0,.35,.43,.17,1.99,.17,oak);
        panel(0,1.56,.58,.32,.44,.26,ink);panel(0,1.64,.63,.36,.27,.26,'#ffeb93')
      }
    }
    function stationCut(mask){
      for(let i=0;i<4;i++)stationWall(i,!(mask&(1<<i)));
      // Small spills stay on the inside layer so that instruments, bunks
      // and interactive lockers retain their existing collision and depth.
      const loose={
        weather:kit?[['books',-1.11,.04,1],['tools',.89,-1.36,0]]:[['papers',.93,-.33,1]],
        relay:[['tools',-1.12,.07,-1],['papers',.82,-1.34,0]],
        rescue:[['meds',1.09,-.14,-1],['laundry',-.97,1.21,1]],
        ice:[['coreTray',1.03,-1.21,1],['papers',-1.01,.59,1]],
        wind:[['tools',-.97,-.26,1],['planks',1.02,.92,-1]]
      };
      for(const [model,x,z,turn] of loose[role]||[]){
        const size=.69;
        make('debris:'+model+':'+turn+':'+kit,{
          box(u,y,v,w,h,d,col){B(x+u*size,y,z+v*size,w*size,h,d*size,col)},
          face(points,col){Q(points.map(([u,y,v])=>[x+u*size,y,z+v*size]),col)}
        })
      }
      for(const x of [-1,1])for(const z of [-1,1]){
        const high=mask&((x>0?2:8)|(z>0?4:1));
        const h=high?2.54:.29;
        B(x*3,0,z*3,.72,h,.72,oak);
        B(x*3,0,z*3,.78,.21,.78,iron);
        B(x*3,h-.075,z*3,.78,.13,.78,bark);
        B(x*3,h+.055,z*3,.8,.085,.8,cedar);
        B(x*3,h+.14,z*3,.54,.025,.54,honey);
        if(high){
          for(const y of [.46,2.09])B(x*3,y,z*3,.748,.1,.748,iron)
        }
      }
    }
    function apparatus(k){
      const led=used?slate:'#7affce';
      B(0,.04,0,.94,.12,.82,ink);
      if(k==='receiver'){
        B(0,.16,0,.86,1.6,.78,slate);
        for(const y of [.27,.75,1.23]){
          B(0,y,.4,.8,.41,.07,ink);B(-.12,y+.11,.46,.43,.21,.06,led);
          disk(.23,y+.21,.48,.097,pearl);
          for(let j=0;j<3;j++)B(j*.12-.24,y+.136,.51,.05,.08+.035*j,.017,teal)
        }
        for(const x of [-.26,.26])drum(x,1.76,-.18,.032,.49,iron);
      }else if(k==='freezer'){
        B(0,.16,0,.96,.59,.82,teal);B(0,.75,0,1,.11,.9,pearl);
        B(0,.86,0,.89,.07,.77,ink);B(0,.93,-.35,.94,.77,.078,iron);
        for(const x of [-.28,0,.28]){
          drum(x,.93,0,.12,used?.11:.57,'#a9eaff');
          drum(x,used?1.04:1.5,0,.13,.085,used?slate:gold)
        }
        B(0,.45,.42,.5,.11,.07,led)
      }else if(k==='monitor'){
        B(0,.16,0,.79,.71,.71,pearl);
        for(const y of [.27,.51])B(0,y,.37,.43,.087,.09,teal);
        B(0,.87,0,.91,.7,.54,slate);B(0,.94,.29,.79,.56,.06,ink);
        for(let j=-5;j<=5;j++)B(.063*j,1.22+(used?0:j===-1?.16:j===0?-.16:0),.34,.07,.055,.05,led);
        B(.38,.4,-.22,.047,1.71,.07,iron);B(.22,2,-.22,.36,.068,.08,iron);
        B(.088,1.66,-.22,.24,.35,.13,'#ace2ed')
      }else{
        B(0,.16,0,1,.61,.85,accent);B(0,.28,.44,.7,.35,.05,ink);
        for(let j=-2;j<=2;j++)B(.123*j,.32,.48,.063,.27,.05,slate);
        drum(0,.77,0,.39,.16,ink);
        for(let j=0;j<5;j++)drum(0,.93+.094*j,0,j%2?.31:.36,.094,used?iron:j%2?oak:honey);
        drum(0,1.4,0,.4,.116,slate);drum(0,1.52,0,.14,.154,led)
      }
    }
    // A local horizontal frame keeps the feet, shelves and loose leaves
    // aligned when a piece of furniture has twisted as it fell.
    function skew(x,z,a){
      const c=Math.cos(a),s=Math.sin(a);
      const pt=(u,y,v)=>[x+u*c-v*s,y,z+u*s+v*c];
      return (u,y,v,w,h,d,col)=>{
        const corners=t=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>pt(u+i*w/2,t,v+j*d/2));
        shell(corners(y),corners(y+h),col)
      }
    }
    function fallen(k){
      const pair=[-1,1];
      if(k==='fallenPlant'){
        const pot=(x,r)=>ring(0,0,0,r).map(([u,,v])=>[x,.307+u,v]);
        shell(pot(-.6,.227),pot(-.07,.32),'#ac4d33');
        shell(pot(-.19,.342),pot(-.048,.342),'#e7864c');
        shell(pot(-.046,.269),pot(-.039,.269),'#4c3029');
        for(const [x,z,r] of [[.18,-.07,.38],[.36,.32,.18],[-.13,.43,.081],[.64,-.32,.106],[.82,.19,.074]])
          cone(x,.019,z,r,r*.55,r*.29,'#604034',6);
        for(const [x,y,z] of [[.92,.12,.09],[.63,.37,-.23],[.48,.19,.39],[.41,.51,.07],[.31,.21,-.48]]){
          const tip=[x,y,z],mid=[x*.73,y+.09,z*.67];
          Q([[0,.29,0],[mid[0],mid[1]-.08,mid[2]-.16],tip,mid],'#397445');
          Q([[0,.29,0],mid,tip,[mid[0],mid[1]-.05,mid[2]+.14]],'#92ad43')
        }
        return
      }
      if(k==='fallenShelf'){
        // On its back, with one loose shelf and a few books wedged inside.
        const part=skew(0,.02,-.22);
        part(0,.018,0,1.78,.09,1.04,bark);
        for(const s of pair){
          part(0,.061,s*.5,1.83,.46,.09,oak);
          part(s*.87,.06,0,.1,.51,1.1,cedar)
        }
        part(.29,.06,0,.084,.46,1,cedar);
        skew(-.32,.05,.15)(0,.11,0,.076,.39,1.12,honey);
        for(let i=0;i<4;i++)part(i<2?.54:-.63,.1,(i%2)*.2+(i<2?-.34:.12),.39,.29,.18,[teal,sand,coral,iron][i]);
        part(.38,.15,.26,.12,.35,.33,slate);
        return
      }
      if(k==='fallenTable'){
        const part=skew(0,0,.28);
        part(0,.02,0,1.65,.13,.89,oak);
        for(const s of pair){
          part(0,.15,s*.32,1.46,.14,.079,cedar);
          part(s*.66,.15,0,.088,.17,.68,cedar);
          for(const j of pair){
            const h=s===1&&j===1?.23:.67;
            part(s*.65,.15,j*.32,.132,h,.132,oak);
            part(s*.65,h+.15,j*.32,.127,.034,.127,honey)
          }
        }
        skew(.48,.64,-.32)(0,.027,0,.57,.105,.115,cedar);
        return
      }
      if(k==='fallenChair'||k==='fallenBench'){
        // The slatted back is flat on the ground, the seat stands on edge.
        const bench=k==='fallenBench',w=bench?1.64:.94;
        const part=skew(0,0,bench?-.24:.41),frame=bench?iron:oak;
        if(bench)part(0,.046,-.37,w,.154,.61,'#226361');
        else for(const v of [-.59,-.4,-.21])part(0,.058,v,w,.079,.133,cedar);
        part(0,.036,.021,w,.78,.15,bench?teal:cedar);
        part(0,.11,.108,w-.13,.62,.06,bench?'#317375':oak);
        for(const s of pair){
          const x=s*(w/2-.102);
          part(x,.029,0,.104,.114,1.44,frame);
          part(x,.66,.35,.115,.117,.72,frame);
          part(x,.065,.19,.109,.67,.102,frame);
          if(bench)part(x,.026,.64,.132,.76,.107,ink);
          else part(x,.04,.52,.062,.69,.071,cedar)
        }
        return
      }
      if(k==='fallenCart'){
        const part=skew(0,0,-.39);
        for(const s of pair){
          for(const y of [.085,.76]){
            part(0,y,s*.42,1.32,.072,.071,iron);
            part(-.62,y,s*.42,.196,.156,.12,ink);
            part(-.62,y+.037,s*.42,.086,.082,.15,slate)
          }
          part(s*.41,.049,0,.094,.77,.95,'#a0bdc4');
          part(s*.41,.763,0,.14,.073,.99,pearl)
        }
        part(.54,.067,0,.33,.051,.79,teal);
        part(.66,.083,0,.089,.72,.093,slate);
        return
      }
    }
    // A seal, a cloth spine and a brass clip distinguish readable papers
    // from the scattered leaves in debris, even at the default camera scale.
    function paperDocument(form){
      if(form==='ledger'){
        const book=skew(0,0,-.22);
        book(0,.03,0,1.08,.07,.79,'#155458');
        book(0,.09,0,1.08,.045,.79,teal);
        book(0,.1,0,.11,.08,.78,bark);
        for(const s of [-1,1]){
          book(.25*s,.134,0,.46,.081,.698,sand);
          book(.25*s,.215,0,.46,.026,.698,pearl);
          book(.065*s,.24,0,.074,.027,.698,butter);
          book(.25*s,.243,-.21,.3,.01,.065,s===1?cherry:teal);
          for(const j of [-1,0,1])book(.25*s,.243,.064+.133*j,j===1?.19:.29,.011,.045,iron)
        }
        book(.125,.245,.24,.079,.026,.55,cherry);
        book(.125,.271,.45,.08,.014,.05,gold);
        return
      }
      if(form==='notice'){
        const clip=skew(0,0,.34);
        clip(0,.028,0,.81,.093,1.01,'#364962');
        clip(0,.121,.03,.69,.052,.837,sand);
        clip(0,.173,.03,.68,.023,.83,pearl);
        clip(0,.197,-.2,.49,.014,.09,cherry);
        for(let j=0;j<3;j++)clip(-.046,.197,-.044+j*.13,j===2?.28:.428,.014,.047,iron);
        clip(.185,.198,.297,.158,.011,.124,coral);
        clip(0,.12,-.417,.29,.144,.19,oak);
        clip(0,.264,-.4,.39,.042,.127,gold);
        clip(0,.306,-.403,.14,.018,.068,butter);
        return
      }
      const sheet=skew(-.073,-.106,.17);
      sheet(0,.034,0,.719,.057,.845,pearl);
      for(let j=0;j<3;j++)sheet(-.04,.092,-.306+j*.121,j===1?.51:.37,.01,.045,iron);
      const envelope=skew(.043,.148,-.14);
      envelope(0,.095,0,.971,.078,.596,cedar);
      envelope(0,.173,0,.949,.047,.573,butter);
      // Stepped edges of the envelope flap meet under a red wax seal.
      for(let i=0;i<4;i++)envelope(0,.22,-.216+.09*i,.949-.19*i,.027,.094,pearl);
      drum(.046,.248,.18,.149,.058,cherry);
      drum(.046,.306,.18,.106,.026,coral);
      envelope(-.033,.332,-.015,.071,.015,.065,pine)
    }
    function debris(k,v){
      // Each spill has its own distribution, with small pieces trailing
      // away from a larger, recognisable object.
      function paper(x,z,a,y=.03,col='#eee0bb'){
        const page=skew(x,z,a);
        page(0,y,0,.41,.032,.52,col);
        for(let j=0;j<3;j++)page(-.035,y+.033,-.12+j*.094,j?.22:.29,.01,.035,'#886953');
        page(.111,y+.033,.119,.091,.013,.088,'#ba5542')
      }
      function book(x,z,a,col,y=.031){
        const cover=skew(x,z,a);
        cover(0,y,0,.45,.124,.56,col);cover(.023,y+.023,0,.43,.077,.527,butter);
        cover(0,y+.124,0,.251,.01,.058,sand)
      }
      if(k==='papers'){
        if(v===1){
          const folder=skew(-.38,-.09,-.24);
          folder(0,.02,0,.75,.07,.62,'#975137');folder(0,.089,0,.66,.017,.5,sand);
          paper(-.28,.04,.14,.108);paper(.38,.3,-.36);paper(.83,-.28,.76)
        }else if(v===2){
          paper(-.95,-.23,.42);paper(-.26,.26,1.32,.03,'#c1d0bd');
          paper(.27,-.26,.71);paper(.78,.06,-.15,.03,sand)
        }else{
          paper(-.77,.22,-.41);paper(-.23,-.31,.27,.031,sand);
          paper(.048,-.19,-.18,.082);paper(.53,.36,.77);paper(.94,-.36,1.24,.03,'#c1d0bd')
        }
      }else if(k==='books'){
        if(v===1){
          const open=skew(.4,.09,.37);
          open(0,.025,0,.97,.069,.64,teal);
          for(const s of [-1,1]){
            open(.223*s,.094,0,.422,.074,.56,butter);
            for(let j=-1;j<=1;j++)open(.22*s,.169,.123*j,.26,.012,.041,'#976e54')
          }
          book(-.54,.22,-.28,'#884b35');paper(-.8,-.31,.28)
        }else{
          book(-.63,-.15,-.45,v?oak:teal);book(-.48,-.04,.19,v?teal:cherry,.166);
          paper(.081,.38,-.71);book(.36,-.25,.66,v?'#934147':'#4e627d');paper(.88,.04,.38)
        }
      }else if(k==='winterKit'){
        // Sheepskin cuffs, a knitted scarf and the loose ends of its fringe.
        for(const [x,z,a] of [[-.72,-.16,-.45],[-.26,.29,.54]]){
          const boot=skew(x,z,a);
          boot(0,.025,0,.325,.081,.53,ink);
          boot(0,.106,0,.32,.137,.49,oak);
          boot(0,.214,-.068,.29,.214,.33,bark);
          boot(0,.394,-.068,.336,.105,.38,butter);
          boot(0,.5,-.068,.209,.012,.219,ink)
        }
        const wool=v===1?'#195778':'#bb4036';
        for(const [x,z,a,h] of [[.33,-.22,.32,.039],[.6,.14,-.75,.106]]){
          const fold=skew(x,z,a);
          fold(0,h,0,.312,.073,.894,wool);
          for(const j of [-1,1])fold(0,h+.075,j*.306,.318,.014,.057,butter);
          for(const j of [-1,0,1])fold(j*.124,h,.49,.067,.036,.135,wool)
        }
      }else if(k==='coreTray'){
        const rack=skew(-.46,-.16,-.32);
        rack(0,.027,0,.94,.082,.61,iron);
        rack(0,.113,0,.82,.027,.5,ink);
        for(let i=-2;i<=2;i++)rack(i*.193,.14,0,.041,.094,.53,slate);
        for(const [x,z,a] of [[.06,.422,.28],[.42,-.27,-.49],[.91,.13,1.28]]){
          const vial=skew(x,z,a);
          vial(0,.03,0,.163,.153,.582,'#69bbda');
          vial(0,.181,.02,.084,.018,.42,'#ddfaff');
          vial(0,.022,-.27,.181,.172,.108,coral);
          vial(0,.027,.123,.17,.168,.094,pearl)
        }
      }else if(k==='laundry'){
        const colors=[['#638aa2','#efe1bd','#ad5946'],['#a76855','#426f75','#e4c897'],['#efe1bd','#968494','#597d96']][v];
        for(const [i,[x,z,a]] of [[-.61,.12,.32],[.066,-.14,-.31],[.71,.24,.61]].entries()){
          const rag=skew(x,v===1?-z:z,a+v*.52),col=colors[i];
          rag(0,.032,0,.53,.081,.64,col);rag(.13,.11,.07,.42,.061,.41,col);
          rag(-.136,.113,-.23,.33,.035,.052,butter);
          rag(-.26,.04,.21,.23,.05,.26,col)
        }
      }else if(k==='dishes'){
        drum(-.41,.015,-.15,.424,.02,'#754634',9);drum(-.04,.016,-.01,.209,.02,'#754634');
        for(const [x,z,r] of [[.44,-.25,.294],[-.81,.33,.19]]){
          cone(x,.03,z,r*.57,r,.09,pearl);drum(x,.12,z,r*.77,.013,'#7ba5a8');
          drum(x,.135,z,r*.58,.01,butter)
        }
        const cup=skew(-.52,-.31,.43);
        cup(0,.048,0,.318,.23,.231,teal);cup(.15,.042,0,.061,.25,.25,pearl);
        for(const [x,z,a] of [[.12,.32,.3],[.81,.16,-.6],[.67,.51,.49]])
          Q([[x-.127,.039,z],[x+.143,.037,z+.12],[x+.115*a,.09,z-.134]],pearl)
      }else if(k==='toys'){
        if(v===1){
          cone(-.38,.022,.09,.122,.304,.25,cherry);
          cone(-.38,.272,.09,.304,.285,.114,butter);
          cone(-.38,.386,.09,.285,.081,.217,coral)
        }else{
          const train=skew(-.33,.17,-.45);
          train(0,.094,0,.86,.16,.336,cherry);train(-.23,.24,0,.281,.236,.298,teal);
          train(.22,.22,0,.11,.19,.12,ink);
          for(const s of [-1,1])train(s*.26,.022,0,.16,.16,.414,gold)
        }
        for(const [x,z,a,col] of [[-.84,-.39,.39,teal],[.25,-.417,-.44,coral],[.67,.29,.23,gold],[.99,-.19,.82,'#4387aa']]){
          const block=skew(x,z,a);
          block(0,.023,0,.248,.23,.25,col);block(0,.253,0,.095,.013,.095,butter)
        }
      }else if(k==='tools'){
        const spanner=skew(-.43,-.064,.64);
        spanner(0,.04,0,.87,.084,.104,slate);
        for(const s of [-1,1]){
          spanner(s*.401,.031,0,.117,.109,.294,'#b0c1bf');
          for(const j of [-1,1])spanner(s*.49,.037,j*.123,.12,.101,.068,'#b0c1bf')
        }
        const hammer=skew(.43,.236,-.35);
        hammer(0,.047,0,.85,.09,.116,honey);hammer(-.29,.026,0,.18,.16,.425,iron);
        for(const [x,z] of [[-.01,-.4],[.39,-.27],[.81,-.51],[-.79,.41]]){
          drum(x,.033,z,.117,.081,slate,6);drum(x,.114,z,.053,.021,ink,6)
        }
      }else if(k==='meds'||k==='tins'){
        const med=k==='meds',tray=skew(-.52,-.06,v===1?-.41:.27);
        tray(0,.025,0,.73,.077,.56,med?slate:oak);
        tray(0,.104,0,.641,.016,.47,med?'#b3c8c4':cedar);
        for(const [x,z,a,col,y] of [[-.57,-.06,.11,teal,.124],[.04,.33,-.38,cherry,.028],[.43,-.25,.53,teal,.029],[.96,.03,1.93,oak,.03]]){
          const jar=skew(x,v===2?-z:z,a+v*.24),r=med?.177:.258;
          jar(0,y,0,.34,r,r,col);jar(0,y-.004,0,.159,r+.011,r+.012,pearl);
          jar(.21,y,.001,.086,r*.8,r*.8,med?butter:slate)
        }
        if(med)paper(-.93,.35,-.44)
      }else if(k==='planks'){
        for(const [x,z,a,l,y] of [[-.54,-.26,.24,1.18,.028],[.13,.25,-.4,1.43,.04],[.56,.06,.5,.94,.143]]){
          const board=skew(x,z,v===1?-a:a);
          board(0,y,0,l,.076,.165,cedar);board(0,y+.08,.06,l,.012,.034,pine);
          board(-l*.38,y+.078,0,.05,.058,.047,ink)
        }
      }
    }
    function furnishings(k){
      const lit='#8efce1',steel='#7391a2',canvas='#f6de9a';
      if(k==='bunk'||k==='bedfoot'){
        const head=k==='bunk';
        B(0,.05,0,.97,.19,1,oak);B(0,.24,0,.93,.17,1,pearl);
        B(0,.41,0,.98,.12,1,role==='rescue'?(head?'#f2e3c5':'#e77259'):head?'#33778a':'#468795');
        B(0,.14,head?-.46:.46,1.02,head?.72:.43,.11,bark);
        if(head)B(0,.53,-.16,.81,.18,.45,'#fff8db');
        else for(const z of [.09,.26])B(0,.53,z,.95,.036,.084,sand);
        return
      }
      if(k==='heater'){
        B(0,0,0,.99,.105,.95,slate);B(0,.105,0,.72,.88,.74,ink);
        for(const y of [.18,.87])B(0,y,0,.8,.074,.81,iron);
        B(0,.32,.38,.56,.4,.045,'#ff6a27');
        for(let i=-2;i<=2;i++)B(i*.084,.33,.42,.076,.13+.08*(i%2===0),.03,'#ffdc5d');
        drum(-.22,.98,-.15,.113,1.06,iron);drum(-.22,1.96,-.15,.16,.14,ink);
        drum(.13,.99,.08,.19,.19,teal);drum(.13,1.18,.08,.14,.05,slate);
        return
      }
      if(k==='shelf'){
        const rows=facing?2:3;
        B(0,0,-.31,.99,.5*rows+.15,.14,bark);
        for(const x of [-.46,.46])for(const z of [-.27,.32])B(x,0,z,.094,.5*rows+.21,.095,oak);
        for(let j=0;j<=rows;j++)B(0,.11+.5*j,0,1,.087,.8,cedar);
        for(let j=0;j<rows;j++)for(let i=0;i<4;i++){
          const col=[teal,coral,sand,'#529bd4'][(i+j)%4];
          B(i*.195-.29,.2+j*.5,.1,.162,i%2?.31:.36,.38,col);
          B(i*.195-.29,.28+j*.5,.3,.11,.06,.041,pearl)
        }
        return
      }
      if(k==='locker'||k==='emptyLocker'){
        const open=k==='emptyLocker';
        B(0,0,0,1,1.46,.86,iron);B(0,1.46,0,1.06,.09,.92,slate);
        for(const s of [-1,1]){
          B(s*.503,.11,0,.04,1.23,.7,slate);
          for(const y of [.18,1.23])B(s*.53,y,0,.037,.067,.75,iron);
          B(s*.53,.77,0,.04,.14,.29,open?iron:gold);
          B(s*.238,.1,.44,.42,1.27,.05,open?ink:teal);
          if(open){
            B(s*.47,.1,.65,.06,1.26,.51,teal);B(s*.24,.71,.46,.44,.052,.1,slate)
          }else{
            for(let i=0;i<3;i++)B(s*.24,1.05+.086*i,.492,.29,.038,.056,ink);
            B(s*.14,.61,.509,.068,.25,.067,gold)
          }
        }
        return
      }
      if(k==='firstaid'||k==='emptyAid'){
        const open=k==='emptyAid';
        B(0,0,0,.97,.47,.76,cherry);B(0,.04,0,1,.09,.8,iron);
        B(0,.47,0,.84,.044,.62,ink);B(0,open?.47:.51,open?-.35:0,1,open?.55:.15,open?.13:.81,coral);
        B(0,.16,.4,.47,.107,.045,pearl);B(0,.058,.4,.11,.33,.048,pearl);
        if(!open){B(0,.66,0,.12,.03,.46,pearl);B(0,.66,0,.46,.03,.12,pearl)}
        return
      }
      const desk=k==='recorder'||k==='recording',w=desk?2.58:1.03;
      for(const x of [-1,1])B(x*(w/2-.1),0,0,.12,.75,.76,iron);
      B(0,.69,0,w,.14,.97,cedar);B(0,.83,0,w,.063,.99,canvas);
      if(desk){
        if(role==='relay'||role==='wind'){
          // Split-screen signal plots with a bank of physical switches.
          for(const x of [-.61,.61]){
            B(x,.89,-.18,1.17,.94,.39,iron);B(x,1.02,.029,1.04,.72,.066,ink);
            for(let i=-4;i<=4;i++)B(x+i*.095,1.09,.079,.057,.14+.38*Math.abs(Math.sin(i*.6+x)),.04,used?lit:gold);
            for(let i=-2;i<=2;i++)B(x+i*.16,.89,.26,.086,.1,.16,i===1?coral:pearl)
          }
          return
        }
        if(role==='ice'||role==='rescue'){
          B(-.49,.9,-.19,1.36,.83,.42,pearl);B(-.49,.99,.04,1.19,.64,.078,ink);
          for(let i=-6;i<=6;i++)B(-.49+i*.08,1.29+Math.sin(i*.75)*.19,.09,.085,.091,.052,used?lit:gold);
          for(const y of [.92,1.21]){
            B(.72,y,0,.87,.08,.66,iron);
            for(let i=-1;i<=1;i++)drum(.72+.23*i,y+.08,0,.082,.21,role==='ice'?'#85d3ec':i?coral:mint)
          }
          B(-.36,.9,.31,1.12,.063,.21,slate);
          return
        }
        // Anemograph, calibrated pressure dial, plotter, keyboard and logbook.
        B(-.34,.89,-.18,1.33,.93,.27,ink);B(-.34,.96,-.035,1.18,.76,.043,'#133a52');
        for(let i=-6;i<=6;i++)B(-.34+i*.08,1.29+Math.sin(i*.75)*.19,.005,.085,.091,.052,k==='recording'?lit:gold);
        B(-.33,.9,.27,1.02,.046,.29,iron);
        for(let i=-3;i<=3;i++)B(-.33+i*.13,.95,.3,.084,.019,.124,pearl);
        B(.75,.89,-.19,.67,.78,.37,steel);
        disk(.75,1.31,.03,.275,ink);disk(.75,1.31,.05,.227,pearl);
        beam([.75,1.31,.09],[.88,1.43,.09],.043,cherry);
        B(.79,.91,.27,.64,.05,.34,pearl);B(.78,.969,.31,.39,.016,.04,coral);
        lantern(-1.1,.9,.12)
      }else{
        B(0,.89,.05,.76,.079,.61,ink);B(.23,.96,-.14,.14,.78,.18,steel);
        B(0,1.23,.05,.64,.076,.49,iron);B(-.09,1.31,.1,.3,.07,.18,k==='analysed'?slate:lit);
        beam([-.14,1.49,.06],[.12,1.95,-.1],.22,pearl);
        beam([.11,1.94,-.1],[.18,2.07,-.17],.18,ink);
        B(.09,1.68,-.111,.37,.11,.135,slate)
      }
    }
    function observatory(){
      drum(0,.04,0,1.5,.33,ink,12);
      drum(0,.37,0,1.41,1.23,'#bcd9e4',12);
      for(const y of [.4,1.41])drum(0,y,0,1.46,.15,coral,12);
      drum(0,1.56,0,1.52,.26,iron,16);
      for(let i=0;i<12;i++){
        const a=i*tau/12;
        B(1.35*Math.sin(a),.91,1.35*Math.cos(a),.27,.35,.27,i%3?gold:teal)
      }
      for(let j=0;j<5;j++){
        const r=i=>1.44*Math.cos(i*Math.PI/10),y=i=>1.81+1.55*Math.sin(i*Math.PI/10);
        shell(ring(0,y(j),0,r(j),16),ring(0,y(j+1),0,r(j+1),16),
          Array.from({length:16},(_,i)=>i===0?ink:i%3?'#ecf9ff':'#bad7ec'),false)
      }
      const band=(t,r)=>ring(0,0,0,r,12).map(([u,,v])=>[u,2.45+t*.49+v*.87,t*.87-v*.49]);
      shell(band(.6,.34),band(1.92,.34),iron);
      shell(band(1.36,.39),band(1.51,.39),coral);
      shell(band(1.89,.45),band(2.12,.45),ink);
      shell(band(2.12,.34),band(2.15,.34),'#4cd6f5');
      B(0,.1,1.36,.82,1.32,.26,ink);B(0,.12,1.52,.63,1.19,.11,teal);
      B(0,.83,1.59,.44,.32,.08,butter);B(0,.02,1.61,.93,.15,.3,iron)
    }
    // The surface antenna and the instruments below it share the station's
    // orange paint, enamel panels and blue-green indicator lights.
    function antenna(){
      drum(0,0,0,.63,.18,iron);
      for(const x of [-.4,.4])for(const z of [-.4,.4])beam([x,.12,z],[0,1.53,0],.11,coral);
      for(let i=0;i<5;i++)drum(0,i*.28+.16,0,.17,.28,i%2?pearl:cherry);
      drum(0,1.53,0,.36,.25,ink);
      const axis=unit([.51,.81,.38]),a=unit(cross(axis,[0,1,0])),b=cross(axis,a),hub=[0,1.84,0];
      const rim=(r,d)=>Array.from({length:16},(_,i)=>add(add(add(hub,axis,d),a,r*Math.cos(i*tau/16)),b,r*Math.sin(i*tau/16)));
      const edge=rim(1.13,.44),lip=rim(1.13,.34),focus=add(hub,axis,1.09);
      shell(rim(.16,0),rim(.65,.14),pearl,false);
      shell(rim(.65,.14),edge,['#c2d9df',pearl,pearl,pearl],false);
      shell(lip,edge,iron,false);shell(rim(.21,-.16),lip,slate,false);
      for(const i of [0,5,10])beam(edge[i],focus,.05,ink);
      B(focus[0],focus[1]-.12,focus[2],.26,.24,.26,coral);
      B(-.55,0,-.44,.16,2.64,.16,iron);B(-.55,2.64,-.44,.19,.2,.19,'#ff563b')
    }
    // An isobar plot on a steel plinth. Separate bezels and control lamps
    // keep the display readable from above as well as from the gallery.
    function forecast(ready){
      B(0,0,0,1.64,.23,.86,ink);
      for(const s of [-1,1]){
        B(.66*s,.23,0,.2,.58,.39,slate);
        B(1.31*s,.67,0,.11,1.84,.36,coral)
      }
      B(0,.58,0,2.58,2.05,.34,ink);
      B(0,.71,.18,2.36,1.77,.04,'#104760');
      for(let i=-3;i<=3;i++)B(.295*i,.72,.21,.025,1.75,.018,'#246882');
      for(let j=1;j<6;j++)B(0,.72+.29*j,.21,2.35,.025,.018,'#246882');
      for(let arm=0;arm<3;arm++)for(let i=0;i<16;i++){
        const a=arm*tau/3+i*.19,r=.16+.044*i;
        const x=Math.cos(a)*r*1.2,y=1.56+Math.sin(a)*r*.82;
        B(x,y,.247,.126,.109,.04,i<4?gold:i<10?'#83ffce':'#35bced')
      }
      B(0,1.54,.25,.16,.16,.05,pearl);
      B(0,.52,.32,2.1,.13,.38,iron);
      for(let i=-4;i<=4;i++)B(i*.193,.65,.4,.112,.05,.098,i>1?gold:mint);
      for(const s of [-1,1])B(s*.94,2.63,0,.47,.105,.24,ready?'#75ffc4':gold)
    }
    function fan(){
      B(0,0,0,1.82,1.86,.72,iron);
      B(0,.13,.38,1.6,1.6,.12,ink);
      const point=(r,a,z)=>[Math.cos(a)*r,.93+Math.sin(a)*r,z];
      for(let i=0;i<16;i++){
        const a=i*tau/16,b=(i+1)*tau/16;
        beam(point(.77,a,.48),point(.77,b,.48),.12,i%4?slate:gold);
        if(!(i%2))Q([point(.14,a,.48),point(.67,a+.32,.47),point(.69,a+.74,.48),point(.18,a+.48,.57)],i%4?pearl:'#98cce0')
      }
      B(0,.77,.55,.32,.32,.15,coral);
      for(const x of [-.78,.78])B(x,1.86,0,.19,.1,.56,gold)
    }
    function hatch(lift){
      B(0,0,0,1.36,.1,1.36,ink);
      B(0,.1,0,1.24,.06,1.23,slate);
      for(const s of [-1,1]){
        B(s*.284,.16,0,.54,.043,.91,iron);
        for(let i=-4;i<=4;i++)B(i*.13,.163,s*.538,.128,.04,.142,i%2?ink:gold);
        B(s*.42,.21,.04,.07,.023,.38,mint)
      }
      if(lift){
        B(0,.1,-.57,1.36,1.7,.2,ink);
        for(const x of [-.32,.32])B(x,.2,-.45,.59,1.5,.06,slate);
        B(0,1.75,-.55,1.47,.19,.39,gold);
        for(const x of [-.62,.62])B(x,.16,-.4,.085,1.54,.07,'#78ffe1');
        for(let i=-2;i<=2;i++)B(i*.088,1.36-Math.abs(i)*.085,-.39,.09,.09,.07,'#c8fff8')
      }else{
        drum(0,.2,0,.25,.065,ink);drum(0,.27,0,.16,.035,gold)
      }
    }
    function terminal(on){
      const glow=on?'#78ffd2':'#ffc550';
      B(0,0,0,1.05,.18,.78,ink);B(0,.18,-.04,.91,.53,.61,slate);
      B(0,.65,.08,1.12,.16,.82,pearl);
      for(let i=-2;i<=2;i++)B(i*.158,.812,.34,.12,.055,.12,i===2?glow:iron);
      B(0,.78,-.18,1.08,.84,.3,ink);B(0,.86,-.018,.92,.67,.045,'#123f59');
      for(let i=-5;i<=5;i++)B(i*.075,1.13+Math.sin(i*1.2)*.145,.02,.08,.085,.03,glow);
      for(let j=0;j<3;j++)B(-.33+j*.2,1.42,.02,.14,.045,.03,teal);
      B(.39,1.6,-.18,.16,.11,.16,glow)
    }
    // Searchable furniture uses the same scale and hardware as the station.
    // Open drawers persist after leaving. Empty shelves and bags lose their contents.
    function storage(k,state){
      const open=state==='open'||state==='empty',empty=state==='empty';
      const pair=fn=>{for(const s of [-1,1])fn(s)};
      if(k==='gear')return furnishings(open?'emptyLocker':'locker');
      if(k==='closet'||k==='meds'){
        const clinic=k==='meds',wood=clinic?teal:oak,paint=clinic?pearl:cedar;
        B(0,0,0,1.19,1.91,.72,clinic?iron:bark);
        B(0,1.9,0,1.31,.11,.83,paint);B(0,.1,.36,1.09,1.68,.055,ink);
        for(const y of [.18,.94,1.73])B(0,y,.4,1.1,.066,.11,paint);
        if(!empty)for(let i=-1;i<=1;i++){
          if(clinic){
            const x=i*.31;
            drum(x,.99,.43,.12,.39,pearl);drum(x,1.38,.43,.127,.08,coral)
          }else{
            B(i*.32,.32,.41,.3,1.23,.15,[teal,coral,sand][i+1]);B(i*.32,1.52,.48,.16,.09,.09,pearl)
          }
        }
        pair(s=>{
          if(open){
            B(.57*s,.13,.69,.09,1.69,.61,paint);B(.53*s,.86,.95,.1,.19,.06,gold)
          }else{
            B(.286*s,.12,.46,.547,1.69,.093,wood);
            B(.286*s,.24,.515,.42,1.49,.05,paint);B(.105*s,.77,.57,.053,.26,.08,ink)
          }
        });
        if(clinic&&!open){
          B(0,1.26,.59,.71,.21,.07,cherry);B(0,1.02,.59,.21,.69,.07,cherry)
        }
        return
      }
      if(k==='files'||k==='mail'){
        const mail=k==='mail',w=mail?1.38:1.06,cols=mail?3:1;
        B(0,0,0,w,1.64,.8,mail?bark:iron);
        B(0,1.64,0,w+.06,.09,.87,mail?cedar:slate);
        for(let i=0;i<4;i++)for(let j=0;j<cols;j++){
          const x=(j+.5-cols*.5)*w/cols,y=.09+.39*i,d=open&&i===2&&j===0?.53:.04;
          B(x,y,.41,w/cols-.06,.33,.06,ink);
          B(x,y,.4+d/2,w/cols-.07,.07,d,slate);
          if(open&&!empty&&i===2&&!j)for(const z of [.52,.64,.78])B(x,y+.1,z,w/cols-.18,.3,.04,pearl);
          B(x,y,.43+d,w/cols-.06,.33,.08,mail?cedar:'#718d98');
          B(x,y+.17,.48+d,mail?.21:.45,.097,.04,mail?sand:pearl);
          B(x,y+.07,.5+d,mail?.24:.33,.062,.08,ink)
        }
        return
      }
      if(k==='safe'){
        B(0,.05,0,1.17,1.39,1,ink);B(0,1.43,0,1.17,.07,1,slate);
        B(0,.23,.48,.89,1,.13,'#121d2d');
        if(open){
          B(-.55,.17,.99,.16,1.14,1.12,iron);B(0,.59,.55,.9,.08,.19,slate);
          if(!empty)for(let j=0;j<3;j++)B(.06*j,.65+j*.09,.52,.61,.079,.32,butter)
        }else{
          B(0,.17,.53,.97,1.14,.17,iron);disk(.06,.79,.66,.32,ink);disk(.06,.79,.71,.238,sand);
          disk(.06,.79,.76,.13,slate);B(-.32,.42,.7,.076,.59,.1,pearl)
        }
        return
      }
      if(k==='washer'){
        B(0,.04,0,1.22,1.31,.94,pearl);B(0,1.16,.47,1.14,.16,.07,slate);
        disk(.39,1.23,.52,.071,coral);B(-.24,1.2,.52,.39,.1,.06,mint);
        disk(0,.63,.51,.47,iron);disk(0,.63,.54,.365,ink);
        if(!empty)disk(.01,.58,.56,.24,'#80b9c5');
        if(open)B(-.47,.21,.86,.09,.84,.71,slate);
        else{disk(0,.63,.6,.31,'#337394');disk(-.09,.74,.62,.093,'#b2e1e5')}
        return
      }
      if(k==='case'){
        // Ribbed hard shell, telescoping handle and a hinged front half.
        pair(s=>{
          disk(.38*s,.104,.1,.105,ink);
          B(.2*s,1.29,-.19,.063,.52,.07,slate)
        });
        B(0,1.77,-.19,.54,.095,.13,ink);
        B(0,.16,-.1,.96,1.2,.36,'#954436');
        B(0,.22,.09,.83,1.08,.06,ink);
        if(open){
          if(!empty)for(let i=0;i<3;i++)B(0,.23+i*.2,.18,.7,.18,.28,[teal,pearl,coral][i]);
          B(-.45,.16,.61,.19,1.2,1.01,cedar);B(-.34,.22,.61,.04,1.08,.91,bark)
        }else{
          B(0,.16,.22,.96,1.2,.22,cedar);
          for(let i=-1;i<=1;i++)B(i*.22,.29,.35,.09,.93,.06,oak);
          B(.18,.79,.393,.34,.22,.04,butter);B(.18,.9,.42,.24,.05,.025,teal)
        }
        return
      }
      if(k==='schoolbag'){
        const rose='#d95059';
        pair(s=>B(.42*s,.06,0,.19,.42,.4,cherry));
        B(0,.02,0,.78,.72,.54,rose);B(0,.06,.31,.65,.4,.2,'#a43045');
        B(0,.31,.42,.67,.13,.05,honey);B(0,.23,.46,.17,.16,.05,butter);
        if(open){
          B(0,.74,0,.72,.04,.46,ink);B(0,.74,-.24,.76,.38,.09,rose);
          if(!empty)B(.08,.76,0,.49,.18,.12,pearl)
        }else{
          B(0,.6,0,.83,.15,.61,rose);B(0,.75,0,.61,.1,.48,rose);
          B(0,.85,0,.28,.1,.14,honey)
        }
        return
      }
      if(['pack','aid','sled'].includes(k)){
        const sled=k==='sled',high=.81,base=sled?.42:.09;
        const bag=k==='aid'?cherry:teal;
        if(sled){
          pair(s=>{B(s*.49,.02,0,.12,.11,1.72,iron);beam([s*.49,.08,.81],[s*.49,.35,1.08],.1,iron)});
          for(const j of [-1,0,1])B(0,.16,.54*j,1.14,.16,.45,cedar)
        }
        pair(s=>B(s*.31,base-.08,0,.14,.19,.42,ink));
        B(0,base,0,.87,high,.57,bag);
        B(0,base+.08,.31,.73,.44,.22,k==='aid'?coral:'#30506c');
        pair(s=>B(.28*s,base,.12,.067,high,.64,ink));
        if(k==='aid'){
          B(0,.36,.45,.39,.14,.07,pearl);B(0,.23,.46,.14,.39,.07,pearl)
        }else B(0,base+.21,.44,.26,.11,.063,gold);
        const y=base+high;
        if(open){
          B(0,y,-.32,.85,.32,.12,bag);B(0,y,0,.74,.03,.46,ink);
          if(!empty)B(-.1,y,.06,.35,.15,.22,butter)
        }else{
          B(0,y-.08,0,.92,.16,.65,bag);
          B(0,y+.08,0,.35,.14,.13,iron);B(0,y+.075,0,.18,.08,.16,bag)
        }
        if(!sled){
          beam([-.58,y-.11,-.26],[.58,y-.11,-.26],.26,sand);
          for(const s of [-1,1])B(.34*s,y-.27,-.26,.08,.33,.33,bark)
        }
        return
      }
      if(k==='creel'||k==='fuel'){
        const fuel=k==='fuel',body=fuel?'#9c4735':cedar;
        cone(0,.02,0,fuel?.46:.34,.46,.9,body,12);
        for(const y of [.05,.38,.83])drum(0,y,0,.48,.084,fuel?iron:sand,12);
        drum(0,.92,0,.407,.02,open?ink:body,12);
        if(fuel){
          B(0,.49,.45,.52,.23,.05,gold);
          if(!open)drum(.16,.95,.09,.11,.1,slate)
        }else for(const s of [-1,1])beam([.42*s,.81,0],[0,1.29,0],.072,bark);
        return
      }
      if(k==='pod'){
        B(0,0,0,1.53,1.19,1.09,iron);B(0,.21,.56,1.19,.79,.08,open?ink:'#e6edf0');
        for(const y of [.08,1.09])B(0,y,0,1.67,.16,1.21,coral);
        pair(s=>B(s*.69,.09,0,.12,1.23,1.26,pearl));
        if(open)B(0,.14,.93,1.2,.12,.76,slate);
        else B(0,.44,.62,.32,.32,.08,cherry);
        return
      }
      if(k==='trolley'||k==='work'){
        const med=k==='trolley',paint=med?pearl:'#ad4935';
        pair(s=>{disk(s*.49,.14,.29,.135,ink);disk(s*.49,.14,.3,.068,slate)});
        B(0,.19,0,1.36,.84,.74,paint);B(0,1,0,1.49,.11,.83,med?teal:oak);
        for(let i=0;i<3;i++){
          const d=i===2&&open?.55:.08,y=.25+.248*i;
          B(0,y,.38+d/2,1.18,.18,d,iron);B(0,y,.38+d,1.22,.21,.07,med?mint:coral);
          B(0,y+.11,.44+d,.68,.06,.05,pearl)
        }
        if(med){
          pair(s=>{drum(.31*s,1.1,0,.131,.27,pearl);drum(.31*s,1.37,0,.132,.09,coral)})
        }else{
          B(-.29,1.1,0,.38,.24,.55,iron);beam([.06,1.19,.19],[.54,1.19,-.15],.098,honey);
          B(.45,1.14,-.16,.13,.14,.37,slate)
        }
        return
      }
      const food=k==='pantry',seeds=k==='seeds';
      const frame=food?oak:seeds?teal:iron;
      pair(s=>B(.65*s,0,0,.09,1.49,.77,frame));
      for(let j=0;j<3;j++){
        const y=.14+.46*j,z=open&&j===2?.33:0;
        B(0,y,z,1.35,.093,.78,frame);
        if(empty||open&&j===2)continue;
        for(let i=-1;i<=1;i++){
          const x=i*.41;
          if(seeds){
            cone(x,y+.09,0,.1,.16,.19,cedar);cone(x,y+.28,0,.145,.05,.21,i%2?'#5daa60':'#98c447',5)
          }else if(food){
            drum(x,y+.09,0,.156,.26,[sand,teal,pearl][i+1]);drum(x,y+.35,0,.16,.062,cherry)
          }else{
            drum(x,y+.09,0,.157,.27,['#71bad8','#a5e7f3','#4484a2'],6);
            drum(x,y+.36,0,.16,.08,slate)
          }
        }
      }
    }
    function civic(style){
      const polar=style==='polar',clinic=style==='clinic',pier=style==='seats';
      const frame=polar?'#9c392d':clinic?'#20676a':pier?'#204464':'#703538';
      const band=polar?'#ed6336':clinic?'#42a9a0':pier?'#2785a0':'#bc5438';
      const top=polar?'#eef9ff':clinic?'#609c99':pier?'#407e96':'#bf6849';
      const glass=polar?'#75bad9':clinic?'#7aced0':pier?'#5fb3d2':'#4a829c';
      const ridge=polar||clinic?6.75:3.75;
      const profile=pier?[[0,7.62],[1.6,7.46],[3.12,6.88],[4.32,5.88],[4.99,4.5]]:
        [[0,6.43],[2.36,5.85],[4.65,5.28],[4.99,4.5]];
      const depth=+option,d=depth/2;
      if(kind==='vaultRoof'){
        B(0,3.49,0,9.98,1.06,depth+.03,frame);
        for(const s of [-1,1]){
          for(let i=1;i<profile.length;i++){
            const [x,h]=profile[i-1],[u,y]=profile[i];
            const p=(t,z)=>[s*(x+(u-x)*t),h+(y-h)*t,z];
            Q([p(0,-d),p(1,-d),p(1,d),p(0,d)],i%2?glass:'#9dd2db');
            if(polar||clinic||!pier&&i===3)Q([p(.78,-d),p(1,-d),p(1,d),p(.78,d)],top);
            if(!polar)Q([p(.08,-d),p(.16,-d),p(.16,d),p(.08,d)],'#cff9f5');
            for(const z of [-d,0])beam(p(0,z),p(1,z),z?.18:.09,frame);
            B(u*s,y-.08,0,.135,.16,depth+.06,polar?pearl:frame)
          }
          B(s*4.97,4.12,0,.32,.61,depth+.07,frame);
          B(s*4.93,4.68,0,.46,.16,depth+.08,polar?'#ffffff':band)
        }
        B(0,profile[0][1]-.13,0,.38,.31,depth+.02,frame);
        B(0,profile[0][1]+.14,0,.45,.09,depth+.02,polar?'#ffffff':gold);
        return
      }
      if(kind==='wingRoof'){
        const width=+used-4.04,a=width/2,s=+parts[4],worn=parts[5]==='worn';
        B(0,3.51,0,width,.44,depth+.04,frame);
        B(0,3.95,0,width,.29,depth+.04,band);
        B(0,4.23,0,width,.32,depth+.06,top);
        for(let i=1;i<width;i++)
          B(s*(a-i),4.54,0,.065,.06,depth,polar?'#cedeea':frame);
        for(const j of [-1,0])B(0,4.55,j*d,width,.07,.054,polar?'#d9ecf8':band);
        B(s*a,4.11,0,.23,.58,depth+.06,frame);
        B(s*a,4.61,0,.36,.16,depth+.06,polar?'#faffff':sand);
        if(polar){
          for(let j=0;j<4;j++)B(s*(a-.63-j*.88),4.51,-d*.26+.38*(j%2),1.23,.14,depth*.46,'#ffffff')
        }else if(!clinic){
          B(-s*.92,4.57,0,width*.47,.15,depth*.74,frame);
          if(worn){
            const step=(width*.47-.27)/6;
            for(let j=-3;j<3;j++){
              const x=-s*.92+(j+.5)*step;
              if(j===s||j===0)brokenSkylight(x,4.731,0,step,depth*.74-.24,s);
              else B(x,4.72,0,step,.18,depth*.74-.24,glass)
            }
          }else B(-s*.92,4.72,0,width*.47-.27,.18,depth*.74-.24,glass);
          for(let j=-2;j<=2;j++)B(-s*.92+j*(worn?(width*.47-.27)/6:width*.078),4.87,0,.06,.085,depth*.74,pearl)
        }
        if(worn&&polar){
          B(-s*1.38,4.61,0,3.31,.13,2.54,iron);
          brokenSkylight(-s*1.38,4.75,0,3.08,2.36,s);
          for(const v of [-1,1]){
            B(-s*1.38,4.77,v*1.22,3.4,.12,.24,'#edfaff');
            B(-s*1.38+v*1.65,4.76,0,.18,.13,2.43,'#c4dceb')
          }
        }else if(worn)for(let j=0;j<29;j++){
          const k=Iso.hash(j,s,23),z=d*(2*j/29-.94);
          const x=s*(a-.35-k*k*1.86);
          B(x,4.56,z,.29+k*.52,.074,.37,j%4?'#4c683e':'#859041');
          B(s*(a+.122),4.46-k*.8,z,.07,.19+k*.8,.162,'#648549')
        }
        return
      }
      if(kind==='gable'){
        const z=+option;
        for(const s of [-1,1]){
          for(let i=1;i<profile.length;i++){
            const [x,h]=profile[i-1],[u,y]=profile[i];
            Q([[s*x,3.49,0],[s*u,3.49,0],[s*u,y,0],[s*x,h,0]],glass);
            beam([s*x,h,.12*z],[s*u,y,.12*z],.32,frame);
            B(s*x,3.55,.1*z,.16,h-3.55,.17,frame);
            beam([s*x,h+.14,.12*z],[s*u,y+.14,.12*z],.13,polar?'#ffffff':pearl)
          }
        }
        B(0,4,.13*z,10,.17,.16,frame);return
      }
      if(kind==='portico'){
        const h=ridge+1.18;
        // A deep arcade brings the station clock out in front of the
        // glazed nave. The central three cells remain clear all the way in.
        for(const s of [-1,1]){
          B(s*3.67,0,.55,3.86,ridge+.68,1.18,frame);
          for(let j=0;j<(ridge>5?2:1);j++){
            B(s*3.6,j*3+.42,1.17,2.92,2.64,.09,ink);
            for(let i=0;i<3;i++){
              const x=s*(2.72+i*.89);
              B(x,j*3+.64,1.26,.77,2.2,.09,'#76b7cb');
              B(x,j*3+1.68,1.33,.77,.96,.08,'#bcf3f3')
            }
            B(s*3.62,j*3+.41,1.26,3.38,.2,.39,butter)
          }
          for(const a of [1.88,5.39]){
            B(s*a,0,1.37,.55,ridge+.51,.78,pearl);
            B(s*a,0,1.42,.79,.7,.92,iron);
            B(s*a,ridge-.09,1.37,.86,.4,1.08,sand);
            B(s*a,2,1.81,.31,.77,.25,butter)
          }
          B(s*4.5,0,2.06,1.28,.42,.67,slate);
          if(!polar)planter(s*4.5,.42,2.06,1.32)
        }
        B(0,3.06,1.38,11.91,.22,3.03,frame);
        B(0,3.28,1.38,12,.13,3.1,gold);
        B(0,3.41,1.3,11.85,.16,3,band);
        for(let i=-5;i<=5;i++)B(i,3.56,1.57,.065,.08,2.38,pearl);
        B(0,2.57,2.81,3.42,.56,.21,frame);
        for(let j=-1;j<=1;j++)B(j*.83,2.75,2.94,.45,.18,.07,butter);
        B(0,3.57,.83,3.95,h-3.49,1.86,frame);
        B(0,ridge,.73,11.87,.42,2.35,band);
        B(0,ridge+.4,.76,12.13,.18,2.54,polar?'#fffafd':pearl);
        B(0,h-1.48,.91,4.11,3.19,2.31,frame);
        B(0,h+1.61,.91,4.44,.25,2.69,band);
        B(0,h+1.85,.91,4.68,.18,2.92,polar?'#ffffff':pearl);
        if(clinic){
          B(0,h-1.15,2.1,2.46,2.43,.18,pearl);
          B(0,h-.31,2.25,1.94,.73,.16,coral);B(0,h-.94,2.26,.73,1.94,.18,coral)
        }else if(polar){
          disk(0,h,2.14,1.44,pearl,24);disk(0,h,2.21,1.28,'#235377',24);
          for(let j=0;j<6;j++){
            const a=j*tau/6,point=(r,u)=>[Math.sin(a)*r+Math.cos(a)*u,h+Math.cos(a)*r-Math.sin(a)*u,2.29];
            beam(point(0,0),point(1.04,0),.103,'#b6f4ff');
            for(const s of [-1,1])beam(point(.5,0),point(.8,.23*s),.092,pearl)
          }
          disk(0,h,2.39,.2,gold);
          weatherMast(.3,h+2.04,.97)
        }else if(!pier){
          disk(0,h,2.14,1.47,gold,24);disk(0,h,2.19,1.32,frame,24);
          disk(0,h+.74,2.29,.27,pearl);disk(0,h+.74,2.33,.13,frame);
          B(0,h-.8,2.26,.17,1.45,.13,pearl);B(0,h+.24,2.28,1.14,.16,.14,pearl);
          for(const s of [-1,1]){
            beam([0,h-.9,2.27],[s*.84,h-.34,2.27],.17,pearl);
            Q([[s*.99,h-.08,2.4],[s*.5,h-.25,2.4],[s*.85,h-.62,2.4]],pearl)
          }
          for(let i=0;i<5;i++)B(0,h+1.97+i*.21,.94,4.61-.82*i,.23,2.87-.42*i,band)
        }else{
          disk(0,h,2.14,1.47,gold,24);disk(0,h,2.2,1.32,ink,24);disk(0,h,2.24,1.18,pearl,24);
          for(let j=0;j<12;j++){
            const a=j*tau/12;
            B(Math.sin(a)*1.01,h+Math.cos(a)*1.01-.07,2.27,.12,.14,.07,frame)
          }
          beam([0,h,2.34],[-.64,h+.37,2.34],.12,ink);beam([0,h,2.34],[.37,h+.86,2.34],.1,ink);
          disk(0,h,2.43,.125,band)
        }
        if(polar||clinic){
          B(0,4.1,1.84,3.44,1.89,.15,ink);
          for(let j=-2;j<=2;j++)B(.646*j,4.23,1.96,.55,1.62,.12,polar?'#ffc762':'#97dfe9');
          B(0,5.18,2.06,3.39,.09,.08,frame);
          B(0,4.04,2.03,3.61,.17,.42,sand)
        }
        if(polar||pier)for(const s of [-1,1])pennant(s*4.98,ridge+.55,.55,1.85,1.26,polar?coral:teal);
        return
      }
      if(kind==='plantRoom'){
        B(0,0,0,3.42,.78,2.53,slate);B(0,.78,0,3.6,.16,2.7,polar?'#ffffff':sand);
        for(const s of [-1,1]){
          drum(s*.81,.92,0,.67,.23,iron);drum(s*.81,1.15,0,.52,.05,ink);
          for(const n of [-1,0,1])B(s*.81+n*.26,1.2,0,.08,.055,.83,slate)
        }
        return
      }
      if(kind==='skyDome'){
        drum(0,-.1,0,3.21,.49,frame,20);drum(0,.39,0,2.97,.85,band,20);
        for(let i=0;i<6;i++){
          const a=i*tau/24,b=(i+1)*tau/24;
          cone(0,1.24+2.9*Math.sin(a),0,2.9*Math.cos(a),2.9*Math.cos(b),2.9*(Math.sin(b)-Math.sin(a)),
            ['#e1f5ff','#e1f5ff','#7a9cb8','#2b465e','#25425c','#7a9cb8','#dcedfc','#ffffff','#e1f5ff','#d6edff','#f9ffff','#d6edff','#f9ffff','#d6edff','#e1f5ff','#ffffff'],16)
        }
        return
      }
      if(kind==='helipad'){
        drum(0,-.13,0,4.26,.12,frame,24);drum(0,-.01,0,3.86,.06,pearl,24);drum(0,.05,0,3.52,.04,band,24);
        for(const s of [-1,1])B(s*1.29,.1,0,.78,.06,4.58,pearl);
        B(0,.1,0,2.6,.06,.82,pearl);return
      }
    }
    function linerPart(){
      const navy='#183251',black='#142339',red='#da372b',white='#fff9e5',rail='#f6f2cd';
      const blue='#246284',glass='#62bcc9',brass='#e2a344',side=kit;
      const pair=fn=>{for(const s of [-1,1])fn(s)};
      function fence(x,y,z,length,across=false){
        const post=(a,b,h,w,d,c)=>across?B(x,y+b,z+a,d,h,w,c):B(x+a,y+b,z,w,h,d,c);
        const n=Math.ceil(length/1.23);
        for(let i=0;i<=n;i++)post(length*(i/n-.5),0,.85,.082,.09,rail);
        for(const b of [.37,.77])post(0,b,.08,length,.1,b>.6?oak:rail)
      }
      function buoy(x,y,z){
        const p=(i,r)=>[x+Math.sin(i*tau/16)*r,y+Math.cos(i*tau/16)*r,z];
        for(let i=0;i<16;i++)
          Q([p(i,.29),p(i,.49),p(i+1,.49),p(i+1,.29)],(i+1)%4<2?white:coral)
      }
      if(role==='hawser'){
        const a=+option,b=+used;
        beam([0,.51,0],[a*.37,.22,b*.37],.082,oak);
        beam([a*.37,.22,b*.37],[a*.68,.57,b*.68],.082,sand);
        return
      }
      if(role==='floor'){
        const engine=side===-2;
        B(0,-.28,0,4.06,.24,10.03,navy);
        for(let j=0;j<10;j++){
          const z=j-4.5;
          B(0,-.06,z,4.04,.07,.97,engine?j%2?'#66808b':'#526979':side===1?j%2?cedar:honey:j%2?'#91b5b4':'#b2d2c7');
          if(engine)for(const i of [-1.9,1.9])B(i,.01,z,.08,.02,.08,iron)
        }
        B(0,.02,0,4.04,.05,2.45,engine?ink:side===1?'#254562':'#2f7e78');
        pair(s=>B(0,.07,s*1.06,4.04,.015,.092,engine?gold:sand));
        if(engine)for(let j=0;j<14;j++)B(-1.93+j*.29,.07,0,.133,.02,1.76,iron);
        return
      }
      if(role==='bulkhead'||role==='crosswall'){
        const crosswall=role==='crosswall',low=model.endsWith(':1'),engine=+used===-2;
        const box=(x,y,z,w,h,d,c)=>crosswall?B(z*side,y,x,d,h,w,c):B(x,y,z*side,w,h,d,c);
        const width=crosswall?10.38:4.035;
        box(0,.01,0,width,.39,.81,navy);
        box(0,.39,0,width,.1,.85,engine?gold:teal);
        if(low)return;
        box(0,.46,0,width,2.11,.71,engine?iron:white);
        box(0,2.56,0,width,.17,.82,navy);
        for(let i=crosswall?-4:-1;i<width/2;i+=2){
          if(engine){
            for(const y of [1.04,1.57])box(i,y,-.43,2,.21,.27,y>1.2?coral:sand);
            box(i,1,-.62,.15,.9,.11,ink)
          }else if(crosswall){
            box(i,1,-.37,1.47,1.08,.08,blue);box(i,1.07,-.43,1.3,.32,.06,glass)
          }else{
            disk(i,1.52,-side*.38,.55,navy);disk(i,1.52,-side*.405,.445,brass);
            disk(i,1.52,-side*.435,.36,glass)
          }
        }
        return
      }
      if(role==='well'){
        const w=World.flight.half,d=World.flight.front-.5;
        B(0,.078,0,w*2,.033,d,black);
        for(const s of [-1,1]){
          B(0,.109,s*d/2,w*2,.073,.093,brass);
          B(-w,.11,s*d/2,.12,.79,.12,white)
        }
        B(-w,.89,0,.12,.1,d,brass);
        B(-w,.54,0,.09,.08,d,white);
        return
      }
      if(role==='companionway'){
        const {half,top,count,front}=World.flight;
        const run=half*2/count,rise=top/count,depth=front-.5;
        for(let i=0;i<count;i++){
          const x=-half+(i+.5)*run,y=(i+.5)*rise;
          B(x,y-rise-.04,0,run+.01,rise,depth,ink);
          B(x,y-.06,0,run+.04,.075,depth,side?iron:teal);
          B(x-run/2,y-.072,0,.055,.083,depth,side?gold:butter)
        }
        pair(s=>{
          const z=s*(depth/2-.045),h=s===+used?.57:.91;
          beam([-half,0,z],[half,top,z],.117,navy);
          for(let j=0;j<=count;j+=3)B(-half+j*run,j*rise-.05,z,.09,h+.06,.09,iron);
          beam([-half,h,z],[half,top+h,z],.12,side?gold:sand)
        });
        B(half+.47,top-.17,0,.95,.17,depth,navy);
        B(half+.47,top,0,.95,.06,depth,side?slate:cedar);
        pair(s=>B(half+.88,0,s*(depth/2-.06),.115,top,.115,iron));
        return
      }
      if(role==='boat'){
        if(side){
          const out=g;
          g={box:(x,y,z,w,h,d,c)=>out.box(z*side,y,-x*side,d,h,w,c),
             face:(ps,c)=>out.face(ps.map(([x,y,z])=>[z*side,y,-x*side]),c)}
        }
        const fishing=used==='trawler',color=fishing?blue:used==='rescue'?coral:teal;
        const outline=[[-2.38,.69],[-1.86,1.02],[.48,1.12],[1.59,.89],[2.43,.47],[2.92,0]];
        const rim=(h,m,flare=0)=>[1,-1].flatMap(s=>(s===1?outline:outline.slice(0,-1).reverse())
          .map(([x,r])=>[x*m,h+flare*Math.max(0,x-1),s*r*m]));
        shell(rim(-.66,1.14),rim(-.61,1.17),'#117887');
        shell(rim(-.59,.77),rim(.14,.98),navy,false);
        shell(rim(.14,.98),rim(.58,1,.17),color,false);
        shell(rim(.58,1,.17),rim(.7,1,.17),white,false);
        shell(rim(.7,1,.17),rim(.7,.87,.17),sand,false);
        shell(rim(.7,.87,.17),rim(.24,.74),oak,false);
        Q(rim(.25,.75),cedar);
        for(const x of [-1.65,-.41,1.35])B(x,.57,0,.33,.1,x>1?1.49:1.76,white);
        B(-2.32,.34,0,.61,.63,.44,ink);B(-2.32,.97,0,.6,.09,.45,slate);
        if(fishing){
          B(-.04,.49,0,1.97,.65,1.77,white);B(-.04,1.13,0,1.92,.76,1.69,navy);
          B(-.04,1.12,0,1.97,.22,1.73,glass);
          for(const x of [-.96,-.04,.88])B(x,1.13,0,.081,.77,1.81,white);
          B(-.04,1.89,0,2.16,.17,1.94,coral);
          B(-.4,2,0,.089,1.18,.09,navy);pennant(-.4,2.49,0,.68,1.2)
        }else{
          for(const s of [-1,1])beam([1.81,.79,.27*s],[-1.6,.81,.84*s],.097,oak);
          if(used==='rescue')pair(s=>buoy(0,.52,s*1.12))
        }
        return
      }
      if(role==='hull'){
        const [,,s,dx,dz,h,k]=model.split(':').map(Number),style=model.split(':')[7];
        const len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
        const at=(t,y,off=0,rise=1)=>[(t-.5)*dx+nx*off,y+rise*(h+(k-h)*t),s*((t-.5)*dz+nz*off)];
        const band=(a,b,r,R,c,ka=1,kb=1)=>Q([at(0,a,r,ka),at(1,a,r,ka),at(1,b,R,kb),at(0,b,R,kb)],c);
        // The keel is below the promenade plane. A raked stem, cream boot
        // stripe and brass gunwale follow the rise towards the forecastle.
        band(-2.68,-2.46,.11,.11,'#0d6876',0,0);
        band(-2.47,-1.94,.11,.11,'#b53132',0,.18);
        band(-1.94,-1.82,.11,.11,'#f26339',.18,.22);
        band(-1.82,-.42,.11,.11,navy,.22,.9);
        band(-.42,-.3,.11,.11,brass,.9,.92);
        band(-.3,-.06,.11,.11,black,.92,1);
        band(-.06,.02,.11,-1.12,cedar,1,0);
        if(style!=='gate'){
          band(-.06,.32,.11,.11,white);band(.32,.32,.11,-.17,white);
          band(.32,.01,-.17,-.17,blue,1,0);
          const count=Math.ceil(len/1.33);
          for(let i=0;i<=count;i++)beam(at(i/count,.29),at(i/count,1.09),.084,white);
          for(const y of [.68,1.04])beam(at(0,y),at(1,y),.095,y<1?white:oak)
        }
        // Round scuttles follow the tangent of each plate, including the stern.
        const port=(u,size,y,c,off)=>{
          const a=Array.from({length:12},(_,i)=>{
            const angle=tau*i/12;
            return at(u+Math.sin(angle)*size/len,y+Math.cos(angle)*size,off,.56)
          });
          Q(a,c)
        };
        if(style==='anchor'){
          const p=(u,y)=>at(.5+u/len,y,.19,.55);
          port(.5,.85,-1.12,navy,.145);
          port(.5,.23,-.62,brass,.16);port(.5,.117,-.62,black,.18);
          beam(p(0,-.82),p(0,-1.79),.13,brass);
          beam(p(-.45,-.91),p(.45,-.91),.12,brass);
          pair(v=>{
            beam(p(0,-1.79),p(v*.55,-1.53),.132,brass);
            Q([p(v*.75,-1.2),p(v*.61,-1.66),p(v*.35,-1.37)],brass)
          })
        }else{
          const n=Math.max(1,Math.round(len/1.8));
          for(let j=0;j<n;j++){
            const u=(j+.5)/n;
            port(u,.294,-1.14,black,.127);port(u,.234,-1.14,sand,.145);
            port(u,.166,-1.14,blue,.16);port(u-.035/len,.076,-1.09,'#bce9df',.18)
          }
        }
        return
      }
      if(role==='gangrail'){
        B(0,-.24,0,.19,.35,2.05,navy);fence(0,.09,0,2,true);
        B(0,.89,0,.145,.087,2.04,brass);return
      }
      if(role==='foremast'||role==='mainmast'){
        const fore=role==='foremast',s=fore?1:-1,h=fore?8.7:7.4;
        cone(0,0,0,.19,.089,h,brass);
        for(const y of [1.36,h-2.6,h-.72])drum(0,y,0,.19,.23,navy);
        B(0,h-2.64,0,.13,.11,5.3,oak);
        cone(0,h-3.55,0,.26,.69,.43,white);drum(0,h-3.12,0,.7,.21,navy);
        pair(v=>{
          beam([0,h-.65,0],[0,h-2.58,v*2.6],.055,ink);
          beam([0,h-2.58,v*2.42],[s*2,.19,v*3.23],.055,ink);
          beam([0,h-3,0],[-s*4,.2,v*3.9],.073,ink);
          B(0,h-2.57,v*2.47,.2,.25,.25,v>0?coral:mint)
        });
        beam([0,h-.82,0],[s*6.65,.55,0],.069,ink);
        pennant(0,h-.3,0,1.02,2.17,fore?coral:teal);
        for(let i=0;i<4;i++){
          const a=1+i*.75;
          B(0,h-3.32,-a*.61,.06,.67,.44,[coral,butter,teal,white][i])
        }
        return
      }
      if(role==='sill'||role==='windows'||role==='sillX'||role==='endX'){
        const end=role.endsWith('X'),low=role.startsWith('sill'),w=end?2.5:4;
        const box=(x,y,z,a,b,c,col)=>end?B(z*side,y,x,c,b,a,col):B(x,y,z*side,a,b,c,col);
        box(0,0,0,w+.05,.31,.75,navy);
        box(0,.27,0,w+.05,.18,.81,brass);
        if(low)return;
        box(0,.44,0,w+.04,2.36,.73,white);
        box(0,2.46,0,w+.04,.17,.79,blue);
        for(const dir of [-1,1]){
          for(const i of [-1,1]){
            const x=i*w*.227;
            box(x,.94,.38*dir,w*.392,1.22,.064,navy);
            box(x,1.02,.42*dir,w*.33,1.04,.038,dir===1?glass:'#f7bc6c');
            box(x,1.72,.45*dir,w*.33,.34,.043,dir===1?blue:cedar);
            box(x,1.01,.47*dir,.074,1.07,.047,white)
          }
          box(w*.47,.37,.4*dir,.16,2.31,.17,white);
          box(0,.78,.394*dir,w,.12,.15,teal)
        }
        return
      }
      if(role==='entrance'){
        B(0,2.37,0,5.25,.45,1.12,navy);
        B(0,2.31,0,5.29,.11,1.18,brass);
        pair(s=>{
          B(s*2.71,0,side*.5,.33,2.76,.39,blue);
          B(s*2.71,.14,side*.52,.43,.41,.44,brass);
          lantern(s*2.71,1.61,side*.79);buoy(s*4.33,1.45,side*.6)
        });
        return
      }
      if(role==='roof'){
        B(0,0,0,4.046,.34,11.35,white);B(0,.34,0,4.046,.076,11.23,sand);
        pair(s=>{
          B(0,.02,s*5.69,4.05,.105,.08,navy);
          fence(0,.41,s*5.54,4)
        });
        return
      }
      if(role==='sunroom'){
        B(0,0,0,4.046,2.24,7.84,white);
        B(0,2.25,0,4.046,.25,8.43,white);B(0,2.5,0,4.04,.08,8.24,'#acd1c8');
        pair(s=>{
          B(0,.56,s*3.94,4,1.25,.09,navy);
          for(let i=-1;i<=1;i++){
            const x=i*1.32;
            B(x,.66,s*4,1.12,.99,.06,blue);
            B(x,.66,s*4.04,1.12,.27,.04,glass);
            B(x+.636,.48,s*4.05,.1,1.45,.08,white)
          }
          B(0,2.08,s*3.95,4.04,.19,.17,teal);
          fence(0,2.55,s*4,4)
        });
        return
      }
      if(role==='funnel'){
        const slice=(a,r)=>ring(-a*.159,a,0,r,18).map(([x,y,z])=>[x,y,z*.89]);
        const bands=[[0,2.18],[.42,2.18],[.68,1.72],[2.72,1.72],[3.37,1.72],[4.49,1.72],[5.47,1.72],[5.65,1.81]];
        const paint=[navy,iron,red,white,red,black,ink];
        for(let i=0;i<paint.length;i++)shell(slice(...bands[i]),slice(...bands[i+1]),paint[i],false);
        shell(slice(5.65,1.81),slice(5.65,1.46),slate,false);
        shell(slice(5.65,1.46),slice(5.11,1.46),black,false);
        Q(slice(5.11,1.46),'#08111c');
        for(const s of [-1,1])for(const e of [-1,1])
          beam([s*1.02-.69,4.45,e*1.06],[s*2.94,.02,e*2.95],.062,ink);
        return
      }
      if(role==='vent'){
        B(0,0,0,2.8,.35,3.18,slate);
        for(const s of [-1,1]){
          const z=s*.92;
          drum(0,.34,z,.59,.83,white,12);
          cone(0,1,z,.59,.37,.46,white);
          const mouth=ring(0,0,0,.55,12).map(([u,,v])=>[.46,1.09-v,z+u]);
          shell(mouth,mouth.map(([x,y,z])=>[x+.23,y,z]),white,false);
          Q(mouth.map(([x,y,z])=>[x+.24,y,z]),cherry)
        }
        return
      }
      if(role==='tender'){
        // Each launch hangs outboard from a pair of curved davits.
        const station=[[-3.1,.06],[-2.55,.67],[-1.55,.88],[1.36,.88],[2.48,.63],[3.18,0]];
        const rim=(y,m)=>[1,-1].flatMap(s=>(s>0?station:station.slice().reverse()).map(([u,r])=>[u*m,y+.22*(1-r),s*r*m]));
        shell(rim(-.74,.79),rim(-.18,.98),coral);
        shell(rim(-.18,.98),rim(.04,1),white);
        shell(rim(.04,1),rim(.31,.85),'#ef7d27');
        for(const i of [-1,0,1])B(i*1.21,.34,0,.79,.11,1.09,coral);
        pair(s=>{
          const x=s*1.92;
          beam([x,-.03,-side*1.35],[x,1.45,-side*1.17],.16,white);
          beam([x,1.45,-side*1.17],[x,1.74,0],.17,white);
          beam([x,1.74,0],[x,.24,0],.06,ink);
          B(x,.03,0,.13,.44,1.47,navy)
        });
        return
      }
      if(role==='skylight'){
        B(0,0,0,3.28,.48,5.72,white);
        for(const s of [-1,1]){
          const a=[s*1.54,.51,-2.71],b=[0,1.27,-2.71];
          Q([a,b,add(b,[0,0,5.42]),add(a,[0,0,5.42])],glass);
          for(let j=0;j<=5;j++)beam(add(a,[0,0,j*1.08]),add(b,[0,0,j*1.08]),.1,ink)
        }
        return
      }
      if(role==='wheelhouse'){
        B(0,0,0,4.64,2.58,7.9,white);
        B(0,2.21,0,5.6,.22,11.16,navy);B(0,2.43,0,5.7,.36,11.24,white);
        B(0,2.77,0,4.19,.68,8.63,white);
        const rim=(y,r)=>[[-2,-4.31],[1.54,-4.31],[2.51,-3.01],[2.51,3.01],[1.54,4.31],[-2,4.31]].map(([x,z])=>[x*r,y,z*r]);
        const a=rim(3.4,1),b=rim(4.76,1.11);
        shell(a,b,blue,false);shell(rim(3.48,1.01),rim(3.8,1.04),glass,false);
        for(let i=0;i<a.length;i++){
          const j=(i+1)%a.length,n=Math.ceil(Math.hypot(...add(a[i],a[j],-1))/1.12);
          for(let k=0;k<n;k++)beam(add(a[i],add(a[j],a[i],-1),k/n),add(b[i],add(b[j],b[i],-1),k/n),.127,rail)
        }
        shell(rim(4.73,1.15),rim(4.99,1.15),white);
        pair(s=>{
          fence(0,2.77,s*5.52,5.47);
          B(.7,.66,s*3.98,2.87,1.15,.1,blue);
          B(.7,.7,s*4.07,2.8,.27,.08,glass);
          drum(1.8,4.99,s*3.47,.28,.27,s>0?mint:coral)
        });
        B(0,4.98,0,1.48,.63,2.61,slate);drum(0,5.56,0,.22,1.27,white);
        B(0,6.71,0,.54,.38,3.37,white);B(0,7.01,0,.09,1.1,.09,navy);
        return
      }
    }
    if(kind==='liner')return linerPart();
    if(streetModel){
      const [,a,b,c,d,wear,variant]=parts;
      if(kind==='arcade')return arcade(a,+b,+c,d,wear,variant==='inside');
      if(kind!=='house'&&kind!=='room')return civic(a);
      return streetHouse(+c,d,kind==='room'?+a:0,+b,kind==='house'?+a:0,wear,+variant||0)
    }
    if(kind.startsWith('stationCut'))return stationCut(Number(kind.slice(10)));
    if(kind==='vehicle')return wreck(used,parts[4],parts[5]);
    if(kind==='pathLamp'){
      B(0,0,0,.52,.14,.52,iron);B(0,.14,0,.34,.33,.34,slate);
      B(0,.47,0,.45,.087,.45,ink);lantern(0,.557,0);
      cone(0,.927,0,.248,.047,.15,teal,5);return
    }
    if(kind==='post'||kind==='span'){
      const winter=['timber','alpine','suspension','ice'].includes(role);
      const snow='#effaff',blue='#365673',patina='#267d78',vermilion='#c4412c';
      const wood=['timber','pier','quay','pontoon'].includes(role);
      const paint=wood?oak:role==='girder'?patina:role==='alpine'?blue:vermilion;
      if(kind==='post'){
        if(role==='ice'){
          cone(0,-.12,0,.27,.17,.3,'#b6e4ef',6);
          B(0,.16,0,.11,1.12,.11,coral);
          for(const y of [.36,.77,1.13])B(0,y,0,.13,.15,.13,snow);
          if(option!=='plain')lantern(0,1.28,0);
          return
        }
        const tower=option==='tower',end=option==='end',lit=option==='lit'||end;
        const height=tower?3.9:end&&!wood?1.58:lit?1.04:.87;
        const w=tower?.43:end?.36:.22;
        B(0,-.78,0,w+.15,.88,w+.15,wood?bark:ink);
        B(0,-.4,0,w+.19,.16,w+.19,wood?cedar:iron);
        B(0,.06,0,w,height-.06,w,paint);
        for(const y of [.08,height-.17])B(0,y,0,w+.08,.14,w+.08,wood?ink:blue);
        if(tower){
          for(const y of [1.2,2.94,3.57])B(0,y,0,.5,.17,.5,pearl);
          for(const s of [-1,1])B(.21*s,.34,.21,.052,3.12,.06,cherry);
          pennant(0,height+.13,0,.86,1.03,coral)
        }else if(!wood&&end){
          B(0,.27,0,.44,.66,.44,'#a0aaae');
          B(0,.91,0,.48,.15,.48,butter);
          B(0,1.09,0,.39,.08,.39,gold)
        }else if(wood){
          for(const y of [.43,.55])B(0,y,0,w+.04,.063,w+.04,sand)
        }
        B(0,height,0,w+.14,.106,w+.14,winter?snow:wood?honey:gold);
        if(lit){
          lantern(0,height+.106,0);
          if(winter)cone(0,height+.48,0,.206,.056,.13,snow,5)
        }
        return
      }
      const dx=+option,dz=+used,[k,inside]=model.split(':').slice(4).map(Number);
      const line=(a,y,b,h,t,c)=>beam([(a-.5)*dx,y,(a-.5)*dz],[(b-.5)*dx,h,(b-.5)*dz],t,c);
      const rail=(y,t,c)=>line(0,y,1,y,t,c);
      if(inside){
        // A flashing strip closes the gap between stepped ground cells and
        // the continuous sill, on the deck side only.
        const l=inside/Math.hypot(dx,dz);
        const edge=(s,r)=>[s*dx-r*l*dz,.006,s*dz+r*l*dx];
        const strip=(r,t,c)=>Q([edge(-.5,r),edge(-.5,t),edge(.5,t),edge(.5,r)],c);
        strip(0,.24,wood?oak:blue);strip(.24,.29,sand);
        if(!winter)strip(.29,.83,wood?'#a57654':'#9e7357');
        if(winter){
          // Snow collects against the rail and tapers off over the boards.
          const n=Math.ceil(Math.hypot(dx,dz)*2.5),seed=Math.round(dx*47+dz*79)+k;
          for(let i=0;i<n;i++){
            const a=i/n-.5,b=(i+1)/n-.5,t=Iso.hash(i,inside,seed);
            Q([edge(a,.29),edge(b,.29),edge(b,.83),edge(a,.83)],t<.36?'#95674c':'#b7865f');
            Q([edge(a,.29),edge(a+.015,.29),edge(a+.015,.83),edge(a,.83)],'#624232');
          }
          const count=n*3;
          let last=.34;
          for(let i=1;i<=count;i++){
            const a=(i-1)/count-.5,b=i/count-.5;
            const height=i===count?.34:.38+.145*Math.cos(i*.37+seed)+.086*Math.sin(i*.83-seed)+.124*(Iso.hash(i,seed,90)-.5);
            Q([edge(a,.12),edge(b,.12),edge(b,height),edge(a,last)],'#afc6d9');
            Q([edge(a,.12),edge(b,.12),edge(b,height-.072),edge(a,last-.072)],'#e1f0fb');
            last=height
          }
        }
      }
      rail(-.27,.29,wood?bark:ink);rail(-.063,.18,paint);
      if(role==='pontoon')rail(-.48,.35,coral);
      if(wood){
        const peak=role==='timber'?.8:.73;
        for(const h of [.4,peak]){
          const sag=role==='timber'&&h===peak?0:.12;
          line(0,h,.5,h-sag,sag?.064:.14,sag?sand:oak);
          line(.5,h-sag,1,h,sag?.064:.14,sag?sand:oak)
        }
        if(winter)rail(.91,.089,snow);
        if(role==='quay'||role==='timber'){
          line(0,-.72,.5,-.16,.12,cedar);line(.5,-.16,1,-.72,.12,cedar)
        }
        return
      }
      rail(.24,.09,paint);rail(.8,.105,paint);rail(.888,.073,winter?snow:butter);
      if(role==='girder'||role==='alpine'){
        for(const i of [0,.5]){
          line(i,.21,i+.25,1.17,.102,paint);line(i+.25,1.17,i+.5,.21,.102,paint);
          line(i,.2,i,1.24,.114,blue)
        }
        rail(1.22,.14,paint);rail(1.33,.07,winter?snow:mint);
        line(0,-.66,.5,-.14,.14,paint);line(.5,-.14,1,-.66,.14,paint)
      }else if(role==='arch'){
        const arch=i=>.75+1.03*(1-((i-2)/2)**2);
        for(const j of [0,.5]){
          line(j,.22,j,arch(k+j),.09,vermilion);
          line(j,arch(k+j),j+.5,arch(k+j+.5),.196,vermilion);
          line(j,arch(k+j)+.12,j+.5,arch(k+j+.5)+.12,.056,gold)
        }
      }else if(role==='suspension'){
        const cable=i=>i<1?.69+2.96*i:i>7?.69+2.96*(8-i):1.29+.262*(i-4)**2;
        for(const j of [0,.5]){
          const a=cable(k+j),b=cable(k+j+.5);
          line(j,a,j+.5,b,.128,ink);
          line(j,a+.09,j+.5,b+.09,.054,snow);
          line(j,.14,j,a,.063,iron);
          line(j,.26,j+.25,.78,.063,paint);line(j+.25,.78,j+.5,.26,.063,paint)
        }
        line(0,-.77,.5,-.1,.174,vermilion);line(.5,-.1,1,-.77,.174,vermilion)
      }
      return
    }
    if(kind==='guideLamp'){
      B(0,0,0,.33,.12,.33,ink);B(0,.12,0,.25,.25,.25,butter);B(0,.35,0,.33,.07,.33,iron);return
    }
    if(kind==='flight'||kind==='deck'){
      const {half,top,count,front}=World.flight,w=+role,d=+(kind==='flight'?used:option)||w-1;
      const back=.5-d,edge=front-d,depth=edge-back,mid=(back+edge)/2;
      const run=half*2/count,rise=top/count;
      function planks(x0,x1,z0,z1){
        const length=x1-x0,x=(x0+x1)/2,z=(z0+z1)/2,n=Math.ceil((z1-z0)*3);
        B(x,top-.23,z,length,.17,z1-z0,ink);
        B(x,top-.19,z,length+.02,.08,z1-z0+.03,oak);
        for(let j=0;j<n;j++){
          const a=z0+j*(z1-z0)/n,t=(z1-z0)/n;
          B(x,top-.068,a+t/2,length,.068,t-.028,['#cd8651','#d69359','#cb804b'][j%3]);
          for(let i=x0+1.02+(j%3)*.85;i<x1;i+=3.18)B(i,top,a+t/2,.033,.01,t,bark)
        }
      }
      if(kind==='deck'){
        planks(-w+.32,w-.32,edge,d-.32);
        planks(-w+.32,-half,back,edge);
        // A runner and brass inlay lead to the upper landing. Leave a
        // real aperture, so the stair treads remain visible from above.
        const length=2*d-front-1.18;
        B(0,top+.006,edge+.37+length/2,2.61,.017,length,'#873943');
        for(const s of [-1,1])B(s*1.18,top+.025,edge+.37+length/2,.059,.009,length,honey);
        for(let j=0;j<5;j++)B(-half+.9*j,top,edge,.08,.68,.08,bark);
        B(0,top+.66,edge,half*2+.12,.088,.1,cedar);
        B(-half,top+.66,mid,.1,.088,depth,cedar);
        B(-half,top,back,.1,.68,.1,bark);
        return
      }
      planks(half,w-.32,back,edge);
      B(w-.64,0,edge-.14,.2,top,.21,bark);
      B(half+.12,0,edge-.14,.21,top,.22,bark);
      for(let i=0;i<count;i++){
        const x=-half+(i+.5)*run,y=(i+.5)*rise;
        B(x,y-rise-.065,mid,run+.01,rise+.045,depth-.07,oak);
        B(x,y-.066,mid,run+.058,.066,depth,i%2?cedar:honey);
        B(x-run*.5,y-.078,mid,.052,.062,depth,pearl)
      }
      for(const z of [back+.05,edge-.05]){
        const near=(z>mid)===(kit>0),rail=near?.28:.82;
        beam([-half,.04,z],[half,top-.13,z],.14,bark);
        for(let j=0;j<=count;j+=3){
          const x=-half+j*run,y=j*rise;
          B(x,y-.12,z,.09,rail+.12,.09,iron);
          if(!j||j===count)B(x,y+rail-.025,z,.15,.13,.15,gold)
        }
        beam([-half,rail,z],[half,top+rail,z],.106,bark);
        beam([-half,rail+.045,z],[half,top+rail+.045,z],.054,honey)
      }
      return
    }
    if(kind==='stairs'){
      for(let i=0;i<5;i++){
        B(0,0,.48-i*.22,1.38,.13*(i+1),.24,i%2?slate:iron);
        for(const s of [-1,1])B(s*.67,.13*i,.48-i*.22,.09,.8,.1,gold)
      }
      return
    }
    // The transport broke behind the cargo door. Work along the fuselage
    // axis, then rotate each detached section onto its own patch of ice.
    function aircraft(part){
      const out=g,angle=part==='tail'?.24:part==='wingtip'?-.36:-.086;
      const c=Math.cos(angle),s=Math.sin(angle);
      g={face(points,color){
        out.face(points.map(([x,y,z])=>[c*x-s*z,y,s*x+c*z]),color)
      }};
      const white='#f2f5f1',snow='#f7fdff',silver='#aec4d4',blue='#345773',glass='#214358';
      const paint='#e74b2b',orange='#ff7142',coal='#1b2a38',frost='#cfe5f5';
      const sides=[-1,1];
      const hoop=(x,y,ry,rz=ry,z=0)=>Array.from({length:12},(_,i)=>{
        const a=i*tau/12;return [x,y+ry*Math.cos(a),z+rz*Math.sin(a)]
      });
      const livery=[white,white,white,paint,blue,iron,iron,blue,paint,white,white,white];
      function hull(stations){
        let last;
        for(const [x,y,h,w,color] of stations){
          const next=hoop(x,y,h,w);
          if(last)shell(last,next,color||livery,false);
          last=next
        }
      }
      function rim(x,y,h,w,thick,col){
        shell(hoop(x,y,h,w),hoop(x+thick,y,h,w),col,false)
      }
      function torn(x,sign){
        const lip=hoop(x,1.18,1.22,1.28),inside=hoop(x-sign*.35,1.18,1.02,1.07);
        const ripped=lip.map(([a,y,z],i)=>[a+sign*(i%3===0?.48:i%3===1?.09:.27),y,z]);
        shell(inside,hoop(x-sign*.42,1.18,1,1.05),coal);
        shell(lip,ripped,livery,false);shell(ripped,inside,[iron,slate,coal,blue],false);
        for(const i of [0,2,4,8,11]){
          const [a,y,z]=ripped[i];
          beam([a,y,z],[a+sign*.41,y*.81,z*.86],.065,i%2?silver:ink)
        }
        rim(x-sign*.15,1.18,1.25,1.31,.065,slate)
      }
      // Tapered chords follow a shared leading edge. The near wing drops
      // into the snow short of the detached tip.
      function wing(a,b,pa,pb,col){
        const section=([x,y,w],z)=>[[x,y,z],[x+w*.22,y+.085,z],[x+w,y-.04,z],[x+w,y-.15,z],[x,y-.23,z]];
        shell(section(pa,a),section(pb,b),[col,col,slate,iron,blue]);
        const at=([x,y,w],z,f)=>[x+w*f,y+.096-(f-.22)*.16,z];
        beam(at(pa,a,.78),at(pb,b,.78),.035,iron);
        beam(at(pa,a,.21),at(pb,b,.21),.04,silver);
        if(Math.abs(b-a)<1.9)return;
        const point=(u,v)=>at(pa.map((value,j)=>value+(pb[j]-value)*v),a+(b-a)*v,u);
        for(const v of [.26,.67]){
          beam(point(.2,v),point(.98,v),.025,slate);
          for(let j=0;j<6;j++){
            const u=.26+j*.094;
            beam(point(u,v+.023),point(u+.028,v+.023),.031,iron)
          }
        }
        if(part==='airframe'&&a===-.67){
          const center=point(.49,.76);
          for(const [r,color] of [[.62,blue],[.47,white],[.34,paint]])
            Q(ring(center[0],center[1],center[2],r,12).map(([x,y,z])=>[x,y+.025-.06*(x-center[0])+.033*(z-center[2]),z]),color)
        }
      }
      function drift(x,z,w,d,h){
        const loop=(y,k)=>ring(x,y,z,1,8).map(([a,b,c])=>[x+(a-x)*w*k,b,z+(c-z)*d*k]);
        shell(loop(.013,1),loop(h*.66,.66),[frost,'#aecde3',silver,frost]);
        shell(loop(h*.66,.66),loop(h,.29),snow)
      }
      function engine(z,y){
        const at=(x,r)=>hoop(x,y,r,r,z);
        shell(at(-1.93,.48),at(-1.82,.57),iron);
        shell(at(-1.82,.57),at(-1.58,.6),orange);
        shell(at(-1.58,.6),at(-.58,.58),paint);
        shell(at(-.58,.58),at(.54,.35),silver);
        shell(at(-1.964,.404),at(-1.94,.416),coal);
        for(let j=0;j<3;j++){
          const a=j*tau/3+(z>0?.18:.73),u=Math.sin(a),v=Math.cos(a);
          const blade=(x,r,k)=>[x,y+r*v-k*u,z+r*u+k*v];
          const r=Math.min(1.24,v<0?(y-.02)/-v:1.24);
          const tip=j===0&&z>0?-1.74:-2.18;
          Q([blade(-2.07,.09,-.07),blade(-2.07,.09,.08),blade(tip,r,.14),blade(tip,r,-.045)],ink);
          beam(blade(tip,r,.13),blade(tip,r,-.042),.066,gold)
        }
        shell(at(-2.39,.055),at(-2.02,.22),silver)
      }
      if(part==='wingtip'){
        wing(-1.51,1,[-1.06,.56,2.15],[-.74,.22,1.52],silver);
        wing(1,1.55,[-.74,.22,1.52],[-.58,.19,1.18],paint);
        for(const x of [-.88,.18,.72])beam([x,.46,-1.5],[x-.14,.54,-1.94],.083,ink);
        drift(.63,.12,.62,1.32,.44);drift(-.7,1.18,.59,.52,.29);
        return
      }
      if(part==='tail'){
        hull([[-2,1.18,1.22,1.28],[-.84,1.18,1.18,1.24],[.7,1.34,.74,.84],[2.66,1.58,.34,.35],
          [3.28,1.61,.09,.14,orange]]);
        torn(-2,-1);
        for(const d of sides){
          wing(.23*d,2.72*d,[.49,1.82,1.94],[1.53,1.66,1.04],white);
          wing(2.72*d,3.09*d,[1.53,1.66,1.04],[1.74,1.62,.78],paint);
          const face=(a,b,c,d0,color)=>Q([a,b,c,d0].map(([x,y])=>[x,y,d*.117]),color);
          face([-.18,1.76],[1.22,3.92],[2.62,3.92],[2.32,1.76],paint);
          face([1.22,3.92],[1.52,4.34],[2.68,4.34],[2.62,3.92],white);
          face([.19,2.33],[.36,2.6],[2.5,3.46],[2.56,3.21],white);
          beam([2.19,2,d*.13],[2.44,4.22,d*.13],.048,cherry);
          beam([-.2,1.8,d*.115],[1.52,4.33,d*.115],.09,orange)
        }
        beam([1.56,4.27,0],[2.62,4.27,0],.235,paint);
        beam([2.34,1.81,0],[2.64,4.21,0],.21,cherry);
        drift(-1.1,1.23,1.34,.74,.61);drift(1.26,.22,1.92,1.1,.47);
        return
      }
      hull([[-5.86,.43,.04,.08],[-5.64,.51,.5,.57,ink],[-5.22,.64,.66,.88,orange],
        [-4.64,.81,.77,1.04],[-3.84,1.06,1.18,1.23],[-3.24,1.18,1.22,1.28],[4,1.18,1.22,1.28]]);
      torn(4,1);
      for(const x of [-3.14,-1.97,-.04,1.72,3.35])rim(x,1.18,1.228,1.289,.037,silver);
      rim(3.43,1.18,1.238,1.298,.27,paint);
      // Cockpit glazing wraps around the nose. The engine cowls, wing
      // panels and cabin portholes are separate from the sheet metal.
      for(const d of sides){
        const a=[-4.83,1.43,0],b=[-4.67,1.39,.78*d],e=[-3.86,2.12,.72*d],f=[-3.93,2.23,0];
        const v=[-3.34,1.94,1.06*d],u=[-3.26,1.32,1.305*d];
        Q([a,b,e,f],glass);Q([b,u,v,e],glass);
        beam(b,e,.085,silver);beam(a,f,.076,slate);beam(b,u,.072,blue);
        beam(f,e,.091,white);beam(v,e,.075,white);beam(v,u,.063,slate);
        beam([-4.49,1.55,d*.72],[-4.04,1.94,d*.7],.11,'#63adc7');
        for(const x of [-2.57,-1.68,-.79,.1,.99,1.88]){
          const pane=(width,rise,offset,color)=>{
            const pts=[[-.7,-1],[.7,-1],[1,-.67],[1,.67],[.7,1],[-.7,1],[-1,.67],[-1,-.67]];
            Q(pts.map(([i,j])=>[x+i*width,1.54+j*rise,(1.32-j*rise*.27+offset)*d]),color)
          };
          pane(.293,.272,0,iron);pane(.231,.208,.018,glass);
          beam([x-.15,1.68,1.31*d],[x+.15,1.68,1.31*d],.054,'#84cce4')
        }
        const panel=(x,y)=>[x,y,1.324*d];
        Q([panel(2.35,.23),panel(3.19,.23),panel(3.19,1.85),panel(2.35,1.85)],blue);
        Q([[2.42,.32,1.35*d],[3.11,.32,1.35*d],[3.11,1.79,1.35*d],[2.42,1.79,1.35*d]],silver);
        beam([2.53,1.46,1.39*d],[2.99,1.46,1.39*d],.34,glass);
        beam([2.82,.96,1.39*d],[3.05,.96,1.39*d],.091,orange)
      }
      wing(-.67,-4.63,[-1.21,1.85,3.02],[-.94,1.75,2.27],frost);
      wing(-4.63,-6.79,[-.94,1.75,2.27],[-.52,1.34,1.58],silver);
      wing(-6.79,-7.52,[-.52,1.34,1.58],[-.25,1.21,1.16],paint);
      wing(.7,2.85,[-1.21,1.85,3.02],[-1,1.43,2.5],frost);
      wing(2.85,4.42,[-1,1.43,2.5],[-.91,.34,2.07],silver);
      beam([-.93,.33,4.39],[1.18,.33,4.39],.115,ink);
      for(const x of [-.69,.3,.89])beam([x,.32,4.25],[x+.14,.13,4.97],.084,slate);
      engine(-3.16,1.37);engine(3.09,.95);
      for(const x of [-1.72,-.34,2.43]){
        const plate=(u,v)=>[x+u,2.412-Math.abs(v)*.268,v];
        Q([plate(-.25,0),plate(.25,0),plate(.25,.4),plate(-.25,.4)],silver);
        beam(plate(-.18,.18),plate(.11,.18),.053,iron)
      }
      for(const d of sides){
        // Torn cables and a handrail hang from the open cargo compartment.
        const a=[4.04,1.14,1.22*d],b=[4.34,.32,1.46*d];
        beam(a,b,.074,coal);beam(b,[4.86,.046,1.65*d],.061,honey);
        beam([2.33,.45,d*1.4],[3.22,.45,d*1.4],.11,ink);
        beam([-4.37,1.61,.31*d],[-4.31,1.75,.41*d],.045,frost)
      }
      beam([1.12,2.38,0],[1.46,2.98,0],.089,ink);
      beam([1.32,2.93,0],[1.62,2.93,0],.086,coral);
      drift(-5.24,.66,1.32,1.07,.66);drift(-4.34,-.9,1.63,.87,.44);
      drift(-3.37,1.21,1.34,.57,.52);drift(.43,4.26,1.29,.6,.53);drift(3.65,1.15,1.15,.68,.4)
    }
    if(kind==='pitArch'){
      if(role==='mouth'){
        // Snow-capped covered way joining the two timber frames. The
        // side lining leaves the three rail cells between posts free.
        for(const s of [-1,1]){
          B(2.22*s,0,-1.59,.34,2.57,3.14,bark);
          for(let i=0;i<6;i++)B(2.02*s,.38*i+.12,-1.57,.14,.33,3.11,i%2?cedar:oak);
          Q([[0,4.08,.6],[s*2.9,3.13,.6],[s*2.9,3.13,-3.45],[0,4.08,-3.45]],'#e6f7ff');
          Q([[0,4.03,.42],[2.68*s,2.89,.42],[0,2.89,.42]],oak);
          beam([0,4,.64],[s*2.92,3.06,.64],.27,bark);
          beam([0,4.15,.64],[s*2.92,3.21,.64],.19,'#ffffff');
          beam([s*2.84,3,.56],[s*2.84,3,-3.48],.19,iron);
          for(let i=1;i<5;i++)B(s*(1+i*.35),2.96-.05*i,.68,.087,.72-i*.05,.083,'#9bdefb');
          beam([-.47*s,2.99,.73],[.49*s,3.81,.73],.096,gold);
          beam([.32*s,3.9,.73],[.71*s,3.56,.73],.145,pearl)
        }
        B(0,2.87,.43,5.12,.17,.22,ink);
        disk(0,3.4,.55,.58,iron,12)
      }
      B(0,2.54,0,4.82,.38,.64,bark);B(0,2.64,.15,4.8,.19,.49,cedar);
      for(const s of [-1,1]){
        beam([s*2,1.41,0],[s*.89,2.66,0],.25,oak);
        beam([s*2,1.41,.14],[s*.89,2.66,.14],.08,honey);
        B(2*s,2.51,0,.52,.47,.77,iron);
        B(2*s,2.7,.41,.13,.1,.04,pearl)
      }
      for(let i=-5;i<=5;i++){
        B(i*.279,2.49,.38,.28,.21,.1,i%2?gold:ink);
        B(i*.395,2.89,-.08,.56,.17+.09*Math.cos(i*1.7),.75,'#d1e9f5')
      }
      B(0,2.15,0,.1,.49,.1,iron);lantern(0,1.93,0);return
    }
    function rawLog(x,y,z,r,d){
      const slice=a=>ring(0,0,0,r).map(([i,,j])=>[x+i,y-j,z+a]);
      shell(slice(-d),slice(d),[bark,oak,'#733936',oak]);
      for(const s of [-1,1]){
        disk(x,y,z+s*(d+.008),r*.87,honey,8);
        disk(x,y,z+s*(d+.015),r*.59,cedar,8);
        disk(x,y,z+s*(d+.022),r*.39,butter,8)
      }
    }
    function sawmill(){
      // A rusted overhead travelling saw, log cradle and chain hoist.
      B(0,.01,0,2.98,.18,2.98,iron);
      for(let i=-4;i<=4;i++)B(i*.32,.19,0,.31,.1,2.88,i%3?oak:cedar);
      for(const s of [-1,1]){
        const x=s*1.24;
        B(x,.29,0,.41,.32,2.72,ink);
        B(x,.61,0,.27,2.54,.35,'#e0772e');
        B(x+ .081,.63,.18,.065,2.44,.043,butter);
        for(const j of [-1,1]){
          beam([x,.53,1.16*j],[x,2.23,0],.145,teal);
          beam([x,2.28,.04*j],[.52*s,3.08,.04*j],.122,iron);
          B(x,.35,1.16*j,.43,.27,.23,slate)
        }
        B(x,2.9,0,.45,.37,.56,teal);
        B(x,3.27,0,.52,.08,.51,mint);
        B(s*.24,.41,0,.085,.26,2.7,slate);
        B(s*.24,.67,0,.14,.065,2.7,'#c8dfdf')
      }
      B(0,2.97,0,2.75,.22,.45,iron);B(0,3.19,0,2.81,.085,.48,'#a4d5d3');
      for(let i=-4;i<=4;i++)B(.217*i,2.98,.24,.21,.17,.054,i%2?ink:gold);
      for(const z of [-1,-.35,.35,1])B(0,.29,z,1.04,.135,.18,bark);
      for(const z of [-1.15,1.15])B(0,.58,z,.83,.19,.145,ink);
      rawLog(0,1.02,.08,.36,1.32);
      for(const z of [-.62,.52])rawLog(-.8,.48,z,.176,.54);
      for(let i=0;i<4;i++)B(.81,.29+i*.117,.74,.38,.105,1.17,i%2?honey:cedar);
      B(.84,.29,.74,.48,.46,.07,iron);
      B(.16,2.52,-.48,.94,.54,.82,teal);
      for(let i=0;i<4;i++)B(.645,2.61+i*.078,-.41,.03,.045,.44,ink);
      B(.12,1.97,-.31,.36,.76,.39,iron);
      const point=(i,r,z)=>[.12+Math.cos(tau*i/16)*r,1.96+Math.sin(tau*i/16)*r,z];
      for(let i=0;i<16;i++){
        const a=point(i,.73,.16),b=point(i+1,.73,.16);
        Q([a,b,point(i+.24,.89,.16)],'#e6f3f3');
        Q([a,b,point(i+1,.73,-.02),point(i,.73,-.02)],iron)
      }
      for(const z of [.16,-.02]){
        disk(.12,1.96,z,.75,'#cbd5de',16);
        disk(.12,1.96,z===.16?.173:-.04,.58,slate,16)
      }
      disk(.12,1.96,.19,.34,ink);disk(.12,1.96,.21,.23,coral);disk(.12,1.96,.23,.12,gold);
      for(let i=0;i<5;i++)B(-.81,2.8-i*.185,.23,i%2?.04:.1,.19,.06,ink);
      beam([-.81,1.9,.23],[-.68,1.71,.23],.075,gold);B(-.64,1.69,.23,.08,.17,.09,gold);
      chimney(.99,.64,-.96,1.36)
    }
    // The lower shaft, wooden cogs and iron brake are part of the same
    // machinery as the spindle above. Render the teeth at every yaw.
    function millGear(x,y,z,r,n){
      drum(x,y,z,r,.21,bark,16);drum(x,y+.2,z,r*.91,.08,oak,16);
      for(let i=0;i<n;i++){
        const a=tau*(i+(x?-1:1)*(Number(used)||0)/8)/n,p=(d,h)=>[x+Math.sin(a)*r*d,y+h,z+Math.cos(a)*r*d];
        beam(p(.91,.14),p(1.13,.14),.17,cedar);
        if(!(i%3))beam(p(.16,.31),p(.96,.31),.095,honey)
      }
      drum(x,y+.28,z,r*.31,.16,iron);drum(x,y+.44,z,r*.18,.05,gold)
    }
    function millDrive(){
      B(0,0,0,2.76,.28,2.02,iron);
      millGear(0,.34,0,1.49,24);millGear(-1.59,.69,.26,.54,12);
      drum(0,.72,0,.33,3.72,oak);
      for(const s of [-1,1]){
        B(s*1.1,.2,-.86,.25,3.41,.25,cedar);
        beam([s*1.1,2.11,-.86],[0,3.53,-.86],.16,oak);
        beam([s*.23,.71,.37],[-s*.2,2.56,.33],.134,cherry)
      }
      B(0,3.42,-.76,2.94,.28,.51,bark);
      for(const y of [1.18,2.94,3.97])drum(0,y,0,.4,.18,iron);
      millGear(0,2.24,0,.97,18)
    }
    function windmill(){
      B(0,.01,0,2.94,.18,2.94,'#898789');
      drum(0,.19,0,1.54,.26,iron);
      cone(0,.45,0,1.45,1.04,3.17,pearl);
      for(let i=0;i<8;i++){
        const a=tau*(i-.5)/8,post=(y,r)=>[Math.sin(a)*r,y,Math.cos(a)*r];
        beam(post(.39,1.46),post(3.66,1.057),.118,oak);
        beam(post(2.97,1.13),post(3.56,1.44),.118,cedar)
      }
      drum(0,.44,0,1.49,.12,cedar);drum(0,2.16,0,1.29,.135,oak);
      for(const s of [-1,1]){
        B(s*1.2,1.09,0,.18,.79,.6,bark);B(s*1.29,1.19,0,.08,.59,.48,'#649ead');
        B(s*1.33,1.19,0,.04,.59,.086,butter);B(s*1.32,1.4,0,.078,.067,.52,butter);
        B(s*1.33,1.03,0,.21,.092,.72,cedar);
        B(0,2.51,s*1.05,.58,.63,.16,bark);B(0,2.6,s*1.15,.41,.44,.065,'#82b7bf');
        B(0,2.6,s*1.2,.061,.44,.036,pearl);B(0,2.79,s*1.2,.46,.07,.035,pearl)
      }
      B(0,.27,1.24,.9,1.48,.24,bark);
      for(let i=-2;i<=2;i++)B(.147*i,.29,1.38,.134,1.31,.048,teal);
      B(0,1.68,1.33,1.08,.123,.36,cedar);
      beam([-.34,.49,1.44],[.34,1.5,1.44],.077,mint);
      B(0,.31,1.41,.84,.12,.06,bark);B(0,1.5,1.41,.84,.1,.06,bark);
      drum(0,3.47,0,1.43,.16,bark);drum(0,3.63,0,1.4,.11,honey);
      drum(0,3.74,0,1.05,.47,oak);
      cone(0,4.21,0,1.32,1.07,.32,'#214f64');
      cone(0,4.53,0,1.12,.71,.42,'#2e777b');
      cone(0,4.95,0,.76,.18,.49,'#44a099');
      drum(0,5.44,0,.164,.18,gold);
      B(0,3.84,1.09,.3,.3,.72,iron);
      if(used==='tower')return;
      // Linen attached along the trailing edge of each wooden spar.
      for(let i=0;i<4;i++){
        const angle=tau*((+used||0)/64+.046+i/4),c=Math.cos(angle),s=Math.sin(angle);
        const p=(r,d,z=1.53)=>[r*c-s*d,4+r*s+c*d,z];
        beam(p(.12,0),p(2.67,0),.139,bark);
        beam(p(.16,0,1.61),p(2.66,0,1.61),.046,honey);
        const width=r=>.28+r*.144;
        for(let j=0;j<5;j++){
          const r=.62+j*.4,k=r+.4;
          Q([p(r,0),p(k,0),p(k,width(k),1.4),p(r,width(r),1.4)],j===4?coral:j%2?butter:pearl);
          beam(p(k,-.06),p(k,width(k)+.05,1.42),.049,cedar)
        }
        beam(p(.62,width(.62),1.41),p(2.63,width(2.63),1.41),.067,oak)
      }
      disk(0,4,1.66,.36,iron,8);disk(0,4,1.69,.267,coral,8);disk(0,4,1.72,.146,gold,8)
    }
    function lighthouse(){
      const lit=used==='lit',chalk='#fff6df',blue='#284864';
      B(0,.01,0,2.99,.19,2.99,slate);
      drum(0,.2,0,1.48,.31,blue,12);drum(0,.51,0,1.37,.12,iron,12);
      const radius=y=>1.33-y*.102;
      for(const y of [.63,1.53,2.43,3.33,4.23])cone(0,y,0,radius(y),radius(y+.9),.9,y===1.53||y===3.33?coral:chalk,12);
      B(0,.41,1.18,.83,1.28,.28,blue);
      B(0,.46,1.33,.65,1.09,.07,teal);
      B(.21,.92,1.39,.1,.08,.085,gold);porthole(0,1.27,1.39,.196);
      B(0,.2,1.38,1.18,.175,.28,iron);B(0,.375,1.34,.97,.12,.31,chalk);
      for(const s of [-1,1]){
        B(0,2.57,1.044*s,.34,.61,.13,blue);B(0,2.94,1.12*s,.224,.12,.026,'#83ebef');
        B(.98*s,3.43,0,.14,.53,.31,blue);B(1.054*s,3.73,0,.022,.123,.22,'#83ebef');
        B(0,4.3,.88*s,.31,.5,.13,blue);B(0,4.61,.96*s,.2,.1,.032,'#83ebef')
      }
      cone(0,4.97,0,.89,1.31,.24,iron,12);drum(0,5.21,0,1.34,.16,blue,12);
      drum(0,5.37,0,.793,.19,cherry);drum(0,5.56,0,.73,.93,lit?'#ffac31':'#29405a');
      drum(0,5.72,0,.745,.59,lit?'#ffffbd':'#426781');
      for(let i=0;i<12;i++){
        const ang=tau*i/12,p=(a,y,r)=>[Math.sin(a)*r,y,Math.cos(a)*r];
        beam(p(ang,5.34,1.24),p(ang,5.91,1.24),.065,blue);
        beam(p(ang,5.91,1.24),p(ang+tau/12,5.91,1.24),.058,coral)
      }
      for(const [x,,z] of ring(0,0,0,.755))B(x,5.56,z,.09,.94,.09,blue);
      drum(0,6.49,0,.97,.131,blue,12);cone(0,6.62,0,.93,.178,.45,cherry,12);
      drum(0,7.07,0,.12,.134,gold);drum(0,7.2,0,.043,.269,blue)
    }
    if(kind==='debris')return debris(role,+used||0);
    if(kind==='prop'){
      if(role==='fence')return fence();
      if(role.startsWith('fallen'))return fallen(role);
      const pair=fn=>{for(const s of [-1,1])fn(s)};
      if(role==='millDrive')return millDrive();
      if(role==='windmill')return windmill();
      if(role==='lighthouse')return lighthouse();
      if(role==='sawmill')return sawmill();
      if(role==='cutLogs'){
        for(const [x,y] of [[-.244,.25],[.244,.25],[0,.64]])rawLog(x,y,0,.238,.56);
        pair(s=>{
          beam([-.47,.18,.3*s],[0,.98,.3*s],.052,iron);
          beam([.47,.18,.3*s],[0,.98,.3*s],.052,iron)
        });return
      }
      if(role==='stump'){
        cone(0,0,0,.5,.359,.27,[oak,bark]);drum(0,.27,0,.359,.29,[bark,oak]);
        drum(0,.56,0,.314,.02,honey);drum(0,.58,0,.21,.015,cedar);
        drum(0,.595,0,.124,.015,butter);
        beam([-.19,.51,0],[.43,1.18,0],.099,cedar);
        beam([.28,1.014,0],[.46,1.206,0],.109,cherry);
        beam([-.29,.596,0],[.019,.803,0],.167,iron);
        beam([-.29,.59,.087],[-.185,.85,.087],.049,pearl);
        return
      }
      if(role==='hayBale'){
        B(0,0,0,.98,.64,.79,'#d37d29');
        for(let i=0;i<5;i++)B(0,.043+.123*i,0,1.046,.109,.821,i%2?'#f2b234':'#fbc751');
        for(let i=-2;i<=2;i++)B(-.01*i,.64,.147*i,.985,.052,.141,i%2?'#fff09a':'#ffd847');
        pair(s=>B(.28*s,.018,0,.072,.694,.848,'#86502c'));return
      }
      if(role==='scarecrow'){
        B(0,0,0,.13,1.52,.13,oak);
        B(0,1.05,0,1.36,.1,.095,cedar);
        cone(0,.56,0,.392,.24,.62,teal,6);B(0,1,0,1.07,.209,.29,teal);
        pair(s=>{
          B(s*.51,.988,0,.09,.231,.312,mint);
          B(s*.2,.69,.198,.116,.13,.045,sand);
          for(let j=-1;j<=1;j++)beam([s*.55,1.1,0],[s*.746,1.1+.084*j,.036*j],.049,gold)
        });
        drum(0,1.16,0,.27,.14,coral);beam([-.17,1.21,.21],[-.4,.99,.245],.1,cherry);
        drum(0,1.29,0,.268,.399,butter);
        pair(s=>B(.106*s,1.466,.237,.057,.084,.043,ink));B(0,1.37,.254,.129,.034,.03,bark);
        drum(0,1.666,0,.49,.079,'#daa535');cone(0,1.745,0,.294,.195,.201,gold);
        drum(0,1.747,0,.31,.069,cherry);return
      }
      if(role==='netRack'){
        pair(s=>{B(s*.49,0,0,.115,1.42,.11,bark);B(s*.49,.04,0,.19,.143,.58,oak)});
        B(0,1.242,0,1.243,.113,.111,cedar);
        const knot=(i,j)=>[i*.148,1.18-.137*j+.012*i*i,.102+.013*j];
        for(let i=-3;i<3;i++)for(let j=0;j<6;j++){
          const s=(i+j)%2===0?1:0;
          beam(knot(i+s,j),knot(i+1-s,j+1),.036,j%2?teal:'#4c7882')
        }
        for(let i=-3;i<=3;i++)B(.147*i,1.11+.012*i*i,.11,.125,.16,.14,i%2?coral:butter);
        return
      }
      if(role==='lobsterPot'){
        B(0,.03,0,.937,.082,.69,bark);
        for(const z of [-.28,-.09,.09,.28])B(0,.45,z,.94,.065,.09,honey);
        for(const x of [-.42,-.14,.14,.42]){
          B(x,.12,0,.063,.39,.65,teal);B(x,.45,0,.076,.091,.67,iron)
        }
        pair(s=>B(0,.26,.31*s,.951,.068,.065,oak));
        drum(.22,.5,.06,.145,.317,coral);drum(.22,.611,.06,.156,.103,pearl);
        return
      }
      if(role==='cycle'){
        const link=(x,y,u,v,t=.052,c=teal)=>beam([x,y,0],[u,v,0],t,c);
        pair(s=>{
          const x=s*.44;
          for(let j=0;j<12;j++){
            const a=tau*j/12,b=tau*(j+1)/12;
            link(x+.298*Math.cos(a),.32+.298*Math.sin(a),x+.298*Math.cos(b),.32+.298*Math.sin(b),.053,ink);
            if(!(j%2))link(x,.32,x+.278*Math.cos(a),.32+.278*Math.sin(a),.022,slate)
          }
          B(x,.26,0,.113,.11,.11,honey)
        });
        link(-.44,.32,-.19,.68);link(-.44,.32,0,.27);link(0,.27,-.25,.82);
        link(-.19,.68,.27,.72);link(0,.27,.27,.72);link(.44,.32,.22,.91,.056,iron);
        B(-.24,.81,0,.278,.084,.22,bark);B(.21,.9,0,.08,.068,.55,ink);
        B(.48,.66,0,.289,.24,.41,cedar);B(.48,.89,0,.32,.068,.43,butter);
        link(-.03,.27,-.13,.02,.036,ink);return
      }
      if(role==='streetTree'||role==='maple'){
        const red=role==='maple';
        B(0,0,0,1.04,.16,1.04,iron);B(0,.16,0,.96,.1,.96,sand);B(0,.26,0,.8,.04,.8,bark);
        drum(0,.29,0,.124,1.57,oak,6);
        for(const [x,y,z,r] of [[0,1.44,0,.87],[-.53,1.57,.16,.51],[.57,1.75,.19,.47],[-.1,2.08,-.23,.68],[.22,2.38,.06,.43]]){
          cone(x,y,z,r*.63,r,.33,red?'#ad4734':'#34704c',7);cone(x,y+.33,z,r,r*.74,.41,red?'#ed8635':'#69a43d',7);
          cone(x,y+.74,z,r*.75,.08,.23,red?'#ffc65a':'#a6c947',7)
        }
        pair(s=>B(s*.31,.29,.3,.2,.19,.21,'#78bb4a'));return
      }
      if(role==='bench'){
        pair(s=>{
          B(s*.42,0,0,.088,.43,.53,ink);
          B(s*.42,.32,-.24,.065,.57,.074,iron);
          B(s*.42,.51,0,.075,.066,.59,ink)
        });
        for(const z of [-.17,0,.17])B(0,.35,z,1.29,.094,.15,cedar);
        for(const y of [.55,.74])B(0,y,-.24,1.29,.16,.09,honey);
        return
      }
      if(role==='bloom'){
        B(0,0,0,1.02,.26,.76,'#a46855');B(0,.23,0,1.1,.09,.84,butter);
        pair(s=>planter(0,.32,.19*s,1.02,s===1?coral:gold));return
      }
      if(role==='postbox'){
        drum(0,0,0,.36,.18,ink);drum(0,.18,0,.305,.93,cherry);
        B(0,.84,.296,.32,.082,.058,ink);B(0,.91,.31,.38,.065,.13,gold);
        B(0,.49,.29,.25,.19,.046,pearl);drum(0,1.1,0,.36,.087,bark);
        cone(0,1.18,0,.38,.19,.16,coral);return
      }
      if(role==='news'){
        B(0,0,0,.91,.85,.64,teal);
        for(const x of [-.31,0,.31]){
          B(x,.87,0,.266,.24,.53,butter);B(x,1.11,0,.22,.035,.42,pearl);
          B(x,.31,.33,.21,.31,.03,x===0?gold:mint)
        }
        pair(s=>B(.43*s,.78,-.24,.065,1.13,.064,ink));
        for(let i=-3;i<=3;i++){
          const c=i%2?pearl:coral;
          B(i*.185,1.8,0,.19,.143,.99,c);B(i*.185,1.66,.46,.19,.18,.071,c)
        }
        return
      }
      if(role==='bollards'){
        pair(s=>{
          B(s*.31,0,0,.31,.15,.33,ink);
          drum(s*.31,.15,0,.122,.6,gold);drum(s*.31,.36,0,.13,.19,ink)
        });return
      }
      if(role==='waymark'||role==='snowFence'||role==='logPile'){
        const snow='#f1faff';
        if(role==='waymark'){
          B(0,0,0,.16,1.87,.16,bark);B(0,1.84,0,.24,.084,.23,snow);
          pair(s=>{
            const y=1.17+.21*s;
            B(.08*s,y,.105,.94,.32,.11,s===1?teal:coral);
            B(.08*s,y+.32,.105,.96,.065,.14,snow);
            for(const i of [-1,1])beam([.23*s,y+.16+i*.1,.17],[.39*s,y+.16,.17],.06,pearl);
            B(-.11*s,y+.13,.171,.34,.052,.035,pearl)
          })
        }else if(role==='logPile'){
          for(const [z,y] of [[-.23,.17],[.15,.17],[-.04,.48]]){
            B(0,y-.14,z,1.26,.31,.32,oak);pair(s=>B(s*.64,y-.1,z,.026,.23,.23,honey))
          }
          B(0,.62,-.05,1.07,.12,.36,snow)
        }else{
          pair(s=>B(s*.54,0,0,.095,.98,.1,iron));
          for(let j=0;j<4;j++)B(0,.14+.21*j,0,1.32,.159,.094,j%2?cedar:coral);
          B(0,.942,0,1.4,.093,.16,snow)
        }
        cone(0,0,0,.67,.33,.23,snow,7);return
      }
      if(role==='snappedLamp'||role==='bentLamp'){
        const snapped=role==='snappedLamp',rust='#ae5e36',glass='#567579';
        drum(0,0,0,.259,.19,ink);cone(0,.19,0,.181,.098,.47,iron);
        drum(0,.58,0,.123,.113,rust);
        const head=snapped?[1.21,.173,0]:[.944,1.126,0];
        if(snapped){
          beam([0,.65,0],[.074,.87,0],.113,ink);
          beam([.071,.85,0],[.21,.74,.023],.046,rust);
          beam([.135,.081,.185],head,.133,ink)
        }else{
          beam([0,.64,0],[.075,1.81,0],.129,ink);
          beam([.075,1.76,0],[.289,1.68,0],.137,rust);
          beam([.27,1.68,0],head,.121,teal);
          beam([.24,1.665,0],[.368,1.13,.11],.036,ink);
          beam([.368,1.13,.11],[.304,.93,.114],.035,rust)
        }
        const [a,h]=head;
        B(a,h,0,.12,.121,.92,teal);
        for(const s of [-1,1]){
          const y=s>0&&!snapped?h-.328:h-.09;
          B(a,y,s*.36,.241,.237,.217,ink);B(a,y+.051,s*.36,.251,.14,.225,s>0?glass:'#202c34');
          B(a,y+.237,s*.36,.309,.076,.298,rust);
          if(!snapped&&s>0)B(a,h-.122,.36,.047,.129,.046,ink)
        }
        for(let i=0;i<9;i++){
          const x=.32+.51*Math.sin(i*3.9),z=.26*Math.cos(i*5);
          B(x+.41,.013,z,.102,.037,.081,i%3?glass:'#a7c8b8');
          beam([x,.01,z],[x+.15*Math.cos(i),.23+(i%4)*.097,z+.123],.084,i%2?'#61833c':'#9fab42')
        }
        return
      }
      if(role==='snowLamp'||role==='quayLamp'){
        const cold=role==='snowLamp';
        drum(0,0,0,.24,.19,ink);cone(0,.19,0,.171,.098,.47,iron);
        B(0,.6,0,.106,1.52,.106,cold?oak:ink);
        B(0,1.99,0,.85,.109,.113,cold?oak:teal);
        pair(s=>{
          beam([0,1.54,0],[s*.38,2.04,0],.056,cold?cedar:iron);
          lantern(s*.36,2.094,0)
        });
        if(cold){
          for(const y of [.78,1.17])B(0,y,0,.15,.17,.15,coral);
          B(0,2.55,0,.97,.09,.25,'#ecf7ff');cone(0,0,0,.39,.24,.28,'#e3f2ff',7)
        }else{
          cone(0,2.06,0,.109,.026,.34,gold);
          planter(0,.51,.13,.54,coral)
        }
        return
      }
      if(role==='turbine'){
        B(0,.04,0,2.52,.23,1.47,ink);B(0,.27,0,2.16,.91,1.18,teal);
        for(let i=-1;i<=1;i++){
          const x=i*.67;
          drum(x,1.18,0,.308,.69,slate,12);
          for(const y of [1.21,1.69,1.88])drum(x,y,0,.33,.084,ink);
          drum(x,1.95,0,.146,.34,honey);
          disk(x,.79,.61,.231,ink);disk(x,.79,.636,.156,pearl);
          beam([x,.79,.65],[x+i*.1,.9,.65],.04,cherry)
        }
        B(0,2.17,0,2.52,.21,.24,coral);
        pair(s=>{
          B(s*1.18,.46,0,.21,1.88,.24,coral);
          for(const h of [.59,1.51,2.04])B(s*1.18,h,0,.28,.13,.31,iron)
        });
        B(0,.38,.62,2.12,.11,.052,gold);return
      }
      if(role==='berth'){
        pair(s=>pair(t=>B(s*.46,0,t*.91,.078,2.14,.08,ink)));
        for(const y of [.31,1.43]){
          B(0,y,0,.99,.15,1.86,oak);B(0,y+.15,0,.95,.18,1.82,pearl);
          B(0,y+.33,.23,.96,.081,1.32,'#3e7f9c');B(0,y+.34,-.62,.72,.125,.41,butter);
          B(0,y+.41,.46,.96,.03,.11,pearl)
        }
        for(let i=0;i<5;i++)B(0,.24+.34*i,.94,.96,.06,.07,honey);
        return
      }
      if(role==='cabinDivider'){
        B(0,.05,0,.13,2.15,1.99,oak);
        for(let j=-3;j<=3;j++)B(0,.26,j*.262,.18,1.66,.22,cedar);
        B(0,2.2,0,.24,.094,2.06,sand);
        pair(s=>B(0,.02,s,.23,2.21,.1,ink));return
      }
      if(role==='helm'){
        B(0,.01,0,.86,.24,.51,bark);B(0,.25,0,.27,.96,.27,cedar);
        const p=(i,r)=>[r*Math.sin(i*tau/8),1.19+r*Math.cos(i*tau/8),.22];
        for(let i=0;i<8;i++){
          beam(p(i,0),p(i,.83),.091,oak);beam(p(i,.57),p(i+1,.57),.12,honey)
        }
        disk(0,1.19,.32,.18,gold);return
      }
      if(role==='capstan'||role==='mastFoot'){
        const post=role==='mastFoot';
        drum(0,0,0,.65,.14,ink,12);
        drum(0,.14,0,.51,.17,slate,12);
        drum(0,.3,0,.33,.53,iron,12);
        for(let i=0;i<3;i++)drum(0,.31+i*.115,0,.372,.083,post?gold:sand,12);
        drum(0,.78,0,.5,.14,ink,12);
        drum(0,.92,0,.29,.09,post?cedar:slate,10);
        if(!post)B(0,1,0,1.16,.093,.147,gold);
        return
      }
      if(role==='salonPost'){
        B(0,0,0,.68,.24,.68,ink);B(0,.24,0,.57,.15,.57,gold);
        B(0,.38,0,.36,1.74,.36,teal);
        for(const y of [.42,1.88,2.16])B(0,y,0,.52,.088,.52,honey);
        B(0,2.24,0,.67,.13,.67,bark);B(0,2.36,0,.8,.28,.8,pearl);
        pair(s=>lantern(s*.31,1.29,.26));return
      }
      if(role==='dining'){
        drum(0,.01,0,.48,.12,bark);drum(0,.12,0,.16,.62,cedar);
        drum(0,.73,0,.91,.12,oak,16);drum(0,.85,0,.88,.06,pearl,16);
        pair(s=>{
          B(.95*s,.06,0,.43,.45,.67,oak);B(.95*s,.51,0,.5,.12,.66,cherry);
          B(1.14*s,.62,0,.124,.51,.66,bark);B(1.14*s,1.13,0,.15,.09,.7,honey);
          drum(.58*s,.91,0,.184,.05,'#63a6aa');
          drum(.58*s,.96,0,.128,.05,pearl);
          drum(.37*s,.91,.39*s,.077,.182,'#c34346')
        });
        drum(0,.91,0,.13,.31,teal);B(0,1.22,0,.39,.21,.33,coral);return
      }
      if(role==='piano'){
        pair(s=>pair(t=>B(.69*s,0,.29*t,.117,.83,.14,ink)));
        B(0,.68,0,1.8,.48,1.02,ink);B(0,1.16,0,1.92,.085,1.09,oak);
        B(0,.66,.59,1.91,.11,.43,bark);B(0,.77,.62,1.69,.08,.37,pearl);
        for(let i=-6;i<=6;i++)if(i%4)B(i*.127,.85,.55,.061,.065,.209,ink);
        B(0,.96,.53,.53,.083,.046,honey);B(0,1.26,-.14,.85,.44,.1,pearl);
        for(let i=0;i<3;i++)B(0,1.3+.13*i,-.078,.64,.05,.025,slate);
        return
      }
      if(role==='pitPost'||role==='pitPostX'){
        B(0,0,0,.85,.38,.84,iron);B(0,.36,0,.46,2.47,.46,oak);
        for(const s of [-1,1]){
          B(s*.19,.4,.23,.053,2.1,.05,honey);B(.23,.4,s*.19,.048,2.1,.05,cedar)
        }
        for(const y of [.45,1.93,2.31])B(0,y,0,.55,.14,.55,iron);
        return
      }
      if(role==='pitLight'){
        drum(0,0,0,.27,.16,iron,6);drum(0,.16,0,.089,.75,oak);
        lantern(0,.91,0);B(0,.66,0,.19,.17,.19,gold);return
      }
      if(role==='mineCart'){
        B(0,.19,0,1.51,.13,.85,ink);
        for(const s of [-1,1]){
          for(const x of [-.49,.49]){
            disk(x,.2,s*.43,.209,ink);disk(x,.2,s*.46,.128,slate);disk(x,.2,s*.48,.059,gold)
          }
          B(0,.46,.42*s,1.43,.5,.09,iron);B(0,.57,.49*s,1.4,.24,.055,cedar);
          B(s*.75,.36,0,.09,.68,1,iron);
          for(const x of [-.57,0,.57])B(x,.44,.51*s,.067,.65,.086,ink)
        }
        B(0,.34,0,1.34,.63,.73,slate);B(0,.95,0,1.72,.12,1.13,iron);
        for(let i=0;i<7;i++)cone((i%4-1.46)*.32,.96,i<4?.17:-.14,.24,.12,.18+(i%3)*.11,
          [ink,'#56b6c1','#447c9d','#9ee9f2',slate],5);
        return
      }
      if(role==='winch'){
        B(0,0,0,1.52,.21,.87,iron);
        for(const s of [-1,1]){
          B(.6*s,.2,0,.16,.87,.66,cedar);B(.6*s,1.03,0,.19,.14,.73,ink);
          B(.6*s,.62,0,.37,.18,.18,slate)
        }
        for(let j=-3;j<=3;j++)beam([.12*j,.69,0],[.12*j+.11,.69,0],.64,j%2?iron:slate);
        B(.84,.33,0,.08,.47,.12,gold);B(.96,.32,0,.38,.12,.13,bark);return
      }
      if(role==='oreStop'){
        for(const s of [-1,1])B(0,.06,.43*s,.29,.82,.18,oak);
        B(0,.66,0,.24,.34,1.34,cherry);
        for(const s of [-1,1])B(0,.68,.38*s,.26,.27,.32,pearl);return
      }
      if(role==='switchbox'||role==='powered'){
        const led=role==='powered'?mint:coral;
        B(0,0,0,1.09,.16,.79,ink);B(0,.14,0,.98,1.59,.67,iron);
        B(0,1.71,0,1.16,.16,.85,gold);B(0,1.13,.36,.84,.4,.13,ink);
        for(const i of [-1,0,1])B(i*.245,1.21,.44,.15,.19,.064,led);
        B(0,.45,.37,.47,.51,.16,ink);B(0,.67,.51,.13,.16,.32,slate);
        B(0,role==='powered'?.78:.45,.66,.42,.17,.13,coral);
        for(const s of [-1,1])B(.43*s,.23,.365,.061,.71,.09,cedar);
        return
      }
      if(role.startsWith('drill')){
        const on=role!=='drill',phase=on?+role.at(-1):0;
        B(0,.02,0,1.8,.25,1.13,iron);B(0,.27,0,1.59,.15,.9,gold);
        for(const s of [-1,1]){
          B(s*.61,.42,-.26,.18,2.45,.22,iron);B(s*.61,.42,-.13,.078,2.45,.07,gold);
          B(s*.53,.35,.29,.33,.69,.39,cedar);
          beam([s*.62,.61,.28],[s*.6,1.83,-.26],.12,slate)
        }
        B(0,2.76,-.27,1.64,.23,.53,ink);B(0,2.97,-.27,1.54,.12,.5,gold);
        const h=1.69+.16*Math.cos(phase*1.57);
        B(0,h,0,1.43,.49,.79,coral);drum(0,h+.4,0,.39,.39,slate);
        B(0,h+.15,.41,.66,.16,.09,on?mint:ink);
        drum(0,.4,0,.117,h-.4,iron);
        for(let i=0;i<6;i++)cone(0,.35+i*.17+.04*phase,0,.09,.23,.164,i%2?ink:slate,7);
        if(on)lantern(.5,3.08,-.27);return
      }
      if(role==='glassDivider'||role==='glassPanel'||role==='railDivider'){
        const panel=role==='glassPanel',rail=role==='railDivider';
        const slab=(a,y,w,h,d,col)=>panel?B(a,y,0,w,h,d,col):B(0,y,a,d,h,w,col);
        slab(0,0,1,.17,.32,ink);
        slab(0,.17,1,rail?.41:.53,.25,rail?teal:slate);
        if(!rail){
          slab(0,.7,1,.99,.12,'#89c3d3');slab(0,1.06,1,.18,.14,'#def1ec');
          slab(.44,.66,.1,1.08,.22,iron)
        }
        slab(0,rail?.58:1.69,1,.12,.33,rail?honey:pearl);return
      }
      if(role==='pier'){
        B(0,0,0,.96,.27,.96,iron);B(0,.27,0,.64,2.55,.64,'#b0d1d0');
        for(const h of [.33,2.36,2.72])B(0,h,0,.83,.15,.83,'#235671');
        B(0,2.48,0,.75,.23,.75,butter);B(0,2.87,0,1.14,.27,1.14,iron);return
      }
      if(role==='scope'){
        for(let i=0;i<3;i++)beam([.53*Math.sin(i*tau/3),.06,.53*Math.cos(i*tau/3)],[0,1.36,0],.111,iron);
        drum(0,1.19,0,.21,.25,gold);
        beam([-.58,1.16,.26],[.62,1.94,-.35],.34,slate);
        beam([-.23,1.39,.1],[.71,2,-.4],.49,pearl);
        beam([.55,1.92,-.33],[.79,2.08,-.44],.58,ink);
        beam([.79,2.08,-.44],[.81,2.1,-.45],.41,'#449bbf');return
      }
      if(role==='iceLab'){
        B(0,0,0,1.57,.53,.79,iron);
        for(const i of [-1,0,1]){
          const x=i*.49;
          drum(x,.51,0,.225,1.09,['#78c6dc','#4382b5','#aff8ff','#55bada'],8);
          drum(x,.51,0,.245,.16,slate);drum(x,1.56,0,.245,.16,pearl)
        }
        B(0,1.72,0,1.62,.16,.89,iron);B(0,.19,.4,1.24,.092,.06,mint);return
      }
      if(role==='departures'||role==='consoleDesk'){
        const board=role==='departures',y=board?1.23:.91;
        pair(s=>B(s*.77,0,0,.11,y+.12,.44,iron));
        B(0,y,0,2.13,1.24,.32,ink);B(0,y+1.17,0,2.2,.14,.4,board?gold:slate);
        for(let j=0;j<4;j++)for(const i of [-1,0,1])
          B(i*.61,y+.17+j*.25,.18,.38+(j+i)%2*.11,.09,.05,board?(i===1?coral:butter):mint);
        if(!board){B(0,.72,.2,2.08,.18,.78,pearl);B(0,.88,.42,.81,.08,.25,iron)}
        return
      }
      if(['airframe','tail','wingtip'].includes(role))return aircraft(role);
      if(role==='iceFloes'||role==='iceSlab'){
        const shards=role==='iceFloes'?[[-.31,.14,.45,.4],[.14,-.21,.46,.83],[.42,.28,.32,.25]]:
          [[.38,-.16,.46,.45],[-.28,.21,.64,.31]];
        for(const [x,z,r,h] of shards){
          const top=ring(x+h*.24,h,z,r*.86,5).map(([u,y,v])=>[u,y+(v-z)*.41-(u-x)*h,v]);
          shell(ring(x,0,z,r,5),top,['#a1d7e8','#6dacca','#74c2de','#acddef','#8fcadf'],false);
          Q(top,'#e4fcff')
        }
        return
      }
      if(role==='barracks')return furnishings('locker');
      if(role==='oven')return furnishings('heater');
      if(role==='shop')return furnishings('shelf');
      if(role==='pantry'){
        B(0,.04,0,1.36,.85,.72,oak);B(0,.89,0,1.43,.09,.79,honey);
        pair(s=>{B(s*.32,.13,.38,.56,.66,.06,cedar);B(s*.13,.63,.44,.07,.11,.06,bark)});
        for(let i=-1;i<=1;i++){
          drum(.42*i,.98,0,.16,.36,i===0?teal:pearl);
          drum(.42*i,1.34,0,.17,.07,cherry)
        }
        return
      }
      if(role==='displayCase'){
        B(0,.06,0,1.65,.59,.79,bark);
        B(0,.65,0,1.72,.1,.83,honey);B(0,.75,0,1.65,.04,.75,'#7d3653');
        for(const s of [-1,1])for(const t of [-1,1])B(.78*s,.74,.33*t,.07,.47,.07,gold);
        for(const i of [-1,0,1]){
          B(.46*i,.79,0,.31,.13,.3,pearl);
          cone(.46*i,.92,0,.17,.07,.16,i===0?mint:'#6dbbe7',5)
        }
        B(0,1.21,-.29,1.62,.07,.09,'#8abeca');
        return
      }
      if(role==='plant'||role==='planter'){
        if(role==='planter')return planter(0,.01,0,1.58,coral);
        cone(0,0,0,.21,.33,.52,oak);drum(0,.44,0,.36,.13,cedar);
        for(let i=0;i<7;i++){
          const a=i*tau/7,h=.96+i%3*.23;
          beam([0,.56,0],[.35*Math.cos(a),h,.35*Math.sin(a)],.22,i%2?'#48995a':'#90bd45')
        }
        return
      }
      if(role==='barrel'){
        drum(0,.03,0,.44,1,oak,10);
        for(const y of [.14,.76])drum(0,y,0,.46,.1,iron,10);
        drum(0,1.03,0,.39,.04,honey);drum(.17,1.07,0,.064,.05,bark);return
      }
      if(role==='wardrobe'){
        B(0,0,0,1.24,1.94,.78,bark);
        for(const h of [.08,1.85])B(0,h,0,1.36,.14,.88,cedar);
        pair(s=>{
          B(s*.29,.25,.38,.54,1.55,.1,oak);
          B(s*.29,.86,.44,.41,.81,.067,cedar);B(s*.14,.72,.49,.09,.1,.07,gold)
        });return
      }
      if(role==='screen'){
        pair(s=>{B(s*.78,0,0,.08,1.82,.08,iron);B(s*.78,0,0,.15,.14,.52,slate)});
        B(0,1.74,0,1.66,.08,.08,slate);
        for(let i=0;i<8;i++)B((i-3.5)*.186,.38,i%2*.05,.197,1.36,.08,i%2?'#7cccbf':'#b5e2cd');
        return
      }
      if(role==='bags'){
        for(let i=0;i<3;i++){
          const x=i*.57-.57,h=.5+i*.22;
          B(x,0,0,.54,h,.48,[oak,teal,coral][i]);B(x,h,0,.23,.1,.09,iron);
          pair(s=>B(x+s*.17,0,0,.055,h,.5,sand))
        }
        return
      }
      if(role==='charts'||role==='tools'){
        const tools=role==='tools';
        pair(s=>B(s*.65,0,0,.12,1.79,.18,oak));
        B(0,.58,0,1.49,1.31,.17,bark);B(0,.69,.1,1.31,1.08,.06,tools?iron:butter);
        if(tools)for(let i=-2;i<=2;i++){
          B(i*.25,.89,.17,.088,.64,.078,i%2?honey:slate);
          B(i*.25,1.39,.17,.22,.19,.09,i%2?slate:coral)
        }else{
          for(let i=-4;i<=4;i++)B(i*.129,1.19+.18*Math.sin(i),.15,.15,.13,.06,teal);
          B(.37,1.31,.19,.09,.22,.06,cherry);B(.37,1.38,.19,.23,.09,.06,cherry)
        }
        return
      }
      if(['desk','tickets','reception','benchwork'].includes(role)){
        const counter=role==='reception'||role==='tickets',w=counter?2.34:1.62;
        B(0,.06,0,w-.12,.79,.77,counter?teal:oak);
        B(0,.79,0,w,.145,.97,counter?pearl:honey);
        pair(s=>B(s*(w/2-.18),0,0,.12,.84,.85,iron));
        if(role==='tickets'){
          pair(s=>B(s*1.05,.93,0,.1,1.38,.1,iron));
          B(0,2.04,0,2.38,.32,.27,'#24516d');
          for(let j=-2;j<=2;j++)B(j*.39,2.12,.15,.24,.115,.052,gold)
        }
        if(role==='benchwork'){
          B(.31,.93,0,.38,.29,.52,iron);B(.31,1.22,0,.51,.09,.64,slate);
          beam([-.61,.99,.3],[-.27,.99,-.26],.11,bark);B(-.25,1,-.26,.34,.17,.17,iron)
        }else{
          B(.19,.94,.06,.62,.05,.46,pearl);
          for(let i=0;i<3;i++)B(.15,1,i*.09,.38,.01,.033,slate);
          if(counter){
            B(-.56,.94,0,.58,.25,.45,iron);B(-.56,1.19,-.14,.61,.42,.09,ink);
            B(-.56,1.23,-.08,.49,.31,.05,mint)
          }else lantern(-.49,.94,-.15)
        }
        return
      }
      if(role.startsWith('cargo')){
        const tone=['#ae4837','#326692','#489278','#f2edd9','#e9a82e','#354357'][Number(role.at(-1))];
        B(0,.02,0,1,1.43,1.03,tone);
        for(const x of [-.37,-.13,.13,.37])B(x,.06,0,.11,1.35,1.075,tone);
        for(const y of [.02,1.38])B(0,y,0,1,.08,1.12,iron);
        return
      }
      if(role==='crane'){
        B(0,0,0,2.7,.5,2.7,ink);
        pair(s=>B(s*.57,.5,0,.32,4,.56,gold));
        for(let i=0;i<10;i++)B(0,.6+.36*i,.35,1.1,.08,.07,iron);
        B(0,4.45,0,7,.35,.5,gold);B(-2,4.76,0,1.45,.86,1.05,teal);
        B(3.2,1.45,0,.08,3,.08,ink);B(3.2,1.16,0,.46,.35,.36,gold)
        return
      }
      if(role==='freight'){
        B(-.25,.03,0,1.18,.63,.86,'#4b6572');
        B(-.25,.66,0,1.23,.12,.91,'#a5bec1');
        pair(s=>B(-.25+s*.38,.02,0,.125,.79,.95,honey));
        B(-.25,.34,.466,.42,.2,.04,pearl);
        B(.72,0,.41,.41,.35,.54,coral);B(.72,.35,.41,.43,.1,.56,ink);
        beam([-.58,.09,.67],[.37,.08,1.14],.105,slate);
        return
      }
      if(role==='debris'){
        const a=[-.88,.12,-.25],b=[.41,.23,-.64],c=[.78,.62,.29],d=[-.22,.31,.58];
        Q([a,b,c,d],iron);Q([d,c,[.64,.1,.34],[-.13,.05,.67]],coral);
        beam(a,b,.1,'#aec4d4');beam(b,c,.12,slate);
        for(let i=0;i<3;i++)beam([-.62+.35*i,.14,-.26-.13*i],[-.18+.35*i,.42+i*.1,.47-i*.08],.065,pearl);
        beam([-.93,.04,.46],[-.46,.06,.86],.13,ink);beam([.63,.07,-.26],[1.15,.04,-.36],.114,coral);
        return
      }
      if(role==='mooring'){
        B(0,.02,0,.77,.13,.69,ink);drum(0,.14,0,.195,.54,iron);
        drum(0,.68,0,.29,.14,ink);drum(0,.45,0,.24,.12,sand);
        return
      }
      if(role==='nets'||role==='timber'){
        for(let i=0;i<3;i++)for(let j=0;j<3-i;j++)B(0,i*.31,(j-1+i*.5)*.3,1.4,.29,.28,i%2?oak:cedar);
        pair(s=>B(s*.4,0,0,.085,.9,.95,role==='nets'?teal:bark));return
      }
      if(role==='cot'||role==='lodge'){
        const cot=role==='cot',frame=cot?slate:oak;
        B(0,.29,0,1,.15,1.63,frame);B(0,.44,0,1.03,.17,1.67,pearl);
        B(0,.47,.2,1.08,.26,1.13,cot?mint:cherry);B(0,.62,-.55,.8,.17,.37,butter);
        B(0,.52,-.25,1.1,.23,.15,pearl);B(0,.51,.53,1.1,.23,.06,cot?teal:honey);
        pair(s=>{
          B(0,.33,s*.82,1,.34-s*.18,.08,frame);
          pair(t=>B(t*.47,0,s*.82,.13,.81-s*.2,.13,frame))
        });
        if(cot){B(-.56,.12,-.66,.047,1.56,.05,iron);B(-.44,1.68,-.66,.31,.055,.05,iron);B(-.33,1.29,-.66,.18,.37,.14,pearl)}
        return
      }
      if(role==='engine'){
        B(0,0,0,1.25,1.41,1.03,teal);B(0,1.42,0,1.32,.12,1.07,iron);
        B(0,.28,.54,1,.78,.03,ink);
        for(let j=0;j<6;j++)B(0,.33+.12*j,.56,.91,.056,.05,slate);
        B(.39,1.16,.56,.14,.16,.05,gold);return
      }
      if(role==='seats'||role==='table'||role==='cafe'){
        pair(s=>B(s*.56,0,0,.12,.64,.54,iron));
        B(0,.54,0,1.66,.17,.82,role==='seats'?teal:oak);
        if(role==='seats')B(0,.67,-.36,1.66,.65,.15,teal);
        else {B(0,.69,0,1.5,.05,.77,pearl);pair(s=>B(s*.42,.72,.1,.31,.065,.28,butter));B(0,.71,-.12,.15,.44,.15,teal)}
        return
      }
      B(0,0,0,1.2,1.7,.69,role==='clinic'?pearl:role==='barracks'?iron:bark);
      if(role==='clinic'){
        B(0,.82,.35,.8,.21,.04,cherry);B(0,.53,.36,.21,.8,.05,cherry)
      }else for(let j=0;j<3;j++){
        B(0,.1+j*.53,0,1.26,.09,.8,cedar);
        for(let i=0;i<5;i++)B((i-2)*.216,.19+j*.53,.27,.18,.27+i%2*.12,.22,[teal,sand,slate,coral,mint][(i+j)%5])
      }
      return
    }
    switch (kind) {
      case 'paper':return paperDocument(role);
      case 'receiver':case 'freezer':case 'monitor':case 'dynamo':return apparatus(kind);
      case 'bunk':case 'bedfoot':case 'heater':case 'shelf':case 'recorder':case 'recording':
      case 'microscope':case 'analysed':case 'locker':case 'emptyLocker':case 'firstaid':case 'emptyAid':
        return furnishings(kind);
      case 'watchpost':return watchpost();
      case 'gate':case 'raisedGate':return gate(kind==='raisedGate');
      case 'station':case 'boathouse':return fieldHouse(kind==='station');
      case 'dome':return observatory();
      case 'radar':return antenna();
      case 'forecast':case 'tracking':return forecast(kind==='tracking');
      case 'fan':return fan();
      case 'lift':case 'hatch':return hatch(kind==='lift');
      case 'console':case 'online':return terminal(kind==='online');
      case 'labLamp':
        drum(0,0,0,.22,.12,ink);drum(0,.12,0,.16,.33,'#8dffff');drum(0,.45,0,.19,.065,iron);
        return drum(0,.515,0,.13,.02,'#cefff8');
      case 'tank':
        drum(0,0,0,.46,.24,ink);drum(0,.23,0,.376,1.38,['#62e3da','#338d9f','#57d6db','#95fbea']);
        for(const y of [.26,1.39])drum(0,y,0,.435,.13,iron);
        for(const x of [-.34,.34])B(x,.24,0,.081,1.35,.17,slate);
        drum(0,1.58,0,.42,.17,pearl);drum(0,1.75,0,.23,.12,coral);
        return B(0,.74,.381,.36,.35,.057,ink);
      case 'cabin': return cabin();
      case 'largeCabin': return largeCabin();
      case 'workshop': return workshop();
      case 'accessoryBench': return accessoryBench();
      case 'slotMachine': return slotMachine();
      case 'grassNest': return grassNest();
      case 'roulette': return roulette();
      case 'gym': return gym();
      case 'alchemy': return alchemy();
      case 'smithy': return smithy();
      case 'blastFurnace': return blastFurnace();
      case 'metallurgy': return metallurgy();
      case 'enchant': return enchant();
      case 'market': case 'armsMarket': case 'supplyMarket': case 'foodMarket': return market();
      case 'factory': return factory();
      case 'greenhouse': return greenhouse();
      case 'tower': return tower();
      case 'sentinel': return sentinel();
      case 'boat': return role==='portrait'?ferryman():boat();
      case 'dock': return dock();
      case 'millHatch':
        B(0,.02,0,1.32,.09,1.32,ink);
        for(const s of [-1,1]){
          B(s*.65,.07,0,.13,.16,1.5,oak);B(0,.07,s*.65,1.4,.16,.13,cedar);
          B(s*.48,.06,0,.07,.07,1.12,iron);
          B(s*.55,.12,-.48,.13,.46,.18,cedar)
        }
        for(let i=-2;i<=2;i++)B(0,.104,i*.22,1,.036,.072,honey);
        B(0,.56,-.48,1.24,.1,.16,iron);return;
      case 'millBrake':{
        B(0,0,0,1.04,.19,.88,bark);B(0,.18,0,.72,.61,.56,iron);
        B(0,.74,0,.84,.15,.67,honey);
        const z=role==='open'?-.46:.42;
        beam([0,.81,0],[0,1.62,z],.125,ink);
        B(0,1.51,z,.71,.23,.23,coral);B(0,1.7,z,.63,.045,.21,'#ff9777');
        for(const s of [-1,1])B(.36*s,1.47,z,.07,.27,.26,bark);
        B(0,.34,.29,.36,.24,.064,role==='open'?iron:gold);return
      }
      case 'millCore':millGear(0,.03,0,.75,12);drum(0,.46,0,.29,.23,cherry);return;
      case 'nurseryGate':return nurseryGate();
      case 'fence': return fence();
      case 'woodDoor':case 'fenceGate':return homeDoor(kind==='fenceGate',role==='open');
      case 'sofa': return sofa();
      case 'chair': return chair();
      case 'bench': return bench();
      case 'oven': return oven();
      case 'cuttingBoard': return cuttingBoard();
      case 'recipeStand': return recipeStand();
      case 'pot': return pot();
      case 'stove': return stove();
      case 'waterPurifier': return waterPurifier();
      case 'mill': return mill();
      case 'loadoutStation': return loadoutStation();
      case 'expeditionPost': return expeditionPost();
      case 'quarry': return quarry();
      case 'lumberyard': return lumberyard();
      case 'lamp': return lamp();
      case 'sign': return sign();
      case 'door': return door();
      case 'radio': return radio(false);
      case 'radioUsed': return radio(true);
      case 'cargoBlock': return cargoBlock();
      case 'parcel':
        // Kraft flaps, a sea-green seal and a waybill visible from either side.
        B(0,0,0,.76,.07,.66,oak);
        B(0,.06,0,.76,.49,.66,honey);
        B(0,.53,0,.78,.075,.68,pine);
        B(0,.604,0,.78,.008,.04,cedar);
        B(-.2,.13,0,.15,.49,.7,teal);
        B(-.2,.55,0,.05,.076,.71,mint);
        for(const s of [-1,1]){
          B(.1,.16,.335*s,.36,.28,.02,pearl);
          B(.05,.33,.35*s,.17,.046,.02,ink);
          B(.09,.23,.35*s,.25,.044,.02,slate);
          B(.21,.32,.35*s,.084,.084,.02,coral);
          B(.385*s,.18,0,.02,.21,.08,oak);
          Q([[.4*s,.34,-.14],[.4*s,.34,.14],[.4*s,.48,0]],oak)
        }
        return;
      case 'warehouse':
        B(0,0,0,.94,.12,.92,bark);
        B(0,.12,0,.86,.7,.82,oak);
        for(const y of [.16,.36,.56])B(0,y,0,.89,.175,.85,cedar);
        for(const x of [-.34,.34]){
          B(x,.03,0,.095,.81,.91,iron);
          for(const y of [.2,.62])B(x,y,.46,.056,.056,.035,butter)
        }
        B(0,.78,0,.96,.1,.94,bark);
        B(0,.88,0,.94,.075,.9,teal);
        for(const z of [-.33,0,.33])B(0,.955,z,.96,.045,.07,mint);
        B(0,.48,.46,.25,.33,.066,bark);
        B(0,.54,.5,.18,.2,.055,gold);
        B(0,.6,.53,.06,.08,.02,ink);
        return;
      case 'container': return storage(role,used);
    }
  }
  window.Buildings = {make,homeModel,smithyModel,sentinelModel,street,hull,cabin,landmark,propModel};
})();
