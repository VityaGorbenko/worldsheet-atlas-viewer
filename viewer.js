'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const endpoint = 'https://api.github.com/repos/VityaGorbenko/worldsheet-atlas/contents/index.html?ref=main';
  const interval = 30000;
  let session = null;

  // The cover is static decoration. No project data ships with this page.
  const mesh = $('mesh');
  for (const [color,offset] of [['#485690',0],['#a96a39',1]]) {
    for (let i=-7;i<=7;i++) {
      const path = document.createElementNS('http://www.w3.org/2000/svg','path');
      const n = i/7;
      const d = offset
        ? 'M-15 '+(78+24*n)+' C118 '+(228-38*n)+' 218 '+(30+n*73)+' 310 '+(83-21*n)+' S446 '+(137+60*n)+' 545 '+(51-30*n)
        : 'M-15 '+(115+37*n)+' C108 '+(15+21*n)+' 170 '+(172-87*n)+' 289 '+(115-14*n)+' S450 '+(3+85*n)+' 545 '+(98+40*n);
      path.setAttribute('d',d);
      path.setAttribute('fill','none');
      path.setAttribute('stroke',color);
      path.setAttribute('stroke-width',i%7===0?'1.65':'.88');
      path.setAttribute('opacity',i%7===0?'.82':'.48');
      mesh.appendChild(path);
    }
  }

  // This function runs inside the isolated frame. It never receives the token.
  function bridge(){
    const banner=document.createElement('style');
    banner.textContent='#sync{display:none!important}';
    document.head.appendChild(banner);
    document.addEventListener('click',event=>{
      const a=event.target.closest('a[href^="#"]');
      if(!a)return;
      event.preventDefault();
      window.location.hash=a.getAttribute('href');
    });
    let pending;
    function update(){
      if(!pending || document.querySelector('dialog[open], :is(input,textarea,select):focus') ||
         document.body.classList.contains('expanded'))return;
      const savedY=window.scrollY;
      const details=[...document.querySelectorAll('details')].map(d=>d.open);
      progress=pending;
      active=progress.open;
      integrated=progress.integrated;
      records=[...active,...integrated];
      pending=null;
      if(!location.hash.startsWith('#planar/plan')){
        render();
        document.querySelectorAll('details').forEach((d,i)=>{if(details[i])d.open=true});
        window.scrollTo(0,savedY);
      }
    }
    window.addEventListener('message',event=>{
      if(event.source!==window.parent||event.data?.type!=='atlas-revision')return;
      pending=event.data.data;
      update();
    });
    window.addEventListener('focusout',()=>setTimeout(update,0));
    document.addEventListener('close',()=>setTimeout(update,0),true);
    document.addEventListener('click',()=>setTimeout(update,0));
    document.addEventListener('keydown',()=>setTimeout(update,0));
  }

  function mount(state,html) {
    const file = html.replace('</body>', ()=>'<script>('+bridge.toString()+')();</'+'script></body>');
    const frame=document.createElement('iframe');
    frame.title='Worldsheet Atlas';
    frame.sandbox='allow-scripts allow-forms allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox';
    frame.referrerPolicy='no-referrer';
    frame.srcdoc=file;
    state.frame=frame;
    $('page').replaceChildren(frame);
    $('gate').hidden=true;
    $('workspace').hidden=false;
    window.scrollTo(0,0);
  }
  function lock(message=''){
    if(session){
      clearTimeout(session.timer);
      session.abort?.abort();
      session.key='';
    }
    session=null;
    $('page').replaceChildren();
    $('workspace').hidden=true;
    $('gate').hidden=false;
    $('open').disabled=false;
    $('refresh').disabled=false;
    $('connect').reset();
    $('notice').textContent=message;
    $('notice').hidden=!message;
  }
  async function check(state){
    if(state!==session||state.busy)return;
    clearTimeout(state.timer);
    state.busy=true;
    $('refresh').disabled=true;
    state.abort=new AbortController();
    const timeout=setTimeout(()=>state.abort.abort(),20000);
    try{
      const headers={Accept:'application/vnd.github.raw+json',Authorization:'Bearer '+state.key};
      if(state.etag)headers['If-None-Match']=state.etag;
      const response=await fetch(endpoint,{method:'GET',headers,signal:state.abort.signal,
        credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
      if(state!==session)return;
      if([401,404].includes(response.status)||(response.status===403&&response.headers.get('x-ratelimit-remaining')!=='0')){
        lock('GitHub did not grant access. Check the selected repository, read permission and token expiration.');
        return;
      }
      if(response.status!==304){
        if(!response.ok)throw Error();
        const html=await response.text();
        if(state!==session)return;
        const match=html.match(/<script id="records" type="application\/json">([^<]+)<\/script>/);
        if(!match||!html.startsWith('<!doctype html>'))throw Error();
        const data=JSON.parse(match[1]);
        if(!Array.isArray(data.open)||!Array.isArray(data.integrated)||!data.captured)throw Error();
        if(!state.frame)mount(state,html);
        else if(state.last!==match[1]){
          // The sandboxed frame has an opaque origin. Address its exact WindowProxy.
          state.frame.contentWindow.postMessage({type:'atlas-revision',data},'*');
        }
        state.last=match[1];
        state.etag=response.headers.get('etag');
      }
      const stamp=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
      $('status').textContent='Private · Checked '+stamp+' · Every 30 s';
    }catch{
      if(state!==session)return;
      if(!state.frame)lock('Could not load the private Atlas. Check your connection and try again.');
      else $('status').textContent='Showing last update · Retrying in 30 s';
    }finally{
      clearTimeout(timeout);
      state.busy=false;
      if(session===state){
        $('refresh').disabled=false;
        if(!document.hidden)state.timer=setTimeout(()=>check(state),interval);
      }
    }
  }
  $('connect').addEventListener('submit',event=>{
    event.preventDefault();
    if(session)return;
    const key=$('access').value.trim();
    if(!key)return;
    $('connect').reset();
    $('open').disabled=true;
    $('notice').hidden=true;
    session={key};
    check(session);
  });
  $('lock').onclick=()=>{lock();$('access').focus()};
  $('refresh').onclick=()=>{if(session)check(session)};
  document.addEventListener('visibilitychange',()=>{
    if(!session)return;
    clearTimeout(session.timer);
    if(!document.hidden)check(session);
  });
  window.addEventListener('pagehide',()=>lock());
})();
