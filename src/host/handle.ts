/**
 * 编辑器对外句柄：允许宿主或命令式入口在组件之外触发落盘、读取、编辑与扩展操作。
 * 复用约定：内核句柄与组件对外句柄在 host/handle 与 plugins/types 之间共享方法命名，
 * 事件订阅与命令执行委托给编辑器运行时，主题切换由组件外层补充。
 * 关键约束：内容写入只作用于当前编辑器实例并通过既有回写链路落盘；
 * getMarkdown 依赖宿主 copyDocument 能力，缺失时显式拒绝，不做本地伪序列化兜底。
 */
import type { EditorInsertContent } from '@/core/types/editor'
import type { EditorCommandPayload, EditorEventHandler, EditorEventName } from '@/plugins/types'
import type { ThemeInput } from '@/theme/types'

/** 内核句柄：编辑区组件内部产出，供组件外层包装主题能力 */
export interface EditorCoreHandle {
    flush(): Promise<boolean>
    reload(): Promise<void>
    insertContent(content: EditorInsertContent): void
    getMarkdown(): Promise<string>
    getSelectedText(): string
    insertText(text: string): void
    focus(): void
    blur(): void
    undo(): void
    redo(): void
    exec(name: string, payload?: EditorCommandPayload): boolean
    on<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): () => void
    off<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): void
}

/** 对外句柄：React ref、onReady 与命令式实例共用 */
export interface MarkdownEditorHandle extends EditorCoreHandle {
    setTheme(theme: ThemeInput): void
}
