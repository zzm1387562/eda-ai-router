> 新设计先按用户功能筛选器件。资料中附带的调试接口、按键、指示灯、测试点等默认不复制。详见 design762。

# 工程任务卡

以下动作都经 eda_design。每次只做一个模块，完成立即合并、核验再继续。例子说明字段，数值、ID、脚序及结论不能直接用于真实板。

## 一 先做表，再画

一行对应一个可验证的决定。记录 ID、要求来源、对象、工况、输入范围、选择、验收条件、核验方法和结果。将用户指定、原厂保证、板厂能力、实测、估算和待查分开。工程拆成供电树、主控及启动、时钟、模拟、通信、射频、机械、制造。按实物裁剪，不创建空模块。输入和输出两侧各写一次电压、方向、参考地、时序和断电状态，矛盾先解开。

先处理难以返工的接口和最大风险。对多电源设计列状态表，至少核实实际支持的冷启动、峰值并发、插拔、单路掉电、休眠、充电、调试。每一行追供电来源、转换损耗、最大电流、上电次序、可能反灌和复位状态。先确认可用资源，再锁引脚复用、地址、时钟、复位、调试口和保留引脚。评估器件替代时重查封装、绝对最大值与推荐范围。不要把库存型号近似当兼容。

例题为单节电池、USB-C、主控、屏幕、GNSS 和多颗传感器。先查电芯满充及最低电压、保护板与允许充电电流，追 USB 输入到系统和电池两条电流路径。检验低电量时能否稳压。将背光、无线峰值和定位同时纳入供电工况。分开检查 CC、数据脚、启动方式和下载器。屏幕无针表时不能按针数猜 FPC，先完成主控和可验证的接口边界。定位天线和传感器开孔按实物与外壳处理。每个子系统单独核验，再检查跨域接口。

## 二 输入证据

先 search，details 为 {"term":"完整型号 封装 设计问题"}。references 含 figures 数组，每项有 kind（schematic 或 pcb）、url、figure、lesson。wiring 数组按型号写 part、url、requirement。覆盖实际料号。参考图数量与每项决定的独立证据数分别核算。重交 references 会重置本轮图像、计划、草稿、决策和验收，先汇总再提交。补新决定用 decision。

每张 PCB 图另用 study 留下实物证据。source 从 figures 总表按 1 起算。先阅读原图，从图中找可识别的相对位置、层、路径和留空。不清楚的尺寸不臆测。点明本板真实 target 和适用差异。取图成功填 digest，外部阅图用 external=true 和 viewer 代替。重取图摘要变化必须重核，worklist.unread 显示尚需补的序号。例子仅说明字段。
{"action":"study","details":{"source":2,"location":"图4，接口左侧","observed":"图中保护器件位于连接器与接收芯片之间，接地端有邻近过孔","target":"D1","application":"本板 D1 靠近接口，按外壳和地回路重定朝向","digest":"本次 figure 返回值"}}

对每项关键决定至少阅读两篇相关权威原文。优先当前料号手册、勘误、原厂应用笔记、接口规范、目标厂参数和配合件图纸。至少一份直接约束当前对象。第二份应有不同证据，优先独立发布者。同型号只有一家原厂时用配套手册和不同原始文件交叉查，注明局限。冲突先核版本、温度、封装、工况与修订，再查第三份。不同厂商典型电路不能推翻本器件规范。缺确证保留缺口，不填假链接。

decision 在 references 后传一项。id 用字母、汉字、数字、短横线或下划线，不含空格。每个 id 跨领域唯一。更新沿用同一 id 和 domain，整体替换，重置复查轮次。domain 取 process、power、io、clock、analog、rf、mechanical、other。targets 为真实网名或位号，整板工艺或机械可用 BOARD。sources 传 2 至 6 项，kind 取 manufacturer、standard、fabricator。doc 写稳定文号，locator 写修订及具体页、表、图，finding 写该文得出的结论和适用边界。不同页、镜像、修订、搜索摘要、转引同一来源不能重复计。链接可达性与去重只作初筛，原文及适用性由执行者核实。

