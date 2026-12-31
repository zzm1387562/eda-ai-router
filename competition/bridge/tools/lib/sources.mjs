import https from 'node:https';
import {lookup} from 'node:dns';
import {isIP} from 'node:net';

function publicAddress(address,family){
 if(family===6)return /^[23][0-9a-f]{3}:/i.test(address)&&!/^2001:(?:0:|db8:|10:|20:)/i.test(address);
 const [a,b]=address.split('.').map(Number);
 return a>0&&a<224&&![10,127].includes(a)&&!(a===172&&b>=16&&b<=31)&&!(a===169&&b===254)&&!(a===192&&[0,168].includes(b))&&!(a===100&&b>=64&&b<128)&&!(a===198&&[18,19].includes(b));
}
function safeLookup(host,options,cb){
 lookup(host,{all:true},(err,items)=>{
  if(err)return cb(err);
  const addresses=items.filter(i=>publicAddress(i.address,i.family));
  if(!addresses.length||addresses.length!==items.length)return cb(Error('资料地址必须是公开网站'));
  if(options.all)cb(null,addresses);else cb(null,addresses[0].address,addresses[0].family);
 });
}
async function probe(input,remaining=4){
 const u=new URL(input);
 if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||isIP(u.hostname)||u.hostname.startsWith('[')||!u.hostname.includes('.'))throw Error('请提供公开 HTTPS 图纸或手册链接');
 const result=await new Promise((resolve,reject)=>{
  const req=https.get(u,{lookup:safeLookup,agent:false,signal:AbortSignal.timeout(9000),headers:{Range:'bytes=0-4095',Accept:'application/pdf,image/*,text/html,*/*'}},res=>{
   const meta={status:res.statusCode,type:res.headers['content-type']||'',location:res.headers.location};
   if(meta.status>=300||meta.status<200){res.destroy();resolve(meta);return;}
   res.once('data',chunk=>{res.destroy();resolve({...meta,bytes:chunk.length});});
   res.once('end',()=>resolve(meta));res.on('error',reject);
  });req.on('error',reject);
 });
 if(result.status>=300&&result.status<400&&result.location&&remaining)return probe(new URL(result.location,u),remaining-1);
 if(!result.bytes||!/^application\/(pdf|octet-stream)|^image\/|^text\/html/i.test(result.type))throw Error('无法读取图纸或手册（HTTP '+result.status+'）：'+u.hostname);
 return {url:u.href,type:result.type,checkedAt:new Date().toISOString()};
}
export async function checkSources(items){
 const urls=[...new Set(items.map(i=>new URL(i.url).href.split('#')[0]))],out=[];
 for(let i=0;i<urls.length;i+=4)out.push(...await Promise.all(urls.slice(i,i+4).map(u=>probe(u))));
 return out;
}

