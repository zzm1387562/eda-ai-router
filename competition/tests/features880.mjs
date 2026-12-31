import {strict as assert} from 'node:assert';
import {spawnSync} from 'node:child_process';
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import vm from 'node:vm';
const dir=mkdtempSync(resolve('test880/features-'));
Object.assign(process.env,{LOCALAPPDATA:dir,APPDATA:dir,EDA_PARTS_DIR:dir,TEMP:dir,TMP:dir,EDA_PET_NO_WINDOW:'1',EDA_ROUTER_NO_TASK:'1'});
const bridge=resolve('build/AI布线助手-0.88.1/bridge'),load=f=>import(pathToFileURL(join(bridge,'tools/lib',f+'.mjs')));
const {pluginText,origin,policy}=await load('plugin'),{stateSet,preferences,setPreferences}=await load('parts');
const {brief850,pinReview850,impact850,checkReport850}=await load('engineering850');
const {wireScore850,alternatives850,detour850}=await load('pcb850');
const {cycle850,confirmCycle850}=await load('pilot850');
const {capabilities}=await load('manager');
const {readChapter}=await load('handbook');
const html=pluginText('iframe/settings.html');
assert(!/reviews|复查轮数/.test(html));
assert(html.includes('references')&&html.includes('layers')&&html.includes('safetyKeys'));
for(const [,code] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(code);
assert(readChapter('pilot850').includes('schLayout'));
stateSet('design-defaults',{reviews:9,reviews763:1,layers:6,references763:5});
assert.equal(preferences().reviews,2);
const prefs=setPreferences({reviews:4,reviews763:10,safety:{manualChanges:false}});
assert.deepEqual([prefs.reviews,prefs.layers,prefs.references,prefs.safety.manualChanges],[2,6,5,false]);
const cmd=spawnSync(process.execPath,[join(bridge,'pet/commands.mjs'),'board-save','3','8','4','11111110'],{encoding:'utf8',windowsHide:true});
assert.equal(cmd.status,0,cmd.stderr);assert.deepEqual(JSON.parse(cmd.stdout),{interview:false,references:3,reviews:2,layers:4,flags:'11111110'});
assert(!readFileSync(join(bridge,'pet/RouterPet.exe')).includes(Buffer.from('复查轮数','utf16le')));
console.log('PASS settings UI, pet CLI and persisted legacy values, two passes invariant');
const req=brief850('ESP32-S3 主控，GNSS，参考最小系统，不要排针，50mm 板框，USB接口');
assert.equal(req.excluded[0],'不要排针');assert.equal(req.checks.length,3);
const expected={'U1.1':'IO','U2.1':'IO','C1.1':'VCC','C2.1':'VCC','R1.1':null};
const specs=[{pin:'U1.1',role:'out',voh:2.4,vol:.3,maxV:3.3},{pin:'U2.1',role:'in',vih:2,vil:.8,maxV:3.6},{pin:'C1.1',role:'supply',minV:3.2,maxV:3.4},{pin:'C2.1',role:'load',minV:3,maxV:3.6}].map(x=>({...x,source:'synthetic'}));
assert.equal(pinReview850(expected,specs).state,'checked');
const bad=structuredClone(specs);bad[0].maxV=5;bad[2].minV=2.6;bad.push({pin:'R1.1',role:'load',required:true});
assert.equal(pinReview850(expected,bad).issueCount,3);
assert.equal(pinReview850(expected,[{pin:'U1.1',role:'out'}]).state,'incomplete');
assert.throws(()=>pinReview850(expected,[...specs,specs[0]]));
console.log('PASS original requests, source coverage, overvoltage, NC, supply range, duplicate pins');
const sc={mode:'pcb',document:{uuid:'B',projectUuid:'P',documentType:3},active:[1,2],outline:{boundsMil:[0,0,1100,800]},
 parts:[['U1',100,400,'GPIO'],['U2',900,400,'GPIO'],['J1',500,410,'ALT']].map(([ref,x,y,net])=>({id:ref,ref,x,y,layer:1,rotation:0,pins:[{number:'1',net,x,y,width:35,height:35}]})),
 freePads:[],vias:[],wires:[],pours:[]};
const changed=impact850(sc,{refs:['U1'],pinMap:[{from:'U1.1',to:'U9.4'}]},{fixedRefs:['U1']});
assert.deepEqual(changed.frozen,['U1']);assert.equal(changed.reviewCount,1);assert.equal(changed.peerCount,1);
assert.throws(()=>impact850(sc,{refs:['U5']},{}));
const seed=sc.parts.map(({id,x,y,rotation})=>({id,x,y,rotation}));
const job={mode:'new',id:'sim',scope:'实验',rounds:[],fixedRefs:['U1'],placements:{},sources:[],writes:0,required:2,project:'P',baselines:{},decisions:[],studies:[],searches:[],widthMm:28,heightMm:21};
const variants=alternatives850(sc,seed,job,{});
assert.equal(variants.length,2);
for(const v of variants){
 assert(v[0].x===100&&v[2].x===500&&v[1].x<900);
 assert(wireScore850(sc,v,job).cost<wireScore850(sc,seed,job).cost);
}
assert(!alternatives850(sc,seed,{...job,preserveExisting:true},{}).length);
assert(!alternatives850({...sc,wires:[{}]},seed,job,{}).length);
const hist={};confirmCycle850(hist,{moves:seed,doc:'B'},sc,{percent:95});assert.throws(()=>cycle850(hist,{id:'B'},{moves:seed,report:{percent:92}}));
const a={net:'GPIO',layer:1,width:8,detour:{from:'U1.1',to:'U2.1',pitchMil:10}};
const route=detour850(sc,a,{clearanceMil:6,edgeMil:10});
assert(route.lengthMil>800&&route.lengthMil<1000);
assert(route.segments.every(w=>w.x1===w.x2||w.y1===w.y2||Math.abs(w.x1-w.x2)===Math.abs(w.y1-w.y2)));
assert(route.segments.some(w=>w.y1<375||w.y1>445));
assert.throws(()=>detour850(sc,{...a,detour:{...a.detour,to:'J1.1'}},{}));
const split=checkReport850({...job,netRules:{N:{net:'N',pair:'P',skewMaxMil:10},V:{net:'V',class:'power',currentA:1}}},{...sc,wires:[{net:'N',x1:0,x2:50,y1:0,y2:0},{net:'P',x1:0,x2:70,y1:0,y2:0}]},[],r=>r.pair);
assert.equal(split.alertCount,1);assert.equal(split.domains.length,1);
console.log('PASS weighted placement, locks, loop guard, A* bypass, power and pair diagnostics, local change impact');
registerHooks({load(url,c,next){
 const v=next(url,c);
 if(!url.endsWith('/lib/design.mjs'))return v;
 return {...v,source:String(v.source).replace('return {isStale760:',"return {seed850:(j,sc)=>{job=j;claimWriter(owner);job.pose=anchors(sc)},isStale760:")};
}});
const {designSession}=await load('design');
const frame={title:'核心',tx:48,ty:110,rect:[40,100,1130,800]};
const sheet={mode:'sch',document:{uuid:'S',documentType:1,projectUuid:'P'},frames:[frame.rect],labels:[{kind:'TEXT',x:48,y:110,text:'核心'}],wires:[],parts:[]};
let current=sheet,reads=0,pinReads=0,fail=false,allow=true,manual=0,quality=0,inspects=0;
const hub={call:async(n,a={})=>{
 if(n==='ping')return {extensionId:policy.uuid,version:origin.version,policyId:origin.policyId,commands:[...capabilities,'project-operation','board-acceptance','quality-check','manual-segment','coach','diagnose','schematic-tools','edit-scan','sheet-check','refill','pcb-audit','placement-check','antenna-keepout','spread-labels','inspect-scene','board-copper']};
 if(n==='current-doc')return current.document;
 if(n==='current-project')return {uuid:'P'};
 if(n==='scene'||n==='inspect-scene'){if(n==='inspect-scene')inspects++;return structuredClone(current)}
 if(n==='schematic-tools'){
  if(a.op==='pinmap'){pinReads++;return {doc:'S',pins:Object.keys(expected).map(k=>[k,'',10,20])}}
  if(a.op==='check')return {issues:[{pin:'C1.1'},{pin:'U2.1'}],pass:false};
 }
 if(n==='manual-segment'){assert(a.checkOnly);manual++;return {safe:allow}}
 if(n==='board-acceptance')return a.outlineOnly?{widthMm:28,heightMm:21}:{outline:{widthMm:28,heightMm:21}};
 if(n==='quality-check'){quality++;return {pass:true,percent:94,notes:[],issues:[]}}
 if(n==='route-plan')return {plans:[route],layers:[1],limited:false};
 throw Error('unplanned '+n);
},invoke:async n=>{
 if(n==='eda.sys_FileManager.getDocumentSource')return JSON.stringify({...current,version850:fail?++reads:0});
 throw Error(n)
}};
const design=designSession(()=>hub,async()=>[],async()=>[]);
const run=(action,details={})=>design.step({action,details:{doc:current.document.uuid,...details}});
const sim={...job,schFrames:{S:{frames:[frame]}}};
design.seed850(sim,sheet);
const groups=[{frame:'核心',id:'g1',items:[{designator:'U9',size:[110,120],operationId:'test-A',part:'C12345',intent:'主控',offset:[0,0]},{designator:'C9',size:[80,80],operationId:'test-B',part:'C34567',intent:'去耦',offset:[-160,0]}]}];
const layout=await run('schLayout',{groups});
assert.equal(layout.items.length,2);assert.equal(layout.items[0].x-layout.items[1].x,160);
fail=true;await assert.rejects(run('schLayout',{groups}),/已变/);fail=false;
const plan={module:'SUPPLY',nets:{IO:['U1.1','U2.1'],VCC:['C1.1','C2.1']},nc:{'R1.1':'测试未使用'}};
await run('netdraft',plan);
pinReads=0;await run('netplan',{fromDraft:true,pinSpecs:specs});assert.equal(pinReads,1);
assert.equal((await run('pinReview',{pinSpecs:specs})).state,'checked');
await assert.rejects(run('netplan',{...plan,pinSpecs:bad}),/约束冲突/);
assert.equal((await run('netcheck',{focus:['U2.1']})).issues[0].pin,'U2.1');
const survey=await run('pipeline',{stage:'schematic'});
assert(survey.preview&&survey.problems.includes('stageCheck'));assert.equal(survey.checks.length,1);
await assert.rejects(run('pipeline',{stage:'pcb'}),/不匹配/);
await assert.rejects(run('pipeline',{stage:'schematic',apply:true}),/不直接写图/);
quality=0;current=sc;
const pcb={...job,sch:{parts:[]},decisions:[{domain:'control',targets:['GPIO']},{domain:'process',process:{layers:2,clearanceMil:5,edgeMil:8,widthMil:5}}],netRules:{GPIO:{net:'GPIO',class:'signal',widthMil:8,minWidthMil:8}},netRulesDoc:'B',layout:'B',quality:{edgeMil:8,clearanceMil:5},fabricationLayers:2,fixedRefs:[]};
design.seed850(pcb,sc);
const v=await run('preview',{moves:seed,optimize:true,ports:{J1:{}}});
assert(quality>1&&v.ranking.chosen!==0);
pcb.layout='B';
assert.equal((await run('impact',{refs:['U1']})).peerCount,1);
assert.equal((await run('boardReport')).defectCount,0);
const safe=await run('tracecheck',a);assert(safe.safe&&safe.trace.segments.length);
allow=false;assert(!(await run('tracecheck',a)).trace);
pcb.netRules.GPIO.pair='B';await assert.rejects(run('tracecheck',a),/受控/);delete pcb.netRules.GPIO.pair;
assert.equal(manual,2);
inspects=0;const res=await run('tracecheck',{complete:true,net:'GPIO'});
assert.equal(inspects,1);assert.equal(res.routeCosts.length,1);
const routingPlan=await run('pipeline',{stage:'routing',nets:['GPIO']});
assert(routingPlan.preview&&routingPlan.checks[0].result.routeCosts.length===1);
fail=true;await assert.rejects(run('tracecheck',{complete:true,net:'GPIO'}),/已变化|改变/);fail=false;
design.close();
console.log('PASS real action dispatch, unchanged-page gates, compact pin draft, net focus, PCB comparison and route preflight');
const rt=designSession(()=>hub);
assert((await rt.step({action:'rework',details:{scope:'局部调整',reviews:1}})).rework);
assert.equal((await rt.step({action:'status'})).task.required,2);
rt.close();
console.log('PASS rework uses two passes even with stale client override');

