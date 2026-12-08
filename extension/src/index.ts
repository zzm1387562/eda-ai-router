import extensionConfig from '../extension.json' with { type: 'json' };

const WS_ID = 'eda-ai-router';
const WS_URI = 'ws://127.0.0.1:49631';

let connected = false;
let lastError = '尚未尝试连接';

export function activate(status?: 'onStartupFinished', arg?: string): void {
	// 启动时不主动连，避免扩展一装上去就往本地端口发请求。
	// 连接由菜单「测试本地连接」显式触发，行为可预期。
	void status;
	void arg;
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

export function openAssistant(): void {
	const state = connected ? '已连接' : '未连接';
	eda.sys_Message.showToastMessage(
		`AI 布线助手 v${extensionConfig.version}，本地服务${state}。${lastError}`,
	);
}
