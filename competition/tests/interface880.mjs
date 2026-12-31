import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks} from 'node:module';
import {Script} from 'node:vm';
const tmp=mkdtempSync(resolve('test880/settings-'));
Object.assign(process.env,{APPDATA:tmp,LOCALAPPDATA:tmp,EDA_PARTS_DIR:tmp});
const load=f=>import(pathToFileURL(resolve('build/AI布线助手-0.88.1/bridge/tools',f+'.mjs')));
registerHooks({load(url,ctx,next){
 const r=next(url,ctx);
 if(!url.endsWith('/settings-server.mjs'))return r;
 const marker="server.listen({port,host:'127.0.0.1',exclusive:true});";
 const s=String(r.source);assert(s.includes(marker));
 return {...r,source:s.replace(marker,'export {dispatch,html};')};
}});
const {dispatch,html}=await load('settings-server');
assert(!html.includes('id="reviews"')&&!html.includes('复查轮数')&&html.includes('id="records850"'));
const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];assert(scripts.length);
for(const [,s] of scripts)new Script(s);
const {preferences}=await load('lib/parts'),initial=preferences();
for(const reviews of [1,9]){
 const x=await dispatch('/preferences/save',{references:4,layers:4,reviews});
 assert.equal(x.references,4);assert.equal(x.layers,4);assert.equal(x.reviews,2);assert.deepEqual(x.safety,initial.safety);
}
const {archive850}=await load('lib/pilot850');
for(let i=0;i<42;i++)archive850({id:'privateTest'+i,mode:'new',finished:true,grades:{percent:98},receipt:{reviews:2,drcIssues:0,unrouted:0,footprints:4}});
const {recent}=await dispatch('/history850',{});
assert.equal(recent.length,40);assert(!JSON.stringify(recent).includes('privateTest'));assert.equal(recent[0].reviews,2);
console.log('PASS settings HTML, fixed reviews, preferences, bounded local history');
