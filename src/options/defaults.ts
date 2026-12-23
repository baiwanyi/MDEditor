/**
 * 配置默认值：集中声明回写防抖、占位文案与三组工具条默认项。
 * 复用约定：配置解析与组件测试共用同一份常量；数组默认值在解析时复制，避免实例间共享可变引用。
 * 关键约束：默认占位文案必须保留 `/` 提示，斜杠菜单是块命令的唯一发现入口；
 * 修改默认项清单需同步对应的选项类型与 SelectionToolbar/BlockMenu/DocumentActions 的渲染分支。
 */
import { BLOCK_MENU_ITEMS, DOCUMENT_ACTION_ITEMS, SELECTION_TOOLBAR_ITEMS } from './types'
import type { BlockMenuItemId, DocumentActionItemId, ResolvedToolbarOptions } from './types'

export const DEFAULT_SYNC_DEBOUNCE_MS = 500

export const DEFAULT_PLACEHOLDER = '开始写作，输入 / 唤起命令…'

export const DEFAULT_SELECTION_TOOLBAR_ITEMS: readonly string[] = [...SELECTION_TOOLBAR_ITEMS]

export const DEFAULT_BLOCK_MENU_ITEMS: readonly BlockMenuItemId[] = [...BLOCK_MENU_ITEMS]

export const DEFAULT_DOCUMENT_ACTION_ITEMS: readonly DocumentActionItemId[] = [...DOCUMENT_ACTION_ITEMS]

/** 生成一份新的默认工具条配置：每次解析都复制数组，调用方修改不会污染默认值 */
export function createDefaultToolbarOptions(): ResolvedToolbarOptions {
    return {
        selection: [...DEFAULT_SELECTION_TOOLBAR_ITEMS],
        blockMenu: [...DEFAULT_BLOCK_MENU_ITEMS],
        documentActions: [...DEFAULT_DOCUMENT_ACTION_ITEMS],
    }
}
