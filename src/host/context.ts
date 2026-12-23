/**
 * 宿主上下文：把解析后的配置、宿主能力与扩展运行时以 React Context 注入组件树。
 * 复用约定：内部所有 hooks 统一经 useEditorContext / useEditorHost / useEditorRuntime / useEditorOptions 读取，
 * 不直接访问全局桥或宿主 API；缺少上下文时抛出明确错误，避免静默挂起请求。
 * 关键约束：Context 只承载配置与运行时引用，不持有文档状态；多实例并存时各自独立。
 */
import { createContext, useContext } from 'react'
import type { EditorHost, EditorNotifier } from '@/host/contract'
import type { ResolvedOptions } from '@/options/types'
import type { EditorRuntime } from '@/plugins/types'

/** 编辑器内部上下文值：解析后的配置、宿主、通知器与运行时 */
export interface EditorContextValue {
    host: EditorHost
    notifier: EditorNotifier
    capabilities: ReadonlySet<string>
    path: string
    syncDebounceMs: number
    options: ResolvedOptions
    runtime: EditorRuntime
}

export const EditorHostContext = createContext<EditorContextValue | null>(null)

/** 读取当前编辑器的上下文；必须在 MarkdownEditor 内部调用 */
export function useEditorContext(): EditorContextValue {
    const value = useContext(EditorHostContext)
    if (value === null) {
        throw new Error('编辑器宿主上下文缺失：请在 MarkdownEditor 内部使用该能力')
    }
    return value
}

/** 读取宿主适配器 */
export function useEditorHost(): EditorHost {
    return useEditorContext().host
}

/** 读取解析后的完整配置 */
export function useEditorOptions(): ResolvedOptions {
    return useEditorContext().options
}

/** 读取扩展运行时（命令、事件、hook 与工具条注册表） */
export function useEditorRuntime(): EditorRuntime {
    return useEditorContext().runtime
}

/** 判断指定可选能力是否可用 */
export function useEditorCapability(capability: string): boolean {
    return useEditorContext().capabilities.has(capability)
}
