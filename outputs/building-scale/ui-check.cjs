const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async function(){
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1390,height:848}});
 const errors=[];page.on('pageerror',e=>{errors.push(e);console.error(e)});
 page.setDefaultTimeout(4500);
 const game=fs.readFileSync('dist/Tidehaven.html','utf8');
 const html=game.slice(0,game.lastIndexOf('<script>'))+'</body></html>';
 await page.setContent(html);
 await page.evaluate(()=>{
   const g=window.g=Game.create(document.getElementById('scene'),{profile:{save:()=>true}});
   const ui=window.ui=Interface(g,()=>{});
   const s=g.own;
   Object.assign(s,{level:7,coins:856,marketSeed:9});
   const station={kind:'loadoutStation',built:true,x:-2,z:1,y:0};
   const shop={kind:'armsMarket',built:true,x:4,z:1,y:0};
   const store={kind:'warehouse',built:true,x:-7,z:0,y:0,grid:Inventory.storeGrid()};
   s.objects.push(station,shop,store);
   s.friends.push({id:s.queue.shift(),job:'trade'});
   for(const [goods,q] of [[{rifle:1,gun:1},2],[{shotgun:1},3],[{windBow:1},1],[{saber:1},4],
     [{ammo:25,giltRound:15,armorRound:20,shell:12,giltShell:8,blastArrow:8,stoneArrow:27,ironArrow:25},0],
     [{elixir:5,med:2,stoneSkin:2,vigor:3,manaPotion:1,armor:1,helmet:1,surveyPack:1,collector:1,flare:1,bread:5},2]]){
     store.grid=Inventory.insert(store.grid,goods,q).pack
   }
   const pin=Inventory.rollAccessory('nursePin',3,()=>.6);
   store.grid=Inventory.insert(store.grid,{nursePin:1},pin).pack;
   Object.assign(g.p,{x:-2,z:2.5});
   g.changed(true);g.view.draw(g,.025);g.useNearby();
 });
 await page.locator('#panel[data-page=loadoutStation]').waitFor();
 const click=cmd=>page.locator('[data-go="fit:'+cmd+'"]').first().click();
 async function shot(name){
   await page.mouse.move(2,2);
   await page.waitForTimeout(250);
   console.log(name,await page.locator('#panel').evaluate(el=>Array.from(el.querySelectorAll('.fit-layout,.fit-catalog,.fit-detail,.fit-list,.fit-current,.fit-choice,.fit-controls,.fit-sources')).filter(c=>c.scrollWidth>c.clientWidth||c.scrollHeight>c.clientHeight).map(c=>[c.className,c.clientWidth,c.scrollWidth,c.clientHeight,c.scrollHeight])));
   await page.screenshot({path:path.join(__dirname,name+'.png')})
 }
 await shot('station');
 await click('equip');
 await shot('ammo');
 await click('count:less');await click('carry');
 console.log('stock',await page.evaluate(()=>[g.own.bag.armorRound,World.stored(g.own,'armorRound'),g.own.weapon]));
 await click('group:weapon');await click('pick:1');await click('slot:sling');await click('equip');
 await shot('shells');
 await click('carry');
 for(const group of ['gear','aid','ammo','accessory','pack','food','tool','weapon']){
   await click('group:'+group);
   if(group==='aid'){await shot('medicine');await click('bind')}
   if(group==='gear'||group==='accessory')await click('equip')
 }
 await click('source:market');await shot('market');
 await click('carry');
 console.log('trade',await page.evaluate(()=>[g.own.coins,g.own.trade.armSales]));
 await click('ammo:rifle');
 await page.setViewportSize({width:390,height:844});await shot('small');
 await page.setViewportSize({width:940,height:625});await shot('mid');
 await page.setViewportSize({width:844,height:390});await shot('landscape');
 await page.setViewportSize({width:1390,height:848});
 await click('group:weapon');await page.locator('.fit-choice').filter({hasText:'风车猎弓'}).first().click();
 await click('ammo:windBow');await shot('arrows');
 await click('carry');
 console.log('gear and supplies',await page.evaluate(()=>[g.own.raidBelt,g.own.bag.elixir,g.own.bag.giltShell,g.own.bag.blastArrow,Inventory.valid(g.own.pack,g.own.bag)]));
 if(errors.length)throw errors[0]
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