function xmlText(item,tag){
 const match=item.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>','i'));
 return match?match[1].replace(/^<!\[CDATA\[|\]\]>$/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>'):'';
}
export async function searchDesign(term){
 if(typeof term!=='string'||term.trim().length<2||term.length>120)throw Error('请输入芯片型号或参考板型号');
 const query=term.trim(),headers={'User-Agent':'EDA-Design-Reference/0.58'};
 async function search(kind,words){
  const q=query+' '+words;
  try{
   const url=new URL('https://www.bing.com/search');url.searchParams.set('format','rss');url.searchParams.set('q',q);
   const response=await fetch(url,{headers,signal:AbortSignal.timeout(8500)});
   if(response.ok){
    const xml=await response.text();
    const hits=[...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0,8).map(m=>({title:xmlText(m[1],'title'),url:xmlText(m[1],'link')})).filter(i=>i.url.startsWith('https://'));
    if(hits.length)return {kind,query:q,provider:'Bing',hits};
   }
  }catch{}
  return {kind,query:q,hits:[]};
 }
 const [schematic,pcb,local]=await Promise.all([
  search('schematic','reference design schematic filetype:pdf'),
  search('pcb','evaluation board PCB layout reference'),
  search('schematic','嘉立创 EDA 最小系统 原理图')
 ]);
 // Search results are candidates, never evidence of a native template.
 const hits=new Map();
 for(const item of local.hits.slice(0,4))hits.set(item.url,{...item,candidate:'最小系统检索，出处和适用性待核'});
 const hasLocal=hits.size>0;
 for(const item of schematic.hits)if(!hits.has(item.url))hits.set(item.url,item);
 if(hasLocal){
  schematic.hits=[...hits.values()].slice(0,10);
  schematic.minimumQuery=local.query;
  schematic.provider=schematic.provider||local.provider;
 }
 const results=[schematic,pcb];
 if(results.some(r=>!r.hits.length)){
  const url=new URL('https://api.github.com/search/repositories');url.searchParams.set('q',query+' pcb in:name,description,readme');url.searchParams.set('per_page','6');
  try{const r=await fetch(url,{headers,signal:AbortSignal.timeout(8000)});
  if(r.ok){const data=await r.json();for(const item of results.filter(v=>!v.hits.length)){item.provider='GitHub';item.query=url.searchParams.get('q');item.hits=(data.items||[]).map(repo=>({title:repo.full_name,url:repo.html_url}));}}
 }catch{}
 }
 if(!results.some(r=>r.hits.length))throw Error('未取得外部候选。用 library 找原始文档，从实际料号或参考板改写检索，保留原任务。');
 for(const v of results)if(!v.hits.length)v.next='本类缺候选，按实际型号和模块补查。先保留其余候选，登记仍须覆盖两类。';
 return results;
}

export async function fetchFigure71(input,left=3,deadline=Date.now()+20000){
 let u;try{u=new URL(input)}catch{throw Error('参考图链接不是合法 URL')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||isIP(u.hostname)||u.hostname.startsWith('[')||!u.hostname.includes('.'))throw Error('仅支持公开 HTTPS 图片');
 let r;
 try{
  r=await new Promise((resolve,reject)=>{
   const remaining=deadline-Date.now();
   if(remaining<=0){const e=Error('参考图下载超时');e.name='TimeoutError';reject(e);return}
   const req=https.get(u,{lookup:safeLookup,agent:false,signal:AbortSignal.timeout(Math.min(remaining,11000)),headers:{Accept:'image/png,image/jpeg'}},res=>{
    const status=res.statusCode;
    if(status>=300&&status<400&&res.headers.location&&left){res.destroy();return resolve({redirect:new URL(res.headers.location,u)})}
    if(status!==200||!/^image\/(png|jpeg)(;|$)/i.test(res.headers['content-type']||'')){res.destroy();return reject(Error('需要 PNG 或 JPEG 直链（HTTP '+status+'）。PDF/网页请用可显示页面的工具实际看图，再登记 external 与 viewer'))}
    const chunks=[];let bytes=0;
    res.on('error',reject);
    res.on('data',chunk=>{bytes+=chunk.length;if(bytes>3*1024*1024){res.destroy();reject(Error('参考图片超过 3 MiB，未写入学习记录。请换较小直链或外部阅图'));return}chunks.push(chunk)});
    res.on('end',()=>resolve({data:Buffer.concat(chunks)}));
   });
   req.on('error',reject);
  });
 }catch(e){
  const msg=String(e?.message??e);
  if(e?.name==='TimeoutError'||e?.name==='AbortError'||/aborted|timeout|超时/i.test(msg))throw Error('参考图下载超时（总时限 20 秒，含重定向）。未写入学习记录；可重试 figure 或换 PNG/JPEG 直链');
  if(/^需要 PNG 或 JPEG|^参考图片超过|^图片格式/.test(msg))throw e;
  throw Error('参考图下载中断：'+msg+'。未写入学习记录；可重试 figure 或换直链');
 }
 if(r.redirect)return fetchFigure71(r.redirect,left-1,deadline);
 const b=r.data;
 if(b.length>=24&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.readUInt32BE(16)*b.readUInt32BE(20)<=32000000)return {...r,mimeType:'image/png'};
 if(b.length>=10&&b.subarray(0,3).toString('hex')==='ffd8ff'&&b.subarray(-2).toString('hex')==='ffd9')return {...r,mimeType:'image/jpeg'};
 throw Error('图片格式或尺寸异常，请换清晰来源');
}