以下示范一条决策，请先找到该板的上拉电压、总线电容、时序和最弱器件保证值。
{"action":"decision","details":{"id":"BUS1","domain":"io","targets":["SCL","SDA"],"choice":"逐线按工作模式及最弱灌电流求并联上拉","criterion":"计入容差后上下限均满足，样机复测波形","sources":[{"kind":"standard","doc":"UM10204","locator":"§7.1","url":"https://www.nxp.com/docs/en/user-guide/UM10204.pdf","finding":"按所选模式核对上升时间及负载条件"},{"kind":"manufacturer","doc":"SLVA689","locator":"Pull-up resistor calculation","url":"https://www.ti.com/lit/an/slva689/slva689.pdf","finding":"利用灌电流和总线电容分别约束阻值边界"}]}}

新板在 schematic 前至少登记真实电路决策，覆盖 worklist.risks 中的关键网络。targets 按区分大小写的原网名逐项列出，不能只写位号。高置信电源、时钟、USB、I²C 等常见网名漏报时工具会列出缺项。按实际用途查证，不因网名强加协议。其他非标准网名由执行者主动追查。

新板在 preview 前必须登记一条 process，targets 包含 BOARD，process 额外字段为 layers、stackup、widthMil、clearanceMil、edgeMil、holeMil、ringMil。分别写实际铜层数、厂商叠层代号与铜厚等条件、最小线宽、最小线距、铜到板边、过孔最小孔径和最小单边环宽。数值正数，单位 mil。仅适用真实统一基线，局部更严规则逐网另核。必须对照目标厂工艺表与该板叠层说明。修改既有板至少登记本次实际决定，不顺手改其他网。工艺变更要重查已布线及预览参数。下例演示字段嵌套，数值为假设的内部设计约束，未对应具体订单。必须读取目标板厂当前资料，用实际料号、层叠代号与验证结果替换。
{"action":"decision","details":{"id":"FAB1","domain":"process","targets":["BOARD"],"choice":"按目标板厂选定的四层工艺和铜厚制定约束","criterion":"逐层复核间距、孔径和单边环宽，按真实叠层核算阻抗","process":{"layers":4,"stackup":"厂商叠层编号与各层铜厚及介质数据","widthMil":6,"clearanceMil":6,"edgeMil":12,"holeMil":12,"ringMil":6},"sources":[{"kind":"fabricator","doc":"JLCPCB PCB Capabilities","locator":"孔径、最小导线与间距条目","url":"https://jlcpcb.com/capabilities/pcb-capabilities/","finding":"按板材、层数和铜厚筛工艺，区分过孔与插件孔"},{"kind":"fabricator","doc":"JLCPCB Impedance Calculator","locator":"四层叠层与阻抗计算","url":"https://jlcpcb.com/pcb-impedance-calculator","finding":"阻抗另按目标层、参考平面和介质结构核算"}]}}
登记的是最终目标叠层。调层前若只允许先摆放，不用临时层数覆盖工艺。apply 的 temporary 为 true 表示还不能写线。调层后按真实叠层重新 preview、apply。新板必须先提交 PCB 图 study，再 preview。修改任务要在 review 前读完所有 PCB 图。

## 三 计算

calc 不改图，省略工况不等于零。每次一条轨、一个工况。数据取工作温度范围和器件保证值，保留量纲和来源。通过的输入可原样作为 decision 的 calc 字段保存。pass 只表示输入不等式成立。

{"action":"calc","details":{"type":"rail","availableMa":500,"reserveMa":50,"loads":[{"id":"MCU","ma":170},{"id":"LCD含背光","ma":200}]}}
可用电流取温升、输入限流和器件能力中最紧约束。例中剩余 80 mA。不同电压轨先按效率换算输入功率，再计算上一级电流。另查浪涌、瞬态和储能。

{"action":"calc","details":{"type":"ldo","vinMin":3.2,"vinMax":4.2,"outMin":3.23,"outMax":3.37,"dropPathV":0.05,"dropoutV":0.25,"loadMa":300,"gndMa":0.1,"ratedMa":500,"thetaJa":140,"ambientC":50,"limitC":115}}
输入最小值需扣路径压降、最大输出与压差，例中余量为 −0.47 V，必须改方案。损耗按最大输入与最小输出之差乘负载，加输入电压乘地脚电流。功率 W，热阻 °C/W，温度 °C。估算结温只适用于给定板和环境。另查稳态、启动、瞬态、输入上限、反向保护、最小有效电容与 ESR。

