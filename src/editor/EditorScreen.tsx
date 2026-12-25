/**
 * 编辑器 webview 主屏：编排 TipTap 编辑区、标注读写、查找与四类浮层。
 * 复用约定：扩展装配在 ./core/editorExtensions，选词在 ./selection/wordSelection，DOM 契约在 ./core/domContracts；
 * 文档同步、标注、对话上下文、底部续行与段末弹层各自独立成 hook，本层只负责组合与状态提升；
 * 编辑区底色、版心与空行占位样式在 ./editor.css，Tailwind 只用于状态栏与浮层。
 * 关键约束：本组件不自己拼消息、协议请求一律走 bridge 的 request，也不决定可编辑性——只读判定来自宿主快照；
 * 同步失败、只读与上传结果统一用 sonner 提示，不设常驻状态栏；
 * 源码编辑交给 VSCode 原生文本编辑器，webview 内不再提供源码模式，切走前必须 flush 防抖中的输入；
 * Ctrl/Cmd+F 与 Ctrl/Cmd+S 由 useEditorShortcuts 接管，链接的 Ctrl/Cmd+点击由 useEditorLinkClick 接管，
 * 保存前必定先 flush——autoSave 关闭时这是唯一能真正落盘的路径；
 * 批注弹窗提交期间必须保住打开时冻结的范围，写入失败时不得关闭弹窗、不得丢弃已填正文；
 * AI 写作弹窗同样按打开时冻结的选区范围写回，确认后才替换正文并立即 flush。
 */
import { EditorContent, useEditor } from '@tiptap/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EditorWritingMode } from '@/core/types/editor'
import { useEditorCapability, useEditorContext } from '@/host/context'
import type { EditorCoreHandle } from '@/host/handle'
import type { EditorCommandPayload, EditorEventHandler, EditorEventName } from '@/plugins/types'
import { AppToaster } from '@/ui/AppToaster'
import { toastError } from '@/ui/Toast'
import { BlockHandle } from './blocks/BlockHandle'
import { BlockMenu } from './blocks/BlockMenu'
import { readTopBlockPos } from './blocks/blockQueries'
import { TableTools } from './blocks/TableTools'
import { EDITOR_CONTENT_CLASS, EDITOR_PAGE_CLASS, EDITOR_ROOT_CLASS, EDITOR_SCROLL_CLASS } from './core/domContracts'
import { createEditorExtensions } from './core/editorExtensions'
import { focusEditor } from './core/focusPolicy'
import { EmojiPicker } from './emoji/EmojiPicker'
import { useAnnotationPopover } from './hooks/useAnnotationPopover'
import { useAnnotations } from './hooks/useAnnotations'
import { useDocumentQuery } from './hooks/useDocumentQuery'
import { useEditorChatContext } from './hooks/useEditorChatContext'
import { useEditorDocument } from './hooks/useEditorDocument'
import { insertEditorContent, useEditorInsert } from './hooks/useEditorInsert'
import { useEditorLinkClick } from './hooks/useEditorLinkClick'
import { useEditorReveal } from './hooks/useEditorReveal'
import { useEditorSelectionReport } from './hooks/useEditorSelectionReport'
import { useEditorShortcuts } from './hooks/useEditorShortcuts'
import { useEditorUpload } from './hooks/useEditorUpload'
import { useHeadingOutline } from './hooks/useHeadingOutline'
import { useTrailingParagraph } from './hooks/useTrailingParagraph'
import { AnnotationDialog } from './layout/AnnotationDialog'
import { AnnotationPopover } from './layout/AnnotationPopover'
import { EditorSideTools } from './layout/EditorSideTools'
import { QueryDialog } from './layout/QueryDialog'
import { SearchPanel } from './layout/SearchPanel'
import { SelectionToolbar } from './layout/SelectionToolbar'
import { WordCountBadge } from './layout/WordCountBadge'
import { WritingDialog } from './layout/WritingDialog'
import { useDocumentSearch } from './search/useDocumentSearch'
import { selectBlockOnTripleClick } from './selection/blockTripleClick'
import { selectWordAt } from './selection/wordSelection'
import { SlashMenu } from './slash/SlashMenu'
import { handleSlashKey } from './slash/slashStore'
import type { HeadingItem } from './hooks/useHeadingOutline'
import type { FrozenRange } from './selection/formatCommands'
import type { EditorView } from '@tiptap/pm/view'
import type { JSX, MouseEvent as ReactMouseEvent } from 'react'

export interface EditorScreenProps {
    onReady?: (handle: EditorCoreHandle) => void
}

/** 批注提交失败：只有真正写入才关弹窗，失败要把原因说清楚，别让用户以为已经存上了 */
const MESSAGE_NOTE_FAILED = '批注未能保存：请确认选区落在同一段内且文档可编辑'

