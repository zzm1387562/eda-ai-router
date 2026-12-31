# 安装和复现 · 0.88.1

## 下载和升级

Windows x64，嘉立创 EDA 专业版，扩展声明的引擎范围为 `^3.2.0`。准备一个支持相应接入方式、已登录的 AI 客户端。真实 AI 调用可能产生额度消耗。

1. 保存图纸、工程副本和断点。待未决写入全部核实，再关闭旧服务。保留原安装包和客户端配置备份。
2. 打开 [0.88.1 发行页](https://github.com/zzm1387562/eda-ai-router/releases/tag/v0.88.1) 下载完整 ZIP 与 SHA256SUMS.txt。用下面命令核对哈希再全部解压。
3. 选择需要的平台，分别执行入口。安装可能注册当前用户的登录启动项和桌宠看门狗。自定义同名连接器冲突时保留原配置，先核实实际路径。
4. 在嘉立创 EDA 扩展管理器导入同一目录的 `AI布线助手.eext`。替换旧扩展后，完全退出并重新打开客户端与 EDA。旧进程仍占用时先保存工作，再注销并重新登录 Windows。
5. 运行 `连接自检.cmd`。在目标平台新对话调用 `eda_connect` 和 `eda_connection`。核对 version、connectorVersion、extensionVersion 都是 0.88.1，且 matched 为 true。只导入 EEXT 不会升级客户端配置。自检成功后仍要核对目标平台。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\EDA-AI-Router-v0.88.1-contest-win-x64.zip
```

| 客户端 | 入口 | 首次操作 |
| --- | --- | --- |
| Codex | 安装到 Codex.cmd | 自动注册或升级可识别的标准配置，重新打开客户端 |
| WorkBuddy | 安装到 WorkBuddy.cmd | 备份并合并现有 MCP 配置，重启并启用 jlceda-competition |
| DeepSeek Harness | 安装到 DeepSeek.cmd | 插件管理中添加脚本给出的本地目录并启用 |
| 豆包电脑版 | 安装到豆包.cmd | 首次按提示建立本地 STDIO 连接器。以后使用固定路径更新 |

[详细使用说明](competition/installer/使用说明.md)包括多开、续画和中断恢复。回退前核实原理图与 PCB 是否处于一致状态，再恢复原平台配置和匹配的扩展。

## 从源码构建

使用 Windows x64、Python 3.13 和带 C# 编译器及 WPF 程序集的 .NET Framework 4.x。在仓库根目录执行。

```powershell
python -m pip install -r requirements.txt
python competition/build.py
python competition/check.py
```

首次构建会从本仓库 v0.75.36 下载既有资源包，校验整包 SHA-256 后只取 Node.js、许可和复用图片。新增动画、C#、扩展和连接器都来自当前源码。构建不会执行旧安装器。若已下载完整旧包，可用以下命令离线构建。

```powershell
python competition/build.py --base .\AI-Router_v0.75.36-full-setup.zip
```

输出位于 `competition/build/`，包括 ZIP、SHA256SUMS.txt、解压目录和程序预览图。打包目录会在重新构建时更新，请勿在其中保存自己的工程。测试使用临时用户目录和模拟编辑器，无需更改真实客户端配置。
