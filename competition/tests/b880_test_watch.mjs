import {strict as assert} from 'node:assert';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, utimesSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const pkg = resolve('build/AI布线助手-0.88.1');
const tmp = mkdtempSync(join(tmpdir(), 'b33-watch-'));
process.env.LOCALAPPDATA = join(tmp, 'Local');
process.env.APPDATA = join(tmp, 'Roaming');
process.env.EDA_WATCH_DRY = '1';
mkdirSync(process.env.LOCALAPPDATA, {recursive: true});
mkdirSync(process.env.APPDATA, {recursive: true});
const base = join(process.env.LOCALAPPDATA, 'eda-ai-router');
const state = join(base, 'pet-0762');
const mod = await import(pathToFileURL(join(pkg, 'bridge', 'watch-pet.cjs')).href);

// 1) 缺失心跳 -> 尝试补拉（dry，不真正起进程）
let r = mod.ensurePet();
assert.equal(r.launched, true); assert.equal(r.dry, true); assert.equal(r.reason, 'missing');

// 2) 用户右键隐藏 off -> 不自动打扰
mkdirSync(state, {recursive: true});
writeFileSync(join(state, 'off'), 'off');
r = mod.ensurePet();
assert.equal(r.launched, false); assert.equal(r.reason, 'hidden-off');
rmSync(join(state, 'off'));

// 3) 新鲜心跳且 PID 存活 -> 不重复拉起
writeFileSync(join(state, 'alive'), String(process.pid));
r = mod.ensurePet();
assert.equal(r.launched, false); assert.equal(r.reason, 'alive'); assert.equal(r.pid, process.pid);

// 4) 心跳过期 -> 补拉
const old = Date.now() / 1000 - 30;
utimesSync(join(state, 'alive'), old, old);
r = mod.ensurePet();
assert.equal(r.launched, true); assert.equal(r.dry, true); assert.equal(r.reason, 'stale');

// 5) 心跳新鲜但 PID 已死 -> 判定 pid-dead 并补拉
writeFileSync(join(state, 'alive'), '9999999');
r = mod.ensurePet();
assert.equal(r.launched, true); assert.equal(r.dry, true); assert.equal(r.reason, 'pid-dead');

// 6) 默认端口 43255-43257，旧 417xx 不出现
const ports = mod.readPorts();
assert.deepEqual(ports, {hub: 43256, settings: 43257, http: 43255});
// 用隔离的高位未监听端口验证端口探测失败时走补拉分支（dry）
const localDir = join(base, 'local', '0.88.1');
mkdirSync(localDir, {recursive: true});
writeFileSync(join(localDir, 'hub.port'), '42999');
writeFileSync(join(localDir, 'settings.port'), '42998');
writeFileSync(join(localDir, 'http.port'), '42997');
const h = await mod.ensureHub(true);
assert.equal(h.dry, true);
assert.deepEqual(h.ports, {hub: 42999, settings: 42998, http: 42997});
assert.deepEqual(h.open, [false, false, false]);

// 7) 日志写入 watch.log 且包含心跳与端口补拉记录
const logText = readFileSync(join(state, 'watch.log'), 'utf8');
assert(logText.includes('pet-launch-dry'));
assert(logText.includes('hub-launch-dry'));

// 8) 看门狗脚本存在且 VBS 指向 runtime\node.exe + watch-pet.cjs
const vbs = readFileSync(join(pkg, 'bridge', 'watch-pet.vbs'), 'utf8');
assert(vbs.includes('runtime\\node.exe') && vbs.includes('watch-pet.cjs') && vbs.includes('--watch'));
assert(existsSync(join(pkg, 'bridge', 'routerpet.exe')) === false); // sanity: pet is under pet/
assert(existsSync(join(pkg, 'bridge', 'pet', 'RouterPet.exe')));
console.log('WATCHDOG PASS 0.88.1', {ports, reasonChecks: ['missing', 'hidden-off', 'alive', 'stale', 'pid-dead']});
rmSync(tmp, {recursive: true, force: true});
