const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve(process.argv[2]||'build/AI布线助手-0.88.1');
const file=path.join(base,'codex-setup.cjs');
const source=fs.readFileSync(file,'utf8');
const home=fs.mkdtempSync(path.resolve('test880/registration-'));
const env={LOCALAPPDATA:home,APPDATA:home,ProgramFiles:home,SystemRoot:home,EDA_ROUTER_NO_TASK:'1'};
const version=process.argv[3]||'0.77.0';
assert(['0.76.4','0.77.0','0.85.0','0.86.0','0.87.0','0.88.0'].includes(version));
const prior=path.join(home,'eda-ai-router/releases/'+version+'-codex-pet.1');
let current={enabled:true,transport:{command:path.join(prior,'runtime/node.exe'),args:[path.join(prior,'start-mcp.mjs')]}};
let adds=0;
const fake=(exe,args)=>{
 const ret=data=>({status:0,stdout:typeof data==='string'?data:JSON.stringify(data)});
 if(exe.endsWith('powershell.exe'))return ret(file);
 if(exe!==file){assert(exe.startsWith(home)&&exe.endsWith('node.exe'));return ret('ok')}
 assert.equal(args[0],'mcp');
 if(args[1]==='--help')return ret('mcp add');
 if(args[1]==='list')return ret([{name:'jlceda-competition'}]);
 if(args[1]==='get')return ret(current);
 assert.equal(args[1],'add');assert.equal(args[2],'jlceda-competition');
 adds++;current={enabled:true,transport:{command:args[4],args:args.slice(5)}};
 return ret('ok');
};
const context={module:{exports:{}},require:k=>k==='node:child_process'?{spawnSync:fake}:require(k),
 __dirname:base,Buffer,process:{env,pid:process.pid},console:{log(){},warn(){}}};
vm.runInNewContext(source+'\nmain();',context);
assert.equal(adds,1);assert(current.transport.command.includes('0.88.1-contest.1'));
assert(fs.existsSync(current.transport.command)&&fs.existsSync(current.transport.args[0]));
current={...current,transport:{...current.transport,command:path.join(home,'custom.exe')}};
assert.throws(()=>vm.runInNewContext('main()',context),/保留原配置/);
assert.equal(adds,1);
console.log('PASS simulated standard '+version+' upgrade, custom registration preserved, no external process');
