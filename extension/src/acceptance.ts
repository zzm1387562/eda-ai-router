/** Read measurements from the current PCB. Never infer a physical outline from the parts' bounding box. */
export async function inspectBoard(input: Record<string,unknown>) {
 async function checkPage(){
  const d=await eda.dmt_SelectControl.getCurrentDocumentInfo();
  if(d?.documentType!==3||d.uuid!==input.doc)throw Error('当前 PCB 与验收目标不一致');
 }
 await checkPage();
 const layer=await eda.pcb_Primitive.findPrimitives({layers:[11],limit:2});
 if(layer.items.length!==1||layer.hasMore!==false)throw Error('未验证：需要可独立识别的闭合板框；板框层为空、含多个图元或有内切口时请核对');
 const lines=await eda.pcb_PrimitivePolyline.getAll(undefined,11);
 if(lines.length!==1)throw Error('未验证：板框不是受支持的闭合折线');
 const coords=lines[0].getState_Polygon().getSource();
 if(coords.length!==11||coords[2]!=='L')throw Error('未验证：当前自动验收支持由四条直边闭合的矩形');
 const values=coords.filter((_,i)=>i!==2);
 if(!values.every(v=>typeof v==='number'&&Number.isFinite(v)))throw Error('板框顶点无效');
 const [x,y,a,b,c,d,e,f,g,h]=values as number[];
 if(g!==x||h!==y||x===c||y===d||!((a===c&&b===y&&e===x&&f===d)||(a===x&&b===d&&e===c&&f===y)))throw Error('未验证：板框不是闭合的轴对齐矩形');
 const outline={id:lines[0].getState_PrimitiveId(),widthMm:Math.abs(x-c)*0.0254,heightMm:Math.abs(y-d)*0.0254};
 if(input.outlineOnly===true)return outline;
 if(typeof eda.pcb_Document.getRatlines!=='function')throw Error('未验证：此 EDA 版本无法查询飞线，请使用支持 getRatlines 的专业版');
 if(await eda.pcb_Document.getCalculatingRatlineStatus()!=='active')throw Error('未验证：请在 PCB 中启用飞线计算后复查');
 const page=await eda.pcb_Document.getRatlines({limit:20});
 if(!Array.isArray(page?.items)||typeof page.hasMore!=='boolean')throw Error('未取得完整飞线状态');
 if(page.items.length||page.hasMore||(page.total!==undefined&&page.total!==0))throw Error('仍有未布通飞线，请检查网络：'+page.items.map(r=>r.net).join('、'));
 const ids=await eda.pcb_PrimitiveComponent.getAllPrimitiveId();
 if(!Array.isArray(ids)||!ids.length)throw Error('PCB 无实际封装');
 await checkPage();
 return {outline,unrouted:0,footprints:ids.length};
}
