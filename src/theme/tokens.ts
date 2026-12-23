/**
 * 内置主题与令牌到 CSS 变量的映射：light/dark 与 src/styles.css 的回退值保持同源。
 * 复用约定：令牌键集合与 ThemeTokens 一致，校验、解析与根节点样式构造共用同一份映射。
 * 关键约束：新增令牌必须同步 ThemeTokens、CODE 映射与 src/styles.css 的 --md-editor-* 变量；
 * 变量名由固定前缀加 kebab 键组成，字体与阴影类令牌也按同一规则输出。
 */
import type { ThemeStyle, ThemeTokens } from './types'

/** 令牌键清单：顺序与 ThemeTokens 声明一致，供校验与遍历 */
export const THEME_TOKEN_KEYS = [
    'background',
    'foreground',
    'card',
    'cardForeground',
    'popover',
    'popoverForeground',
    'primary',
    'primaryForeground',
    'primaryHover',
    'secondary',
    'secondaryForeground',
    'muted',
    'mutedForeground',
    'accent',
    'accentForeground',
    'destructive',
    'border',
    'input',
    'inputBackground',
    'placeholder',
    'ring',
    'codeBackground',
    'quoteBackground',
    'quoteBorder',
    'link',
    'widgetShadow',
    'fontFamily',
    'fontCode',
    'fontSize',
] as const satisfies readonly (keyof ThemeTokens)[]

/** 浅色内置令牌：取自 styles.css 中 --md-editor-* 的默认回退值 */
export const LIGHT_THEME_TOKENS: ThemeTokens = {
    background: '#ffffff',
    foreground: '#1f2328',
    card: '#f6f8fa',
    cardForeground: '#1f2328',
    popover: '#f6f8fa',
    popoverForeground: '#1f2328',
    primary: '#0969da',
    primaryForeground: '#ffffff',
    primaryHover: '#0550ae',
    secondary: '#eaeef2',
    secondaryForeground: '#1f2328',
    muted: 'rgb(175 184 193 / 20%)',
    mutedForeground: '#59636e',
    accent: 'rgb(175 184 193 / 20%)',
    accentForeground: '#1f2328',
    destructive: '#cf222e',
    border: 'rgb(175 184 193 / 40%)',
    input: 'rgb(175 184 193 / 40%)',
    inputBackground: '#ffffff',
    placeholder: '#818b98',
    ring: '#0969da',
    codeBackground: 'rgb(175 184 193 / 15%)',
    quoteBackground: 'rgb(175 184 193 / 10%)',
    quoteBorder: 'rgb(175 184 193 / 40%)',
    link: '#0969da',
    widgetShadow: '0 2px 8px rgb(0 0 0 / 16%)',
    fontFamily: 'sans-serif',
    fontCode: 'monospace',
    fontSize: '13px',
}

/** 深色内置令牌：取自 styles.css 中 .dark 的回退值 */
export const DARK_THEME_TOKENS: ThemeTokens = {
    background: '#1f1f1f',
    foreground: '#cccccc',
    card: '#252526',
    cardForeground: '#cccccc',
    popover: '#252526',
    popoverForeground: '#cccccc',
    primary: '#0078d4',
    primaryForeground: '#ffffff',
    primaryHover: '#026ec1',
    secondary: '#3a3d41',
    secondaryForeground: '#ffffff',
    muted: 'rgb(255 255 255 / 8%)',
    mutedForeground: '#9d9d9d',
    accent: 'rgb(255 255 255 / 8%)',
    accentForeground: '#cccccc',
    destructive: '#f48771',
    border: 'rgb(128 128 128 / 35%)',
    input: 'rgb(128 128 128 / 35%)',
    inputBackground: '#3c3c3c',
    placeholder: '#9d9d9d',
    ring: '#007fd4',
    codeBackground: 'rgb(255 255 255 / 6%)',
    quoteBackground: 'rgb(255 255 255 / 5%)',
    quoteBorder: 'rgb(128 128 128 / 35%)',
    link: '#4daafc',
    widgetShadow: '0 2px 8px rgb(0 0 0 / 36%)',
    fontFamily: 'sans-serif',
    fontCode: 'monospace',
    fontSize: '13px',
}

/** 是否为合法令牌键：校验自定义主题的 tokens 字段时使用 */
export function isThemeTokenKey(value: string): value is keyof ThemeTokens {
    return (THEME_TOKEN_KEYS as readonly string[]).includes(value)
}

/** 把解析后的令牌转换成根节点内联 CSS 变量 */
export function buildThemeCssVariables(tokens: ThemeTokens): ThemeStyle {
    return {
        '--md-editor-background': tokens.background,
        '--md-editor-foreground': tokens.foreground,
        '--md-editor-card': tokens.card,
        '--md-editor-card-foreground': tokens.cardForeground,
        '--md-editor-popover': tokens.popover,
        '--md-editor-popover-foreground': tokens.popoverForeground,
        '--md-editor-primary': tokens.primary,
        '--md-editor-primary-foreground': tokens.primaryForeground,
        '--md-editor-primary-hover': tokens.primaryHover,
        '--md-editor-secondary': tokens.secondary,
        '--md-editor-secondary-foreground': tokens.secondaryForeground,
        '--md-editor-muted': tokens.muted,
        '--md-editor-muted-foreground': tokens.mutedForeground,
        '--md-editor-accent': tokens.accent,
        '--md-editor-accent-foreground': tokens.accentForeground,
        '--md-editor-destructive': tokens.destructive,
        '--md-editor-border': tokens.border,
        '--md-editor-input': tokens.input,
        '--md-editor-input-background': tokens.inputBackground,
        '--md-editor-placeholder': tokens.placeholder,
        '--md-editor-ring': tokens.ring,
        '--md-editor-code-background': tokens.codeBackground,
        '--md-editor-quote-background': tokens.quoteBackground,
        '--md-editor-quote-border': tokens.quoteBorder,
        '--md-editor-link': tokens.link,
        '--md-editor-widget-shadow': tokens.widgetShadow,
        '--md-editor-font-family': tokens.fontFamily,
        '--md-editor-font-code': tokens.fontCode,
        '--md-editor-font-size': tokens.fontSize,
    }
}
