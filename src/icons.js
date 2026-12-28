// Icons are drawn on an integer grid. No fonts, smoothing or remote assets.
(() => {
  'use strict';
  const n = 24;
  const ink = 0x20253c, navy = 0x304360, slate = 0x486383, steel = 0x7593ab,
    mist = 0xb3d1d6, ice = 0xe4f6ef, white = 0xfffef1,
    bark = 0x663745, chestnut = 0x964e36, timber = 0xc67741, oak = 0xe9a655,
    sand = 0xffcf81, cream = 0xffecaf, amber = 0xe78b27, honey = 0xffbd30, gold = 0xffe45c,
    rose = 0x992d46, scarlet = 0xe64643, red = 0xff6b4f, blush = 0xffab85,
    pine = 0x1b5052, moss = 0x358258, leaf = 0x76b945, lime = 0xbad94f, mint = 0xe7fa8b,
    deep = 0x15516a, jade = 0x148681, teal = 0x24bca1, aqua = 0x86f1c8,
    sea = 0x2671a9, blue = 0x3ca6da, sky = 0x79e2ff;
  let grid;
  const put = (c,x,y) => { if(x>=0 && x<n && y>=0 && y<n) grid[y*n+x] = c; };
  function dot(c,...xy) {
    for (let i=0; i<xy.length; i+=2) put(c,xy[i],xy[i+1]);
  }
  function rect(c,x,y,w,h) {
    for (let i=0;i<h;i++) for(let j=0;j<w;j++) put(c,x+j,y+i);
  }
  function line(c,x,y,...xy) {
    for(let i=0;i<xy.length;i+=2){
      const dx=xy[i]-x, dy=xy[i+1]-y, count=Math.max(Math.abs(dx),Math.abs(dy),1);
      for(let j=0;j<=count;j++) put(c,Math.round(x+j*dx/count),Math.round(y+j*dy/count));
      x+=dx; y+=dy;
    }
  }
  function poly(c,...xy) {
    for(let y=0; y<n; y++){
      const ends=[];
      for(let i=0,j=xy.length-2;i<xy.length;j=i,i+=2){
        const a=xy[i+1], b=xy[j+1];
        if((a>y)!==(b>y)) ends.push(xy[i]+(y-a)*(xy[j]-xy[i])/(b-a));
      }
      ends.sort((a,b)=>a-b);
      for(let i=0;i<ends.length;i+=2)
        for(let x=Math.ceil(ends[i]);x<=ends[i+1];x++) put(c,x,y);
    }
    line(c,...xy,xy[0],xy[1]);
  }
  function oval(c,x,y,w,h=w) {
    for(let a=-w;a<=w;a++) for(let b=-h;b<=h;b++)
      if(a*a/(w+.25)**2 + b*b/(h+.25)**2 <= 1) put(c,x+a,y+b);
  }
  function spark(c,x,y,r=1) {
    line(c,x-r,y,x+r,y); line(c,x,y-r,x,y+r); put(white,x,y);
  }
  function rivet(x,y) {
    rect(bark,x-1,y-1,3,3); rect(honey,x-1,y-1,2,2); put(cream,x-1,y-1);
  }
  function haft() {
    poly(bark,2,19,15,6,17,8,4,21);
    line(timber,2,19,15,6); line(oak,3,19,14,8);
    line(chestnut,4,19,15,8); line(sand,8,13,12,9);
    for(let i=0;i<3;i++) line(i===2?amber:chestnut,3+i*2,18-i*2,5+i*2,20-i*2);
  }
  function repairBox(body,lid,shine){
    rect(slate,7,2,10,5);rect(steel,8,2,8,2);rect(mist,8,2,6,1);rect(0,9,4,6,3);
    rect(ink,2,7,20,13);rect(ink,3,6,18,15);rect(body,3,11,18,8);
    rect(lid,2,7,20,3);rect(lid,3,6,18,2);rect(shine,4,6,15,1);
    for(const x of [4,18]){
      rect(ink,x,8,2,5);rect(mist,x,9,2,3);rect(white,x,9,2,1);
      rect(lid,x-1,17,4,2);put(shine,x,17)
    }
    rect(slate,7,19,10,1)
  }
  function potion(dark,bright){
    oval(mist,12,14,7);oval(ice,11,13,6);rect(mist,9,4,6,6);rect(ice,9,4,4,6);
    rect(oak,9,2,6,4);rect(chestnut,9,4,6,2);rect(honey,8,6,8,2);
    oval(dark,12,15,5);oval(bright,11,14,4);rect(bright,8,11,8,2);
    spark(white,9,13,2);dot(white,14,17,15,14)
  }
  function packet(herbal) {
    poly(bark,6,2,10,3,15,2,18,3,15,7,20,13,20,19,18,21,5,21,3,19,3,14,8,7);
    poly(herbal?jade:timber,7,3,10,4,16,3,14,6,9,6);
    line(herbal?teal:sand,7,3,9,5,12,5,14,3);
    poly(herbal?jade:timber,5,19,4,16,5,12,9,8,14,8,19,13,19,18,17,20,9,20);
    poly(herbal?teal:oak,5,17,5,13,9,8,13,8,17,12,17,18,15,19,7,19);
    poly(herbal?aqua:cream,5,14,9,9,12,9,15,11,15,17,12,18,6,18);
    rect(bark,7,6,10,2); rect(amber,8,6,8,1); rect(gold,9,6,4,1);
    line(amber,14,7,17,10); dot(white,6,13,7,12,10,4); dot(ink,5,20,18,20);
    if(herbal) {
      line(pine,9,18,13,14); line(moss,10,17,7,15,9,15); line(moss,11,16,15,16);
      oval(chestnut,12,13,3); rect(honey,11,10,3,6); rect(honey,9,12,6,2);
      dot(cream,10,12,11,11,13,14); rect(amber,11,12,2,2); put(rose,12,13);
    } else {
      poly(chestnut,8,13,10,12,14,12,15,15,12,18,10,18,8,16);
      poly(mist,9,14,11,13,14,13,14,15,11,17,9,15);
      rect(white,9,14,4,2); dot(white,10,13,11,13,10,16);
      poly(moss,12,13,8,11,9,10,11,11,12,12,13,10,15,10,14,12);
      dot(lime,9,10,14,10,11,11);
    }
  }
  function longGun(stock,barrel,end){
    poly(bark,1,15,7,12,9,15,3,21);line(stock,2,16,8,13);line(stock,3,18,8,14);
    poly(navy,6,12,14,7,17,10,9,16);line(steel,7,12,15,7);
    line(barrel,13,9,end,23-end);line(navy,14,10,end,24-end);rivet(11,12);
    line(honey,7,15,9,17,11,15)
  }
  // Keep all workshop finishes on the same isometric footprint as the grass block.
  function surface(top,left,right,seam,light){
    poly(right,2,7,11,3,21,7,21,17,12,21,2,17);
    poly(left,2,7,11,11,11,20,2,16);
    line(seam,12,11,12,20);
    poly(top,2,7,11,3,21,7,12,11);
    line(light,2,7,11,3);line(light,4,8,11,10)
  }
  // A shared baseline and contrasting nosings make the three heights readable.
  function blockProfile(shape){
    const y=shape==='full'?7:12;
    poly(navy,2,y,11,y-4,21,y,21,17,12,21,2,17);
    poly(slate,12,y+4,21,y,21,16,12,20);
    poly(steel,2,y,11,y+4,11,20,2,16);
    line(mist,2,y+1,2,16,6,18);
    line(navy,12,y+4,12,20);
    poly(ice,2,y,11,y-4,21,y,12,y+4);
    line(white,2,y,11,y-4);line(mist,12,y+4,21,y);
    line(honey,2,y,12,y+4);line(cream,3,y,10,y+3);
    dot(mist,5,15,8,18);dot(steel,14,18,19,15);
    if(shape!=='stairs')return;
    poly(slate,16,8,21,7,21,13,16,15);
    poly(steel,7,5,16,9,16,14,7,10);
    line(navy,7,10,16,14,16,9);line(mist,7,6,7,9);
    poly(ice,7,5,11,3,21,7,16,9);
    line(white,7,5,11,3);line(mist,16,9,21,7);
    line(honey,7,5,16,9);line(cream,8,5,14,8)
  }
  const art = {
    packedSword() {
      rect(bark,1,10,8,4);rect(jade,2,11,6,2);
      rect(honey,1,10,2,4);rect(cream,1,10,1,2);
      dot(aqua,3,11,5,11);dot(deep,4,12,6,12);
      poly(slate,8,9,19,9,22,11,22,12,19,14,8,14);
      rect(mist,8,10,12,3);rect(ice,8,10,13,2);
      line(white,10,9,19,9,22,11);line(steel,9,13,19,13,21,12);
      line(sky,12,12,16,12);dot(white,14,11,15,10,17,11,18,10);
      poly(chestnut,6,7,8,7,10,10,10,13,8,16,6,16,7,13,7,10);
      line(gold,6,7,7,7,9,10,9,13,7,15,6,15);
      rect(oak,7,10,3,4);rect(aqua,8,11,2,2);put(white,8,11);
    },
    packedWood() {
      for(const [x,y] of [[4,6],[2,10],[5,13]]){
        rect(bark,x,y,16,5);rect(timber,x+2,y,13,4);line(oak,x+3,y,x+14,y);
        line(chestnut,x+6,y+2,x+10,y+2);put(cream,x+5,y);
        oval(bark,x+1,y+2,2);rect(sand,x,y+1,3,3);put(timber,x+1,y+2);
      }
      rect(chestnut,10,6,3,12);rect(oak,10,6,2,11);rect(cream,10,6,2,2);
    },
    packedStone() {
      art.stone();
      poly(ink,2,15,5,11,10,12,13,16,12,19,3,19);
      poly(slate,3,15,6,12,10,13,12,16,11,18,4,18);
      poly(mist,3,15,6,12,10,13,8,15);line(steel,4,16,9,16,11,14);
    },
    unarmed() {
      poly(chestnut,4,8,6,5,18,5,20,8,20,14,17,19,7,19,4,14);
      rect(oak,6,9,13,6);rect(timber,7,15,10,3);
      for(const [x,y] of [[5,5],[9,3],[13,4],[17,6]]){
        rect(chestnut,x,y,4,7);rect(sand,x,y,3,5);rect(cream,x,y,3,1)
      }
      rect(chestnut,3,10,10,5);rect(sand,3,10,9,3);rect(cream,4,10,7,1);
      rect(jade,7,17,10,4);rect(aqua,7,17,10,2);rect(white,8,17,3,1);
    },
    sword() {
      poly(slate,7,13,17,3,21,2,20,6,10,16);
      poly(mist,8,13,17,4,21,2,20,6,11,15);
      poly(ice,8,13,17,3,21,2,10,13);
      line(white,7,13,17,3,20,2,21,2);
      line(steel,11,14,20,5); line(sea,10,14,15,9);
      line(white,13,12,16,9); dot(white,18,7,19,6);
      poly(bark,2,19,7,14,9,16,4,21);
      line(jade,3,19,7,15); dot(aqua,4,18,6,16);
      poly(chestnut,4,11,7,11,8,13,10,15,12,16,12,19,10,19,9,17,4,13);
      poly(honey,4,11,6,11,11,16,12,18,10,18,9,16,4,12);
      line(cream,4,11,6,11,10,15); put(honey,11,16);
      oval(pine,8,15,2); rect(teal,7,14,2,2); put(white,7,14);
      oval(chestnut,3,20,1); rect(honey,2,19,2,2); put(white,2,19);
    },
    pick() {
      haft();
      poly(navy,2,4,7,2,12,2,17,5,20,10,21,16,20,19,18,13,14,9,10,6,6,5);
      poly(steel,2,4,7,2,12,2,16,5,19,9,20,13,20,17,17,10,12,6,8,4);
      line(mist,2,4,7,2,12,2,16,4,19,9,20,14);
      poly(mist,3,4,7,3,10,3,8,4); line(white,6,3,8,2,11,2);
      line(ice,18,10,20,16); dot(white,18,8,19,10);
      poly(ink,10,7,15,2,19,6,14,11);
      poly(timber,12,7,16,3,18,5,14,9);
      line(sand,11,7,15,3); line(oak,13,8,17,4);
      rivet(15,6);
    },
    block() {
      poly(chestnut,2,7,11,3,21,7,21,17,12,21,2,17);
      poly(timber,2,8,11,11,11,20,2,16);
      line(bark,12,11,12,20); line(oak,2,13,2,16,6,18);
      rect(chestnut,4,14,2,2); rect(oak,7,16,2,2); rect(bark,15,16,2,2);
      dot(sand,9,15,4,13,6,16); dot(timber,14,18,19,15,17,14,15,15);
      poly(pine,2,7,21,7,21,12,19,12,18,14,16,13,14,15,12,14,11,15,10,13,7,14,6,12,4,13,2,11);
      poly(leaf,2,7,12,10,11,13,8,12,7,13,6,11,4,12,2,10);
      poly(moss,12,10,21,7,21,10,18,13,17,11,13,14,12,13);
      poly(lime,2,7,11,3,21,7,12,11);
      line(mint,2,7,11,3); line(leaf,17,8,15,9); line(mint,4,8,11,10);
      dot(moss,8,7,10,6,16,7); dot(mint,6,7,11,8,13,7,12,5);
      dot(leaf,14,12,16,10,19,10);
    },
    surfaceGrass(){art.block()},
    surfaceSand(){
      surface(0xffe9a2,0xe9ae5d,0xc68445,0xa35c38,white);
      line(sand,2,9,9,12);line(oak,13,12,21,9);
      line(cream,3,13,6,14,8,14);line(sand,7,15,11,17);
      line(timber,14,17,17,15,19,15,21,13);
      line(oak,7,7,10,6,14,7);line(white,11,8,16,6);
      dot(cream,3,10,9,13,6,16,10,18,14,13,19,12);dot(timber,4,15,8,12,18,17)
    },
    surfaceStone(){
      surface(mist,steel,slate,navy,ice);
      poly(0x8493a9,4,7,10,5,11,7,9,9);
      poly(0x929bad,13,10,15,7,19,7);line(ice,10,4,13,5,14,6);
      line(slate,4,9,6,12,5,15,7,18);line(slate,6,12,10,11);
      line(navy,18,9,16,13,19,16);line(navy,16,13,13,15);
      line(mist,7,13,6,15);line(steel,14,15,16,14,17,16);dot(mist,3,11,9,14,8,17,20,12)
    },
    surfacePath(){
      surface(0xeda864,timber,chestnut,bark,cream);
      line(oak,2,11,9,14,11,14);line(timber,14,14,21,11);
      line(leaf,2,7,8,4,11,4);line(moss,2,8,6,10,6,11);
      line(leaf,13,11,20,7,21,7);line(moss,14,12,20,9,20,11);
      line(cream,5,7,10,9);line(sand,11,5,16,7);
      dot(chestnut,5,13,8,16,4,15,12,8,8,7);dot(bark,15,17,19,13);
      dot(cream,10,6,14,7,11,7);dot(mint,5,6,18,8)
    },
    surfacePaving(){
      surface(0xc4bfbb,0x888596,0x5d6079,navy,white);
      line(navy,2,12,11,16,21,12);line(navy,7,10,7,14,5,13,5,18);
      line(navy,16,10,16,14,18,13,18,18);
      line(mist,3,11,6,12);line(mist,8,14,10,15);
      line(slate,6,5,16,9);line(slate,7,9,16,5);
      line(white,8,9,11,8);line(white,12,4,16,6);
      dot(ice,4,14,8,16,14,16,19,11)
    },
    surfaceWood(){
      surface(0xf6bc70,0xbc7044,0x934537,bark,cream);
      for(let y=9;y<=15;y+=3){
        line(bark,2,y,12,y+4,21,y);line(oak,3,y+2,10,y+5)
      }
      for(let i=0;i<3;i++)line(chestnut,5+2*i,6-i,15+2*i,10-i);
      line(sand,8,6,12,8);dot(cream,9,5,15,6,10,9);dot(bark,4,7,19,7,11,4,12,10)
    },
    shapeFull(){blockProfile('full')},
    shapeSlab(){blockProfile('slab')},
    shapeStairs(){blockProfile('stairs')},
    shaping(){
      // A small mason's hammer striking a freshly cut stone.
      poly(navy,9,15,15,12,21,15,21,19,15,22,9,19);
      poly(steel,9,15,15,18,15,21,9,18);line(slate,16,18,21,16);
      poly(ice,9,15,15,12,21,15,15,18);line(honey,9,15,15,18);
      poly(bark,1,17,12,6,15,8,4,20);
      line(oak,1,17,11,7);line(sand,2,17,10,9);line(timber,3,18,12,9);
      poly(ink,5,5,9,1,12,1,19,8,15,12,8,6);
      poly(steel,5,5,9,1,11,1,17,7,14,10,9,5);
      line(ice,6,4,9,1,11,1,17,7);line(mist,14,10,17,7);
      line(chestnut,9,7,13,3);line(honey,10,8,14,4);line(cream,11,7,13,5);
      spark(gold,14,13,2);dot(sand,9,12,20,11,18,13);dot(white,10,2,12,6,18,15)
    },
    terraform(){
      // Breech, grip, copper nozzle and a sprouting glass culture tank.
      poly(ink,3,12,10,11,13,16,10,19,7,18,6,22,2,21,5,14);
      poly(timber,6,13,9,14,5,21,3,20);line(sand,6,15,4,19);
      line(honey,9,15,8,17,10,18,12,16);
      poly(navy,2,11,14,7,18,12,11,17,3,14);
      poly(teal,3,11,13,7,17,11,11,15,3,13);line(aqua,3,11,12,8);line(jade,5,14,11,15,15,12);
      poly(ink,12,8,18,4,22,9,16,14);
      line(steel,14,8,17,6);line(ice,14,9,18,6);line(teal,16,11,20,8);
      line(amber,13,8,16,12);line(gold,12,8,15,12);line(white,12,8,13,9);
      poly(chestnut,16,5,18,3,22,8,20,10);line(gold,16,5,20,9);
      line(cream,17,4,19,6);line(aqua,19,3,22,6);dot(white,20,4,21,5);
      rect(deep,4,4,8,7);rect(teal,5,4,6,6);rect(aqua,5,4,5,4);line(white,5,5,5,7);
      line(pine,8,8,8,4);poly(moss,8,5,4,4,3,2,6,2);poly(leaf,8,4,9,2,12,1,11,4);
      dot(mint,4,2,5,2,10,2,9,3);line(amber,4,11,12,9);line(gold,4,10,11,9);
      rivet(9,13);dot(white,6,10,13,11)
    },
    hoe() {
      haft();
      poly(navy,9,6,13,2,16,2,21,7,20,12,16,17,10,12);
      poly(steel,11,11,15,5,17,4,21,7,19,11,15,15);
      poly(mist,11,12,17,5,19,6,12,13);
      line(ice,11,12,16,17,19,14); line(white,11,12,14,15);
      line(slate,16,13,19,9); line(ice,15,10,17,8);
      line(ink,10,7,14,11); poly(timber,10,6,13,3,16,6,13,9);
      line(cream,10,6,13,3,15,5); rivet(13,6);
    },
    seed(){ packet(false); },
    pineSeed(){packet(true);rect(bark,10,14,3,4);poly(pine,6,15,11,7,16,15);poly(leaf,8,12,11,7,14,12)},
    appleSeed(){packet(false);oval(rose,11,13,5);oval(red,10,12,4);line(leaf,11,9,13,6,15,7);dot(white,8,11,9,10)},
    bushSeed(){packet(true);oval(moss,11,15,6,3);oval(leaf,10,12,4,3);dot(blush,8,14,13,12,15,15);dot(lime,10,10,7,12)},
    spore(){
      packet(true);poly(rose,7,11,10,9,12,11,14,9,17,11,17,13,12,18,7,13);
      poly(red,8,11,10,10,12,12,14,10,16,11,16,13,12,17,8,13);dot(white,9,11,9,12)
    },
    sulfurSeed(){packet(false);poly(amber,6,16,9,11,11,12,14,9,17,16);poly(gold,7,15,9,12,12,14,14,10,16,15);dot(white,9,12,14,11)},
    powder(){
      poly(navy,3,20,4,13,9,8,7,2,16,2,14,8,20,13,21,20);
      poly(slate,4,18,5,13,10,9,8,3,14,3,13,9,18,13,19,18);
      rect(honey,7,6,10,2);line(cream,9,7,14,7,18,10);
      oval(ink,10,15,5);spark(red,10,15,4);spark(gold,10,15,2);
      dot(steel,5,20,15,20,19,19,17,16,21,18,15,17)
    },
    shell(){
      for(const [x,y] of [[3,5],[13,2]]){
        rect(rose,x,y,8,19-y);rect(scarlet,x+1,y+1,5,18-y);rect(blush,x+2,y+1,1,16-y);
        rect(ink,x+1,y,6,2);rect(amber,x,15,8,6);rect(honey,x+1,15,5,5);
        rect(gold,x-1,19,10,2);line(white,x+2,16,x+2,19)
      }
    },
    shellPlan(){art.planSheet();rect(scarlet,13,10,5,9);rect(gold,13,17,5,2);spark(white,18,11,2)},
    hammer() {
      haft();
      poly(navy,6,6,10,2,14,2,21,9,21,13,17,17,14,15,14,12,10,8,7,8);
      poly(steel,7,5,10,2,13,2,20,9,16,13,9,6);
      poly(mist,8,4,11,2,13,2,20,9,18,10,13,5);
      line(white,10,2,13,2,19,8); line(ink,13,12,18,7);
      poly(slate,14,13,19,8,21,10,16,15);
      line(mist,16,15,21,10); line(ice,14,13,19,8);
      poly(chestnut,9,9,15,3,18,6,12,12);
      line(amber,10,9,15,4); line(gold,11,10,16,5); dot(white,15,5,14,6);
      line(ice,6,6,10,2); dot(slate,13,4,12,4);
    },
    carry() {
      // Braced pine crate over a mint lift arrow.
      poly(bark,3,4,7,1,20,1,20,11,16,14,3,14);
      poly(oak,3,4,7,1,20,1,16,4);
      line(cream,4,4,7,2,17,2); line(timber,11,2,9,4);
      poly(chestnut,17,5,20,2,20,11,17,13);
      line(timber,17,6,20,4); line(oak,17,12,20,10);
      rect(timber,4,5,12,9); rect(chestnut,6,7,8,5);
      rect(bark,6,9,8,1); rect(oak,4,5,12,1);
      line(sand,4,13,4,5,15,5); line(oak,4,13,15,13,15,6);
      line(timber,5,6,14,12); line(oak,5,12,14,6); line(sand,5,11,13,6);
      dot(cream,4,5,15,5,4,13); dot(bark,5,6,14,6,5,12,14,12);
      poly(ink,4,19,11,12,12,12,19,19,15,19,15,22,8,22,8,19);
      poly(teal,6,18,11,13,12,13,17,18,14,18,14,22,9,22,9,18);
      poly(aqua,6,18,11,13,12,13,16,17,12,17,12,21,9,21,9,18);
      line(white,6,18,11,13,12,13); line(ice,9,18,9,21);
    },
    traumaKit(){
      rect(pine,3,6,18,14);rect(moss,4,7,16,11);rect(leaf,5,7,14,4);
      line(steel,8,6,8,3,15,3,15,6);rect(white,10,8,4,9);rect(white,7,11,10,3);
      rect(scarlet,11,9,2,7);rect(scarlet,8,12,8,1);dot(sand,5,9,18,9)
    },
    stimulant(){potion(moss,lime);poly(cream,13,8,8,14,12,14,10,19,16,12,12,12)},
    adrenaline(){
      line(mist,3,21,8,16);poly(ice,5,15,14,6,18,10,9,19);
      poly(scarlet,7,15,12,10,14,12,9,17);line(steel,12,5,19,12);
      line(slate,16,8,20,4);line(red,17,2,22,7);dot(white,10,14,11,13)
    },
    armorRound(){art.ammo();for(const x of [6,12,18]){poly(navy,x-2,9,x,3,x+2,9);line(sky,x,4,x,8);rect(scarlet,x-2,9,5,2)}},
    blastArrow(){art.ironArrow();oval(rose,15,8,4);oval(red,15,7,3);spark(gold,16,6,2);line(amber,10,8,15,13)},
    repairKit(){
      repairBox(navy,amber,cream);
      line(mist,9,15,15,9);line(ice,10,15,16,9);line(white,10,14,15,9);
      line(steel,11,15,16,10);line(amber,7,17,9,15);line(sand,8,13,12,17);
      dot(gold,8,13,12,17,7,17,8,17,7,16)
    },
    helmetRepairKit(){
      repairBox(deep,blue,sky);
      rect(mist,7,11,10,4);rect(ice,8,10,8,3);rect(white,10,9,4,4);
      rect(ink,8,13,8,2);rect(sky,9,13,6,1);
      rect(ice,8,15,8,2);rect(mist,9,17,6,1);
      for(const x of [10,12,14])rect(deep,x,15,1,2)
    },
    armorRepairKit(){
      repairBox(rose,scarlet,blush);
      rect(mist,8,12,8,5);rect(ice,9,17,6,1);
      for(const x of [8,13])rect(white,x,10,3,4);
      for(const x of [6,15]){rect(mist,x,11,3,3);rect(ice,x,11,3,2)}
      rect(cream,10,12,4,1);rect(gold,11,13,2,2);rect(scarlet,9,16,6,1)
    },
    flare(){
      rect(navy,8,10,7,12);rect(scarlet,8,11,7,7);rect(cream,9,12,2,5);
      poly(rose,9,10,5,6,9,7,11,1,14,6,18,3,14,10);oval(amber,11,7,4,3);spark(white,11,7,2);dot(gold,4,3,18,8)
    },
    beacon(){
      rect(slate,5,16,14,5);rect(steel,6,16,12,2);rect(amber,10,10,4,6);
      oval(teal,12,8,3);spark(white,12,8,2);
      for(const d of [-1,1])line(aqua,12+5*d,3,12+8*d,6,12+8*d,10,12+5*d,13)
    },
    balloon(){
      line(cream,6,10,10,18,14,18,18,10);oval(rose,12,8,7,7);oval(scarlet,12,7,6,6);oval(sand,12,7,3,6);
      line(white,6,7,8,4,10,3);rect(chestnut,8,17,9,5);rect(oak,8,17,9,3);rect(cream,11,17,2,5)
    },
    med() {
      poly(deep,4,10,7,7,7,5,16,5,16,7,19,10,19,18,16,21,7,21,4,18);
      poly(jade,5,10,8,7,15,7,18,10,18,17,16,19,7,19,5,18);
      poly(teal,5,10,8,7,13,7,16,10,16,16,14,18,6,18,5,16);
      line(aqua,5,16,5,11,8,8,12,8); dot(white,6,11,7,10,6,12);
      rect(ink,6,3,12,4); rect(timber,7,3,10,3); rect(sand,7,3,7,2); rect(cream,7,3,5,1);
      line(oak,8,5,11,5); dot(bark,12,4,15,5);
      rect(cream,4,11,15,7); rect(oak,17,11,2,7); rect(sand,4,11,2,7);
      rect(white,7,11,8,6); rect(scarlet,10,11,3,7); rect(scarlet,8,13,7,3);
      line(rose,10,17,12,17); dot(red,10,11,8,13,9,13);
      line(white,7,19,11,19);
    },
    helmet() {
      poly(navy,3,14,4,8,8,4,15,4,19,8,20,15,16,20,12,19,11,15,5,16);
      poly(steel,4,11,5,8,9,4,15,4,19,8,20,13,17,18,14,17,13,11);
      poly(mist,5,10,7,6,11,4,15,5,17,10);line(ice,6,8,9,5,12,5);
      rect(pine,3,10,17,3);rect(teal,3,10,13,1);rect(navy,2,12,13,2);
      rect(ink,7,8,6,6);rect(amber,8,8,4,5);rect(gold,8,9,4,3);rect(white,8,9,3,2);
      rect(slate,15,12,4,5);rect(mist,16,13,2,3);
    },
    armor() {
      poly(navy,2,10,4,5,8,3,12,6,16,3,20,5,22,10,18,12,18,20,12,22,6,20,6,12);
      poly(steel,5,6,8,4,12,8,16,4,19,6,17,12,12,15,7,12);
      poly(mist,7,6,11,9,16,7,15,11,12,13,8,11);
      poly(jade,2,10,4,5,8,4,6,10);poly(teal,16,4,20,5,22,10,18,10);
      line(aqua,2,9,4,5,7,4);line(aqua,17,4,20,5,21,8);
      line(honey,7,4,12,8,17,4);rect(cream,11,8,2,2);
      for(let y=13;y<=17;y+=4){line(steel,7,y,12,y+2,17,y);line(mist,7,y,11,y+2)}
      rect(bark,6,16,12,2);rect(honey,10,15,4,4);rect(chestnut,11,16,2,2);
    },
    ironHelmet(){
      poly(navy,3,13,4,7,9,3,15,3,20,7,21,16,18,20,14,20,13,14);
      poly(0x737584,4,10,5,7,9,3,15,3,19,7,19,10);
      poly(0xaba9a7,5,9,6,6,10,3,15,4,12,5,10,9);
      line(ice,7,6,10,4,13,4);rect(chestnut,3,10,18,3);rect(oak,3,10,18,1);
      rect(mist,2,13,19,1);rect(navy,2,14,12,1);rect(slate,8,11,3,7);
      rect(mist,8,11,1,6);dot(gold,5,11,9,12,13,11,17,11);
      rect(0x737584,15,14,5,5);rivet(17,16)
    },
    ironArmor(){
      poly(navy,2,11,3,5,8,3,12,6,16,3,20,5,22,11,18,12,18,20,12,22,5,20,5,12);
      poly(cream,7,4,12,6,17,4,15,9,8,9);
      for(const x of [2,16]){
        rect(0x737584,x,5,6,6);rect(0xaba9a7,x+1,4,5,3);rect(ice,x+1,4,4,1);
        rect(chestnut,x,9,6,2);rect(oak,x,9,6,1)
      }
      for(let y=8;y<=14;y+=3){
        rect(0x737584,6,y,12,2);rect(0xaba9a7,6,y,8,1);dot(gold,7,y+1,16,y+1)
      }
      rect(bark,5,17,14,3);rect(timber,5,17,13,1);rect(honey,10,16,4,4);rect(bark,11,17,2,2)
    },
    steelHelmet(){
      poly(navy,4,8,9,3,16,3,20,7,21,17,17,21,13,20,12,13,4,14);
      poly(steel,4,10,5,7,10,3,15,3,20,7,19,10);
      poly(ice,5,9,6,6,10,3,15,3,12,5,11,8);
      poly(sea,7,10,8,4,12,1,16,1,12,4,10,10);line(sky,8,6,10,3,13,2,16,2);
      poly(navy,3,9,9,10,20,8,18,12,9,13,3,12);
      line(ice,3,9,9,11,19,8);rect(mist,8,10,3,6);rect(sky,8,10,3,3);dot(white,9,10,9,11);
      poly(sea,14,12,19,10,20,17,16,20,13,19);
      line(ice,13,14,13,19,16,20);line(mist,15,14,15,17);line(mist,17,13,17,16);
      poly(mist,16,10,18,6,22,3,21,9,16,13);line(white,16,10,18,7,22,3)
    },
    steelArmor(){
      poly(navy,1,10,4,4,8,3,12,6,16,3,20,4,22,10,18,12,18,20,12,22,5,20,5,12);
      for(const x of [1,15]){
        poly(sea,x,9,x+2,5,x+6,3,x+7,9,x+5,12,x,11);
        line(ice,x,8,x+2,4,x+6,3);line(sky,x,10,x+6,8)
      }
      poly(steel,6,7,12,11,17,7,17,15,12,20,6,15);
      poly(mist,6,7,12,11,12,19,6,14);line(white,6,7,12,11,17,7);line(ice,12,13,12,19);
      line(ice,5,17,12,21,18,17);line(sea,6,15,12,19,17,15);
      poly(navy,8,11,12,8,16,11,12,16);poly(blue,10,11,12,9,14,11,12,14);
      line(sky,10,11,12,9,12,13);spark(white,12,11)
    },
    trailPack() {
      rect(ink,8,2,8,5);rect(aqua,10,3,4,2);
      rect(pine,5,6,14,15);rect(jade,6,6,12,13);
      rect(deep,3,11,3,8);rect(jade,18,11,3,8);
      rect(teal,4,5,16,6);rect(aqua,6,5,11,1);
      rect(pine,7,12,10,6);rect(teal,7,12,9,5);
      rect(ink,10,9,4,5);rect(honey,11,10,2,3);
      line(aqua,8,13,9,13);rect(oak,6,18,12,2);
    },
    surveyPack() {
      rect(ink,5,3,14,18);rect(navy,6,4,12,16);
      rect(steel,3,10,3,10);rect(steel,18,10,3,10);
      rect(sea,6,6,12,8);rect(blue,7,7,8,6);
      rect(oak,3,3,18,5);rect(sand,4,3,15,2);
      rect(bark,6,3,2,6);rect(bark,15,3,2,6);
      rect(mist,7,14,10,5);rect(steel,8,16,8,3);
      rect(ink,10,11,4,5);rect(gold,11,12,2,3);
      rect(cream,3,11,3,2);rect(cream,18,11,3,2);
    },
    canvasPack() { art.bag() },
    bag() {
      poly(ink,8,6,8,3,10,2,14,2,16,4,16,6,14,6,13,4,10,4,10,6);
      line(oak,9,3,14,3);
      poly(bark,4,9,6,6,9,5,15,5,18,7,19,10,21,12,21,19,17,21,6,21,2,19,2,12);
      rect(timber,2,13,3,6); rect(chestnut,19,13,3,6);
      rect(oak,2,12,3,2); rect(timber,19,12,3,2); dot(cream,3,13,20,13);
      rect(chestnut,6,7,12,13); rect(timber,6,10,10,9);
      poly(bark,5,7,18,7,18,12,16,14,7,14,5,12);
      poly(timber,5,7,7,5,15,5,18,7,17,11,15,12,7,12,5,10);
      poly(oak,5,7,7,5,14,5,16,7,15,10,7,11,5,9);
      line(sand,5,9,5,7,7,5,14,5); dot(cream,6,7,8,6);
      rect(chestnut,8,5,2,9); rect(chestnut,14,5,2,9);
      rivet(9,12); rivet(15,12); rect(bark,7,15,10,5);
      rect(timber,8,15,8,4); rect(oak,8,15,6,3); rect(sand,8,15,7,1);
      rect(bark,11,16,2,2); rect(gold,11,16,2,1);
    },
    phone() {
      rect(ink,6,3,12,19);rect(ink,5,5,14,15);rect(ink,14,0,3,5);
      rect(steel,15,1,1,3);rect(deep,6,5,12,15);rect(jade,7,4,10,15);
      line(aqua,6,13,6,5,7,4,15,4);rect(ink,8,6,8,7);rect(aqua,9,7,6,5);
      line(white,9,9,11,7);dot(white,10,10,11,9);rect(lime,8,14,3,1);rect(red,13,14,3,1);
      for(let i=8;i<=14;i+=3){rect(cream,i,16,2,1);rect(cream,i,18,2,1)}
      line(gold,20,5,21,6,21,9,20,10);line(honey,2,6,1,7,1,10,2,11);
    },
    book() {
      poly(ink,4,5,6,4,18,2,20,3,20,19,7,21,4,19);
      poly(chestnut,4,6,7,5,7,20,4,18); line(oak,5,5,5,18);
      poly(oak,6,16,19,14,19,18,7,20,6,19);
      poly(cream,6,17,18,15,18,17,7,19); line(white,7,17,18,15);
      poly(deep,5,5,18,2,20,4,20,15,7,17,5,15);
      poly(jade,6,5,18,3,18,14,7,16);
      poly(teal,7,6,16,4,17,6,8,15);
      line(aqua,6,5,17,3); line(deep,8,6,8,15); line(ink,7,6,7,16);
      line(gold,17,3,19,3,19,5); line(amber,17,14,19,14,19,12);
      rect(oak,4,7,3,2); rect(oak,4,13,3,2); dot(cream,5,7,5,13);
      poly(pine,13,6,14,9,17,10,14,11,13,14,12,11,10,10,12,9);
      poly(gold,13,5,14,8,17,9,14,10,13,13,12,10,10,9,12,8); dot(white,12,9,13,8,13,9);
      poly(rose,13,17,15,17,15,21,14,20,13,21); line(red,13,17,13,20);
    },
    memoir(){
      art.book();
      poly(bark,6,5,18,3,18,14,7,16);
      poly(chestnut,8,6,17,4,17,13,8,15);
      line(sand,6,5,17,3);line(ink,7,6,7,15);
      poly(oak,9,8,18,6,18,12,9,14);
      poly(cream,9,7,18,6,18,11,9,13);
      line(timber,9,7,13,10,17,6);line(white,10,7,16,6);
      rect(rose,12,9,3,3);rect(scarlet,12,9,3,2);dot(blush,13,9)
    },
    // Sprigs and rope-wrapped pilings for the island HUD.
    hibiscus() {
      poly(pine,12,16,5,14,2,10,1,4,7,6,11,11,14,17);
      poly(leaf,3,6,8,8,11,14,6,12);
      line(lime,2,5,7,9,8,11);
      poly(pine,12,15,14,8,19,4,22,4,21,10,18,14);
      poly(moss,13,14,16,8,21,5,19,11);
      line(lime,15,11,17,8,21,5);
      poly(pine,8,16,15,14,20,15,22,18,17,20,11,19);
      poly(leaf,10,16,17,15,21,17,16,18);
      line(lime,14,16,18,16,20,17);
      for(const [x,y] of [[9,10],[13,13],[12,17],[7,18],[5,14]]){
        oval(rose,x,y,3);oval(scarlet,x,y-1,2);rect(red,x-1,y-2,3,2);put(blush,x-1,y-2);
      }
      oval(amber,9,14,2);rect(gold,8,13,3,2);dot(cream,8,13,9,13);
      line(oak,10,13,13,10);rect(gold,13,9,2,2);put(white,13,9);
    },
    piling() {
      rect(bark,7,4,10,18);rect(chestnut,8,5,8,16);rect(timber,9,5,4,15);
      line(oak,10,6,10,18);line(bark,14,6,14,19);
      oval(bark,12,4,5,2);oval(oak,12,3,5,2);oval(sand,12,3,4,1);
      line(chestnut,11,3,13,3);line(cream,10,2,13,2);
      for(const y of [9,12,15]){
        line(bark,6,y+1,17,y-1);line(oak,6,y,17,y-2);line(cream,7,y-1,16,y-3);
        dot(timber,8,y,12,y-1,16,y-2);
      }
      line(deep,2,21,7,20,11,21,17,19,21,20);
      line(aqua,2,20,7,19,11,20,17,18,21,19);dot(white,6,19,7,19,16,18,17,18,4,16);
    },
    ship() {
      // The hood, cat carving and teal hull match the ferry at the pier.
      const cloak=0x2d3160;
      oval(cloak,7,7,4,5);
      line(0x626aab,3,7,4,4,7,2,9,3);
      oval(0x010101,8,8,3,3);
      poly(cloak,5,11,10,11,12,16,3,16);
      line(0x525991,4,11,7,13,10,11);dot(honey,7,13);
      poly(chestnut,13,7,16,10,19,10,22,7,22,14,19,16,15,16,13,14);
      poly(oak,14,8,16,11,19,11,21,8,21,14,19,15,16,15,14,14);
      dot(bark,16,12,19,12,17,13,18,13);dot(cream,15,13,20,13);
      poly(deep,2,15,9,16,21,15,18,20,6,20);
      line(teal,4,17,10,18,19,17);
      line(sand,2,15,9,16,21,15);
      rect(white,6,16,3,3);dot(scarlet,7,16,7,18);dot(navy,7,17);
      line(sea,3,21,6,20,10,21,14,20,18,21,21,20);
      line(sky,3,20,6,19,10,20,14,19,18,20,21,19); dot(white,6,19,14,19,20,19);
    },
    map() {
      poly(timber,2,5,8,3,14,5,21,3,21,18,15,21,8,19,2,21);
      poly(cream,2,5,8,3,8,17,2,20);
      poly(sand,9,3,14,5,14,19,9,17);
      poly(cream,15,5,21,3,21,17,15,19);
      line(white,2,5,8,3,14,5,21,3); line(oak,8,5,8,18); line(white,15,6,15,18);
      poly(teal,2,7,5,6,6,8,4,11,5,14,2,15); line(sky,2,9,4,8,3,11,3,13);
      poly(teal,21,12,19,12,18,15,15,16,14,19,21,17); line(aqua,15,18,19,16,20,14);
      dot(moss,8,7,9,7,10,7,9,6,11,8,5,17); dot(leaf,7,7,9,5,10,6,6,16,5,16);
      rect(chestnut,5,13,2,2); dot(bark,7,12,9,11,10,11,11,13,12,14,13,14,15,12);
      line(rose,15,8,19,11); line(rose,15,11,19,8); line(scarlet,15,7,19,10); line(scarlet,15,10,19,7);
    },
    shirt() {
      poly(steel,2,12,4,6,9,4,14,4,19,6,21,12,17,14,17,20,6,20,6,14);
      poly(ice,2,11,4,6,9,4,14,4,18,6,20,11,17,12,16,9,16,18,7,18,7,10,6,12);
      poly(white,4,10,5,6,9,5,14,6,11,17,8,17,8,9,6,10);
      poly(mist,12,16,16,12,16,18,9,18);
      line(ink,6,14,7,10); line(slate,16,9,17,14);
      line(jade,2,11,6,13); line(jade,17,13,21,11);
      rect(pine,6,17,12,3); rect(jade,6,17,10,2); rect(teal,7,17,6,1);
      rect(chestnut,10,17,4,3); rect(honey,10,17,3,2); rect(cream,10,17,2,1);
      poly(pine,7,4,9,3,14,3,16,4,15,8,12,10,8,8);
      poly(teal,7,4,9,3,12,6,14,3,16,4,13,8,10,8);
      poly(jade,13,7,15,7,16,14,13,13);
      line(aqua,7,4,10,7,13,7,15,5); line(teal,13,9,14,12); rivet(12,8);
    },
    people() {
      poly(pine,10,19,11,14,14,12,19,12,21,15,21,19);
      poly(teal,12,16,13,13,18,13,20,15,20,18,13,18);
      line(aqua,16,14,18,13,20,15); rect(cream,15,13,2,2);
      oval(ink,16,8,5); oval(oak,16,8,4); rect(cream,13,7,7,4); rect(sand,14,11,5,1);
      poly(chestnut,12,8,12,5,14,3,18,3,20,5,20,9,18,6,15,7,16,5);
      line(timber,13,5,15,3,18,3,19,4); rect(ink,15,8,1,2); rect(ink,18,8,1,2);
      poly(ink,2,20,2,17,5,14,12,14,15,17,15,20);
      poly(rose,3,20,3,17,6,15,11,15,14,17,14,20);
      poly(scarlet,3,19,3,17,6,15,11,15,13,17,13,19);
      line(blush,3,17,6,15,10,15); poly(cream,7,16,10,16,8,18);
      oval(ink,8,10,6); oval(oak,8,10,5); rect(sand,4,9,9,5); rect(cream,5,9,7,5);
      line(blush,6,14,10,14); rect(ink,6,10,1,2); rect(ink,10,10,1,2); dot(red,5,12,11,12);
      poly(amber,3,11,3,7,6,5,11,5,13,8,13,10,10,8,8,9,9,7,5,10,5,8);
      poly(honey,3,9,4,7,7,5,10,5,12,7,8,6,6,8,6,7); dot(cream,5,6,6,6,9,5);
    },
    gear() {
      const at=(c,x,y,w,h)=>{rect(c,x,y,w,h);rect(c,24-x-w,24-y-h,w,h);};
      at(slate,10,2,4,3); at(steel,2,10,3,4); at(slate,4,5,4,3); at(slate,16,5,4,3);
      at(mist,5,4,3,3); at(steel,16,4,3,3);
      oval(slate,12,12,8); oval(steel,11,11,8); oval(mist,11,10,7);
      rect(mist,10,2,4,4); rect(ice,10,2,3,1); rect(mist,2,10,4,3);
      line(ice,3,10,5,10); line(ice,5,5,7,5); line(ice,8,6,10,5,14,5,16,6);
      oval(ink,12,12,5); oval(deep,12,12,4); oval(steel,12,13,3); oval(0,12,12,3);
      line(ice,8,16,11,18,14,18,17,15);
    },
    sun() {
      for(let a=0;a<8;a++) {
        const x=Math.round(11.5+Math.cos(a*Math.PI/4)*9), y=Math.round(11.5+Math.sin(a*Math.PI/4)*9);
        rect(amber,x-1,y-1,3,3); rect(gold,x-1,y-1,2,2); put(cream,x-1,y-1);
      }
      oval(amber,12,12,7); oval(honey,11,11,6); oval(gold,10,10,5);
      line(cream,7,11,8,8,10,7,12,7); dot(white,8,8,9,8,7,10);
      line(sand,11,16,14,15,16,13);
    },
    moon() {
      oval(amber,11,12,9); oval(honey,11,11,9); oval(gold,10,10,8); oval(0,16,7,8);
      line(cream,3,12,3,8,6,4,9,3); line(cream,12,14,15,15,19,15);
      dot(honey,5,13,6,14,6,13,8,17,9,17,5,9);
      spark(cream,16,7,2); spark(white,21,3); spark(sky,20,11);
    },
    heart() {
      poly(rose,2,7,5,4,9,4,12,7,15,4,19,4,21,7,21,12,12,21,2,12);
      poly(scarlet,2,7,5,4,9,4,12,7,15,4,18,4,20,7,20,11,12,19,2,11);
      poly(red,3,7,5,5,8,5,11,8,12,9,15,5,18,5,19,8,17,11,13,12,9,11,5,12,3,10);
      line(blush,3,8,5,5,8,5); line(blush,14,7,16,5,18,5);
      rect(white,5,6,3,2); rect(white,4,8,2,2); dot(white,16,6,17,6);
      line(red,5,13,11,18); dot(blush,7,14,8,15);
    },
    bolt() {
      poly(amber,12,2,18,2,14,9,20,9,8,21,10,14,4,14);
      poly(honey,12,2,17,2,13,9,18,9,9,19,11,13,4,13);
      poly(gold,12,2,16,2,12,10,17,10,10,17,12,12,6,12);
      line(cream,5,13,12,2,15,2); line(white,9,9,12,4); line(cream,13,10,17,10);
    },
    pin() {
      poly(slate,2,20,7,17,12,17,16,20,14,21,4,21);
      line(mist,2,20,7,18,12,18,15,20); line(ice,5,19,8,18,11,18);
      rect(bark,7,3,3,17); rect(oak,7,4,2,15); line(sand,7,5,7,17); rivet(8,3);
      poly(rose,10,4,14,3,18,5,21,4,19,8,21,11,17,12,14,10,10,11);
      poly(scarlet,10,4,14,3,18,5,20,5,18,8,20,10,17,11,14,9,10,10);
      line(red,10,4,14,3,18,5,20,5); rect(red,11,5,3,4); spark(cream,13,7);
    },
    wood() {
      poly(bark,3,12,12,4,17,4,21,8,21,13,12,20,6,20,3,17);
      poly(timber,4,11,13,4,17,4,20,7,12,16,7,14);
      line(chestnut,12,17,20,11); line(timber,14,17,20,12);
      line(oak,5,11,13,5,17,4); line(sand,7,11,13,6);
      line(chestnut,11,13,16,9); line(bark,16,11,19,9);
      line(amber,10,9,15,6); dot(cream,11,7,12,7,14,5);
      oval(bark,7,15,5); oval(oak,7,15,4); oval(cream,6,14,3);
      line(timber,5,17,4,14,6,12,8,12,10,14,9,17,7,18);
      line(chestnut,6,15,7,14,8,15,7,16); line(sand,3,14,5,12);
    },
    stone() {
      poly(navy,2,13,6,7,13,4,18,6,21,12,20,17,15,20,7,20,2,17);
      poly(slate,3,13,7,7,15,6,20,12,19,16,13,18,6,18,3,16);
      poly(steel,3,12,6,7,12,6,15,10,11,16,7,17,3,15);
      poly(mist,4,11,7,7,13,4,17,6,14,9,9,10);
      line(ice,6,8,12,5,15,5); line(mist,3,13,6,12,8,12);
      line(slate,7,15,11,12,13,12); line(steel,16,10,18,8,19,11);
      line(navy,12,18,16,14,19,14); dot(ice,6,10,5,11); dot(mist,6,14,10,11);
    },
    ironOre() {
      art.stone();
      for(const [x,y] of [[6,10],[12,7],[15,13],[9,15]]){
        poly(bark,x-2,y+1,x,y-2,x+3,y-1,x+2,y+3,x-2,y+3);
        poly(timber,x-2,y+1,x,y-2,x+2,y-1,x+1,y+2,x-2,y+2);
        line(sand,x-1,y,x,y-1,x+1,y-1);put(cream,x,y-1)
      }
    },
    iron() {
      poly(navy,2,13,13,5,19,5,21,12,11,19,2,19);
      poly(steel,3,13,11,13,20,6,21,11,10,18,3,18);
      poly(mist,2,18,4,12,10,12,11,18);
      poly(ice,4,12,13,5,19,5,10,12);
      line(white,4,12,13,5,18,5); line(steel,4,12,10,12,11,17);
      line(white,3,16,4,13,9,13); line(slate,12,17,21,11);
      line(mist,12,13,19,8); line(steel,6,16,8,16); dot(white,6,14,10,9);
      spark(white,17,6,2);
    },
    core() {
      poly(navy,2,7,7,2,16,2,21,7,21,16,16,21,7,21,2,16);
      poly(slate,3,7,7,3,16,3,20,7,20,15,16,19,7,19,3,15);
      line(steel,2,8,8,2,15,2,21,8);
      oval(ink,12,12,8); oval(jade,12,12,7); oval(deep,12,12,6);
      for(const [x,y] of [[3,5],[16,5],[3,15],[16,15]]){
        rect(ink,x,y,5,4); rect(amber,x,y,4,3); rect(sand,x,y,3,2); put(white,x,y);
      }
      poly(sky,7,12,12,6,17,12,12,18); poly(blue,7,12,12,14,17,12,12,18);
      poly(ice,7,12,12,6,12,12); poly(white,10,12,12,9,14,12,12,14);
      dot(aqua,3,10,3,12,20,11,20,13,10,3,12,3,11,20,13,20);
    },
    brassKey() {
      poly(chestnut,2,17,12,7,14,10,4,20);
      line(honey,2,18,12,8); line(cream,2,17,12,7); line(amber,3,18,13,8);
      poly(chestnut,3,18,5,17,8,20,6,22); line(honey,3,18,6,21); line(gold,4,17,7,20);
      poly(chestnut,8,14,10,13,13,16,11,18); line(honey,8,14,11,17); line(gold,9,13,12,16);
      dot(white,4,17,9,13);
      oval(chestnut,16,8,6); oval(honey,16,7,5); oval(amber,16,7,3); oval(0,16,7,2);
      line(gold,11,8,12,5,15,2,18,2,20,4); line(cream,11,7,13,4,16,2);
      line(gold,15,11,18,11,20,9); dot(white,12,5,13,4,14,3);
    },
    pass() {
      poly(slate,2,7,4,5,19,5,21,7,21,18,19,20,4,20,2,18);
      rect(mist,2,7,20,11); rect(ice,3,6,17,12); rect(white,3,7,13,10);
      rect(deep,2,7,20,3); rect(jade,2,6,19,3); rect(teal,3,6,15,2);
      rect(ink,9,3,6,5); rect(steel,10,3,4,4); rect(ice,10,3,3,2);
      rect(blue,4,11,7,6); oval(cream,7,13,1); rect(sand,6,12,3,2); rect(cream,5,15,5,2);
      line(slate,13,11,18,11); line(steel,13,13,17,13); rect(amber,15,15,4,2); rect(gold,15,15,3,1);
    },
    planSheet() {
      poly(deep,3,4,17,4,19,6,19,16,21,18,19,21,5,21,3,19);
      rect(sea,4,5,15,15); rect(blue,5,6,12,11);
      rect(navy,2,3,16,4); rect(ice,2,3,15,3); rect(mist,3,5,14,1);
      rect(cream,2,3,3,4); rect(timber,3,4,2,2);
      line(sky,6,8,16,8,16,16,6,16,6,8); line(sky,8,8,8,16);
      line(white,7,12,11,9,15,12); line(ice,8,12,8,15,14,15,14,12);
      rect(ice,10,13,2,3);
      rect(navy,5,17,16,4); rect(mist,6,18,15,3); rect(ice,7,18,13,2);
      rect(cream,5,18,3,3); rect(timber,6,19,2,2);
    },
    lens() {
      poly(bark,13,15,16,12,21,18,21,20,19,21);
      line(timber,16,13,21,18); line(oak,15,14,20,19); line(chestnut,14,15,19,20);
      oval(chestnut,10,10,8); oval(honey,10,9,7); oval(navy,10,10,6);
      oval(sea,10,10,5); oval(blue,10,9,4); oval(sky,9,8,3);
      line(gold,3,9,5,5,9,3,13,3); line(cream,4,7,7,4,10,3);
      line(white,6,10,7,8,9,6,11,6); line(aqua,9,14,12,13,14,10); dot(white,9,9,7,11);
      line(amber,15,17,18,14); line(gold,16,18,19,15); dot(white,17,16,18,16);
    },
    ammo() {
      for(const [x,y] of [[3,6],[10,2],[17,5]]) {
        poly(bark,x,y+5,x+1,y+1,x+2,y,x+4,y+3,x+4,20,x,20);
        poly(timber,x,y+5,x+1,y+1,x+2,y,x+3,y+3,x+3,y+6);
        line(sand,x+1,y+4,x+2,y+1);
        rect(amber,x,y+7,5,11-y); rect(honey,x,y+7,3,10-y);
        line(cream,x+1,y+7,x+1,16); rect(gold,x,y+7,4,1);
        rect(honey,x,19,5,2); rect(amber,x+3,19,2,2); rect(cream,x,19,3,1);
      }
    },
    herb() {
      line(pine,12,21,12,8);line(leaf,11,20,11,10);
      poly(moss,11,19,4,18,2,12,7,13);line(lime,3,13,8,16);
      poly(moss,12,20,16,15,21,14,18,19);line(lime,19,15,14,18);
      poly(rose,4,5,7,2,10,2,12,5,15,2,18,2,21,5,21,9,12,16,4,9);
      poly(0xdf5185,5,5,8,3,11,5,12,7,16,3,19,5,20,8,12,15,5,8);
      line(0xff9fc4,6,8,6,6,8,4,10,5);dot(white,7,6,8,5,17,5)
    },
    sulfur() {
      line(pine,8,21,12,13,13,6); line(leaf,7,21,11,13,12,6);
      poly(moss,9,18,5,16,2,9,7,11); line(lime,2,9,7,13,8,16);
      poly(moss,10,19,14,15,21,13,17,18); line(leaf,11,19,16,16,20,14);
      line(lime,12,17,16,15,19,14); line(moss,11,15,18,10);
      for(const [x,y,r] of [[7,6,3],[17,7,4],[11,11,4]]) {
        oval(chestnut,x,y,r); oval(amber,x,y,r-1);
        rect(honey,x-1,y-r,3,r*2); rect(gold,x-r,y-1,r*2,3);
        rect(amber,x-1,y-1,3,3); put(scarlet,x,y); dot(cream,x-1,y-r,x-r,y-1,x-1,y-1);
      }
    },
    turnip() {
      poly(moss,11,10,4,7,3,3,9,4,11,7,12,3,15,2,14,7,18,4,21,4,19,8,14,10);
      line(lime,4,4,8,5,10,8); line(mint,12,6,14,3); line(leaf,14,9,17,6,20,5);
      line(pine,7,6,10,9,13,9,17,7);
      poly(steel,4,12,8,9,15,9,18,12,17,16,13,19,12,21,9,18,5,17);
      poly(mist,4,12,8,9,14,9,17,12,16,16,12,19,9,17,6,16);
      oval(ice,10,13,5,4); oval(white,9,13,4,3);
      line(mist,6,14,8,14); line(steel,13,16,15,16); dot(mist,12,12,13,12,9,16);
      line(cream,5,12,8,10,14,10); line(leaf,9,9,14,9);
    },
    gun() {
      poly(ink,2,8,4,6,20,3,21,8,18,9,15,10,9,11,8,20,2,20,4,12);
      poly(bark,4,11,9,11,7,19,2,19);
      poly(timber,5,12,8,12,6,18,3,18);
      line(oak,5,12,3,18); line(chestnut,6,13,5,17); dot(cream,6,13,5,17);
      poly(slate,3,7,20,4,21,7,16,8,14,10,4,11);
      poly(steel,3,7,20,4,20,5,4,9);
      line(mist,3,7,19,4); line(ice,7,6,12,5); line(navy,4,10,20,7);
      rect(navy,18,3,3,2); rect(steel,18,3,2,1);
      line(amber,15,5,16,9); line(honey,14,5,15,9);
      rect(navy,5,5,2,4); put(mist,5,5); rivet(10,8);
      line(ink,9,15,13,15,15,13,15,10); line(amber,11,11,12,12);
    },
    water() {
      oval(deep,16,11,5,6); oval(teal,16,11,5,5); oval(0,16,11,3,4);
      poly(deep,2,10,5,9,11,14,10,19); poly(teal,3,10,5,9,10,14,9,16);
      line(aqua,3,10,5,10,9,13);
      line(slate,2,12,6,8); line(mist,2,11,5,8);
      rect(pine,8,9,11,11); rect(jade,8,10,10,9); rect(teal,9,10,6,9);
      rect(aqua,10,11,2,7); rect(ice,10,11,1,3);
      oval(deep,13,9,5,2); line(aqua,8,9,10,8,16,8,18,9);
      line(teal,8,19,10,20,16,20,18,19); rect(amber,8,15,11,2); rect(gold,8,15,7,1);
      line(pine,9,8,9,5,11,3,15,3,17,5,17,8); line(teal,8,8,8,5,11,2,15,2,18,5,18,8);
      line(aqua,9,4,11,2,14,2); dot(sky,2,14,3,17);
    },
    axe() {
      haft();
      poly(navy,8,5,11,2,15,5,18,6,21,5,21,11,18,15,13,17,11,15,13,11,10,8);
      poly(slate,11,4,15,6,20,7,18,11,13,15,14,9);
      poly(steel,9,5,11,2,16,6,20,6,16,9,13,8);
      poly(mist,12,15,16,12,19,9,21,5,21,10,17,15,13,16);
      line(ice,12,15,17,13,20,9,21,6); line(white,13,16,17,14,19,12);
      line(ice,9,5,11,3,15,6,18,7);
      poly(bark,9,8,14,3,17,6,12,11); line(amber,10,8,14,4); line(honey,11,9,15,5); rivet(13,7);
    },
    woodDoor() {
      rect(bark,4,4,16,17);rect(chestnut,5,5,14,16);
      for(const x of [7,10,13,16])rect(oak,x,6,2,14);
      for(const y of [7,17]){rect(slate,6,y,12,2);dot(ice,7,y,16,y)}
      rect(pine,3,2,18,3);rect(teal,3,2,18,1);
      rect(ink,14,11,3,4);rect(gold,14,11,2,2);
    },
    fenceGate() {
      for(const x of [6,11,16])rect(chestnut,x,7,2,11);
      for(const y of [8,15]){rect(timber,4,y,16,3);rect(sand,5,y,14,1)}
      line(oak,6,15,16,9);line(cream,6,16,16,10);
      for(const x of [2,18]){
        rect(chestnut,x,5,4,15);rect(oak,x,6,2,13);
        rect(teal,x,5,4,2);rect(cream,x,4,4,1);
      }
      rect(slate,15,8,5,3);dot(gold,16,9,18,9);
    },
    house() {
      rect(chestnut,4,11,16,10); rect(oak,5,11,14,9);
      poly(cream,6,10,12,5,18,11,18,18,6,18);
      rect(chestnut,15,4,4,5); rect(oak,15,5,2,2); rect(slate,15,3,5,2); rect(mist,15,3,4,1);
      poly(bark,2,11,11,3,13,3,21,11,21,13,18,13,12,7,5,13,2,13);
      poly(rose,2,11,11,3,13,3,21,11,20,12,12,6,4,12);
      line(scarlet,2,11,11,3,13,3,21,11); line(red,3,11,11,4,13,4,19,10);
      line(blush,4,9,11,3,13,3); dot(cream,6,8,7,7,11,3);
      rect(bark,7,13,5,8); rect(jade,8,14,3,6); line(teal,8,14,8,19); put(gold,10,17);
      rect(chestnut,13,13,5,5); rect(blue,14,14,3,3); line(sky,14,15,15,14); put(white,14,14);
      rect(oak,11,9,3,2); put(white,12,9);
    },
    elixir(){potion(rose,red)},
    manaPotion(){potion(0x5939af,0x8d74ff);spark(sky,14,16)},
    mana(){
      poly(0x584bbe,3,12,12,1,21,12,12,22);
      poly(0x9982ff,4,12,12,2,17,12,12,20);poly(sky,5,12,12,3,10,12,12,18);spark(white,11,9,2)
    },
    cottonSeed(){
      packet(false);line(moss,7,15,11,18,16,15);
      for(const [x,y] of [[9,14],[14,14],[11,12]]){oval(slate,x,y,3);oval(white,x,y,2)}
    },
    cotton(){
      line(bark,10,21,14,13);line(timber,9,21,13,13);
      poly(moss,11,18,4,17,2,13,9,14,12,16,19,13,21,14,17,18);
      line(lime,3,14,6,16,10,17);line(leaf,18,15,15,17);
      for(const [x,y] of [[11,7],[7,11],[16,10],[12,12]]){
        oval(mist,x,y,5);oval(ice,x,y,4);oval(white,x-1,y-1,3)
      }
      poly(chestnut,4,12,9,15,12,13,14,15,20,12,16,17,11,18,7,16);
      line(oak,5,13,9,15,12,14,14,16,18,14)
    },
    snakeSeed(){packet(true);line(pine,12,17,12,13,9,10);line(pine,12,13,15,10);line(lime,11,17,11,13,8,10);line(lime,11,13,14,10)},
    snakeGrass(){
      line(pine,10,21,13,10,8,3);line(pine,13,10,19,2);
      line(leaf,9,21,12,10,7,3);line(lime,12,10,18,2);
      for(const y of [11,16]){
        poly(moss,11,y+3,3,y-3,8,y-2,12,y+1);line(lime,4,y-3,10,y);
        poly(leaf,11,y+4,16,y-1,22,y-2,19,y+1);line(mint,14,y+1,20,y-2)
      }
    },
    poisonPotion(){potion(pine,lime);line(mint,10,12,12,14,14,12);line(lime,12,14,12,17);dot(white,8,13,15,16)},
    poisonKnife(){art.knife();poly(leaf,12,10,21,2,15,13);line(mint,13,10,21,2);oval(lime,18,13,1)},
    poisonIronArrow(){art.ironArrow();poly(leaf,15,4,22,1,19,9);line(mint,15,4,21,2);oval(lime,18,13,1)},
    poisonStoneArrow(){art.stoneArrow();poly(leaf,15,5,21,2,19,9);line(lime,15,5,21,2);oval(lime,18,13,1)},
    wireSeed(){packet(true);oval(steel,11,14,4);oval(ice,11,13,3);dot(white,10,11,13,12)},
    softWire(){
      for(let x=7;x<=17;x+=5){
        line(teal,11,21,x,9);oval(slate,x,x===12?6:10,5);oval(mist,x,x===12?5:9,4);oval(white,x-1,x===12?4:8,2)
      }
    },
    fiber(){
      for(let i=0;i<3;i++){
        const x=7+i*4;line(slate,x-4,20,x+3,4,x+5,4,x-2,20);
        line(ice,x-3,19,x+4,4);line(teal,x-2,19,x+5,4)
      }
      line(amber,5,10,17,14,17,15,5,11);line(gold,6,9,18,13)
    },
    charcoal(){
      poly(ink,2,15,6,7,14,3,21,10,18,19,9,21);
      poly(navy,3,14,7,7,12,6,15,12,10,18);poly(slate,7,7,14,3,20,9,14,11);
      line(steel,8,7,14,4,17,6);line(rose,13,18,16,13,20,11);dot(red,16,14,18,12)
    },
    goldChart(){
      poly(chestnut,2,6,8,3,15,5,21,2,21,18,15,21,8,19,2,22);
      poly(sand,2,5,8,2,15,4,21,1,21,17,15,20,8,18,2,21);
      poly(cream,8,2,15,4,15,20,8,18);line(oak,7,4,7,17,8,17);
      line(teal,2,9,5,7,8,8,9,11,6,13,7,16,5,18);dot(rose,6,16,9,14,12,14,15,12);
      poly(amber,11,11,11,6,14,8,16,4,18,8,20,6,20,11);rect(gold,12,9,8,2);
      line(rose,15,15,18,18);line(rose,18,15,15,18);spark(white,16,5,2)
    },
    goldIngot(){
      poly(chestnut,2,12,13,6,21,9,22,15,10,21,1,17);poly(amber,2,12,10,15,10,20,1,17);
      poly(honey,10,15,21,9,22,14,10,20);poly(gold,2,12,13,6,21,9,10,15);
      line(cream,2,12,10,15,21,9);line(amber,8,11,12,9,15,10,11,12,8,11);spark(white,16,6,3)
    },
    cursedGold(){
      poly(bark,2,12,7,6,12,7,17,3,22,10,20,17,11,21,3,18);
      poly(amber,2,12,8,7,12,8,17,4,21,10,19,16,11,20,3,17);
      poly(gold,2,12,8,6,12,7,17,3,21,10,15,12,12,16,7,13);
      poly(honey,4,13,11,16,11,20,4,17);line(0x5e2852,11,7,9,10,15,12,13,15,16,17);
      line(rose,9,10,5,10,4,13);line(ink,16,12,19,11,21,12);dot(scarlet,13,13,10,9,15,16);spark(cream,7,7,2)
    },
    steel(){art.iron();line(sea,4,18,11,18,21,11);line(sky,4,17,10,17,20,10);spark(white,6,13,3)},
    stoneArrow(){
      line(oak,3,20,18,5);line(cream,4,20,19,5);
      poly(slate,12,5,21,2,19,11);poly(mist,13,5,21,2,16,8);
      line(leaf,3,17,7,13,7,16,4,19);line(lime,6,20,10,16)
    },
    ironArrow(){
      art.stoneArrow();poly(steel,12,4,22,1,19,11,17,7);line(white,13,4,21,2,16,7);
      line(teal,3,17,7,13,7,16,4,19);line(sky,6,20,10,16);spark(ice,18,5,2)
    },
    knife(){
      haft();poly(steel,8,12,21,2,13,17);poly(white,9,13,21,2,12,15);
      line(red,6,11,13,18);line(gold,7,10,14,17);line(sky,2,10,11,3)
    },
    wildCrossbow(){
      art.crossbow();line(scarlet,3,6,10,4,19,13,20,18);
      poly(cream,3,5,2,1,7,4);poly(cream,19,17,22,20,18,20);rivet(12,11)
    },
    blueprint(){
      art.book();poly(scarlet,8,6,18,4,18,14,8,16);line(red,9,7,17,5,17,13,9,15,9,7);
      line(gold,10,13,13,6,16,12,10,13);rect(cream,13,8,1,3);dot(white,13,12)
    },
    blastPlan(){
      art.book();poly(slate,8,6,18,4,18,14,8,16);line(mist,9,7,17,5,17,13,9,15,9,7);
      rect(steel,11,7,2,4);rect(ice,10,9,7,4);rect(amber,11,10,5,3);rect(gold,12,11,3,2)
    },
    daggerPlan(){art.planSheet();line(white,12,19,19,11,18,15,14,17);line(gold,11,15,15,19)},
    spearPlan(){art.planSheet();line(gold,11,20,20,11);poly(white,16,12,21,10,19,15)},
    glaivePlan(){art.planSheet();line(gold,11,20,18,13);poly(ice,15,15,20,10,20,15,17,17)},
    tridentPlan(){art.planSheet();line(gold,16,10,16,21);line(white,12,10,12,15,20,15,20,10)},
    halberdPlan(){art.planSheet();line(white,15,10,15,21);line(gold,11,13,19,13,19,17)},
    macePlan(){art.planSheet();line(gold,11,20,18,13);oval(ice,17,13,3);spark(white,17,13,4)},
    maulPlan(){art.planSheet();rect(gold,15,11,2,10);rect(slate,11,11,10,5);rect(ice,11,11,10,2)},
    greataxePlan(){art.planSheet();line(gold,16,10,16,21);poly(white,11,10,21,17,21,10,11,17)},
    anchorPlan(){art.planSheet();line(ice,16,10,16,20);line(gold,12,13,20,13);line(white,11,16,16,20,21,16)},
    wildCrossbowPlan(){art.planSheet();spark(red,16,15,5)},
    longbowPlan(){art.planSheet();line(amber,11,17,13,11,20,9,11,17);line(mint,10,12,18,17,16,17)},
    fanbowPlan(){art.planSheet();spark(aqua,16,15,5)},
    rapierPlan(){art.planSheet();spark(white,16,15,5)},
    greatswordPlan(){art.planSheet();spark(sky,16,15,5)},
    riflePlan(){
      art.planSheet();oval(navy,15,14,5);oval(ice,15,14,4);oval(deep,15,14,3);
      line(white,9,14,21,14);line(white,15,8,15,20);put(scarlet,15,14)
    },
    collector(){
      rect(navy,5,12,6,9);rect(teal,6,15,3,5);rect(slate,2,6,14,9);
      rect(amber,3,6,10,8);rect(gold,4,6,8,2);rect(ink,5,9,5,3);
      rect(aqua,6,9,3,2);rect(steel,16,7,3,7);rect(ice,19,8,2,5);rect(white,21,9,2,3)
    },
    blastFurnace(){
      art.furnace();rect(slate,4,1,6,8);rect(steel,3,1,8,2);rect(honey,4,5,6,1);
      rect(oak,13,5,6,1);rect(amber,2,8,20,2);rect(gold,3,8,18,1);spark(white,12,16,3)
    },
    coldFurnace(){art.furnace(false)},
    furnace(lit=true){
      rect(chestnut,13,2,6,8);rect(slate,12,2,8,2);
      rect(slate,3,7,18,14);rect(steel,4,8,16,3);rect(ink,6,11,12,9);rect(amber,2,19,20,3);
      if(!lit){rect(slate,7,17,10,2);rect(navy,10,16,4,2);return}
      poly(red,7,18,8,12,10,15,13,9,14,16,16,13,17,18);poly(gold,9,18,12,14,14,18)
    },
    magicBook(){
      art.book();poly(0x553d9a,8,6,18,4,18,14,8,16);line(0xae8aff,9,7,17,5,17,13,9,15,9,7);
      spark(gold,13,10,4);spark(white,20,4,3);spark(sky,5,14,2)
    },
    castingCore(){
      oval(deep,12,12,8);oval(teal,12,12,6);oval(sky,11,11,4);spark(white,10,10,3);
      for(const [x,y] of [[10,2],[10,18],[2,10],[18,10]]){
        rect(chestnut,x,y,5,5);rect(amber,x,y,4,4);rect(gold,x,y,4,1)
      }
    },
    castingUnit(){
      rect(steel,3,6,18,13);rect(navy,5,7,14,10);
      for(const i of [3,18])for(const j of [5,15])rect(gold,i,j,3,5);
      oval(jade,12,12,6);oval(aqua,12,12,4);spark(white,12,12,3);line(cream,4,7,8,7,8,9)
    },
    magicCrystal(){
      poly(0x593982,5,11,13,1,19,7,16,18,9,22);poly(0x9067dd,6,11,13,2,15,9,9,21);
      poly(0xcfafff,13,2,18,7,15,10);poly(0xaf97ff,10,20,15,10,18,8,15,17);
      line(ice,6,11,13,2,15,9);spark(white,9,9,3);spark(aqua,19,16,3)
    },
    slime(){
      oval(pine,12,15,10,6);oval(moss,12,13,9,8);oval(lime,12,12,8,7);oval(mint,11,11,7,5);
      rect(ink,8,11,2,4);rect(ink,14,11,2,4);line(moss,11,15,12,16,13,15);
      rect(white,8,8,3,2);dot(white,12,7,5,13);spark(gold,19,5,3)
    },
    haste(){
      line(sky,1,6,11,6);line(teal,3,10,9,10);line(aqua,1,14,8,14);
      poly(sea,13,3,20,3,16,13,21,15,20,19,7,19,7,16);
      poly(ice,14,4,19,4,15,14,20,16,19,17,9,17);line(gold,13,7,18,7);
      poly(aqua,14,11,4,4,8,11,3,9,9,15);spark(white,18,4,3)
    },
    slimeScroll(){art.planSheet();oval(moss,15,14,6,5);oval(mint,15,13,5,4);rect(pine,12,13,2,3);rect(pine,16,13,2,3)},
    hasteScroll(){art.planSheet();poly(aqua,9,10,21,10,14,18);line(white,9,10,20,10,13,18);line(ice,8,13,16,13)},
    frostScroll(){art.planSheet();oval(sea,15,14,6);spark(ice,15,14,5);line(sky,12,11,18,17);line(sky,12,17,18,11);spark(white,15,14,2)},
    lightningScroll(){art.planSheet();poly(gold,15,7,20,7,16,12,20,12,11,21,14,15,10,15);line(cream,17,8,13,13,17,13,12,18)},
    wispScroll(){art.planSheet();poly(jade,10,16,13,10,16,7,16,13,20,10,19,17,15,20);oval(aqua,15,16,3);dot(pine,14,16,16,16)},
    sentinelScroll(){art.planSheet();rect(amber,13,12,5,6);rect(steel,10,17,11,3);poly(gold,10,11,15,6,20,11,15,15);spark(white,15,11,2)},
    mendScroll(){art.planSheet();oval(rose,15,14,6);rect(cream,13,10,4,9);rect(cream,11,13,9,3);spark(white,20,9,2)},
    barrierScroll(){art.planSheet();poly(teal,9,10,15,8,21,10,20,16,15,21,10,16);poly(deep,11,11,15,9,19,11,18,15,15,19,12,15);spark(aqua,15,13,3)},
    pulse(){art.mana();spark(white,18,6,3);spark(gold,4,17,2)},
    wisp(){
      poly(jade,3,16,6,9,11,7,15,2,15,9,21,6,19,16,15,21,6,20);
      oval(teal,11,14,7);oval(aqua,10,14,5);rect(pine,7,13,2,3);rect(pine,12,13,2,3);spark(white,7,6,2)
    },
    sentinel(){
      rect(slate,3,18,18,4);rect(steel,6,14,12,5);rect(amber,8,9,8,7);rect(gold,7,10,10,2);
      poly(honey,5,7,12,1,19,7,12,12);poly(cream,8,7,12,2,16,7,12,10);spark(white,12,6,2)
    },
    mend(){
      oval(pine,12,12,10);oval(jade,12,12,8);rect(aqua,9,5,6,14);rect(aqua,5,9,14,6);
      rect(white,11,6,2,12);rect(white,6,11,12,2);spark(mint,18,5,2)
    },
    barrier(){art.shield();oval(sea,12,11,5);spark(sky,12,11,4);spark(white,18,5,2)},
    vigor(){potion(moss,lime)},
    stoneSkin(){potion(navy,steel);rect(cream,10,14,5,2)},
    dagger(){
      poly(steel,9,13,14,8,21,6,17,13,12,16);poly(ice,9,13,15,9,20,7,12,15);
      line(sky,12,14,17,11);line(rose,5,19,10,14);line(scarlet,4,19,9,14);
      line(honey,6,11,13,18,16,18);rivet(5,19)
    },
    rapier(){
      line(mist,5,19,21,3);line(white,5,18,21,2);line(jade,3,20,8,15);
      line(honey,5,11,13,19,10,20,7,19,5,17);line(cream,4,11,11,18);spark(white,17,6,2)
    },
    greatsword(){
      haft();poly(steel,5,12,15,2,22,1,21,8,11,18);poly(ice,6,12,16,3,21,2,20,7,11,17);
      line(teal,8,14,20,3);line(deep,10,15,19,6);line(honey,3,10,14,21);rivet(9,15)
    },
    spear(){
      haft();poly(steel,12,9,15,4,22,1,19,8,14,11);line(white,13,9,21,2);
      poly(scarlet,12,9,10,6,3,9,7,4,12,5);line(gold,10,10,14,13)
    },
    trident(){
      haft();line(teal,3,20,18,5);line(aqua,3,19,20,2);
      line(honey,14,3,9,8,15,14,21,8);line(gold,10,8,16,14);
      for(const [x,y] of [[11,2],[17,1],[19,7]])poly(ice,x,y,x+3,y,x+3,y+3)
    },
    glaive(){
      haft();poly(jade,9,11,14,4,22,3,17,7,14,15);poly(mist,9,11,12,5,16,2,22,2,16,6,12,13);
      line(white,9,10,13,4,17,2,22,2);line(honey,8,10,13,15)
    },
    halberd(){
      haft();poly(steel,12,9,21,2,17,10,22,10,19,15,12,17,15,13);
      line(ice,12,10,21,2);line(ice,21,11,17,15,12,17);poly(red,12,9,5,5,10,5);rivet(13,10)
    },
    mace(){
      haft();oval(slate,15,8,6);oval(steel,15,8,4);
      for(const [x,y] of [[15,1],[15,14],[8,7],[21,7],[19,3]])rect(ice,x-1,y,3,2);
      spark(gold,15,8,3);rivet(4,19)
    },
    greataxe(){
      haft();poly(slate,3,7,9,1,15,2,12,6,17,11,22,8,22,14,15,20,13,13,9,9);
      line(ice,3,7,9,1,15,2);line(ice,22,9,21,14,15,20);line(amber,9,13,18,4);rivet(13,9)
    },
    anchor(){
      oval(honey,5,18,4);oval(deep,5,18,2);
      poly(slate,5,16,16,5,19,8,8,19);line(steel,6,17,17,6);line(gold,5,11,12,18);
      poly(steel,6,3,15,3,20,8,20,17,16,13,17,9,13,6,10,7);line(ice,6,3,14,3,20,9,20,17)
    },
    carbine(){
      longGun(teal,steel,21);poly(slate,11,14,14,12,18,16,15,19);line(aqua,14,11,17,15);rect(honey,10,7,3,2)
    },
    rifle(){
      longGun(timber,mist,22);line(oak,13,12,18,8);line(navy,6,10,14,3);line(steel,6,9,14,2);
      rect(slate,12,2,4,4);rect(sky,14,2,2,2);rect(amber,8,8,2,3)
    },
    shotgun(){
      longGun(oak,mist,19);line(slate,12,12,21,5);line(ice,12,11,20,4);
      line(chestnut,13,13,17,10);line(oak,14,13,18,10);rect(scarlet,18,16,3,5);rect(honey,18,20,3,2)
    },
    longbow(){
      line(cream,2,4,19,21);poly(bark,2,4,12,2,20,10,20,21,17,13,10,6);
      line(oak,2,4,12,2,20,10,20,21);line(ice,4,19,20,3);poly(ice,16,3,21,2,20,7);rivet(13,8)
    },
    fanbow(){
      line(aqua,3,5,18,20);line(teal,3,5,9,4,19,14,18,20);line(mint,4,6,9,5,18,14,17,19);
      for(const [x,y] of [[9,2],[18,4],[21,13]]){line(honey,5,18,x,y);rect(ice,x-1,y,3,2)}
    },
    saber(){
      haft();poly(slate,7,14,18,3,22,1,20,8,10,17);poly(ice,8,14,20,3,18,8,10,16);
      line(sky,10,14,18,6);line(honey,5,11,13,19);line(gold,6,10,14,18)
    },
    maul(){
      haft();poly(navy,6,6,12,1,22,11,16,17);poly(steel,7,6,12,2,21,11,16,15);
      line(ice,9,6,12,3,19,10);line(amber,11,11,16,6);line(gold,12,12,17,7);rivet(13,9)
    },
    crossbow(){
      haft();line(slate,3,4,12,19,20,20);line(ice,3,5,19,20);
      poly(chestnut,2,6,10,3,20,13,20,21,17,15,8,6);line(oak,3,5,9,4,18,13,20,19);
      line(ice,7,17,20,3);poly(mist,15,3,21,2,20,8);rivet(12,11)
    },
    staff(){
      haft();line(gold,3,20,15,8);poly(amber,8,6,14,11,20,11,18,14,11,13);
      poly(sea,12,6,17,1,22,6,17,11);poly(sky,13,6,17,2,20,6,17,9);
      spark(white,16,5,2);spark(gold,7,4)
    },
    fireball(){
      poly(rose,2,20,5,8,7,12,14,3,13,7,21,3,18,16,12,21);
      oval(red,10,14,7);oval(honey,9,15,5);oval(cream,8,16,3);spark(gold,18,7)
    },
    frost(){
      poly(sea,2,21,6,10,21,2,14,18);poly(sky,2,21,9,10,21,2,12,16);
      line(white,3,20,16,8);spark(ice,6,5,2);spark(sky,18,17,2)
    },
    lightning(){
      poly(0x9258ed,14,2,4,14,10,14,6,22,21,9,14,9,19,2);
      poly(ice,15,3,7,12,13,12,9,19,18,10,12,10);spark(sky,6,5);spark(white,18,17)
    },
    gym() {
      rect(steel,1,10,22,4);rect(ice,1,10,22,1);
      for(const x of [4,15]){
        rect(ink,x,4,5,16);rect(scarlet,x+1,5,3,14);rect(blush,x+1,5,1,11);
        rect(rose,x+1,16,3,3);rect(mist,x===4?2:20,7,2,10)
      }
    },
    bearing(){
      oval(slate,12,13,10);oval(mist,12,11,10);oval(navy,12,11,8);
      for(const [x,y] of [[12,5],[6,11],[18,11],[12,17],[8,7],[8,15],[16,7],[16,15]]){
        oval(steel,x,y,2);oval(ice,x,y-1,1)
      }
      oval(mist,12,11,4);oval(slate,12,11,3);oval(0,12,12,2);spark(white,6,4)
    },
    optic(){
      poly(navy,2,13,11,2,21,6,22,14,12,22,3,19);
      poly(sea,3,13,11,3,20,6,12,16);poly(sky,3,13,11,3,12,16);
      poly(deep,4,14,12,17,20,8,21,13,12,20,4,18);
      line(ice,4,12,11,4,18,6);line(aqua,6,14,12,16,19,8);spark(white,12,6,2)
    },
    sealRing(){
      for(const y of [15,9]){
        oval(navy,12,y,10,6);oval(slate,12,y-2,10,6);oval(ink,12,y-2,6,3);oval(0,12,y-1,5,2);
        line(teal,3,y-4,6,y-6,12,y-7,18,y-6);line(ice,5,y-4,7,y-5)
      }
    },
    hawser(){
      for(const x of [9,13]){oval(navy,x,11,7,9);oval(mist,x,10,6,8);oval(slate,x,11,5,7);oval(0,x,11,3,5)}
      line(steel,4,8,3,17,9,21,18,21,22,17);line(ice,5,7,7,4,10,4);
      rect(amber,8,13,9,5);rect(honey,8,13,8,3);rect(cream,9,13,2,3)
    },
    wolfBell(){
      line(rose,2,6,6,2,13,5,20,3,22,6,16,9);line(red,3,6,7,4,13,7,19,5);
      oval(amber,12,19,3);poly(chestnut,3,19,6,15,7,9,10,6,14,6,17,9,18,15,21,19);
      poly(honey,4,17,7,13,8,9,11,7,14,7,16,10,17,15,20,17);
      rect(gold,3,16,18,2);line(cream,9,13,10,10,12,9);rect(rose,8,14,9,1);spark(white,18,8)
    },
    barometer(){
      rect(chestnut,2,19,20,4);rect(oak,3,19,18,1);
      oval(bark,12,11,10);oval(honey,12,10,10);oval(deep,12,10,8);
      line(teal,5,10,9,5,12,9,16,4,19,9);line(aqua,6,9,9,6,12,10,16,5);
      dot(cream,6,12,8,14,12,16,17,13,18,10,12,3);line(white,10,13,16,6);oval(red,12,10,1)
    },
    conch(){
      poly(rose,1,15,4,9,9,8,13,3,20,6,22,14,19,19,12,21,8,18,3,19);
      poly(blush,2,14,7,10,10,9,14,4,19,7,21,14,17,18,12,18,8,15,3,17);
      line(cream,5,11,7,15,10,16,10,10,14,6,18,8);line(scarlet,12,18,18,14,16,10,13,11,14,13);
      line(white,11,9,14,6,17,7);spark(white,6,6)
    },
    portLamp(){
      line(oak,7,8,7,3,11,1,16,3,16,8);rect(navy,5,7,14,14);rect(amber,7,9,10,10);
      rect(honey,8,10,8,8);rect(cream,10,11,4,6);line(white,11,15,12,13,12,16);
      for(const x of [5,17])rect(jade,x,9,2,10);
      rect(deep,3,19,18,4);rect(teal,4,19,16,2);rect(oak,4,7,16,2);rect(deep,7,5,10,2);
      rect(gold,9,5,6,1);spark(white,17,12)
    },
    pelt(){poly(bark,1,6,6,1,11,5,18,1,22,5,19,11,22,18,15,22,11,19,6,22,1,17,5,11);poly(timber,4,6,7,4,12,7,18,4,17,11,19,17,13,16,6,18,7,10);line(cream,7,6,9,9,8,13)},
    fang(){poly(oak,5,2,19,3,17,12,12,18,3,22,9,12);poly(cream,7,5,17,5,15,12,6,20,11,12);line(white,13,6,13,11,10,15)},
    plume(){poly(slate,4,18,6,8,14,2,22,1,19,11,9,19);poly(mist,5,17,9,8,19,3,16,12);line(cream,2,21,16,7);line(white,10,8,15,4)},
    carapace(){poly(rose,1,10,6,4,17,4,22,10,18,19,5,19);poly(scarlet,3,11,7,5,16,5,20,11,15,16,7,16);line(blush,5,10,8,7,15,7)},
    scrap() {
      for(let i=0;i<4;i++){
        const a=i*Math.PI/4,x=Math.round(8*Math.cos(a)),y=Math.round(8*Math.sin(a));
        for(const d of [-1,1])rect(slate,9+d*x,9+d*y,4,4)
      }
      oval(steel,11,11,7);oval(mist,10,10,5);oval(navy,11,11,4);oval(0,11,11,2);
      line(bark,12,21,19,14,21,16,15,22);line(timber,12,20,18,14);rect(oak,17,13,5,3)
    },
    lacquer() {
      poly(rose,2,8,8,3,13,5,21,3,18,9,21,15,14,21,9,19,3,21,6,13);
      poly(scarlet,3,8,8,4,13,6,20,4,16,10,19,14,14,18,9,17,5,19,7,13);
      poly(blush,3,8,8,4,13,6,8,7,7,11);line(cream,5,7,8,5,10,6);
      poly(oak,11,17,17,11,19,14,14,18);dot(bark,9,13,15,7,9,14)
    },
    wire() {
      rect(bark,4,6,16,12);
      for(let i=0;i<4;i++){
        const x=6+i*3;
        line(chestnut,x,5,x+1,18);line(timber,x+1,5,x+2,18);line(sand,x+1,8,x+1,11)
      }
      for(const x of [2,18]){rect(slate,x,3,4,18);rect(mist,x,3,3,12);rect(ice,x,4,1,6)}
      line(oak,13,15,14,20,17,21,21,21)
    },
    vase() {
      poly(blue,7,3,17,3,15,7,20,13,19,17,15,21,9,21,5,17,4,13,9,7);
      poly(ice,8,4,15,4,13,7,18,13,17,17,14,20,9,20,6,16,5,13,10,7);
      rect(honey,6,2,12,2);rect(gold,7,20,10,2);rect(amber,8,7,8,2);
      line(sea,5,13,8,15,12,11,15,15,19,13);line(blue,6,16,10,18,16,17);
      spark(white,18,7,2)
    },
    whale() {
      poly(deep,2,11,6,7,12,7,17,12,16,6,20,9,22,7,21,14,16,17,7,18,2,15);
      poly(teal,3,11,6,8,12,8,17,13,18,9,20,11,21,9,20,14,15,16,6,16,3,14);
      line(aqua,3,11,7,8,11,8,15,12);line(mint,3,14,8,16,13,16);
      poly(jade,9,13,15,14,12,18,9,16);rect(ink,6,11,2,2);put(white,6,11);
      rect(chestnut,4,19,15,3);rect(honey,5,19,13,1);spark(gold,13,5,2)
    },
    watch() {
      oval(honey,12,4,3);oval(0,12,4,1);oval(chestnut,12,14,8);
      oval(gold,11,13,8);oval(amber,11,13,6);oval(navy,11,13,5);
      line(cream,11,9,11,13,14,15);dot(honey,7,13,11,17,15,13);
      spark(white,6,8,2);spark(gold,19,5,1)
    },
    glassFloat() {
      oval(chestnut,12,5,4);oval(oak,12,4,3);oval(0,12,4,1);
      oval(deep,12,14,8);oval(jade,12,13,8);oval(teal,11,12,6);oval(aqua,10,10,4,3);
      line(aqua,8,18,13,19,17,16);line(white,7,11,9,8,12,8);
      for(const c of [chestnut,sand]){
        const i=c===sand?0:1;
        line(c,5,10+i,9,14+i,12,20+i,16,14+i,19,10+i);
        line(c,5,16+i,9,14+i,12,7+i,16,14+i,19,16+i)
      }
      rect(timber,8,5,9,2);rect(cream,9,5,5,1);dot(white,9,14,16,14);spark(white,7,9)
    },
    inkSeal() {
      poly(rose,4,10,15,7,20,10,20,19,9,22,4,19);
      poly(scarlet,9,13,19,10,19,18,9,21);poly(red,4,10,14,7,20,10,9,13);
      line(blush,4,10,9,13,18,10);line(red,5,12,5,17);line(cream,11,15,14,14,14,18,17,17);
      dot(cream,11,18,12,18,16,13,17,13,17,14);
      oval(chestnut,12,9,5,2);oval(honey,12,8,5,2);oval(amber,12,6,3,4);
      oval(gold,11,5,3);rect(cream,9,4,3,2);line(gold,9,8,14,8);spark(white,15,4)
    },
    tinTrain() {
      oval(steel,7,4,3,2);oval(mist,10,3,3,2);line(ice,6,3,10,1,12,2);
      rect(ink,5,7,4,5);rect(amber,4,6,6,2);rect(gold,4,6,5,1);
      rect(rose,13,6,8,11);rect(scarlet,13,6,7,8);rect(ink,12,5,10,2);
      rect(navy,15,8,4,5);rect(sky,15,8,3,3);line(ice,15,10,17,8);
      rect(navy,3,10,11,6);rect(steel,4,10,9,1);rect(honey,8,10,2,5);
      oval(bark,4,13,2,3);oval(honey,4,13,1,2);put(cream,4,12);
      rect(scarlet,2,15,19,3);rect(amber,2,15,18,1);
      for(const x of [5,11,18]){oval(ink,x,18,3);oval(slate,x,18,2);oval(mist,x,18,1)}
      line(cream,5,18,11,19,18,18)
    },
    gullBrooch() {
      for(const s of [-1,1]){
        const x=d=>s<0?11-d:12+d;
        poly(steel,x(0),12,x(4),6,x(10),3,x(9),9,x(5),15,x(0),17);
        poly(ice,x(0),12,x(4),6,x(10),3,x(7),8,x(3),12,x(8),10,x(5),13,x(1),15);
        line(white,x(0),11,x(4),6,x(9),4);line(mist,x(3),15,x(6),13)
      }
      poly(honey,11,18,8,12,11,9,15,9,17,11,14,11,14,16);
      line(white,10,12,11,9,14,9);put(ink,13,10);
      poly(gold,12,12,16,16,12,21,8,16);poly(sea,12,13,15,16,12,19,9,16);
      poly(sky,12,13,12,16,9,16);spark(white,11,15);spark(cream,3,13)
    },
    windmillToy() {
      poly(chestnut,5,13,9,9,14,9,18,13,17,21,6,21);
      poly(oak,6,13,16,13,15,20,7,20);rect(rose,10,17,4,4);rect(honey,10,17,3,4);
      rect(bark,4,21,16,1);rect(timber,4,20,16,1);
      for(let i=0;i<4;i++){
        const p=(x,y)=>[[x,y],[22-y,x],[22-x,22-y],[y,22-x]][i];
        poly(rose,...p(11,11),...p(10,3),...p(15,1),...p(15,6));
        poly(scarlet,...p(11,11),...p(11,3),...p(15,1),...p(14,5));
        line(white,...p(10,3),...p(10,8),...p(11,11));line(cream,...p(11,4),...p(14,3))
      }
      oval(chestnut,11,11,2);oval(gold,11,11,1);put(white,11,10)
    },
    porcelainCat() {
      oval(rose,12,20,9,2);oval(mist,11,16,6,5);oval(white,10,15,5,5);
      poly(mist,4,8,4,2,9,5,13,5,17,2,17,10,14,13,7,13,4,11);
      oval(white,10,9,6,4);poly(white,4,8,4,2,10,6,16,2,16,9);
      dot(blush,5,4,5,5,6,5,14,5,15,4,15,5);rect(amber,9,5,3,2);
      line(ink,6,9,7,8,8,9);line(ink,12,9,13,8,14,9);line(rose,9,10,10,11,11,10);
      dot(red,6,10,14,10);rect(scarlet,6,13,10,2);rivet(10,15);
      line(steel,17,7,17,13);oval(mist,20,12,2,5);oval(white,20,9,2,4);
      rect(scarlet,18,11,5,1);dot(mist,19,6,21,6,19,7,21,7);
      oval(amber,14,17,3,4);oval(gold,13,17,2,3);line(timber,12,16,14,16,13,18);
      oval(ice,7,19,2,1);spark(white,18,6)
    },
    blueTeapot() {
      oval(chestnut,13,10,7,8);oval(honey,13,10,6,8);oval(0,13,10,5,6);
      poly(steel,10,14,6,12,4,8,1,8,4,15,9,18);
      line(ice,2,8,4,8,6,12,9,14);line(blue,3,11,5,11);
      oval(sea,13,15,8,6);oval(mist,13,14,8,6);oval(ice,12,13,7,5);
      oval(blue,13,9,5,2);rect(ice,10,8,6,1);oval(sea,13,6,1);
      line(sea,6,15,9,17,13,13,16,16,20,14);line(blue,8,18,12,17,14,18,18,18);
      dot(blue,9,13,10,14,16,13,17,12);rect(navy,9,20,9,2);rect(sky,9,20,7,1);spark(white,8,11)
    },
    luckyKoi() {
      poly(rose,7,8,11,3,15,5,12,9,17,11,22,6,21,11,19,13,22,17,18,16,15,13);
      line(red,8,7,11,4,14,5);line(honey,16,12,21,8);line(blush,17,13,20,15);
      poly(amber,2,11,5,8,10,6,15,9,17,13,11,15,6,15,2,13);
      poly(ice,2,11,6,7,10,6,14,8,17,12,12,14,5,14,2,13);
      poly(white,2,11,6,7,10,6,14,8,11,12,5,13);
      poly(scarlet,4,9,7,7,10,7,8,10,6,10);poly(scarlet,13,8,15,9,16,12,13,11,12,13,11,10);
      poly(red,8,12,12,13,10,17,8,15);line(honey,8,12,10,16);
      oval(ink,5,11,1);put(white,5,10);line(honey,4,13,1,15);dot(gold,12,8,15,12);
      rect(timber,11,15,2,4);rect(chestnut,4,19,15,2);rect(gold,5,19,12,1);spark(gold,17,5)
    },
    pocketScope() {
      poly(bark,2,16,16,4,21,10,6,20);poly(timber,3,16,14,6,17,11,6,19);
      line(gold,3,16,15,6);line(sand,6,17,15,9);
      poly(amber,8,10,17,3,22,9,13,16);poly(honey,8,10,17,3,20,7,11,14);
      line(cream,9,10,16,4);line(chestnut,9,10,13,15);line(gold,8,11,12,16);
      line(bark,2,15,6,21);line(honey,3,15,7,20);line(bark,6,13,10,17);
      oval(chestnut,18,6,4,5);oval(gold,18,6,4);oval(deep,18,6,3);
      oval(blue,18,6,2);line(sky,17,7,19,5);spark(white,17,5);spark(gold,14,18)
    },
    brassCompass() {
      oval(chestnut,12,13,9);oval(amber,12,12,9);oval(gold,11,11,8);
      oval(bark,12,12,7);oval(navy,12,12,6);line(cream,4,8,8,4,13,3);
      dot(gold,12,6,12,18,6,12,18,12,8,8,16,16);
      poly(slate,7,12,11,11,12,7,13,11,17,12,13,13,12,17,11,13);
      poly(ice,7,17,10,11,13,14);poly(mist,7,17,12,12,13,14);
      poly(scarlet,10,11,17,7,13,14);line(blush,10,11,16,7);
      oval(honey,12,12,1);put(cream,12,12);spark(white,5,7);line(sand,14,20,19,17)
    },
    jadeTurtle() {
      for(const x of [4,17])for(const y of [7,17]){
        oval(pine,x,y,3,3);oval(teal,x,y-1,2);line(aqua,x-1,y-2,x,y-2)
      }
      oval(pine,19,12,3);oval(jade,19,11,3);line(aqua,17,9,20,9);put(ink,20,11);
      oval(deep,11,12,8,7);oval(honey,11,11,8,7);oval(jade,11,11,7,6);
      poly(teal,5,10,8,6,13,5,16,8,13,13,8,13);line(mint,5,10,8,6,13,5);
      line(pine,5,8,8,10,11,8,14,10,17,8);line(pine,5,14,8,12,11,14,14,12,17,14);
      line(pine,11,5,11,8);line(pine,8,10,8,12);line(pine,14,10,14,12);line(pine,11,14,11,17);
      spark(white,8,7);dot(aqua,10,10,9,11,15,7)
    },
    shipBottle() {
      poly(deep,2,8,4,5,14,5,17,8,21,8,21,15,17,15,14,18,4,18,2,16);
      poly(teal,2,8,4,5,14,5,17,8,20,8,20,13,16,13,13,16,3,16);
      rect(blue,3,13,13,3);line(aqua,3,14,6,15,9,14,13,15,16,14);
      line(cream,9,7,9,13);poly(white,8,8,5,12,8,12);poly(ice,10,8,13,12,10,12);
      poly(bark,5,13,14,13,12,15,7,15);rect(oak,7,13,6,1);rect(red,9,6,3,1);
      line(aqua,2,10,3,7,5,5,12,5,15,6);line(sky,5,17,12,17);
      rect(chestnut,19,8,4,7);rect(oak,19,9,4,3);rect(cream,17,8,2,7);
      rect(timber,5,18,2,2);rect(timber,12,18,2,2);rect(honey,3,20,13,1);spark(white,4,7)
    },
    amberMoth() {
      poly(chestnut,3,8,8,3,17,3,21,9,20,17,15,21,7,20,3,16);
      poly(amber,3,8,8,3,17,3,20,9,18,16,14,20,7,19,3,15);
      poly(honey,4,8,8,4,16,4,19,10,16,16,8,17,5,14);
      line(gold,4,11,4,8,9,3,16,3,19,7);line(cream,4,8,9,5,14,5);
      for(const s of [-1,1]){
        poly(ink,11,11,11+5*s,7,11+6*s,10,11+3*s,12,11+4*s,15,11+2*s,16,11,13);
        line(bark,11,10,11+2*s,7);dot(amber,11+4*s,10,11+2*s,13)
      }
      line(ink,11,9,11,15);line(cream,16,16,18,13);spark(white,7,6);dot(gold,5,14,9,18)
    },
    swanBox() {
      const violet=0x583667,iris=0x98509b,lilac=0xe3a6ed;
      poly(violet,3,15,6,12,18,12,21,15,20,20,17,22,6,22,4,20);
      oval(iris,12,16,9,3);oval(lilac,12,15,8,2);oval(violet,12,15,6,1);
      line(honey,3,16,6,18,17,18,21,16);rivet(12,19);dot(gold,6,20,17,20);
      poly(steel,5,9,10,11,14,11,17,8,16,5,13,5,13,3,17,2,19,5,18,11,15,15,8,15);
      poly(ice,4,8,11,10,15,12,17,8,16,5,13,5,13,3,17,2,18,5,17,11,14,14,8,14);
      line(mist,6,10,10,13,14,13);line(white,5,8,13,11,16,9,17,4);
      line(honey,13,4,10,6);put(ink,14,4);spark(white,6,5)
    },
    coralTree() {
      const branches=[[12,17,10,11,12,8,12,3],[10,12,5,10,4,6],[6,10,7,8,7,5],
        [12,14,17,12,19,9,19,5],[15,13,15,9],[12,7,9,5,9,2],[12,7,15,5,15,3],
        [6,15,4,14,3,12],[17,12,20,12,21,10]];
      for(const pts of branches){
        line(rose,...pts.map((v,i)=>i%2?v:v+1));line(scarlet,...pts);
        dot(blush,...pts.slice(-2));dot(red,...pts.slice(2,4))
      }
      rect(rose,11,14,3,3);line(red,10,14,11,16);
      poly(navy,3,16,20,16,17,21,6,21);poly(sea,4,17,17,17,15,20,6,20);
      rect(honey,3,16,18,2);rect(cream,4,16,11,1);rect(timber,6,21,12,1);
      dot(sky,7,19,8,19,12,19);spark(gold,20,4)
    },
    divingHelm() {
      oval(chestnut,12,19,9,3);oval(oak,12,18,9,2);line(honey,5,19,9,20,16,20,20,18);
      rect(amber,1,10,21,6);rect(cream,1,10,21,1);
      oval(bark,12,11,9);oval(timber,12,10,8);oval(oak,11,9,7);
      line(sand,5,7,8,3,13,2);line(cream,7,6,10,4,13,4);rect(chestnut,17,8,2,7);
      oval(chestnut,11,12,6);oval(honey,11,11,6);oval(deep,11,11,5);
      line(teal,7,12,12,7);line(sky,7,10,10,7);line(teal,11,15,15,11);
      for(const x of [9,13])line(oak,x,7,x,15);
      for(const y of [9,13])line(oak,7,y,15,y);
      dot(cream,5,11,11,5,17,11,11,17);spark(white,6,6)
    },
    musicBox() {
      const violet=0x59376f,iris=0x9c66bd,lilac=0xdeaff5;
      poly(violet,3,4,14,2,19,11,6,15);line(honey,4,5,13,3,17,10,6,13,4,5);
      poly(iris,5,6,12,4,15,9,7,12);line(lilac,6,6,8,10);
      poly(violet,3,14,13,11,21,14,21,20,10,22,3,19);
      poly(iris,4,15,10,17,10,21,4,18);poly(lilac,3,14,14,11,21,14,10,17);
      line(honey,3,15,10,18,20,15);rect(gold,14,17,3,2);put(cream,14,17);
      poly(amber,10,6,20,3,20,12,18,12,18,7,12,9,12,14,10,14);
      line(gold,10,13,10,6,19,3,19,11);line(cream,10,6,19,3);
      for(const [x,y] of [[9,13],[18,11]]){oval(amber,x,y,2);oval(gold,x,y-1,2,1);put(white,x-1,y-1)}
    },
    pearlShell() {
      const shell=0xdf5185,petal=0xff9fc4;
      oval(rose,12,12,10,8);
      for(const [x,y] of [[5,10],[8,7],[12,6],[16,7],[19,10]]){
        oval(shell,x,y,3,4);oval(petal,x,y-1,3);line(cream,x,y-2,12,16)
      }
      oval(rose,12,15,9,4);oval(shell,12,16,8,3);oval(0xbc73b6,12,16,6,2);
      oval(0xae92c0,12,13,5);oval(ice,12,12,5);oval(white,11,11,4);
      line(mist,9,16,13,17,15,15);line(petal,3,15,6,18,11,20,17,19,21,15);
      dot(cream,5,17,8,19,13,20,18,18);spark(white,5,8,2);spark(gold,19,4)
    },
    operaMask() {
      poly(bark,3,3,9,6,12,2,15,6,21,3,19,15,15,20,12,22,8,19,5,15);
      poly(rose,4,4,9,7,12,3,15,7,20,4,18,15,12,21,6,15);
      poly(scarlet,5,6,10,9,12,4,16,8,18,7,17,14,12,19,7,14);
      for(const s of [-1,1]){
        poly(honey,12,10,12+9*s,3,12+6*s,9,12+2*s,12);
        line(cream,12+2*s,9,12+8*s,4);
        poly(ink,12+s,13,12+6*s,10,12+5*s,13,12+2*s,14);
        line(ice,12+2*s,13,12+5*s,11);line(gold,12+5*s,14,12+2*s,16,12+2*s,18)
      }
      line(gold,12,5,12,15);line(ink,10,17,14,17);put(cream,12,19);spark(white,7,5)
    },
    starGlobe() {
      rect(timber,10,17,4,4);rect(honey,11,17,2,4);rect(chestnut,6,21,12,2);rect(gold,7,21,10,1);
      oval(amber,12,10,8);oval(gold,12,10,7);oval(navy,12,10,6);
      oval(sea,11,9,5);oval(blue,9,8,3);line(sky,7,9,9,6,13,7);
      line(timber,6,8,2,13,2,16,6,17,17,13,22,7,21,4,17,4);
      line(gold,5,8,2,12,2,15,6,16,16,12,21,7,21,5,18,4);
      line(cream,3,15,7,15,16,11);line(sky,11,7,14,9,15,6);
      dot(white,11,7,14,9,15,6,13,14);spark(white,8,10);spark(gold,18,3,2)
    },
    moonHarp() {
      poly(chestnut,3,4,7,6,11,7,16,3,20,4,21,8,19,16,14,21,6,21,5,8);
      poly(0,7,9,12,10,17,6,18,10,16,14,11,18,7,18);
      for(let x=8;x<=16;x+=2)line(x%4?sky:cream,x,9-Math.max(0,x-11),x,18-Math.max(0,x-11));
      line(honey,3,4,9,7,12,7,17,3,20,5,19,12,16,17,11,20,6,20,5,6);
      line(gold,4,4,9,6,12,6,17,2,20,4);line(cream,6,7,7,18);
      line(gold,10,19,15,16,18,11,19,6);rect(gold,4,21,12,1);
      oval(sea,6,7,2);spark(sky,6,7);spark(white,18,4)
    },
    tideClock() {
      rect(bark,5,8,14,13);rect(chestnut,6,8,11,12);rect(ink,9,11,6,8);
      for(const x of [6,16]){rect(oak,x,11,2,8);rect(cream,x,11,1,7)}
      rect(timber,4,19,16,3);rect(honey,5,19,14,1);rect(bark,4,21,16,1);
      line(amber,12,11,12,16);oval(honey,12,17,1,2);put(white,12,16);
      oval(bark,12,8,7);oval(oak,12,8,6);oval(gold,12,8,5);oval(navy,12,8,4);
      line(blue,9,10,11,9,13,10,15,9);line(white,10,6,12,8,14,6);
      dot(cream,12,4,8,8,16,8,12,12);spark(white,7,5)
    },
    glassBeacon() {
      poly(deep,4,21,8,10,16,10,20,21);poly(teal,5,20,9,10,15,10,17,20);
      poly(aqua,6,20,9,10,12,10,10,20);line(white,7,17,9,12);
      line(sea,8,14,16,12);line(blue,7,18,17,15);rect(navy,12,17,2,3);
      rect(slate,7,5,10,7);rect(amber,8,6,8,4);rect(gold,9,6,5,4);rect(cream,10,6,3,3);
      rect(sea,5,10,14,2);rect(ice,5,10,14,1);poly(blue,5,5,12,1,19,5);
      line(sky,6,4,12,1,14,2);rect(navy,4,20,16,2);rect(blue,5,20,12,1);
      line(gold,2,7,5,7);line(cream,18,7,21,7);spark(white,11,7);spark(sky,18,14)
    },
    crownRelic() {
      poly(chestnut,2,7,8,12,12,4,16,12,22,7,19,20,5,20);
      poly(amber,2,6,8,11,12,3,16,11,22,6,18,17,6,17);
      poly(gold,2,6,8,11,12,3,16,11,21,7,18,14,6,14);
      for(const x of [5,19]){
        const s=x<12?1:-1;
        oval(honey,x,6,3);oval(0,x+s,5,2);line(cream,x-s*2,4,x-s*2,7,x,8);
        line(sand,x,11,x+s,15);oval(sea,x+2*s,14,1)
      }
      rect(honey,5,17,15,3);rect(cream,5,17,15,1);rect(amber,6,20,13,1);
      poly(rose,12,8,15,13,12,17,9,13);poly(scarlet,12,9,14,13,10,13);
      dot(cream,11,12,12,11,12,15);spark(white,12,4);spark(gold,18,15)
    },
    coin() {
      oval(chestnut,12,12,9); oval(amber,11,11,9); oval(honey,11,11,8);
      oval(chestnut,11,11,6); oval(amber,11,12,6); oval(honey,11,12,5);
      line(gold,3,12,3,9,5,6,9,3,13,3,17,5); line(cream,4,8,8,4,11,3);
      line(gold,8,17,12,18,16,16,18,12); line(sand,13,20,17,18,20,13);
      poly(chestnut,11,7,12,10,15,12,12,13,11,16,9,13,7,12,9,10);
      poly(gold,11,6,12,9,15,11,12,12,11,15,9,12,7,11,9,9); line(cream,8,11,11,7);
      spark(white,6,6);
    },
    bow() {
      line(mist,2,4,19,21); line(timber,4,19,20,3); line(sand,3,19,18,4);
      poly(steel,15,4,21,2,19,8,17,6); line(ice,15,4,21,2);
      poly(jade,3,18,7,15,7,18,5,21,2,21); line(aqua,2,21,7,16);
      line(chestnut,2,4,7,4,14,7,17,10,19,16,19,21);
      line(oak,3,3,8,3,15,6,18,9,20,15,20,20);
      line(sand,5,3,8,3,13,5,18,10,20,16);
      line(bark,12,6,16,10); line(honey,12,5,17,10); rivet(15,8);
    },
    shield() {
      poly(navy,3,6,12,2,20,6,20,12,17,18,12,21,6,18,3,12);
      poly(steel,3,6,12,2,20,6,19,12,16,17,12,20,7,17,4,12);
      line(ice,3,6,12,2,20,6); line(mist,3,7,4,12,7,17,12,20);
      poly(deep,5,7,12,4,18,7,17,13,12,18,7,14);
      poly(teal,5,7,11,4,11,17,7,14); line(aqua,6,7,10,5);
      poly(amber,12,6,14,10,17,11,14,12,12,16,10,12,7,11,10,10);
      poly(gold,12,6,14,10,11,13,7,11,10,10); dot(white,11,10,10,11,12,9);
    },
    star() {
      poly(amber,12,2,15,8,21,9,16,14,17,21,12,18,5,21,7,14,2,9,9,8);
      poly(gold,12,2,14,9,21,9,15,13,16,19,12,16,6,19,8,13,2,9,9,9);
      poly(honey,12,11,15,9,20,9,15,13,16,19,12,16);
      line(cream,4,9,9,9,12,3); spark(white,10,10);
    },
    flask() {
      poly(deep,8,4,15,4,15,9,20,15,20,19,18,21,5,21,3,19,3,15,8,9);
      poly(ice,9,6,14,6,14,10,19,15,19,19,17,20,5,20,4,18,4,15,9,10);
      poly(jade,7,13,17,13,19,16,18,19,5,19,4,16);
      poly(teal,6,14,15,13,17,16,15,18,6,18,5,16);
      line(aqua,5,16,7,13,17,13); line(white,6,15,10,10);
      rect(bark,7,2,9,4); rect(timber,8,2,7,3); rect(sand,8,2,6,1);
      rect(steel,7,6,9,2); rect(white,7,6,6,1); dot(aqua,8,17,12,15,13,16,16,17);
    },
    portLog(){
      art.map();oval(chestnut,17,15,4);oval(rose,17,14,4);oval(scarlet,17,14,3);
      line(gold,15,14,17,16,19,12)
    },
    quarantineLog(){
      art.book();poly(slate,8,6,18,4,18,14,8,16);
      rect(cream,9,7,8,7);rect(rose,12,8,2,5);rect(rose,10,10,6,2)
    },
    weatherLog(){
      art.book();poly(deep,8,6,18,4,18,14,8,16);
      line(aqua,9,10,12,7,16,7,17,9,15,11,12,11,12,10,14,9);
      line(ice,10,13,14,13,17,11);dot(white,13,9,16,8)
    },
    warehouse() {
      rect(bark,3,7,18,13);rect(oak,4,9,16,9);rect(chestnut,5,13,14,5);
      for(const x of [5,17])rect(honey,x,6,2,13);
      rect(pine,3,4,18,5);rect(teal,4,4,16,4);
      rect(aqua,4,4,16,1);rect(honey,10,9,4,5);rect(ink,11,10,2,2)
    },
    search() {
      for(let j=0;j<6;j++)rect(j<2?slate:honey,13+j,13+j,4,4);
      oval(navy,9,9,8);oval(ice,9,9,7);oval(sea,9,9,5);
      line(sky,6,10,10,6);line(white,6,8,8,6);dot(cream,17,17,18,18)
    },
    monitor() {
      rect(steel,9,16,6,4);rect(ice,6,20,12,1);
      rect(navy,2,4,20,14);rect(mist,3,4,18,1);rect(deep,4,6,16,9);
      line(aqua,4,11,7,11,9,8,12,14,15,8,17,11,19,11);
      rect(gold,17,16,2,1)
    },
    thermometer() {
      rect(ice,8,3,6,14);oval(ice,11,17,5);
      rect(steel,10,4,2,13);rect(red,10,9,2,8);oval(scarlet,11,17,3);
      rect(blush,10,10,1,7);for(let i=0;i<3;i++)rect(cream,15,5+i*3,3,1)
    },
    wind() {
      line(sky,2,9,15,9,17,7,17,5,15,3,13,3,11,5);
      line(ice,3,10,15,10,18,7,18,5,15,2,13,2,10,5);
      line(aqua,6,13,20,13,21,12);line(ice,2,16,13,16,15,18,13,21,10,21,8,19);
      line(sky,3,15,13,15,16,18,15,20)
    },
    gauge() {
      oval(steel,11,12,10);oval(cream,11,12,8);oval(navy,11,12,7);
      for(const [x,y] of [[5,12],[7,8],[11,6],[15,8],[17,12]])rect(ice,x,y,2,2);
      line(red,10,14,15,7,12,14);oval(gold,11,14,2)
    },
    warning() {
      poly(amber,2,19,11,3,13,3,22,19,21,21,2,21);
      poly(gold,3,18,12,4,21,18);rect(ink,11,8,3,6);rect(ink,11,16,3,2)
    },
    check() {
      oval(moss,11,12,10);oval(leaf,11,11,9);
      poly(ice,4,12,7,9,10,12,17,5,20,8,10,18)
    },
    exit() {
      rect(pine,3,3,14,18);rect(mint,4,4,11,16);rect(moss,6,6,7,14);
      poly(pine,9,9,15,9,15,5,23,12,15,19,15,15,9,15);
      poly(aqua,9,10,16,10,16,7,21,12,16,17,16,14,9,14)
    },
    lift() {
      rect(slate,3,2,18,20);rect(aqua,4,3,16,18);rect(deep,6,4,12,16);
      poly(white,8,10,12,5,16,10);poly(gold,8,13,16,13,12,18)
    },
    lock() {
      oval(ice,12,9,7);oval(ink,12,9,4);rect(amber,3,10,18,11);
      rect(gold,4,11,16,7);oval(ink,12,14,2);rect(ink,11,14,3,4)
    },
    jump() {
      rect(steel,4,19,16,2);rect(ice,6,18,12,1);
      poly(aqua,3,11,12,2,21,11,15,11,15,16,9,16,9,11)
    },
    roll() {
      poly(amber,3,15,3,9,6,5,10,3,15,3,20,7,20,10,16,8,13,6,9,7,6,11,6,15);
      poly(gold,14,11,22,8,20,17,18,15,15,19,9,21,4,18,10,18,15,14,16,13);
      oval(cream,11,12,3)
    },
  };

  function knifeBelt(trim,leather){
    poly(ink,2,10,21,10,21,17,17,19,6,19,2,17);
    poly(leather,2,10,21,10,21,16,17,18,6,18,2,16);
    rect(trim,2,10,20,2);line(trim,3,16,7,17,16,17,20,16);
    for(let x=4;x<=20;x+=3)dot(cream,x,10);
    rivet(3,14);rivet(20,14)
  }
  function strapKnife(x,y,poison){
    poly(ink,x,y,x+3,y+6,x+2,14,x-2,14,x-3,y+6);
    poly(poison?moss:steel,x,y+1,x+2,y+6,x+1,13,x-1,13,x-2,y+6);
    poly(poison?lime:ice,x,y+1,x,y+8,x-2,y+6);
    line(poison?mint:white,x,y+2,x-1,y+6);
    rect(ink,x-2,13,5,8);rect(rose,x-1,15,3,5);
    rect(amber,x-2,13,5,2);rect(gold,x-2,13,4,1);
    rect(scarlet,x-1,16,1,3);rect(mist,x-1,20,3,1)
  }
  const accessoryArt={
    hunterRing(){
      oval(bark,11,14,9,8);oval(chestnut,11,13,9,8);oval(oak,11,12,9,7);
      oval(bark,11,13,6);oval(0,11,14,5,4);line(cream,4,10,8,7,13,7);
      poly(pine,9,5,17,2,21,6,16,13,10,11);line(honey,10,5,17,3,20,6,16,12,10,11,10,5);
      poly(teal,12,6,17,4,19,6,15,10,12,9);line(aqua,12,6,16,5,15,9);spark(white,16,5)
    },
    climbClip(){
      for(const [c,x,y] of [[navy,0,1],[amber,0,0],[honey,-1,-1]]){
        line(c,6+x,12+y,13+x,4+y,18+x,4+y,21+x,7+y,20+x,12+y,12+x,20+y,6+x,20+y,3+x,17+y,3+x,14+y,6+x,12+y);
        line(c,6+x,13+y,14+x,5+y,18+x,5+y,20+x,7+y,19+x,12+y,12+x,19+y,6+x,19+y,4+x,17+y,4+x,14+y,6+x,13+y)
      }
      poly(slate,4,11,10,5,14,9,8,15);line(ice,5,11,10,6,11,7,6,12);line(steel,8,13,12,9);
      rivet(5,14);line(cream,17,4,19,6,19,8)
    },
    rescueWhistle(){
      line(amber,6,16,2,17,2,20,6,21,9,18);
      poly(rose,4,11,18,4,22,9,11,19);poly(red,5,10,18,3,21,6,12,14);
      line(blush,7,10,18,4);line(ink,13,7,15,10,13,11,11,8);
      oval(rose,8,14,6);oval(scarlet,8,13,6);oval(blush,8,13,4);oval(red,8,13,3);
      rect(white,5,12,7,2);rect(white,8,10,1,6);line(cream,16,9,20,7)
    },
    captainTassel(){
      line(amber,11,9,7,5,9,2,14,2,16,5,13,9);line(cream,8,5,10,3,13,3);
      poly(rose,10,9,14,9,17,15,21,19,13,21,8,19,3,19,7,15);
      poly(scarlet,10,11,13,10,15,16,19,18,13,20,9,18,6,18);
      line(blush,10,12,9,16,7,17);line(rose,12,12,13,17,15,19);line(red,11,13,11,17);
      oval(amber,12,9,4,3);rect(gold,8,8,8,2);rivet(12,9);spark(white,9,7)
    },
    pocketHeater(){
      oval(bark,12,13,9,8);rect(chestnut,3,7,18,10);rect(timber,4,6,15,10);oval(oak,11,14,7,6);
      rect(bark,3,8,18,2);rect(honey,4,8,16,1);rect(amber,4,4,16,4);rect(sand,5,3,14,3);
      for(const x of [7,11,15])rect(bark,x,4,2,3);
      poly(rose,7,16,8,12,10,14,12,10,16,15,15,18,10,19);
      poly(red,8,15,10,16,12,12,15,16,13,18,10,18);oval(gold,11,16,1,2);line(cream,5,11,5,14)
    },
    frostPupil(){
      poly(deep,1,12,6,7,10,6,12,1,14,6,18,7,22,12,17,17,14,18,12,22,10,18,6,17);
      poly(ice,2,12,8,7,15,7,21,12,15,16,8,16);oval(sea,12,12,6);oval(sky,12,11,5);
      poly(deep,12,6,14,12,12,16,10,12);spark(white,10,9,2);spark(sky,19,5);spark(ice,6,18)
    },
    slowWatch(){
      oval(steel,13,4,3);oval(0,13,4,1);oval(navy,11,14,9,8);oval(mist,11,13,9,8);
      oval(slate,11,13,7);oval(cream,11,13,6);dot(ink,11,8,6,13,11,18,16,13);
      line(navy,11,9,11,13,8,15);line(scarlet,11,13,15,14);rivet(11,13);
      line(steel,17,8,14,10,15,12,13,12);spark(white,5,7)
    },
    nursePin(){
      for(const s of [-1,1]){
        for(let i=0;i<3;i++)line(i===0?mist:white,12+s*5,9+i*3,12+s*(10-i*2),6+i*3,12+s*(9-i*2),9+i*3,12+s*5,12+i*3)
      }
      oval(amber,12,12,7);oval(gold,12,11,7);oval(white,12,11,6);
      rect(scarlet,10,6,4,10);rect(scarlet,7,9,10,4);rect(blush,10,7,1,3);spark(white,16,6)
    },
    boatTicket(){
      rect(bark,2,6,20,14);rect(cream,2,5,20,13);rect(teal,2,5,20,3);rect(jade,2,16,20,2);
      oval(0,2,12,1,2);oval(0,21,12,1,2);
      for(let y=6;y<18;y+=3)rect(timber,15,y,1,2);
      line(deep,5,13,13,13,11,15,7,15,5,13);rect(blue,7,11,5,2);rect(deep,8,9,2,2);
      rect(red,17,9,2,4);rect(rose,17,14,2,1);line(aqua,3,6,14,6)
    },
    beaconLens(){
      line(honey,17,13,21,16,20,20,17,22,13,21);dot(cream,20,16,18,19,15,22);
      oval(bark,10,12,9);oval(honey,10,11,9);oval(cream,10,10,8);oval(deep,10,11,7);
      oval(sea,10,11,6);oval(blue,10,10,5);line(sky,5,11,11,5,14,6,6,14);line(ice,9,15,15,9);
      rect(honey,17,13,3,3);spark(white,7,8,2)
    },
    sampleVial(){
      rect(steel,7,5,10,12);oval(mist,12,17,5);rect(ice,8,6,8,12);oval(ice,12,17,4);
      oval(moss,12,17,3);rect(leaf,9,10,6,8);rect(lime,9,10,6,2);dot(mint,10,15,12,13,13,18);
      rect(chestnut,8,2,8,4);rect(oak,9,2,6,2);rect(navy,6,5,12,3);rect(honey,6,5,12,1);
      rect(white,8,8,1,8);line(rose,16,6,20,10,20,14);rect(red,18,12,4,4);dot(cream,19,13,20,14)
    },
    brokenCuffs(){
      oval(navy,13,10,9);oval(steel,13,10,8);oval(slate,13,11,6);oval(0,13,11,5);
      poly(0,1,5,9,7,9,11,6,14,1,14);line(ice,8,5,12,3,16,4);line(mist,20,10,18,14);
      rect(ink,5,13,9,6);rect(steel,6,13,7,4);rect(honey,8,14,2,2);
      line(slate,7,18,5,21,2,19,3,17,5,18);line(ice,7,18,4,20);spark(red,5,9,2)
    },
    knifeBadge(){
      poly(bark,4,6,19,3,21,17,14,21,5,19);poly(timber,5,7,18,5,20,16,13,19,6,18);
      for(const x of [8,14]){
        rect(navy,x,3,3,8);rect(mist,x-1,7,6,2);
        poly(steel,x,9,x+3,9,x+3,14,x+1,18,x,15);line(white,x,9,x+1,15);rect(amber,x,4,3,1)
      }
      line(chestnut,5,14,19,12,19,14,5,16);rivet(12,14)
    },
    dialLaces(){
      for(let i=0;i<3;i++){
        const y=3+i*6;
        rect(ink,2,y,4,4);rect(steel,3,y,2,3);rect(ink,18,y,4,4);rect(steel,19,y,2,3);
        line(teal,4,y+1,19,y+5);line(aqua,4,y+2,19,y+6);line(jade,19,y+1,4,y+5)
      }
      oval(navy,12,12,6);oval(steel,12,11,5);oval(ink,12,11,4);oval(teal,12,11,3);
      line(white,12,11,14,8);line(mist,8,10,10,7)
    },
    runShoes(){
      poly(navy,5,6,13,5,15,11,21,15,22,20,4,20,3,16);
      poly(teal,5,7,10,9,13,6,14,12,20,15,20,17,5,17);
      line(ice,4,18,21,18);line(mist,4,19,21,19);line(cream,11,10,14,9);line(white,13,13,16,12);
      poly(honey,1,3,10,8,10,14,6,13,3,10,6,10,2,7,5,7);line(gold,2,4,9,8,9,11);spark(white,18,6)
    },
    dialRunShoes(){
      accessoryArt.runShoes();
      line(gold,2,3,8,5,10,8);line(cream,2,3,6,5);line(gold,3,8,8,11);
      line(deep,6,15,13,15,16,13,20,16);line(aqua,6,16,13,16,17,14);
      line(gold,4,18,21,18);line(cream,15,11,16,10);
      oval(ink,10,10,5);oval(honey,10,10,4);oval(navy,10,10,3);oval(teal,10,10,2);
      line(cream,7,8,9,7,11,7);line(white,10,10,12,8);spark(aqua,19,4)
    },
    toxinBelt(){
      knifeBelt(oak,bark);
      poly(pine,4,14,19,1,14,14,9,17);
      poly(leaf,5,13,19,1,12,14,9,16);poly(mint,5,13,19,1,9,14);
      line(lime,16,8,15,12,14,12,14,15);oval(lime,15,17,1);dot(mint,14,14,15,16);
      poly(ink,2,19,6,14,9,17,5,21,2,21);line(scarlet,3,20,7,16);
      line(amber,4,12,11,19);line(gold,4,11,11,18);
      oval(leaf,19,8,1);dot(mint,19,7,16,20);spark(lime,6,5)
    },
    knifeStrap(){
      knifeBelt(timber,chestnut);
      for(const x of [6,12,18])strapKnife(x,x===12?1:4,false);
      rect(bark,3,10,18,3);rect(oak,3,10,18,1);rivet(9,11);rivet(15,11)
    },
    knifeMaster(){
      for(const s of [-1,1]){
        poly(navy,12,15,12+s*7,12,12+s*10,4,12+s*3,8);
        poly(sky,12,15,12+s*6,12,12+s*10,4,12+s*4,9);
        line(white,12+s*10,4,12+s*4,10,12+s*3,13);
        poly(rose,12,16,12+s*8,14,12+s*9,21,12+s*4,19,12+s*3,22);
        line(scarlet,12+s*4,17,12+s*7,19)
      }
      poly(amber,8,11,12,1,16,11,12,16);poly(gold,9,11,12,1,15,11,12,15);
      poly(white,9,11,12,2,12,12);
      poly(ink,2,10,12,14,21,10,21,15,12,19,2,15);
      line(red,2,11,12,15,21,11);line(scarlet,2,12,12,16,21,12);line(honey,2,15,12,18,21,15);
      poly(gold,8,15,12,11,16,15,12,19);oval(rose,12,15,2);dot(blush,11,14,12,14);spark(white,6,4)
    },
    lethalBelt(){
      knifeBelt(0x9564ec,0x47366e);
      strapKnife(4,2,true);strapKnife(19,2,true);
      rect(ink,7,5,10,14);oval(ink,12,17,5);rect(ice,8,7,8,11);oval(mist,12,17,4);
      oval(moss,12,17,3);rect(leaf,9,11,6,7);rect(lime,9,11,6,2);dot(mint,10,15,13,14,12,18);
      rect(oak,9,2,6,3);rect(navy,7,5,10,3);rect(honey,7,5,10,1);rect(white,8,8,1,8);
      line(rose,14,6,17,9);oval(rose,17,10,2);oval(scarlet,17,9,2);dot(cream,16,8,17,9)
    },
    luxPendant(){
      line(amber,3,3,7,8,12,11,17,8,21,3);line(cream,3,2,7,7,12,10,17,7,21,2);
      poly(amber,12,6,19,14,12,22,5,14);poly(gold,12,6,18,14,12,21,6,14);
      poly(0x604096,12,9,16,14,12,19,8,14);poly(0xb488ff,12,9,16,14,12,14,10,16,8,14);
      line(0xf2c7ff,9,14,12,10,12,15);spark(white,10,12,2);spark(gold,19,9)
    },
    goldElixir(){
      const garnet=0x66102d,ruby=0xb80f36,vermilion=0xef224a,coral=0xff6178,pearl=0xffc2c5;
      oval(garnet,12,11,8);oval(ruby,12,10,8,7);oval(vermilion,11,9,6);
      poly(coral,6,8,9,4,14,4,10,8);poly(ruby,13,4,18,7,19,11,15,9);
      line(garnet,11,10,12,9,14,10,14,12,12,14,9,14,7,12,7,9,10,6,14,6,17,9,17,13,15,16);
      line(pearl,11,10,12,10,13,11,12,12,10,12,8,10,9,8,11,7,14,7,16,9);
      line(coral,16,9,16,13,13,16,9,16,6,13);spark(white,8,6);
      line(amber,7,16,8,19,11,20,15,20,17,18,17,16);
      line(gold,7,16,9,18,15,19,17,16);dot(cream,7,16,8,17,16,17,17,16)
    },
    mageSeal(){
      poly(0x47366e,5,11,18,11,19,22,12,19,5,22);
      oval(chestnut,12,10,9);oval(honey,12,9,8);oval(0x553385,12,9,7);oval(0x9564ec,12,9,6);
      oval(cream,11,9,5);oval(0x9564ec,13,7,4);spark(sky,14,8,2);dot(white,7,6,8,12,16,12);
      line(gold,6,17,6,20,11,18);line(amber,17,17,17,20,13,18)
    }
  };
  art.accessoryBench=()=>{
    rect(bark,3,12,18,10);rect(0,9,15,6,7);rect(oak,2,12,20,3);rect(sand,2,12,20,1);
    rect(jade,6,11,12,1);for(const x of [4,16]){rect(timber,x,16,4,4);rect(honey,x+1,17,2,1)}
    oval(gold,6,7,4);oval(sky,6,7,3);spark(white,5,6);line(steel,19,11,20,4,16,3);
    poly(teal,11,7,13,3,16,3,18,7);rect(gold,11,7,8,1);rect(cream,13,8,4,1)
  };
  art.accessory=()=>{oval(mist,12,13,8);oval(0,12,13,6);poly(ice,8,5,12,2,16,5,12,9);spark(sky,18,7)};
  for(const [k,paint] of Object.entries(accessoryArt)){
    art[k]=paint;
    // Stamp a miniature of the actual piece onto its rolled blueprint.
    art[k+'Plan']=()=>{
      art.planSheet();
      const paper=grid;
      grid=new Uint32Array(n*n);
      paint();
      const emblem=grid;
      grid=paper;
      rect(deep,7,8,12,10);
      for(let y=0;y<11;y++)for(let x=0;x<11;x++){
        const i=(y*2+1)*n+x*2+1;
        const c=emblem[i]||emblem[i+1]||emblem[i+n]||emblem[i+n+1];
        if(c)put(c,x+8,y+8)
      }
    }
  }
  const cache = new Map();
  function url(key) {
    if(typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(art,key)) key='stone';
    if(cache.has(key)) return cache.get(key);
    grid = new Uint32Array(n*n);
    art[key]();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d'), img=ctx.createImageData(n,n);
    for(let i=0;i<grid.length;i++) {
      const x=i%n;
      let c=grid[i];
      if(!c && ((x>0&&grid[i-1])||(x<n-1&&grid[i+1])||grid[i-n]||grid[i+n])) c=ink;
      if(c) img.data.set([c>>16,(c>>8)&255,c&255,255],i*4);
    }
    ctx.putImageData(img,0,0);
    const uri=canvas.toDataURL('image/png');
    cache.set(key,uri);
    return uri;
  }
  // One pennant for a tracked destination on the terrain and both map scales.
  function flag(box,x,y,scale=1){
    const rect=(u,v,w,h,c)=>box(x+u*scale,y+v*scale,w*scale,h*scale,c);
    rect(-1,-12,3,13,'#252137');rect(0,-11,1,11,'#ffe9b0');
    rect(1,-11,9,7,'#252137');rect(1,-10,7,5,'#ef5141');
    rect(1,-10,6,1,'#ff9d56');rect(7,-8,3,1,'#252137');
    rect(3,-9,2,3,'#fff6cc');rect(2,-8,4,1,'#fff6cc');
    rect(-1,-13,3,2,'#ffcd5c')
  }
  window.Icons=Object.freeze({url,flag});
})();
