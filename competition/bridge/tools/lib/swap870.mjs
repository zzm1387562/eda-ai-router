import {pick880} from './pick880.mjs';
import {clearChoice880} from './inventory880.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {stateGet,stateSet,checkpoints74,claimWriter,releaseWriter} from './parts.mjs';
import {info,getLane} from './store760.mjs';
const must=(ok,msg)=>{if(!ok)throw Error(msg)};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ledger=p=>'change870:'+p;
export function pending870(p){return p&&stateGet(ledger(p))?.pending===true}
export async function replace870(hub,row,op,data){
 const project=row.project,key=ledger(project),saved=stateGet(key);
 const call=(name,args)=>hub.call(name,args),invoke=(n,a=[])=>hub.invoke('eda.'+n,a);
 const check=async()=>{
  const live=getLane(row.id);
  must(live&&!live.closed&&live.win===row.win&&live.project===project&&!info(live).paused,'绑定已变化或已暂停');
  must((await call('current-project'))?.uuid===project,'目标工程已改变');
 };
 await check();

 if(op==='plan')must(!saved?.pending,'有未完成的换型，请先核对');
 else must(saved?.id===row.id&&(op==='audit'||saved.win===row.win&&saved.rev===row.pet870?.rev),'需要在原绑定重新预览或核对');
 if(op==='commit')must(!saved.pending&&saved.phase==='preview'&&saved.token===data.token&&Date.now()-saved.at<300000&&data.confirm===true&&data.backup?.trim().length>=3,'预览已过期或未确认备份');
 if(op==='audit')must(saved?.pending,'本工程没有待核对的换型');
 const args=op==='plan'?await pick880(hub,row,data):saved?.input;
 const {ref,code}=args;
 must(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(ref)&&/^C[1-9]\d{1,15}$/.test(code),'请填准确位号和新芯片的立创 C 编号');
 const tree=await call('project-tree',{project}),current=await call('current-doc');
 must(tree.project===project&&Array.isArray(tree.boards),'无法取得本工程板关系');
 let pair;
 if(op==='plan'){
  must(current?.uuid===args.doc,'选件期间图页已变化，请回到原页重新预览');
  const choices=tree.boards.filter(b=>b.pcb?.uuid===current?.uuid||b.schematic?.page?.some(x=>x.uuid===current?.uuid));
  must(choices.length===1,'请打开目标原理图或其关联 PCB');
  const b=choices[0],pages=b.schematic?.page||[];
  const sch=pages.find(x=>x.uuid===current.uuid)||(pages.length===1?pages[0]:null);
  must(sch?.uuid&&b.pcb?.uuid,'请打开目标器件所在原理图页，并核对其关联 PCB');
  pair=[{type:1,doc:sch.uuid},{type:3,doc:b.pcb.uuid}];
 }else pair=saved.pair;
 must(tree.boards.some(b=>b.pcb?.uuid===pair[1].doc&&b.schematic?.page?.some(x=>x.uuid===pair[0].doc)),'原图和 PCB 关联已变化');
 must(pair.some(x=>x.doc===current?.uuid),'请回到原图或对应 PCB 核对');
 const open=async page=>{
  await check();
  if((await call('current-doc'))?.uuid!==page.doc)await invoke('dmt_EditorControl.openDocument',[page.doc]);
  for(let i=0;i<24;i++){
   const d=await call('current-doc');
   if(d?.uuid===page.doc&&d.documentType===page.type){await check();return}
   await delay(100);
  }
  throw Error('未能打开原有图页');
 };
 const snap=async page=>{
  await open(page);
  const obj=await call('device870',{...page,project,ref,code,op:'snapshot'});
  must(obj?.target&&obj.next&&obj.pins?.length,'缺少器件实物信息，请更新扩展');
  return obj;
 };
 const invariant=s=>{const {id,code,...fixed}=s.target;return hash([fixed,s.pins,s.neighbors,s.topology,s.next])};
 const before=[];
 for(const page of pair)before.push(await snap(page));
 const [sch,pcb]=before;
 const records=checkpoints74().filter(r=>r.project===project&&!r.finished);
 must(records.length<=1&&!records.some(r=>r.pendingDoc||r.pendingOperation||r.pendingPlacements?.length),'存在多个任务或未决写入，请先核对原工程');
 if(op==='plan'){
  const issues=[];
  if(args.original!==sch.target.code)issues.push('查找期间原件已改变，请重新预览');
  if(!sch.target.uid||sch.target.uid!==pcb.target.uid)issues.push('原理图与 PCB 唯一关联不一致');
  if(!sch.target.code||sch.target.code!==pcb.target.code||sch.target.code===code)issues.push('两端旧料号不一致或已是目标料号');
  if(hash(sch.pins)!==hash(pcb.pins))issues.push('原图与 PCB 引脚或网络不一致');
  if(sch.next.symbol!==sch.target.sym)issues.push('符号不同，需核对引脚功能及外围');
  if(before.some(s=>s.next.footprint!==s.target.foot)||hash(sch.next)!==hash(pcb.next))issues.push('库或封装不同，需重新核对焊盘、布局和布线');
  const token=randomUUID();
  const out={id:row.id,win:row.win,rev:row.pet870?.rev,phase:issues.length?'blocked':'preview',input:args,token,at:Date.now(),pair,before:before.map(hash),stable:before.map(invariant),old:sch.target.code,task:records[0]?.taskId||null};
  stateSet(key,out);
  await open(pair.find(p=>p.doc===current.uuid));
  return {allowed:!issues.length,token,summary:[row.name+' · '+ref+'   '+sch.target.code+' → '+code,sch.next.name+' · '+(sch.next.package||'封装名待核对'),args.selection+' · '+args.selectedModel,'原理图和 PCB 引脚网络',sch.pins.map(([pin,n])=>pin+'  '+(n||'未接')).join('\n'),issues.length?issues.join('\n'):'几何关联通过。请按数据手册逐脚确认功能、电气额定值及散热。此操作不可撤销。'].join('\n')};
 }
 must((records[0]?.taskId||null)===saved.task,'任务断点变化，请先核对');
 const same=(s,i)=>invariant(s)===saved.stable[i];
 const verify=async()=>{
  for(let n=0;n<2;n++)for(const [i,page] of pair.entries()){
   const v=await snap(page);
   must(same(v,i)&&v.target.code===code,'图元、位置、料号或网络不一致，请核对两端');
   const rows=await invoke((i?'pcb':'sch')+'_Drc.check',[true,false,true]);
   must(Array.isArray(rows)&&rows.length===0,'DRC 存在问题或缺少结果，待人工复核');
   must(hash(await snap(page))===hash(v),'复查期间图纸发生变化');
  }
  stateSet(key,{...saved,pending:false,phase:'verified',verifiedAt:Date.now()});
  clearChoice880(row,ref);
  return {summary:ref+' 已在原理图与 PCB 更新至 '+code+'。两轮网络、位置与 DRC 核对通过。仍需核对实际选型和电气参数。'};
 };
 if(op==='audit'){
  if(before.every((s,i)=>hash(s)===saved.before[i])){
   stateSet(key,{...saved,pending:false,phase:'restored'});
   return {summary:'已回读原图与 PCB，目标及网络均与换型前一致。未重新提交。'};
  }
  return verify();
 }
 must(op==='commit'&&before.every((s,i)=>hash(s)===saved.before[i]),'预览已变化，请重新核对两端');
 const owner=randomUUID();
 claimWriter(owner,{takeoverTask:saved.task});
 try{
  saved.pending=true;saved.backup=data.backup;saved.phase='prepared';stateSet(key,saved);
  if(saved.task){
   const k='task74:'+saved.task,c=stateGet(k);
   must(c?.task?.project===project&&!c.task.readback,'原任务待核对');
   Object.assign(c.task,{rounds:[],routingChecked:false,warnReviews:{},preview:null,editDraft:null,align:null,sch:null,pcbSynced:null,changed870:{ref,from:saved.old,to:code,reviewRequired:true}});
   stateSet(k,c);
  }
  for(const [i,page] of pair.entries()){
   const s=await snap(page);
   must(hash(s)===saved.before[i],'预览后图纸已改变');
   saved.phase=i?'pcb-pending':'schematic-pending';stateSet(key,saved);
   const receipt=await call('device870',{...page,project,ref,code,op:'replace',before:s.target,next:s.next.uuid,library:s.next.libraryUuid,pins:s.pins,confirmed:true});
   must(receipt?.ok&&receipt.doc===page.doc&&receipt.ref===ref,'替换未确认，禁止重放');
   const post=await snap(page);
   must(same(post,i)&&post.target.code===code,'替换后几何、料号或网络不符');
   saved.phase=i?'both-read':'schematic-read';stateSet(key,saved);
  }
  return await verify();
 }catch(e){throw Error('换型暂停于 '+saved.phase+'。两端可能只有一端已更新，请先核对或从备份恢复，禁止自动重试。'+e.message)}
 finally{releaseWriter(owner)}
}
