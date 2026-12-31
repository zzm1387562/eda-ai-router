import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';

const pkg = path.resolve('build/AI布线助手-0.88.1');
const lib = path.join(pkg, 'bridge/tools/lib');
process.env.EDA_PARTS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'b30-place-'));
const {pluginText, policy, origin} = await import(pathToFileURL(path.join(lib, 'plugin.mjs')));
const {capabilities: allCaps} = await import(pathToFileURL(path.join(lib, 'manager.mjs')));
const {designSession} = await import(pathToFileURL(path.join(lib, 'design.mjs')));
const {stateSet} = await import(pathToFileURL(path.join(lib, 'parts.mjs')));

const sourceText = (parts) => ['HEAD||{"docType":"SCH_PAGE","uuid":"doc","version":"1","client":"c"}', 'META||{"title":"P1"}', ...parts.map((p, i) => `COMPONENT||${JSON.stringify({id: p.id, x: p.x, y: p.y, rotation: p.rotation, designator: p.ref, subPartName: p.unit || '1', attrs: {DeviceName: p.name, 'Supplier Part': p.supplierId || ''}})}`)].join('\n');
const device = {uuid: 'dev-u2', name: 'TX4211_C5440788', libraryUuid: 'lib', symbolUuid: 'sym', footprintUuid: 'fp', lcscId: 'C5440788', attributes: {'Supplier Part': 'C5440788'}};

const store = {doc: {documentType: 1, uuid: 'doc', projectUuid: 'P'}, project: 'P', parts: [], nextId: 1, delayMs: 260, gets: 0, creates: 0};
function item(p) {
  const ready = Date.now() >= (p.readyAt || 0);
  return {
    getState_PrimitiveId: () => p.id,
    getState_ComponentType: () => 'part',
    getState_Designator: () => ready ? p.ref : '',
    getState_Name: () => ready ? (p.name ?? '={Manufacturer Part}') : '',
    getState_SubPartName: () => ready ? (p.unit ?? '1') : '',
    getState_SupplierId: () => ready ? (p.supplierId ?? '') : '',
    getState_ManufacturerId: () => ready ? (p.manufacturerId ?? '') : '',
    getState_OtherProperty: () => ready ? (p.other || {}) : {},
    getState_Component: () => ready ? (p.comp || null) : null,
    internalX:p.x, getState_X(){return ready ? this.internalX : null},
    y:ready?p.y:null, getState_Y(){return null},
    getState_Rotation: () => p.rotation || 0,
    getState_PrimitiveLock: () => false,
    setState_Designator(v) { p.ref = v; },
    done() {}, toAsync() { return this; }
  };
}
const eda = {
  dmt_SelectControl: {getCurrentDocumentInfo: async () => ({...store.doc})},
  dmt_Project: {getCurrentProjectInfo: async () => ({uuid: store.project})},
  sch_PrimitiveComponent: {
    getAllPrimitiveId: async () => store.parts.map(p => p.id),
    get: async ids => (Array.isArray(ids) ? ids : [ids]).map(id => { const p = store.parts.find(x => x.id === id); store.gets++; return p ? item(p) : null; }),
    create: async (dev, x, y, ...rest) => {
      store.creates++;
      const id = 'new-' + store.nextId++;
      store.parts.push({id, ref: 'U?', name: '={Manufacturer Part}', x, y, rotation: rest[1] ?? 0, readyAt: Date.now() + store.delayMs, comp: {uuid: dev.uuid}, supplierId: ''});
      return {getState_PrimitiveId: () => id};
    }
  }
};
eda.sys_FileManager={getDocumentSource:async()=>['{"type":"DOCHEAD","id":"doc"}||{"docType":"SCH_PAGE","uuid":"doc"}', ...store.parts.map(p=>JSON.stringify({type:'COMPONENT',id:p.id})+'||'+JSON.stringify(p))].join('\n')};
eda.sch_PrimitiveWire={getAllPrimitiveId:async()=>[]};
eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId=async()=>[];

const box = {eda, setTimeout, clearTimeout};
vm.runInNewContext(pluginText('dist/index.js').replace('return __toCommonJS(index_exports);', 'globalThis.commandsForTest=COMMANDS;return __toCommonJS(index_exports);'), box, {timeout: 2000});
const cmds = box.commandsForTest;

// 1) Extension waits for asynchronously filled attributes, then sets wanted designator
const beforeGets = store.gets;
const r = await cmds['place-component']({mode: 'create', operationId: 'settle-u2', digest: 'a'.repeat(64), doc: 'doc', project: 'P', args: [device, 330, 650], designator: 'U2'});
assert.equal(r.settled, true, JSON.stringify(r));
assert.equal(r.state, 'created');
assert.equal(r.created[0].ref, 'U2');
assert.equal(r.created[0].x, 330);
assert.equal(r.created[0].y, 650);
assert.equal(r.created[0].name, '={Manufacturer Part}');
assert(store.gets - beforeGets > 2, 'should poll more than once while attributes settle');

