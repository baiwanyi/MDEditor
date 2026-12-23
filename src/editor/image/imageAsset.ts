/**
 * 图片资源解析：把正文里的 `@zhai/...` 与 `@images/...` 引用转成可访问地址。
 * 复用约定：宿主自定义解析器优先，未注入时两种别名由 @/core/utils/zhaiPath 折算后拼接快照前缀；
 * 两者都只影响显示，不写回文档。
 * 关键约束：前缀或解析器由宿主异步带来，因此用模块级 store + 订阅让已渲染的图片重设 src；
 * nodeView 用转换后的地址，renderHTML 仍保留原始引用。
 */
import { readStorageRelativePath } from '@/core/utils/zhaiPath'

type AssetResolver = (ref: string) => string

let assetPrefix = ''
let assetResolver: AssetResolver | null = null
const listeners = new Set<() => void>()

/** 更新前缀：值未变时不通知，避免每次快照推送都让所有图片重渲染 */
export function setAssetPrefix(prefix: string): void {
    if (prefix === assetPrefix) {
        return
    }
    assetPrefix = prefix
    for (const listener of listeners) {
        listener()
    }
}

/** 注入宿主解析器：按 data URL 等自定义方式映射资源时优先于前缀拼接 */
export function setAssetResolver(resolver: AssetResolver | null): void {
    if (resolver === assetResolver) {
        return
    }
    assetResolver = resolver
    for (const listener of listeners) {
        listener()
    }
}

export function subscribeAssetPrefix(listener: () => void): () => void {
    listeners.add(listener)
    return (): void => {
        listeners.delete(listener)
    }
}

/** 引用转可访问地址：未注入解析器时，非存储根别名或空前缀原样返回 */
export function resolveAssetUrl(src: string): string {
    if (assetResolver !== null) {
        return assetResolver(src)
    }
    const relative = readStorageRelativePath(src)
    if (relative === null || assetPrefix === '') {
        return src
    }
    return `${assetPrefix}/${relative}`
}
