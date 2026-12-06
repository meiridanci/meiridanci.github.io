import {fsrs,createEmptyCard} from './vendor/fsrs.mjs';

const scheduler=fsrs({request_retention:0.9, maximum_interval:180, enable_fuzz:false, enable_short_term:false});
export const bands=['初中','高考','四级','六级'];
export const styles={mint:'清爽',cream:'奶油',night:'夜间'};
export function fresh(){
  return {version:1,theme:'mint',limit:10,unlocked:1,offset:0,placement:null,baseline:null,session:null,cards:{},drawings:{},events:[],time:{}};
}
export function shuffled(items){
  const out=[...items];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
  return out;
}
export function normalizeAnswer(value){return value.toLowerCase().trim().replace(/\s+/g,' ');}
export function correct(value,answers){return answers.some(a=>normalizeAnswer(a)===normalizeAnswer(value));}
export function placementSummary([basic,exam]){
  let title='从高考核心词开始积累';
  if(exam>=0.85)title='高考词基础扎实';
  else if(exam>=0.6)title='高考词掌握过半，重点补漏';
  return {title,advice:basic<0.8?'先把初中词补牢。':''};
}
export function grade(ok,hint,seconds,production){
  if(!ok)return 1;
  if(hint || seconds>(production?30:15))return 2;
  return production && seconds<=3?4:3;
}
export function corrected(hit,falseAlarm){return falseAlarm>=1?0:Math.max(0,(hit-falseAlarm)/(1-falseAlarm));}
export function level(stability){return stability<3?0:stability<10?1:stability<30?2:3;}
export function nextCard(old,rating,now){
  const prev=old?.fsrs??createEmptyCard(now);
  const next=scheduler.next(prev,now,rating).card;
  if(next.scheduled_days>180){next.scheduled_days=180;next.due=new Date(+now+180*86400000);}
  return {fsrs:next, errors:(old?.errors??0)+(rating===1?1:0),first:old?.first??now.toISOString(),
    stage:rating===1?Math.max(0,(old?.stage??0)-1):level(next.stability)};
}
export function day(value){const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
export function daysBack(value,n){const d=new Date(value);d.setDate(d.getDate()-n);return day(d);}
export function plan(db,words,now,extra=false){
  const units=[...new Set(words.map(w=>w.unit))].slice(0,db.unlocked);
  const due=words.filter(w=>db.cards[w.word] && new Date(db.cards[w.word].fsrs.due)<=now).sort((a,b)=>new Date(db.cards[a.word].fsrs.due)-new Date(db.cards[b.word].fsrs.due)).map(w=>w.word);
  const learned=db.events.filter(e=>e.kind==='new' && day(e.at)===day(now)).length;
  const count=due.length>60?0:extra?5:Math.max(0,db.limit-learned);
  const newWords=words.filter(w=>units.includes(w.unit)&&!db.cards[w.word]).slice(0,count).map(w=>w.word);
  return {due,newWords};
}
export function tasks(due,newWords){
  const queue=due.map(word=>({kind:'review',word}));
  for(let i=0;i<newWords.length;i+=5){
    const group=newWords.slice(i,i+5);
    queue.push(...group.map(word=>({kind:'card',word})),...shuffled(group).map(word=>({kind:'new',word})));
  }
  return queue;
}
export function weekly(db,now){
  const start=daysBack(now,(new Date(now).getDay()+6)%7), end=day(now);
  const events=db.events.filter(e=>day(e.at)>=start&&day(e.at)<=end);
  const review=events.filter(e=>e.kind==='review');
  const mature=review.filter(e=>day(db.cards[e.word].first)<=daysBack(e.at,7));
  const ratio=arr=>arr.length?Math.round(arr.filter(e=>e.rating!==1).length/arr.length)+'%':'暂无样本';
  const entries=Object.entries(db.time).filter(([d])=>d>=start&&d<=end);
  return {days:new Set([...events.map(e=>day(e.at)),...entries.map(([d])=>d)]).size,minutes:Math.round(entries.reduce((s,[,t])=>s+t,0)/60),
    learned:events.filter(e=>e.kind==='new').length,accuracy:ratio(review),retention:ratio(mature),
    hard:Object.keys(db.cards).filter(w=>db.cards[w].errors>=3)};
}
export function streak(events,now){
  const dates=new Set(events.map(e=>day(e.at)));let count=0;
  for(let n=dates.has(day(now))?0:1;dates.has(daysBack(now,n));n++)count++;
  return count;
}
export function exportState(db){return JSON.stringify(db);}
export function restore(text,words,placement){
  const d=JSON.parse(text),ids=new Set(words.map(w=>w.word));
  const dict=o=>o && typeof o==='object' && !Array.isArray(o);
  const num=n=>typeof n==='number' && Number.isFinite(n) && n>=0;
  const date=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
  const index=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  function check(v){if(!v)throw Error('备份格式或词表不匹配');}
  check(d?.version===1 && Object.hasOwn(styles,d.theme) && index(d.limit,20)&&d.limit>=5 && Number.isInteger(d.unlocked)&&d.unlocked>=1 && index(d.offset,36500));
  check(dict(d.cards)&&dict(d.drawings)&&dict(d.time)&&Array.isArray(d.events));
  for(const [id,c] of Object.entries(d.cards)){
    check(ids.has(id)&&date(c.first)&&index(c.stage,3)&&index(c.errors,1e9)&&dict(c.fsrs)&&date(c.fsrs.due)&&date(c.fsrs.last_review));
    for(const k of ['stability','difficulty','reps','lapses','state','scheduled_days','elapsed_days'])check(num(c.fsrs[k]));
  }
  for(const e of d.events)check(ids.has(e.word)&&d.cards[e.word]&&date(e.at)&&['new','review'].includes(e.kind)&&[1,2,3,4].includes(e.rating));
  for(const [id,img] of Object.entries(d.drawings))check(ids.has(id)&&typeof img==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(img));
  for(const [k,v] of Object.entries(d.time))check(/^\d{4}-\d\d-\d\d$/.test(k)&&num(v));
  check(d.baseline===null || (Array.isArray(d.baseline)&&d.baseline.length===4&&d.baseline.every(n=>num(n)&&n<=1)));
  if(d.placement!==null){
    const p=d.placement, valid=new Set([...placement.fake,...placement.real.map(r=>r.word)]);
    check(Array.isArray(p.order)&&p.order.length===valid.size&&new Set(p.order).size===valid.size&&p.order.every(w=>valid.has(w))&&index(p.i,p.order.length-1)&&dict(p.hits));
    check(Object.entries(p.hits).every(([w,v])=>valid.has(w)&&typeof v==='boolean')&&Array.isArray(p.verify)&&p.verify.every(w=>valid.has(w)));
  }
  if(d.session!==null){
    const s=d.session;check(Array.isArray(s.queue)&&s.queue.length&&index(s.i,s.queue.length)&&['daily','extra','hard'].includes(s.mode)&&num(s.remembered));
    for(const t of s.queue)check(ids.has(t.word)&&['new','review','card'].includes(t.kind));
    if(s.q){const q=s.q;check(['en','cn','spell','form','passage'].includes(q.type)&&Array.isArray(q.options)&&q.options.every(x=>typeof x==='string')&&Array.isArray(q.answers)&&q.answers.every(x=>typeof x==='string')&&typeof q.value==='string'&&Array.isArray(q.picks)&&num(q.seconds)&&typeof q.hinted==='boolean');
      if(q.type==='passage')check(q.passage&&Array.isArray(q.passage.options)&&Array.isArray(q.passage.answers)&&typeof q.passage.body==='string');}
  }
  return d;
}

