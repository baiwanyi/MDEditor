# 架构设计

> 宿主无关的 Markdown 富文本编辑器：以 Markdown 原文为唯一事实来源，按顶层块渲染为 TipTap 富文本并做块级区间回写。

## 目录

- [概述](#概述)
- [设计原则](#设计原则)
- [仓库结构](#仓库结构)
- [模块职责](#模块职责)
- [数据流](#数据流)
- [公开入口](#公开入口)
- [注意事项](#注意事项)
- [相关文档](#相关文档)

## 概述

`@baiwanyi/mdeditor` 的内核不绑定任何特定宿主（浏览器、VSCode 或其它应用均可接入）：配置、主题与扩展机制都围绕「Markdown 原文 → 顶层块 HTML → TipTap 编辑 → 块级区间回写」这条数据流组织，平台差异全部收敛在 `EditorHost` 契约与 `adapters/*`。

## 设计原则

1. **单一事实来源**：文档内容只认 `EditorHost` 提供的快照，编辑产生的改动必须经 `applyChanges` 回写，不维护第二份 Markdown。
2. **宿主边界清晰**：平台差异全部收敛在 `EditorHost` 契约与 `adapters/*`，内核不访问 `acquireVsCodeApi` 或全局配置。
3. **创建期校验、失败可观测**：配置与主题错误抛 `EditorConfigError` 并带字段路径；插件与事件处理器异常记录后隔离。
4. **样式作用域隔离**：所有样式限定在 `.md-editor-root`，主题令牌以 `--md-editor-*` 变量输出，不写 `body` / `:root`。
5. **可扩展但不绕过往返约束**：命令、插件、工具条扩展最终仍走编辑器事务与 GFM 块级回写，不允许写出无法还原为 Markdown 的持久化结构。

## 仓库结构

```text
mdeditor/
├─ .github/                    # CI、Issue 模板与 PR 模板
├─ docs/                       # 架构、配置、主题、扩展与 API 文档
├─ examples/                   # 零后端单文件全功能示例
├─ src/
│  ├─ index.tsx                # 公开主入口（重导出）
│  ├─ MarkdownEditor.tsx       # React 组件：options 解析、主题、运行时装配
│  ├─ createMarkdownEditor.tsx # 命令式挂载入口与实例代理
│  ├─ errors.ts                # EditorConfigError
│  ├─ options/                 # 配置类型、默认值、解析与校验
│  ├─ theme/                   # 主题令牌、内置主题、校验与解析
│  ├─ plugins/                 # 扩展契约与运行时（命令/事件/hook/工具条项/插件）
│  ├─ host/                    # EditorHost 契约、能力协商、上下文、句柄类型、通知器
│  ├─ adapters/                # 浏览器本地宿主与 VSCode Webview 桥接
│  ├─ core/                    # docCodec 块级往返、协议类型守卫、纯工具函数
│  ├─ editor/                  # TipTap 内核、块/标注/选区/斜杠/浮层组件与 hooks
│  ├─ ui/                      # 基础 UI 组件
│  ├─ styles.css               # 样式入口：Tailwind + 令牌 + editor.css
│  └─ editor/editor.css        # 编辑区、Markdown 排版与表格等样式
├─ __tests__/                  # 单元测试
├─ package.json / vite.config.ts / tsconfig*.json / eslint.config.mjs / vitest.config.mts
└─ LICENSE / README.md / CONTRIBUTING.md / CHANGELOG.md
```

## 模块职责

| 模块 | 职责 | 不负责 |
| --- | --- | --- |
| `options/` | 配置类型、默认值、校验与默认值填充 | DOM、React、TipTap、宿主通信 |
| `theme/` | 令牌定义、内置 light/dark、自定义主题校验与解析、生成根节点 CSS 变量 | 组件布局样式、全局样式注入 |
| `plugins/` | 命令注册与执行、事件订阅与派发、hook 管线、自定义工具条注册、插件生命周期 | 直接访问宿主或 DOM |
| `host/` | `EditorHost` 契约、能力协商、Context 注入、句柄接口、通知器 | 渲染与业务状态 |
| `adapters/` | 浏览器本地宿主、VSCode Webview 请求桥接 | 编辑器内核逻辑 |
| `core/` | `docCodec` 块级 Markdown ↔ HTML 往返、协议类型与守卫、路径/剪贴板/URL 工具 | React 组件、宿主调用 |
| `editor/` | 扩展装配、块操作、批注、选区工具条、斜杠菜单、搜索、标题导航与各 hooks | 宿主 IO、配置解析、主题令牌定义 |
| `ui/` | Button、Dialog、Dropdown、Popover、Toast、Markdown 基础组件 | 编辑器业务状态 |

## 数据流

### 创建与装配

`MarkdownEditor` 接收单一 `options` 属性：

1. `resolveOptions` 校验并填充默认值，生成 `ResolvedOptions`。
2. 创建 `EditorRuntimeController`，注册内置命令。
3. 解析能力集合（`host.capabilities` 与 `options.capabilities` 合并）。
4. 按 `options.plugins` 执行插件 `setup`，在卸载或插件变更时逆序清理。
5. 解析主题（含 `auto` 跟随宿主/系统偏好），把 CSS 变量写入根节点内联样式，挂 `data-md-editor-theme` 与 `dark` 类。
6. 通过 `EditorHostContext` 下发 `host`、`notifier`、`capabilities`、`path`、`syncDebounceMs`、`options` 与 `runtime`。

### 文档读取与回写

- **加载**：`host.getSnapshot(path)` → `readEditorSnapshot` 把 Markdown 拆成顶层块 HTML → TipTap `setContent` → 采样 baseline → 首次完成广播 `load` 事件。
- **编辑回写**：编辑事件防抖后调用 `flush` → `collectBlocks` 序列化当前块 → `buildBlockChanges` 计算差异块 → `beforeChange` hook → `host.applyChanges` → 成功后刷新 baseline、更新版本并广播 `change` 事件。宿主侧由 `buildEdits` 与 `applyBlockEdits` 完成原文区间替换。
- **保存**：`Ctrl/Cmd+S` 或 `flush` 后调用 `host.save(path)`：先执行 `beforeSave` hook，成功后广播 `save` 事件。
- **状态推送**：`host.onState` 接收 `snapshot` / `insert` / `reveal` / `query` 四类事件，外部快照按版本去重后应用到编辑器。

### 主题

`resolveTheme(theme, themes, isHostDark)` 输出完整令牌与 CSS 变量：

- `auto`：按 `body[data-vscode-theme-kind]`、`html`/`body` 的 `color-scheme`、`dark` 类与系统 `prefers-color-scheme` 判定深浅，并监听宿主属性变化。
- `light` / `dark`：内置令牌。
- 自定义主题名：从 `options.themes` 取定义，与 `base` 内置令牌深合并。
- 内联 `ThemeDefinition`：直接解析并命名为 `custom`。

组件通过根节点内联 `--md-editor-*` 覆盖 `src/styles.css` 中的回退链，同时保留 `--vscode-*` 变量接入能力。

### 扩展机制

- **命令**：注册表按 `id` 唯一保存 `EditorCommand`；内置斜杠命令与插件命令同表，斜杠菜单与块插入菜单都从 `runtime.getSlashCommands()` 读取，执行统一走 `runtime.executeCommand(id, payload)`。
- **事件**：`load` / `change` / `focus` / `blur` / `save` / `selectionChange`，配置 `options.events`、句柄 `on/off` 与插件上下文订阅同一条总线；处理器异常记录日志并隔离。
- **hook**：`beforeChange` / `beforeSave` / `beforeUpload`，配置 hook 先于插件 hook 执行，任一返回 `false` 即中止对应操作；异常同样中止并记录。
- **插件**：`setup(context)` 中可注册命令、工具条项、事件与 hook；注册行为自动收集清理器，`setup` 抛错时回滚本次已注册内容。
- **工具条**：`options.toolbar.selection` / `blockMenu` / `documentActions` 控制项顺序与显隐；自定义项通过 `context.registerToolbarItem` 注册，按 `id` 匹配后由外层传入冻结选区与收起动作。

## 公开入口

| 入口 | 内容 |
| --- | --- |
| `@baiwanyi/mdeditor` | `MarkdownEditor`、`createMarkdownEditor`、`resolveOptions`、`resolveTheme`、内置令牌常量、`EditorConfigError` 与全部类型 |
| `@baiwanyi/mdeditor/styles.css` | 预编译样式与默认主题回退 |
| `@baiwanyi/mdeditor/theme` | 令牌、内置主题、`resolveTheme`、校验函数 |
| `@baiwanyi/mdeditor/plugins` | `createEditorRuntime`、事件/hook 常量与扩展契约类型 |
| `@baiwanyi/mdeditor/core` | `readEditorSnapshot`、`buildEdits`、`applyBlockEdits` 等纯逻辑与协议守卫 |
| `@baiwanyi/mdeditor/adapters/browser` | `createLocalHost`、`createPostMessageHost` |
| `@baiwanyi/mdeditor/adapters/vscode-webview` | `createVscodeWebviewHost` |

## 注意事项

- 内核不持有全局单例，多实例与多宿主可共存；但每个实例需传入独立的 `EditorHost` 与稳定的 `options` 引用。
- `baseline` 必须在 `setContent` 之后同步重新采样：宿主的 HTML 与 ProseMirror 序列化结果不同，异步采样会导致首轮编辑误判为整篇变更。
- 新增 Markdown 语法时，须同步扩展 `src/core/docCodec.ts` 的解析与序列化，并补齐往返测试，避免出现无法回写为 GFM 的节点结构。

## 相关文档

- [配置项](./options.md) — `options` 全量字段、工具条、事件与 hook
- [扩展机制](./extending.md) — 插件、命令与工具条扩展约定
- [API 参考](./api.md) — 组件、句柄与导出入口
- [README](../README.md) — 项目概览与快速开始

---

| 上一篇 | 下一篇 |
| --- | --- |
| [README](../README.md) | [配置项](./options.md) |
