import { inspectBoard } from './acceptance';
import { addBoardOutline } from './board-outline';
import { advisorStatus, researchPart, isAdvisorConfig, inventoryAdvice, saveAdvisor } from './part-advisor';
import extensionConfig from '../extension.json' with { type: 'json' };
import { API_CATALOG } from './api-catalog';

const WS_ID = 'eda-ai-router';
const WS_URI = 'ws://127.0.0.1:49631';

let connected = false;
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

const settingsTopic = 'eda-ai-router.settings.v1';
const localSettings = 'http://127.0.0.1:49632';
const localRoutes = new Set(['/preferences','/preferences/save','/list','/chat','/apply','/cancel']);
let settingsServiceReady = false;

async function settingsRequest(req: { route: string; data?: Record<string, unknown> }) {
 if (req.route === '/status') return advisorStatus();
 if (req.route === '/save') return saveAdvisor(req.data || {});
 if (!localRoutes.has(req.route)) throw new Error('未知设置操作');
 let response: Response;
 try {
  response = await eda.sys_ClientUrl.request(localSettings + req.route, 'POST', JSON.stringify(req.data || {}), {
   headers: { 'Content-Type': 'application/json', Origin: localSettings },
  });
 } catch { throw new Error('请启动平台连接器后使用库存和画板默认值。'); }
 if(response.status === 403) throw new Error('当前 EDA 限制了本地请求，可点击「在浏览器打开」继续。');
 const value = await response.json();
 if (!response.ok) throw new Error(value.error || '本地设置请求失败');
 return value;
}

export async function openAssistant(): Promise<void> {
 try {
  // Some EDA editions provide the private extension bus inside the frame.
  if (!settingsServiceReady && eda.sys_MessageBus?.rpcService) {
   eda.sys_MessageBus.rpcService(settingsTopic, settingsRequest);
   settingsServiceReady = true;
  }
 } catch { /* The packaged frame also supports the existing panel message channel. */ }
 try { window.addEventListener('message', onPanelMessage); } catch {}
 try {
  const opened = await eda.sys_IFrame.openIFrame('/iframe/settings.html', 720, 560, 'aiRouterSettings', {title:'设置',maximizeButton:true});
  if (!opened) eda.sys_Message.showToastMessage('未能打开设置，请检查扩展是否已完整导入。');
 } catch { eda.sys_Message.showToastMessage('设置页面无法打开，请重新导入当前扩展。'); }
}
/**
 * 虚拟工作台：用真实数据在本地重建一块画布，
 * 先在本地摆好、校验通过，再一次性落到 EDA。
 * 它和助手面板一样，只通过 postMessage 里的 rpc 通道拿数据。
 */
export function openWorkbench(): void {
	void openWorkbenchPanel();
}

