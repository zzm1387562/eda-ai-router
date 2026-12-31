import {strict as assert} from 'node:assert';
import vm from 'node:vm';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
process.env.EDA_PARTS_DIR=mkdtempSync(join(tmpdir(),'pcb762-'));
const bridge=resolve('build/AI布线助手-0.88.1/bridge');
const load=f=>import(pathToFileURL(join(bridge,'tools/lib/'+f+'.mjs')));
const {pluginText,origin,policy}=await load('plugin');
const {capabilities}=await load('manager');
const box={eda:{},setTimeout,clearTimeout};
vm.runInNewContext(pluginText('dist/index.js').replace('return __toCommonJS(index_exports);','globalThis.h={table:COMMANDS,fitCap762,occupied39,capPair762,wave762,measureFill762,fitStats762,paths40,rank39};return __toCommonJS(index_exports);'),box);
const {table,fitCap762,occupied39,capPair762,wave762,measureFill762,fitStats762}=box.h;
const pad=(x,number)=>({number,x,y:200,net:'VDD',width:12,height:12,rotation:0,layer:1});
const p={id:'c',ref:'C1',pins:[pad(500,'1'),{...pad(520,'2'),net:'GND'}],x:510,y:200,rotation:0,layer:1,body39:[490,180,540,220],full39:[490,180,540,220]};
const target={id:'u',ref:'U1',pins:[pad(0,'8')],x:0,y:200,rotation:0,layer:1,body39:[-30,160,30,230]};
const a={caps:{C1:{target:'U1',pin:'8',pad:'1',role:'去耦',maxMm:3}}},u=occupied39(p,a);
const models=[u,occupied39(target,a)];
const fit=legal=>fitCap762(models,a,{id:'c',x:p.x,y:p.y,rotation:0},p,u,legal,Date.now()+200);
const near=fit(q=>q.p.x>=60);
assert(near&&near.q.p.x>=60&&near.q.p.x<120&&near.q.p.y===200);
assert(capPair762(models,a,near.q.p).mm<3);
assert(!fit(()=>false));assert.equal(p.x,510);
assert(fitStats762({parts:[p,target]},a).bad.length);
target.pins[0].net='VSS';assert(!fit(()=>true));target.pins[0].net='VDD';
const wave=wave762([[0,0],[25,25],[50,25],[75,50],[100,50],[125,75],[150,75]],8);
assert(wave.alternations>=3&&wave.penalty>100);
assert.equal(wave762([[0,0],[20,20],[80,20]],8).penalty,0);
assert(wave762([[0,0],[30,0],[20,0],[80,0]],8).back);
const bounds=[0,0,100,100];
const copper=measureFill762([{boundsMil:bounds,rings:[[[0,0],[100,0],[100,100],[0,100]],[[10,10],[30,10],[30,30],[10,30]]]}],bounds);
assert(copper.measured&&copper.ratio===.96);
assert(!measureFill762([],bounds).measured);
console.log('PASS physical placement by matching pads, legal alternatives, no crossing nets, wave metric and copper holes');
registerHooks({load(url,c,next){let v=next(url,c);if(!url.endsWith('/lib/design.mjs'))return v;return {...v,source:String(v.source).replace('return {isStale760:',"return {seed762:(j,sc)=>{job=j;claimWriter(owner);job.pose=anchors(sc);},test762:{option762,loadPaths762,size40,loadAudit762,copperPlan762,netRuleViolations,classifyNet91,withNetRuleWidth,audit762},isStale760:")}}});
const {designSession}=await load('design');
const nets=['3V3','VOUT','GND','N1','USB_DP','VREF','VIN_EN'];
const sc={mode:'pcb',document:{uuid:'D',documentType:3,projectUuid:'P'},parts:[{ref:'U1',id:'U',x:450,y:450,rotation:0,layer:1,pins:nets.map((net,i)=>({net,x:410+10*i,y:450,number:''+(i+1)}))}],freePads:[],wires:[],vias:[],pours:[],outline:{boundsMil:[0,0,1000,800]},stack43:{verified:true,sourceDiff:false,layers:[1,15,17,2].map(id=>({id,writable:true,locked:false}))}};
const hub={call:async(n,a)=>{
 if(n==='ping')return {version:origin.version,extensionId:policy.uuid,policyId:origin.policyId,commands:[...capabilities,...Object.keys(table)]};
 if(n==='current-project')return {uuid:'P'};
 if(n==='current-doc')return sc.document;
 if(n==='inspect-scene')return structuredClone(sc);
 if(n==='scene')return {...structuredClone(sc),parts:sc.parts.map(p=>({...p,pins:[]}))};
 if(n==='manual-segment'&&a.checkOnly)return {safe:true,width:a.width};
 if(n==='board-routing')return {readyForReview:true,ratlines:[]};
 if(n==='board-copper'){
  assert.equal(a.action,'pour');assert(!sc.pours.some(v=>v.layer===a.layer));
  const id='pour-'+a.layer;
  sc.pours.push({...a,id,filled:true,copper762:{measured:true,ratio:.8,spanX:.97,spanY:.97}});return {id};
 }
 throw Error(n);
},invoke:async p=>{if(p==='eda.sys_FileManager.getDocumentSource')return JSON.stringify(sc);throw Error(p)}};
const design=designSession(()=>hub,async()=>['valid'],async()=>[]);
const action=(action,details={})=>design.step({action,details});
const {option762,loadPaths762,size40,copperPlan762,withNetRuleWidth,classifyNet91,audit762}=design.test762;
const job={id:'t762',project:'P',mode:'new',scope:'四层稳压板输出1500mA',layout:'D',sources:[],writes:0,baselines:{},decisions:[{id:'d',domain:'power',targets:['VOUT','GND','3V3']},{id:'p',domain:'process',process:{layers:4,widthMil:5,holeMil:10,ringMil:5,clearanceMil:6,edgeMil:8},targets:['BOARD']}],fabricationLayers:4,quality:{returnPlan:{net:'GND',layer:15,mode:'pour'},clearanceMil:6,edgeMil:8},rounds:[],searches:[],placements:{},fixedRefs:[],refs:{}};
const opt=(designator,intent='',userRequest762='',name='')=>option762({...job,userRequest762},{designator,intent},{name});
assert(opt('SW1','复位按钮'));assert(opt('J2','备用引出'));assert(opt('P4','','','Pin Header 2x5'));
assert(opt('LED1','绿灯'));assert(opt('TP1'));assert(opt('SW1','','不要按键'));
assert(!opt('SW1','','需要一个复位按键'));assert(!opt('J1','','USB供电','USB Type C'));assert(!opt('C5','稳压器去耦'));assert(!opt('K1','','','Relay'));
assert(!option762({...job,mode:'edit'},{designator:'SW1'},{}));
console.log('PASS actual function vs reference design, manual inclusions/exclusions, necessary items, existing board');
design.seed762(job,sc);
const path={currentA:1.5,nets:['VOUT','GND'],copperOz:1,innerCopperOz:1,riseC:10};
assert.throws(()=>loadPaths762(job,[path,path],new Set(nets)),/汇总/);
for(const net of ['USB_DP','VREF','MISSING'])assert.throws(()=>loadPaths762(job,[{...path,nets:[net]}],new Set(nets)));
assert.equal(size40(path).min,36);
assert(size40({...path,copperOz:.5},15).min>=36);
assert(size40({...path,maxDropMv:20,lengthMm:50,resistivityOhmMm2M:.019}).min>36);
assert.notEqual(classifyNet91('VIN_EN').class,'power');
const rules=powerPaths=>action('netRules',{applyEda:false,powerPaths});
assert((await rules([{...path,nets:['VOUT']}])).loadIssues.length);
const result=await rules([path]);
assert.deepEqual(result.loadIssues,[]);
for(const net of path.nets){
 assert.equal(withNetRuleWidth(job,{net,layer:1}).width,36);
 assert.throws(()=>withNetRuleWidth(job,{net,layer:1,width:8}),/低于/);
}
assert.equal(withNetRuleWidth(job,{net:'N1'}).width,8);
assert.throws(()=>withNetRuleWidth(job,{net:'N1',layer:1,width:6}),/低于/);
await assert.rejects(action('netRules',{nets:{GND:false},applyEda:false}),/停用/);
console.log('PASS real netRules, 1.5 A feed and return, normal widths, drop, protected nets, downgrade guard');
assert.throws(()=>copperPlan762(sc),/主电源/);
assert.throws(()=>copperPlan762(sc,{powerNet:'GND'}),/主电源/);
assert.throws(()=>copperPlan762(sc,{powerNet:'VIN_EN'}),/主电源/);
assert.throws(()=>copperPlan762({...sc,stack43:{...sc.stack43,sourceDiff:true}}),/stackup/);
const x={doc:'D',phase:'inner',powerNet:'VOUT',bottomNet:'3V3'};
const plan=o=>action('copperPlan',o);
job.userRequest762='四层板 1.5A 底层铺电源';
assert.equal((await plan({doc:'D',powerNet:'VOUT'})).config.bottomNet,'VOUT');
await assert.rejects(plan({...x,bottomNet:'GND'}),/已要求底层电源/);
job.userRequest762='底层覆铜铺3.3V';
await assert.rejects(plan({...x,bottomNet:'VOUT'}),/底层要求/);
assert.equal((await plan(x)).config.bottomNet,'3V3');
delete job.userRequest762;
const write=async o=>plan({...o,apply:true,previewId:(await plan(o)).previewId});
assert.deepEqual((await plan(x)).missing,[15,17]);assert.equal(sc.pours.length,0);
await assert.rejects(plan({...x,apply:true,previewId:'bad'}),/重新预览/);
await assert.rejects(write({...x,phase:'outer'}),/先核实/);
await assert.rejects(action('pour',{doc:'D',layer:17,net:'GND'}),/主电源|层用途/);
const inner=await write(x);
assert.equal(inner.pass,false);assert.equal(inner.applied.length,2);
const trace={doc:'D',layer:1,net:'VOUT',x1:450,y1:450,x2:530,y2:450};
assert.equal((await action('tracecheck',trace)).width,36);
await assert.rejects(action('tracecheck',{...trace,width:10}),/低于/);
await assert.rejects(action('tracecheck',{...trace,layer:17}),/内层保留/);
assert(!(await action('routing',{full:true})).readyForReview);
job.preserveExisting=true;
await assert.rejects(write({doc:'D',phase:'outer'}),/保留模式/);
const outer=await write({doc:'D',phase:'outer',missingOnly:true});
assert(outer.pass);assert.deepEqual(outer.rows.map(v=>v.net),['GND','GND','VOUT','3V3']);
assert.equal((await write({doc:'D',phase:'all'})).applied.length,0);
assert.deepEqual(audit762(job,sc),[]);
assert((await action('routing',{full:true})).readyForReview);
sc.pours[1].copper762.ratio=.01;assert(!copperPlan762(sc,{},job.copper762).pass);
await assert.rejects(write(x),/禁止批量/);
sc.pours[1].net='GND';assert.equal(copperPlan762(sc,{},job.copper762).rows[2].state,'conflict');
assert.equal(sc.pours.length,4);design.close();
const {allocate,edit,retire762,getLane,lanes}=await load('store760');
const old=allocate({name:'早期已结束工程',requestKey:'ticket-abcd-762',action:'new'},'Codex');
const busy=allocate({name:'仍有断点的工程',requestKey:'ticket-xyz-762',action:'new'},'DeepSeek');
edit(old.id,r=>{r.stage='已完成';r.task=null});
edit(busy.id,r=>{r.stage='已取消';r.task='unfinished'});
assert.deepEqual(retire762(),[old.id]);
assert(getLane(old.id).closed&&!getLane(busy.id).closed&&lanes().length===1);
assert.deepEqual(retire762(),[]);
console.log('PASS old completed records retired, separate pending record kept, repeated cleanup safe');
console.log('PASS copperPlan staged writes, stale preview, physical stack IDs, power selection, configurable bottom, real fill audit and idempotence');


