import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
const pkg=resolve('build/AI布线助手-0.88.1/bridge');
const load=path=>import(pathToFileURL(join(pkg,path)));
const dir=mkdtempSync(resolve('test880/pcb-'));
Object.assign(process.env,{LOCALAPPDATA:dir,APPDATA:dir,EDA_PET_NO_WINDOW:'1',EDA_PARTS_DIR:dir});
const {pluginText}=await load('tools/lib/plugin.mjs');
const dist=pluginText('dist/index.js');
const doc={uuid:'D',documentType:3};
let parts=[],free=[],lines=[],vias=[],regions=[],labels=[],pours=[],fills=[],arcs=[],size=2000;
const shape=b=>({getSource:()=>[b[0],b[1],'L',b[2],b[1],b[2],b[3],b[0],b[3],b[0],b[1]]});
const outline={layer:11,getState_PrimitiveId:()=>'out',getState_Polygon:()=>shape([0,0,size,size])};
let writes=0;
const eda={
 dmt_SelectControl:{getCurrentDocumentInfo:()=>doc},sys_FileManager:{getDocumentSource:()=>[1,2,15,16].map(layerId=>'{"type":"LAYER"}||'+JSON.stringify({use:true,layerId})+'|').join('\n')},
 pcb_PrimitiveComponent:{getAllPrimitiveId:()=>parts.map(p=>p.id),get:([id])=>[parts.find(p=>p.id===id)],getAllPinsByPrimitiveId:id=>parts.find(p=>p.id===id).pins},
 pcb_PrimitivePad:{getAll:()=>free},pcb_PrimitiveLine:{getAll:()=>lines},pcb_PrimitivePour:{getAll:()=>pours},pcb_PrimitivePoured:{getAll:()=>fills},pcb_PrimitiveVia:{getAll:()=>vias},pcb_PrimitiveArc:{getAll:()=>arcs},pcb_PrimitivePolyline:{getAll:()=>[outline]},
 pcb_Primitive:{findPrimitives:()=>({hasMore:false,items:[outline]}),getPrimitivesBBox:([id])=>{const l=labels.find(q=>q.primitiveId===id);const q=parts.find(p=>p.id===id);if(q&&!q.unknown)return {minX:q.x-10,minY:q.y-10,maxX:q.x+10,maxY:q.y+10};return l?{minX:l.x,minY:l.y,maxX:l.x+40,maxY:l.y+18}:null}},
 pcb_PrimitiveAttribute:{getAll:()=>labels,get:([id])=>labels.find(l=>l.primitiveId===id)},
 pcb_MathPolygon:{createPolygon:p=>({getSource:()=>p})},
 pcb_PrimitiveRegion:{getAll:()=>regions,create(layer,complexPolygon,ruleType,regionName){writes++;const v={primitiveId:'region'+writes,layer,complexPolygon,ruleType,regionName,primitiveLock:false};regions.push(v);return v},modify(id,p){writes++;return Object.assign(regions.find(q=>q.primitiveId===id),p)}}
};
const ctx={eda};
vm.runInNewContext(dist.replace('return __toCommonJS(index_exports);','globalThis.table=COMMANDS;globalThis.hooks={projectRf761,conflict70,fillOverlap38,guardRf38,layout39,settle39,at39,rank39,routeStats39,silk39,measureParts39,scene70,flipReason39,polySilk39,sheet71,islands82,planIslands40,surfaces40,route40};return __toCommonJS(index_exports);'),ctx);
const cmd=(name,args={})=>ctx.table[name]({doc:'D',rfRequired:true,...args});
const audit=()=>cmd('pcb-audit'),spread=()=>cmd('spread-labels'),scene=()=>cmd('inspect-scene'),rf=(apply=false,args={})=>cmd('antenna-keepout',{apply,...args});
const part=(x=100,y=100)=>({id:'p',designator:'R1',name:'R',x,y,layer:1,pins:[]});
const label=(x,y,locked=false)=>({primitiveId:'T',parentPrimitiveId:'p',key:'Designator',value:'R1',valueVisible:true,x,y,fontSize:18,layer:3,primitiveLock:locked,getState_Key(){return this.key},getState_X(){return this.x},getState_Y(){return this.y},getState_ParentPrimitiveId(){return 'p'},setState_X(v){this.x=v},setState_Y(v){this.y=v},done(){}});
const pad=(x,y,layer=1,n='1')=>({primitiveId:n,padNumber:n,x,y,layer,pad:['RECT',20,20]});
const line=(layer=3)=>({primitiveId:'l',layer,startX:70,startY:100,endX:150,endY:100,lineWidth:6});
parts=[part(50,50)];labels=[label(100,100)];free=[pad(120,105)];
assert.equal((await audit()).pass,false);
assert.equal((await audit()).silk.estimatedText,0);
const moved=await spread();assert.equal(moved.pass,true,JSON.stringify(moved));assert.equal(moved.movedCount,1);
labels=[label(100,100,true)];assert.equal((await spread()).pass,false);assert.equal(labels[0].x,100);
free=[pad(120,105,2)];assert((await audit()).pass);
free[0].layer=12;assert(!(await audit()).pass);
free=[{...pad(167,109),pad:['RECT',60,10],rotation:90}];
assert((await audit()).pass,'vertical rectangular pad has clearance');
free[0].rotation=0;assert(!(await audit()).pass,'horizontal pad overlaps');
free=[pad(110,110)];arcs=[{primitiveId:'arc',layer:3}];
const noBounds=await audit();assert(noBounds.silk.issues.some(x=>x.kind.includes('边界未知')));
arcs=[];
labels=[label(100,100)];free=[pad(156,105)];assert(!(await audit()).pass);assert((await cmd('pcb-audit',{silkClearanceMil:3})).pass);
vias=[{primitiveId:'v',x:105,y:110,diameter:18,holeDiameter:9}];free=[];assert(!(await audit()).pass);
vias=[];size=200;free=[{...pad(100,100),pad:['RECT',200,200]}];assert(!(await spread()).pass);
free=[];labels=[];parts[0].pins=[pad(115,100)];lines=[line()];assert(!(await spread()).pass);
lines=[line(4)];assert((await audit()).pass);lines=[];
console.log('PASS silk BBox, free pad, move, lock, sides, through, margins, via, no vacancy, fixed segment');
const mm=1000/25.4;
function radio(rot=0,side=1,name='ESP32-WROOM-32E'){
 const p={...part(900,900),name:'',getState_ManufacturerId:()=>name,layer:side,rotation:rot,designator:'U1'};
 const c=Math.cos(rot*Math.PI/180),s=Math.sin(rot*Math.PI/180);
 for(const [n,x,y] of [[1,-8.75,0],[14,-8.75,-16.51],[38,8.75,0]]){
  const a=side===2?-x:x;
  p.pins.push(pad(p.x+mm*(a*c-y*s),p.y+mm*(a*s+y*c),side,String(n)));
 }
 return p;
}
size=2000;parts=[radio()];const preview=await rf();assert(!preview.pass);assert.equal(writes,0);assert.equal(preview.zones.length,1);assert.throws(()=>ctx.hooks.guardRf38({rf38:preview}));
let r=await rf(true);assert(r.pass,JSON.stringify(r));assert.equal(writes,1);assert.equal(regions[0].layer,12);assert.equal(regions[0].ruleType.join(','),'5,6,7,8');
assert.equal((await rf(true)).changed,0);assert.equal(writes,1);
for(const angle of [0,90,180,270])for(const side of [1,2]){
 parts=[radio(angle,side)];r=await rf(true);assert(r.pass,JSON.stringify(r));
 const [l,b,x,y]=r.zones[0].box;
 assert([b>900,x<900,y<900,l>900][angle/90]);
 const s=await scene(),w={layer:15,x1:l-50,y1:(b+y)/2,x2:x+50,y2:(b+y)/2,width:5,net:'X'};
 assert(ctx.hooks.conflict70(s,w).some(m=>m.includes('天线')));
 assert(ctx.hooks.conflict70(s,{...w,x1:l+5,x2:l+5,layer:12}).some(m=>m.includes('天线')));
}
parts=[radio()];await rf(true);
pours=[{primitiveId:'P',layer:1,complexPolygon:shape([0,0,2000,2000])}];
let ff=[{path:shape([0,0,2000,2000]),lineWidth:0,fill:true}];fills=[{getState_PourFills:()=>ff,getState_PourPrimitiveId:()=>'P'}];
assert(!(await audit()).pass);ff=[{path:{getSource:()=>[shape([0,0,2000,2000]).getSource(),shape([500,920,1300,1300]).getSource()]},fill:true}];assert((await audit()).pass,JSON.stringify(await audit()));
ff=[{path:{getSource:()=>['?']}}];assert(!(await audit()).pass);
fills=[];pours=[];regions[0].primitiveLock=true;parts=[radio(90)];await assert.rejects(rf(true),/锁定/);
regions=[];parts=[radio(0,1,'ESP32-WROOM-32UE')];assert.equal((await rf()).zones.length,0);
parts=[radio(0,1,'ANTENNA-X')];assert(!(await rf()).pass);const opt={ref:'U1',boundsMil:[700,980,1080,1200],source:'mock drawing 1'};assert((await rf(true,opt)).pass);parts[0].x++;assert(!(await rf()).pass);
{
 const scene=()=>cmd('inspect-scene',{rfRequired:false});
 size=2000;regions=[];parts=[radio()];let s=await scene();
 assert.equal(s.rf38.zones.length,1);assert(!s.rf38.skipped);
 const owner=s.parts[0],m={id:owner.id,x:1180,y:900,rotation:90,layer:1};
 const next=ctx.hooks.projectRf761(s,[m]),[l,b,x,y]=next.rf38.zones[0].box;
 assert(x<1180&&s.rf38.zones[0].box[1]>900);
 for(const side of [1,2]){
  parts=[radio(),{...part((l+x)/2,(b+y)/2),layer:side,id:'other',designator:'C2'}];
  s=await scene();
  const test=ctx.hooks.layout39(s,{},[m],new Set(),new Set([owner.id]));
  assert(test.issues.some(q=>q.why.includes('天线净空')),JSON.stringify(test));
 }
 parts=[radio(),{...part(900,1050),layer:2,id:'other',designator:'C2'}];
 s=await scene();assert(s.rf38.intrusions.includes('other'));
 assert.throws(()=>ctx.hooks.guardRf38(s));
 parts=[radio(0,1,'ESP32-S3-WROOM-1')];
 assert((await scene()).rf38.unresolved.length);
 parts=[radio(0,1,'ESP32-WROOM-32UE')];assert((await scene()).rf38.skipped);
 parts=[part()];regions=[{primitiveId:'block',layer:12,ruleType:[2],complexPolygon:shape([80,80,120,120])}];
 s=await scene();assert(ctx.hooks.layout39(s).issues.some(q=>q.why.includes('保护区')));
 regions=[];parts=[radio()];await rf(true);regions[0].ruleType.push(2);
 parts=[radio(90)];const count=writes;
 await assert.rejects(rf(true),/额外规则/);assert.equal(writes,count);
 regions=[];parts=[];
 console.log('PASS antenna auto detect, projected relocation, reverse face body, unknown model, external version, rule 2, protected custom rules');
}

