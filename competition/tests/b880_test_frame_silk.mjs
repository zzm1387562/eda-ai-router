import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {pathToFileURL} from 'node:url';

const pkg = path.resolve('build/AI布线助手-0.88.1');
process.env.EDA_PARTS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'b35-frame-'));
const {pluginText} = await import(pathToFileURL(path.join(pkg, 'bridge/tools/lib/plugin.mjs')));
const dist = pluginText('dist/index.js');

// Extract label/text geometry + frame helpers from the extension bundle.
const start = dist.indexOf('function labelBox70(');
const end = dist.indexOf('const eps70=.01;', start);
assert(start > 0 && end > start, 'extract label helpers');
const snippet = dist.slice(start, end);
assert(snippet.includes('function wireFrameIssues70') && snippet.includes('async function spreadLabels70'), 'helpers present in EEXT');

// ---------- 1) wire frame checks ----------
const ctx1 = vm.createContext({console, eda:{}});
vm.runInContext(snippet + '\nthis.__api={wireFrameIssues70,labelBox70,labelHits70,boxHit70};', ctx1);
const {wireFrameIssues70} = ctx1.__api;
const frames = [[0,0,200,120],[300,0,500,120]];
const scene = {frames};
assert.equal(wireFrameIssues70(scene,{id:'w1',net:'VCC',points:[[20,20],[50,20],[50,80]]}).length, 0, 'inside wire accepted');
let q = wireFrameIssues70(scene,{id:'w2',net:'VCC',points:[[20,20],[50,20],[50,80],[50,117]]});
assert.equal(q.length, 1, 'corner outside frame rejected');
assert(/超出|越界/.test(q[0]), 'out issue mentions out-of-frame: ' + q[0]);
q = wireFrameIssues70(scene,{id:'w3',net:'SIG',points:[[150,50],[250,50],[350,50]]});
assert.equal(q.length, 1, 'cross-frame wire rejected');
assert(/跨越/.test(q[0]), 'cross issue: ' + q[0]);
q = wireFrameIssues70(scene,{id:'w4',net:'SIG',points:[[20,20],[50,118]]});
assert.equal(q.length, 1, 'endpoint too close to border (margin 4) rejected');
assert(/分区框|越界/.test(q[0]), 'margin issue: ' + q[0]);
q = wireFrameIssues70(scene,{id:'w5',net:'SIG',points:[[-10,20],[50,20]]});
assert(/端点/.test(q[0]||''), 'endpoint outside rejected: ' + q[0]);
assert.equal(wireFrameIssues70({frames:[]},{id:'w6',points:[[-10,20],[500,20]]}).length, 0, 'legacy no frames tolerated');

// ---------- 2) spreadLabels70 auto separation ----------
const state = {
  calls: [],
  doc: {uuid: 'doc', documentType: 1},
  labels: [
    {id: 'a1', parent: 'p1', kind: 'Designator', text: 'U1', x: 90, y: 132, size: 9, align: 'LEFT_BOTTOM', angle: 0, layer: 0, mirror: false},
    {id: 'a2', parent: 'p1', kind: 'Name', text: 'TX4211', x: 90, y: 132, size: 9, align: 'LEFT_BOTTOM', angle: 0, layer: 0, mirror: false},
    {id: 'b1', parent: 'p2', kind: 'Designator', text: 'U2', x: 172, y: 132, size: 9, align: 'LEFT_BOTTOM', angle: 0, layer: 0, mirror: false},
  ],
  parts: [
    {id: 'p1', ref: 'U1', x: 100, y: 100, bbox: [80, 80, 120, 120], pins: []},
    {id: 'p2', ref: 'U2', x: 180, y: 100, bbox: [160, 80, 200, 120], pins: []},
  ],
  scene() {
    return {document: {uuid: 'doc', documentType: 1}, mode: 'schematic', frames: [[0, 0, 300, 200]], parts: this.parts, wires: [], labels: this.labels.map(l => ({...l}))};
  }
};
const edaMock = {
  sch_PrimitiveAttribute: {
    async get(ids) {
      return ids.map(id => {
        const l = state.labels.find(x => x.id === id);
        if (!l) return null;
        return {
          getState_Key: () => l.kind,
          getState_ParentPrimitiveId: () => l.parent,
          getState_X: () => l.x,
          getState_Y: () => l.y,
          toAsync() {
            return {
              setState_X(v) { state.calls.push({id, key: 'x', v}); l.x = v; return this; },
              setState_Y(v) { state.calls.push({id, key: 'y', v}); l.y = v; return this; },
              async done() {}
            };
          }
        };
      });
    },
    async getAllPrimitiveId() { return state.labels.map(l => l.id); }
  }
};
const ctx2 = vm.createContext({
  console, eda: edaMock, state,
  sceneMemo88: null, async current70(id){assert.equal(id,state.doc.uuid)},
  async scene70(doc) { assert.equal(doc.uuid, state.doc.uuid); return state.scene(); },
  box72(p) { return p.bbox; }
});
vm.runInContext(snippet + '\nthis.__spread=spreadLabels70;', ctx2);
const spread = ctx2.__spread;
const r = await spread(state.doc, {ids: ['p1']});
assert(r.movedCount >= 1, 'overlapping labels of p1 should be moved: ' + JSON.stringify(r));
assert(state.calls.length >= 2, 'wrote attribute x/y');
const {labelHits70} = ctx1.__api;
const afterHits = labelHits70(state.labels.filter(l => ['Designator', 'Name', 'Value'].includes(l.kind)));
assert.equal(afterHits.length, 0, 'labels separated after spread: ' + JSON.stringify(state.labels));
for (const l of state.labels) {
  const b = ctx1.__api.labelBox70(l);
  assert(b[0] >= 2 && b[1] >= 2 && b[2] <= 298 && b[3] <= 198, 'label stays inside frame: ' + l.text + ' ' + JSON.stringify(b));
  for (const p of state.parts) {
    const pb = p.bbox;
    const hit = b[0] < pb[2] && pb[0] < b[2] && b[1] < pb[3] && pb[1] < b[3];
    assert(!hit, 'label must not overlap part body: ' + l.text + ' vs ' + p.ref);
  }
}

// ---------- 3) design + scoring integration anchors ----------
const design = fs.readFileSync(path.join(pkg, 'bridge/tools/lib/design.mjs'), 'utf8');
assert(design.includes("action==='silkSpread'") && design.includes("spread-labels"), 'design silkSpread action');
assert(design.includes('分区框内缩 4 单位'), 'design description has frame wire rule');
assert(dist.includes('导线超出分区框') && dist.includes('导线跨越分区框'), 'score/audit frame messages');
assert(dist.includes('原理图位号/名称文字重叠') && dist.includes('丝印文字重叠'), 'text overlap hard errors');
assert(dist.includes("'silkSpread'") || pluginText('handbook/SKILL.md').includes('silkSpread'), 'docs mention silkSpread');

console.log('FRAME + SILK SPREAD PASS 0.88.1', {moved: r.movedCount, writes: state.calls.length});
assert.equal(r.verified,true);
let calls=0;
ctx2.scene70=async()=>{if(++calls>1)throw Error('mock unreadable');return state.scene()};
const unavailable=await spread(state.doc,{ids:[]});
assert.equal(unavailable.pass,false);
assert.equal(unavailable.verified,false);
assert.equal(unavailable.remainingOverlaps,null);
console.log('LABEL READBACK FAILURE PASS');
