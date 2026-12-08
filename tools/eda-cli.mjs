/**
 * 命令行执行器。把一段 eda.* 代码送进 EDA 执行，把结果打回终端。
 *
 *   node tools/eda-cli.mjs "return await eda.dmt_Project.getCurrentProjectInfo()"
 *   node tools/eda-cli.mjs --file scripts/list-boards.js
 *
 * 代码体里可以直接用 eda，可以 await，必须 return 才会拿到结果。
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const WebSocket = require('../extension/node_modules/ws');

const HUB = 'ws://127.0.0.1:49631';
const TIMEOUT = 30000;

function readCode() {
	const args = process.argv.slice(2);
	if (args.length === 0) {
		console.error('用法: node tools/eda-cli.mjs "你的代码"  或  --file <路径>');
		process.exit(2);
	}
	if (args[0] === '--file') {
		return readFileSync(args[1], 'utf8');
	}
	return args.join(' ');
}

const code = readCode();
const id = randomUUID().slice(0, 8);
const socket = new WebSocket(HUB);

const timer = setTimeout(() => {
	console.error(`超时：${TIMEOUT / 1000} 秒没有返回`);
	socket.close();
	process.exit(1);
}, TIMEOUT);

socket.on('open', () => {
	socket.send(JSON.stringify({ type: 'identify', role: 'cli' }));
	socket.send(JSON.stringify({ type: 'exec', id, code }));
});

socket.on('message', (raw) => {
	let message;
	try {
		message = JSON.parse(raw.toString());
	} catch {
		return;
	}
	if (message.type === 'hub-ready' || message.type === 'handshake') {
		return;
	}
	if (message.type !== 'exec-result' || message.id !== id) {
		return;
	}
	clearTimeout(timer);
	if (message.ok) {
		console.log(JSON.stringify(message.data, null, 2));
		console.log(`-- ${message.ms}ms`);
		process.exit(0);
	}
	console.error('执行失败:', message.data);
	process.exit(1);
});

socket.on('error', (error) => {
	clearTimeout(timer);
	console.error('连不上本地中枢:', error.message);
	console.error('先运行 node tools/dev-server.mjs');
	process.exit(1);
});