console.log('PASS RF preview, multi-layer create, reuse, rotate, mirrored, wires, vias, fill/hole, unknown, lock, 32UE, custom stale');
{
 const {layout39,settle39,at39,rank39,routeStats39,flipReason39,polySilk39}=ctx.hooks;
 size=800;labels=[];parts=[part(80,80),{...part(220,80),id:'q',designator:'R2'}];free=[];lines=[];vias=[];regions=[];pours=[];fills=[];arcs=[];
 const second=(x,y,locked=false)=>({...label(x,y,locked),primitiveId:'T2',parentPrimitiveId:'q',getState_ParentPrimitiveId(){return this.parentPrimitiveId}});
 labels=[label(160,145,true),second(161,145)];
 let r=await audit();assert(!r.pass&&r.silk.print.kinds['文字与文字']===1,JSON.stringify(r.silk));
 r=await spread();assert(r.pass&&r.movedCount===1,JSON.stringify(r));assert.equal(labels[0].x,160);
 assert.equal((await spread()).movedCount,0);
 labels=[label(160,145,true),second(202,145,true)];
 assert(!(await spread()).pass);assert((await cmd('pcb-audit',{silkGapMil:1})).pass);
 labels[1].layer=4;parts[1].layer=2;labels[1].x=160;assert((await audit()).pass);
 parts[1].layer=1;labels=[label(218,76)];assert((await audit()).silk.print.kinds['文字与封装外框']);assert((await spread()).pass);
 labels=[label(115,100)];lines=[line(3)];assert((await audit()).silk.print.kinds['文字与丝印线']);assert((await spread()).pass);
 labels=[];parts=[];lines=[line(3),{...line(3),primitiveId:'b',startX:125,endX:125,startY:55,endY:140}];
 assert((await audit()).silk.print.kinds['丝印线与丝印线']);assert(!(await spread()).pass);
 lines[1].layer=4;assert((await audit()).pass);lines[1]={...line(),primitiveId:'b',startX:150,endX:150,endY:140};assert((await audit()).pass);
 lines[1]={...line(),primitiveId:'b'};assert(!(await audit()).pass);lines=[];
 const sq=polySilk39({primitiveId:'pg',lineWidth:5,polygon:shape([30,30,120,120])},3);assert.equal(sq.length,4);
 console.log('PASS silk IDs, locked, clearance, opposite faces, foreign outline, lettering vs stroke, crossing, duplicate, corner, polyline and idempotence');
 const smd=(x,y,id,ref)=>({...part(x,y),id,designator:ref,footprint:{uuid:'RC',libraryUuid:'lib'},pins:[{...pad(x-19,y,1,'1'),net:'N'},{...pad(x+19,y,1,'2'),net:'GND'}]});
 let reads=0;
 eda.lib_Footprint={getGeometry:()=>{reads++;return {pads:[{padNumber:'1',x:-19,y:0},{padNumber:'2',x:19,y:0}],bodyBBox:{minX:-35,minY:-18,maxX:35,maxY:18},fullBBox:{minX:-44,minY:-28,maxX:44,maxY:28}}}};
 parts=[smd(100,110,'p','R1'),smd(175,110,'q','C1')];
 let s=await scene();assert.equal(reads,1);assert.equal(s.parts[0].source39,'footprint');assert.equal(s.parts[0].full39[2],144);
 r=await audit();assert(!r.pass&&r.placement.count&&r.silk.print.kinds['封装外框与封装外框'],JSON.stringify(r.placement));
 const initial=[{id:'q',x:100,y:110,rotation:0}];
 const fix=settle39(s,{},initial);
 assert.equal(fix.fixes.length,1);assert(!fix.moves[0].layer);assert(layout39(s,{},fix.moves).pass);
 const rot=at39(s.parts[0],{x:120,y:110,rotation:90,layer:2});assert.equal(rot.pins[0].y,129);assert.equal(rot.pins[0].layer,2);
 size=125;parts=[smd(62,62,'p','R1'),smd(62,62,'q','C1')];s=await scene();
 const target=[{id:'q',x:62,y:62,rotation:0}];
 const back=settle39(s,{},target);assert.equal(back.moves[0].layer,2,JSON.stringify(back));assert(layout39(s,{},back.moves).pass);
 for(const a of [{allowBack:false},{fixedRefs:['C1']},{ports:{C1:{}}},{frontOnly:['C1']}])assert(!settle39(s,a,target).fixes.length);
 const prev=await cmd('placement-check',{moves:back.moves});assert(prev.pass&&prev.expected[0].layer===2);
 assert(!(await cmd('placement-check',{expected:prev.expected})).pass);
 const edit=await cmd('edit-scan',{changes:[{id:'q',ref:'C1',op:'move',layer:2}]});assert.equal(edit.moves[0].layer,2);assert(!edit.problems.length,JSON.stringify(edit.problems));
 const common={zones:[{title:'电阻与电容',anchor:'R1',refs:['R1','C1']}],returnPlan:{net:'GND',mode:'pour',layer:2}};
 const check=await cmd('quality-check',{moves:target,...common,fit39:true});assert.equal(check.adjusted39.moves[0].layer,2);assert(check.pass,JSON.stringify(check.issues));
 assert(!(await cmd('quality-check',{moves:target,...common,fit39:true,allowBack:false})).pass);
 const polar={...s,parts:[s.parts[0],{...s.parts[1],name:'有极性电容'}]};
 assert.equal(settle39(polar,{approvedBackRefs:['C1']},target).fixes.length,0);
 assert.equal(settle39({...s,active:[1]}, {},target).fixes.length,0);
 const p=s.parts[1];
 for(const v of [{...p,locked:true},{...p,ref:'J1'},{...p,device:'tantalum'},{...p,pins:[{...p.pins[0],hole39:true},p.pins[1]]}])assert(flipReason39(s,v,back.moves[0],{}));
 const w=(x1,y1,x2,y2,layer=1)=>({x1,y1,x2,y2,net:'N',layer,width:6});
 assert(flipReason39({...s,wires:[w(43,62,43,109)]},p,back.moves[0],{}));
 parts[1].layer=2;assert(!(await cmd('placement-check',{expected:prev.expected})).pass);
 for(const k of parts[1].pins){k.layer=2;k.x=124-k.x}
 assert((await cmd('placement-check',{expected:prev.expected})).pass);
 parts[1].pins[0].net='BAD';assert(!(await cmd('placement-check',{expected:prev.expected})).pass);parts[1].pins[0].net='N';
 parts[1].pins[1].hole=['ROUND',6];assert(!(await cmd('placement-check',{expected:prev.expected})).pass);delete parts[1].pins[1].hole;
 labels=[{...second(50,100),value:'C1',layer:3}];assert(!(await cmd('placement-check',{expected:prev.expected})).pass);
 assert((await audit()).silk.print.kinds['位号与元件安装面不符']);labels=[];
 parts[0].pins[1].layer=12;assert(!(await audit()).placement.pass);
 size=800;parts=[{...part(100,100),unknown:true}];assert(!(await audit()).placement.pass);
 assert((await cmd('pcb-audit',{bodies:{R1:[-.3,-.3,.3,.3]}})).placement.pass);
 console.log('PASS footprint extents, per-read cache, preview, front-first, flip, edit, locks, protected, wired, through, unknown, layer and net readback');
 parts=[{...part(350,200),id:'U',designator:'U1'}];free=[{...pad(100,200),net:'N'},{...pad(600,200,1,'2'),net:'N'}];
 const route=segments=>cmd('manual-segment',{net:'N',reason:'验证走线建议',checkOnly:true,segments});
 const zig=[w(100,200,155,255),w(155,255,545,255),w(545,255,600,200)];
 let v=await route([w(100,200,600,200)]);assert(v.routeStyle.measured.underMil>0&&v.routeStyle.improved.underMil===0,JSON.stringify(v));
 assert((await route(v.routeStyle.preferred)).safe);
 parts=[];v=await route(zig);assert.equal(v.routeStyle.preferred.length,1);assert.equal(v.routeStyle.improved.bends,0);
 s=await scene();assert(!rank39(s,{preservePath:true},zig).preferred);
 const three=[zig[0],{...zig[1],layer:2},zig[2]];
 v=await route(three);assert(!v.safe&&v.missingTransitions.length===2&&v.routeStyle.avoidedLayerChanges===2);assert.equal(v.routeStyle.preferred.length,1);
 assert((await route(v.routeStyle.preferred)).safe);
 await assert.rejects(()=>cmd('manual-segment',{net:'N',reason:'测试未连接的换层',segments:three}),/同网通孔/);
 vias=[155,545].map((x,i)=>({net:'N',primitiveId:'v'+i,x,y:255,diameter:18,holeDiameter:9,viaType:0}));
 v=await route(three);assert(v.safe&&!v.routeStyle.preferred);vias=[];
 free.push({...pad(350,255,1,'t'),net:'N'});v=await route(zig);assert(!v.routeStyle.preferred);free.pop();
 free.push({...pad(350,200,1,'x'),net:'P'});v=await route(zig);assert(!v.routeStyle.preferred);
 s=await scene();assert.equal(routeStats39(s,{},[zig[0],{...zig[1],layer:2},zig[2]],true).changes,2);
 const metrics=routeStats39({...s,vias:[{net:'N'},{net:'GND'}]}, {},zig);
 assert.equal(metrics.signalVias,1);assert.equal(metrics.vias,2);assert.equal(metrics.bends,2);
 console.log('PASS tracecheck detour, simplify, preserve tuning, reject obstructed shortcut, layer changes and separate ground vias');
 size=1500;free=[];vias=[];lines=[];parts=Array.from({length:100},(_,i)=>smd(100+i%10*131,115+Math.floor(i/10)*111,String(i),'R'+(i+1)));
 labels=parts.map((p,i)=>({...label(p.x-15,p.y-6),primitiveId:'text'+i,parentPrimitiveId:p.id,value:p.designator,getState_ParentPrimitiveId(){return this.parentPrimitiveId}}));
 for(let i=1;i<100;i+=2)Object.assign(labels[i],{x:labels[i-1].x,y:labels[i-1].y});
 const dense=await audit();assert.equal(dense.silk.print.kinds['文字与文字'],50);
 r=await spread();assert(r.pass&&r.movedCount===100,JSON.stringify(r.silk).slice(0,275));assert.equal((await spread()).movedCount,0);
 assert((await audit()).pass);console.log('PASS 100 footprints, 100 overlapping labels, 50 text pairs to zero, stable repeat');

}

