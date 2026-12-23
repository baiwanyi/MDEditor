/**
 * 配置错误：编辑器创建期、主题解析与命令式入口校验失败时抛出。
 * 复用约定：配置层、主题层与入口层统一抛出该类型，不依赖 React、DOM 或宿主 API。
 * 关键约束：消息统一带 `[mdeditor]` 前缀并保留调用栈，调用方按类型捕获即可区分配置问题与运行错误。
 */
export class EditorConfigError extends Error {
    constructor(message: string) {
        super(`[mdeditor] ${message}`)
        this.name = 'EditorConfigError'
    }
}
