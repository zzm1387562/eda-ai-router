import {strict as assert} from 'node:assert';
import {registerHooks} from 'node:module';
import {mkdtempSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [ver,len,probe]=process.argv.slice(2),n=Number(len);
assert([1,10,40].includes(n));
const t=mkdtempSync(resolve('test880/bench-'));
Object.assign(process.env,{APPDATA:t,LOCALAPPDATA:t,EDA_PARTS_DIR:t,EDA_PET_NO_WINDOW:'1',EDA_ROUTER_NO_TASK:'1',TEMP:t,TMP:t});
const load=f=>import(pathToFileURL(resolve('build/AI布线助手-'+ver+'/bridge/tools/lib/'+f+'.mjs')));
globalThis.saves770=0;
registerHooks({load(url,c,next){
 const v=next(url,c);
 if(!url.endsWith('/lib/parts.mjs'))return v;
 return {...v,source:String(v.source).replace('function persist74(owner,job,drop=false){','$&globalThis.saves770++;')};
}});
const {designSession}=await load('design'),{policy,origin}=await load('plugin'),{capabilities}=await load('manager'),{stateSet,stateGet}=await load('parts');
const frame={title:'主控',rect:[40,100,1130,800],tx:48,ty:110};
const doc={documentType:1,uuid:'doc',projectUuid:'P'};
const tk={id:'bench',project:'P',mode:'new',scope:'供电模块',writes:0,sheetTouched:true,activeSheet:'doc',sources:[{url:'fixture'}],schFrames:{doc:{frames:[frame]}},placements:{},readback:null,rounds:[],refs:{},fixedRefs:[],required:1,searches:[]};
stateSet('task74:bench',{schema:74,savedAt:Date.now(),task:tk});
const device={uuid:'part',name:'capacitor',libraryUuid:'lib',symbolUuid:'sym',footprintUuid:'fp',lcscId:'C123456',attributes:{'Supplier Part':'C123456'}};
const parts=[],counts={},inc=k=>counts[k]=(counts[k]||0)+1;
const hub={call:async(k,a={})=>{
 inc(k==='place-component'?a.mode:k);
 if(k==='ping')return {extensionId:policy.uuid,version:origin.version,policyId:origin.policyId,commands:[...capabilities,'project-operation','board-acceptance','quality-check','manual-segment','coach','diagnose','schematic-tools','edit-scan','sheet-check','refill','pcb-audit','placement-check','antenna-keepout','spread-labels','inspect-scene']};
 if(k==='current-doc')return doc;
 if(k==='current-project')return {uuid:'P'};
 if(k==='sheet-check')return {clear:true,doc:'doc'};
 if(k==='scene'||k==='inspect-scene')return {document:doc,parts:structuredClone(parts),frames:[frame.rect],labels:[{kind:'TEXT',text:'主控',x:48,y:110}],wires:[]};
 if(k==='place-component'){
  const info={project:'P',doc:'doc',operationId:a.operationId};
  if(a.mode==='inspect')return {...info,parts:structuredClone(parts)};
  if(probe){
   const job=stateGet('task74:bench').task;
   assert.equal(job.readback.place,a.operationId);assert(job.placements[a.operationId].inFlight);
  }
  const [,x,y]=a.args;
  const q={x,y,rotation:0,id:'p'+parts.length,ref:a.designator,name:device.name,supplierId:device.lcscId,componentUuid:device.uuid,mirror:false,locked:false};
  parts.push(q);return {...info,created:[q],createdId:q.id,state:'created',settled:true,...(probe&&parts.length===2?{labelSpread:{pass:false,error:'label-test'}}:{})};
 }
 throw Error(k);
},invoke:async k=>{
 inc(k);
 if(k==='eda.lib_Device.getByLcscIds')return [device];
 if(k==='eda.sys_FileManager.getDocumentSource')return JSON.stringify({doc,parts});
 throw Error(k);
}};
const session=designSession(()=>hub,async()=>[],async()=>[]);
await session.step({action:'resume',details:{taskId:'bench'}});
const items=Array.from({length:n},(_,i)=>({operationId:'batch-'+i,part:device.lcscId,intent:'电源去耦',designator:'C'+(i+1),x:120+i%10*100,y:240+Math.floor(i/10)*120,rotation:0}));
for(const key of Object.keys(counts))delete counts[key];
globalThis.saves770=0;
const profile=ver==='0.76.4'?fn=>fn():(await load('usage38')).profile770;
const st=performance.now();
const reply=await profile(()=>session.place({items}));
const ms=performance.now()-st;
assert(reply.pass&&reply.placed===n,JSON.stringify(reply));
assert.equal(counts.create,n);assert.equal(counts.inspect,n);assert.equal(counts['sheet-check'],n);assert.equal(counts['eda.lib_Device.getByLcscIds'],1);
assert.equal(new Set(parts.map(p=>p.ref)).size,n);
const bytes=x=>Buffer.byteLength(JSON.stringify(x));
const compact=ver==='0.76.4'?reply:(await load('assist763')).receipt770(reply,{items});
const measurement={ver,n,ms,saves:globalThis.saves770,counts:{...counts},bytes:bytes(compact),full:bytes(reply)};
if(probe&&ver!=='0.76.4'){
 assert.equal(compact.items[1].labelWarning,'label-test');
 assert.equal(globalThis.saves770,2*n+1);
 const duplicate=await session.place({items});
 assert.equal(counts.create,n);assert(duplicate.items.every(i=>i.alreadyApplied));
 const group=items.slice(0,3).map((p,i)=>({...p,operationId:'module-'+i,designator:'C'+(101+i),layoutGroup:'core1'}));
 const move=await session.place({items:group});
 assert(move.pass&&move.adjusted.length===3&&move.adjusted.every(a=>a.layoutGroup==='core1'));
 assert.equal(new Set(move.adjusted.map(v=>[v.to[0]-v.from[0],v.to[1]-v.from[1]].join())).size,1);
 assert.equal(counts.create,n+3);
 const again=await session.place({items:group});
 assert(again.pass&&again.items.every(v=>v.alreadyApplied));assert.equal(counts.create,n+3);
 console.log('PASS pending checkpoint before each write, same-group placement and idempotent replay');
}
console.log(JSON.stringify(measurement));
