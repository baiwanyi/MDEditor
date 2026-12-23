/**
 * 主题类型：设计令牌、自定义主题定义与解析结果。
 * 复用约定：令牌字段与 src/styles.css 的 `--md-editor-*` 变量一一对应，解析结果直接交给根节点内联变量；
 * 类型只依赖 React 的 CSSProperties，不依赖编辑器内核与宿主。
 * 关键约束：令牌值必须是合法的 CSS 值字符串（颜色、长度、字体族或阴影），不做额外语法解析；
 * `ThemeStyle` 允许自定义属性键，供根节点 style 展开时保留类型安全。
 */
import type { CSSProperties } from 'react'

export type ThemeBase = 'light' | 'dark'

/** 主题令牌：语义与 --md-editor-* 变量一一对应 */
export interface ThemeTokens {
    background: string
    foreground: string
    card: string
    cardForeground: string
    popover: string
    popoverForeground: string
    primary: string
    primaryForeground: string
    primaryHover: string
    secondary: string
    secondaryForeground: string
    muted: string
    mutedForeground: string
    accent: string
    accentForeground: string
    destructive: string
    border: string
    input: string
    inputBackground: string
    placeholder: string
    ring: string
    codeBackground: string
    quoteBackground: string
    quoteBorder: string
    link: string
    widgetShadow: string
    fontFamily: string
    fontCode: string
    fontSize: string
}

/** 自定义主题定义：base 决定 dark 类与未覆盖令牌的基准，tokens 覆盖任意令牌 */
export interface ThemeDefinition {
    base?: ThemeBase
    tokens?: Partial<ThemeTokens>
}

/** 主题入参：内置值、已注册主题名或内联主题定义 */
export type ThemeInput = string | ThemeDefinition

export type ThemeCssVariable = `--md-editor-${string}`

/** 根节点内联样式：允许 --md-editor-* 变量键 */
export type ThemeStyle = CSSProperties & Record<ThemeCssVariable, string>

/** 解析后的主题：name 供 data 属性展示，className 决定是否挂 dark 类 */
export interface ResolvedTheme {
    name: string
    base: ThemeBase
    tokens: ThemeTokens
    className: 'dark' | ''
    cssVariables: ThemeStyle
}
