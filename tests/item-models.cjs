'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.document={createElement:require('./canvas-fixture.cjs').captureCanvas};
for(const file of ['raster','skins','attacks','cooking','fish','world','inventory','item-models'])require('../src/'+file+'.js');

function draw(k,yaw,scale=1,hide=false){
  let image,count=0,near=-Infinity,far=Infinity;
  const ctx={drawImage(canvas,x,y){
    assert(Number.isFinite(x)&&Number.isFinite(y));
    image=canvas.rgba
  }};
  ItemModels.draw(ctx,k,0,0,{yaw,scale,occlude(pixels,depth,w,ox,oy,unit){
    for(let n=0;n<pixels.length;n++){
      if(!pixels[n])continue;
      const x=n%w,y=Math.floor(n/w);
      assert(x>0&&x<w-1&&y>0&&y<w-1,k+' clipped on canvas');
      assert(Math.abs(x-ox)<=16*scale&&y-oy>=-30*scale&&y-oy<=3*scale,k+' exceeds item slot');
      if(depth[n]<-1e7)continue; // one-pixel outline
      assert(Number.isFinite(depth[n]));
      near=Math.max(near,depth[n]*unit);
      far=Math.min(far,depth[n]*unit);
      count++
    }
    if(hide)pixels.fill(0)
  }});
  // A narrow shaft can be nearly parallel to the screen at a quarter turn.
  assert(count>=10&&near-far>(scale>1?2:.5),k+' missing model surface at '+yaw);
  assert(image&&image.some(Boolean)!==hide,k+' ignored the terrain mask');
  return image
}

const images=new Set();
for(const k of Object.keys(Inventory.spec)){
  const front=draw(k,.36,3.25);
  assert(!images.has(front.toString('base64')),k+' repeats an existing model');
  images.add(front.toString('base64'));
  assert(!front.equals(draw(k,1.45,3.25)),k+' does not turn');
  for(let i=0;i<16;i++)draw(k,i*Math.PI/8);
  draw(k,.36,.8,true)
}
console.log(images.size+' unique 3D items, preview rotation, bounds, depth and occlusion passed.');

// The folding animation places these groups separately. The oven follows
// the same boxes in order, blending each to the baked palette.
const {base,rim,fruit,lattice}=ItemModels.applePieParts;
const pastry=ItemModels.ingredientRig('rawApplePie'),pie=ItemModels.dishRig('applePie');
assert([base,rim,fruit,lattice].every(group=>group.length>0));
assert.deepEqual(pastry.boxes,[...base,...rim,...fruit,...lattice]);
assert.deepEqual(pastry.boxes.map(b=>b.slice(0,6)),pie.boxes.map(b=>b.slice(0,6)));
assert(!draw('rawApplePie',.35,3.25).equals(draw('applePie',.35,3.25)));
for(let i=0;i<16;i++)draw('applePie',i*Math.PI/8);
draw('applePie',.36,.8,true);

// Individual wedges detach for layering, then retain their geometry in the oven.
assert.deepEqual(ItemModels.ingredientRig('appleSlices').boxes,ItemModels.appleSliceParts.flat());
const puddingParts=ItemModels.applePuddingParts;
const mix=ItemModels.ingredientRig('applePuddingMix'),pudding=ItemModels.dishRig('applePudding');
assert(puddingParts.fruit.length>1&&puddingParts.fruit.every(slice=>slice.length));
assert.deepEqual(mix.boxes,[...puddingParts.dish,...puddingParts.base,...puddingParts.fruit.flat()]);
assert.deepEqual(mix.boxes.map(b=>b.slice(0,6)),pudding.boxes.map(b=>b.slice(0,6)));
assert(!draw('applePuddingMix',.35,3.25).equals(draw('applePudding',.35,3.25)));
// Slicing, topping and roasting all use the same cut of pork.
const chop=ItemModels.ingredientRig('porkChop').boxes,roast=ItemModels.dishRig('roastPork').boxes;
const porkPrep=ItemModels.ingredientRig('applePorkPrep').boxes,withApples=ItemModels.dishRig('applePork').boxes;
assert.deepEqual(ItemModels.ingredientRig('porkSlices').boxes,ItemModels.porkSliceParts.flat());
assert.deepEqual(ItemModels.applePorkParts.base,chop);
assert.deepEqual(porkPrep,[...chop,...ItemModels.applePorkParts.fruit.flat()]);
assert.deepEqual(withApples.slice(0,roast.length),roast);
assert.deepEqual(porkPrep.map(b=>b.slice(0,6)),withApples.map(b=>b.slice(0,6)));
assert(!draw('porkChop',.35,3.25).equals(draw('roastPork',.35,3.25)));
const {bottom,meat,top}=ItemModels.porkSandwichParts;
assert.deepEqual(ItemModels.dishRig('porkSandwich').boxes,[...bottom,...meat,...top]);
assert.deepEqual(meat,roast.map(([x,y,...rest])=>[x,y+meat[0][1],...rest]));
for(const k of ['appleJam','appleToast','applePudding','roastPork','applePork','tomatoPorkNoodles','porkSandwich']){
  for(let i=0;i<16;i++)draw(k,i*Math.PI/8);
  draw(k,.36,.8,true)
}

