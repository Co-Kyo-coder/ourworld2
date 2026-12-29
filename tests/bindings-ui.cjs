'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install({persist:true});
global.Icons={url:k=>k};
global.addEventListener=()=>{};
for(const name of ['buildings','pack-ui','roster','ui'])require('../src/'+name+'.js');

function screen(){
  const g=island(),chapter={scrollTop:0};
  let click,html;
  const panel={
    addEventListener(){},classList:{toggle(){},remove(){}},querySelectorAll:()=>[],
    querySelector:q=>q==='.handbook>section'?chapter:null,
    set innerHTML(v){html=v;chapter.scrollTop=0},get innerHTML(){return html}
  };
  const elements={panel,veil:{},inSkin:{},inResident:{},inSave:{},toasts:{replaceChildren(){}}};
  global.document={getElementById:id=>elements[id],querySelectorAll:()=>[],
    addEventListener(type,fn){if(type==='click')click=fn}};
  global.Net={state:{}};
  const ui=Interface(g);
  function press(go){
    assert(html.includes('data-go="'+go+'"'),'missing '+go);
    click({target:{closest:()=>({dataset:{go}})}})
  }
  function key(code,fields={}){
    let intercepted=false;
    const captured=ui.captureKey({code,...fields,preventDefault(){intercepted=true}});
    assert.equal(captured,intercepted);
    return captured
  }
  return {ui,panel,chapter,bindings:g.bindings,press,key}
}

test('help and settings open the grouped bindings page and key swaps preserve its scroll position',()=>{
  const {ui,panel,chapter,bindings,press,key}=screen();
  ui.open('help');press('bindings');
  assert.equal(ui.page,'bindings');
  assert.match(panel.innerHTML,/仅保存在本机.*Esc.*Enter/);
  assert.match(panel.innerHTML,/移动.*向前.*向后.*战斗.*攻击/s);
  assert(!key('KeyJ'));
  chapter.scrollTop=128;
  press('bindKey:KeyW');
  assert.equal(chapter.scrollTop,128);
  assert.match(panel.innerHTML,/请按键/);
  assert(key('KeyS'));
  assert.equal(chapter.scrollTop,128);
  assert.equal(bindings.code('KeyS'),'KeyW');
  assert.equal(Keybinds.create().code('KeyW'),'KeyS');
  assert.match(panel.innerHTML,/已互换.*向前 S.*向后 W/);
  assert.match(panel.innerHTML,/向前<\/span><kbd>S.*向后<\/span><kbd>W/s);
  assert(!key('KeyS'));
  press('settings');press('bindings');press('resetBindings');
  assert.equal(Keybinds.create().code('KeyW'),'KeyW');
  assert.match(panel.innerHTML,/已恢复默认按键.*向前<\/span><kbd>W/s)
});

test('capture ignores repeats, shortcuts and IME and ends on Escape, page changes or one valid key',t=>{
  const {ui,panel,bindings,press,key}=screen();
  ui.open('bindings');press('bindKey:KeyJ');
  for(const fields of [{repeat:true},{isComposing:true},{keyCode:229},{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true}])
    assert(key('KeyB',fields));
  assert(key('Escape'));
  assert.equal(ui.page,'bindings');
  assert(!key('KeyB'));
  press('bindKey:KeyJ');press('settings');assert(!key('KeyB'));
  press('bindings');assert(!key('KeyB'));assert.equal(bindings.revision,0);
  press('bindKey:KeyJ');assert(key('Enter'));
  assert.equal(bindings.revision,0);
  assert.match(panel.innerHTML,/此键不可用/);
  t.mock.method(localStorage,'setItem',()=>{throw Error('blocked')});
  assert(key('ShiftLeft',{shiftKey:true}));
  assert.equal(bindings.code('ShiftLeft'),'KeyJ');
  assert.match(panel.innerHTML,/仅本次有效/);
  assert(!key('KeyB'))
});
