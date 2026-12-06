import * as E from './engine.mjs';
import {question,diff} from './quiz.mjs';
import {read,save} from './storage.mjs';

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(id,label,cls='',disabled=false)=>'<button data-act="'+esc(id)+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
const primary=(id,label,off=false)=>btn(id,label,'primary',off);
async function loadLessonData(){
  const embedded=document.querySelector('#lessonData');
  if(embedded)return JSON.parse(embedded.textContent);
  // An older index.html may still be in the HTTP cache during a Pages rollout.
  const paths=['config.json','data/words.json','data/placement.json','data/passages.json'];
  return Promise.all(paths.map(async path=>{
    const response=await fetch(path);
    if(!response.ok)throw Error('词册加载失败');
    return response.json();
  }));
}
const [cfg,words,test,passages]=await loadLessonData();
const book=Object.fromEntries(words.map(w=>[w.word,w]));
const units=[...new Set(words.map(w=>w.unit))];
const placement=Object.fromEntries(test.real.map(w=>[w.word,w]));
const debug=new URLSearchParams(location.search).get('debug')==='1';
let db=await read()??E.fresh();
let page=db.placement?'placement':db.baseline?'home':'welcome', debugSession=null,drawingWord=null,backPage='',preview=null,tempReport='',activeAt=0;
const now=()=>{const d=new Date();d.setDate(d.getDate()+db.offset);return d;};
const session=()=>debugSession??db.session;
const task=()=>session()?.queue[session().i];
const player=new Audio();player.preload='auto';let audioToken=0;
function speak(row,field='word'){
  const token=++audioToken;
  const fallback=()=>{
    if(token!==audioToken || !window.speechSynthesis)return;
    const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));
    if(voice){const u=new SpeechSynthesisUtterance(row[field]);u.voice=voice;u.lang=voice.lang;speechSynthesis.speak(u);}
  };
  window.speechSynthesis?.cancel();player.onerror=fallback;
  player.src='./assets/audio/'+row.word+'-'+field+'.m4a';
  player.play().catch(e=>{if(e.name==='NotAllowedError')message('轻点「听单词」即可播放');});
}
function unlock(){
  player.muted=false;player.onerror=null;player.src='./assets/audio/ready.wav';
  player.play().catch(()=>{});
}
function message(s){$('#notice').textContent=s;}
function persist(){return save(db).catch(err=>{message(err?.message?.includes('窗口')?err.message:'本机保存失败，请检查剩余空间并备份进度');});}
function timing(){
  if(activeAt){const secs=(performance.now()-activeAt)/1000;const q=session()?.q;
    if(q&&!q.feedback&&page==='study')q.seconds+=secs;
    if(!debugSession&&secs>0){const date=E.day(now());db.time[date]=(db.time[date]??0)+secs;}}
  activeAt=!document.hidden&&['study','placement'].includes(page)?performance.now():0;
}
setInterval(()=>{if(activeAt){timing();persist();}},10000);
document.addEventListener('visibilitychange',()=>{timing();persist();});
window.addEventListener('pagehide',()=>{timing();persist();});
function go(next){timing();page=next;activeAt=0;if(next!=='study'){if(next!=='draw')debugSession=null;player.pause();}render();timing();window.scrollTo(0,0);}
const head=(k,title)=>'<div class="kicker">'+esc(k)+'</div><h1>'+esc(title)+'</h1>';
const progress=(i,n)=>'<div class="progress"><i style="width:'+100*i/n+'%"></i></div>';
const tile=(val,label)=>'<div class="tile"><strong>'+esc(val)+'</strong><p>'+esc(label)+'</p></div>';
const cover='<div class="cover" aria-hidden="true"><div class="book"><i class="ribbon"></i></div></div>';
function picture(w,small=false){const src=db.drawings[w.word]||w.image;return src?'<img class="photo '+(small?'thumb':'')+'" src="'+esc(src)+'" alt="单词记忆图">':'';}
function phonetics(w){
  const flag=w.phoneticUnverified?' <small>未人工核对</small>':'';
  return '<p class="phonetic">/'+esc(w.phonetic)+'/'+flag+'</p>';
}
function drawLink(w){return (!w.image||db.cards[w.word]?.errors>=3)?btn('draw','画一笔'):'';}
const navNames={home:'今日',hard:'钉子户',weekly:'本周小结',settings:'设置'};
const isIPad=/iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isSafari=/Version\/.+Safari\//.test(navigator.userAgent)&&!/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
const adviceKey='daily-words:home-advice:'+new URL('.',location.href).pathname;
let adviceOffered=false,adviceClosed=false;
function homeAdvice(){
  const home=page==='welcome'||page==='home';
  const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const banner=$('#installAdvice');
  if(!banner)return;
  if(!home&&adviceOffered)adviceClosed=true;
  if(!isIPad||!isSafari||standalone||!home||adviceClosed){banner.hidden=true;return;}
  if(!adviceOffered){
    try{
      if(localStorage.getItem(adviceKey)){banner.hidden=true;return;}
      localStorage.setItem(adviceKey,'shown');
    }catch{/* Keep the one-time flag in memory in storage-restricted sessions. */}
    adviceOffered=true;
  }
  banner.hidden=false;
}
$('#dismissAdvice')?.addEventListener('click',()=>{adviceClosed=true;$('#installAdvice').hidden=true;});
function render(){
  homeAdvice();
  document.body.dataset.page=page;document.documentElement.dataset.theme=db.theme;$('#brand').textContent=cfg.name;document.title=cfg.name;
  $('#nav').innerHTML=Object.entries(navNames).filter(([k])=>db.baseline||k==='settings').map(([k,v])=>'<button data-act="nav-'+k+'" aria-current="'+(page===k)+'">'+v+'</button>').join('');
  let html='';
  if(page==='welcome')html='<div class="hero"><section>'+head('学习起点 · 约 3 分钟','测一测词汇基础')+'<p>看到单词，点「认识」或「不认识」。有些词是编出来的，凭第一感觉选就好。</p>'+primary('placement-start','开始摸底')+'</section>'+cover+'</div><div class="panel"><h2>接下来怎么学</h2><p>每天先复习，再学一组新词。离开时会自动保存，下次可以接着学。</p></div>';
  if(page==='placement')html=placementView();
  if(page==='result'){
    const vals=db.baseline;
    const summary=E.placementSummary(vals);
    html=head('摸底小结',summary.title)+'<div class="panel"><p>'+summary.advice+'高考词大约掌握 '+Math.round(vals[1]*10)*10+'%。这是一次粗测，建议每天学 '+(vals[1]<.4?5:10)+' 个新词。</p><div class="deck">'+vals.map((v,i)=>tile(Math.round(v*10)*10+'%',E.bands[i]+'词')).join('')+'</div>'+primary('nav-home','查看今日任务')+'</div>';
  }
  if(page==='home'){
    const p=E.plan(db,words,now()),ongoing=db.session&&taskInProgress();
    const rem=ongoing?db.session.queue.slice(db.session.i):null;
    const n=rem?rem.filter(t=>t.kind==='new').length:p.newWords.length,r=rem?rem.filter(t=>t.kind==='review').length:p.due.length;
    html='<div class="hero"><section>'+head(now().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'}),ongoing?'接着今天的进度':'今日学习')+'<p>复习 <b>'+r+'</b> 个 · 新学 <b>'+n+'</b> 个 · 约 '+(Math.ceil((n*1.35+r*.45))||0)+' 分钟</p>'+primary('daily',ongoing?'继续学习':'开始今天的学习')+'</section>'+cover+'</div><div class="row biggap"><h2>我的单元</h2>'+btn('nav-settings','调整进度')+'</div><div class="deck">'+units.map((u,i)=>{const rows=words.filter(w=>w.unit===u),learned=rows.filter(w=>db.cards[w.word]).length;return '<div class="tile"><div class="meta">'+(i<db.unlocked?'已开放':'待开放')+'</div><h3>'+esc(u)+'</h3>'+progress(learned,rows.length)+'<span class="meta">'+learned+' / '+rows.length+' 词</span></div>';}).join('')+'</div>';
  }
  if(page==='study')html=studyView();
  if(page==='done'){const p=E.plan(db,words,now(),true);
    html='<div class="hero"><section>'+head('学习小结','今天的学习完成了')+'<p>今天答对了 <b>'+new Set(db.events.filter(e=>E.day(e.at)===E.day(now())&&e.rating>1).map(e=>e.word)).size+'</b> 个词，连续学习 <b>'+E.streak(db.events,now())+'</b> 天。</p><div class="actions">'+primary('nav-home','回到今日')+(p.newWords.length?btn('extra','再学 '+p.newWords.length+' 个'):'')+'</div></section>'+cover+'</div>';}
  if(page==='hard'){const list=words.filter(w=>db.cards[w.word]?.errors>=3);
    html=head('我的词册','钉子户')+'<div class="panel"><p>'+ (list.length?'这些词累计答错了至少三次，可以集中练一遍。':'还没有累计答错三次的词。遇到难词时，它会出现在这里。')+'</p>'+(list.length?primary('practice-hard','集中练习'):'')+list.map(w=>'<div class="listrow"><span><b>'+esc(w.word)+'</b>　'+esc(w.meaning)+'</span>'+btn('draw:'+w.word,'画一笔')+'</div>').join('')+'</div>';}
  if(page==='draw'){
    const w=book[drawingWord];
    html='<div class="kicker">画一笔</div><div class="panel draw-card"><h1 class="word">'+esc(w.word)+'</h1>'+phonetics(w)+'<h2>'+esc(w.meaning)+'</h2><p>用手指或 Apple Pencil 画约 10 秒。画得丑没关系，画过就比抄写记得牢。</p><canvas class="sketch" width="1440" height="480" aria-label="记忆草图"></canvas><div class="actions">'+primary('save-draw','保存草图')+btn('clear-draw','重画')+btn('skip-draw','跳过')+'</div></div>';
  }
  if(page==='weekly')html=weekView();
  if(page==='settings')html=settingsView();
  $('#app').innerHTML=html+(debug&&['home','settings'].includes(page)?debugView():'');
  if(page==='draw')attachCanvas();
}
function taskInProgress(){return db.session.i<db.session.queue.length;}
function startPlacement(){
  const order=E.shuffled([...Object.keys(placement),...test.fake]);db.placement={order,i:0,hits:{},verify:E.shuffled(Object.keys(placement)).slice(0,16),checking:false,opts:[]};
  unlock();go('placement');persist();
}
function placementView(){
  const p=db.placement,w=p.order[p.i];
  return head('词汇摸底','这个词，你认识吗？')+'<div class="question"><div class="row"><span>四档词汇快测</span><span>'+ (p.i+1)+' / '+p.order.length+'</span></div>'+progress(p.i,p.order.length)+'<div class="word center">'+esc(w)+'</div>'+(p.checking?'<h3>选出它的意思</h3>'+optionGrid(p.opts,'verify:'):'<div class="choices">'+btn('unknown','不认识')+primary('known','认识')+'</div>')+'</div>';
}
function optionGrid(options,prefix){return '<div class="choices">'+options.map((x,i)=>'<button data-act="'+prefix+i+'"><span class="badge">'+String.fromCharCode(65+i)+'</span>'+esc(x)+'</button>').join('')+'</div>';}
function placementAnswer(hit){
  const p=db.placement;p.hits[p.order[p.i]]=hit;p.i++;p.checking=false;
  if(p.i===p.order.length){const fp=test.fake.filter(w=>p.hits[w]).length/test.fake.length;
    db.baseline=E.bands.map((_,i)=>E.corrected(test.real.filter(w=>w.band===i&&p.hits[w.word]).length/12,fp));
    db.placement=null;go('result');
  }else render();
  persist();
}
function start(mode){
  unlock();
  if(db.session && taskInProgress() && mode!=='daily'){message('请先完成当前练习，再开始下一组');return;}
  if(mode!=='daily'||!db.session||!taskInProgress()){
    const p=E.plan(db,words,now(),mode==='extra');
    const queue=mode==='hard'?E.tasks(words.filter(w=>db.cards[w.word]?.errors>=3).map(w=>w.word),[]):E.tasks(p.due,p.newWords);
    if(!queue.length){go('done');return;}
    db.session={mode,queue,i:0,remembered:0,q:null};
  }
  enterTask();
}
async function enterTask(){
  const s=session();
  if(s.i>=s.queue.length){
    if(debugSession){go('home');return;}
    db.session=null;go('done');persist();return;
  }
  const t=task(),w=book[t.word];
  if(t.kind!=='card'&&!s.q)s.q=question(w,t.kind==='new'?0:db.cards[w.word]?.stage??0,words,passages,undefined,db.cards[w.word]?.fsrs.reps);
  await persist();go('study');if(t.kind==='card'){player.muted=false;speak(w);}
}
function studyView(){
  const s=session(),t=task(),w=book[t.word],q=s.q;
  const label=t.kind==='card'?'学习卡':t.kind==='new'?'组内小测':debugSession?'题型预览':'到期复习';
  const header='<div class="row"><div class="kicker">'+esc(w.unit)+'　/　'+label+'</div><span>'+ (s.i+1)+' / '+s.queue.length+'</span></div>'+progress(s.i,s.queue.length);
  if(t.kind==='card'){
    const pic=picture(w);const art=db.drawings[w.word]&&w.image?'<details><summary>查看词册配图</summary><img class="photo" src="'+esc(w.image)+'" alt="词册配图"></details>':'';
    const details=[['词族',w.family],['常用搭配',w.collocation],['词形',w.inflections],['记忆提示',w.hint]]
      .filter(([,v])=>v).map(([k,v])=>'<p><b>'+k+'</b>　'+esc(v)+'</p>').join('');
    const identity='<section class="card-identity">'+pic+art+'<h1 class="word">'+esc(w.word)+'</h1>'+phonetics(w)+'<h2>'+esc(w.meaning)+'</h2><div class="actions">'+btn('word-audio','听单词')+drawLink(w)+'</div></section>';
    const notes='<section class="card-notes"><div class="note"><p class="en">'+esc(w.example)+'</p><p>'+esc(w.chinese)+'</p>'+btn('example-audio','听例句')+'</div>'+details+'</section>';
    return header+'<div class="panel study-frame"><div class="study-scroll card-layout">'+identity+notes+'</div><div class="study-actions">'+primary('next','学好了，继续')+'</div></div>';
  }
  const production=['spell','form'].includes(q.type);
  const prompts={en:'选出中文释义',cn:'选出对应的英文',spell:'拼出这个单词',form:'填入正确的词形',passage:'为短文选词'};
  let body='<div class="kicker">'+prompts[q.type]+'</div>';
  if(q.type==='en')body+='<h1 class="word">'+esc(w.word)+'</h1>';
  if(q.type==='cn'||q.type==='spell')body+=picture(w,true)+'<h2>'+esc(w.meaning)+'</h2>'+(q.type==='spell'?btn('word-audio','听单词'):'');
  if(q.type==='form')body+='<p class="en">'+esc(w.form.prompt)+'</p>';
  if(q.type==='passage')body+='<p class="en reading">'+esc(q.passage.body).replace(/__(\d)__/g,(_,n)=>'<b>〔'+n+' · '+esc(q.picks[n-1]??'　')+'〕</b>')+'</p>';
  let controls='';
  let practice='';
  if(q.feedback){
    const f=q.feedback;
    body+='<div class="feedback"><h2>'+ (f.ok?'答对了':'再记一次')+'</h2><p>参考答案　'+esc(q.answers.join(q.type==='passage'?' · ':' / '))+'</p>';
    if(!f.ok&&production){
      const align=diff(E.normalizeAnswer(q.value),E.normalizeAnswer(q.answers[0]));
      body+='<p>你的拼写（横线表示漏写）</p><div class="letters">'+align.map(([a,b,ok])=>'<span class="'+(ok?'':'error')+'">'+esc(a||'＿')+'</span>').join('')+'</div><p>逐字对照</p><div class="letters">'+align.map(([a,b,ok])=>'<span class="'+(ok?'':'error')+'">'+esc(b||'＿')+'</span>').join('')+'</div>';
    }
    body+='</div>'+(q.type==='en'?picture(w,true):'');
    controls=primary('next','继续')+drawLink(w);
  }else{
    if(q.type==='en'||q.type==='cn')controls=optionGrid(q.options,'pick:');
    else if(production){
      const keyboard=['qwertyuiop','asdfghjkl','zxcvbnm'].map(row=>'<div class="keyrow">'+[...row].map(l=>btn('key:'+l,l)).join('')+'</div>').join('');
      practice='<div class="practice"><div class="answer" aria-label="当前拼写">'+esc(q.value||'· · ·')+'</div><div class="keys">'+keyboard+'<div class="keyrow">'+btn('key:-','-')+btn("key:'","'")+btn('key: ','空格','spacebar')+btn('delete','退格')+'</div></div></div>';
      controls=primary('submit','确认答案',!q.value.trim());
    }else{
      practice='<div class="practice"><p class="meta">按空格顺序选择，每个词限用一次。</p><div class="chips">'+q.options.map((opt,i)=>btn('fill:'+i,opt,'',q.picks.includes(opt)||q.picks.length===4)).join('')+'</div></div>';
      controls=primary('submit','核对短文',q.picks.length!==4)+btn('undo','撤回上一词');
    }
    if(q.hinted)body+='<div class="hint">'+esc(production?'首字母为 '+q.answers[0][0]:q.type==='passage'?'第一空为 '+q.answers[0]:q.type==='cn'?'首字母为 '+w.word[0]:w.chinese)+'</div>';
    else controls+=btn('hint','给我提示');
  }
  const layout=production&&!q.feedback?' keyboard-layout':'';
  return header+'<div class="question study-frame"><div class="study-scroll'+layout+'"><div class="question-prompt">'+body+'</div>'+practice+'</div><div class="study-actions">'+controls+'</div></div>';
}
function score(ok){
  const s=session(),q=s.q;if(q.feedback)return;
  timing();const production=['form','spell'].includes(q.type),rating=E.grade(ok,q.hinted,q.seconds,production);
  q.feedback={ok,rating};
  if(!debugSession){
    const t=task(),w=t.word,stamp=now();
    db.cards[w]=E.nextCard(db.cards[w],rating,stamp);
    db.events.push({word:w,kind:t.kind,rating,at:stamp.toISOString()});if(ok)s.remembered++;
  }
  render();persist();
}

function weekView(){
  const v=E.weekly(db,now());
  tempReport=['每日单词 · 本周小结',E.daysBack(now(),(now().getDay()+6)%7)+' 至 '+E.day(now()),'练习 '+v.days+' 天，共 '+v.minutes+' 分钟','新学 '+v.learned+' 个词','复习正确率 '+v.accuracy,'学满 7 天的词复测正确率 '+v.retention,'钉子户：'+(v.hard.join('、')||'暂无')].join('\n');
  return head('周一至今天','本周小结')+'<div class="deck">'+[[v.days+' 天','练习天数'],[v.minutes+' 分钟','学习时长'],[v.learned+' 个','新学单词']].map(([v,k])=>tile(v,k)).join('')+'</div><div class="panel"><div class="listrow"><b>复习题正确率</b><strong>'+v.accuracy+'</strong></div><div class="listrow"><b>已学满 7 天的词 · 复测正确率</b><strong>'+v.retention+'</strong></div><p>钉子户　'+esc(v.hard.join('、')||'暂无')+'</p>'+primary('share','分享本周小结')+'<div id="shareText"></div></div>';
}
function settingsView(){
  const selects=(id,options,val)=>'<select id="'+id+'" aria-label="'+({limit:'每日新词',units:'开放单元',days:'向后模拟天数'}[id])+'">'+options.map(([k,v])=>'<option value="'+k+'" '+(k===val?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
  return head('我的词册','学习设置')+(preview?'<div class="hint">备份中有 '+Object.keys(preview.cards).length+' 个已学词。恢复将替换这台设备的学习记录。<div class="actions">'+primary('restore-yes','确认恢复')+btn('restore-no','取消')+'</div></div>':'')+'<div class="panel"><h2>学习安排</h2><div class="listrow"><label for="limit">每日新词</label>'+selects('limit',Array.from({length:16},(_,i)=>[i+5,(i+5)+' 个']),db.limit)+'</div><div class="listrow"><label for="units">开放至</label>'+selects('units',units.map((u,i)=>[i+1,u]),db.unlocked)+'</div><p class="meta">可按学校进度提前开放单元。学完一个单元，会自动开放下一单元。</p></div><div class="panel"><h2>外观</h2><div class="chips">'+Object.entries(E.styles).map(([k,v])=>btn('theme:'+k,v,db.theme===k?'selected':'')).join('')+'</div></div><div class="panel"><h2>本机进度</h2><p>把备份保存到「文件」，换设备时可以恢复。</p><div class="actions">'+btn('backup','备份进度')+btn('restore','恢复进度')+btn('retest','重新摸底')+'</div><input type="file" id="file" accept=".json,application/json" hidden>'+'</div>'+(!db.baseline?btn('return-start','回到摸底'):'');
}
function debugView(){
  return '<section class="debug"><h3>验收工具</h3><div class="actions"><label>向后模拟 <input id="days" type="number" value="7" min="0" max="365" style="width:80px;font-size:18px;height:48px"> 天</label>'+btn('advance','应用天数')+'</div><p>模拟日期　'+E.day(now())+'</p><div class="chips">'+Object.entries({en:'英文选中文',cn:'中文选英文',spell:'拼写题',form:'变形题',passage:'短文一',passage2:'短文二'}).map(([k,v])=>btn('debug:'+k,v)).join('')+'</div></section>';
}
function attachCanvas(){
  const c=$('canvas'),ctx=c.getContext('2d');let last=null;
  ctx.fillStyle='#fffdf5';ctx.fillRect(0,0,c.width,c.height);ctx.lineWidth=6;ctx.lineCap='round';ctx.strokeStyle='#245343';c.dataset.ink='no';
  function point(e){const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];}
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);last=point(e);ctx.beginPath();ctx.arc(...last,3,0,2*Math.PI);ctx.fillStyle=ctx.strokeStyle;ctx.fill();c.dataset.ink='yes';};
  c.onpointermove=e=>{if(!last)return;const p=point(e);ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...p);ctx.stroke();last=p;};
  c.onpointerup=c.onpointercancel=()=>{last=null;};
}
async function backup(){
  const file=new File([E.exportState(db)],'每日单词-'+E.day(now())+'.json',{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'每日单词进度'});return;}
  const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=file.name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