edit(busy.id,r=>{r.task=null});assert.deepEqual(retire762(),[busy.id]);
const {guide763,slots763}=await load('assist763');
const prompt='用 ESP32-S3 做定位器，USB供电，不需要引出引脚，不需要复位按钮。';
const features=guide763({userRequest:prompt,layers:4});
assert(features.official[0].includes('esp32-s3/'));assert(!features.chapters.includes('rf'));
for(const [r,i,n] of [['P1','串口调试引出',''],['J1','连接GPIO到外部',''],['H1','连接','HDR-TH_2P'],['U8','排针','PinHeader'],['JP9','供电',''],['SW1','EN按键','']])assert(opt(r,i,prompt,n));
assert(!opt('J5','供电',prompt,'USB Type-C'));assert(!opt('R1','EN复位上拉',prompt,'resistor'));
assert(!opt('J7','串口引出','引出串口到排针','Pin Header'));
assert(opt('J3','GPIO引出','USB供电，查开发板参考原理图','HDR-TH'));
assert(opt('J4','扩展接口','不要排针，USB供电','Pin Header'));
assert(!opt('J9','USB供电','USB 供电，不要排针','USB-C'));
const slotItems=[{operationId:'fixed',designator:'U1',x:300,y:300},{operationId:'move',designator:'C2',x:305,y:300},{operationId:'free',designator:'C3',x:600,y:300}];
const adjusted=slots763({parts:[],labels:[],wires:[]},[{rect:[0,0,800,700],tx:8,ty:10,title:'测试'}],{mode:'new',fixedRefs:['U1']},slotItems,[[],[],[]],true);
assert.equal(adjusted.length,1);assert.equal(adjusted[0].operationId,'move');
console.log('PASS ESP32 original scope, requested USB only, extra pins, explicit header, same-zone slots');
const catalog=[['R5','C25804','0603WAF1002T5E'],['C7','C15849','CL10A105KB8NNNC'],['C8','C109314','CC0805MKX5R6BB226'],['C9','C5254810','CSA0805X7R104K500KT'],['L2','C142358','FHW0603UC047JST'],['C10','C19103847','HGC0805R5106K250NSLJ'],['C11','C5254810','CSA0805X7R104K500KT'],['D1','C1234','DIODE'],['C14','C12345','POLAR'],['C15','C5254810','CSA0805X7R104K500KT']];
const ps=catalog.map(([ref,code],i)=>({id:'p'+i,x:i*110+120,y:400,rotation:90,mirror:false,ref,name:'={Value}',supplierId:code,angleSource:'conflict',fileAngle:270,angleConflict:true,pins761:['1','2'].map((number,j)=>({number,name:number,x:i*110+120,y:380+j*40,nc:false}))}));
const rows=Object.fromEntries(ps.map((p,i)=>['sim'+i,{operationId:'sim'+i,project:'P',doc:'S',primitiveId:p.id,part:{code:p.supplierId,name:catalog[i][2]},x:p.x,y:p.y,rotation:270,ref:p.ref,designator:p.ref,observed:p,state:'conflict',settled761:true,isolated:true,inFlight:false}]));
const sim={...job,id:'angle-tests',placements:rows,preserveExisting:true,readback:null,writes:0,rounds:[]};
const page={document:{uuid:'S',documentType:1},parts:ps.map(p=>({...p,pins:structuredClone(p.pins761)})),wires:[]};
let inspectCount=0;
const angleHub={call:async(n,a)=>{
 if(n==='current-doc')return page.document;
 if(n==='place-component'){assert.equal(a.mode,'inspect');inspectCount++;return{project:'P',doc:'S',operationId:a.operationId,operationState:'done',parts:structuredClone(ps)}}
 if(n==='inspect-scene')return structuredClone(page);
 if(n==='current-project'||n==='ping')return hub.call(n,a);throw Error(n)
},invoke:async n=>{
 if(n==='eda.sys_FileManager.getDocumentSource')return JSON.stringify(page);
 if(n==='eda.sch_Netlist.getNetlist')return {components:Object.fromEntries(ps.map(p=>[p.id,{props:{Designator:p.ref},pinInfoMap:p.pins761.map(k=>({...k,net:p.ref==='C15'?'GND':''}))}]))};
 throw Error(n)
}};
const angleSession=designSession(()=>angleHub);angleSession.seed762(sim,page);
const recheck=()=>angleSession.step({action:'placementRecovery',details:{op:'recheckAngles',doc:'S'}});
// Additional tests use the production action dispatcher with synthetic read-only EDA responses.
const saved764=structuredClone(sim);
const oldCall764=angleHub.call,oldInvoke764=angleHub.invoke;
let reads764=0,scenes764=0,extra764=[],planCalls764=0;
angleHub.call=async(n,a)=>{
 if(n==='inspect-scene')scenes764++;
 if(n==='schematic-tools'){
  if(a.op==='pinmap')return {doc:'S',pins:page.parts.flatMap(p=>p.pins.map(k=>[p.ref+'.'+k.number,k.name,k.x,k.y]))};
  if(a.op==='complete'){planCalls764++;return {items:[],blocked:[]}}
 }
 return oldCall764(n,a)
};
angleHub.invoke=async n=>{
 const data=await oldInvoke764(n);
 if(n==='eda.sch_Netlist.getNetlist'){reads764++;for(const p of extra764)data.components[p.props.Designator]=p}
 return data;
};
const step764=(action,details={})=>angleSession.step({action,details:{doc:'S',...details}});
const plan764=()=>step764('netplan',{nets:{LOCAL:page.parts.flatMap(p=>p.pins.map(k=>p.ref+'.'+k.number))}});
const wire764=()=>step764('schwire',{complete:true,preview:true});
const reset764=()=>{for(const k of Object.keys(sim))delete sim[k];Object.assign(sim,structuredClone(saved764),{writes:0,plans:{},plan:null,sources:[],rounds:[],required:1});extra764=[]};
reset764();
for(let i=7;i<10;i++)delete sim.placements['sim'+i];
sim.placements.sim0.rotation=90; // opposite reporting order
assert.equal((await plan764()).netCount,1);
assert.equal(reads764,1);assert.equal(scenes764,1);
assert.equal(sim.writes,7);
assert((await wire764()).preview);
page.parts[0].pins[0].y+=5;
await assert.rejects(wire764(),/引脚/);page.parts[0].pins[0].y-=5;
reset764();
for(const r of Object.values(sim.placements))r.doc='other';
const other=sim.placements.sim0;other.designator='C77';other.ref='C77';other.observed.ref='C77';
sim.placements={one:other};
extra764=[{props:{Designator:'C77'},pinInfoMap:[{number:'1',net:''},{number:'2',net:''}]}];
await plan764();assert((await wire764()).preview);
extra764[0].pinInfoMap[0].net='LOCAL';await assert.rejects(wire764(),/无连接/);
extra764=[];await assert.rejects(wire764(),/无连接/);
await assert.rejects(step764('schwire',{wires:[]}),/placementRecovery/);
await assert.rejects(step764('finish'),/placementRecovery/);
other.inFlight=true;await assert.rejects(plan764(),/placementRecovery/);
reset764();
await assert.rejects(plan764(),/placementRecovery/);
assert.equal(sim.writes,7);assert.equal(planCalls764,2);
reset764();
console.log('PASS GPT angle reversal in both orders, automatic pre-plan recovery, one scene + netlist, pin drift, isolated clean page, cross-net and in-flight barriers');