async function openWorkbenchPanel(): Promise<void> {
	try {
		// 尺寸别给太大。EDA 窗口不一定占满屏幕，超了就开不出来或者开成一条缝。
		// 标识符用驼峰，和主面板保持一致，避免某些版本对连字符处理不一致。
		const opened = await eda.sys_IFrame.openIFrame(
			'/iframe/workbench.html',
			900,
			640,
			'aiRouterWorkbench',
			{
				title: '虚拟工作台 · 先摆好再落到画布',
				minimizeButton: true,
				minimizeStyle: 'constricted',
				maximizeButton: true,
			},
		);
		if (!opened) {
			eda.sys_Message.showToastMessage('工作台未能打开，可能窗口尺寸受限');
			return;
		}
		eda.sys_Message.showToastMessage('工作台已打开');
	} catch (error) {
		eda.sys_Message.showToastMessage(`工作台打开失败：${String(error)}`);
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
	// 回消息必须用 event.source 指回发消息的那个窗口。
	// 之前用 querySelectorAll('iframe') 查，EDA 的 Dialog 里根本查不到，
	// 结果请求发出去了、响应回不来，面板那边就一直等到超时。
	const replyTo = event.source as Window | null;

	switch (message.type) {
  case 'settings': {
   const port = event.ports?.[0];
   if (!port) return;
   const req = message.payload as {route:string;data?:Record<string,unknown>};
   void settingsRequest(req).then(value=>port.postMessage({value}), e=>port.postMessage({error:String(e.message || '设置操作失败')})).finally(()=>port.close());
   break;
  }
		case 'ready': {
			replyTo?.postMessage(
				{ source: 'eda-ai-router-host', type: 'connection', payload: { connected } },
				'*',
			);
			break;
		}
		// 面板通过这条把任意 eda 调用转进来，主线程执行后回传。
		// 面板里那段 Proxy 代理就是靠它，写法跟主线程一致。
		case 'rpc': {
			const req = message.payload as { id?: string; method?: string; args?: unknown[] };
			void handleRpc(req, replyTo);
			break;
		}
		// 位号走这条：它不在 eda 命名空间里，反射层够不着
		case 'designator': {
			const req = message.payload as { id?: string; ids?: string[]; designators?: string[] };
			void handleDesignator(req, replyTo);
			break;
		}
		case 'move': {
			const req = message.payload as { id?: string; moves?: Array<{ id: string; x: number; y: number }> };
			void handleComponentOp(req, replyTo, 'move');
			break;
		}
		case 'delete-component': {
			const req = message.payload as { id?: string; ids?: string[] };
			void handleComponentOp(req, replyTo, 'delete');
			break;
		}
		// 截图走这条：导出的 File 对象 JSON 序列化会丢内容，
		// 必须在主线程里读成 base64 再回传。
		case 'image': {
			const req = message.payload as { id?: string; scope?: string };
			void handleImage(req, replyTo);
			break;
		}
		case 'diag': {
			const req = message.payload as { id?: string };
			replyTo?.postMessage(
				{
					source: 'eda-ai-router-host',
					type: 'diag-result',
					payload: { id: req?.id, ok: true, version: extensionConfig.version },
				},
				'*',
			);
			break;
		}
		default:
			break;
	}
}

async function handleComponentOp(
	req: { id?: string; moves?: Array<{ id: string; x: number; y: number }>; ids?: string[] },
	replyTo: Window | null,
	op: 'move' | 'delete',
): Promise<void> {
	const id = String(req.id ?? '');
	if (!id) return;
	const started = Date.now();
	const send = (payload: Record<string, unknown>) => {
		replyTo?.postMessage({ source: 'eda-ai-router-host', type: 'rpc-result', payload }, '*');
	};
	try {
		const data = op === 'move' ? await applyMoves(req.moves ?? []) : await removeComponents(req.ids ?? []);
		send({ id, ok: true, data, ms: Date.now() - started });
	} catch (error) {
		send({ id, ok: false, data: String(error), ms: Date.now() - started });
	}
}

async function handleDesignator(
	req: { id?: string; ids?: string[]; designators?: string[] },
	replyTo: Window | null,
): Promise<void> {
	const id = String(req.id ?? '');
	if (!id) return;
	const started = Date.now();
	const send = (payload: Record<string, unknown>) => {
		replyTo?.postMessage({ source: 'eda-ai-router-host', type: 'rpc-result', payload }, '*');
	};
	try {
		const data = await applyDesignators(req.ids ?? [], req.designators ?? []);
		send({ id, ok: true, data, ms: Date.now() - started });
	} catch (error) {
		send({ id, ok: false, data: String(error), ms: Date.now() - started });
	}
}

const B64_TABLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** 沙箱里 btoa 不一定有，自己编码最稳。分块 join 避免大图拼字符串卡死。 */
function bytesToBase64(bytes: Uint8Array): string {
	const parts: string[] = [];
	const chunk: string[] = [];
	const len = bytes.length;
	for (let i = 0; i < len; i += 3) {
		const a = bytes[i];
		const b = i + 1 < len ? bytes[i + 1] : 0;
		const c = i + 2 < len ? bytes[i + 2] : 0;
		chunk.push(B64_TABLE[a >> 2]);
		chunk.push(B64_TABLE[((a & 0x03) << 4) | (b >> 4)]);
		chunk.push(i + 1 < len ? B64_TABLE[((b & 0x0f) << 2) | (c >> 6)] : '=');
		chunk.push(i + 2 < len ? B64_TABLE[c & 0x3f] : '=');
		if (chunk.length >= 8192) {
			parts.push(chunk.join(''));
			chunk.length = 0;
		}
	}
	if (chunk.length) parts.push(chunk.join(''));
	return parts.join('');
}

/**
 * 限并发地跑一组异步任务。
 * EDA 主线程经不住太多并发，压太狠反而更慢，所以给个上限。
 */
async function mapLimit<T, R>(
	items: T[],
	limit: number,
	fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
	const out = new Array<R>(items.length);
	let cursor = 0;
	const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
		while (cursor < items.length) {
			const index = cursor;
			cursor += 1;
			out[index] = await fn(items[index], index);
		}
	});
	await Promise.all(workers);
	return out;
}

