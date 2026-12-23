/**
 * 配置解析用例：验证默认值填充、覆盖语义、白名单校验与错误消息字段路径。
 * 复用约定：宿主使用满足 EditorHost 必选方法的最小替身，不触达 DOM 与协议往返。
 * 关键约束：未知键与非法取值必须抛 EditorConfigError；数组整体替换默认值且拒绝重复项。
 */
import { describe, expect, it } from 'vitest'
import { EditorConfigError } from '@/errors'
import type { EditorHost } from '@/host/contract'
import { DEFAULT_PLACEHOLDER, DEFAULT_SYNC_DEBOUNCE_MS, DEFAULT_SELECTION_TOOLBAR_ITEMS } from '@/options/defaults'
import { resolveOptions } from '@/options/resolveOptions'
import type { MarkdownEditorOptions } from '@/options/types'

/** 以不可信输入调用解析函数：模拟 JS 调用方传入非法配置 */
function resolveRaw(value: unknown): void {
    resolveOptions(value as MarkdownEditorOptions)
}

function createHost(): EditorHost {
    return {
        protocolVersion: 1,
        getSnapshot: (): Promise<never> => Promise.reject(new Error('not used')),
        applyChanges: (): Promise<never> => Promise.reject(new Error('not used')),
        save: (): Promise<{ saved: boolean }> => Promise.resolve({ saved: true }),
        reportSelection: (): Promise<void> => Promise.resolve(),
        onState: (): (() => void) => (): void => undefined,
    }
}

describe('resolveOptions', () => {
    it('缺省字段填充默认值', () => {
        const options = resolveOptions({ host: createHost() })
        expect(options.path).toBe('')
        expect(options.theme).toBe('auto')
        expect(options.themes).toEqual({})
        expect(options.syncDebounceMs).toBe(DEFAULT_SYNC_DEBOUNCE_MS)
        expect(options.placeholder).toBe(DEFAULT_PLACEHOLDER)
        expect(options.toolbar.selection).toEqual(DEFAULT_SELECTION_TOOLBAR_ITEMS)
        expect(options.toolbar.blockMenu).toEqual([
            'convert',
            'tableActions',
            'duplicate',
            'copyText',
            'askAi',
            'addToChat',
            'delete',
        ])
        expect(options.toolbar.documentActions).toEqual(['addDocumentToChat', 'sendToCodeBuddy', 'copyDocument'])
        expect(options.plugins).toEqual([])
        expect(options.events).toEqual({})
        expect(options.hooks).toEqual({})
        expect(options.className).toBe('')
        expect(options.style).toBeUndefined()
    })

    it('显式配置覆盖默认值并保持数组替换语义', () => {
        const style = { color: 'red' }
        const options = resolveOptions({
            host: createHost(),
            path: 'docs/readme.md',
            theme: 'brand',
            themes: { brand: { base: 'dark', tokens: { primary: '#ff7a00' } } },
            capabilities: { aiQuery: false, upload: true },
            syncDebounceMs: 0,
            placeholder: '自定义占位',
            toolbar: {
                selection: ['copy', 'more'],
                blockMenu: ['delete'],
                documentActions: [],
            },
            className: 'custom-root',
            style,
        })
        expect(options.path).toBe('docs/readme.md')
        expect(options.theme).toBe('brand')
        expect(options.toolbar.selection).toEqual(['copy', 'more'])
        expect(options.toolbar.blockMenu).toEqual(['delete'])
        expect(options.toolbar.documentActions).toEqual([])
        expect(options.className).toBe('custom-root')
        expect(options.style).toBe(style)
        expect(options.syncDebounceMs).toBe(0)
    })

    it('未配置 plugins / events / hooks 时共享空集合引用', () => {
        const host = createHost()
        const first = resolveOptions({ host })
        const second = resolveOptions({ host })
        expect(first.plugins).toBe(second.plugins)
        expect(first.events).toBe(second.events)
        expect(first.hooks).toBe(second.hooks)
    })

    it('未知顶层配置项抛带字段路径的错误', () => {
        expect(() => resolveRaw({ host: createHost(), unknownOption: true })).toThrowError(EditorConfigError)
        expect(() => resolveRaw({ host: createHost(), unknownOption: true })).toThrowError(/options\.unknownOption/)
    })

    it('非对象与非法 host 被拒绝', () => {
        expect(() => resolveRaw(null)).toThrowError(EditorConfigError)
        expect(() => resolveRaw({ host: {} })).toThrowError(/options\.host/)
    })

    it('非法数值与能力清单被拒绝', () => {
        expect(() => resolveOptions({ host: createHost(), syncDebounceMs: -1 })).toThrowError(/syncDebounceMs/)
        expect(() => resolveOptions({ host: createHost(), capabilities: { missing: true } as never })).toThrowError(
            /未知能力/,
        )
        expect(() => resolveOptions({ host: createHost(), capabilities: { upload: 'yes' } as never })).toThrowError(
            /必须是布尔值/,
        )
    })

    it('工具条重复项与非法项被拒绝', () => {
        expect(() => resolveOptions({ host: createHost(), toolbar: { selection: ['copy', 'copy'] } })).toThrowError(
            /重复项/,
        )
        expect(() => resolveOptions({ host: createHost(), toolbar: { blockMenu: ['unknown' as never] } })).toThrowError(
            /options\.toolbar\.blockMenu/,
        )
        expect(() =>
            resolveOptions({ host: createHost(), toolbar: { documentActions: ['copy' as never] } }),
        ).toThrowError(/options\.toolbar\.documentActions/)
        expect(() => resolveOptions({ host: createHost(), toolbar: { mode: [] } as never })).toThrowError(/未知字段/)
    })

    it('插件重名与方法校验', () => {
        const plugin = { name: 'dup', setup: (): void => undefined }
        expect(() => resolveOptions({ host: createHost(), plugins: [plugin, plugin] })).toThrowError(/重复/)
        expect(() => resolveOptions({ host: createHost(), plugins: [{ name: 'bad' } as never] })).toThrowError(/setup/)
        expect(() =>
            resolveOptions({ host: createHost(), plugins: [{ name: ' ', setup: (): void => undefined }] }),
        ).toThrowError(/name/)
    })

    it('事件与 hook 名称及处理器类型校验', () => {
        expect(() =>
            resolveOptions({ host: createHost(), events: { unknown: (): void => undefined } as never }),
        ).toThrowError(/options\.events/)
        expect(() => resolveOptions({ host: createHost(), events: { change: 'not-fn' } as never })).toThrowError(
            /必须是函数/,
        )
        expect(() =>
            resolveOptions({ host: createHost(), hooks: { afterSave: (): void => undefined } as never }),
        ).toThrowError(/options\.hooks/)
    })

    it('主题配置委托主题校验：未知主题与内置名冲突均报错', () => {
        expect(() => resolveOptions({ host: createHost(), theme: 'missing' })).toThrowError(/未知主题/)
        expect(() =>
            resolveOptions({
                host: createHost(),
                themes: { light: { base: 'light' } },
            }),
        ).toThrowError(/冲突/)
    })

    it('通知器需实现完整接口', () => {
        expect(() =>
            resolveOptions({ host: createHost(), notifier: { info: (): void => undefined } as never }),
        ).toThrowError(/notifier/)
    })
})
