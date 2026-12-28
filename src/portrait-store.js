// Autosave keeps small local references. Downloads always use the complete in-memory skin.
window.PortraitStore=(()=>{
  'use strict';
  const keys=new WeakMap();
  let database;
  async function transaction(mode,run){
    database??=new Promise((resolve,reject)=>{
      const req=indexedDB.open('tidehaven.portraits',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('images',{autoIncrement:true});
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error)
    });
    const db=await database;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('images',mode);
      tx.onabort=()=>reject(tx.error);
      const req=run(tx.objectStore('images'));
      tx.oncomplete=()=>resolve(req.result)
    })
  }
  async function prepare(art,local=true){
    if(!art||keys.has(art))return;
    for(const src of [art.image,art.faces].filter(Boolean)){
      const image=new Image();image.src=src;
      try{await image.decode()}catch{throw Error('立绘 PNG 无法解码')}
    }
    if(!local)return;
    try{keys.set(art,await transaction('readwrite',store=>store.add(art)))}
    catch{ /* Private browsing may only allow inline localStorage saves. */ }
  }
  function snapshot(data){
    const compact=skin=>{
      const portraitId=keys.get(skin.portrait);
      return portraitId?{...Skins.modelOnly(skin),portraitId}:skin
    };
    return {...data,appearances:Object.fromEntries(Object.entries(data.appearances).map(([k,m])=>[k,compact(m)]))}
  }
  async function restore(skins){
    let missing=false;
    await Promise.all(skins.map(async skin=>{
      const id=skin.portraitId;
      if(!id)return;
      try{
        const art=Skins.parsePortrait(await transaction('readonly',store=>store.get(id)));
        keys.set(art,id);skin.portrait=art;delete skin.portraitId
      }catch{missing=true}
    }));
    return missing
  }
  function discard(art){
    const id=keys.get(art);
    if(id)return transaction('readwrite',store=>store.delete(id)).catch(()=>{})
  }
  return {prepare,snapshot,restore,discard}
})();
