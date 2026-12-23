/**
 * 编辑器库主入口：导出 React 组件、命令式挂载入口、配置与主题 API、扩展类型与宿主协议。
 * 复用约定：宿主实现 EditorHost 后通过 options 传入；样式随组件模块引入并在库构建时抽离为 styles.css；
 * 主题令牌与解析结果可经 ./theme 子路径复用，插件契约类型与 ./plugins 保持一致。
 * 关键约束：本入口不执行环境探测，也不持有全局单例；多实例与多宿主可共存。
 */
export { createMarkdownEditor } from './createMarkdownEditor'
export { MarkdownEditor } from './MarkdownEditor'
export { EditorConfigError } from './errors'
export { resolveCapabilities } from './host/capabilities'
export { EDITOR_CAPABILITIES, EDITOR_HOST_PROTOCOL_VERSION } from './host/contract'
export { useEditorCapability, useEditorHost, useEditorOptions, useEditorRuntime } from './host/context'
export {
    BLOCK_MENU_ITEMS,
    DEFAULT_PLACEHOLDER,
    DEFAULT_SYNC_DEBOUNCE_MS,
    DOCUMENT_ACTION_ITEMS,
    SELECTION_TOOLBAR_ITEMS,
    resolveOptions,
} from './options'
export { DARK_THEME_TOKENS, LIGHT_THEME_TOKENS, THEME_TOKEN_KEYS, resolveTheme, validateThemeConfig } from './theme'
export type { CreateMarkdownEditorOptions, MarkdownEditorInstance } from './createMarkdownEditor'
export type { MarkdownEditorProps } from './MarkdownEditor'
export type { MarkdownEditorHandle } from './host/handle'
export type {
    BlockMenuItemId,
    DocumentActionItemId,
    MarkdownEditorOptions,
    SelectionToolbarItemId,
    ToolbarOptions,
} from './options/types'
export type {
    ResolvedTheme,
    ThemeBase,
    ThemeCssVariable,
    ThemeDefinition,
    ThemeInput,
    ThemeStyle,
    ThemeTokens,
} from './theme/types'
export type {
    EditorBeforeChangePayload,
    EditorBeforeSavePayload,
    EditorBeforeUploadPayload,
    EditorChangeEvent,
    EditorCommand,
    EditorCommandContext,
    EditorCommandPayload,
    EditorEventHandler,
    EditorEventMap,
    EditorEventName,
    EditorEvents,
    EditorHookHandler,
    EditorHookMap,
    EditorHookName,
    EditorHookResult,
    EditorHooks,
    EditorRuntime,
    EditorSaveEvent,
    EditorSelectionEvent,
    MarkdownEditorPlugin,
    PluginSetupContext,
    ToolbarItemDefinition,
    ToolbarItemRenderProps,
} from './plugins/types'
export type { EditorCapability, EditorHost, EditorNotifier, EditorStatePayload } from './host/contract'
export type {
    AddAnnotationRequest,
    AnnotationDraft,
    AnnotationIdRequest,
    AnnotationKind,
    AnnotationListQuery,
    AnnotationListResult,
    AnnotationRecord,
    EditorBlock,
    EditorBlockChange,
    EditorChangeRequest,
    EditorChangeResult,
    EditorChatContextRequest,
    EditorChatContextResult,
    EditorDocSnapshot,
    EditorInsertContent,
    EditorInsertPayload,
    EditorQueryDelta,
    EditorQueryDone,
    EditorQueryHistoryResult,
    EditorQueryRequest,
    EditorRevealPayload,
    EditorSelectionRequest,
    EditorSnapshotMessage,
    EditorWritingMode,
    HighlightColor,
} from './core/types/editor'
