/* Link-key UI review only. No sign-in, analytics, uploads or real customer data. */
'use strict';
(() => {
  const card=document.getElementById('locked');
  const heading=document.getElementById('heading');
  const message=document.getElementById('message');
  const retry=document.getElementById('retry');
  const meter=document.getElementById('progress');
  const bar=document.getElementById('review-bar');
  const mount=document.getElementById('workspace');
  const fail=(text,again=false)=>{
    heading.textContent='Brainz private preview';message.textContent=text;
    meter.hidden=true;retry.hidden=!again;card.hidden=false;
  };
  const clearFrame=()=>{
    mount.replaceChildren();bar.hidden=true;document.body.classList.remove('opened');
  };
  document.getElementById('lock').addEventListener('click',()=>{
    clearFrame();history.replaceState(null,'',location.pathname+location.search);
    fail('Preview locked. Open the complete shared link to return.');
  });
  retry.addEventListener('click',()=>location.reload());
  window.addEventListener('hashchange',()=>location.reload());
  const token=location.hash.slice(1);
  if(!token){fail('Open the complete link shared with you to view the Brainz / MA-BIZ demo.');return;}
  const invalid='This link does not unlock the preview. Check that you have the complete, current link.';
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){fail(invalid);return;}
  if(!globalThis.crypto?.subtle||!globalThis.DecompressionStream){
    fail('Use a current browser with HTTPS to open this encrypted preview.');return;
  }
  async function open(){
    heading.textContent='Opening Brainz';message.textContent='Unlocking the fictional-data UI preview…';
    meter.hidden=false;retry.hidden=true;
    const raw=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
    if(raw.length!==32)throw new Error('invalid-link');
    const canonical=btoa(String.fromCharCode(...raw)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    if(canonical!==token)throw new Error('invalid-link');
    const key=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);raw.fill(0);
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);
    let chunks;
    try{
      chunks=await Promise.all(['p1.bin', 'p2.bin', 'p3.bin', 'p4.bin', 'p5.bin', 'p6.bin', 'p7.bin', 'p8.bin'].map(async (file,i)=>{
        const response=await fetch('./'+file,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
        if(!response.ok)throw new Error('download');
        const bytes=new Uint8Array(await response.arrayBuffer());
        if(bytes.length!==(i===7?3165:6000))throw new Error('download');
        return bytes;
      }));
    }finally{clearTimeout(timeout);}
    const sealed=new Uint8Array(45165);
    chunks.forEach((bytes,i)=>sealed.set(bytes,i*6000));
    let compressed;
    try{
      compressed=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12),additionalData:new TextEncoder().encode('brainz-ui-preview-v1'),tagLength:128},key,sealed.subarray(12));
    }catch{throw new Error('invalid-link');}
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader=stream.getReader();const parts=[];let length=0;
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2000000){await reader.cancel();throw new Error('size');}parts.push(value);}
    const bytes=new Uint8Array(length);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
    const html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(!/^<!doctype html>/i.test(html)||!html.includes('MA-BIZ'))throw new Error('content');
    if(location.hash.slice(1)!==token)return location.reload();
    const frame=document.createElement('iframe');
    frame.title='Brainz MA-BIZ fictional-data workspace';
    frame.setAttribute('sandbox','allow-scripts allow-forms allow-modals allow-downloads');
    frame.setAttribute('referrerpolicy','no-referrer');
    frame.addEventListener('load',()=>{card.hidden=true;bar.hidden=false;document.body.classList.add('opened');},{once:true});
    frame.srcdoc=html;mount.replaceChildren(frame);
  }
  open().catch(error=>{
    clearFrame();
    fail(error.message==='invalid-link'?invalid:'The preview could not open. Check your connection or try a current browser.',error.message!=='invalid-link');
  });
})();
