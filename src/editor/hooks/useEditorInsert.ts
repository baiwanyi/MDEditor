/**
 * 富文本插入：接收宿主发来的 insert 消息，图片插节点、其余插文本。
 * 复用约定：与定位、查询共用 state 通道，按 kind 分流；
 * 插入后光标自然落在内容之后，连续插入多个文件时顺序不会颠倒。
 * 关键约束：图片 src 必须保持 `@zhai/` 原始引用——显示地址由 ZhaiImage 的 nodeView 转换，
 * 若在这里换成 webview 地址，保存时就会把临时地址写进 Markdown。
 */
import { useEffect } from 'react'
import type { EditorInsertContent } from '@/core/types/editor'
import { useEditorHost } from '@/host/context'
import type { Editor } from '@tiptap/react'

/** 把图片或文本插入编辑器：图片 src 保持原始引用，显示地址由 ZhaiImage 的 nodeView 转换 */
export function insertEditorContent(editor: Editor, content: EditorInsertContent): void {
    const { image, text } = content
    if (image !== null) {
        editor
            .chain()
            .focus()
            .insertContent({ type: 'image', attrs: { src: image.src, alt: image.alt } })
            .run()
        return
    }
    if (text !== null) {
        editor.chain().focus().insertContent(text).run()
    }
}

export function useEditorInsert(editor: Editor | null): void {
    const host = useEditorHost()
    useEffect(() => {
        if (editor === null) {
            return
        }
        return host.onState((state) => {
            if (state.kind !== 'insert') {
                return
            }
            insertEditorContent(editor, state.payload)
        })
    }, [editor, host])
}
