'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const api = 'https://api.github.com/repos/VityaGorbenko/worldsheet-atlas/';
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

  // The private document gets only a read-only channel. Keep the token here.
  // Do not follow links returned by GitHub or accept arbitrary URLs from the frame.
  function permitted(path){
    if(typeof path!=='string'||path.length>2000)return false;
    const id='[a-f0-9]{40}';
    return path==='branches/main'||
      /^(?:branches\?|pulls\?state=open&base=main&sort=created&direction=asc&|issues\/1\/comments\?since=[0-9ATZ.%-]+&)per_page=100&page=\d+$/.test(path)||
      new RegExp('^git/(trees/'+id+'\\?recursive=1|blobs/'+id+')$').test(path)||
      new RegExp('^compare/'+id+'\\.\\.\\.'+id+'(?:\\?per_page=100&page=\\d+)?$').test(path)||
      /^commits\?sha=[0-9a-f]{40}&path=records(?:%2F[a-z0-9-]+){3}%2F&per_page=(1|100)(?:&page=\d+)?$/.test(path);
  }

  function lock(message=''){
    if(session){
      clearTimeout(session.readyTimer);
      session.abort?.abort();
      session.port?.close();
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

  async function request(state,path,raw=false){
    if(state!==session||!state.busy||(!raw&&!permitted(path)))throw Error('blocked');
    const abort=new AbortController();
    state.abort=abort;
    const until=setTimeout(()=>abort.abort(),45000);
    try{
      const headers={Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',
        Authorization:'Bearer '+state.key};
      const response=await fetch(api+path,{method:'GET',headers,signal:abort.signal,
        credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
      if(!response.ok){
        if(response.status===429||response.status===403&&
            (response.headers.get('x-ratelimit-remaining')==='0'||response.headers.has('retry-after')))throw Error('limit');
        if(response.status===401||([403,404].includes(response.status)&&(raw||path==='branches/main'))){
          if(state===session)lock('Check the private repository selection, Contents read access and token expiration.');
          throw Error('denied');
        }
        if([403,404].includes(response.status))throw Error('denied');
        throw Error('unavailable');
      }
      return await (raw?response.text():response.json());
    }finally{
      clearTimeout(until);
      if(state.abort===abort)state.abort=null;
    }
  }

  function status(label,warning=false){
    $('status').textContent=label;
    $('status').classList.toggle('warning',warning);
  }
  function refresh(state){
    if(state!==session||state.busy||!state.port)return;
    state.busy=true;
    $('refresh').disabled=true;
    status('Checking GitHub…');
    state.port.postMessage({type:'refresh'});
  }
  function attach(state,frame){
    if(state!==session)return;
    const {port1,port2}=new MessageChannel();
    state.port=port1;
    port1.onmessage=async({data})=>{
      if(state!==session||!data)return;
      if(data.type==='ready'){
        clearTimeout(state.readyTimer);
        refresh(state);
      }else if(data.type==='get'&&state.busy&&!state.abort){
        let reply;
        try{reply={result:await request(state,data.path)}}
        catch(e){reply={error:['denied','limit'].includes(e.message)?e.message:'unavailable'}}
        if(state===session)port1.postMessage({id:data.id,...reply});
      }else if(data.type==='status'||data.type==='done'){
        status(String(data.message).slice(0,240),data.warning);
        if(data.type==='done'){
          state.busy=false;
          $('refresh').disabled=false;
        }
      }
    };
    // A sandboxed frame has an opaque origin. Only its WindowProxy gets this port.
    frame.contentWindow.postMessage({type:'atlas-viewer'},'*',[port2]);
    state.readyTimer=setTimeout(()=>{
      if(state===session&&!state.busy&&$('refresh').disabled)status('Saved copy · Reload the viewer to reconnect.',true);
    },6000);
  }
  async function open(state){
    state.busy=true;
    $('open').disabled=true;
    $('notice').hidden=true;
    $('refresh').disabled=true;
    try{
      const html=await request(state,'contents/index.html?ref=main',true);
      if(state!==session)return;
      if(!html.startsWith('<!doctype html>')||!html.includes('id="records" type="application/json"'))throw Error('unavailable');
      state.busy=false;
      const frame=document.createElement('iframe');
      frame.title='Worldsheet Atlas';
      frame.sandbox='allow-scripts allow-forms allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox';
      frame.referrerPolicy='no-referrer';
      frame.addEventListener('load',()=>attach(state,frame),{once:true});
      frame.srcdoc=html;
      status('Opening saved copy…');
      $('page').replaceChildren(frame);
      $('gate').hidden=true;
      $('workspace').hidden=false;
      window.scrollTo(0,0);
    }catch(e){
      if(state===session)lock(e.message==='limit'?'GitHub API limit reached. Try later.':'Could not open the private Atlas. Please try again.');
    }
  }
  $('connect').addEventListener('submit',event=>{
    event.preventDefault();
    if(session)return;
    const key=$('access').value.trim();
    if(!key)return;
    $('connect').reset();
    session={key};
    open(session);
  });
  $('lock').onclick=()=>{lock();$('access').focus()};
  $('refresh').onclick=()=>{if(session)refresh(session)};
  window.addEventListener('pagehide',()=>lock());
})();
