import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createClient} from './lib/hub.mjs';
import {preferences,setPreferences,stateGet,stateSet,listCards,classes,matchingCards,previewChanges,commitChanges} from './lib/parts.mjs';
const port=49632;
const origin='http://127.0.0.1:'+port;
const html=readFileSync(new URL('./settings.html',import.meta.url),'utf8');
const hub=createClient();
const drafts=new Map();
async function body(req){
 let text='';req.setEncoding('utf8');
 for await(const chunk of req){text+=chunk;if(text.length>40000)throw Error('请求内容过长');}
 return JSON.parse(text);
}
async function dispatch(route,input){
 switch(route){
 case '/preferences':return preferences();
 case '/preferences/save':return setPreferences(input);
 case '/layout/read':
 case '/layout/approve':{
  if(!/^[a-f0-9-]{36}$/.test(input.id))throw Error('布局编号无效');
  const key='layout:'+input.id, p=stateGet(key);
  if(!p)throw Error('找不到布局预览');
  if(route==='/layout/approve'){
   if(p.status!=='pending')throw Error('布局已处理，请刷新');
   p.status='approved';stateSet(key,p);
  }
  return {parts:p.parts,moves:p.moves,status:p.status};
 }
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
createServer(async(req,res)=>{
 const host='127.0.0.1:'+port;
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 if(req.headers.host!==host){res.writeHead(403).end();return;}
 if(req.method==='GET' && req.url==='/health'){res.end('eda-inventory-v1');return;}
 if(req.method==='GET' && (req.url==='/'||req.url?.startsWith('/layout?id='))){
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(req.url==='/'?html:readFileSync(new URL('./layout.html',import.meta.url),'utf8'));return;
 }
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json'){res.writeHead(403).end();return;}
 try{const value=await dispatch(req.url,await body(req));res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(value));}
 catch(error){res.writeHead(400,{'Content-Type':'application/json'}).end(JSON.stringify({error:error instanceof SyntaxError?'请求格式错误':String(error.message)}));}
}).listen(port,'127.0.0.1');
