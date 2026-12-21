// Low-resolution orthographic sprites, baked once for each plant and seed.
(() => {
  "use strict";
  const TAU = Math.PI * 2, SIN = .574, COS = .819;
  const round = Math.round, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const palette = s => s.split(" ").map(hex => {
    const rgb = parseInt(hex, 16);
    return ((rgb >>> 16) | (rgb & 65280) | ((rgb & 255) << 16) | 0xff000000) >>> 0;
  });
  const ink = palette("203446 27433e 4c6787");
  const fir = palette("142f3d 19444b 1c5651 236c59 368557 50a453 7fbb53 b1d869 dcf284");
  const frost = palette("14243a 1e3852 284b65 37667a 577e9e 7b9cbc a6c5d8 d3e7ef f8ffff");
  const leaf = palette("193f3d 1a5442 2e7542 499540 6ca836 8cc03b b2d34b d6e960 f4f390");
  const stone = palette("293649 425368 637588 8495a2 abb8b8 ced5cb e4e6da fff4d4");
  const gem = palette("16344b 134771 14739a 299fc2 33d6dd 7cf5e7 bffff8 ffffff");
  const bark = palette("392d35 5f3c37 865434 a4703f c3894e deac65 f6cf8a ffe3ab");
  const red = palette("6a2532 962936 c03034 e5462e ff6b37 ff9361 ffeaaa");
  const root = palette("753847 983e57 c85965 f27c69 f59c74 e5cfb2 fff3d8 fffff4");
  const gold = palette("80392a b65520 e58822 f8a523 ffd342 ffea74 fff8ba");
  const flowers = [
    palette("8f7232 f6c447 fff9e6 ffffff"),
    palette("ad4b28 f78e16 ffd934 fff485"),
    palette("a74559 e75755 ff8372 ffd8b5"),
    palette("88405e d5527c ff85a4 ffc6bb")
  ];
  const sprites = new Map();

  function bake(kind, variant) {
    let seed = Math.imul(variant + 131, 8243959);
    const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
    const wiggle = n => (rand() * 2 - 1) * n;
    const W = 84, H = 112, ox = W >> 1, oy = H - 12;
    const pixels = new Uint32Array(W * H);
    const depths = new Float32Array(W * H).fill(-Infinity);
    let contour = ink[0];
    function put(x, y, color, depth = 500) {
      x = round(x) + ox;
      y = oy - round(y);
      if (x < 0 || x >= W || y < 0 || y >= H) return;
      const i = x + y * W;
      if (depth < depths[i]) return;
      depths[i] = depth;
      pixels[i] = color;
    }
    function line(x, y, x2, y2, color, depth) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2-x), Math.abs(y2-y))));
      for (let i=0; i<=n; i++) put(x+(x2-x)*i/n, y+(y2-y)*i/n, color, depth);
    }
    function disk(x, y, rx, ry, color, depth) {
      for (let j=-ry; j<=ry; j++) {
        const w = round(rx * Math.sqrt(1 - j*j/(ry*ry)));
        line(x-w, y+j, x+w, y+j, color, depth);
      }
    }
    // Lathe sections. Each vertex is projected before rasterization, retaining
    // its camera depth so a branch can wrap behind the trunk and into the light.
    function project(x, y, z) {
      return [x, y*COS-z*SIN, z*COS+y*SIN];
    }
    function tri(a, b, c, color) {
      const dx1 = b[0]-a[0], dx2 = c[0]-a[0], dy1 = b[1]-a[1], dy2 = c[1]-a[1];
      const det = dx1*dy2-dx2*dy1;
      if (Math.abs(det) < .0001) return;
      const x0 = Math.ceil(Math.min(a[0],b[0],c[0])), x1 = Math.floor(Math.max(a[0],b[0],c[0]));
      const y0 = Math.ceil(Math.min(a[1],b[1],c[1])), y1 = Math.floor(Math.max(a[1],b[1],c[1]));
      for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
        const u = ((x-a[0])*dy2 - (y-a[1])*dx2) / det;
        const v = ((y-a[1])*dx1 - (x-a[0])*dy1) / det;
        if (u >= -.0001 && v >= -.0001 && u+v <= 1.0001)
          put(x,y,color,a[2]+(b[2]-a[2])*u+(c[2]-a[2])*v);
      }
    }
    function lathe(n, rows, vertex, shade) {
      let last;
      for (let j=0; j<rows; j++) {
        const ring = Array.from({length:n}, (_,i) => vertex(i,j));
        if (last) for (let i=0; i<n; i++) {
          const k = (i+1)%n, color = shade(i,j-1);
          tri(last[i],last[k],ring[k],color);
          tri(last[i],ring[k],ring[i],color);
        }
        last = ring;
      }
    }
    function trunk(height, width, cut=false) {
      const phase = rand()*TAU;
      const rows = [[0,1.25],[.23,.72],[.93,.76],[1,.74],[1,0]];
      lathe(12, rows.length, (i,j) => {
        const t = i*TAU/12+phase, r = rows[j][1]*width;
        return project(Math.cos(t)*r, rows[j][0]*height, Math.sin(t)*r);
      }, (i,j) => {
        const light = -Math.cos((i+.5)*TAU/12+phase-.32);
        return bark[j===3 ? 5 : clamp(round(1.8+light*1.65+j*.18+wiggle(.6)),0,5)];
      });
      if (!cut) {
        // Flares at the roots, a split in the bark and the first dimples of a knot.
        for (const sign of [-1,1]) {
          const r = width*sign;
          line(r*.56,6,r*1.6,-1,bark[1],7);
          line(r*.55,6,r*1.6,0,bark[sign===1?2:4],7);
          line(r*.3,5,r*.95,-2,bark[2],7);
          line(r*.25,1,r*.35,4,bark[3],7);
        }
        line(-1,5,-3,-3,bark[4],8);
        line(-2,4,-4,-2,bark[3],8);
        line(-1,5,-1,1,bark[2],8);
        line(0,2,-1,-3,bark[1],8);
        line(-2,8,-2,13,bark[3],12);
        line(-2,10,-2,11,bark[1],12);
        line(-1,10,0,14,bark[2],12);
        put(-3,10,bark[4],12);
        line(2,4,1,9,bark[1],12);
      }
      if (cut) {
        const top = round(height*COS);
        disk(0,top,4,2,bark[3]);
        disk(0,top,3,1,bark[6]);
        put(-1,top,bark[4]); put(0,top,bark[4]);
        line(2,top,4,top+1,bark[2]);
        put(-4,top+1,bark[7]);
      }
    }

    function pine(snow) {
      const colors = snow ? frost : fir, radius=19+rand()*4, height=80+rand()*14;
      const wind = wiggle(2.8);
      trunk(37,3.7);
      for (let layer=0; layer<5; layer++) {
        const phase = rand()*TAU + variant*.65, limbs = 10-layer, n=limbs*6;
        const size = [1,.89,.71,.52,.31][layer]*radius;
        const base = (layer*.146+.215)*height, rise = (.30-layer*.011)*height;
        const branch = Array.from({length:limbs}, () => [wiggle(.12),wiggle(2.4)]);
        const rings = [[0,-.08],[.7,-.10],[.93,-.09],[1,.01],[.92,.105],[.80,.15],[.65,.26],[.48,.40],[.3,.58],[.16,.75],[0,1]];
        const profile = Array.from({length:n}, (_,i) => {
          const b = branch[Math.floor((i+3)/6)%limbs], t = i*TAU/n+phase;
          const furrow = (1-Math.cos(i*TAU/6))*.5;
          return [Math.cos(t),Math.sin(t), (1-furrow*.23+b[0]+wiggle(.038)), b[1]+furrow*3+wiggle(.95)];
        });
        lathe(n, rings.length, (i,j) => {
          const [cx,cz,k,dy] = profile[i], [width,h] = rings[j];
          const y = base+h*rise+dy*width;
          return project(cx*k*size*width + wind*y/height, y, cz*k*size*width);
        }, (i,j) => {
          const t = (i+.5)*TAU/n+phase, rim = Math.cos((i+.5)*TAU/6);
          const light = -.87*Math.cos(t)-.5*Math.sin(t);
          let v = [.5,.55,1.5,3.2,4.6,4.8,4.55,4,3.6,4.1][j] + light*(j>2?2.15:1.2)
            + rim*.67 + layer*.28 + wiggle(.53);
          if (snow && j>=4) v = 6.5+light*1.8+rim*.55+layer*.16+wiggle(.38)
            - (j>=8 && layer!==4 ? 2.1 : 0) - (j===4 ? 1.7 : 0);
          return colors[clamp(round(v),0,8)];
        });
      }
      // Short paired strokes keep individual needles readable at native size.
      const before = pixels.slice();
      for (let i=0; i<before.length; i++) {
        const c = colors.indexOf(before[i]);
        if (c<2 || rand()>.078) continue;
        const direction = i%W<ox ? -1 : 1;
        const v = clamp(c+(rand()<.64?1:-1),0,8);
        pixels[i] = colors[v];
        if (before[i+W+direction] === before[i]) pixels[i+W+direction] = colors[v];
      }
    }

    function puff(x, y, z, r, h, shade) {
      const n = 12, phase = rand()*TAU;
      const rows = [[-.8,.19],[-.44,.75],[0,1],[.44,.91],[.8,.62],[1,0]];
      const contours = Array.from({length:n}, () => 1+wiggle(.13));
      lathe(n, rows.length, (i,j) => {
        const t = i*TAU/n+phase, radius = rows[j][1]*r*contours[i];
        return project(x+Math.cos(t)*radius,y+rows[j][0]*h + (j===5?0:wiggle(.58)),z+Math.sin(t)*radius);
      }, (i,j) => {
        const light = -Math.cos((i+.5)*TAU/n+phase-.36);
        return leaf[clamp(round([.35,1.3,2.9,4.7,5.8][j] + light*1.44+shade+wiggle(.48)),0,8)];
      });
    }
    function deciduous(small) {
      contour = ink[1];
      const scale = small ? .37 : 1;
      const h = small ? 7 : 43+wiggle(2.5);
      if (!small) {
        trunk(44,5.7);
        for (let i=0;i<3;i++) {
          line(-2+i,16,-10+i,26,bark[i+1],12);
          line(2+i,14,10+i,22,bark[3-i],12);
        }
      }
      for (let k=0;k<2;k++) {
        const n = k ? 6 : 9, radial = (k ? 10 : 17)*scale, phase = rand()*TAU;
        for (let i=0;i<n;i++) {
          const t = i*TAU/n+phase, x = Math.cos(t)*radial, z = Math.sin(t)*radial;
          const r = (10.6+wiggle(1.6))*scale;
          puff(x,h+(k*12+wiggle(2.9))*scale,z,r,r*1.1,k*.78-.75-x*.038-z*.04);
        }
      }
      puff(0,h+17*scale,0,12*scale,10*scale,.74);
      const before = pixels.slice();
      for (let i=0; i<before.length; i++) {
        const c = leaf.indexOf(before[i]);
        if (c < 0 || rand()>.122) continue;
        const delta = rand()<.6 ? 2 : -1;
        const v = leaf[clamp(c+delta,0,8)];
        pixels[i]=v;
        if (before[i+1]) pixels[i+1]=v;
        if (before[i-W+1] && rand()<.42) pixels[i-W+1]=v;
      }
      if (!small) {
        const placed = [];
        for (let i=0; i<100 && placed.length<8; i++) {
          const x = round(wiggle(21)), y = round(40+wiggle(18));
          if (!leaf.includes(before[ox+x+(oy-y)*W])) continue;
          if (placed.some(([a,b]) => Math.hypot(x-a,y-b)<10)) continue;
          placed.push([x,y]);
          disk(x,y-1,3,3,leaf[0]);
          disk(x,y,2,2,red[1]);
          disk(x,y+1,2,1,red[3]);
          line(x-1,y+1,x-1,y,red[4]); put(x-1,y+1,red[6]);
          line(x,y+2,x,y+3,bark[1]);
          line(x+1,y+3,x+2,y+4,leaf[6]); put(x+1,y+4,leaf[4]);
        }
      }
    }

    function boulder(x, y, z, r, h, crystal = false) {
      const n=6+(!crystal?2:0), phase=rand()*TAU, drift=crystal ? x*.5+wiggle(2):wiggle(1.2);
      const p = crystal ? gem : stone, top=crystal ? .75 : .66;
      const rows = [[-.12,.78],[.16,1],[top,crystal?.98:.81],[1,crystal?0:.41],[1,0]];
      const irreg = Array.from({length:n}, () => 1+wiggle(crystal?.035:.15));
      lathe(n, rows.length, (i,j) => {
        const t=i*TAU/n+phase, width=r*rows[j][1]*irreg[i];
        const ty=rows[j][0];
        return project(x+width*Math.cos(t)+drift*ty, y+h*ty+(j<3&&!crystal?wiggle(1):0), z+width*Math.sin(t));
      }, (i,j) => {
        const light=-Math.cos((i+.5)*TAU/n+phase-.27);
        const index = [1,2.2,4.2,5.8][j]+light*(crystal?2.6:1.52) + wiggle(.36);
        return p[clamp(round(index),0,7)];
      });
    }
    function rock(ore) {
      boulder(0,0,0,9.4,12+wiggle(1.4));
      boulder(-7,0,3,4.7,6.8);
      boulder(7,0,4,4,5);
      if (ore) {
        boulder(-6,4,1,3.6,12,true);
        boulder(2,7,1,4.7,16,true);
        boulder(8,4,2,3.2,10,true);
        boulder(-2,2,8,2.4,7,true);
      } else {
        for (let y=2; y<13; y++) for (let x=-10; x<=10; x++) {
          const i = x+ox+(oy-y)*W;
          if (stone.indexOf(pixels[i])<2) continue;
          if (Math.hypot(x+4,y-9)<3+wiggle(1.5) && variant%4!==3) pixels[i]=leaf[rand()<.4?4:3];
          else if (rand()<.067) pixels[i]=stone[stone.indexOf(pixels[i])-1];
        }
      }
    }
    function bloom(x, y, variety) {
      const p=flowers[variety];
      line(x-1,y-1,x+1,y-1,p[0]);
      line(x-1,y,x+1,y,p[2]); put(x,y+1,p[3]); put(x,y,p[1]); put(x,y-1,p[2]);
    }
    function meadow(type) {
      const reed = type==="reed", flower = type==="flowers";
      contour = 0;
      const w=reed?7:flower?6:3;
      for (let i=0; i<(reed?16:flower?11:6); i++) {
        const x=round(wiggle(w)), y=round(wiggle(1)), h=round((2+rand()*3)*(reed?2.6:1));
        const dx=round(x*.4+wiggle(1.4));
        line(x*.77,y,x+dx,y+h,leaf[reed?1:2]);
        line(x*.77-1,y+1,x+dx-1,y+h-1,leaf[4]);
        put(x+dx-1,y+h,leaf[6]);
      }
      if (reed) {
        for (let i=0; i<3; i++) {
          const x = -4+i*4, y = round(15+wiggle(3));
          line(x,0,x,y,leaf[2]); line(x,y-3,x,y,bark[1]); line(x-1,y-2,x-1,y,bark[4]); put(x-1,y+1,bark[6]);
        }
      } else if (flower) {
        const variety=[0,0,1,2,3,0,1,2][variant];
        for (let i=0;i<3;i++) {
          const x=-5+i*5, y=round((i%2===0?4:7)+wiggle(1));
          line(x,0,x,y,leaf[2]); bloom(x,y,i===2 && variant%2===0 ? (variety===0?1:0) : variety);
        }
      }
    }
    function crop(herb, stage) {
      contour = ink[1];
      const w=stage===2?8:stage===1?6:4, h=stage===2?11:stage===1?7:4;
      const y = !herb && stage===2?6:1;
      if (!herb && stage===2) {
        disk(0,4,6,4,root[0]);
        disk(0,4,5,4,root[5]);
        disk(-1,4,4,3,root[6]);
        disk(0,6,5,3,root[2]);
        disk(-1,6,4,2,root[3]);
        line(-4,6,-3,7,root[7]); put(-4,5,root[4]); put(0,0,root[7]);
      }
      for (let i=0;i<(stage+1)*2+1;i++) {
        const t = i/((stage+1)*2)*2-1;
        const tx = round(t*w), ty = y + round((1-Math.abs(t)*.55)*h+wiggle(1));
        const sign=t>0?1:-1;
        line(0,y,tx,ty,leaf[1]);
        line(0,y+1,tx,ty+1,leaf[5]);
        line(0,y,tx-sign,ty,leaf[3]);
        if (stage>0) {
          line(tx,ty+2,tx-sign*2,ty-1,leaf[4]);
          line(tx,ty+2,tx-sign,ty+2,leaf[7]);
        }
      }
      if (herb && stage===2) {
        for (let i=0;i<3;i++) {
          const x = -5+i*5, top=round((i===1?20:16)+wiggle(1));
          line(x*.5,3,x,top,leaf[3]);
          for (let j=0;j<4;j++) {
            const y = top-2*j;
            line(x-2,y,x,y-2,gold[1]); line(x-2,y+1,x,y-1,gold[4]);
            line(x+2,y,x,y-2,gold[0]); line(x+2,y+1,x,y-1,gold[3]);
            put(x-2,y+1,gold[6]); put(x,y,gold[5]);
          }
          put(x,top+2,gold[6]);
        }
      }
    }
    switch (kind) {
      case "pine": case "snowpine": pine(kind==="snowpine"); break;
      case "apple": case "bush": deciduous(kind==="bush"); break;
      case "ore": case "rock": rock(kind==="ore"); break;
      case "stump": trunk(7,5.4,true); break;
      case "flowers": case "reed": case "grass": meadow(kind); break;
      case "tuft":
        contour = ink[2];
        disk(0,2,8,3,frost[5]); disk(-1,3,7,3,frost[7]); disk(-2,5,5,2,frost[8]);
        disk(6,1,4,2,frost[6]); disk(5,2,3,2,frost[8]);
        break;
      case "turnip0": case "turnip1": case "turnip2":
      case "herb0": case "herb1": case "herb2": crop(kind.startsWith("herb"), Number(kind.slice(-1))); break;
      default: return null;
    }
    // Alpha stays binary, including on the outer silhouette.
    let l = W, r = 0, t = H, b = 0;
    const data = new ImageData(W,H), out = new Uint32Array(data.data.buffer);
    for (let y=1; y<H-1; y++) for (let x=1;x<W-1;x++) {
      const i=x+y*W;
      if (pixels[i]) out[i]=pixels[i];
      else if (contour && (pixels[i-1] || pixels[i+1] || pixels[i-W] || pixels[i+W])) out[i]=contour;
      else continue;
      l = Math.min(l,x); r = Math.max(r,x); t = Math.min(t,y); b = Math.max(b,y);
    }
    const canvas=document.createElement("canvas");
    canvas.width=r-l+1; canvas.height=b-t+1;
    canvas.getContext("2d").putImageData(data,-l,-t);
    return {canvas,x:ox-l,y:oy-t,contains(dx,dy){
      const u=ox+Math.floor(dx),v=oy+Math.floor(dy);
      return u>=l&&u<=r&&v>=t&&v<=b&&!!out[u+v*W]
    }};
  }
  function sprite(kind,variant=0) {
    variant &= 7;
    const key = kind+":"+variant;
    if (!sprites.has(key)) sprites.set(key,bake(kind,variant));
    return sprites.get(key)
  }
  function draw(ctx,kind,x,y,variant=0,scale=1) {
    const item=sprite(kind,variant);
    if (!item || !(scale>0)) return;
    const {canvas}=item, smooth=ctx.imageSmoothingEnabled;
    if (smooth) ctx.imageSmoothingEnabled=false;
    ctx.drawImage(canvas,round(x-item.x*scale),round(y-item.y*scale),round(canvas.width*scale),round(canvas.height*scale));
    if (smooth) ctx.imageSmoothingEnabled=true;
  }
  window.Nature = Object.freeze({draw,sprite});
})();
