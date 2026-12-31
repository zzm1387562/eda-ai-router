import {createHash} from 'node:crypto';
export const canvasTool={
 name:'eda_canvas',
 description:'只读获取嘉立创 EDA 当前原理图或 PCB 的真实画布图，直接返回图片。仅用于复核文字、遮挡和成品，不截桌面。器件、引脚、走线的定位与规划用 eda_scene 的完整数据，禁止从画面估算。默认 viewport 为当前缩放和图层的可见区域。原理图整页传 view=page。指定 kind、doc 可防止读错页。看不见的区域需用 eda_scene、netcheck、routing 或 drc 查证。',
 inputSchema:{type:'object',properties:{
  kind:{type:'string',enum:['schematic','pcb'],description:'核对当前图纸类型，不自动切换'},
  doc:{type:'string',minLength:1,maxLength:256,description:'预期的当前文档 UUID，推荐由 eda_scene 获取'},
  view:{type:'string',enum:['viewport','page'],default:'viewport',description:'当前画布视区，或整张原理图'}
 },additionalProperties:false}
};
export async function canvasResult(design,a={}){
 if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(k=>!['doc','kind','view'].includes(k))||
    (a.kind!==undefined&&!['schematic','pcb'].includes(a.kind))||
    (a.view!==undefined&&!['viewport','page'].includes(a.view))||
    (a.doc!==undefined&&(typeof a.doc!=='string'||!a.doc.trim()||a.doc.length>256)))throw Error('eda_canvas 只接受可选的 kind、doc 和 view');
 const r=await design.canvas(a);
 if(!r||!r.doc||!['schematic','pcb'].includes(r.kind)||!['viewport','page'].includes(r.view)||
   (a.doc&&r.doc!==a.doc)||(a.kind&&a.kind!==r.kind)||(r.view==='page'&&r.kind!=='schematic')||
   (a.view==='page'&&r.view!=='page')||typeof r.base64!=='string'||r.base64.length>11184812)throw Error('画布目标或数据异常，已拒绝显示');
 const b=Buffer.from(r.base64,'base64');
 if(b.length<12||b.length!==r.size||b.length>8388608||b.toString('base64')!==r.base64)throw Error('画布图像传输不完整');
 const png=b.length>32&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR'&&b.toString('ascii',b.length-8,b.length-4)==='IEND';
 const jpg=b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217;
 const webp=b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'&&b.readUInt32LE(4)+8===b.length;
 const mimeType=png?'image/png':jpg?'image/jpeg':webp?'image/webp':null;
 if(!mimeType||mimeType!==r.mimeType)throw Error('无法确认画布图像格式');
 const meta={doc:r.doc,kind:r.kind,view:r.view,fallback:r.fallback,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),
  coverage:r.view==='viewport'?'当前视区及可见图层，不能据此断言整板、所有图层或电气连通均已核验':'当前原理图整页导出，与编辑视区缩放及配色可能不同'};
 if(png){meta.width=b.readUInt32BE(16);meta.height=b.readUInt32BE(20);if(!meta.width||!meta.height||meta.width*meta.height>64000000)throw Error('PNG 像素数异常或超过限制')}
 return {content:[{type:'text',text:JSON.stringify(meta)},{type:'image',mimeType,data:r.base64}]};
}
