import assert from 'node:assert/strict';
import vm from 'node:vm';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync,readFileSync} from 'node:fs';
const read=async v=>{
 const base=resolve('build/AI布线助手-'+(v===760?'0.88.1':'0.75.'+v)+'/bridge/tools/lib/plugin.mjs');
 const pluginText=v===40?()=>readFileSync('tests/index40.js','utf8'):(await import(pathToFileURL(base))).pluginText;
 const code=pluginText('dist/index.js');
 const ctx={eda:{},setTimeout,clearTimeout};
 vm.runInNewContext(code.replace('return __toCommonJS(index_exports);','globalThis.api={sheet71,score70,audit46,tools71,commands:COMMANDS,scene70};return __toCommonJS(index_exports);'),ctx);
 return {...ctx.api,eda:ctx.eda};
};
const old=await read(40),cur=await read(760);
const blank=()=>({document:{uuid:'S',documentType:1},labels:[],wires:[],frames:[],parts:[],expected:{}});
function port(s,ref,x,y,side,n){
 const dx=side==='W'?1:side==='E'?-1:0,dy=side==='S'?1:side==='N'?-1:0;
 const mx=x+dx*20,my=y+dy*20;
 const p={id:ref,ref,x:mx,y:my,rotation:0,full39:[mx-18,my-16,mx+18,my+16],pins:[{x,y,number:'1'}]};
 if(dx)p.full39[dx===1?0:2]=x;
 if(dy)p.full39[dy===1?1:3]=y;
 s.parts.push(p);s.expected[ref+'.1']=n;
 return p;
}
const solve=(s,engine=cur,opts={})=>engine.sheet71(s).complete40({expected:s.expected,...opts});
function readback(s,result,labels=true){
 const out=structuredClone(s);
 for(const [i,p] of result.items.entries()){
  const id='w'+(out.wires.length+1);
  out.wires.push({id,net:p.net,points:p.points});
  if(labels)out.labels.push({parent:id,id:'n'+i,kind:'NET',text:p.net,x:p.points[0][0],y:p.points[0][1]+1,size:9});
 }
 return out;
}
function review(s){
 const components=s.parts.map(p=>({props:{Designator:p.ref},pinInfoMap:p.pins.map(k=>({number:k.number,net:s.expected[p.ref+'.'+k.number]||''}))}));
 return cur.sheet71(s).check({expected:s.expected,nc:{},lessons:[]},{components});
}
function metrics(plan){
 const lens=plan.items.map(p=>p.points.slice(1).reduce((a,[x,y],i)=>a+Math.abs(x-p.points[i][0])+Math.abs(y-p.points[i][1]),0));
 return {count:lens.length,total:lens.reduce((a,b)=>a+b,0),longest:Math.max(...lens,0)};
}
function paired(n,dist,net='SIG'){
 const s=blank();
 for(let i=0;i<n;i++){
  const x=80+(i%8)*230,y=80+Math.floor(i/8)*105;
  port(s,'J'+i,x,y,'E',net+i);port(s,'U'+i,x+dist,y,'W',net+i);
 }
 return s;
}
{
 const s=paired(1,330),v=solve(s);
 assert.equal(v.stats.direct,0);assert.equal(v.stats.stubs,2);assert.equal(metrics(v).longest,20);
 const nice=readback(s,v);
 assert(review(nice).pass);assert.equal(solve(nice).items.length,0);
 const noLabels=readback(s,v,false);
 assert(!review(noLabels).pass);assert.equal(solve(noLabels).items.length,0);
 const long={expected:s.expected,net:'SIG0',from:'J0.1',to:'U0.1'};
 assert.throws(()=>cur.sheet71(s).wire(long),/过长/);
 assert(!cur.sheet71(s).wire({...long,allowLong:true}).exists);
 const rail=paired(1,100);rail.expected={'J0.1':'GND','U0.1':'GND'};
 assert.equal(solve(rail).stats.stubs,2);assert.equal(solve(rail,cur,{maxRail:110}).stats.direct,1);
 assert.equal(solve(paired(1,100)).stats.direct,1);
 const chain=paired(1,60);port(chain,'X1',420,80,'W','SIG0');
 const cluster=solve(chain);
 assert.equal(cluster.stats.direct,1);assert.equal(cluster.stats.stubs,1);
 assert(review(readback(chain,cluster)).pass);
 assert.equal(solve(chain,cur,{frameLabels:false}).stats.stubs,0);
 const loose=readback(chain,cluster,false);
 loose.wires.push({id:'dangling',net:'SIG0',points:[[110,80],[110,100]]});
 const retry=solve(loose);
 assert.equal(retry.items.length,0);assert.equal(retry.gaps.length,3);
 assert(retry.gaps.every(p=>p.reason.includes('缺可见标签')));
 console.log('PASS distance, overrides, grouped labels, missing label blocks check and prevents duplicate, repeat 0');
}
{
 const s=paired(1,110);
 // Horizontal passive with collinear pins. Wire at y=80 cuts across its measured body but misses y=88 pin row.
 s.parts.push({id:'R',ref:'R',x:135,y:88,full39:[115,74,155,102],pins:[{number:'1',x:115,y:88},{number:'2',x:155,y:88}]});
 s.expected['R.1']=s.expected['R.2']=null;
 const o=solve(s,old);assert.equal(o.items.length,1);assert.equal(review(readback(s,o)).crossingCount,1);
 const v=solve(s);assert.equal(v.stats.stubs,2,JSON.stringify(v));
 assert(review(readback(s,v)).pass);
 const args={net:'SIG0',from:'J0.1',to:'U0.1',expected:s.expected,allowLong:true};
 assert.throws(()=>cur.sheet71(s).wire(args),/符号/);
 const f=structuredClone(s);delete f.parts[2].full39;
 assert.throws(()=>cur.sheet71(f).wire(args),/符号/);
 const t=paired(1,90);t.labels.push({kind:'Value',text:'10k',x:120,y:76,bbox:[120,75,140,85]});
 assert.equal(solve(t).stats.direct,0);
 const w=paired(1,90);w.wires=[{id:'CLK',net:'CLK',points:[[128,40],[128,130]]}];
 assert.equal(solve(w).stats.direct,0);
 const m=paired(1,80);m.parts[0].full39=[40,-96,80,-64];m.parts[0].bbox=[40,-96,80,80];assert.equal(solve(m).stats.direct,1);
 m.parts.push({id:'L',ref:'L',x:120,y:200,full39:[105,-215,135,-185],bbox:[105,-215,135,215],pins:[{number:'1',x:105,y:200},{number:'2',x:135,y:200}]});
 assert.equal(solve(m).stats.direct,1);
 const up=blank();port(up,'A',80,80,'N','Z');port(up,'B',80,180,'S','Z');
 up.parts.push({ref:'C',id:'C',x:88,y:135,full39:[73,112,103,158],pins:[{number:'1',x:88,y:112},{number:'2',x:88,y:158}]});up.expected['C.1']=up.expected['C.2']=null;
 assert.equal(solve(up).stats.direct,0);assert(review(readback(up,solve(up))).pass);
 const z=paired(1,80);z.parts[1].y+=30;z.parts[1].pins[0].y+=30;z.parts[1].full39[1]+=30;z.parts[1].full39[3]+=30;
 const path=solve(z);assert.equal(path.stats.direct,1);assert.equal(path.items[0].points.length,4);assert(review(readback(z,path)).pass);
 console.log('PASS horizontal/vertical passive, measured frame, fallback, mirror axis, text, foreign wire, outward exit and short Z path');
}
{
 const s=paired(3,60),v=solve(s),good=readback(s,v);
 const a=cur.sheet71(good).linkage41(s.expected);
 assert.equal(a.pairTotal,3);assert.equal(a.pairConnected,3);
 const disconnected=readback(paired(1,300),solve(paired(1,300)),false);
 assert.equal(cur.sheet71(disconnected).linkage41(disconnected.expected).linkage,0);
 const named=readback(paired(1,300),solve(paired(1,300)));
 assert.equal(cur.sheet71(named).linkage41(named.expected).labeledPairs,1);
 const score=cur.score70(good,{expected41:s.expected},{issues:[]});
 assert.equal(score.scores.linkage,15,JSON.stringify(score));
 console.log('PASS scoring counts 3 planned pairs, excludes unrelated symbols, accepts visible separate labels only');
}
{
 const s=paired(3,60),eda=cur.eda,sw=[];let rev=0;
 eda.dmt_SelectControl={getCurrentDocumentInfo:()=>s.document};
 eda.sys_FileManager={getDocumentSource:()=>JSON.stringify({test:'rev',rev,sw})};
 eda.sch_PrimitiveComponent={getAllPrimitiveId:()=>s.parts.map(p=>p.id),get:([id])=>[{...s.parts.find(p=>p.id===id),componentType:'part',designator:id}],getAllPinsByPrimitiveId:id=>s.parts.find(p=>p.id===id).pins.map(k=>({...k,pinNumber:k.number}))};
 eda.sch_Primitive={getPrimitivesBBox:([id])=>{const [minX,minY,maxX,maxY]=s.parts.find(p=>p.id===id).full39;return {minX,minY,maxX,maxY}}};
 eda.sch_PrimitiveWire={getAllPrimitiveId:()=>sw.map(p=>p.id),get:([id])=>[sw.find(p=>p.id===id)],create(line,net){const obj={id:'Q'+sw.length,line,net};sw.push(obj);return obj}};
 const items=Array.from({length:3},(_,i)=>({from:'J'+i+'.1',to:'U'+i+'.1',net:'SIG'+i}));
 const a={doc:'S',expected:s.expected,items,op:'wirebatch'};
 await assert.rejects(()=>cur.tools71(a),/标题栏/);for(const p of s.parts){p.y+=250;p.pins[0].y+=250;p.full39[1]+=250;p.full39[3]+=250}rev++;
 const plan=await cur.tools71(a);const routes=plan.items.map(p=>[p.net,p.points]);
 assert.equal(routes.length,3);rev++;
 const commit=()=>cur.commands['sch-batch40']({...a,routes});
 await assert.rejects(commit,/预检/);assert.equal(sw.length,0);
 await cur.tools71(a);
 const ok=await commit();assert.equal(ok.created,3);assert.equal(sw.length,3);
 await assert.rejects(commit,/预检/);
 const read=await cur.tools71(a);assert(read.items.every(p=>p.exists));
 let partCalls=0,wireCalls=0;
 const single=eda.sch_PrimitiveComponent.get;
 eda.sch_PrimitiveComponent.get=ids=>{partCalls++;return ids.flatMap(id=>single([id])).reverse()};
 eda.sch_PrimitiveWire.get=ids=>{wireCalls++;return ids.map(id=>{const w=sw.find(p=>p.id===id);return {getState_PrimitiveId:()=>w.id,getState_Net:()=>w.net,getState_Line:()=>w.line}}).reverse()};
 rev++;
 const bulk=await cur.tools71(a);
 assert(bulk.items.every(p=>p.exists));assert.equal(partCalls,1);assert.equal(wireCalls,1);
 console.log('PASS shuffled bulk readback, getters, fallback, 6 symbols and 3 wire detail calls reduced to 2');
 const p=paired(121,60),b=solve(p);assert.equal(b.items.length,120);assert.equal(b.limited,true);
 const rest=solve(readback(p,b));assert.equal(rest.items.length,1);
 console.log('PASS batched manual preflight, changed source invalidates plan, stale replay rejected, 120+1 continuation');
}
const example=blank();
for(const [i,n,d] of [[1,'EN',75],[2,'SDA',410],[3,'VCC',260],[4,'RST',110],[5,'GND',410]]){
 const y=i*85;
 port(example,'J'+i,85,y,'E',n);
 port(example,'U'+i,85+d,y,'W',n);
}
example.parts.push({ref:'R6',id:'R6',x:140,y:348,full39:[121,334,159,362],pins:[{number:'1',x:121,y:348},{number:'2',x:159,y:348}]});
example.expected['R6.1']=example.expected['R6.2']=null;
const before=solve(example,old),after=solve(example);
assert(review(readback(example,after)).pass);
const demo={parts:example.parts,before:before.items,after:after.items,metrics:[metrics(before),metrics(after)],crossings:[review(readback(example,before)).crossingCount,review(readback(example,after)).crossingCount]};
assert.deepEqual(demo.crossings,[1,0]);assert(demo.metrics[1].total<demo.metrics[0].total);
assert.deepEqual(demo.metrics,[{count:5,total:1265,longest:410},{count:9,total:235,longest:75}]);
console.log('PASS example',JSON.stringify(demo.metrics),JSON.stringify(demo.crossings));
const perf=paired(96,65);
function bench(impl){
 const start=performance.now(),v=solve(perf,impl),time=performance.now()-start;
 assert.equal(v.items.length,96);return time;
}
for(let i=0;i<3;i++){bench(old);bench(cur)}
const samples=[[],[]];
for(let i=0;i<11;i++)for(const j of (i%2?[1,0]:[0,1]))samples[j].push(bench([old,cur][j]));
const med=samples.map(xs=>+xs.slice().sort((a,b)=>a-b)[5].toFixed(2));
console.log('96 pairs / 11 samples / median planner ms',med);
writeFileSync('test880/result762.json',JSON.stringify({...demo,med,samples}));

