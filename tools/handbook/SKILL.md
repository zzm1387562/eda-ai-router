---
name: easyeda-pcb-builder
description: 在嘉立创 EDA 专业版中，经 jlceda-competition 自有连接器新建、修改或复查双层低压 MCU 小板。从原理图、器件选型和封装核对，到板框、虚拟布局、布线及可回读的交付验收。适用于 STM32 最小系统板、传感器板及其改版。
metadata:
  agent_created: "true"
---

# 嘉立创 EDA 专业版画板

## 先确认正在操作哪块板

1. 先调用 eda_connect({})，阅读返回的工作流程，再用原样返回的 receipt 调用 eda_connect。保持同一 MCP 会话。然后从当前会话的 MCP 工具列表找到 `jlceda-competition` 提供的 `eda_connection` 并调用。记录实际的扩展版本、在线状态和验收能力。接着调用 `eda_design`，参数为 `{"action":"status"}`，取回规则、默认值和下一步。工作期间保持这个 MCP 会话。缺少工具或发生写入超时，按[连接与回读](references/api-gotchas.md)处理。
2. 默认新建，仅明确改旧工程时用 modify。一次确认目标与缺项、板宽高（mm）、接口朝向、供电与负载、禁改项及固定位号。重绘前明确询问哪些元件不能移动；若用户明确要求删除某器件，单独确认位号并记入 `begin.removableRefs`。确认参考图总数（2–10）和复查轮数（1–10），已给出的信息直接沿用。修改时先读目标工程、原理图与 PCB 的 UUID、现有板框、位号和连接状态。
3. 使用 `eda_design begin` 记录确认结果。单板任务复用工程树中已关联的板子和 PCB；遇到两个候选，向用户展示名称与 UUID 后选择。当前版本自动板框验收支持单个轴对齐矩形闭合折线。圆弧、异形或内切口属于机械需求，保留真实轮廓并说明自动验收边界。

### 工程与权限：画之前先过这关

除非用户明确要求修改已有工程，所有新画板任务默认 mode=new，每个任务自主新建独立工程。当前打开的工程、历史工程和同名工程均不得作为新建目标。沿用同一任务时继续使用本任务已创建的工程。执行 begin → search → references，然后调用 eda_design，参数 {"action":"project","details":{"name":"STM32F103C8T6 最小系统板"}}。示例名称换成本次板名，省略时使用 begin.projectName 或任务范围。默认使用 Personal 团队，指定团队时传 details.team 的真实 UUID。连接器自动读取创建前列表、同名加后缀、创建独立工程、核实新增 UUID、打开并回读工程树。即使其他工程已打开也继续新建。空返回或超时仅用同一会话再次调用 project 回读，禁止重复 begin 或另建。确认返回的 project 与 status.task.project 一致，再进入原理图。只有用户明确要求修改时才使用 modify，先核对当前工程 UUID。

权限按四档执行：

| 档位 | 动作 | 规则 |
|---|---|---|
| 只读，随时可做 | `eda_connection`、`eda_design status`、`eda_scene`、`eda_handbook`、`eda_api_list`，以及 `eda_call` 里方法名以 get/is/list/search/check 开头的方法 | 直接调用，用回读结果说话 |
| 需用户确认 | `begin` 的 mode/scope/missing/protectedScope/fixedRefs/宽高/参考图数/复查轮数；删除 `removableRefs`；改板框或固定件；出生产文件 | 拿到明确答复再写，不替用户决定 |
| `begin` 后自主 | `search`、`references`、原理图放置与连线、`schematic`、建板/PCB、`outline`、`preview` 草案、`apply`、`routing`、`via`、`pour`、`review` | 连续执行到验收，只在门禁或真实阻塞处停 |
| 禁止 | 未批准就 `apply`；移动/删除固定件；删未授权位号；改本地数据库；绕过预览直接改封装；伪造回读或复查证据 | 没有例外 |

写入前先看 `status.next`。当前阶段没有完成时，不要跳阶段；跳阶段会被连接器按阶段门禁拒绝。

