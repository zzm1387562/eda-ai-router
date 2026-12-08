/**
 * 本地中枢的 Node 客户端。给脚本用，不给人用。
 *
 * 与 eda-cli.mjs 的区别：那个跑一次就退出，这个常驻，
 * 可以连续发多条命令并各自等待结果，id 对不上不会串。
 */

import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const WebSocket = require('../../extension/node_modules/ws');

const HUB = 'ws://127.0.0.1:49631';

export function createClient(timeoutMs = 60000) {
	const socket = new WebSocket(HUB);
	const pending = new Map();
	let ready = false;
	const waiters = [];

	socket.on('open', () => {
		socket.send(JSON.stringify({ type: 'identify', role: 'cli' }));
		ready = true;
		for (const fn of waiters.splice(0)) fn();
	});

	socket.on('message', (raw) => {
		let msg;
		try {
			msg = JSON.parse(raw.toString());
		} catch {
			return;
		}
		if (msg.type !== 'command-result') return;
		const waiter = pending.get(msg.id);
		if (!waiter) return;
		pending.delete(msg.id);
		clearTimeout(waiter.timer);
		if (msg.ok) waiter.resolve(msg.data);
		else waiter.reject(new Error(String(msg.data)));
	});

	socket.on('error', (error) => {
		for (const [, waiter] of pending) {
			clearTimeout(waiter.timer);
			waiter.reject(error);
		}
		pending.clear();
	});

	function whenReady() {
		if (ready) return Promise.resolve();
		return new Promise((resolve) => waiters.push(resolve));
	}

	async function call(name, args = {}, overrideTimeout) {
		await whenReady();
		const id = randomUUID().slice(0, 8);
		const limit = overrideTimeout ?? timeoutMs;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				pending.delete(id);
				reject(new Error(`命令超时：${name}`));
			}, limit);
			pending.set(id, { resolve, reject, timer });
			socket.send(JSON.stringify({ type: 'command', id, name, args }));
		});
	}

	function invoke(path, args = [], overrideTimeout) {
		return call('call', { path, args }, overrideTimeout);
	}

	function close() {
		socket.close();
	}

	return { call, invoke, close };
}
