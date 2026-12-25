// @vitest-environment jsdom
/**
 * 组件与入口用例：验证 options 主题渲染、插件命令执行、setTheme、beforeSave 拦截与命令式挂载。
 * 复用约定：使用 createLocalHost 与内存 Markdown，不触达真实后端；matchMedia 用最小桩补齐。
 * 关键约束：配置错误必须在 createMarkdownEditor 同步抛出；hook 拦截保存时宿主 save 不得被调用。
 */
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalHost } from '@/adapters/browser'
import { DARK_THEME_TOKENS, EditorConfigError, LIGHT_THEME_TOKENS, MarkdownEditor, createMarkdownEditor } from '@/index'
import type { MarkdownEditorHandle, MarkdownEditorOptions, MarkdownEditorPlugin } from '@/index'

beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string): MediaQueryList => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: (): void => undefined,
            removeListener: (): void => undefined,
            addEventListener: (): void => undefined,
            removeEventListener: (): void => undefined,
            dispatchEvent: (): boolean => false,
        }),
    })
})

afterEach(cleanup)

describe('MarkdownEditor options 入口', () => {
    it('输出主题变量与类名，执行插件命令并支持 setTheme', async () => {
        const host = createLocalHost({
            load: (): Promise<{ content: string; version: number }> =>
                Promise.resolve({ content: '# 标题', version: 1 }),
            save: (): Promise<void> => Promise.resolve(),
        })
        const executed: string[] = []
        const plugin: MarkdownEditorPlugin = {
            name: 'test-plugin',
            setup: (context): void => {
                context.registerCommand({
                    id: 'test-command',
                    label: '测试命令',
                    slash: 'insert',
                    run: (commandContext): void => {
                        executed.push(commandContext.path)
                    },
                })
            },
        }
        const onReady = vi.fn<(handle: MarkdownEditorHandle) => void>()
        const options: MarkdownEditorOptions = {
            host,
            path: 'docs/a.md',
            theme: 'brand',
            themes: { brand: { base: 'dark', tokens: { primary: '#7c3aed' } } },
            className: 'custom-class',
            plugins: [plugin],
        }
        const { container } = render(<MarkdownEditor options={options} onReady={onReady} />)
        const root = container.querySelector<HTMLElement>('.md-editor-root')
        expect(root?.getAttribute('data-md-editor-theme')).toBe('brand')
        expect(root?.classList.contains('dark')).toBe(true)
        expect(root?.classList.contains('custom-class')).toBe(true)
        expect(root?.style.getPropertyValue('--md-editor-primary')).toBe('#7c3aed')

        await waitFor(
            () => {
                expect(onReady).toHaveBeenCalled()
            },
            { timeout: 3000 },
        )
        const handle = onReady.mock.calls.at(-1)?.[0]
        expect(handle).toBeDefined()
        await waitFor(() => {
            expect(handle?.exec('test-command')).toBe(true)
        })
        expect(executed).toEqual(['docs/a.md'])

        act(() => {
            handle?.setTheme('light')
        })
        expect(root?.getAttribute('data-md-editor-theme')).toBe('light')
        expect(root?.classList.contains('dark')).toBe(false)
        expect(root?.style.getPropertyValue('--md-editor-primary')).toBe('#0969da')
        expect(() => handle?.setTheme('missing')).toThrowError(EditorConfigError)
    })

    it('beforeSave 返回 false 时阻止保存，放行后广播 save 事件', async () => {
        const saveSpy = vi.fn((): Promise<void> => Promise.resolve())
        const host = createLocalHost({
            load: (): Promise<{ content: string; version: number }> => Promise.resolve({ content: '正文', version: 1 }),
            save: saveSpy,
        })
        let isBlocked = true
        const savedEvents: boolean[] = []
        const options: MarkdownEditorOptions = {
            host,
            path: 'docs/a.md',
            hooks: {
                beforeSave: (): boolean => !isBlocked,
            },
            events: {
                save: ({ saved }): void => {
                    savedEvents.push(saved)
                },
            },
        }
        const onReady = vi.fn<(handle: MarkdownEditorHandle) => void>()
        render(<MarkdownEditor options={options} onReady={onReady} />)
        await waitFor(
            () => {
                expect(onReady).toHaveBeenCalled()
            },
            { timeout: 3000 },
        )

        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', key: 's', ctrlKey: true }))
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(saveSpy).not.toHaveBeenCalled()

        isBlocked = false
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', key: 's', ctrlKey: true }))
        await waitFor(() => {
            expect(saveSpy).toHaveBeenCalledTimes(1)
        })
        await waitFor(() => {
            expect(savedEvents).toEqual([true])
        })
    })
})

