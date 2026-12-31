# AI 布线助手 · 0.88.1

#嘉立创EDA AI生态热身赛

面向嘉立创 EDA 专业版的桌面助手。当两个相同名称的工程同时打开时，助手用工程标识、窗口和工作区绑定操作目标。用户可以在原页续画，查库存，或预览同一位号在原理图与 PCB 上的单件替换。

**[下载 Windows x64 完整安装包](https://github.com/zzm1387562/eda-ai-router/releases/tag/v0.88.1)** · [安装与升级](INSTALL.md) · [目标验收表](ACCEPTANCE.md) · [可运行案例](TEST_CASES.md) · [96 秒离线演示](VIDEO.md) · [版本记录](competition/CHANGELOG.md)

## 第一次使用

1. 在发行页的 Assets 下载 **EDA-AI-Router-v0.88.1-contest-win-x64.zip** 并全部解压。GitHub 自动提供的 Source code 压缩包用于开发。
2. 运行目标平台的安装入口。可选 Codex、WorkBuddy、DeepSeek Harness、豆包电脑版。部分平台首次需要在客户端确认添加和启用。
3. 在 EDA 扩展管理器导入同包的 **AI布线助手.eext**。重新打开平台与 EDA，运行 **连接自检.cmd**。安装包、MCP 连接器、EDA 扩展都应显示 **0.88.1**。
4. 用工程副本试验。选择“连接已打开的工程”，核实工程编号与平台，再选“继续画图”。需要改原件时单独进入“续画 · 单件更改”。

## 可以做什么

| 场景 | 使用方式 | 边界 |
| --- | --- | --- |
| 画新板 | 可开启开画前详询，原理图优先参考匹配的原生最小系统 | 参考设计和器件参数须结合原厂资料复核 |
| 续画与多开 | 用目标桌宠切换平台、重连、检查或续画 | 受保护的续画保留原件和图页，窗口不匹配时停止 |
| 单件换型 | 点选器件或输入位号，可填型号、C 编号，也可留空查找同型号候选 | 仅支持同符号、同封装、逐脚兼容的器件。预览后需要备份并确认 |
| 库存与 BOM | 查询、核号、缺料比对、预览入库或领用 | 公开版默认空库。库存变更独立记账，画图不扣库 |
| 检查与恢复 | 记录断点，回读图纸，固定两轮复查 | 两端写入无法原子提交。回执丢失先回读，禁止盲目重放 |

下面两张图来自桌宠程序的离屏渲染，工程名和进度均为示例。

![多工程窗口示例](docs/demo/projects.png)
![单件更改预览](docs/demo/change.png)

## 快速复现

仓库根目录用 Python 3.13 运行离线调度器，不需要 EDA 或 AI 账号。

```sh
python -m pip install -r requirements.txt
python -m pytest -q tests
python -m router.demo
```

预期为 12 项测试通过。40 × 24 栅格案例共 8 条网络，代价 293，拥塞和未布通数均为 0。这里验证的是独立调度器。完整插件另有 Windows 测试。

```powershell
python competition/build.py
python competition/check.py
```

[查看公开分支的 Windows 验证记录](https://github.com/zzm1387562/eda-ai-router/actions/runs/52999429310)。集成测试执行真实连接器和扩展程序，编辑器、客户端注册及部分器件库通过模拟接口提供。实机绘图、实际平台登录、物理电气兼容性及制板效果需要另行验证。

## 源码与版本

| 目录 | 内容 |
| --- | --- |
| [competition/eda](competition/eda) | 当前扩展的可执行 JavaScript、设置页、规范章节和模板。main.js 为整理后的打包脚本，未恢复完整的原始 TypeScript 工程 |
| [competition/bridge](competition/bridge) | MCP、工作区隔离、续画、元件核验、库存读写、连接恢复 |
| [competition/pet-src](competition/pet-src) | Windows 桌宠 C# 源码 |
| [competition/installer](competition/installer) | 四个平台的安装和连接自检，附库存对话管理说明 |
| [competition/tests](competition/tests) | 离线模拟、故障注入、历史对比和安装升级测试 |
| [router](router) · [tests](tests) | 独立 Python 调度器及单元测试 |
| [docs/history](docs/history) · [extension](extension) · [tools](tools) | 历史扩展、早期开发树和巡检工具。当前参赛构建入口为 [competition/build.py](competition/build.py) |

[每日巡检](STATUS.md)仅反映调度器。历史变更与开发过程见 [提交记录](https://github.com/zzm1387562/eda-ai-router/commits/main/) 和 [设计决策](docs/adr)。原有提交时间和内容保留。参赛版整理及测试由 Codex 协助完成。

## 数据与许可

公开构建生成空库存，不包含作者的工作簿、私人快照、真实订单或平台密钥。开启本地读取前请了解哪些查询结果会发给所连接的 AI 平台。请勿提交个人账本、配置、连接地址或工程资料。详见 [库存管理](competition/installer/元件库存-AI管理.md)。

项目许可见 [LICENSE](LICENSE)。扩展和第三方组件另有随附许可，见 [扩展许可](competition/eda/LICENSE)、[ws 许可](competition/vendor/ws/LICENSE) 和发行包中的 Node.js 许可。
