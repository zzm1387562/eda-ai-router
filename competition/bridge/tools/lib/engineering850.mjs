// Planning functions consume an isolated snapshot and never invoke editor operations.
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite=Number.isFinite;
const text=x=>typeof x==='string'&&x.trim()&&x.length<=128;
const uniq=xs=>[...new Set(xs)];
const list=x=>Array.isArray(x)?x:[];
const round=x=>Math.round(x*100)/100;
const ground=n=>/^(?:GND|VSS|DGND|AGND|PGND|0V)(?:$|_)/i.test(n);
const main=n=>ground(n)||/^(?:VCC|VDD|VIN|VBAT|VBUS|VOUT|\+?\d+V\d*)($|_)/i.test(n);
const key=(ref,p)=>ref+'.'+p.number;
const has=(o,k)=>Object.hasOwn(o||{},k);
export function brief850(request){
 const raw=String(request||'');
 const clauses=raw.split(/[，,。;；\n]|但(?:是)?|(?=不要|不需要|禁止|无需|必须)/u).map(x=>x.trim()).filter(Boolean);
 const constraints=[],excluded=[],references=[],goals=[];
 for(const q of clauses){
  const dest=/不要|不需要|无需|禁止|不得|省略|不加|去掉|无须|不引出|不留|without|\bno\b/i.test(q)?excluded:
   /参考|示例|借鉴|照搬/.test(q)?references:/固定|尺寸|边界|板框|走线|净空|等长|差分|铜厚|阻抗|层板|毫米|\d\s*mm\b/i.test(q)?constraints:goals;
  dest.push(q.slice(0,180));
 }
 const checks=[];
 const positive=goals.join(' ');
 for(const [re,what] of [
  [/MCU|主控|单片机|STM32|ESP32|RP2040|模组/i,'确认裸片或模组、封装、供电域、启动脚和复位条件，核对最小系统'],
  [/GNSS|蓝牙|天线|GPS|Wi.?Fi|射频/i,'核对天线型号、方向及净空范围'],
  [/电池|锂电|充电/,'核对电池、电源路径、保护与充电约束'],
  [/屏幕|显示|I2C|UART|SPI|USB|CAN|串口/i,'核对接口、引脚复用、方向和逻辑电平']])if(re.test(positive))checks.push(what);
 return {goals:goals.slice(0,16),constraints:constraints.slice(0,12),excluded:excluded.slice(0,16),references:references.slice(0,6),checks,
  notice:'按原话分句，仅供核对。出现否定、参考图或复合要求时回到原文，不能据此增加器件。'};
}
export function pinReview850(expected,entries){
 need(Array.isArray(entries)&&entries.length&&entries.length<=4096,'pinSpecs 传实际引脚规格数组');
 const groups=new Map(),seen=new Set(),issues=[],unknown=[];
 for(const p of entries){
  need(text(p?.pin)&&has(expected,p.pin)&&!seen.has(p.pin),'引脚不在当前计划或重复 '+p?.pin);
  seen.add(p.pin);
  const net=expected[p.pin];
  need(['out','in','openDrain','supply','load','passive','io'].includes(p.role),'请核对角色 '+p.pin);
  if(!text(p.source))unknown.push({pin:p.pin,reason:'缺资料出处'});
  for(const k of ['minV','maxV','voh','vol','vih','vil'])if(p[k]!=null)need(finite(p[k]),p.pin+' 电压须为有限数');
  if(p.minV!=null&&p.maxV!=null)need(p.minV<=p.maxV,p.pin+' 电压范围颠倒');
  if(!net){if(p.required)issues.push({pin:p.pin,reason:'必要脚悬空'});continue}
  if(p.net!=null&&net!==p.net)issues.push({pin:p.pin,net,required:p.net,reason:'与约束网络不符'});
  if(p.footprint&&p.actualFootprint&&p.footprint!==p.actualFootprint)issues.push({pin:p.pin,reason:'封装标识不一致'});
  if(!groups.has(net))groups.set(net,[]);groups.get(net).push(p);
 }
 for(const [net,ps] of groups){
  const drivers=ps.filter(p=>p.role==='out'||p.role==='supply');
  if(drivers.length>1&&!drivers.every(p=>p.shared===true))issues.push({net,reason:'多个主动输出，核对并联或三态条件',pins:drivers.map(p=>p.pin)});
  if(ps.some(p=>p.role==='openDrain')&&!ps.some(p=>p.pullup===true))unknown.push({net,reason:'开漏上拉未核实'});
  for(const b of ps.filter(p=>['load','in'].includes(p.role))){
   if(!drivers.length)unknown.push({net,pin:b.pin,reason:'没有已登记驱动源'});
   for(const a of drivers){
    const pair={net,from:a.pin,to:b.pin};
    if(b.role==='load'){
     if(![a.minV,a.maxV,b.minV,b.maxV].every(finite))unknown.push({...pair,reason:'供电范围缺失'});
     else if(a.minV<b.minV||a.maxV>b.maxV)issues.push({...pair,reason:'电源超出负载工作范围'});
    }else{
     if(![a.voh,a.vol,b.vih,b.vil].every(finite))unknown.push({...pair,reason:'逻辑电平缺数据'});
     else if(a.voh<b.vih||a.vol>b.vil)issues.push({...pair,reason:'高低电平保证值不兼容'});
     if(finite(a.maxV)&&finite(b.maxV)&&a.maxV>b.maxV)issues.push({...pair,reason:'输出可能超过输入耐压'});
     if(!finite(a.maxV)||!finite(b.maxV))unknown.push({...pair,reason:'输入耐压待确认'});
    }
   }
  }
 }
 const omitted=Object.keys(expected).filter(pin=>expected[pin]&&!seen.has(pin));
 return {checked:entries.length,missing:omitted.length,examples:omitted.slice(0,12),issues:issues.slice(0,32),issueCount:issues.length,unknown:unknown.slice(0,20),pending:unknown.length,
  state:issues.length?'conflict':omitted.length||unknown.length?'incomplete':'checked',scope:'仅核对已提交数值和网络，未验证数据手册内容或实物'};
}
export function impact850(sc,opts,job){
 const refs=opts.refs;
 need(Array.isArray(refs)&&refs.length&&refs.length<=80&&refs.every(text)&&uniq(refs).length===refs.length,'refs 传不重复的目标位号');
 const selected=new Set(refs),pins=[],nets=new Set(),frozen=[];
 const plan=job.plans?.[sc.document.uuid]??(job.plan?.doc===sc.document.uuid?job.plan:null);
 const netOf=(p,k)=>k.net||plan?.expected?.[key(p.ref,k)];
 for(const ref of refs){
  const hits=sc.parts.filter(p=>p.ref===ref);
  need(hits.length===1,'位号缺失或存在多个单元，需逐个核实 '+ref);
  const p=hits[0];
  if(p.locked||job.preserveExisting||job.fixedRefs?.some(v=>v.toUpperCase()===ref.toUpperCase()))frozen.push(ref);
  need(p.pins?.length,'无实际引脚 '+ref);
  for(const pin of p.pins){
   const net=netOf(p,pin);if(net)nets.add(net);
   pins.push({pin:key(ref,pin),name:pin.name,net:net||null,source:pin.net?'scene':net?'plan':'unknown'});
  }
 }
 const peers=sc.parts.filter(p=>!selected.has(p.ref)).map(p=>({ref:p.ref,nets:uniq(list(p.pins).map(k=>netOf(p,k)).filter(n=>nets.has(n)))})).filter(p=>p.nets.length);
 const affected=Object.values(job.plans||{}).filter(t=>Object.values(t.expected||{}).some(n=>nets.has(n))).map(t=>t.doc);
 const wires=list(sc.wires).filter(x=>nets.has(x.net)),vias=list(sc.vias).filter(x=>nets.has(x.net));
 const missing=pins.filter(x=>!x.net).map(x=>x.pin);
 const changes=[];
 if(opts.pinMap!==undefined){
  need(Array.isArray(opts.pinMap)&&opts.pinMap.length<=1024,'pinMap 传换型对应数组');
  const used=new Set(),targets=new Set();
  for(const p of opts.pinMap){
   const old=pins.find(k=>k.pin===p?.from);
   need(old&&!used.has(p.from)&&text(p.to)&&!targets.has(p.to),'缺少原引脚或对应关系重复');
   used.add(p.from);targets.add(p.to);
   changes.push({from:p.from,to:p.to,net:old.net,review:!old.net||!p.function||p.function!==old.name||!text(p.source)});
  }
  for(const p of pins)if(!used.has(p.pin))changes.push({from:p.pin,net:p.net,review:true});
 }
 return {doc:sc.document.uuid,refs,frozen,nets:[...nets],sharedSupply:[...nets].filter(main),pages:uniq(affected),unknownPins:missing,
  peerCount:peers.length,peers:peers.slice(0,48),wireCount:wires.length,viaCount:vias.length,pins:pins.slice(0,100),changes:changes.slice(0,100),reviewCount:changes.filter(x=>x.review).length,
  next:'范围为当前页直接连接和已登记跨页网络。电源网共用不代表允许整网重布。先核对缺失脚、封装、锁定件和实图，修改仍走 edit 预览。'};
}
const boxOK=b=>Array.isArray(b)&&b.length===4&&b.every(finite)&&b[2]>b[0]&&b[3]>b[1];
const hit=(a,b,g=0)=>a[0]<b[2]+g&&b[0]<a[2]+g&&a[1]<b[3]+g&&b[1]<a[3]+g;
const inside=(a,b,g=0)=>a[0]>=b[0]+g&&a[1]>=b[1]+g&&a[2]<=b[2]-g&&a[3]<=b[3]-g;
const snap=(v,g)=>Math.round(v/g)*g;
const rect=(x,y,w,h)=>[x-w/2,y-h/2,x+w/2,y+h/2];
export function sheet850(sc,frames,a,job){
 need(job.mode==='new'&&Array.isArray(frames)&&frames.length,'先核实新页分区框');
 need(Array.isArray(a.groups)&&a.groups.length&&a.groups.length<=40,'groups 填同页分组');
 const busy=[],items=[],blocked=[],groups=new Set(),refs=new Set(),ids=new Set();
 for(const p of sc.parts){
  refs.add(String(p.ref).toUpperCase());
  const b=boxOK(p.full39)?p.full39:boxOK(p.bbox)?p.bbox:null;
  need(b,'已有符号占位缺失，请先核对 '+p.ref);busy.push(b);
 }
 for(const l of list(sc.labels))if(boxOK(l.inkBox||l.bbox))busy.push(l.inkBox||l.bbox);
 for(const f of frames)busy.push([f.tx-4,f.ty-4,f.tx+f.title.length*10+6,f.ty+15]);
 for(const w of list(sc.wires)){
  const points=w.points||[[w.x1,w.y1],[w.x2,w.y2]];
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i];
   need([x,y,u,v].every(finite),'导线坐标不完整');
   busy.push([Math.min(x,u)-3,Math.min(y,v)-3,Math.max(x,u)+3,Math.max(y,v)+3]);
  }
 }
 let count=0;
 for(const g of a.groups){
  const matches=frames.filter(f=>f.title===g.frame);
  need(matches.length===1&&text(g.id)&&g.id.length<=48&&!groups.has(g.id)&&g.items?.length&&Array.isArray(g.items),'分区标题须唯一，组名不能重复');
  groups.add(g.id);
  const r=matches[0].rect;
  const explicit=g.items.some(p=>p.offset!==undefined);
  const slots={left:0,right:0,up:0,down:0};
  const relative=g.items.map((p,i)=>{
   need(++count<=40&&text(p.designator)&&!refs.has(p.designator.toUpperCase())&&text(p.operationId)&&!ids.has(p.operationId)&&!job.placements?.[p.operationId]&&p.part&&text(p.intent),'位号、意图、料号和新操作 ID 必须齐全，合计最多 40 件');
   need(!job.fixedRefs?.some(x=>x.toUpperCase()===p.designator.toUpperCase())&&p.x===undefined&&p.y===undefined&&p.autoPosition!==false,'固定坐标和固定位号请单独核实');
   refs.add(p.designator.toUpperCase());ids.add(p.operationId);
   const [w,h]=p.size||[];
   need([w,h].every(v=>finite(v)&&v>0&&v<=5000),'size 填符号、引脚及文字的完整宽高');
   let offset=p.offset;
   if(explicit)need(Array.isArray(offset)&&offset.length===2&&offset.every(finite),'同组全部提供参考图相对坐标 offset');
   else if(!i)offset=[0,0];
   else{
    const side=p.side||'right';need(has(slots,side),'side 用 left/right/up/down');
    const dx=side==='left'?-1:side==='right'?1:0,dy=side==='down'?-1:side==='up'?1:0;
    const extent=dx?h:w,pitch=slots[side]===0?0:slots[side]+extent/2+30;
    slots[side]=pitch+extent/2;
    offset=[dx?dx*(g.items[0].size[0]/2+w/2+60):pitch,dy?dy*(g.items[0].size[1]/2+h/2+60):-pitch].map(v=>snap(v,10));
   }
   const {size,side,offset:unused,...item}=p;
   return {item,w,h,dx:offset[0],dy:offset[1]};
  });
  const center=g.anchor||[snap((r[0]+r[2])/2,10),snap((r[1]+r[3])/2,10)];
  need(Array.isArray(center)&&center.length===2&&center.every(finite),'anchor 传分区内中心坐标');
  let found;
  for(let ring=0;ring<=18&&!found;ring++){
   for(let j=-ring;j<=ring&&!found;j++)for(let k=-ring;k<=ring&&!found;k++){
    if(Math.max(Math.abs(j),Math.abs(k))!==ring)continue;
    const row=[],boxes=[];
    for(const {item,w,h,dx,dy} of relative){
     const x=center[0]+20*j+dx,y=center[1]+20*k+dy,b=rect(x,y,Math.max(60,w),Math.max(60,h));
     if(!inside(b,r,10)||busy.some(v=>hit(v,b,8))||boxes.some(v=>hit(v,b,8)))break;
     boxes.push(b);row.push({...item,x,y,layoutGroup:g.id,autoPosition:false});
    }
    if(row.length===relative.length)found={row,boxes};
   }
  }
  if(found){busy.push(...found.boxes);items.push(...found.row)}
  else blocked.push({group:g.id,frame:g.frame,reason:'无法保留组内相对坐标，调整偏移、分区或另开一页'});
 }
 return {preview:true,doc:sc.document.uuid,items,blocked,complete:!blocked.length,next:'仅为排版候选。核对偏移与实脚，按本页 items 走 eda_place_component 的实际预检。勿重放已放件。'};
}
export function progress850(j,next){
 const placements=Object.values(j.placements||{}),issues=list(j.issues76).filter(i=>i.state==='open');
 const done=[!!j.sources,!!j.sch,!!j.pcbSynced,!!j.layout,!!j.routingChecked,!!j.finished];
 return {next,stages:['资料','原理图','同步','布局','布线','验收'].map((name,i)=>({name,done:done[i]})),
  parts:placements.filter(p=>p.state==='placed').length,open:issues.length,pending:j.readback?.operation||null,
  fixed:j.fixedRefs||[],decisions:list(j.decisions).map(d=>d.id).slice(0,40),
  pages:Object.keys(j.plans||{}),lastWrite:j.lastVerifiedWrite,checks:list(j.rounds).length,target:j.required};
}
export function checkReport850(job,s,defects,controlled){
 const wires=list(s.wires),vias=list(s.vias),by=new Map(),alerts=[],pairs=[],f=job.decisions?.find(d=>d.process)?.process;
 for(const w of wires){
  if(!w.net)continue;
  const rec=by.get(w.net)||{mil:0,minWidth:Infinity,uncertain:false};
  if([w.x1,w.y1,w.x2,w.y2].every(finite)&&!w.arc&&!w.radius)rec.mil+=Math.hypot(w.x2-w.x1,w.y2-w.y1);
  else rec.uncertain=true;
  if(finite(w.width))rec.minWidth=Math.min(rec.minWidth,w.width);
  by.set(w.net,rec);
 }
 const domains=[],done=new Set();
 for(const r of Object.values(job.netRules||{})){
  const path=by.get(r.net),count=vias.filter(v=>v.net===r.net).length;
  if(r.currentA>0||['power','gnd'].includes(r.class))domains.push({net:r.net,role:r.class,currentA:r.currentA??null,viaCount:count,
   minimumMeasuredWidthMil:finite(path?.minWidth)?path.minWidth:null,minimumRuleMil:r.minWidthMil,filledLayers:uniq(list(s.pours).filter(p=>p.net===r.net&&p.filled&&p.copper762?.measured).map(p=>p.layer))});
  if(!controlled(r)||!text(r.pair)||done.has(r.net))continue;
  done.add(r.net);done.add(r.pair);
  const other=by.get(r.pair),lengthDeltaMil=path&&other&&!path.uncertain&&!other.uncertain?round(Math.abs(path.mil-other.mil)):null;
  const limit=r.skewMaxMil;
  const result={pair:[r.net,r.pair],lengthDeltaMil,viaCounts:[count,vias.filter(v=>v.net===r.pair).length],limitMil:limit??null};
  pairs.push(result);
  if(lengthDeltaMil==null||finite(limit)&&lengthDeltaMil>limit)alerts.push({kind:'pairReview',...result});
 }
 for(const v of vias)if(f&&(![v.hole,v.diameter].every(finite)||v.hole<f.holeMil||(v.diameter-v.hole)/2<f.ringMil))alerts.push({kind:'viaGeometry',id:v.id,net:v.net});
 const layers=list(s.stack43?.layers).map(l=>({id:l.id,filled:uniq(list(s.pours).filter(p=>p.layer===l.id&&p.filled&&p.copper762?.measured).map(p=>p.net)),signals:uniq(wires.filter(w=>w.layer===l.id).map(w=>w.net)).length}));
 const bom=new Map(),missing=[];
 for(const p of s.parts){
  const code=p.supplierId||p.otherProperty?.['Supplier Part'];
  if(!code){missing.push(p.ref);continue}
  const refs=bom.get(code)||[];refs.push(p.ref);bom.set(code,refs);
 }
 return {doc:s.document.uuid,manufacturingRules:!!f,stackVerified:s.stack43?.verified===true&&!s.stack43.sourceDiff,layers,
  bom:{groups:[...bom].map(([code,refs])=>({code,quantity:refs.length,refs:refs.slice(0,20)})).slice(0,100),groupCount:bom.size,missing:missing.slice(0,30),missingCount:missing.length},
  domains:domains.slice(0,60),pairs:pairs.slice(0,40),alerts:alerts.slice(0,30),alertCount:alerts.length,defects:defects.slice(0,30),defectCount:defects.length,
  scope:'仅为快照诊断，差分线长按平面直线段总长估算。支路、过孔延时、阻抗、连续回流、散热及实物装配须另验。最终以 finish 的检查证据为准。'};
}

