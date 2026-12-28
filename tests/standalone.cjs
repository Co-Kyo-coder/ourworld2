'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const script=new vm.Script(fs.readFileSync(require.resolve('../src/network.js'),'utf8'));

function page({protocol='https:',offline=false,respond,hash=''}={}){
  const calls=[],events={};
  const window={TIDEHAVEN_OFFLINE:offline,addEventListener(name,fn){events[name]=fn}};
  script.runInNewContext({
    window,location:{protocol,hash},history:{replaceState(){}},TextEncoder,AbortController,AbortSignal,
    fetch:async route=>{calls.push(route);return respond()},
    setTimeout,clearTimeout,console
  });
  return {net:window.Net,calls,events}
}

async function verifyOffline({net,calls,events},requests){
  assert.equal(await net.prepare(),undefined);
  assert.equal(net.standalone,true);
  net.start(()=>{});
  events.pageshow?.();
  events.online?.();
  await net.prepare();
  assert.equal(net.act('add','1234567'),false);
  assert.equal(net.state.online,false);
  assert.deepEqual(calls,requests)
}

test('local files and the explicit offline build never probe the network',async()=>{
  for(const options of [{protocol:'file:'},{protocol:'http:',offline:true},{offline:true}]){
    const p=page(options);
    assert.equal(p.net.standalone,true);
    await verifyOffline(p,[])
  }
});

test('static hosts are identified once, without a relay connection or reconnect attempts',async()=>{
  for(const [protocol,status] of [['http:',404],['https:',405],['https:',200]]){
    const p=page({protocol,respond:()=>status===200
      ?new Response('<!doctype html><html></html>',{headers:{'Content-Type':'text/html; charset=utf-8'}})
      :new Response('',{status})});
    assert.equal(p.net.standalone,false);
    await verifyOffline(p,['/api/auth/session'])
  }
});

test('bad credentials, server failures, redirects and malformed JSON do not enable offline play',async()=>{
  for(const respond of [
    ...[401,403,500,503].map(status=>()=>new Response('',{status})),
    ()=>{throw new TypeError('no connection')},
    ()=>new Response('{',{headers:{'Content-Type':'application/json'}}),
    ()=>({ok:true,redirected:true,headers:new Headers({'Content-Type':'text/html'}),
      json:()=>Promise.reject(new SyntaxError('login page'))})
  ]){
    const {net}=page({respond});
    await assert.rejects(net.prepare());
    assert.equal(net.standalone,false)
  }
  const {net}=page({hash:'#google-ok',respond:()=>new Response('',{status:404})});
  await assert.rejects(net.prepare());
  assert.equal(net.standalone,false)
});

test('an established guest or cloud session cannot turn into a static preview',async()=>{
  for(const account of [null,{id:'user'}]){
    let calls=0;
    const {net}=page({respond:()=>calls++?new Response('',{status:404}):Response.json({google:true,account})});
    assert.deepEqual(await net.prepare(),account);
    assert.equal(net.standalone,false);
    await assert.rejects(net.prepare());
    assert.equal(net.standalone,false)
  }
});
