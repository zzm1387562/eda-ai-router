/**
 * 连接校验：读回画布，检查每条线的端点是否真的落在引脚上。
 *
 * 这是监督环节的几何部分。视觉上贴着不算连上，端点坐标必须与引脚坐标重合。
 *
 *   node tools/verify.mjs
 */

import { createClient } from './lib/hub.mjs';

const client = createClient();

function extremes(line) {
	if (!Array.isArray(line) || line.length === 0) return [];
	if (typeof line[0] === 'number') {
		return [
			[line[0], line[1]],
			[line[line.length - 2], line[line.length - 1]],
		];
	}
	const first = line[0];
	const last = line[line.length - 1];
	if (!Array.isArray(first)) return [];
	return [
		[first[0], first[1]],
		[last[last.length - 2], last[last.length - 1]],
	];
}

async function collectPins() {
	const ids = await client.invoke('eda.sch_PrimitiveComponent.getAllPrimitiveId', []);
	const pinMap = new Map();
	const parts = [];

	for (const id of ids || []) {
		const raw = await client.invoke('eda.sch_PrimitiveComponent.get', [[id]]);
		const item = Array.isArray(raw) ? raw[0] : raw;
		if (!item || item.componentType !== 'part') continue;

		const pins = await client.invoke('eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId', [id]);
		for (const pin of pins || []) {
			const key = `${pin.x},${pin.y}`;
			if (!pinMap.has(key)) pinMap.set(key, []);
			pinMap.get(key).push(`${item.designator || id}.${pin.pinNumber}`);
		}
		parts.push({ id, designator: item.designator, name: item.name, pins: (pins || []).length });
	}

	return { pinMap, parts };
}

async function collectWires() {
	const ids = await client.invoke('eda.sch_PrimitiveWire.getAllPrimitiveId', []);
	const wires = [];
	for (const id of ids || []) {
		const raw = await client.invoke('eda.sch_PrimitiveWire.get', [[id]]);
		const item = Array.isArray(raw) ? raw[0] : raw;
		if (item) wires.push(item);
	}
	return wires;
}

async function main() {
	const { pinMap, parts } = await collectPins();
	const wires = await collectWires();

	console.log(`器件 ${parts.length} 个`);
	for (const part of parts) {
		console.log(`  ${part.designator || part.id}  ${part.name}  引脚 ${part.pins} 个`);
	}
	console.log(`引脚坐标位置 ${pinMap.size} 处`);
	console.log(`连线 ${wires.length} 条`);

	let onPin = 0;
	let floating = 0;
	const problems = [];

	for (const wire of wires) {
		const ends = extremes(wire.line);
		const labels = [];
		for (const end of ends) {
			const key = `${end[0]},${end[1]}`;
			const hit = pinMap.get(key);
			if (hit) {
				onPin += 1;
				labels.push(hit.join('/'));
			} else {
				floating += 1;
				labels.push(`悬空(${key})`);
			}
		}
		const net = wire.net || '(无名网络)';
		if (labels.some((l) => l.startsWith('悬空'))) {
			problems.push(`${net}: ${labels.join(' → ')}`);
		}
		console.log(`  ${net}  ${labels.join(' → ')}`);
	}

	console.log('--- 结论 ---');
	console.log(`端点落在引脚上 ${onPin} 个，悬空 ${floating} 个`);
	if (problems.length > 0) {
		console.log('悬空的线：');
		for (const line of problems) console.log(`  ${line}`);
	} else if (wires.length > 0) {
		console.log('所有线两端都接在引脚上');
	}

	client.close();
}

main().catch((error) => {
	console.error('校验失败：', error.message);
	process.exit(1);
});
