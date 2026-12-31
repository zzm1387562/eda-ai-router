# 目标验收表 · 0.88.1

#嘉立创EDA AI生态热身赛

[复现步骤及命令](TEST_CASES.md) · [Windows 构建与回归](https://github.com/zzm1387562/eda-ai-router/actions/runs/52999429310) · [演示视频](VIDEO.md)

| 目标 | 可观察的通过条件 | 证据 | 当前状态 |
| --- | --- | --- | --- |
| 网络优先级与拥塞处理 | 白名单以外的硬约束降级，越界目标报告未布通，8 网例子全部布通 | [A1–A4](tests/test_scheduler.py) | 离线通过 |
| 完整安装包 | 4 个平台入口和自检齐全，EEXT 与 MCP 均为 0.88.1，保留用户自定义注册 | [B1](competition/tests/platforms.cjs) | 已构建，隔离安装测试通过 |
| 多工程续画 | 三个同名模拟工程的任务标识隔离，切换模式不影响相邻工程，不允许跨图页写入 | [B2](competition/tests/parallel_test880.mjs) | 模拟通过 |
| 单件更改 | 原理图与 PCB 分步提交，核对引脚、网络和邻件。中断后拒绝重复提交 | [B3](competition/tests/change880.mjs) | 模拟通过，限兼容器件 |
| 库存管理 | 缺料提示准确，超领和重复提交失败，桌面库存只读 | [B4](competition/tests/stockTest880.mjs) · [C](competition/demo.mjs) | 临时数据库和合成表通过 |
| 原理图与 PCB | 参考最小系统、检查边界、避让与断点，复查固定两轮 | [B5–B6](competition/tests) | 模拟通过 |
| 平台与真实图纸 | 在真实平台完成连接，在工程副本验证续画、取消换件和断线恢复 | [D 组](TEST_CASES.md) | 待实机验证 |
| 电气与制造 | 逐脚复核额定值、封装与实物，确认制造及上板结果 | 需原厂资料、板厂检查和实物验证 | 未验证 |

视频使用命令输出回放与程序界面渲染，未展示真实账号或真实 EDA 窗口。项目未以软件检查代替硬件实测。