{
 const {designSession}=await load('tools/lib/design.mjs'),{stateGet}=await load('tools/lib/parts.mjs');
 const {policy,origin}=await load('tools/lib/plugin.mjs'),{capabilities}=await load('tools/lib/manager.mjs');
 const pack=(id,x,y)=>({...part(x,y),id,designator:'R'+id,footprint:{uuid:'RC',libraryUuid:'lib'},pins:[{...pad(x-19,y,1,'1'),net:'N'},{...pad(x+19,y,1,'2'),net:'GND'}]});
 size=800;parts=[pack('1',120,120),pack('2',240,120)];lines=[];free=[];labels=[];vias=[];let defect=false;
 
 const hub={
  async call(n,a={}){
   if(n==='current-project')return {uuid:'P'};
   if(n==='ping')return {extensionId:policy.uuid,version:origin.version,policyId:origin.policyId,commands:[...capabilities,...Object.keys(ctx.table)]};
   if(!ctx.table[n])throw Error('Unexpected call '+n);
   return ctx.table[n](a);
  },
  async invoke(n,args=[]){
   if(n==='eda.sys_FileManager.getDocumentSource')return JSON.stringify({parts,lines,labels});
   if(n==='eda.pcb_PrimitiveComponent.getAllPrimitiveId')return parts.map(q=>q.id);
   if(n==='eda.pcb_PrimitiveComponent.modify'){
    const [id,m]=args,p=parts.find(q=>q.id===id),flip=m.layer&&m.layer!==p.layer;
    for(const k of p.pins){k.x=m.x+(flip?-1:1)*(k.x-p.x);k.y+=m.y-p.y;if(flip&&!defect)k.layer=m.layer;}
    if(flip)for(const l of labels)if(l.parentPrimitiveId===p.id)l.layer=m.layer+2;
    Object.assign(p,m);return p;
   }
   throw Error('unexpected invoke '+n)
  }
 };
 eda.pcb_PrimitiveLine.create=(net,layer,startX,startY,endX,endY,lineWidth)=>{const q={net,layer,startX,startY,endX,endY,lineWidth,primitiveId:'route'+lines.length};lines.push(q);return q};
 const session=designSession(()=>hub,async()=>['valid'],async()=>[]);
 const go=(action,details={})=>session.step({action,details});
 try{
  const task=await go('rework',{scope:'模拟板布局返工及背面测试'});assert(task.rework);
  const common={zones:[{title:'测试',anchor:'R1',refs:['R1','R2']}],returnPlan:{net:'GND',mode:'pour',layer:2}};
  const overlap={id:'2',x:120,y:120,rotation:0};
  const temp=(id,locked)=>({...label(120,260,locked),primitiveId:'letter'+id,parentPrimitiveId:id,getState_ParentPrimitiveId(){return this.parentPrimitiveId}});
  labels=[temp('1',true),temp('2',true)];
  const same=[{...overlap,x:240}];
  await assert.rejects(()=>go('preview',{...common,moves:same}),/丝印冲突/);
  labels[1].primitiveLock=false;
  const testInk=await go('preview',{...common,moves:same});assert.equal(testInk.report.silkPreview.planned,1);
  assert.equal(labels[1].x,120);assert.equal(labels[1].y,260);
  const writtenInk=await go('apply');assert(writtenInk.pass&&writtenInk.silkSpread.movedCount===1);
  labels=[];
  const pre=await go('preview',{...common,moves:[overlap]});
  assert(pre.report.pass&&pre.report.adjusted39.fixes[0].to[2]===1);assert.equal(parts[1].x,240);
  const wrote=await go('apply');assert(wrote.pass);assert((await audit()).pass);
  const attr=(id,x,y,side=3)=>({...label(x,y),primitiveId:'text'+id,parentPrimitiveId:id,value:'R'+id,layer:side,getState_ParentPrimitiveId(){return this.parentPrimitiveId}});
  labels=[attr('1',125,213),attr('2',125,213),{...attr('3',125,213,4),key:'Value',primitiveLock:true}];
  const revise=await go('edit',{doc:'D',changes:[{op:'move',id:'2',ref:'R2',layer:2}],reason:'空出正面走线空间'});
  assert(revise.pass,JSON.stringify(revise.problems));const edited=await go('edit_apply',{doc:'D',token:revise.token});assert.equal(parts[1].layer,2);assert.equal(edited.silkMoves,1);assert.equal(labels[2].x,125);
  const undo=await go('undo_move',{doc:'D'});assert(undo.pass);await go('edit_apply',{doc:'D',token:undo.token});assert.equal(parts[1].layer,1);
  await go('preview',{...common,moves:[{...overlap,layer:2}]});assert((await go('apply')).pass);assert.equal(parts[1].layer,2);
  free=[{...pad(90,450,1,'A'),net:'N'},{...pad(700,450,1,'B'),net:'N'}];
  const test={doc:'D',net:'N',reason:'验证同网短直推荐',preferClean:true,layer:1,width:6,segments:[{x1:90,y1:450,x2:140,y2:500},{x1:140,y1:500,x2:650,y2:500},{x1:650,y1:500,x2:700,y2:450}]};
  assert.equal((await go('tracecheck',test)).routeStyle.preferred.length,1);
  const plain=await go('trace',test);assert(plain.verified&&plain.routeStyle.selected.bends===0);assert.equal(lines.length,1);
  {
   const {sheet71,route40}=ctx.hooks;
   const pins=[40,120,200,280,360].map((x,i)=>({id:'sym'+i,x,y:80,ref:'X'+i,pins:[{x,y:80,number:'1'}]}));
   const sheet={parts:pins,wires:[],labels:[],frames:[[0,0,400,200]]};
   const expected=Object.fromEntries(pins.map((p,i)=>[p.ref+'.1',i===4?null:'BUS']));
   const plan={expected,lessons:[],nc:{'X4.1':'保留脚不接'}};
   const actual={components:pins.map((p,i)=>({props:{Designator:p.ref},pinInfoMap:[{number:'1',net:i===4?'':'BUS'}]}))};
   const w=sheet71(sheet).complete40({expected});
   assert.equal(w.items.length,3,JSON.stringify(w));
   sheet.wires=w.items.map((p,i)=>({...p,id:'sch'+i}));
   assert(sheet71(sheet).check(plan,actual).pass);
   assert.equal(sheet71(sheet).complete40({expected}).items.length,0);
   sheet.wires.splice(1,1);
   assert(!sheet71(sheet).check(plan,actual).pass,'two disconnected groups with identical net name');
   assert.equal(sheet71(sheet).complete40({expected}).items.length,1);
   sheet.frames=[[0,0,150,200],[151,0,400,200]];
   assert.equal(sheet71(sheet).complete40({expected,frameLabels:false}).items.length,0);
   const cross=sheet71(sheet).complete40({expected});assert.equal(cross.items.length,2);
   assert(cross.items.every(p=>!p.to&&p.direction));
   console.log('PASS SCH four terminals, explicit NC, split groups, gap repair, repeat, frames');
   {
    const origDoc=eda.dmt_SelectControl.getCurrentDocumentInfo;
    const rawSource=eda.sys_FileManager.getDocumentSource;
    const sw=[];
    eda.dmt_SelectControl.getCurrentDocumentInfo=()=>({uuid:'S',documentType:1});
    eda.sys_FileManager.getDocumentSource=()=>JSON.stringify({fixture:'sheet',sw});
    eda.sch_PrimitiveComponent={getAllPrimitiveId:()=>pins.map(p=>p.id),get:([id])=>{const p=pins.find(t=>t.id===id);return [{componentType:'part',designator:p.ref,x:p.x,y:p.y}]},getAllPinsByPrimitiveId:id=>pins.find(t=>t.id===id).pins.map(k=>({...k,pinNumber:k.number}))};
    eda.sch_PrimitiveWire={getAllPrimitiveId:()=>sw.map(p=>p.id),get:([id])=>[sw.find(p=>p.id===id)],create(line,net){const obj={id:'sch'+sw.length,line,net};sw.push(obj);return obj}};
    eda.sch_Netlist={getNetlist:()=>actual};
    const arg={doc:'S',expected,op:'complete'};
    const planned=await cmd('schematic-tools',arg);
    const routes=planned.items.map(p=>[p.net,p.points]);
    assert.equal(routes.length,3);
    await assert.rejects(()=>cmd('sch-batch40',{...arg,routes:[]}),/预检/);
    assert.equal(sw.length,0);assert.equal((await cmd('sch-batch40',{...arg,routes})).created,3);
    const rep=await cmd('schematic-tools',{op:'check',doc:'S',plan});
    assert(rep.pass,JSON.stringify(rep));
    await assert.rejects(()=>cmd('sch-batch40',{...arg,routes}),/预检/);
    assert.equal(sw.length,3);
    eda.dmt_SelectControl.getCurrentDocumentInfo=origDoc;eda.sys_FileManager.getDocumentSource=rawSource;
    console.log('PASS extension schematic atomic preflight, one batch, netlist and geometry readback, stale replay rejected');
   }
   {
    const source=readFileSync(join(pkg,'tools/lib/design.mjs'),'utf8'),context={};
    vm.runInNewContext(source.slice(source.indexOf('function classifyNet91'),source.indexOf('function withNetRuleWidth'))+';this.api={size40,netRuleViolations}',context);
    const {size40,netRuleViolations}=context.api;
    const m={net:'LOAD',currentA:3,copperOz:1,riseC:10,minWidthMil:6,widthMil:6,minViaHoleMil:12};
    const z=size40(m,1);assert(size40(m,15).width>z.width*2);
    assert(size40({...m,copperOz:2}).min<z.min);
    assert(size40({...m,maxDropMv:5,lengthMm:100,resistivityOhmMm2M:.018}).width>z.width);
    assert.throws(()=>size40({...m,riseC:undefined}));
    assert.throws(()=>size40({...m,currentA:20},15));
    assert.equal(netRuleViolations({netRules:{LOAD:m}},{wires:[{net:'LOAD',width:10,layer:1}],vias:[{net:'LOAD',hole:8}]}).length,2);
    console.log('PASS inner/outer layer, copper thickness, drop, incomplete inputs, current limits, trace and via audit');
   }

   const saved={free,lines,vias,regions,pours,fills};
   const p=(x,y,n,net='MOTOR',layer=1)=>({...pad(x,y,layer,n),net});
   free=[p(100,350,'A'),p(300,350,'B'),p(640,350,'C'),p(300,680,'D'),p(480,350,'Z','OTHER')];
   lines=[];vias=[];pours=[];fills=[];regions=[];
   const opts={doc:'D',net:'MOTOR',complete:true};
   const rules=await go('netRules',{applyEda:false,nets:{MOTOR:{currentA:3,copperOz:1,riseC:10}}});
   const mw=rules.rules.find(r=>r.net==='MOTOR').widthMil;
   assert(mw>=54&&mw<56,mw);
   assert(rules.rules.some(r=>r.net==='GND'));
   await assert.rejects(()=>go('tracecheck',{doc:'D',net:'MOTOR',reason:'细线拦截测试',x1:100,y1:350,x2:300,y2:350,layer:1,width:8}),/下限/);
   const pre=await go('tracecheck',opts);
   assert.equal(lines.length,0);assert(pre.segmentCount>=3,JSON.stringify(pre));assert.equal(pre.plans[0].groups,1,JSON.stringify(pre));
   eda.pcb_Document={getCalculatingRatlineStatus:()=>'active',getRatlines:()=>({items:[],hasMore:false,total:0})};
   eda.pcb_PrimitiveVia.getAllPrimitiveId=()=>vias.map(v=>v.primitiveId);
   const r=await go('trace',opts);
   assert.equal(r.applied.length,1);assert(lines.every(w=>w.lineWidth===mw));assert(!r.gaps.some(g=>g.net==='MOTOR'));assert(r.gaps.some(g=>g.net==='GND'));
   assert(!r.pass,'unrelated R1/R2 remain unconnected');
   const n=lines.length;assert.equal((await go('trace',opts)).applied.length,0);assert.equal(lines.length,n);
   console.log('PASS PCB four terminals, detour, width',mw,'mil, segments',n,'repeat 0, missing endpoints block pass');
   free=[p(100,450,'M','CROSS',1),p(650,450,'N','CROSS',2)];lines=[];vias=[];
   const optCross={doc:'D',net:'CROSS',complete:true};
   const blocked40=await go('tracecheck',optCross);assert.equal(blocked40.segmentCount,0);
   vias=[{primitiveId:'cross',viaType:0,x:400,y:450,net:'CROSS',diameter:24,holeDiameter:12}];
   const linked=await go('trace',optCross);assert.equal(linked.segmentCount,2,JSON.stringify(linked));
   assert(!linked.gaps.some(g=>g.net==='CROSS'));assert.equal(vias.length,1);vias=[];
   console.log('PASS separate copper layers blocked without via, existing through-via reused');
   const api=eda.pcb_PrimitiveLine,create=api.create;
   free=[p(100,420,'A','SIG'),p(550,420,'B','SIG')];lines=[];
   {
    const original=eda.sys_FileManager.getDocumentSource;
    let reads=0;
    eda.sys_FileManager.getDocumentSource=()=>{reads++;return original()};
    const sample={doc:'D',net:'SIG',reason:'同一条线路回读次数',layer:1,width:6,x1:100,y1:420,x2:550,y2:420};
    lines=[];
    const start=performance.now();
    const got=await go('trace',sample);
    assert(got.verified);assert.equal(reads,1);
    console.log('PASS direct trace one detailed source read, ms',+(performance.now()-start).toFixed(2));
    eda.sys_FileManager.getDocumentSource=original;lines=[];
   }

   api.create=(net,l,x,y,u,v,width)=>{lines=[];return create(net,l,100,420,550,420,width)};
   const merged=await go('trace',{doc:'D',net:'SIG',layer:1,reason:'合并线回读测试',segments:[{x1:100,y1:420,x2:300,y2:420},{x1:300,y1:420,x2:550,y2:420}]});
   assert(merged.verified&&lines.length===1);api.create=create;
   console.log('PASS editor merged two segments into one');
   lines=[];free=[p(100,350,'M','RETURN')];
   eda.pcb_Net={getAllNetsName:()=>['RETURN']};
   let rebuilt=0;
   const area=(id,l)=>({primitiveId:id,net:'RETURN',layer:l,complexPolygon:shape([35,290,750,750]),getState_PrimitiveId:()=>id,rebuildCopperRegion:()=>{rebuilt++}});
   pours=[area('T',1),area('B',2)];eda.pcb_PrimitivePour.get=id=>pours.find(p=>p.primitiveId===id);
   const top=shape([35,290,750,750]).getSource(),hole=shape([290,440,490,580]).getSource();
   const rows=(id,arr)=>({getState_PourPrimitiveId:()=>id,getState_PourFills:()=>arr});
   fills=[rows('T',[{fill:true,id:'f1',lineWidth:0,path:{getSource:()=>[top,hole]}}]),rows('B',[{fill:true,id:'f2',lineWidth:0,path:{getSource:()=>top}}])];
   const a={doc:'D',net:'RETURN',hole:12,diameter:24,count:8,preview:true};
   let view=await go('stitch',a);assert.equal(view.count,1,JSON.stringify(view));assert.equal(rebuilt,0);
   const invalid=await go('stitch',{...a,positions:[{x:400,y:500}]});assert.equal(invalid.count,0);assert(invalid.rejected.length);
   regions=[{primitiveId:'deny',layer:1,complexPolygon:shape([35,290,750,750]),ruleType:[6]}];
   assert.equal((await go('stitch',a)).count,0);regions=[];
   eda.pcb_PrimitiveVia.create=(net,x,y,hole,diameter)=>{
    const v={primitiveId:'v'+vias.length,net,x,y,holeDiameter:hole,diameter,viaType:0};
    for(const k of Object.keys(v))v['getState_'+k[0].toUpperCase()+k.slice(1)]=()=>v[k];
    vias.push(v);return v;
   };
   eda.pcb_PrimitiveVia.get=id=>vias.find(v=>v.primitiveId===id);
   const fixed=await go('stitch',{...a,preview:false});
   assert(fixed.pass&&fixed.count===1,JSON.stringify(fixed));assert.equal(rebuilt,4);
   assert.equal((await go('stitch',{...a,preview:false})).count,0);
   assert.equal(vias.length,1);
   vias=[];
   for(const q of pours)Object.assign(q,{getState_PourName:()=>q.primitiveId,getState_Net:()=>q.net,getState_Layer:()=>q.layer,getState_ComplexPolygon:()=>q.complexPolygon});
   const coupled=await go('pour',{doc:'D',net:'RETURN',layer:2,name:'B',left:35,bottom:290,right:750,top:750,stitch:true});
   assert.equal(coupled.stitch.count,1,JSON.stringify(coupled));assert(coupled.stitch.pass);
   console.log('PASS pour+stitch chain, verified via and refill');
   fills=[rows('T',[{polygon:['ARC',0,0]}]),fills[1]];assert((await go('stitch',a)).blocked);
   console.log('PASS actual fill, void, region, 2→1 clusters after refill, 1 via, repeat 0, unknown shape blocked');
   ({free,lines,vias,regions,pours,fills}=saved);
  }



  defect=true;const mv={...overlap,x:300,layer:1};await go('preview',{...common,moves:[mv]});
  await assert.rejects(()=>go('apply'),/焊盘翻面异常/);
  assert.equal(stateGet('task74:'+task.id).task.readback.operation,'apply');
  console.log('PASS designSession preview, apply, edit, undo, flip, optimized trace write + readback, injected stale pad stops subsequent writes');
 }finally{session.close()}
}

