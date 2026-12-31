import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';

const pkg = path.resolve('build/AI布线助手-0.88.1');
const lib = path.join(pkg, 'bridge/tools/lib');
process.env.EDA_PARTS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'b30-place-'));
const {pluginText, policy, origin} = await import(pathToFileURL(path.join(lib, 'plugin.mjs')));
const {capabilities: allCaps} = await import(pathToFileURL(path.join(lib, 'manager.mjs')));
const {designSession} = await import(pathToFileURL(path.join(lib, 'design.mjs')));
const {stateSet} = await import(pathToFileURL(path.join(lib, 'parts.mjs')));

const sourceText = (parts) => ['HEAD||{"docType":"SCH_PAGE","uuid":"doc","version":"1","client":"c"}', 'META||{"title":"P1"}', ...parts.map((p, i) => `COMPONENT||${JSON.stringify({id: p.id, x: p.x, y: p.y, rotation: p.rotation, designator: p.ref, subPartName: p.unit || '1', attrs: {DeviceName: p.name, 'Supplier Part': p.supplierId || ''}})}`)].join('\n');
const device = {uuid: 'dev-u2', name: 'TX4211_C5440788', libraryUuid: 'lib', symbolUuid: 'sym', footprintUuid: 'fp', lcscId: 'C5440788', attributes: {'Supplier Part': 'C5440788'}};

const store = {doc: {documentType: 1, uuid: 'doc', projectUuid: 'P'}, project: 'P', parts: [], nextId: 1, delayMs: 260, gets: 0, creates: 0};
function item(p) {
  const ready = Date.now() >= (p.readyAt || 0);
  return {
    getState_PrimitiveId: () => p.id,
    getState_ComponentType: () => 'part',
    getState_Designator: () => ready ? p.ref : '',
    getState_Name: () => ready ? (p.name ?? '={Manufacturer Part}') : '',
    getState_SubPartName: () => ready ? (p.unit ?? '1') : '',
    getState_SupplierId: () => ready ? (p.supplierId ?? '') : '',
    getState_ManufacturerId: () => ready ? (p.manufacturerId ?? '') : '',
    getState_OtherProperty: () => ready ? (p.other || {}) : {},
    getState_Component: () => ready ? (p.comp || null) : null,
    internalX:p.x, getState_X(){return ready ? this.internalX : null},
    y:ready?p.y:null, getState_Y(){return null},
    getState_Rotation: () => p.rotation || 0,
    getState_PrimitiveLock: () => false,
    setState_Designator(v) { p.ref = v; },
    done() {}, toAsync() { return this; }
  };
}
const eda = {
  dmt_SelectControl: {getCurrentDocumentInfo: async () => ({...store.doc})},
  dmt_Project: {getCurrentProjectInfo: async () => ({uuid: store.project})},
  sch_PrimitiveComponent: {
    getAllPrimitiveId: async () => store.parts.map(p => p.id),
    get: async ids => (Array.isArray(ids) ? ids : [ids]).map(id => { const p = store.parts.find(x => x.id === id); store.gets++; return p ? item(p) : null; }),
    create: async (dev, x, y, ...rest) => {
      store.creates++;
      const id = 'new-' + store.nextId++;
      store.parts.push({id, ref: 'U?', name: '={Manufacturer Part}', x, y, rotation: rest[1] ?? 0, readyAt: Date.now() + store.delayMs, comp: {uuid: dev.uuid}, supplierId: ''});
      return {getState_PrimitiveId: () => id};
    }
  }
};
eda.sys_FileManager={getDocumentSource:async()=>['{"type":"DOCHEAD","id":"doc"}||{"docType":"SCH_PAGE","uuid":"doc"}', ...store.parts.map(p=>JSON.stringify({type:'COMPONENT',id:p.id})+'||'+JSON.stringify(p))].join('\n')};
eda.sch_PrimitiveWire={getAllPrimitiveId:async()=>[]};
eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId=async()=>[];

const box = {eda, setTimeout, clearTimeout};
vm.runInNewContext(pluginText('dist/index.js').replace('return __toCommonJS(index_exports);', 'globalThis.helpers={angle761,filePose761};globalThis.commandsForTest=COMMANDS;return __toCommonJS(index_exports);'), box, {timeout: 2000});
const cmds = box.commandsForTest;

