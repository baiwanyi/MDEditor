/**
 * 配置解析：校验必填项、字段白名单与取值合法性，并填充默认值。
 * 复用约定：主入口每次对 options 做一次解析，插件 setup 与组件渲染只消费 ResolvedOptions；
 * 主题校验委托主题模块，默认值取自 defaults，不重复维护常量。
 * 关键约束：未知键、非法取值、未知能力与未知工具条项一律抛 EditorConfigError（消息带字段路径）；
 * 数组配置整体替换默认值并拒绝重复项；host 需具备契约要求的全部必选方法。
 */
import { EditorConfigError } from '@/errors'
import { EDITOR_CAPABILITIES } from '@/host/contract'
import type { EditorHost, EditorNotifier } from '@/host/contract'
import { EDITOR_EVENT_NAMES, EDITOR_HOOK_NAMES } from '@/plugins/types'
import type { EditorEvents, EditorHooks, MarkdownEditorPlugin } from '@/plugins/types'
import { validateThemeConfig } from '@/theme'
import { DEFAULT_PLACEHOLDER, DEFAULT_SYNC_DEBOUNCE_MS, createDefaultToolbarOptions } from './defaults'
import { BLOCK_MENU_ITEMS, DOCUMENT_ACTION_ITEMS } from './types'
import type {
    BlockMenuItemId,
    DocumentActionItemId,
    MarkdownEditorOptions,
    ResolvedOptions,
    ResolvedToolbarOptions,
} from './types'

const ALLOWED_OPTION_KEYS: readonly string[] = [
    'host',
    'path',
    'theme',
    'themes',
    'capabilities',
    'notifier',
    'syncDebounceMs',
    'placeholder',
    'toolbar',
    'plugins',
    'events',
    'hooks',
    'className',
    'style',
]

const CAPABILITY_NAMES: ReadonlySet<string> = new Set<string>(EDITOR_CAPABILITIES)
const EVENT_NAMES: ReadonlySet<string> = new Set<string>(EDITOR_EVENT_NAMES)
const HOOK_NAMES: ReadonlySet<string> = new Set<string>(EDITOR_HOOK_NAMES)

/** 缺省空集合共享同一引用：未配置插件/事件/hook 时选项重复解析不会触发插件重装 */
const NO_PLUGINS: readonly MarkdownEditorPlugin[] = []
const NO_EVENTS: EditorEvents = {}
const NO_HOOKS: EditorHooks = {}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isEditorHost(value: unknown): value is EditorHost {
    if (!isRecord(value)) {
        return false
    }
    return (
        typeof value['protocolVersion'] === 'number' &&
        typeof value['getSnapshot'] === 'function' &&
        typeof value['applyChanges'] === 'function' &&
        typeof value['save'] === 'function' &&
        typeof value['reportSelection'] === 'function' &&
        typeof value['onState'] === 'function'
    )
}

function isEditorNotifier(value: unknown): value is EditorNotifier {
    if (!isRecord(value)) {
        return false
    }
    return ['info', 'success', 'warning', 'error', 'dismiss'].every((key) => typeof value[key] === 'function')
}

function readOptionalString(record: Record<string, unknown>, key: string, fallback: string): string {
    const value = record[key]
    if (value === undefined) {
        return fallback
    }
    if (typeof value !== 'string') {
        throw new EditorConfigError(`options.${key} 必须是字符串`)
    }
    return value
}

function readDebounce(value: unknown): number {
    if (value === undefined) {
        return DEFAULT_SYNC_DEBOUNCE_MS
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        throw new EditorConfigError('options.syncDebounceMs 必须是非负有限数字')
    }
    return value
}

function validateCapabilities(value: unknown): void {
    if (value === undefined) {
        return
    }
    if (!isRecord(value)) {
        throw new EditorConfigError('options.capabilities 必须是对象')
    }
    for (const [name, enabled] of Object.entries(value)) {
        if (!CAPABILITY_NAMES.has(name)) {
            throw new EditorConfigError(`options.capabilities 含未知能力 "${name}"`)
        }
        if (enabled !== undefined && typeof enabled !== 'boolean') {
            throw new EditorConfigError(`options.capabilities.${name} 必须是布尔值`)
        }
    }
}

function validateHandlerMap(value: unknown, allowed: ReadonlySet<string>, field: string): void {
    if (value === undefined) {
        return
    }
    if (!isRecord(value)) {
        throw new EditorConfigError(`options.${field} 必须是对象`)
    }
    for (const [name, handler] of Object.entries(value)) {
        if (!allowed.has(name)) {
            throw new EditorConfigError(`options.${field} 含未知项 "${name}"`)
        }
        if (handler !== undefined && typeof handler !== 'function') {
            throw new EditorConfigError(`options.${field}.${name} 必须是函数`)
        }
    }
}

