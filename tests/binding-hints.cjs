'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {island}=require('./game-fixture.cjs').install();
for(const name of ['story-ui','quest-ui','phone-ui','kitchen-ui'])require('../src/'+name+'.js');
const tools={btn:t=>t,ico:()=>'',esc:t=>t,page:()=>'',render(){}};
function start(){
  const g=island();
  Characters.start(g,0,3,'阿海','WASD');
  return g
}

test('the live mentor and phone use local bindings without rewriting a resident name',t=>{
  const g=start(),s=g.own,body={},name={},attributes={};
  const canvas={getContext:()=>({clearRect(){},drawImage(){}})};
  const mentorTip={querySelector:q=>({canvas,strong:name,span:body,aside:{}})[q]};
  const telephone={classList:{toggle(){}},setAttribute:(k,v)=>attributes[k]=v};
  const tracker={getBoundingClientRect:()=>({})};
  const elements={mentorTip,telephone,tracker,panel:{},boss:{hidden:true},incoming:{hidden:true}};
  global.document={getElementById:id=>elements[id]};
  t.after(()=>{delete global.document});
  t.mock.method(Skins,'avatar',skin=>skin);
  let visible=true;
  g.view.guideBounds=()=>visible?{}:null;
  const story=StoryUI(g,tools),phone=PhoneUI(g,tools);
  story.update();assert.match(body.textContent,/WASD.*按住 F/);
  g.bindings.bind('KeyW','KeyY');g.bindings.bind('KeyF','KeyP');
  story.update();
  assert.match(body.textContent,/Y \/ A \/ S \/ D.*按住 P/);
  assert.equal(name.textContent,'WASD');
  visible=false;g.bindings.bind('KeyL','KeyU');story.update();
  assert.match(body.textContent,/Y \/ A \/ S \/ D.*按 U 查看采集任务/);
  assert.match(story.content('gift'),/按 F 打开通讯录/);
  Phone.give(s);phone.update();
  assert.equal(attributes['aria-label'],'海岛电话 F');
  assert.match(phone.screen(),/<b>WASD<\/b>/);
  g.bindings.reset();phone.update();
  assert.equal(attributes['aria-label'],'海岛电话 P')
});

test('quest guidance resolves swapped keys once and reward notices use the current journal key',t=>{
  const g=start(),s=g.own,notices=[],tracker={classList:{toggle(){}},querySelector:()=>({})};
  global.document={getElementById:()=>tracker};
  t.after(()=>{delete global.document});
  const journal=QuestUI(g,{...tools,notice:(full,cue,brief)=>notices.push([full,brief])});
  journal.onOpen();journal.update();
  g.bindings.bind('KeyF','KeyY');g.bindings.bind('KeyB','KeyM');g.bindings.bind('KeyL','Home');
  assert.match(journal.content(),/按住 Y 到圆环填满/);
  s.harvests=1;assert.match(journal.content(),/按 M 检查装备，按 B 选择航线/);
  assert.match(Quests.tracked(s).next.help,/按 B 检查装备，按 M 选择航线/);
  s.raids=1;g.bindings.bind('Tab','KeyU');
  assert.match(journal.content(),/按 U 查看地图.*按 Y，/);
  s.returned=1;journal.update();
  assert(notices.length&&notices[0].every(text=>text.includes('按 Home 领奖')))
});

test('both kitchen prompts respond to a rebind and the standalone preview can omit bindings',t=>{
  const g=start(),surface={clientWidth:640,clientHeight:360};
  global.Icons={url:k=>k};global.KitchenView={draw(){}};
  t.after(()=>{delete global.Icons;delete global.KitchenView});
  const panel={querySelector:q=>q==='canvas'?surface:{},querySelectorAll:()=>[]};
  const ui=KitchenUI(g,panel,{kind:'cuttingBoard'},true);
  const keys=g.bindings;delete g.bindings;
  ui.render();assert.match(panel.innerHTML,/按 F 开始操作/);
  g.bindings=keys;keys.bind('KeyF','KeyU');
  ui.render();assert.match(panel.innerHTML,/按 U 开始操作/);
  g.own.kitchen={station:'oven',inputs:['dough'],heat:0,progress:0};
  KitchenUI(g,panel,{kind:'cuttingBoard'},true).render();
  assert.match(panel.innerHTML,/按 U 继续/)
});
