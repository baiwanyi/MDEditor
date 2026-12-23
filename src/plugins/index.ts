/**
 * 插件模块入口：导出运行时工厂、事件/hook 常量与扩展契约类型。
 * 复用约定：插件作者从本入口导入类型即可编写满足 MarkdownEditorPlugin 的扩展；
 * 运行时实例由编辑器内部创建，调用方通过句柄与 options.plugins 使用。
 * 关键约束：本入口不依赖编辑器组件与宿主上下文，避免与主入口形成循环。
 */
export { createEditorRuntime } from './runtime'
export { EDITOR_EVENT_NAMES, EDITOR_HOOK_NAMES } from './types'
export type { EditorRuntimeController } from './runtime'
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
} from './types'