store.parts=[];
const {preferences,setPreferences}=await import(pathToFileURL(path.join(lib,'parts.mjs')));
const {readChapter}=await import(pathToFileURL(path.join(lib,'handbook.mjs')));
assert(allCaps.includes('placementRecovery'));
assert(readChapter('engineering761').includes('32UE')&&readChapter('recovery761').includes('operationId'));
assert.equal(Object.keys(preferences().safety).length,8);
assert.throws(()=>setPreferences({safety:{isolation:'true'}}));
assert.throws(()=>setPreferences({safety:{bypass:true}}));
setPreferences({safety:{logDetails:true}});
assert(preferences().safety.autoRecheck);
const frame={title:'电源',rect:[40,100,1130,800],tx:48,ty:110};
const tk={id:'case761',project:'P',mode:'new',writes:0,sheetTouched:true,activeSheet:'doc',sources:[{url:'fixture'}],schFrames:{doc:{frames:[frame]}},placements:{},readback:null,rounds:[],refs:{},fixedRefs:[],required:1,searches:[]};
stateSet('task74:case761',{schema:74,savedAt:Date.now(),task:tk});
let badPin=false,badNet=false,wire=false,flaky='',creates=0,project='P';
const pins=p=>[{number:'1',name:'+',x:p.x+10*Math.cos(p.rotation*Math.PI/180),y:p.y+10*Math.sin(p.rotation*Math.PI/180),nc:false},{number:'2',name:'-',x:p.x,y:p.y,nc:false}];
const withPins=p=>({...p,pins761:pins(p).map(k=>badPin?{...k,name:'swapped'}:k)});
const read=()=>({document:store.doc,parts:store.parts.map(p=>({...p,pins:pins(p)})),frames:[frame.rect],labels:[{kind:'TEXT',text:'电源',x:48,y:110}],wires:wire?[{points:[[50,600],[500,600]]}]:[]});
const hub={
 call:async(n,a={})=>{
  if(n==='ping')return {extensionId: policy.uuid, version: origin.version, policyId: origin.policyId, commands: [...allCaps,'project-operation','board-acceptance','quality-check','manual-segment','coach','diagnose','schematic-tools','edit-scan','sheet-check','refill','pcb-audit','placement-check','antenna-keepout','spread-labels','inspect-scene']};
  if(n==='current-doc')return store.doc;
  if(n==='current-project')return {uuid:project};
  if(n==='sheet-check')return {clear:true,doc:'doc'};
  if(n==='inspect-scene'||n==='scene')return read();
  if(n==='place-component'){
   const info={project,doc:'doc',operationId:a.operationId};
   if(a.mode==='inspect')return {...info,parts:store.parts.map(withPins),...(a.operationId==='test-U8'?{operationState:flaky}: {})};
   const [,x,y,unit,rotation=0]=a.args;
   creates++;
   const q={x:x+(a.designator==='U1'?20:a.designator==='U3'?.019:0),y,rotation,unit,id:'new'+creates,ref:a.designator,name:device.name,supplierId:device.lcscId,componentUuid:device.uuid,mirror:false,locked:false};
   if(a.designator==='U8'){flaky='in-progress';throw Error('connection lost')}
   store.parts.push(q);
   return {...info,created:[withPins(q)],createdId:q.id,state:'created',settled:true};
  }
  throw Error(n);
 },
 invoke:async p=>{
  if(p==='eda.lib_Device.getByLcscIds')return [device];
  if(p==='eda.sys_FileManager.getDocumentSource')return sourceText(store.parts);
  if(p==='eda.sch_Netlist.getNetlist')return {components:Object.fromEntries(store.parts.map(q=>[q.id,{props:{Designator:q.ref},pinInfoMap:pins(q).map(k=>({...k,net:badNet?'VCC':''}))}]))};
  throw Error(p);
 }
};
const design=designSession(()=>hub,async()=>['valid'],async()=>[]);
const act=(action,details={})=>design.step({action,details});
await act('resume',{taskId:tk.id});
const row=(n,x,y=600,rotation=0)=>({doc:'doc',operationId:'test-U'+n,part:'C5440788',intent:'verify channel '+n,designator:'U'+n,x,y,rotation});
const repair=(n,op='recheck',more={})=>act('placementRecovery',{op,operationId:'test-U'+n,doc:'doc',...more});
const apply=p=>({apply:true,previewId:p.previewId,reason:'已复核原图与电气安全证据'});
const one=row(1,120),two=row(2,360,600,-90),three=row(3,560,600);
const batch=await design.place({items:[one,two,three]});
assert.equal(batch.placed,2,JSON.stringify(batch));assert(!batch.pass&&batch.failures[0].isolated);
assert.equal(batch.items[0].observed.rotation,270);assert.equal(batch.remaining.length,0);
assert.equal((await repair(1)).state,'moved');
await assert.rejects(design.place(row(4,130)),/过近/);
await assert.rejects(act('finish'),/放件/);
await assert.rejects(design.invoke('eda.sch_PrimitiveText.create',[],async()=>{}),/待核/);
setPreferences({safety:{isolation:false}});
await assert.rejects(design.place(row(4,750)),/未确认|未决|不明确/);
setPreferences({safety:{isolation:true}});
await repair(1);
badNet=true;await assert.rejects(repair(1,'accept'),/网络/);badNet=false;
badPin=true;await assert.rejects(repair(1,'accept'),/方向|核实/);badPin=false;
wire=true;await assert.rejects(repair(1,'accept'),/导线/);wire=false;
const a=await repair(1,'accept');assert(a.previewId);
store.parts[0].x+=2;await assert.rejects(repair(1,'accept',apply(a)),/预览/);
const b=await repair(1,'accept');assert((await repair(1,'accept',apply(b))).accepted);
assert.equal(creates,3);
assert((await design.place(one)).alreadyApplied);
store.parts[1].rotation=90;
assert.equal((await act('status')).placementRecovery.items[0].state,'rotated');
const turn=await repair(2,'accept');assert((await repair(2,'accept',apply(turn))).accepted);
store.parts.splice(1,1);
assert.equal((await repair(2)).state,'deleted');
const rep=await repair(2,'replace');assert(rep.previewId);
assert((await repair(2,'replace',apply(rep))).placed);
assert.equal(creates,4);
await assert.rejects(repair(2,'replace',apply(rep)),/已补放/);
assert.equal(creates,4);assert.equal((await act('placementRecovery',{op:'list'})).pending,0);
project='Q';await assert.rejects(repair(1),/工程/);project='P';
const blocked=await design.place({items:[row(8,720),row(9,945)]});
assert.equal(blocked.remaining.length,1);assert(!blocked.failed.isolated);
await assert.rejects(design.place(row(9,945)),/不明确/);
assert.equal((await repair(8)).state,'unknown');assert.equal(creates,5);
flaky='failed';assert.equal((await repair(8)).state,'failed');
assert((await design.place(row(9,945))).placed);assert.equal(creates,6);
assert((await act('placementRecovery',{op:'list'})).log.length>0);
const extra762={...row(11,220,300),designator:'SW1',intent:'开发板复位按钮'};
assert((await design.place(extra762)).skipped);
const mix762=await design.place({items:[extra762,row(13,780,300)]});
assert.equal(mix762.omitted[0].ref,'SW1');
assert.equal(mix762.placed,1);assert(!store.parts.some(p=>p.ref==='SW1'));
design.close();
console.log('PASS isolation, tolerance, manual movement, rotated pins, stale preview, network & wire veto, confirmed delete, one-shot replacement, unknown transport, cross-project veto');
const e=box.helpers;
assert.equal(e.angle761({getState_Rotation:()=>90,rotation:270},{rotation:270}).rotation,90);
assert.equal(e.angle761({rotation:270},{rotation:270}).rotation,90);
assert(e.angle761({rotation:270},{rotation:270},false).angleConflict);
assert(e.angle761({getState_Rotation:()=>270},{rotation:270}).angleConflict);
assert.equal(e.angle761({}, {rotation:-90}).rotation,90);
assert.equal(e.angle761({rotation:-450},null).rotation,270);
const source='{"type":"COMPONENT","id":"a"}||{"rotation":270}|';
assert.equal(e.filePose761(source,'a').rotation,270);
assert.equal(e.filePose761(source,'b'),undefined);
console.log('PASS angle direction, getter precedence, file fallback, conflict, negative and wrapped angles');