// 2) Legacy conflict/mismatch records with blank observed get reconciled by design resume using template names/designator
store.parts = [
  {id: 'prim-j1', ref: 'J1', name: '={Manufacturer Part}', x: 120, y: 700, rotation: 0, supplierId: ''},
  {id: 'prim-u2', ref: 'U2', name: '={Manufacturer Part}', x: 330, y: 650, rotation: 0, supplierId: ''},
  {id: 'prim-u5', ref: 'U5', name: '={Manufacturer Part}', x: 950, y: 640, rotation: 0, supplierId: ''},
  {id: 'prim-j2', ref: 'J2', name: '={Manufacturer Part}', x: 700, y: 700, rotation: 0, supplierId: ''}
];
const mkRec = (operationId, primitiveId, ref, x, y, state, partName, code) => ({operationId, intent: ref + ' test', project: 'P', doc: 'doc', part: {name: partName, code, uuid: 'u-' + ref}, x, y, unit: null, rotation: 0, mirror: null, addToBom: null, addToPcb: null, designator: ref, beforeHash: 'before', state, startedAt: new Date().toISOString(), attempts: 1, digest: operationId.padEnd(64, '0').slice(0, 64), primitiveId, ref: '', observed: {id: primitiveId, ref: '', name: '', unit: '', supplierId: '', x: null, y: null, rotation: 0, locked: false}, conflict: {dup: [], expectedMismatch: true}, error: state === 'mismatch' ? '放置后回读与请求不一致' : null, checkedAt: new Date().toISOString()});
const task = {
  id: 'recover-task', project: 'P', mode: 'new', writes: 4, sheetTouched: true, activeSheet: 'doc',
  sources: [{kind: 'schematic', url: 'https://example.com', figure: 'f'}],
  schFrames: {doc: {frames: [{title: '电源', rect: [40, 470, 560, 790]}]}},
  placements: {
    'pwr-j1': mkRec('pwr-j1', 'prim-j1', 'J1', 120, 700, 'conflict', 'XY-XHB2.54-2A11', 'C19271386'),
    'pwr-u2': mkRec('pwr-u2', 'prim-u2', 'U2', 330, 650, 'conflict', 'TX4211_C5440788', 'C5440788'),
    'sens-u5': mkRec('sens-u5', 'prim-u5', 'U5', 950, 640, 'conflict', 'CHT40MEMS', 'C54305346'),
    'pwr-j2': {operationId: 'pwr-j2', intent: '3.3V out', project: 'P', doc: 'doc', part: {name: 'XY-XHB2.54-3A11', code: 'C19271387', uuid: 'u-j2'}, x: 700, y: 700, unit: null, rotation: 0, mirror: null, addToBom: null, addToPcb: null, designator: 'J2', beforeHash: 'before', state: 'mismatch', startedAt: new Date().toISOString(), attempts: 1, digest: 'b'.repeat(64), primitiveId: 'prim-j2', ref: '', observed: {id: 'prim-j2', ref: '', name: '', unit: '', supplierId: '', x: null, y: null, rotation: 0, locked: false}, conflict: {dup: [], expectedMismatch: true}, error: '放置后回读与请求不一致'}
  },
  readback: {doc: 'doc', operation: 'place', hash: 'before', place: 'pwr-j2'},
  plan: null, rounds: [], refs: {}, fixedRefs: [], required: 1, searches: []
};
stateSet('task74:recover-task', {schema: 74, savedAt: Date.now(), task});
stateSet('board-writer', {pid: 999999, owner: 'other-session', heartbeatAt: Date.now(), taskId: 'recover-task'});

let inspectCalls = 0;
const hub = {
  call: async (name, args = {}) => {
    switch (name) {
      case 'ping': return {extensionId: policy.uuid, version: origin.version, policyId: origin.policyId, commands: [...allCaps,'project-operation','board-acceptance','quality-check','manual-segment','coach','diagnose','schematic-tools','edit-scan','sheet-check','refill','pcb-audit','placement-check','antenna-keepout','spread-labels','inspect-scene']};
      case 'current-project': return {uuid: 'P'};
      case 'current-doc': return {...store.doc};
      case 'inspect-scene': return {document: {uuid: 'doc', documentType: 1}, parts: store.parts.map(p => item(p)), wires: []};
      case 'place-component': inspectCalls++; return await cmds['place-component'](args);
      case 'sheet-check': return {clear: true, doc: args.doc};
      default: throw Error('unexpected call ' + name);
    }
  },
  invoke: async (p, args = []) => {
    if (p === 'eda.lib_Device.getByLcscIds') return [device];
    if (p === 'eda.sys_FileManager.getDocumentSource') return sourceText(store.parts);
    throw Error('unexpected invoke ' + p);
  }
};
const session = designSession(() => hub, async () => ['valid'], async () => []);
const resumed = await session.step({action: 'resume', details: {taskId: 'recover-task'}});
assert.equal(resumed.resumed, true);
const saved = (await import(pathToFileURL(path.join(lib, 'parts.mjs')))).stateGet('task74:recover-task');
const t2 = saved.task;
for (const id of ['pwr-j1', 'pwr-u2', 'sens-u5', 'pwr-j2']) {
  assert.equal(t2.placements[id].state, 'placed', id + ' should be recovered as placed: ' + JSON.stringify(t2.placements[id]).slice(0, 260));
  assert.equal(t2.placements[id].error, undefined, id + ' error cleared');
}
assert.equal(t2.readback, null, 'readback cleared after recovery');
assert(inspectCalls > 0);
console.log('PLACE SETTLE + TEMPLATE MATCH + LEGACY RECOVERY PASS 0.88.1', {policyId: (await import(pathToFileURL(path.join(lib, 'plugin.mjs')))).policyId});
session.close();
