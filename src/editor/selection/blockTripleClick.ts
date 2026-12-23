/**
 * 三击整块选择：把 ProseMirror 三击从「选词 / 选行」扩展为「选中当前顶层块」。
 * 复用约定：只读 view.state.doc，按顶层块边界构造 TextSelection 或 NodeSelection，不碰 Markdown 与宿主协议；
 * 块起点直接遍历 doc.content 的顶层块区间，空文本块交还默认行为处理。
 * 关键约束：文本块必须落在内容区间 [top + 1, top + nodeSize - 1] 上，落到块边界会抛 RangeError；
 * 非文本块（图片、表格等叶子或复合节点）用 NodeSelection 选中整块，保证块菜单与复制拿到完整节点。
 */
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

/** 三击命中时选中整个顶层块：返回 true 表示已接管，交给 ProseMirror 默认三击行为时返回 false */
export function selectBlockOnTripleClick(view: EditorView, pos: number): boolean {
    const { doc } = view.state
    if (!Number.isFinite(pos)) {
        return false
    }
    let top = 0
    for (let index = 0; index < doc.childCount; index += 1) {
        const node = doc.child(index)
        if (pos >= top && pos < top + node.nodeSize) {
            if (!node.isTextblock) {
                view.dispatch(view.state.tr.setSelection(NodeSelection.create(doc, top)))
                return true
            }
            const from = top + 1
            const to = top + node.nodeSize - 1
            if (from >= to) {
                return false
            }
            view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, from, to)))
            return true
        }
        top += node.nodeSize
    }
    return false
}
