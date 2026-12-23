/**
 * 扩展运行时用例：覆盖事件总线、hook 管线、命令注册表、工具条项与插件生命周期。
 * 复用约定：直接调用 ./plugins 导出的 createEditorRuntime，不渲染 React 组件，也不访问 DOM。
 * 关键约束：重复注册抛 EditorConfigError；插件 setup 异常回滚自身注册；异常处理器记录日志且隔离。
 */
import { describe, expect, it, vi } from 'vitest'
import { EditorConfigError } from '@/errors'
import { createEditorRuntime } from '@/plugins'
import type { EditorCommand, MarkdownEditorPlugin } from '@/plugins'

function createCommand(id: string, onRun?: () => void): EditorCommand {
    return {
        id,
        label: id,
        run: (): void => {
            onRun?.()
        },
    }
}

describe('事件总线', () => {
    it('按注册顺序派发，取消订阅后不再接收', () => {
        const runtime = createEditorRuntime()
        const versions: number[] = []
        const off = runtime.on('change', ({ version }) => {
            versions.push(version)
        })
        runtime.emit('change', { version: 1, appliedBlocks: 2 })
        off()
        runtime.emit('change', { version: 2, appliedBlocks: 0 })
        expect(versions).toEqual([1])
    })

    it('配置事件先于订阅者执行', () => {
        const runtime = createEditorRuntime()
        const order: string[] = []
        runtime.setConfigEvents({ focus: (): void => void order.push('config') })
        runtime.on('focus', (): void => void order.push('listener'))
        runtime.emit('focus', undefined)
        expect(order).toEqual(['config', 'listener'])
    })

    it('单个处理器抛错只记录日志，不影响其它处理器', () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation((): void => undefined)
        const runtime = createEditorRuntime()
        const handler = vi.fn()
        runtime.on('load', (): void => {
            throw new Error('boom')
        })
        runtime.on('load', handler)
        expect(() => runtime.emit('load', undefined)).not.toThrow()
        expect(handler).toHaveBeenCalledTimes(1)
        expect(errorSpy).toHaveBeenCalled()
    })
})

describe('hook 管线', () => {
    it('配置 hook 先于插件 hook，返回 false 立即中止', async () => {
        const runtime = createEditorRuntime()
        const order: string[] = []
        runtime.setConfigHooks({
            beforeSave: (): boolean => {
                order.push('config')
                return true
            },
        })
        runtime.addHook('beforeSave', (): boolean => {
            order.push('plugin')
            return false
        })
        runtime.addHook('beforeSave', (): boolean => {
            order.push('after-block')
            return true
        })
        await expect(runtime.runHook('beforeSave', { path: 'docs/a.md' })).resolves.toBe(false)
        expect(order).toEqual(['config', 'plugin'])
    })

    it('支持异步结果，注销后恢复放行', async () => {
        const runtime = createEditorRuntime()
        const off = runtime.addHook('beforeUpload', async (): Promise<boolean> => {
            await Promise.resolve()
            return false
        })
        const files = [new File(['x'], 'a.png', { type: 'image/png' })]
        await expect(runtime.runHook('beforeUpload', { files })).resolves.toBe(false)
        off()
        await expect(runtime.runHook('beforeUpload', { files })).resolves.toBe(true)
    })

    it('hook 抛错记录日志并视为拦截', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation((): void => undefined)
        const runtime = createEditorRuntime()
        runtime.addHook('beforeChange', (): void => {
            throw new Error('boom')
        })
        await expect(runtime.runHook('beforeChange', { path: 'a.md', version: 1, blocks: [] })).resolves.toBe(false)
        expect(errorSpy).toHaveBeenCalled()
    })
})

