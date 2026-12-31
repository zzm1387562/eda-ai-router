# 可运行测试案例

所有命令在仓库根目录执行。Python 组使用 Python 3.13。Windows 组需先完成[源码构建](INSTALL.md)，使用包内 Node.js，测试使用独立临时目录，不需要真实账号。

## A 组 · Python 调度器

安装依赖后即可分别复现。

```sh
python -m pip install -r requirements.txt
```

| 案例 | 命令 | 输入及预期结果 |
| --- | --- | --- |
| A1 通道争用 | `python -m pytest -q tests/test_scheduler.py::test_hard_net_outranks_low_net_on_same_channel` | 10 × 3 栅格，硬约束网与低优先级网争用通道。两条网络都得到路径，未布通 0，显示 1 passed |
| A2 越界保护 | `python -m pytest -q tests/test_scheduler.py::test_offboard_target_counts_as_unrouted` | 4 × 4 板上的终点设为 (99, 99)。未布通 1，总代价至少 1000，显示 1 passed |
| A3 约束降级 | `python -m pytest -q tests/test_scheduler.py::test_hard_claim_outside_whitelist_is_rejected` | 声称硬约束且理由不在白名单，降为普通信号并记录 rejected，显示 1 passed |
| A4 调度演示 | `python -m router.demo` | 8 条网络，输出 routed、代价 293、未布通 0，WISHFUL 降级为 SIGNAL |

## B 组 · 插件功能

在 Windows x64 安装 Python 3.13，确认系统带有 .NET Framework 4.x 的 C# 编译器及 WPF。运行一次 `python competition/build.py`。每项命令成功时末行均为 `OK` 加对应分组名。异常时命令返回非零退出码。

| 案例 | 命令 | 验收条件 |
| --- | --- | --- |
| B1 四平台安装与升级 | `python competition/check.py install` | 核对 4 个入口、扩展和 MCP 版本，验证 WorkBuddy 备份、模拟 DeepSeek 注册、豆包固定目录、旧版标准注册升级及自定义项保护 |
| B2 续画和工程隔离 | `python competition/check.py parallel` | 模拟同名工程，跨页写入及错误绑定被拒绝。重连不影响另一个工程，受限任务禁止新建页面 |
| B3 单件替换 | `python competition/check.py swap` | 模拟选中元件、输入型号、自动寻找、拒绝不匹配候选。两端回读两轮。第二端失败或回执丢失后禁止重放 |
| B4 库存与异常 | `python competition/check.py inventory` | 公开初始库存为空。合成表开启后有 2 个可用编号，拒绝整批超领、重复确认和过期预览，原表字节保持一致 |
| B5 原理图 | `python competition/check.py schematic` | 覆盖近邻连接、跨区、镜像、标签与重试，检查计划和回读 |
| B6 PCB | `python competition/check.py pcb` | 检查越界、方向冲突、断点和工程限制，验收运行两轮 |
| B7 桌宠 | `python competition/check.py pet` | 测试按钮并发、平台绑定、设置和断开恢复。平台调用由离线进程替身提供 |

完整回归用 `python competition/check.py`，预期末行 `OK all`。集成模拟通过不代表真实账号或真实 PCB 已验收。

## C 组 · 交互演示

完成 B 组构建后，在 PowerShell 运行下列命令。

```powershell
& ".\competition\build\AI布线助手-0.88.1\bridge\runtime\node.exe" competition/demo.mjs
```

逐行输入 `in 8`、`bom 10`、`out 9`、`out 3`、`repeat`、`stock`、`exit`。演示使用临时 SQLite 和虚构物料，自动确认演示账本的有效预览。预期缺料 2 件，超领失败后仍为 8 件，正常出库后为 5 件，重复确认被拒绝，最终余量仍为 5 件。

## D 组 · 实机复核

按 [安装指南](INSTALL.md) 配置真实平台。仅在已保存的工程副本进行。打开两个工程，分别绑定桌宠，检查同名窗口的标识。对 A 续画，核对 B 未变化、A 未增加图页。点选一颗芯片并检查换型预览，未确认前取消，原理图和 PCB 应均保持原状。断开编辑器后再连接，先核对断点和连接回执。记录客户端、扩展版本、操作录像、结果和问题。此项待真实环境验证。
