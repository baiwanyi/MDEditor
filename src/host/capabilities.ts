/**
 * 能力协商：把宿主声明与组件覆盖合并成最终可用的能力集合。
 * 复用约定：能力名与 @/host/contract 的 EditorCapability 一一对应，宿主未声明的方法不渲染入口；
 * 组件可通过 capabilities 属性关闭某项能力，用于宿主灰度或裁剪界面。
 * 关键约束：集合只影响界面入口与调用前置判断，不替代宿主侧的方法实现校验。
 */
import type { EditorCapability, EditorHost } from '@/host/contract'

/** 合并宿主声明与组件覆盖，得到最终生效的能力集合 */
export function resolveCapabilities(
    host: EditorHost,
    overrides?: Partial<Record<EditorCapability, boolean>>,
): ReadonlySet<EditorCapability> {
    const declared = new Set<EditorCapability>(host.capabilities ?? [])
    if (overrides === undefined) {
        return declared
    }
    for (const [name, isEnabled] of Object.entries(overrides)) {
        if (isEnabled === true) {
            declared.add(name as EditorCapability)
        } else if (isEnabled === false) {
            declared.delete(name as EditorCapability)
        }
    }
    return declared
}
