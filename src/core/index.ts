/**
 * 核心纯逻辑入口：导出 Markdown 块级往返算法与跨进程协议类型、守卫。
 * 复用约定：本入口不依赖 React、DOM 或任何宿主 API，浏览器与 Node 环境均可直接引用；
 * 协议载荷统一由 @/core/types/editor 的守卫收窄后再进入业务处理。
 * 关键约束：docCodec 的 unified 解析依赖首次调用时动态加载，避免把解析体积计入激活成本。
 */
export { applyBlockEdits, buildEdits, readEditorSnapshot } from './docCodec'
export type { BlockEdit } from './docCodec'
export * from './types/editor'
export * from './types/messages'
