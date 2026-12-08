import extensionConfig from '../extension.json' with { type: 'json' };

const WS_ID = 'eda-ai-router';
const WS_URI = 'ws://127.0.0.1:49631';
const PANEL_ID = 'aiRouterPanel';

let connected = false;
let lastError = '尚未尝试连接';

export function activate(status?: 'onStartupFinished', arg?: string): void {
	void status;
	void arg;
	// 面板通过 window.postMessage 与本作用域通信。
	// 扩展跑在 EDA 主线程里，window 是同一个，所以能直接收到。
	try {
		window.addEventListener('message', onPanelMessage);
	} catch {
		// window 不可用的环境下忽略，不影响菜单与面板打开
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
		}
	} catch (error) {
		eda.sys_Message.showToastMessage(`面板打开失败：${String(error)}`);
	}
}

function onPanelMessage(event: MessageEvent): void {
	const message = event.data as { source?: string; type?: string; payload?: unknown } | null;
	if (!message || message.source !== 'eda-ai-router') {
		return;
	}

	switch (message.type) {
		case 'ready': {
			eda.sys_Message.showToastMessage('面板已就绪');
			break;
		}
		case 'save-config': {
			const cfg = message.payload as { provider?: string; model?: string; hasKey?: boolean };
			const keyState = cfg.hasKey ? '已填密钥' : '未填密钥';
			eda.sys_Message.showToastMessage(`配置已保存：${cfg.provider} / ${cfg.model}，${keyState}`);
			break;
		}
		case 'plan': {
			const req = message.payload as { strength?: number; requirement?: string };
			const chars = (req.requirement ?? '').length;
			eda.sys_Message.showToastMessage(`收到方案请求：强度 ${req.strength}，要求 ${chars} 字`);
			break;
		}
		case 'run': {
			eda.sys_Message.showToastMessage('收到布线请求，调度层尚未接入');
			break;
		}
		default:
			break;
	}
}

export function testBridge(): void {
	try {
		eda.sys_WebSocket.register(
			WS_ID,
			WS_URI,
			(event: MessageEvent) => {
				handleMessage(event.data);
			},
			() => {
				connected = true;
				lastError = '';
				eda.sys_Message.showToastMessage('已连上本地桥接服务');
			},
		);
		connected = true;
		lastError = '';
		eda.sys_Message.showToastMessage('连接请求已发出，等待服务端响应');
	} catch (error) {
		connected = false;
		lastError = String(error);
		eda.sys_Message.showToastMessage(`连接失败：${lastError}`);
	}
}

function handleMessage(data: unknown): void {
	let payload: unknown = data;
	if (typeof data === 'string') {
		try {
			payload = JSON.parse(data);
		} catch {
			return;
		}
	}
	const message = payload as { type?: string } | null;
	if (message?.type === 'ping') {
		eda.sys_WebSocket.send(WS_ID, JSON.stringify({ type: 'pong' }));
	}
}

export function about(): void {
	const state = connected ? '已连接' : '未连接';
	eda.sys_Message.showToastMessage(
		`AI 布线助手 v${extensionConfig.version}，本地服务${state}${lastError ? '，' + lastError : ''}`,
	);
}
