window.World = (()=>{
  'use strict';
  const {hash}=Iso, key=(x,z)=>x+','+z, dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const size={cabin:[3.7,2.9],tower:[1.8,1.8],workshop:[2.6,1.8],factory:[3.4,2.6],greenhouse:[3.2,2.5],bench:[1.6,.7],fence:[1,.45],lamp:[.45,.45],sign:[.6,.5],pine:[.78,.78],apple:[.85,.85],rock:[.86,.86],ore:[.9,.9],bush:[.6,.6],dock:[2,4],boat:[3.1,1.5]};
  const db={
    wood:'木材',stone:'石材',iron:'铁片',block:'草土块',seed:'萝卜种子',spore:'硝黄草籽',turnip:'白萝卜',herb:'硝黄草',
    med:'药膏',core:'精密核心',brassKey:'黄铜钥匙',pass:'港区通行证',blueprint:'枪械图纸',lens:'聚光镜片',ammo:'弹药',
    sword:'短剑',gun:'转轮枪',bow:'猎弓',pick:'采掘镐',carry:'搬运',hoe:'锄头',hammer:'建造锤',water:'洒水壶',
    cabin:'木屋',workshop:'工坊',tower:'灯塔',factory:'枪械厂',greenhouse:'温室',lamp:'路灯',fence:'木栅栏',bench:'长椅',sign:'路牌',boat:'帆船',dock:'码头',
    apple:'苹果树',rock:'石块',ore:'矿石',pine:'松树',bush:'灌木',
    scout:'拾荒者',warden:'守卫',gunner:'枪手',ranger:'游侠',axe:'采集',map:'航海图',bag:'背包',book:'工坊手册',shirt:'衣橱',people:'岛民'
  };
  const jobs={scout:'拾取敌人掉落物时额外获得 1 铁片',warden:'短剑伤害提升，最大生命提升至 130',gunner:'转轮枪射速和伤害提升',ranger:'猎弓射速和伤害提升，移动更快'};
  const recipes={
    cabin:{wood:10,stone:6},workshop:{wood:6,stone:4},factory:{wood:8,iron:5,core:1},greenhouse:{wood:7,stone:4,lens:1},
    fence:{wood:1},lamp:{wood:1,iron:1},bench:{wood:2},sign:{wood:1},tower:{stone:12,wood:6,core:1}
  };
  const tech={factory:'blueprint',greenhouse:'lens'};
  const craft={sword:{wood:2,iron:2},gun:{iron:4,wood:2},ammo:{herb:1,iron:1},bow:{wood:4,herb:1},med:{turnip:1},pass:{iron:3,wood:2,core:1},seed:{wood:1},spore:{stone:1},block:{stone:1}};
  const count={ammo:24,med:2,seed:4,spore:3,block:4};
  const add=(bag,items,sign=1)=>{for(const [k,n] of Object.entries(items))bag[k]=(bag[k]||0)+n*sign};
  const afford=(bag,cost)=>Object.keys(cost).every(k=>(bag[k]||0)>=cost[k]);
  const names=items=>Object.keys(items).filter(k=>items[k]).map(k=>db[k]+' ×'+items[k]).join('　');
  function initial(){
    const objects=[],put=(kind,x,z,extra)=>objects.push({kind,x,z,y:0,...extra});
    put('cabin',-3.7,-2.1);put('tower',-7,2);put('workshop',3.9,-2.8);
    put('lamp',-1.3,-.8);put('lamp',1.22,5);put('sign',-1.5,4.35);put('bench',-4.7,2.4);
    put('dock',0,7.25);put('boat',2.62,8.2,{y:-.53});
    for(let x=2;x<=5;x++)put('fence',x,.05);
    for(let x=-6;x<=-4;x++)put('fence',x,1.58);
    const groups={
      pine:[[-8,-2],[-7,-4],[-6,-3],[-5,-5],[-3,-5],[0,-5],[2,-6],[5,-5],[7,-3],[9,-1],[8,2],[-9,0]],
      apple:[[.1,-3.2],[-7,-.3],[7,.5],[-4,4.9],[6,4]],
      rock:[[-8,1],[-6,4],[2,-4],[-3,5],[6,-1],[8,1],[4,5]],
      ore:[[-6,-1],[6,-3],[-1,-5]],bush:[[-5,3.65],[-5.95,1],[1,-3],[-2,5],[7,2],[-3.3,-4],[4,-5]]
    };
    for(let [kind,cells] of Object.entries(groups))for(let [x,z] of cells)put(kind,x,z,{resource:true});
    const plots={};
    for(let z=1;z<=2;z++)for(let x=2;x<=5;x++){
      let plant=x===2?'turnip':x===3?'herb':null;
      plots[key(x,z)]={x,z,y:0,plant,water:!!plant,age:x===2?50:12};
    }
    return {version:1,clock:0,day:1,minute:480,level:0,objects,plots,edits:{},bag:{wood:14,stone:10,iron:3,block:12,med:3,seed:6,spore:5,ammo:12},job:'scout',weapon:'sword',upgrade:0,blueprints:[],friends:[],queue:[1,2,3],skin:0,custom:[],audio:true,raids:0,returned:0,crops:0,lastWork:0,harvests:0,log:[],cleared:[],nextSeed:0};
  }
  // Integer cells are indexed by the height of their top face. Gaps remain air.
  const bottom=-5;
  function coast(x,z,level){
    if(level&&z>=6&&x>=-1&&x<=5)return coast(x,z,0);
    const a=Math.atan2(z,x),r=Math.hypot(x/(9.85+level*1.85),z/(6.85+level*1.55));
    return (1+.047*Math.sin(5*a+.8)+.044*Math.cos(3*a)+.032*Math.cos(8*a)+.045*(hash(x,z)-.5)-r)*7;
  }
  function dock(x,z){return Math.abs(x)<=.5&&z>=5.5&&z<=9.45}
  function home(s){
    const cols=Object.create(null), tiles=[],byCell=Object.create(null);
    for(let z=-13;z<=13;z++)for(let x=-17;x<=17;x++){
      const id=key(x,z),margin=coast(x,z,s.level);
      const raised=(z<=-5&&margin>.2&&x<-1)||(z<=-4&&x>5&&margin>.2);
      const base=margin>0?(raised?1:0):null;
      let col=s.edits[id]|| (base===null?[]:Array.from({length:base-bottom+1},(_,i)=>i+bottom));
      if(!col.length)continue;
      cols[id]=col;
      let tile={x,z,y:col.at(-1),margin,kind:margin<.91&&base!==null&&col.at(-1)===base?'sand':'grass'};
      if((Math.abs(x)<1&&z>=0&&z<=5)||(z===0&&x>=-4&&x<=4)||(z===-1&&x>=2&&x<=5)||(x===-4&&z<0&&z>=-2))tile.kind='path';
      tiles.push(tile);byCell[id]=tile;
    }
    const get=(x,z)=>cols[key(Math.round(x),Math.round(z))];
    const floor=(x,z,feet=9)=>{
      if(Math.abs(x)<.96&&dock(0,z))return 0;
      let col=get(x,z);if(!col)return null;
      for(let i=col.length-1;i>=0;i--){
        let h=col[i];if(h<=feet+1&&!col.includes(h+1)&&!col.includes(h+2))return h;
      }
      return null;
    };
    const roof=(x,z,y)=>(get(x,z)||[]).some(h=>h>y+2);
    const objects=s.objects;
    function obstacle(x,z,pad=.12){
      return objects.find(o=>{const wh=size[o.kind];return wh&&o.kind!=='dock'&&Math.abs(o.x-x)<wh[0]/2+pad&&Math.abs(o.z-z)<wh[1]/2+pad})
    }
    for(const o of objects)if(!['dock','boat'].includes(o.kind))o.y=get(o.x,o.z)?.at(-1)??0;
    return {tiles,get,floor,roof,objects,obstacle,byCell,home:true,theme:'home',
      visible:(x,z,cut)=>get(x,z)?.filter(h=>h<=cut).at(-1)??null};
  }
  function raid(map){
    const tiles=[],byCell=Object.create(null),objects=map.objects.map(o=>({...o,y:0})),blocked=new Map();
    let theme=map.theme;
    for(let z=0;z<map.h;z++)for(let x=0;x<map.w;x++){
      const c=map.grid[z][x];if(c==='~')continue;
      const kind=({'#':'wall','=':'bridge',':':theme==='snow'?'snowpath':'path','.':theme==='snow'?'snow':'grass'})[c];
      const t={x,z,y:kind==='wall'?1.35:0,kind};tiles.push(t);byCell[key(x,z)]=t;
    }
    objects.push({x:map.exit[0],z:map.exit[1],y:0,kind:'exit',name:'撤离点'});
    for(let o of objects)if(['rock','ore','pine','apple','bush','door'].includes(o.kind))blocked.set(key(o.x,o.z),o);
    function solid(x,z){
      const id=key(Math.round(x),Math.round(z)),t=byCell[id],o=blocked.get(id);
      return !t||t.kind==='wall'||!!o&&!o.open;
    }
    return {theme,tiles,byCell,objects,solid,home:false,map,floor:(x,z)=>solid(x,z)?null:0,visible:(x,z)=>byCell[key(x,z)]?.y??null}
  }
  function overlaps(x,z,kind,o){
    const [w,d]=size[kind]||[.95,.95],[a,b]=size[o.kind]||[.8,.8];
    return Math.abs(o.x-x)<(w+a)/2-.01&&Math.abs(o.z-z)<(d+b)/2-.01
  }
  function buildError(s,w,p,kind,x,z){
    let [a,b]=size[kind],y=w.floor(x,z);
    if(y==null)return '需要陆地';
    if(Math.hypot(x-p.x,z-p.z)>5.25)return '请靠近建造位置';
    if(s.objects.some(o=>overlaps(x,z,kind,o))||overlaps(x,z,kind,p)||overlaps(x,z,kind,{x:0,z:1}))return '这里已有物体或占用了出生点';
    for(let i=Math.floor(x-a/2+.5);i<=Math.ceil(x+a/2-.5);i++)for(let j=Math.floor(z-b/2+.5);j<=Math.ceil(z+b/2-.5);j++){
      if(w.floor(i,j)!==y||w.floor(i,j,p.y)!==y||s.plots[key(i,j)])return '需要同一高度的空地';
    }
    if(tech[kind]&&!s.blueprints.includes(tech[kind]))return '尚未解锁科技';
    if(!afford(s.bag,recipes[kind]))return '材料不足';
    return ''
  }
  return {home,raid,initial,bottom,coast,dist,db,key,size,jobs,recipes,tech,craft,count,afford,add,names,buildError,overlaps};
})();