function flattenPoints(flat: number[]): number[][] {
	const out: number[][] = [];
	for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
	return out;
}

/**
 * PCB 场景。单位是 1mil，和原理图的 0.01inch 差 10 倍，两边的数不要混着用。
 *
 * 器件放在哪、什么封装，是布局要用的全部信息。
 * 引脚坐标不在这里取——PCB 的引脚是焊盘，属于封装几何，布局阶段用不上。
 *
 * 可视范围不依赖「板框接口」，用器件包围盒外扩一圈推出来：
 * 板框字段在不同版本里名字不稳，包围盒永远算得出来。
 */
async function buildPcbScene(doc: Record<string, unknown>): Promise<Record<string, unknown>> {
	const rawIds = (await eda.pcb_PrimitiveComponent.getAllPrimitiveId()) as unknown as string[];
	const ids = Array.isArray(rawIds) ? rawIds : [];

	const details = await mapLimit(ids, 6, async (id) => {
		try {
			const got = await eda.pcb_PrimitiveComponent.get([id]);
			const item = (Array.isArray(got) ? got[0] : got) as unknown as Record<string, unknown> | undefined;
			if (!item) return null;
			return {
				id: String(id),
				ref: String(item.designator ?? ''),
				name: String(item.name ?? item.device ?? ''),
				footprint: String(item.footprint ?? item.footprintName ?? ''),
				x: Number(item.x ?? 0),
				y: Number(item.y ?? 0),
				layer: Number(item.layer ?? 0),
				locked: typeof item.getState_PrimitiveLock === "function" ? Boolean(item.getState_PrimitiveLock()) : Boolean(item.primitiveLock),
				rotation: Number(item.rotation ?? 0),
				pins: [],
			} as Record<string, unknown>;
		} catch {
			return null;
		}
	});
	const parts = details.filter((item): item is Record<string, unknown> => item !== null);

	const xs = parts.map((part) => Number(part.x) || 0);
	const ys = parts.map((part) => Number(part.y) || 0);
	const pad = 300;
	const board =
		parts.length > 0
			? {
					minX: Math.min.apply(null, xs) - pad,
					minY: Math.min.apply(null, ys) - pad,
					maxX: Math.max.apply(null, xs) + pad,
					maxY: Math.max.apply(null, ys) + pad,
				}
			: { minX: 0, minY: 0, maxX: 1000, maxY: 1000 };

	return {
		ok: true,
		mode: 'pcb',
		document: { uuid: String(doc.uuid ?? ''), documentType: 3 },
		board,
		parts,
		wires: [],
	};
}

/**
 * 把当前原理图页读成一个纯数据模型。
 * 这是「影子画布」的地基：器件、引脚真实坐标、连线全部结构化，
 * 工作台用它渲染，AI 用它判断分布，两边看到的是同一份事实。
 */
