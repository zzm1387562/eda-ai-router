## 嘉立创 EDA 专业版命令行速查

**先确认运行环境。** 本机 `lceda-pro.exe` 的静态帮助版本为 `4.1.100.53085c8e`。国内版使用 `lceda-pro`，国际版使用 `easyeda-pro`。命令中的 `<…>` 需用真实值替换，方括号表示可选部分。表格列的是调用格式，不能把整表当脚本执行。

| 要做的事 | 命令格式 | 读写范围和注意事项 |
| --- | --- | --- |
| 列出本机命令和版本 | `lceda-pro --help` | 首先核实本机版本 |
| 搜索命令 | `lceda-pro --search <英文关键词>` | 例如 `session`、`doc` |
| 查一个子命令 | `lceda-pro <命令及子命令> --help` | 如 `lceda-pro session close --help` |
| 查命令组 | `lceda-pro session --help`、`lceda-pro doc --help` | 只显示用法 |
| 查看本地桥接状态 | `lceda-pro doctor` | 会探测本地端点，不用于纯离线查表 |
| 激活窗口 | `lceda-pro activate [--new-window true]` | 默认聚焦已有窗口，可选新窗口 |
| 打开工程或空编辑器 | `lceda-pro open [--path "<工程路径>"] [--headless true]` | 记录返回的会话 ID。支持 .eprj、.eprj2、.eprj3、.elib。隐藏窗口仍能写工程，.eprj3 与磁盘可能双向同步 |
| 枚举会话 | `lceda-pro session list` | 核实来源、标题、路径和 ID。不要默认取第一条 |
| 结束会话 | `lceda-pro session close --session <ID> [--destroy]` | 仅处理自己创建且已经核实保存的会话。CLI 打开的可见窗口默认可能保留，`--destroy` 也关窗口。用户窗口的行为不同 |
| 强制终止 | `lceda-pro session abort --session <ID>` | 会丢失未保存修改。仅限已获授权、正常关闭失败的目标 |
| 列出会话扩展 | `lceda-pro functions --session <ID>` | 扩展列表取决于当前会话 |
| 调用脚本或扩展 | `lceda-pro invoke --session <ID> …` | 权限和读写取决于代码，具体选项见下表 |
| 查编辑器接口 | `lceda-pro doc api [--class-name <类或枚举> [--method-name <方法>]]` | 无参数列类，指定类列方法，指定方法查签名 |
| 查扩展动态接口 | `lceda-pro doc external --session <ID> [--class-name <分组> [--method-name <接口>]]` | 只对该会话中已加载的扩展有意义 |
| 查文件格式 | `lceda-pro doc format [--class-name <类型>]` | 如 `TMSchComponent`、`EStrokeStyle`，与扩展方法分开查 |
| 正常停止服务 | `lceda-pro stop` | 影响整个服务。不能用作普通任务收尾 |
| 查 MCP 配置 | `lceda-pro --mcp --help` | 仅显示帮助 |
| 启动标准输入输出服务 | `lceda-pro --mcp stdio` | 由本地客户端拉起，不在查文档时运行 |
| 启动 HTTP 服务 | `lceda-pro --mcp http --host 127.0.0.1 --port 3030 --token <令牌> [--cors <来源>]` | 默认地址为本机，端口 3030。只允许受信来源。令牌不要写入文档、对话或项目 |

### invoke 的全部本机选项

| 选项 | 用法 |
| --- | --- |
| `--session <ID>` | 必填。来自目标窗口的字符串 ID 或正整数 |
| `--code "<代码>"` | 一小段异步函数体，可用 `await` 和 `return` |
| `--code-file "<路径>"` | 从文件读代码，`-` 表示标准输入。与 `--code` 二选一，长脚本用文件 |
| `--fn <函数名>` | 调用已注册的函数，默认 `run` |
| `--ext-uuid <扩展ID>` | 指定注册函数所属扩展。独立脚本通常省略。不能将其当成受限沙箱 |
| `--args '<JSON对象>'` | 传一个对象，脚本通过 `__CLI__.args` 读取。不要传数组或把口令写进代码 |
| `--timeout <毫秒>` | 1 至 86400000，默认 60000。超时后代码可能仍在运行，先检查结果再决定是否重试 |

只读示例使用 PowerShell。以下 `invoke` 要求已有目标会话。`--help` 与直接执行一条命令的作用不同。PowerShell 抓不到帮助文本时可用 `lceda-pro --help | Out-String`。

```powershell
lceda-pro doc api --class-name PCB_PrimitiveRegion
lceda-pro doc api --class-name PCB_PrimitiveRegion --method-name delete
lceda-pro doc api --class-name EPCB_PrimitiveRegionRuleType
lceda-pro doc format --class-name TMSchComponent
$sessionId = '<已核对的会话 ID>'
lceda-pro invoke --session $sessionId --code 'return await eda.dmt_SelectControl.getCurrentDocumentInfo()'
```

通用文件调用格式为 `lceda-pro invoke --session <ID> --code-file "<脚本路径>" --args '<JSON对象>' --timeout 60000`。已有扩展函数用 `lceda-pro invoke --session <ID> --ext-uuid <扩展ID> --fn <函数名> --args '<JSON对象>'`。`ok:true` 仅表示调用正常返回，还要检查 `value`、目标 ID、实际图元和诊断结果。写入超时或回执不明确时不要重复写入。

### 官网列出、本机 4.1.100 总帮助未列出的命令

以下来自[官方命令行客户端指南](https://prodocs.lceda.cn/cn/api/guide/cli.html)。先用目标版本的 `--help` 确认。不要假定任意 4.1.x 客户端都有这三项。

| 命令格式 | 作用及边界 |
| --- | --- |
| `lceda-pro mode query` | 查询当前模式 |
| `lceda-pro mode switch --target <模式>` | 目标可为 `offline` 或 `half_offline`。全局变更会保留，不能用它切换在线模式 |
| `lceda-pro format validate --file "<文件>" [--lenient] [--no-schema] [--max-problems <条数>] [--fail-on-problem]` | 校验设计源文件。`--lenient` 降低缺失必填字段的级别，`--no-schema` 跳过逐条结构校验，`--max-problems` 限制报告数量，`--fail-on-problem` 让有问题时返回失败。宽松模式不能替代严格验收 |

**查不到时的顺序**　查本机 `--help` → 查 `doc api` 或 `doc format` → 核实本版本类型和参数 → 查助手的可用入口。`eda_design`、`eda_api_list`、`eda_call` 和 `eda_handbook` 是 AI 布线助手工具名，不能直接粘贴到 PowerShell。助手的写入限制仍然有效。官方也提供[面向 AI 的 CLI 说明](https://prodocs.lceda.cn/docs/cli-for-ai.md)和[扩展 API 参考](https://prodocs.lceda.cn/cn/api/reference/pro-api.html)。
