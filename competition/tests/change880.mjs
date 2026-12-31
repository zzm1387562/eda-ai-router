import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const temp=mkdtempSync(resolve('test880/change-'));
Object.assign(process.env,{APPDATA:temp,LOCALAPPDATA:temp,EDA_PARTS_DIR:temp,EDA_PET_NO_WINDOW:'1'});
const br=resolve('build/AI布线助手-0.88.1/bridge');
const load=f=>import(pathToFileURL(join(br,'tools/lib/'+f+'.mjs')));
const {pluginText,origin,policyId}=await load('plugin'),{allocate,edit,getLane}=await load('store760');
const {pending870}=await load('swap870'),{preferences,setPreferences,stateGet}=await load('parts');
const {scope}=await load('scope760'),{verifyRoute}=await load('store760');
const {desk870}=await import(pathToFileURL(join(br,'pet/desk870.mjs')));
const {skill870,interview870,protected870}=await load('mode870');
const src=pluginText('dist/index.js');
assert(src.includes(readFileSync('tests/device880.js','utf8').trim()));
const data=readFileSync('tests/device880.js','utf8');
const project=randomUUID(),ref='U1',pages=[{uuid:'schematic',documentType:1},{uuid:'pcb',documentType:3}];
let doc=0,fail=false,bad=false,drift=false,lost=false,check=0,writes=[];
const component=(i,index)=>({PrimitiveId:'id-'+i+'-'+index,Designator:index?'R2':ref,UniqueId:'link'+index,SupplierId:index?'C11':'C123',X:1,Y:2,Rotation:0,Footprint:{uuid:'f'},Symbol:i?undefined:{uuid:'s'},PrimitiveLock:false});
const parts=[0,1].map(i=>[component(i,0),component(i,1)]);
const net=()=>({components:{unit:{props:{Designator:ref},pinInfoMap:{1:{number:'1',net:'VDD'},2:{number:'2',net:'GND'}}}}});
const props=x=>Object.fromEntries(Object.keys(x).map(k=>['getState_'+k,()=>x[k]]));
const eda={
 sch_SelectControl:{getAllSelectedPrimitives_PrimitiveId:()=>['id-0-0']},
 dmt_Project:{getCurrentProjectInfo:()=>({uuid:project})},
 dmt_SelectControl:{getCurrentDocumentInfo:()=>pages[doc]},
 sch_PrimitiveComponent:{getAll:()=>parts[0].map(props)},pcb_PrimitiveComponent:{getAll:()=>parts[1].map(props)},
 pcb_Net:{getNetlist:net},sch_Netlist:{getNetlist:net},
 lib_Device:{getByLcscIds:code=>[{uuid:'chip',libraryUuid:'library',name:'PART',lcscId:code,symbolUuid:'s',footprintUuid:bad?'x':'f'}]},
 sys_DeviceStandardization:{applyDevices:([input],opts)=>{
   const item=parts[doc][0];assert.equal(input.primitiveIds.length,1);assert.equal(input.primitiveIds[0],item.PrimitiveId);
   assert(opts.keepFootprint&&opts.keepSymbol&&opts.keepDesignator&&!opts.allPages);
   writes.push(doc);
   if(doc===1&&fail)throw Error('模拟断电');
   const fromSupplierId=item.SupplierId;item.SupplierId=input.target.supplierId;
   if(doc===0&&drift)parts[0][1].Y+=1;
   if(doc===1&&lost)throw Error('模拟丢失回执');
   return {summary:{applied:1,total:1},applied:[{devices:[{primitiveId:item.PrimitiveId,designator:ref,fromSupplierId}],toSupplierId:item.SupplierId,toDeviceUuid:'chip'}]};
 }}
};
const device=vm.runInNewContext('('+data+')',{eda});
const hub={
 async call(n,a){
   if(n==='ping')return {version:origin.version,policyId,extensionId:JSON.parse(pluginText('extension.json')).uuid,commands:'project-operation board-acceptance quality-check manual-segment coach diagnose schematic-tools edit-scan sheet-check refill inspect-scene pcb-audit placement-check antenna-keepout spread-labels device870'.split(' ')};
   if(n==='current-doc')return pages[doc];
   if(n==='current-project')return {uuid:project};
   if(n==='project-tree')return {project,boards:[{schematic:{page:[pages[0]]},pcb:pages[1]}]};
   if(n==='device870'){
    const ctx=scope();
    assert.throws(()=>verifyRoute(null,n,a));
    const auth=verifyRoute({id:ctx.row.id,ticket:ctx.ticket},n,a);
    assert.equal(auth.project,project);
    return JSON.parse(JSON.stringify(await device(JSON.parse(JSON.stringify(a)))));
   }
   throw Error(n);
 },
 async invoke(n,a){
  if(n.endsWith('getByLcscIds'))return eda.lib_Device.getByLcscIds(...a);
  if(n.endsWith('lib_Device.search'))return [{lcscId:'C888'}];
  if(n.endsWith('openDocument')){doc=pages.findIndex(x=>x.uuid===a[0]);assert(doc>=0);return}
  if(n.endsWith('Drc.check')){check++;return []}
  throw Error(n);
 }
};
const lane=allocate({name:'sample',requestKey:randomUUID(),action:'attach',windowId:'local',confirmedUuid:project},'Codex');
edit(lane.id,r=>Object.assign(r,{ready:true,project,win:'local',pet870:{platform:'codex',mode:'continue',rev:1}}));
const send=a=>desk870(hub,lane.id,project,a,()=>assert.fail('unexpected AI'));
const args={op:'plan',ref,model:'C888'};
const commit=token=>send({op:'commit',confirm:true,backup:'sample copy',token});
await assert.rejects(send({...args,ref:'U9'}),/选中/);
assert((await send({op:'plan',model:'PART'})).allowed);
assert((await send({op:'plan'})).allowed);
await assert.rejects(send({op:'plan',model:'WRONG'}),/未找到/);
console.log('PASS single selection, specified model, automatic choice and rejection of mismatched model');
bad=true;const blocked=await send(args);assert(!blocked.allowed);await assert.rejects(commit(blocked.token));bad=false;
let t=await send(args);assert(t.allowed);
await assert.rejects(send({op:'commit',token:t.token,confirm:false}),/确认/);
parts[0][1].X++;await assert.rejects(commit(t.token),/预览已变化/);parts[0][1].X--;
assert.equal(writes.length,0);
t=await send(args);
const out=await commit(t.token);assert.match(out.summary,/两轮/);assert.deepEqual(writes,[0,1]);assert.equal(check,4);assert(!pending870(project));await assert.rejects(commit(t.token));
console.log('PASS device change exact IDs in both pages, preview drift, confirmation, incompatible footprint, two DRC rounds and duplicate prevention');
const restore=()=>{for(const i of [0,1])parts[i]=[component(i,0),component(i,1)];writes=[]};
restore();fail=true;t=await send(args);await assert.rejects(commit(t.token),/pcb-pending/);
assert(pending870(project));await assert.rejects(commit(t.token));await assert.rejects(send(args));await assert.rejects(send({op:'audit'}));
assert.deepEqual(writes,[0,1]);restore();await send({op:'audit'});assert(!pending870(project));
fail=false;drift=true;t=await send(args);await assert.rejects(commit(t.token));assert.deepEqual(writes,[0]);
restore();drift=false;await send({op:'audit'});
lost=true;t=await send(args);await assert.rejects(commit(t.token));await send({op:'audit'});assert.deepEqual(writes,[0,1]);assert(!pending870(project));
console.log('PASS partial swap, untouched-neighbor drift and missing receipt recovered by readback without replay');
assert(!preferences().interview);setPreferences({interview:true});setPreferences({layers:4});assert(preferences().interview);
assert(pluginText('iframe/settings.html').includes('interview870'));
const form=interview870(),key=randomUUID();
assert.throws(()=>form.gate(key),/详询/);const answers=Object.fromEntries(Object.keys(form.form().questions).map(k=>[k,'user-choice']));
assert(form.form({requestKey:key,answers,confirmed:true}).ok);assert(form.gate(key).ok);
assert.throws(()=>form.gate(randomUUID()));
assert(skill870(false).chapters.includes('原理图接线与标签'));assert(!skill870(true).chapters.includes('原理图接线与标签'));
const orig={preserveExisting:false};protected870('rework',orig);assert(orig.preserveExisting);
console.log('PASS persistent interview option, scope-specific answers and page-specific continuation skills');
