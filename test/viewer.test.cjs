'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../viewer.js'),'utf8');
const base = 'https://api.github.com/repos/VityaGorbenko/worldsheet-atlas/';

async function openViewer(get){
  const fields = {};
  const element = () => ({
    addEventListener(event,callback){this[event]=callback},
    setAttribute(k,v){this[k]=v}, appendChild(){}, replaceChildren(item){this.child=item},
    classList:{toggle(){}}, reset(){}, focus(){}
  });
  const document = {
    getElementById(id){return fields[id]??=element()},
    createElement:element,createElementNS:element
  };
  const fetch = async (url,options)=>{
    assert.ok(url.startsWith(base));
    assert.equal(options.headers.Authorization,'Bearer test-only');
    assert.equal(options.method,'GET');
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    if(url===base+'contents/index.html?ref=main')return new Response('<!doctype html><script id="records" type="application/json"></script>');
    return get(url.slice(base.length),options.signal);
  };
  const messages=[];
  class MessageChannel {
    port1={postMessage:msg=>messages.push(msg),close(){}};
    port2={send:msg=>this.port1.onmessage({data:msg})};
  }
  let port;
  vm.runInNewContext(source,{document,window:{...element(),scrollTo(){}},fetch,AbortController,MessageChannel,setTimeout,clearTimeout});
  document.getElementById('access').value='test-only';
  fields.connect.submit({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  const frame=fields.page.child;
  assert.ok(!frame.sandbox.includes('allow-same-origin'));
  assert.ok(!frame.srcdoc.includes('test-only'));
  frame.contentWindow={postMessage(msg,target,[p]){
    assert.equal(msg.maxReads,3);
    assert.ok(!JSON.stringify(msg).includes('test-only'));
    port=p;
  }};
  frame.load();
  await port.send({type:'ready'});
  return {fields,messages,send:port.send,read:(id,path)=>port.send({type:'get',id,path})};
}

test('open and button refreshes use one channel and settle concurrent reads by ID',async()=>{
  const calls=[];
  const {fields,messages,send,read}=await openViewer(async path=>{
    calls.push(path);
    return Response.json({path});
  });
  assert.equal(messages[0].type,'refresh');
  fields.refresh.onclick();
  assert.equal(messages.length,1);
  const paths=['branches/main','pulls?state=open&base=main&sort=created&direction=asc&per_page=100&page=1','branches?per_page=100&page=2'];
  await Promise.all(paths.map((path,i)=>read(i,path)));
  for(const [i,path] of paths.entries())assert.equal(messages.find(m=>m.id===i).result.path,path);
  await read(8,'https://example.invalid/');
  assert.equal(messages.at(-1).error,'unavailable');
  assert.deepEqual(calls,paths);
  const frame=fields.page.child;
  await send({type:'done',message:'Updated'});
  assert.equal(fields.refresh.disabled,false);
  fields.refresh.onclick();
  assert.equal(fields.refresh.disabled,true);
  assert.equal(messages.at(-1).type,'refresh');
  assert.equal(fields.page.child,frame);
});

test('temporary GitHub errors retry once and lost access keeps the session visible',async()=>{
  let attempts=0;
  const {fields,messages,send,read}=await openViewer(async()=>{
    attempts++;
    if(attempts===1)return new Response('',{status:503});
    return attempts===2?Response.json({ok:true}):new Response('',{status:401});
  });
  await read(1,'branches/main');
  assert.equal(messages.at(-1).result.ok,true);
  await read(2,'branches/main');
  assert.equal(messages.at(-1).error,'denied');
  await send({type:'done',warning:true,message:'Failed'});
  assert.equal(attempts,3);
  assert.equal(fields.refresh.disabled,false);
  assert.match(fields.status.textContent,/access expired/);
  assert.ok(fields.page.child);
});

test('Lock cancels every in-flight read and discards late replies',async()=>{
  const signals=[];
  const {fields,messages,read}=await openViewer((path,signal)=>new Promise((resolve,reject)=>{
    signals.push(signal);
    signal.addEventListener('abort',()=>reject(signal.reason));
  }));
  const pending=[1,2,3].map(id=>read(id,'branches/main'));
  fields.lock.onclick();
  assert.equal(signals.length,3);
  assert.ok(signals.every(s=>s.aborted));
  await Promise.all(pending);
  assert.equal(fields.page.child,undefined);
  assert.equal(messages.length,1);
});
