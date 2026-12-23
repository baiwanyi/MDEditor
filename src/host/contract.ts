/**
 * 编辑器宿主契约：定义编辑器内核与任意宿主之间的唯一交互面。
 * 复用约定：必选方法覆盖文档快照、块级回写、保存与选区上报；可选能力由 capabilities 声明，
 * 前端据此决定是否渲染批注、AI 查询、上传与宿主动作入口；载荷类型复用 @/core/types/editor。
 * 关键约束：path 与 version 均为不透明值，内核不解析路径、不解释版本语义；
 * 所有入站消息由宿主负责校验与白名单过滤，onState 只接受本契约声明的四种状态载荷。
 */
import type {
    AddAnnotationRequest,
    AnnotationIdRequest,
    AnnotationRecord,
    EditorChangeRequest,
    EditorChangeResult,
    EditorChatContextRequest,
    EditorChatContextResult,
    EditorInsertPayload,
    EditorQueryDelta,
    EditorQueryDone,
    EditorQueryHistoryResult,
    EditorQueryRequest,
    EditorRevealPayload,
    EditorSelectionRequest,
    EditorSnapshotMessage,
} from '@/core/types/editor'
import type { ToastLevel } from '@/core/types/messages'
import type { UploadResult } from '@/core/types/upload'

export const EDITOR_HOST_PROTOCOL_VERSION = 1 as const

/** 全部可选能力的固定清单：配置校验与能力合并共用同一份来源 */
export const EDITOR_CAPABILITIES = [
    'annotations',
    'aiQuery',
    'chatContext',
    'copyDocument',
    'sendToCodeBuddy',
    'upload',
    'openText',
    'openLink',
    'openLocalMarkdown',
] as const

/** 可由宿主按需启用或禁用的编辑器扩展能力 */
export type EditorCapability = (typeof EDITOR_CAPABILITIES)[number]

/** 宿主推送到编辑器的状态载荷：与原有 state 通道的四类事件一一对应 */
export type EditorStatePayload =
    | { kind: 'snapshot'; message: EditorSnapshotMessage }
    | { kind: 'insert'; payload: EditorInsertPayload }
    | { kind: 'reveal'; payload: EditorRevealPayload }
    | { kind: 'query'; delta: EditorQueryDelta | EditorQueryDone }

/** 编辑器对外通知器：默认由 sonner 实现，宿主可替换 */
export interface EditorNotifier {
    info(message: string): void
    success(message: string): void
    warning(message: string): void
    error(message: string): void
    dismiss(id?: string | number): void
}

/** 宿主适配器：编辑器内核唯一依赖的外部能力集合 */
export interface EditorHost {
    readonly protocolVersion: typeof EDITOR_HOST_PROTOCOL_VERSION
    readonly capabilities?: readonly EditorCapability[]
    getSnapshot(path: string): Promise<EditorSnapshotMessage>
    applyChanges(request: EditorChangeRequest): Promise<EditorChangeResult>
    save(path: string): Promise<{ saved: boolean }>
    reportSelection(request: EditorSelectionRequest): Promise<void>
    onState(listener: (state: EditorStatePayload) => void): () => void
    resolveAssetUrl?(ref: string): string
    toast?(level: ToastLevel, message: string): void

    listAnnotations?(path: string): Promise<{ items: AnnotationRecord[] }>
    addAnnotation?(request: AddAnnotationRequest): Promise<void>
    updateAnnotation?(request: AnnotationIdRequest): Promise<void>
    removeAnnotation?(request: AnnotationIdRequest): Promise<void>
    queryAi?(request: EditorQueryRequest): Promise<void>
    abortQuery?(clientId: string): Promise<void>
    queryHistory?(): Promise<EditorQueryHistoryResult>
    addChatContext?(request: EditorChatContextRequest): Promise<EditorChatContextResult>
    addDocumentToChat?(): Promise<EditorChatContextResult>
    copyDocument?(): Promise<{ text: string }>
    sendToCodeBuddy?(): Promise<{ sent: boolean }>
    openText?(): Promise<void>
    openLink?(url: string): Promise<void>
    openLocalMarkdown?(href: string): Promise<void>
    uploadBytes?(items: readonly { name: string; dataBase64: string }[]): Promise<UploadResult>
}
