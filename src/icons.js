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
  const art = {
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
    spore(){ packet(true); },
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
    ship() {
      rect(bark,11,2,2,16); line(oak,11,2,11,15);
      poly(scarlet,12,2,17,3,12,5); line(red,12,2,15,2); dot(white,13,3);
      poly(mist,10,4,9,14,2,14,6,11);
      poly(white,10,5,8,12,4,13,7,10);
      line(scarlet,4,12,9,11); dot(red,6,11,8,11);
      poly(rose,13,5,18,9,21,14,13,14);
      poly(scarlet,13,5,17,9,20,13,13,13);
      poly(white,13,8,17,9,19,12,13,11); line(blush,13,6,15,8);
      poly(bark,2,16,9,17,21,15,18,20,6,20);
      line(oak,2,16,9,17,21,15); line(timber,5,18,16,18,19,17);
      dot(cream,7,18,11,18,16,17);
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
    blueprint() {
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
    fish() {
      poly(deep,2,13,6,8,11,6,16,8,21,5,20,10,21,15,16,13,13,17,6,18,2,16);
      poly(blue,2,13,6,9,12,7,16,10,21,6,19,10,20,14,16,12,10,16,4,16);
      poly(mist,3,16,10,13,16,12,12,16,7,17);
      line(ice,4,16,10,14,13,14); line(sky,3,12,7,9,12,8);
      poly(scarlet,7,8,8,5,13,4,14,7); line(blush,8,6,12,4);
      poly(red,10,14,14,13,12,17,10,17); line(cream,10,14,12,14);
      line(ink,9,10,10,12,8,15); rect(ice,4,11,4,4); rect(ink,5,12,2,2); put(white,5,12);
      dot(aqua,12,10,14,11,19,9); put(rose,3,15);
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
  };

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
  window.Icons=Object.freeze({url});
})();
