/**
 * 命令式挂载入口：在指定容器渲染 React 编辑器并返回可编程实例。
 * 复用约定：内核与 React 组件完全共用，实例方法代理到 onReady 句柄；
 * 支持在就绪前注册事件订阅，待首帧句柄可用后自动挂接。
 * 关键约束：el 必须是 HTMLElement，非法入参抛 EditorConfigError；
 * 同步编辑类方法在首帧前为空操作，需要确切结果时先 await ready 或使用异步方法。
 */
import { createRoot } from 'react-dom/client'
import type { EditorInsertContent } from '@/core/types/editor'
import { EditorConfigError } from '@/errors'
import type { MarkdownEditorHandle } from '@/host/handle'
import { resolveOptions } from '@/options/resolveOptions'
import type { MarkdownEditorOptions } from '@/options/types'
import type { EditorCommandPayload, EditorEventHandler, EditorEventName } from '@/plugins/types'
import type { ThemeInput } from '@/theme/types'
import { MarkdownEditor } from './MarkdownEditor'

export interface CreateMarkdownEditorOptions extends MarkdownEditorOptions {
    /** 挂载容器：组件会渲染到该元素内部 */
    el: HTMLElement
}

export interface MarkdownEditorInstance extends MarkdownEditorHandle {
    /** 首次渲染并取得句柄后兑现 */
    ready: Promise<MarkdownEditorHandle>
    /** 卸载组件并释放实例方法绑定 */
    destroy: () => void
}

/** 在容器内挂载编辑器并返回实例方法 */
export function createMarkdownEditor(input: CreateMarkdownEditorOptions): MarkdownEditorInstance {
    if (typeof input !== 'object' || input === null) {
        throw new EditorConfigError('createMarkdownEditor 参数必须是对象')
    }
    const { el: container, ...editorOptions } = input
    if (!(container instanceof HTMLElement)) {
        throw new EditorConfigError('createMarkdownEditor 需要传入 HTMLElement 作为 options.el')
    }
    // 创建根之前先同步校验配置：非法配置立即抛 EditorConfigError，而不是在 React 渲染阶段报错
    resolveOptions(editorOptions)
    const root = createRoot(container)
    let current: MarkdownEditorHandle | null = null
    let resolveReady: (handle: MarkdownEditorHandle) => void = (): void => undefined
    const ready = new Promise<MarkdownEditorHandle>((resolve): void => {
        resolveReady = resolve
    })
    const pendingSubscriptions = new Set<() => void>()
    root.render(
        <MarkdownEditor
            options={editorOptions}
            onReady={(handle): void => {
                current = handle
                resolveReady(handle)
            }}
        />,
    )
    return {
        ready,
        destroy: (): void => {
            current = null
            root.unmount()
        },
        flush: async (): Promise<boolean> => (await ready).flush(),
        reload: async (): Promise<void> => {
            await (await ready).reload()
        },
        insertContent: (content: EditorInsertContent): void => {
            current?.insertContent(content)
        },
        getMarkdown: async (): Promise<string> => (await ready).getMarkdown(),
        getSelectedText: (): string => current?.getSelectedText() ?? '',
        insertText: (text: string): void => {
            current?.insertText(text)
        },
        focus: (): void => {
            current?.focus()
        },
        blur: (): void => {
            current?.blur()
        },
        undo: (): void => {
            current?.undo()
        },
        redo: (): void => {
            current?.redo()
        },
        exec: (name: string, payload?: EditorCommandPayload): boolean => current?.exec(name, payload) ?? false,
        on<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): () => void {
            if (current !== null) {
                return current.on(name, handler)
            }
            let off: (() => void) | null = null
            let isCancelled = false
            const dispose = (): void => {
                isCancelled = true
                pendingSubscriptions.delete(dispose)
                off?.()
            }
            pendingSubscriptions.add(dispose)
            void ready.then((handle): void => {
                pendingSubscriptions.delete(dispose)
                if (!isCancelled) {
                    off = handle.on(name, handler)
                }
            })
            return dispose
        },
        off<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): void {
            current?.off(name, handler)
        },
        setTheme: (theme: ThemeInput): void => {
            current?.setTheme(theme)
        },
    }
}
