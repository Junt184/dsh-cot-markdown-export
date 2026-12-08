<div align="right"><img src="icon.svg" width="72" height="72" alt="思维链导出插件图标"></div>

# 思维链导出 · dsh-cot-markdown-export

一个 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 插件：**右键任意会话 → 「导出思维链」→ 浏览器立刻下载一个保留模型思考过程的 Markdown 文件。**

DSH 内置的「复制会话为 Markdown」会**省略** reasoning（思考）块；这个插件补上的正是这一块：它把用户消息、每一段思考、助手回复、每次工具调用与工具结果按时间顺序拼成一份可归档、可喂给别的模型的转录稿。

- **一键导出**：侧边栏会话行右键菜单里多出「导出思维链」（行尾 `…` 按钮里也有）。
- **保留思维链**：reasoning 原文逐字收录，永不截断。
- **不出本机**：Host 直接读会话日志渲染，不发起模型请求，不写任何会话事件。
- **不卡页面**：先 `HEAD` 预检，再把 `GET` 交给浏览器下载管理器，Markdown 不进页面内存。
- **Markdown 安全**：围栏自动加长 / 未闭合围栏自动补齐 / 正文里的 `<details>` 转义，折叠区不会互相打断。

导出效果见 [`examples/sample.md`](examples/sample.md)。

## 安装

需要 DSH 的 Web bundle（提供 `connection`、`sessionQuery` 服务）与浏览器界面。

### 方式一：插件管理器（本地目录）

1. 克隆本仓库：

   ```sh
   git clone https://github.com/Junt184/dsh-cot-markdown-export.git
   ```

2. 在 DSH 里打开 **Plugins → Add plugin**，选择刚克隆的目录（含 `package.json` 的那一层）。
   也可以让 agent 调用工具 `plugin_manager`，`action: install_bundle`，`target` 填该目录绝对路径。

3. **重启 DSH**（Host 半边在启动时导入），随后**刷新页面**（浏览器半边按需加载）。

### 方式二：手动写进 profile patch

已安装的插件会作为 bundle 出现在 profile 的 `dsh.profile.bundles` 中；等价的做法是把它放进 profile 的依赖并从 bundle 列表启用。手工修改 profile 前建议先备份。

## 用法

侧边栏会话行上**右键**（或悬停后点行尾 `…`）→ **导出思维链**。

- 成功：弹出「正在下载 cot-&lt;标题&gt;-&lt;会话ID前8位&gt;.md」，浏览器开始下载。
- 失败会区分原因：会话不存在 / 无权限 / 读取日志失败。

## 导出的文件结构

```
# <会话标题>
- **会话** / **创建时间** / **工作目录** / **Agent 预设** / **事件数** / **导出时间**
> 一行说明

## 第 N 轮
### 第 N 步
**用户**        → 块引用
**思考**        → reasoning 原文（不截断）
**回复**        → 助手回复原文
**工具调用 `x`** → 名称 + 参数（JSON）
<details><summary>工具结果 · N 字符</summary> … </details>
<details><summary>用户角色消息（来源：…）</summary> … </details>  ← 注入上下文折叠
_导出于 …_
```

工具结果默认每段截断到 4000 字符并标注原始长度（完整工具输出请用内置「下载会话日志」的 ZIP 导出）。

## 配置

行配置是可选的普通对象（该 bundle 不依赖 schema）：

```yaml
- id: cot-markdown-export
  name: '@local/cot-markdown-export'
  config:
    includeToolResults: true       # false: 只导出调用，不导出结果
    includeInjectedContext: true   # false: 跳过来源非 user 的用户角色消息
    maxToolResultChars: 4000       # 每段工具结果保留的字符数，0 表示不保留正文
```

## 实现

两个半边，都在本仓库里，零运行时依赖：

| 半边 | 文件 | 做什么 |
|---|---|---|
| Host | [`index.js`](index.js) | 注册仅限本机所有者访问的 `GET/HEAD /api/session.cot-markdown`；`sessionQuery.readSession()` 读完整已提交日志（live 优先、跨压缩与 fork 继承），纯函数渲染 Markdown。`HEAD` 只校验参数与会话存在性，不读日志。 |
| Browser | [`client.js`](client.js) | 经 `ctx.contextMenus` 注册 `target: 'session'` 的菜单项（order 500，位于「复制会话 ID」之后、「归档」之前）；预检 → `<a download>` 下载 → 提示；文案走 `ctx.locale`（中/英）。 |

读取是**只读观察**：不创建 Agent、不保留会话、不写事件、不发模型请求；错误响应只回固定文案，不回显可能含宿主路径的异常信息。

修改源码后：浏览器半边刷新页面即可，Host 半边需要重启 DSH。

## 已知限制

- 只导出**该会话自身**的日志；子会话（subagent）日志不包含在内。
- 未提交的流式 token 不会出现（读的是已提交日志）。
- 工具结果默认截断。
- 小标题语言跟随界面语言：界面为中文时导出中文小标题，否则英文。
- 卸载/禁用后，菜单项与路由一起消失，会话数据不受影响。

## License

[MIT](LICENSE)

---

## English

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) plugin: right-click any Session in the sidebar and choose **Export chain of thought** to download that Session as Markdown that keeps the agent's reasoning — the part the built-in "Copy Session as Markdown" action leaves out.

The transcript holds Session metadata, `## Turn N` / `### Step N` headings, your messages as blockquotes, every reasoning block, every assistant reply, every tool call with its JSON arguments, and each tool result folded into a `<details>` section (truncated to 4000 characters by default). Injected user-role context is folded as well. See [`examples/sample.md`](examples/sample.md).

### Install

```sh
git clone https://github.com/Junt184/dsh-cot-markdown-export.git
```

Then add that directory through **Plugins → Add plugin** (or the agent tool `plugin_manager` with `action: install_bundle` and the directory's absolute path), restart DSH, and refresh the page.

### How it works

The Host half registers an owner-only `GET`/`HEAD /api/session.cot-markdown` route that reads the committed log through `sessionQuery` and renders Markdown without creating an Agent, retaining a Session, appending an event, or sending a model request; the `HEAD` preflight only validates the query and Session existence. The browser half contributes the Session-row context-menu action, preflights with `HEAD`, then hands the `GET` to the browser's download manager.

### Limits

Only the selected Session is exported (subagent Sessions are not included), uncommitted stream tokens are absent, and tool results are truncated and folded unless you raise `maxToolResultChars` or set `includeToolResults: false`.
