/**
 * 编辑器运行时：命令注册表、事件总线、hook 管线与插件生命周期。
 * 复用约定：主入口创建单一实例并放入上下文，句柄、编辑器内核与插件上下文共用同一份；
 * 配置提供的 events/hooks 与插件订阅分开存放，替换配置不会影响插件已注册的处理器。
 * 关键约束：命令 id 与工具条项 id 唯一，重复注册抛 EditorConfigError；插件 setup 异常只记录日志并回滚；
 * 命令、工具条项与插件变更都会递增 revision 并通知订阅者，供界面按需重渲染。
 */
import { EditorConfigError } from '@/errors'
import type {
    EditorCommand,
    EditorCommandContext,
    EditorCommandPayload,
    EditorEventName,
    EditorEventHandler,
    EditorEventMap,
    EditorEvents,
    EditorHookHandler,
    EditorHookMap,
    EditorHookName,
    EditorHooks,
    EditorRuntime,
    MarkdownEditorPlugin,
    PluginSetupContext,
    ToolbarItemDefinition,
} from './types'

const EMPTY_CAPABILITIES: ReadonlySet<string> = new Set<string>()

/** 运行时控制面：在公共 EditorRuntime 之外提供配置同步、插件安装与销毁 */
export interface EditorRuntimeController extends EditorRuntime {
    setConfigEvents: (events: EditorEvents) => void
    setConfigHooks: (hooks: EditorHooks) => void
    applyPlugins: (plugins: readonly MarkdownEditorPlugin[]) => () => void
    dispose: () => void
}

type StoredEventListener = (payload: EditorEventMap[EditorEventName]) => void
type StoredHookHandler = (payload: EditorHookMap[EditorHookName]) => boolean | void | Promise<boolean | void>

