// Keep the acceptance time machine in a separate notebook on this device.
const acceptance=new URLSearchParams(location.search).get('debug')==='1';
const key=acceptance?'debug-state':'state';
const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open('daily-words:'+new URL('.',import.meta.url).pathname,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('notebook');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
});
function get(name){
  return new Promise((resolve,reject)=>{
    const r=db.transaction('notebook').objectStore('notebook').get(name);
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
}
let revision=0, writes=Promise.resolve(),conflicted=false;
export async function read(){
  const [data,rev]=await Promise.all([get(key),get(key+'-revision')]);
  revision=rev??0;
  return data??(acceptance?await get('state'):undefined);
}
export function save(value){
  const snapshot=JSON.parse(JSON.stringify(value));
  const commit=()=>new Promise((resolve,reject)=>{
    if(conflicted){reject(Error('另一个窗口已更新进度，请刷新'));return;}
    const tx=db.transaction('notebook','readwrite'),store=tx.objectStore('notebook');
    const r=store.get(key+'-revision');
    r.onsuccess=()=>{
      if((r.result??0)!==revision){conflicted=true;tx.abort();return;}
      store.put(snapshot,key);store.put(revision+1,key+'-revision');
    };
    tx.oncomplete=()=>{revision++;resolve();};
    tx.onabort=()=>reject(conflicted?Error('另一个窗口已更新进度，请刷新后继续'):tx.error);
  });
  writes=writes.then(commit,commit);
  return writes;
}