describe('命令注册表', () => {
    it('注册后可执行并读取上下文路径，注销后不可执行', () => {
        const runtime = createEditorRuntime()
        runtime.setPath('docs/a.md')
        const paths: string[] = []
        const dispose = runtime.registerCommand({
            id: 'say',
            label: 'Say',
            slash: 'insert',
            run: (context): void => {
                paths.push(context.path)
                expect(context.editor).toBeNull()
            },
        })
        expect(runtime.getCommands().map((command) => command.id)).toEqual(['say'])
        expect(runtime.getSlashCommands().map((command) => command.id)).toEqual(['say'])
        expect(runtime.executeCommand('say')).toBe(true)
        expect(runtime.executeCommand('say', { range: null })).toBe(true)
        expect(runtime.executeCommand('missing')).toBe(false)
        expect(paths).toEqual(['docs/a.md', 'docs/a.md'])
        dispose()
        expect(runtime.getCommand('say')).toBeUndefined()
        expect(runtime.executeCommand('say')).toBe(false)
    })

    it('非斜杠命令不进入斜杠集合，重复 id 与非法命令抛 EditorConfigError', () => {
        const runtime = createEditorRuntime()
        runtime.registerCommand(createCommand('plain-command'))
        expect(runtime.getSlashCommands()).toEqual([])
        expect(() => runtime.registerCommand(createCommand('plain-command'))).toThrowError(EditorConfigError)
        expect(() => runtime.registerCommand({ id: 'bad', label: '', run: (): void => undefined })).toThrowError(
            /label/,
        )
        expect(() => runtime.registerCommand({ id: 'bad', label: 'Bad', run: null as never })).toThrowError(/run/)
    })

    it('异步命令失败记录日志且不影响后续执行', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation((): void => undefined)
        const runtime = createEditorRuntime()
        runtime.registerCommand({
            id: 'async-fail',
            label: '异步失败',
            run: async (): Promise<void> => {
                await Promise.resolve()
                throw new Error('boom')
            },
        })
        expect(runtime.executeCommand('async-fail')).toBe(true)
        await Promise.resolve()
        await Promise.resolve()
        expect(errorSpy).toHaveBeenCalled()
    })
})

describe('工具条项与订阅', () => {
    it('注册工具条项并通知订阅者，重复 id 抛错', () => {
        const runtime = createEditorRuntime()
        const listener = vi.fn()
        const unsubscribe = runtime.subscribe(listener)
        runtime.registerToolbarItem({ id: 'stamp', render: (): null => null })
        expect(runtime.getToolbarItem('stamp')?.id).toBe('stamp')
        expect(runtime.getToolbarItems()).toHaveLength(1)
        expect(listener).toHaveBeenCalledTimes(1)
        expect(() => runtime.registerToolbarItem({ id: 'stamp', render: (): null => null })).toThrowError(
            EditorConfigError,
        )
        unsubscribe()
        runtime.registerCommand(createCommand('another'))
        expect(listener).toHaveBeenCalledTimes(1)
    })
})

describe('插件生命周期', () => {
    it('setup 内的注册与订阅随清理函数自动回收', async () => {
        const runtime = createEditorRuntime()
        const versions: number[] = []
        const plugin: MarkdownEditorPlugin = {
            name: 'demo',
            setup: (context): void => {
                context.registerCommand(createCommand('demo-command'))
                context.registerToolbarItem({ id: 'demo-item', render: (): null => null })
                context.on('change', ({ version }): void => void versions.push(version))
                context.addHook('beforeSave', (): boolean => false)
            },
        }
        const cleanup = runtime.applyPlugins([plugin])
        expect(runtime.getCommand('demo-command')).toBeDefined()
        expect(runtime.getToolbarItem('demo-item')).toBeDefined()
        runtime.emit('change', { version: 3, appliedBlocks: 1 })
        expect(versions).toEqual([3])
        await expect(runtime.runHook('beforeSave', { path: 'a.md' })).resolves.toBe(false)

        cleanup()
        expect(runtime.getCommand('demo-command')).toBeUndefined()
        expect(runtime.getToolbarItem('demo-item')).toBeUndefined()
        runtime.emit('change', { version: 4, appliedBlocks: 1 })
        expect(versions).toEqual([3])
        await expect(runtime.runHook('beforeSave', { path: 'a.md' })).resolves.toBe(true)
    })

    it('setup 抛错时回滚本次已注册内容并记录日志', () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation((): void => undefined)
        const runtime = createEditorRuntime()
        const broken: MarkdownEditorPlugin = {
            name: 'broken',
            setup: (context): void => {
                context.registerCommand(createCommand('partial-command'))
                throw new Error('boom')
            },
        }
        runtime.applyPlugins([broken])
        expect(runtime.getCommand('partial-command')).toBeUndefined()
        expect(errorSpy).toHaveBeenCalled()
    })

    it('插件自身 cleanup 在自动回收之前执行', () => {
        const runtime = createEditorRuntime()
        const calls: string[] = []
        const plugin: MarkdownEditorPlugin = {
            name: 'cleanup-order',
            setup: (): (() => void) => (): void => {
                calls.push('own-cleanup')
            },
        }
        const cleanup = runtime.applyPlugins([plugin, { name: 'second', setup: (): void => undefined }])
        cleanup()
        expect(calls).toEqual(['own-cleanup'])
    })
})
