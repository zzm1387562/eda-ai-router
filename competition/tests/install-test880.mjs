import {strict as assert} from 'node:assert';
import {readFileSync,mkdtempSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const home=mkdtempSync(resolve('test880/check-'));
Object.assign(process.env,{LOCALAPPDATA:home,APPDATA:home,EDA_PARTS_DIR:home,EDA_PET_NO_WINDOW:'1',EDA_ROUTER_NO_TASK:'1'});
const base=resolve('build/AI布线助手-0.88.1'),load=p=>import(pathToFileURL(p));
const setup=createRequire(import.meta.url)(join(base,'codex-setup.cjs'));
const ready=setup.installPayload();
assert(ready.command.includes('0.88.1-contest.1')&&existsSync(ready.command)&&existsSync(ready.args[0]));
const src=join(home,'eda-ai-router/releases/0.88.1-contest.1/tools/lib');
const isolated=join(home,'isolated');mkdirSync(isolated);
for(const name of ['plugin.mjs','standards763.json','handbook.mjs','assist763.mjs'])copyFileSync(join(src,name),join(isolated,name));
const {readChapter}=await load(join(isolated,'handbook.mjs'));
const {guide763}=await load(join(isolated,'assist763.mjs'));
const {policy,origin}=await load(join(isolated,'plugin.mjs'));
assert.equal(origin.connectorVersion,'0.88.1');
assert.equal(origin.version,'0.88.1');
assert(guide763({userRequest:'ESP32 四层板'}).excerpts.length>=3);
assert(readChapter('design762').includes('powerPaths'));
for(const [name,digest] of Object.entries(policy.chapters)){
 const {embeddedChapter}=await load(join(isolated,'plugin.mjs'));assert(embeddedChapter(name));
}
const {preferences}=await load(join(src,'parts.mjs'));
assert.equal(preferences().reviews,2);assert.equal(preferences().references,2);
console.log('PASS isolated Codex installer, standards without extension, independent versions, chapters',Object.keys(policy.chapters).length);
