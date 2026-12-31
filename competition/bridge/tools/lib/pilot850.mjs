import {database,stateGet,stateSet} from './parts.mjs';
import {createHash} from 'node:crypto';
const fingerprint=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function key(doc,moves){return fingerprint([doc,moves.map(m=>[m.id,m.x,m.y,m.rotation]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))])}
export function confirmCycle850(job,p,after,measured){
 if(!p.moves?.length)return;
 const ids=new Set(p.moves.map(m=>m.id));
 const entry={doc:p.doc,key:key(p.doc,after.parts.filter(m=>ids.has(m.id))),score:measured.percent};
 job.layouts850=[...(job.layouts850||[]),entry].slice(-6);
}
export function cycle850(job,baseline,pick){
 if(!pick.moves.length)return;
 const prior=(job.layouts850||[]).filter(p=>p.doc===baseline.id),id=key(baseline.id,pick.moves);
 if(prior.some(p=>p.key===id)&&prior.at(-1)?.score>=pick.report.percent)throw Error('自动布局重复且评分未改善。停止重复移动，核实局部冲突后仅提交必要修改。');
}
export function journey850(job,st,summary,a){
 const blockers=[];
 if(st.placementRecovery?.pending)blockers.push('placementRecovery');
 if(job.readback)blockers.push('eda_scene');
 for(const i of job.issues76||[])if(i.state==='open')blockers.push(i.id);
 const tasks=job.mode==='rework'?['impact','edit_scan','edit','edit_apply','stageCheck','finish']:
 ['search','references','figure','decision','schframe','schLayout','eda_place_component','pinmap','netdraft','netplan','schwire','netcheck','schematic','importChanges','preview','apply','netRules','tracecheck','trace','routing','boardReport','finish'];
 if(job.targetLayers===4&&job.mode!=='rework'){
  tasks.splice(tasks.indexOf('preview'),0,'stackup');
  tasks.splice(tasks.indexOf('tracecheck'),0,'copperPlan/inner');
  tasks.splice(tasks.indexOf('routing'),0,'copperPlan/outer');
 }
 const action=job.finished?'completed':job.readback?'eda_scene':st.placementRecovery?.pending?'placementRecovery':st.progress?.action||st.next;
 const plans=Object.values(job.plans||{}).filter(x=>x?.expected);
 const memory={intent:job.userRequest762||job.scope,requirements:job.brief850,protected:job.protectedScope,documents:plans.map(x=>({doc:x.doc,pins:Object.keys(x.expected).length,nets:new Set(Object.values(x.expected).filter(Boolean)).size})),
  selectedLayers:job.targetLayers,assignedNetworks:Object.keys(job.netRules||{}).length,
  decisions:(job.decisions||[]).map(d=>({id:d.id,targets:d.targets,criterion:d.criterion})).slice(-20)};
 return {taskId:job.id,...summary,action,blockers,sequence:tasks,progress:st.progress?.next,mode:job.mode,
  ...(a.detail==='full'?{memory}:{hint:'detail:full 查看原需求、决策和各页网络摘要。按实际任务跳过无关项，未决写入先回读。'})};
}
const historyKey='verified-deliveries-850';
export function archive850(job){
 if(!job.finished||job.receipt?.reviews!==2||job.receipt?.drcIssues!==0||job.receipt?.unrouted!==0)return;
 const db=database();db.exec('BEGIN IMMEDIATE');
 try{
  const list=stateGet(historyKey)||[],id=fingerprint(job.id).slice(0,16);
  const r={id,at:Date.now(),mode:job.mode,score:job.grades?.percent,reviews:2,footprints:job.receipt.footprints,unrouted:0,drcIssues:0};
  stateSet(historyKey,[r,...list.filter(x=>x.id!==id)].slice(0,40));db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function recent850(){return stateGet(historyKey)||[]}
