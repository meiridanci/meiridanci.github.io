// Installing workers can report progress before they control the current tab.
const footer=document.querySelector('#cacheStatus');
const scope=new URL('./',location.href).href;
const script=new URL('sw.js',scope).href;
let registration,observed,last,failed=false,updating=false,busy=false;

function show(text,action,handler,ready=false){
  footer.classList.toggle('ready',ready);
  footer.replaceChildren(document.createTextNode(text));
  if(!action)return;
  const button=document.createElement('button');
  button.textContent=action;
  button.dataset.act=handler===switchVersion?'update':'offline-retry';
  button.onclick=handler;
  footer.append(button);
}
function switchVersion(){
  if(!registration?.waiting)return;
  updating=true;
  registration.waiting.postMessage('activate');
}
function pendingUpdate(){show('','有新版本，点此更新',switchVersion);}
function showFailure(){
  failed=true;
  const missing=last?last.total-last.done:null;
  show(missing>0?'网络不稳，还有 '+missing+' 个文件没下完':'网络不稳，离线资源准备失败','重试',prepare);
}
function ready(){show('已可离线使用',null,null,true);}
function watch(worker){
  if(!worker||worker===observed)return;
  observed=worker;failed=false;last=null;
  const changed=()=>{
    if(worker!==observed)return;
    if(worker.state==='redundant'){showFailure();return;}
    if(worker.state==='installed'&&registration.active){pendingUpdate();return;}
    if(worker.state==='activated')ready();
  };
  worker.addEventListener('statechange',changed);
  worker.postMessage('offline-status');
  changed();
}
function bind(reg){
  if(registration!==reg){
    registration=reg;
    reg.addEventListener('updatefound',()=>watch(reg.installing));
  }
  if(reg.installing)watch(reg.installing);
  else if(reg.waiting)pendingUpdate();
  else if(reg.active&&!failed){
    if(reg.active.state==='activated')reg.active.postMessage('offline-ensure');
    else watch(reg.active);
  }
}
async function prepare(){
  if(busy)return;
  busy=true;failed=false;
  show('正在连接离线词册…');
  try{
    let reg=await navigator.serviceWorker.getRegistration(scope);
    // The failure report can arrive just before the browser discards the worker.
    if(reg?.installing && reg.installing===observed && last?.phase==='failed'){
      const worker=reg.installing;
      if(worker.state!=='redundant')await new Promise(resolve=>{
        const listener=()=>{if(worker.state==='redundant'){worker.removeEventListener('statechange',listener);resolve();}};
        worker.addEventListener('statechange',listener);
      });
      reg=await navigator.serviceWorker.getRegistration(scope);
    }
    if(!reg||reg.scope!==scope||(!reg.active&&!reg.waiting&&!reg.installing)){
      reg=await navigator.serviceWorker.register(script,{scope});
      bind(reg);
    }else{
      bind(reg);
      if(navigator.onLine&&!reg.installing&&!reg.waiting){
        try{await reg.update();}catch{if(!reg.active||last?.phase==='failed')showFailure();}
      }
    }
  }catch{showFailure();}
  finally{busy=false;}
}
if(!('serviceWorker' in navigator)){
  show('离线功能需要 HTTPS 或本机预览地址');
}else{
  navigator.serviceWorker.addEventListener('message',event=>{
    const m=event.data;
    if(m?.type!=='offline-progress'||event.source?.scriptURL!==script)return;
    const newest=registration?.installing||registration?.waiting;
    if(newest&&newest!==event.source)return;
    if(m.phase==='complete'){
      if(!failed&&!newest)ready();
      return;
    }
    if(m.phase==='failed'){last=m;showFailure();return;}
    if(registration?.waiting){pendingUpdate();return;}
    if(last?.version===m.version&&last.done>m.done)return;
    last=m;
    if(!failed)show('正在准备离线（'+m.done+'/'+m.total+'），请保持联网');
  });
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)location.reload();});
  prepare();
}

