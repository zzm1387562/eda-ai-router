// Resolve C codes before entering the design writer. Never retry a create here.
export async function prepareComponent(path,args,lookup){
 if(path!=='eda.sch_PrimitiveComponent.create')return args;
 let [ref,x,y,unit,rotation,mirror,bom,pcb]=args;
 const check=(ok,msg)=>{if(!ok)throw Error(msg+'。未调用放置接口，请勿重复提交已写入的器件')};
 const code=v=>typeof v==='string'&&/^C[1-9]\d{1,15}$/i.test(v);
 if(args.length===1&&ref&&code(ref.device)){
  check(Object.keys(ref).every(k=>['device','x','y'].includes(k)),'简写仅支持 device、x、y，位号与属性需回读后单独设置');
  ({x,y}=ref);ref=ref.device;
 }
 check(args.length<=8&&Number.isFinite(x)&&Number.isFinite(y),'坐标应是第二和第三个参数，例 ["C8734",470,440]');
 check((unit==null||typeof unit==='string')&&(rotation==null||Number.isFinite(rotation))&&[mirror,bom,pcb].every(v=>v==null||typeof v==='boolean'),'第四项为子部件名，第五项为旋转角度，后续为布尔值，禁止在这里传位号和型号');
 if(code(ref)){
  const id=ref.toUpperCase();
  const found=await lookup(id);
  const matches=Array.isArray(found)?found:found?[found]:[];
  check(matches.length===1,'器件库没有唯一匹配，先用 eda.lib_Device.getByLcscIds 核实 '+id);
  ref=matches[0];
  check(ref?.uuid&&ref.libraryUuid&&ref.name&&(ref.symbolUuid||ref.symbol?.uuid)&&(ref.footprintUuid||ref.footprint?.uuid),'器件缺少库、符号或封装信息');
  const supplier=ref.attributes?.['Supplier Part']||ref.lcscId||ref.otherProperty?.['Supplier Part']||ref.supplierId;
  check([supplier,ref.lcscId,ref.otherProperty?.['Supplier Part'],ref.supplierId].filter(Boolean).every(c=>String(c).trim().toUpperCase()===id),'器件编号不一致');
 }
 check(ref&&typeof ref==='object'&&!Array.isArray(ref),'首项传 C 编号或库返回的完整对象，不能传裸 UUID');
 const a=[ref,x,y,...args.slice(3)];
 for(let i=3;i<a.length;i++)if(a[i]===null)a[i]=undefined;
 return a;
}
