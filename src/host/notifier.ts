/**
 * 通知器默认实现：把编辑器的提示请求转发到 sonner。
 * 复用约定：实现 @/host/contract 的 EditorNotifier，宿主可替换成自己的消息通道；
 * 复用 @/ui/Toast 的提示封装，保证与既有界面文案和去重口径一致。
 * 关键约束：宿主未提供 toast 回调时走默认实现；通知失败不得影响文档回写。
 */
import type { EditorNotifier } from '@/host/contract'
import { toastDismiss, toastError, toastInfo, toastSuccess, toastWarning } from '@/ui/Toast'

/** 创建默认通知器：直接使用 sonner 提示出口 */
export function createDefaultNotifier(): EditorNotifier {
    return {
        info: (message: string): void => {
            toastInfo(message)
        },
        success: (message: string): void => {
            toastSuccess(message)
        },
        warning: (message: string): void => {
            toastWarning(message)
        },
        error: (message: string): void => {
            toastError(message)
        },
        dismiss: (id?: string | number): void => {
            toastDismiss(id)
        },
    }
}
