/* Encrypted fictional-data UI review. The URL key is never stored or transmitted. */
'use strict';
(() => {
  const locked=document.getElementById('locked'), heading=document.getElementById('heading');
  const message=document.getElementById('message'), retry=document.getElementById('retry');
  const progress=document.getElementById('progress'), bar=document.getElementById('review-bar');
  const workspace=document.getElementById('workspace');
  const fail=(text,again=false)=>{
    workspace.replaceChildren();bar.hidden=true;locked.hidden=false;
    document.body.classList.remove('opened');heading.textContent='Brainz private preview';
    message.textContent=text;progress.hidden=true;retry.hidden=!again;
  };
  document.getElementById('lock').addEventListener('click',()=>location.replace(location.pathname+location.search));
  document.getElementById('copy-link').addEventListener('click',async event=>{
    const button=event.currentTarget;
    try{await navigator.clipboard.writeText(location.href);button.textContent='Link copied';}
    catch{button.textContent='Copy address bar';}
    setTimeout(()=>{button.textContent='Copy team link';},2400);
  });
  retry.addEventListener('click',()=>location.reload());
  window.addEventListener('hashchange',()=>location.reload());
  const token=location.hash.slice(1);
  const invalid='This link does not unlock the preview. Use the complete, current team link.';
  if(!token){fail('Open the complete link shared with you to view the Brainz / MA-BIZ demo.');return;}
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){fail(invalid);return;}
  if(!globalThis.crypto?.subtle||!globalThis.DecompressionStream){fail('Open the full link in a current browser using HTTPS.');return;}
  async function open(){
    heading.textContent='Opening Brainz';message.textContent='Unlocking the fictional-data UI preview…';progress.hidden=false;
    const raw=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
    const canonical=btoa(String.fromCharCode(...raw)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    if(raw.length!==32||canonical!==token){raw.fill(0);throw new Error('invalid-link');}
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);raw.fill(0);
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),20000);
    let chunks;
    try{
      chunks=await Promise.all(Array.from({length:8},async(_,i)=>{
        const response=await fetch('./p'+(i+1)+'.bin?v=2',{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
        if(!response.ok)throw new Error('download');
        const bytes=new Uint8Array(await response.arrayBuffer());
        if(bytes.length!==(i===7?2898:6000))throw new Error('download');
        return bytes;
      }));
    }finally{clearTimeout(timeout);}
    const sealed=new Uint8Array(44898);chunks.forEach((chunk,i)=>sealed.set(chunk,i*6000));
    let compressed;
    try{compressed=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12),additionalData:new TextEncoder().encode('brainz-ui-preview-v2'),tagLength:128},key,sealed.subarray(12));}
    catch{throw new Error('invalid-link');}
    const reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const parts=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000000){await reader.cancel();throw new Error('size');}parts.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
    const html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(!/^<!doctype html>/i.test(html)||!html.includes('MA-BIZ'))throw new Error('content');
    if(location.hash.slice(1)!==token)return location.reload();
    const frame=document.createElement('iframe');frame.title='Brainz MA-BIZ fictional-data workspace';
    frame.setAttribute('sandbox','allow-scripts allow-forms allow-modals allow-downloads');
    frame.setAttribute('referrerpolicy','no-referrer');
    frame.addEventListener('load',()=>{locked.hidden=true;bar.hidden=false;document.body.classList.add('opened');},{once:true});
    frame.srcdoc=html;workspace.replaceChildren(frame);
  }
  open().catch(error=>fail(error.message==='invalid-link'?invalid:'The preview could not open. Check your connection and try again.',error.message!=='invalid-link'));
})();
