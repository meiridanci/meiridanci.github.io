const BASE=self.registration.scope;
const prefix='daily-words:'+new URL(BASE).pathname+':';
const cacheName=prefix+'dee0d5cbe860c2c6';
const files=["./assets/audio/achieve-example.m4a", "./assets/audio/achieve-word.m4a", "./assets/audio/anxious-example.m4a", "./assets/audio/anxious-word.m4a", "./assets/audio/applaud-example.m4a", "./assets/audio/applaud-word.m4a", "./assets/audio/ashamed-example.m4a", "./assets/audio/ashamed-word.m4a", "./assets/audio/attitude-example.m4a", "./assets/audio/attitude-word.m4a", "./assets/audio/confident-example.m4a", "./assets/audio/confident-word.m4a", "./assets/audio/consequence-example.m4a", "./assets/audio/consequence-word.m4a", "./assets/audio/curious-example.m4a", "./assets/audio/curious-word.m4a", "./assets/audio/determine-example.m4a", "./assets/audio/determine-word.m4a", "./assets/audio/donate-example.m4a", "./assets/audio/donate-word.m4a", "./assets/audio/evidence-example.m4a", "./assets/audio/evidence-word.m4a", "./assets/audio/exhausted-example.m4a", "./assets/audio/exhausted-word.m4a", "./assets/audio/generous-example.m4a", "./assets/audio/generous-word.m4a", "./assets/audio/glacier-example.m4a", "./assets/audio/glacier-word.m4a", "./assets/audio/harvest-example.m4a", "./assets/audio/harvest-word.m4a", "./assets/audio/ladder-example.m4a", "./assets/audio/ladder-word.m4a", "./assets/audio/lantern-example.m4a", "./assets/audio/lantern-word.m4a", "./assets/audio/lighthouse-example.m4a", "./assets/audio/lighthouse-word.m4a", "./assets/audio/migrate-example.m4a", "./assets/audio/migrate-word.m4a", "./assets/audio/opportunity-example.m4a", "./assets/audio/opportunity-word.m4a", "./assets/audio/passenger-example.m4a", "./assets/audio/passenger-word.m4a", "./assets/audio/ready.wav", "./assets/audio/recycle-example.m4a", "./assets/audio/recycle-word.m4a", "./assets/audio/rescue-example.m4a", "./assets/audio/rescue-word.m4a", "./assets/audio/responsible-example.m4a", "./assets/audio/responsible-word.m4a", "./assets/audio/satellite-example.m4a", "./assets/audio/satellite-word.m4a", "./assets/audio/sweat-example.m4a", "./assets/audio/sweat-word.m4a", "./assets/audio/telescope-example.m4a", "./assets/audio/telescope-word.m4a", "./assets/audio/tradition-example.m4a", "./assets/audio/tradition-word.m4a", "./assets/audio/volcano-example.m4a", "./assets/audio/volcano-word.m4a", "./assets/audio/wheelchair-example.m4a", "./assets/audio/wheelchair-word.m4a", "./assets/icons/icon180.png", "./assets/icons/icon192.png", "./assets/icons/icon512.png", "./assets/img/achieve.jpg", "./assets/img/anxious.jpg", "./assets/img/applaud.jpg", "./assets/img/ashamed.jpg", "./assets/img/confident.jpg", "./assets/img/consequence.jpg", "./assets/img/curious.jpg", "./assets/img/donate.jpg", "./assets/img/evidence.jpg", "./assets/img/exhausted.jpg", "./assets/img/generous.jpg", "./assets/img/glacier.jpg", "./assets/img/harvest.jpg", "./assets/img/ladder.jpg", "./assets/img/lantern.jpg", "./assets/img/lighthouse.jpg", "./assets/img/migrate.jpg", "./assets/img/opportunity.jpg", "./assets/img/passenger.jpg", "./assets/img/recycle.jpg", "./assets/img/rescue.jpg", "./assets/img/responsible.jpg", "./assets/img/satellite.jpg", "./assets/img/sweat.jpg", "./assets/img/telescope.jpg", "./assets/img/tradition.jpg", "./assets/img/volcano.jpg", "./assets/img/wheelchair.jpg", "./config.json", "./data/passages.json", "./data/placement.json", "./data/words.json", "./engine.mjs", "./index.html", "./main.mjs", "./manifest.webmanifest", "./offline.mjs", "./quiz.mjs", "./storage.mjs", "./style.css", "./vendor/ECDICT-LICENSE.txt", "./vendor/LICENSE", "./vendor/fsrs.mjs"].map(path=>new URL(path,BASE).href);
const delays=[1000,3000,6000];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let progress=null;