async function buildScene(): Promise<Record<string, unknown>> {
	const doc = (await eda.dmt_SelectControl.getCurrentDocumentInfo()) as unknown as
		| Record<string, unknown>
		| undefined;

	// PCB 和原理图是两套图元，读取方式完全不同，这里分流。
	if (doc && doc.documentType === 3) {
		return buildPcbScene(doc);
	}
	if (!doc || doc.documentType !== 1) {
		return { ok: false, reason: '当前不是原理图页，先切到原理图再打开工作台', document: doc ?? null };
	}

	const ids = (await eda.sch_PrimitiveComponent.getAllPrimitiveId()) as unknown as string[];
	const idList = Array.isArray(ids) ? ids : [];

	// 原来是 for 循环里逐个 await，10 个器件就是 20 次串行往返，
	// 光等接口就一两秒。改成限并发批量取，通常能快三到五倍。
	// 并发度压在 6，太多会把 EDA 主线程压住，反而更慢。
	const details = await mapLimit(idList, 6, async (id) => {
		try {
			const got = await eda.sch_PrimitiveComponent.get([id]);
			const item = (Array.isArray(got) ? got[0] : got) as unknown as Record<string, unknown> | undefined;
			if (!item || item.componentType !== 'part') return null;
			const rawPins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id);
			const pins = (Array.isArray(rawPins) ? rawPins : []).map((pin) => {
				const p = pin as unknown as Record<string, unknown>;
				return {
					number: String(p.pinNumber ?? ''),
					name: String(p.pinName ?? ''),
					x: Number(p.x ?? 0),
					y: Number(p.y ?? 0),
				};
			});
			return {
				id: String(id),
				ref: String(item.designator ?? ''),
				name: String(item.name ?? ''),
				footprint: String(item.footprint ?? ''),
				x: Number(item.x ?? 0),
				y: Number(item.y ?? 0),
				rotation: Number(item.rotation ?? 0),
				pins,
			} as Record<string, unknown>;
		} catch {
			return null;
		}
	});
	const parts = details.filter((item): item is Record<string, unknown> => item !== null);

	const wireIds = (await eda.sch_PrimitiveWire.getAllPrimitiveId()) as unknown as string[];
	const wireList = Array.isArray(wireIds) ? wireIds : [];
	const wireDetails = await mapLimit(wireList, 6, async (id) => {
		try {
			const got = await eda.sch_PrimitiveWire.get([id]);
			const item = (Array.isArray(got) ? got[0] : got) as unknown as Record<string, unknown> | undefined;
			if (!item) return null;
			const raw = item.line ?? item.points ?? [];
			const points =
				Array.isArray(raw) && Array.isArray(raw[0]) ? (raw as number[][]) : flattenPoints(raw as number[]);
			return { id: String(id), net: String(item.net ?? ''), points } as Record<string, unknown>;
		} catch {
			return null;
		}
	});
	const wires = wireDetails.filter((item): item is Record<string, unknown> => item !== null);

	return {
		ok: true,
		document: { uuid: doc.uuid, documentType: doc.documentType },
		page: { width: 1170, height: 825 },
		parts,
		wires,
	};
}

/**
 * 把画布导成 PNG 再转 base64。
 * EDA 没有截图接口，但制造数据里开了文档导出（PNG/SVG/PDF），
 * 这是让模型「亲眼看到板子」的唯一正路。
 */
async function captureCanvas(scope: string): Promise<Record<string, unknown>> {
	const api = (eda as unknown as Record<string, Record<string, unknown>>).sch_ManufactureData;
	if (!api || typeof api.getExportDocumentFile !== 'function') {
		throw new Error('当前 EDA 版本没有文档导出接口');
	}
	const file = await (
		api.getExportDocumentFile as (
			name: string,
			type: string,
			params: Record<string, unknown>,
			object: string,
		) => Promise<File | undefined>
	)(
		`vision-${Date.now()}`,
		'PNG',
		{ theme: 'Black on White', lineWidth: 'Default', size: 'Original Size' },
		scope,
	);
	if (!file) throw new Error('导出接口没有返回文件');
	const buffer = await file.arrayBuffer();
	const bytes = new Uint8Array(buffer);
	return {
		mime: 'image/png',
		size: bytes.byteLength,
		base64: bytesToBase64(bytes),
	};
}

async function handleImage(req: { id?: string; scope?: string }, replyTo: Window | null): Promise<void> {
	const id = String(req.id ?? '');
	if (!id) return;
	const started = Date.now();
	const send = (payload: Record<string, unknown>) => {
		replyTo?.postMessage({ source: 'eda-ai-router-host', type: 'rpc-result', payload }, '*');
	};
	replyTo?.postMessage({ source: 'eda-ai-router-host', type: 'rpc-ack', payload: { id } }, '*');
	try {
		const shot = await captureCanvas(String(req.scope || 'Current Schematic Page'));
		send({ id, ok: true, data: shot, ms: Date.now() - started });
	} catch (error) {
		send({ id, ok: false, data: String(error), ms: Date.now() - started });
	}
}

