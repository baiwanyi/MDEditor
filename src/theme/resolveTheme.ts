/**
 * 主题校验与解析：把内置名、已注册主题名或内联定义解析成带 CSS 变量的结果。
 * 复用约定：配置层在创建期调用校验函数，渲染层用解析结果写根节点 data 属性与内联变量；
 * 未知主题名与非法令牌值一律抛 EditorConfigError，不静默回落。
 * 关键约束：自定义主题名不得占用 light / dark / auto；base 缺省为 light，
 * 解析结果总是全量令牌（未覆盖字段继承 base 内置值），内联变量优先于 styles.css 的回退链。
 */
import { EditorConfigError } from '@/errors'
import { DARK_THEME_TOKENS, LIGHT_THEME_TOKENS, buildThemeCssVariables, isThemeTokenKey } from './tokens'
import type { ResolvedTheme, ThemeBase, ThemeDefinition, ThemeInput, ThemeTokens } from './types'

const BUILTIN_THEME_NAMES: readonly string[] = ['light', 'dark', 'auto']

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 校验单个主题定义：字段白名单、base 取值与 tokens 键值类型 */
export function validateThemeDefinition(name: string, definition: unknown): void {
    if (!isRecord(definition)) {
        throw new EditorConfigError(`主题 "${name}" 必须是对象`)
    }
    for (const key of Object.keys(definition)) {
        if (key !== 'base' && key !== 'tokens') {
            throw new EditorConfigError(`主题 "${name}" 含未知字段 "${key}"`)
        }
    }
    const base = definition['base']
    if (base !== undefined && base !== 'light' && base !== 'dark') {
        throw new EditorConfigError(`主题 "${name}" 的 base 只能是 "light" 或 "dark"`)
    }
    const tokens = definition['tokens']
    if (tokens === undefined) {
        return
    }
    if (!isRecord(tokens)) {
        throw new EditorConfigError(`主题 "${name}" 的 tokens 必须是对象`)
    }
    for (const [key, value] of Object.entries(tokens)) {
        if (!isThemeTokenKey(key)) {
            throw new EditorConfigError(`主题 "${name}" 含未知令牌 "${key}"`)
        }
        if (typeof value !== 'string' || value.trim() === '') {
            throw new EditorConfigError(`主题 "${name}" 的令牌 "${key}" 必须是非空字符串`)
        }
    }
}

/** 校验主题注册表：命名冲突、非对象定义与非法令牌 */
export function validateThemes(themes: unknown): void {
    if (themes === undefined) {
        return
    }
    if (!isRecord(themes)) {
        throw new EditorConfigError('options.themes 必须是对象')
    }
    for (const [name, definition] of Object.entries(themes)) {
        if (BUILTIN_THEME_NAMES.includes(name)) {
            throw new EditorConfigError(`自定义主题名 "${name}" 与内置主题冲突，请换用其它名称`)
        }
        validateThemeDefinition(name, definition)
    }
}

/** 校验 theme 入参并确认自定义主题名已注册 */
export function validateThemeConfig(theme: unknown, themes: unknown): void {
    validateThemes(themes)
    if (typeof theme === 'string') {
        if (BUILTIN_THEME_NAMES.includes(theme)) {
            return
        }
        const registered = isRecord(themes) ? themes : {}
        if (!(theme in registered)) {
            throw new EditorConfigError(`未知主题 "${theme}"：请在 options.themes 中注册，或使用 light / dark / auto`)
        }
        return
    }
    validateThemeDefinition('theme', theme)
}

function buildResolvedTheme(name: string, base: ThemeBase, tokens: ThemeTokens): ResolvedTheme {
    return {
        name,
        base,
        tokens,
        className: base === 'dark' ? 'dark' : '',
        cssVariables: buildThemeCssVariables(tokens),
    }
}

function resolveDefinition(name: string, definition: ThemeDefinition): ResolvedTheme {
    const base: ThemeBase = definition.base ?? 'light'
    const baseTokens = base === 'dark' ? DARK_THEME_TOKENS : LIGHT_THEME_TOKENS
    const tokens: ThemeTokens =
        definition.tokens === undefined ? { ...baseTokens } : { ...baseTokens, ...definition.tokens }
    return buildResolvedTheme(name, base, tokens)
}

/** 解析主题入参：auto 按宿主偏好取 light/dark，未覆盖令牌继承 base */
export function resolveTheme(
    theme: ThemeInput,
    themes: Readonly<Record<string, ThemeDefinition>> | undefined,
    isHostDark: boolean,
): ResolvedTheme {
    if (typeof theme === 'string') {
        if (theme === 'auto' || theme === 'light' || theme === 'dark') {
            const base: ThemeBase = theme === 'auto' ? (isHostDark ? 'dark' : 'light') : theme
            return buildResolvedTheme(
                base,
                base,
                base === 'dark' ? { ...DARK_THEME_TOKENS } : { ...LIGHT_THEME_TOKENS },
            )
        }
        const definition = themes?.[theme]
        if (definition === undefined) {
            throw new EditorConfigError(`未知主题 "${theme}"：请在 options.themes 中注册，或使用 light / dark / auto`)
        }
        validateThemeDefinition(theme, definition)
        return resolveDefinition(theme, definition)
    }
    validateThemeDefinition('custom', theme)
    return resolveDefinition('custom', theme)
}
