/**
 * 开发期的本地服务。只做一件事：让扩展的「测试本地连接」有个对象可连。
 *
 * 现在它只回应握手和 ping/pong，不处理任何画板指令。
 * 等链路验证通过，再往里加指令分发。
 *
 *   node tools/dev-server.mjs
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { WebSocketServer } = require('../extension/node_modules/ws');

const PORT = 49631;

const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });
console.log(`[dev-server] listening on ws://127.0.0.1:${PORT}`);

wss.on('listening', () => {
	console.log('[dev-server] ready, waiting for the extension to connect');
});

wss.on('connection', (socket, req) => {
	const from = req.socket.remoteAddress;
	console.log(`[dev-server] client connected from ${from}`);

	socket.send(JSON.stringify({ type: 'handshake', service: 'eda-ai-router-dev' }));

	// 连上后主动打一次心跳，验证扩展那边能收也能回。
	setTimeout(() => {
		if (socket.readyState === 1) {
			socket.send(JSON.stringify({ type: 'ping' }));
			console.log('[dev-server] ping sent');
		}
	}, 800);

	socket.on('message', (raw) => {
		const text = raw.toString();
		console.log(`[dev-server] recv ${text}`);
		let msg;
		try {
			msg = JSON.parse(text);
		} catch {
			return;
		}
		if (msg?.type === 'pong') {
			console.log('[dev-server] pong received, extension is alive');
		}
	});

	socket.on('close', () => {
		console.log('[dev-server] client disconnected');
	});
});
