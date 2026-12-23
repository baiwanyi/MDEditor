/**
 * 浏览器宿主适配器：提供直接在内存中读写 Markdown 的本地实现，以及基于 postMessage 的跨窗口实现。
 * 复用约定：复用 @/core/docCodec 的块级快照与回写算法，宿主只需提供 load / save 两个持久化回调；
 * 跨窗口实现只承担核心同步协议，扩展能力由消费方在 host 对象上按 EditorHost 契约补充。
 * 关键约束：local 适配器不内置任何持久化或文件访问，调用方负责存储与版本冲突裁决；
 * 状态推送由 emit 显式触发，避免回写回声把用户输入中的选区与浮层打断。
 */
import { applyBlockEdits, buildEdits, readEditorSnapshot } from '@/core/docCodec'
import { isEditorInsertPayload, isEditorRevealPayload, isEditorSnapshotMessage } from '@/core/types/editor'
import type { EditorDocSnapshot, EditorSnapshotMessage } from '@/core/types/editor'
import type { EditorHostMethodName, RequestMessage, ResponseMessage, StateMessage } from '@/core/types/messages'
import { EDITOR_HOST_PROTOCOL_VERSION } from '@/host/contract'
import type { EditorHost, EditorStatePayload } from '@/host/contract'

/** 本地文档读写回调 */
export interface LocalHostOptions {
    load(): Promise<{ content: string; version: number }>
    save(markdown: string): Promise<void>
    assetPrefix?: string
    resolveAssetUrl?(ref: string): string
}

/** 本地适配器：在内存 Markdown 上执行块级回写，并暴露主动推送通道 */
export interface LocalHost extends EditorHost {
    emit(state: EditorStatePayload): void
    getMarkdown(): string
}

/** 创建浏览器本地适配器：适合已有后端保存接口或本地文档状态的 Web 项目 */
export function createLocalHost(options: LocalHostOptions): LocalHost {
    let markdown = ''
    let version = 0
    let isLoaded = false
    const listeners = new Set<(state: EditorStatePayload) => void>()
    const emit = (state: EditorStatePayload): void => {
        for (const listener of listeners) {
            listener(state)
        }
    }
    const ensureLoaded = async (): Promise<void> => {
        if (!isLoaded) {
            const loaded = await options.load()
            markdown = loaded.content
            version = loaded.version
            isLoaded = true
        }
    }
    return {
        protocolVersion: EDITOR_HOST_PROTOCOL_VERSION,
        capabilities: [],
        getSnapshot: async (path): Promise<EditorSnapshotMessage> => {
            await ensureLoaded()
            const snapshot = await readEditorSnapshot(markdown, version, path)
            return { ...snapshot, assetPrefix: options.assetPrefix ?? '' }
        },
        applyChanges: async (
            request,
        ): Promise<{ appliedBlocks: number; stale: boolean; version: number; blocks: EditorDocSnapshot['blocks'] }> => {
            await ensureLoaded()
            if (request.version !== version) {
                return { appliedBlocks: 0, stale: true, version, blocks: [] }
            }
            const edits = await buildEdits(markdown, request.edits)
            const next = applyBlockEdits(markdown, edits)
            if (next !== markdown) {
                await options.save(next)
                markdown = next
                version += 1
            }
            const snapshot = await readEditorSnapshot(markdown, version, request.path)
            return { appliedBlocks: edits.length, stale: false, version, blocks: snapshot.blocks }
        },
        save: async (): Promise<{ saved: boolean }> => {
            await ensureLoaded()
            await options.save(markdown)
            return { saved: true }
        },
        reportSelection: (): Promise<void> => Promise.resolve(),
        onState: (listener): (() => void) => {
            listeners.add(listener)
            return (): void => {
                listeners.delete(listener)
            }
        },
        resolveAssetUrl:
            options.resolveAssetUrl === undefined
                ? undefined
                : (ref: string): string => options.resolveAssetUrl?.(ref) ?? ref,
        emit,
        getMarkdown: (): string => markdown,
    }
}

/** 跨窗口 postMessage 适配器配置 */
export interface PostMessageHostOptions {
    target?: Window
    channel?: string
    timeoutMs?: number
}

/** 创建基于 postMessage 的核心同步适配器：适用于iframe 或独立窗口内嵌编辑器 */
export function createPostMessageHost(options: PostMessageHostOptions = {}): EditorHost {
    const target = options.target ?? window.parent
    const channel = options.channel ?? 'mdeditor'
    const timeoutMs = options.timeoutMs ?? 10_000
    const pending = new Map<
        string,
        { resolve: (payload: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
    >()
    const stateListeners = new Set<(state: EditorStatePayload) => void>()

    window.addEventListener('message', (event: MessageEvent) => {
        const message: unknown = event.data
        const isEnvelope =
            typeof message === 'object' && message !== null && (message as { channel?: unknown }).channel === channel
        if (!isEnvelope) {
            return
        }
        const envelope = message as { type?: unknown; reqId?: unknown }
        if (envelope.type === 'state') {
            const state = message as StateMessage
            if (isEditorStatePayload(state.payload)) {
                for (const listener of stateListeners) {
                    listener(state.payload)
                }
            }
            return
        }
        if (envelope.type !== 'response' || typeof envelope.reqId !== 'string') {
            return
        }
        const entry = pending.get(envelope.reqId)
        if (entry === undefined) {
            return
        }
        clearTimeout(entry.timer)
        pending.delete(envelope.reqId)
        const response = message as ResponseMessage
        if (!response.ok) {
            entry.reject(new Error(response.error?.message ?? '宿主返回未知错误'))
            return
        }
        entry.resolve(response.payload)
    })

    const send = <T>(method: EditorHostMethodName, payload?: unknown): Promise<T> => {
        const reqId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
        return new Promise<T>((resolve, reject) => {
            const timer = setTimeout(() => {
                pending.delete(reqId)
                reject(new Error(`宿主请求超时：${method}（${timeoutMs}ms）`))
            }, timeoutMs)
            pending.set(reqId, { resolve: (value): void => resolve(value as T), reject, timer })
            const request: RequestMessage = { type: 'request', reqId, method, payload }
            target.postMessage({ channel, ...request }, '*')
        })
    }

    return {
        protocolVersion: EDITOR_HOST_PROTOCOL_VERSION,
        getSnapshot: (): Promise<EditorSnapshotMessage> => send('editor/snapshot'),
        applyChanges: (request): Promise<Awaited<ReturnType<EditorHost['applyChanges']>>> =>
            send('editor/change', request),
        save: (): Promise<{ saved: boolean }> => send('editor/save'),
        reportSelection: (request): Promise<void> => send('editor/selection', request),
        onState: (listener): (() => void) => {
            stateListeners.add(listener)
            return (): void => {
                stateListeners.delete(listener)
            }
        },
    }
}

/** 收窄 postMessage 状态载荷：只接受四类已定义事件 */
function isEditorStatePayload(payload: unknown): payload is EditorStatePayload {
    return (
        isEditorSnapshotMessage(payload) ||
        isEditorInsertPayload(payload) ||
        isEditorRevealPayload(payload) ||
        (typeof payload === 'object' && payload !== null && (payload as { kind?: unknown }).kind === 'query')
    )
}
