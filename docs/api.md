# API 参考

> React 组件、命令式入口、句柄方法、主题与配置工具以及全部子路径导出的完整参考。

## 目录

- [概述](#概述)
- [React 组件](#react-组件)
- [命令式入口](#命令式入口)
- [句柄方法](#句柄方法)
- [内容写入边界](#内容写入边界)
- [事件与 hook](#事件与-hook)
- [主题与配置工具](#主题与配置工具)
- [导出入口](#导出入口)
- [注意事项](#注意事项)
- [相关文档](#相关文档)

## 概述

编辑器提供两种挂载方式：React 组件 `<MarkdownEditor />` 与命令式 `createMarkdownEditor({ el, ...options })`。两者共用同一套 `options` 与句柄方法 `MarkdownEditorHandle`，使用前需引入 `@baiwanyi/mdeditor/styles.css`。

## React 组件

```tsx
import { MarkdownEditor } from '@baiwanyi/mdeditor'
import '@baiwanyi/mdeditor/styles.css'
import type { MarkdownEditorOptions, MarkdownEditorHandle } from '@baiwanyi/mdeditor'

<MarkdownEditor
    options={options}
    ref={handleRef}
    onReady={(handle) => {
        // 首次渲染完成，可调用 handle 方法
    }}
/>
```

### Props

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `options` | `MarkdownEditorOptions` | 唯一配置入口，见 [配置项](./options.md)；请保持引用稳定 |
| `onReady` | `(handle: MarkdownEditorHandle) => void` | 句柄就绪或句柄变化时回调 |
| `ref` | `Ref<MarkdownEditorHandle>` | 获取组件句柄；就绪前方法为空操作 |

### 容器要求

组件根节点样式为 `height: 100%` 的弹性列布局，外层容器需给定高度（例如 `height: 100vh` 或固定高度面板）。`placeholder` 与已注册扩展在创建期确定，后续变更不会重建 TipTap 编辑器。

## 命令式入口

```tsx
import { createMarkdownEditor } from '@baiwanyi/mdeditor'
import '@baiwanyi/mdeditor/styles.css'
import { createLocalHost } from '@baiwanyi/mdeditor/adapters/browser'

const editor = createMarkdownEditor({
    el: document.getElementById('editor')!,
    host: createLocalHost({ load, save }),
    theme: 'auto',
    events: {
        change: ({ version }) => console.log('版本', version),
    },
})

await editor.ready
editor.insertText('你好')
```

返回值 `MarkdownEditorInstance` 包含 `MarkdownEditorHandle` 的全部方法，另加：

| 属性/方法 | 说明 |
| --- | --- |
| `ready` | 首帧挂载并取得句柄后兑现的 Promise |
| `destroy()` | 卸载 React 根并释放方法绑定 |

## 句柄方法

`MarkdownEditorHandle`（React ref / `onReady`）与 `MarkdownEditorInstance` 共用：

| 方法 | 签名 | 说明 |
| --- | --- | --- |
| `flush` | `() => Promise<boolean>` | 立即把防抖中的改动回写给宿主，返回是否有写入 |
| `reload` | `() => Promise<void>` | 强制从宿主重新拉取快照并重建内容 |
| `insertContent` | `(content: EditorInsertContent) => void` | 插入图片节点或 Markdown 文本（复用宿主插入通道语义） |
| `getMarkdown` | `() => Promise<string>` | 先 `flush`，再通过宿主 `copyDocument` 读取全文；宿主未提供 `copyDocument` 时 Promise 拒绝 |
| `getSelectedText` | `() => string` | 当前选区纯文本 |
| `insertText` | `(text: string) => void` | 在光标处插入文本并聚焦 |
| `focus` | `() => void` | 聚焦编辑区 |
| `blur` | `() => void` | 使编辑区失焦 |
| `undo` | `() => void` | 撤销 |
| `redo` | `() => void` | 重做 |
| `exec` | `(name: string, payload?: EditorCommandPayload) => boolean` | 执行已注册命令，未找到返回 `false` |
| `on` | `<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>) => () => void` | 订阅事件，返回取消函数 |
| `off` | `<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>) => void` | 取消订阅 |
| `setTheme` | `(theme: ThemeInput) => void` | 切换主题（内置名、已注册主题名或内联定义），会先校验 |

### 内容写入边界

本编辑器以宿主侧 Markdown 原文为唯一事实来源，写入只能经宿主回写链路（`applyChanges`）或 `insertContent` / `insertText` 触发的正常回写。**未提供 `setMarkdown`**：整篇替换需要宿主协议级写入能力，不属于当前 `EditorHost` 契约；需要外部改写时由宿主推送新的 `snapshot`（参考 `createLocalHost` 的 `emit({ kind: 'snapshot', ... })`）。

`getMarkdown` 依赖 `EditorHost.copyDocument` 可选方法；`createLocalHost` 默认未实现该方法，接入时可按需附加：

```ts
const host = {
    ...createLocalHost({ load, save }),
    copyDocument: async () => ({ text: currentMarkdown }),
}
```

## 事件与 hook

完整载荷与时机见 [配置项 · events](./options.md#events)、[配置项 · hooks](./options.md#hooks) 与 [扩展机制 · 事件](./extending.md#事件)、[扩展机制 · Hooks](./extending.md#hooks)。

## 主题与配置工具

| 导出 | 来源 | 说明 |
| --- | --- | --- |
| `resolveOptions` | 主入口 | 校验并解析原始 options |
| `resolveTheme` | 主入口 / `./theme` | 解析主题入参，返回 `ResolvedTheme`（含 CSS 变量） |
| `validateThemeConfig` | 主入口 / `./theme` | 校验主题配置 |
| `validateThemes` / `validateThemeDefinition` | `./theme` | 主题注册表与单个主题定义校验函数 |
| `LIGHT_THEME_TOKENS` / `DARK_THEME_TOKENS` / `THEME_TOKEN_KEYS` | 主入口 / `./theme` | 内置令牌与键清单 |
| `buildThemeCssVariables` / `isThemeTokenKey` | `./theme` | 变量构造与键守卫 |
| `EDITOR_CAPABILITIES` / `EDITOR_HOST_PROTOCOL_VERSION` | 主入口 | 能力常量与宿主协议版本 |
| `SELECTION_TOOLBAR_ITEMS` / `BLOCK_MENU_ITEMS` / `DOCUMENT_ACTION_ITEMS` | 主入口 | 工具条内置项清单 |
| `DEFAULT_PLACEHOLDER` / `DEFAULT_SYNC_DEBOUNCE_MS` | 主入口 | 默认占位文案与回写防抖时长 |
| `EditorConfigError` | 主入口 | 配置/主题/插件注册校验错误 |

## 导出入口

| 路径 | 内容 |
| --- | --- |
| `@baiwanyi/mdeditor` | 组件、命令式入口、配置与主题解析、常量及全部公共类型 |
| `@baiwanyi/mdeditor/styles.css` | 预编译样式与主题回退 |
| `@baiwanyi/mdeditor/theme` | 主题令牌、校验与解析 |
| `@baiwanyi/mdeditor/plugins` | `createEditorRuntime`、事件/hook 常量、插件与命令类型 |
| `@baiwanyi/mdeditor/core` | `readEditorSnapshot`、`buildEdits`、`applyBlockEdits` 与协议类型 |
| `@baiwanyi/mdeditor/adapters/browser` | `createLocalHost`、`createPostMessageHost` |
| `@baiwanyi/mdeditor/adapters/vscode-webview` | `createVscodeWebviewHost` |

## 注意事项

- `on` 在命令式实例就绪前调用会缓冲订阅并在就绪后自动挂接；同步编辑类方法在就绪前为空操作，需要确定性结果时先 `await editor.ready` 或使用返回 Promise 的方法。
- 非法 `el` 会抛 `EditorConfigError`；`setTheme` 传入非法主题同样会校验报错。
- 主题与工具条常量详见 [主题与样式](./theming.md) 与 [配置项](./options.md#toolbar)。

## 相关文档

- [配置项](./options.md) — `options` 全量字段说明
- [扩展机制](./extending.md) — 命令、事件、hook 与插件注册
- [架构设计](./architecture.md) — 数据流与模块职责
- [README](../README.md) — 项目概览与快速开始

---

| 上一篇 | 下一篇 |
| --- | --- |
| [扩展机制](./extending.md) | [README](../README.md) |
