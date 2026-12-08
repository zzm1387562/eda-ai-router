/**
 * 本地中枢服务。
 *
 * 两个角色都连到这里：
 *   - 扩展（EDA 里跑）发 identify role=extension，等待指令
 *   - 命令行工具发 identify role=cli，把代码送进去
 *
 * 中枢只做转发，不碰业务。指令最终由扩展用 Function 构造执行，
 * 所以能操作 eda 的全部接口：建工程、建板、放器件、画线、铺铜、跑 DRC。
 *
 *   node tools/dev-server.mjs
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { WebSocketServer } = require('../extension/node_modules/ws');

const PORT = 49631;

const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT });
console.log(`[hub] listening on ws://127.0.0.1:${PORT}`);

let extensionSocket = null;
const cliSockets = new Set();

function stamp() {
	return new Date().toTimeString().slice(0, 8);
}

wss.on('connection', (socket, req) => {
	console.log(`[hub] ${stamp()} connection from ${req.socket.remoteAddress}`);

	socket.on('message', (raw) => {
		let message;
		try {
			message = JSON.parse(raw.toString());
		} catch {
			return;
		}

		if (message.type === 'identify') {
			if (message.role === 'extension') {
				extensionSocket = socket;
				console.log(`[hub] ${stamp()} extension attached`);
				socket.send(JSON.stringify({ type: 'hub-ready', role: 'extension' }));
			} else {
				cliSockets.add(socket);
				console.log(`[hub] ${stamp()} cli attached`);
			}
			return;
		}

		if (message.type === 'exec') {
			console.log(`[hub] ${stamp()} exec a0=${message.id} len=${(message.code || '').length}`);
			if (!extensionSocket || extensionSocket.readyState !== 1) {
				socket.send(
					JSON.stringify({
						type: 'exec-result',
						id: message.id,
						ok: false,
						ms: 0,
						data: '扩展没有连上，先在 EDA 里点一次「测试本地连接」',
					}),
				);
				return;
			}
			extensionSocket.send(raw.toString());
			return;
		}

		if (message.type === 'exec-result') {
			console.log(
				`[hub] ${stamp()} result a0=${message.id} ok=${message.ok} ${message.ms}ms`,
			);
			for (const client of cliSockets) {
				if (client.readyState === 1) {
					client.send(raw.toString());
				}
			}
			return;
		}

		if (message.type === 'pong') {
			return;
		}
	});

	socket.on('close', () => {
		if (socket === extensionSocket) {
			extensionSocket = null;
			console.log(`[hub] ${stamp()} extension detached`);
		}
		cliSockets.delete(socket);
	});
});
