[![npm version](https://img.shields.io/npm/v/@baiwanyi/mdeditor.svg)](https://www.npmjs.com/package/@baiwanyi/mdeditor)
[![CI](https://github.com/baiwanyi/MDEditor/actions/workflows/ci.yml/badge.svg)](https://github.com/baiwanyi/MDEditor/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@baiwanyi/mdeditor.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

# MDEditor

> 面向写作的 React Markdown 富文本编辑器：所见即所得编辑、Markdown 原文块级回写，内置划词批注、斜杠命令、表格与任务列表、查找导航与 AI 辅助写作。

提供划词划线与批注、斜杠命令、表格与任务列表、查找与标题导航、AI 查询与写作、上传扩展点，以及统一的 `options` 配置入口、主题系统与插件机制。

## 目录

- [特性](#特性)
- [安装](#安装)
- [快速开始](#快速开始)
  - [React 组件](#react-组件)
  - [命令式挂载](#命令式挂载)
  - [VSCode Webview 宿主](#vscode-webview-宿主)
- [核心概念](#核心概念)
- [主题与样式](#主题与样式)
- [插件扩展](#插件扩展)
- [导出入口](#导出入口)
- [示例](#示例)
- [开发](#开发)
- [文档导航](#文档导航)
- [贡献](#贡献)
- [许可证](#许可证)

## 特性

- **Markdown 优先**：顶层块往返同步，只回写发生变化的块，保留未编辑原文与 GFM 语法。
- **即插即用**：提供浏览器本地与 VSCode Webview 适配器，几行代码即可接入现有页面。
- **统一配置入口**：`options` 集中声明宿主、路径、主题、能力、工具条、事件、hook 与插件；创建期校验并抛出带字段路径的 `EditorConfigError`。
- **主题系统**：`ThemeTokens` + 29 个 `--md-editor-*` CSS 变量，内置 light / dark，支持 `themes` 注册自定义主题与运行期 `setTheme`。
- **扩展机制**：命令注册表、事件总线、hook 管线、插件生命周期与自定义工具条项；内置斜杠命令与插件命令同源。
- **编辑体验**：划词划线与批注、斜杠命令、表格与任务列表、查找与标题导航、AI 查询与写作、上传扩展点。
- **双入口**：React 组件 `<MarkdownEditor options={...} />` 与命令式 `createMarkdownEditor({ el, ...options })`。

## 安装

```bash
pnpm add @baiwanyi/mdeditor react react-dom
```

Peer 依赖要求 `react >= 19` 与 `react-dom >= 19`。样式需单独引入 `@baiwanyi/mdeditor/styles.css`。

## 快速开始

### React 组件

```tsx
import { useMemo } from 'react'
import { MarkdownEditor } from '@baiwanyi/mdeditor'
import { createLocalHost } from '@baiwanyi/mdeditor/adapters/browser'
import '@baiwanyi/mdeditor/styles.css'
import type { MarkdownEditorOptions } from '@baiwanyi/mdeditor'

const host = createLocalHost({
    load: async () => ({ content: '# 标题\n\n正文', version: 1 }),
    save: async (markdown) => {
        await api.saveDoc(markdown)
    },
})

export function DocPage() {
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
                change: ({ version }) => console.log('已保存版本', version),
            },
        }),
        [],
    )

    return (
        <div style={{ height: '100vh' }}>
            <MarkdownEditor options={options} />
        </div>
    )
}
```

外层容器需给定高度（组件根节点为 `height: 100%`）。`options` 引用应保持稳定，避免每次渲染重建运行时配置与插件。

### 命令式挂载

```tsx
import { createMarkdownEditor } from '@baiwanyi/mdeditor'
import { createLocalHost } from '@baiwanyi/mdeditor/adapters/browser'
import '@baiwanyi/mdeditor/styles.css'

const editor = createMarkdownEditor({
    el: document.getElementById('editor')!,
    host: createLocalHost({ load, save }),
})
await editor.ready
editor.on('change', ({ version }) => console.log(version))
editor.insertText('你好')
```

### VSCode Webview 宿主

```tsx
import { MarkdownEditor } from '@baiwanyi/mdeditor'
import { createVscodeWebviewHost } from '@baiwanyi/mdeditor/adapters/vscode-webview'
import '@baiwanyi/mdeditor/styles.css'

<MarkdownEditor options={{ host: createVscodeWebviewHost(), path: 'docs/guide.md' }} />
```

## 核心概念

| 概念 | 说明 | 参考 |
| --- | --- | --- |
| `EditorHost` | 宿主契约，负责快照读取、块回写、保存与状态推送；扩展宿主时实现该接口 | [架构设计](./docs/architecture.md) |
| `options` | 唯一配置入口，创建期由 `resolveOptions` 校验并填充默认值 | [配置项](./docs/options.md) |
| `ThemeTokens` | 主题令牌与 `--md-editor-*` 变量，支持 `auto` 跟随宿主/系统偏好 | [主题与样式](./docs/theming.md) |
| `MarkdownEditorPlugin` | 通过 `setup(context)` 注册命令、工具条项、事件与 hook，卸载时自动清理 | [扩展机制](./docs/extending.md) |
| `MarkdownEditorHandle` | 句柄 API，提供 `flush`、`reload`、`exec`、`on`、`setTheme` 等方法 | [API 参考](./docs/api.md) |

## 主题与样式

```tsx
<MarkdownEditor
    options={{
        host,
        theme: 'brand',
        themes: {
            brand: { base: 'dark', tokens: { primary: '#ff7a00', link: '#ff7a00' } },
        },
    }}
/>
```

样式全部限定在 `.md-editor-root` 作用域内，不污染 `body` / `:root`。可通过 `themes` 注册主题、运行期 `setTheme()` 切换，或使用 `className` / `style` 与外部 CSS 覆盖变量。完整令牌表与优先级见 [主题与样式](./docs/theming.md)。

## 插件扩展

```tsx
import { Clock } from 'lucide-react'
import type { MarkdownEditorPlugin } from '@baiwanyi/mdeditor'

const plugin: MarkdownEditorPlugin = {
    name: 'insert-timestamp',
    setup(context) {
        context.registerCommand({
            id: 'insert-timestamp',
            label: '插入当前时间',
            icon: Clock,
            slash: 'insert',
            run: ({ editor }, payload) => {
                if (editor === null) return
                if (payload?.range != null) editor.chain().focus().deleteRange(payload.range).run()
                editor.chain().focus().insertContent(new Date().toLocaleString()).run()
            },
        })
        context.on('change', ({ version }) => console.log('版本', version))
        context.addHook('beforeSave', () => window.confirm('确认保存？'))
    },
}
```

将插件传入 `options.plugins` 即可生效；命令会自动进入斜杠菜单与块插入菜单。更多命令、事件、hook 与工具条项用法见 [扩展机制](./docs/extending.md)。

## 导出入口

| 路径 | 内容 |
| --- | --- |
| `@baiwanyi/mdeditor` | `MarkdownEditor`、`createMarkdownEditor`、`resolveOptions`、`resolveTheme`、`EditorConfigError`、常量与公共类型 |
| `@baiwanyi/mdeditor/styles.css` | 预编译样式与主题回退 |
| `@baiwanyi/mdeditor/theme` | 主题令牌、内置主题、`resolveTheme` 与校验函数 |
| `@baiwanyi/mdeditor/plugins` | `createEditorRuntime`、事件/hook 常量与扩展契约类型 |
| `@baiwanyi/mdeditor/core` | `readEditorSnapshot`、`buildEdits`、`applyBlockEdits` 等纯逻辑与协议类型 |
| `@baiwanyi/mdeditor/adapters/browser` | `createLocalHost`、`createPostMessageHost` |
| `@baiwanyi/mdeditor/adapters/vscode-webview` | `createVscodeWebviewHost` |

## 示例

`examples/` 提供零后端的单文件 HTML 全功能示例，内置完整 `EditorHost` 实现，并演示自定义主题、插件命令与自定义工具条项：

```bash
pnpm run example          # 启动示例开发服务
pnpm run example:build    # 生成自包含 examples/dist/index.html
```

## 开发

```bash
pnpm install              # 安装依赖
pnpm run verify           # 类型检查 + Lint + 单测 + 依赖审计 + Prettier 检查
pnpm run build            # 构建 ESM/CJS、类型声明与 styles.css
pnpm run example:build    # 构建单文件示例
pnpm run pack             # 打包 npm 产物
```

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [架构设计](./docs/architecture.md) | 设计原则、仓库结构、模块职责与数据流 |
| [配置项](./docs/options.md) | `options` 全量字段、工具条、事件与 hook 参考 |
| [主题与样式](./docs/theming.md) | 令牌清单、自定义主题与样式覆盖方式 |
| [扩展机制](./docs/extending.md) | 插件、命令、事件、hook 与自定义工具条项 |
| [API 参考](./docs/api.md) | 组件 Props、命令式入口、句柄方法与导出入口 |

## 贡献

欢迎提交 Issue 和 Pull Request。开始之前请阅读 [贡献指南](./CONTRIBUTING.md)，其中包含开发环境、提交规范、代码约定与 PR 清单；缺陷反馈与功能建议可使用仓库内置的 [Issue 模板](./.github/ISSUE_TEMPLATE/)。

## 许可证

[MIT](./LICENSE) © Baiwanyi
