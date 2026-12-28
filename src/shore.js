// Only water connected to the boundary is sea. Cache per grid, since a
// voyage can replace open water with a temporary crossing.
window.onShore=(()=>{
  const masks=new WeakMap();
  function coast({grid,w,h}){
    const seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
    let tail=0;
    function visit(x,z){
      const i=z*w+x;
      if(grid[z]?.[x]!=='~'||seen[i])return;
      seen[i]=1;queue[tail++]=i
    }
    for(let x=0;x<w;x++){visit(x,0);visit(x,h-1)}
    for(let z=1;z<h-1;z++){visit(0,z);visit(w-1,z)}
    for(let i=0;i<tail;i++){
      const n=queue[i],x=n%w,z=Math.floor(n/w);
      visit(x-1,z);visit(x+1,z);visit(x,z-1);visit(x,z+1)
    }
    masks.set(grid,seen);
    return seen
  }
  function seaAt(map,x,z){
    const {grid,w}=map;
    x=Math.round(x);z=Math.round(z);
    return grid[z]?.[x]==='~'&&!!(masks.get(grid)||coast(map))[z*w+x]
  }
  function onShore(map,x,z){
    x=Math.round(x);z=Math.round(z);
    const {grid}=map;
    if(map.theme==='lab'||!['.',':','='].includes(grid[z]?.[x]))return false;
    return seaAt(map,x,z-1)||seaAt(map,x,z+1)||seaAt(map,x-1,z)||seaAt(map,x+1,z)
  }
  onShore.seaAt=seaAt;
  return onShore
})();
