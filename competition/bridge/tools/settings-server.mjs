import {recent850} from './lib/pilot850.mjs';
import {usage} from './lib/usage38.mjs';
import {instance,serveProbe} from '../ports76.mjs';
import {observe,log,detail} from '../diag74.mjs';
observe();
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {pluginText} from './lib/plugin.mjs';
import {createClient} from './lib/hub.mjs';
import {preferences,setPreferences,listCards,classes,matchingCards,previewChanges,commitChanges} from './lib/parts.mjs';
const port=instance('settings');
const origin='http://127.0.0.1:'+port;
const html=pluginText('iframe/settings.html').replace(' data-eda-host','')
 .replace('<details id="usage38">','<details id="records850"><summary>最近验收记录</summary><div id="past850" style="line-height:1.9;padding:12px 0"></div><button type="button" id="export850">导出验收摘要</button></details><details id="usage38">')
 .replace('</script></html>',`$("records850").ontoggle=action(async()=>{
  if(!$("records850").open)return;
  const {recent}=await api('/history850'),box=$("past850");
  box.replaceChildren();if(!recent.length)box.textContent="暂无验收记录";
  for(const r of recent){
   const row=document.createElement("div");row.style.borderBottom="1px solid #dde6f2";
   row.textContent=new Date(r.at).toLocaleString()+" · "+r.id.slice(0,8)+" · "+r.footprints+" 件 · "+r.score+" 分 · 复查 "+r.reviews+" 轮";box.append(row);
  }
  $("export850").disabled=!recent.length;
  $("export850").onclick=()=>{
   const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([JSON.stringify(recent,null,2)],{type:"application/json"}));
   link.download="AI布线助手-验收摘要.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
 });</script></html>`);
const hub=createClient();
const drafts=new Map();
async function body(req){
 let text='';req.setEncoding('utf8');
 for await(const chunk of req){text+=chunk;if(text.length>40000)throw Error('请求内容过长');}
 return JSON.parse(text);
}
async function dispatch(route,input){
 switch(route){
 case '/usage':return usage();
 case '/history850':return {recent:recent850()};
 case '/preferences':return preferences();
 case '/preferences/save':return setPreferences(input);
 case '/status':return hub.call('advisor-status');
 case '/save':return hub.call('advisor-save',{provider:input.provider,model:input.model,apiKey:input.apiKey});
 case '/list':return {classes:classes(),rows:listCards(input)};
 case '/chat':{
  const question=String(input.question||'').trim();
  if(!question||question.length>3000)throw Error('请提供 1 至 3000 字的操作要求');
  const history=Array.isArray(input.history)?input.history.slice(-6).map(v=>({role:v.role==='user'?'user':'assistant',text:String(v.text).slice(0,700)})):[];
  const terms=[...(question.match(/\bC\d+\b|[A-Za-z0-9][A-Za-z0-9._-]{2,}/gi)||[]),...classes().map(c=>c.subtype).filter(t=>question.includes(t)),...classes().map(c=>c.category).filter(t=>question.includes(t))];
  const candidates=matchingCards([...new Set(terms)]);
  const result=await hub.call('inventory-advice',{question,history,candidates:candidates.map(c=>c.line)},120000);
  const ops=previewChanges(result.operations);
  for(const [id,d] of drafts)if(d.until<Date.now())drafts.delete(id);
  let token;
  if(ops.length){
   if(drafts.size>=100)drafts.delete(drafts.keys().next().value);
   token=randomUUID();
   drafts.set(token,{ops,until:Date.now()+600000});
  }
  return {reply:result.reply,token,preview:ops.map(o=>({action:o.action,line:o.line}))};
 }
 case '/apply':{
  const d=drafts.get(input.token);
  drafts.delete(input.token);
  if(!d || d.until<Date.now())throw Error('预览已失效，请重新提交');
  return commitChanges(d.ops);
 }
 case '/cancel':drafts.delete(input.token);return {};
 default:throw Error('未知操作');
 }
}
const server=createServer(async(req,res)=>{
 if(serveProbe('settings',port,req,res))return;
 const host='127.0.0.1:'+port;
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 if(req.headers.host!==host){res.writeHead(403).end();return;}
 if(req.method==='GET' && req.url==='/health'){res.end('eda-inventory-v1');return;}
 if(req.method==='GET' && req.url==='/'){
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);return;
 }
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json'){res.writeHead(403).end();return;}
 try{const value=await dispatch(req.url,await body(req));res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(value));}
 catch(error){res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error instanceof SyntaxError?'请求格式错误':String(error.message)}));}
});
server.on('error',e=>{log('settings-error',detail(e));process.exitCode=['EADDRINUSE','EACCES'].includes(e.code)?98:1;if(server.listening)server.close()});
server.listen({port,host:'127.0.0.1',exclusive:true});