describe('createMarkdownEditor', () => {
    it('同步校验非法配置与容器，并在挂载后执行插件命令', async () => {
        const host = createLocalHost({
            load: (): Promise<{ content: string; version: number }> => Promise.resolve({ content: '正文', version: 1 }),
            save: (): Promise<void> => Promise.resolve(),
        })
        expect(() => createMarkdownEditor({ el: null as never, host })).toThrowError(EditorConfigError)
        expect(() => createMarkdownEditor({ el: document.createElement('div'), host: {} as never })).toThrowError(
            EditorConfigError,
        )
        const container = document.createElement('div')
        document.body.append(container)
        const executed: string[] = []
        const instance = createMarkdownEditor({
            el: container,
            host,
            plugins: [
                {
                    name: 'entry-plugin',
                    setup: (context): void => {
                        context.registerCommand({
                            id: 'entry-command',
                            label: '入口命令',
                            run: (): void => {
                                executed.push('run')
                            },
                        })
                    },
                },
            ],
        })
        try {
            await instance.ready
            await waitFor(() => {
                expect(instance.exec('entry-command')).toBe(true)
            })
            expect(executed).toEqual(['run'])
            expect(container.querySelector('.md-editor-root')).not.toBeNull()
        } finally {
            instance.destroy()
            container.remove()
        }
    })
})

describe('宿主明暗主题跟随', () => {
    afterEach(() => {
        document.documentElement.classList.remove('dark')
        document.documentElement.style.colorScheme = ''
        document.body.classList.remove('dark')
        delete document.body.dataset.vscodeThemeKind
    })

    it('theme=auto 随 html.dark 与 colorScheme 变化切换根节点主题', async () => {
        const host = createLocalHost({
            load: (): Promise<{ content: string; version: number }> =>
                Promise.resolve({ content: '# 标题', version: 1 }),
            save: (): Promise<void> => Promise.resolve(),
        })
        const { container } = render(<MarkdownEditor options={{ host }} />)
        const root = container.querySelector<HTMLElement>('.md-editor-root')
        expect(root?.getAttribute('data-md-editor-theme')).toBe('light')

        act(() => {
            document.documentElement.classList.add('dark')
        })
        await waitFor(() => {
            expect(root?.getAttribute('data-md-editor-theme')).toBe('dark')
        })
        expect(root?.classList.contains('dark')).toBe(true)
        expect(root?.style.getPropertyValue('--md-editor-background')).toBe(DARK_THEME_TOKENS.background)

        act(() => {
            document.documentElement.classList.remove('dark')
            document.documentElement.style.colorScheme = 'light'
        })
        await waitFor(() => {
            expect(root?.getAttribute('data-md-editor-theme')).toBe('light')
        })
        expect(root?.classList.contains('dark')).toBe(false)
        expect(root?.style.getPropertyValue('--md-editor-background')).toBe(LIGHT_THEME_TOKENS.background)
    })

    it('theme=auto 仍响应 body[data-vscode-theme-kind]', async () => {
        const host = createLocalHost({
            load: (): Promise<{ content: string; version: number }> =>
                Promise.resolve({ content: '# 标题', version: 1 }),
            save: (): Promise<void> => Promise.resolve(),
        })
        const { container } = render(<MarkdownEditor options={{ host }} />)
        const root = container.querySelector<HTMLElement>('.md-editor-root')

        act(() => {
            document.body.dataset.vscodeThemeKind = 'vscode-dark'
        })
        await waitFor(() => {
            expect(root?.getAttribute('data-md-editor-theme')).toBe('dark')
        })
    })

    it('显式 theme 不随宿主明暗变化', async () => {
        const host = createLocalHost({
            load: (): Promise<{ content: string; version: number }> =>
                Promise.resolve({ content: '# 标题', version: 1 }),
            save: (): Promise<void> => Promise.resolve(),
        })
        const { container } = render(<MarkdownEditor options={{ host, theme: 'light' }} />)
        const root = container.querySelector<HTMLElement>('.md-editor-root')

        act(() => {
            document.documentElement.classList.add('dark')
        })
        await new Promise((resolve) => setTimeout(resolve, 20))
        expect(root?.getAttribute('data-md-editor-theme')).toBe('light')
        expect(root?.classList.contains('dark')).toBe(false)
    })
})
