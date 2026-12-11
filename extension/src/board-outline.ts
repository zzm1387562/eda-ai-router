// Geometry objects must stay in the extension runtime. The connector sends only dimensions.
export async function addBoardOutline(input: Record<string, unknown>) {
 const {xMm, yMm, widthMm, heightMm, doc} = input;
 if(typeof xMm!=='number'||typeof yMm!=='number'||typeof widthMm!=='number'||typeof heightMm!=='number'||
    ![xMm,yMm,widthMm,heightMm].every(Number.isFinite)||widthMm<=0||heightMm<=0) throw Error('需要有限的毫米坐标和正的宽高');
 async function current(){
  const page=await eda.dmt_SelectControl.getCurrentDocumentInfo();
  if(page?.documentType!==3||page.uuid!==doc)throw Error('请重新打开指定 PCB');
 }
 await current();
 const existing=await eda.pcb_Primitive.findPrimitives({layers:[11],limit:1});
 if(existing.items.length||existing.hasMore)throw Error('板框层已有图元，请先检查现有轮廓，不重复创建');
 const mil=(mm:number)=>Math.round(mm/0.0254*1000)/1000;
 const x=mil(xMm),y=mil(yMm),r=mil(xMm+widthMm),t=mil(yMm+heightMm);
 if(!(r>x&&t>y&&Number.isFinite(r)&&Number.isFinite(t)))throw Error('板框尺寸超出可表示范围');
 const points:[number,number,'L',number,number,number,number,number,number,number,number]=[x,y,'L',r,y,r,t,x,t,x,y];
 const shape=eda.pcb_MathPolygon.createPolygon(points);
 if(!shape)throw Error('板框几何创建失败');
 await current();
 const outline=await eda.pcb_PrimitivePolyline.create('',11,shape,10,false);
 if(!outline)throw Error('未取得板框图元，请先回读 PCB 再重试');
 const id=outline.getState_PrimitiveId();
 await current();
 const actual=await eda.pcb_PrimitivePolyline.get(id);
 const vertices=actual?.getState_Polygon().getSource();
 if(actual?.getState_Layer()!==11||!vertices||vertices.length!==points.length||
    !points.every((v,i)=>typeof v==='number'?typeof vertices[i]==='number'&&Math.abs(v-Number(vertices[i]))<0.01:v===vertices[i]))
   throw Error('板框已提交但未验证几何，请检查板框层。图元 '+id);
 return {id,layer:11,widthMm,heightMm,verticesMil:vertices};
}
