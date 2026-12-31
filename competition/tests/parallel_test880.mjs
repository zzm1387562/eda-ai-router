// Real MCP + websocket router and EEXT loaded into simulated editors. No live editor, port or user profile.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire,registerHooks} from 'node:module';
import vm from 'node:vm';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const base=resolve('build/AI布线助手-0.88.1/bridge');
const load=f=>import(pathToFileURL(join(base,f)));
const role=process.argv[2];
if(role){
 if(process.env.TEST_GUARD)process.argv.push('--pet-resume='+process.env.TEST_GUARD);
 registerHooks({load(url,ctx,next){
  const r=next(url,ctx);
  if(!url.startsWith('file:')||!url.endsWith('.mjs'))return r;
  let s=String(r.source);
  if(url.endsWith('/dev-server.mjs'))s=s.replace('server.listen({port,','server.on("listening",()=>console.log("TEST_PORT="+server.address().port));server.listen({port:0,').replace('void refresh().catch(()=>{});setInterval(()=>{void refresh().catch(()=>{settings=0})},2800).unref();','');
  if(url.endsWith('/eda-mcp.mjs'))s=s.replace('await ensureSettings();','/* offline: do not launch the resident web settings service */').replace('createClient(30000,ensureHub)','createClient(30000,null,Number(process.env.TEST_PORT))');
  if(url.endsWith('/sources.mjs'))s=s.replace('async function searchDesign(term){','async function searchDesign(term){return [{title:"offline test fixture"}];').replace('async function checkSources(items){','async function checkSources(items){return items.map(i=>({url:i.url,test:true}));');
  if(url.endsWith('/window760.mjs'))s=s.replace('function cli(){',`function cli(){return async args=>{
   const ids=JSON.parse(process.env.TEST_WINDOWS);
   if(args[0]==='open')return {sessionId:'w-'+(globalThis.idx760=(globalThis.idx760||0)+1)};
   if(args[0]!=='invoke'||args[1]!=='--session'||args.at(-1)!=='return await external.router760.identity()')throw Error('bad probe');
   return ids[Number(args[2].slice(2))-1];
  };`);
  return {...r,source:s};
 }});
 await load(role==='hub'?'tools/dev-server.mjs':'tools/eda-mcp.mjs');
}else{
const dir=mkdtempSync(resolve('test880/jobs-'));
Object.assign(process.env,{LOCALAPPDATA:dir,APPDATA:dir,EDA_PARTS_DIR:dir,EDA_PET_NO_WINDOW:'1',EDA_ROUTER_NO_TASK:'1',EDA_MANAGED_HTTP:''});
(await import('./fixture.mjs')).sample(dir);process.env.EDA_READ_DESKTOP_STOCK='1';
const {pluginText,policyId}=await load('tools/lib/plugin.mjs');
const code=pluginText('dist/index.js');
const WS=createRequire(import.meta.url)(join(base,'extension/node_modules/ws'));
const children=[],editors=[],projects=new Map(),opened=[];
function child(role,vars={}){
 const p=spawn(process.execPath,[fileURLToPath(import.meta.url),role],{env:{...process.env,...vars},windowsHide:true,stdio:['pipe','pipe','inherit']});
 children.push(p);return p;
}
const fail=msg=>{throw Error(msg)};
const timeout=setTimeout(()=>{for(const p of children)p.kill();fail('test timeout')},55000);
try{
 const hub=child('hub');
 const port=await new Promise((ok,no)=>{
  hub.on('exit',()=>no(Error('hub exited early')));
  createInterface({input:hub.stdout}).on('line',l=>{if(l.startsWith('TEST_PORT='))ok(Number(l.slice(10)))});
 });
 async function editor(initial=null){
  const e={project:initial,doc:null,seen:[],opened:[],pages:[]};editors.push(e);
  const sch=()=>({uuid:'sch-'+e.project,parentProjectUuid:e.project,page:[{uuid:'page-'+e.project}]});
  const pcb=()=>({uuid:'pcb-'+e.project,parentProjectUuid:e.project});
  const eda={
   sys_ExternalApi:{register:(n,k,fn)=>{assert.equal(n,'router760');assert.equal(k,'identity');e.probe=fn}},
   sys_Storage:{getExtensionUserConfig:()=>({enabled:false,at:10})},
   sys_IFrame:{openIFrame:async()=>true},sys_MessageBus:{rpcService(){}},
   sys_WebSocket:{register:(id,url,receive,ready)=>{
    const ws=e.ws=new WS('ws://127.0.0.1:'+port);ws.on('open',ready);
    ws.on('message',data=>{const m=JSON.parse(data);if(m.type==='command')e.seen.push(m);receive({data:m});});
   },send:(id,data)=>e.ws.send(data)},
   sys_Environment:{isOnlineMode:()=>false,getUserInfo:()=>({uuid:'unit'})},
   dmt_Workspace:{getCurrentWorkspaceInfo:()=>({uuid:'local'})},
   dmt_Team:{getAllTeamsInfo:()=>[{uuid:'team',identity:0}]},
   dmt_Project:{getCurrentProjectInfo:()=>projects.get(e.project)||null,getAllProjectsUuid:()=>[...projects.keys()],
    getProjectInfo:id=>projects.get(id),waitForReady:()=>true,
    createProject:async name=>{await delay(45);const uuid=randomUUID();projects.set(uuid,{friendlyName:name,uuid,teamUuid:'team'});if(e.onCreate)await e.onCreate(uuid);return uuid},
    openProject:id=>{e.project=id;opened.push(id);return true}},
   dmt_Board:{getAllBoardsInfo:()=>[{name:'board',parentProjectUuid:e.project,schematic:sch(),pcb:pcb()}]},
   sys_FileManager:{getDocumentSource:()=>JSON.stringify({doc:e.doc,project:e.project,pages:e.pages})},
   dmt_Pcb:{getAllPcbsInfo:()=>[pcb()]},dmt_Schematic:{getAllSchematicsInfo:()=>[sch()],
    getCurrentSchematicPageInfo:()=>({parentSchematicUuid:sch().uuid}),getAllSchematicPagesInfo:()=>e.pages,
    createSchematicPage:async parent=>{
     assert.equal(parent,sch().uuid);await delay(35);const uuid=randomUUID();
     e.pages.push({uuid,parentSchematicUuid:parent});return uuid;
    },
    modifySchematicPageName:(id,name)=>{e.pages.find(p=>p.uuid===id).name=name;return true}
   },
   dmt_SelectControl:{getCurrentDocumentInfo:()=>e.doc},
   dmt_EditorControl:{openDocument:id=>{e.opened.push(id);e.doc={uuid:id,documentType:1,tabId:'tab'};return 'tab'}}
  };
  const host=vm.createContext({console,window:{addEventListener(){},document:{querySelectorAll:()=>[]}},setInterval:()=>1,clearInterval(){},setTimeout:(fn,ms)=>ms===250?setTimeout(fn,ms):1,clearTimeout(){},eda});
  vm.runInContext(code,host);host.edaEsbuildExportName.activate('onStartupFinished');
  for(let i=0;i<100&&e.ws?.readyState!==1;i++)await delay(10);
  assert.equal(e.probe().build,policyId);
  await delay(45);return e;
 }
 const [a,b,c]=await Promise.all([editor(),editor(),editor()]);
 async function client(name,windows,target){
  const p=child('client',{TEST_GUARD:target?Buffer.from(JSON.stringify(target)).toString('base64url'):'',TEST_PORT:String(port),TEST_WINDOWS:JSON.stringify(windows.map(e=>e.probe()))});
  const pending=new Map();let seq=0;
  const send=(method,params)=>new Promise((yes,no)=>{
   let id=++seq;pending.set(id,[yes,no]);p.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
  });
  createInterface({input:p.stdout}).on('line',l=>{const m=JSON.parse(l);const [yes,no]=pending.get(m.id);pending.delete(m.id);if(m.error)no(Error(m.error.message));else yes(m.result)});
  const tool=async (name,args={})=>{
   const m=await send('tools/call',{name,arguments:args});const t=m.content[0].text;
   if(m.isError)throw Error(t);
   try{return JSON.parse(t)}catch{return t}
  };
  await send('initialize',{clientInfo:{name}});
  const tools=await send('tools/list',{});
  if(!target){
  assert(tools.tools.find(t=>t.name==='eda_workspace'));
  assert(!Object.hasOwn(tools.tools.find(t=>t.name==='eda_settings').inputSchema.properties,'reviews'));
  const place=tools.tools.find(t=>t.name==='eda_place_component');
  assert(place.description.includes('layoutGroup')&&place.inputSchema.properties.detail.enum.includes('full'));
  assert(tools.tools.find(t=>t.name==='eda_design').description.includes('最小系统'));
  assert(tools.tools.find(t=>t.name==='eda_design').inputSchema.properties.workspaceId);
  }else{
    assert(!tools.tools.some(t=>['eda_workspace','eda_project_create','eda_settings'].includes(t.name)));
    if(target.probe)assert.deepEqual(tools.tools.map(t=>t.name).sort(),['eda_connect','eda_connection']);
  }
  if(!target){
    assert(tools.tools.find(t=>t.name==='eda_inventory'));
    assert.equal((await tool('eda_inventory',{action:'status'})).numbered,2);
    assert.equal((await tool('eda_find_parts',{keywords:['DEMO-LDO-X']}))[0].part,'C900000001');
  }
  const {acknowledged,version,requestKey,mode}=await tool('eda_connect');assert(acknowledged&&version==='0.88.1');if(!target)assert((await tool('eda_handbook',{chapter:'design762'})).includes('powerPaths'));
  if(target){assert.equal(mode.mode,target.probe?'connect':'continue');if(!target.probe){assert(mode.guide.includes('缺口'));assert.equal(mode.taskId,target.task);}}
  else assert.match(requestKey,/^[a-f0-9-]{36}$/);tool.key=requestKey;
  tool.crash=()=>new Promise(ok=>{p.once('exit',ok);p.kill()});
  tool.close=()=>new Promise(ok=>{p.once('exit',ok);p.stdin.end()});
  return tool;
 }
 const u=await client('Codex',[a,b]),v=await client('DeepSeek',[c]);
 const work=(f,action,options={})=>f('eda_workspace',{action,...options});
 const create=(f,key)=>work(f,'new',{requestKey:key,name:'同名板'});
 const firstKey=randomUUID();
 const [A,B,C]=await Promise.all([create(u,firstKey),create(u,randomUUID()),create(v,randomUUID())]);
 assert(A.ready&&B.ready&&C.ready);assert.equal(projects.size,3);assert.equal(opened.length,3);
 for(const [r,e] of [[A,a],[B,b],[C,c]]){assert.equal(r.projectUuid,e.project);assert.equal(r.windowId,e.probe().instance)}
 assert.equal((await create(u,firstKey)).workspaceId,A.workspaceId);assert.equal(projects.size,3);
 const list=await work(u,'list');assert.equal(list.windows.length,3);assert.equal(list.active.length,3);assert(!JSON.stringify(list).includes(A.workspaceId));
 await assert.rejects(()=>create(v,randomUUID()),/上限/);
 await work(u,'limit',{limit:4});
 await assert.rejects(()=>work(v,'attach',{windowId:A.windowId,confirmedUuid:A.projectUuid,name:'重复',requestKey:randomUUID()}),/占用/);
 assert.equal((await work(v,'list')).active.length,3);
 const design=(f,r,action,details={})=>f('eda_design',{workspaceId:r.workspaceId,action,details});
 const invoke=(f,r,path,args=[])=>f('eda_call',{workspaceId:r.workspaceId,path,args});
 const bind=r=>({workspaceId:r.workspaceId});
 const jobs=await Promise.all([[u,A],[u,B],[v,C]].map(([f,r])=>design(f,r,'begin',{scope:'测试板',reviews:1,widthMm:60,heightMm:38})));
 for(const [i,r] of [A,B,C].entries()){assert.equal(jobs[i].project,r.projectUuid,JSON.stringify(jobs[i]));assert(!jobs[i].error,jobs[i].error)}
 assert.equal(projects.size,3);
 console.log('PASS real MCP, router and extension with simulated EDA/CLI: 2 chats in a shared client + second client, 3 same-name projects, duplicate, capacity, lock');
 for(const [f,r] of [[u,A],[u,B],[v,C]]){
  const s=await design(f,r,'status');
  assert.equal(s.task.required,2);
  const journey=await design(f,r,'journey',{detail:'full'});
  assert.equal(journey.target,2);assert.equal(journey.memory.intent,'测试板');
  assert(s.task.guide763.notes.some(x=>x.includes('原生最小系统')));
  assert((await design(f,r,'usage',{byTask:true})).byTask.some(x=>x.action==='begin'&&x.phases.queue));
  assert.equal(s.checkpoints.length,1);assert.equal(s.checkpoints[0].project,r.projectUuid);
  assert.equal((await design(f,r,'placementRecovery',{op:'list'})).pending,0);
  assert((await f('eda_settings')).defaults.safety.isolation);
 }
 const openPage=(f,r,project=r.projectUuid)=>invoke(f,r,'eda.dmt_EditorControl.openDocument',['page-'+project]);
 await Promise.all([openPage(u,A),openPage(u,B),openPage(v,C)]);
 assert.deepEqual(a.opened,['page-'+A.projectUuid]);assert.deepEqual(b.opened,['page-'+B.projectUuid]);
 await assert.rejects(()=>openPage(u,A,B.projectUuid),/不属于/);
 await Promise.all([[u,A,a,'模拟主控页'],[u,B,b,'模拟电源页'],[v,C,c,'模拟接口页']].map(async ([f,r,e,name],i)=>{
  const url='https://fixture.invalid/board';
  await design(f,r,'search',{term:'offline board'});
  await design(f,r,'references',{figures:Array.from({length:jobs[i].refs},(_,k)=>({url,figure:'Fig '+k,kind:k%2?'pcb':'schematic',lesson:'offline test'})),wiring:[{url,part:'unit',requirement:'offline test'}]});
  const created=await design(f,r,'newSheet',{name,reason:'离线测试各自的独立分区',doc:'page-'+r.projectUuid});
  assert.equal(e.pages.length,1);assert.equal(e.pages[0].name,name);assert.equal(e.pages[0].uuid,created.doc);
  assert.equal(e.pages[0].parentSchematicUuid,'sch-'+r.projectUuid);
 }));
 console.log('PASS 3 concurrent schematic sheet writes, distinct names and UUID readback in simulated projects');
 await assert.rejects(()=>u('eda_scene'),/workspaceId/);
 await assert.rejects(()=>design(u,A,'continue',{taskId:jobs[1].id}),/其他任务|不符/);
 await assert.rejects(()=>work(u,'release',bind(A)),/断点/);
 await work(u,'pause',bind(A));await assert.rejects(()=>design(u,A,'status'),/暂停/);
 assert.equal((await invoke(u,B,'eda.dmt_Project.getCurrentProjectInfo')).uuid,B.projectUuid);
 await work(u,'resume',bind(A));
 a.project=B.projectUuid;
 await assert.rejects(()=>invoke(u,A,'eda.dmt_Project.getCurrentProjectInfo'),/切换工程/);a.project=A.projectUuid;
 console.log('PASS scoped checkpoint, cross-page rejection, switched project, pause, unbound request, unfinished release blocked');
 const result=await Promise.allSettled([invoke(u,A,'eda.dmt_Project.getCurrentProjectInfo'),invoke(u,A,'eda.dmt_Project.getCurrentProjectInfo')]);
 assert.equal(result.filter(x=>x.status==='rejected').length,1);
 a.ws.close();await delay(120);
 await assert.rejects(()=>invoke(u,A,'eda.dmt_Project.getCurrentProjectInfo'),/原窗口/);
 assert.equal((await invoke(u,B,'eda.dmt_Project.getCurrentProjectInfo')).uuid,B.projectUuid);
 const replacement=await editor(A.projectUuid);
 await assert.rejects(()=>work(u,'recover',{...bind(A),confirmedUuid:B.projectUuid,windowId:replacement.probe().instance}),/核对原工程/);
 const recovered=await work(u,'recover',{...bind(A),confirmedUuid:A.projectUuid,windowId:replacement.probe().instance});
 assert.equal(recovered.windowId,replacement.probe().instance);
 assert.equal((await invoke(u,A,'eda.dmt_Project.getCurrentProjectInfo')).uuid,A.projectUuid);
 await u.close();
 const {button860}=await load('pet/commands.mjs');
 const {createClient}=await load('tools/lib/hub.mjs');
 const {getLane,toggle}=await load('tools/lib/store760.mjs');
 const service=createClient(4000,null,port);
 const fire=(r,cb)=>button860('continue',service,r.workspaceId,r.projectUuid,cb);
 const fail=()=>assert.fail('unexpected launch');
 try{
  await assert.rejects(fire({...B,projectUuid:A.projectUuid},fail),/不再匹配/);
  toggle(B.workspaceId,true);
  await assert.rejects(fire(B,fail),/恢复/);
  toggle(B.workspaceId,false);
  const delivered=await fire(B,async (msg,target)=>{
    assert.equal(msg,'继续画图');assert.equal(target.task,jobs[1].id);
    assert.equal(target.workspaceId,B.workspaceId);assert.equal(target.project,B.projectUuid);
    assert(!getLane(B.workspaceId).busy);
    const isolated=await client('Codex',[],target);
    try{
      await assert.rejects(()=>design(isolated,A,'status'),/禁止切换/);
      await assert.rejects(()=>work(isolated,'new',{name:'blocked',requestKey:randomUUID()}),/快捷委托/);
      await assert.rejects(()=>isolated('eda_design',{action:'continue',details:{taskId:jobs[0].id}}),/指定任务/);
      for(const action of ['newSheet','begin','reserve','importChanges','remove','edit_apply','apply'])await assert.rejects(isolated('eda_design',{action}),/续画/);
      const info=await isolated('eda_connection');assert(info.matched);
      const resumed=await isolated('eda_design',{action:'continue',details:{taskId:target.task}});
      assert(!resumed.error);
      const after=await isolated('eda_design',{action:'status'});
      assert.equal(after.task.id,target.task);
      return 'ok';
    }finally{await isolated.close()}
  });
  assert.equal(delivered,'ok');
  const {desk870}=await load('pet/desk870.mjs');
  const {stateGet}=await load('tools/lib/parts.mjs');
  const priorA=getLane(A.workspaceId);
  const probe=async(active,target)=>{
   const session=await client('Codex',[],target);
   try{
    await assert.rejects(()=>session('eda_design',{action:'begin'}),/重连接/);
    const info=await session('eda_connection');assert(info.matched);
    assert.equal(stateGet('probe870:'+target.nonce).project,B.projectUuid);
   }finally{await session.close()}
  };
  await desk870(service,B.workspaceId,B.projectUuid,{op:'reconnect',platform:'codex'},probe);
  assert.equal(getLane(B.workspaceId).pet870.platform,'codex');
  assert.deepEqual(getLane(A.workspaceId).pet870,priorA.pet870);
  await desk870(service,B.workspaceId,B.projectUuid,{op:'mode',mode:'check'});
  await assert.rejects(()=>fire(B,fail),/只读/);
  await assert.rejects(()=>design(v,B,'status'),/另一平台/);
  await desk870(service,B.workspaceId,B.projectUuid,{op:'mode',mode:'continue'});
  console.log('PASS scoped reconnect with real MCP receipt, read-only mode, foreign platform rejection, sibling unchanged');
  console.log('PASS pet click -> selected project -> restricted MCP -> original checkpoint, paused and wrong project rejected');
 }finally{service.close()}
 const u2=await client('Codex',[]);
 for(const r of [A,B]){
  const s=await design(u2,r,'status');assert.equal(s.checkpoints.length,1);
  await design(u2,r,'continue',{taskId:s.checkpoints[0].taskId});
  await design(u2,r,'cancel');
   assert(!(await work(u2,'list')).active.some(v=>v.projectUuid===r.projectUuid),'cancel should retire the matching record');
  await work(u2,'release',bind(r));
 }
 await design(v,C,'cancel');await work(v,'release',bind(C));
 assert.equal((await work(v,'list')).active.length,0);
 await assert.rejects(()=>invoke(u2,A,'eda.dmt_Project.getCurrentProjectInfo'),/已释放/);
 const other=await work(v,'attach',{windowId:B.windowId,confirmedUuid:B.projectUuid,requestKey:randomUUID(),name:'测试返工'});
 assert.equal(other.projectUuid,B.projectUuid);await work(v,'release',bind(other));
 console.log('PASS concurrent dispatch guard, no fallback after disconnect, verified rebind, MCP restart + continue, release and explicit attach');
 const cold=await editor(),loss=await client('WorkBuddy',[cold]);
 const before=projects.size;
 const interrupted=new Promise(ok=>{cold.onCreate=async uuid=>{await loss.crash();ok(uuid)}});
 void create(loss,loss.key).catch(()=>{});
 const orphan=await interrupted;await delay(150);
 const keep=await create(u2,loss.key);
 assert(keep.reused&&!keep.ready&&keep.requestId);
 await assert.rejects(()=>work(u2,'release',bind(keep)),/尚未核实/);
 const done=await work(u2,'recover',bind(keep));
 assert.equal(done.projectUuid,orphan);assert.equal(projects.size,before+1);
 assert.equal((await work(u2,'status',bind(done))).matched,true);
 assert.equal((await create(u2,loss.key)).workspaceId,done.workspaceId);
 cold.ws.close();await delay(130);
 const replacement761=await editor(orphan),typed=await client('Doubao',[replacement761]);
 const savedSettings=await typed('eda_settings',{safety:{reconnect:false}});
 assert.equal(savedSettings.defaults.safety.reconnect,false);
 assert.equal((await work(typed,'status',bind(done))).matched,false);
 await typed('eda_settings',{safety:{reconnect:true}});
 const reb=await work(typed,'status',bind(done));
 assert(reb.matched&&reb.reconnected&&!reb.replayed,JSON.stringify(reb));
 assert.equal(reb.windowId,replacement761.probe().instance);
 assert.equal(reb.projectUuid,orphan);assert.equal(projects.size,before+1);
 await typed.close();console.log('PASS Doubao setting off then on, same CLI session auto rebind, exact UUID, zero create replay');
 const duplicate=await editor(orphan);
 await assert.rejects(()=>work(v,'attach',{windowId:duplicate.probe().instance,confirmedUuid:orphan,name:'另一窗口同工程',requestKey:randomUUID()}),/占用/);
 await work(u2,'release',bind(done));
 console.log('PASS hard stop after project insertion, no receipt, recovered exact original UUID without repeat; second window cannot claim same project');
 const manual=await editor();
 const manualInput={name:'人工选择空白窗口',windowId:manual.probe().instance,requestKey:randomUUID()};
 const fresh=await work(v,'new',manualInput);
 assert.equal(fresh.projectUuid,manual.project);
 await design(v,fresh,'begin',{scope:'独立测试板',widthMm:60,heightMm:38});
 const s=await design(v,fresh,'status');
 await design(u2,fresh,'continue',{taskId:s.checkpoints[0].taskId});
 await assert.rejects(()=>design(v,fresh,'cancel'),/已交接/);
 await design(u2,fresh,'cancel');await work(u2,'release',bind(fresh));
 assert.equal((await work(u2,'list')).active.length,0);
 console.log('PASS manual empty window, live process handoff fences stale writer and cancel, no orphaned leases');
 await u2('eda_settings',{interview:true});
 const requestKey=randomUUID(),count=projects.size;
 await assert.rejects(()=>create(u2,requestKey),/详询/);assert.equal(projects.size,count);
 const {questions}=await u2('eda_requirements');assert.equal(Object.keys(questions).length,10);
 const answers=Object.fromEntries(Object.keys(questions).map(k=>[k,'明确测试 '+k]));
 assert(!(await u2('eda_requirements',{requestKey,answers:{...answers,current:''},confirmed:true})).ok);
 assert((await u2('eda_requirements',{requestKey,answers:{current:'500mA'},confirmed:true})).ok);
 await assert.rejects(()=>create(v,requestKey),/详询/);
 const vacant=await editor();
 const newDesign=await work(u2,'new',{windowId:vacant.probe().instance,requestKey,name:'问卷板'});
 await design(u2,newDesign,'begin',{scope:'测试详询',widthMm:40,heightMm:32});
 const answered=await design(u2,newDesign,'status');
 assert.equal(answered.task.requirements870.current,'500mA');
 await design(u2,newDesign,'cancel');
 await u2('eda_settings',{interview:false});
 console.log('PASS opt-in questions block new project before writes and isolate answers by conversation');
 await u2.close();await v.close();
}finally{
 clearTimeout(timeout);for(const e of editors)e.ws?.terminate();for(const p of children)if(p.exitCode===null)p.kill();
}
}
