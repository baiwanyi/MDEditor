/**
 * AI 写作弹窗：按润色 / 改写 / 续写模式生成正文，由用户确认后再写回选区。
 * 复用约定：查询状态机复用 useDocumentQuery，结果与等待态复用 @/ui/Markdown、Marker 与 shadcn Dialog；
 * 确认写入由调用方按打开弹窗时冻结的选区范围执行，避免弹窗夺焦后选区塌陷。
 * 关键约束：解释查询留在 QueryDialog，本弹窗只处理可写回正文的写作模式；
 * 每次打开或切换模式都中断在途请求并重新发起，关闭必须 abort 防止宿主继续计费。
 */
import { InfoIcon, Loader2Icon, WandSparklesIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { EditorWritingMode } from '@/core/types/editor'
import { toErrorDetail } from '@/core/utils/errorText'
import { Alert } from '@/ui/Alert'
import { Button } from '@/ui/Button'
import { Markdown } from '@/ui/Markdown'
import { Alert as UiAlert, AlertDescription } from '@/ui/shadcn/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/ui/shadcn/dialog'
import { Marker, MarkerContent, MarkerIcon } from '@/ui/shadcn/marker'
import { ScrollArea } from '@/ui/shadcn/scroll-area'
import type { UseDocumentQueryResult } from '../hooks/useDocumentQuery'
import type { FrozenRange } from '../selection/formatCommands'
import type { JSX } from 'react'

/** 三种写作模式的固定提问：要求宿主只返回可写入正文的结果，不要解释性文字 */
const WRITING_QUESTIONS: Record<EditorWritingMode, string> = {
    polish: '请润色这段文字，保持原意与语气，让表达更简洁清晰，只输出润色后的正文，不要解释',
    rewrite: '请改写这段文字，保持核心信息但换一种更直接的表述，只输出改写后的正文，不要解释',
    continue: '请顺着这段文字自然续写一小段，保持文风与上下文衔接，只输出续写内容，不要解释',
}

const WRITING_MODES: readonly { id: EditorWritingMode; label: string }[] = [
    { id: 'polish', label: '润色' },
    { id: 'rewrite', label: '改写' },
    { id: 'continue', label: '续写' },
]

export interface WritingDialogProps {
    isOpen: boolean
    /** 选中的引用片段：只读展示 */
    quote: string
    /** 打开弹窗时冻结的选区范围：确认写入时交给调用方 */
    range: FrozenRange
    mode: EditorWritingMode
    onModeChange: (mode: EditorWritingMode) => void
    onOpenChange: (isOpen: boolean) => void
    query: UseDocumentQueryResult
    /** 用户确认应用：由调用方写入正文并触发 flush */
    onApply: (content: string, range: FrozenRange, mode: EditorWritingMode) => void
}

export function WritingDialog({
    isOpen,
    quote,
    range,
    mode,
    onModeChange,
    onOpenChange,
    query,
    onApply,
}: WritingDialogProps): JSX.Element {
    /** 同一 quote + mode 只自动发起一次，避免 StrictMode 或渲染抖动重复请求 */
    const activeKeyRef = useRef<string>('')

    useEffect(() => {
        if (!isOpen) {
            activeKeyRef.current = ''
            void query.abort()
            query.reset()
            return
        }
        if (quote.trim() === '') {
            return
        }
        const key = `${mode}::${quote}`
        if (activeKeyRef.current === key) {
            return
        }
        if (activeKeyRef.current !== '') {
            void query.abort()
        }
        activeKeyRef.current = key
        void query.start(quote, WRITING_QUESTIONS[mode], mode)
    }, [isOpen, mode, quote, query])

    /** 关闭统一中断在途请求并复位状态 */
    const handleOpenChange = (nextOpen: boolean): void => {
        if (!nextOpen) {
            void query.abort()
            query.reset()
        }
        onOpenChange(nextOpen)
    }

    const handleModeChange = (nextMode: EditorWritingMode): void => {
        if (nextMode === mode) {
            return
        }
        void query.abort()
        query.reset()
        onModeChange(nextMode)
    }

    const isEmpty = quote.trim() === ''
    const isPending = !isEmpty && (query.status === 'idle' || query.status === 'streaming')
    const canApply = !isPending && query.status === 'done' && query.content.trim() !== ''
    const applyLabel = mode === 'continue' ? '插入续写' : '替换选区'

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle className="text-lg">AI 写作</DialogTitle>
                    <DialogDescription className="line-clamp-2 border-l-2 pl-2 text-muted-foreground">
                        {quote}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-1.5">
                    {WRITING_MODES.map((item): JSX.Element => (
                        <Button
                            key={item.id}
                            size="sm"
                            variant={mode === item.id ? 'secondary' : 'ghost'}
                            aria-pressed={mode === item.id}
                            onClick={(): void => {
                                handleModeChange(item.id)
                            }}
                        >
                            <WandSparklesIcon className="size-3.5" />
                            {item.label}
                        </Button>
                    ))}
                </div>
                {isPending ? (
                    <Marker role="status">
                        <MarkerIcon className="flex items-center justify-center">
                            <Loader2Icon className="size-4 animate-spin" />
                        </MarkerIcon>
                        <MarkerContent>正在生成…</MarkerContent>
                    </Marker>
                ) : null}
                {isEmpty ? (
                    <UiAlert>
                        <InfoIcon />
                        <AlertDescription>没有可处理的文本</AlertDescription>
                    </UiAlert>
                ) : null}
                {query.isFromCache && !isPending ? (
                    <UiAlert>
                        <InfoIcon />
                        <AlertDescription>来自缓存：本次未调用模型，也未消耗额度</AlertDescription>
                    </UiAlert>
                ) : null}
                {!isPending && query.content.length > 0 ? (
                    <ScrollArea className="*:data-[slot=scroll-area-viewport]:max-h-72">
                        <div className="px-3 pb-3">
                            <Markdown content={query.content} />
                        </div>
                    </ScrollArea>
                ) : null}
                {query.error === null || isPending ? null : (
                    <Alert title="生成失败" description={toErrorDetail(query.error)} variant="destructive" />
                )}
                <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={(): void => handleOpenChange(false)}>
                        放弃
                    </Button>
                    <Button
                        size="sm"
                        disabled={!canApply}
                        onClick={(): void => {
                            onApply(query.content, range, mode)
                        }}
                    >
                        {applyLabel}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
