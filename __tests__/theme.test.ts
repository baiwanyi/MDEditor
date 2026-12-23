/**
 * 主题解析用例：覆盖内置主题、auto 偏好、自定义主题合并、内联定义与校验错误。
 * 复用约定：直接调用 theme 子路径的公开函数，不渲染组件，也不依赖宿主环境变量。
 * 关键约束：解析结果总是全量令牌；未知主题与非法令牌必须抛 EditorConfigError。
 */
import { describe, expect, it } from 'vitest'
import { EditorConfigError } from '@/errors'
import {
    DARK_THEME_TOKENS,
    LIGHT_THEME_TOKENS,
    THEME_TOKEN_KEYS,
    buildThemeCssVariables,
    resolveTheme,
    validateThemeConfig,
} from '@/theme'

describe('resolveTheme', () => {
    it('auto 依据宿主偏好解析为 light 或 dark', () => {
        const light = resolveTheme('auto', undefined, false)
        expect(light.name).toBe('light')
        expect(light.base).toBe('light')
        expect(light.className).toBe('')
        expect(light.tokens).toEqual(LIGHT_THEME_TOKENS)
        expect(light.cssVariables['--md-editor-primary']).toBe(LIGHT_THEME_TOKENS.primary)

        const dark = resolveTheme('auto', undefined, true)
        expect(dark.name).toBe('dark')
        expect(dark.base).toBe('dark')
        expect(dark.className).toBe('dark')
        expect(dark.cssVariables['--md-editor-background']).toBe(DARK_THEME_TOKENS.background)
    })

    it('显式 light / dark 忽略宿主偏好', () => {
        expect(resolveTheme('light', undefined, true).base).toBe('light')
        expect(resolveTheme('dark', undefined, false).className).toBe('dark')
    })

    it('已注册主题按 base 合并并覆盖指定令牌', () => {
        const resolved = resolveTheme(
            'brand',
            { brand: { base: 'dark', tokens: { primary: '#ff7a00', fontSize: '15px' } } },
            false,
        )
        expect(resolved.name).toBe('brand')
        expect(resolved.base).toBe('dark')
        expect(resolved.className).toBe('dark')
        expect(resolved.tokens.primary).toBe('#ff7a00')
        expect(resolved.tokens.fontSize).toBe('15px')
        expect(resolved.tokens.background).toBe(DARK_THEME_TOKENS.background)
        expect(resolved.cssVariables['--md-editor-primary']).toBe('#ff7a00')
        expect(resolved.cssVariables['--md-editor-primary-hover']).toBe(DARK_THEME_TOKENS.primaryHover)
    })

    it('内联主题定义默认以 light 为基底并命名为 custom', () => {
        const resolved = resolveTheme({ tokens: { link: '#123456' } }, undefined, true)
        expect(resolved.name).toBe('custom')
        expect(resolved.base).toBe('light')
        expect(resolved.className).toBe('')
        expect(resolved.tokens.link).toBe('#123456')
        expect(resolved.tokens.foreground).toBe(LIGHT_THEME_TOKENS.foreground)
    })

    it('未注册主题名抛 EditorConfigError', () => {
        expect(() => resolveTheme('missing', {}, false)).toThrowError(EditorConfigError)
        expect(() => resolveTheme('missing', {}, false)).toThrowError(/未知主题/)
    })

    it('令牌清单与 CSS 变量输出一致', () => {
        const variables = buildThemeCssVariables(LIGHT_THEME_TOKENS)
        expect(Object.keys(variables)).toHaveLength(THEME_TOKEN_KEYS.length)
        for (const key of THEME_TOKEN_KEYS) {
            expect(LIGHT_THEME_TOKENS[key]).toBeTruthy()
            expect(DARK_THEME_TOKENS[key]).toBeTruthy()
        }
        expect(variables['--md-editor-widget-shadow']).toBe(LIGHT_THEME_TOKENS.widgetShadow)
        expect(variables['--md-editor-card-foreground']).toBe(LIGHT_THEME_TOKENS.cardForeground)
    })
})

describe('validateThemeConfig', () => {
    it('接受内置名与已注册主题名', () => {
        expect(() => validateThemeConfig('auto', undefined)).not.toThrow()
        expect(() => validateThemeConfig('brand', { brand: { base: 'light' } })).not.toThrow()
    })

    it('拒绝未注册主题、保留名与非法令牌', () => {
        expect(() => validateThemeConfig('brand', undefined)).toThrowError(/未知主题/)
        expect(() => validateThemeConfig('auto', { auto: {} })).toThrowError(/冲突/)
        expect(() => validateThemeConfig('brand', { brand: { base: 'sepia' } })).toThrowError(/base/)
        expect(() => validateThemeConfig('brand', { brand: { tokens: { unknown: '#fff' } } })).toThrowError(/未知令牌/)
        expect(() => validateThemeConfig('brand', { brand: { tokens: { primary: 123 } } })).toThrowError(/非空字符串/)
        expect(() => validateThemeConfig('brand', { brand: { tokens: { primary: '   ' } } })).toThrowError(/非空字符串/)
        expect(() => validateThemeConfig(123, undefined)).toThrowError(/必须是对象/)
        expect(() => validateThemeConfig('auto', 'not-object')).toThrowError(/themes/)
    })
})
