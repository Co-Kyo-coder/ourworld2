// Tidehaven articulated block characters. Shared between the game and the offline modelling kit.
(()=>{
'use strict';
// Shared with the account service. No canvas or browser state is needed to read models.
function createModels(){
// Legacy skin format has no attachments.
const dimensions = {head:[21,20],body:[12,15],leftHand:[6,6],rightHand:[6,6]};
const object=o=>o && typeof o==='object' && !Array.isArray(o);
function readName(value){
  const name=typeof value==='string'?value.trim():'';
  if(!/^[\p{L}\p{M}\p{N}·._ -]{1,12}$/u.test(name))throw Error('名称限 1–12 个字符，可使用文字、数字、空格和 · . _ -');
  return name
}
const validColor=value=>typeof value==='string'&&/^#[a-fA-F0-9]{6}$/.test(value);
function readPalette(value){
  if(!object(value))throw Error('缺少 palette 调色板。');
  for(const [key,color] of Object.entries(value)){
    if(!/^[a-zA-Z0-9]$/.test(key)||!validColor(color))throw Error('调色板的键为单个英文字母或数字，色值请用 #RRGGBB。')
  }
  return value
}
function readLegacy(src,name,palette){
  const fail=why=>{throw Error(why)};
  const readPart=(obj,key,prefix='')=>{
    const [w,h]=dimensions[key], part=obj[key], title=prefix+key;
    if(!Array.isArray(part)||part.length!==h) fail(title+' 须有 '+h+' 行，每行 '+w+' 格。');
    let visible=false;
    part.forEach((row,i)=>{
      if(typeof row!=='string'||row.length!==w) fail(title+' 第 '+(i+1)+' 行的长度应为 '+w+'。');
      for (const [x,c] of [...row].entries()) {
        if(c==='.') continue;
        if(!Object.hasOwn(palette,c)) fail(title+' 第 '+(i+1)+' 行第 '+(x+1)+' 格的颜色未定义。');
        visible=true;
      }
    });
    if(!visible) fail(title+' 不能是全透明部件。');
    return part;
  };
  const out={format:src.format,name,palette};
  for(const key of Object.keys(dimensions)) out[key]=readPart(src,key);
  for(const angle of ['oblique','side','back']) {
    if(src[angle]===undefined) continue;
    if(!object(src[angle])) fail(angle+' 应为包含 head 或 body 的对象。');
    out[angle]={};
    for(const key of ['head','body']) {
      if(src[angle][key]!==undefined) out[angle][key]=readPart(src[angle],key,angle+'.');
    }
  }
  if(src.blink!==undefined){
    if(!object(src.blink)) fail('blink 应为对象。');
    const {eyes,lash,skin}=src.blink, color=k=>typeof k==='string' && Object.hasOwn(palette,k);
    if(typeof eyes!=='string'||!eyes.length||eyes.length>12||![...eyes].every(color)||!color(lash)||!color(skin))
      fail('请检查 blink 的 eyes、lash、skin 色号。');
    out.blink={eyes,lash,skin};
  }
  return out;
}


// The old atlas described surfaces. Give each joint a solid core, then merge
// like-coloured regions into boxes with extra volume for hair, cuffs and boots.
function convertLegacy(skin) {
  const {palette,name}=skin;
  const parts={head:[],body:[],leftHand:[],rightHand:[],leftLeg:[],rightLeg:[]};
  const fallback=Object.keys(palette)[0];
  const tint=(rows,other=fallback)=>{
    const counts=new Map();
    for(const row of rows)for(const c of row)if(c!=='.')counts.set(c,(counts.get(c)||0)+1);
    return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]??other;
  };
  // The old templates used an ink outline. Remove only the outside ink,
  // retaining dark details inside the face and any custom solid-black parts.
  function clean(src) {
    const rows=src.map((row,y)=>[...row].map((c,x)=>c==='X'&&
      [row[x-1],row[x+1],src[y-1]?.[x],src[y+1]?.[x]].some(n=>!n||n==='.')?'.':c).join(''));
    const visible=rows.some(r=>/[^.]/.test(r))?rows:src;
    const filled=visible.map(row=>row.search(/[^.]/));
    const left=Math.min(...filled.filter(i=>i>=0));
    const right=Math.max(...visible.map(row=>row.replace(/\.+$/,'').length));
    const first=filled.findIndex(i=>i>=0);
    if(first<0)return [];
    return visible.slice(first,filled.findLastIndex(i=>i>=0)+1).map(r=>r.slice(left,right));
  }
  const round=n=>Math.round(n*1000)/1000;
  const box=(part,c,...args)=>parts[part].push([...args.map(round),c]);
  function surface(part,rows,width,height,depth,base,relief,reverse=false){
    if(!rows.length)return;
    const cols=rows[0].length, n=rows.length;
    const cells=rows.map(r=>[...r]);
    for(let y=0;y<n;y++)for(let x=0;x<cols;x++){
      const c=cells[y][x];
      if(c==='.')continue;
      const extra=relief((x+.5)/cols,(y+.5)/n,c);
      const same=(i,j)=>cells[j]?.[i]===c&&relief((i+.5)/cols,(j+.5)/n,c)===extra;
      let w=1,h=1;
      while(same(x+w,y))w++;
      rows:while(y+h<n){
        for(let i=x;i<x+w;i++)if(!same(i,y+h))break rows;
        h++;
      }
      for(let j=y;j<y+h;j++)cells[j].fill('.',x,x+w);
      // Back layers are mirrored in local X, preserving the original rear view.
      const sign=reverse?-1:1;
      box(part,c,sign*((x+w/2)/cols-.5)*width,base+height*(1-(y+h)/n),
        sign*(depth+extra)/2,width*w/cols+.002,height*h/n+.002,depth+extra);
    }
  }
  const face=clean(skin.head), hair=tint(face.slice(0,Math.ceil(face.length*.46)));
  const flesh=tint(face.slice(Math.floor(face.length*.55)).map(r=>r.slice(Math.floor(r.length*.23),Math.ceil(r.length*.77))),hair);
  const body=clean(skin.body.slice(0,11)), cloth=tint(body,tint(skin.body));
  const scarf=tint(body.slice(0,3),cloth);
  box('head',flesh,0,0,.1,13,11.9,10);
  box('head',hair,0,7.15,-.35,14.9,5.4,11.6);
  box('head',hair,0,12.3,-.65,12.5,.7,9.1);
  box('head',hair,0,1.25,-3.7,14,8.6,3.9);
  const lock=tint(face.slice(Math.floor(face.length*.36)).map(r=>r.slice(0,3)+r.slice(-3)),hair);
  for(const sign of [-1,1]){
    box('head',lock,sign*6.9,2.35,-1.45,1.2,6.6,8.3);
    box('head',lock,sign*6.95,1.05,3.9,1.15,8.2,2.6);
  }
  const hairDepth=(x,y,c)=>y<.46||x<.16||x>.84||c===hair?1.5:.25;
  surface('head',face,15,13,5.18,0,hairDepth);
  box('body',cloth,0,0,0,7.65,7.5,4.75);
  box('body',scarf,0,5.3,0,8.5,2.2,5.35);
  surface('body',body,8,7.5,2.45,0,(x,y)=>y<.31?.58:.24);
  for(const side of ['left','right']){
    const hand=side+'Hand',leg=side+'Leg',glove=clean(skin[hand]);
    box(hand,tint(glove),0,-1.9,0,3.8,3.8,3.8);
    surface(hand,glove,4,4,1.9,-2,()=>.23);
    const k=side==='left'?6:0,boot=clean(skin.body.slice(11).map(r=>r.slice(k,k+6)));
    const leather=tint(boot,cloth);
    box(leg,leather,0,-5.5,0,3.45,5.5,3.7);
    box(leg,leather,0,-5.5,.35,3.55,1.65,4.45);
    surface(leg,boot,3.5,5.5,1.87,-5.5,(x,y)=>y>.61?.88:.21);
  }
  // Retain detailed rear markings if they fit. Even a fully dithered front
  // stays under budget after its least important accessories are simplified.
  const total=()=>Object.values(parts).reduce((n,part)=>n+part.length,0);
  if(total()>640)for(const key of ['leftHand','rightHand'])parts[key].length=1;
  for(const [part,rows,w,h,d] of [['body',skin.back?.body?.slice(0,11),8,7.5,2.8],['head',skin.back?.head,15,13,6.25]]){
    if(!rows)continue;
    const keep=parts[part].length;
    surface(part,clean(rows),w,h,d,0,()=>.25,true);
    if(total()>640)parts[part].length=keep;
  }
  return {format:'tidehaven-model-2',name,palette:{...palette},parts};
}

// A model is six collections of cuboids. Each box is [x,baseY,z,width,height,depth,paint] in joint space.
const partNames=['head','body','leftHand','rightHand','leftLeg','rightLeg'];
const format='tidehaven-model-2';
const paint={
  X:'#24243a',D:'#713e2b',B:'#c86c26',C:'#e8912e',F:'#ffb83b',G:'#ffd85a',H:'#ffed99',
  T:'#e79872',U:'#ffd196',V:'#ffe7bc',R:'#f08e79',Q:'#28334a',I:'#168776',J:'#45cf9d',W:'#fffef0',
  m:'#134b56',n:'#167665',o:'#20b39a',p:'#98ffbf',a:'#708590',b:'#b2c9c4',e:'#fff8de',
  j:'#392838',k:'#744536',l:'#ac6641',h:'#e0944a',g:'#ffd44a',r:'#e75e3e'
};
function make(name,colors={},style=''){
  const parts=Object.fromEntries(partNames.map(k=>[k,[]]));
  const put=(part,...box)=>parts[part].push(box);
  const head=(...box)=>put('head',...box), body=(...box)=>put('body',...box);
  const pilot=style==='pilot',sprout=style==='sprout',cat=style==='cat';
  // A squared skull with inset eyes. Bangs, earmuffs and locks sit in front of the skull.
  head(0,.35,.16,13.5,10.7,10.9,'V');
  head(0,0,.28,11.6,.7,9.5,'U');
  head(0,6.6,0,14,3,11.5,'U');
  for(const s of [-1,1]){
    head(s*3.15,2.8,5.72,2.25,3.4,.36,'Q');
    head(s*3.15,2.72,5.97,1.7,2.1,.24,'I');
    head(s*3.15,2.58,6.06,1.48,.83,.22,'J');
    head(s*3.15-.48,4.74,6.07,.92,1.04,.4,'W');
    head(s*3.1,5.97,5.92,2.78,.61,.37,'Q');
    head(s*4.68,1.98,5.66,1.7,.72,.22,'R');
    head(s*6.8,2.85,.82,1.48,2.8,2.5,'U');
  }
  head(.07,1.77,5.71,1.33,.4,.28,'T');
  head(0,8.3,-.37,15.8,4.55,13.46,'G');
  head(0,12.79,-.56,13.78,.81,11.45,'H');
  head(0,1.4,-4.65,15,8.4,4.76,'F');
  head(0,1.16,-5.87,14,1.5,2.48,'C');
  for(let i=0;i<6;i++){
    const x=(i-2.5)*2.43,low=[1,2.8,1.65,2.1,.7,1.44][i];
    head(x,low,-6.72,2.55,10-low,1.17,['F','G','F','F','G','F'][i]);
    head(x,low-.27,-6.7,2.21,1.14,1.24,'C');
    head(x,12.8,-.36+i%3*.3,2.06,1.02,8.72+(i%2)*1.45,i%3===0?'G':'H')
  }
  for(const s of [-1,1]){
    head(s*6.99,5.1,-.65,1.8,6,10.7,'F');
    head(s*7.04,pilot?2.18:.16,-2.9,1.69,pilot?4.8:7,4.3,'C');
    head(s*7.35,2.36,-3.34,1.1,7.8,3.66,'F');
    head(s*7.62,4.15,2.69,1.26,6.34,3.5,'G');
    head(s*6.69,pilot?2.7:.48,4.48,1.79,pilot?6.1:9.3,2.62,'F');
    head(s*6.64,pilot?2.5:.16,4.76,1.4,1.65,2.39,'C');
    if(!pilot)head(s*7.14,6.68,4.6,1.31,4.95,2.88,'G')
  }
  // Thick chevron fringe and separated, tiered hair tufts.
  const fringe=[[-6.2,7.2,2.53],[-4.23,7.89,2.37],[-2.37,6.59,2.3],[-.52,7.57,2.6],[1.52,8.64,2.45],[3.45,7.33,2.55],[5.49,7.95,2.68]];
  fringe.forEach(([x,y,w],i)=>{
    head(x,y,5.82,w,12.4-y,1.76,'G');
    head(x,y-.45,5.94,w-.32,1.32,1.74,'F');
    if(i%3!==2)head(x,10.84,6.12,w-.38,.87,1.23,'H')
  });
  if(!style){
    head(-1.33,13.48,-.75,3.43,1.52,4.96,'G');
    head(.65,14.7,-1.4,2.63,1.23,3.1,'H');
    head(4.14,13.36,2.43,2.48,1.17,3.75,'G');
    head(6.41,7.27,6.33,3.12,.73,1.12,'o');
    head(7.29,6.63,6.44,.99,1.95,1.08,'p')
  }else if(sprout){
    head(0,10.1,-.2,18.45,1.05,16.9,'h');head(0,10.87,-.2,18.25,.65,16.6,'g');
    head(0,11.35,-.78,16.4,3.18,14.37,'o');head(0,11.32,-.61,16.61,1.55,14.55,'m');
    head(-.7,14.5,-.65,13.7,.9,11.26,'o');head(-1,15.3,-.7,1.36,2.6,1.4,'m');
    head(-2.86,16.6,-.4,3.36,1.59,3.4,'p');head(1.08,16,-.7,3.14,1.7,2.7,'o')
  }else if(cat){
    for(let s of [-1,1]){
      head(s*5.31,12,-.8,4.8,2.8,4.55,'F');head(s*5.93,14.7,-.67,3.55,1.86,3.76,'G');
      head(s*6.51,16.4,-.56,2.14,1.34,2.46,'D');head(s*5.59,13.44,1.47,2.32,1.82,.82,'R');
      head(s*6.91,-1.73,-4.86,2.55,4.62,3.59,'F')
    }
  }else if(style==='forester'){
    head(0,9.8,-.3,17.3,4.7,15.5,'o');head(0,14.4,-.3,13.2,1.3,12.1,'p');
    head(0,10,6.5,18,1.4,6,'m');head(0,11,7.6,3.2,2.5,.7,'p');
    for(const s of [-1,1])head(s*8.2,3,0,2,5.7,4.8,'m')
  }else if(style==='farmer'){
    head(0,10,-.3,22,1.2,19,'g');head(0,11,-.3,19,1.1,17,'p');
    head(0,11.6,-.3,16,2.1,14.8,'n');head(0,13.5,-.3,15.5,2.3,14,'p');
    head(0,15.7,-.3,12.4,.9,10.6,'g');head(7.5,12.1,5.8,2.9,2.9,3,'o')
  }else if(style==='sailor'){
    head(0,10,0,17.1,3.5,15.3,'m');head(0,12.6,0,18,2.7,16.1,'W');
    head(0,15.2,-.2,14.3,.85,12.8,'W');head(0,10.9,7.8,2.3,2.4,.8,'g');
    for(const s of [-1,1])head(s*5.8,4,-7.8,1.9,7,1.2,'n')
  }else if(style==='weaver'){
    head(0,9,-7,8.6,6.7,6.8,'G');head(0,11,-7,9,1.6,7.1,'o');
    head(0,9,0,16.4,1.2,14.5,'n');head(-6.4,8,7,3.6,2,1.6,'p')
  }else if(pilot){
    head(0,8.88,-.2,16.6,4.46,14.95,'C');head(0,13.21,-.2,14.09,1.38,13.47,'F');
    head(0,8.8,-.15,16.92,2.27,15.35,'j');
    for(const s of [-1,1]){
      head(s*3.97,8.02,7.08,6.43,4.3,2.36,'X');head(s*3.97,8.62,8.16,4.94,3.05,1.06,'m');
      head(s*3.97,9.54,8.6,4.94,1.93,.39,'o');head(s*3.97-.97,10.39,8.86,1.59,.93,.42,'W');
      head(s*7.83,2.63,0,2.36,6.11,5.15,'j');head(s*8.8,3.38,0,1.63,4.66,4.1,'h');head(s*9.61,4.14,0,.72,3.15,2.19,'g')
    }
  }
  body(0,0,0,7.96,7.5,5.42,'e');body(0,0,0,8.21,1.86,5.7,'n');
  body(0,1.65,0,8.37,.91,5.56,'k');body(.11,1.56,2.82,1.81,1.23,.52,'g');
  body(0,5.79,0,9.27,2.3,6.65,'n');body(0,6.87,.25,9.65,1.49,6.79,'o');
  body(-1.73,4.54,3.14,2.48,2.17,1.26,'o');body(-1.73,4.42,3.17,2.54,.59,1.33,'p');
  body(1.06,5.74,3.47,1.15,1.12,.42,'g');
  for(let i=0;i<4;i++)body(-1.18+i*1.14,2.21+i*.9,2.77,1.72,1.13,.58,'l');
  body(0,.76,-3.5,6.68,5.55,2.5,'k');body(0,1.22,-4.66,5.85,4.73,1.23,'l');
  body(0,3.49,-4.86,6.11,2.36,1.5,'h');body(0,3.04,-5.72,1.6,1.49,.32,'g');
  for(const side of ['left','right']){
    const leg=(...a)=>put(side+'Leg',...a),hand=(...a)=>put(side+'Hand',...a);
    leg(0,-2.5,0,3.39,2.61,3.6,'m');leg(0,-4.81,.34,3.44,2.75,4.3,'k');
    leg(0,-3,.32,3.57,.95,4.27,'l');leg(0,-5.49,.48,3.62,1.06,4.81,'j');
    leg(0,-4.71,1.94,3.38,1.38,1.62,'l');
    hand(0,-1.9,0,4,3.92,4.27,'e');hand(0,-1.78,-1.9,4.18,3.82,1.35,'n');
    hand(0,-1.77,-1.06,4.19,3.78,.54,'o');hand(side==='left'?-1.89:1.89,-1.23,.79,1.28,1.94,1.8,'b')
  }
  return {format,name,palette:{...paint,...colors},parts}
}
const builtins=[
  make('杏仁'),
  make('芽芽',{C:'#b44229',F:'#e25b2e',G:'#fc9036',H:'#ffb760',o:'#6bad42',m:'#245745',n:'#408845',p:'#cce655',e:'#fff8c4'},'sprout'),
  make('星铃',{D:'#553c73',C:'#88619f',F:'#b084dc',G:'#dfbef9',H:'#fff0ff',J:'#cd72e8',I:'#7c3eb5',m:'#5e3250',n:'#be3956',o:'#fc6a80',p:'#ffba95',e:'#71569c',b:'#342e65'},'cat'),
  make('渡鸦',{D:'#4e343a',C:'#a04527',F:'#f18b32',G:'#f38f39',H:'#ffdb8e',T:'#bd7149',U:'#e19c6a',V:'#ffbf86',J:'#85e6ff',I:'#2698ce',m:'#163458',n:'#1271a5',o:'#28a5c4',e:'#526687',b:'#475970'},'pilot')
];
const yu=make('小榆',{D:'#252e38',C:'#433339',F:'#67413c',G:'#995b40',H:'#c38755',o:'#77a445',m:'#235755',n:'#35806b',p:'#e0cb78',e:'#ffe5b1'},'sprout');
const guide=make('小满',{D:'#263c53',C:'#295667',F:'#317983',G:'#49b6ab',H:'#96ead1',J:'#fff5ab',I:'#fd9177',m:'#753948',n:'#c95643',o:'#f58b4c',p:'#ffda78',e:'#256c73',b:'#273452'},'sprout');
const alternates={
  lagoon:make('潮汐蓝',{C:'#314564',F:'#357a99',G:'#52acc2',H:'#92e1ed',o:'#87dbe0',m:'#253757',n:'#305780',p:'#fff3ad'},'pilot'),
  peach:make('桃花雨',{C:'#743b51',F:'#c35d70',G:'#fa9b91',H:'#ffd1b6',o:'#c78ad2',m:'#4a366c',n:'#764493',p:'#ffcd99'},'cat')
};
const bridge=make('阿岑',{D:'#343046',C:'#493751',F:'#764563',G:'#a96476',H:'#df9583',m:'#24483f',n:'#348269',o:'#5fbd80',p:'#f2eea3'},'pilot');
const speakers=new Map([
  ['yu',yu],
  ['forester',make('老柏',{C:'#423636',F:'#615350',G:'#897975',H:'#b69f8c',m:'#713934',n:'#b85025',o:'#e57627',p:'#ffcd56',e:'#164d44'},'forester')],
  ['farmer',make('芦婶',{C:'#4c2f36',F:'#763d26',G:'#a85936',H:'#dd9061',m:'#742c39',n:'#b4423b',o:'#ef6554',p:'#ffda70',e:'#427659'},'farmer')],
  ['weaver',make('阿婶',{C:'#424861',F:'#818ca0',G:'#a1aabe',H:'#d4dada',m:'#513854',n:'#844775',o:'#cd657b',p:'#fcde89',e:'#4a6880'},'weaver')],
  ['sailor',make('阿屿',{C:'#2e2c39',F:'#433f4b',G:'#59535c',H:'#756b66',m:'#173456',n:'#2c5a8b',o:'#df5241',p:'#ffe4a4',e:'#e7ebda'},'sailor')]
]);
const speaker=npc=>speakers.get(npc.portrait)||bridge;
// The skin templates include a decorative leather pouch. Replace only its
// exact geometry when displaying a player's real equipment, including peers
// whose skins have been serialized. Keep other custom body parts intact.
const pouch=builtins[0].parts.body.slice(-4),shirts=new WeakMap();
function underPack(body){
  if(!shirts.has(body)){
    const start=body.length-pouch.length;
    const preset=start>=0&&pouch.every((b,i)=>b.every((v,j)=>j===6||v===body[start+i][j]));
    shirts.set(body,preset?body.slice(0,start):body)
  }
  return shirts.get(body)
}
const maxModel=64*1024,maxBoxes=640,maxPNG=2*1024*1024,maxFile=3*1024*1024;
function pngSize(image){
  const prefix='data:image/png;base64,';
  if(typeof image!=='string'||!image.startsWith(prefix))throw Error('立绘只支持内嵌 PNG');
  const body=image.slice(prefix.length);
  if(body.length>4*Math.ceil(maxPNG/3)||body.length%4||!/^[a-zA-Z0-9+/]+={0,2}$/.test(body))throw Error('请使用 2 MiB 以内的 PNG');
  const header=atob(body.slice(0,32));
  const bytes=new DataView(Uint8Array.from(header,c=>c.charCodeAt(0)).buffer);
  if(header.length<24||!header.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR')||body.length/4*3-(body.endsWith('==')?2:body.endsWith('=')?1:0)>maxPNG)
    throw Error('立绘 PNG 格式或大小无效');
  const w=bytes.getUint32(16),h=bytes.getUint32(20);
  if(!w||!h||w>3072||h>3072||w*h>5000000)throw Error('立绘最长边 3072 像素，总计最多 500 万像素');
  return [w,h]
}
function parsePortrait(value){
  const {image,rig='basic',mouth=[.5,.26],faces}=value||{};
  const [w,h]=pngSize(image);
  if(rig==='youba-v1'&&w===1086&&h===1448){
    if(!pngSize(faces).every(n=>n===640))throw Error('表情图集尺寸应为 640 × 640');
    return {image,rig,faces}
  }
  if(rig!=='basic'||!Array.isArray(mouth)||mouth.length!==2||!mouth.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    throw Error('请检查立绘绑定类型、尺寸和嘴部位置');
  return {image,rig,mouth}
}
// Social gestures can only move the six visible joints. They carry no
// executable callbacks, hitboxes, root motion, sounds or references to assets.
function readActions(actions){
  if(!Array.isArray(actions)||actions.length>8)throw Error('actions 最多包含 8 个动作');
  const names=new Set();
  return actions.map((clip,i)=>{
    if(!object(clip))throw Error('动作 '+(i+1)+' 格式错误');
    const name=readName(clip.name),{duration,frames}=clip;
    if(names.has(name))throw Error('动作名称重复：'+name);
    names.add(name);
    if(!Number.isFinite(duration)||duration<.4||duration>6)throw Error(name+' 时长应为 0.4～6 秒');
    if(!Array.isArray(frames)||frames.length<2||frames.length>32)throw Error(name+' 需要 2～32 个关键帧');
    return {name,duration,frames:frames.map((frame,n)=>{
      const t=frame?.t;
      if(!object(frame)||!Number.isFinite(t)||t<0||t>1||(!n?t!==0:t<=frames[n-1].t)||n===frames.length-1&&t!==1)
        throw Error(name+' 关键帧时间须从 0 递增到 1');
      const out={t};
      for(const [part,v] of Object.entries(frame)){
        if(part==='t')continue;
        if(!partNames.includes(part)||!Array.isArray(v)||v.length!==6||
           !v.every((x,k)=>Number.isFinite(x)&&Math.abs(x)<=(k<3?12:180)))
          throw Error(name+' 第 '+(n+1)+' 帧 '+part+' 需要三项位移（±12）和三项角度（±180°）');
        out[part]=v
      }
      return out
    })}
  })
}
function presetActions(table){
  if(!object(table))throw Error('内置动作格式错误');
  return Object.fromEntries(Object.entries(table).map(([key,actions])=>{
    if(!Object.hasOwn(presets,key))throw Error('未知内置外观');
    return [key,parse(JSON.stringify({...presets[key],actions})).actions]
  }))
}
function modelOnly({format,name,palette,parts,actions}){
  return {format,name,palette,parts,...(actions?{actions}:{})}
}
function parse(source){
  const encoder=new TextEncoder();
  const bytes=typeof source==='string'&&source.length<=maxFile?encoder.encode(source).length:Infinity;
  if(bytes>maxFile)throw Error('含立绘的皮肤文件不能超过 3 MiB');
  let data;
  try{data=JSON.parse(source.replace(/^\uFEFF/,''))}catch{throw Error('模型文件不是有效的 JSON')}
  const legacy=data?.format==='tidehaven-skin-1';
  if(!legacy&&data?.format!==format)throw Error('请使用 tidehaven-model-2 或旧版皮肤文件');
  const {portrait,...model}=data;
  const modelBytes=legacy||portrait===undefined?bytes:encoder.encode(JSON.stringify(model)).length;
  if(modelBytes>maxModel)throw Error('三维模型不能超过 64 KiB');
  const name=readName(data.name),palette=readPalette(data.palette),parts={};
  if(legacy)data=convertLegacy(readLegacy(data,name,palette));
  let count=0;
  for(const part of partNames){
    const boxes=data.parts?.[part];
    if(!Array.isArray(boxes)||!boxes.length)throw Error(part+' 需要至少一个方块');
    if((count+=boxes.length)>maxBoxes)throw Error('模型不能超过 '+maxBoxes+' 个方块');
    parts[part]=boxes.map((b,i)=>{
      if(!Array.isArray(b)||b.length!==7||typeof b[6]!=='string'||!Object.hasOwn(palette,b[6])||
         !b.slice(0,6).every((v,k)=>Number.isFinite(v)&&(k<3?Math.abs(v)<=24:v>=.05&&v<=32)))throw Error(part+' 第 '+(i+1)+' 个方块的坐标、尺寸或色号无效');
      return b
    })
  }
  const skin={format,name,palette,parts};
  if(data.actions!==undefined)skin.actions=readActions(data.actions);
  if(!legacy&&portrait!==undefined)skin.portrait=parsePortrait(portrait);
  return skin
}

// Neither the JSON name nor a portrait attachment changes the rendered model.
function signature(m){
  return JSON.stringify(partNames.map(part=>m.parts[part].map(box=>
    JSON.stringify([...box.slice(0,6),m.palette[box[6]].toLowerCase()])).sort()))
}
const [almond,bud,bell,raven]=builtins;
const presets={almond,bud,bell,raven,guide,...alternates};
return {presets,signature,builtins,guide,alternates,speaker,parse,parsePortrait,modelOnly,readName,readActions,presetActions,
  validColor,maxModel,maxBoxes,maxFile,maxPNG,paint,partNames,underPack}
}
if(typeof module!=='undefined')module.exports=createModels;
if(typeof window==='undefined')return;
const {paint,partNames,underPack,...models}=createModels();
const {builtins}=models;

// Solid cuboid rasterizer. Project the six joint transforms into a small
// local colour / depth / object buffer, then composite onto the scene canvas.
const {cos,sin,max,min,round,ceil,floor,abs}=Math;
// Equipment is part of the depth pass but independent of the player's palette
// and selection IDs. The origin is the grip (or the bottom of a carried box).
const propPalette={...paint,steel:'#7194a8',edge:'#c2e6ed',ice:'#f0ffff',slate:'#40566e',
  wrought:'#737584',pewter:'#aba9a7',indigo:'#274463',blueSteel:'#5280ae',
  reef:'#105b63',foam:'#86f1db',pearl:'#c7b9f8',gilt:'#d88b28',wine:'#872244',
  pond:'#278fbf',drop:'#8eeaff',grass:'#80bd4a',moss:'#589a43',lime:'#b3db66',iris:'#9067dd',scarlet:'#e64643'};
const propColors={};
for(const key in propPalette)propColors[key]=parseInt(propPalette[key].slice(1),16);
const haft=[
  [0,-3.9,0,1.5,14.7,1.5,'l'],[0,1,0,1.55,6.9,1.55,'h'],
  [0,-3.5,0,1.8,4.6,1.8,'k'],[0,-3.7,0,1.98,.88,1.98,'F'],
  [0,2,0,1.86,.84,1.86,'G'],[0,7.35,0,1.94,1.9,1.94,'k']
];
function sack(herb){
  const base=herb?'n':'l',main=herb?'o':'h',light=herb?'p':'V';
  const bag=[[0,-5.2,0,5.7,1.2,4.5,base],[0,-4.65,0,6.9,4.2,5.4,main],
    [0,-.55,0,5.7,1.1,4.4,main],[0,.5,0,4.4,1.22,3.4,base],[0,1.62,0,5.7,1,3.8,main],
    [0,.38,0,5.09,.72,3.8,'G'],[0,1.12,0,4.84,.6,3.35,'C']];
  for(const s of [-1,1])bag.push([0,-4.32,2.7*s,4.4,3.77,.24,light],
    [0,-3.98,2.86*s,1.7,2.02,.27,herb?'F':'r'],[-.6,-2.3,2.89*s,1.46,.79,.32,'moss'],
    [.66,-2.15,2.89*s,1.15,1.22,.32,herb?'G':'grass']);
  return bag
}
function turf(){
  const box=[[0,0,0,15.8,12,15.8,'l'],[0,11.9,0,16,3.2,16,'moss'],[0,14.16,0,16,1.6,16,'grass']];
  // Wrap the grass fringe and flecks of gravel around all four faces.
  for(const sign of [-1,1])for(const [x,y,w,h,c] of [
    [-5.7,10,2.7,2.6,'moss'],[-1.3,8.9,2.2,3.4,'moss'],[4,11,3.4,2.1,'moss'],
    [4.3,5.7,1.74,1.3,'k'],[6,7,1.2,1.6,'h'],[-4.9,2.2,1.8,1.2,'k'],
    [-2.9,3.4,2,1.6,'h'],[1,7,1.52,1.5,'h'],[2.4,1.55,1.64,1.5,'k']
  ])box.push([x*sign,y,7.91*sign,w,h,.23,c],[7.91*sign,y,-x*sign,.23,h,w,c]);
  for(const [x,z,w,d,c] of [[-5,2,2,2,'lime'],[-3,.25,2,1.5,'lime'],[3,5,3,1.5,'moss'],
    [5,-4,2,2,'lime'],[-3,-5,2,1.6,'moss'],[2,-2,3,1.5,'lime']])box.push([x,15.7,z,w,.14,d,c]);
  return box
}
const props={
  // The cork grip carries a brass reel. The two narrower sections flex
  // independently so the last eye follows the line under tension.
  fishingRod:[[0,-1.23,-1.46,2.46,2.46,9.1,'h'],[0,-1.39,-6,2.78,2.78,1.42,'m'],
    [0,-1.29,-4.9,2.58,2.58,.75,'F'],[0,-1.2,3.5,2.4,2.4,2.5,'m'],
    [0,-.95,8.2,1.9,1.9,7.8,'n'],[0,-1.12,5.3,2.24,2.24,1.32,'F'],
    [0,-1.05,11.55,2.1,2.1,1.06,'G'],[0,-3.41,4.1,1.52,3.41,1.4,'slate'],
    [0,-5.22,4.1,3.94,3.72,3.72,'pond'],
    ...[-1,1].flatMap(s=>[[s*2,-5.86,4.1,.76,5,3,'F'],[s*2,-4.86,4.1,.76,3,5,'G'],
      [s*2.42,-4.56,4.1,.35,2.4,2.4,'m'],[s*2.73,-3.94,4.1,.65,1.16,1.16,'ice']]),
    [3.27,-3.84,4.9,.7,.96,2.52,'steel'],[4.6,-4.04,6,2.54,1.36,1.32,'k']],
  rodMiddle:[[0,-.74,6,1.48,1.48,12.5,'o'],[0,-.87,10.9,1.74,1.74,1.26,'F'],
    [0,-1.76,11,1.16,1.32,.82,'edge']],
  rodEnd:[[0,-.57,5.5,1.14,1.14,11.36,'p'],[0,-.85,10.15,1.7,1.7,1.5,'scarlet'],
    [0,-.8,11.5,1.6,1.6,1.4,'H']],
  // Terrain sprayer, with a little glass nursery above the brass valve.
  terraform:[[0,-3.6,0,2.3,5,2.6,'k'],[0,-3.7,0,2.6,.95,2.9,'h'],
    [0,.9,2.1,4.3,3.8,8.4,'o'],[0,1,-2,4.55,3.6,1.5,'m'],
    [0,4.65,.65,4.25,1,4.4,'G'],[0,5.65,.65,3.85,3.3,3.8,'p'],
    [0,8.9,.65,3.5,.75,3.35,'n'],[0,9.6,.55,.85,1.5,.9,'moss'],
    [-.85,10,.2,1.75,.92,1.55,'grass'],[.9,10.65,.85,2.2,1.3,1.55,'lime'],
    ...[-1,1].flatMap(s=>[[s*1.95,6.25,.1,.22,2.3,.83,'ice'],
      [s*2.15,1.42,.65,.55,2.6,2.6,'h'],[s*2.46,1.94,.65,.32,1.6,1.55,'G']]),
    [0,.53,5.7,4.55,4.55,1.4,'G'],[0,1.25,8,3.1,3.1,3.3,'slate'],
    [0,1.05,8,3.5,3.5,1,'p'],[0,.45,10.2,4.7,4.7,1.55,'h'],
    [0,.5,11,4.6,4.6,.74,'G'],[0,1,11.5,3.6,3.6,.65,'m'],[0,1.65,11.9,2.3,2.3,.45,'p']],
  terrainPulse:[[0,-1,0,2,2,3.9,'p'],[0,-.61,1.72,1.22,1.22,1.9,'ice']],
  collector:[[0,-1.2,0,6,4.6,6,'g'],[0,-1.5,-2.8,6.4,5.2,1.2,'slate'],
    [0,-1.4,3,6.4,5,1.2,'slate'],[0,3.42,0,3,.5,3,'drop'],
    ...[-1,1].map(s=>[s*3.5,-1.4,0,1.4,3.4,2,'k'])],
  drillBit:[[0,-1.7,4.8,3.4,3.4,2.6,'steel'],[0,-1.1,7.2,2.2,2.2,2.5,'edge'],
    [0,-.6,9,1.2,1.2,1.5,'ice'],[1.5,-.5,4.9,.7,1,2,'ice']],
  saber:[[0,-.5,0,1.3,1.3,7,'r'],[0,-.94,3,5,1.6,1.1,'G'],[0,-.6,9.8,2.9,1.2,13.5,'steel'],
    [1.15,.2,10,.7,.6,13.6,'ice'],[.45,-.46,17,1.9,.88,2.3,'edge'],[1,-.45,18.3,.86,.74,1.3,'ice']],
  maul:[[0,-.7,5,1.5,1.5,18,'l'],[0,-1,1,2,2,2,'G'],[0,-2.6,13,9.7,5.2,5.2,'slate'],
    [0,-2.8,13,2.6,5.6,5.6,'G'],...[-1,1].map(i=>[i*5,-3,13,1.8,6,6,'steel'])],
  crossbow:[[0,-.8,3,2.5,2,12,'l'],[0,1,4,1,1,14,'edge'],[0,-.6,7,14,1.4,1.8,'steel'],
    ...[-1,1].map(i=>[i*7,-.7,5.5,1.2,1.5,4.5,'G']),[0,.4,3.6,14,.36,.4,'e']],
  magicBook:[[0,1,0,1.2,1.4,6,'G'],...[-1,1].flatMap(i=>[
    [i*2.7,.9,0,5.2,.8,6.8,'pond'],[i*2.6,1.7,0,4.6,1,6,'W'],
    [i*4.7,2.2,0,.6,.6,6,'g'],[i*2.6,2.25,0,2.6,.2,.4,'l'],
    [i*2.6,2.25,1,2.6,.2,.4,'l']]),[0,3.5,0,1.5,1.5,1.5,'drop']],
  staff:[[0,-7,0,1.4,17,1.4,'l'],[0,7.6,0,2.3,2,2.3,'G'],[0,10,0,3.7,4.2,3.7,'pond'],
    [0,11,0,4,2.1,4,'drop'],[0,14,0,1.8,1.6,1.8,'ice'],...[-1,1].map(i=>[i*2.5,9,0,1,3,1,'g'])],
  sword:[[0,-.55,0,1.1,1.1,6,'k'],[0,-.94,2.31,5.22,1.64,1.09,'g'],[0,-.65,7.62,2.35,1.09,10.14,'b'],[.84,.15,7.66,.67,.44,9.92,'W'],[0,-.52,13,1.27,.78,1.37,'W']],
  gun:[[0,-.8,0,1.34,3.44,1.71,'k'],[0,1.31,2.38,2.13,2.1,6.88,'Q'],[0,2,6.73,1.41,1.26,4.44,'a'],[0,1.8,8.6,1.81,1.76,.97,'X'],[0,1,2.51,2.76,2.66,2.29,'l'],[0,3.3,2.5,1.19,.52,1.32,'g']],
  bow:[[0,-4,0,1.15,8,1.25,'l'],[0,-1.4,0,1.42,2.77,1.52,'m'],[0,-6,-.95,1.11,2.33,1.24,'h'],[0,3.65,-.95,1.11,2.33,1.24,'h'],[0,-7.1,-2.21,1.04,1.59,1.6,'g'],[0,5.5,-2.21,1.04,1.59,1.6,'g'],[0,-6.67,-2.99,.32,13.34,.32,'e']],
  pick:[...haft,[0,9,0,2.24,2.38,7.6,'steel'],[0,10.66,0,2.28,.88,7.45,'edge'],
    ...[-1,1].flatMap(s=>[[0,8.15,s*4.47,1.94,2.58,2.35,'steel'],[0,9.79,s*4.47,2,.96,2.35,'edge'],
      [0,7.28,s*6,1.52,2.45,1.13,'edge'],[0,6.29,s*6.98,1.08,2.18,.88,'ice']]),
    [0,8.49,0,2.78,3.41,2.68,'k'],[0,9.3,0,2.99,1.45,1.4,'G'],[0,11.69,0,1.82,.7,1.73,'h']],
  axe:[...haft,[0,8.06,-1.45,2.48,3.42,2.5,'steel'],[0,7.5,1.7,2.23,3.98,3.83,'slate'],
    [0,8.73,1.76,2.29,2.95,3.72,'steel'],[0,6.63,3.85,1.86,5.6,2.17,'steel'],
    [0,5.86,4.93,1.51,7.01,1.02,'edge'],[0,7.01,5.78,1.11,5.12,.77,'ice'],
    [0,6.07,0,2.52,2.08,2.57,'r'],[0,8.11,0,2.94,3.96,2.34,'k'],[0,9.65,0,3.07,1.52,1.52,'G']],
  hoe:[...haft,[0,8.64,.63,2.37,2.5,3.42,'slate'],[0,10.12,0,2.57,1.68,2.38,'F'],
    [0,9.15,2.43,4.56,1.86,2.24,'steel'],[0,8.88,4.01,6.42,1.46,2.97,'steel'],
    [0,8.64,5.16,6.58,1.18,1.66,'edge'],[0,8.55,6.26,6.55,.82,.71,'ice'],
    [0,7.42,0,2.16,1.34,2.16,'o']],
  hammer:[...haft,[0,7.84,0,4.06,4.46,7.65,'slate'],[0,9.41,0,4.11,2.97,7.68,'steel'],
    [0,11.46,0,4.16,.94,7.73,'edge'],[0,7.67,3.92,4.66,4.95,1.43,'edge'],
    [0,8.53,-4.23,3.72,3.73,1.58,'steel'],[0,8.1,-5.37,3.34,1.83,1.08,'edge'],
    [0,7.54,0,4.42,5.29,2.49,'l'],[0,9.4,0,4.67,1.64,1.64,'G'],[0,12.64,0,2,.65,1.92,'F']],
  water:[[0,-5.4,1,5.66,5.44,6.94,'o'],[0,-5.7,1,5.79,.9,7.11,'n'],[0,-3.62,1,5.8,.8,7.09,'G'],
    [0,-.37,1,5.95,.88,7.23,'p'],[0,.32,1,4.4,.27,5.49,'m'],[0,.35,2.45,3.99,.26,1.93,'pond'],
    [0,-4.08,-3.36,1.82,1.35,2.31,'n'],[0,-3.85,-4.43,1.82,6.42,1.27,'o'],
    [0,1.6,-3.09,1.82,1.31,3.58,'o'],[0,.48,-1.43,1.76,1.64,1.32,'n'],
    [0,-4.51,5.17,2.21,2.12,2.61,'n'],[0,-3.12,6.79,2.04,2.16,1.98,'o'],
    [0,-1.51,8,1.81,2.18,1.34,'o'],[0,-.3,8.95,2.93,2.59,1.44,'steel'],
    [0,.27,9.65,3.16,2.46,1.27,'edge']],
  pineSeed:[...sack(true),[0,-4,3,1,5,1,'n'],[0,-3,3,5,1,1,'m'],[0,-2,3,3,2,1,'o']],
  appleSeed:[...sack(false),[0,-4,3,4,3.5,1,'r'],[1,-.5,3,2,1,1,'o']],
  bushSeed:[...sack(true),[0,-4,3,5,2,1,'m'],[-1,-2,3,3,1,1,'o'],[1,-3,3.6,1,1,1,'r']],
  snakeSeed:[...sack(true),[0,-3,3,1,4,1,'p'],...[-1,1].map(d=>[d,-4,3,1,2,1,'o'])],
  cottonSeed:[...sack(false),[0,-4.3,3,3.9,1.8,.86,'moss'],[0,-2.9,3,2.3,2.6,1,'W'],
    ...[-1,1].map(d=>[1.26*d,-3.4,3.1,1.7,2,.88,'ice'])],
  cabbageSeed:[...sack(false),...[-1,1].flatMap(s=>[
    [0,-4.55,3*s,4.67,4.34,.32,'moss'],[0,-3.92,3.2*s,2.64,3.93,.34,'lime'],
    [0,-4.23,3.45*s,1.72,2.63,.35,'W'],...[-1,1].map(d=>[1.44*d,-3.43,3.29*s,1.26,2.36,.37,'grass'])
  ])],
  soybeanSeed:[...sack(false),...[-1,1].flatMap(s=>[
    [0,-4.55,3*s,4.67,4.34,.32,'m'],...[-1,0,1].flatMap(i=>[
      [i*1.4,i-3.5,3.2*s,2.1,2.15,.32,'grass'],[i*1.4,i-3,3.45*s,1.27,1.28,.35,'G']
    ])
  ])],
  wheatSeed:[...sack(false),...[-1,1].flatMap(s=>[
    [0,-4.55,3*s,4.7,4.3,.3,'m'],[0,-4.3,3.25*s,.66,4.3,.36,'G'],
    ...[-1,1].flatMap(d=>[-3.6,-2].flatMap(y=>[
      [.8*d,y,3.25*s,1,.88,.36,'F'],[1.4*d,y+.5,3.25*s,.85,1,.36,'H']
    ]))
  ])],
  seed:sack(false),spore:[...sack(true),[0,-3,3,3,3,1,'r']],sulfurSeed:[...sack(false),[0,-3,3,3,3,1,'G']],wireSeed:[...sack(true),[0,-3,3,3,3,1,'ice']],block:turf(),
  drop:[[0,0,0,.78,1.34,.78,'drop'],[0,1.2,0,.59,.56,.62,'ice']],
  grain:[[0,0,0,1,.83,1.14,'G']]
};
// Local +Z runs from the grip to the muzzle or blade tip.
const mirrored=make=>[-1,1].flatMap(make);
function shaft(end,color='l'){
  return [[0,-.75,(end-5)/2,1.5,1.5,end+5,color],[0,-1,-4,2,2,1.6,'steel'],[0,-1,end-1,2,2,2,'G']]
}
function limbs(length,color){
  return [[0,-4,0,1.5,8,1.5,'G'],[0,-length,-4,.45,length*2,.45,'e'],
    ...mirrored(i=>[[0,i*5-2,-1,1.6,4,2,color],[0,i*(length+6)/2-(length-6)/2,-2.5,1.3,length-6,2,color],[0,i*length-1,-3.5,1.6,2,2,'G']])]
}
function stock(end,color){
  return [[0,-.5,-3,2.6,3.2,7,color],[0,-1,0,2,4,2,'k'],[0,.7,3,2.8,2.8,8,'Q'],
    [0,2,3,2,1.6,8,'steel'],[0,1.9,(end+6)/2,1.48,1.48,end-6,'a'],[0,1.7,end,2,2,1.5,'Q']]
}
Object.assign(props,{
  // Travel gear is anchored to the torso. Its outer pockets face local -Z.
  canvas:[
    [0,.26,-4.43,7.9,5.96,3.85,'k'],[0,.64,-5.18,7.61,5.6,3.14,'l'],
    [0,3.32,-5.08,7.93,2.95,4.06,'h'],[0,5.51,-4.89,6.67,1.2,3.54,'F'],
    [0,.81,-6.86,5.63,2.36,1.07,'k'],[0,1.13,-7.33,5.05,1.96,.85,'h'],
    [0,2.66,-7.48,4.89,.54,.74,'U'],[0,1.83,-7.87,1.06,.89,.35,'g'],
    ...mirrored(s=>[
      [s*2.21,3.06,-7.11,.97,3.18,.58,'k'],[s*2.21,5.95,-4.89,.97,.89,3.84,'l'],
      [s*2.21,3.35,-7.47,1.14,.96,.44,'G'],[s*4.47,.72,-4.33,1.74,3.22,2.91,'l'],
      [s*4.47,3.37,-4.4,1.87,1.02,3.09,'h'],[s*4.49,2.84,-5.86,.89,.92,.24,'U']
    ])
  ],
  trail:[
    [0,.82,-4.12,6.94,5.78,3.11,'m'],[0,1.39,-4.77,6.67,4.63,2.54,'n'],
    [0,4.18,-4.82,7.48,2.22,3.06,'o'],[0,6.21,-4.69,6.85,.54,2.92,'p'],
    [0,1.82,-6.07,5.15,2.05,.84,'o'],[0,1.01,-5.58,6.64,.74,1.09,'h'],
    [0,3.48,-6.57,1.89,2.33,.62,'Q'],[0,3.97,-6.97,1.03,1.41,.38,'G'],
    ...mirrored(s=>[
      [s*3.82,1.23,-4.19,1.31,3.01,2.32,'n'],[s*3.82,3.75,-4.18,1.39,.59,2.43,'o']
    ])
  ],
  survey:[
    [0,-.18,-4.62,8.39,6.59,4.17,'Q'],[0,2.63,-5.84,7.74,2.78,2.46,'pond'],
    [0,3.79,-7.02,6.4,.97,.36,'drop'],[0,.32,-6.85,7.13,2.67,1.12,'steel'],
    [0,2.09,-7.42,7.16,.95,.44,'edge'],[0,1.88,-7.67,2.07,2.37,.66,'Q'],
    [0,2.29,-8.05,1.2,1.44,.43,'G'],[0,4.97,-5.91,10.4,2.36,3.62,'h'],
    [0,6.55,-5.91,10.12,.94,2.91,'U'],
    ...mirrored(s=>[
      [s*2.81,4.81,-5.9,1.09,2.86,3.96,'k'],[s*5.08,.49,-4.84,2.12,4.19,2.73,'steel'],
      [s*5.08,3.57,-4.84,2.21,.98,2.86,'ice'],[s*5.08,.53,-4.84,2.21,.83,2.85,'slate']
    ])
  ],
  // The same survey lamp and steel shell appear on the ground and on the head.
  helmet:[
    [0,7.6,-.2,16.8,4.9,15.1,'slate'],[0,9.3,-.2,16.9,3.1,15.2,'steel'],
    [0,11.9,-.3,15.1,2.2,13.8,'steel'],[0,13.8,-.4,12.3,1.3,11.2,'edge'],
    [0,14.8,-.3,2.4,.85,11.6,'steel'],[0,13.4,5.7,2.4,1.25,1.65,'steel'],
    [0,7.84,-.2,17.3,1.7,15.56,'m'],[0,9.25,-.2,17.33,.89,15.59,'o'],
    [0,7.26,6.85,16.98,1.1,3.2,'Q'],[0,7.8,8.33,13.74,.76,1.57,'m'],
    [0,10.1,-7.8,5.3,1.7,.47,'slate'],[0,10.47,-8.07,3.1,.9,.32,'F'],
    [0,8.1,7.6,5.5,5,1.67,'Q'],[0,8.6,8.45,4.28,3.99,1.24,'C'],
    [0,9.02,9.12,3.38,3.25,.56,'G'],[-.36,10.1,9.42,2.41,1.93,.33,'W'],
    ...mirrored(s=>[
      [s*8.04,3.37,-1.28,1.48,5.25,6.47,'Q'],[s*8.56,4.17,-1.21,1.48,4.3,5.49,'steel'],
      [s*9.21,4.9,-1.1,.72,2.69,3.19,'edge'],[s*9.58,5.42,-1.1,.3,1.58,1.87,'slate'],
      [s*6.76,10.18,7.42,1.14,1.31,.41,'edge'],[s*4.44,14.96,-.5,1.08,.47,8.6,'ice'],
      [s*7.39,12.86,-.74,.65,.63,6.43,'edge']
    ])
  ],
  armor:[
    [0,.76,.12,8.83,5.96,6.54,'Q'],[0,1.38,.29,9,4.9,6.7,'slate'],
    [0,2.14,3.58,8.48,2.23,1.22,'steel'],[0,2.48,4.27,7.4,.76,.44,'edge'],
    [0,3.54,3.72,8.96,2.43,1.4,'steel'],[0,3.03,4.27,4.43,1.85,.72,'edge'],
    [0,4.16,4.62,2.27,1.54,.64,'G'],[0,4.51,4.99,1.18,.94,.27,'W'],
    [0,.72,.26,9.38,1.31,7.65,'k'],[0,1.05,4.29,8.51,.63,.63,'l'],
    [0,.6,4.67,2.83,1.71,.85,'G'],[0,.98,5.13,1.53,.85,.32,'k'],
    ...mirrored(s=>[
      [s*2.15,4.94,4.46,2.17,.95,.54,'F'],[s*3.72,5.64,3.76,1.57,1.1,1.18,'G'],
      [s*4.95,4.5,-.03,3.13,2.6,7.58,'m'],[s*4.85,5.86,-.13,3.08,1.56,7.56,'o'],
      [s*4.83,7.14,-.06,2.64,.68,6.49,'p'],[s*6.51,4.91,0,.73,1.29,6.36,'o'],
      [s*5.13,5.03,3.77,1.14,.97,.33,'p'],[s*4.61,2.48,-2.37,.87,2.35,2.57,'steel'],
      [s*4.47,3.59,-3.73,1.05,2.68,.65,'G']
    ])
  ],
  poisonPotion:[
    [0,-2.15,2.35,3.4,.65,3.4,'edge'],[0,-1.5,2.35,4.3,2.75,4.3,'moss'],
    [0,1.25,2.35,4.3,.8,4.3,'lime'],[0,2.05,2.35,3.4,.85,3.4,'ice'],
    [0,2.9,2.35,1.95,1.4,1.95,'drop'],[0,4,2.35,2.8,.69,2.8,'G'],
    [0,4.69,2.35,2.24,1,2.24,'h'],[-1.25,-.53,4.55,.6,1.96,.26,'ice'],
    [.44,-.87,4.55,.94,.95,.26,'lime']
  ],
  poisonKnife:[...shaft(1,'n'),[0,-1,1,4,1.5,1,'G'],[0,-.7,4,2.4,1,5,'o'],[0,-.6,7,1.2,.9,2,'p']],
  knife:[...shaft(1,'r'),[0,-1,1,4,1.5,1,'G'],[0,-.7,4,2.4,1,5,'steel'],[0,-.6,7,1.2,.9,2,'ice']],
  wildCrossbow:[...props.crossbow,...mirrored(i=>[[i*7,-1,7,3,2,3,'r'],[i*8,-.5,9,1.5,1.5,4,'ice']])],
  longbow:limbs(12,'k'),
  fanbow:[...limbs(8,'o'),...mirrored(i=>[ [i*1.5,-4,0,1.2,8,1.5,'p'] ])],
  carbine:[...stock(14,'m'),[0,-2.7,4,2,4,3,'slate'],[0,1,8,2.5,1.7,4,'o'],[0,3.4,2,1,1.2,2,'G']],
  shotgun:[...stock(10,'l'),[0,.7,7,3.8,1.6,5,'h'],...mirrored(i=>[[i,2,9,1.9,2,7,'slate'],[i,2,12,2,2,1,'Q']])],
  rifle:[...stock(20,'k'),[0,1,9,2,1.4,8,'l'],[0,3,3,1,2,2,'G'],[0,4,3,2,2,7,'Q'],[0,3.6,6.5,3,3,1,'o']],
  patrolRifle:[...stock(17,'l'),[0,-.63,-5.9,2.85,3.5,1,'k'],[0,1.9,-3,2.75,1.2,4,'moss'],
    [0,.35,8,2.8,1.85,8,'k'],[0,1.12,8,2.92,1.26,8,'moss'],[0,.5,11.6,3,3.12,1,'gilt'],
    [0,3.5,2,1.24,1.4,2.3,'gilt'],[0,4.4,2.7,2,1.85,4.8,'Q'],[0,4.3,5,2.25,2.1,.7,'G'],
    [0,4.62,5.38,1.57,1.54,.15,'foam'],[0,1.75,15.75,1.9,1.84,.9,'G'],
    ...mirrored(s=>[[s*1.4,1.27,3,.28,1.6,3.6,'h'],[s*1.55,1.6,2.5,.33,1,1,'G']])],
  reefShotgun:[...stock(9,'reef'),[0,-.63,-5.9,2.9,3.5,.9,'pearl'],[0,.12,8,4.48,1.8,6.9,'reef'],
    [0,.34,10.4,4.7,1.68,1.16,'o'],[0,1.56,8.8,2.44,1.1,10,'slate'],
    ...mirrored(s=>[[s*1.6,1.04,3,.68,2.54,5,'o'],[s*1.96,1.63,2,.2,1.36,1.4,'pearl'],
      [s*1.19,1.72,9.8,2.26,2.12,9,'blueSteel'],[s*1.19,3.38,9.94,1.7,.57,8.25,'edge'],
      [s*1.19,1.58,12.6,2.4,2.56,1,'G'],[s*1.19,1.65,14.22,2.32,2.36,1.32,'reef'],
      [s*1.19,2,14.92,1.52,1.55,.12,'X']])],
  giltPistol:[[0,-1.44,0,1.9,3.84,2.18,'wine'],[0,-1.7,-.13,2.14,.84,2.55,'G'],
    [0,1.22,2.4,2.16,2.48,7.09,'gilt'],[0,2.05,5.1,1.9,1.77,9.28,'slate'],
    [0,3.31,5.1,1.95,.65,9.36,'edge'],[0,1.8,8.24,2.3,2.34,1.19,'G'],
    [0,3.89,8.2,.81,.66,1.1,'wine'],[0,1.12,2.5,3.08,2.96,3.3,'G'],
    [0,1.89,2.5,3.25,1.48,1.5,'wine'],[0,3.68,.05,1.21,1.24,1.17,'gilt']],
  // The charred head stays cold on the ground and in the belt. A drawn
  // torch adds its flame in the depth pass, clear of the solid shadow.
  torch:[[0,-1,2.4,2,2,13.6,'l'],[0,-1.2,-3.8,2.4,2.4,1.3,'k'],
    [0,-1.1,-2.6,2.2,2.2,.95,'h'],[0,-1.1,2.6,2.2,2.2,.85,'k'],
    [0,-1.1,4.7,2.2,2.2,3,'h'],[0,-1.25,6.5,2.5,2.5,1,'D'],
    [0,-1.72,8.3,3.44,3.44,2.7,'slate'],[0,-1.9,7.7,3.8,3.8,1,'F'],
    [0,-2.2,10.6,4.4,4.4,3.6,'Q'],[0,-2.36,10,4.72,4.72,1,'gilt'],
    [-.9,-1.7,12.7,2,3.4,3.4,'X'],[1,-2,12.3,1.8,2.8,2.9,'slate'],
    [1,1,12.1,1.5,1.2,2.2,'j']],
  dagger:[...shaft(2,'r'),[0,-.75,2,5,1.5,1,'G'],[0,-.65,5,3,1.3,5,'steel'],[-1,.2,6,1,.6,6,'W'],[-1.5,-.45,8,1.5,1,4,'ice']],
  rapier:[...shaft(2,'m'),[0,-1,2,5,2,2,'G'],[2,-1,0,1,2,4,'g'],[0,-.49,12,1.05,1,19,'ice']],
  greatsword:[...shaft(4,'m'),[0,-1,4,9,2,2,'G'],[0,-1,12,6,2,15,'steel'],[0,1,13,2,.6,16,'o'],
    ...mirrored(i=>[[i*2.6,.25,12,1,1,15,'ice']]),[0,-.8,20,4,1.6,3,'edge'],[0,-.6,22,2,1.2,2,'ice']],
  spear:[...shaft(20),[0,-1,18,2,2,3,'r'],[0,-.65,22,3,1.3,5,'steel'],[0,-.5,25,1.5,1,4,'ice']],
  glaive:[...shaft(15,'m'),[0,-1,18,4,2,7,'steel'],[1,-.8,22,3,1.6,5,'edge'],[-1.8,.3,19,1,1,7,'ice'],[2,-.4,24,2,.8,3,'ice']],
  trident:[...shaft(16,'o'),[0,-1,16,8,2,2,'G'],[0,-.7,20,1.6,1.5,8,'ice'],...mirrored(i=>[[i*3.5,-.6,19,1.3,1.3,7,'p']])],
  halberd:[...shaft(21,'k'),[0,-.7,23,1.8,1.4,6,'edge'],[3,-1,18,6,2,4,'steel'],[5,-.7,17,2,1.4,9,'ice'],[-2,-.6,19,4,1.2,2,'r']],
  mace:[...shaft(10),[0,-2.5,13,5,5,6,'slate'],[0,-3.4,13,2,7,3,'steel'],[0,-1,13,8,2,3,'G']],
  greataxe:[...shaft(21,'r'),...mirrored(i=>[[i*3,-1,16,6,2,6,'steel'],[i*6,-.7,16,2,1.4,10,'edge'],[i*7,-.4,16,1,.8,8,'ice']])],
  // A single long beard and a blunt counterweight on the back of the axe.
  timberAxe:[...shaft(23,'k'),[0,-.84,8,1.68,1.68,10,'l'],[0,-.95,1,2,1.9,5,'n'],
    [0,-1.12,14,2.22,2.24,1.2,'F'],[-2.32,-1.6,18.6,4.83,3.2,3.84,'slate'],
    [-4.54,-1.72,18.6,1.71,3.44,4.28,'edge'],[1.67,-1.29,18.6,5.22,2.58,5.21,'reef'],
    [4.76,-1.15,17.8,2.3,2.3,7.67,'I'],[6.43,-.99,16.5,1.81,1.98,11.3,'o'],
    [7.71,-.68,16.8,1.28,1.36,13.62,'edge'],[8.6,-.4,17.1,.69,.8,10.4,'ice'],
    [0,-1.62,18.6,2.7,3.24,5.8,'gilt'],[0,-1.86,18.6,1.71,3.72,1.71,'H'],
    ...mirrored(s=>[[4,s*1.11-.18,19.37,3.63,.36,1,'foam'],[5.51,s*1.11-.18,18.18,.93,.36,2,'foam']])],
  // Keep one string box marked 'e' for drawString to replace when drawn.
  windBow:[...limbs(11,'h'),[0,-2.6,0,1.7,5.2,1.75,'k'],...mirrored(s=>[
    [0,s*3.4-.65,0,2,1.3,2,'H'],[0,s*6.5-1.36,-1,1.78,2.72,2.62,'F'],
    [0,s*8.82-1.46,-2.13,1.47,2.92,1.88,'G'],[0,s*8.2-1,-3.96,1.26,2,2.85,'pond'],
    [0,s*7.09-.9,-5.46,1.09,1.8,2.51,'drop'],[0,s*6.13-.52,-6.8,.74,1.04,1.08,'ice']
  ])],
  reefSpear:[...shaft(21,'reef'),[0,-.8,9,1.6,1.6,10,'I'],[0,-1.05,16,2.1,2.1,1.28,'foam'],
    [0,-1.21,19,2.43,2.42,3.2,'reef'],[0,-.84,23,3.71,1.68,5.62,'o'],
    [0,-.72,26,2.74,1.44,3.11,'foam'],[0,-.52,28.05,1.26,1.04,2.75,'ice'],
    [0,-1.02,24,.86,2.04,7.94,'ice'],[0,-1.62,19,2.02,3.24,2.02,'pearl'],
    ...mirrored(s=>[[s*1.73,-.83,19,2.21,1.66,2.43,'reef'],[s*3.07,-.77,18,1.55,1.54,3.06,'I'],
      [s*4,-.54,16.54,1.09,1.08,2.88,'foam'],[s*1.93,-.53,22.55,.63,1.06,4.27,'edge']])],
  giltSaber:[...shaft(3,'wine'),[0,-1.1,-4.9,2.2,2.2,1.53,'G'],
    [0,-.94,3.07,6.7,1.88,1.34,'F'],[-3.42,-.72,.17,1.04,1.44,6.54,'G'],
    [-2.08,-.67,-3.01,2.89,1.34,1.07,'gilt'],[0,-1.39,3.11,2.55,2.78,2.16,'wine'],
    [0,-1.58,3.11,1.46,3.16,1.35,'scarlet'],[0,-.74,8.06,3.2,1.48,8.67,'gilt'],
    [.7,-.71,13.2,3.94,1.42,4.75,'F'],[1.99,-.6,16.64,3.61,1.2,3.37,'G'],
    [3.7,-.5,18.96,2.77,1,1.97,'H'],[5.1,-.37,20.33,1.96,.74,1.28,'ice'],
    [-1.69,-.52,7.39,.96,1.04,7.37,'H'],[-1.33,-.42,13.44,.9,.84,5,'ice'],
    [-.26,-.45,16.99,1,.9,2.9,'ice'],[1.55,-.4,18.84,2.63,.8,1.49,'ice']],
  anchor:[...shaft(21,'slate'),[0,-1.3,6,9,2.6,2,'G'],[0,-2,18,12,4,4,'slate'],
    ...mirrored(i=>[[i*6,-1.7,16,4,3.4,5,'steel'],[i*7,-1.3,13,2,2.6,5,'edge']])]
});
// Riveted iron plates with a leather rim, and a fluted steel shell with
// inset blue trimming. The open face leaves the eyes of the skin visible.
Object.assign(props,{
  ironHelmet:[
    [0,7.42,-.25,17,4.3,15.5,'wrought'],[0,11.66,-.25,15.8,1.9,14.2,'wrought'],
    [0,13.5,-.25,12.4,1.22,11.4,'pewter'],[0,14.62,-.25,7.7,.72,8.6,'edge'],
    [0,7.2,-.1,17.64,2,16.1,'k'],[0,9,-.1,17.85,.74,16.3,'h'],
    [0,6.81,7.65,17.9,.92,2.3,'Q'],[0,7.72,7.67,18.2,.65,2.55,'pewter'],
    [0,5.8,8.32,2.18,5.9,1.2,'wrought'],[0,8.39,9.04,1.3,1.31,.38,'F'],
    [0,4.87,-7.18,15.74,2.8,1.85,'slate'],[0,4.58,-7.32,15.84,.76,2,'pewter'],
    ...mirrored(s=>[
      [s*8.1,2.12,.1,1.87,5.77,9.96,'k'],[s*8.7,3,.25,1.24,4.58,9.24,'wrought'],
      [s*9.18,4.1,.72,.77,2.12,2.12,'h'],[s*6.88,8.27,8.22,1.2,1.27,.43,'F'],
      [s*6.6,11.62,-.21,.87,2.01,10.34,'pewter']
    ])
  ],
  ironArmor:[
    [0,.48,0,9.26,6.4,7.4,'k'],[0,5.8,0,9.58,1.02,7.8,'V'],
    [0,1.18,0,9.46,4.68,7.59,'slate'],[0,.57,0,10.1,1.43,8.1,'D'],
    [0,.53,4.38,2.61,1.66,.89,'F'],[0,.91,4.9,1.51,.82,.3,'k'],
    ...[0,1,2].flatMap(j=>[
      [0,2.18+j*1.38,4.02,9.3,1.18,.96,'wrought'],[0,3+j*1.38,4.42,9.3,.42,.58,'pewter'],
      ...mirrored(s=>[[s*3.32,2.37+j*1.38,4.79,.78,.72,.42,'F']])
    ]),
    ...mirrored(s=>[
      [s*5,4.2,0,3.59,3.2,8.11,'slate'],[s*5,5.29,0,3.72,1.65,8.36,'wrought'],
      [s*5,6.92,0,3.26,.74,7.97,'pewter'],[s*6.9,4.56,0,.72,1.36,7.6,'h'],
      [s*2.89,2.36,-3.93,1.25,4.42,.56,'k'],[s*2.89,4.33,-4.18,1.48,1.04,.53,'F']
    ])
  ],
  steelHelmet:[
    [0,7.32,-.2,17.25,4.64,15.46,'blueSteel'],[0,10.38,-.3,16.8,2.57,14.9,'steel'],
    [0,12.88,-.38,14.57,1.77,13.26,'edge'],[0,14.57,-.4,8.8,.78,11.6,'ice'],
    [0,14.63,-.87,3.11,1.61,13.7,'indigo'],[0,16.21,-1.13,1.66,.76,11.63,'drop'],
    [0,12.64,6.41,3.14,2.11,1.43,'indigo'],[0,8.84,7.46,3.2,4.15,1.14,'indigo'],
    [0,7.19,-.2,17.8,1.94,16.1,'indigo'],[0,8.72,-.2,17.94,.66,16.24,'edge'],
    [0,6.16,8.14,2.74,4.75,1.67,'edge'],[0,7.78,9,1.47,2.12,.74,'pond'],
    [0,8.68,9.36,1.48,.83,.34,'drop'],[0,3.46,-7.39,15.58,4.14,1.58,'indigo'],
    [0,3.27,-7.67,15.35,.77,1.46,'edge'],[0,5.16,-7.85,15.73,.73,1.24,'blueSteel'],
    ...mirrored(s=>[
      [s*8.02,1.56,-.34,2.29,6.78,12.84,'indigo'],[s*8.76,2.44,.38,1.46,5.48,11.52,'steel'],
      [s*6.98,1.3,6.11,3.17,6.72,2.33,'blueSteel'],[s*5.58,2.43,7.15,.91,4.79,1.11,'edge'],
      [s*4.4,6.77,7.96,6.25,.72,1.6,'edge'],[s*8.74,7.76,-2.6,1.92,3.06,8.21,'edge'],
      [s*8.74,10.75,-5,1.72,2.14,5.39,'ice'],[s*8.74,12.84,-6.46,1.36,1.83,2.49,'edge'],
      ...[-2,0,2].map(z=>[s*9.46,3.6,z, .35,2.68,.91,'indigo'])
    ])
  ],
  steelArmor:[
    [0,.28,0,9.62,6.6,7.54,'indigo'],[0,1.69,0,9.81,4.51,7.83,'steel'],
    [0,.54,0,10.36,.96,8.05,'blueSteel'],[0,1.44,0,10.06,.57,8.11,'edge'],
    [0,2.08,4.28,6.67,3.77,1.28,'edge'],[0,1.19,4.91,2.05,5.18,.55,'ice'],
    [0,3.7,5.03,3.6,2.29,.75,'indigo'],[0,3.14,5.13,1.97,3.56,.77,'indigo'],
    [0,3.81,5.61,1.55,2.17,.64,'drop'],[0,5.15,5.92,1.35,.65,.38,'ice'],
    ...mirrored(s=>[
      [s*4.85,4.11,0,4.15,3.06,8.06,'indigo'],[s*5.26,5.03,0,4.61,2.27,8.51,'blueSteel'],
      [s*5.17,6.51,0,4.55,1.18,8.63,'edge'],[s*4.82,7.61,0,3.57,.63,7.81,'ice'],
      [s*7.4,4.82,0,.81,1,8.17,'drop'],[s*3.31,5.2,4.58,2.46,1.14,1.14,'ice'],
      [s*3.17,2.47,-3.84,1.37,3.66,1.01,'blueSteel'],[s*2.2,4.31,-4,2.51,1.33,1.16,'edge']
    ])
  ]
});
// Both helmets use the same open brow and nape profile. The pearl crest and
// the folded red plume sit above the shell and set the overhead carry height.
function helmShell(body,rim,lining){
  return [[0,7.38,-.21,17.26,4.51,15.56,body],[0,11.84,-.33,15.39,1.94,14.18,body],
    [0,13.72,-.51,11.82,1.21,11.56,rim],[0,7.14,-.21,17.73,1.72,16.15,lining],
    [0,6.94,7.94,17.81,.94,1.97,rim],[0,3.51,-7.32,15.93,4.25,1.84,lining],
    [0,3.25,-7.69,15.72,.82,1.24,rim],...mirrored(s=>[
      [s*8.04,1.67,-.39,2.14,6.28,11.88,lining],[s*8.44,2.18,.1,2.1,5.62,10.97,body],
      [s*7.19,1.42,6.08,2.99,6.14,2.71,body],[s*5.86,2.09,6.88,.87,5.14,1.62,rim]
    ])]
}
Object.assign(props,{
  reefHelmet:[...helmShell('I','foam','reef'),[0,14.82,-1.51,3.84,1.88,8.97,'reef'],
    [0,16.61,-3.25,2.81,1.28,7.57,'o'],[0,17.8,-5.07,1.99,.86,5.93,'foam'],
    [0,14.8,3.9,4.1,1.02,3.52,'reef'],[0,15.72,3.9,3.36,2.28,2.94,'pearl'],
    [0,17.94,3.9,2.28,.64,1.98,'ice'],[0,6.16,8.63,2.59,4.35,1.43,'reef'],
    [0,7.46,9.22,1.92,2.18,.76,'pearl'],[0,8.84,9.68,1.12,.72,.36,'ice'],
    ...mirrored(s=>[
      [s*4.81,8.68,7.78,4.87,1.15,1.27,'o'],[s*6.92,9.76,6.86,2.39,1.05,1.93,'foam'],
      ...[0,1,2].flatMap(j=>[
        [s*(9.41+.2*j),3.64+j*3,-1.66-j*.6,1.43,2.53,8.29,'o'],
        [s*(9.58+.2*j),5.13+j*3,-4.81-j*.6,1.26,2.49,5.72,'foam'],
        [s*(9.76+.2*j),7.41+j*3,-7.32-j*.6,.94,1.51,2.75,'edge']
      ])
    ])],
  reefArmor:[[0,.21,0,9.79,6.83,7.53,'reef'],[0,.14,0,9.91,.76,7.91,'foam'],
    ...mirrored(s=>[
      ...[0,1,2].flatMap(j=>[
        [s*3.46,1.57+j*1.8,4.04,2.81,1.65,1.23,'I'],[s*1.35,.87+j*1.8,4.11,2.86,1.72,1.36,'o'],
        [s*3.54,2.68+j*1.8,4.72,2.69,.49,.61,'foam'],[s*1.33,2.05+j*1.8,4.78,2.78,.48,.56,'edge']
      ]),
      [s*5.8,4.18,0,3.53,2.86,8.03,'reef'],[s*5.88,5.29,0,4.18,1.93,8.72,'I'],
      [s*6.78,7.12,-.8,3.67,1.02,7.42,'o'],[s*7.69,8.05,-1.26,2.85,.74,6.28,'foam'],
      [s*7.86,5.84,.11,.56,.63,8.98,'foam'],[s*2.95,1.31,-3.85,1.1,5.37,.87,'U'],
      [s*3.07,3.69,-4.21,1.66,.99,.61,'o']
    ]),
    [0,2.48,5.19,3.43,3.93,.75,'reef'],[0,3.01,5.62,2.56,2.7,.87,'pearl'],
    [-.42,4.45,6.03,1.08,.94,.48,'ice']],
  giltHelmet:[...helmShell('gilt','G','wine'),[0,14.75,-1.41,4.13,1.16,10.16,'D'],
    [0,15.89,-1.27,2.87,2.83,12.4,'wine'],[0,18.6,-3.37,2.18,1.27,12.26,'scarlet'],
    [0,16.16,-8.15,2.36,2.56,4.32,'scarlet'],[0,13.96,-10.08,1.96,3.39,2.61,'wine'],
    [0,13.63,4.31,2.9,2.28,4.08,'F'],[0,10.13,6.93,2.86,3.81,1.31,'G'],
    [0,5.81,8.83,2.41,5.92,1.51,'G'],[0,7.51,8.69,5.04,3.35,1.14,'F'],
    [0,7.99,9.52,2.38,2.37,.94,'wine'],[0,8.36,10.01,1.37,1.76,.44,'scarlet'],
    ...mirrored(s=>[
      [s*4.71,7.78,8.19,5.67,1.49,1.61,'F'],[s*6.14,9.16,7.61,5.2,1.22,1.84,'G'],
      [s*7.01,10.46,2.31,.89,2.47,6.24,'H'],[s*9.32,6.74,-.4,.88,2.73,11.83,'F'],
      [s*9.24,1.86,.03,1.11,.84,10.94,'G'],[s*9.44,5.42,4.16,.91,2.26,2.51,'G'],
      ...[-2,0,2].map(z=>[s*9.49,3.05,z,.48,2.65,.87,'D'])
    ])],
  giltArmor:[[0,.21,0,9.82,6.68,7.51,'wine'],[0,1.58,.03,10.13,4.58,7.84,'gilt'],
    [0,.12,0,10.14,1.16,7.93,'D'],[0,.99,0,10.24,.62,8.13,'G'],
    ...mirrored(s=>[
      [s*5.63,4.09,0,3.74,3.26,8.31,'D'],[s*5.86,4.62,0,4.32,1.31,8.52,'F'],
      [s*5.78,5.88,0,4.82,.72,8.77,'wine'],[s*5.46,6.51,0,5.37,1.54,9.12,'gilt'],
      [s*5.27,7.98,0,4.72,.72,8.71,'G'],[s*7.87,6.41,0,.59,1.49,8.67,'H'],
      [s*3.35,3.31,4.08,2.86,2.68,1.56,'F'],[s*1.59,2.18,4.32,2.63,2.64,1.22,'G'],
      [s*3.38,5.62,4.9,2.67,.73,.49,'H'],[s*3.35,2.1,-4.03,1.28,4.6,.74,'F'],
      [s*2.18,4.22,-4.22,1.64,.81,.62,'H']
    ]),
    [0,2.66,5.12,2.48,4.2,.82,'H'],[0,3.66,5.18,4.41,2.32,.83,'G'],
    [0,3.66,5.71,2.34,2.56,.68,'wine'],[0,4.04,6.01,1.5,1.82,.41,'scarlet']]
});
// Hand-sized tools sit in the same depth buffer as the fingers, armour and terrain.
// Centre the vial on its open lip so the grip can turn around the mouth.
const drinks={elixir:'scarlet',manaPotion:'iris',stoneSkin:'slate',vigor:'moss',stimulant:'lime'};
for(const [k,tint] of Object.entries(drinks))props[k]=[
  [0,-1.1,0,2.6,1.1,2.6,'ice'],[0,-2.8,0,2.1,2.1,2.1,'drop'],[0,-3.2,0,3.6,1.2,3.6,'edge'],
  [0,-6.6,0,4.5,3.8,3.7,tint],[0,-6.5,0,3.8,3.7,4.5,tint],[0,-7,0,3.8,.75,3.7,tint],[0,-7.15,.3,3.6,.55,.57,'edge'],
  [-1,-5.3,2.29,.77,1.8,.22,'W'],[0,-2,0,2.5,.65,2.5,'G']
];
Object.assign(props,{
  // The two-handed loaf also supplies the inventory and ground model.
  bread:[[0,0,0,8.1,.64,3.8,'k'],[0,.44,0,8.84,1.72,4.27,'l'],[0,.86,0,8.08,1.55,4.99,'B'],
    [0,.9,0,9.78,1.71,3.43,'B'],[0,1.99,0,9.2,1.13,4.15,'C'],[0,2.35,0,8.07,.68,4.68,'h'],
    [0,2.83,0,8.45,.86,3.96,'h'],[0,3.5,0,7.67,.6,3.24,'C'],[0,4,0,7.2,.32,1.88,'F'],
    ...[-2.4,0,2.4].flatMap(x=>[[x-.32,4.06,-.81,1.04,.36,1.25,'U'],[x,4.2,.12,1.05,.28,1.34,'V'],
      [x+.41,3.78,1.23,.98,.48,.91,'U'],[x+.64,3.24,1.83,.75,.56,.66,'B']]),
    [-2,1.83,2.5,1.26,.24,.13,'F'],[1.21,1.38,2.5,.8,.23,.14,'C']],
  salve:[[0,-2,0,4.8,3.9,4.8,'o'],[0,1.4,0,5,.77,5,'p'],[0,2.1,0,4,.55,4,'W'],
    [0,-1.5,2.45,3.8,2.9,.33,'W'],[0,-1.1,2.69,.88,2.2,.26,'scarlet'],[0,-.4,2.69,2.3,.88,.26,'scarlet']],
  pouch:[[0,-2.1,0,6.8,4.4,3.7,'n'],[0,1.2,0,7,1.3,3.8,'moss'],
    [0,-1.64,2.03,1.2,3.66,.5,'W'],[0,-.44,2.03,3.8,1.2,.5,'W']],
  dressing:[[0,-1.8,0,4.2,3.6,1.8,'W'],[0,-1.55,.93,1.1,3.1,.34,'scarlet'],[0,-.49,.93,3.1,1.1,.34,'scarlet']],
  injector:[[0,-.75,0,6.6,1.5,1.5,'edge'],[0,-1.25,0,3.6,2.5,2.5,'scarlet'],
    [3.18,-.54,0,1.5,1.08,1.08,'steel'],[-3.6,-1.56,0,.71,3.12,2,'r']],
  mallet:[[0,-1.9,0,1.42,8.6,1.42,'h'],[0,2.18,0,1.48,.88,1.47,'G'],
    [0,4.1,0,4.33,3.3,3.2,'slate'],[1.88,4,0,1.48,3.56,3.43,'edge'],[-2.14,4.3,0,1.32,2.9,2.92,'steel']],
  filingSpark:[[0,-1.3,0,.92,2.7,.92,'G'],[0,.62,0,.95,.88,.94,'ice']],
  aidCross:[[0,-1.94,0,1.42,3.88,1.26,'p'],[0,-.71,0,3.88,1.42,1.26,'p']]
});
const repairLids={repairKit:'F',helmetRepairKit:'pond',armorRepairKit:'scarlet'};
for(const [k,tint] of Object.entries(repairLids))props[k]=[
  [0,-1.32,0,8,2.22,4.8,'indigo'],[0,.64,0,8.16,.78,4.91,tint],
  [0,-.93,2.51,1.28,1.91,.68,'edge'],[0,1.13,0,6.49,.88,3.88,'steel']
];
// Rescue props share the skin's depth pass. The hoist supports a waist
// harness on two side ropes, leaving the head and face clear.
Object.assign(props,{
  binding:[
    ...[1,3.5].flatMap(y=>[
      [0,y,0,10,1.65,12,'k'],[0,y+.46,0,10.4,1,12.4,'h'],
      [0,y+.87,6.26,10.4,.54,.36,'G']
    ]),
    [0,1,6.6,2.7,4.4,2,'l'],[0,2,6.7,3.4,2,2.5,'G'],
    ...mirrored(s=>[[s*1.4,.15,7.2,1.12,2.4,1,'h']])
  ],
  legTie:[[0,-3.6,.1,8.3,2.5,5,'k'],[0,-3.25,.1,8.6,1.5,5.3,'h'],[0,-2.5,.1,8.7,.72,5.5,'G']],
  lap:mirrored(s=>[[s*1.95,0,2,3.7,3.8,6,'slate']]),
  hoist:[
    [0,47,0,37,3.6,4,'l'],[0,50.4,0,37,1,4.3,'h'],
    ...mirrored(s=>[
      [s*15,0,0,4.8,2.5,16,'k'],[s*15,1,0,3.4,47,3.4,'l'],
      [s*15,2,0,4,5,4,'slate'],[s*15,6,0,4.2,1,4.2,'steel'],
      [s*15,45,0,4,5,4.5,'slate'],[s*15,47,2.4,1.5,1.5,.5,'edge'],
      [s*10,45.5,0,3,6.8,5,'k'],[s*10,47,0,3.2,2,5.2,'G'],
      [s*10,24,0,1.3,23,1.3,'h'],[s*10,24,0,2,2.6,2,'G']
    ])
  ],
  sling:[[0,0,0,1.65,9,1.65,'l'],[0,0,.72,1.4,9,.66,'G'],[0,.5,0,2.2,2,2.2,'h']],
  cage:[
    [0,0,0,25,2.4,23,'slate'],[0,2,0,25.4,1,23.4,'steel'],
    ...mirrored(s=>[
      ...[-11.5,11.5].flatMap(x=>[
        [x,1,s*10.5,2,35,2,'slate'],[x,34,s*10.5,2.8,3,2.8,'steel'],
        [x,6,s*10.5,2.5,1.4,2.5,'edge']
      ]),
      ...[-5.5,5.5].map(x=>[x,2,s*10.5,1.14,33,1.14,'steel']),
      ...[-5,0,5].map(z=>[s*11.5,2,z,1.14,33,1.14,'steel']),
      [0,34,s*10.5,24,2,2,'slate'],[s*11.5,34,0,2,2,22,'slate'],
      [0,36,s*10.5,24,.8,2,'edge'],[s*11.5,36,0,2,.8,22,'edge'],
      [s*5.5,34,0,1.18,1.2,21,'steel'],[0,10,s*10.5,23,1.3,1.5,'slate']
    ]),
    [0,9,11,3,4,1.6,'edge'],[0,7,11.8,5,4,1.5,'g'],[0,8,12.6,1.4,2,.5,'k']
  ]
});
const equipmentRig={parts:props,palette:propPalette};
const helmetTops=Object.fromEntries(Object.keys(props).filter(k=>k==='helmet'||k.endsWith('Helmet'))
  .map(k=>[k,max(...props[k].map(b=>b[1]+b[4]))]));
const buffers=new Map(),compiled=new WeakMap(),crowns=new WeakMap();
function ease(t,a,b){
  const u=max(0,min(1,(t-a)/(b-a)));
  return u*u*(3-2*u)
}
// Hand position and blade orientation in the character's local frame.
// Both the solid sword and its afterimage use this exact trajectory.
function blade({kind,motion:m,chain},q){
  if(m?.type==='arc'){
    const theta=m.start+m.turn*q;
    const spin=kind==='spin'?m.turn*q:Math.abs(m.turn)>3?theta*.55:0;
    const yaw=theta-spin,pitch=m.pitch+q*m.rise;
    return {x:8*sin(yaw),y:10+4*sin(pitch),z:2+8*cos(yaw),yaw,pitch,spin,twist:yaw*.46,bend:-.18*sin(q*Math.PI)}
  }
  if(m?.type==='thrust'){
    const lunge=ease(q,.05,.68)*(1-.48*ease(q,.72,1));
    return {x:-6+5*lunge,y:10+m.lift*(2*lunge-1),z:1+11*lunge,yaw:-.16*(1-lunge),
      pitch:m.lift*.04+.28*(1-lunge),spin:0,twist:-.6+.84*lunge,bend:-.38*lunge}
  }
  if(m?.type==='slam'){
    const drop=ease(q,.04,.83);
    return {x:m.tilt*5,y:20-12*drop,z:3+7*drop,yaw:m.tilt,pitch:1.85-2.18*drop,
      spin:0,twist:m.tilt*(1-2*drop),bend:.3-.86*drop}
  }
  if(kind==='cleave'){
    // Bring the weapon outside the head on the way up. The hips start the
    // downstroke before the wrist catches up at the collision frame (q=.62).
    const drop=ease(q,.18,.78),drive=ease(q,.07,.66);
    // A linked sweep finishes across the body. Lift on that side rather
    // than teleporting the wrist back to the neutral side of the character.
    const side=chain?1:-1;
    return {x:side*11.2*(1-drop),y:22.8-17.8*drop,z:4.8+9.9*drive,
      yaw:-side*.12*(1-drop),pitch:1.97-2.21*drop,spin:0,
      twist:side*.55*(1-drive)-.39*drive,bend:.25-.71*drive}
  }
  if(kind==='spin'){
    const extend=ease(q,0,.14)-ease(q,.79,1),rise=ease(q,.12,.82);
    return {x:-8.2-3.36*extend,y:6.6+5.6*rise,z:6.1+2.55*extend,
      yaw:-.94,pitch:-.16+.47*rise,spin:q*Math.PI*2,twist:-.78+1.45*ease(q,0,.23),
      bend:chain?-.26+.05*extend:.17-.38*extend}
  }
  const drive=ease(q,.02,.44),finish=ease(q,.65,1),reach=8.6+3.8*drive-3*finish;
  const yaw=2.8*q-1.4-.36*(1-drive)+.22*finish;
  return {x:reach*sin(yaw),y:12.3-4.5*drive+1.24*finish,z:1.7+reach*cos(yaw)+1.8*drive,
    yaw,pitch:.44-.51*drive+.22*finish,spin:0,twist:-1+2*ease(q,.03,.78),bend:.19-.52*drive+.26*finish}
}
function previousStroke(s){
  const prev=s.previous;
  return {kind:prev?.kind??(s.kind==='cleave'?'sweep':'cleave'),motion:prev?.motion,tip:prev?.motion?.tip??s.tip,
    wind:1,cut:s.fromCut??1,recover:s.fromRecover??0,chain:true,link:1}
}
function slashPose(s){
  const q=s.cut,b=blade(s,q),spin=s.kind==='spin',vertical=s.kind==='cleave';
  b.power=ease(s.wind,0,1)*(1-ease(s.recover,.05,1));
  if(!spin)b.spin*=b.power;
  b.drive=ease(q,0,spin ? .15 : vertical ? .62 : .38)-.62*ease(q,.72,1);
  b.shift=(spin ? .6 : 1)*(3.42*b.drive-1.4);
  b.slide=(2*b.drive-1)*(spin ? 1.05 : vertical ? .59 : 1.38);
  b.sink=(spin ? 1.5 : .81)*(1-b.drive)+.66*b.drive;
  if(!s.motion&&s.recover>0){
    // Let the edge overshoot, then absorb its momentum in the knees.
    const release=sin(Math.PI*min(1,s.recover/.58));
    b.y+=release*(vertical?1.15:spin?-1.3:.88);
    b.pitch+=release*(vertical ? .14 : -.1);
    b.twist+=release*(vertical ? -.13 : .26);
    b.sink+=release*(spin ? .84 : .26)
  }
  return b
}
// Link the last rendered posture to the next wind-up, preserving partially
// recovered swings. Hips lead the wrist. The short lift clears the head and
// the low return keeps the sword in front of the knees until the spin.
function strikePose(s){
  const b=slashPose(s);
  if(!s.chain||!(s.link<1))return b;
  const start=slashPose(previousStroke(s)),t=ease(s.link,0,1);
  b.power=start.power+(1-start.power)*t;
  const w=b.power ? start.power*(1-t)/b.power : 0;
  const arc=4*w*(1-w),lift=s.kind==='cleave';
  for(const k of ['x','y','z','yaw','pitch','bend','twist','drive','shift','slide','sink']){
    b[k]+=(start[k]-b[k])*w
  }
  b.spin=b.spin*t+(start.spin+(s.fromTurn||0))*(1-t);
  b.x+=arc*(lift?1.67:-1.21);
  b.y+=arc*(lift ? .88 : -.57);
  b.z+=arc*(lift?1.58:2.74);
  b.pitch-=arc*(lift ? .19 : -.095);
  b.sink+=arc*(lift?-.49:.53);
  return b
}
// Collision catches the leading edge of the blade, often a few degrees before
// the target centre. Seat the hand and trail together during contact only.
function contactStroke(s,hit,angle,side=1){
  if(!hit||hit.age>(hit.hold??.025)+.07||!window.Iso?.heading)return s;
  if(s.chain&&s.link<1){
    const from=contactStroke(previousStroke(s),hit,angle+(s.fromTurn||0),side);
    return from.cut===s.fromCut?s:{...s,fromCut:from.cut}
  }
  if(!s.cut||s.recover||s.kind==='cleave')return s;
  if(!Number.isFinite(hit.dx)||!Number.isFinite(hit.dz))return s;
  const [x,z]=window.Iso.heading(hit.dx,hit.dz),b=blade(s,s.cut);
  const delta=side*(Math.atan2(x,z)-angle)-b.spin-b.yaw;
  const arc=s.motion?.turn??(s.kind==='spin'?Math.PI*2:2.8);
  const advance=min(.16,max(0,Math.atan2(sin(delta),cos(delta))/arc));
  return advance?{...s,cut:min(1,s.cut+advance)}:s
}
// A shot starts at release. Give the shoulder a short compression, a smaller
// overshoot and a quiet return, including in previews without a simulation.
function recoilPose(profile,attack,kick){
  if(!attack)return 0;
  const t=1-attack,{settle,strength}=profile;
  const impulse=(.8+.2*ease(t,0,settle*.2))*(1-ease(t,settle*.23,settle));
  const rebound=ease(t,settle*.68,settle*1.08)-ease(t,settle*1.08,settle*1.72);
  return strength*(.91*impulse-.28*rebound)+min(1.5,kick||0)*.18
}
const trails={
  sweep:[0x117ba4,0x23e8df,0xaffff0,0xffffea],
  cleave:[0x434fd4,0x69acff,0xccefff,0xffffff],
  spin:[0xc75426,0xff9322,0xffeb72,0xffffef]
};
// Sweep a tapering ribbon through 3D space. Depth testing puts the rear
// half of the spin behind the torso even at an oblique camera angle.
function bladeTrail(s,angle,frame,ox,oy,size,unit,tilt,flat,side){
  if(s.chain&&s.link<1){
    const prev=previousStroke(s);
    prev.recover+=(1-prev.recover)*ease(s.link,0,.82);
    return bladeTrail(prev,angle+(s.fromTurn||0),frame,ox,oy,size,unit,tilt,flat,side)
  }
  if(!s.cut||s.recover>=1)return;
  const {pixels,depth}=frame,spin=s.kind==='spin',vertical=s.kind==='cleave';
  const inks=trails[frame.fire?'spin':s.kind].map(c=>(c&255)<<16|(c&65280)|(c>>16));
  const fade=1-s.recover,tail=spin?.74:.82,head=s.cut+tail*s.recover;
  const count=ceil((spin?220:116)*unit);
  function paint(x,y,d,tone,alpha){
    x=round(x);y=round(y);
    if(x<0||x>=size||y<0||y>=size)return;
    const i=x+y*size;
    if(depth[i]>d+.2)return;
    const a=round(255*fade*alpha);
    if(a<5)return;
    // A translucent glint in front of a solid model must not turn the
    // character transparent. Blend it over the visible surface.
    const dst=pixels[i],src=inks[tone];
    if(dst>>>24===255&&a<255){
      const w=a/255,k=1-w;
      pixels[i]=0xff000000|((dst&255)*k+(src&255)*w)|
        (((dst>>8&255)*k+(src>>8&255)*w)<<8)|(((dst>>16&255)*k+(src>>16&255)*w)<<16)
    }else{
      if((dst>>>24)>a&&abs(depth[i]-d)<.7)return;
      pixels[i]=src|(a<<24)
    }
    depth[i]=d
  }
  for(let n=max(0,ceil((head-tail)*count));n<=s.cut*count;n++){
    const q=n/count,b=blade(s,q),a=angle+side*b.spin;
    const hx=ox+(cos(a)*side*b.x+sin(a)*b.z)*unit,hz=cos(a)*b.z-sin(a)*side*b.x;
    const hy=oy+(hz*tilt-b.y*flat)*unit,hd=hz*flat+b.y*tilt;
    const x=sin(a+side*b.yaw)*cos(b.pitch)*unit,z=cos(a+side*b.yaw)*cos(b.pitch),y=sin(b.pitch);
    const v=(z*tilt-y*flat)*unit,d=z*flat+y*tilt;
    const energy=1-(head-q)/tail;
    const rim=(s.tip??s.motion?.tip??15)+energy*4.3,wide=(s.motion?.type==='thrust'?4:spin?10:vertical?11:9)*energy;
    const point=(r,ink,alpha,offset=0)=>paint(hx+x*r+offset,hy+v*r,hd+d*r,ink,alpha);
    for(let j=-1;j<=wide;j+=.52/unit){
      const f=j/max(.1,wide);
      const ink=j<0?0:f<.23?3:f<.49?2:1;
      const alpha=j<0?.64:f<.49?1:1-(f-.49)*1.6;
      point(rim-j,ink,alpha*min(1,energy*2.4));
      if(vertical){
        point(rim-j,ink,alpha*energy,-1);
        point(rim-j,1,alpha*.76*energy,1)
      }
    }
    if(sin(q*24)>.05)point(rim+2.2,2,energy*.94);
    if(spin&&sin(9*q+.5)>.3)point(rim+3.5,1,energy*.85);
    if(sin(q*37)<.42)point(rim-wide-1.4,1,energy*.86);
    if(n%17===0){
      const r=rim+3.6+sin(n*7)*2;
      point(r,3,energy);
      if(n%51===0)for(const k of [-1,1]){
        point(r,2,energy,k);
        paint(hx+x*r,hy+v*r+k,hd+d*r,2,energy)
      }
    }
    if(n===floor(s.cut*count)&&!s.recover){
      const r=rim-.9,u=hx+x*r,w=hy+v*r;
      for(let j=-3;j<=3;j++){
        paint(u,w+j,hd+d*r+.5,abs(j)<2?3:2,1-abs(j)*.14);
        paint(u+j,w,hd+d*r+.5,abs(j)<2?3:2,1-abs(j)*.19)
      }
    }
  }
}
// A flame rises vertically even when the shaft swings sideways. On a
// burning enemy only colour the visible body, leaving its hit mask intact.
function flame(pixels,depth,size,x,y,z,unit,time,tilt){
  const t=time??0;
  let core;
  function dot(dx,dy,r,ink){
    const a=round(x+dx*unit),b=round(y-dy*unit),w=round(r*unit);
    for(let j=max(0,b-w);j<=min(size-1,b+w);j++)for(let i=max(0,a-w);i<=min(size-1,a+w);i++){
      const k=i+j*size;
      if(depth){
        const d=z+(y-j)*tilt/unit;
        if(depth[k]>d+.001)continue;
        depth[k]=d
      }else if(!pixels[k])continue;
      pixels[k]=ink;
      if(i===a&&j===b)core=k
    }
  }
  for(let side=-1;side<=1;side++){
    const phase=t*11+side*2.4,height=(side?4.5:8)+sin(phase)+.5*sin(phase*1.7);
    for(let h=0;h<height;h+=.7/unit){
      const q=h/height,dx=side*(1.6+q)+q*sin(phase-3*q);
      dot(dx,h,(side?.93:1.7)*(1-q),q>.62?0xff2755ff:0xff168cff)
    }
  }
  dot(0,1.4,1.55,0xff41dfff);dot(.3,3.1,.73,0xff41dfff);dot(0,1,.82,0xffc6ffff);
  const tip=core;
  if(time!=null)for(let i=0;i<3;i++){
    const q=(t*1.56+i/3)%1;
    dot((i-1)*2.8+sin(5*q+i),6+q*7,.45*(1-q),q<.6?0xff54eaff:0xff326eff)
  }
  return tip
}
function burning(pixels,size,cx,time){
  // Anchor to the painted body, including hovering drones.
  const top=floor(pixels.findIndex(c=>c!==0)/size),bottom=floor(pixels.findLastIndex(c=>c!==0)/size);
  const scale=min(1.55,(bottom-top)/25);
  if(scale<=0)return;
  for(const side of [-1,0,1])
    flame(pixels,null,size,cx+side*6*scale,bottom-(side?6:8)*scale,0,side?.78*scale:scale,
      time==null?null:time+side*.19)
}
// External cargo and the fishing line share the joints' camera transform.
function jointPoint({pitch=.588,hurt=0,time=0},angle,unit,x,y,z){
  return [round((cos(angle)*x+sin(angle)*z+hurt*.82*cos(time*63))*unit),
    round((sin(pitch)*(cos(angle)*z-sin(angle)*x)-cos(pitch)*y)*unit)]
}
function overhead(skin,opt,angle,unit){
  const {work=0,moving=false,time=0,air=0}=opt;
  if(!crowns.has(skin))crowns.set(skin,max(14,...skin.parts.head.map(b=>b[1]+b[4])));
  const bob=moving?abs(sin(time*14))*(1-air)*.86:sin(time*3.5)*.42;
  const load=ease(work,0,.25),toss=ease(work,.25,.5);
  const crown=helmetTops[opt.gear?.head]??crowns.get(skin);
  const y=14.65+crown+bob+air-1.35*load+3.1*toss;
  const x=(opt.side||0)*1.28;
  const z=(opt.forward||0)*1.28-2.38*load+10.64*toss;
  return {x,y,z,point:jointPoint(opt,angle,unit,x,y,z)}
}
function carrying({tool,work=0,released=false}){
  return (tool==='block'||tool==='carry')&&!released&&work<.5
}
function carryPoint(skin,opt={}){
  if(!carrying(opt))return null;
  return overhead(skin||builtins[0],opt,Math.atan2(opt.dx??0,opt.dy??1),1.425*(opt.scale??1)).point
}
function modelData(skin){
  if(compiled.has(skin))return compiled.get(skin);
  const palette={};
  for(let key in skin.palette)palette[key]=parseInt(skin.palette[key].slice(1),16);
  compiled.set(skin,palette);
  return palette
}
function target(n){
  if(buffers.has(n))return buffers.get(n);
  const canvas=document.createElement('canvas');canvas.width=n;canvas.height=n;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(n,n);
  const frame={ctx,img,canvas,pixels:new Uint32Array(img.data.buffer),depth:new Float32Array(n*n),owners:new Int32Array(n*n)};
  if(buffers.size>=6)buffers.delete(buffers.keys().next().value);
  buffers.set(n,frame);
  return frame
}
// A mount is a place on the body, not a weapon type. Two identical pistols
// still occupy different holsters. A tool or a gesture puts both hands away.
function stowedWeapons(opt,attach){
  const {main,off,sling,active}=opt.gear.mounts;
  const held=opt.weapon&&opt.weapon!=='unarmed'&&!opt.tool;
  // An exhausted single gun may temporarily fall back to the short sword.
  // A broken blade in a pair keeps its final swing until recovery finishes.
  let drawn=held&&active;
  if(drawn&&!opt.offhand&&(active==='waist'?main||off:sling)!==opt.weapon)
    drawn=main===opt.weapon?'main':off===opt.weapon?'off':sling===opt.weapon?'sling':null;
  const back=opt.gear.back,depth=back==='survey'?-9.5:back==='canvas'?-9:back==='trail'?-8:-5.8;
  const mode=k=>window.World?.attacks?.[k]?.mode;
  function shoulder(k,sign){
    if(mode(k)==='bow'||k==='staff'){
      // Bows and staves run along local Y. Lay the limbs across the pack.
      attach(k,sign*3.7,5.3,depth,sign*Math.PI/2,-.92,0,.96)
    }else if(k==='magicBook'){
      attach(k,sign*2.5,3.4,depth-.8,0,Math.PI/2,.28,.8)
    }else{
      const roll=mode(k)==='rifle'||mode(k)==='pistol'?0:Math.PI/2;
      attach(k,-sign*2.3,2.6,depth,sign*Math.PI/2,.68,roll,.84)
    }
  }
  function waist(k,sign){
    if(!k)return;
    if(window.World?.weaponTags?.[k]?.[2]==='双手')return shoulder(k,sign);
    // Tilt long blades towards the rear to clear the legs while running.
    if(k==='staff')attach(k,sign*5.9,1.5,-2.8,sign*.4,-.32,0,.68);
    else if(mode(k)==='pistol')attach(k,sign*5.5,1.4,.6,Math.PI,-1.25,0,.72);
    else attach(k,sign*5.7,1.2,.2,Math.PI-sign*.33,-.31,sign*Math.PI/2,.72)
  }
  if(drawn!=='waist'){
    if(drawn!=='main')waist(main,-1);
    if(drawn!=='off')waist(off,1)
  }
  if(sling&&drawn!=='sling')shoulder(sling,1)
}
const meleePitch=k=>k==='torch'?1.18:.55;
// Share projected vertices between triangles. Flexible parts can update
// individual points and recompute the affected face normals in place.
function facetMesh(){
  const points=[],faces=[],screen=[];
  const point=(x,y,z)=>{screen.push([0,0,0]);return points.push([x,y,z])-1};
  function tri(a,b,c,color){
    const face=[a,b,c,color,0,0,0];
    faces.push(face);normal(face)
  }
  function normal(face){
    const [a,b,c]=face;
    const [x,y,z]=points[a],u=points[b],v=points[c];
    const i=u[0]-x,j=u[1]-y,k=u[2]-z,p=v[0]-x,q=v[1]-y,r=v[2]-z;
    const nx=j*r-k*q,ny=k*p-i*r,nz=i*q-j*p,length=Math.hypot(nx,ny,nz);
    const inv=length>1e-6?1/length:0;
    face[4]=nx*inv;face[5]=ny*inv;face[6]=nz*inv
  }
  return {point,tri,points,faces,screen,normal}
}
// The game and the modelling kit use one orthographic depth pass for articulated boxes and meshes.
function drawRig(ctx,skin,x,y,opt,angle,span,pivot,pose){
  const {time=0,hurt=0,scale=1,pitch=.588,selected}=opt;
  const tilt=sin(pitch),flat=cos(pitch),unit=1.425*scale;
  const size=max(48,ceil(span*scale)),ox=size>>1;
  const oy=round(size*(pivot-max(0,tilt-.76)*.49));
  const {canvas,img,pixels,depth,owners,ctx:output}=target(size);
  pixels.fill(0);depth.fill(-1e8);owners.fill(-1);
  const palette=modelData(skin);
  // Orthographic image of a box face is a parallelogram. Interpolate true
  // camera depth, retaining the joint and cuboid number at every visible pixel.
  function quad(x,y,z,u,v,col,id,triangle=false){
    const a=u[0],b=u[1],c=v[0],d=v[1],det=a*d-b*c;
    if(abs(det)<1e-6)return;
    const x0=max(0,floor(x+min(a,0)+min(c,0))),x1=min(size,ceil(x+max(a,0)+max(c,0)));
    const y0=max(0,floor(y+min(b,0)+min(d,0))),y1=min(size,ceil(y+max(b,0)+max(d,0)));
    const pa=d/det,pb=-c/det,qa=-b/det,qb=a/det;
    for(let j=y0;j<y1;j++){
      let p=(x0+.5-x)*pa+(j+.5-y)*pb,q=(x0+.5-x)*qa+(j+.5-y)*qb;
      for(let i=x0;i<x1;i++,p+=pa,q+=qa){
        if(p<-.000001||q<-.000001||p>1.000001||q>1.000001||triangle&&p+q>1.000001)continue;
        const k=j*size+i,h=z+p*u[2]+q*v[2];
        if(h<depth[k]-.00001)continue;
        depth[k]=h;pixels[k]=col;owners[k]=id
      }
    }
  }
  const glow=opt.flash??min(.83,hurt*.91);
  let torches;
  const charged=opt.charge?.level===1;
  const glint=charged&&!opt.reduceFlash&&!opt.steady?1-ease(opt.charge.fullAge,0,.2):0;
  // Draw both limbs of the string and the nocked arrow in weapon space.
  // They share the rig's depth buffer, including the hand and terrain masks.
  function drawString(box,axes,px,py,pz){
    const bow=box[4]>box[3],q=opt.charge.level;
    const span=(bow?box[4]:box[3])*.5;
    const nock=bow?-4.5-7*q:box[2]-6*q,height=bow?0:1.8;
    const tip=nock+(bow?16:14),white=0xffe1faff,gold=0xff6acaff;
    function line(x,y,z,u,v,w,col){
      const count=ceil(Math.hypot(u-x,v-y,w-z)*unit*1.7);
      for(let j=0;j<=count;j++){
        const t=j/max(count,1),a=x+t*(u-x),b=y+t*(v-y),c=z+t*(w-z);
        const i=round(px+axes[0][0]*a+axes[1][0]*b+axes[2][0]*c);
        const k=round(py+axes[0][1]*a+axes[1][1]*b+axes[2][1]*c);
        if(i<0||k<0||i>=size||k>=size)continue;
        const d=pz+axes[0][2]*a+axes[1][2]*b+axes[2][2]*c,index=i+k*size;
        if(d>=depth[index]){pixels[index]=col;depth[index]=d}
      }
    }
    for(const sign of [-1,1]){
      line(bow?0:sign*span,bow?sign*span:box[1],box[2],0,height,nock,charged?gold:white);
      line(0,height,tip,sign*1.1,height,tip-2,white);
      line(0,height,nock+2,sign*.8,height,nock,gold)
    }
    line(0,height,nock,0,height,tip,charged?gold:white);
    if(glint){
      const r=glint*6;
      line(-r,height,tip,r,height,tip,white);
      line(0,height-r,tip,0,height+r,tip,white)
    }
  }
  function color(rgb,light,glow){
    const r=min(255,(rgb>>16)*light*(1-glow)+255*glow);
    const g=min(255,(rgb>>8&255)*light*(1-glow)+(opt.flash?255:245)*glow);
    const b=min(255,((rgb&255)*light+max(0,1-light)*18)*(1-glow)+(opt.flash?255:218)*glow);
    return (255<<24)|(b<<16)|(g<<8)|r
  }
  // Project the shared vertices of each mesh
  // once, using the same joint, depth, light and hit flash as its boxes.
  function drawFacets(mesh,axes,px,py,pz){
    const [a,b,c]=axes,{points,faces,screen}=mesh;
    for(let i=0;i<points.length;i++){
      const [x,y,z]=points[i],p=screen[i];
      p[0]=px+x*a[0]+y*b[0]+z*c[0];
      p[1]=py+x*a[1]+y*b[1]+z*c[1];
      p[2]=pz+x*a[2]+y*b[2]+z*c[2]
    }
    const u=[0,0,0],v=[0,0,0];
    for(const [i,j,k,key,nx,ny,nz] of faces){
      const p=screen[i],q=screen[j],r=screen[k];
      for(let t=0;t<3;t++){u[t]=q[t]-p[t];v[t]=r[t]-p[t]}
      const facing=nx*a[2]+ny*b[2]+nz*c[2],side=(nx*a[0]+ny*b[0]+nz*c[0])/unit;
      const up=tilt*facing-flat*(nx*a[1]+ny*b[1]+nz*c[1])/unit;
      const light=.85+(facing<0?-1:1)*(.29*up-.24*side)+.16*abs(facing);
      quad(p[0],p[1],p[2],u,v,color(palette[key],light,glow),-1,true)
    }
  }
  function joint(part,tx,ty,tz,yaw,lean,roll=0,partScale=1,parent){
    const cy=cos(yaw),sy=sin(yaw),cl=cos(lean),sl=sin(lean),cr=cos(roll),sr=sin(roll);
    const rotate=(i,j,k)=>{
      const r=cr*i-sr*j,b=sr*i+cr*j,n=cl*k-sl*b;
      let u=cy*r+sy*n,t=cl*b+sl*k,v=cy*n-sy*r;
      if(parent)return parent.rotate(u,t,v);
      // Apply the same rigid motion to joint axes and origins before projection.
      if(opt.reaction)[u,t,v]=opt.reaction(part,u,t,v,false);
      return [u*unit,(tilt*v-flat*t)*unit,tilt*t+flat*v]
    };
    const axes=[rotate(1,0,0),rotate(0,1,0),rotate(0,0,1)];
    const light=axes.map(a=>{
      const sign=a[2]<0?-1:1;
      const up=sign*(a[2]*tilt-a[1]*flat/unit),side=sign*a[0]/unit;
      return .81+.3*up-.205*side+.168*abs(a[2])
    });
    // Scale around the joint after computing lighting from unit normals.
    if(partScale!==1)for(const axis of axes)for(let i=0;i<3;i++)axis[i]*=partScale;
    let baseX=cos(angle)*tx+sin(angle)*tz+hurt*.82*cos(time*63);
    let baseZ=cos(angle)*tz-sin(angle)*tx;
    if(opt.reaction)[baseX,ty,baseZ]=opt.reaction(part,baseX,ty,baseZ,true);
    let px=ox+baseX*unit,py=oy+(tilt*baseZ-flat*ty)*unit,pz=tilt*ty+flat*baseZ;
    if(parent){
      const [x,y,z]=parent.rotate(tx,ty,tz);
      px=parent.px+x;py=parent.py+y;pz=parent.pz+z
    }else if(part==='body'&&opt.gear?.mounts){
      // Use the same torso transform for walking, turning, leaning and rolling.
      const torso={px,py,pz,rotate};
      stowedWeapons(opt,(k,...pose)=>joint(k,...pose,torso))
    }
    if(part==='torch'&&!parent&&opt.weapon&&opt.torchLit!==false){
      const [u,v,d]=axes[2];
      (torches??=[]).push({x:px+u*13.4,y:py+v*13.4,z:pz+d*13.4+2})
    }
    const mesh=opt.facets?.[part];
    if(mesh)drawFacets(mesh,axes,px,py,pz);
    const pi=partNames.indexOf(part);
    const dish=part==='dish'&&opt.itemUse?.dish&&window.ItemModels?.dishRig(opt.itemUse.dish.recipe);
    const boxes=dish?dish.boxes:part==='body'&&opt.gear?.back!=null?underPack(skin.parts.body):skin.parts[part]||props[part];
    if(!boxes)return;
    // Tuck hair, hats and goggles under the shell without changing skin data.
    const cap=part==='head'&&Object.hasOwn(helmetTops,opt.gear?.head);
    const colors=dish?modelData(dish):skin.parts[part]?palette:propColors;
    for(let index=0;index<boxes.length;index++){
      const b=boxes[index],x=b[0]-b[3]*.5,y=b[1],z=b[2]-b[5]*.5;
      if(!parent&&opt.charge&&part===opt.weapon&&b[6]==='e'){
        drawString(b,axes,px,py,pz);continue
      }
      if(cap&&y>=7.66)continue;
      const id=pi*1024+index;
      const base=selected?.[0]===part&&selected[1]===index?0xffc632:colors[b[6]];
      const u=axes[0],v=axes[1],w=axes[2];
      const sx=px+x*u[0]+y*v[0]+z*w[0],sy=py+x*u[1]+y*v[1]+z*w[1],sz=pz+x*u[2]+y*v[2]+z*w[2];
      const sides=axes.map((a,i)=>{
        const length=cap&&i===1?min(b[4],7.66-y):b[3+i];
        return [a[0]*length,a[1]*length,a[2]*length]
      });
      // Feed actual posed solids to the sun pass before face culling.
      // Outlines, glints and the blade trail are visual effects only.
      if(part!=='terrainPulse'&&part!=='filingSpark'&&part!=='aidCross')opt.occlude?.castBox?.(sx-ox,sy-oy,sz,sides,unit,tilt,flat);
      for(let i=0;i<3;i++){
        const a=sides[i],front=a[2]>0;
        quad(sx+(front?a[0]:0),sy+(front?a[1]:0),sz+(front?a[2]:0),sides[(i+1)%3],sides[(i+2)%3],color(base,light[i],!parent&&part===opt.weapon?max(glow,glint):glow),id)
      }
    }
  }
  pose(joint);
  for(let i=size+1;i<pixels.length-size-1;i++){
    const d=depth[i],near=max(depth[i-1],depth[i+1],depth[i-size],depth[i+size]);
    if(d<-1e7){if(near>-1e7)pixels[i]=0xff392635;continue}
    if(near>d+2.15){
      const c=pixels[i];pixels[i]=0xff000000|((c&0xfefefe)>>>1)+((c&0xfcfcfc)>>>2)
    }
  }
  if(opt.stroke)bladeTrail(opt.stroke,Math.atan2(opt.dx??0,opt.dy??1),
    {pixels,depth,fire:(opt.handSide&&opt.offhand||opt.weapon)==='torch'},ox,oy,size,unit,tilt,flat,opt.handSide===1?-1:1);
  if(torches)for(const tip of torches)
    tip.core=flame(pixels,depth,size,tip.x,tip.y,tip.z,unit,opt.steady||opt.reduceFlash?null:time+tip.x*.013,tilt);
  // A speech bubble stays above the speaker even as someone crosses in front.
  function heightOfPose(){
    let n=0;while(n<pixels.length&&!pixels[n])n++;
    return n<pixels.length?oy-floor(n/size):0
  }
  const full=opt.measure==='full',uncut=full?heightOfPose():0;
  opt.occlude?.(pixels,depth,size,ox,oy,unit,tilt,flat);
  if(torches&&opt.firelight)for(const tip of torches)if((pixels[tip.core]>>>24)===255)
    opt.firelight(round(tip.x)-ox,round(tip.y)-oy,flat*(tilt*tip.z*unit+flat*(oy-tip.y)));
  output.putImageData(img,0,0);
  const left=round(x)-ox,top=round(y)-oy;
  ctx.drawImage(canvas,left,top);
  const height=full?uncut:opt.measure?heightOfPose():0;
  return {height,pick(px,py){
    const u=floor(px-left),v=floor(py-top);
    if(u<0||u>=size||v<0||v>=size)return null;
    const id=owners[v*size+u];
    return id>=0?[partNames[id>>10],id%1024]:null
  }}
}
// Bend the knees, tuck the chin and bring both gloves forward before turning
// over the shoulders. All joints, including worn gear, share the travel axis.
function drawRoll(ctx,skin,x,y,opt){
  const t=opt.roll,angle=Math.atan2(opt.dx??0,opt.dy??1);
  const tuck=ease(t,0,.23)*(1-ease(t,.69,1));
  const bend=tuck*(opt.steady?.32:.69);
  const spin=opt.steady?0:2*Math.PI*ease(t,.08,.98)-.52*bend;
  const c=cos(spin),s=sin(spin);
  const parts=[];
  let lowest=Infinity;
  function add(id,x,y,z,lean,gear){
    const u=y-10,v=z-5*tuck,py=u*c-v*s,pz=u*s+v*c,pitch=lean-spin;
    const a=cos(pitch),b=sin(pitch);
    for(const part of gear?[id,gear]:[id]){
      parts.push([part,x,py,pz,pitch]);
      // The support point changes from boots to shoulders/back and back to
      // boots. Calculate it from the rotated boxes, including custom skins.
      for(const box of skin.parts[part]||props[part]||[]){
        const [,by,bz,,h,d]=box;
        if(part==='head'&&gear&&by>=7.66)continue;
        const height=part==='head'&&gear?min(7.66-by,h):h;
        lowest=min(lowest,py+a*by+min(0,a*height)+b*bz-abs(b)*d*.5)
      }
    }
  }
  const hip=5.5-1.45*tuck;
  add('body',0,hip,0,-bend,opt.gear?.body);
  if(props[opt.gear?.back])add(opt.gear.back,0,hip,0,-bend);
  add('head',0,hip+7.78*cos(bend),7.78*sin(bend),-1.64*bend,opt.gear?.head);
  for(const sign of [-1,1]){
    const side=sign>0?'left':'right';
    add(side+'Leg',sign*2.05,hip,sign*tuck,1.47*tuck);
    add(side+'Hand',sign*(7.8-2.5*tuck),8.1-2*tuck,2.15+(5+sign)*tuck,-bend)
  }
  return drawRig(ctx,skin,x,y,opt,angle,80,.72,joint=>{
    for(const [part,x,y,z,pitch] of parts)joint(part,x,y-lowest,z,angle,pitch)
  })
}
function drawRescue(ctx,skin,x,y,opt){
  const angle=Math.atan2(opt.dx??0,opt.dy??1),time=opt.steady?0:opt.time||0;
  const seated=opt.restraint==='seated',suspended=opt.restraint==='suspended';
  const hip=seated?2:suspended?15+.42*sin(time*1.8):8.5;
  const z=seated?-4:0,legZ=seated?1:z,legs=seated?1.56:suspended?.09*sin(time*1.8):0;
  return drawRig(ctx,skin,x,y,opt,angle,108,.72,joint=>{
    if(suspended){
      joint('hoist',0,0,0,angle,0);
      for(const s of [-1,1])joint('sling',s*4.5,hip+3,0,angle,0,-s*.66)
    }else if(seated)joint('lap',0,0,z,angle,0);
    else joint('cage',0,0,0,angle,0);
    joint('body',0,hip,z,angle,0);
    joint('head',0,hip+7.8+.2*sin(time*3),z,angle+.07*sin(time*1.7),.12,.04*sin(time*2));
    for(const s of [-1,1]){
      const side=s>0?'left':'right';
      joint(side+'Leg',s*1.9,hip,legZ,angle,legs);
      joint(side+'Hand',s*2.2,hip+3.25,z+4.15,angle,.05,-s*.25)
    }
    joint('legTie',0,hip,legZ,angle,legs);
    joint('binding',0,hip,z+.7,angle,0)
  })
}
// Displacements are relative to the resting pose, in model units and degrees.
const pair=(x,y,z,pitch=0,roll=0)=>({leftHand:[x,y,z,0,pitch,roll],rightHand:[-x,y,z,0,pitch,-roll]});
const wave=(t,x,tilt)=>({t,leftHand:[x,7,2,0,10,tilt],head:[0,0,0,0,0,-5]});
const bow={body:[0,-.3,0,0,-30,0],head:[0,-1.36,3.9,0,-38,0],...pair(-1,-1,2,-15)};
const clap=(t,x)=>({t,...pair(x,2,5,14,0),head:[0,0,0,0,x,0]});
const hop=t=>({t,...pair(2,9,1,0,-30),head:[0,3,0,0,8,0],body:[0,3,0,0,0,0],
  leftLeg:[0,3,0,0,22,0],rightLeg:[0,3,0,0,-16,0]});
const gestures=models.readActions([
  {name:'挥手',duration:1.55,frames:[{t:0},wave(.21,1,22),wave(.35,4,-28),wave(.49,1,22),wave(.63,4,-28),wave(.77,1,22),{t:1}]},
  {name:'点头',duration:1.12,frames:[{t:0},{t:.25,head:[0,-.6,.6,0,-22,0]},{t:.48},{t:.7,head:[0,-.4,.4,0,-16,0]},{t:1}]},
  {name:'摇头',duration:1.15,frames:[{t:0},{t:.22,head:[0,0,0,32,0,0]},{t:.48,head:[0,0,0,-32,0,0]},{t:.74,head:[0,0,0,22,0,0]},{t:1}]},
  {name:'鞠躬',duration:1.65,frames:[{t:0},{t:.36,...bow},{t:.61,...bow},{t:1}]},
  {name:'欢呼',duration:1.5,frames:[{t:0},{t:.13,body:[0,-1,0,0,0,0],head:[0,-1,0,0,-8,0]},hop(.31),{t:.51,...pair(2,4,0)},hop(.7),{t:1}]},
  {name:'鼓掌',duration:1.54,frames:[{t:0},clap(.16,-2),clap(.27,-6),clap(.39,-2),clap(.5,-6),clap(.62,-2),clap(.73,-6),{t:1}]},
  {name:'歪头',duration:1.8,frames:[{t:0},{t:.32,head:[.6,0,0,9,-3,-19],rightHand:[2,4,5,0,20,-16]},
    {t:.65,head:[.6,0,0,5,-3,-17],rightHand:[2,4,5,0,20,-16]},{t:1}]}
]);
function actionList(skin){
  if(!skin?.actions?.length)return gestures;
  return [...skin.actions,...gestures.filter(g=>!skin.actions.some(a=>a.name===g.name))]
}
function actionPose(clip,t){
  const frames=clip.frames;
  let i=1;
  while(i<frames.length-1&&frames[i].t<t)i++;
  const a=frames[i-1],b=frames[i],q=ease(t,a.t,b.t),pose={};
  for(const part of partNames){
    if(!a[part]&&!b[part])continue;
    pose[part]=Array.from({length:6},(_,j)=>(a[part]?.[j]||0)*(1-q)+(b[part]?.[j]||0)*q)
  }
  return pose
}
// Advance from the action clock alone. A pause in a remote snapshot cannot
// repeat a stroke, and clearing itemUse immediately releases both hands.
function usePose({k,elapsed:t,duration:d},steady){
  const repair=Object.hasOwn(repairLids,k),drink=Object.hasOwn(drinks,k);
  const blend=ease(min(t,d-t),0,min(.28,d*.31));
  const phase=t/(repair?.66:1.02)%1;
  const wind=ease(phase,0,.51)*(1-ease(phase,.51,.72));
  const press=ease(phase,.5,.72)*(1-ease(phase,.76,1));
  const sip=drink||k==='bread'||k==='dish'?ease(t/d,.05,.29)*(1-ease(t/d,.72,.96)):0;
  const amount=steady?.45:1;
  const bend=blend*(drink?.19*sip:repair?-.12+amount*(.062*wind-.08*press):-.11-.042*press*amount);
  return {k,t,repair,drink,blend,phase,wind,press,sip,bend,
    dip:blend*amount*(drink?.42*sip:repair?-.6+.42*wind-.77*press:-.42-.42*press),
    turn:blend*amount*(drink?-.08:repair?.08+.21*wind-.19*press:.18-.3*press)}
}
function draw(ctx,skin,x,y,opt={}){
  skin=skin||builtins[0];
  if(opt.restraint)return drawRescue(ctx,skin,x,y,opt);
  if(opt.roll!=null)return drawRoll(ctx,skin,x,y,opt);
  const use=opt.itemUse&&usePose(opt.itemUse,opt.steady);
  if(use)opt={...opt,weapon:null,tool:null,wave:false,attack:0,stroke:null,charge:null};
  const gesture=!use&&opt.gesture&&!opt.moving&&!opt.air&&!opt.attack&&!opt.work&&!opt.charge&&!opt.hurt&&
    actionList(skin).find(a=>a.name===opt.gesture);
  const poseTime=opt.gestureTime||0;
  const offsets=gesture&&poseTime<=gesture.duration&&actionPose(gesture,poseTime/gesture.duration);
  if(offsets)opt={...opt,weapon:null,tool:null,wave:false};
  const {time=0,moving=false,air=0,attack=0,hurt=0,scale=1,dx=0,dy=1,pitch=.588,wave=false,tool=null,work=0}=opt;
  const swingTool=tool==='pick'||tool==='hoe'||tool==='hammer'||tool==='axe';
  const sow=['seed','spore','snakeSeed','cottonSeed','wheatSeed','cabbageSeed','soybeanSeed','wireSeed','sulfurSeed','pineSeed','appleSeed','bushSeed'].includes(tool),water=tool==='water',toss=tool==='block'||tool==='carry';
  const drilling=tool==='collector',terraform=tool==='terraform',rod=tool==='fishingRod';
  const equip=rod||terraform||drilling||swingTool||sow||water||toss,unarmed=!equip&&opt.weapon==='unarmed';
  const main=equip||unarmed?null:opt.weapon,mounts=opt.gear?.mounts;
  const off=main&&(opt.offhand??(mounts?.active==='waist'?mounts.offhand:null));
  const secondary=!!main&&opt.handSide===1,mirror=secondary?-1:1;
  // A saved afterimage carries just the blade that struck, even if the
  // character has since dropped it. A live dual wielder also has a guard hand.
  const weapon=secondary&&off?off:main,guard=secondary?off&&main:off;
  const profile=window.World?.attacks?.[weapon],mode=profile?.mode;
  const bow=mode==='bow',crossbow=mode==='crossbow';
  const firearm=mode==='pistol'||mode==='rifle',braced=crossbow||mode==='rifle';
  const melee=weapon&&(!mode||mode==='melee');
  const facing=Math.atan2(dx,dy),release=1-attack;
  const recoil=firearm||crossbow?recoilPose(profile,attack,opt.kick):0;
  const draw=opt.charge?.level??0,holding=!!opt.charge&&(bow||crossbow);
  const shake=holding&&draw===1&&!opt.steady?sin(time*59)*.49+sin(time*83)*.22:0;
  const impact=opt.impact;
  const hit=impact?.melee&&(!impact.weapon||impact.weapon===weapon)&&
    (unarmed||opt.stroke?.cut>0||opt.stroke?.chain&&opt.stroke.link<1)?impact:null;
  const stroke=melee&&opt.stroke&&contactStroke(opt.stroke,hit,facing,mirror);
  const cut=stroke&&strikePose(secondary&&stroke.fromTurn?{...stroke,fromTurn:-stroke.fromTurn}:stroke);
  if(secondary&&cut){
    cut.x=-cut.x;cut.yaw=-cut.yaw;cut.spin=-cut.spin;
    cut.slide=-cut.slide;cut.twist=-cut.twist
  }
  const power=cut?cut.power:0;
  const angle=facing+(cut?cut.spin:0),unit=1.425*scale;
  const load=carrying(opt)?overhead(skin,opt,angle,unit):null;
  const longReach=use||equip&&!toss||weapon||mounts;
  const span=rod?144:offsets?106:toss?max(114,ceil(1.425*(crowns.get(skin)||0))+88):stroke?.motion?144:stroke?110:longReach?104:72;
  // Steep overhead views need extra space below the feet for extended tools.
  const pulse=!equip&&attack&&!stroke?sin(release*Math.PI):0;
  const snap=attack?1-ease(release,.03,.36):0;
  const cast=mode==='staff'||mode==='book'||mode==='throw'?snap:0;
  // Draw the fist back before the thrust, reaching full extension on contact.
  const punch=unarmed&&opt.stroke;
  const jab=punch?(-.24*ease(punch.wind,0,1)+1.24*ease(punch.cut,0,.68))*(1-ease(punch.recover,0,1)):
    unarmed?ease(release,.07,.44)*(1-ease(release,.52,.93)):0;
  const running=opt.running&&moving&&!toss&&!opt.steady;
  const walk=moving?sin(time*(running?17:14))*(1-air):0,breath=sin(time*3.5)*.21;
  const leap=cut&&profile?.jump?power*profile.jump*(1-ease(stroke.cut,.1,.62)):0;
  // Plant the lead foot, transfer weight through the hips, then let the
  // shoulders settle. Blocking the blade compresses the stance independently
  // from its swing clock; the feet stay planted during the hit stop.
  const drive=cut?power*cut.drive:0;
  const brace=power-drive;
  const hold=hit?.hold??.025;
  const fading=hit?.kind&&hit.kind!==stroke?.kind&&stroke?.chain?1-ease(stroke.link,0,1):1;
  const compression=hit&&hit.age>=0?min(1.36,hit.power||1)*(1-ease(hit.age,hold,hold+.085))*fading:0;
  const rock=recoil+(bow ? .39*snap : 0)+(holding?.11*draw:0);
  const shift=(cut?power*cut.shift:0)+jab*1.62+cast*1.32-rock*1.69;
  const slide=cut?power*cut.slide:0;
  const sink=(cut?power*cut.sink:0)+compression*1.08+rock*.51;
  const lift=(moving?abs(walk)*(running?1.31:.86):breath)+leap-sink;
  // Shoulder backswing, contact at half-time and a slower return. Use the
  // normalized action clock rather than frame time to match gameplay events.
  const feed=drilling?ease(work,0,.14)*(1-ease(work,.91,1)):0;
  const strike=drilling?feed*(.82-.18*cos(work*Math.PI*8)):equip?ease(work,.24,.5)*(1-ease(work,water?.68:.55,1)):0;
  const wind=equip&&!drilling?ease(work,0,.24)*(1-ease(work,.24,.46)):0;
  const effort=swingTool?1:toss?.66:.57;
  const bend=use?use.bend:(cut?cut.bend*power:(.16*wind-.31*strike)*effort+rock*.29-jab*.31-cast*.22)+compression*.087;
  const dip=use?use.dip:cut?bend*4:effort*(toss?(-1.38*wind+.56*strike):(.6*wind-1.68*strike));
  const twist=use?use.turn:cut?cut.twist*power:toss?0:(.34*strike-.32*wind)*effort+jab*.63+mirror*(-rock*.24+cast*.37);
  const turn=angle+(melee&&!cut?mirror*pulse*.62:twist);
  // Velocity is expressed along the facing axis and across it. Rocks,
  // walls and braking affect the tilt even while a movement key is held.
  const forward=opt.forward??(moving?1:0),strafe=opt.side||0;
  const strength=(toss?.46:1)*(1-.32*air)*(1-.5*strike)*(1-.6*power);
  const lean=strength*(running?.5:.36);
  const pitchMove=forward*lean,rollMove=strafe*lean;
  // Swing the neck around the hips with the torso.
  const neckX=7.78*sin(rollMove),neckZ=7.78*sin(pitchMove)*cos(rollMove);
  const neckY=7.78*cos(pitchMove)*cos(rollMove);
  const forwardStep=max(-1,min(1,forward)),sideStep=max(-1,min(1,strafe));
  const parts=opt.stroke&&stroke!==opt.stroke?{...opt,stroke}:opt;
  let rodTip;
  const result=drawRig(ctx,skin,x,y,parts,angle,span,longReach?.63:.75,pose);
  result.carry=load?.point||null;
  if(rodTip)result.rodTip=rodTip;
  return result;
  function pose(place){
    const joint=offsets?(part,x,y,z,yaw,lean,roll=0)=>{
      const parent=part===opt.gear?.head?'head':part===opt.gear?.body||part===opt.gear?.back?'body':part;
      const v=offsets[parent],rad=Math.PI/180;
      if(!v)return place(part,x,y,z,yaw,lean,roll);
      place(part,x+v[0],y+v[1],z+v[2],yaw+rad*v[3],lean+rad*v[4],roll+rad*v[5])
    }:place;
    const raise=profile?.raise??1.5;
    const barrelPitch=holding?shake*.028:recoil*(mode==='pistol' ? .73 : mode==='rifle' ? .91 : .36);
    const bowTilt=profile?.tilt??.27;
    // Bind equipment to the same joints as the underlying articulated skin.
    function dress(part,item,...transform){
      joint(part,...transform);
      if(item)joint(item,...transform);
      const pack=opt.gear?.back;
      if(part==='body'&&(pack==='canvas'||pack==='trail'||pack==='survey'))joint(pack,...transform)
    }
    dress('body',opt.gear?.body,slide,5.5+lift+dip*.68,.08-bend*2+shift,turn+walk*.11+rollMove*.3,
      bend-pitchMove,-rollMove-slide*.093);
    // Keep the gaze level with the horizon while the torso leans into a step.
    dress('head',opt.gear?.head,neckX+slide*1.46,5.5+neckY+lift+(moving?0:breath)+dip,neckZ-bend*9+shift,
      angle+twist*.37,bend*.51,
      walk*.039-hurt*.083+twist*.14-rollMove*.26-slide*.08);
    if(load&&tool==='block')joint('block',load.x,load.y,load.z,angle,0);
    const longBlade=melee&&window.World?.weaponTags?.[weapon]?.[3]==='长刀';
    if(longBlade){
      // Both gloves stay on the same hilt, including during wind-up and recovery.
      const rest=1-power,yaw=-.92*rest+(cut?.yaw||0)*power,pitch=.62*rest+(cut?.pitch||0)*power;
      const x=(neckX*.52-.7)*rest+(cut?.x||0)*power;
      const y=(9.4+lift+air)*rest+(cut?.y||0)*power;
      // Keep the pommel clear of the torso when the blade sweeps across it.
      const z=(7.4+neckZ*.6)*rest+max(6.4,cut?.z||0)*power;
      joint(weapon,x,y,z,angle+yaw,pitch);
      for(const d of [-2,2]){
        const reach=d*cos(pitch);
        joint(d>0?'rightHand':'leftHand',x+reach*sin(yaw),y+d*sin(pitch),z+reach*cos(yaw),angle+yaw*.5,pitch*.6,d*.1)
      }
    }
    for(const sign of [-1,1]){
      const left=sign===1,step=walk*sign*(running?1.32:1),side=left?'left':'right';
      const swing=!equip&&wave&&left&&!moving&&!attack;
      const striking=left===(bow||secondary);
      const guarding=!striking&&guard;
      const extension=striking?pulse:0;
      const stance=power+jab*.7+max(0,rock)*.45,stepOut=drive*(1-drive)*4;
      joint(side+'Leg',sign*(2.02+.52*strike+.68*stance)+step*sideStep*.41+slide*.32,
        5.5+leap+max(0,-step)*1.06+air*.7+(left!==secondary?stepOut*.74:0),
        step*.6*forwardStep+sign*(.68*strike+mirror*stance*1.34)+shift*.49,angle+sign*stance*.19,
        step*.66*forwardStep+air*(sign*.42-.1)+sign*.2*strike+sign*mirror*.15*stance,step*sideStep*.31);
      if(longBlade)continue;
      let tx=sign*(7.76+(.25+breath)+extension*.7),ty=8.12+lift+sin(time*4+sign)*.29+abs(step)*.69;
      let tz=2.15-step*3.25*forwardStep+neckZ*.45;
      tx+=neckX*.45-step*sideStep*.8;
      tx+=sign*air*1.45;ty+=air*2.16;tz+=air*sign*.6;
      if(swing){ty+=6.9;tx+=1.61+sin(time*14)*1.16;tz+=1.2}
      if(unarmed&&(!running||attack||punch)){
        tx=sign*(5.9-(left?.6:4.6)*jab);
        ty=10.5+lift+(left?1.3:.6*jab);
        tz=5.4+(left?-1.4:9.5)*jab+neckZ*.45
      }else if(holding&&bow){
        // The string hand draws back to the cheek while the bow arm extends.
        tx=1.65+shake;
        ty=10+lift+3.2*draw+shake*.68;
        tz=8.3+4.1*draw-(left?0:4.5+7*draw)
      }else if(bow){
        tx=sign*(5.5-3.6*attack+(left?0:3.7*snap));ty+=profile.lift*(1+2*attack)+snap*(left?1.3:2.1);
        tz=left?6+4*attack+2.2*snap:2+attack*6-7*snap-pulse*4*profile.lift
      }else if(braced||firearm&&striking){
        tx=(braced?(left?-1.12:-3):sign*6)+shake;
        ty+=raise+recoil*2.23+(holding?2.5*draw+shake*.72:0);
        tz=(braced?6.6:8.2)-recoil*4.58+(holding?1.2*draw:0);
        if(left&&braced){
          // The support hand slides along the fore-end as the barrel rises.
          const reach=5.6-(profile.pump??(crossbow?5:0))*pulse;
          ty+=crossbow?recoil*1.32:reach*sin(barrelPitch);
          tz+=crossbow?reach:reach*cos(barrelPitch)
        }
      }else if(mode==='book'){
        tx=sign*(striking?4:6);ty+=striking?2+2*pulse:1+3*pulse;
        tz=6+4*pulse+4*cast+sin(time*3)*.35
      }else if(striking&&mode==='throw'){
        tx=sign*(6-cast*4);ty+=pulse*5;tz=3+cast*10
      }else if(striking&&weapon){
        tx=sign*(7.84-2.1*pulse);
        ty+=melee?1.5*pulse:1.4+recoil;
        tz=3.3+4.86*pulse+4*cast;
      }
      let pitchHand=step*.28*forwardStep+extension*.24,rollHand=swing?sin(time*14)*.47:sign*(.08+air*.29);
      if(use){
        const {k,t,blend:b,repair,drink,phase,wind,press,sip}=use;
        const reach=(x,y,z,pitch=0,roll=0)=>{
          tx+=(x+neckX*.5-tx)*b;ty+=(y+lift-ty)*b;tz+=(z+neckZ*.68-tz)*b;
          pitchHand+=(pitch-pitchHand)*b;rollHand+=(roll-rollHand)*b
        };
        if(repair){
          // The case rests on the open palm. At contact the rotated hammer
          // face meets its metal plate, 5.8 units to the right of the grip.
          const level=7.73-.51*press,z=10.25;
          if(left){
            reach(4.21,level-1.1,z,.33,-.28);
            joint(k,tx-3.4*b,ty+1.1*b,tz,angle,0)
          }else{
            reach(-5.8-3.63*wind,level+4.63+2.2*(1-press)+3.35*wind,z-.91*wind,
              -.31*press,-.18+.54*wind-.59*press);
            joint('mallet',tx,ty,tz,angle,0,b*(-1.21+1.68*wind-.36*press));
            if(b>.95&&phase>=.71&&!opt.steady&&!opt.reduceFlash){
              const a=(phase-.71)/.29;
              for(let j=-2;j<=2;j++)joint('filingSpark',tx+5.8+8*j*a,
                ty-2.2+a*(16+5*(j%2))-9*a*a,tz+4*(2-abs(j))*a,angle,.1,-j*.73,1.26*(1-a*a))
            }
          }
        }else if(k==='bread'||k==='dish'){
          const bite=sip*(opt.steady?0:sin(t*12));
          const plate=k==='dish';
          reach(sign*4.4,9.2+3.82*sip+.38*bite,(plate?11.6:9.5)-.67*sip-.38*bite,.53*sip,-sign*.31);
          if(!left)joint(k,tx+4.4*b,ty-1.36,tz,angle,.16*sip,0,plate?.62:1)
        }else if(drink){
          const swallow=sip*sin(t*10),tilt=.17+1.61*sip+.12*swallow;
          const height=9.4+6.08*sip-4.11*sip*cos(tilt),depth=8.1-3.46*sip+4.11*sip*sin(tilt);
          if(left)reach(4.4-2.35*sip,height-1.06,depth,.36*sip,-.4);
          else{
            reach(-5.39+3.38*sip,height,depth,.86*sip,.49);
            joint(k,tx+1.57*b,ty+4.11*cos(tilt)+.33,tz-4.11*sin(tilt),angle,tilt)
          }
        }else if(k==='adrenaline'){
          const inject=ease(t/opt.itemUse.duration,.14,.42)*(1-ease(t/opt.itemUse.duration,.72,.96));
          if(left)reach(4.4,9.4,8.24,.15,-.74);
          else{
            reach(-6.71+5*inject,10.86-1.44*inject,8.24,0,.44);
            joint('injector',tx,ty,tz+1.4,angle,0,(inject-1)*.44)
          }
        }else if(left){
          reach(6.35-.76*wind,6.9+.7*wind,7.44,.24,-.26);
          joint(k==='med'?'salve':'pouch',tx-.2,ty+2.82*b,tz+.6,angle+.23,0)
        }else{
          reach(-1.3+3.5*wind-1.62*press,9.6+1.43*wind+press,8.85+wind-.75*press,.49,.37-.53*press);
          joint('dressing',tx,ty+1.52*b,tz+1.26,angle,-.25,.42-.84*press)
        }
        if(left&&!repair&&k!=='bread'&&k!=='dish'&&!opt.steady&&b>.75){
          const a=t/.91,side=floor(a)%2?1:-1,r=a%1;
          joint('aidCross',side*(11.2+2.15*r),11+13*r,3.3,0,0,0,b*sin(Math.PI*r))
        }
      }else if(rod){
        const hooked=opt.fishing?.phase==='hooked',reel=opt.reel||0;
        const tug=hooked&&!opt.steady?.034*sin(time*12):0;
        const aim=opt.fishing?ease(opt.work??1,0,.24):0;
        const yaw=-.63+.27*aim;
        const pitchRod=.93-.59*aim+(hooked?.29:0)+1.54*wind-.27*strike+.5*reel+tug;
        const flex=.06+(hooked?.24+tug:0)+.14*reel+.11*strike;
        tx=-5.2+neckX*.35-3.5*wind;
        ty=9.9+lift+air+3.3*wind+1.6*reel;
        tz=7.2+neckZ*.44-2.6*wind+2.1*strike-1.2*reel;
        pitchHand=pitchRod*.54;
        if(left){
          // Follow the crank on the inside of the reel.
          const reach=6*cos(pitchRod)+3.36*sin(pitchRod);
          tx+=4.6*cos(yaw)+reach*sin(yaw);
          ty+=6*sin(pitchRod)-3.36*cos(pitchRod);
          tz+=reach*cos(yaw)-4.6*sin(yaw)
        }else{
          let a=tx,b=ty,c=tz,tilt=pitchRod;
          for(const [part,length] of [['fishingRod',12],['rodMiddle',12],['rodEnd',11.5]]){
            joint(part,a,b,c,angle+yaw,tilt);
            a+=length*cos(tilt)*sin(yaw);
            b+=length*sin(tilt);
            c+=length*cos(tilt)*cos(yaw);
            tilt-=flex
          }
          rodTip=jointPoint(opt,angle,unit,a,b,c)
        }
      }else if(terraform&&!left){
        const aim=ease(work,0,.25)*(1-ease(work,.62,1));
        const kick=ease(work,.39,.53)*(1-ease(work,.53,.87));
        tx=-9.2+2.2*aim;ty=8.5+lift+air+1.45*aim+1.5*kick;
        tz=5.5-step*1.4+1.9*aim-3.1*kick;
        // Aim the bore (2.8 units above the grip) at the selected block face.
        const forward=max(1,(opt.terrainAim?.reach??2)*16.9-tz);
        const up=(opt.terrainAim?.height??0)*16.9-ty,run=Math.hypot(tx,forward);
        const distance=Math.hypot(run,up),yaw=-.2*(1-aim)+Math.atan2(-tx,forward)*aim;
        const pitch=-.24*(1-aim)+(Math.atan2(up,run)-Math.asin(2.8/distance))*aim+.25*kick;
        pitchHand=pitch*.72;
        joint('terraform',tx,ty,tz,angle+yaw,pitch);
        if(work>=.25&&work<.42){
          const p=(work-.25)/.17,z=12.7+min(9,max(0,distance-13))*p;
          const out=cos(pitch)*z-2.8*sin(pitch);
          joint('terrainPulse',tx+out*sin(yaw),ty+sin(pitch)*z+2.8*cos(pitch),
            tz+out*cos(yaw),angle+yaw,pitch,0,.65+sin(p*Math.PI)*.42)
        }
      }else if(drilling){
        // Both grips move with the housing. The cutter rotates about its own shaft.
        const pitch=(opt.drillPitch??-.28)*feed;
        tx=sign*3.7;ty=9.3+lift+dip+.11*feed*sin(work*124);
        tz=6.2+4.2*strike;pitchHand=pitch;
        if(!left){
          joint('collector',0,ty,tz,angle,pitch);
          joint('drillBit',0,ty,tz,angle,pitch,work*52)
        }
      }else if(guarding){
        // Draw the resting arm away from the attacking blade. A second
        // pistol remains aimed but does not inherit the firing hand's kick.
        const mode=window.World?.attacks?.[guard]?.mode;
        const pull=power+cast*.55;
        tx=sign*((mode==='pistol'||mode==='throw'?6:7.84)+pull*1.85);
        ty+=(mode==='pistol'?1.5:mode==='staff'?1.4:0)+pull*.86;
        tz=(mode==='pistol'?8.2:mode==='throw'?3:3.3)-pull*4.4;
        joint(guard,tx,ty,tz,angle+sign*((mode==='melee'?.51:0)+pull*.42),
          (mode==='melee'?meleePitch(guard):mode==='staff'?-.2:0)+pull*.22)
      }else if(cut&&striking){
        tx+=(cut.x-tx)*power;ty+=(cut.y-ty)*power;tz+=(cut.z-tz)*power;
        pitchHand=cut.pitch*power;
        rollHand=-twist*.35
      }else if(cut&&window.World?.weaponTags[weapon]?.[2]==='双手'){
        tx+=(cut.x+4*sin(cut.yaw)-tx)*power;
        ty+=(cut.y+4*sin(cut.pitch)-ty)*power;
        tz+=(cut.z+4*cos(cut.yaw)-tz)*power
      }else if(cut){
        tx+=mirror*2.1*power;ty+=2.4*brace+.78*drive;tz-=mirror*5*twist+2*power
      }else if(load){
        // Rest the two front lower corners on the gloves. A centered grip is
        // easily hidden behind the load in a three-quarter overhead view.
        tx=load.x+sign*(opt.grip??10.02);ty=load.y-.85;tz=load.z+(opt.grip?3.4:5.8);
        pitchHand=1.28;rollHand=-sign*.3
      }else if(toss){
        const follow=opt.released&&work>=.35?1-ease(work,.35,.5):0;
        tx+=sign*1.88*strike;ty+=5.3*strike+16*follow;tz+=8.5*strike+4*follow;
        pitchHand=-.55*strike+1.26*follow
      }else if(swingTool&&!left){
        // All striking tools rotate around the gloved hand. Match the final
        // shaft angle to the length of each cutting edge at ground contact.
        const reach=tool==='hammer'?.28:tool==='axe'?.14:tool==='hoe'?.10:.01;
        tx=-10.23-1.47*wind+5.3*strike;
        ty=8.44+lift+air*1.75+8.67*wind-1.14*strike;
        tz=3.5-step*1.22-5.45*wind+5.32*strike;
        pitchHand=.51*wind-.69*strike;
        rollHand=.23+.2*wind-.31*strike;
        joint(tool,tx,ty,tz,angle-1.12+.9*wind+1.42*strike,
          -.27+.94*wind-(1.3+reach)*strike+step*.13,.26-.01*wind-.26*strike)
      }else if(swingTool){
        tx+=1.64*strike;ty+=3.2*wind+dip;tz+=3.9*wind-4.88*strike
      }else if(water&&!left){
        const reach=opt.waterReach==null?0:max(.52,opt.waterReach);
        let tilt,dir;
        if(reach){
          // Farmers raise the can first, then tip it more steeply over a near plot.
          const up=ease(work,.01,.31)*(1-ease(work,.8,1));
          const tip=ease(work,.19,.36)*(1-ease(work,.75,.96));
          tx=-9.1+1.2*up;ty=9.75+lift+1.8*wind+6.7*up;tz=4.9-2*wind+(6*reach-5)*up;
          tilt=-.02+.28*wind-(1.14-.49*reach)*tip;dir=-.75+1.35*up
        }else{
          tx=-9.1+4.7*strike;ty=9.75+lift+air+1.8*wind+4.6*strike;tz=4.9-step*1.38-2*wind+4.9*strike;
          tilt=-.02+.28*wind-.74*strike;dir=-.75+.97*strike
        }
        pitchHand=tilt*.6;
        // The glove grips the back loop. Rotate the can and nozzle together.
        const offset=3*cos(tilt)+2*sin(tilt),base=ty-2*cos(tilt)+3*sin(tilt);
        joint('water',tx+sin(dir)*offset,base,tz+cos(dir)*offset,angle+dir,tilt);
        const nozzle=offset+9.9*cos(tilt)-1.35*sin(tilt);
        const height=base+9.9*sin(tilt)+1.35*cos(tilt);
        if(reach&&work>.35&&work<.86){
          // A tile spans about 16.9 rig units. The leading drop lands at .52.
          const x=tx+nozzle*sin(dir),z=tz+nozzle*cos(dir);
          for(let j=0;j<17;j++){
            const p=(work-.35)/.17-j/8;
            if(p<0||p>=1)continue;
            joint('drop',x+p*((j%3-1)*2.1-x),height*(1-p*(.3+.7*p)),
              z+p*(16.9*reach-z+sin(j*7)*1.45),angle,0)
          }
        }else if(!reach&&work>.39&&work<.85)for(let j=0;j<6;j++){
          const p=((work-.39)*3.7+j/6)%1;
          if(p>(work-.39)*5||p<(work-.7)*5)continue;
          const out=nozzle+p*2.6;
          joint('drop',tx+out*sin(dir)+(j%3-1)*p*3,height*(1-p*p),tz+out*cos(dir)+sin(j*7)*1.5*p,angle,0)
        }
      }else if(sow&&!left){
        tx=-8.5+1.28*wind;ty+=1.85+wind;tz=5.5-step*1.22;
        joint(tool,tx,ty-.38,tz+2.22,angle+.53,0)
      }else if(sow){
        tx+=-12.46*wind-4.72*strike;ty+=3.3*wind+2.04*strike;tz+=5.53*wind+8.88*strike;
        if(work>.44&&work<.93)for(let j=0;j<5;j++){
          const p=(work-.44-j*.023)*2.55;
          if(p<0||p>1)continue;
          joint('grain',3+p*(j*2.68-8.4),10*(1-p)+sin(p*Math.PI)*4,10+p*(6+j%3*3),angle,p*3)
        }
      }
      joint(side+'Hand',tx,ty,tz,angle+(cut&&striking?cut.yaw*power:0),pitchHand,rollHand);
      if(cut&&striking){
        const rest=meleePitch(weapon);
        joint(weapon,tx,ty,tz,angle+cut.yaw*power-mirror*.51*(1-power),rest+(cut.pitch-rest)*power)
      }else if(striking&&mode==='book')joint(weapon,tx+1,ty+.5,tz,angle,.3-.5*pulse);
      else if(striking&&bow)joint(weapon,tx,ty,tz,angle,shake*.028,bowTilt*(1+pulse*.44));
      else if(striking&&(braced||firearm))joint(weapon,tx,ty,tz,angle,barrelPitch);
      else if(striking&&weapon)joint(weapon,tx-mirror*.25,ty,tz,angle+(melee?mirror*(-.51+1.34*pulse):0),melee?meleePitch(weapon)-.53*pulse:mode==='staff'?-.2-.84*pulse:recoil*.2)
    }
  }
}
// Portraits are derived from the current outfit, never embedded into the save.
// Match the actual eye geometry before changing expressions on imported models.
const avatars=new WeakMap();
function avatar(skin,smile=false){
  let pair=avatars.get(skin);
  if(!pair){
    pair=[];avatars.set(skin,pair);
    const head=skin.parts.head,eyes=builtins[0].parts.head.filter(b=>b[2]>=5.72&&b[1]<5&&['Q','I','J','W'].includes(b[6]));
    const eyeBoxes=eyes.map(b=>head.find(v=>b.every((n,i)=>n===v[i])));
    let top=0,width=1;
    for(const [x,y,z,w,h] of head){top=max(top,y+h);width=max(width,2*abs(x)+w)}
    const scale=min(2.23,40/max(top+2,width)),base=round(6+top*scale*1.425);
    function paintFace(model,tilt){
      const canvas=Iso.canv(64,64);
      drawRig(canvas.getContext('2d'),model,32,base,{scale,pitch:.065},.12,86,.54,joint=>{
        joint('body',0,-7.78,0,.12,0);
        joint('head',0,0,0,.12,0,tilt)
      });
      return canvas
    }
    pair[0]=paintFace(skin,0);
    if(eyes.length===8&&eyeBoxes.every(Boolean)){
      const happy=head.filter(b=>!eyeBoxes.includes(b));
      for(const x of [-3.15,3.15]){
        happy.push([x,3.9,6.06,1.75,.67,.4,'Q']);
        for(const side of [-1,1])happy.push([x+side,3.32,6.06,.58,.8,.4,'Q'])
      }
      pair[1]=paintFace({...skin,parts:{...skin.parts,head:happy}},-.055)
    }
  }
  return smile&&pair[1]||pair[0]
}
window.Skins={...models,avatar,actionList,actionPose,draw,carryPoint,drawRig,facetMesh,burning,weaponRig:()=>equipmentRig};
})();