async function handleRpc(
	req: { id?: string; method?: string; args?: unknown[] },
	replyTo: Window | null,
): Promise<void> {
	const id = String(req.id ?? '');
	if (!id) {
		return;
	}
	const started = Date.now();
	const send = (payload: Record<string, unknown>) => {
		replyTo?.postMessage({ source: 'eda-ai-router-host', type: 'rpc-result', payload }, '*');
	};
	// 先回一个「已收到」，面板就能区分是请求没送到、还是接口本身在卡
	replyTo?.postMessage({ source: 'eda-ai-router-host', type: 'rpc-ack', payload: { id } }, '*');
	try {
		const name = String(req.method ?? '');
		// 命令表优先：工作台要的 scene 这类聚合命令不在 eda 命名空间里。
		// 不在表里的仍走反射层，老写法不受影响。
		if (COMMANDS[name]) {
			const first = Array.isArray(req.args) ? req.args[0] : undefined;
			const payload = first && typeof first === 'object' ? (first as Record<string, unknown>) : {};
			const data = await COMMANDS[name](payload);
			send({ id, ok: true, data, ms: Date.now() - started });
			return;
		}
		const data = await invokePath(name, req.args ?? []);
		send({ id, ok: true, data: serialize(data), ms: Date.now() - started });
	} catch (error) {
		send({ id, ok: false, data: String(error), ms: Date.now() - started });
	}
}

/* ---------------- 与本地服务通信 ---------------- */

export function connect(): void {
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
	} catch (error) {
		connected = false;
		lastError = String(error);
		broadcast({ source: 'eda-ai-router-host', type: 'connection', payload: { connected: false } });
		eda.sys_Message.showToastMessage(`连接失败：${lastError}`);
	}
}

export function testBridge(): void {
	connect();
	if (lastError === '尚未尝试连接' || !lastError) eda.sys_Message.showToastMessage('请用平台的 eda_connection 验证连接');
}

/* ---------------- 命令表 ---------------- */

/**
 * 扩展沙箱禁用了 new Function 和 eval，动态执行代码这条路走不通，
 * 所以操作能力通过这里的固定命令表暴露。
 *
 * 每条命令就是一个对 eda 接口的封装，参数从命令行传进来。
 * 新增能力 = 在表里加一条，不是让外部塞代码进来。
 */
type Command = (args: Record<string, unknown>) => Promise<unknown>;