## 先完成电路，再转 PCB

新工程先按上一节建好工程（没有工程时在 `references` 之后调用 project）。原理图的所有写入——`createSchematic`、放置器件、连线、矩形框、文字——都要过「资料已登记」门禁，所以先完成检索和资料登记：

- 调用 `eda_design search` 后打开资料原文。参考图覆盖原理图和 PCB 两类；记录 URL、图号/页码、适用器件和实际采用的做法。为每种料号记录封装、关键引脚和接线依据，以 `eda_design references` 提交。`wiring` 要覆盖网表里每个器件（含阻容），不能只写芯片；否则 `schematic` 会逐件报缺。优先找同料号、同封装和相近电源拓扑；参考板封装不同时重新查引脚表。需要选型时调用 `eda_select_part`，同时给出电压、电流、封装和成本约束。
- 由输入连接器顺着电源树查到**每一对**供电/地引脚，再查复位、启动、时钟、调试、外部接口及未使用引脚。STM32F103、晶振及稳压器的具体查法见[布局与器件手册](references/layout-rules.md)。对照封装图确认引脚 1、极性、裸露焊盘及符号引脚到焊盘编号。把数据手册指定 NC、可悬空输入和必须偏置的输入分开处理；禁止为消除告警擅自将引脚接地。

资料登记成功后，再建原理图页：没有就用 `eda_call` 调 `eda.dmt_Schematic.createSchematic`（无参或 `[名称]`，签名以 `eda_api_list` 为准）建一页并打开。没有原理图页时不要开始放置器件。

原理图先按功能块画，再放器件：

- 先列本板需要的功能块（电源输入/稳压/LED/复位/时钟/启动/MCU/SWD/通信/传感器/显示/驱动/按键/板间接口/测试点），不需要的不硬加；一个功能一个框。
- 块内用导线；跨块只接全局网络标号，不拉长线跨块；同一网络全图拼写和大小写一致。
- 每块画一个矩形完整包住元件和内部连线，框间至少 2.54 mm；框正下方居中写简短中文模块名，全图一种语言。
- 排布：左上电源输入/稳压，其下 LED/复位/时钟/启动配置，中部主控 MCU，右侧或下方通信/传感器/显示/驱动，最下或最右板间接口/测试点。
- 矩形和文字用 `eda_call` 调 `eda.sch_PrimitiveRectangle` / `eda.sch_PrimitiveText`（先 `eda_api_list` 查签名）；矩形是图形注释，不参与 ERC。
- 按真实库 ID 放置，回读图元 ID、位号及引脚绝对坐标后接线。用网表逐一对照关键网络的「位号.脚号」。新板通过原理图检查并提交 `schematic` 核验后才转 PCB。同步后比较网表、实际封装数及位号集合；返回成功但封装为空时先排查目标板及封装映射。
- 提交 `schematic` 前按[布局与器件手册](references/layout-rules.md)的自检表逐条检查，结果写进 findings。

新板顺序固定：原理图核验通过 → 建板/PCB（只一次）→ 打开目标 PCB → 从原理图导入变更 → 核对位号、封装与引脚网络。没有 PCB 文档时不要调 `outline` 或 `preview`，先补建板这一步。

建板/PCB 前先回读工程树：已有对应板/PCB 就复用；没有才建。用 `eda_call` 调 `eda.dmt_Board.createBoard`（无参或 `[schUuid]`）。若该 EDA 版本把 PCB 创建单独暴露，按 `eda_api_list` 查到的签名用 `eda.dmt_Pcb.createPcb`，调用后仍以工程树回读为准。随后用 `eda.dmt_Board.getAllBoardsInfo`、`eda.dmt_Pcb.getAllPcbsInfo` 回读，**恰好一块**才继续；多块让用户选，返回空就回读，不重复建。用 `eda.dmt_EditorControl.openDocument` 打开目标 PCB。

## 决定器件方位，再写入布局

