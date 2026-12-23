/**
 * VSCode Webview 适配器：把 EditorHost 契约映射到宿主既有的 editor/* 请求与 state 通道。
 * 复用约定：请求经 bridge.ts 的 acquireVsCodeApi 发送并等待 reqId 响应；宿主推送的 editor
 * 通道按载荷形态分发给 onState 订阅者；可选能力由宿主的注册情况决定。
 * 关键约束：acquireVsCodeApi 只在本适配器内调用，编辑器内核不感知 VSCode；
 * 状态载荷分类只识别 snapshot / insert / reveal / query 四类，畸形消息一律丢弃。
 */
import { isEditorInsertPayload, isEditorRevealPayload, isEditorSnapshotMessage } from '@/core/types/editor'
import type { EditorQueryDelta, EditorQueryDone } from '@/core/types/editor'
import { resolveZhaiSrc } from '@/core/utils/zhaiPath'
import { EDITOR_HOST_PROTOCOL_VERSION } from '@/host/contract'
import type { EditorCapability, EditorHost, EditorStatePayload } from '@/host/contract'
import { onState, request } from './bridge'

/** 默认开放全部可选能力，宿主可按需收窄 */
const ALL_CAPABILITIES: readonly EditorCapability[] = [
    'annotations',
    'aiQuery',
    'chatContext',
    'copyDocument',
    'sendToCodeBuddy',
    'upload',
    'openText',
    'openLink',
    'openLocalMarkdown',
]

/** VSCode Webview 适配器配置 */
export interface VscodeWebviewHostOptions {
    capabilities?: readonly EditorCapability[]
    /** @zhai/ 引用的 webview 基址前缀，由宿主注入 */
    assetPrefix?: string
}

/** 收窄查询流式载荷：kind 为 query 时交由 useDocumentQuery 做字段级校验 */
function isQueryPayload(payload: unknown): payload is EditorQueryDelta | EditorQueryDone {
    return typeof payload === 'object' && payload !== null && (payload as { kind?: unknown }).kind === 'query'
}

/** 把宿主 state 通道的状态载荷转换成编辑器内核的统一形态 */
function toStatePayload(payload: unknown): EditorStatePayload | null {
    if (isEditorSnapshotMessage(payload)) {
        return { kind: 'snapshot', message: payload }
    }
    if (isEditorInsertPayload(payload)) {
        return { kind: 'insert', payload }
    }
    if (isEditorRevealPayload(payload)) {
        return { kind: 'reveal', payload }
    }
    if (isQueryPayload(payload)) {
        return { kind: 'query', delta: payload }
    }
    return null
}

/** 创建面向 VSCode Webview 宿主的 EditorHost 实现 */
export function createVscodeWebviewHost(options: VscodeWebviewHostOptions = {}): EditorHost {
    const assetPrefix = options.assetPrefix ?? ''
    return {
        protocolVersion: EDITOR_HOST_PROTOCOL_VERSION,
        capabilities: options.capabilities ?? ALL_CAPABILITIES,
        getSnapshot: (): Promise<Awaited<ReturnType<EditorHost['getSnapshot']>>> => request('editor/snapshot'),
        applyChanges: (payload): Promise<Awaited<ReturnType<EditorHost['applyChanges']>>> =>
            request('editor/change', payload),
        save: (): Promise<Awaited<ReturnType<EditorHost['save']>>> => request('editor/save'),
        reportSelection: (payload): Promise<void> => request('editor/selection', payload),
        onState: (listener): (() => void) =>
            onState((message) => {
                const payload = toStatePayload(message.payload)
                if (payload !== null) {
                    listener(payload)
                }
            }),
        resolveAssetUrl: (ref): string => (assetPrefix === '' ? ref : resolveZhaiSrc(ref, assetPrefix)),
        listAnnotations: (): Promise<Awaited<ReturnType<NonNullable<EditorHost['listAnnotations']>>>> =>
            request('editor/annotations'),
        addAnnotation: (payload): Promise<void> => request('editor/annotation/add', payload),
        updateAnnotation: (payload): Promise<void> => request('editor/annotation/update', payload),
        removeAnnotation: (payload): Promise<void> => request('editor/annotation/remove', payload),
        queryAi: (payload): Promise<void> => request('editor/query', payload),
        abortQuery: (clientId): Promise<void> => request('editor/query/abort', { clientId }),
        queryHistory: (): Promise<Awaited<ReturnType<NonNullable<EditorHost['queryHistory']>>>> =>
            request('editor/query/history'),
        addChatContext: (payload): Promise<Awaited<ReturnType<NonNullable<EditorHost['addChatContext']>>>> =>
            request('editor/chat/context', payload),
        addDocumentToChat: (): Promise<Awaited<ReturnType<NonNullable<EditorHost['addDocumentToChat']>>>> =>
            request('editor/chat/document'),
        copyDocument: (): Promise<Awaited<ReturnType<NonNullable<EditorHost['copyDocument']>>>> =>
            request('editor/copyDocument'),
        sendToCodeBuddy: (): Promise<Awaited<ReturnType<NonNullable<EditorHost['sendToCodeBuddy']>>>> =>
            request('editor/sendToCodeBuddy'),
        openText: (): Promise<void> => request('editor/openText'),
        openLink: (url): Promise<void> => request('editor/openLink', { url }),
        openLocalMarkdown: (href): Promise<void> => request('editor/openLocalMarkdown', { href }),
        uploadBytes: (items): Promise<Awaited<ReturnType<NonNullable<EditorHost['uploadBytes']>>>> =>
            request('upload/bytes', { items }, 60_000),
    }
}