const realInvoke770=angleHub.invoke;
let snapshots770=0;
angleHub.invoke=async n=>{
 const v=await realInvoke770(n);
 if(n==='eda.sys_FileManager.getDocumentSource'&&++snapshots770===2)return JSON.stringify({...page,changed:true});
 return v;
};
await assert.rejects(recheck(),/图纸已变化/);
assert.equal(sim.writes,0);assert.equal(sim.placements.sim0.state,'conflict');
reset764();
angleHub.invoke=async n=>{
 const v=await realInvoke770(n);
 if(n==='eda.sch_Netlist.getNetlist')delete v.components.p0;
 return v;
};
const missing770=await recheck();
assert(!missing770.resolved.includes('R5')&&missing770.pending===4&&!missing770.changedCanvas);
angleHub.invoke=realInvoke770;reset764();
console.log('PASS edited page during angle review and missing netlist component remain blocked');
const resolved=await recheck();
assert.deepEqual(resolved.resolved,catalog.slice(0,7).map(a=>a[0]),JSON.stringify(resolved).slice(0,470));
assert.equal(resolved.pending,3);assert.equal(resolved.changedCanvas,false);
assert.equal((await recheck()).resolved.length,0);assert.equal(sim.writes,7);
ps[1].pins761.reverse();ps[0].pins761[0].name='other';
assert.equal((await angleSession.step({action:'status'})).placementRecovery.pending,5);
angleSession.close();
console.log('PASS seven 90/270 two-pin conflicts resolved in simulation, zero editor writes, polarized, prewired, name or order mismatch rejected');
const finalDoc={...sc,pours:[],stack43:undefined,active:[1,2]};
let error=true,counts={};
const finalHub={call:async(n,a)=>{
 counts[n]=(counts[n]||0)+1;
 if(n==='quality-check')return {pass:true,earned:95,possible:100,scores:{},notes:[]};
 if(n==='pcb-audit')return {pass:true};
 if(n==='board-acceptance')return {unrouted:0,footprints:1,outline:{widthMm:20,heightMm:20}};
 if(n==='inspect-scene'||n==='scene')return finalDoc;
 return hub.call(n,a)
},invoke:async n=>{
 if(n==='eda.sys_FileManager.getDocumentSource')return JSON.stringify(finalDoc);
 if(n==='eda.pcb_Net.getNetlist')return {components:{U:{props:{Designator:'U1'},pinInfoMap:{1:{number:'1',net:'GND'}}}}};
 if(n==='eda.pcb_Drc.check'){counts.drc=(counts.drc||0)+1;return error?[{severity:'error'}]:[]}
 throw Error(n)
}};
const fj={...job,id:'final-check',mode:'rework',placements:{},required:1,writes:1,rounds:[],wiring:[{part:'U1'}],decisions:[],routingSupported:true,widthMm:20,heightMm:20};
const endSession=designSession(()=>finalHub);endSession.seed762(fj,finalDoc);
const finish=()=>endSession.step({action:'finish',details:{proofs:{},checks:{requirements:'scope',wiring:'nets',footprints:'U1',layout:'outline',routing:'zero'}}});
await assert.rejects(finish(),/未通过集中验收/);
counts={};error=false;
let phase850=0;
const saveInvoke850=finalHub.invoke;
finalHub.invoke=async n=>{
 if(n==='eda.pcb_Drc.check'&&++phase850===2)return [{severity:'error'}];
 return saveInvoke850(n);
};
await assert.rejects(finish(),/未通过集中验收/);
assert.equal(fj.finished,undefined);assert.equal(fj.rounds.length,0);
counts={};phase850=0;
finalHub.invoke=async n=>{
 if(n==='eda.pcb_Net.getNetlist'&&++phase850===2)return {components:{U:{props:{Designator:'U1'},pinInfoMap:{1:{number:'1',net:'CHANGED'}}}}};
 return saveInvoke850(n);
};
await assert.rejects(finish(),/两轮之间/);
assert.equal(fj.rounds.length,0);assert(!fj.finished);
finalHub.invoke=saveInvoke850;counts={};
fj.wiring=[];fj.originalRefs850=['UNKNOWN'];
await assert.rejects(finish(),/未核实的位号/);
fj.originalRefs850=['U1'];counts={};
const finished=await finish();
assert.equal(finished.receipt.roundEvidence.length,2);
assert.equal((await load('pilot850')).recent850().length,1);
assert(finished.finished&&finished.receipt.combined&&finished.receipt.reviews===2);
assert.equal(counts.drc,2);assert.equal(counts['inspect-scene'],2);assert.equal(counts['board-acceptance'],2);
assert((await finish()).finished);assert.equal(counts.drc,2);endSession.close();
console.log('PASS finish runs two DRCs, two scenes and two acceptances, fails closed on errors, no repeated write');