先画出板框、孔、连接器插拔方向和固定区；再按电流回路和信号流摆放关键器件。实际的焊盘、壳体、装配空间与铜到板边各量一次。新矩形板用 `outline` 按确认的毫米尺寸建立，在板框层回读宽高和闭合性。已有板框先核对。

用目标焊盘做锚点。先定器件的面和旋转角，再把焊盘相对元件原点的偏移换算成器件原点坐标；换面时计入镜像。把全部拟移动器件的真实 ID、原点坐标及旋转角提交 `preview`。核对接口方向、固定件、中心重合、焊盘/外形干涉和旧走线影响后，直接 `apply` 并回读；不需要额外交互。

布局改动用 `eda_design preview` 提交 moves，返回草案（doc/baseline/parts/moves）。`apply` 会逐个改封装并回读坐标/角度；apply 后旧走线不会自动跟随，按网络清理/重走并跑 DRC。画布变了就重新 `preview`。0.64 的 `preview/apply` 只改 x/y/rotation，不支持换面；需要翻面时让用户在 EDA 手动处理，不要用 `eda_call` 绕过拦截。移动/换面、层属性、走线/过孔、覆铜和设计规则的精确调用见[PCB 图元、层与走线](references/pcb-editing.md)。

## 主动操作与回读

任务已确认后，自行检查现场、选择工具并连续执行到验收。只在需要布局批准、超出授权范围、有机械歧义或接口实际阻塞时暂停。以下动作按需要执行，禁止为了凑数量随意添加过孔或删除器件。所有 eda_design 动作参数放进 details。

