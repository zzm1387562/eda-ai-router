import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const WebSocket = require('../../extension/node_modules/ws');
const HUB = 'ws://127.0.0.1:49631';

export function createClient(timeoutMs = 60000) {
	let connection;
	let closed = false;
	const pending = new Map();

	function connect() {
		if (closed) throw new Error('客户端已关闭');
		if (connection) return connection.ready;
		const socket = new WebSocket(HUB, { handshakeTimeout: 4000 });
		const ready = new Promise((resolve, reject) => {
			socket.once('open', () => {
				socket.send(JSON.stringify({ type: 'identify', role: 'cli' }));
				resolve(socket);
			});
			function disconnect(error) {
				if (connection?.socket === socket) connection = undefined;
				reject(error);
				for (const request of pending.values()) {
					if (request.socket === socket) request.finish(error);
				}
			}
			socket.on('error', (cause) => disconnect(new Error('本地中枢连接失败，请检查 dev-server.mjs：' + cause.message)));
			socket.once('close', () => disconnect(new Error('中枢连接已关闭，请检查任务状态后再操作')));
		});
		socket.on('message', (raw) => {
			let message;
			try { message = JSON.parse(raw.toString()); } catch { return; }
			const request = pending.get(message?.id);
			if (message?.type !== 'command-result' || request?.socket !== socket) return;
			request.finish(message.ok ? null : new Error(String(message.data)), message.data);
		});
		connection = { socket, ready };
		return ready;
	}

	async function call(name, args = {}, overrideTimeout) {
		const socket = await connect();
		const id = randomUUID();
		return new Promise((resolve, reject) => {
			function finish(error, data) {
				clearTimeout(timer);
				pending.delete(id);
				if (error) reject(error);
				else resolve(data);
			}
			const timer = setTimeout(() => finish(new Error('命令超时：' + name)), overrideTimeout ?? timeoutMs);
			pending.set(id, { socket, finish });
			socket.send(JSON.stringify({ type: 'command', id, name, args }), (error) => {
				if (error) finish(error);
			});
		});
	}

	return {
		call,
		invoke: (path, args = [], limit) => call('call', { path, args }, limit),
		close() { closed = true; connection?.socket.close(); },
	};
}