export function EditorScreen({ onReady }: EditorScreenProps): JSX.Element {
    const { host, options, runtime } = useEditorContext()
    const canOpenText = useEditorCapability('openText')
    // 占位与运行时在创建期确定：useEditor 只取首次入参，后续 options 变更不会重建扩展
    const placeholderRef = useRef(options.placeholder)
    const extensions = useMemo(
        () => createEditorExtensions({ placeholder: placeholderRef.current, runtime }),
        [runtime],
    )
    const editor = useEditor({
        immediatelyRender: false,
        extensions,
        content: '<p></p>',
        editorProps: {
            attributes: {
                class: EDITOR_CONTENT_CLASS,
            },
            // 双击选中一个词：默认切分在无空白的中文里会直接扩到整段
            handleDoubleClick: (view: EditorView, pos: number): boolean => selectWordAt(view, pos),
            // 三击选中整个顶层块：块级复制、AI 询问与加入对话都以整块为单位
            handleTripleClick: (view: EditorView, pos: number): boolean => selectBlockOnTripleClick(view, pos),
            // 斜杠菜单打开时优先消费导航键，否则方向键会被编辑器当成光标移动
            handleKeyDown: (_view: EditorView, event: KeyboardEvent): boolean => handleSlashKey(event),
        },
    })
    // 运行时随编辑器实例挂载：命令执行取当前实例，聚焦/失焦事件经运行时广播
    useEffect(() => {
        if (editor === null) {
            return
        }
        runtime.setEditor(editor)
        const handleFocus = (): void => {
            runtime.emit('focus', undefined)
        }
        const handleBlur = (): void => {
            runtime.emit('blur', undefined)
        }
        editor.on('focus', handleFocus)
        editor.on('blur', handleBlur)
        return (): void => {
            editor.off('focus', handleFocus)
            editor.off('blur', handleBlur)
            runtime.setEditor(null)
        }
    }, [editor, runtime])
    const { path, blocks, flush, reload } = useEditorDocument(editor)
    const { items, addOrToggleHighlight, applyHighlightColor, addNote, updateNote, removeAnnotation } = useAnnotations(
        editor,
        path,
        blocks,
    )
    // 标注总览跳转到当前文档时，由宿主发 reveal 消息，这里负责选中与滚动
    useEditorReveal(editor)
    // 上传 / 图库插入到当前文档时，由宿主发 insert 消息，这里负责插节点或文本
    useEditorInsert(editor)
    // 编辑器内粘贴 / 拖拽文件：先上传再插引用，进度与结果由上传 hook 走 sonner 提示
    useEditorUpload(editor)
    // 选区上报：AI 的选区引用与写回定位靠它拿到当前选中的文字
    useEditorSelectionReport(editor, path)
    // 正文链接只在 Ctrl / Cmd + 点击时打开，按点击坐标反查链接 mark
    useEditorLinkClick(editor)
    // 文档级动作：请求前都先 flush，行号换算、引用去重与正文读取都在宿主侧
    const { addToChat, addDocumentToChat, sendToCodeBuddy, copyDocument } = useEditorChatContext(flush)
    // 批注目标：弹窗填写期间要保住引用文本与范围（弹窗夺焦后编辑器选区已经不可信）
    const [annotationTarget, setAnnotationTarget] = useState<{ quote: string; range: FrozenRange } | null>(null)
    // 块右键菜单：打开瞬间冻结块起点与鼠标坐标，避免菜单操作期间目标漂移
    const [contextMenu, setContextMenu] = useState<{ pos: number | null; left: number; top: number } | null>(null)
    // AI 解释的目标文本：选区工具条与块菜单共用同一条通道，弹窗不提供输入框
    const [queryQuote, setQueryQuote] = useState<string | null>(null)
    // AI 写作目标：打开弹窗时冻结选区范围与模式，确认后按范围写回
    const [writingTarget, setWritingTarget] = useState<{
        quote: string
        range: FrozenRange
        mode: EditorWritingMode
    } | null>(null)
    const query = useDocumentQuery(path)
    const search = useDocumentSearch(editor)
    const { open: openSearch } = search
    // Ctrl/Cmd+F 打开查找、Ctrl/Cmd+S 保存：webview 内没有原生查找条与保存入口，必须自己接管
    useEditorShortcuts(flush, openSearch, path, editor)
    // 编辑区页面容器：块把手、表格工具与段末弹层都相对它定位
    const pageRef = useRef<HTMLDivElement | null>(null)
    // 段末批注弹层：点击委托、坐标测量、该块筛选与滚动收起都在 hook 内
    const annotationPopover = useAnnotationPopover(items, pageRef)
    // 正文下方空白：单击在末尾续行、双击切回文本编辑器；切换前先 flush 防抖输入
    const { handlePageMouseDown, handlePageDoubleClick } = useTrailingParagraph(editor, pageRef, () => {
        if (!canOpenText || host.openText === undefined) {
            return
        }
        void (async (): Promise<void> => {
            await flush()
            await host.openText?.()
        })()
    })
    // 右侧标题导航的数据源：只认顶层 heading
    const outline = useHeadingOutline(editor)

    const handle = useMemo<EditorCoreHandle>(
        () => ({
            flush,
            reload,
            insertContent: (content): void => {
                if (editor !== null && !editor.isDestroyed) {
                    insertEditorContent(editor, content)
                }
            },
            getMarkdown: async (): Promise<string> => {
                await flush()
                if (host.copyDocument === undefined) {
                    throw new Error('当前宿主未提供文档读取能力（copyDocument）')
                }
                const result = await host.copyDocument()
                return result.text
            },
            getSelectedText: (): string => {
                if (editor === null || editor.isDestroyed) {
                    return ''
                }
                const { from, to } = editor.state.selection
                return editor.state.doc.textBetween(from, to, '\n')
            },
            insertText: (text: string): void => {
                if (editor === null || editor.isDestroyed) {
                    return
                }
                editor.chain().focus().insertContent(text).run()
            },
            focus: (): void => {
                if (editor !== null && !editor.isDestroyed) {
                    editor.commands.focus()
                }
            },
            blur: (): void => {
                if (editor !== null && !editor.isDestroyed) {
                    editor.commands.blur()
                }
            },
            undo: (): void => {
                if (editor !== null && !editor.isDestroyed) {
                    editor.commands.undo()
                }
            },
            redo: (): void => {
                if (editor !== null && !editor.isDestroyed) {
                    editor.commands.redo()
                }
            },
            exec: (name: string, payload?: EditorCommandPayload): boolean => runtime.executeCommand(name, payload),
            on<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): () => void {
                return runtime.on(name, handler)
            },
            off<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): void {
                runtime.off(name, handler)
            },
        }),
        [editor, flush, host, reload, runtime],
    )

    useEffect(() => {
        onReady?.(handle)
    }, [handle, onReady])

    // 切到文本编辑器或其它标签页前先落盘：回写防抖窗口里的输入不能随 webview 一起被挂起
    useEffect(() => {
        const handleHidden = (): void => {
            if (document.visibilityState === 'hidden') {
                void flush()
            }
        }
        document.addEventListener('visibilitychange', handleHidden)
        return (): void => {
            document.removeEventListener('visibilitychange', handleHidden)
        }
    }, [flush])

    /** 块级询问 AI：选区工具条与块菜单共用同一条通道 */
    const handleAskAiBlock = (quote: string): void => {
        setQueryQuote(quote)
    }

    /** 块级加入 AI 对话：选区工具条与块菜单共用同一条通道 */
    const handleAddToChatBlock = (quote: string, blockIndex: number): void => {
        void addToChat(quote, blockIndex)
    }

    /** 打开 AI 写作弹窗：冻结选区范围，弹窗夺焦后仍按此范围写回 */
    const handleWrite = (quote: string, range: FrozenRange, mode: EditorWritingMode): void => {
        setWritingTarget({ quote, range, mode })
    }

    /** 确认应用写作结果：替换选区或在选区末尾插入续写，随后立即 flush */
    const handleApplyWriting = (content: string, range: FrozenRange, mode: EditorWritingMode): void => {
        if (editor === null || editor.isDestroyed) {
            return
        }
        if (mode === 'continue') {
            editor.chain().focus().insertContentAt(range.to, content).run()
        } else {
            editor.chain().focus().insertContentAt(range, content).run()
        }
        setWritingTarget(null)
        void flush()
    }

    /** 正文右键：屏蔽浏览器原生菜单，在点击位置打开块菜单 */
    const handleContextMenu = (event: ReactMouseEvent<HTMLDivElement>): void => {
        event.preventDefault()
        if (editor === null || editor.isDestroyed) {
            return
        }
        const target = event.target
        if (!(target instanceof Node) || !editor.view.dom.contains(target)) {
            return
        }
        const coords = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })
        setContextMenu({ pos: readTopBlockPos(editor, coords?.pos), left: event.clientX, top: event.clientY })
    }

    /** 大纲点击：光标落进标题文本并滚到可见 */
    const handleOutlineSelect = (item: HeadingItem): void => {
        if (editor === null || editor.isDestroyed) {
            return
        }
        editor
            .chain()
            .focus()
            .setTextSelection(item.pos + 1)
            .scrollIntoView()
            .run()
    }

    return (
        <div className={EDITOR_ROOT_CLASS} onContextMenu={handleContextMenu}>
            <div className={EDITOR_SCROLL_CLASS}>
                <div
                    ref={pageRef}
                    className={EDITOR_PAGE_CLASS}
                    onMouseDownCapture={handlePageMouseDown}
                    onDoubleClick={handlePageDoubleClick}
                    onClick={annotationPopover.handleContentClick}
                >
                    <EditorContent editor={editor} />
                    {editor === null ? null : (
                        <>
                            <BlockHandle
                                editor={editor}
                                onAskAi={handleAskAiBlock}
                                onAddToChat={handleAddToChatBlock}
                            />
                            <TableTools editor={editor} containerRef={pageRef} />
                            {contextMenu === null ? null : (
                                <BlockMenu
                                    editor={editor}
                                    pos={contextMenu.pos}
                                    isOpen
                                    contextAnchor={{ left: contextMenu.left, top: contextMenu.top }}
                                    onOpenChange={(nextOpen): void => {
                                        if (!nextOpen) {
                                            setContextMenu(null)
                                        }
                                    }}
                                    onClosed={(): void => {
                                        setContextMenu(null)
                                        focusEditor(editor)
                                    }}
                                    onAskAi={handleAskAiBlock}
                                    onAddToChat={handleAddToChatBlock}
                                />
                            )}
                        </>
                    )}
                    <SlashMenu />
                    <EmojiPicker />
                    {search.isOpen ? <SearchPanel state={search} /> : null}
                    <SelectionToolbar
                        editor={editor}
                        // 色板要按选区反查已有划线的颜色，这里直接把标注列表交下去
                        highlights={items}
                        onHighlight={addOrToggleHighlight}
                        onHighlightColor={applyHighlightColor}
                        onAnnotate={(quote, range): void => {
                            setAnnotationTarget({ quote, range })
                        }}
                        onCommitted={(): void => {
                            // 链接是低频操作，改完立刻落盘，不必等 500ms 防抖；
                            // 失败提示统一由 flush 内部给出，避免两处各弹一条
                            void flush()
                        }}
                        onQuery={(quote): void => {
                            setQueryQuote(quote)
                        }}
                        onWrite={handleWrite}
                        onAddToChat={(quote, blockRange): void => {
                            // 行号由宿主按块偏移换算；这里只交出选区覆盖的起止块
                            void addToChat(quote, blockRange.startIndex, blockRange.endIndex)
                        }}
                    />
                </div>
            </div>
            {/* 侧边工具栏挂在滚动区之外：定位基准是 .zhai-editor，不会随正文滚走 */}
            <EditorSideTools
                editor={editor}
                items={outline}
                onSelect={handleOutlineSelect}
                onAddDocumentToChat={(): void => {
                    void addDocumentToChat()
                }}
                onSendToCodeBuddy={(): void => {
                    void sendToCodeBuddy()
                }}
                onCopyDocument={(): void => {
                    void copyDocument()
                }}
            />
            <WordCountBadge editor={editor} />
            <AnnotationDialog
                isOpen={annotationTarget !== null}
                quote={annotationTarget?.quote ?? ''}
                onOpenChange={(nextOpen): void => {
                    if (!nextOpen) {
                        setAnnotationTarget(null)
                    }
                }}
                onSubmit={async (note): Promise<boolean> => {
                    // 提交时仍用打开弹窗时冻结的范围：弹窗夺焦后选区已经不可信
                    const target = annotationTarget
                    if (target === null) {
                        return false
                    }
                    const isAdded = await addNote(note, target.range)
                    if (!isAdded) {
                        toastError(MESSAGE_NOTE_FAILED)
                        return false
                    }
                    // 成功才收起，并清掉段末弹层的残留状态，避免同块后续新增批注时自动弹出
                    setAnnotationTarget(null)
                    annotationPopover.close()
                    return true
                }}
            />
            <AnnotationPopover
                isOpen={annotationPopover.isOpen}
                left={annotationPopover.left}
                top={annotationPopover.top}
                items={annotationPopover.items}
                onOpenChange={(nextOpen): void => {
                    if (!nextOpen) {
                        annotationPopover.close()
                    }
                }}
                onUpdateNote={updateNote}
                onRemove={removeAnnotation}
            />
            <QueryDialog
                isOpen={queryQuote !== null}
                quote={queryQuote ?? ''}
                onOpenChange={(nextOpen): void => {
                    if (!nextOpen) {
                        setQueryQuote(null)
                    }
                }}
                query={query}
            />
            <WritingDialog
                isOpen={writingTarget !== null}
                quote={writingTarget?.quote ?? ''}
                range={writingTarget?.range ?? { from: 0, to: 0 }}
                mode={writingTarget?.mode ?? 'polish'}
                onModeChange={(mode): void => {
                    setWritingTarget((previous) => (previous === null ? null : { ...previous, mode }))
                }}
                onOpenChange={(nextOpen): void => {
                    if (!nextOpen) {
                        setWritingTarget(null)
                    }
                }}
                query={query}
                onApply={handleApplyWriting}
            />
            <AppToaster />
        </div>
    )
}