const {recordUsage,usage}=await load('tools/lib/usage38.mjs');
const err=()=>({isError:true,content:[{text:'mock-private'}]});recordUsage('trace',{private:'hidden'},err(),Date.now());assert.equal(recordUsage('trace',{private:'hidden'},err(),Date.now()).content.length,2);
assert.equal(usage().duplicates,1);assert.equal(usage().errors,2);const f=join(dir,'eda-ai-router/local/0.88.1/usage');assert(!/hidden|private/.test(readFileSync(join(f,readdirSync(f)[0]),'utf8')));
const {withPet,petStart,petResult}=await load('tools/lib/pet.mjs');
for(const [action,phase] of [['silkSpread','issue'],['antennaKeepout','step'],['pcbAudit','issue']]){
 await withPet('eda_design',{action,details:{kind:'pcb'}},()=>{petStart();petResult({pass:phase==='step'});return {}});
 const state=JSON.parse(readFileSync(join(dir,'eda-ai-router/pet-0762/state.json'),'utf8'));assert.equal(state.phase,phase);assert([3,4].includes(state.stage));
}
const {pagedParts,clippedPart}=await load('pet/constraints.mjs');
function testScene(v){
 const data=readFileSync(resolve(v===760?'build/AI布线助手-0.88.1/bridge/tools/lib/design.mjs':'tests/baseline-scene37.js'),'utf8'),box={pagedParts,clippedPart};
 vm.runInNewContext(data.slice(data.indexOf('const sceneStash82='),data.indexOf('function url(s)'))+';this.filter=sceneFilter82',box);
 return box.filter;
}
const sample={document:doc,parts:Array.from({length:40},(_,i)=>({...part(),id:'c'+i,ref:'R'+i,pins:Array.from({length:4},(_,n)=>pad(100,120,1,n+''))})),wires:Array.from({length:100},(_,i)=>({...line(1),id:'l'+i})),labels:[label(100,100)]};
const bytes=x=>Buffer.byteLength(JSON.stringify(x));
const old=testScene(37),now=testScene(760);
const before=bytes(old(sample)),after=bytes(now(sample));
assert(after<before*.5);assert(now(sample,{ref:'R5'}).parts[0].pins.length);assert.equal(now(sample,{diff:true}).diff.from,null);
const delta=now({...sample,labels:[]},{diff:true});assert(!delta.parts);assert(delta.diff.changes.labels);
console.log('PASS usage, pet state, default scene bytes',before,after,'diff',bytes(delta));
