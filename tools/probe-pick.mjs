/**
 * 临时验证脚本：用真实搜索结果跑一遍打分逻辑，
 * 看选中的是不是我们想要的那条。跑完可以删。
 */

import { createClient } from './lib/hub.mjs';

function looksGarbled(text) {
	const s = String(text || '');
	if (!s) return false;
	if (s.includes('\uFFFD')) return true;
	if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s)) return true;
	return false;
}

function pickDevice(list, keyword) {
	const pool = (Array.isArray(list) ? list : []).filter((d) => {
		if (!d || !d.uuid || !d.libraryUuid) return false;
		const name = String(d.name || '');
		if (!name.trim()) return false;
		if (looksGarbled(name)) return false;
		if (/drawing[-_ ]?symbol|frame|title[-_ ]?block/i.test(name)) return false;
		return true;
	});
	if (pool.length === 0) return null;

	const tokens = String(keyword || '')
		.trim()
		.toLowerCase()
		.split(/[\s/]+/)
		.filter((t) => t.length >= 2);
	const scored = pool.map((d) => {
		const name = String(d.name || '');
		const lower = name.toLowerCase();
		const supplier = String(d.supplierId || '');
		let score = 0;
		if (/^C\d+$/i.test(supplier)) score += 6;
		if (/^[\x20-\x7E]+$/.test(name)) score += 3;
		if (tokens.length > 0) {
			let hit = 0;
			for (const token of tokens) if (lower.includes(token)) hit += 1;
			score += Math.round((hit / tokens.length) * 4);
		}
		if (d.footprint || d.footprintUuid) score += 1;
		return { d, score };
	});
	scored.sort((a, b) => b.score - a.score);
	return scored[0].d;
}

const client = createClient(90000);
const keywords = ['STM32F103C8T6', '100nF 0603', '8MHz 5032', 'AMS1117-3.3'];

for (const word of keywords) {
	const list = await client.invoke('eda.lib_Device.search', [word]).catch(() => []);
	const arr = Array.isArray(list) ? list : [];
	const picked = pickDevice(arr, word);
	console.log(`\n=== ${word}  共 ${arr.length} 条 ===`);
	for (const item of arr.slice(0, 4)) {
		console.log(
			`  候选 ${JSON.stringify(item.name)}  code=${item.supplierId || '-'}  supplier=${item.supplier || '-'}`,
		);
	}
	console.log(`  选中 → ${picked ? JSON.stringify(picked.name) + '  code=' + (picked.supplierId || '-') : '无'}`);
}

client.close();
