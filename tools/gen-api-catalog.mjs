/**
 * 从官方 easyeda-api skill 的类文档里抽出「类 → 方法」清单，
 * 生成 extension/src/api-catalog.ts。
 *
 * 目的：把文档里的签名「缝合」进插件，运行时调用前先查表，
 * 路径不存在就在本地报错，不用等 EDA 那边抛一句看不懂的错。
 *
 * 只跑一次，产出的 ts 随源码提交。文档更新了再跑一遍。
 *
 * 用法：node tools/gen-api-catalog.mjs
 */

import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SKILL = 'C:/Users/z\'z\'m/.workbuddy/skills/easyeda-api/references/classes';
const OUT = 'extension/src/api-catalog.ts';

const files = readdirSync(SKILL).filter((name) => name.endsWith('.md'));
const catalog = {};

for (const file of files) {
	const path = join(SKILL, file);
	if (!statSync(path).isFile()) continue;

	const text = readFileSync(path, 'utf8');
	const raw = file.replace(/\.md$/, '');
	// EDA 的命名空间规则：前缀缩写全小写，后面保持原样
	// DMT_Project -> dmt_Project，PCB_PrimitiveComponent -> pcb_PrimitiveComponent
	const segments = raw.split('_');
	const cls = [segments[0].toLowerCase(), ...segments.slice(1)].join('_');
	// 文档里的方法小节写成 "### methodname"
	const methods = [...text.matchAll(/^### ([a-z][a-z0-9_]*)$/gm)].map((m) => m[1]);
	if (methods.length === 0) continue;
	catalog[cls] = [...new Set(methods)].sort();
}

const lines = [
	'/**',
	' * 由 tools/gen-api-catalog.mjs 从官方 skill 文档生成，不要手改。',
	' * 键是类名（去掉 eda. 前缀），值是它对外暴露的方法名。',
	' *',
	' * 用处只有一个：调用前查表，路径不存在时在本地就拦下，',
	' * 而不是把错误留到 EDA 那边变成一句看不懂的异常。',
	' */',
	'export const API_CATALOG: Record<string, string[]> = {',
];
for (const cls of Object.keys(catalog).sort()) {
	lines.push(`\t${cls}: ${JSON.stringify(catalog[cls])},`);
}
lines.push('};');
lines.push('');

writeFileSync(OUT, lines.join('\n'), 'utf8');

const totalClasses = Object.keys(catalog).length;
const totalMethods = Object.values(catalog).reduce((sum, list) => sum + list.length, 0);
console.log(`生成 ${OUT}`);
console.log(`类 ${totalClasses} 个，方法 ${totalMethods} 个`);
