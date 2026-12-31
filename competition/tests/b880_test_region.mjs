import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const pkg=resolve('build/AI布线助手-0.88.1');
const load=name=>import(pathToFileURL(join(pkg,'bridge/tools/lib/'+name+'.mjs')));
const dir=mkdtempSync(resolve('test880/region-'));
Object.assign(process.env,{LOCALAPPDATA:dir,APPDATA:dir,EDA_PET_NO_WINDOW:'1',EDA_PARTS_DIR:dir,EDA_ROUTER_NO_TASK:'1'});
const {pluginText,origin,policy}=await load('plugin');
const {readChapter,apiLookup42,handbookMatch}=await load('handbook');
const {designSession}=await load('design');
const {capabilities}=await load('manager');
assert(capabilities.includes('region'));
assert(readChapter('cli').includes('lceda-pro doc external'));
assert(readChapter('regions').includes('removeNoPour'));
assert.equal(handbookMatch({q:'禁止铺铜'}).chapter,'regions');
assert.equal(apiLookup42('PCB_PrimitiveRegion').total,7);
assert.equal(apiLookup42('eda.pcb_PrimitiveRegion.delete').items[0].access,'受控');
assert(apiLookup42('禁止铺铜').items.some(i=>i.values?.includes('NO_POURS = 7')));
assert(apiLookup42('NO_POURS').items.some(i=>i.name==='modify'));
assert.equal(apiLookup42('SCH_PrimitiveWire').items.some(i=>i.name==='create'),true);
assert.equal(apiLookup42('get').nextOffset,20);
assert.equal(apiLookup42('get',20).nextOffset,40);
assert.equal(apiLookup42().classes.length,184);
assert.equal(apiLookup42().enums.length,138);
console.log('PASS bundled CLI, rules, Chinese alias, class path, method, pagination');
let doc={uuid:'D',documentType:3},rev=1,writes=0,locked=false,failed=false,skip=false,other=false;
const row=(primitiveId,ruleType,regionName='无铜',primitiveLock=false)=>({primitiveId,ruleType,regionName,primitiveLock,layer:1,lineWidth:10,complexPolygon:{getSource:()=>[0,0,'L',100,0,100,100,0,100,0,0]}});
let list=[row('single',[7]),row('mix',[5,7,6]),row('L',[7],'锁',true),row('other',[6]),row('RF',[7],'AIRF38_1'),row('special',[7,9]),row('E',[7])];
const source=()=>JSON.stringify({rev,list});
const eda={
 dmt_SelectControl:{getCurrentDocumentInfo:()=>doc},sys_FileManager:{getDocumentSource:source},
 pcb_Layer:{getAllLayers:()=>[{id:1,locked}]},
 pcb_PrimitiveRegion:{getAll:()=>list,getAllPrimitiveId:()=>list.map(x=>x.primitiveId),
 delete(id){writes++;if(failed)return false;if(!skip)list=list.filter(x=>x.primitiveId!==id);if(other)list[0].regionName+='changed';return true},
 modify(id,patch){writes++;const r=list.find(x=>x.primitiveId===id);assert.deepEqual(Object.keys(patch),['ruleType']);Object.assign(r,patch);return r}}
};
const ctx={eda,setTimeout,clearTimeout};
vm.runInNewContext(pluginText('dist/index.js').replace('return __toCommonJS(index_exports);','globalThis.table=COMMANDS;return __toCommonJS(index_exports);'),ctx);
const invoke=ctx.table.region42;
const hub={
 async call(n,a={}){
  if(n==='current-doc')return doc;
  if(n==='current-project')return {uuid:'P'};
  if(n==='inspect-scene')return {parts:[],outline:{widthMm:20,heightMm:20}};
  if(n==='ping')return {extensionId:policy.uuid,version:origin.version,policyId:origin.policyId,commands:[...capabilities,...Object.keys(ctx.table)]};
  if(n==='region42')return invoke(a);
  throw Error('Unexpected call '+n);
 },
 async invoke(n){
  if(n==='eda.sys_FileManager.getDocumentSource')return source();
  throw Error('Unexpected invoke '+n);
 }
};
const session=designSession(()=>hub,async()=>['ok'],async()=>[]);
const go=(action,details={})=>session.step({action,details});
const preview=(id,op='removeNoPour')=>go('region',{doc:'D',op,id});
const apply=p=>go('region',{doc:p.doc,op:p.op,id:p.id,previewId:p.previewId,apply:true,reason:'离线模拟授权单个区域'});
try{
 const first=await go('region');assert.equal(first.count,7);
 assert.equal(first.regions[0].bounds.length,4);
 await assert.rejects(()=>preview('absent'),/不存在/);
 await assert.rejects(()=>preview('mix','deleteRegion'),/混合/);
 for(const id of ['L','RF','other','special'])await assert.rejects(()=>preview(id),/锁定|保护区|没有禁止|约束/);
 locked=true;await assert.rejects(()=>preview('mix'),/锁定/);locked=false;
 const pending=await preview('single');await assert.rejects(()=>apply(pending),/begin/);
 await go('begin',{mode:'modify',scope:'模拟取消禁铜',fixedRefs:[],protectedScope:'其他元件和区域',widthMm:20,heightMm:20,confirmedUuid:'P'});
 const p=await preview('mix');assert.equal(p.kind,'modify');assert.equal(JSON.stringify(p.afterRules),'[5,6]');
 await assert.rejects(()=>apply({...p,id:'single'}),/previewId/);
 rev++;await assert.rejects(()=>apply(p),/图纸已变/);
 const q=await preview('single');doc.uuid='B';
 await assert.rejects(()=>apply(q),/PCB/);doc.uuid='D';
 assert.equal(writes,0);
 const verified=await apply(await preview('mix'));assert(verified.verified);assert.equal(writes,1);
 assert.equal(JSON.stringify(list.find(x=>x.primitiveId==='mix').ruleType),'[5,6]');
 const one=await preview('single','deleteRegion');assert.equal(one.kind,'delete');
 assert((await apply(one)).verified);assert(!list.some(x=>x.primitiveId==='single'));
 await assert.rejects(()=>apply(one),/previewId/);
 assert.equal(writes,2);assert.equal(list.length,6);
 console.log('PASS connector + EEXT guarded deletion, mixed rules, retained neighbors, stale preview, wrong document/ID, locks, RF and unknown constraints');
 await go('cancel');
 await go('rework',{scope:'模拟续画保护',preserveExisting:true});
 const protectedDraft=await preview('E');
 await assert.rejects(()=>apply(protectedDraft),/续画保护/);
 await go('cancel');
 await go('rework',{scope:'仅解除模拟指定区域'});
 await assert.rejects(()=>apply(protectedDraft),/previewId/);
 list.push(row('new',[7,2]));
 const rr=await apply(await preview('new'));
 assert(rr.verified);assert.equal(JSON.stringify(rr.afterRules),'[2]');
 console.log('PASS rework on board without footprints, protected continuation, expired task rejected');
 const a={doc:'D',id:'E',op:'removeNoPour',key:'local'};
 const exec=()=>invoke({...a,apply:true});
 await invoke(a);rev++;await assert.rejects(exec,/变化/);assert.equal(writes,3);
 failed=true;await invoke(a);await assert.rejects(exec,/回执/);failed=false;
 skip=true;await invoke(a);await assert.rejects(exec,/回读/);skip=false;
 other=true;await invoke(a);await assert.rejects(exec,/其他区域/);
 console.log('PASS false/incorrect acknowledgment, concurrent changes, collateral change detected');
}finally{await go('cancel').catch(()=>{})}
