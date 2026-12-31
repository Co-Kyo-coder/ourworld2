// Picking something up only creates a preview. Commit both ends in one save.
window.Carry=(()=>{
  'use strict';
  const {key,overlaps,size,dist,outside,protectedCell}=World;
  const canTake=o=>!!o&&(o.kind==='display'?World.collectibles.includes(o.k):Object.hasOwn(size,o.kind)&&o.kind!=='dock'&&o.kind!=='boat');
  const occupied=(g,x,z,kind,turn)=>[g.p,g.peer,...(g.run?.allies||[]),...(g.locals||[])].some(a=>
    a&&!(a.stall&&a.stall===g.carry?.o?.stall)&&!(a.site&&a.site===g.carry?.o?.site)&&overlaps(x,z,kind,a,turn));

  function access(g){
    if(g.run||g.guest||!g.w.home||g.own&&g.s!==g.own)return '只能在自己的岛上搬运';
    if(g.p.lift||g.p.vy)return '请落地后再搬运';
    if(g.w.roof(g.p.x,g.p.z,g.p.y))return '请回到地表再搬运';
    return '';
  }
  function blockError(g,x,z){
    if(!Number.isInteger(x)||!Number.isInteger(z)||outside(x,z,g.s.level))return '超出可搬运的范围';
    if(protectedCell(x,z))return '请保留岛心和码头通道';
    if(g.s.plots[key(x,z)])return '请先用锄头还原农田';
    if(g.s.displays?.some(o=>overlaps(x,z,'block',o)))return '请先收回工艺品';
    if(g.s.objects.some(o=>g.w.intersects(x,z,'block',o)))return '这里有树木、岩石或设施';
    if(occupied(g,x,z,'block'))return '请避开自己和同伴脚下的方块';
    return '';
  }
  function sourceError(g,c){
    const {x,z,y,kind,o}=c;
    if(!o){
      const err=blockError(g,x,z);
      if(err)return err;
      if(y==null||y!==g.w.get(x,z)?.at(-1))return '只能搬运地表最上面一格';
      if(y===World.bottom)return '不能搬运基岩';
    }else{
      if(!canTake(o))return '码头、船只和居民不能搬运';
      const source=kind==='display'?g.s.displays:g.s.objects;
      if(!source?.includes(o)||o.kind!==kind||o.x!==x||o.z!==z||o.y!==y)return '原物件已改变，请重新选择';
    }
    return '';
  }
  const target=(g,tile)=>tile.o||g.s.displays?.find(d=>
    overlaps(tile.x,tile.z,'block',d)&&(tile.y==null||tile.y===d.y));
  function take(g,tile){
    const err=access(g);
    if(err)return err;
    if(g.carry)return '请先放下手中的物件';
    if(!tile)return '请选中物件或地表方块';
    const o=target(g,tile);
    const c=o?{kind:o.kind,x:o.x,z:o.z,y:o.y,o}:{kind:'block',x:tile.x,z:tile.z,y:tile.y};
    const invalid=sourceError(g,c);
    if(invalid)return invalid;
    if((c.kind==='display'?World.displayDistance(o,g.p):dist(g.p,c))>(o?5.25:3.3))return '请靠近要搬运的物件';
    if(o?.turn!=null)c.turn=o.turn;
    g.carry=c;
    return '';
  }

  // A natural shore must still border this cell after the original block is gone.
  function shore(g,x,z){
    const c=g.carry;
    return [[x+1,z],[x-1,z],[x,z+1],[x,z-1]].some(([i,j])=>{
      const col=g.w.get(i,j);
      return World.coast(i,j,g.s.level)>0&&col?.at(c.x===i&&c.z===j?-2:-1)>=-1;
    });
  }
  function destination(g,tile){
    const c=g.carry;
    if(c.kind==='block')return g.blockTarget(tile);
    if(c.kind==='pot')tile=g.workTarget(tile);
    // Starter furnishings can sit between cell centres. Turning one at
    // its original cell should not also shift it to the grid.
    const inPlace=c.turn!=null&&c.turn!==g.w.turnOf(c.o)&&
      tile.x===Math.round(c.x)&&tile.z===Math.round(c.z);
    const {x,z}=inPlace?c:tile;
    return {x,z,y:g.w.floor(x,z)??tile.y}
  }
  function check(g,x,z,height){
    const err=access(g);
    if(err)return err;
    const c=g.carry;
    if(!c)return '请先选择要搬运的物件';
    const invalid=sourceError(g,c);
    if(invalid)return invalid;
    const same=x===c.x&&z===c.z;
    if(!same&&(!Number.isInteger(x)||!Number.isInteger(z))||outside(x,z,g.s.level))return '超出可搬运的范围';
    if(same&&(c.turn==null||c.turn===g.w.turnOf(c.o)))return '请选择新位置，或取消搬运';
    if(dist(g.p,{x,z})>(c.o?5.25:3.3))return '请靠近放置位置';
    if(!c.o){
      const blocked=blockError(g,x,z);
      if(blocked)return blocked;
      const col=g.w.get(x,z);
      if(!col?.length&&!shore(g,x,z))return '填海需要紧邻天然岸线';
      const h=height??(col?.at(-1)??-1)+1;
      if(h>6)return '这里已到堆叠上限';
      if(g.w.shape(x,z,h-1)||g.w.shape(c.x,c.z,c.y)&&col?.includes(h+1))return '请先将支撑块塑造成完整方块';
      if(!Number.isInteger(h)||h<World.bottom||col?.includes(h))return '此处无法再堆叠';
      if(h!==(col?.at(-1)??-1)+1&&![[x+1,z],[x-1,z],[x,z+1],[x,z-1]].some(([i,j])=>
        !(c.x===i&&c.z===j&&c.y===h)&&g.w.get(i,j)?.includes(h)))return '请依附相邻方块铺设';
      return '';
    }
    if(c.kind==='display')return g.placementError({x,z},c.o);
    const {kind,o}=c,y=g.w.floor(x,z);
    if(y==null||y<0)return '请选择陆地';
    const turn=c.turn??g.w.turnAt(kind,x,z,y,o);
    if(occupied(g,x,z,kind,turn))return '请避开自己和同伴';
    if(g.s.displays?.some(q=>overlaps(x,z,kind,q,turn)))return '请先收回工艺品';
    if(g.s.objects.some(q=>q!==o&&!(same&&kind==='stove'&&q.kind==='pot'&&q.x===x&&q.z===z)&&
        g.w.intersects(x,z,kind,q,turn)))return '这里已有其他物件';
    if(kind==='largeCabin'){
      const entrance=World.entranceError(g.w,x,z,y,turn,o);
      if(entrance)return entrance
    }
    return World.footprintError(kind,x,z,(i,j)=>{
      if(outside(i,j,g.s.level)||protectedCell(i,j))return '请避开岛心、码头通道和地图边界';
      if(g.s.plots[key(i,j)])return '请避开农田';
      if(g.w.shape(i,j,y)||g.w.get(i,j)?.at(-1)!==y||g.w.floor(i,j,g.p.y)!==y)return '需要同一高度的平整陆地'
    },turn)
  }
  function place(g,x,z,height){
    const err=check(g,x,z,height);
    if(err)return err;
    const c=g.carry;
    if(c.o){
      if(c.o.resource)c.o.variant??=World.variant(c.o);
      Object.assign(c.o,{x,z,y:g.w.floor(x,z)});
      if(c.turn!=null)c.o.turn=c.turn;
    }else{
      const from=g.w.get(c.x,c.z),to=g.w.get(x,z)||[];
      g.s.edits[key(c.x,c.z)]=from.slice(0,-1);
      const level=height??(to.at(-1)??-1)+1;
      g.s.edits[key(x,z)]=[...to,level].sort((a,b)=>a-b);
      const source=World.finishKey(c.x,c.z,c.y);
      for(const layer of [g.s.finishes,g.s.shapes])if(layer?.[source]){
        layer[World.finishKey(x,z,level)]=layer[source];
        delete layer[source]
      }
    }
    cancel(g);
    g.changed(true);
    return '';
  }
  function cancel(g){g.carry=null}
  return {take,check,place,cancel,canTake,destination,target};
})();
