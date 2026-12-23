/**
 * 编辑器与宿主之间的消息信封：请求-响应带 reqId 以支持并发匹配、超时与错误定位。
 * 复用约定：方法名收窄为编辑器自身的 18 个方法，宿主的 request/onState 实现据此分发；
 * 与 @/core/types/editor 的载荷类型共同构成完整跨进程协议。
 * 关键约束：入站消息一律经类型守卫收窄，不直接信任透传数据。
 */
export interface RequestMessage {
    type: 'request'
    reqId: string
    method: EditorHostMethodName
    payload?: unknown
}

export interface ResponseMessage {
    type: 'response'
    reqId: string
    ok: boolean
    payload?: unknown
    error?: {
        code: string
        message: string
    }
}

/** 宿主 → 编辑器的状态广播信封 */
export interface StateMessage {
    type: 'state'
    channel: 'editor'
    payload: unknown
}

/** 宿主 → 编辑器的流式增量信封 */
export interface StreamMessage {
    type: 'stream'
    reqId: string
    delta: string
    done: boolean
}

/** 操作反馈级别：与界面提示入口一一对应 */
export type ToastLevel = 'info' | 'success' | 'warning' | 'error'

/** 编辑器宿主支持的方法名全集 */
export type EditorHostMethodName =
    | 'editor/annotation/add'
    | 'editor/annotation/remove'
    | 'editor/annotation/update'
    | 'editor/annotations'
    | 'editor/change'
    | 'editor/chat/context'
    | 'editor/chat/document'
    | 'editor/copyDocument'
    | 'editor/openLink'
    | 'editor/openLocalMarkdown'
    | 'editor/openText'
    | 'editor/query'
    | 'editor/query/abort'
    | 'editor/query/history'
    | 'editor/save'
    | 'editor/selection'
    | 'editor/sendToCodeBuddy'
    | 'editor/snapshot'
    | 'upload/bytes'

/** 收窄请求信封 */
export function isRequestMessage(input: unknown): input is RequestMessage {
    if (typeof input !== 'object' || input === null) {
        return false
    }
    const value = input as { type?: unknown; reqId?: unknown; method?: unknown }
    return value.type === 'request' && typeof value.reqId === 'string' && typeof value.method === 'string'
}

/** 收窄响应信封 */
export function isResponseMessage(input: unknown): input is ResponseMessage {
    if (typeof input !== 'object' || input === null) {
        return false
    }
    const value = input as { type?: unknown; reqId?: unknown; ok?: unknown }
    return value.type === 'response' && typeof value.reqId === 'string' && typeof value.ok === 'boolean'
}

/** 收窄状态广播信封 */
export function isStateMessage(input: unknown): input is StateMessage {
    if (typeof input !== 'object' || input === null) {
        return false
    }
    const value = input as { type?: unknown; channel?: unknown }
    return value.type === 'state' && value.channel === 'editor'
}

/** 收窄流式增量信封 */
export function isStreamMessage(input: unknown): input is StreamMessage {
    if (typeof input !== 'object' || input === null) {
        return false
    }
    const value = input as { type?: unknown; reqId?: unknown; delta?: unknown; done?: unknown }
    return (
        value.type === 'stream' &&
        typeof value.reqId === 'string' &&
        typeof value.delta === 'string' &&
        typeof value.done === 'boolean'
    )
}
