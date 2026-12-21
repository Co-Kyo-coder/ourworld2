// Local, layered 2D portraits. All attachment coordinates for Youba are in original PNG pixels.
window.Portraits=(()=>{
  'use strict';
  const {sin,cos,PI,min,max}=Math, TAU=2*PI;
  const states={idle:'呼吸',hit:'受击',hp:'低生命',energy:'低体力',mana:'低魔力'};
  function vitals(p,manaMax){
    return {hp:p.hp<=.3*p.maxHp,energy:p.energy<=30,mana:p.mana<=.3*manaMax,hurt:p.hurt||0}
  }

  // Cut once, keeping a small overlap inside each joint. The hands and plait tips
  // inherit their parent's transform, then rotate around their own sockets.
  const masks={
    legs:[233,1040,450,920,615,818,698,930,700,1100,1010,1210,1010,1448,215,1448],
    tail:[545,742,620,744,796,847,750,1130,705,1128,686,978,646,915,615,854,555,837],
    skirt:[338,757,559,743,620,786,648,878,624,945,547,1021,381,1130,312,1145,329,967],
    upperL:[167,353,228,307,316,353,398,358,429,394,454,435,424,485,380,527,295,459,194,425],
    foreL:[67,360,144,215,278,153,319,218,328,257,264,317,237,357,192,394],
    fist:[240,221,238,110,341,102,360,140,363,159,386,165,390,204,370,225,363,257,340,274,294,271,267,251],
    upperR:[554,463,594,438,628,437,658,425,720,437,804,678,763,726,708,746,654,713,649,610,626,609,602,616,575,585],
    foreR:[652,636,736,595,774,682,812,729,848,805,792,857,686,845,680,722],
    palm:[721,758,745,706,828,694,960,560,1033,644,983,764,830,862,757,829,712,808],
    torso:[441,391,457,400,468,416,475,420,479,433,502,456,505,471,518,462,542,456,583,424,596,436,609,441,578,483,577,517,596,584,607,606,640,599,650,618,615,721,595,764,552,806,428,831,342,709,272,658,300,548,378,523,419,481,440,439],
    braidL:[329,303,366,253,377,236,410,223,416,268,427,309,399,360,332,352],
    braidR:[629,239,690,207,771,283,733,355,672,364,636,304],
    head:[345,94,720,70,746,200,715,235,662,235,641,253,645,293,658,372,634,445,578,490,440,490,420,390,410,310,406,248,374,243,362,224,387,202,384,168,363,159,357,133]
  };
  function split(image,faces){
    const layers={};
    for(const [name,points] of Object.entries(masks)){
      const xs=points.filter((_,i)=>!(i%2)),ys=points.filter((_,i)=>i%2);
      const x=min(...xs),y=min(...ys),c=document.createElement('canvas');
      c.width=max(...xs)-x;c.height=max(...ys)-y;
      const ctx=c.getContext('2d');ctx.translate(-x,-y);ctx.beginPath();
      for(let i=0;i<xs.length;i++)ctx.lineTo(xs[i],ys[i]);
      ctx.closePath();ctx.clip();
      // Only the head owns the jaw outline. Follow the edge inside the collar and side locks.
      if(name==='head')ctx.clip(new Path2D('M320 65 H760 V395 L640 395 C630 427 613 453 582 477 Q612 430 610 377 C601 412 575 435 543 456 Q539 459 532 456 Q469 431 456 385 Q459 443 487 470 Q431 434 428 387 L419 356 403 330 320 350Z'));
      if(name==='upperR')ctx.clip(new Path2D('M550 460 L604 443 Q627 438 651 440 L810 415 V750 H550Z'));
      ctx.drawImage(image,0,0);
      // Fill the cloth and shoulder that the tips of the moving locks used to cover.
      if(name==='torso'){
        shape(ctx,'M445 422 L458 416 Q476 461 489 472 Q457 458 445 422','#711b1c');
        shape(ctx,'M455 442 Q467 462 487 470 Q467 465 455 442','#a12b28');
        shape(ctx,'M576 484 L597 443 608 443 Q588 461 576 484','#8f2224');
        shape(ctx,'M577 484 Q592 457 607 443','#2d1619',2)
      }
      if(name==='upperR'){
        shape(ctx,'M575 489 Q597 430 635 444 Q613 462 604 487 Q590 486 575 489','#fbdbc8');
        shape(ctx,'M578 482 Q587 455 606 444 Q623 440 637 443 Q611 444 601 477 Q603 458 608 451Z','#eab8a5');
        shape(ctx,'M576 490 Q587 460 606 444 Q622 441 637 442 M601 493 Q603 453 627 444','#2b1b18',2)
      }
      layers[name]={c,x,y}
    }
    function layer(name,x,y,w,h,paint){
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const ctx=c.getContext('2d');ctx.translate(-x,-y);paint(ctx);
      layers[name]={c,x,y}
    }
    // Extend the neck under the moving head, with the gold piping fixed to the garment.
    layer('neck',467,377,122,108,c=>{
      const neck='M477 379 L577 380 Q573 408 585 426 C565 443 553 455 538 458 Q512 459 504 479 C500 438 478 443 471 422 Q479 405 477 379Z';
      const shade=c.createLinearGradient(502,412,498,464);
      shade.addColorStop(0,'#793c33');shade.addColorStop(.57,'#b96551');shade.addColorStop(1,'#ebad91');
      shape(c,neck,shade);shape(c,neck,'#26191b',2);
      shape(c,'M477 412 Q505 432 562 427 Q544 446 519 454 Q502 432 474 423Z','#70332b6b');
      const trim='M474 422 C477 438 502 438 503 480 Q512 460 539 458 Q550 457 584 426';
      shape(c,trim,'#25171a',5);shape(c,trim,'#a97a40',2.6)
    });
    layer('skirtTear',436,889,152,136,c=>rip(c,512,957,-.62,.98));
    layer('shirtTear',335,516,277,269,c=>{
      rip(c,517,722,-.42,.87);rip(c,380,564,-.85,.54);rip(c,544,686,-.5,.52)
    });
    layer('scratchL',250,367,120,82,c=>scrape(c,310,408,.28,.91));
    layer('scratchFore',151,250,96,94,c=>scrape(c,199,297,-.73,.80));
    layer('scratchR',608,468,116,122,c=>scrape(c,666,529,-.84,1.04));
    layer('scratchFace',460,383,60,42,c=>scrape(c,490,404,-.48,.49));
    layer('blush',447,375,180,53,c=>{
      c.clip(new Path2D('M458 376 Q465 413 537 453 Q601 414 607 369Z'));
      c.translate(537,430);cheeks(c)
    });
    layer('steam',460,380,154,100,c=>{
      glow(c,537,430,74,39,'#ffffffef');glow(c,557,419,52,36,'#f2ffffda')
    });
    // Register features independently. Never replace the jaw, fringe, nose or face outline.
    function feature(name,tile,x,y,w,h,clip){
      layer(name,x,y,w,h,c=>{
        c.clip(new Path2D(clip));
        c.imageSmoothingQuality='high';
        c.drawImage(faces,(tile%2)*320,tile>1?320:0,320,320,434,307,194,163)
      })
    }
    for(const [id,tile] of [['pant',1],['wince',3]]){
      feature(id+'Mouth',tile,514,422,46,23,'M514 425 Q535 419 560 425 L554 439 Q535 450 519 439Z')
    }
    // The impact tile has its own brows. Sample only its lashes, filling the
    // open eye below the original brow with the colour of the upper lid.
    function closedEye(side,x,y,opening,lash){
      layer('shut'+side,x,y,68,38,c=>{
        c.clip(new Path2D(opening));
        const skin=c.createLinearGradient(x,y,x,y+32);
        skin.addColorStop(0,'#efbda5');skin.addColorStop(.85,'#ffe2d1');
        c.fillStyle=skin;c.fillRect(x,y,68,38);
        c.clip(new Path2D(lash));
        c.imageSmoothingQuality='high';
        c.drawImage(faces,320,320,320,320,434,307,194,163)
      })
    }
    closedEye('L',456,361,'M457 367 Q483 361 523 371 L521 387 Q469 408 457 367',
      'M459 378 Q481 376 501 378 L521 384 L519 390 462 388Z');
    closedEye('R',550,353,'M553 368 Q582 359 606 357 Q605 391 553 383Z',
      'M554 380 Q575 371 605 370 L602 381 554 385Z');
    // Sample the existing irises inside the original lash lines. Only the exposed
    // sclera and the smaller, inward-facing iris are part of the mana layer.
    function iris(side,x,y,opening,dx){
      layer('dizzy'+side,x-20,y-10,40,28,c=>{
        c.clip(new Path2D(opening));
        const white=c.createLinearGradient(x,y-6,x,y+8);
        white.addColorStop(0,'#ded9dc');white.addColorStop(.67,'#fffefe');white.addColorStop(1,'#f6f4f4');
        c.fillStyle=white;c.fillRect(x-20,y-10,40,28);
        c.translate(x+dx,y-(side==='L'?1:0));c.scale(.56,.56);c.translate(-x,-y);
        c.clip(new Path2D(side==='L'?'M472 364 H505 V375 C499 391 473 390 472 371Z':
          'M564 367 L593 356 C594 374 575 385 564 372Z'));
        c.imageSmoothingQuality='high';c.drawImage(image,x-17,y-10,34,25,x-17,y-10,34,25)
      })
    }
    iris('L',488,374,'M467 371 Q486 372 504 375 L506 379 C498 388 475 394 467 371Z',5);
    iris('R',578,366,'M564 371 Q577 366 594 360.5 L595 367 Q584 382 568 377.5 L565 375Z',-3.6);
    // Relax the inner ends without moving the lids. The fringe covers most of the far brow.
    layer('dizzyBrows',481,346,83,22,c=>{
      const skin=c.createLinearGradient(496,347,496,366);
      skin.addColorStop(0,'#ffe1d1');skin.addColorStop(.52,'#ffe6d7');skin.addColorStop(1,'#ffdecc');
      shape(c,'M482 353 L487 349 Q509 346 524 353 Q536 370 513 367 Q503 359 482 353',skin);
      glow(c,514,358,14,6,'#d27b5770');
      const brow=c.createLinearGradient(482,354,521,351);
      brow.addColorStop(0,'#3e241e45');brow.addColorStop(.6,'#231c1b');brow.addColorStop(1,'#201b1aed');
      shape(c,'M482 354 C496 353 502 351 512 350 Q519 349 521 353 C511 352 500 355 482 354',brow);
      shape(c,'M550 357 Q556 358.2 562 358.7 L560 361.5 Q553 362 550 357','#efbaa3')
    });
    for(const id of ['grit','dizzy'])layer(id+'Mouth',512,420,50,27,c=>{
      c.translate(537,431);
      const skin=c.createLinearGradient(0,-9,0,11);
      skin.addColorStop(0,'#fcddcb');skin.addColorStop(1,'#fddfce');
      shape(c,'M-23 -7 Q-3 -10 23 -7 L20 4 Q0 18 -21 4Z',skin);
      if(id==='grit'){
        // A single band of clenched teeth. The two corners sit at different heights.
        const teeth='M-20 2 C-19.7 -2.6 -15 -3.3 -8 -2.6 C.5 -1.7 3 -2 9 -4.6 C14 -6.8 20 -6.2 20 -3 C20 1.1 13 1.5 7 1.6 C1 1.6 -2 1.3 -7 3.6 C-14.4 7.3 -20 7.1 -20 2Z';
        glow(c,-1,6,15,3,'#c7765b63');
        shape(c,teeth,'#fffefa');
        shape(c,'M-19.4 1 Q-17 -3 -9 -2.5 C4 -.7 6 -4 14 -5.3 Q9 -3.2 4 -2 C-4 .4 -15 -3 -19.4 1','#ede1db');
        shape(c,teeth,'#392322',1.3)
      }else{
        // Uneven upper lip, with a small wedge of lower teeth visible on the left.
        const lips='M-13 .5 Q-11 -5 -7.4 -2.5 C-5 -1 -4.5 1.6 -2 -.1 C.4 -1.5 .4 -4.2 4 -4 Q9 -4 13 -5.1 C12 -2.2 8.4 2.6 5 5 Q2 6.2 -2 4 L-9 2.3 Q-12.3 2.2 -13 .5Z';
        glow(c,1,8,9,2.7,'#c275607d');
        shape(c,lips,'#38181b');
        c.save();c.clip(new Path2D(lips));
        shape(c,'M-4 4 C1 3 4 -3 11 -2 L5 7Z','#d17a72');
        shape(c,'M-13 1 Q-11 -2.9 -9 -2 Q-6 2.7 -2 1.9 Q2 2.7 7 1.3 L5 6 -12 5Z','#fff8ef');
        c.restore();
        shape(c,lips,'#2d191b',1.35)
      }
    });
    return layers
  }
  function pivot(c,x,y,angle,sx=1,sy=1){
    c.translate(x,y);c.rotate(angle);c.scale(sx,sy);c.translate(-x,-y)
  }
  function shape(c,d,color,width=0){
    const path=new Path2D(d);
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke(path)}
    else{c.fillStyle=color;c.fill(path)}
  }
  function glow(c,x,y,w,h,color){
    c.save();c.translate(x,y);c.scale(w,h);
    const grad=c.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,color);grad.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=grad;c.fillRect(-1,-1,2,2);c.restore()
  }
  function scrape(c,x,y,a,s){
    c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);
    glow(c,0,0,52,28,'#cb423594');
    shape(c,'M-45 4 L-20 -3 -24 -6 17 -7 39 -4 4 0 -9 5 -18 2 Z M-20 13 L14 6 26 9 -2 12 Z M-9 -13 L19 -16 6 -12Z','#9b312b');
    shape(c,'M-35 8 L4 1 M-20 17 L8 13 M13 -10 L30 -8','#ffe4cb',2);
    shape(c,'M-41 -8 l10 -3 M28 3 l7 -2 M-27 10 l7 -1 M6 17 l7 -3','#6e2424',2.5);c.restore()
  }
  function rip(c,x,y,a,s){
    c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);
    shape(c,'M-75 7 L-29 -8 -40 -18 -5 -10 49 -14 21 -6 80 -8 27 5 33 13 5 7 -27 17 -18 7Z','#591920');
    shape(c,'M-66 6 L-21 -5 -28 -12 -4 -6 33 -11 17 -4 64 -6 15 4 23 9 -4 5 -21 12 -13 5Z','#211922');
    shape(c,'M-66 9 L-13 5 -21 15 -4 6 28 12 16 5 66 -4 M-22 -5 L-12 6 M17 -4 L10 6 M-44 12 l-10 7 M-1 13 l-19 12','#fa927e',2.8);
    shape(c,'M-40 16 l-32 10 M16 18 l41 -9 M-30 -20 l26 2','#791f29',3);c.restore()
  }
  function vapor(c,phase){
    for(let i=0;i<3;i++){
      const t=(phase/TAU+i*.09)%1;
      if(t>.68)continue;
      c.save();c.globalAlpha*=sin(t*PI/.68)*.88;
      c.translate(8+t*185,7+sin(t*5)*19-t*t*161+i*9);c.rotate(-t*.7);
      const r=10+t*81;
      glow(c,0,0,r*1.9,r,'#fffffffc');glow(c,r*.62,-r*.36,r,r*.88,'#f2ffffca');
      c.restore()
    }
  }
  function cheeks(c){
    for(const x of [-51,51]){
      glow(c,x,-29,40,24,'#fd3645e8');
      for(let i=-2;i<=2;i++)shape(c,'M'+(x+i*6)+' -33 l-4 9','#ba3034ac',1.5)
    }
    glow(c,0,-21,32,19,'#ff534194')
  }
  // Eyelids and irises follow the face, without changing the head pose.
  function eyes(c,time,closed){
    for(const side of [-1,1]){
      c.save();c.translate(side*45,side===1?-60:-52);c.scale(side,1);
      c.rotate(-.20);
      shape(c,'M-28 -9 Q-2 -14 30 -12 L30 -2 Q27 20 -23 12Z',side===1?'#ffe4d4':'#ffdecb');
      c.save();c.translate(0,3*closed);c.scale(1,max(.001,1-closed));
      const lid=new Path2D('M-24 1 Q-7 -4 26 -5 C23 10 2 16 -24 1');
      c.clip(lid);c.fillStyle='#fffefa';c.fillRect(-26,-9,56,25);
      c.beginPath();c.arc(3+2*sin(time*3),-14+1.7*sin(time*2.6),16,0,TAU);
      c.fillStyle='#56484a';c.fill();c.lineWidth=2.5;c.strokeStyle='#261e21';c.stroke();
      c.restore();
      if(closed>.55)shape(c,'M-26 1 Q-8 7 29 -4 L36 -8 Q19 10 -20 5Z M16 1l14 -1 -11 6Z','#24171d');
      else{
        shape(c,'M-26 2 Q-9 -7 19 -8 L34 -12 25 -4 32 -4 22 -1 Q-6 -3 -26 2','#24171d');
        shape(c,'M-19 5 Q3 18 21 3','#925849',1.2)
      }
      c.restore()
    }
  }
  // Both the game and Cubism exporter sample this same joint hierarchy.
  function pose(c,m,draw){
    const {breath:b,sway,hit,phase,hp=0,energy=0,mana=0,blink}=m;
    const lift=b*(energy?16:9),lean=.011*sway+.05*hit;
    draw('legs');
    c.save();pivot(c,589,779,-.036*sin(phase-.9)-hit*.072);draw('tail');c.restore();
    c.save();pivot(c,499,866,lean*.23);draw('skirt');
    draw('skirtTear',hp);c.restore();

    c.save();pivot(c,499,794,lean,1+b*.008,1+lift/365);
    c.save();pivot(c,424,434,.019*sin(phase-.5)+hit*.056);
    draw('upperL');draw('scratchL',hp);
    pivot(c,197,330,.034*cos(phase)-hit*.093);draw('foreL');
    draw('scratchFore',hp);
    pivot(c,286,231,.031*sin(phase-.7));draw('fist');c.restore();

    c.save();pivot(c,605,492,-.023*sin(phase-.3)-hit*.048);
    draw('upperR');draw('scratchR',hp);
    pivot(c,716,680,.04*sin(phase-.76)+hit*.084);draw('foreR');
    pivot(c,765,779,.047*sin(phase-1.1)+hit*.07);draw('palm');c.restore();

    draw('torso');draw('neck');
    draw('shirtTear',hp);
    c.save();c.translate(0,-7+lift*.13+hit*2);
    pivot(c,528,443,.019*sin(phase-.55)+.017*sway-.078*hit,1,1-lift/415);
    for(const side of [-1,1]){
      c.save();pivot(c,side<0?392:663,238,.094*sin(phase-1.16+side*.22)+.092*sway+.32*hit);
      draw(side<0?'braidL':'braidR');c.restore()
    }
    draw('head');
    draw('blush',energy);draw('scratchFace',hp);
    draw('gritMouth',hp*(1-energy));draw('dizzyMouth',mana*(1-energy));
    draw('dizzyBrows',mana);draw('dizzyL',mana);draw('dizzyR',mana);
    // Switch the lash silhouette as a unit so two lash lines never cross-fade.
    const closed=Number(blink>=.45||hit>=.16);
    draw('shutL',closed);draw('shutR',closed);
    c.save();pivot(c,537,431,0,1,1+.14*b);draw('pantMouth',energy);c.restore();
    draw('winceMouth',min(1,hit*3));
    const t=m.exhale;
    c.translate(8+t*128,sin(t*3.4)*19-t*t*72);
    pivot(c,537,430,-t*.42,.14+t,.14+t);
    draw('steam',energy*sin(t*PI)*.96);
    c.restore();c.restore()
  }
  function basic(c,image,art,m){
    const w=image.naturalWidth,h=image.naturalHeight,unit=h/1448;
    pivot(c,w/2,h,m.sway*.008+m.hit*.045,1+m.breath*.008,1+m.breath*(m.energy?.021:.009));
    c.drawImage(image,0,0);
    const [x,y]=art.mouth;
    c.translate(x*w,y*h);c.scale(unit,unit);
    if(m.energy){cheeks(c);vapor(c,m.phase)}
    if(m.hp){scrape(c,-44,-24,-.5,.5);rip(c,45,279,-.45,1)}
    if(m.mana)eyes(c,m.time,0)
  }
  function create(){
    let current,image,faces,layers,time=0,phase=0,hitAge=1,previous=0;
    function reset(){
      current=image=faces=layers=null;time=phase=previous=0;hitAge=1
    }
    function frame(canvas,art,dt,status,preview){
      if(art!==current){
        reset();current=art;image=new Image();image.src=art.image;
        if(art.faces){faces=new Image();faces.src=art.faces}
      }
      if(!image.complete||!image.naturalWidth||faces&&(!faces.complete||!faces.naturalWidth))return;
      const c=canvas.getContext('2d');
      const w=image.naturalWidth,h=image.naturalHeight;
      const zoom=min(canvas.width/w,canvas.height/h);
      const {energy,hurt=0}=status;
      time+=dt;phase=(phase+dt*TAU/(energy?1.22:3.85))%TAU;
      hitAge=hurt>previous+.1?0:hitAge+dt;previous=hurt;
      const age=preview==='hit'?time%1.95:hitAge;
      const hit=age<.52?sin(min(1,age/.085)*PI*.5)*Math.pow(1-age/.52,2)*1.38:0;
      const m={...status,time,phase,hit,breath:sin(phase),sway:sin(time*1.18)};
      c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
      c.save();c.translate((canvas.width-w*zoom)/2,canvas.height-h*zoom);c.scale(zoom,zoom);
      c.translate(w*.024*hit,-h*.01*hit);
      if(art.rig==='youba-v1'){
        layers??=split(image,faces);
        m.blink=max(0,1-Math.abs(time%3.85-3.61)/.105);
        m.exhale=min(1,phase/TAU/.68);
        pose(c,m,(name,alpha=1)=>{
          if(!alpha)return;
          const {c:img,x,y}=layers[name];c.globalAlpha=Number(alpha);c.drawImage(img,x,y)
        })
      }
      else basic(c,image,art,m);
      c.restore();
      if(hit){
        c.save();c.globalCompositeOperation='source-atop';
        c.globalAlpha=min(.52,hit*.52);c.fillStyle='#ff4c44';c.fillRect(0,0,canvas.width,canvas.height)
        c.restore()
      }
    }
    return {frame,reset}
  }
  return {states,create,vitals,split,pose}
})();
