// @vitest-environment jsdom
/**
 * WritingDialog 交互用例：验证按模式自动发起、确认后写回、切换模式重发与关闭中断。
 * 复用约定：查询状态由外部注入，用例自己造 UseDocumentQueryResult，不触达宿主协议；
 * 渲染与交互走 @testing-library/react。
 * 关键约束：打开即查但必须用户确认才写回；切换模式必须先中断在途请求，关闭必须复位发起标记。
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UseDocumentQueryResult } from '@/editor/hooks/useDocumentQuery'
import { WritingDialog } from '@/editor/layout/WritingDialog'

afterEach(cleanup)

const QUOTE = '山不在高，有仙则名'
const RANGE = { from: 3, to: 9 }

function createQuery(overrides: Partial<UseDocumentQueryResult> = {}): UseDocumentQueryResult {
    return {
        status: 'idle',
        content: '',
        error: null,
        isFromCache: false,
        history: [],
        start: vi.fn().mockResolvedValue(undefined),
        abort: vi.fn().mockResolvedValue(undefined),
        loadHistory: vi.fn().mockResolvedValue(undefined),
        reset: vi.fn(),
        ...overrides,
    }
}

describe('WritingDialog', () => {
    it('打开即按当前模式发起一次查询，且不直接写入正文', async () => {
        const query = createQuery()
        const onApply = vi.fn()
        render(
            <WritingDialog
                isOpen
                quote={QUOTE}
                range={RANGE}
                mode="polish"
                onModeChange={vi.fn()}
                onOpenChange={vi.fn()}
                query={query}
                onApply={onApply}
            />,
        )

        await waitFor(() => {
            expect(query.start).toHaveBeenCalledTimes(1)
        })
        expect(vi.mocked(query.start).mock.calls[0]?.[0]).toBe(QUOTE)
        expect(vi.mocked(query.start).mock.calls[0]?.[2]).toBe('polish')
        expect(onApply).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: '替换选区' }).hasAttribute('disabled')).toBe(true)
    })

    it('完成后需用户确认才按冻结范围写回', () => {
        const query = createQuery({ status: 'done', content: '润色后的正文' })
        const onApply = vi.fn()
        render(
            <WritingDialog
                isOpen
                quote={QUOTE}
                range={RANGE}
                mode="rewrite"
                onModeChange={vi.fn()}
                onOpenChange={vi.fn()}
                query={query}
                onApply={onApply}
            />,
        )

        expect(screen.getByText('润色后的正文')).toBeDefined()
        fireEvent.click(screen.getByRole('button', { name: '替换选区' }))
        expect(onApply).toHaveBeenCalledWith('润色后的正文', RANGE, 'rewrite')
    })

    it('续写模式使用插入动作而不是替换', () => {
        const query = createQuery({ status: 'done', content: '续写内容' })
        const onApply = vi.fn()
        render(
            <WritingDialog
                isOpen
                quote={QUOTE}
                range={RANGE}
                mode="continue"
                onModeChange={vi.fn()}
                onOpenChange={vi.fn()}
                query={query}
                onApply={onApply}
            />,
        )

        expect(screen.getByRole('button', { name: '插入续写' })).toBeDefined()
        fireEvent.click(screen.getByRole('button', { name: '插入续写' }))
        expect(onApply).toHaveBeenCalledWith('续写内容', RANGE, 'continue')
    })

    it('切换模式时中断在途请求并按新模式重新发起', async () => {
        const query = createQuery()
        const onModeChange = vi.fn()
        const props = {
            isOpen: true,
            quote: QUOTE,
            range: RANGE,
            mode: 'polish' as const,
            onModeChange,
            onOpenChange: vi.fn(),
            query,
            onApply: vi.fn(),
        }
        const { rerender } = render(<WritingDialog {...props} />)
        await waitFor(() => {
            expect(query.start).toHaveBeenCalledTimes(1)
        })

        fireEvent.click(screen.getByRole('button', { name: '改写' }))
        expect(onModeChange).toHaveBeenCalledWith('rewrite')
        expect(query.abort).toHaveBeenCalled()

        rerender(<WritingDialog {...props} mode="rewrite" />)
        await waitFor(() => {
            expect(query.start).toHaveBeenCalledTimes(2)
        })
        expect(vi.mocked(query.start).mock.calls[1]?.[2]).toBe('rewrite')
    })

    it('关闭时中断请求并复位状态', () => {
        const query = createQuery()
        const onOpenChange = vi.fn()
        render(
            <WritingDialog
                isOpen
                quote={QUOTE}
                range={RANGE}
                mode="polish"
                onModeChange={vi.fn()}
                onOpenChange={onOpenChange}
                query={query}
                onApply={vi.fn()}
            />,
        )

        fireEvent.click(screen.getByRole('button', { name: '放弃' }))
        expect(query.abort).toHaveBeenCalled()
        expect(query.reset).toHaveBeenCalled()
        expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it('引用为空时直接提示且不发起查询', () => {
        const query = createQuery()
        render(
            <WritingDialog
                isOpen
                quote="   "
                range={RANGE}
                mode="polish"
                onModeChange={vi.fn()}
                onOpenChange={vi.fn()}
                query={query}
                onApply={vi.fn()}
            />,
        )

        expect(screen.getByText('没有可处理的文本')).toBeDefined()
        expect(query.start).not.toHaveBeenCalled()
    })
})
