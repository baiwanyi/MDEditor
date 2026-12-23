# Changelog

本文件记录 `@baiwanyi/mdeditor` 的主要变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [Unreleased]

### Added

- 统一 `options` 配置入口：`resolveOptions` 完成校验、默认值填充与错误提示（`EditorConfigError`）。
- 主题系统：`ThemeTokens`、内置 light / dark 令牌、`themes` 自定义主题注册与内联主题，根节点输出 `data-md-editor-theme` 与 `--md-editor-*` 变量。
- 扩展机制：命令注册表（`exec`）、事件总线（`load` / `change` / `focus` / `blur` / `save` / `selectionChange`）、hook 管线（`beforeChange` / `beforeSave` / `beforeUpload`）与插件 `setup` 生命周期。
- 工具条配置：`toolbar.selection`、`toolbar.blockMenu`、`toolbar.documentActions` 支持显隐与排序，选区工具条支持插件注册自定义项。
- 句柄 API 扩展：`getMarkdown`、`getSelectedText`、`insertText`、`focus`、`blur`、`undo`、`redo`、`exec`、`on`、`off`、`setTheme`。
- 命令式入口 `createMarkdownEditor({ el, ...options })`。
- 新增 `./theme` 与 `./plugins` 子路径导出。
- 内置斜杠命令接入运行时注册表，插件命令自动进入 `/` 菜单与块插入菜单。

### Changed

- `MarkdownEditor` 改为单一 `options` 属性配置，不再接受平铺的 `host`、`theme`、`capabilities` 等属性。
- 示例页改用 `options` 入口，并演示自定义主题、插件命令与自定义工具条项。

### Break changed

- 移除旧版平铺 props 与 `AiActions` 内部组件导出（未公开发布，不提供兼容别名）。

## [0.1.0] - 2026-12-23

### Added

- 初始版本：宿主无关的 React Markdown 富文本编辑器，基于 TipTap 与 GFM 块级往返同步。
- 核心能力：块级回写、划词划线与批注、斜杠命令、表格与任务列表、查找、标题导航、AI 查询与上传扩展点。
- 适配器：浏览器本地宿主与 VSCode Webview 桥接。
