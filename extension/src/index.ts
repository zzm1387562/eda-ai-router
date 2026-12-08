import extensionConfig from '../extension.json' with { type: 'json' };

const WS_ID = 'eda-ai-router';
const WS_URI = 'ws://127.0.0.1:49631';
const PANEL_ID = 'aiRouterPanel';

let connected = false;
let registered = false;
let lastError = '尚未尝试连接';

export function activate(status?: 'onStartupFinished', arg?: string): void {
	void status;
	void arg;
	try {
		window.addEventListener('message', onPanelMessage);
	} catch {
		// window 不可用时忽略，不影响菜单
	}
}

export function openAssistant(): void {
	void openPanel();
}

async function openPanel(): Promise<void> {
	try {
		const opened = await eda.sys_IFrame.openIFrame('/iframe/index.html', 380, 620, PANEL_ID, {
			title: 'AI 布线助手',
			minimizeButton: true,
			minimizeStyle: 'constricted',
			maximizeButton: false,
		});
		if (!opened) {
			eda.sys_Message.showToastMessage('面板未能打开');
			return;
		}
		connect();
		// 面板刚打开时 iframe 还没挂载完，稍等再推一次状态
		setTimeout(() => {
			broadcast({ source: 'eda-ai-router-host', type: 'connection', payload: { connected } });
		}, 600);
	} catch (error) {
		eda.sys_Message.showToastMessage(`面板打开失败：${String(error)}`);
	}
}

/* ---------------- 与面板通信 ---------------- */

function broadcast(message: unknown): void {
	try {
		const frames = Array.from(window.document.querySelectorAll('iframe'));
		for (const frame of frames) {
			frame.contentWindow?.postMessage(message, '*');
		}
	} catch {
		// 找不到 iframe 就算了，状态显示不了不影响功能
	}
}

function pushLog(text: string): void {
	broadcast({ source: 'eda-ai-router-host', type: 'log', payload: { text } });
}

function onPanelMessage(event: MessageEvent): void {
	const message = event.data as { source?: string; type?: string; payload?: unknown } | null;
	if (!message || message.source !== 'eda-ai-router') {
		return;
	}

	switch (message.type) {
		case 'ready': {
			broadcast({ source: 'eda-ai-router-host', type: 'connection', payload: { connected } });
			break;
		}
		case 'save-config': {
			const cfg = message.payload as { provider?: string; model?: string; hasKey?: boolean };
			eda.sys_Message.showToastMessage(
				`配置已保存：${cfg.provider} / ${cfg.model}，${cfg.hasKey ? '已填密钥' : '未填密钥'}`,
			);
			break;
		}
		case 'plan': {
			const req = message.payload as { strength?: number; requirement?: string };
			eda.sys_Message.showToastMessage(
				`收到方案请求：强度 ${req.strength}，要求 ${(req.requirement ?? '').length} 字`,
			);
			pushLog('方案请求已收到，但模型层还没接');
			break;
		}
		case 'run': {
			eda.sys_Message.showToastMessage('收到布线请求，调度层尚未接入');
			pushLog('布线请求已收到，调度层还没接');
			break;
		}
		default:
			break;
	}
}

/* ---------------- 与本地服务通信 ---------------- */

export function connect(): void {
	if (registered) {
		broadcast({ source: 'eda-ai-router-host', type: 'connection', payload: { connected } });
		return;
	}
	try {
		eda.sys_WebSocket.register(
			WS_ID,
			WS_URI,
			(event: MessageEvent) => {
				void onSocketMessage(event.data);
			},
			() => {
				connected = true;
				lastError = '';
				broadcast({ source: 'eda-ai-router-host', type: 'connection', payload: { connected: true } });
				eda.sys_WebSocket.send(WS_ID, JSON.stringify({ type: 'identify', role: 'extension' }));
			},
		);
		registered = true;
	} catch (error) {
		connected = false;
		registered = false;
		lastError = String(error);
		broadcast({ source: 'eda-ai-router-host', type: 'connection', payload: { connected: false } });
		eda.sys_Message.showToastMessage(`连接失败：${lastError}`);
	}
}

export function testBridge(): void {
	connect();
	eda.sys_Message.showToastMessage(connected ? '已连接本地服务' : '连接请求已发出，等待响应');
}

interface ExecRequest {
	type: 'exec';
	id: string;
	code: string;
}

async function onSocketMessage(data: unknown): Promise<void> {
	let payload: unknown = data;
	if (typeof data === 'string') {
		try {
			payload = JSON.parse(data);
		} catch {
			return;
		}
	}
	const message = payload as { type?: string; id?: string; code?: string } | null;
	if (!message) {
		return;
	}

	if (message.type === 'ping') {
		eda.sys_WebSocket.send(WS_ID, JSON.stringify({ type: 'pong' }));
		return;
	}

	if (message.type === 'exec') {
		const request = message as ExecRequest;
		await runExec(request);
	}
}

/**
 * 执行外部送来的代码。这是「操作任何东西」的入口：
 * 调用方在本地命令行走 tools/eda-cli.mjs，把 eda.* 调用当脚本发进来。
 *
 * 用 Function 构造而不是 eval，作用域更干净。
 * 代码体包在 async 里，所以可以 await eda 的异步接口。
 */
async function runExec(request: ExecRequest): Promise<void> {
	const started = Date.now();
	try {
		const factory = new Function(
			'eda',
			`return (async () => {\n${request.code}\n})();`,
		) as (edaApi: unknown) => Promise<unknown>;
		const result = await factory(eda);
		reply(request.id, true, serialize(result), Date.now() - started);
	} catch (error) {
		reply(request.id, false, String(error), Date.now() - started);
	}
}

function serialize(value: unknown): unknown {
	try {
		return JSON.parse(JSON.stringify(value));
	} catch {
		return String(value);
	}
}

function reply(id: string, ok: boolean, data: unknown, ms: number): void {
	eda.sys_WebSocket.send(
		WS_ID,
		JSON.stringify({ type: 'exec-result', id, ok, data, ms }),
	);
}

export function about(): void {
	eda.sys_Message.showToastMessage(
		`AI 布线助手 v${extensionConfig.version}，本地服务${connected ? '已连接' : '未连接'}${
			lastError ? '，' + lastError : ''
		}`,
	);
}