const COMMANDS: Record<string, Command> = {
	'project-tree': async ({project})=>{
  if(typeof project!=='string'||(await eda.dmt_Project.getCurrentProjectInfo())?.uuid!==project)throw Error('工程已变化，请先核对目标');
  if(!await eda.dmt_Project.waitForReady(project,6000))throw Error('工程树尚未就绪，请稍后回读');
  const [boards,schematics,pcbs]=await Promise.all([eda.dmt_Board.getAllBoardsInfo(),eda.dmt_Schematic.getAllSchematicsInfo(),eda.dmt_Pcb.getAllPcbsInfo()]);
  if((await eda.dmt_Project.getCurrentProjectInfo())?.uuid!==project||![...boards,...schematics,...pcbs].every(i=>i.parentProjectUuid===project))throw Error('工程树文档归属不一致');
  return {project,boards,schematics,pcbs};
 },
 'board-acceptance': inspectBoard,
	'board-outline': addBoardOutline,
	'advisor-save': saveAdvisor,
	'inventory-advice': inventoryAdvice,
	'advisor-status': async () => advisorStatus(),
	'part-research': researchPart,
	// 工程与文档
	'current-project': async () => eda.dmt_Project.getCurrentProjectInfo(),
	'boards': async () => eda.dmt_Board.getAllBoardsInfo(),
	'schematics': async () => eda.dmt_Schematic.getAllSchematicsInfo(),
	'current-doc': async () => eda.dmt_SelectControl.getCurrentDocumentInfo(),

	// 虚拟工作台的数据源：一次把当前原理图页的器件、引脚、连线全捞出来。
	// 工作台和助手都调它，避免各自拼装导致两边看到的东西不一样。
	'scene': async () => buildScene(),

	// 选择集：按当前文档类型分支，避免在错误文档上调错接口
	'selected': async () => {
		const doc = await eda.dmt_SelectControl.getCurrentDocumentInfo();
		// EDMT_EditorDocumentType：1 原理图页，3 PCB
		if (doc?.documentType === 3) {
			return eda.pcb_SelectControl.getAllSelectedPrimitives_PrimitiveId();
		}
		return eda.sch_SelectControl.getAllSelectedPrimitives_PrimitiveId();
	},

	// 器件库
	'lib-search': async (args) => {
		const keyword = String(args.keyword ?? '').trim();
		if (!keyword) {
			throw new Error('lib-search 需要 keyword 参数');
		}
		return eda.lib_Device.search(keyword);
	},

	// 器件位号。放完器件必须打标签，否则全是 U? 谁也分不清。
	// setState_Designator 是实例方法，得先 get 出实例再 toAsync 才能调到，
	// 反射层在中间对象上没法继续操作，所以封装成一条命令。
	'set-designator': async (args) =>
		applyDesignators(
			Array.isArray(args.ids) ? args.ids.map(String) : [],
			Array.isArray(args.designators) ? args.designators.map(String) : [],
		),

	// 移动与删除。移动同样是实例方法，必须封装。
	'move-component': async (args) =>
		applyMoves(
			Array.isArray(args.moves)
				? (args.moves as Array<{ id?: string; x?: number; y?: number }>).map((m) => ({
						id: String(m.id ?? ''),
						x: Number(m.x ?? 0),
						y: Number(m.y ?? 0),
					}))
				: [],
		),

	'delete-component': async (args) =>
		removeComponents(
			Array.isArray(args.ids) ? (args.ids as unknown[]).map((v) => String(v)) : [],
		),

	// 自检：确认命令表本身可用，不依赖任何文档状态
	// 查接口清单。不带参数列全部类，带 cls 列那个类的方法。
	// AI 判断某个接口存不存在时用它，比翻文档快。
	'api-list': async (payload) => {
		const cls = String((payload as { cls?: string } | undefined)?.cls ?? '').trim();
		if (!cls) {
			const classes = Object.keys(API_CATALOG).sort();
			return { count: classes.length, classes };
		}
		const key = Object.keys(API_CATALOG).find((name) => name.toLowerCase() === cls.toLowerCase());
		if (!key) return { cls, methods: [], note: '没有这个类' };
		return { cls: key, methods: API_CATALOG[key] };
	},

	// 让面板能把虚拟工作台拉出来。建完工程立刻看到建了什么，不用自己找菜单。
	'open-workbench': async () => {
		void openWorkbenchPanel();
		return { ok: true };
	},

	// 命令行调试用：把当前原理图页导成 PNG base64
	'export-image': async (args) => captureCanvas(String(args.scope || 'Current Schematic Page')),

	'ping': async () => ({
		ok: true,
		version: extensionConfig.version, extensionId:extensionConfig.uuid,
		connected,
		commands: Object.keys(COMMANDS).sort(),
	}),

	// ---- 通用反射层，自由度就靠这三条 ----
	// call: 按字符串路径调用 eda 的任意方法，参数原样透传
	//   {"path":"pcb_PrimitiveLine.create","args":[net,layer,x1,y1,x2,y2,w,false]}
	'call': async (args) => {
		const path = String(args.path ?? '');
		const callArgs = Array.isArray(args.args) ? args.args : [];
		return await invokePath(path, callArgs);
	},

	// get: 读任意属性，用来探查对象结构和当前状态
	'get': async (args) => readPath(String(args.path ?? '')),

	// methods: 列出一个对象上所有可调用的方法名，用来发现能力
	'methods': async (args) => listMethods(String(args.path ?? 'eda')),
};

