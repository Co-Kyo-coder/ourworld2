// Local-space food meshes share the camera, depth buffer and lighting with
// the island. Ingredients on a work surface are independent of the cookbook.
window.KitchenFood=(()=>{
  'use strict';
  const {min,max,round,sin,cos,PI}=Math;
  const flour='#fff7d7',cream='#ffebad',sand='#ffcc83',gold='#ffcd36',oak='#b35b2e',
    red='#ec3938',coral='#ff7551',leaf='#72b244',white='#fffef1',ruby='#af2736';
  const clamp=x=>max(0,min(1,x));
  const lerp=(a,b,t)=>a+(b-a)*t;
  function smooth(x){const t=clamp(x);return t*t*(3-2*t)}
  function blend(a,b,t){
    if(t<=0)return a;
    if(t>=1)return b;
    let c='#';
    for(let i=1;i<7;i+=2){
      c+=round(lerp(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),t)).toString(16).padStart(2,'0')
    }
    return c
  }

  // Fit the inventory meshes once, keeping all their original colours.
  const models=new Map();
  function rig(id,portion){
    const key=portion||id;
    if(models.has(key))return models.get(key);
    const piece=id==='appleSlice'||id==='porkSlice'||id==='squidRing'||id==='codFillet';
    const {boxes,parts,palette}=id==='bread'?Skins.weaponRig():Cooking.ids.includes(id)?
      ItemModels.dishRig(id):ItemModels.ingredientRig(piece?id+'s':id);
    const source=portion||(piece?ItemModels[id+'Parts'][0]:boxes||parts.bread);
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity,top=0;
    for(const [x,y,z,w,h,d] of source){
      left=min(left,x-w/2);right=max(right,x+w/2);top=max(top,y+h);
      back=min(back,z-d/2);front=max(front,z+d/2)
    }
    const width=right-left,depth=front-back;
    // In the inventory finned fish stand upright. Lay them on their side on
    // the work surface so the blade goes across the spine and the skin faces up.
    const flat=window.Fish?.isFish(id)&&!Fish.species[id].shape;
    const unit=source.map(([x,y,z,w,h,d,c])=>{
      const u=(x-(left+right)/2)/width,v=y/top,t=(z-(front+back)/2)/depth;
      return flat?[u,.5+t-d/(2*depth),.5-v-h/(2*top),w/width,d/depth,h/top,palette[c],c]:
        [u,v,t,w/width,h/top,d/depth,palette[c],c]
    });
    models.set(key,unit);
    return unit
  }

  // The outer edge rolls over the filling while the inner strip buckles up
  // against it. Share both hinges with the player's hands during the fold.
  function flap(t){
    const a=1.31*t,b=2.94*t,root=.091;
    const scale=1+.066*(1-smooth(t/.3));
    const u=root+.078*scale*cos(a),v=.021+.078*scale*sin(a);
    return {root,a,b,scale,u,v,x:u+.109*scale*cos(b),y:v+.109*scale*sin(b)}
  }
  // Curl one side of the round wrapper around the filling. The fingers
  // follow the very same curved edge as the mesh.
  function curlWrapper(x,y,depth,t){
    if(!t)return [x,y];
    const arc=t*2.84,r=depth/arc,angle=Math.abs(x)/r;
    return [Math.sign(x)*(r-y)*sin(angle),r*(1-cos(angle))+y*cos(angle)]
  }
  // Trace a radius of the rectangular sheet up the rounded side of a bun
  // and back into its pinched crown. Alternate high and low folds there.
  const bunProfile=[[0,0,0],[.34,.099,0],[.54,.148,.033],[.69,.164,.101],
    [.81,.143,.167],[.93,.088,.209],[1,.034,.237]];
  function pleat(shape,knot,c,s,ridge,t,inside){
    const [r,width,rise]=knot,scale=r/max(Math.abs(c),Math.abs(s));
    const crease=ridge*max(0,r-.62);
    const angle=PI*clamp((r-.34)/.66)*t;
    const thickness=inside*shape.height*(1-.54*t);
    const radial=(width+.035*crease)*t-thickness*sin(angle);
    const h=(rise+.027*crease)*t+.056*r*r*sin(PI*t)+thickness*cos(angle);
    return [c*(.2904*scale*(1-t)+radial),h,s*(shape.depth*scale*(1-t)+radial)]
  }
  function grip({point,pointer,grab,side,stroke=0,batch}){
    const [x,,z]=point(pointer.x,pointer.y),limit=(v,r)=>max(-r,min(r,v));
    if(grab==='fold'){
      if(batch?.inputs?.includes('smallSheet')){
        const {height,depth}=wrapperSize(batch.thickness);
        return [...curlWrapper((side||1)*depth,height*.5,depth,stroke),limit(z,.06)]
      }
      if(batch?.inputs?.some(k=>k.endsWith('Mince'))){
        const [x,y]=pleat(sheetSize(batch.thickness),bunProfile.at(-1),side||1,0,1,stroke,.5);
        return [x,y,limit(z,.042)]
      }
      const edge=flap(stroke);
      return [(side||1)*edge.x,edge.y+.017,limit(z,.06)]
    }
    if(grab==='mince'){
      const t=smooth(stroke*2),edge=batch?.inputs?.some(k=>k==='doughSheet'||k==='eggSheet')?.369:.343;
      return [lerp((side||1)*edge,limit(x,edge),t),.086+.115*smooth(stroke*3),lerp(-.099,limit(z,.19),t)]
    }
    if(grab==='appleSlices'){
      const t=smooth(stroke*2);
      return [lerp(.377,limit(x,.346),t),.082+.104*smooth(stroke*3),lerp(-.098,limit(z,.19),t)]
    }
    const h=grab==='cheese'?.087:.071;
    return [limit(x,.346),h+.084*smooth(stroke*4+.16),max(-.19,min(.22,z))]
  }
  // Keep the hand against the moving slices from pickup to release. Once
  // the pile is empty, repeated taps gently press the fan into place.
  function appleMotion({batch,transition=1,done}){
    const n=batch.progress||0,t=n&&!done?clamp(transition):1;
    const pork=batch.inputs.includes('porkChop');
    const count=(pork?ItemModels.applePorkParts:ItemModels.applePuddingParts).fruit.length;
    const first=Math.ceil(Kitchen.effort('layer',max(0,n-1))*count);
    const fresh=first<count,travel=smooth((t-.14)/.65);
    const carry=fresh?1-travel:0,lift=(fresh?.101:.023)*sin(PI*travel);
    const reach=smooth(t/.14)*(1-smooth((t-.79)/.21));
    const index=fresh?max(first,round(Kitchen.effort('layer',n)*count)-1):(n-1)%count;
    const x=lerp((index-(count-1)/2)*(pork?.078:.069),.377,carry);
    return {first,index,travel,carry,lift,reach,x}
  }
  function sandwichMotion({batch,transition=1,done,tool}){
    const n=batch.progress||0,t=smooth(transition);
    const progress=done?n:max(0,n-1+t);
    const amount=lerp(tool==='layer'?Kitchen.effort('layer',progress):0,1,done?t:0);
    const stack=smooth(amount/.55),align=stack*amount;
    const reach=!done&&n?sin(PI*clamp(transition)):0;
    const arc=sin(stack*PI);
    return {stack,reach,meatX:.221*(1-stack),meatLift:.064*arc,
      coverX:-.219*(1-align),coverZ:-.063*(1-align),coverLift:.088*arc+.018*reach}
  }
  // Scoop flour from the left, then crumbs from the right. Let the hand
  // withdraw while the last grains are still falling onto the food.
  function coatMotion({batch,done,transition=1}){
    const n=done?(batch.inputs.includes('breadCrumbs')?2:1):batch?.progress||0;
    const t=n?clamp(transition):0,side=n===2?1:-1;
    const reach=smooth(t/.16)*(1-smooth((t-.69)/.31)),sweep=smooth((t-.14)/.55);
    const amount=n?n-1+smooth((t-.3)/.58):0;
    return {t,side,reach,sweep,amount}
  }
  function waterDepth(amount){
    return .013*Math.sqrt(amount)+.023*smooth((amount-1)/.68)
  }

  // The cutter always spans the same width. Flattening the sheet spreads
  // dough towards the front and back of the board instead.
  function sheetSize(thickness=2){
    return {height:.053+.028*(thickness-2),depth:.189-.025*(thickness-2)}
  }
  function wrapperSize(thickness=2){
    return {height:.028+.012*(thickness-2),depth:.232-.016*(thickness-2)}
  }

  // Reach is limited to the current crown of the dough. The roller and the
  // sheet both use this contact height, including the dip beneath the pin.
  function rollShape({point,pointer,batch,stroke=0,done,transition=1}){
    const passes=(batch?.progress||0)+stroke;
    const settle=done?(passes?smooth(transition):1):0;
    const flat=lerp(clamp(passes),1,settle);
    // After the first pass the sheet keeps thinning. Let it spring back to
    // the stored size on release, so starting a cut preserves the last frame.
    const level=max(1,4-passes*.5);
    const small=batch?.inputs?.includes('doughPortions');
    const shape=(small?wrapperSize:sheetSize)(lerp(level,batch?.thickness??2,settle));
    const height=lerp(small?.128:.165,shape.height,flat),depth=lerp(small?.127:.133,shape.depth,flat);
    const range=lerp(.078,depth-.03,flat);
    const [u,,v]=pointer?point(pointer.x,pointer.y):
      Number.isFinite(batch?.roll)?point(50,batch.roll):[0,0,range];
    const press=done?0:min(.016,height*.16)*sin(PI*(stroke%1));
    return {x:max(-.067,min(.067,u)),z:max(-range,min(range,v)),flat,height,depth,press}
  }
  function crushShape(frame){
    const {batch,stroke=0,done,transition=1}=frame;
    const motion=(batch.progress||0)+stroke;
    const work=lerp(1-Math.exp(-motion*.6),1,done?smooth(transition):0);
    const {x,z}=rollShape(frame);
    return {x,z,work,height:lerp(.13,.052,work),press:sin(PI*(motion%1))*(done?1-smooth(transition):1)}
  }
  function rollContact(frame){
    if(frame.tool==='crush'){
      const {x,z,height,press}=crushShape(frame);
      return [x,height-.013*press,z]
    }
    // Leave the small portion visible beside the resting pin until the
    // player actually picks it up to start the first pass.
    if(frame.batch?.inputs?.includes('doughPortions')&&!frame.batch.progress&&!frame.stroke&&!frame.pointer?.down)
      return [0,0,.224];
    const {x,z,height,press}=rollShape(frame);
    return [x,height-press,z]
  }

  // Fixed spots keep earlier seasonings in place when another one is added.
  // Each row is [board x,z, broth x,z, oven x,z, heading] in mm and radians.
  const sprinkles={
    scallion:[[-111,-73,-89,-68,-131,-37,.6],[-169,116,-35,54,-68,79,-.2],[166,-116,9,-182,138,-58,.18],
      [96,-79,76,91,61,-28,.73],[109,122,161,-13,25,84,-.35]],
    ginger:[[-168,-82,-176,84,-124,15,.42],[-127,-112,-141,127,-111,68,-.31]],
    garlic:[[-145,66,79,140,-68,-26,.64],[-112,100,129,152,-40,20,-.3]],
    clove:[[144,-71,-28,-68,24,31,.55],[113,-108,23,-111,18,-48,-.93]],
    starAnise:[[150,72,42,9,105,37,.27]],
    salt:[[-72,-28,-126,14,-92,47,.62],[28,44,95,-59,51,55,-.38],
      [91,-18,-50,164,-14,-85,.35],[-37,97,-134,-123,104,-6,.19]]
  };
  function seasoning(keys,pot,oven){
    const list=[];
    for(const key of keys){
      for(const [u,v,a,b,s,t,angle] of sprinkles[key]||[]){
        const x=pot?a:oven?s:u,z=pot?b:oven?t:v;
        const r=key==='starAnise'?.046:key==='scallion'||key==='salt'?.017:.029;
        list.push({key,x:x*.001,z:z*.001,y:-Infinity,r,angle})
      }
    }
    return list
  }
  function ladlePosition({pointer,point}){
    const [x,,z]=pointer?point(pointer.x,pointer.y):[.161,0,.044];
    const scale=max(1,Math.hypot(x,z)/.215);
    return [x/scale,max(-.21,z/scale)]
  }

  function draw(mesh,frame){
    const {batch,station,point,pointer,time=0,marks=[],fire=0,lid,tool,done,added}=frame;
    if(!batch?.inputs?.length||station==='stove'||station==='pot'&&lid)return;
    const {inputs,heat=0}=batch,has=k=>inputs.includes(k);
    const oven=station==='oven',pot=station==='pot';
    const coated=inputs.find(k=>k==='flouredCod'||Cooking.isBreaded(k));
    const seafood=inputs.find(k=>window.Fish?.isFish(k)||k==='squidRings'||k==='codFillets'||k==='tunaSteaks');
    const rawDumpling=inputs.find(Cooking.isRawDumpling);
    const n=batch.progress||0;
    const tr=clamp(frame.transition??1),stroke=clamp(frame.stroke||0);
    // The amount of work can grow without bound. Keep the gesture itself
    // cyclic and ease only the food's shape into its stored form on release.
    const settle=done?smooth(tr):0;
    const worked=amount=>lerp(Kitchen.effort(tool,amount),1,settle);
    const pulse=!done&&n&&tr<1?sin(PI*tr):0;
    const dumplingDish=!pot&&!tool&&Object.hasOwn(ItemModels.dumplingParts,inputs[0]);
    const tofuDish=!pot&&!tool&&(has('tomatoTofu')||has('cabbageTofu')||has('porkTofu')||has('prawnTofu'));
    const bowl=!pot&&!tool&&(dumplingDish||tofuDish||has('noodles')||has('tomatoNoodles')||has('tomatoPorkNoodles')||
      has('wideNoodles')||has('fineNoodles')||has('cabbageNoodles')||has('cabbagePorkNoodles'));
    const strips=inputs.find(k=>k==='cutNoodles'||k==='wideStrips'||k==='fineStrips');
    // Most browning happens just before the food is ready. Hold the
    // serving colour for a few seconds, then darken the crust or broth.
    const cooked=bowl?1:.31*smooth(heat/60)+.69*smooth((heat-54)/21);
    const scorch=.35*smooth((heat-82)/8)+.65*smooth((heat-88)/12);
    const toast=c=>blend(c,'#612e21',scorch);
    const egg=has('eggFlour')||has('eggDough')||has('eggSheet')||batch.liquid==='egg'||frame.prep?.item==='egg'||has('flour')&&has('egg');
    const dough=egg?'#ffd277':cream;
    const target=(i,key)=>point(...Kitchen.target(key,i).slice(0,2));
    // Added ingredients follow a short downward arc. Items already in the pot
    // stay at their own depth; changing the order doesn't change the result.
    const drop=k=>k===added?.205*(1-tr*tr):0;
    const spices=batch.spices?.length?seasoning(batch.spices,pot,oven):null;
    const B=(x,y,z,w,h,d,c,f)=>{
      if(!(w>.0001&&h>.0001&&d>.0001))return;
      mesh.box(x,y,z,w,h,d,c,f);
      // Rest each piece on the actual upper surface, including rising dough,
      // the spreading jam and the second bread layer of a sandwich.
      if(spices&&!pot&&!f)for(const p of spices){
        if(Math.abs(p.x-x)<=w/2&&Math.abs(p.z-z)<=d/2)p.y=max(p.y,y+h);
        else if(oven&&(seafood||has('tofuMince'))&&!Number.isFinite(p.y)){
          // A seasoning aimed between patties or inside a squid ring
          // lands on the nearest rim instead of falling through the rack.
          const u=max(x-w/2,min(x+w/2,p.x)),v=max(z-d/2,min(z+d/2,p.z));
          const distance=(u-p.x)**2+(v-p.z)**2;
          if(!p.edge||distance<p.edge.distance||distance===p.edge.distance&&y+h>p.edge.y)
            p.edge={x:u,y:y+h,z:v,distance}
        }
      }
    };
    function band(x,y,z,w,h,d,c,box=B){
      box(x,y,z,w,h,d*.52,c);box(x,y,z,w*.52,h,d,c);box(x,y,z,w*.84,h,d*.84,c)
    }
    function garnish({key,x,y,z,angle}){
      if(!Number.isFinite(y))return;
      y+=drop(key);
      // In the oven the slices lean against the crust. Find the lowest
      // transformed corner so even a tipped anise pod rests on the food.
      const tilt=oven?(key==='starAnise'?.72:.4):0,ct=cos(tilt),st=sin(tilt);
      const unit=oven?.00088:.001,parts=[];
      let lift=0;
      function orient(a){
        const c=cos(a),s=sin(a);
        const turn=([u,v,w])=>{
          const depth=unit*(u*s+w*c);
          return [x+unit*(u*c-w*s),y+lift+.001*v*ct-depth*st,z+depth*ct+.001*v*st]
        };
        return (u,v,w,l,h,d,color)=>{
          const front=u*s+w*c+(Math.abs(l*s)+Math.abs(d*c))/2;
          lift=max(lift,unit*front*st-.001*v*ct);
          parts.push([u,v,w,l,h,d,color,turn])
        }
      }
      const box=orient(angle);
      if(key==='salt'){
        // Blue shadow edges keep the coarse crystals visible on pale dough.
        box(-5,0,0,16,10,14,'#96b9cd');
        box(-5,10,0,14,5,13,'#f9ffff');
        box(10,0,10,10,9,10,'#ddf6ff');
        box(11,0,-12,8,7,8,white)
      }else if(key==='scallion'){
        // Leave a hole through the chopped green onion rings.
        for(const side of [-1,1]){
          box(11*side,0,0,8,12,18,'#318042');
          box(0,0,11*side,23,12,8,'#459c38');
          box(11*side,12,0,8,3,18,'#bce955');
          box(0,12,11*side,23,3,8,'#96dc3a')
        }
      }else if(key==='ginger'){
        band(0,0,0,61,8,43,'#b7772d',box);
        band(0,8,0,53,5,36,'#ffca40',box);
        box(-4,13,0,26,2,6,'#ffe999')
      }else if(key==='garlic'){
        band(0,0,0,46,9,34,'#d7a566',box);
        band(1,9,0,42,6,31,white,box);
        box(-7,15,0,15,2,7,'#dabe74')
      }else if(key==='clove'){
        box(-4,0,0,39,9,9,'#6e301e');
        box(13,0,0,14,12,22,'#9e5029');
        band(19,2,0,17,15,17,'#522119',box);
        box(20,17,0,9,2,9,'#d38c4a')
      }else if(key==='starAnise'){
        for(let i=0;i<8;i++){
          const petal=orient(angle+i*PI/4);
          petal(21,0,0,39,13,15,'#803218');
          petal(42,2,0,11,10,8,'#ab5128');
          petal(26,13,0,22,3,9,'#501b11');
          petal(23,16,0,11,3,6,'#ed9846')
        }
        box(0,13,0,19,6,19,'#c66e35')
      }
      for(const part of parts)mesh.box(...part)
    }
    function place(id,x,y,z,w,h,d,box=B){
      for(const [a,b,c,u,v,s,tint] of rig(id))box(x+a*w,y+b*h,z+c*d,u*w,v*h,s*d,tint)
    }
    function crumbs(color,amount=1){
      for(let i=0;i<22;i++){
        const a=i*2.4,r=.262+.053*sin(31*i),s=(.007+i%4*.004)*amount;
        B(cos(a)*r,.001,sin(a)*r*.72,s,.006,s*.72,color)
      }
    }
    function yolk(x,y,z,s){
      band(x,y,z,.105*s,.03*s,.1*s,'#ff9714');
      band(x,y+.03*s,z,.079*s,.013*s,.078*s,gold);
      B(x-.017*s,y+.043*s,z+.014*s,.027*s,.003*s,.012*s,white)
    }
    // Use the same low, floured well for fresh flour, the last frame of
    // pouring, and the first frame of kneading. Its rim folds in gradually.
    function knead(t,work=0){
      const y=drop(has('flour')?'flour':inputs[0]),wet=has('wetFlour')||has('eggFlour')||done;
      const amount=wet?(egg?1:(batch.waterLevel??100)/100):min(2,frame.prep?.amount||0);
      const press=sin(PI*(t%1))*(1-settle),fold=(1-cos(t%2*PI))*.5*(1-settle);
      const [dx,dz]=frame.push||[0,0],len=max(1,Math.hypot(dx,dz));
      const shear=press*.063;
      const x0=shear*dx/len,z=shear*dz/len;
      const extra=egg?0:smooth((amount-1)/.68);
      const mixed=smooth(work/(.45+.21*extra)),gather=smooth((work-.1)/.65),smoothTop=smooth((work-.37)/.53);
      const dry=(1-smooth(amount))*(1-gather),spill=extra*(1-mixed);
      const color=blend(blend(flour,dough,mixed),'#dfc28e',.58*spill);
      const width=.52-.128*smoothTop+(.025+.065*Math.abs(dx)/len)*press;
      const depth=.36-.094*smoothTop+.05*fold+(.022+.055*Math.abs(dz)/len)*press;
      const h=.059+.083*smoothTop-.017*press;
      crumbs(flour,1-.5*smoothTop);
      if(dry)for(let i=0;i<27;i++){
        const a=i*2.4,r=.249+.076*sin(i*3.7),s=(.016+.008*(i%4))*dry;
        B(cos(a)*r,y,sin(a)*r*.73,s,.47*s,s*.81,i%2?flour:white)
      }
      band(x0*.45,y,z*.45,width,h*.44,depth,blend('#fbeabf',dough,mixed));
      band(x0*.72,y+h*.44,z*.72,width*(.83+.09*smoothTop),h*.56,depth*.85,color);
      band(x0,y+h,z,width*.73,.023*smoothTop,depth*.61,blend(color,white,.24));
      for(let i=0;i<16;i++){
        const a=i*PI/8,shift=gather*.045*sin(i*5),s=1-smoothTop;
        const x=(.174-.08*gather+shift)*cos(a)+x0,v=(.112-.046*gather)*sin(a)+z;
        const w=.08+.072*gather,d=.059+.034*gather;
        B(x,y+h-.015*s,v,w,(.04+.011*sin(i*7)+.036*gather)*s,d,blend(i%3?white:flour,dough,gather))
      }
      if(amount>0&&mixed<1){
        const r=(1-mixed)*(egg?smooth((amount-.84)/.14):Math.sqrt(amount));
        const level=egg?.013*r:waterDepth(amount)*(1-mixed),water=blend('#62c4ee',dough,mixed);
        band(x0,y+h,z,.243*r+.099*spill,level,.143*r+.082*spill,egg?'#ffdfa3':water);
        if(egg)yolk(x0,y+h+level,z,r);
        else B(x0-.061*r,y+h+level,z+.028*r,.05*r,.002*r,.012*r,'#e7ffff');
        // Once the water overtops the flour rim, let it run over the
        // two tiers and pool on the board until it has been worked in.
        if(spill){
          const wetEdge=.159+.048*spill;
          B(x0+wetEdge,y+h*.44,z,.099*spill,.56*h+level*.74,.076*spill,water);
          B(x0+wetEdge+.05*spill,y,z,.079*spill,.44*h+.009*spill,.064*spill,water);
          band(x0+.276,y,z,.187*spill,.008*spill,.189*spill,water);
          B(x0+.31,y+.008*spill,z+.039*spill,.036*spill,.002*spill,.013*spill,white);
          band(x0-.145,y,z+.124,.175*spill,.006*spill,.21*spill,water)
        }
      }
      if(t>0)for(let i=0;i<8;i++){
        const r=(.034+.009*i)*(1-.5*gather),a=i*2.4;
        B(x0+cos(a)*r,y+h+.023*smoothTop,z+sin(a)*r,.031,.003,.012*(1-smoothTop),flour)
      }
    }
    function tomatoSlice(x,y,z,r,box=B){
      band(x,y,z,r*2,r*.38,r*2,red,box);
      band(x,y+r*.38,z,r*1.63,r*.12,r*1.63,coral,box);
      for(let i=0;i<3;i++){
        const a=i*PI*2/3+z*12,dx=r*.44*cos(a),dz=r*.44*sin(a);
        box(x+dx,y+r*.5,z+dz,r*.46,r*.045,r*.38,ruby);
        box(x+dx*.89,y+r*.545,z+dz*.89,r*.21,r*.04,r*.16,sand)
      }
      box(x,y+r*.5,z,r*.26,r*.053,r*.29,'#ffb87b')
    }
    // Clip the source mesh at each knife plane. A new cut opens only its own
    // gap; no previously cut section moves until the player puts the knife down.
    function pieces(key,storedCount=0){
      const cuts=storedCount?Array.from({length:storedCount-1},(_,i)=>28+44*(i+1)/storedCount):
        batch.cuts||[];
      // A repeated stroke moves the knife, but never re-opens an old seam.
      const last=cuts.at(-1),fresh=!done&&!storedCount&&tr<1&&cuts.length&&cuts.indexOf(last)===cuts.length-1;
      const edges=Kitchen.cutEdges(key,fresh&&tr===0?cuts.slice(0,-1):cuts);
      const x=edges.map(u=>point(u,55)[0]);
      const lay=storedCount?1:done&&cuts.length?smooth(tr):0;
      // The two seams together can never consume the whole slice, even
      // when neighbouring knife planes are just one input increment apart.
      const gaps=x.map((u,i)=>i===0||i===x.length-1?0:
        min(.006,.26*(u-x[i-1]),.26*(x[i+1]-u))*(fresh&&edges[i]===last?smooth(tr):1));
      const spans=[];
      for(let i=0;i<x.length-1;){
        // Bundle adjacent hair-thin strips for display only. Drawing every
        // subpixel slit would shimmer and generate thousands of hidden faces.
        // Use the original segment ranks so wider neighbours keep their fan.
        let j=i+1;
        while(j+1<x.length&&x[j+1]-x[i]<.0054&&x[j+1]-x[j]<.0027&&x[j]-x[j-1]<.0027)j++;
        const left=gaps[i],right=gaps[j],a=x[i]+left,b=x[j]-right;
        const fan=edges.length>2?((i+j-1)/2/(edges.length-2)-.5)*lay:0;
        spans.push({a,b,mid:(a+b)/2,fan,lay,left,right});
        i=j
      }
      return spans
    }
    function sliceMesh(key,source){
      const tomato=key==='tomato',apple=key==='appleFruit',pork=key==='porkChop',lift=drop(key);
      const original=[];
      source((...box)=>original.push(box));
      for(const {a,b,mid,fan,lay,left,right} of pieces(key)){
        const angle=key==='tofu'?0:-fan*min(apple?1.54:tomato?1.12:pork?1.27:.94,.19/(b-a)),c=cos(angle),s=sin(angle);
        const boxes=[];
        let bottom=Infinity;
        for(const [x,y,z,w,h,d,color] of original){
          const l=max(a,x-w/2),r=min(b,x+w/2);
          if(r<=l)continue;
          boxes.push([(l+r)/2,y,z,r-l,h,d,color]);
          bottom=min(bottom,c*y+s*((s<0?r:l)-mid))
        }
        if(!boxes.length)continue;
        // When the fan opens, the curved end caps settle onto the board.
        const turn=!lay&&!lift?undefined:([x,y,z])=>[mid+(apple?.204:tomato?.17:.103)*fan+c*(x-mid)-s*y,
          lift-bottom*lay+c*y+s*(x-mid),z+.056*fan*fan];
        if(key==='tofu'&&lay){
          // On release, separate the two rows without changing any of
          // the player's actual knife positions along the slab.
          for(const [x,y,z,w,h,d,c] of boxes)for(const side of [-1,1]){
            const near=max(0,z*side-d/2),far=z*side+d/2;
            B(x,y,side*((near+far)/2+.014*lay),w,h,far-near,c,turn)
          }
        }else for(const box of boxes)B(...box,turn);
        for(const side of [-1,1]){
          const gap=side<0?left:right,x=side<0?a:b;
          // A hairline cut has no room for individual seeds or marbling.
          if(gap<.0012)continue;
          if(apple){
            // Only reveal flesh where the knife passed through the apple.
            // The shoulders and curved ends leave smaller cut faces.
            for(const [u,y,z,w,h,d] of boxes){
              if(y<.01||y>.232||d<.035||Math.abs(u+side*w/2-x)>.0001)continue;
              B(x+side*gap*.19,y,z,gap*.38,h,d-.022,'#fff0ba',turn)
            }
            if(Math.abs(x)<.052){
              B(x+side*gap*.47,.088,0,gap*.23,.064,.095,'#f6ce7d',turn);
              for(const seed of [-1,1])
                B(x+side*gap*.66,.106,seed*.024,gap*.21,.027,.013,'#76402b',turn)
            }
          }else if(key==='cabbage'){
            for(const [u,y,z,w,h,d] of boxes){
              if(Math.abs(u+side*w/2-x)>.0001||d<.03||h<.02)continue;
              B(x+side*gap*.17,y+.06*h,z,gap*.34,h*.89,d*.94,x<-.09?white:'#d8eb96',turn)
            }
          }else if(seafood){
            // Draw the exposed flesh only on boxes actually crossed by this
            // knife plane. The squid mantle has a hollow, darker centre.
            const squid=key==='squid',tuna=key==='goldenTuna';
            for(const [u,y,z,w,h,d] of boxes){
              if(Math.abs(u+side*w/2-x)>.0001||h<.019||d<.018)continue;
              const width=gap*.36;
              B(x+side*width*.5,y+h*.06,z,width,h*.88,d*.89,tuna?'#b8364c':'#fff2dc',turn);
              if(squid&&h>.09&&d>.1)
                B(x+side*width*1.12,y+.27*h,z,width*.28,h*.46,d*.66,'#986674',turn);
              else if(!squid)
                B(x+side*width*1.1,y+.48*h,z,width*.28,h*.1,d*.77,tuna?'#ffafa5':'#e8c8ad',turn)
            }
          }else if(pork){
            // Keep the original rim of fat. Tint only the exposed middle of
            // the chop, following the contour of each clipped muscle.
            for(const [u,y,z,w,h,d] of boxes){
              if(d<.024||h<.026||y<=0||Math.abs(u+side*w/2-x)>.0001)continue;
              const width=gap*.34;
              B(x+side*width*.5,y+.045*h,z,width,h*.91,d,'#ff94a3',turn);
              B(x+side*width*1.24,y+h*(.44+.21*sin(28*z+x*12)),z,width*.53,h*.095,d*.54,'#ffcfbd',turn)
            }
          }else if(tomato){
            // Stand the seeded cross-section up on the cut face. The caps
            // get smaller discs than the centre of the tomato.
            const r=.143*Math.sqrt(max(0,1-(x/.185)**2));
            tomatoSlice(0,0,0,r,(u,v,z,w,h,d,color)=>
              B(x+side*(v+h/2)*gap*7,.113+(u-w/2)*.72,z,h*gap*7,w*.72,d,color,turn))
          }else{
            B(x,.023,0,gap,.116,.225,cream,turn);
            for(let j=0;j<7;j++)
              B(x+side*gap*.5,.067+.036*sin(j*2.8),.086*cos(j*3.9),gap*.3,.012,.015,sand,turn)
          }
        }
      }
    }
    function tomatoes(){
      if(has('tomatoSlices')){
        const y=drop('tomatoSlices');
        for(const x of [-.145,0,.145])for(const z of [-.086,.086]){
          band(x,y,z,.105,.012,.105,coral);
          band(x,y+.012,z,.122,.02,.122,red);
          tomatoSlice(x,y+.032,z,.068)
        }
        return
      }
      sliceMesh('tomato',box=>{
        band(0,0,0,.218,.025,.194,ruby,box);
        band(0,.024,0,.304,.036,.268,'#d6322d',box);
        band(0,.059,0,.3696,.103,.322,red,box);
        band(0,.161,0,.321,.04,.274,'#ff5044',box);
        band(0,.201,0,.227,.019,.211,coral,box);
        box(-.086,.167,.139,.041,.019,.01,'#ffa77d');
        box(-.056,.189,.136,.019,.01,.012,'#ffcf9b');
        box(0,.218,0,.174,.015,.042,leaf);
        box(0,.219,0,.043,.017,.145,leaf);
        box(0,.232,0,.025,.033,.023,'#48904b')
      })
    }
    function apples(){
      // Trim the stem and leaf on the first cut so they cannot float
      // between two pieces when the player spreads out the slices.
      const trim=batch.cuts?.length?batch.cuts.length===1&&!done?1-smooth(tr):0:1;
      sliceMesh('appleFruit',box=>{
        for(const [x,y,z,w,h,d,tint,material] of rig('appleFruit')){
          const k=['bark','chestnut','timber','moss','leaf','lime'].includes(material)?trim:1;
          if(k)box(.3696*x*k,.339*lerp(.61,y,k),.327*z*k,.3696*w*k,.339*h*k,.327*d*k,tint)
        }
      })
    }
    // Use one of the cut apple pieces, including its peel, for the slices
    // floating in honey and the preserved fruit visible on the toast.
    function appleSlice(x,y,z,w,angle,soft){
      if(w<.001)return;
      const s=sin(angle),c=cos(angle);
      const turn=([u,v,r])=>[x+c*u-s*r,y+v,z+s*u+c*r];
      place('appleSlice',0,0,0,w,.18*w,.49*w,(u,v,r,a,b,d,color)=>
        B(u,v,r,a,b,d,blend(color,sand,soft),turn))
    }
    function divideDough(){
      // Start with a log across the board. Each pair of cuts makes a
      // separate portion, then the selected one rounds up for rolling.
      const collect=smooth((settle-.18)/.82),s=1-collect;
      if(s){
        crumbs(flour,.74*s);
        for(const {a,b,mid,fan} of pieces(inputs[0])){
          const x=mid+.114*fan,w=(b-a)*s,z=.029*sin(14*mid)*settle;
          B(x,0,z,w,.043*s,.171*s,blend(dough,sand,.32));
          B(x,.043*s,z,w,.073*s,.216*s,dough);
          B(x,.116*s,z,w,.034*s,.163*s,blend(dough,white,.25));
          B(x,.15*s,z,w,.014*s,.091*s,flour)
        }
      }
      if(collect)place('doughPortions',0,0,0,.254*collect,.128*collect,.254*collect)
    }
    function rollPortion(){
      const {flat,height,depth,press,z}=rollShape(frame);
      const lift=drop('doughPortions'),diameter=2*depth,base=height*(1-flat);
      // Flatten the small ball without growing a rectangular sheet. Split
      // the round tiers at the pin so its groove follows either direction.
      const bend=([u,v,r])=>{
        const amount=press*max(0,1-((r-z)/.08)**2)**2;
        return [u*(1+amount),v*(1-amount/height),r]
      };
      function tier(x,y,r,w,h,d,c){
        if(!press)return B(x,y,r,w,h,d,c);
        let a=r-d/2;
        for(const b of [z-.08,z-.04,z,z+.04,z+.08,r+d/2]){
          if(b<=a||b>r+d/2)continue;
          B(x,y,(a+b)/2,w,h,b-a,c,bend);
          a=b
        }
      }
      if(base)place('doughPortions',0,lift,0,diameter,base,diameter,tier);
      if(flat)place('smallSheet',0,lift+base,0,diameter,height*flat,diameter,tier)
    }
    function rolling(){
      const {flat,height,depth,press,z}=rollShape(frame);
      if(!flat)return knead(0,1);
      const bend=([u,v,r])=>{
        const amount=press*max(0,1-((r-z)/.09)**2)**2;
        return [u*(1+.9*amount),v*(1-amount/height),r]
      };
      if(flat===1)return cutDough({height,depth},press?bend:undefined,z);
      const w=lerp(.392,.5808,flat),d=2*depth;
      const h=height-lerp(.023,.003,flat);
      const edge=blend(dough,sand,.55*flat);
      const top=blend(blend(dough,white,.24),blend(dough,flour,.23),flat);
      // Split the three soft tiers either side of the contact line. The
      // trough follows the pin rather than sliding the entire ball with it.
      function tier(width,y,rise,depth,color){
        for(const f of [.52,.84,1]){
          const len=depth*lerp(f,1,flat)/2;
          const span=width*lerp(f===.52?1:f===1?.52:.84,1,flat);
          let a=-len;
          for(const b of [z-.09,z-.045,z,z+.045,z+.09,len]){
            if(b<=a||b>len)continue;
            B(0,y,(a+b)/2,span,rise,b-a,color,bend);
            a=b
          }
        }
      }
      crumbs(flour,.5+.5*flat);
      tier(w,0,h*.44,d,edge);
      tier(w*lerp(.92,1,flat),h*.44,h*.56,d*lerp(.85,1,flat),edge);
      tier(w*lerp(.73,1,flat),h,height-h,d*lerp(.61,1,flat),top);
      for(let i=0;i<21;i++){
        const size=(.006+.004*(i%3))*flat;
        B(.267*flat*sin(i*13.4),height,.123*flat*cos(i*1.82),size,.002,size*.71,flour,bend)
      }
    }
    function cutDough(shape=sheetSize(batch.thickness),bend,pin){
      const stored=has('wideStrips')?2:has('fineStrips')?8:has('cutNoodles')?4:0;
      const y=drop(has('eggSheet')?'eggSheet':has('doughSheet')?'doughSheet':inputs[0]);
      crumbs(flour);
      for(const {a,b,mid,lay} of pieces('doughSheet',stored)){
        // Unfold the cut sheet into ribbons. Their waviness shares a phase
        // across the sheet so that even neighbouring fine strips stay apart.
        const w=(b-a)*(1-.53*lay)/2,h=lerp(shape.height,.026,lay);
        const depth=lerp(shape.depth,.243+.014*cos(mid*61),lay);
        const tint=blend(dough,cream,lay),edge=blend(tint,sand,.55);
        // Keep a cross section exactly under the roller even when its
        // axis falls between the regular ribbon samples.
        const segments=!bend&&b-a<.008?(lay?6:2):12;
        const contact=bend?round(6+6*pin/depth):-1;
        let prev;
        for(let i=0;i<=segments;i++){
          const t=i===contact?pin/depth:i*2/segments-1,phase=4*t+mid*7;
          const x=mid*(1-.24*lay)+.028*lay*sin(phase);
          const v=y+lay*(.009*(1+sin(phase*2))+.012*t**4),z=depth*t+.013*lay*sin(mid*55);
          const corners=[[x-w,v,z],[x-w,v+h,z],[x+w,v+h,z],[x+w,v,z]];
          const ring=bend?corners.map(bend):corners;
          if(prev)for(let j=0;j<3;j++){
            const color=j===1?blend(tint,flour,.23+.08*cos(i*1.4)):edge;
            mesh.face([prev[j],prev[j+1],ring[j+1],ring[j]],color)
          }
          if(i===0||i===segments)mesh.face(ring,edge);
          prev=ring
        }
        // Flour dust belongs to the sheet and stays put between cuts.
        for(let i=0;i<21&&lay<.14;i++){
          const r=.267*sin(i*13.4),size=.006+.004*(i%3);
          if(r>a+size/2&&r<b-size/2)
            B(r,y+h,.123*cos(i*1.82),size,.002*(1-lay/.14),size*.71,flour,bend)
        }
      }
    }
    function loaf(){
      crumbs(sand);
      sliceMesh('bread',box=>place('bread',0,0,0,.5808,.176,.307,box))
    }
    function dryBread(lift,height=.13,box=B){
      place('dryBread',0,lift,0,.504,height,.322,
        (x,y,z,w,h,d,c)=>box(x,y,z,w,h,d,blend(c,'#582518',.57)))
    }
    function crushing(){
      const {work,press,z,height}=crushShape(frame);
      if(!work)return dryBread(drop('dryBread'));
      // The dry crust cracks into fragments as the roller passes over it.
      // Short strokes give larger pieces. Releasing the pin settles the pile.
      let index=0;
      const lift=drop('breadCrumbs');
      if(work<1)dryBread(0,height,(x,y,v,w,h,d,c)=>{
        const shrink=1-work**1.6;
        B(x+.012*work*sin(index++),y*shrink,v,w*shrink,h*shrink,d*shrink,c)
      });
      place('breadCrumbs',0,0,0,.559,.052,.355,(x,y,v,w,h,d,c)=>{
        const local=press*max(0,1-Math.abs(v-z)*6);
        const shift=.023*local+.027*(1-work);
        B(x+shift*sin(index),lift+y*work,v+shift*cos(index++),w*work,h*work,d*work,c)
      });
      for(let i=0;i<24;i++){
        const r=.017*work*(1-work+.72*press);
        B(.254*cos(i*3.5),.017*work*press,z+.083*sin(i*3.1),r,r*.64,r*.71,i%2?sand:oak)
      }
    }
    function breadSlice(y,drying=0){
      for(const x of [-.136,.136])for(const z of [-.091,.091]){
        const crust=oven?toast(blend(oak,'#75332b',cooked)):oak;
        B(x,y,z,.264,.047,.172,crust);
        B(x,y+.041,z,.264,.017,.172,blend(sand,'#8f451e',drying));
        B(x,y+.058,z,.237,.009,.149,blend(cream,'#7a341d',drying))
      }
      for(let j=0;j<16;j++){
        const size=.011+j%3*.004;
        B(.227*cos(j*3.8),y+.067,.145*sin(j*3.1),size,.001,size*.65,blend('#facc88','#461e19',drying))
      }
    }
    function spread(y,rows){
      const cheese=has('cheese')||has('cheeseSlice');
      const apple=has('appleJam');
      const [dark,light]=apple?['#e78b27','#ffd775']:has('strawberryJam')?['#c6193a','#ff7882']:
        has('blueberryJam')?['#623494','#b690ef']:[toast(blend('#ffbd28','#d46b1c',cooked)),toast(blend('#fff490','#ffc450',cooked))];
      for(let i=0;i<3;i++){
        const amount=clamp(rows-i);
        if(!amount)continue;
        const [x,v,u,w]=Kitchen.target('spread',i);
        const a=point(x,v),b=point(u,w),z=(a[2]+b[2])/2;
        const width=Math.abs(b[0]-a[0])+.044;
        const center=lerp(a[0],b[0],amount*.5);
        for(const side of [-1,1]){
          const left=max(center-width*amount/2,side<0?-.24:.012);
          const right=min(center+width*amount/2,side<0?-.012:.24);
          B((left+right)/2,y+.067,z,right-left,.015,.103,dark)
        }
        for(let j=0;j<6;j++){
          const t=clamp(amount*6-j);
          const u=(i%2?-1:1)*(-.18+j*.073),v=z+.018*sin(j*8+i);
          B(u,y+.082,v,.035*t,.005,.013,light);
          if(cheese)B(u,y+.082,v-.021,.026*t,.01*(1-cooked),.014,sand)
          if(apple&&j%2===0)B(u,y+.082,v-.019,.022*t,.007,.012,'#db4c38')
        }
        if(apple&&i!==1)for(const side of [-1,1]){
          const w=.124*smooth((amount-(side<0?.2:.7))/.3);
          const x=side*.116;
          appleSlice(x,y+.087,z,w,side*(i?.52:-.32),.22);
          if(w)floatSpices(x,z,w*.34,y+.087+.18*w)
        }
        if(tool==='spread'&&pulse&&i===(n-1)%3)
          B(lerp(a[0],b[0],min(tr,amount)),y+.082,z,.065*pulse,.008,.076*pulse,light)
      }
      if(oven){
        for(const x of [-.143,.078]){
          const h=cooked*(x<0?.033:.066);
          B(x,y+.082-h,.173,.038,h,.015,toast(gold));
          B(x,y+.081-h,.181,.03,h*.6,.008,dark)
        }
      }
      // Keep active strokes visible before the gesture is accepted.
      const stride=max(1,Math.ceil(marks.length/40));
      for(let i=0;tool==='spread'&&i<marks.length;i+=stride){
        const [a,,c]=point(...marks[i]);
        const x=max(-.215,min(.215,a)),z=max(-.124,min(.124,c));
        B(x,y+.067,z,.068,.02,.081,dark)
      }
    }
    // The pastry keeps one mesh from the last fold through the oven and
    // serving. Colour each piece toward its baked counterpart as it rises.
    const crust=(batch.thickness??2)-2,pieHeight=.119+.021*crust,pieSize=.468;
    function pie(y,heat=0){
      const raw=rig('rawApplePie'),baked=rig('applePie');
      const size=pieSize+.026*heat,height=pieHeight+.027*heat;
      raw.forEach(([x,v,z,w,h,d,color],i)=>{
        const tint=blend(color,baked[i][6],clamp(heat*(v<.45?1.18:1)));
        B(x*size,y+v*height,z*size,w*size,h*height,d*size,toast(tint))
      })
    }
    function fillPie(){
      const {grab,release}=frame,stage=done?4:n,ease=smooth(tr);
      const first=batch.fold||frame.side||-1;
      const t=grab==='fold'?stage+stroke:release?.grab==='fold'?
        stage-(1-ease)*(1-release.stroke):stage;
      if(t>=4)return pie(0);
      const {height,depth}=sheetSize(batch.thickness);
      const curl=side=>clamp(t-(side===first?2:3));
      const left=smooth(curl(-1)),right=smooth(curl(1)),form=max(left,right);
      const raw=rig('rawApplePie'),parts=ItemModels.applePieParts;
      const rim=parts.base.length,fruit=rim+parts.rim.length,lattice=fruit+parts.fruit.length;
      const top=raw[rim][1],rise=lerp(height/top,pieHeight,form),size=pieSize;
      // Leave the untouched half of the rectangle spread out on the board.
      if(!form)cutDough();
      else{
        crumbs(flour,1-(left+right)*.5);
        for(let i=0;i<rim;i++){
          const [x,y,z,w,h,d,c]=raw[i];
          const a=lerp(-.2904,(x-w/2)*size,left),b=lerp(.2904,(x+w/2)*size,right);
          B((a+b)/2,y*rise,z*size*form,b-a,h*rise,lerp(2*depth,d*size,form),blend(dough,c,form))
        }
      }
      // The stack is carried in the right hand. Lay it on the actual upper
      // surface of the sheet, then spread the fruit under the curling edge.
      if(form<1){
        const landing=release?.grab==='appleSlices',held=grab==='appleSlices';
        const p=stage<2?0:landing?ease:1;
        const [x,y,z]=held||landing?grip(held?frame:{...frame,...release}):
          [.377,.082+drop('appleSlices'),-.098];
        const base=lerp(y-.082,top*rise,p*p);
        place('appleSlices',x*(1-p),base,z*(1-p),.162+.115*p,.082*(1-form),.114+.091*p)
      }
      if(!form)return;
      for(let i=rim;i<lattice;i++){
        const [x,y,z,w,h,d,c]=raw[i];
        const amount=i>=fruit?form:x<-.01?left:x>.01?right:form;
        B(x*size,(top+(y-top)*amount)*rise,z*size,w*size,h*rise*amount,d*size,c)
      }
      // Cut the lattice along its centre. Each half travels over the fruit
      // with the matching hand and settles exactly against the other half.
      for(const side of [-1,1]){
        const fold=curl(side);
        if(!fold)continue;
        const part=smooth(fold),lift=.104*sin(PI*fold);
        const tip=flap(fold).x-flap(1).x*fold,hinge=lerp(.301,.2,part);
        const bend=([u,v,z])=>[side*lerp(tip,hinge,u/.2),v+lift*(1-u/.2),z];
        for(let i=lattice;i<raw.length;i++){
          const [x,y,z,w,h,d,c]=raw[i];
          const a=max(0,side*x-w/2),b=side*x+w/2;
          if(b<=a)continue;
          B((a+b)*size/2,rise*y,z*size,(b-a)*size,h*rise,d*size,c,bend)
        }
      }
    }
    function chopped(id,edges){
      const gather=edges?settle:1;
      const width=lerp(has('tomato')?.3696:.5808,.353,gather);
      const cuts=batch.cuts,last=cuts?.at(-1);
      const fresh=edges&&!done&&tr<1&&cuts.indexOf(last)===cuts.length-1;
      const blade=fresh?point(last,55)[0]:0;
      // A new knife plane spreads the mince a little further. Keep the
      // scatter tied to distinct cuts, so a repeated stroke changes nothing.
      const count=edges?edges.length-2-(fresh?1-smooth(tr):0):0;
      const fine=clamp((count-7)/18);
      const height=lerp(.109-.044*fine,.132,gather);
      place(id,0,drop(id),0,width,height,.285,(x,y,z,w,h,d,c)=>{
        const toss=fresh?.027*sin(PI*tr)*clamp(1-Math.abs(x-blade)/.11):0;
        B(x,y+toss,z+toss*sin(x*56),w,h,d,c)
      });
      if(gather===1)return;
      const bits=rig(id);
      for(let i=0;i<min(28,count);i++){
        const a=i*2.4,r=.48+.045*cos(8*i)+.029*fine;
        const size=(.033-.004*(i%3))*(1-.35*fine)*(1-gather)*clamp(count-i);
        B(width*r*cos(a),0,.33*r*sin(a),size,.62*size,.83*size,bits[(i*7)%bits.length][6])
      }
    }
    function dumpling(id,formed=1){
      const a=(1-formed)*PI/2,c=cos(a),s=sin(a);
      const turn=formed<1?([x,y,z])=>[c*x-s*z,y,s*x+c*z]:undefined;
      place(id,0,drop(id),0,.377*(.72+.28*formed),.164*formed,.191*(.46+.54*formed),
        (x,y,z,w,h,d,color)=>B(x,y,z,w,h,d,color,turn))
    }
    const bunHeight=.246+.012*crust;
    function bun(id,formed=1){
      if(Cooking.isBun(id))return place(id,0,drop(id),0,.373,.276,.373);
      // The shoulders round out first. The fluted cap draws in towards
      // the centre as the other hand closes the last side of the wrapper.
      place(id,0,drop(id),0,.338,bunHeight,.338,(x,y,z,w,h,d,c)=>{
        const open=1+.48*(1-formed)*smooth((y/bunHeight-.3)/.44);
        B(x*open,y*formed,z*open,w,h*formed,d,blend(dough,c,formed))
      })
    }
    function gatherBun(shape,left,right,sealed){
      if(!left&&!right)return cutDough();
      if(sealed===1)return;
      crumbs(flour,1-(left+right)*.5);
      let prev;
      // Sixteen spokes form eight pleats. The corners of the untouched
      // half are still at the original sheet's corners until lifted.
      for(let j=0;j<=16;j++){
        const angle=j%16*PI/8,c=cos(angle),s=sin(angle),ridge=j%2?-1:1;
        const t=lerp(left,right,smooth(.5+c));
        const spoke=[0,1].map(inside=>bunProfile.map(knot=>{
          const [x,y,z]=pleat(shape,knot,c,s,ridge,t,inside);
          return [x*(1-.3*sealed),y*(1-.5*sealed),z*(1-.3*sealed)]
        }));
        if(prev){
          for(const inside of [0,1]){
            const a=prev[inside],b=spoke[inside];
            const color=inside?blend(dough,flour,.23):blend(dough,sand,.18);
            for(let i=1;i<a.length;i++){
              const tint=i<4?color:blend(color,ridge>0?white:sand,.24*t);
              mesh.face(i===1?[a[0],a[1],b[1]]:[a[i-1],a[i],b[i],b[i-1]],tint)
            }
          }
          mesh.face([prev[0].at(-1),prev[1].at(-1),spoke[1].at(-1),spoke[0].at(-1)],blend(dough,sand,.44))
        }
        prev=spoke
      }
    }
    function wrapFilledDough(minces,large){
      const {grab,release}=frame,stage=done?4:n;
      const first=batch.fold||frame.side||release?.side||-1;
      const t=grab==='fold'?stage+stroke:release?.grab==='fold'?
        stage-(1-smooth(tr))*(1-release.stroke):stage;
      const left=clamp(t-(first<0?2:3)),right=clamp(t-(first>0?2:3));
      const curl=max(left,right),sealStart=large?.55:.35;
      const sealed=smooth((min(left,right)-sealStart)/(1-sealStart));
      const shape=large?sheetSize(batch.thickness):wrapperSize(batch.thickness);
      const {height,depth}=shape;
      const lift=drop('smallSheet');
      if(large)gatherBun(shape,left,right,sealed);
      else if(!curl&&has('smallSheet'))place('smallSheet',0,lift,0,depth*2,height,depth*2);
      else if(curl&&sealed<1){
        // Split the round skin along the two folds. The untouched side
        // stays flat, then the two raised edges meet over the filling.
        const c=cos(PI*sealed/2),s=sin(PI*sealed/2);
        const turn=([x,y,z])=>{
          const [u,v]=curlWrapper(x,y,depth,x<0?left:right);
          const r=z*(1-.23*curl);
          return [c*u+s*r,v*(1-sealed*sealed),c*r-s*u]
        };
        place('smallSheet',0,0,0,depth*2,height,depth*2,(x,y,z,w,h,d,c)=>{
          for(let j=-6;j<6;j++){
            const a=max(x-w/2,j*depth/6),b=min(x+w/2,(j+1)*depth/6);
            if(b>a)B((a+b)/2,y,z,b-a,h,d,c,turn)
          }
        })
      }
      // Reserve the same pickup spots even when the player puts the
      // fillings down before the wrapper, in either ingredient order.
      const pair=minces.length===2;
      if(sealed<1)for(const [i,key] of minces.entries()){
        const side=pair&&i===0?-1:1,placed=stage>=(side<0?1:2);
        const held=grab==='mince'&&(frame.side||1)===side;
        const landing=!grab&&release?.grab==='mince'&&(release.side||1)===side;
        const p=placed?(landing?smooth(tr):1):0;
        const [x,y,z]=held||landing?grip(held?frame:{...frame,...release}):
          [side*(large?.369:.343),.086+drop(key),-.099];
        const a=1-sealed;
        place(key,x*(1-p),lerp(y-.086,height,p*p),lerp(z,pair?side*.052:0,p),
          lerp(large?.151:.17,large?.164:.132,p)*a,.086*a,(.155+(pair?-.021:.061)*p)*a)
      }
      if(sealed){
        const id=frame.output||Kitchen.match('cuttingBoard',inputs).output;
        if(large)bun(id,sealed);
        else dumpling(id,sealed)
      }
    }
    function filling(){
      const stored=has('cheeseDough')||has('butterDough'),stage=stored||done?4:n;
      const butterOnly=has('butterDough')||has('butter')&&!has('cheese');
      const {grab,release}=frame,settling=!stored&&!grab&&!added&&tr<1;
      const ease=smooth(tr);
      // Continue each motion from the last pose on release, including when
      // the player starts with the right flap or skips butter entirely.
      const t=grab?stage+stroke:settling?max(0,stage-(1-ease)*(1-(release?.stroke||0))):stage;
      const closed=clamp((t-2)/2),first=batch.fold||frame.side||-1;
      const y=drop('cheeseDough')+drop('butterDough');
      // A thicker sheet makes a plumper parcel even after both ends close.
      const form=smooth(t-2),rise=1+.16*crust*form;
      const shape=sheetSize(lerp(batch.thickness??2,2,form));
      const skin=blend(dough,cream,closed),top=shape.height,depth=2*shape.depth;
      if(!closed)cutDough();
      else{
        crumbs(flour,1-.5*closed);
        B(0,y,0,.187,top,depth-.115*closed,skin)
      }

      // Lift only the food. The butter paper stays on the board until empty.
      for(const key of ['butter','cheese']){
        if(!has(key)||closed===1)continue;
        const butter=key==='butter',placed=stage>=(butter?1:2);
        const held=grab===key,landing=settling&&release?.grab===key;
        const p=placed?(landing?ease:1):0;
        const start=held||landing?grip(held?frame:{...frame,...release}):
          [butter?-.367:.367,(butter?.071:.087)+drop(key),-.10];
        const x=start[0]*(1-p),z=start[2]*(1-p);
        const height=lerp(butter?.057:.087,butter?.009:.042,p);
        const base=top+(!butter&&has('butter')?.009:0);
        const bottom=lerp(start[1]-(butter?.057:.087),base,p*p);
        if(butter){
          const paper=1-p;
          band(-.367,drop(key),-.10,.149*paper,.014,.111*paper,'#e7f4fa');
          band(x,bottom,z,.14+.057*p,height,.087+.146*p,gold);
          B(x,bottom+height,z,.112*(1-p),.004,.069,cream);
          for(let i=0;i<7;i++)
            B(x+.053*cos(i*2.7),bottom+height,z+.072*sin(i*2.7),.047*p,.003,.016,cream);
        }else place(key,x,bottom,z,.146+.022*p,height,.153)
      }

      if(!closed)return;
      for(const side of [-1,1]){
        const fold=clamp(t-(side===first?2:3));
        const {root,a,b,scale,u,v}=flap(fold);
        const curl=smooth(fold/.52);
        function strip(x,h,angle){
          const c=cos(angle),s=sin(angle);
          return ([r,q,z])=>[side*(x+scale*r*c-q*s),
            y+rise*(h+scale*r*s+q*c+(top-.042)*(1-curl)*(q/.042+.5)),z]
        }
        const inside=strip(root,.021,a),edge=strip(u,v,b);
        B(.039,-.021,0,.082,.042,lerp(depth,.321,curl),skin,inside);
        B(.027,-.021,0,.075,.042,lerp(depth,.268,curl),skin,edge);
        B(.077,-.021,0,.033,.042,lerp(depth,.222,curl),skin,edge);
        B(.098,-.019,0,.025,.038,lerp(depth,.165,curl),skin,edge);
        for(let i=0;i<5;i++){
          const z=.104*sin(i*2.35+side);
          B(.034+.017*cos(3*i+side),.021,z,.02,.002,.011,flour,edge)
        }
        // Pinch the two ends shut and leave small pleats along the seam.
        band(0,y,side*.133,.216,(.042+.066*closed)*rise,.084*closed,skin);
        band(0,y+.042*rise,side*.109,.166,.083*closed*rise,.079*closed,skin);
        for(let i=-1;i<=1;i++)
          B(.094,-.029,i*.058+side*.013,.032,.012*fold,.028,blend(skin,flour,.62),edge);
      }
      const pat=butterOnly?smooth((closed-.8)/.2):0;
      if(pat){
        band(0,y+.136*rise,0,.095*pat,.011*pat*rise,.073*pat,gold);
        B(0,y+.147*rise,0,.065*pat,.012*pat*rise,.048*pat,'#ffe874')
      }
    }
    function layers(t){
      const salad=has('tomatoSlices');
      if(salad)tomatoes();
      else breadSlice(drop('breadSlices'));
      for(let i=0;i<2;i++){
        const a=smooth((t-i-.14)/.86);
        if(!a)continue;
        const [x]=target(i,'layer'),lift=i===(n-1)%2?.055*pulse:0;
        if(salad){
          for(let j=0;j<6;j++){
            const v=(j-2.5)*.044;
            B(x+.056*cos(j*2.4),.071+lift,v,.04*a,.027,.037*a,gold);
            B(x+.056*cos(j*2.4),.098+lift,v,.04*a,.007,.037*a,cream);
            B(x*.52,.068+lift,v,.056*a,.013,.031*a,leaf)
          }
        }else{
          band(x,.067+lift,0,.255*a,.016,.31,leaf);
          for(const v of [-.074,.074])tomatoSlice(x,.083+lift,v,.071*a);
          B(x,.083+.043*a+lift,0,.186*a,.018,.173*a,cream)
        }
      }
      // Leave the sandwich open for further taps until the player finishes.
      if(!salad&&settle)breadSlice(.145+.104*(1-settle))
    }
    // Both the custard and the chop take slices from the same pile. A
    // plain chop reuses the base of the apple-topped model without fruit.
    function appleLayer(y,amount,heat=0,motion){
      const pork=has('porkChop')||has('applePorkPrep')||has('roastPork')||has('applePork');
      const raw=rig(pork?'applePorkPrep':'applePuddingMix'),baked=rig(pork?'applePork':'applePudding');
      const {dish=[],base,fruit}=pork?ItemModels.applePorkParts:ItemModels.applePuddingParts;
      const start=dish.length+base.length,rim=raw[dish.length][1],surface=raw[start][1];
      const width=pork?.5808-.064*heat:.534,depth=pork?.404-.046*heat:.38;
      // The meat contracts and turns pale before browning. The custard
      // rises inside the ceramic rim, which never swells or chars.
      const rise=pork?.128/surface+.008*heat:.161;
      const at=v=>y+rise*v+(pork?0:.064*heat*clamp((v-rim)/(surface-rim)));
      function tint(i){
        const color=raw[i][6];
        if(i<dish.length)return color;
        if(pork&&i<start){
          const pale=blend(color,'#ffdbaf',.58*smooth(heat/.55));
          return toast(blend(pale,baked[i][6],smooth((heat-.24)/.76)))
        }
        return toast(blend(color,baked[i][6],heat))
      }
      function baseMesh(box){
        for(let i=0;i<start;i++){
          const [x,v,z,w,h,d]=raw[i];
          box(x*width,at(v),z*depth,w*width,at(v+h)-at(v),d*depth,tint(i))
        }
      }
      if(pork&&tool==='cut'&&batch.cuts?.length)return sliceMesh('porkChop',baseMesh);
      baseMesh(B);
      if(has('appleSlices')&&amount<1){
        const stack=1-amount,span=1-amount**5;
        place('appleSlices',.377,drop('appleSlices'),-.098,.162*span,.082*stack,.114*span)
      }
      // Lift fresh pieces off the pile. Further taps settle the existing
      // slices without putting a cap on how often the player can work.
      let index=start;
      for(let i=0;i<fruit.length;i++){
        const count=fruit[i].length;
        const spread=smooth(amount*fruit.length-i);
        if(!spread){index+=count;continue}
        const carry=motion&&i>=motion.first?motion.carry:0;
        const lift=motion&&(i>=motion.first||i===motion.index)?motion.lift:0;
        const center=raw[index][0]*width;
        const bottom=lerp(at(surface),.082,carry)+lift;
        for(let j=0;j<count;j++,index++){
          const [x,v,z,w,h,d]=raw[index];
          const dx=lerp(center,.377,carry)+(x*width-center)*spread;
          const dz=lerp(z*depth,-.098+z*.11,carry);
          B(dx,bottom+rise*(v-surface)*spread,dz,w*width*spread,rise*h*spread,d*depth,tint(index))
        }
      }
    }
    function sandwich(cod){
      const {bottom,meat}=cod?ItemModels.codBurgerParts:ItemModels.porkSandwichParts;
      const boxes=rig(cod?'codBurger':'porkSandwich');
      const steak=bottom.length,cover=steak+meat.length;
      const {stack,meatX,meatLift,coverX,coverZ,coverLift}=sandwichMotion(frame);
      const width=.382+.095*stack,depth=.308+.044*stack,height=.229;
      // Slide out the lower bread, lift the chop across, then cap it
      // with the remaining slice. Leave the browned edge visible.
      for(let i=0;i<boxes.length;i++){
        const [x,v,z,w,h,d,c]=boxes[i];
        let dx,dz,dy;
        if(i<steak){
          dx=-.187*(1-stack);dz=.068*(1-stack);dy=drop('breadSlices')
        }else if(i<cover){
          dx=meatX;dz=-.025*(1-stack);
          dy=drop(cod?'friedCod':'roastPork')-height*boxes[steak][1]*(1-stack)+meatLift
        }else{
          dx=coverX;dz=coverZ;
          dy=drop('breadSlices')-height*(boxes[cover][1]-boxes[steak][1])*(1-stack)+coverLift
        }
        B(dx+x*width,dy+v*height,dz+z*depth,w*width,h*height,d*depth,c)
      }
    }
    function coating(){
      const rings=has('squidRings')||has('breadedSquid');
      const width=.479,depth=.399,height=rings?.077:.119;
      if(coated)return place(coated,0,drop(coated),0,width,height,depth);
      const {side,t,amount}=coatMotion(frame);
      const dust=clamp(amount),crumb=clamp(amount-1);
      // Both piles are independent of ingredient order. As each handful
      // leaves the board, the next pile stays put for the following tap.
      const offset=seafood?.343:.135;
      if(has('flour')&&dust<1){
        const y=drop('flour'),s=1-dust;
        band(-offset,y,-.032,.168*s,.03*s,.204*s,flour);
        band(-offset,y+.03*s,-.032,.132*s,.025*s,.145*s,white);
        for(let i=0;i<13;i++)
          B(-offset+.089*s*cos(i*2.4),y,-.032+.11*s*sin(i*2.4),.023*s,.014*s,.019*s,flour)
      }
      if(has('breadCrumbs')&&crumb<1){
        const s=1-crumb;
        place('breadCrumbs',offset,drop('breadCrumbs'),-.032,.177*s,.071*s,.214*s)
      }
      if(!seafood)return;
      const raw=rig(seafood),lift=drop(seafood);
      if(!amount&&!t)return place(seafood,0,lift,0,width,height,depth);
      // Squid can only be collected after both passes, so its light dusting
      // is a transient tint on the original hollow arcs.
      const floured=rings?raw.map(b=>[...b.slice(0,6),b[7]==='nacre'?white:flour]):rig('flouredCod');
      const breaded=rig(rings?'breadedSquid':'breadedCod');
      if(crumb)morph(floured,breaded,crumb,lift,width,height,depth);
      else morph(raw,floured,dust,lift,width,height,depth);
      // Aim at the model's crumb positions so the holes remain clear.
      if(t>0&&t<1)for(let i=raw.length;i<breaded.length;i++){
        const [x,y,z,,,,color]=breaded[i];
        const u=clamp((t-.13-.21*(i%7)/6)/.56);
        if(!u||u===1)continue;
        const arc=sin(PI*u),s=(side<0?.011:.018)*arc;
        B(lerp(side*offset,x*width,u),lerp(.058,y*height,u)+.132*arc,
          lerp(-.032,z*depth,u),s,.73*s,.91*s,side<0?flour:color)
      }
    }
    function board(){
      // Keep extra ingredients next to the working area until they're used.
      const progress=done?n:max(0,n-1+smooth(tr))+stroke;
      if(tool==='cut'&&batch.cuts?.length&&Cooking.minceOf(inputs[0])){
        const {output,edges}=Kitchen.cutInfo(batch);
        if(Cooking.isMince(output))return chopped(output,edges)
      }
      if(rawDumpling)return dumpling(rawDumpling);
      if(Cooking.isRawBun(inputs[0]))return bun(inputs[0]);
      if(has('smallSheet')||inputs.some(Cooking.isMince)){
        const minces=Cooking.orderedMinces(inputs);
        const large=has('doughSheet')||has('eggSheet');
        if(!large&&!has('smallSheet')&&minces.length===1)return chopped(minces[0]);
        return wrapFilledDough(minces,large)
      }
      if(has('doughPortions'))return rollPortion();
      if(has('tofu')){
        if(tool==='cut'&&batch.cuts?.length)
          return sliceMesh('tofu',box=>place('tofu',0,0,0,.5808,.149,.308,box));
        return place('tofu',0,drop('tofu'),0,.5808,.149,.308)
      }
      if(has('tofuCubes'))return place('tofuCubes',0,drop('tofuCubes'),0,.47,.136,.325);
      if(has('soyMilk'))return place('soyMilk',0,drop('soyMilk'),0,.406,.19,.406);
      if(has('soybean')||has('roastedSoybeans')||has('soyMeal'))return place(inputs[0],0,drop(inputs[0]),0,.46,.128,.35);
      if(has('cabbage')){
        if(tool==='cut'&&batch.cuts?.length)
          return sliceMesh('cabbage',box=>place('cabbage',0,0,0,.5808,.228,.329,box));
        return place('cabbage',0,drop('cabbage'),0,.5808,.228,.329)
      }
      if(has('cabbageSlices'))return place('cabbageSlices',0,drop('cabbageSlices'),0,.422,.106,.336);
      if(has('dryBread'))return tool==='crush'?crushing():dryBread(drop('dryBread'));
      if(coated||has('squidRings')||has('codFillets')||has('breadCrumbs')&&has('flour'))return coating();
      if(has('breadCrumbs'))return place('breadCrumbs',0,drop('breadCrumbs'),0,.559,.052,.355);
      if(has('goldenTuna')||has('squid')||has('cod')){
        const depth=has('squid')?.313:.372;
        if(tool==='cut'&&batch.cuts?.length)
          return sliceMesh(seafood,box=>place(seafood,0,0,0,.5808,.168,depth,box));
        return place(seafood,0,drop(seafood),0,.5808,.168,depth)
      }
      if(has('tunaSteaks'))return place(seafood,0,drop(seafood),0,.479,.119,.399);
      if(has('flour')||has('waterJug')||has('egg')){
        if(has('flour'))knead(0);
        // Once work starts the character holds the second ingredient.
        if(!tool&&has('waterJug'))place('waterJug',.35,drop('waterJug'),-.085,.205,.2,.17);
        if(!tool&&has('egg'))place('egg',.337,drop('egg'),-.06,.122,.15,.122);
        return
      }
      if(has('wetFlour')||has('eggFlour'))return knead(n+stroke,tool==='knead'?worked(n+stroke):0);
      if(has('tomato'))return tomatoes();
      if(has('appleFruit'))return apples();
      if(has('rawApplePie'))return pie(drop('rawApplePie'));
      if(has('bread'))return loaf();
      if(Cooking.isDough(inputs[0]))return tool==='cut'?divideDough():tool==='roll'?rolling():knead(0,1);
      if(has('doughSheet')||has('eggSheet')){
        if(has('appleSlices'))return fillPie();
        if(has('cheese')||has('butter'))return filling();
        return cutDough()
      }
      if(has('porkSlices'))return place('porkSlices',0,drop('porkSlices'),0,.416,.11,.378);
      if((has('roastPork')||has('friedCod'))&&has('breadSlices'))return sandwich(has('friedCod'));
      if(has('puddingMix')||has('porkChop')){
        const motion=tool==='layer'&&n&&!done?appleMotion(frame):null;
        const amount=motion?worked(n-1+motion.travel):tool==='layer'?worked(progress):0;
        return appleLayer(drop('puddingMix')+drop('porkChop'),amount,0,motion)
      }
      if(has('applePuddingMix')||has('applePorkPrep'))return appleLayer(drop(inputs[0]),1);
      if(has('appleSlices'))return place('appleSlices',.377,drop('appleSlices'),-.098,.162,.082,.114);
      if(strips)return cutDough();
      if(has('cheeseDough')||has('butterDough'))return filling();
      if(has('breadSlices')||has('cheeseSlice')||has('tomatoSlices')){
        if(tool==='layer')layers(2*worked(progress));
        else if(has('tomatoSlices'))tomatoes();
        else{
          breadSlice(drop('breadSlices'));
          if(tool==='spread'||has('cheeseSlice'))spread(0,has('cheeseSlice')?3:3*worked(progress))
        }
        if(settle===1)return
      }
      const props=inputs.filter(k=>!['tomatoSlices','breadSlices','cheeseSlice'].includes(k));
      for(let i=0;i<props.length;i++){
        const k=props[i],jar=k.endsWith('Jam'),side=props.length>1?i*2-1:1;
        const aside=props.length<inputs.length;
        const w=aside?.144*(1-settle):.227;
        place(k,aside?side*.348:props.length>1?side*.139:0,drop(k),aside?-.16:0,
          w,w*(jar?1.14:.75),w)
      }
    }
    // Each step retains the order of its input boxes. Extra boxes for
    // crumbs, grill marks or melted cheese come in last.
    function morph(raw,result,t,lift,width,height,depth,box=B){
      for(let i=0;i<result.length;i++){
        const b=result[i],a=raw[i]||b;
        const size=raw[i]?1:smooth((t-.12)/.88);
        if(!size)continue;
        const v=k=>t===1?b[k]:lerp(a[k],b[k],t);
        box(v(0)*width,lift+v(1)*height,v(2)*depth,v(3)*width*size,v(4)*height*size,v(5)*depth*size,
          toast(blend(a[6],b[6],t)))
      }
    }
    function roastSeafood(){
      const output=frame.output||Kitchen.match('oven',inputs)?.output;
      const lift=drop(seafood)*.48;
      const rings=has('squidRings'),steak=has('tunaSteaks');
      const width=(rings?.452:.58)-.042*cooked,depth=(rings||steak?.386:.328)-.027*cooked;
      const height=(rings?.082:steak?.133:.156)-.014*cooked;
      const topping=has('butter')?'butter':has('cheese')?'cheese':'';
      morph(rig(seafood),rig(output||seafood),cooked,lift,width,height,depth);
      if(topping&&cooked<1)
        place(topping,-.027,lift+height*(1-.28*cooked)+drop(topping)*.48,0,
          .139+.024*cooked,.064*(1-cooked),.112)
    }
    function patties(){
      // Until the egg sets, show the two heaps of mince and the yolk
      // separately. The patties firm up first and brown on the hot rack.
      const set=smooth(heat/37),loose=1-set;
      if(loose){
        const size=.21-.042*set;
        for(const key of ['tofuMince','porkMince'])if(has(key))
          place(key,key==='tofuMince'?-.124:.124,drop(key)*.48,.059,size,.116*loose,size*.84);
        if(has('egg')){
          const y=drop('egg')*.48;
          band(0,y,-.091,size,.019*loose,size*.71,white);
          yolk(0,y+.019*loose,-.091,loose)
        }
      }
      if(set)place('tofuPatties',0,0,0,.459,.098,.359,
        (x,y,z,w,h,d,c)=>B(x,y*set,z,w,h*set,d,toast(blend(y>.064?cream:'#de9d82',c,cooked))))
    }
    function baking(){
      const id=inputs[0],height=drop(id)*.48;
      if(id==='soybean'||id==='roastedSoybeans')
        return morph(rig(id),rig('roastedSoybeans'),id==='soybean'&&!done?cooked:1,height,.469,.12,.349);
      if(has('tofuMince')||has('porkMince')||has('egg'))return patties();
      if(seafood)return roastSeafood();
      if(Cooking.isRawBun(id)){
        const width=.338+.035*cooked,output=Kitchen.match('oven',inputs).output;
        return morph(rig(id),rig(output),cooked,height,width,lerp(bunHeight,.276,cooked),width)
      }
      if(id==='doughPortions'){
        const width=.254+.087*cooked;
        return morph(rig(id),rig('miniBread'),cooked,height,width,.128+.106*cooked,width)
      }
      if(id==='cheese'||id==='butter')return place(id,0,height,0,.139,.064,.112);
      if(id==='dryBread'||done&&frame.output==='dryBread')return dryBread(height);
      if(id==='bread'||id==='breadSlices'){
        if(done)return dryBread(height);
        // Drying is the one operation that needs to pass the usual
        // serving window. Both cuts get a dark crust only once dry.
        const drying=.36*smooth(heat/72)+.2*smooth((heat-70)/20)+(heat>90?.44:0);
        if(id==='breadSlices')return breadSlice(height,drying);
        const shrink=smooth(heat/100);
        return place('bread',0,height,0,.551-.047*shrink,.209-.079*shrink,.354-.032*shrink,
          (x,y,z,w,h,d,color)=>B(x,y,z,w,h,d,blend(color,'#592517',.82*drying)))
      }
      if(id==='rawApplePie')return pie(height,cooked);
      if(id==='porkChop'||id==='applePorkPrep'||id==='applePuddingMix')return appleLayer(height,id==='porkChop'?0:1,cooked);
      const roast=(x,y,z,w,h,d,c)=>B(x,y,z,w,h,d,toast(c));
      if(id==='cheeseSlice'){
        breadSlice(height,.28*cooked+.72*scorch);spread(height,3);
        for(let i=0;i<9;i++){
          const r=cooked*(.017+i%3*.005);
          B(cos(i*7.3)*.181,height+.084,sin(i*4.3)*.123,r,.005,r*.72,toast('#d7751b'))
        }
        return
      }
      if(id==='puddingMix'){
        band(0,height,0,.514,.034,.367,'#638698');
        band(0,height+.034,0,.526,.034,.378,white);
        band(0,height+.068,0,.474,.042+.075*cooked,.318,toast(blend(cream,gold,cooked)));
        const y=height+.11+.075*cooked;
        band(0,y,0,.417,.014,.278,toast(blend(sand,oak,cooked)));
        for(let i=0;i<9;i++){
          B(cos(i*2.4)*.164,y+.014,sin(i*2.4)*.104,.062,.028-.019*cooked,.048,toast(blend(cream,'#923c24',cooked)))
        }
        return
      }
      // Raw loaves proof upwards. Their crust and individual scores darken
      // at different rates, and a hot rack browns the underside first.
      const key=id==='cheeseDough'?'cheeseBread':id==='butterDough'?'butterBread':'bread';
      place(key,0,height,0,.437+.114*cooked,.139+.07*cooked+.023*crust,.3+.054*cooked,
        (x,y,z,w,h,d,c)=>roast(x,y,z,w,h,d,blend(y>.082?flour:dough,c,cooked+(y>.072?0:.32*cooked*(1-cooked)))))
    }
    // The liquid coasts after the ladle moves. Keep the angular shear
    // bounded so neighbouring slices can drift without overtaking each other.
    const swirl=pot?frame.swirl||0:0;
    const current=i=>swirl+.14*sin(swirl*.77)*sin(i*3.72)+.09*cooked*sin(i*5+heat*.08);
    // Contact pushes food under the spoon locally, without changing its
    // heading or taking the rest of the contents along for the ride.
    const spoon=pot&&!done&&(tool==='stir'||fire)&&pointer?.down&&frame.active&&ladlePosition(frame);
    function dip(x,z,r=0){
      return spoon?smooth((.086+r*.86-Math.hypot(spoon[0]-x,spoon[1]-z))/.05):0
    }
    function floatSpices(x,z,r,height){
      if(spices)for(const p of spices){
        const overlap=(r+p.r-Math.hypot(p.x-x,p.z-z))/.024;
        if(overlap>0)p.y=lerp(p.y,max(p.y,height),smooth(overlap))
      }
    }
    function liquid(y,tint){
      if(spices)for(const p of spices){
        const a=current(p.x*27),{x,z}=p;
        p.x=x*cos(a)-z*sin(a);p.z=x*sin(a)+z*cos(a);
        p.angle+=1.36*a;p.y=y+.002
      }
      for(let i=0;i<12;i++){
        const a=(i-.5)*PI/6,b=(i+.5)*PI/6;
        mesh.face([[0,y,0],[.277*sin(a),y,.277*cos(a)],[.277*sin(b),y,.277*cos(b)]],tint)
      }
      // Fine curved glints trace the faster inner current on the surface.
      for(let i=0;i<6;i++){
        const r=.242-.031*i;
        const a=i*2.43+swirl*(.82+.09*i)+.005*heat;
        streak(y+.0016,r,a,.71,.008,blend(tint,white,.34))
      }
    }
    function streak(y,r,angle,arc,w,color){
      if(w<.001)return;
      let prev;
      for(let j=0;j<=6;j++){
        const t=j/6,a=angle-arc*t,width=w*(.18+.82*sin(t*PI))*.5;
        const radius=r*(1-.13*t);
        const point=d=>[cos(a)*(radius+d),y,sin(a)*(radius+d)];
        const pair=[point(width),point(-width)];
        if(prev)mesh.face([prev[0],prev[1],pair[1],pair[0]],color);
        prev=pair
      }
    }
    function simmer(y,tint){
      if(!fire&&(!done||!heat))return;
      // A rolling boil spreads around the rim. A few threads of steam
      // become a steady plume as the broth reaches serving temperature.
      const rolling=smooth((heat-60)/13),light=blend(tint,white,.7);
      const count=1+23*cooked+(coated?0:10*rolling+6*scorch);
      for(let i=0;i<count;i++){
        const t=(time*(.75+.3*fire)+i*.37)%1,r=.199+.052*sin(i*4.21),a=i+swirl*.78;
        const s=(.012+.02*t)*sin(PI*t)*clamp(count-i)*(1+.39*rolling);
        B(r*cos(a),y,r*sin(a),s,.003+.024*cooked*sin(t*PI),s,light)
      }
      const steam=(coated?4:9)*smooth((heat-39)/36),vapor=blend('#fff4d8','#a9775e',scorch);
      for(let i=0;i<steam;i++){
        const t=(time*.55+i*.27)%1,s=(.012+.01*rolling)*sin(PI*t)*clamp(steam-i);
        const lane=i%3-1,x=.134*lane+.026*sin(6*t+lane*1.7),z=-.129+.042*lane;
        const lift=y+.069+(.146+.218*rolling)*t;
        B(x,lift,z,s,1.92*s,s,vapor);
        B(x+.64*s*cos(6*t+lane*1.7),lift+2*s,z,.65*s,1.19*s,.65*s,vapor)
      }
    }
    function servingBowl(){
      // Give the plated noodles the same shape and toppings as in the pot.
      const rings=[[.114,0,'#144557'],[.12,.023,'#176471'],[.172,.032,'#167c85'],
        [.234,.078,'#218a8b'],[.274,.115,'#45c3b5'],[.289,.139,white],
        [.29,.155,'#e7fbeb'],[.274,.157,cream],[.269,.134]];
      for(let i=0;i<12;i++){
        const point=([r,h],n)=>[r*cos(n*PI/6),h,r*sin(n*PI/6)];
        for(let j=1;j<rings.length;j++){
          const a=rings[j-1],b=rings[j];
          mesh.face([point(a,i),point(a,i+1),point(b,i+1),point(b,i)],a[2])
        }
      }
    }
    // Soup and noodles start with the same six slices. Soup breaks them
    // down completely; tomato noodles retain a few soft wedges on top.
    function tomatoesInPot(y,tint,mixed=0){
      const slices=[[-.168,-.087,.057],[-.072,-.167,.048],[.136,-.113,.059],
        [-.113,.03,.046],[-.033,.159,.064],[.171,.064,.047]];
      return slices.map(([u,v,size],i)=>{
        const a=current(i),x=u*cos(a)-v*sin(a),z=u*sin(a)+v*cos(a);
        const melt=bowl?1:smooth((heat-3*i)/(51+i*4));
        const soft=mixed?.26*mixed+.74*melt:(i%2?.94:.45)*melt;
        const r=size*(1-soft),phase=i*2.4+heat*.05;
        const angle=i*1.66+.33+1.45*a+.3*cooked*sin(phase);
        const tilt=.17*cos(1.9*i)+.09*sin(phase),c=cos(angle),s=sin(angle);
        const h=y+drop('tomatoSlices')+(.014+.005*sin(phase))*(1-soft)-.064*dip(x,z,r);
        const turn=([u,v,w])=>{
          const t=v*sin(tilt)+w*cos(tilt);
          return [x+c*u-s*t,h+v*cos(tilt)-w*sin(tilt),z+s*u+c*t]
        };
        const juice=sin(PI*soft);
        streak(y+.001,Math.hypot(x,z),Math.atan2(z,x),.5+soft,.062*juice,blend(tint,red,.63*juice));
        if(r>.002){
          floatSpices(x,z,r,h+.57*r-drop('tomatoSlices'));
          tomatoSlice(0,0,0,r,(x,y,z,w,h,d,color)=>B(x,y,z,w,h,d,blend(color,tint,.57*soft),turn))
        }
        return [x,z,r]
      })
    }
    function porkInPot(y){
      // Fit the slices into the gaps between the tomatoes. They share the
      // slow broth current while the ends curl as they cook through.
      const pieces=[[-.172,.119,.95],[.01,-.038,-.98],[.087,.129,1.91],[.037,-.174,.45],[.191,-.025,1.02]];
      return pieces.map(([u,v,heading],i)=>{
        const angle=current(i+6),x=u*cos(angle)-v*sin(angle),z=u*sin(angle)+v*cos(angle);
        const soft=bowl?1:smooth((heat-i*2)/(47+4*i));
        const a=angle+heading+.24*sin(i*3+swirl+heat*.06),c=cos(a),s=sin(a);
        const len=.123-.019*soft,w=.053+.003*(i%2),h=.021+.008*soft;
        const base=y+.004-.047*dip(x,z,len*.4);
        const turn=([r,q,t])=>[x+c*r-s*t,base+drop('porkSlices')+q+.013*soft*(2*t/len)**2,z+s*r+c*t];
        for(const [r,q,t,b,e,d,color,material] of rig('porkSlice')){
          const pale=material==='ivory'?cream:material==='carmine'?'#b77856':'#efbf92';
          B(r*w,q*h,t*len,b*w,e*h,d*len,blend(color,pale,soft),turn)
        }
        floatSpices(x,z,len*.36,base+h+.006*soft);
        return [x,z,len*.46]
      })
    }
    function fry(){
      const oiled=has('cookingOil'),rings=coated==='breadedSquid';
      const oil=blend('#ffdb68','#d27a1f',cooked),y=-.045+drop('cookingOil')*.34;
      if(oiled)liquid(y,oil);
      if(has('tofuCubes')){
        const base=y-.018+drop('tofuCubes');
        morph(rig('tofuCubes'),rig('friedTofu'),cooked,base,.376-.021*cooked,.078+.012*cooked,.261,
          (x,b,z,w,h,d,c)=>{
            B(x,b,z,w,h,d,c);
            floatSpices(x,z,min(w,d)*.51,b+h)
          })
      }else if(coated){
        const base=(oiled?y-.014:-.232)+drop(coated);
        const width=rings?(oiled?.36-.017*cooked:.301):(oiled?.38-.022*cooked:.334);
        const depth=rings?width:oiled?.297-.02*cooked:.254;
        const height=rings?.052+.019*cooked:.073+.019*cooked;
        // Only tint the pieces already on the food. Plain floured cod
        // should never acquire the breaded fillet's extra crumbs in oil.
        const fried=rig(rings?'friedSquid':'friedCod');
        let part=0;
        place(coated,0,base,0,width,height,depth,(x,b,z,w,h,d,color)=>{
          B(x,b,z,w,h,d,toast(blend(color,fried[part++][6],cooked)));
          if(spices)for(const p of spices){
            if(Math.abs(x-p.x)<w/2+p.r*.6&&Math.abs(z-p.z)<d/2+p.r*.6)p.y=max(p.y,b+h)
          }
        })
      }
      if(!oiled)return;
      if(fire)for(let i=0;i<40;i++){
        const t=(time*(1.8+fire*.7)+i*.37)%1,x=(i%2?1:-1)*(.094+.092*sin(i*11));
        const z=(i%4<2?1:-1)*(.132+.026*cos(i*5));
        const size=(.012+.007*(i%3))*sin(PI*t)*clamp(heat/45);
        B(x,y,z,size,size*1.44,size,i%2?white:cream)
      }
      simmer(y,oil)
    }
    function poach(y){
      const slices=[];
      const shell={carapace:'#a62f2a',kelp:'#cc442e',patina:'#ba4926',shell:'#ef6344',brine:'#ffac7f',claw:red};
      const arms={sepia:'#9f283d',plum:'#be3c4d',mauve:'#eb7d71',ivory:cream};
      const skin={navy:'#5e6576',sea:'#848085',sky:'#fff1c8',blue:'#d98846',ice:cream,
        violet:'#633538',iris:'#965d58',lilac:'#efd6a0',pink:'#de7e49',gold:sand,white};
      // Keep a piece and its individual markings together as the broth
      // turns. Calculate the spice height in the piece's own coordinates.
      function piece(id,key,u,v,heading,width,h,depth){
        const i=slices.length,a=current(10+i),x=u*cos(a)-v*sin(a),z=u*sin(a)+v*cos(a);
        const t=a+heading+.09*cooked*sin(heat*.16+i),c=cos(t),s=sin(t);
        const r=max(width,depth)*.41,base=y-.068*h+.002*sin(heat*.08+i)-.059*dip(x,z,r);
        const soft=bowl?1:.62*smooth((heat-i*1.3)/65)+.38*cooked,lift=drop(key);
        const turn=([j,b,k])=>[x+c*j-s*k,base+lift+b,z+s*j+c*k];
        for(const [j,b,k,w,l,d,color,material] of rig(id)){
          const px=j*width,pz=k*depth,py=b*h;
          const tint=id==='octopus'?arms[material]:id==='prawn'||id==='swimmingCrab'?shell[material]:
            id==='squidRing'||id==='codFillet'?material==='nacre'?white:cream:
              skin[material];
          B(px,py,pz,w*width,l*h,d*depth,blend(color,tint||color,soft),turn);
          if(spices)for(const p of spices){
            const dx=p.x-x,dz=p.z-z;
            if(Math.abs(dx*c+dz*s-px)<w*width/2+p.r*.55&&Math.abs(dz*c-dx*s-pz)<d*depth/2+p.r*.55)
              p.y=max(p.y,base+py+l*h)
          }
        }
        slices.push([x,z,r])
      }
      if(has('prawn')||has('prawnTofu')){
        const pair=has('squidRings');
        piece('prawn','prawn',pair?-.081:0,-.092,-.21,.247,.053,.123);
        piece('prawn','prawn',pair?.084:0,.088,PI-.23,.24,.053,.125)
      }
      if(has('squidRings')){
        for(const side of [-1,1])
          piece('squidRing','squidRings',.135*side,-.092*side,side*.67,.123,.034,.123);
        if(!has('prawn'))piece('squidRing','squidRings',0,.016,.4,.132,.036,.132)
      }
      if(has('octopus'))piece('octopus','octopus',0,0,-.58,.362-.046*cooked,.077+.01*cooked,.314-.032*cooked);
      if(has('swimmingCrab'))piece('swimmingCrab','swimmingCrab',0,0,.35,.37,.082,.275);
      if(has('cod')&&has('milk')){
        for(let i=0;i<5;i++){
          const a=i*2*PI/5;
          piece('codFillet','cod',.134*cos(a),.134*sin(a),a,.083,.042,.114)
        }
      }else if(has('blueBass')||has('violetGrouper')||has('cod'))
        piece(seafood,seafood,0,0,.44,.415-.031*cooked,.075,.205);
      return slices
    }
    function boilDumplings(){
      const id=bowl?inputs[0]:Kitchen.match('pot',inputs).output;
      const hot=rig(id,ItemModels.dumplingParts[id]),raw=bowl?hot:rig(rawDumpling);
      const broth=ItemModels.dumplingBroth[id],tint=toast(blend('#c2e2ec',broth,.17+.83*cooked));
      const y=bowl?.143:-.038;
      if(bowl)servingBowl();
      liquid(y,tint);
      // The wrapper swells and floats up as it cooks. Keep the individual
      // pinched seams intact while each dumpling follows the current.
      const spots=[[-.106,-.131,.27],[.106,-.121,-.34],[-.034,.003,-.31],[-.106,.139,.37],[.132,.087,1.23]];
      const lift=drop(inputs[0]);
      for(const [i,[u,v,angle]] of spots.entries()){
        const a=current(i),x=u*cos(a)-v*sin(a),z=u*sin(a)+v*cos(a);
        const yaw=a+angle+.12*sin(i*4.7+heat*.051),s=sin(yaw),c=cos(yaw);
        const rise=y-.011+.009*cooked+.002*sin(i+heat*.14)-.068*dip(x,z,.062);
        const width=.15+.022*cooked,height=.068+.011*cooked;
        const turn=([u,v,r])=>[x+u*c-r*s,rise+lift+v,z+u*s+r*c];
        morph(raw,hot,cooked,0,width,height,width*.53,(x,b,z,w,h,d,color)=>B(x,b,z,w,h,d,color,turn));
        floatSpices(x,z,.085,rise+height)
      }
      simmer(y,tint)
    }
    function cabbageInPot(y){
      const strips=rig('cabbageSlices',ItemModels.cabbageStripParts[0]);
      const spots=[[-.158,-.083,.62],[.125,-.118,-.32],[-.064,.058,1.31],
        [.151,.13,-.88],[-.039,.199,.07],[-.096,-.167,-.53]];
      return spots.map(([u,v,angle],i)=>{
        const a=current(i),x=u*cos(a)-v*sin(a),z=u*sin(a)+v*cos(a);
        const yaw=a+angle+.19*cooked*sin(i+heat*.1),s=sin(yaw),c=cos(yaw);
        const h=y+.003-.044*dip(x,z,.048),len=.136-.017*cooked;
        const turn=([r,b,t])=>[x+c*r-s*t,h+drop('cabbageSlices')+b+.009*cooked*sin(r*64+i),z+s*r+c*t];
        for(const [r,b,t,w,l,d,color] of strips)
          B(r*len,b*.027,t*.053,w*len,l*.027,d*.053,blend(color,r<0?'#ffe6ad':'#87b529',.56*cooked),turn);
        floatSpices(x,z,.057,h+.036);
        return [x,z,.056]
      })
    }
    function noodles(){
      const pork=has('porkSlices')||has('tomatoPorkNoodles')||has('cabbagePorkNoodles');
      const cabbage=has('cabbageSlices')||has('cabbageNoodles')||has('cabbagePorkNoodles');
      const tomato=has('tomatoSlices')||has('tomatoNoodles')||has('tomatoPorkNoodles'),strands=bowl||strips;
      const wide=has('wideNoodles')||has('wideStrips'),fine=has('fineNoodles')||has('fineStrips');
      const number=wide?6:fine?17:11;
      const tint=toast(cabbage?blend('#dce6b9',ItemModels.dumplingBroth.cabbageNoodles,cooked):
        tomato?blend('#ebc483','#d45629',cooked):has('milk')?blend(white,'#efcc8a',cooked):
        seafood&&!strands?blend('#acd8dc','#e3c284',cooked):blend('#c8d5ae','#d9963e',cooked));
      const y=bowl?.143:-.038+drop('milk')*.25,flow=heat*.05+swirl*.27;
      if(bowl)servingBowl();
      liquid(y,tint);
      const slices=tomato?tomatoesInPot(y,tint,pork||seafood?cooked:0):[];
      if(cabbage)slices.push(...cabbageInPot(y));
      if(pork)slices.push(...porkInPot(y));
      if(seafood)slices.push(...poach(y));
      // Sweep a thin ribbon along each strand, keeping each pair of edges
      // connected even where the noodles curl over and under one another.
      for(let i=0;strands&&i<number;i++){
        const z=(i/(number-1)-.5)*.34,span=Math.sqrt(.236**2-z*z);
        const angle=current(i)+.12*sin(i*2.34)+.16*cos(i*7)+.76*cooked*sin(i*4.6);
        const c=cos(angle),s=sin(angle),width=(wide?.023:fine?.005:.009)*(1+.28*cooked);
        const phase=i*2.3+flow*.44,light=blend(flour,i%2?cream:'#ffd481',cooked);
        function path(t){
          const wave=sin((4+i%3)*t+phase);
          const v=z+(.008+.053*cooked)*wave+.022*cooked*cos(phase+3*t);
          const u=t*span*(1-.12*cooked)+.021*sin(t*5+i);
          const r=min(1,(.268-width)/Math.hypot(u,v));
          return [(c*u-s*v)*r,y+.014+(strips?drop(strips):0)+.011*sin(i*3.7+t*4+flow)*(.58+cooked),(s*u+c*v)*r]
        }
        let prev;
        for(let j=0;j<=15;j++){
          const t=j/7.5-1,[x,height,z]=path(t),a=path(t-.02),b=path(t+.02);
          // Submerge ribbons beneath the floating slices, even on a full boil.
          let h=height;
          for(const [u,v,r] of slices){
            if(r<.002)continue;
            const d=Math.hypot(x-u,z-v);
            if(d<r+.047)h=min(h,y+drop(strips)+.09*r+.031*smooth((d-r-.014)/.033))
          }
          if(spices)for(const p of spices){
            const d=Math.hypot(x-p.x,z-p.z);
            if(d<p.r+.042)h=min(h,y+.001+.033*smooth((d-p.r-.012)/.03))
          }
          const dx=b[0]-a[0],dz=b[2]-a[2],w=width/max(.00001,Math.hypot(dx,dz));
          h-=.044*dip(x,z,width);
          const side=(sign,depth)=>[x+dz*w*sign,h-depth,z-dx*w*sign];
          const ring=[side(-1,.017),side(-1,0),side(1,0),side(1,.017)];
          if(j===0||j===15)mesh.face(ring,sand);
          if(prev)for(let k=0;k<3;k++){
            mesh.face([prev[k],prev[k+1],ring[k+1],ring[k]],k===1?light:sand)
          }
          prev=ring
        }
      }
      simmer(y,tint)
    }
    function applesInPot(y,tint,mixed){
      // Each slice follows the current, breaking into small pieces at a
      // slightly different time. The last pieces soften in the simmer.
      const lift=drop('appleSlices');
      for(let i=0;i<6;i++){
        const a=i*PI/3+current(i),r=i%2?.171:.134,x=r*cos(a),z=r*sin(a);
        const crush=smooth((mixed-.044*i)/.78);
        const w=(i%2?.148:.128)*(1-crush);
        if(w>.001){
          const h=y-.004-.038*dip(x,z,w*.38);
          floatSpices(x,z,w*.38,h+.18*w);
          appleSlice(x,h+lift,z,w,a-PI/2+.31*sin(i*7),crush*.45)
        }
        if(!crush)continue;
        const melt=smooth((heat-i*2)/(42+4*i));
        streak(y+.001,r,a,.5+melt,.046*crush*(1-melt),blend(tint,'#ec6039',.41));
        for(let j=-1;j<=1;j++){
          const b=a+j*.28*crush,u=r+.027*sin(i*3+j*2);
          const x=u*cos(b),z=u*sin(b);
          const size=(.053-.012*Math.abs(j))*crush*(1-melt*(j?.76:.94));
          const h=y-.03*dip(x,z,size/2),color=j?'#ffc15b':'#ef2549';
          floatSpices(x,z,size/2,h+size*.49);
          band(x,h+lift,z,size,.32*size,size*.8,blend(color,'#eb9326',melt));
          B(x,h+lift+.32*size,z-.07*size,.78*size,.17*size,size*.51,blend(cream,gold,melt))
        }
      }
    }
    function curdle(){
      const solid=done||has('tofu'),milk=has('soyMilk')||solid;
      const set=solid?1:has('salt')&&milk?smooth((heat-18)/57):0;
      const y=milk?-.038+.32*drop('soyMilk'):-.232;
      const tint=toast(blend('#fff4cc','#d9bb6d',cooked));
      if(milk)liquid(y,tint);
      // The recipe's salt dissolves into the milk. Flecks of curd
      // collect towards the centre as the whey turns golden.
      const salt=has('salt')&&!solid?1-smooth(heat/40):0;
      const size=(.015+.052*sin(set*PI))*(1-set);
      for(let i=0;i<24&&set<1;i++){
        const a=i*2.4+current(i),r=.042+.008*i,x=r*cos(a),z=r*sin(a);
        if(salt){
          const s=(.016+.004*(i%3))*salt;
          B(x,y+.002+drop('salt'),z,s,s*.75,s,i%3?'#f6ffff':'#9bbcd2')
        }
        if(milk)B(x*(1-set),y,z*(1-set),size,size*.61,size*.83,white)
      }
      if(set){
        const h=.112*set;
        place('tofu',0,y-.032*set+drop('tofu'),0,.372*set,h,.25*set,
          (x,b,z,w,h,d,c)=>B(x,b,z,w,h,d,toast(c)))
      }
      if(milk)simmer(y,tint)
    }
    function tofuStew(){
      const tomato=has('tomatoSlices')||has('tomatoTofu'),cabbage=has('cabbageSlices')||has('cabbageTofu');
      const pork=has('porkMince')||has('porkTofu'),prawn=has('prawn')||has('prawnTofu'),egg=has('egg')||has('prawnTofu');
      const sauce=tomato?'#df512b':cabbage?'#c8ce77':pork?'#ac4e22':egg?'#ffc964':'#dab178';
      const y=bowl?.143:-.038,tint=toast(blend(egg?'#fff3cc':'#e4dcaf',sauce,cooked));
      if(bowl)servingBowl();
      liquid(y,tint);
      if(tomato)tomatoesInPot(y,tint);
      if(cabbage)cabbageInPot(y);
      if(prawn)poach(y);
      if(egg){
        // The yolk breaks up into ribbons between the prawns.
        const t=bowl?1:smooth(heat/53);
        yolk(0,y+.007+drop('egg'),0,1-t);
        for(let i=0;i<11;i++)
          streak(y+.003,.04+.019*i,i*2.4+current(i),.54+t,.018*t,i%2?gold:flour)
      }
      if(pork){
        const meat=toast(blend('#d86468','#8f391c',cooked)),fat=toast(blend('#ffafa2','#cd7736',cooked));
        for(let i=0;i<21;i++){
          const a=i*2.4+current(i),r=.044+.009*i,x=cos(a)*r,z=sin(a)*r;
          const b=y+drop('porkMince')-.03*dip(x,z,.02);
          B(x,b,z,.036,.021,.039,meat);
          B(x+.01,b+.019,z-.009,.03,.013,.026,fat);
          floatSpices(x,z,.02,b+.032)
        }
      }
      if(bowl||has('tofuCubes')){
        const cube=rig('tofuCubes',ItemModels.tofuCubeParts[0]);
        const lift=drop('tofuCubes');
        const spots=prawn?[[-.18,-.05],[.16,.088],[.05,-.192],[-.03,.19],[.179,-.078],[-.16,.11]]:
          [[-.167,.123],[-.056,-.062],[.026,-.185],[.077,.016],[.055,.149],[.197,-.042]];
        for(const [i,[u,v]] of spots.entries()){
          const a=current(i),x=u*cos(a)-v*sin(a),z=u*sin(a)+v*cos(a);
          const yaw=a+i*1.74,c=cos(yaw),s=sin(yaw);
          const base=y-.019+.006*sin(heat*.09+i)-.056*dip(x,z,.046);
          const turn=([j,b,k])=>[x+c*j-s*k,base+b+lift,z+s*j+c*k];
          for(const [j,b,k,w,h,d,color] of cube)
            B(j*.084,b*.081,k*.084,w*.084,h*.081,d*.084,toast(blend(color,tint,cooked*(.42-.32*b))),turn);
          floatSpices(x,z,.049,base+.081)
        }
      }
      simmer(y,tint)
    }
    function potMix(){
      const blue=has('blueberry')||has('blueberryMash'),fruit=blue||has('strawberry')||has('strawberryMash');
      const apple=has('appleSlices')||has('appleMash');
      const pudding=has('breadSlices')||has('puddingMix');
      const soup=has('tomatoSlices')||has('tomatoBase');
      const mash=inputs.find(k=>k.endsWith('Mash')||k==='puddingMix'||k==='tomatoBase');
      const mixed=mash?1:tool==='stir'?worked(n+(frame.stroke||0)):0;
      const target=apple?'#ffac32':fruit?(blue?'#64318d':'#ce1d46'):soup?'#ec582f':'#ffbc47';
      const milk=has('milk'),honey=has('honey');
      const source=apple?(honey?'#e89a32':cream):fruit?(honey?'#f3b13e':blend(target,white,.18)):milk?flour:soup?'#ebc483':cream;
      const base=blend(source,blend(target,cream,pudding?0:.43),mixed);
      const tint=toast(blend(base,apple?'#e78b27':blend(target,'#641d2a',fruit?.34:.09),cooked));
      const y=-.038+(mash?drop(mash)*.3:0);
      liquid(y,tint);
      if(apple)applesInPot(y,tint,mixed);
      if(soup)tomatoesInPot(y,tint,mixed);
      if(fruit||pudding){
        const solid=pudding?'breadSlices':blue?'blueberry':'strawberry';
        for(let i=0;i<9;i++){
          const a=i*2.4+current(i),r=.069+.016*i,x=r*cos(a),z=r*sin(a);
          const crush=smooth(mixed*1.25-.025*i);
          const h=y+drop(solid)-dip(x,z,.036)*(pudding?.043:.095-.05*crush);
          if(fruit&&crush<1){
            const w=(1-.39*crush)*(blue?.087:.101);
            place(solid,x,h-.017,z,w,w*(blue?.89:1.08)*(1-crush),w)
          }
          // Crushing leaves substantial pulp. Each lump softens at its own
          // rate on the fire, colouring a small trail as it melts away.
          const melt=smooth((heat-2*i)/(43+4*i));
          const w=pudding?.076*(1-.75*mixed):.073*crush*(1-melt);
          if(w>.001){
            const edge=pudding?oak:blue?'#472372':ruby;
            const light=pudding?cream:blue?'#9663d0':coral;
            floatSpices(x,z,w*.5,h+w*.52-drop(solid));
            streak(y+.001,r,a,.42+melt,.06*crush*sin(PI*melt),blend(tint,edge,.59*(1-melt)));
            band(x,h,z,w,w*.39,w*.8,edge);
            band(x,h+w*.39,z,w*.79,w*.13,w*.62,light);
            B(x-.17*w,h+w*.52,z,w*.28,w*.033,w*.14,cream)
          }
        }
      }
      for(let i=0;i<4;i++){
        const a=i*2.58+swirl*(.8+.19*i)+.01*heat,r=.21-.046*i;
        const w=.034*mixed*(1-.78*cooked);
        streak(y+.0011,r,a,1.7,w,blend(tint,i%2?cream:target,.44))
      }
      const s=1-mixed,center=y-.07*dip(0,0,.054*s);
      if(has('egg'))yolk(0,center+.019+drop('egg'),0,s);
      if(honey)band(0,center+.004+drop('honey'),0,.163*s,.024*s,.09*s,gold);
      if(has('butter')){
        const x=-.048*cos(swirl),z=-.048*sin(swirl);
        B(x,y+.024+drop('butter')-.06*dip(x,z,.05*s),z,.106*s,.033*s,.059*s,gold)
      }
      if(milk&&mixed<1){
        for(let i=0;i<6;i++){
          const a=i*PI/3+current(i),x=.092*cos(a),z=.102*sin(a);
          B(x,y+.008+drop('milk')-.03*dip(x,z,.036*s),z,.071*s,.014*s,.058*s,white)
        }
      }
      simmer(y,tint)
    }

    if(bowl)return dumplingDish?boilDumplings():tofuDish?tofuStew():noodles();
    if(pot){
      if(coated||has('cookingOil'))fry();
      else if(has('soyMilk')||has('salt')||has('tofu'))curdle();
      else if(has('tofuCubes')||has('porkMince')||has('prawn')&&has('egg'))tofuStew();
      else if(rawDumpling)boilDumplings();
      else if(seafood||strips||has('porkSlices')||has('cabbageSlices')||has('tomatoSlices')&&inputs.length===1)noodles();
      else potMix()
    }else if(oven)baking();
    else if(Cooking.isBun(inputs[0]))return bun(inputs[0]);
    else if(has('miniBread'))return place('miniBread',0,drop('miniBread'),0,.341,.234,.341);
    else if(has('applePie'))return pie(drop('applePie'),1);
    else if(has('applePudding')||has('applePork')||has('roastPork')&&inputs.length===1)
      return appleLayer(drop(inputs[0]),has('roastPork')?0:1,1);
    else if(has('porkSandwich')||has('codBurger'))return place(inputs[0],0,drop(inputs[0]),0,.477,.229,.352);
    else if(!tool&&inputs.length===1&&Cooking.ids.includes(inputs[0])&&inputs[0]!=='bread'){
      const k=inputs[0],jar=k.endsWith('Jam');
      if(k==='friedTofu'||k==='tofuPatties')return place(k,0,drop(k),0,.49,.134,.365);
      if(k==='friedSquid'||k==='grilledSquid')
        return place(k,0,drop(k),0,.484,k==='friedSquid'?.101:.082,.446);
      return place(k,0,drop(k),0,jar?.277:.535,jar?.33:.226,jar?.285:.387)
    }else board();
    if(spices)for(const p of spices){
      if(pot)p.y-=.028*dip(p.x,p.z,p.r);
      if(!Number.isFinite(p.y)&&p.edge)Object.assign(p,p.edge);
      garnish(p)
    }
  }
  return {draw,grip,appleMotion,sandwichMotion,coatMotion,waterDepth,rollContact,ladlePosition}
})();
