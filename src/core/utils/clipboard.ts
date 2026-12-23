/**
 * 剪贴板写入纯工具：只负责把文本送入系统剪贴板，不产生任何界面提示。
 * 复用约定：界面层的「复制并提示」组合见 @/ui/clipboard，核心层不依赖 React 或 sonner；
 * 调用方据返回值自行决定是否提示成功。
 * 关键约束：失败返回 false 而不抛错，避免复制失败被当成业务异常中断流程。
 */
export async function copyToClipboard(content: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(content)
        return true
    } catch {
        return false
    }
}