export function createEditorRuntime(): EditorRuntimeController {
    let editor: EditorCommandContext['editor'] = null
    let path = ''
    let capabilities: ReadonlySet<string> = EMPTY_CAPABILITIES
    let revision = 0

    const eventListeners = new Map<EditorEventName, Set<StoredEventListener>>()
    const pluginHooks = new Map<EditorHookName, StoredHookHandler[]>()
    const commands = new Map<string, EditorCommand>()
    const toolbarItems = new Map<string, ToolbarItemDefinition>()
    const subscribers = new Set<() => void>()
    let configEvents: EditorEvents = {}
    let configHooks: EditorHooks = {}

    const bumpRevision = (): void => {
        revision += 1
        for (const listener of [...subscribers]) {
            listener()
        }
    }

    const subscribe = (listener: () => void): (() => void) => {
        subscribers.add(listener)
        return (): void => {
            subscribers.delete(listener)
        }
    }

    function on<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): () => void {
        let handlers = eventListeners.get(name)
        if (handlers === undefined) {
            handlers = new Set<StoredEventListener>()
            eventListeners.set(name, handlers)
        }
        const stored = handler as StoredEventListener
        handlers.add(stored)
        return (): void => {
            handlers.delete(stored)
        }
    }

    function off<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): void {
        eventListeners.get(name)?.delete(handler as StoredEventListener)
    }

    function emit<K extends EditorEventName>(name: K, payload: EditorEventMap[K]): void {
        const configured = configEvents[name]
        if (configured !== undefined) {
            try {
                configured(payload)
            } catch (error) {
                console.error(`[mdeditor] 事件 "${name}" 的处理器执行失败`, error)
            }
        }
        const handlers = eventListeners.get(name)
        if (handlers === undefined) {
            return
        }
        for (const handler of [...handlers]) {
            try {
                handler(payload)
            } catch (error) {
                console.error(`[mdeditor] 事件 "${name}" 的处理器执行失败`, error)
            }
        }
    }

    function addHook<K extends EditorHookName>(name: K, handler: EditorHookHandler<K>): () => void {
        const list = pluginHooks.get(name) ?? []
        const stored = handler as StoredHookHandler
        list.push(stored)
        pluginHooks.set(name, list)
        return (): void => {
            const current = pluginHooks.get(name)
            if (current === undefined) {
                return
            }
            const index = current.indexOf(stored)
            if (index >= 0) {
                current.splice(index, 1)
            }
        }
    }

    async function runHook<K extends EditorHookName>(name: K, payload: EditorHookMap[K]): Promise<boolean> {
        const configured = configHooks[name]
        const handlers: StoredHookHandler[] = [...(pluginHooks.get(name) ?? [])]
        if (configured !== undefined) {
            const storedConfigured = configured as StoredHookHandler
            // 配置 hook 排在插件 hook 之前：先执行调用方自己的拦截规则
            handlers.unshift(storedConfigured)
        }
        for (const handler of handlers) {
            try {
                const shouldContinue = (await handler(payload)) !== false
                if (!shouldContinue) {
                    return false
                }
            } catch (error) {
                console.error(`[mdeditor] hook "${name}" 执行失败`, error)
                return false
            }
        }
        return true
    }

    const validateCommand = (command: EditorCommand): void => {
        if (typeof command !== 'object' || command === null) {
            throw new EditorConfigError('命令必须是对象')
        }
        if (typeof command.id !== 'string' || command.id.trim() === '') {
            throw new EditorConfigError('命令必须包含非空字符串 id')
        }
        if (typeof command.label !== 'string' || command.label.trim() === '') {
            throw new EditorConfigError(`命令 "${command.id}" 必须包含非空 label`)
        }
        if (typeof command.run !== 'function') {
            throw new EditorConfigError(`命令 "${command.id}" 缺少 run 函数`)
        }
    }

    const registerCommand = (command: EditorCommand): (() => void) => {
        validateCommand(command)
        if (commands.has(command.id)) {
            throw new EditorConfigError(`命令 id "${command.id}" 已存在，不能重复注册`)
        }
        commands.set(command.id, command)
        bumpRevision()
        return (): void => {
            if (commands.get(command.id) === command) {
                commands.delete(command.id)
                bumpRevision()
            }
        }
    }

    const registerToolbarItem = (item: ToolbarItemDefinition): (() => void) => {
        if (typeof item !== 'object' || item === null) {
            throw new EditorConfigError('工具条项必须是对象')
        }
        if (typeof item.id !== 'string' || item.id.trim() === '') {
            throw new EditorConfigError('工具条项必须包含非空字符串 id')
        }
        if (typeof item.render !== 'function') {
            throw new EditorConfigError(`工具条项 "${item.id}" 缺少 render 函数`)
        }
        if (toolbarItems.has(item.id)) {
            throw new EditorConfigError(`工具条项 id "${item.id}" 已存在，不能重复注册`)
        }
        toolbarItems.set(item.id, item)
        bumpRevision()
        return (): void => {
            if (toolbarItems.get(item.id) === item) {
                toolbarItems.delete(item.id)
                bumpRevision()
            }
        }
    }

    const executeCommand = (id: string, payload?: EditorCommandPayload): boolean => {
        const command = commands.get(id)
        if (command === undefined) {
            return false
        }
        const context: EditorCommandContext = { editor, runtime, path }
        try {
            const result = command.run(context, payload)
            if (result instanceof Promise) {
                void result.catch((error: unknown): void => {
                    console.error(`[mdeditor] 命令 "${id}" 执行失败`, error)
                })
            }
            return true
        } catch (error) {
            console.error(`[mdeditor] 命令 "${id}" 执行失败`, error)
            return false
        }
    }

    const runtime: EditorRuntimeController = {
        getEditor: (): EditorCommandContext['editor'] => editor,
        setEditor: (nextEditor: EditorCommandContext['editor']): void => {
            editor = nextEditor
        },
        getPath: (): string => path,
        setPath: (nextPath: string): void => {
            path = nextPath
        },
        getCapabilities: (): ReadonlySet<string> => capabilities,
        setCapabilities: (nextCapabilities: ReadonlySet<string>): void => {
            capabilities = nextCapabilities
        },
        getRevision: (): number => revision,
        subscribe,
        on,
        off,
        emit,
        addHook,
        runHook,
        registerCommand,
        getCommands: (): readonly EditorCommand[] => [...commands.values()],
        getSlashCommands: (): readonly EditorCommand[] =>
            [...commands.values()].filter((command) => command.slash !== undefined),
        executeCommand,
        getCommand: (id: string): EditorCommand | undefined => commands.get(id),
        registerToolbarItem,
        getToolbarItem: (id: string): ToolbarItemDefinition | undefined => toolbarItems.get(id),
        getToolbarItems: (): readonly ToolbarItemDefinition[] => [...toolbarItems.values()],
        setConfigEvents: (events: EditorEvents): void => {
            configEvents = events
        },
        setConfigHooks: (hooks: EditorHooks): void => {
            configHooks = hooks
        },
        applyPlugins: (plugins: readonly MarkdownEditorPlugin[]): (() => void) => {
            const cleanups: (() => void)[] = []
            for (const plugin of plugins) {
                const pluginDisposers: (() => void)[] = []
                const context: PluginSetupContext = {
                    registerCommand: (command: EditorCommand): (() => void) => {
                        const dispose = registerCommand(command)
                        pluginDisposers.push(dispose)
                        return dispose
                    },
                    on<K extends EditorEventName>(name: K, handler: EditorEventHandler<K>): () => void {
                        const dispose = on(name, handler)
                        pluginDisposers.push(dispose)
                        return dispose
                    },
                    addHook<K extends EditorHookName>(name: K, handler: EditorHookHandler<K>): () => void {
                        const dispose = addHook(name, handler)
                        pluginDisposers.push(dispose)
                        return dispose
                    },
                    registerToolbarItem: (item: ToolbarItemDefinition): (() => void) => {
                        const dispose = registerToolbarItem(item)
                        pluginDisposers.push(dispose)
                        return dispose
                    },
                    getPath: (): string => path,
                    getCapabilities: (): ReadonlySet<string> => capabilities,
                }
                try {
                    const ownCleanup = plugin.setup(context)
                    cleanups.push((): void => {
                        if (typeof ownCleanup === 'function') {
                            try {
                                ownCleanup()
                            } catch (error) {
                                console.error(`[mdeditor] 插件 "${plugin.name}" 清理失败`, error)
                            }
                        }
                        for (const dispose of [...pluginDisposers].reverse()) {
                            dispose()
                        }
                    })
                } catch (error) {
                    console.error(`[mdeditor] 插件 "${plugin.name}" 初始化失败`, error)
                    for (const dispose of [...pluginDisposers].reverse()) {
                        dispose()
                    }
                }
            }
            return (): void => {
                for (const cleanup of [...cleanups].reverse()) {
                    cleanup()
                }
            }
        },
        dispose: (): void => {
            configEvents = {}
            configHooks = {}
            pluginHooks.clear()
            eventListeners.clear()
            commands.clear()
            toolbarItems.clear()
            subscribers.clear()
            editor = null
        },
    }

    return runtime
}