document.addEventListener('change',async e=>{
  if(e.target.id==='limit')db.limit=Number(e.target.value);
  if(e.target.id==='units')db.unlocked=Number(e.target.value);
  if(e.target.id==='file'){
    try{preview=E.restore(await e.target.files[0].text(),words,test);if(!debug)preview.offset=0;render();}
    catch{preview=null;message('无法恢复这份备份，请选择与当前词表匹配的进度文件');}
  }
  await persist();
});
document.addEventListener('click',async e=>{
  const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
  const [a,arg]=b.dataset.act.split(':');message('');
  try{
    if(a.startsWith('nav-')){preview=null;go(a.slice(4));return;}
    if(a==='placement-start'||a==='retest'){startPlacement();return;}
    if(a==='return-start'){go(db.placement?'placement':'welcome');return;}
    if(a==='known'){const p=db.placement,w=p.order[p.i];if(p.verify.includes(w)){
      p.checking=true;p.opts=E.shuffled([placement[w].meaning,...E.shuffled(test.real.filter(r=>r.word!==w)).slice(0,3).map(r=>r.meaning)]);render();persist();
    }else placementAnswer(true);return;}
    if(a==='unknown'||a==='verify'){const p=db.placement;placementAnswer(a==='verify'&&p.opts[arg]===placement[p.order[p.i]].meaning);return;}
    if(['daily','extra','practice-hard'].includes(a)){start(a==='practice-hard'?'hard':a);return;}
    if(a==='theme'){db.theme=arg;render();}
    if(a==='backup'){await backup();return;}
    if(a==='restore'){$('#file').click();return;}
    if(a==='restore-no'){preview=null;render();}
    if(a==='restore-yes'&&preview){
      const incoming=preview;b.disabled=true;
      await save(incoming);db=incoming;preview=null;
      go(db.placement?'placement':db.baseline?'home':'welcome');message('学习进度已恢复');return;
    }
    if(a==='advance'){const n=Number($('#days').value);if(Number.isInteger(n)&&n>=0&&n<=365){db.offset+=n;render();}}
    if(a==='debug'){
      const type=arg==='passage2'?'passage':arg;
      const w=type==='passage'?book[passages[arg==='passage2'?1:0].targets[0]]:type==='form'?words.find(w=>w.form):words[0];
      if(!w){message('当前词表没有这类题目');return;}
      debugSession={mode:'preview',queue:[{kind:'review',word:w.word}],i:0,q:question(w,0,words,passages,type)};
      enterTask();return;
    }
    if(a==='share'){
      if(navigator.share)await navigator.share({title:'本周小结',text:tempReport});
      else $('#shareText').innerText=tempReport;
      return;
    }
    if(a==='draw'){drawingWord=arg||task().word;backPage=page;go('draw');return;}
    if(a==='clear-draw'){attachCanvas();return;}
    if(a==='save-draw'){if($('canvas').dataset.ink!=='yes'){message('先画下一笔，或轻点跳过');return;}db.drawings[drawingWord]=$('canvas').toDataURL('image/png');}
    if(a==='save-draw'||a==='skip-draw'){go(backPage);}
    const s=session(),q=s?.q;
    if(a==='next'){
      b.disabled=true;timing();s.i++;s.q=null;
      if(!debugSession){const u=units[db.unlocked-1];if(u&&db.unlocked<units.length&&words.filter(w=>w.unit===u).every(w=>db.cards[w.word]))db.unlocked++;}
      enterTask();return;
    }
    if(a==='word-audio'||a==='example-audio'){player.muted=false;speak(book[task().word],a==='word-audio'?'word':'example');return;}
    if(a==='key'&&q.value.length<Math.max(60,...q.answers.map(answer=>answer.length+10))){q.value+=arg;render();}
    if(a==='delete'){q.value=q.value.slice(0,-1);render();}
    if(a==='fill'){q.picks.push(q.options[arg]);render();}
    if(a==='undo'){q.picks.pop();render();}
    if(a==='hint'){q.hinted=true;render();}
    if(a==='pick'){score(E.correct(q.options[arg],q.answers));return;}
    if(a==='submit'){score(q.type==='passage'?q.answers.every((v,i)=>v===q.picks[i]):E.correct(q.value,q.answers));return;}
    await persist();
  }catch(err){if(err.name!=='AbortError'){message('操作未完成，请再试一次');console.error(err);}}
});
render();
timing();
// Start offline preparation after the learning controls are available.
import('./offline.mjs').catch(()=>{
  const status=$('#cacheStatus');
  status.textContent='网络不稳，离线准备未启动。 ';
  const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>location.reload();status.append(retry);
});