function status(phase,done){
  return {type:'offline-progress',version:cacheName,phase,done,total:files.length};
}

async function broadcast(phase,done){
  progress=status(phase,done);
  const snapshot=progress;
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){
    if(client.url.startsWith(BASE))client.postMessage(snapshot);
  }
}

async function cachedFiles(cache){
  return new Set((await cache.keys()).map(request=>request.url));
}

async function download(cache,url){
  for(let attempt=0;attempt<=delays.length;attempt++){
    if(attempt)await sleep(delays[attempt-1]);
    const abort=new AbortController();
    const timer=setTimeout(()=>abort.abort(),30000);
    try{
      const response=await fetch(url,{cache:'reload',signal:abort.signal});
      if(response.status!==200)throw Error('HTTP '+response.status);
      // cache.put consumes the entire body. Keep the timeout armed until it commits.
      await cache.put(url,response);
      return true;
    }catch(error){
      if(attempt===delays.length)return false;
    }finally{clearTimeout(timer);}
  }
}

async function fillCache(){
  const cache=await caches.open(cacheName);
  const present=await cachedFiles(cache);
  const missing=files.filter(url=>!present.has(url));
  let cursor=0, done=files.length-missing.length;
  await broadcast('downloading',done);
  async function worker(){
    while(cursor<missing.length){
      const url=missing[cursor++];
      if(await download(cache,url))await broadcast('downloading',++done);
    }
  }
  await Promise.all(Array.from({length:Math.min(4,missing.length)},worker));
  if(done!==files.length){
    await broadcast('failed',done);
    // Reject this installation, preserving the partial cache and the old active worker.
    throw Error('离线资源尚未齐全');
  }
}

let transfer=null;
function prepareFiles(){
  if(!transfer)transfer=fillCache().finally(()=>{transfer=null;});
  return transfer;
}
self.addEventListener('install',event=>event.waitUntil(prepareFiles()));
self.addEventListener('message',event=>{
  if(event.data==='activate'){event.waitUntil(self.skipWaiting());return;}
  if(event.data==='offline-ensure'){
    event.waitUntil(prepareFiles().then(()=>broadcast('complete',files.length)).catch(()=>broadcast('failed',progress?.done??0)));
    return;
  }
  if(event.data!=='offline-status'||!event.source)return;
  event.waitUntil((async()=>{
    if(!progress){
      const present=await cachedFiles(await caches.open(cacheName));
      const done=files.filter(url=>present.has(url)).length;
      event.source.postMessage(status(done===files.length?'complete':'downloading',done));
    }else event.source.postMessage(progress);
  })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  await self.clients.claim();
  await broadcast('complete',files.length);
})()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||!url.href.startsWith(BASE))return;
  e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    const key=e.request.mode==='navigate'?new URL('index.html',BASE):url;
    const asset=await cache.match(key,{ignoreSearch:true});
    if(!asset)return fetch(e.request);
    const range=e.request.headers.get('range');
    if(!range)return asset;
    const data=await asset.arrayBuffer(),size=data.byteLength,m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
    const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
    if(start>end||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
    return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':asset.headers.get('Content-Type'),'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1)}});
  })());
});


