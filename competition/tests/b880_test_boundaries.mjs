import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {pluginText} from '../build/AI布线助手-0.88.1/bridge/tools/lib/plugin.mjs';
const src=readFileSync('./build/AI布线助手-0.88.1/bridge/tools/eda-mcp.mjs','utf8');
const api=vm.runInNewContext(src.slice(src.indexOf('const LOOP_TRACE=[]'),src.indexOf('async function callTool('))+';({loopHit,addLoopHint})');
let hint;
for(let i=1;i<=30;i++)hint=api.loopHit('eda_canvas');
for(const text of ['{"pass":false}','{"failed":{"operationId":"part"}}','{"error":"failure"}','{"placement":{"state":"unknown"}}','{"finished":true}']){
 const r={content:[{type:'text',text}]};
 assert.equal(JSON.stringify(api.addLoopHint(structuredClone(r),hint)),JSON.stringify(r));
}
const pic={type:'image',mimeType:'image/png',data:'test'};
const r=api.addLoopHint({content:[pic]},hint);assert.equal(r.content[0],pic);assert.match(r.content[1].text,/不要重复/);
const t=api.addLoopHint({content:[{type:'text',text:'原文'}]},hint);assert.match(t.content[0].text,/原文.*\n.*不要重复/);
const bad={isError:true,content:[{type:'text',text:'real error'}]};assert.equal(api.addLoopHint(bad,hint).content[0].text,'real error');
const ctx={setTimeout,clearTimeout};
let doc='doc',mode='badSrc',created=0,release;
const wait=new Promise(r=>release=r);
ctx.eda={
 dmt_Project:{getCurrentProjectInfo:async()=>({uuid:'P'})},dmt_SelectControl:{getCurrentDocumentInfo:async()=>({uuid:doc,documentType:1})},
 sys_FileManager:{getDocumentSource:async()=>{if(mode==='badSrc')throw Error('no occupancy');if(mode==='switch')doc='elsewhere';return '{"type":"DOCHEAD","id":"doc"}||{"docType":"SCH_PAGE","uuid":"doc"}'}},
 sch_PrimitiveWire:{getAllPrimitiveId:async()=>[]},
 sch_PrimitiveComponent:{
  getAllPrimitiveId:async()=>created?['new-1']:[],
  get:async()=>[{componentType:'part',name:'R_Test',x:120,y:300,designator:'R1',getState_PrimitiveId:()=> 'new-1'}],
  getAllPinsByPrimitiveId:async()=>[],
  create:async()=>{await wait;created++;return {getState_PrimitiveId:()=> 'new-1'}}
 }
};
vm.runInNewContext(pluginText('dist/index.js').replace('return __toCommonJS(index_exports);','globalThis.place=COMMANDS["place-component"];return __toCommonJS(index_exports);'),ctx,{timeout:2000});
const a={project:'P',doc:'doc',operationId:'local-01',digest:'1'.repeat(64),args:[{name:'R_Test'},120,300],designator:'R1'};
await assert.rejects(ctx.place(a),/占位预检/);
mode='switch';await assert.rejects(ctx.place(a),/图纸|切换/);
assert.equal(created,0);
mode='badSrc';doc='doc';const denied=await ctx.place({...a,operationId:'before-761',preflightReceipt761:true});
assert.equal(denied.state,'failed');assert(denied.preflight761);assert.equal(created,0);

mode='ok';doc='doc';
const pre=ctx.place(a);await new Promise(r=>setTimeout(r,25));
const during=await ctx.place({...a,mode:'inspect'});assert.equal(during.operationState,'in-progress');
const duplicate=await ctx.place(a);assert.equal(duplicate.state,'in-progress');
release();
assert.equal((await pre).state,'created');
const end=await ctx.place({...a,mode:'inspect'});assert.equal(end.operationState,'done');assert.equal(end.createdId,'new-1');
assert.equal((await ctx.place(a)).replayed,true);assert.equal(created,1);
console.log('TEXT / IMAGE / FAILED RECEIPT / OCCUPANCY / PAGE SWITCH / CONCURRENT REPLAY PASS');
