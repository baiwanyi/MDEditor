# 扩展机制

> 扩展统一通过运行时对象进入内核：插件在 `setup` 中注册命令、事件、hook 与工具条项，卸载或插件替换时自动清理。

## 目录

- [概述](#概述)
- [插件形态](#插件形态)
- [命令](#命令)
- [事件](#事件)
- [Hooks](#hooks)
- [自定义工具条项](#自定义工具条项)
- [与宿主契约的边界](#与宿主契约的边界)
- [注意事项](#注意事项)
- [相关文档](#相关文档)

## 概述

`MarkdownEditorPlugin` 是扩展的注册入口。`setup(context)` 中注册的所有内容会被运行时自动收集清理器；单个插件初始化失败只记录日志并回滚该插件已注册的内容，不影响其它插件与编辑器主体。

## 插件形态

```ts
import type { MarkdownEditorPlugin } from '@baiwanyi/mdeditor'

const plugin: MarkdownEditorPlugin = {
    name: 'my-plugin',
    setup(context) {
        const off = context.on('change', ({ version }) => {
            console.log('版本更新', version)
        })
        return () => {
            off()
            // 其余 cleanup 可选；即使不返回，注册项也会被运行时自动回收
        }
    },
}
```

`setup(context)` 可用能力：

| 方法 | 说明 |
| --- | --- |
| `registerCommand(command)` | 注册命令；返回注销函数 |
| `registerToolbarItem(item)` | 注册选区工具条自定义项；返回注销函数 |
| `on(name, handler)` | 订阅事件；返回取消函数 |
| `addHook(name, handler)` | 追加 hook；返回取消函数 |
| `getPath()` | 当前文档路径 |
| `getCapabilities()` | 当前生效能力集合 |

插件在编辑器挂载后执行（`useEffect`），注册后立即对 `exec`、斜杠菜单（下次打开）与选区工具条（下次选择）生效。多插件场景下命令 / 工具条项 `id` 必须全局唯一。

## 命令

内置斜杠命令以 `EditorCommand` 定义，插件命令使用同一结构：

```ts
context.registerCommand({
    id: 'insert-timestamp',
    label: '插入当前时间',
    hint: '本地时间',
    keywords: ['time', 'date', '时间'],
    icon: Clock, // lucide 图标，斜杠菜单要求提供
    slash: 'insert', // 'insert' 在光标处插入；'convert' 转换当前块；省略则不出现在斜杠菜单
    run: (commandContext, payload) => {
        const editor = commandContext.editor
        if (editor === null || editor.isDestroyed) {
            return
        }
        const range = payload?.range ?? null
        if (range !== null) {
            editor.chain().focus().deleteRange(range).run()
        }
        editor.chain().focus().insertContent(new Date().toLocaleString('zh-CN', { hour12: false })).run()
    },
})
```

- 执行入口：句柄 `handle.exec(id, payload)`、斜杠菜单、块插入菜单都调用 `runtime.executeCommand(id, payload)`。
- 斜杠菜单只展示带 `slash` 且带 `icon` 的命令；`payload.range` 是 `/查询词` 范围，命令需自行删除。
- 命令 `run` 可同步或返回 Promise；异步拒绝会被记录日志，不中断编辑器。
- 重复 `id`、缺少 `label` 或 `run` 会在注册时抛出 `EditorConfigError`；内置命令 `id` 不可复用。

内置命令清单：`paragraph`、`heading1`、`heading2`、`heading3`、`bulletList`、`taskList`、`orderedList`、`table`、`emoji`、`blockquote`、`codeBlock`、`horizontalRule`、`plain`。

## 事件

事件名固定为 `load`、`change`、`focus`、`blur`、`save`、`selectionChange`（载荷与触发时机见 [配置项 · events](./options.md#events)）。

三种订阅方式等价：

```ts
// 1. 配置 events
options.events = { change: ({ version }) => console.log(version) }

// 2. 句柄订阅（返回取消函数）
const off = handle.on('change', ({ version }) => console.log(version))
off()

// 3. 插件上下文订阅
context.on('change', ({ version }) => console.log(version))
```

同一事件按「`options.events` → 订阅者注册顺序」依次执行；任一处理器抛错只记录日志，不影响其他处理器。

## Hooks

| hook | 载荷 | 中止方式 |
| --- | --- | --- |
| `beforeChange` | `{ path, version, blocks }` | 返回 `false` 取消本次块回写，并提示用户改动被拦截 |
| `beforeSave` | `{ path }` | 返回 `false` 取消本次保存 |
| `beforeUpload` | `{ files }` | 返回 `false` 取消本次上传 |

- 支持同步返回或异步返回 `boolean / void`；`undefined` 视为放行。
- 执行顺序：`options.hooks` 先于插件 `addHook` 注册的处理器，按注册顺序执行。
- 处理器抛错会记录日志并中止对应操作（视为拦截）。

```ts
options.hooks = {
    beforeSave: ({ path }) => window.confirm(`确认保存 ${path}？`),
    beforeUpload: ({ files }) => files.every((file) => file.size < 5 * 1024 * 1024),
}
```

## 自定义工具条项

选区工具条支持通过插件注册自定义渲染项：

```tsx
context.registerToolbarItem({
    id: 'stamp',
    render: ({ editor, quote, range, dismiss }) => (
        <button
            type="button"
            onClick={() => {
                editor.chain().focus().insertContent(new Date().toLocaleString('zh-CN', { hour12: false })).run()
                dismiss()
            }}
        >
            时间
        </button>
    ),
})
```

- 渲染参数：`editor` 当前实例、`quote` 冻结的选中文本、`range` 冻结的 `{ from, to }`、`dismiss` 收起工具条。
- 插件注册后，将 `id` 放入 `options.toolbar.selection` 即可显示并参与排序；未放进该数组时不会被渲染。
- 与内置 `id`（`aiQuery`、`aiWrite`、`addToChat`、`blockType`、`inlineFormat`、`highlight`、`annotate`、`copy`、`more`）重名时内置项优先。

## 与宿主契约的边界

- 插件不直接访问 `EditorHost`；需要写入宿主或平台能力时，应在 `EditorHost` 契约中新增可选方法或通过 `options.events` / `hooks` 交给宿主处理。
- 插件不得向正文写入无法回写为 GFM 的自定义节点结构；需要新语法时应同时扩展 `src/core/docCodec.ts` 的解析与序列化并补齐往返测试。
- 主题扩展通过 `options.themes` 完成，无需在插件中操作 DOM 样式；确需覆盖布局时使用 `options.className` 与作用域 CSS。

## 注意事项

- 插件名称必须唯一；命令与工具条项 `id` 在所有插件与内置项之间全局唯一。
- 重复 `id`、缺少 `label` 或 `run` 属于创建期/注册期错误，会抛出 `EditorConfigError`。
- 扩展仅影响编辑与 UI 行为，持久化仍受块级往返约束，详见 [架构设计](./architecture.md#设计原则)。

## 相关文档

- [配置项](./options.md) — `plugins`、`events`、`hooks` 与 `toolbar` 字段
- [主题与样式](./theming.md) — 通过主题与作用域 CSS 定制外观
- [API 参考](./api.md) — `exec`、`on`、`off` 等句柄方法
- [README](../README.md) — 项目概览与插件示例

---

| 上一篇 | 下一篇 |
| --- | --- |
| [主题与样式](./theming.md) | [API 参考](./api.md) |
