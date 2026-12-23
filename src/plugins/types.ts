/**
 * 扩展机制契约：命令、事件、hook、自定义工具条项与插件接口。
 * 复用约定：命令与斜杠菜单共用同一注册表，事件与 hook 的载荷类型在此收敛；
 * 配置层、入口层与插件实现都只引用本文件的类型，不互相直接依赖。
 * 关键约束：事件名为固定清单，配置校验按同名数组检查；hook 返回 false 即中止当前操作；
 * 自定义工具条项只负责渲染，不持有选区状态，选区与范围由外层冻结后传入。
 */
import type { EditorBlockChange } from '@/core/types/editor'
import type { Editor, Range } from '@tiptap/core'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** 回写成功事件载荷：version 为宿主返回的新版本，appliedBlocks 为本次写入块数 */
export interface EditorChangeEvent {
    version: number
    appliedBlocks: number
}

/** 保存完成事件载荷：saved 为 false 表示宿主拒绝或保存异常 */
export interface EditorSaveEvent {
    path: string
    saved: boolean
}

/** 选区变化事件载荷：与 reportSelection 的上报口径一致 */
export interface EditorSelectionEvent {
    quote: string
    isEmpty: boolean
    blockIndex: number
}

/** 事件载荷表：无载荷事件统一为 undefined，保持 事件名 → 载荷 一一对应 */
export interface EditorEventMap {
    load: undefined
    change: EditorChangeEvent
    focus: undefined
    blur: undefined
    save: EditorSaveEvent
    selectionChange: EditorSelectionEvent
}

export type EditorEventName = keyof EditorEventMap
export type EditorEventHandler<K extends EditorEventName> = (payload: EditorEventMap[K]) => void
export type EditorEvents = { readonly [K in EditorEventName]?: EditorEventHandler<K> }

/** 与 EditorEventMap 键一一对应的运行期清单，供配置校验使用 */
export const EDITOR_EVENT_NAMES = [
    'load',
    'change',
    'focus',
    'blur',
    'save',
    'selectionChange',
] as const satisfies readonly EditorEventName[]

export interface EditorBeforeChangePayload {
    path: string
    version: number
    blocks: readonly EditorBlockChange[]
}

export interface EditorBeforeSavePayload {
    path: string
}

export interface EditorBeforeUploadPayload {
    files: readonly File[]
}

/** hook 载荷表：beforeChange 拦截块回写、beforeSave 拦截保存、beforeUpload 拦截上传 */
export interface EditorHookMap {
    beforeChange: EditorBeforeChangePayload
    beforeSave: EditorBeforeSavePayload
    beforeUpload: EditorBeforeUploadPayload
}

export type EditorHookName = keyof EditorHookMap
export type EditorHookResult = boolean | void | Promise<boolean | void>
export type EditorHookHandler<K extends EditorHookName> = (payload: EditorHookMap[K]) => EditorHookResult
export type EditorHooks = { readonly [K in EditorHookName]?: EditorHookHandler<K> }

/** 与 EditorHookMap 键一一对应的运行期清单，供配置校验使用 */
export const EDITOR_HOOK_NAMES = [
    'beforeChange',
    'beforeSave',
    'beforeUpload',
] as const satisfies readonly EditorHookName[]

/** 命令入参：斜杠菜单触发时携带当前查询词范围，供命令先删除「/查询词」 */
export interface EditorCommandPayload {
    range?: Range | null
}

/** 命令执行上下文：editor 由运行时在挂载后注入，未就绪时为 null */
export interface EditorCommandContext {
    editor: Editor | null
    runtime: EditorRuntime
    path: string
}

/** 一条编辑器命令：内置块命令、工具条动作与插件命令共用同一形态 */
export interface EditorCommand {
    id: string
    label: string
    hint?: string
    keywords?: readonly string[]
    icon?: LucideIcon
    /** 非空表示出现在斜杠菜单，convert 改当前块类型，insert 在光标处插入节点 */
    slash?: 'convert' | 'insert'
    run: (context: EditorCommandContext, payload?: EditorCommandPayload) => void | Promise<void>
}

/** 自定义工具条项的渲染参数：选区、范围与收起动作由外层冻结后传入 */
export interface ToolbarItemRenderProps {
    editor: Editor
    quote: string
    range: { from: number; to: number }
    dismiss: () => void
}

/** 注册到选区工具条的自定义按钮/面板 */
export interface ToolbarItemDefinition {
    id: string
    render: (props: ToolbarItemRenderProps) => ReactNode
}

/** 插件初始化上下文：只暴露注册与读取能力，不直接访问内核状态 */
export interface PluginSetupContext {
    registerCommand: (command: EditorCommand) => () => void
    on: <K extends EditorEventName>(name: K, handler: EditorEventHandler<K>) => () => void
    addHook: <K extends EditorHookName>(name: K, handler: EditorHookHandler<K>) => () => void
    registerToolbarItem: (item: ToolbarItemDefinition) => () => void
    getPath: () => string
    getCapabilities: () => ReadonlySet<string>
}

/** 编辑器插件：setup 可返回清理函数，运行时会在卸载或插件替换时调用 */
export interface MarkdownEditorPlugin {
    name: string
    setup: (context: PluginSetupContext) => void | (() => void)
}

/** 运行时公共面：句柄、插件上下文与组件共用同一实现 */
export interface EditorRuntime {
    getEditor: () => Editor | null
    setEditor: (editor: Editor | null) => void
    getPath: () => string
    setPath: (path: string) => void
    getCapabilities: () => ReadonlySet<string>
    setCapabilities: (capabilities: ReadonlySet<string>) => void
    getRevision: () => number
    subscribe: (listener: () => void) => () => void
    on: <K extends EditorEventName>(name: K, handler: EditorEventHandler<K>) => () => void
    off: <K extends EditorEventName>(name: K, handler: EditorEventHandler<K>) => void
    emit: <K extends EditorEventName>(name: K, payload: EditorEventMap[K]) => void
    addHook: <K extends EditorHookName>(name: K, handler: EditorHookHandler<K>) => () => void
    runHook: <K extends EditorHookName>(name: K, payload: EditorHookMap[K]) => Promise<boolean>
    registerCommand: (command: EditorCommand) => () => void
    getCommands: () => readonly EditorCommand[]
    getSlashCommands: () => readonly EditorCommand[]
    executeCommand: (id: string, payload?: EditorCommandPayload) => boolean
    registerToolbarItem: (item: ToolbarItemDefinition) => () => void
    getToolbarItem: (id: string) => ToolbarItemDefinition | undefined
    getToolbarItems: () => readonly ToolbarItemDefinition[]
    getCommand: (id: string) => EditorCommand | undefined
}