async function applyMoves(
	moves: Array<{ id: string; x: number; y: number }>,
): Promise<Array<Record<string, unknown>>> {
	const valid = moves.filter((m) => m.id);
	if (valid.length === 0) throw new Error('没有给出要移动的器件 id');

	// PCB 走另一条路：它没有 setState_X，改坐标要用 modify。
	const currentDoc = (await eda.dmt_SelectControl.getCurrentDocumentInfo().catch(() => null)) as unknown as
		| Record<string, unknown>
		| null;
	if (currentDoc && currentDoc.documentType === 3) {
		const done: Array<Record<string, unknown>> = [];
		for (const move of valid) {
			try {
				await eda.pcb_PrimitiveComponent.modify(move.id, {
					x: Math.round(Number(move.x) || 0),
					y: Math.round(Number(move.y) || 0),
				});
				done.push({ id: move.id, x: move.x, y: move.y, ok: true });
			} catch (error) {
				done.push({ id: move.id, ok: false, error: String(error) });
			}
		}
		return done;
	}

	const ids = valid.map((m) => m.id);
	const prims = await eda.sch_PrimitiveComponent.get(ids);
	const list = Array.isArray(prims) ? prims : [prims];
	const done: Array<Record<string, unknown>> = [];

	for (let i = 0; i < valid.length; i += 1) {
		const primitive = list[i] as unknown as Record<string, unknown> | undefined;
		if (!primitive) continue;
		const editable =
			typeof primitive.toAsync === 'function'
				? (primitive.toAsync as () => Record<string, unknown>)()
				: primitive;
		if (
			typeof editable.setState_X !== 'function' ||
			typeof editable.setState_Y !== 'function' ||
			typeof editable.done !== 'function'
		) {
			throw new Error('这个图元不支持移动');
		}
		(editable.setState_X as (v: number) => void)(valid[i].x);
		(editable.setState_Y as (v: number) => void)(valid[i].y);
		await (editable.done as () => Promise<unknown>)();
		done.push({ id: valid[i].id, x: valid[i].x, y: valid[i].y });
	}

	return done;
}

async function removeComponents(ids: string[]): Promise<{ deleted: number }> {
	const valid = ids.filter(Boolean);
	if (valid.length === 0) throw new Error('没有给出要删除的器件 id');
	const ok = await eda.sch_PrimitiveComponent.delete(valid);
	if (!ok) throw new Error('删除接口返回失败');
	return { deleted: valid.length };
}

async function applyDesignators(ids: string[], labels: string[]): Promise<Array<Record<string, unknown>>> {
	if (ids.length === 0 || ids.length !== labels.length) {
		throw new Error('ids 与 designators 数量必须一致且非空');
	}

	const prims = await eda.sch_PrimitiveComponent.get(ids);
	const list = Array.isArray(prims) ? prims : [prims];
	const done: Array<Record<string, unknown>> = [];

	for (let i = 0; i < list.length; i += 1) {
		const primitive = list[i] as unknown as Record<string, unknown> | undefined;
		if (!primitive) continue;
		const editable =
			typeof primitive.toAsync === 'function'
				? (primitive.toAsync as () => Record<string, unknown>)()
				: primitive;
		if (typeof editable.setState_Designator !== 'function' || typeof editable.done !== 'function') {
			throw new Error('这个图元不支持改位号');
		}
		(editable.setState_Designator as (v: string) => void)(labels[i]);
		await (editable.done as () => Promise<unknown>)();
		done.push({ id: ids[i], designator: labels[i] });
	}

	return done;
}

function resolveOwner(path: string): { owner: Record<string, unknown>; method: string } {	const parts = path.split('.').map((s) => s.trim()).filter(Boolean);
	if (parts[0] !== 'eda') {
		throw new Error(`只允许访问 eda 命名空间，收到：${path}`);
	}
	if (parts.length < 2) {
		throw new Error(`路径至少要写到方法名，例如 pcb_PrimitiveLine.create`);
	}
	let cursor: unknown = eda;
	for (const key of parts.slice(1, -1)) {
		if (cursor === null || cursor === undefined) {
			throw new Error(`路径不存在：${path}`);
		}
		cursor = (cursor as Record<string, unknown>)[key];
	}
	if (cursor === null || cursor === undefined || typeof cursor !== 'object') {
		throw new Error(`路径上的对象不存在：${path}`);
	}
	return { owner: cursor as Record<string, unknown>, method: parts[parts.length - 1] };
}

