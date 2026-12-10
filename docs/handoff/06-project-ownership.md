# 任务 06：工程归属与删除保护

## 目标

AI 不能乱建工程、不能碰用户手画的板子、不能乱删东西。

## 现状

### 工程归属

`index.html:1201–1227`

```javascript
bindConversationToProject(uuid, name, source)
// source: 'ai' 插件建的，'user' 用户自己建的
// 旧数据没有 source 字段，按 'ai' 认（那时候只有 AI 建的才记录）

projectSource(uuid)  // 返回 'ai' | 'user' | 'unknown'
```

每轮 `runAgent` 开头同步一次（`index.html:1983 snapshotEnv`）：

```javascript
if (env.currentProject && env.currentProject.uuid !== currentConv()?.projectUuid) {
  bindConversationToProject(env.currentProject.uuid, env.currentProject.name);
  env.boundProject = env.currentProject.uuid;
}
```

`env.foreignProject`：当前打开的是 `user` 的工程时为 true。

### 三道闸

**闸一：用户工程只读**（`runAgent` 内）

```javascript
if (lastEnv.foreignProject) {
  const WRITE_ACTIONS = ['__place','__placeAll','__move','__delete','__clean','__deletePage','__newPage'];
  const allowed = /改这个|帮我改|在这个工程里|可以改|动手|往里加|补几个|加几个|修改/.test(userText);
  if (WRITE_ACTIONS.includes(method) && !allowed) 拒绝
}
```

**闸二：删除前必须确认工作模式**（`workMode`）

```javascript
workMode === null       → 拒绝，提示先 __ask
workMode === 'continue' → 拒绝，补充模式不许删
workMode === 'new'      → 放行
```

**闸三：建页门槛**

```javascript
if (已有页 && 当前页图元 < 15) 拒绝建页
```

## 三个问题

**一、`getAllProjectsUuid()` 没被用起来。**

0.53 版发现这个接口存在（`dmt_Project.getAllProjectsUuid`），能列出工程，但代码里没接。

现状：工程列表全靠 `localStorage['eda-ai-router.projects']` 本地记录。

后果：清缓存、换机器，列表就空了。而 EDA 那边工程还在。

改进：

```javascript
const uuids = await rpc('eda.dmt_Project.getAllProjectsUuid', []);
// 再逐个 getProjectInfo(uuid) 拿名字
// 和本地记录合并，本地记录用于区分 ai/user
```

注意：**没打开工程时这个接口返回 `[]`**，不是错误，是没上下文。要区分「空」和「失败」。

**二、`user` 工程的判定完全靠本地记录，不可靠。**

EDA 的工程数据里没有「谁创建的」字段。如果本地记录丢了，一个 AI 建的工程会被当成 `user`（只读）。

这是保守的选择，但会让 AI 建过的板子突然动不了。

缓解：右键菜单有「这是我自己的工程」，把误记的退回去（`index.html:1476 markAsMine`）。但没有反向操作——不能把一个工程标记成 `ai`。

**三、闸一的放行词容易被误触发。**

```javascript
/改这个|帮我改|在这个工程里|可以改|动手|往里加|补几个|加几个|修改/
```

用户在聊别的板子时顺口说一句「这个改一下」，就会放行对当前工程的所有写操作。

更稳的做法：放行需要显式指向当前工程，或者一次放行只管一轮。

## 验收标准

- [ ] 重启 EDA 后，`getAllProjectsUuid` 能列出工程，与 EDA 工程列表一致
- [ ] 本地记录丢了，仍能通过上面那个接口找回工程
- [ ] 用户手建的工程，AI 尝试 `__placeAll` 被拒绝且提示清晰
- [ ] 说「帮我改这个工程」后放行，且只放行这一轮
- [ ] 删除类动作在 `workMode` 为 null 或 `continue` 时全部被拦

## 相关代码

| 位置 | 内容 |
|---|---|
| `index.html:1201` | `bindConversationToProject` |
| `index.html:1220` | `projectSource` |
| `index.html:1983` | `snapshotEnv`，含 `foreignProject` 判定 |
| `index.html:2047` | `envBlock`，把环境拼成提示词 |
| `index.html:1476` | `markAsMine` |
| `runAgent` 内 | 三道闸的具体位置，搜 `DELETE_ACTIONS` / `foreignProject` |

## 注意

**绑定不可撤销。** 一旦 `bindConversationToProject` 写进去，`source` 就不会再改（`inherited = old.source || ...`）。这是有意的——同一段对话不能来回换归属。

**「继续」的兜底。** 用户说「继续」但 EDA 没开工程时，代码会把 `createProject` 改成 `openProject` 最近那个 AI 建的工程（`runAgent` 内，搜 `continueHint`）。这条逻辑依赖 `lastEnv.aiProjects[0]`，那个数组按 `createdAt` 倒序。
