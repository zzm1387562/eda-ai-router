/**
 * 命令行客户端。把命令名和参数发给本地中枢，由扩展查表执行。
 *
 *   node tools/eda-cli.mjs ping
 *   node tools/eda-cli.mjs current-project
 *   node tools/eda-cli.mjs boards
 *   node tools/eda-cli.mjs lib-search --keyword STM32
 *
 * 可用命令由扩展的命令表决定，发 ping 能看到当前全部。
 */

import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const WebSocket = require('../extension/node_modules/ws');

const HUB = 'ws://127.0.0.1:49631';
const TIMEOUT = 30000;

function parseArgv() {
	const argv = process.argv.slice(2);
	if (argv.length === 0) {
		console.error('用法: node tools/eda-cli.mjs <命令> [--key value ...]');
		console.error('先跑 node tools/eda-cli.mjs ping 看有哪些命令');
		process.exit(2);
	}
	const name = argv[0];
	const args = {};
	for (let i = 1; i < argv.length; i += 1) {
		const token = argv[i];
		if (!token.startsWith('--')) {
			continue;
		}
		const key = token.slice(2);
		const next = argv[i + 1];
		if (next === undefined || next.startsWith('--')) {
			args[key] = true;
			continue;
		}
		args[key] = next;
		i += 1;
	}
	return { name, args };
}

const { name, args } = parseArgv();
const id = randomUUID().slice(0, 8);
const socket = new WebSocket(HUB);

const timer = setTimeout(() => {
	console.error(`超时：${TIMEOUT / 1000} 秒没有返回`);
	socket.close();
	process.exit(1);
}, TIMEOUT);

socket.on('open', () => {
	socket.send(JSON.stringify({ type: 'identify', role: 'cli' }));
	socket.send(JSON.stringify({ type: 'command', id, name, args }));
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
	if (message.type !== 'command-result' || message.id !== id) {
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
