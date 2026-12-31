import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {mkdtempSync} from 'node:fs';
import assert from 'node:assert/strict';
const role=process.argv[2];
if(role){
 const {database,stateGet,stateSet}=await import(pathToFileURL(resolve('build/AI布线助手-0.88.1/bridge/tools/lib/parts.mjs')));
 const db=database();
 assert.equal(db.prepare('PRAGMA synchronous').get().synchronous,+process.env.TEST_SYNC);
 assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,process.env.TEST_MODE);
 if(role==='crash'){
  stateSet('task74:sim',{value:'committed'});
  db.exec('PRAGMA cache_size=8;BEGIN IMMEDIATE');
  stateSet('task74:sim',{value:'partial'});
  stateSet('temp','x'.repeat(524288));
  process.exit(42);
 }
 assert.deepEqual(stateGet('task74:sim'),{value:'committed'});
 assert.equal(stateGet('temp'),null);
 assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 db.close();
}else{
 for(const wal of [false,true]){
  const home=mkdtempSync(resolve('test880/journal-'));
  const init=new DatabaseSync(join(home,'parts.sqlite'));
  if(wal)init.prepare('PRAGMA journal_mode=WAL').get();
  const sync=init.prepare('PRAGMA synchronous').get().synchronous;
  init.close();
  for(const role of ['crash','recover']){
   const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url),role],{windowsHide:true,timeout:15000,encoding:'utf8',
    env:{...process.env,APPDATA:home,LOCALAPPDATA:home,EDA_PARTS_DIR:home,TEST_SYNC:String(sync),TEST_MODE:wal?'wal':process.platform==='win32'?'truncate':'delete'}});
   assert.equal(result.status,role==='crash'?42:0,result.stderr);
  }
 }
 console.log('PASS interrupted transaction rollback, retained commit, unchanged sync and WAL, integrity_check');
}
