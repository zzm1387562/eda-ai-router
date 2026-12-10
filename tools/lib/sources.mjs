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
 const results=await Promise.all([search('schematic','reference design schematic filetype:pdf'),search('pcb','evaluation board PCB layout reference')]);
 if(results.some(r=>!r.hits.length)){
  const url=new URL('https://api.github.com/search/repositories');url.searchParams.set('q',query+' pcb in:name,description,readme');url.searchParams.set('per_page','6');
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(10000)});
  if(r.ok){const data=await r.json();for(const item of results.filter(v=>!v.hits.length)){item.provider='GitHub';item.query=url.searchParams.get('q');item.hits=(data.items||[]).map(repo=>({title:repo.full_name,url:repo.html_url}));}}
 }
 if(results.some(r=>!r.hits.length))throw Error('未取得参考设计候选，请更换型号或检查联网环境后重新检索');
 return results;
}
