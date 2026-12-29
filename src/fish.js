// Roll once at the bite. Only the species, length (mm) and mass (g) travel
// with a catch. The fight and the market both use those same measurements.
window.Fish=(()=>{
  'use strict';
  const species={
    silverSprat:{name:'银鳞鲱',quality:0,chance:17,price:2,min:120,max:250,build:9,
      text:'银亮的小鱼成群绕着栈桥游。鱼群一转身，水下就像洒了一把碎银。'},
    stripedMackerel:{name:'斑纹鲭',quality:0,chance:13,price:4,min:200,max:410,build:11,
      text:'青背上的波纹一直延伸到尾柄。它追逐小鱼时常常冲出水面。'},
    coralBream:{name:'珊瑚鲷',quality:1,chance:9,price:7,min:240,max:460,build:18,
      text:'金色的鳍在浅水里格外醒目。它用坚硬的牙齿啄开礁石上的小贝。'},
    blueBass:{name:'深蓝鲈',quality:2,chance:6,price:12,min:320,max:610,build:13,
      text:'蓝背上点着浅色的斑点。它总在暗礁边静候猎物靠近。'},
    violetGrouper:{name:'紫星石斑鱼',quality:3,chance:4,price:23,min:380,max:740,build:19,
      text:'紫色鳞片上缀着一簇簇亮斑。老船长说，每条鱼背上都是不同的星图。'},
    goldenTuna:{name:'金鳍金枪鱼',quality:4,chance:2,price:48,min:530,max:990,build:14,
      text:'平时只在远海出没。游过岛边时，金色的尾鳍会在浪尖一闪而过。'},
    prawn:{name:'对虾',unit:'只',shape:'whiskers',quality:0,chance:14,price:3,min:100,max:230,build:8,
      text:'青灰色的薄壳下透出半透明的虾肉，虾背上有一道道深色横纹。'},
    squid:{name:'鱿鱼',unit:'只',shape:'mantle',quality:1,chance:11,price:5,min:180,max:460,build:7,
      text:'筒身细长，薄皮上散着紫褐色斑点。两片三角形的鳍下是厚实的白肉。'},
    octopus:{name:'章鱼',unit:'只',shape:'arms',quality:1,chance:8,price:9,min:240,max:850,build:5,
      text:'紫褐色的表皮下裹着紧实的肌肉。八条腕足根部粗壮，内侧密布乳白色吸盘。'},
    swimmingCrab:{name:'梭子蟹',unit:'只',shape:'shell',quality:2,chance:5,price:17,min:110,max:240,build:48,
      text:'背甲呈梭形，青灰色的壳面上散布着白斑。掰开蟹螯，里面是成丝的白肉。'},
    yellowCroaker:{name:'大黄鱼',quality:3,chance:3,price:32,min:320,max:720,build:12,
      text:'背部灰青，鱼腹金黄。鳞片细密，鱼肉白嫩，沿着脊骨能分出整片鱼柳。'},
    lobster:{name:'龙虾',unit:'只',shape:'claws',quality:4,chance:1,price:72,min:280,max:680,build:23,
      text:'深色硬壳带着斑驳的青褐纹路。肉最厚的地方在两只大螯和分节的虾尾里。'},
    cod:{name:'鳕鱼',quality:2,chance:7,price:10,min:340,max:780,build:10,
      text:'背上有三段背鳍，灰褐的斑纹下横贯一道浅色侧线。肉厚而白，切成鱼排后很适合裹粉油炸。'}
  };
  // Keep market price indices in insertion order, but rank fights by rarity.
  const ids=Object.keys(species).sort((a,b)=>species[b].chance-species[a].chance);
  const isFish=k=>typeof k==='string'&&Object.hasOwn(species,k);
  function choose(random){
    let ticket=random()*100;
    for(const k of ids)if((ticket-=species[k].chance)<0)return k;
    return ids.at(-1)
  }
  // Weight scales with volume. Individuals of equal length vary by ±12%.
  const grams=(f,mm,roll)=>Math.round(f.build*(mm/100)**3*(.88+.24*roll));
  for(const f of Object.values(species)){
    f.unit??='条';
    f.light=grams(f,f.min,0);f.heavy=grams(f,f.max,1)
  }
  function roll(random=Math.random,k=choose(random)){
    const f=species[k];
    const mm=Math.min(f.max,f.min+Math.floor(random()*(f.max-f.min+1)));
    return {k,n:1,mm,g:grams(f,mm,random())}
  }
  function valid(k,i){
    if(!isFish(k)||!Number.isInteger(i?.mm)||!Number.isInteger(i.g))return false;
    const f=species[k];
    return (i.k===undefined||i.k===k)&&i.mm>=f.min&&i.mm<=f.max&&
      i.g>=grams(f,i.mm,0)&&i.g<=grams(f,i.mm,1)
  }
  function growth({k,mm,g}){
    const {min,max,light,heavy}=species[k];
    return .6*(mm-min)/(max-min)+.4*(g-light)/(heavy-light)
  }
  const difficulty=i=>.65*ids.indexOf(i.k)/(ids.length-1)+.35*growth(i);
  const size=i=>(i.k==='swimmingCrab'?'甲宽 ':'')+(i.mm/10).toFixed(1)+' cm · '+i.g+' g';
  return {species,isFish,roll,valid,growth,difficulty,size}
})();
