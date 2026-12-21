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

  function make(kind,g) {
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
    switch (kind) {
      case 'cabin': return cabin();
      case 'workshop': return workshop();
      case 'factory': return factory();
      case 'greenhouse': return greenhouse();
      case 'tower': return tower();
      case 'boat': return boat();
      case 'dock': return dock();
      case 'fence': return fence();
      case 'bench': return bench();
      case 'lamp': return lamp();
      case 'sign': return sign();
      case 'door': return door();
      case 'radio': return radio(false);
      case 'radioUsed': return radio(true);
      case 'cargoBlock': return cargoBlock();
      case 'crate': return chest(false);
      case 'opencrate': return chest(true);
    }
  }
  window.Buildings = {make};
})();
