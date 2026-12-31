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
 pcb_PrimitiveRegion:{getAll:()=>regions,create(layer,complexPolygon,ruleType,regionName){writes++;const v={primitiveId:'region'+writes,layer,complexPolygon,ruleType,regionName};regions.push(v);return v},modify(id,p){writes++;return Object.assign(regions.find(q=>q.primitiveId===id),p)}}
};
const ctx={eda};
vm.runInNewContext(dist.replace('return __toCommonJS(index_exports);','globalThis.table=COMMANDS;globalThis.hooks={paths40,chamfer43,smooth43,conflict70,fillOverlap38,guardRf38,layout39,settle39,at39,rank39,routeStats39,silk39,measureParts39,scene70,flipReason39,polySilk39,sheet71,islands82,planIslands40,surfaces40,route40};return __toCommonJS(index_exports);'),ctx);
const cmd=(name,args={})=>ctx.table[name]({doc:'D',...args});
const audit=()=>cmd('pcb-audit'),spread=()=>cmd('spread-labels'),scene=()=>cmd('inspect-scene'),rf=(apply=false,args={})=>cmd('antenna-keepout',{apply,...args});
const part=(x=100,y=100)=>({id:'p',designator:'R1',name:'R',x,y,layer:1,pins:[]});
const label=(x,y,locked=false)=>({primitiveId:'T',parentPrimitiveId:'p',key:'Designator',value:'R1',valueVisible:true,x,y,fontSize:18,layer:3,primitiveLock:locked,getState_Key(){return this.key},getState_X(){return this.x},getState_Y(){return this.y},getState_ParentPrimitiveId(){return 'p'},setState_X(v){this.x=v},setState_Y(v){this.y=v},done(){}});
const pad=(x,y,layer=1,n='1')=>({primitiveId:n,padNumber:n,x,y,layer,pad:['RECT',20,20]});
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
   if(n==='eda.sys_FileManager.getDocumentSource')return source43();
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
 const {readChapter,handbookMatch}=await load('tools/lib/handbook.mjs');
 for(const [q,k] of [['四层板','four-layer'],['直角','routing45'],['泪滴','teardrop'],['射频','rf'],['RF','rf'],['放置慢','fast-placement']])assert.equal(handbookMatch({q}).chapter,k);
 for(const q of ['普通单片机','ESP32','无需射频','普通四层板','布线'])assert.notEqual(handbookMatch({q}).chapter,'rf');
 for(const k of ['layout','pcb','routing','fast-placement','teardrop','routing45','four-layer'])assert(!/antennaKeepout|WROOM|AIRF38|馈线/.test(readChapter(k)));
 assert(readChapter('rf').includes('antennaKeepout'));assert(readChapter('routing-detail').length>2500);
 console.log('PASS focused handbook, positive and negative RF requests, retained detailed chapters');
 let cds=[],solids=[],dirty=false,layerCalls=0;
 const source43=()=>cds.map(l=>JSON.stringify({type:'LAYER',id:'L'+l.id})+'||'+JSON.stringify({use:!!l.layerStatus,layerId:l.id})+'|').join('\n')+'\n{"type":"TEST","id":"data"}||'+JSON.stringify({parts,lines,vias,free,dirty,solids:solids.map(q=>q.primitiveId),pours:pours.map(q=>q.primitiveId)});
 const layer=(id,layerStatus=1,locked=false,type='SIGNAL')=>({id,name:'copper'+id,layerStatus,locked,type});
 cds=[layer(2),layer(1),layer(15,0),layer(16,0)];
 const four=()=>[layer(2),layer(16),layer(15,2),layer(1),layer(17,0),layer(3,1,false,'SILKSCREEN')];
 eda.pcb_Layer={getAllLayers:()=>cds,setTheNumberOfCopperLayers(n){assert.equal(n,4);layerCalls++;cds=four();return true}};
 eda.sys_FileManager.getDocumentSource=source43;
 eda.pcb_PrimitiveFill={getAll:()=>solids,get:id=>solids.find(q=>q.primitiveId===id),create(layer,complexPolygon,net,fillMode){
  const g={layer,complexPolygon,net,fillMode,primitiveId:'F'+solids.length};solids.push(g);return g;
 }};
 const via=(x,y,net='N')=>({x,y,net,viaType:0,diameter:32,holeDiameter:14,primitiveId:'V'+x});
 const round=(x,y,net='N',layer=1)=>({...pad(x,y,layer,'P'+x+net),net,pad:['ELLIPSE',40,40]});
 const wire=(x,y,u,v,net='N',layer=1,lineWidth=6)=>({startX:x,startY:y,endX:u,endY:v,lineWidth,net,layer,primitiveId:'W'+x+y+net});
 const approve=(p)=>({doc:'D',apply:true,previewId:p.previewId,reason:'离线验证设计操作'});
 try{
  parts=[radio()];size=2000;
  assert.equal((await scene()).rf38.zones.length,1);assert.equal(writes,0);
  assert.equal((await cmd('inspect-scene',{rfRequired:true})).rf38.zones.length,1);
  assert.equal(writes,0);
  regions=[{primitiveId:'K',layer:12,complexPolygon:shape([100,100,400,400]),ruleType:[5,6,7,8]}];
  assert(ctx.hooks.conflict70(await scene(),{net:'G',layer:1,x1:90,y1:230,x2:450,y2:230,width:6}).some(v=>v.includes('受限区域')));
  regions=[];parts=[pack('1',1550,1500)];assert((await scene()).rf38.skipped);console.log('PASS ordinary module skips RF engine, requested RF runs it, existing restricted area still blocks');
  await go('rework',{scope:'四层板离线测试',layers:4});
  const old=await go('stackup',{doc:'D',target:4});assert(old.change&&old.previewId);assert.equal(layerCalls,0);
  dirty=true;await assert.rejects(go('stackup',approve(old)),/预览/);assert.equal(layerCalls,0);
  lines=[wire(100,100,200,100)];assert((await go('stackup',{doc:'D',target:4})).blocked);lines=[];
  const pre=await go('stackup',{doc:'D',target:4}),applied=await go('stackup',approve(pre));
  assert(applied.verified&&applied.count===4&&layerCalls===1);assert.equal(applied.layers.map(q=>q.id).join(), '1,15,16,2');
  assert(applied.layers[1].hidden&&applied.layers[1].writable);
  await assert.rejects(go('stackup',approve(pre)),/预览/);await assert.rejects(go('stackup',{target:2}),/缩层/);
  await go('cancel');
  console.log('PASS 2 to 4 layers, hidden vs unused, stale approval, existing copper, downgrade, replay');
  parts[0].pins[0].net='SPARE';free=[round(140,400,'N',12),round(1460,400,'N',12)];
  regions=[1,2].map(l=>({primitiveId:'Z'+l,layer:l,complexPolygon:shape([690,10,760,1990]),ruleType:[5]}));
  const req={specs:[{net:'N',width:6,innerWidth:12}]};
  assert.equal((await cmd('route-plan',req)).plans[0].segments.length,0);
  const inner=await cmd('route-plan',{...req,innerSignals:[16]});
  assert(inner.plans[0].segments.every(w=>w.layer===16&&w.width===12)&&inner.plans[0].segments.length>0,JSON.stringify(inner));
  await cmd('manual-segment',{net:'N',segments:inner.plans[0].segments,reason:'内层走线验证'});assert.equal(lines[0].layer,16);
  lines=[];regions=[];
  for(const row of [layer(16,0),layer(16,1,true),layer(16,1,false,'PLANE')]){
   cds[1]=row;
   await assert.rejects(cmd('route-plan',{...req,innerSignals:[16]}),/内信号层/);
   await assert.rejects(cmd('manual-segment',{net:'N',segments:inner.plans[0].segments,reason:'内层走线验证'}),/该铜层/);
   await assert.rejects(cmd('board-copper',{action:'pour',layer:16}),/该铜层/);
  }
  cds=four();
  console.log('PASS default outer layers, explicit inner signal, inner width and write, locked/disabled/plane blocked');
  free=[round(140,400,'N',1)];
  const ring=[60,300,1100,820],rr=shape(ring);
  const area=(id,l)=>({primitiveId:id,net:'N',layer:l,complexPolygon:rr,getState_PrimitiveId:()=>id,getState_PourName:()=>id,getState_Net:()=>'N',getState_Layer:()=>l,getState_ComplexPolygon:()=>rr,rebuildCopperRegion:()=>true});
  pours=[area('TOP',1),area('INNER',15)];
  fills=pours.map(p=>({getState_PourPrimitiveId:()=>p.primitiveId,getState_PourFills:()=>[{fill:true,path:rr}]}));
  eda.pcb_Net={getAllNetsName:()=>['N']};eda.pcb_PrimitivePour.get=id=>pours.find(p=>p.primitiveId===id);
  const pour=await cmd('board-copper',{action:'pour',layer:15,name:'INNER',net:'N',left:60,bottom:300,right:1100,top:820});
  assert(pour.reused&&pour.islands.candidate,JSON.stringify(pour));assert.equal(pour.islands.candidate.layers.join(),'1,15');
  const copperRead=await cmd('inspect-scene',{});
  assert(copperRead.pours.length===2&&copperRead.pours.every(p=>p.copper762?.measured&&p.copper762.ratio>0));
  pours.shift();fills.shift();
  const fan=await go('planeFanout',{doc:'D',net:'N',layer:15});
  assert.equal(fan.items.length,1,JSON.stringify(fan));assert(fan.items[0].distance<65&&fan.items[0].trace.layer===1);
  assert.equal(vias.length,0);assert.equal(lines.length,0);
  const fv=fan.items[0].via,ft=fan.items[0].trace;
  vias=[via(fv.x,fv.y)];lines=[wire(ft.x1,ft.y1,ft.x2,ft.y2)];
  const joined=await go('planeFanout',{doc:'D',net:'N',layer:15});assert.equal(joined.items.length,0);assert.equal(joined.connectedPads,1);
  lines=[];vias=[];pours.unshift(area('TOP',1));fills.unshift({getState_PourPrimitiveId:()=>'TOP',getState_PourFills:()=>[{fill:true,path:rr}]});
  console.log('PASS pad-to-inner-plane short fanout preview, no mutation, connected pad excluded on next read');
  const sti={net:'N',positions:[{x:420,y:510}],count:1,diameter:24,hole:12};
  assert.equal((await cmd('stitch-plan',sti)).safe.length,1);
  lines=[wire(300,510,540,510,'OTHER',16)];assert.equal((await cmd('stitch-plan',sti)).safe.length,0);
  lines=[];vias=[via(420,510)];assert.equal((await cmd('stitch-plan',sti)).clusters,1);
  pours=[];fills=[];vias=[];
  console.log('PASS inner pour readback, outer to inner stitching, cross-layer clearance and verified union');
  const {paths40,smooth43}=ctx.hooks;let checked=0;
  for(const dx of [-200,-140,-70,0,30,200])for(const dy of [-200,-85,0,90,210]){
   if(!dx&&!dy)continue;
   const candidates=paths40(350,350,350+dx,350+dy,22,true,8);
   assert(candidates.length);
   for(const p of candidates){assert(smooth43(p));checked++;
    for(let i=2;i<p.length;i++)assert((p[i][0]-p[i-1][0])*(p[i-1][0]-p[i-2][0])+(p[i][1]-p[i-1][1])*(p[i-1][1]-p[i-2][1])>0);
   }
  }
  assert(paths40(0,0,140,90,20,false).some(p=>!smooth43(p)));
  await go('rework',{scope:'优化直角和泪滴',layers:4});
  free=[round(120,340),round(540,540)];
  const right={doc:'D',net:'N',layer:1,width:6,segments:[{x1:120,y1:340,x2:540,y2:340},{x1:540,y1:340,x2:540,y2:540}],reason:'普通网直角优化'};
  let r=await go('trace',right);assert.equal(r.routeStyle.selected.right,0,JSON.stringify(r));assert(lines.some(w=>w.startX!==w.endX&&w.startY!==w.endY));
  lines=[];r=await go('trace',{...right,preservePath:true});assert.equal(lines.length,2);assert.equal(lines[0].endX,540);assert.equal(lines[0].endY,340);
  assert.equal((await audit()).routeStyle.right,1);
  console.log('PASS 45 degree candidates',checked,'paths, default manual correction, custom preserve, audit count, schematic remains orthogonal');
  lines=[wire(150,220,560,220),wire(330,570,500,740,'M')];free=[round(150,220)];vias=[via(330,570,'M')];
  let plan=await go('teardrop',{doc:'D'});assert.equal(plan.count,2,JSON.stringify(plan));assert.equal(solids.length,0);
  assert(plan.items.some(i=>i.kind==='via')&&plan.items.some(i=>i.kind==='pad'));
  dirty=false;await assert.rejects(go('teardrop',approve(plan)),/预览/);assert.equal(solids.length,0);
  plan=await go('teardrop',{doc:'D'});
  const ok=await go('teardrop',approve(plan));assert(ok.verified&&ok.count===2&&!ok.native);assert.equal(solids.length,2);
  assert(solids[0].net==='N'&&solids[1].net==='M'&&solids[1].fillMode===0&&solids.every(q=>q.complexPolygon.getSource().length>16));
  assert.equal((await go('teardrop',{doc:'D'})).count,0);
  await assert.rejects(go('teardrop',approve(plan)),/预览/);
  assert(ctx.hooks.conflict70(await scene(),{net:'OTHER',layer:1,x1:165,y1:200,x2:165,y2:240,width:5}).some(q=>q.includes('铜填充')));
  solids=[];vias=[];lines=[wire(150,220,560,220)];free=[round(150,220)];
  for(const block of [wire(150,220,170,220),wire(150,220,560,220,'N',1,30),{...lines[0],primitiveLock:true},wire(150,220,560,220,'USB_DP')]){
   free[0].net=block.net;lines=[block];assert.equal((await go('teardrop',{doc:'D'})).count,0);
  }
  free=[round(150,220)];lines=[wire(150,220,560,220),wire(170,230,600,230,'OTHER')];
  assert.equal((await go('teardrop',{doc:'D'})).count,0);
  lines.pop();regions=[{primitiveId:'keep',layer:12,complexPolygon:shape([145,206,160,240]),ruleType:[5,7]}];
  assert.equal((await go('teardrop',{doc:'D'})).count,0);regions=[];
  const savedGet=eda.pcb_PrimitiveFill.get;
  eda.pcb_PrimitiveFill.get=id=>({...savedGet(id),net:'WRONG'});
  const key='receipt';await cmd('teardrop43',{key});await assert.rejects(cmd('teardrop43',{key,apply:true}),/回读不符/);
  eda.pcb_PrimitiveFill.get=savedGet;solids=[];lines=[];
  console.log('PASS pad and diagonal via teardrops, stale rejection, duplicate suppression, locked, short, wide, USB, neighbor, keepout, bad readback');
  const nets=Array.from({length:18},(_,i)=>'IO'+i);
  free=nets.flatMap((n,i)=>[round(120,i*70+80,n),round(560,i*70+80,n)]);
  const batch=await go('tracecheck',{doc:'D',complete:true,nets,maxNets:3});
  assert(batch.limited&&batch.deferred.length===15&&batch.plans.length===3,JSON.stringify(batch));
  const nextBatch=await go('tracecheck',{doc:'D',complete:true,nets:batch.deferred,maxNets:16});
  assert(!nextBatch.limited&&nextBatch.plans.length===15);
  const ticking=()=>{let n=0;ctx.Date={now:()=>n+=80}};
  const beforeWait=await scene();
  ticking();
  const cut=await cmd('route-plan',{specs:[{net:nets[0],width:6}],budgetMs:50});
  assert(cut.limited&&cut.plans.length===0&&cut.deferred[0]===nets[0]&&lines.length===0);
  ticking();
  const stop=ctx.hooks.settle39(beforeWait,{budgetMs:50},[{id:'1',x:1200,y:1400,rotation:0}]);
  assert(stop.limited&&stop.fixes.length===0);delete ctx.Date;
  console.log('PASS forced deadlines in placement and routing, remaining net returned without writes');
  const m=readFileSync(join(pkg,'tools/eda-mcp.mjs'),'utf8');
  const check=vm.runInNewContext(m.slice(m.indexOf('let stalled43'),m.indexOf('const LOOP_TRACE'))+';stall43');
  assert(!check('preview',{doc:'D'},{pass:false,ms:3}));
  assert(check('preview',{doc:'D'},{pass:false,ms:5}).count===2);
  assert(!check('preview',{doc:'D'},{pass:true,ms:5}));
  assert(!check('trace',{net:'X'},{applied:[{net:'X'}]}));
  console.log('PASS 18 nets in 3+15 batches, unchanged responses detected, valid changes accepted, preview only');
 }finally{await go('cancel')}
}
