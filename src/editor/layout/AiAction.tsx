/**
 * 工具条的 AI 单项动作：询问 AI、AI 写作菜单与选中行加入 AI 对话。
 * 复用约定：按钮用 @/ui/Button，写作菜单用 @/ui/shadcn/dropdown-menu，图标取 lucide-react；
 * 行号换算、引用去重与跳转都在宿主侧完成，这里不解析路径也不拼引用。
 * 关键约束：文本、冻结范围与块范围都由外层传入，定位不到时给出提示而不是静默无反应；
 * 写作菜单必须 modal={false}，动作执行后统一 onDismiss 收起浮层，避免弹窗与工具条叠在一起。
 */
import { MessageSquarePlus, Sparkles, WandSparkles } from 'lucide-react'
import type { EditorWritingMode } from '@/core/types/editor'
import { Button } from '@/ui/Button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/ui/shadcn/dropdown-menu'
import { toastError } from '@/ui/Toast'
import type { SelectionBlockRange } from '../blocks/blockQueries'
import type { FrozenRange } from '../selection/formatCommands'
import type { JSX } from 'react'

export type AiActionKind = 'query' | 'write' | 'addToChat'

const WRITING_MODES: readonly { id: EditorWritingMode; label: string }[] = [
    { id: 'polish', label: '润色' },
    { id: 'rewrite', label: '改写' },
    { id: 'continue', label: '续写' },
]

export interface AiActionProps {
    action: AiActionKind
    /** 选中的纯文本：由外层冻结，点击时不再现读选区 */
    text: string
    /** 冻结的选区范围：写作模式据此写回正文 */
    range: FrozenRange
    /** 选区覆盖的快照块范围：null 时无法换算整行引用 */
    blockRange: SelectionBlockRange | null
    onQuery: (quote: string) => void
    onWrite: (quote: string, range: FrozenRange, mode: EditorWritingMode) => void
    onAddToChat: (quote: string, blockRange: SelectionBlockRange) => void
    onDismiss: () => void
}

export function AiAction({
    action,
    text,
    range,
    blockRange,
    onQuery,
    onWrite,
    onAddToChat,
    onDismiss,
}: AiActionProps): JSX.Element {
    if (action === 'query') {
        return (
            <Button
                variant="ghost"
                size="sm"
                onClick={(): void => {
                    onQuery(text)
                    onDismiss()
                }}
            >
                <Sparkles className="size-3.5" />
                询问 AI
            </Button>
        )
    }
    if (action === 'write') {
        return (
            <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" tooltip="AI 写作" aria-label="AI 写作">
                        <WandSparkles className="size-3.5" />
                        AI 写作
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    side="bottom"
                    align="start"
                    className="w-32"
                    onCloseAutoFocus={(event): void => {
                        event.preventDefault()
                    }}
                >
                    <DropdownMenuLabel>AI 写作</DropdownMenuLabel>
                    {WRITING_MODES.map((item): JSX.Element => (
                        <DropdownMenuItem
                            key={item.id}
                            onSelect={(): void => {
                                onWrite(text, range, item.id)
                                onDismiss()
                            }}
                        >
                            {item.label}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        )
    }
    return (
        <Button
            variant="ghost"
            size="icon-sm"
            tooltip="选中行加入 AI 对话"
            aria-label="选中行加入 AI 对话"
            onClick={(): void => {
                // 块序号随选区一起冻结，这里不再读 editor；定位不到说明快照尚未就绪，直接提示
                if (blockRange === null) {
                    toastError('未能在文档中定位选中的行')
                    return
                }
                onAddToChat(text, blockRange)
                onDismiss()
            }}
        >
            <MessageSquarePlus className="size-3.5" />
        </Button>
    )
}
