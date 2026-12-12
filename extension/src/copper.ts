import {inspectBoard} from './acceptance';

export async function routingStatus(input:Record<string,unknown>){
 const doc=await eda.dmt_SelectControl.getCurrentDocumentInfo();
 if(doc?.documentType!==3||doc.uuid!==input.doc)throw Error('请打开目标 PCB');
 if(await eda.pcb_Document.getCalculatingRatlineStatus()!=='active')throw Error('飞线计算未启用，请启用后检查');
 const lines=await eda.pcb_Document.getRatlines({limit:50});
 const pours=await eda.pcb_PrimitivePour.getAll();
 const copper=await eda.pcb_PrimitivePoured.getAll();
 const unfilled=pours.filter(p=>!copper.some(c=>c.getState_PourPrimitiveId()===p.getState_PrimitiveId()&&c.getState_PourFills().length>0)).map(p=>p.getState_PrimitiveId());
 const vias=(await eda.pcb_PrimitiveVia.getAllPrimitiveId()).length;
 if((await eda.dmt_SelectControl.getCurrentDocumentInfo())?.uuid!==doc.uuid)throw Error('读取过程中 PCB 已切换');
 return {doc:doc.uuid,pours:pours.length,vias,unfilled,ratlines:lines.items,hasMore:lines.hasMore,readyForReview:lines.items.length===0&&lines.hasMore===false&&(lines.total===undefined||lines.total===0)&&!unfilled.length};
}

/** Coordinates here use the PCB API's native mil units. */
export async function copper(input: Record<string,unknown>) {
 const {doc,net,action} = input;
 const current = async () => {
  const page = await eda.dmt_SelectControl.getCurrentDocumentInfo();
  if(page?.documentType!==3 || !doc || page.uuid!==doc) throw Error('请打开目标 PCB');
 };
 await current();
 if(typeof net!=='string' || !net || !(await eda.pcb_Net.getAllNetsName()).includes(net))throw Error('请使用 PCB 已有网络');
 const dimension = (key:string) => {
  const n=input[key];
  if(typeof n!=='number'||!Number.isFinite(n))throw Error('缺少有效的 mil 参数 '+key);
  return n;
 };
 await inspectBoard({doc,outlineOnly:true});
 const outline=(await eda.pcb_PrimitivePolyline.getAll(undefined,11))[0].getState_Polygon().getSource();
 const [x0,y0,x1,y1]=[outline[0],outline[1],outline[5],outline[6]].map(Number);
 const inside=(x:number,y:number)=> x>Math.min(x0,x1)&&x<Math.max(x0,x1)&&y>Math.min(y0,y1)&&y<Math.max(y0,y1);
 if(action==='via'){
  const x=dimension('x'),y=dimension('y'),hole=dimension('hole'),diameter=dimension('diameter');
  if(!(hole>0&&diameter>hole&&inside(x-diameter/2,y-diameter/2)&&inside(x+diameter/2,y+diameter/2)))throw Error('核对孔径、外径和板边位置');
  const hits=(await eda.pcb_PrimitiveVia.getAll()).filter(v=>Math.abs(v.getState_X()-x)<0.001&&Math.abs(v.getState_Y()-y)<0.001);
  const matches=(v:typeof hits[number])=>v.getState_Net()===net&&v.getState_ViaType()===0&&Math.abs(v.getState_HoleDiameter()-hole)<0.001&&Math.abs(v.getState_Diameter()-diameter)<0.001;
  if(hits.length&&(hits.length!==1||!matches(hits[0])))throw Error('目标位置已有不同规格的过孔');
  await current();
  const via=hits[0]??await eda.pcb_PrimitiveVia.create(net,x,y,hole,diameter);
  if(!via)throw Error('过孔未取得 ID，请先回读');
  await current();
  const actual=await eda.pcb_PrimitiveVia.get(via.getState_PrimitiveId());
  if(!actual||!matches(actual)||Math.abs(actual.getState_X()-x)>=0.001||Math.abs(actual.getState_Y()-y)>=0.001)throw Error('过孔回读不符');
  return {id:actual.getState_PrimitiveId(),net,x,y,hole,diameter,reused:!!hits.length};
 }
 if(action!=='pour')throw Error('未知铜层操作');
 const {layer,name}=input;
 const left=dimension('left'),right=dimension('right'),top=dimension('top'),bottom=dimension('bottom');
 if((layer!==1&&layer!==2)||typeof name!=='string'||!name.trim()||!(right>left&&top>bottom&&inside(left,bottom)&&inside(right,top)))throw Error('请提供板内矩形、唯一名称及铜层 1 或 2');
 const shape=eda.pcb_MathPolygon.createPolygon([left,bottom,'L',right,bottom,right,top,left,top,left,bottom]);
 if(!shape)throw Error('覆铜区域无效');
 const hits=(await eda.pcb_PrimitivePour.getAll()).filter(p=>p.getState_PourName()===name);
 const matches=(p:typeof hits[number])=>p.getState_Net()===net&&p.getState_Layer()===layer&&JSON.stringify(p.getState_ComplexPolygon().getSource())===JSON.stringify(shape.getSource());
 if(hits.length&&(hits.length!==1||!matches(hits[0])))throw Error('已有同名覆铜但边界、层或网络不符，请先核对');
 await current();
 const pour=hits[0]??await eda.pcb_PrimitivePour.create(net,layer,shape,undefined,false,name);
 if(!pour)throw Error('未取得覆铜边界 ID，请先回读');
 const id=pour.getState_PrimitiveId();
 await current();
 const actual=await eda.pcb_PrimitivePour.get(id);
 if(!actual||!matches(actual))throw Error('覆铜边界未验证 '+id);
 await actual.rebuildCopperRegion();
 await current();
 const fills=(await eda.pcb_PrimitivePoured.getAll()).filter(p=>p.getState_PourPrimitiveId()===id).reduce((n,p)=>n+p.getState_PourFills().length,0);
 if(!fills)throw Error('已存在覆铜边界 '+id+'，未读到实际填充，请检查间距、网络和重建支持');
 return {id,net,layer,name,fills,reused:!!hits.length};
}
