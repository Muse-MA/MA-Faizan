(() => {
  'use strict';
  const title = document.querySelector('h1');
  const message = document.querySelector('p');
  const meter = document.querySelector('progress');
  const retry = document.querySelector('button');
  retry.onclick = () => location.reload();
  const [token, route] = location.hash.slice(1).split('/');
  // Fragments are not sent as part of the HTTP request. Never store the key.
  window.addEventListener('hashchange', () => location.reload());
  if (!token) return;
  const fail = (body, canRetry = false) => {
    title.textContent = 'Private preview';
    message.textContent = body;
    retry.hidden = !canRetry;
    meter.hidden = true;
  };
  const invalid = 'This link doesn’t open the project. Please check that you have the complete, current link.';
  if (!/^[A-Za-z0-9_-]{21}[AQgw]$/.test(token)) return fail(invalid);
  if (!window.crypto?.subtle) return fail('Open your link in a current browser using HTTPS.');
  const file = route === '3d' ? 'b.bin' : 'a.bin';
  async function download() {
    const response = await fetch('./' + file, {
      cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'
    });
    if (!response.ok) throw new Error('File unavailable');
    const size = Number(response.headers.get('content-length'));
    if (!response.body || !size || size > 30000000) return new Uint8Array(await response.arrayBuffer());
    const input = response.body.getReader();
    const data = new Uint8Array(size);
    let offset = 0;
    while (true) {
      const {done, value} = await input.read();
      if (done) break;
      data.set(value, offset);
      offset += value.length;
      meter.value = 94 * offset / size;
    }
    if (offset !== size) throw new Error('Incomplete response');
    return data;
  }
  async function openProject() {
    title.textContent = 'Opening preview';
    message.textContent = 'Loading the project securely…';
    meter.hidden = false;
    const content = await download();
    const raw = Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/') + '=='), c => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    raw.fill(0);
    let bytes;
    try {
      bytes = await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: content.subarray(0,12),
        additionalData: new TextEncoder().encode('preview-v1/' + file)
      }, key, content.subarray(12));
    } catch { return fail(invalid); }
    // Reconstruct embedded assets as browser-local objects after authentication.
    const decoder = new TextDecoder();
    const headerLength = new DataView(bytes).getUint32(0);
    const manifest = JSON.parse(decoder.decode(new Uint8Array(bytes,4,headerLength)));
    let cursor = 4 + headerLength;
    const sources = manifest.map(([type,size]) => {
      const slice = new Uint8Array(bytes,cursor,size);
      cursor += size;
      return URL.createObjectURL(new Blob([slice], {type}));
    });
    const html = decoder.decode(new Uint8Array(bytes,cursor)).replace(/@@asset-(\d+)@@/g, (_,i) => sources[i]);
    meter.value = 100;
    if (token !== location.hash.slice(1).split('/')[0]) return location.reload();
    document.open();
    document.write(html);
    document.close();
  }
  openProject().catch(() => fail('We couldn’t load the preview. Check your connection and try again.', true));
})();
