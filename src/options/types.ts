/**
 * 配置类型：定义统一入口 MarkdownEditorOptions 与解析后的运行期配置形态。
 * 复用约定：入口层传入原始选项，配置层解析为 ResolvedOptions 后放入上下文；
 * 工具条项 id 常量与类型一一对应，配置校验与组件渲染共用同一份清单。
 * 关键约束：host 为必填项，其余字段缺省时取默认值；数组配置整体替换默认值而非追加；
 * 自定义工具条项 id 允许出现在 selection 中，具体渲染由插件注册提供。
 */
import type { EditorCapability, EditorHost, EditorNotifier } from '@/host/contract'
import type { EditorEvents, EditorHooks, MarkdownEditorPlugin } from '@/plugins/types'
import type { ThemeDefinition, ThemeInput } from '@/theme/types'
import type { CSSProperties } from 'react'

/** 选区工具条内置项 id：顺序即默认展示顺序 */
export const SELECTION_TOOLBAR_ITEMS = [
    'aiQuery',
    'aiWrite',
    'addToChat',
    'blockType',
    'inlineFormat',
    'highlight',
    'annotate',
    'copy',
    'more',
] as const
export type SelectionToolbarItemId = (typeof SELECTION_TOOLBAR_ITEMS)[number]

/** 块菜单内置项 id：tableActions 仅在表格块生效，convert 仅在非表格块生效 */
export const BLOCK_MENU_ITEMS = [
    'convert',
    'tableActions',
    'duplicate',
    'copyText',
    'askAi',
    'addToChat',
    'delete',
] as const
export type BlockMenuItemId = (typeof BLOCK_MENU_ITEMS)[number]

/** 文档级动作项 id */
export const DOCUMENT_ACTION_ITEMS = ['addDocumentToChat', 'sendToCodeBuddy', 'copyDocument'] as const
export type DocumentActionItemId = (typeof DOCUMENT_ACTION_ITEMS)[number]

/** 工具条配置：各组均为整体替换默认顺序，数组元素为项 id */
export interface ToolbarOptions {
    selection?: readonly string[]
    blockMenu?: readonly BlockMenuItemId[]
    documentActions?: readonly DocumentActionItemId[]
}

/** 编辑器统一配置入口 */
export interface MarkdownEditorOptions {
    host: EditorHost
    path?: string
    theme?: ThemeInput
    themes?: Record<string, ThemeDefinition>
    capabilities?: Partial<Record<EditorCapability, boolean>>
    notifier?: EditorNotifier
    syncDebounceMs?: number
    placeholder?: string
    toolbar?: ToolbarOptions
    plugins?: readonly MarkdownEditorPlugin[]
    events?: EditorEvents
    hooks?: EditorHooks
    className?: string
    style?: CSSProperties
}

/** 解析后的工具条配置：所有字段已填充默认值 */
export interface ResolvedToolbarOptions {
    selection: readonly string[]
    blockMenu: readonly BlockMenuItemId[]
    documentActions: readonly DocumentActionItemId[]
}

/** 解析后的配置：缺省字段均替换为默认值，其余字段保持原引用 */
export interface ResolvedOptions {
    host: EditorHost
    path: string
    theme: ThemeInput
    themes: Readonly<Record<string, ThemeDefinition>>
    capabilities: Partial<Record<EditorCapability, boolean>> | undefined
    notifier: EditorNotifier | undefined
    syncDebounceMs: number
    placeholder: string
    toolbar: ResolvedToolbarOptions
    plugins: readonly MarkdownEditorPlugin[]
    events: EditorEvents
    hooks: EditorHooks
    className: string
    style: CSSProperties | undefined
}
