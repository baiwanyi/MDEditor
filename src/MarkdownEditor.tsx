/**
 * 编辑器 React 组件：解析 options、装配运行时与主题，并以 Context 注入编辑区。
 * 复用约定：配置校验走 resolveOptions，主题解析走 resolveTheme；宿主、运行时与配置经
 * EditorHostContext 下发；内置命令在运行时创建时统一注册，插件在 effect 中安装与清理。
 * 关键约束：不依赖 VSCode API 与全局配置；多实例各自独立，主题只写根容器内联变量与 dark 类；
 * options 变化会同步运行时配置并重建插件，调用方应保持 options 引用稳定（例如 useMemo）。
 */
import { useCallback, useEffect, useImperativeHandle, useMemo, useState, useSyncExternalStore } from 'react'
import { EditorScreen } from '@/editor/EditorScreen'
import { BUILTIN_COMMANDS } from '@/editor/slash/slashCommands'
import { resolveCapabilities } from '@/host/capabilities'
import { EditorHostContext } from '@/host/context'
import type { EditorContextValue } from '@/host/context'
import { EDITOR_HOST_PROTOCOL_VERSION } from '@/host/contract'
import type { EditorCoreHandle, MarkdownEditorHandle } from '@/host/handle'
import { createDefaultNotifier } from '@/host/notifier'
import { resolveOptions } from '@/options/resolveOptions'
import type { MarkdownEditorOptions } from '@/options/types'
import { createEditorRuntime } from '@/plugins/runtime'
import type { EditorRuntimeController } from '@/plugins/runtime'
import { resolveTheme, validateThemeConfig } from '@/theme/resolveTheme'
import type { ThemeBase, ThemeDefinition, ThemeInput } from '@/theme/types'
import { TooltipProvider } from '@/ui/Tooltip'
import './styles.css'
import type { JSX, Ref } from 'react'

/** MarkdownEditor 组件配置：options 为唯一配置入口，onReady 与 ref 为 React 绑定入口 */
export interface MarkdownEditorProps {
    options: MarkdownEditorOptions
    onReady?: (handle: MarkdownEditorHandle) => void
    ref?: Ref<MarkdownEditorHandle>
}

/** 判定为深色的宿主主题标识，high-contrast 同样使用深色底色 */
const DARK_THEME_KINDS = ['vscode-dark', 'vscode-high-contrast']

/** 读取根节点显式声明的 color-scheme：调用方切换明暗时会同步更新 html.style.colorScheme */
function readHostColorScheme(): ThemeBase | null {
    for (const element of [document.documentElement, document.body]) {
        const scheme = element.style.colorScheme
        if (scheme === 'dark' || scheme === 'light') {
            return scheme
        }
    }
    return null
}

/** 订阅宿主主题与系统配色变化，供 theme='auto' 解析使用 */
function subscribeHostTheme(notify: () => void): () => void {
    const observer = new MutationObserver(notify)
    const options: MutationObserverInit = {
        attributes: true,
        attributeFilter: ['class', 'style', 'data-vscode-theme-kind'],
    }
    observer.observe(document.documentElement, options)
    observer.observe(document.body, options)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', notify)
    return (): void => {
        observer.disconnect()
        media.removeEventListener('change', notify)
    }
}

