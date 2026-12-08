/**
 * 原理图绘制流水线（纯代码，不含模型）。
 *
 * 输入一张逻辑连接表，输出画布上的器件和线。所有几何计算都在这里完成，
 * 模型只负责给出"谁跟谁连"，不给坐标。
 *
 *   node tools/draw.mjs tools/plan-demo.json
 *
 * 前提：EDA 里已经打开一个原理图页面，中枢连着扩展。
 */

import { readFileSync } from 'node:fs';
import { createClient } from './lib/hub.mjs';

const planPath = process.argv[2] || 'tools/plan-demo.json';
const plan = JSON.parse(readFileSync(planPath, 'utf8'));

const layout = plan.layout || {};
const startX = layout.startX ?? 200;
const startY = layout.startY ?? 200;
const gapX = layout.gapX ?? 320;
const gapY = layout.gapY ?? 220;
const perRow = layout.perRow ?? 3;

const client = createClient();

function lShape(a, b) {
	if (a.y === b.y || a.x === b.x) {
		return [a.x, a.y, b.x, b.y];
	}
	// 先横后竖，避免斜线。原理图里斜线不好看也不规范。
	return [a.x, a.y, b.x, a.y, b.x, b.y];
}

async function placeComponents() {
	const placed = new Map();
	let index = 0;

	for (const comp of plan.components) {
		const col = index % perRow;
		const row = Math.floor(index / perRow);
		const x = startX + col * gapX;
		const y = startY + row * gapY;
		index += 1;

		const found = await client.call('lib-search', { keyword: comp.keyword });
		const list = Array.isArray(found) ? found : [];
		if (list.length === 0) {
			console.log(`  [跳过] ${comp.ref} 搜不到「${comp.keyword}」`);
			continue;
		}

		const dev = list[0];
		const prim = await client.invoke('eda.sch_PrimitiveComponent.create', [
			{ libraryUuid: dev.libraryUuid, uuid: dev.uuid },
			x,
			y,
			'',
			0,
			false,
			true,
			true,
		]);

		if (!prim || !prim.primitiveId) {
			console.log(`  [失败] ${comp.ref} 放置没有返回 primitiveId`);
			continue;
		}

		const pins = await client.invoke('eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId', [
			prim.primitiveId,
		]);
		const list2 = Array.isArray(pins) ? pins : [];
		placed.set(comp.ref, {
			primitiveId: prim.primitiveId,
			pins: list2,
			name: dev.name,
			at: { x, y },
		});
		console.log(
			`  ${comp.ref}  ${dev.name}  @(${x},${y})  引脚 ${list2.length} 个  ${prim.primitiveId}`,
		);
	}

	return placed;
}

async function wireNets(placed) {
	const nets = plan.nets || [];
	let wires = 0;
	let skipped = 0;

	for (const net of nets) {
		const points = [];
		for (const ref of net.pins) {
			const [compRef, pinNum] = String(ref).split('.');
			const item = placed.get(compRef);
			if (!item) {
				console.log(`  [跳过] ${net.name}：没有器件 ${compRef}`);
				continue;
			}
			const pin = item.pins.find((p) => String(p.pinNumber) === String(pinNum));
			if (!pin) {
				const have = item.pins.map((p) => p.pinNumber).join(',');
				console.log(`  [跳过] ${net.name}：${compRef} 没有引脚 ${pinNum}（实际有 ${have}）`);
				continue;
			}
			points.push({ ref, x: pin.x, y: pin.y });
		}

		if (points.length < 2) {
			skipped += 1;
			continue;
		}

		for (let i = 1; i < points.length; i += 1) {
			const a = points[i - 1];
			const b = points[i];
			const line = lShape(a, b);
			try {
				await client.invoke('eda.sch_PrimitiveWire.create', [line, net.name]);
				wires += 1;
			} catch (error) {
				console.log(`  [失败] ${net.name} ${a.ref} → ${b.ref}：${error.message}`);
			}
		}
		console.log(`  ${net.name}：${points.length} 个引脚，连 ${points.length - 1} 段`);
	}

	return { wires, skipped };
}

/**
 * 确保有一个原理图文档处于激活状态。没有就自己打开。
 *
 * 这一步不能省：没打开文档时 create 不会报错，只会一直挂着等，
 * 表面看像超时，实际是画布不存在。
 */
async function ensureDocument() {
	const current = await client.invoke('eda.dmt_SelectControl.getCurrentDocumentInfo', []);
	if (current && typeof current === 'object' && current.uuid) {
		return current;
	}

	console.log('  当前没有打开的文档，尝试打开当前工程的原理图页');
	const project = await client.invoke('eda.dmt_Project.getCurrentProjectInfo', []);
	if (!project || typeof project !== 'object') {
		throw new Error('没有打开的工程，先在 EDA 里打开或新建一个工程');
	}

	const board = (project.data || []).find((item) => item.itemType === 'Board');
	const page = board?.schematic?.page?.[0];
	if (!page) {
		throw new Error(`工程 ${project.friendlyName || project.name} 里没有原理图页`);
	}

	await client.invoke('eda.dmt_EditorControl.openDocument', [page.uuid]);
	await new Promise((resolve) => setTimeout(resolve, 1500));

	const opened = await client.invoke('eda.dmt_SelectControl.getCurrentDocumentInfo', []);
	if (!opened || typeof opened !== 'object' || !opened.uuid) {
		throw new Error('打开原理图页后仍然读不到当前文档');
	}
	console.log(`  已打开：${page.name}（${page.uuid}）`);
	return opened;
}

async function main() {
	console.log('--- 检查文档 ---');
	await ensureDocument();

	console.log(
		`计划：${plan.components.length} 个器件，${(plan.nets || []).length} 条网络，起点 (${startX},${startY})`,
	);
	console.log('--- 放置器件 ---');
	const placed = await placeComponents();

	console.log('--- 连线 ---');
	const { wires, skipped } = await wireNets(placed);

	console.log('--- 结果 ---');
	console.log(`器件 ${placed.size} 个，连线 ${wires} 段，跳过网络 ${skipped} 条`);
	client.close();
}

main().catch((error) => {
	console.error('流水线失败：', error.message);
	process.exit(1);
});