// The icon renderer falls back to stone for unknown keys.
global.document.createElement=tag=>{
  const c=require('./canvas-fixture.cjs').captureCanvas(tag);
  c.toDataURL=()=>c.rgba.toString('base64');
  return c
};
require('../src/icons.js');
const icons=new Set([Icons.url('stone')]);
const secondStage=Object.keys(Inventory.spec).filter(k=>Inventory.spec[k].stage===2);
for(const k of new Set([...World.collectibles,'cottonSeed','cotton',...Object.keys(World.forgedGear),
    'fishingRod','blastFurnace','metallurgy',...Object.keys(Fish.species),...World.weapons,...secondStage,
    ...World.scrolls.map(k=>World.diagramTargets[k])])){
  const icon=Icons.url(k);
  assert(!icons.has(icon),k+' missing or duplicated item icon');
  icons.add(icon)
}

// Read the binary chunks independently of the writer. Check real vertex data,
// including winding, since viewers normally cull back-facing triangles.
const {encodeGLB,modelFiles}=require('../tools/curio-models.cjs');
function inspectGLB(file){
  assert.equal(file.toString('ascii',0,4),'glTF');
  assert.equal(file.readUInt32LE(4),2);
  assert.equal(file.readUInt32LE(8),file.length);
  assert.equal(file.toString('ascii',16,20),'JSON');
  const end=20+file.readUInt32LE(12),doc=JSON.parse(file.toString('utf8',20,end));
  assert.equal(doc.asset.version,'2.0');
  assert.equal(file.readUInt32LE(end+4),0x004e4942);
  assert.equal(end+8+file.readUInt32LE(end),file.length);
  assert.equal(doc.buffers[0].byteLength,file.length-end-8);
  function data(index){
    const a=doc.accessors[index],view=doc.bufferViews[a.bufferView];
    const Type=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    const offset=a.byteOffset||0,length=a.count*(a.type==='VEC3'?3:1);
    assert(offset+length*Type.BYTES_PER_ELEMENT<=view.byteLength);
    return new Type(file.buffer,file.byteOffset+end+8+view.byteOffset+offset,length)
  }
  assert(doc.meshes[0].primitives.length);
  for(const {material,attributes,indices} of doc.meshes[0].primitives){
    const color=doc.materials[material].pbrMetallicRoughness.baseColorFactor;
    assert(color.length===4&&color.every(c=>c>=0&&c<=1));
    const p=data(attributes.POSITION),n=data(attributes.NORMAL),idx=data(indices);
    assert(idx.length&&idx.length%3===0&&p.length===n.length);
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
      const d=[0,1,2].find(axis=>Math.abs(n[a+axis])===1);
      const u=(d+1)%3,v=(d+2)%3;
      const cross=(p[b+u]-p[a+u])*(p[c+v]-p[a+v])-(p[c+u]-p[a+u])*(p[b+v]-p[a+v]);
      assert(cross*n[a+d]>0,doc.nodes[0].name+' invalid triangle or normal')
    }
  }
  return doc
}
const files=modelFiles({World,ItemModels});
assert.equal(Object.keys(files).length,2*World.collectibles.length+1);
for(const k of World.collectibles){
  const name=World.db[k],model=JSON.parse(files['JSON/'+name+'.json']);
  assert.equal(files['JSON/'+name+'.json'].toString(),JSON.stringify(ItemModels.collectible(k)));
  assert(model.boxes.every(b=>/^#[\da-f]{6}$/i.test(model.palette[b[6]])));
  const doc=inspectGLB(files['GLB/'+name+'.glb']);
  assert.equal(doc.nodes[0].name,name);
  assert.equal(doc.meshes[0].name,k);
  for(let d=0;d<3;d++)for(const side of ['min','max']){
    const factor=(side==='min'?0:1)-(d===1?0:.5);
    const bound=Math[side](...model.boxes.map(b=>b[d]+factor*b[d+3]));
    assert.equal(doc.accessors[0][side][d],Math.fround(bound*model.scale+model.translation[d]))
  }
}
const sample=ItemModels.collectible(World.collectibles[0]);
sample.boxes[0][0]+=20;
assert.notDeepEqual(sample,ItemModels.collectible(sample.id));
const box=[0,0,0,1,1,1,'a'];
function example(extra){
  return inspectGLB(Buffer.from(encodeGLB({...sample,boxes:[box,extra],palette:{a:'#ff0000',b:'#00ff00'}})))
}
const overlap=example([0,0,0,1,1,1,'b']);
assert.deepEqual(overlap.materials.map(m=>m.name),['b']);
assert.equal(overlap.accessors[0].count,6*4);
assert.equal(example([1,0,0,1,1,1,'b']).accessors[0].count,10*4);
console.log(World.collectibles.length+' collectible GLB and JSON exports passed.');
