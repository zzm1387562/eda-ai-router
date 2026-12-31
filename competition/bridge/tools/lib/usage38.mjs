import {appendFileSync,readFileSync,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {createHash} from 'node:crypto';
const base=join(process.env.LOCALAPPDATA||join(homedir(),'AppData','Local'),'eda-ai-router','local','0.88.1','usage');
const day=d=>new Date(d).toISOString().slice(0,10);
const file=d=>join(base,day(d)+'.jsonl');
const signature=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
let last='',fail='',repeats=0;
export function recordUsage(action,args,result,start){
 try{
  const raw=result.content?.[0]?.text||'';
  let reply={};if(raw.startsWith('{'))try{reply=JSON.parse(raw)}catch{}
  const error=!!(result.isError||reply.error||reply.pass===false||reply.ok===false||reply.report?.pass===false||reply.failed?.length||reply.settled===false);
  const key=signature([action,args]);
  const duplicate=key===last;
  last=key;
  const id=error?signature([key,raw]):'';
  repeats=error&&fail===id?repeats+1:0;fail=id;
  if(repeats===1)result.content.push({type:'text',text:'同一请求连续两次失败。先按报错定位目标、回读局部，再调整参数。未决写入禁止重放。'});
  const bytes=Buffer.byteLength(JSON.stringify(result.content));
  const row={action,profile:metrics770(),calls:1,errors:+error,duplicates:+duplicate,ms:Math.max(0,Date.now()-start),bytes};
  mkdirSync(base,{recursive:true});
  appendFileSync(file(Date.now()),JSON.stringify(row)+'\n');
 }catch{}
 return result;
}
export function usage(details={}){
 const groups=new Map();
 const by=new Map(),totals={calls:0,errors:0,duplicates:0,ms:0,bytes:0};
 for(let i=0;i<7;i++){
  const f=file(Date.now()-i*86400000);if(!existsSync(f))continue;
  for(const line of readFileSync(f,'utf8').split('\n')){
   if(!line)continue;
   try{
    const r=JSON.parse(line);if(!/^[a-zA-Z_]{1,50}$/.test(r.action)||!Object.keys(totals).every(k=>Number.isSafeInteger(r[k])&&r[k]>=0))continue;
    if(details?.byTask===true)add770(groups,r);
    const row=by.get(r.action)||{action:r.action,calls:0,errors:0,duplicates:0,ms:0,bytes:0};
    for(const k of Object.keys(totals)){row[k]+=r[k];totals[k]+=r[k]}
    by.set(r.action,row);
   }catch{}
  }
 }
 return {...(details?.byTask===true?report770(groups,details):{}),period:'近七个 UTC 日',...totals,top:[...by.values()].sort((a,b)=>b.bytes-a.bytes).slice(0,12),notice:'重复为同一会话连续相同请求。只统计工具回包，无法推算模型账单。'};
}

import {AsyncLocalStorage} from 'node:async_hooks';
const active770=new AsyncLocalStorage();
export const profile770=fn=>active770.run({phases:{},docs:new Set(),tasks:new Set()},fn);
const names770=['queue','scene','netlist','snapshot','inspect','write','bridge'];
const alias770=x=>signature(x).slice(0,16);
export function tag770(task,doc){
 const ctx=active770.getStore();
 if(!ctx)return;
 if(task)ctx.tasks.add(task);
 if(doc)ctx.docs.add(doc);
}
export function elapsed770(phase,start){
 const ctx=active770.getStore();if(!ctx)return;
 const v=ctx.phases[phase]??={n:0,ms:0};v.n++;v.ms+=Math.max(0,performance.now()-start);
}
export function bridge770(k,a,fn){
 if(!active770.getStore())return fn();
 const start=performance.now();
 const phase=k==='scene'||k==='inspect-scene'?'scene':k==='sch_Netlist.getNetlist'?'netlist':
  k==='sys_FileManager.getDocumentSource'?'snapshot':k==='place-component'?(a?.mode==='inspect'?'inspect':'write'):'bridge';
 const end=()=>elapsed770(phase,start);
 try{return Promise.resolve(fn()).then(v=>{
  if(k==='current-doc')tag770(null,v?.uuid);
  if(k==='scene'||k==='inspect-scene')tag770(null,v?.document?.uuid);
  return v;
 }).finally(end)}catch(e){end();throw e}
}
function metrics770(){
 const ctx=active770.getStore();
 if(!ctx||ctx.tasks.size!==1)return;
 const [task]=ctx.tasks;
 const page=ctx.docs.size===1?alias770([task,...ctx.docs]):ctx.docs.size?'multi':'unknown';
 const phases={};
 for(const k of names770)if(ctx.phases[k])phases[k]={n:ctx.phases[k].n,ms:Math.round(ctx.phases[k].ms*100)/100};
 return {task:alias770(task),page,phases};
}
const validTag770=x=>typeof x==='string'&&/^[0-9a-f]{16}$/.test(x);
function add770(groups,row){
 const p=row.profile;
 if(!validTag770(p?.task)||!(validTag770(p.page)||['multi','unknown'].includes(p.page)))return;
 const key=p.task+'/'+p.page+'/'+row.action;
 const dst=groups.get(key)||{task:p.task,page:p.page,action:row.action,calls:0,errors:0,ms:0,bytes:0,phases:{}};
 for(const k of ['calls','errors','ms','bytes'])dst[k]+=row[k];
 for(const k of names770){
  const v=p.phases?.[k];
  if(!Number.isSafeInteger(v?.n)||v.n<0||!Number.isFinite(v.ms)||v.ms<0)continue;
  const t=dst.phases[k]??={n:0,ms:0};t.n+=v.n;t.ms=Math.round((t.ms+v.ms)*100)/100;
 }
 groups.set(key,dst);
}
function report770(groups,details){
 const rows=[...groups.values()].filter(x=>!details.task||details.task===x.task).sort((a,b)=>b.ms-a.ms);
 const offset=Number.isSafeInteger(details.offset)&&details.offset>=0?details.offset:0;
 return {byTask:rows.slice(offset,offset+24),nextOffset:rows.length>offset+24?offset+24:null,
  legend:'仅统计可确定任务的调用。页为实际读取的页，multi 多页，unknown 未知。queue 为设计队列，write 为放件，inspect 为放件回读，bridge 为其余桥接调用。阶段可重叠。模型等待时间未知。'};
}