{"action":"calc","details":{"type":"i2c","vMax":3.3,"volMax":0.4,"iolMa":3,"riseNs":300,"busPf":100,"pulls":[{"ohm":2200,"tolPct":5}]}}
普通 RC 上拉，Rmin=(Vmax−VOLmax)/IOL，Rmax=tr/(0.8473×Cb)，公式用 SI，字段用 V、mA、ns、pF、Ω、%。例中允许约 967 到 3541 Ω。每条线计入同域所有并联电阻与容差。feasible 为假先减电容、调整速率或分段。电平转换两侧另算，查漏电和噪声，不能凭单个标称阻值过关。

## 四 分块接线

在同一原理图页按 pinmap 原样填脚键，先放好符号。模块只登记自己拥有的实体脚。共享网在各模块写同名，脚只出现一次。单脚网可以暂存，不能提交最终计划。修改重传同名完整模块。drop=true 和 module 删除该模块草稿，restart=true 用于有意重建当前页草稿，均不删除 EDA 器件。改动草稿使旧计划、布局验收失效。

{"action":"netdraft","details":{"doc":"当前页UUID","module":"入口","nets":{"VDD":["J1.1"],"GND":["J1.2"]}}}
{"action":"netdraft","details":{"doc":"当前页UUID","module":"旁路","nets":{"VDD":["C1.1"],"GND":["C1.2"]},"nc":{}}}

清掉 missing（未分配）、single（不足两端）、stale（已失效）才提交 netplan。传 doc、fromDraft=true 和 schematic 章节中的完整 lessons，不重复传 nets 或 nc。无连接脚用 nc 对象，键为脚、值为数据手册允许悬空的理由。小电路仍可直接 netplan。现有计划只覆盖当前页，多页先建立跨页端口清单，逐页另存核验记录，不能用一页通过代替全项目一致性。

## 五 合并与复查

worklist 列出模块和按网名推测的风险。先从原图查实际协议和缺漏，不能改名消提示。review 的 details 必填 checks 对象，含 requirements、wiring、footprints、layout、routing 五项本轮具体证据。另传 proofs 对象，键为每个决策 id，值含真实目标名、用何方法、读到什么、是否满足判据、尚未验证什么。示范 {"BUS1":"SCL 和 SDA 逐线核对，按示例输入算得 2090 至 2310 Ω 落在允许区间，待测上升时间"}。不得用示例替代工程数据。

先正向沿需求和电路检查到 PCB。下一轮反向从实物焊盘沿网表追到原理图和要求。追加轮次重点查最坏工况、结构边界和最后改动。每轮检查所有五项，独立举证，不能换句话重复。同一文档改变后重新验收。回执保留决策和末轮核查。自动检查覆盖已登记条目、启用层数、回读直线、过孔与预检参数，不能证明未登记风险不存在。发现违反硬约束先修好。无法核实的实际条件写明限制，禁止承诺生产通过。


电平裕量和时序预算用 calc 的 logic、timing，参数、问题记录和连续交付见 delivery。原始资料用 library 按 topic 或 term 找具体章节。

## 复查字段与板层数设置（0.75.6）

- review 的 details.checks 必须是对象，含五项非空字符串：requirements、wiring、footprints、layout、routing。details.proofs 必须是 {决策ID: "证据字符串"} 映射，不能是数组或嵌套对象；字符串需 >=10 字、提到决策目标、不能与判据相同。
- 设置中的“板层数”（layers）作为新板默认：begin 可传 layers 覆盖；process decision 省略 layers 时自动采用该值/begin 记录值。仍须登记 stackup、线宽、清距、板边、孔径与环宽。
- 每项工艺核验包含启用铜层数是否等于 process.layers；不符时先核对层数或重新 preview/apply。


## 电容/元件间距取消（0.75.8）

- audit46 不再因去耦/滤波/储能/信号电容到目标焊盘超过 3/4/8/5 mm 拒绝布局，也不因缺少 caps 字段报错；caps 可完全省略，若填写仅记录实测距离供参考。
- 布局评分移除 capacitors 项，百分比按剩余项目归一；元件摆位与相互距离由模型根据电路、回流与装配自行取舍。