| 现场条件 | 下一步 | 回读证据 |
|---|---|---|
| 目标工程未打开或 `status.task.project` 不是目标 UUID | 修改任务核对当前工程；新建任务直接调用 project。新建工程见「工程与权限」。 | `status.task.project` 等于目标 UUID；工程树名称与 UUID 一致。 |
| 新建工程、`references` 后 `task.project` 仍为空 | 调用 project 自动建工程并打开，重试只回读。 | 返回字符串 UUID；`getAllProjectsUuid`/工程树能核实。 |
| 原理图已核验但没有 PCB | `eda_call` 调 `eda.dmt_Board.createBoard` 或 `eda.dmt_Pcb.createPcb`，只调一次。 | 工程树恰好新增一块板/PCB；多块让用户选。 |
| 原理图器件位置不合适 | 读取位号与图元 ID，用 eda_call 调 eda.sch_PrimitiveComponent.modify，参数为 [id,{x,y,rotation}]。移动前记录引脚和网络，按新坐标修复导线。 | eda_scene 核对新引脚端点，逐网比对移动前后的连接并运行 ERC。 |
| PCB 封装位置或方向不合适 | 带 ID 和目标坐标调用 preview，校验草案后直接 apply。 | 检查 verified、目标文档和实际位置；锁定位号保持原位。 |
| 用户范围明确要求去掉某器件 | begin.removableRefs 登记精确位号。用 remove 传 doc、id、ref，从原理图移除并修复悬空线，核验 schematic 后同步变更。若确认同板 PCB 仍有孤立残件，使用它自己的 ID 再调用 remove。 | 核对两端位号、BOM、焊盘网络及残余走线；重新 preview。 |
| 新矩形 PCB 无板框 | 先查板框层。用 outline 提交 doc、xMm、yMm、widthMm、heightMm。已有板框按实际几何核对。 | 回读闭合顶点、层 11 和毫米尺寸。 |
| 布局已批准 | 主动调用 routing，按剩余飞线在真实焊盘间布线。当网络需要换层或有回流连接要求时，用 via 提交通孔。 | via 参数 doc、net、x、y、hole、diameter。位置、孔径、外径均用 mil，取自确认的布线和制造规则；两层线段须与孔中心同网连接。 |
| 设计采用矩形地铜或电源铜 | 先确定实际网络、板边退让、禁布区与回流路径。用 pour 传 doc、net、layer、name、left、right、bottom、top。铜层 1/2，坐标为 mil，同一区域重试沿用同名。 | 检查返回的 fills 大于零，再检查焊盘连接、孤岛、回流及净距。仅有边界不能视为铺铜完成。异形区不能用矩形近似覆盖。 |
| 铜或走线发生变化 | 对受影响的铜区重新填充，再运行 routing。按返回的飞线和未填充区域继续修复，完成后运行全板 DRC 和 review。 | 核对 readyForReview、hasMore、unfilled，再取得 finish 回执。 |
| 写锁未释放或会话异常 | 先用 status 看 task 和 next，再用 eda_scene 回读原文档；按诊断章的锁处理步骤确认归属，不修改本地数据库。 | 旧连接器进程退出后重新 begin；锁记录被新 owner 覆盖。 |
| 需要移动整块功能块 | 把所有要动的封装 ID、目标 x/y/rotation 一次提交 preview，保持相对位置；固定件排除；preview 校验后直接 apply。 | 每个 id 的坐标/角度回读；旧走线按网络清理/重走；DRC 和飞线复查。 |
| 需要改层数、层名或层属性 | 先让用户确认制造参数；等布局 apply 后用 `pcb_Layer.setTheNumberOfCopperLayers`/`modifyLayer`/`lockLayer` 改，回读 `getAllLayers`。 | 铜层数、层 ID、层名、颜色/透明度/锁定状态；改后重建覆铜并重跑 DRC。 |
| 两块独立 PCB 之间要连 | 不能画跨板铜线；用排针/板对板连接器/半孔/线缆，在原理图里定义连接器针脚网络，各自板内走到连接器焊盘。 | 连接器位号/针号/网络两端一致；两块板各自的飞线与 DRC。 |
| 需要禁布或约束区 | `pcb_PrimitiveRegion.create(layer, polygon, ruleType, name, lineWidth, lock)`；规则类型按当前枚举，例 `[2]` 禁元件、`[5]` 禁布线。 | 回读区域 ID/层/规则类型；布线不要穿过；DRC 复查。 |
| 移动/换层后旧走线悬空 | `pcb_PrimitiveLine.getAll(net)` 找到受影响线段，仅删除/修改该网络该区域的线段，再按新焊盘重走。 | 端点落在新焊盘/过孔中心；该网络飞线归零；全板 DRC。 |
| 需要复制、对齐、加丝印或测试点 | 复制器件用 `pcb_PrimitiveComponent.create`/`sch_PrimitiveComponent.create`，复制后重设位号；整板用 `copyBoard`/`copyPcb`。对齐用坐标一次 preview；丝印 0.64 无文字图元，测试点用游离焊盘并挂网。 | 位号/BOM/网络、坐标差、开窗/禁布、丝印是否压焊盘。 |

## 布线、复查与交付

按[布线与制造规则](references/routing.md)确定线宽、净空、过孔和回流路径。先完成受位置约束的局部回路，再布剩余网络。分批写入和回读。违规时定位具体图元，仅修改有依据且在范围内的对象。确需移动已确认器件时重新 preview 并 apply。

每一轮 `review` 从原需求、原理图和手册重新对实物连接关系，提交五项证据：需求落实、接线、封装、布局、布线。写明可复核的位号、脚号、网络、实测量或违规对象，记录修复前后差异。确认覆铜已重建，飞线计算已启用，并运行全板 DRC。清除间距错误后仍有飞线，继续查未连通网络。复查证据必须本轮新写；重复上一轮同一段文字会被拒绝。

调用 `finish` 后转述返回的 `receipt`，含目标 PCB、实测宽高、封装数、飞线数、DRC 问题数和完成的复查轮数。缺回执就报告当前阶段、阻塞及最近一次真实回读。交付范围含生产文件时，再按布线参考的出图检查复核。设计验收、生产文件复核和样板通电验证分别记录实测状态。

卡在工程、锁、参考资料、预览校验或工具白名单时，读[连接与回读](references/api-gotchas.md)，按里面的现象和处理顺序走，不要自行判断“接口坏了”。

通过 eda_handbook 的 layout、routing、pcb、diagnostics 参数分别读取布局、布线、PCB 编辑与连接诊断章节。
