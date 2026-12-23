/**
 * 配置模块入口：导出配置类型、默认值常量与解析函数。
 * 复用约定：主入口与配置测试统一从本入口导入，避免散落引用内部文件。
 * 关键约束：本入口不依赖编辑器组件与宿主上下文，只依赖契约类型与主题校验。
 */
export { resolveOptions } from './resolveOptions'
export {
    DEFAULT_BLOCK_MENU_ITEMS,
    DEFAULT_DOCUMENT_ACTION_ITEMS,
    DEFAULT_PLACEHOLDER,
    DEFAULT_SELECTION_TOOLBAR_ITEMS,
    DEFAULT_SYNC_DEBOUNCE_MS,
    createDefaultToolbarOptions,
} from './defaults'
export { BLOCK_MENU_ITEMS, DOCUMENT_ACTION_ITEMS, SELECTION_TOOLBAR_ITEMS } from './types'
export type {
    BlockMenuItemId,
    DocumentActionItemId,
    MarkdownEditorOptions,
    ResolvedOptions,
    ResolvedToolbarOptions,
    SelectionToolbarItemId,
    ToolbarOptions,
} from './types'
