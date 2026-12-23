/**
 * 浏览器本地适配器与能力协商测试：验证编辑器脱离 VSCode 宿主后的完整回写闭环。
 * 复用约定：直接实例化 @/adapters/browser 的 createLocalHost 与 @/host/capabilities 的 resolveCapabilities，
 * 不依赖任何 DOM、VSCode API 或文件系统。
 * 关键约束：回写必须递增版本并保存最新 Markdown；过期版本必须返回 stale 且不触发保存。
 */
import { describe, expect, it } from 'vitest'
import { createLocalHost } from '@/adapters/browser'
import { resolveCapabilities } from '@/host/capabilities'
import { EDITOR_HOST_PROTOCOL_VERSION } from '@/host/contract'

describe('createLocalHost', () => {
    it('加载文档并返回块快照与资源前缀', async () => {
        let saved = ''
        const host = createLocalHost({
            load: () => Promise.resolve({ content: '# 标题\n\n正文', version: 3 }),
            save: (markdown): Promise<void> => {
                saved = markdown
                return Promise.resolve()
            },
            assetPrefix: 'https://assets.local/',
        })
        const snapshot = await host.getSnapshot('doc.md')
        expect(host.protocolVersion).toBe(EDITOR_HOST_PROTOCOL_VERSION)
        expect(snapshot.path).toBe('doc.md')
        expect(snapshot.version).toBe(3)
        expect(snapshot.assetPrefix).toBe('https://assets.local/')
        expect(snapshot.blocks).toHaveLength(2)
        expect(saved).toBe('')
    })

    it('按块区间回写并递增版本', async () => {
        let saved = ''
        const host = createLocalHost({
            load: () => Promise.resolve({ content: '# 标题\n\n正文', version: 1 }),
            save: (markdown): Promise<void> => {
                saved = markdown
                return Promise.resolve()
            },
        })
        const snapshot = await host.getSnapshot('doc.md')
        const second = snapshot.blocks[1]
        expect(second).toBeDefined()
        if (second === undefined) {
            return
        }
        const result = await host.applyChanges({
            path: 'doc.md',
            version: 1,
            edits: [{ start: second.start, end: second.end, htmls: ['<p>更新后的正文</p>'] }],
        })
        expect(result.stale).toBe(false)
        expect(result.version).toBe(2)
        expect(result.appliedBlocks).toBe(1)
        expect(saved).toContain('更新后的正文')
        expect(host.getMarkdown()).toBe(saved)
    })

    it('版本过期时拒绝回写且不保存', async () => {
        let saveCount = 0
        const host = createLocalHost({
            load: () => Promise.resolve({ content: '正文', version: 5 }),
            save: (): Promise<void> => {
                saveCount += 1
                return Promise.resolve()
            },
        })
        const result = await host.applyChanges({
            path: 'doc.md',
            version: 1,
            edits: [{ start: 0, end: 2, htmls: ['<p>新正文</p>'] }],
        })
        expect(result.stale).toBe(true)
        expect(result.appliedBlocks).toBe(0)
        expect(saveCount).toBe(0)
    })

    it('emit 向 onState 订阅者推送事件且退订后不再收到', () => {
        const host = createLocalHost({
            load: () => Promise.resolve({ content: '正文', version: 1 }),
            save: (): Promise<void> => Promise.resolve(),
        })
        const received: string[] = []
        const dispose = host.onState((state) => {
            received.push(state.kind)
        })
        host.emit({ kind: 'insert', payload: { kind: 'insert', image: null, text: '插入内容' } })
        dispose()
        host.emit({ kind: 'reveal', payload: { kind: 'reveal', quote: '正文', blockIndex: 0 } })
        expect(received).toEqual(['insert'])
    })
})

describe('resolveCapabilities', () => {
    it('合并宿主声明与组件覆盖', () => {
        const host = {
            ...createLocalHost({
                load: () => Promise.resolve({ content: '', version: 1 }),
                save: (): Promise<void> => Promise.resolve(),
            }),
            capabilities: ['annotations', 'upload'] as const,
        }
        const resolved = resolveCapabilities(host, { annotations: false, aiQuery: true })
        expect(resolved.has('annotations')).toBe(false)
        expect(resolved.has('upload')).toBe(true)
        expect(resolved.has('aiQuery')).toBe(true)
    })
})
