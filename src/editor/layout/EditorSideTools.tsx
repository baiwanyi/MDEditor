/**
 * 编辑器右侧工具栏：把撤销重做、文档动作与标题导航固定为一个整体，统一挂在滚动区之外。
 * 复用约定：按钮组与标题导航各自的渲染与交互保持独立，本容器只负责定位与上下排列；
 * 文档动作在上、标题导航在下，两者都相对本容器，不再各自 absolute 定位。
 * 关键约束：定位基准是 .zhai-editor（position: relative）而不是滚动区，否则会随正文滚走；
 * 撤销重做可用性经 useEditorState 订阅事务，点击后命令链自己把焦点交回正文；
 * 标题多时展开面板从导航顶部向左展开，不覆盖上方按钮；容器贴右上角且右对齐，不挤压正文。
 */
import { useEditorState } from '@tiptap/react'
import { Redo2, Undo2 } from 'lucide-react'
import { Button } from '@/ui/Button'
import { DocumentActions } from './DocumentActions'
import { HeadingNav } from './HeadingNav'
import type { HeadingItem } from '../hooks/useHeadingOutline'
import type { Editor } from '@tiptap/core'
import type { JSX } from 'react'

export interface EditorSideToolsProps {
    editor: Editor | null
    items: readonly HeadingItem[]
    onSelect: (item: HeadingItem) => void
    onAddDocumentToChat: () => void
    onSendToCodeBuddy: () => void
    onCopyDocument: () => void
}

export function EditorSideTools({
    editor,
    items,
    onSelect,
    onAddDocumentToChat,
    onSendToCodeBuddy,
    onCopyDocument,
}: EditorSideToolsProps): JSX.Element {
    const historyState = useEditorState({
        editor,
        selector: ({ editor: current }): { canUndo: boolean; canRedo: boolean } => ({
            canUndo: current?.can().undo() ?? false,
            canRedo: current?.can().redo() ?? false,
        }),
    })
    const canUndo = historyState?.canUndo ?? false
    const canRedo = historyState?.canRedo ?? false

    return (
        <div className="absolute right-4 top-4 z-10 flex flex-col items-end gap-2">
            <div className="flex items-center gap-0.5 rounded-lg bg-popover p-0.5 shadow-sm">
                <Button
                    variant="ghost"
                    size="icon-sm"
                    tooltip="撤销"
                    aria-label="撤销"
                    disabled={!canUndo}
                    onClick={(): void => {
                        editor?.chain().focus().undo().run()
                    }}
                >
                    <Undo2 className="size-3.5" />
                </Button>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    tooltip="重做"
                    aria-label="重做"
                    disabled={!canRedo}
                    onClick={(): void => {
                        editor?.chain().focus().redo().run()
                    }}
                >
                    <Redo2 className="size-3.5" />
                </Button>
                <DocumentActions
                    onAddDocumentToChat={onAddDocumentToChat}
                    onSendToCodeBuddy={onSendToCodeBuddy}
                    onCopyDocument={onCopyDocument}
                />
            </div>
            <HeadingNav items={items} onSelect={onSelect} />
        </div>
    )
}
