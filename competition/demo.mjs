/** Offline trial of the real inventory module. Uses a temporary SQLite database. */
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {strict as assert} from 'node:assert';
const home=mkdtempSync(join(tmpdir(),'eda-demo-'));
Object.assign(process.env,{LOCALAPPDATA:home,APPDATA:home,EDA_PARTS_DIR:home,EDA_READ_DESKTOP_STOCK:'0'});
const {inventory880: run}=await import('./build/AI布线助手-0.88.1/bridge/tools/lib/inventory880.mjs');
const code='C900000001',model='DEMO-LDO-X';
const stock=async()=>(await run({action:'search',query:code})).items[0]?.qty??0;
const preview=(op,qty)=>run({action:'preview',items:[{op,qty,code,model,footprint:'SOT-223'}]});
const commit=token=>run({action:'commit',token,confirmed:true});
assert.equal((await run({action:'status'})).total,0);
console.log('AI 布线助手 0.88.1  |  临时空库  |  合成料号，仅供测试');
console.log('输入 in 8、bom 10、out 9、out 3、repeat、stock、exit，每行一条');
let last;
const input=createInterface({input:process.stdin,output:process.stdout,terminal:false});
for await(const text of input){
 const [cmd,n]=text.trim().split(/\s+/),qty=Number(n);
 if(cmd==='exit')break;
 console.log('> '+text);
 try{
  if(cmd==='stock')console.log(model+'  '+code+'  当前库存 '+await stock()+' 件');
  else if(cmd==='bom'){
   const b=await run({action:'bom',items:[{qty,code}]});
   console.log('用量 '+qty+' 件，缺料 '+(b.shortages[0]?.short??0)+' 件，库存仍为 '+await stock()+' 件');
  }else if(cmd==='in'||cmd==='out'){
   const p=await preview(cmd,qty);
   const change=p.changes[0];
   console.log('预览  '+model+'    '+change.before+' → '+change.after+' 件');
   const entry=await commit(p.token);last=p.token;
   console.log('临时账本已确认  ·  版本 '+entry.version+'  ·  结余 '+await stock()+' 件');
  }else if(cmd==='repeat'&&last)await commit(last);
  else console.log('未知命令或无上次操作');
 }catch(e){console.log('操作已拦截  ·  '+e.message+'\n结余 '+await stock()+' 件')}
}
