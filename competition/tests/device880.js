async function device870(a) {
 const need=(ok,msg)=>{if(!ok)throw Error(msg)};
 const current=async()=>{
  const project=await eda.dmt_Project.getCurrentProjectInfo(),doc=await eda.dmt_SelectControl.getCurrentDocumentInfo();
  need(project?.uuid===a.project&&doc?.uuid===a.doc&&doc.documentType===a.type&&[1,3].includes(a.type),'当前工程或图页不匹配');
 };
 await current();
 const pcb=a.type===3,api=pcb?eda.pcb_PrimitiveComponent:eda.sch_PrimitiveComponent;
 if(a.op==='identify'){
  const parts=await api.getAll();
  const ids=a.ref?[]:await (pcb?eda.pcb_SelectControl:eda.sch_SelectControl).getAllSelectedPrimitives_PrimitiveId();
  const matches=parts.filter(x=>a.ref?x.getState_Designator?.()===a.ref:ids.includes(x.getState_PrimitiveId?.()));
  need(matches.length===1,'请在当前图页选中一个元件或填写唯一位号');
  const p=matches[0];
  await current();
  return {ref:p.getState_Designator(),code:p.getState_SupplierId?.(),model:p.getState_ManufacturerId?.()||p.getState_Name?.(),symbol:p.getState_Symbol?.()?.uuid,footprint:p.getState_Footprint?.()?.uuid};
 }
 need(/^C[1-9]\d{1,15}$/.test(a.code)&&/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(a.ref),'核对位号和新器件 C 编号');
 need(typeof eda.sys_DeviceStandardization?.applyDevices==='function','当前 EDA 缺少器件标准化接口，请升级后再使用');
 const found=await eda.lib_Device.getByLcscIds(a.code,undefined,true);
 need(Array.isArray(found)&&found.length===1,'新料号不是唯一器件');
 const part=found[0],symbol=part.symbolUuid||part.symbol?.uuid,footprint=part.footprintUuid||part.footprint?.uuid;
 need(part.uuid&&part.libraryUuid&&symbol&&footprint,'缺少新器件、符号或封装标识');
 const code=part.attributes?.['Supplier Part']||part.lcscId||part.otherProperty?.['Supplier Part']||part.supplierId;
 need(!code||code.toUpperCase()===a.code,'新器件库料号不符');
 const get=(p,k)=>p['getState_'+k]?.();
 const list=await api.getAll();
 const matches=list.filter(p=>get(p,'Designator')===a.ref);
 need(matches.length===1,'当前页找不到唯一位号 '+a.ref+'，多单元芯片需单独核对');
 const p=matches[0];
 const item=c=>({id:get(c,'PrimitiveId'),ref:get(c,'Designator'),code:get(c,'SupplierId'),uid:get(c,'UniqueId'),x:get(c,'X'),y:get(c,'Y'),rotation:get(c,'Rotation'),layer:get(c,'Layer'),mirror:get(c,'Mirror'),locked:get(c,'PrimitiveLock'),foot:get(c,'Footprint')?.uuid,sym:get(c,'Symbol')?.uuid});
 const target=item(p);
 need(target.id&&target.uid&&target.foot&&target.code&&Number.isFinite(target.x)&&Number.isFinite(target.y)&&!target.locked,'目标锁定或缺少位号关联、封装、料号、位置');
 const raw=await (pcb?eda.pcb_Net:eda.sch_Netlist).getNetlist();
 const parts=Object.values((typeof raw==='string'?JSON.parse(raw):raw)?.components||{});
 const nets=parts.filter(c=>c.props?.Designator===a.ref);
 need(nets.length===1,'网表无法定位唯一目标位号');
 const pins=Object.entries(nets[0].pinInfoMap||{}).map(([k,v])=>[String(v.number??k),String(v.net??'')]).sort((x,y)=>x[0].localeCompare(y[0]));
 need(pins.length&&new Set(pins.map(r=>r[0])).size===pins.length,'引脚表缺失或重复');
 const neighbors=list.filter(c=>c!==p&&get(c,'Designator')).map(item).sort((x,y)=>String(x.id).localeCompare(String(y.id)));
 const topology=parts.flatMap(c=>Object.entries(c.pinInfoMap||{}).map(([k,v])=>[c.props?.Designator,String(v.number??k),String(v.net??'')])).sort((x,y)=>JSON.stringify(x).localeCompare(JSON.stringify(y)));
 const next={uuid:part.uuid,libraryUuid:part.libraryUuid,name:part.name,footprint,symbol,package:part.footprintName||part.footprint?.name};
 await current();
 if(a.op==='snapshot')return {target,next,pins,neighbors,topology};
 need(a.op==='replace'&&a.confirmed===true&&a.before?.code!==a.code&&target.foot===footprint&&(pcb||target.sym===symbol),'换型不是同封装同符号，禁止直接替换');
 need(JSON.stringify(a.before)===JSON.stringify(target)&&JSON.stringify(a.pins)===JSON.stringify(pins)&&a.next===part.uuid&&a.library===part.libraryUuid,'预览后器件、引脚或库已变化');
 const change={primitiveIds:[target.id],target:{supplierId:a.code,libraryUuid:part.libraryUuid,deviceUuid:part.uuid}};
 await current();
 const r=await eda.sys_DeviceStandardization.applyDevices([change],{allPages:false,keepDesignator:true,keepFootprint:true,keepSymbol:true,keep3DModel:true});
 await current();
 const done=r?.applied?.[0],old=done?.devices?.[0];
 need(r?.summary?.total===1&&r.summary.applied===1&&done.devices.length===1&&old.primitiveId===target.id&&old.designator===a.ref&&old.fromSupplierId===target.code&&done.toDeviceUuid===part.uuid&&done.toSupplierId===a.code,'替换回执不完整，先核对当前页，禁止重发');
 return {ok:true,ref:a.ref,doc:a.doc};
}