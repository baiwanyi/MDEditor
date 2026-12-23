/**
 * 编辑区快捷键接管：查找、保存、撤销重做与块级移动 / 复制。
 * 复用约定：保存先走 beforeSave hook 与 useEditorDocument 的 flush 再请求宿主 editor/save，
 * 保存完成后广播 save 事件，块操作走 blockMutations；失败提示统一用 sonner。
 * 关键约束：beforeSave 任一处理器返回 false 即取消本次保存；webview 内没有原生查找条与保存入口，必须自己接管；
 * 键位按 event.code 判定——中文输入法组合期间 event.key 可能是 'Process'，按 key 判会漏掉保存；
 * 撤销重做只在正文聚焦时接管，避免抢走弹窗输入框与原文 textarea 的原生撤销；
 * AltGr 在部分布局下会带 ctrlKey，不能当快捷键；监听挂在 window 上，卸载必须摘除。
 */
import { useCallback, useEffect, useRef } from 'react'
import { useEditorContext } from '@/host/context'
import { toastError } from '@/ui/Toast'
import type { Editor } from '@tiptap/core'
import { duplicateBlock, moveBlock } from '../blocks/blockMutations'
import { readTopBlockPos } from '../blocks/blockQueries'

/** 保存失败兜底文案：宿主未就绪、超时与落盘被拒共用同一口径，不让用户猜是没保存还是没反应 */
const MESSAGE_SAVE_FAILED = '保存失败：请确认文件未被占用或设为只读'

export function useEditorShortcuts(
    flush: () => Promise<boolean>,
    openSearch: () => void,
    path: string,
    editor: Editor | null,
): void {
    const { host, runtime } = useEditorContext()
    /** 保存在途标记：一次性保存请求要等 flush 回来才发，期间再次触发只会重复落盘 */
    const isSavingRef = useRef(false)

    const handleSave = useCallback(async (): Promise<void> => {
        if (isSavingRef.current) {
            return
        }
        isSavingRef.current = true
        try {
            const isAllowed = await runtime.runHook('beforeSave', { path })
            if (!isAllowed) {
                return
            }
            // 先把防抖窗口里的输入回写进 TextDocument，再让宿主落盘：
            // autoSave 关闭时这是唯一能真正写文件的路径
            await flush()
            const result = await host.save(path)
            runtime.emit('save', { path, saved: result.saved })
            if (!result.saved) {
                toastError(MESSAGE_SAVE_FAILED)
            }
        } catch {
            // 宿主未就绪、超时与同步抛错都走同一套文案，不让用户猜是没保存还是没反应
            runtime.emit('save', { path, saved: false })
            toastError(MESSAGE_SAVE_FAILED)
        } finally {
            isSavingRef.current = false
        }
    }, [flush, host, path, runtime])

    useEffect(() => {
        const handleShortcut = (event: KeyboardEvent): void => {
            if (!event.ctrlKey && !event.metaKey) {
                return
            }
            // AltGr 在部分键盘布局下会同时带上 ctrlKey，不能当快捷键吞掉
            if (event.altKey) {
                return
            }
            if (event.code === 'KeyF') {
                event.preventDefault()
                // 长按会持续补发 repeat 事件：重复打开会把查找面板的输入与高亮反复重置
                if (!event.repeat) {
                    openSearch()
                }
                return
            }
            if (event.code === 'KeyS') {
                event.preventDefault()
                // 同理：长按 Ctrl+S 每一下都 flush + save，只会让宿主反复落盘同一个版本
                if (!event.repeat) {
                    void handleSave()
                }
                return
            }
            // 以下快捷键只作用于正文：弹窗输入框与原文 textarea 保留浏览器原生撤销
            if (event.isComposing || editor === null || editor.isDestroyed) {
                return
            }
            const active = document.activeElement
            if (!(active instanceof Node) || !editor.view.dom.contains(active)) {
                return
            }
            if (event.code === 'KeyZ') {
                event.preventDefault()
                if (!event.repeat) {
                    if (event.shiftKey) {
                        editor.commands.redo()
                    } else {
                        editor.commands.undo()
                    }
                }
                return
            }
            if (event.code === 'KeyY' && event.shiftKey) {
                event.preventDefault()
                if (!event.repeat) {
                    editor.commands.redo()
                }
                return
            }
            // 块移动与复制统一带 Shift，避开不带修饰键的常规编辑操作
            if (!event.shiftKey) {
                return
            }
            const top = readTopBlockPos(editor)
            if (top === null) {
                return
            }
            if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
                event.preventDefault()
                if (!event.repeat) {
                    moveBlock(editor, top, event.code === 'ArrowUp' ? 'up' : 'down')
                }
                return
            }
            if (event.code === 'KeyD') {
                event.preventDefault()
                if (!event.repeat) {
                    duplicateBlock(editor, top)
                }
            }
        }
        window.addEventListener('keydown', handleShortcut)
        return (): void => {
            window.removeEventListener('keydown', handleShortcut)
        }
    }, [editor, handleSave, openSearch])
}
