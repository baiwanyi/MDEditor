/**
 * 内置斜杠命令：以统一的 EditorCommand 形态定义块转换、插入、表情与清除格式。
 * 复用约定：命令注册表与斜杠菜单共用同一批命令，执行入口统一走 run(context, payload)；
 * 图标存 lucide 组件引用而不是 JSX 元素，本文件因此保持纯 TS（不含 React 渲染）。
 * 关键约束：执行前必须 deleteRange 掉用户已输入的「/查询词」，否则命令插入的节点会带着这段文字；
 * slash 只描述「改当前块类型」还是「在光标处插入节点」，落点由调用方决定；
 * 插件命令通过运行时注册后自动进入斜杠菜单，本文件的 BUILTIN_COMMANDS 是默认集合。
 */
import {
    Heading1,
    Heading2,
    Heading3,
    List,
    ListOrdered,
    ListTodo,
    Minus,
    Pilcrow,
    Quote,
    Smile,
    SquareCode,
    Table as TableIcon,
    Type,
} from 'lucide-react'
import type { EditorCommand, EditorCommandContext, EditorCommandPayload } from '@/plugins/types'
import type { ChainedCommands, Range } from '@tiptap/core'
import type { LucideIcon } from 'lucide-react'
import { openEmojiPicker } from '../emoji/emojiStore'

/** 斜杠菜单使用的命令视图：icon 必有，供菜单渲染 */
export interface SlashMenuItem extends EditorCommand {
    icon: LucideIcon
}

/** 统一执行：先删掉触发的「/查询词」，再跑命令，并保证焦点回到正文 */
function runCommand(
    editor: EditorCommandContext['editor'],
    range: Range | null,
    action: (chain: ChainedCommands) => ChainedCommands,
): void {
    if (editor === null || editor.isDestroyed) {
        return
    }
    const chain = editor.chain().focus()
    action(range === null ? chain : chain.deleteRange(range)).run()
}

/** 生成块类命令：元信息与一次编辑器事务的转换动作组合成 EditorCommand */
function createBlockCommand(
    meta: Omit<EditorCommand, 'run'>,
    action: (chain: ChainedCommands) => ChainedCommands,
): EditorCommand {
    return {
        ...meta,
        run: (context: EditorCommandContext, payload?: EditorCommandPayload): void => {
            runCommand(context.editor, payload?.range ?? null, action)
        },
    }
}

/** 内置命令集合：注册表按 id 唯一注册，插件不得复用这些 id */
export const BUILTIN_COMMANDS: readonly EditorCommand[] = [
    createBlockCommand(
        {
            id: 'paragraph',
            label: '正文',
            hint: '普通段落',
            keywords: ['text', 'p', 'paragraph', '正文'],
            slash: 'insert',
            icon: Pilcrow,
        },
        (chain) => chain.setParagraph(),
    ),
    createBlockCommand(
        {
            id: 'heading1',
            label: '一级标题',
            hint: '章标题',
            keywords: ['h1', 'title', 'heading', '标题'],
            slash: 'convert',
            icon: Heading1,
        },
        (chain) => chain.toggleHeading({ level: 1 }),
    ),
    createBlockCommand(
        {
            id: 'heading2',
            label: '二级标题',
            hint: '节标题',
            keywords: ['h2', 'heading', '标题'],
            slash: 'convert',
            icon: Heading2,
        },
        (chain) => chain.toggleHeading({ level: 2 }),
    ),
    createBlockCommand(
        {
            id: 'heading3',
            label: '三级标题',
            hint: '小节标题',
            keywords: ['h3', 'heading', '标题'],
            slash: 'convert',
            icon: Heading3,
        },
        (chain) => chain.toggleHeading({ level: 3 }),
    ),
    createBlockCommand(
        {
            id: 'bulletList',
            label: '无序列表',
            hint: '要点罗列',
            keywords: ['ul', 'bullet', 'list', '列表'],
            slash: 'convert',
            icon: List,
        },
        (chain) => chain.toggleBulletList(),
    ),
    createBlockCommand(
        {
            id: 'taskList',
            label: '任务列表',
            hint: '待办勾选',
            keywords: ['todo', 'task', 'check', '任务', '待办'],
            slash: 'convert',
            icon: ListTodo,
        },
        (chain) => chain.toggleTaskList(),
    ),
    createBlockCommand(
        {
            id: 'orderedList',
            label: '有序列表',
            hint: '带编号的步骤',
            keywords: ['ol', 'number', 'list', '列表'],
            slash: 'convert',
            icon: ListOrdered,
        },
        (chain) => chain.toggleOrderedList(),
    ),
    createBlockCommand(
        {
            id: 'table',
            label: '表格',
            hint: '3 × 3 带表头',
            keywords: ['table', 'grid', '表格'],
            slash: 'insert',
            icon: TableIcon,
        },
        (chain) => chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
    ),
    {
        id: 'emoji',
        label: '表情',
        hint: '插入 emoji',
        keywords: ['emoji', '表情', '符号', 'smile'],
        slash: 'insert',
        icon: Smile,
        run: (context: EditorCommandContext, payload?: EditorCommandPayload): void => {
            const { editor } = context
            if (editor === null || editor.isDestroyed) {
                return
            }
            // 只删掉「/表情」这段触发文本，块类型不变；随后在光标处打开选择器
            runCommand(editor, payload?.range ?? null, (chain) => chain)
            openEmojiPicker(editor)
        },
    },
    createBlockCommand(
        {
            id: 'blockquote',
            label: '引用',
            hint: '摘录与旁白',
            keywords: ['quote', 'blockquote', '引用'],
            slash: 'convert',
            icon: Quote,
        },
        (chain) => chain.toggleBlockquote(),
    ),
    createBlockCommand(
        {
            id: 'codeBlock',
            label: '代码块',
            hint: '等宽原文',
            keywords: ['code', 'pre', '代码'],
            slash: 'convert',
            icon: SquareCode,
        },
        (chain) => chain.toggleCodeBlock(),
    ),
    createBlockCommand(
        {
            id: 'horizontalRule',
            label: '分隔线',
            hint: '场景分隔',
            keywords: ['hr', 'divider', '分隔'],
            slash: 'insert',
            icon: Minus,
        },
        (chain) => chain.setHorizontalRule(),
    ),
    createBlockCommand(
        {
            id: 'plain',
            label: '纯文本',
            hint: '清除格式',
            keywords: ['clear', 'unset', '清除'],
            slash: 'insert',
            icon: Type,
        },
        (chain) => chain.unsetAllMarks().clearNodes(),
    ),
]

/** 按查询词过滤：只保留带 icon 的斜杠命令，匹配 label、id 与关键词，空查询返回全部 */
export function filterSlashCommands(commands: readonly EditorCommand[], query: string): SlashMenuItem[] {
    const keyword = query.trim().toLowerCase()
    return commands.filter((command): command is SlashMenuItem => {
        if (command.slash === undefined || command.icon === undefined) {
            return false
        }
        if (keyword.length === 0) {
            return true
        }
        return (
            command.label.toLowerCase().includes(keyword) ||
            command.id.toLowerCase().includes(keyword) ||
            (command.keywords ?? []).some((item) => item.toLowerCase().includes(keyword))
        )
    })
}
