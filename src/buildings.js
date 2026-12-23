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

  // Eight reusable flame poses keep the mesh cache bounded during play.
  const smithyModel=(lit,t=0)=>lit?'smithy:lit:'+Math.floor(t*10)%8:'smithy';

  function make(model,g) {
    const [kind,role='weather',option,used]=model.split(':');
    const kit=Number(option)||0;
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
    const facing=kind==='smithy'||kind==='station'||kind.startsWith('stationCut')?0:option!=null?Number(option):
      ['locker','emptyLocker','microscope','analysed'].includes(kind)?-1:['heater','firstaid','emptyAid'].includes(kind)?1:0;
    if(facing){
      const out=g;
      g={
        box(x,y,z,w,h,d,c){out.box(z*facing,y,-x*facing,d,h,w,c)},
        face(points,c){out.face(points.map(([x,y,z])=>[z*facing,y,-x*facing]),c)}
      }
    }
    const B = (...args) => g.box(...args);
    const Q = (...args) => g.face(...args);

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
    function market(arms=false,field=false) {
      const cloth=field?'#394568':arms?'#aa3741':teal,trim=field?'#f8aa45':arms?'#ffd786':pearl;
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
      if(field){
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

    function boat() {
      // A shallow clinker hull with pointed bow, white waterline and curved gunwale.
      const hull = [[-1.437,.453],[-.949,.69],[.137,.711],[.951,.49],[1.58,0],
        [.951,-.49],[.137,-.711],[-.949,-.69],[-1.437,-.453]];
      function strake(s,y) {
        return hull.map(([x,z]) => [x*s,y+s*.092*x*x,z*s]);
      }
      function band(k,y,K,Y,c) {shell(strake(k,y),strake(K,Y),c,false)}
      band(.759,-.173,.861,.048,ink);
      band(.861,.048,.899,.131,pearl);
      band(.899,.131,.964,.356,'#236488');
      band(.963,.353,.974,.416,teal);
      band(.974,.413,1,.485,honey);
      band(1,.485,.883,.485,pine);
      band(.883,.485,.816,.264,oak);
      const floor = strake(.841,.273);
      floor.forEach((p,i) => Q([[0,.261,0],p,floor[(i+1)%floor.length]],cedar));
      for (const x of [-.964,-.418,.47,.853]) B(x,.36+.084*x*x,0,.219,.089,x>.56 ? .847 : 1.092,pine);
      B(-1.464,.095,0,.124,.644,.106,oak);
      B(-1.192,.658,0,.669,.086,.089,cedar);
      // Rigging.
      const mast = .153;
      drum(mast,.259,0,.071,2.562,oak);
      beam([mast,2.655,0],[-1.349,.654,0],.033,bark);
      beam([mast,2.696,0],[1.488,.691,0],.032,bark);
      beam([-.978,.921,0],[.236,.834,0],.075,cedar);
      pennant(mast,2.739,0,.363,.636);
      // The mainsail swells toward the camera. A small jib balances the bow.
      function sail(a,b,h,span,colors) {
        const P = (t,u) => [a + (b-a)*(1-t)*u,h+span*t+.087*u*(1-t),
          .042+.174*Math.sin(u*Math.PI)*(1-t)+.073*Math.sin(t*Math.PI)];
        const strips = colors.length;
        for(let i=0;i<strips;i++) for(let j=0;j<5;j++) {
          const t=i/strips, T=(i+1)/strips, u=j/5, U=(j+1)/5;
          const c = colors[i];
          Q([P(t,u),P(t,U),P(T,u)],c);
          if (T<1) Q([P(t,U),P(T,U),P(T,u)],c);
        }
        return P;
      }
      const P = sail(.104,-1.041,.889,1.814,[coral,pearl,pearl,pearl,pearl,pearl,pearl,coral]);
      sail(.24,1.344,.867,1.632,[coral,pearl,pearl,pearl,pearl,pearl]);
      // Four-point navigation star.
      const [x,y,z] = P(.395,.421);
      const compass = [[0,.301],[.081,.081],[.217,0],[.081,-.081],[0,-.297],[-.081,-.081],[-.223,0],[-.081,.081]];
      const tip = (u,v) => [x+u,y+v+.308*u,z+.041];
      compass.forEach(([u,v],i) => {
        const [U,V] = compass[(i+1)%8];
        Q([tip(0,0),tip(u,v),tip(U,V)],teal);
      });
      // Coiled rope and a small provision locker.
      drum(-.916,.542,.171,.163,.081,cedar);
      drum(-.916,.623,.171,.131,.067,pine);
      drum(-.916,.69,.171,.049,.012,oak);
      B(.664,.51,.109,.397,.207,.345,oak);
      B(.664,.717,.109,.414,.079,.373,honey);
      B(.664,.654,.301,.071,.11,.043,gold);
      // Life ring on the near gunwale.
      disk(-.66,.351,.742,.21,pearl);
      B(-.66,.161,.761,.087,.379,.034,coral);
      B(-.66,.313,.761,.397,.081,.034,coral);
      disk(-.66,.351,.789,.098,ink);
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
    function sign() {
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
    function chest(open) {
      B(0,0,0,.839,.454,.622,bark);
      B(0,.072,0,.857,.286,.636,cedar);
      B(0,.359,0,.889,.09,.657,gold);
      for(const s of [-1,1]) B(s*.316,.017,0,.083,.419,.674,iron);
      if(open) {
        B(0,.447,0,.66,.019,.448,ink);
        B(0,.427,-.263,.887,.522,.155,oak);
        B(0,.481,-.181,.739,.387,.034,bark);
        B(0,.92,-.262,.89,.075,.184,honey);
      } else {
        B(0,.445,0,.899,.121,.662,oak);
        B(0,.566,0,.866,.096,.497,cedar);
        B(0,.661,0,.856,.056,.281,honey);
        for (const x of [-.316,.316]) {
          B(x,.449,0,.097,.122,.693,gold);
          B(x,.571,0,.097,.094,.521,gold);
          B(x,.665,0,.097,.063,.294,pine);
        }
        B(0,.259,.361,.213,.244,.088,gold);
        B(0,.337,.413,.061,.109,.036,ink);
      }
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
        B(.99*s,1.14,1.05,.5,.65,.06,'#ffde77');
        B(.99*s,1.12,1.11,.055,.73,.072,trim);
        B(.99*s,1.44,1.11,.53,.055,.073,trim);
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
      if(low)return;
      const windowAt=u=>{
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
    if(kind.startsWith('stationCut'))return stationCut(Number(kind.slice(10)));
    if(kind==='guideLamp'){
      B(0,0,0,.33,.12,.33,ink);B(0,.12,0,.25,.25,.25,butter);B(0,.35,0,.33,.07,.33,iron);return
    }
    if(kind==='stairs'){
      for(let i=0;i<5;i++){
        B(0,0,.48-i*.22,1.38,.13*(i+1),.24,i%2?slate:iron);
        for(const s of [-1,1])B(s*.67,.13*i,.48-i*.22,.09,.8,.1,gold)
      }
      return
    }
    if(kind==='prop'){
      const pair=fn=>{for(const s of [-1,1])fn(s)};
      if(role.startsWith('cargo')){
        const tone=['#ae4837','#326692','#489278','#f2edd9','#e9a82e','#354357'][Number(role.at(-1))];
        B(0,.02,0,1,1.43,1.03,tone);
        for(const x of [-.37,-.13,.13,.37])B(x,.06,0,.11,1.35,1.075,tone);
        for(const y of [.02,1.38])B(0,y,0,1,.08,1.12,iron);
        return
      }
      if(role==='funnel'||role==='crane'){
        B(0,0,0,2.7,.5,2.7,ink);
        if(role==='funnel'){
          B(0,.5,0,2.48,1.2,2.45,pearl);
          for(const y of [.65,1.19])for(let j=-1;j<2;j++)B(j*.7,y,0,.46,.27,2.49,teal);
          B(0,1.7,0,1.85,2.46,1.88,cherry);B(0,3,0,1.88,.45,1.9,pearl);
          B(0,4,0,1.9,.48,1.95,ink)
        }else{
          pair(s=>B(s*.57,.5,0,.32,4,.56,gold));
          for(let i=0;i<10;i++)B(0,.6+.36*i,.35,1.1,.08,.07,iron);
          B(0,4.45,0,7,.35,.5,gold);B(-2,4.76,0,1.45,.86,1.05,teal);
          B(3.2,1.45,0,.08,3,.08,ink);B(3.2,1.16,0,.46,.35,.36,gold)
        }
        return
      }
      if(role==='debris'){
        for(let i=0;i<5;i++){
          B(i*.5-1,.05,.28*Math.sin(i),.62,.25+i*.14,.4,i===3?coral:slate);
          B(i*.48-1,.26+i*.14,.28*Math.sin(i),.59,.08,.38,pearl)
        }
        return
      }
      if(['wing','cockpit','tail'].includes(role)){
        B(0,.14,0,3.8,1.7,2.5,slate);B(0,.52,0,3.86,1.1,2.56,pearl);
        B(0,.77,0,3.89,.27,2.63,coral);
        for(let j=-2;j<=2;j++)B(j*.67,1.17,0,.4,.35,2.61,ink);
        if(role==='wing')pair(s=>{
          B(0,1.35,s*3.2,2.1,.17,4.9,slate);
          B(-.32,.55,s*3,1.77,1,1.1,iron);B(-1.21,.66,s*3,.1,.78,.86,ink);
          B(0,1.44,s*5.6,1.95,.12,.45,coral)
        });
        if(role==='tail'){
          B(-3,.27,0,2.1,.47,2.4,iron);B(-2.8,.74,-1,2,.51,.2,coral);
          B(.75,1.68,0,1.6,2,.31,coral);B(1.1,3.4,0,.84,.75,.32,pearl);B(1,1.6,0,1,.2,5,pearl)}
        if(role==='cockpit'){
          B(-2.7,.36,0,.91,.78,1.32,pearl);B(-2.6,1,0,.54,.12,1.32,teal);
          B(-2,.37,0,1,1.23,2,pearl);B(-2.3,.86,0,.9,.55,1.7,teal)}
        return
      }
      if(role==='lifeboat'||role==='dinghy'){
        B(0,.09,0,3,.28,1.08,ink);B(0,.37,0,3.5,.25,1.2,coral);
        pair(s=>{B(0,.58,s*.55,3.4,.21,.15,pearl);B(s*1.8,.45,0,.3,.26,.77,coral);B(s*.65,.62,0,.31,.09,.96,oak)});
        return
      }
      if(role==='nets'||role==='timber'){
        for(let i=0;i<3;i++)for(let j=0;j<3-i;j++)B(0,i*.31,(j-1+i*.5)*.3,1.4,.29,.28,i%2?oak:cedar);
        pair(s=>B(s*.4,0,0,.085,.9,.95,role==='nets'?teal:bark));return
      }
      if(role==='cot'||role==='lodge'){
        B(0,0,0,1,.44,1.63,iron);B(0,.44,0,1.03,.17,1.67,pearl);
        B(0,.6,.2,1.04,.1,1.18,role==='cot'?mint:cherry);B(0,.62,-.55,.79,.12,.37,butter);
        pair(s=>B(0,.14,s*.82,1,.72,.08,slate));return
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
      case 'workshop': return workshop();
      case 'gym': return gym();
      case 'alchemy': return alchemy();
      case 'smithy': return smithy();
      case 'blastFurnace': return blastFurnace();
      case 'enchant': return enchant();
      case 'market': return market();
      case 'armsMarket': return market(true);
      case 'supplyMarket': return market(false,true);
      case 'factory': return factory();
      case 'greenhouse': return greenhouse();
      case 'tower': return tower();
      case 'boat': return boat();
      case 'dock': return dock();
      case 'fence': return fence();
      case 'woodDoor':case 'fenceGate':return homeDoor(kind==='fenceGate',role==='open');
      case 'sofa': return sofa();
      case 'chair': return chair();
      case 'bench': return bench();
      case 'lamp': return lamp();
      case 'sign': return sign();
      case 'door': return door();
      case 'radio': return radio(false);
      case 'radioUsed': return radio(true);
      case 'cargoBlock': return cargoBlock();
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
      case 'crate': return chest(false);
      case 'opencrate': return chest(true);
    }
  }
  window.Buildings = {make,smithyModel};
})();