async function invokePath(path: string, callArgs: unknown[]): Promise<unknown> {
	// 先查白名单。文档已经缝进代码了，类名或方法名写错就在本地拦下，
	// 不用等反射层解析失败后抛一句看不出原因的异常。
	const segments = path.split('.');
	if (segments[0] === 'eda' && segments.length >= 3) {
		const known = API_CATALOG[segments[1]];
		const want = segments[2].toLowerCase();
		if (!known) {
			const near = Object.keys(API_CATALOG)
				.filter((key) => key.toLowerCase().includes(segments[1].toLowerCase().slice(0, 4)))
				.slice(0, 4);
			throw new Error(
				`eda.${segments[1]} 不在接口白名单里。相近的类：${near.join('、') || '无'}。用 api-list 查全部`,
			);
		}
		if (!known.includes(want)) {
			const near = known
				.filter((name) => name.startsWith(want.slice(0, 3)))
				.slice(0, 6);
			throw new Error(
				`eda.${segments[1]}.${segments[2]} 不在白名单里。同类可用：${near.join('、') || known.slice(0, 8).join('、')}`,
			);
		}
	}

	if (path.trim().startsWith('eda.sys_Storage.') && (path.toLowerCase().includes('alluserconfigs') || isAdvisorConfig(callArgs[0]))) throw new Error('模型配置仅可在插件设置中访问');
	const { owner, method } = resolveOwner(path);
	const fn = owner[method];
	if (typeof fn !== 'function') {
		throw new Error(`${path} 不是方法，用 methods 命令看看有哪些`);
	}
	return await (fn as (...a: unknown[]) => unknown).apply(owner, callArgs);
}

function readPath(path: string): unknown {
	const parts = path.split('.').map((s) => s.trim()).filter(Boolean);
	if (parts[0] !== 'eda') {
		throw new Error(`只允许访问 eda 命名空间，收到：${path}`);
	}
	let cursor: unknown = eda;
	for (const key of parts.slice(1)) {
		if (cursor === null || cursor === undefined) {
			return undefined;
		}
		cursor = (cursor as Record<string, unknown>)[key];
	}
	return cursor;
}

function listMethods(path: string): string[] {
	const target = readPath(path);
	if (!target || (typeof target !== 'object' && typeof target !== 'function')) {
		throw new Error(`${path} 不是一个对象`);
	}
	const names = new Set<string>();
	let cursor: object | null = target as object;
	while (cursor && cursor !== Object.prototype) {
		for (const key of Object.getOwnPropertyNames(cursor)) {
			try {
				const value = (target as Record<string, unknown>)[key];
				if (typeof value === 'function') {
					names.add(key);
				}
			} catch {
				// getter 抛错就跳过
			}
		}
		cursor = Object.getPrototypeOf(cursor);
	}
	return Array.from(names).sort();
}

interface CommandRequest {
	type: 'command';
	id: string;
	name: string;
	args?: Record<string, unknown>;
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
	const message = payload as { type?: string } | null;
	if (!message) {
		return;
	}

	if (message.type === 'ping') {
		eda.sys_WebSocket.send(WS_ID, JSON.stringify({ type: 'pong' }));
		return;
	}

	if (message.type === 'command') {
		await runCommand(message as CommandRequest);
	}
}

async function runCommand(request: CommandRequest): Promise<void> {
	const started = Date.now();
	const handler = COMMANDS[request.name];
	if (!handler) {
		reply(request.id, false, `未知命令：${request.name}`, Date.now() - started);
		return;
	}
	try {
		const result = await handler(request.args ?? {});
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
	eda.sys_WebSocket.send(WS_ID, JSON.stringify({ type: 'command-result', id, ok, data, ms }));
}

export function about(): void {
	eda.sys_Message.showToastMessage(
		`AI 布线助手 v${extensionConfig.version}，本地服务${connected ? '已连接' : '未连接'}${
			lastError ? '，' + lastError : ''
		}`,
	);
}
