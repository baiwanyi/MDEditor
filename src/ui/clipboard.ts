/**
 * 界面侧剪贴板组合：在纯写入能力之上叠加成功与失败提示。
 * 复用约定：复用 @/core/utils/clipboard 的 copyToClipboard 与 @/ui/Toast 的提示出口；
 * 纯逻辑模块只允许引用核心工具，不得把本文件带进非界面依赖图。
 * 关键约束：成功文案由调用方给，失败统一提示且不抛错，避免复制失败打断编辑流程。
 */
import { copyToClipboard } from '@/core/utils/clipboard'
import { toastError, toastSuccess } from '@/ui/Toast'

/** 复制并提示结果：成功文案由调用方给，失败统一一句；需要按钮态反馈的场景请直接用 copyToClipboard */
export async function copyWithToast(content: string, successMessage: string): Promise<boolean> {
    const isCopied = await copyToClipboard(content)
    if (isCopied) {
        toastSuccess(successMessage)
        return true
    }
    toastError('复制失败，请检查剪贴板权限')
    return false
}
