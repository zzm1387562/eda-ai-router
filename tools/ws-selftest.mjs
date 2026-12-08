/**
 * 自测：用 Node 扮演客户端，确认 dev-server 能正常接受连接。
 * 这一步排除服务端问题，把故障范围压到 EDA 那一侧。
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const WebSocket = require('../extension/node_modules/ws');

const ws = new WebSocket('ws://127.0.0.1:49631');
const timer = setTimeout(() => {
	console.log('TIMEOUT: 3 秒内连不上');
	process.exit(1);
}, 3000);

ws.on('open', () => {
	console.log('open: 连接建立');
	ws.send(JSON.stringify({ type: 'ping' }));
});

ws.on('message', (data) => {
	console.log('recv:', data.toString());
	clearTimeout(timer);
	ws.close();
	process.exit(0);
});

ws.on('error', (error) => {
	console.log('error:', error.message);
	clearTimeout(timer);
	process.exit(1);
});