/** 读取宿主或系统是否偏好深色：VSCode 主题属性 > color-scheme > dark 类 > 系统偏好 */
function getHostPrefersDark(): boolean {
    const kind = document.body.dataset.vscodeThemeKind
    if (kind !== undefined && kind !== '') {
        return DARK_THEME_KINDS.includes(kind)
    }
    const scheme = readHostColorScheme()
    if (scheme !== null) {
        return scheme === 'dark'
    }
    if (document.documentElement.classList.contains('dark') || document.body.classList.contains('dark')) {
        return true
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function useHostPrefersDark(): boolean {
    return useSyncExternalStore(subscribeHostTheme, getHostPrefersDark, (): boolean => false)
}

/** 首帧就绪前的占位句柄：所有操作为空操作，避免调用方判空 */
const PENDING_HANDLE: MarkdownEditorHandle = {
    flush: (): Promise<boolean> => Promise.resolve(false),
    reload: (): Promise<void> => Promise.resolve(),
    insertContent: (): void => undefined,
    getMarkdown: (): Promise<string> => Promise.resolve(''),
    getSelectedText: (): string => '',
    insertText: (): void => undefined,
    focus: (): void => undefined,
    blur: (): void => undefined,
    undo: (): void => undefined,
    redo: (): void => undefined,
    exec: (): boolean => false,
    on: (): (() => void) => (): void => undefined,
    off: (): void => undefined,
    setTheme: (): void => undefined,
}

interface ThemeOverrideState {
    themeSource: ThemeInput
    themesSource: Readonly<Record<string, ThemeDefinition>>
    value: ThemeInput
}

/** 宿主无关的富文本 Markdown 编辑器 */
export function MarkdownEditor({ options: rawOptions, onReady, ref }: MarkdownEditorProps): JSX.Element {
    const options = useMemo(() => resolveOptions(rawOptions), [rawOptions])
    const runtime = useMemo<EditorRuntimeController>(() => {
        const created = createEditorRuntime()
        for (const command of BUILTIN_COMMANDS) {
            created.registerCommand(command)
        }
        return created
    }, [])
    const capabilities = useMemo<ReadonlySet<string>>(
        () => resolveCapabilities(options.host, options.capabilities),
        [options.capabilities, options.host],
    )
    const notifier = useMemo(() => options.notifier ?? createDefaultNotifier(), [options.notifier])

    useEffect(() => {
        runtime.setPath(options.path)
    }, [options.path, runtime])

    useEffect(() => {
        runtime.setCapabilities(capabilities)
    }, [capabilities, runtime])

    useEffect(() => {
        runtime.setConfigEvents(options.events)
    }, [options.events, runtime])

    useEffect(() => {
        runtime.setConfigHooks(options.hooks)
    }, [options.hooks, runtime])

    useEffect(() => runtime.applyPlugins(options.plugins), [options.plugins, runtime])

    useEffect(() => {
        const version: number = options.host.protocolVersion
        if (version !== EDITOR_HOST_PROTOCOL_VERSION) {
            console.warn(`编辑器宿主协议版本不匹配：期望 ${EDITOR_HOST_PROTOCOL_VERSION}，实际 ${version}`)
        }
    }, [options.host])

    const contextValue = useMemo<EditorContextValue>(
        () => ({
            host: options.host,
            notifier,
            capabilities,
            path: options.path,
            syncDebounceMs: options.syncDebounceMs,
            options,
            runtime,
        }),
        [capabilities, notifier, options, runtime],
    )

    const isHostDark = useHostPrefersDark()
    const [themeOverride, setThemeOverride] = useState<ThemeOverrideState | null>(null)
    const isOverrideActive =
        themeOverride !== null &&
        themeOverride.themeSource === options.theme &&
        themeOverride.themesSource === options.themes
    const activeTheme: ThemeInput = isOverrideActive ? themeOverride.value : options.theme
    const resolvedTheme = useMemo(
        () => resolveTheme(activeTheme, options.themes, isHostDark),
        [activeTheme, isHostDark, options.themes],
    )

    const [coreHandle, setCoreHandle] = useState<EditorCoreHandle | null>(null)
    const handleSetTheme = useCallback(
        (theme: ThemeInput): void => {
            validateThemeConfig(theme, options.themes)
            setThemeOverride({ themeSource: options.theme, themesSource: options.themes, value: theme })
        },
        [options.theme, options.themes],
    )
    const readyHandle = useMemo<MarkdownEditorHandle>(
        () => (coreHandle === null ? PENDING_HANDLE : { ...coreHandle, setTheme: handleSetTheme }),
        [coreHandle, handleSetTheme],
    )
    useImperativeHandle(ref, (): MarkdownEditorHandle => readyHandle, [readyHandle])

    useEffect(() => {
        if (coreHandle !== null) {
            onReady?.(readyHandle)
        }
    }, [coreHandle, onReady, readyHandle])

    const rootClassName = ['md-editor-root', resolvedTheme.className, options.className]
        .filter((name): boolean => name !== '')
        .join(' ')

    return (
        <div
            className={rootClassName}
            data-md-editor-theme={resolvedTheme.name}
            style={{ ...resolvedTheme.cssVariables, ...options.style }}
        >
            <EditorHostContext value={contextValue}>
                <TooltipProvider>
                    <EditorScreen onReady={setCoreHandle} />
                </TooltipProvider>
            </EditorHostContext>
        </div>
    )
}
