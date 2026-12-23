# 配置项

> 所有配置通过 `MarkdownEditor` 的 `options` 属性或 `createMarkdownEditor({ el, ...options })` 传入，由 `resolveOptions` 在创建期统一校验与填充默认值。

## 目录

- [概述](#概述)
- [顶层字段](#顶层字段)
- [toolbar](#toolbar)
- [events](#events)
- [hooks](#hooks)
- [配置合并与错误](#配置合并与错误)
- [完整示例](#完整示例)
- [注意事项](#注意事项)
- [相关文档](#相关文档)

## 概述

`options` 是编辑器的唯一配置入口，集中声明宿主、路径、主题、能力、工具条、事件、hook 与插件。创建期校验失败会抛出带字段路径的 `EditorConfigError`，错误在挂载前即可定位。

## 顶层字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `host` | `EditorHost` | 必填 | 宿主适配器；需实现 `protocolVersion`、`getSnapshot`、`applyChanges`、`save`、`reportSelection`、`onState` |
| `path` | `string` | `''` | 当前文档路径，透传给宿主与快照 |
| `theme` | `'auto' \| 'light' \| 'dark' \| string \| ThemeDefinition` | `'auto'` | 主题或已注册主题名；自定义字符串需在 `themes` 中注册 |
| `themes` | `Record<string, ThemeDefinition>` | `{}` | 自定义主题注册表，名称不能为 `light`、`dark`、`auto` |
| `capabilities` | `Partial<Record<EditorCapability, boolean>>` | `undefined` | 按需启用或禁用能力，覆盖宿主声明；未知能力名报错 |
| `notifier` | `EditorNotifier` | 默认 sonner 通知器 | 替换默认提示实现 |
| `syncDebounceMs` | `number` | `500` | 编辑后回写防抖毫秒数，必须为非负有限数 |
| `placeholder` | `string` | `开始写作，输入 / 唤起命令…` | 空段落占位文案，创建期固定 |
| `toolbar` | `ToolbarOptions` | 见 [toolbar](#toolbar) | 工具条项显隐与排序 |
| `plugins` | `readonly MarkdownEditorPlugin[]` | `[]` | 插件列表，名称需唯一 |
| `events` | `EditorEvents` | `{}` | 事件监听器映射 |
| `hooks` | `EditorHooks` | `{}` | 拦截 hook 映射 |
| `className` | `string` | `''` | 追加到 `.md-editor-root` 的类名 |
| `style` | `CSSProperties` | `undefined` | 根节点内联样式，优先级高于主题变量 |

未知顶层字段会在创建期抛出 `EditorConfigError`。

## toolbar

`toolbar` 的每个数组字段都是「整体替换默认值」，支持任意顺序与子集；不允许重复项。

```ts
interface ToolbarOptions {
    selection?: readonly string[]                   // 选区工具条
    blockMenu?: readonly BlockMenuItemId[]          // 块菜单
    documentActions?: readonly DocumentActionItemId[] // 文档动作菜单
}
```

### `selection` 内置项

| id | 说明 |
| --- | --- |
| `aiQuery` | 询问 AI（解释查询） |
| `aiWrite` | AI 写作菜单（润色 / 改写 / 续写） |
| `addToChat` | 选中行加入 AI 对话 |
| `blockType` | 当前块类型菜单 |
| `inlineFormat` | 行内格式（加粗、斜体、删除线、链接） |
| `highlight` | 划线按钮与色板 |
| `annotate` | 添加批注 |
| `copy` | 复制选中文本 |
| `more` | 更多（清除格式） |

其他字符串视为插件注册的自定义工具条项 `id`；若未注册则渲染时跳过。自定义项需同步放入 `selection` 才会显示，详见 [自定义工具条项](./extending.md#自定义工具条项)。

### `blockMenu` 内置项

`convert`（转换类型）、`tableActions`（表格结构操作）、`duplicate`（复制块）、`copyText`（复制文本）、`askAi`（询问 AI）、`addToChat`（添加到 AI 对话）、`delete`（删除）。

`convert` 仅在非表格块显示，`tableActions` 仅在表格块显示。

### `documentActions` 内置项

`addDocumentToChat`（添加到 AI 对话）、`sendToCodeBuddy`（添加到 CodeBuddy 对话）、`copyDocument`（复制全文）。配置为空数组时隐藏整个文档动作菜单。

## events

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `load` | `undefined` | 首次快照应用完成 |
| `change` | `{ version: number; appliedBlocks: number }` | 一次回写被宿主接受后 |
| `focus` | `undefined` | 编辑区获得焦点 |
| `blur` | `undefined` | 编辑区失去焦点 |
| `save` | `{ path: string; saved: boolean }` | 保存流程结束（失败或被拒绝时 `saved: false`） |
| `selectionChange` | `{ quote: string; isEmpty: boolean; blockIndex: number }` | 选区上报节流后变化时 |

同一事件也支持通过句柄 `on/off` 与插件上下文 `context.on` 订阅，三者共用同一条事件总线，详见 [扩展机制 · 事件](./extending.md#事件)。

## hooks

| hook | 载荷 | 说明 |
| --- | --- | --- |
| `beforeChange` | `{ path, version, blocks }` | 块回写前调用；返回 `false` 取消本次写入并提示 |
| `beforeSave` | `{ path }` | 保存前调用；返回 `false` 取消本次保存 |
| `beforeUpload` | `{ files }` | 粘贴/拖拽/按钮上传开始前调用；返回 `false` 取消上传 |

返回值支持同步布尔或 `Promise<boolean | void>`；`undefined` 视为放行。配置 hook 先于插件 hook 执行，详见 [扩展机制 · Hooks](./extending.md#hooks)。

## 配置合并与错误

- 缺省字段填充默认值；`undefined` 视为未提供。
- 数组整体替换默认值，不追加默认项。
- 创建期校验失败抛 `EditorConfigError`，消息带具体字段路径（例如 `options.toolbar.blockMenu 含非法项`）。
- 未知顶层字段、未知能力名、重复插件名、重复工具条项均会在创建期报错。

## 完整示例

```tsx
import { useMemo } from 'react'
import { MarkdownEditor } from '@baiwanyi/mdeditor'
import { createLocalHost } from '@baiwanyi/mdeditor/adapters/browser'
import '@baiwanyi/mdeditor/styles.css'
import type { MarkdownEditorOptions } from '@baiwanyi/mdeditor'

const host = createLocalHost({
    load: async () => ({ content: '# 标题', version: 1 }),
    save: async (markdown) => {
        await api.save(markdown)
    },
})

function DocPage() {
    const options = useMemo<MarkdownEditorOptions>(
        () => ({
            host,
            path: 'docs/readme.md',
            theme: 'auto',
            themes: {
                brand: { base: 'light', tokens: { primary: '#7c3aed', link: '#7c3aed' } },
            },
            toolbar: {
                selection: ['aiQuery', 'aiWrite', 'blockType', 'inlineFormat', 'highlight', 'annotate', 'copy', 'more'],
            },
            events: {
                change: ({ version }) => {
                    console.log('文档已更新到版本', version)
                },
            },
            hooks: {
                beforeSave: () => window.confirm('确认保存？'),
            },
        }),
        [],
    )
    return <MarkdownEditor options={options} />
}
```

## 注意事项

- `options` 引用应保持稳定（使用 `useMemo` 或模块级常量），避免每次渲染重建运行时配置与插件。
- `placeholder` 与已注册扩展在创建期确定，后续变更不会重建 TipTap 编辑器。
- 主题令牌与样式覆盖方式见 [主题与样式](./theming.md)。

## 相关文档

- [主题与样式](./theming.md) — `themes`、`className` 与 `style` 的使用细则
- [扩展机制](./extending.md) — `plugins`、`events` 与 `hooks` 的契约
- [API 参考](./api.md) — 组件 Props 与句柄方法
- [README](../README.md) — 项目概览与快速开始

---

| 上一篇 | 下一篇 |
| --- | --- |
| [架构设计](./architecture.md) | [主题与样式](./theming.md) |
