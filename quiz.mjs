import {shuffled} from './engine.mjs';
function choices(row,words,field){
  function proximity(w){
    const similar=row.group && w.group===row.group;
    const prefix=w.word[0]===row.word[0];
    return (similar?5:0)+(prefix?3:0)+(row.meaning.split('.')[0]===w.meaning.split('.')[0]?2:0)-Math.abs(row.word.length-w.word.length)*.1;
  }
  const pool=shuffled(words.filter(w=>w.word!==row.word)).sort((a,b)=>proximity(b)-proximity(a));
  const opts=[...new Set([row[field],...pool.map(w=>w[field])])].slice(0,4);
  return shuffled(opts);
}
export function question(row,stage,words,passages,forced,cycle=0){
  const passage=passages.find(p=>p.targets.includes(row.word));
  let type=forced??['en','cn','spell','advanced'][stage];
  if(type==='advanced')type=passage&&(!row.form||cycle%2===1)?'passage':row.form?'form':'spell';
  const q={type,hinted:false,seconds:0,value:'',picks:[],options:[],answers:[],feedback:null};
  if(type==='passage'){q.passage=passage;q.options=passage.options;q.answers=passage.answers;}
  else if(type==='form'){q.answers=row.form.answers;}
  else{
    const field=type==='en'?'meaning':'word';
    q.answers=[row[field]];
    if(type!=='spell')q.options=choices(row,words,field);
  }
  return q;
}
// Align insertions/deletions so that one missing letter does not mark the entire suffix wrong.
export function diff(a,b){
  const m=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
  for(let i=0;i<=a.length;i++)m[i][0]=i;
  for(let j=0;j<=b.length;j++)m[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)m[i][j]=Math.min(m[i-1][j]+1,m[i][j-1]+1,m[i-1][j-1]+Number(a[i-1]!==b[j-1]));
  let i=a.length,j=b.length;const parts=[];
  while(i||j){
    if(i&&j&&m[i][j]===m[i-1][j-1]+Number(a[i-1]!==b[j-1])){parts.push([a[i-1],b[j-1],a[i-1]===b[j-1]]);i--;j--;}
    else if(i&&m[i][j]===m[i-1][j]+1){parts.push([a[--i],'',false]);}
    else parts.push(['',b[--j],false]);
  }
  return parts.reverse();
}

