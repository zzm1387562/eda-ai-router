> 新设计先按用户功能筛选器件。资料中附带的调试接口、按键、指示灯、测试点等默认不复制。详见 design762。

# 设计依据与适用条件

按工程决策分组的检索入口。先读两份以上相关原文，记录版本、图表、适用条件和局限。具体料号的引脚与极限值以对应版本原厂手册及勘误为准。遇到冲突先查适用范围，再看第三份权威资料。禁止将本索引当成本板的阅读记录。

## 1 任务拆分

把可预见流程拆成小步，每步给出输入、动作、可核结果。用失败样例查误判和回归。

[Anthropic · Workflows 与 prompt chaining](https://www.anthropic.com/research/building-effective-agents) · [OpenAI · Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices/)

## 2 可追溯验收

给要求分配 ID、对象、判据和验证方式，区分检查、计算和实测。借用方法，不宣称符合航天标准。

[NASA · Systems Engineering Handbook 附录](https://www.nasa.gov/reference/system-engineering-handbook-appendix/) · [ECSS-E-ST-10-02C Rev.1 §5.2.2](https://ecss.nl/wp-content/uploads/2018/02/ECSS-E-ST-10-02C-Rev.1%281February2018%29.pdf)

## 3 旁路

按器件电源脚及电流返回路径安排去耦，考虑互连寄生。数值和数量查具体器件。

[ADI MT-101 · Decoupling Techniques](https://www.analog.com/media/en/training-seminars/tutorials/MT-101.pdf) · [TI SCAA082A · 电源与布局](https://www.ti.com/lit/an/scaa082a/scaa082a.pdf)

## 4 开关电源

分别画开和关的电流路径，先压缩快速变化的环路，避免开关节点干扰反馈。

[ADI AN-136 · Hot Loop](https://www.analog.com/en/resources/app-notes/an-136.html) · [TI SNVA755 · 布局示例](https://www.ti.com/lit/an/snva755/snva755.pdf)

## 5 线性电源

低输入查压差，高输入查损耗。实际可用输出电容须满足稳定性条件。θJA 随测试板和散热条件而变。

[ADI · Low Dropout Regulators](https://www.analog.com/en/resources/analog-dialogue/articles/low-dropout-regulators.html) · [TI TLV755P · Electrical Characteristics / Application](https://www.ti.com/lit/ds/symlink/tlv755p.pdf) · [ADI AN-1099 · 直流偏压与电容](https://www.analog.com/en/resources/app-notes/an-1099.html) · [TI SPRA953D · 热参数](https://www.ti.com/lit/an/spra953d/spra953d.pdf)

## 6 充电与系统供电

单独核对输入限制、系统电流与充电分配、终止、反灌、温控。以下只示范有电源路径的器件，不能用于证明其他料号具备该功能。

[TI BQ24074 · Power Path](https://www.ti.com/lit/ds/symlink/bq24074.pdf) · [Microchip MCP73871 · System Load Sharing](https://ww1.microchip.com/downloads/en/DeviceDoc/MCP73871-Data-Sheet-20002090E.pdf)

## 7 I²C 上拉

普通无源 RC 总线按 30% 到 70% 上升时间和灌电流求上下限。不同速率、分段缓冲器和加速器另查。

[NXP UM10204 §7.1](https://www.nxp.com/docs/en/user-guide/UM10204.pdf) · [TI SLVA689 · Pull-up resistor calculation](https://www.ti.com/lit/an/slva689/slva689.pdf)

## 8 Type-C 角色

以仅受电的母座为例，分别检查两根 CC 和两个插头方向。可用输入电流看声明与协商。另核数据角色及启动下载路径。历史规范仅供原理索引，交付查适用修订。

[USB-IF Type-C R2.0 · 第 156 页](https://www.usb.org/sites/default/files/USB%20Type-C%20Spec%20R2.0%20-%20August%202019.pdf) · [TI SDAA284 · Type-C](https://www.ti.com/lit/an/sdaa284/sdaa284.pdf) · [ST AN5225 · Source / Sink](https://www.st.com/resource/en/application_note/an5225-usb-typec-and-power-delivery-technology-stmicroelectronics.pdf)

## 9 高速与参考面

按实际边沿、层、阻抗、换层和参考连续性检查回流。不同接口的间距与长度预算不能套用。

[TI SLLA414A §3.5](https://www.ti.com/lit/an/slla414a/slla414a.pdf) · [NXP AN14002 · RW61x，第 32 页](https://www.nxp.com/docs/en/application-note/AN14002.pdf) · [TI SPRAAR7J · High-Speed Interface Layout](https://www.ti.com/lit/an/spraar7j/spraar7j.pdf)

## 10 复位及电源特例

STM32F103C8T6 按 LQFP48 列逐脚核对。复位、电源与启动参考配套应用笔记，不推广到其他 MCU。

[ST DS5319 · Pinouts / NRST](https://www.st.com/resource/en/datasheet/stm32f103c8.pdf) · [ST AN2586 · Power supplies / Reset](https://www.st.com/resource/en/application_note/an2586-getting-started-with-stm32f10xxx-hardware-development-stmicroelectronics.pdf)

## 11 晶体

从指定晶体 CL、寄生和振荡器要求确定外部负载，另查驱动、增益和起振。

[ST AN2867 · Load capacitance / Gain margin](https://www.st.com/resource/en/application_note/an2867-oscillator-design-guide-for-stm8afals-and-stm32-microcontrollers-stmicroelectronics.pdf) · [Microchip · Crystal oscillator design](https://onlinedocs.microchip.com/oxy/GUID-51CE727C-126C-4670-A2BA-189781F25924-en-US-3/GUID-D7A604A2-7E1E-4334-B67C-7A6A669DE388.html)

## 12 模块天线

先分清板载天线模块、芯片射频口和外接天线。实际禁布、净空和匹配按具体模块图。

[Espressif ESP32-S3 · PCB layout](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/pcb-layout-design.html) · [Espressif ESP32-S3 · Schematic checklist](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html)

## 13 GNSS

贴片天线须核对地板条件和环境，不能照搬其他天线的全层挖空。检查馈线、干扰源以及有源天线偏置。

[u-blox UBX-15030289 · GNSS antennas](https://content.u-blox.com/sites/default/files/products/documents/GNSS-Antennas_AppNote_%28UBX-15030289%29.pdf) · [Quectel · GNSS Antenna Application Note](https://quectel.com/content/uploads/2024/04/Quectel_GNSS_Antenna_Application_Note_V1.0.pdf)

## 14 RS-485

按传输线拓扑、边沿、端点和偏置检查终端，不能给每个节点一律加终端。

[ADI AN-960 · Termination](https://www.analog.com/en/resources/app-notes/an-960.html) · [TI SLLA272D · Bus termination](https://www.ti.com/lit/an/slla272d/slla272d.pdf)

## 15 接口瞬态保护

核对 TVS 工作电压、钳位和寄生，紧靠入板处安排泄放路径，避免浪涌路径与敏感端共线。

[TI SLVA680A · ESD layout](https://www.ti.com/lit/an/slva680a/slva680a.pdf) · [ST AN5686 · ESD protection layout](https://www.st.com/resource/en/application_note/an5686-pcb-layout-tips-to-maximize-esd-protection-efficiency-stmicroelectronics.pdf)

## 16 制造窗口

板厂、层数、铜厚、孔型及公差共同决定规则。阻抗按实际叠层重算。第二家板厂只用于解释风险，限值以目标厂对应工艺为准。

[JLCPCB · PCB capabilities](https://jlcpcb.com/capabilities/pcb-capabilities/) · [Eurocircuits · PCB tolerances](https://www.eurocircuits.com/technical-guidelines/understanding-manufacturing-tolerances-on-a-pcb/tolerances-on-a-pcb/) · [JLCPCB · Impedance calculator](https://jlcpcb.com/pcb-impedance-calculator)

## 17 同步与层

原理图变更导入后回读 PCB，分开核对铜层启用、实际叠层和原理图一致性。

[嘉立创 EDA 专业版 · 导入变更](https://prodocs.lceda.cn/cn/pcb/design-import-changes-from-schematic/index.html) · [嘉立创 EDA 专业版 · 图层管理器](https://prodocs.lceda.cn/cn/pcb/tools-layer-manager/) · [KiCad 9 · PCB Editor / DRC](https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html)

## 18 检查与交付

分别执行原理图和 PCB 规则检查，并独立比对两边网表。其他 EDA 文档仅作流程交叉验证，不能据此构造嘉立创 API。

[嘉立创 EDA 专业版 · 原理图 DRC](https://prodocs.lceda.cn/cn/schematic/design-check-drc/) · [嘉立创 EDA 专业版 · PCB DRC](https://prodocs.lceda.cn/cn/pcb/design-check-drc/) · [KiCad 9 · Schematic parity](https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html)

## 19 装配

对照 BOM、器件位置、面别、极性标志及装配预览。封装旋转基准按目标厂约定。

[Eurocircuits · BOM / CPL](https://www.eurocircuits.com/technical-guidelines/pcb-assembly-guidelines/bom-cpl-data/) · [JLCPCB · Assembly FAQs Part 2](https://jlcpcb.com/help/article/pcb-assembly-faqs-part-2)

## 20 逻辑电平与跨域

分别核对两个方向、供电极限、温度和驱动电流。用保证值比较 VOH 与 VIH、VIL 与 VOL。另查过压容限、开漏上拉、断电引脚和反灌。

[TI SCEA021A · 电平转换](https://www.ti.com/lit/an/scea021a/scea021a.pdf) · [TI SZZA036C · 逻辑保证条件](https://www.ti.com/lit/an/szza036c/szza036c.pdf)

## 21 SPI 模式与多从机

逐端确认 CPOL、CPHA、位序、字长、使能电平和片选间隔。核对各从机未选时总线是否高阻，不能根据 MOSI 等名称推断方向。

[Microchip · SPI Transfer Modes](https://onlinedocs.microchip.com/oxy/GUID-DE09DA5A-1CBB-49A8-9DA0-B2EB94E57E56-en-US-11/GUID-67490DA2-F73A-42D5-889A-2AF016ADDFE3.html) · [ADI · Introduction to SPI Interface](https://www.analog.com/en/resources/analog-dialogue/articles/2018/08/13/15/31/introduction-to-spi-interface.html)

## 22 同步接口时序预算

把发射、传输和采样时间换到同一时间原点。用最迟数据有效与最早采样算建立裕量，用下一次最早变化与最晚采样算保持裕量。双向分别计算。

[ADI · 数字接口时序策略](https://www.analog.com/en/resources/analog-dialogue/articles/design-reliable-digital-interfaces.html) · [TI · SPI communications timing](https://www.ti.com/video/6246789954001)

## 23 CAN 物理层

按收发器和线缆检查差分端接位置、支线、传播延迟、接地与共模范围。器件示例不代表所有 CAN FD 工作点。

[TI SLLA270 · 物理层](https://www.ti.com/lit/an/slla270/slla270.pdf) · [NXP AN00020 · 高速收发器](https://www.nxp.com/docs/en/application-note/AN00020.pdf)

## 24 以太网 PHY

分开检查 MAC 侧时钟时序和 MDI 侧的磁性器件、差分阻抗、隔离边界、连接器屏蔽及回流。核对 PHY 绑带电平和启动采样。

[TI SNLA387 · PHY 布局清单](https://www.ti.com/lit/an/snla387/snla387.pdf) · [Microchip AN 18.6 · 物理层布局](https://ww1.microchip.com/downloads/en/appnotes/en562748.pdf)

## 25 DDR 与外部存储

按具体控制器、内存代际和芯片数量确定拓扑。分别预算字节组、DQS、命令地址以及参考时钟的传播时间，计入封装。无真实约束和仿真结果不得宣称时序闭合。

[TI SPRACU1A · AM64x/AM243x](https://www.ti.com/lit/an/spracu1a/spracu1a.pdf) · [NXP AN2582 · DDR 设计考虑](https://www.nxp.com/docs/en/application-note/AN2582.pdf)

## 26 SAR ADC 采样

在实际采样窗口核算源阻抗、驱动器、外部 RC 与采样瞬态，按精度预算确认建立误差。高阻传感器和多通道切换要核对最坏阶跃。

[TI SBAA256B · 直接驱动 SAR](https://www.ti.com/lit/an/sbaa256b/sbaa256b.pdf) · [ADI · 前端驱动与滤波器](https://www.analog.com/en/resources/analog-dialogue/articles/front-end-amp-and-rc-filter-design.html)

## 27 电容触摸与外壳

按自容或互容结构检查电极、面板厚度、空气隙、周边铜及走线耦合。用带壳、湿手和充电噪声工况实测，不能把一个触摸芯片的尺寸照搬到另一个。

[Microchip AN2934 · 电极与覆盖层](https://ww1.microchip.com/downloads/en/Appnotes/Capacitive-Touch-Sensor-Design-Guide-DS00002934-B.pdf) · [TI CapTIvate · 布局与灵敏度](https://software-dl.ti.com/msp430/msp430_public_sw/mcu/msp430/CapTIvate_Design_Center/latest/exports/docs/users_guide/html/CapTIvate_Technology_Guide_html/markdown/ch_design_guide.html)

## 28 气压和温湿度传感器

分开核查压力通道和温湿度感测区。按实际器件防焊剂污染和机械应力，并核对壳体通风、主控自热、响应时间与防水结构的影响。具体开孔取厂家图纸。

[Bosch BMP390 · 安装与器件限制](https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp390-ds002.pdf) · [Sensirion · 温湿度设计指南](https://sensirion.com/media/documents/FC5BED84/662B494D/Sensirion_Humidity_Temperature_Design_Guide.pdf)

## 29 裸露焊盘与散热

按实际封装图核对裸焊盘电气归属、散热过孔、焊盘开窗、钢网分区及装配厂填孔能力。热路径与焊接空洞风险共同评估。

[TI SLOA120 · PowerPAD](https://www.ti.com/lit/an/sloa120/sloa120.pdf) · [ADI AN-772 · LFCSP 制造](https://www.analog.com/en/resources/app-notes/an-772.html)

## 30 FPC 与显示接口

先确认配合件系列、间距、接点面、插入基准、锁扣和补强厚度。几何匹配不代表屏幕脚序正确，必须再查屏规格。两个产品仅为不同结构示例。

[Molex AS-504740-001-001](https://www.molex.com/content/dam/molex/molex-dot-com/products/automated/en-us/applicationspecificationspdf/504/504740/AS-504740-001-001.pdf) · [Molex 2250190000-AS-EN](https://www.molex.com/content/dam/molex/molex-dot-com/products/automated/en-us/productspecificationpdf/225/225019/2250190000-AS-EN.pdf)

## 31 多路电源时序

列出各电源的上下电次序、爬坡和关断窗口。查电源良好信号、使能阈值、复位释放和异常掉电。不能把延时典型值用作最坏保证。

[TI SLYT598 · FPGA 供电](https://www.ti.com/lit/an/slyt598/slyt598.pdf) · [ADI · 电源时序](https://www.analog.com/en/resources/analog-dialogue/articles/complex-power-supply-sequencing.html)

## 32 USB 烧录路径

对 STM32 系列先用具体型号和 ROM 版本核对支持的接口、入口和时钟，再对照 DFU 协议。DFU 协议存在不等于任一芯片出厂支持 USB 下载。

[ST AN2606 · 启动接口矩阵](https://www.st.com/resource/en/application_note/an2606-introduction-to-system-memory-boot-mode-stmicroelectronics.pdf) · [ST AN3156 · DFU 协议](https://www.st.com/resource/en/application_note/an3156-usb-dfu-protocol-used-in-the-stm32-bootloader-stmicroelectronics.pdf)

## 33 测试点与工装

按网名、测试阶段、参考地和夹具方向建立测试点清单。核实探针可达性、器件高度、定位与工装复用要求，实物验证前保留限制说明。

[Altium · Testpoints](https://www.altium.com/documentation/altium-designer/pcb/adding-testpoints) · [Keysight · Fixture Reusability](https://www.keysight.com/zz/en/assets/3122-1472/application-notes/Fixture-Reusability-Consideration-From-In-line-to-Offline.pdf)

## 34 改版与基线

记录原始板号和文档版本。要求、器件、网络、工艺或布局改动需关联影响范围与复测结果。借鉴配置管理方法，不表示获得认证。

[NASA · 6.5 配置管理](https://www.nasa.gov/reference/6-5-configuration-management/) · [ECSS-M-ST-40C · 变更控制](https://ecss.nl/wp-content/uploads/standards/ecss-m/ECSS-M-ST-40C_Rev.16March2009.pdf)

## 35 本机端口与服务身份

区分连接拒绝、被占用和响应慢。只在回环地址的限定候选范围内选择。先核实服务再发布地址，避免占用其他程序的监听。

[Node.js 24 · Net](https://nodejs.org/download/release/v24.22.1/docs/api/net.html) · [Node.js 24 · HTTP](https://nodejs.org/docs/latest-v24.x/api/http.html) · [Microsoft · Windows 动态端口](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/default-dynamic-port-range-tcpip-chang)

## 36 暂态故障与重试

限制等待时长，退避加入抖动，先检查真实结果。只读的在线探测允许重试，写入结果不确定时不能重发。

[Microsoft Azure · 暂态故障](https://learn.microsoft.com/en-us/azure/architecture/best-practices/transient-faults) · [AWS Builders’ Library · 超时与重试](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)

## 37 进程和互斥

后台服务需要独立健康回读和退出记录。并发启动通过有期限的互斥记录合并。锁等待和服务就绪时间分开处理。

[Node.js · 子进程](https://nodejs.org/api/child_process.html) · [SQLite · busy timeout](https://sqlite.org/c3ref/busy_timeout.html)

## 38 会话和任务恢复

协议会话和工程任务分开核对。HTTP 会话失效后由客户端重新初始化，插件回执只在当前会话使用，恢复任务仍需原工程和写锁校验。

[MCP 2025-03-26 · 传输](https://modelcontextprotocol.io/specification/2025-03-26/basic/transports) · [MCP 2024-11-05 · 生命周期](https://modelcontextprotocol.io/specification/2024-11-05/basic/lifecycle)