function validatePlugins(value: unknown): void {
    if (value === undefined) {
        return
    }
    if (!Array.isArray(value)) {
        throw new EditorConfigError('options.plugins 必须是数组')
    }
    const plugins: readonly unknown[] = value
    const names = new Set<string>()
    for (const [index, plugin] of plugins.entries()) {
        if (!isRecord(plugin)) {
            throw new EditorConfigError(`options.plugins[${String(index)}] 必须是对象`)
        }
        const name = plugin['name']
        if (typeof name !== 'string' || name.trim() === '') {
            throw new EditorConfigError(`options.plugins[${String(index)}].name 必须是非空字符串`)
        }
        if (names.has(name)) {
            throw new EditorConfigError(`插件名 "${name}" 重复，请保证插件名称唯一`)
        }
        names.add(name)
        if (typeof plugin['setup'] !== 'function') {
            throw new EditorConfigError(`插件 "${name}" 缺少 setup 函数`)
        }
    }
}

function readSelectionItems(value: unknown, fallback: readonly string[]): readonly string[] {
    if (value === undefined) {
        return [...fallback]
    }
    if (!Array.isArray(value)) {
        throw new EditorConfigError('options.toolbar.selection 必须是数组')
    }
    const items: readonly unknown[] = value
    const result: string[] = []
    const seen = new Set<string>()
    for (const item of items) {
        if (typeof item !== 'string' || item.trim() === '') {
            throw new EditorConfigError('options.toolbar.selection 的每一项必须是非空字符串')
        }
        if (seen.has(item)) {
            throw new EditorConfigError(`options.toolbar.selection 含重复项 "${item}"`)
        }
        seen.add(item)
        result.push(item)
    }
    return result
}

function readEnumItems<T extends string>(
    value: unknown,
    allowed: readonly T[],
    field: string,
    fallback: readonly T[],
): readonly T[] {
    if (value === undefined) {
        return [...fallback]
    }
    if (!Array.isArray(value)) {
        throw new EditorConfigError(`${field} 必须是数组`)
    }
    const items: readonly unknown[] = value
    const allowedValues: readonly string[] = allowed
    const result: T[] = []
    const seen = new Set<string>()
    for (const item of items) {
        if (typeof item !== 'string' || !allowedValues.includes(item)) {
            throw new EditorConfigError(`${field} 含非法项，可用值：${allowed.join(' / ')}`)
        }
        if (seen.has(item)) {
            throw new EditorConfigError(`${field} 含重复项 "${item}"`)
        }
        seen.add(item)
        result.push(item as T)
    }
    return result
}

function resolveToolbar(value: unknown): ResolvedToolbarOptions {
    const defaults = createDefaultToolbarOptions()
    if (value === undefined) {
        return defaults
    }
    if (!isRecord(value)) {
        throw new EditorConfigError('options.toolbar 必须是对象')
    }
    for (const key of Object.keys(value)) {
        if (key !== 'selection' && key !== 'blockMenu' && key !== 'documentActions') {
            throw new EditorConfigError(`options.toolbar 含未知字段 "${key}"`)
        }
    }
    return {
        selection: readSelectionItems(value['selection'], defaults.selection),
        blockMenu: readEnumItems<BlockMenuItemId>(
            value['blockMenu'],
            BLOCK_MENU_ITEMS,
            'options.toolbar.blockMenu',
            defaults.blockMenu,
        ),
        documentActions: readEnumItems<DocumentActionItemId>(
            value['documentActions'],
            DOCUMENT_ACTION_ITEMS,
            'options.toolbar.documentActions',
            defaults.documentActions,
        ),
    }
}

/** 解析并校验编辑器配置：返回所有字段已填默认值的运行期配置 */
export function resolveOptions(input: MarkdownEditorOptions): ResolvedOptions {
    if (!isRecord(input)) {
        throw new EditorConfigError('options 必须是对象')
    }
    for (const key of Object.keys(input)) {
        if (!ALLOWED_OPTION_KEYS.includes(key)) {
            throw new EditorConfigError(`未知配置项 "options.${key}"，可用项：${ALLOWED_OPTION_KEYS.join('、')}`)
        }
    }
    const host = input['host']
    if (!isEditorHost(host)) {
        throw new EditorConfigError('options.host 必须是实现 EditorHost 契约的对象（缺少必选方法）')
    }
    validateThemeConfig(input['theme'] ?? 'auto', input['themes'])
    validateCapabilities(input['capabilities'])
    const notifier = input['notifier']
    if (notifier !== undefined && !isEditorNotifier(notifier)) {
        throw new EditorConfigError('options.notifier 必须实现 info / success / warning / error / dismiss')
    }
    validateHandlerMap(input['events'], EVENT_NAMES, 'events')
    validateHandlerMap(input['hooks'], HOOK_NAMES, 'hooks')
    validatePlugins(input['plugins'])
    const style = input['style']
    if (style !== undefined && !isRecord(style)) {
        throw new EditorConfigError('options.style 必须是样式对象')
    }
    return {
        host,
        path: readOptionalString(input, 'path', ''),
        theme: input['theme'] ?? 'auto',
        themes: input['themes'] ?? {},
        capabilities: input['capabilities'],
        notifier,
        syncDebounceMs: readDebounce(input['syncDebounceMs']),
        placeholder: readOptionalString(input, 'placeholder', DEFAULT_PLACEHOLDER),
        toolbar: resolveToolbar(input['toolbar']),
        plugins: input['plugins'] ?? NO_PLUGINS,
        events: input['events'] ?? NO_EVENTS,
        hooks: input['hooks'] ?? NO_HOOKS,
        className: readOptionalString(input, 'className', ''),
        style,
    }
}
