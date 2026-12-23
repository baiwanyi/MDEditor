/**
 * 主题模块入口：导出令牌、内置主题、校验与解析函数及类型。
 * 复用约定：主入口与 ./theme 子路径共用本入口，调用方可预注册主题或读取内置令牌值；
 * 解析结果直接服务于根节点内联变量与 data-md-editor-theme 属性。
 * 关键约束：本入口不导入编辑器组件与宿主上下文，仅依赖 React 类型与错误类型。
 */
export { validateThemeConfig, validateThemeDefinition, validateThemes, resolveTheme } from './resolveTheme'
export {
    DARK_THEME_TOKENS,
    LIGHT_THEME_TOKENS,
    THEME_TOKEN_KEYS,
    buildThemeCssVariables,
    isThemeTokenKey,
} from './tokens'
export type {
    ResolvedTheme,
    ThemeBase,
    ThemeCssVariable,
    ThemeDefinition,
    ThemeInput,
    ThemeStyle,
    ThemeTokens,
} from './types'
