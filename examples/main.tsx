/**
 * 全功能示例页入口：以内存与 localStorage 实现完整 EditorHost，展示编辑器全部能力。
 * 复用约定：文档快照与块级回写复用 @/core/docCodec，协议类型取 @/core/types/editor，
 * 主组件取 @/index；能力开关同时控制 host 方法注入与 MarkdownEditor 的 capabilities 属性。
 * 关键约束：host 仅随能力开关重建，其余状态通过 ref 读取，避免日志与 UI 更新打断输入；
 * 上传与 AI 查询均为本地模拟，不依赖任何后端服务或 VSCode API。
 */
import {
    Activity,
    ArrowLeft,
    Clock,
    Code2,
    Copy,
    Crosshair,
    FileText,
    Image,
    ImagePlus,
    Info,
    List,
    RefreshCw,
    RotateCcw,
    Save,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Type,
    Upload,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { applyBlockEdits, buildEdits, readEditorSnapshot } from '@/core/docCodec'
import type {
    AddAnnotationRequest,
    AnnotationIdRequest,
    AnnotationRecord,
    EditorChangeRequest,
    EditorChangeResult,
    EditorChatContextRequest,
    EditorChatContextResult,
    EditorQueryHistoryEntry,
    EditorQueryRequest,
    EditorRevealPayload,
    EditorSelectionRequest,
    EditorSnapshotMessage,
    EditorWritingMode,
} from '@/core/types/editor'
import type { UploadFileItem, UploadResult } from '@/core/types/upload'
import { readStorageRelativePath, toStorageRefPath } from '@/core/utils/zhaiPath'
import { EDITOR_HOST_PROTOCOL_VERSION } from '@/host/contract'
import type { EditorCapability, EditorHost, EditorNotifier, EditorStatePayload } from '@/host/contract'
import type { MarkdownEditorHandle } from '@/host/handle'
import { MarkdownEditor, type MarkdownEditorOptions, type MarkdownEditorPlugin, type ThemeDefinition } from '@/index'
import './styles.css'
import type { ChangeEvent, JSX } from 'react'

interface DocumentState {
    content: string
    version: number
}

interface LogEntry {
    id: string
    time: string
    kind: 'request' | 'state' | 'toast'
    label: string
    detail: string
}

type SidebarTab = 'status' | 'markdown' | 'capabilities' | 'assets' | 'log'
type ThemeMode = 'auto' | 'light' | 'dark' | 'brand'

const BRAND_THEME: ThemeDefinition = {
    base: 'light',
    tokens: {
        primary: '#7c3aed',
        primaryHover: '#6d28d9',
        link: '#7c3aed',
        ring: '#7c3aed',
        border: 'rgb(124 58 237 / 25%)',
    },
}

const DEMO_THEMES: Record<string, ThemeDefinition> = { brand: BRAND_THEME }

const STORAGE_KEY_DOC = 'mdeditor.demo.document.v1'
const STORAGE_KEY_ANNOTATIONS = 'mdeditor.demo.annotations.v1'
const STORAGE_KEY_HISTORY = 'mdeditor.demo.queryHistory.v1'
const STORAGE_KEY_ASSETS = 'mdeditor.demo.assets.v1'
const DEMO_PATH = 'examples/full-feature.md'
const DEMO_OTHER_PATH = 'examples/other.md'

const DEMO_BANNER = `data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="140"><rect width="640" height="140" rx="12" fill="#0969da"/><text x="24" y="60" font-size="24" font-weight="bold" fill="#ffffff">Markdown Editor</text><text x="24" y="96" font-size="14" fill="#dbeaff">Full Feature Demo - Blocks - Annotations - AI Query</text></svg>',
)}`

const CAPABILITY_META: Record<EditorCapability, { label: string; description: string }> = {
    annotations: {
        label: '划线与批注',
        description: '启用 listAnnotations / addAnnotation / updateAnnotation / removeAnnotation',
    },
    aiQuery: { label: 'AI 解释查询', description: '启用 queryAi / abortQuery / queryHistory 流式查询' },
    chatContext: { label: '加入 AI 对话', description: '启用 addChatContext / addDocumentToChat 选区与整篇引用' },
    copyDocument: { label: '复制全文', description: '由宿主提供 Markdown 原文供剪贴板复制' },
    sendToCodeBuddy: { label: '加入 CodeBuddy', description: '将当前文档作为上下文引用交给 CodeBuddy' },
    upload: { label: '文件上传', description: '粘贴或拖拽文件走 uploadBytes 并插入引用' },
    openText: { label: '文本模式', description: '双击正文下方空白切回文本编辑器' },
    openLink: { label: '外部链接', description: 'Ctrl/Cmd + 点击打开 http(s) / mailto 链接' },
    openLocalMarkdown: { label: '本地 Markdown', description: '单击文档内相对 Markdown 链接跳转' },
}

const ALL_CAPABILITIES = Object.keys(CAPABILITY_META) as EditorCapability[]

const DEMO_MARKDOWN = [
    '---',
    'title: 全功能示例文档',
    'tags: [markdown, editor, demo]',
    '---',
    '',
    '# Markdown 编辑器全功能示例',
    '',
    `![示例横幅](${DEMO_BANNER})`,
    '',
    '> 这是一份可直接编辑的示例文档。选中文字可体验划线、批注、AI 查询与加入对话；',
    '> 输入 `/` 唤起斜杠菜单，拖动块左侧把手调整顺序，按 `Ctrl/Cmd + F` 查找，按 `Ctrl/Cmd + S` 保存。',
    '',
    '## 行内与块级语法',
    '',
    '支持 **粗体**、*斜体*、~~删除线~~、`行内代码`、[外部链接](https://example.com) 与 [本地文档](./other.md)。',
    '',
    '- 无序列表项一',
    '- 无序列表项二',
    '  - 嵌套列表项',
    '',
    '1. 有序列表项一',
    '2. 有序列表项二',
    '',
    '- [x] 已完成：划词高亮「划词高亮」',
    '- [ ] 待体验：批注与 AI 解释查询',
    '',
    '## 表格与任务清单',
    '',
    '| 能力 | 触发方式 | 宿主方法 |',
    '| --- | --- | --- |',
    '| 划线与批注 | 选中文本后浮层 | `addAnnotation` |',
    '| AI 查询 | 选区工具条 / 块菜单 | `queryAi` |',
    '| 上传 | 粘贴或拖拽文件 | `uploadBytes` |',
    '',
    '## 代码块',
    '',
    '```typescript',
    'const host: EditorHost = {',
    '    protocolVersion: 1,',
    '    getSnapshot: async (path) => readEditorSnapshot(content, version, path),',
    '    applyChanges: async (request) => applyChanges(request),',
    '}',
    '```',
    '',
    '---',
    '',
    '## 划词高亮与 AI 查询建议',
    '',
    '选中「划词高亮」或本段任意文字，工具条会出现划线色板、批注、查询与加入对话按钮。',
    '批注写入后，段落右侧会出现段末图标，点击可查看、编辑或删除批注。',
    '右侧面板可切换 Markdown 原文并模拟外部修改，以观察版本冲突与快照刷新。',
    '',
].join('\n')

const DEMO_OTHER_MARKDOWN = [
    '---',
    'title: 本地示例文档',
    '---',
    '',
    '# 本地 Markdown 跳转示例',
    '',
    '这是从主文档中的 `[本地文档](./other.md)` 链接打开的内置文档。',
    '',
    '单击下方链接可返回主文档：[返回全功能示例](./full-feature.md)。',
    '',
    '这里同样支持划线、批注、AI 查询与块级回写，切走前会先 flush 当前输入。',
    '',
].join('\n')

function isDocumentState(value: unknown): value is DocumentState {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as DocumentState).content === 'string' &&
        typeof (value as DocumentState).version === 'number'
    )
}

function isAnnotationRecords(value: unknown): value is AnnotationRecord[] {
    return (
        Array.isArray(value) &&
        value.every(
            (item) => typeof item === 'object' && item !== null && typeof (item as AnnotationRecord).id === 'string',
        )
    )
}

function isQueryHistoryEntries(value: unknown): value is EditorQueryHistoryEntry[] {
    return (
        Array.isArray(value) &&
        value.every(
            (item) =>
                typeof item === 'object' && item !== null && typeof (item as EditorQueryHistoryEntry).id === 'string',
        )
    )
}

function isStringRecord(value: unknown): value is Record<string, string> {
    return typeof value === 'object' && value !== null && Object.values(value).every((item) => typeof item === 'string')
}

function loadStored<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
    try {
        const raw = localStorage.getItem(key)
        if (raw === null) {
            return fallback
        }
        const parsed: unknown = JSON.parse(raw)
        return isValid(parsed) ? parsed : fallback
    } catch {
        return fallback
    }
}

function saveStored(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value))
    } catch {
        // 浏览器禁用存储时示例仍可在内存中运行，不打断编辑
    }
}

function loadDocument(): DocumentState {
    return loadStored<DocumentState>(STORAGE_KEY_DOC, { content: DEMO_MARKDOWN, version: 1 }, isDocumentState)
}

function loadAnnotations(): AnnotationRecord[] {
    return loadStored<AnnotationRecord[]>(STORAGE_KEY_ANNOTATIONS, [], isAnnotationRecords)
}

function loadHistory(): EditorQueryHistoryEntry[] {
    return loadStored<EditorQueryHistoryEntry[]>(STORAGE_KEY_HISTORY, [], isQueryHistoryEntries)
}

function loadAssets(): Record<string, string> {
    return loadStored<Record<string, string>>(STORAGE_KEY_ASSETS, {}, isStringRecord)
}

function formatTime(): string {
    return new Date().toLocaleTimeString('zh-CN', { hour12: false })
}

function buildMockAnswer(quote: string, question: string): string {
    const topic = question.trim() === '' ? '解释这段内容' : question.trim()
    const excerpt = quote.length > 120 ? `${quote.slice(0, 120)}…` : quote
    return [
        `问题：${topic}`,
        `引用：「${excerpt}」`,
        '要点：这段内容位于当前 Markdown 文档的顶层块内，可通过块级回写协议安全编辑；',
        '也可以选中文本后使用划线、批注，或添加到 AI / CodeBuddy 对话上下文。',
        '示例宿主在本地模拟流式输出，接入真实模型服务时只需替换 queryAi 与 abortQuery。',
    ].join('\n\n')
}

function buildWritingAnswer(quote: string, mode: EditorWritingMode): string {
    const excerpt = quote.length > 120 ? `${quote.slice(0, 120)}…` : quote
    if (mode === 'continue') {
        return '由此延伸，这一要点还可以结合具体场景展开，补充必要的背景与示例，使上下文衔接更自然、论述更完整。'
    }
    if (mode === 'polish') {
        return `${excerpt}——以更凝练的表述保留原意，语句更顺畅，重点更突出。`
    }
    return `围绕「${excerpt}」的核心信息，换一种更直接、更易读的说法重新组织：先点明结论，再交代必要的依据。`
}

function createUploadName(ext: string): { name: string; path: string; month: string } {
    const now = new Date()
    const pad = (value: number): string => String(value).padStart(2, '0')
    const stamp =
        `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
        `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let suffix = ''
    for (let index = 0; index < 6; index += 1) {
        suffix += alphabet[Math.floor(Math.random() * alphabet.length)] ?? 'A'
    }
    const name = `${stamp}${suffix}.${ext}`
    const yyyymm = stamp.slice(0, 6)
    return {
        name,
        path: `images/uploads/${yyyymm}/${name}`,
        month: `${yyyymm.slice(0, 4)}-${yyyymm.slice(4)}`,
    }
}

function readAsDataUrl(file: File): Promise<string | null> {
    return new Promise<string | null>((resolve): void => {
        const reader = new FileReader()
        reader.onload = (): void => {
            resolve(typeof reader.result === 'string' ? reader.result : null)
        }
        reader.onerror = (): void => {
            resolve(null)
        }
        reader.readAsDataURL(file)
    })
}

/** 全功能示例应用：装配完整 EditorHost 并提供状态、原文、能力协商与事件日志面板 */
export function ExampleApp(): JSX.Element {
    const [theme, setTheme] = useState<ThemeMode>('auto')
    const [isSystemDark, setIsSystemDark] = useState<boolean>(
        () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    )
    const [activeTab, setActiveTab] = useState<SidebarTab>('status')
    const [activePath, setActivePath] = useState<string>(DEMO_PATH)
    const [enabled, setEnabled] = useState<Record<EditorCapability, boolean>>(() => ({
        annotations: true,
        aiQuery: true,
        chatContext: true,
        copyDocument: true,
        sendToCodeBuddy: true,
        upload: true,
        openText: true,
        openLink: true,
        openLocalMarkdown: true,
    }))
    const [documentState, setDocumentState] = useState<DocumentState>(loadDocument)
    const [markdownDraft, setMarkdownDraft] = useState<string>(documentState.content)
    const [annotations, setAnnotations] = useState<AnnotationRecord[]>(loadAnnotations)
    const [history, setHistory] = useState<EditorQueryHistoryEntry[]>(loadHistory)
    const [assets, setAssets] = useState<Record<string, string>>(loadAssets)
    const [logs, setLogs] = useState<LogEntry[]>([])
    const [lastSelection, setLastSelection] = useState<string>('')

    const docRef = useRef<DocumentState>(loadDocument())
    const activePathRef = useRef<string>(DEMO_PATH)
    const documentsRef = useRef<Record<string, DocumentState>>({
        [DEMO_PATH]: docRef.current,
        [DEMO_OTHER_PATH]: { content: DEMO_OTHER_MARKDOWN, version: 1 },
    })
    const annotationsRef = useRef<AnnotationRecord[]>(annotations)
    const historyRef = useRef<EditorQueryHistoryEntry[]>(history)
    const assetsRef = useRef<Record<string, string>>(assets)
    const listenersRef = useRef(new Set<(state: EditorStatePayload) => void>())
    const queryTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>[]>())
    const queryCacheRef = useRef(new Map<string, string>())
    const editorRef = useRef<MarkdownEditorHandle | null>(null)
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const markdownInputRef = useRef<HTMLTextAreaElement | null>(null)

    useEffect((): (() => void) => {
        const media = window.matchMedia('(prefers-color-scheme: dark)')
        const handleChange = (): void => {
            setIsSystemDark(media.matches)
        }
        media.addEventListener('change', handleChange)
        return (): void => {
            media.removeEventListener('change', handleChange)
        }
    }, [])

    const pushLog = useCallback((kind: LogEntry['kind'], label: string, detail = ''): void => {
        const entry: LogEntry = {
            id: crypto.randomUUID(),
            time: formatTime(),
            kind,
            label,
            detail,
        }
        setLogs((previous): LogEntry[] => [entry, ...previous].slice(0, 120))
    }, [])

    const emitState = useCallback((state: EditorStatePayload): void => {
        for (const listener of listenersRef.current) {
            listener(state)
        }
    }, [])

    const updateDocument = useCallback((next: DocumentState): void => {
        docRef.current = next
        saveStored(STORAGE_KEY_DOC, next)
        setDocumentState(next)
    }, [])

    const updateAnnotations = useCallback((next: AnnotationRecord[]): void => {
        annotationsRef.current = next
        saveStored(STORAGE_KEY_ANNOTATIONS, next)
        setAnnotations(next)
    }, [])

    const updateHistory = useCallback((next: EditorQueryHistoryEntry[]): void => {
        historyRef.current = next
        saveStored(STORAGE_KEY_HISTORY, next)
        setHistory(next)
    }, [])

    const updateAssets = useCallback((next: Record<string, string>): void => {
        assetsRef.current = next
        saveStored(STORAGE_KEY_ASSETS, next)
        setAssets(next)
    }, [])

    const openDocument = useCallback(
        async (href: string): Promise<void> => {
            const target = new URL(href, `https://demo.local/${activePathRef.current}`).pathname.replace(/^\/+/u, '')
            const stored = documentsRef.current[target]
            if (stored === undefined) {
                throw new Error(`示例工作区中不存在文档：${target}`)
            }
            await editorRef.current?.flush()
            const opened: DocumentState = { content: stored.content, version: docRef.current.version + 1 }
            documentsRef.current[activePathRef.current] = docRef.current
            documentsRef.current[target] = opened
            activePathRef.current = target
            setActivePath(target)
            updateDocument(opened)
            setMarkdownDraft(opened.content)
            const snapshot = await readEditorSnapshot(opened.content, opened.version, target)
            emitState({ kind: 'snapshot', message: { ...snapshot, assetPrefix: '' } })
            pushLog('request', 'openLocalMarkdown', `${href} → ${target}`)
        },
        [emitState, pushLog, updateDocument],
    )

    const activeCapabilities = useMemo(
        (): EditorCapability[] => ALL_CAPABILITIES.filter((capability) => enabled[capability]),
        [enabled],
    )

    const notifier = useMemo<EditorNotifier>(
        () => ({
            info: (message: string): void => {
                pushLog('toast', 'info', message)
            },
            success: (message: string): void => {
                pushLog('toast', 'success', message)
            },
            warning: (message: string): void => {
                pushLog('toast', 'warning', message)
            },
            error: (message: string): void => {
                pushLog('toast', 'error', message)
            },
            dismiss: (id?: string | number): void => {
                pushLog('toast', 'dismiss', id === undefined ? '全部提示' : String(id))
            },
        }),
        [pushLog],
    )

    const queryAi = useCallback(
        (request: EditorQueryRequest): Promise<void> => {
            const mode = request.mode ?? 'explain'
            const cacheKey = `${mode}::${request.quote}::${request.question}`
            const answer =
                queryCacheRef.current.get(cacheKey) ??
                (mode === 'explain'
                    ? buildMockAnswer(request.quote, request.question)
                    : buildWritingAnswer(request.quote, mode))
            const isFromCache = queryCacheRef.current.has(cacheKey)
            queryCacheRef.current.set(cacheKey, answer)
            const chunks: string[] = []
            const chunkSize = 24
            for (let index = 0; index < answer.length; index += chunkSize) {
                chunks.push(answer.slice(index, index + chunkSize))
            }
            const timers: ReturnType<typeof setTimeout>[] = []
            chunks.slice(0, 16).forEach((delta, index): void => {
                const timer = setTimeout(
                    (): void => {
                        emitState({ kind: 'query', delta: { kind: 'query', clientId: request.clientId, delta } })
                    },
                    120 + index * 220,
                )
                timers.push(timer)
            })
            const endTimer = setTimeout(
                (): void => {
                    emitState({
                        kind: 'query',
                        delta: {
                            kind: 'query',
                            clientId: request.clientId,
                            status: 'done',
                            reason: null,
                            content: answer,
                            fromCache: isFromCache,
                        },
                    })
                    const entry: EditorQueryHistoryEntry = {
                        id: crypto.randomUUID(),
                        quote: request.quote,
                        question: request.question,
                        answer,
                        createdAt: new Date().toISOString(),
                    }
                    updateHistory([entry, ...historyRef.current].slice(0, 20))
                    queryTimersRef.current.delete(request.clientId)
                    pushLog(
                        'state',
                        'query/done',
                        `${isFromCache ? '来自缓存 · ' : ''}${request.question || '默认问题'}`,
                    )
                },
                120 + Math.min(chunks.length, 16) * 220,
            )
            timers.push(endTimer)
            queryTimersRef.current.set(request.clientId, timers)
            pushLog('request', 'queryAi', `${mode} · ${request.clientId} · ${isFromCache ? '命中缓存' : '流式生成'}`)
            return Promise.resolve()
        },
        [emitState, pushLog, updateHistory],
    )

    const abortQuery = useCallback(
        (clientId: string): Promise<void> => {
            const timers = queryTimersRef.current.get(clientId)
            if (timers !== undefined) {
                for (const timer of timers) {
                    clearTimeout(timer)
                }
                queryTimersRef.current.delete(clientId)
            }
            emitState({
                kind: 'query',
                delta: {
                    kind: 'query',
                    clientId,
                    status: 'error',
                    reason: '已取消查询',
                    content: '',
                    fromCache: false,
                },
            })
            pushLog('state', 'query/abort', clientId)
            return Promise.resolve()
        },
        [emitState, pushLog],
    )

    const uploadBytes = useCallback(
        (items: readonly { name: string; dataBase64: string }[]): Promise<UploadResult> => {
            const uploaded: UploadFileItem[] = []
            const skipped: { name: string; reason: string }[] = []
            const nextAssets = { ...assetsRef.current }
            for (const item of items) {
                const match = /^data:([^;,]+);base64,(.*)$/su.exec(item.dataBase64)
                if (match === null) {
                    skipped.push({ name: item.name, reason: '文件内容不是可识别的 data URL' })
                    continue
                }
                const mediaType = match[1] ?? 'application/octet-stream'
                const ext = item.name.includes('.') ? (item.name.split('.').pop() ?? 'bin').toLowerCase() : 'bin'
                const isImage = mediaType.startsWith('image/')
                const { name, path, month } = createUploadName(ext)
                const entry: UploadFileItem = {
                    path,
                    name,
                    ext,
                    byteSize: Math.floor((match[2] ?? '').length * 0.75),
                    month,
                    createdAt: new Date().toISOString(),
                    url: isImage ? item.dataBase64 : null,
                }
                uploaded.push(entry)
                if (isImage) {
                    nextAssets[path] = item.dataBase64
                }
            }
            updateAssets(nextAssets)
            pushLog('request', 'uploadBytes', `成功 ${uploaded.length} · 跳过 ${skipped.length}`)
            return Promise.resolve({ uploaded, skipped })
        },
        [pushLog, updateAssets],
    )

    const host = useMemo<EditorHost>((): EditorHost => {
        const base: EditorHost = {
            protocolVersion: EDITOR_HOST_PROTOCOL_VERSION,
            capabilities: activeCapabilities,
            getSnapshot: async (path: string): Promise<EditorSnapshotMessage> => {
                const snapshot = await readEditorSnapshot(
                    docRef.current.content,
                    docRef.current.version,
                    path || activePathRef.current,
                )
                pushLog('request', 'editor/snapshot', `version=${snapshot.version} · blocks=${snapshot.blocks.length}`)
                return { ...snapshot, assetPrefix: '' }
            },
            applyChanges: async (request: EditorChangeRequest): Promise<EditorChangeResult> => {
                if (request.version !== docRef.current.version) {
                    pushLog(
                        'request',
                        'editor/change',
                        `stale · 请求版本 ${request.version} / 当前 ${docRef.current.version}`,
                    )
                    return { appliedBlocks: 0, stale: true, version: docRef.current.version, blocks: [] }
                }
                const edits = await buildEdits(docRef.current.content, request.edits)
                const next = applyBlockEdits(docRef.current.content, edits)
                if (next !== docRef.current.content) {
                    updateDocument({ content: next, version: docRef.current.version + 1 })
                }
                const snapshot = await readEditorSnapshot(docRef.current.content, docRef.current.version, request.path)
                pushLog('request', 'editor/change', `applied=${edits.length} · version=${docRef.current.version}`)
                return {
                    appliedBlocks: edits.length,
                    stale: false,
                    version: docRef.current.version,
                    blocks: snapshot.blocks,
                }
            },
            save: (path: string): Promise<{ saved: boolean }> => {
                saveStored(STORAGE_KEY_DOC, docRef.current)
                pushLog('request', 'editor/save', path)
                return Promise.resolve({ saved: true })
            },
            reportSelection: (request: EditorSelectionRequest): Promise<void> => {
                setLastSelection(request.quote)
                pushLog('request', 'editor/selection', request.isEmpty ? '空选区' : `「${request.quote.slice(0, 40)}」`)
                return Promise.resolve()
            },
            onState: (listener: (state: EditorStatePayload) => void): (() => void) => {
                listenersRef.current.add(listener)
                return (): void => {
                    listenersRef.current.delete(listener)
                }
            },
            toast: (level, message): void => {
                pushLog('toast', level, message)
            },
            resolveAssetUrl: (ref: string): string => {
                const relative = readStorageRelativePath(ref)
                return relative === null ? ref : (assetsRef.current[relative] ?? ref)
            },
        }

        return {
            ...base,
            ...(enabled.annotations
                ? {
                      listAnnotations: (path: string): Promise<{ items: AnnotationRecord[] }> => {
                          const items = annotationsRef.current.filter((item) => item.docPath === path)
                          pushLog('request', 'listAnnotations', `path=${path} · count=${items.length}`)
                          return Promise.resolve({ items })
                      },
                      addAnnotation: (request: AddAnnotationRequest): Promise<void> => {
                          const now = new Date().toISOString()
                          const record: AnnotationRecord = {
                              id: crypto.randomUUID(),
                              docPath: request.path,
                              docTitle: '全功能示例文档',
                              kind: request.kind,
                              mode: 'inline',
                              quote: request.draft.quote,
                              prefix: request.draft.prefix,
                              suffix: request.draft.suffix,
                              startOffset: request.draft.startOffset,
                              endOffset: request.draft.endOffset,
                              blockId: request.draft.blockId,
                              blockIndex: request.draft.blockIndex,
                              blockHash: request.draft.blockHash,
                              blockText: request.draft.blockText,
                              color: request.color,
                              note: request.note,
                              replies: '[]',
                              orphaned: false,
                              createdAt: now,
                              updatedAt: now,
                          }
                          updateAnnotations([...annotationsRef.current, record])
                          pushLog(
                              'request',
                              'addAnnotation',
                              `${request.kind} · 「${request.draft.quote.slice(0, 30)}」`,
                          )
                          return Promise.resolve()
                      },
                      updateAnnotation: (request: AnnotationIdRequest): Promise<void> => {
                          const next = annotationsRef.current.map((item): AnnotationRecord => {
                              if (item.id !== request.id) {
                                  return item
                              }
                              return {
                                  ...item,
                                  color: request.color === undefined ? item.color : request.color,
                                  note: request.note === undefined ? item.note : request.note,
                                  updatedAt: new Date().toISOString(),
                              }
                          })
                          updateAnnotations(next)
                          pushLog('request', 'updateAnnotation', request.id)
                          return Promise.resolve()
                      },
                      removeAnnotation: (request: AnnotationIdRequest): Promise<void> => {
                          updateAnnotations(annotationsRef.current.filter((item) => item.id !== request.id))
                          pushLog('request', 'removeAnnotation', request.id)
                          return Promise.resolve()
                      },
                  }
                : {}),
            ...(enabled.aiQuery
                ? {
                      queryAi,
                      abortQuery,
                      queryHistory: (): Promise<{ items: EditorQueryHistoryEntry[] }> =>
                          Promise.resolve({ items: historyRef.current }),
                  }
                : {}),
            ...(enabled.chatContext
                ? {
                      addChatContext: (request: EditorChatContextRequest): Promise<EditorChatContextResult> => {
                          const label = `全功能示例文档.md:L${(request.blockIndex ?? 0) + 1}`
                          pushLog('request', 'addChatContext', `${label} · 「${request.quote.slice(0, 30)}」`)
                          return Promise.resolve({ added: true, label })
                      },
                      addDocumentToChat: (): Promise<EditorChatContextResult> => {
                          pushLog('request', 'addDocumentToChat', '整篇已加入引用')
                          return Promise.resolve({ added: true, label: '全功能示例文档.md:L1-L' })
                      },
                  }
                : {}),
            ...(enabled.copyDocument
                ? {
                      copyDocument: (): Promise<{ text: string }> => {
                          pushLog('request', 'copyDocument', `${docRef.current.content.length} 字符`)
                          return Promise.resolve({ text: docRef.current.content })
                      },
                  }
                : {}),
            ...(enabled.sendToCodeBuddy
                ? {
                      sendToCodeBuddy: (): Promise<{ sent: boolean }> => {
                          pushLog('request', 'sendToCodeBuddy', '已加入 CodeBuddy 对话上下文')
                          return Promise.resolve({ sent: true })
                      },
                  }
                : {}),
            ...(enabled.openText
                ? {
                      openText: (): Promise<void> => {
                          setActiveTab('markdown')
                          pushLog('request', 'openText', '已切换到 Markdown 面板')
                          return Promise.resolve()
                      },
                  }
                : {}),
            ...(enabled.openLink
                ? {
                      openLink: (url: string): Promise<void> => {
                          window.open(url, '_blank', 'noopener,noreferrer')
                          pushLog('request', 'openLink', url)
                          return Promise.resolve()
                      },
                  }
                : {}),
            ...(enabled.openLocalMarkdown ? { openLocalMarkdown: openDocument } : {}),
            ...(enabled.upload ? { uploadBytes } : {}),
        }
    }, [
        abortQuery,
        activeCapabilities,
        enabled,
        openDocument,
        pushLog,
        queryAi,
        updateAnnotations,
        updateDocument,
        uploadBytes,
    ])

    const demoPlugin = useMemo<MarkdownEditorPlugin>(
        () => ({
            name: 'demo-toolbar',
            setup: (context): void => {
                context.registerCommand({
                    id: 'insert-timestamp',
                    label: '插入当前时间',
                    hint: '本地时间',
                    keywords: ['time', 'date', '时间'],
                    icon: Clock,
                    slash: 'insert',
                    run: (commandContext, payload): void => {
                        const editor = commandContext.editor
                        if (editor === null || editor.isDestroyed) {
                            return
                        }
                        const range = payload?.range ?? null
                        if (range !== null) {
                            editor.chain().focus().deleteRange(range).run()
                        }
                        editor
                            .chain()
                            .focus()
                            .insertContent(new Date().toLocaleString('zh-CN', { hour12: false }))
                            .run()
                    },
                })
                context.registerToolbarItem({
                    id: 'stamp',
                    render: ({ editor, dismiss }): JSX.Element => (
                        <button
                            className="demo-btn"
                            type="button"
                            onClick={(): void => {
                                editor
                                    .chain()
                                    .focus()
                                    .insertContent(new Date().toLocaleString('zh-CN', { hour12: false }))
                                    .run()
                                dismiss()
                            }}
                        >
                            时间
                        </button>
                    ),
                })
                context.on('change', (payload): void => {
                    pushLog('state', 'plugin/change', `version=${payload.version} · blocks=${payload.appliedBlocks}`)
                })
            },
        }),
        [pushLog],
    )

    const demoPlugins = useMemo<readonly MarkdownEditorPlugin[]>(() => [demoPlugin], [demoPlugin])

    const editorOptions = useMemo<MarkdownEditorOptions>(
        () => ({
            host,
            path: activePath,
            theme,
            themes: DEMO_THEMES,
            capabilities: enabled,
            notifier,
            toolbar: {
                selection: [
                    'aiQuery',
                    'aiWrite',
                    'addToChat',
                    'blockType',
                    'inlineFormat',
                    'highlight',
                    'annotate',
                    'copy',
                    'more',
                    'stamp',
                ],
            },
            plugins: demoPlugins,
        }),
        [activePath, demoPlugins, enabled, host, notifier, theme],
    )

    const shellTheme = theme === 'dark' || (theme === 'auto' && isSystemDark) ? 'dark' : 'light'

    const handleReplaceDocument = useCallback(
        async (content: string): Promise<void> => {
            const next: DocumentState = { content, version: docRef.current.version + 1 }
            updateDocument(next)
            setMarkdownDraft(content)
            const snapshot = await readEditorSnapshot(next.content, next.version, activePathRef.current)
            emitState({ kind: 'snapshot', message: { ...snapshot, assetPrefix: '' } })
            pushLog('state', 'snapshot/external', `version=${next.version} · blocks=${snapshot.blocks.length}`)
        },
        [emitState, pushLog, updateDocument],
    )

    const handleApplyMarkdownDraft = useCallback((): void => {
        void handleReplaceDocument(markdownDraft)
    }, [handleReplaceDocument, markdownDraft])

    const handleResetDemo = useCallback((): void => {
        void handleReplaceDocument(DEMO_MARKDOWN)
        activePathRef.current = DEMO_PATH
        setActivePath(DEMO_PATH)
        documentsRef.current = {
            [DEMO_PATH]: docRef.current,
            [DEMO_OTHER_PATH]: { content: DEMO_OTHER_MARKDOWN, version: 1 },
        }
        updateAnnotations([])
        updateHistory([])
        updateAssets({})
        queryCacheRef.current.clear()
        pushLog('state', 'demo/reset', '已恢复示例文档与本地模拟数据')
    }, [handleReplaceDocument, pushLog, updateAnnotations, updateAssets, updateHistory])

    const handleUploadInput = useCallback(
        (event: ChangeEvent<HTMLInputElement>): void => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            if (files.length === 0) {
                return
            }
            void (async (): Promise<void> => {
                const items: { name: string; dataBase64: string }[] = []
                for (const file of files) {
                    const dataBase64 = await readAsDataUrl(file)
                    if (dataBase64 !== null) {
                        items.push({ name: file.name, dataBase64 })
                    }
                }
                if (items.length === 0 || host.uploadBytes === undefined) {
                    return
                }
                const result = await host.uploadBytes(items)
                const first = result.uploaded[0]
                if (first !== undefined) {
                    editorRef.current?.insertContent({
                        image: { src: toStorageRefPath(first.path), alt: first.name },
                        text: null,
                    })
                }
            })()
        },
        [host],
    )

    const handleToggleCapability = useCallback(
        (capability: EditorCapability, isChecked: boolean): void => {
            setEnabled((previous): Record<EditorCapability, boolean> => ({ ...previous, [capability]: isChecked }))
            pushLog('state', 'capability', `${capability}=${isChecked ? 'on' : 'off'}`)
        },
        [pushLog],
    )

    const handleReveal = useCallback((): void => {
        const payload: EditorRevealPayload = { kind: 'reveal', quote: '划词高亮', blockIndex: -1 }
        emitState({ kind: 'reveal', payload })
        pushLog('state', 'reveal', `quote=「${payload.quote}」`)
    }, [emitState, pushLog])

    const handleInsertImage = useCallback((): void => {
        editorRef.current?.insertContent({ image: { src: DEMO_BANNER, alt: '示例横幅' }, text: null })
        pushLog('state', 'handle.insertContent', '插入示例图片节点')
    }, [pushLog])

    const handleInsertText = useCallback((): void => {
        editorRef.current?.insertContent({ image: null, text: '\n**由宿主句柄插入的文本** · 可继续编辑与回写\n' })
        pushLog('state', 'handle.insertContent', '插入 Markdown 文本')
    }, [pushLog])

    const assetEntries = Object.entries(assets)

    return (
        <div className="demo-app" data-shell-theme={shellTheme}>
            <header className="demo-header">
                <div className="demo-brand">
                    <div className="demo-brand-mark" aria-hidden="true">
                        <Sparkles size={18} />
                    </div>
                    <div className="demo-brand-name">
                        MDEditor
                        <small>全功能示例</small>
                        <span className="demo-version">v0.1.0</span>
                    </div>
                    <span className="demo-path-pill" title={activePath}>
                        <FileText size={12} />
                        <span>{activePath}</span>
                    </span>
                </div>
                <div className="demo-toolbar">
                    <div className="demo-toolbar-group">
                        {activePath === DEMO_PATH ? null : (
                            <button
                                className="demo-btn"
                                type="button"
                                onClick={(): void => {
                                    void openDocument('./full-feature.md')
                                }}
                            >
                                <ArrowLeft size={14} />
                                返回主文档
                            </button>
                        )}
                        <select
                            aria-label="主题"
                            className="demo-select"
                            value={theme}
                            onChange={(event): void => {
                                setTheme(event.target.value as ThemeMode)
                            }}
                        >
                            <option value="auto">主题：自动</option>
                            <option value="light">主题：亮色</option>
                            <option value="dark">主题：暗色</option>
                            <option value="brand">主题：品牌自定义</option>
                        </select>
                    </div>
                    <div className="demo-toolbar-group">
                        <button
                            className="demo-btn"
                            type="button"
                            onClick={(): void => {
                                void editorRef.current?.flush()
                            }}
                        >
                            <RefreshCw size={14} />
                            立即同步
                        </button>
                        <button
                            className="demo-btn"
                            type="button"
                            onClick={(): void => {
                                void editorRef.current?.reload()
                            }}
                        >
                            <RotateCcw size={14} />
                            重载快照
                        </button>
                        <button
                            className="demo-btn"
                            type="button"
                            onClick={(): void => {
                                void host.save(activePath)
                            }}
                        >
                            <Save size={14} />
                            保存
                        </button>
                    </div>
                    <div className="demo-toolbar-group">
                        <button className="demo-btn" type="button" onClick={handleInsertText}>
                            <Type size={14} />
                            插入文本
                        </button>
                        <button className="demo-btn" type="button" onClick={handleInsertImage}>
                            <ImagePlus size={14} />
                            插入图片
                        </button>
                        <button className="demo-btn" type="button" onClick={handleReveal}>
                            <Crosshair size={14} />
                            定位文本
                        </button>
                    </div>
                    <div className="demo-toolbar-group">
                        <button className="demo-btn demo-btn-primary" type="button" onClick={handleResetDemo}>
                            <Sparkles size={14} />
                            恢复示例
                        </button>
                    </div>
                </div>
            </header>
            <div className="demo-body">
                <div className="demo-editor-shell">
                    <MarkdownEditor
                        ref={(handle): void => {
                            editorRef.current = handle
                        }}
                        options={editorOptions}
                    />
                </div>
                <aside className="demo-sidebar">
                    <div className="demo-tabs" role="tablist">
                        {(
                            [
                                ['status', '状态', Activity, null],
                                ['markdown', 'Markdown', Code2, null],
                                [
                                    'capabilities',
                                    '能力',
                                    SlidersHorizontal,
                                    `${activeCapabilities.length}/${ALL_CAPABILITIES.length}`,
                                ],
                                ['assets', '资源', Image, assetEntries.length],
                                ['log', '日志', List, logs.length],
                            ] as const
                        ).map(([tab, label, Icon, badge]): JSX.Element => (
                            <button
                                key={tab}
                                aria-selected={activeTab === tab}
                                className="demo-tab"
                                role="tab"
                                type="button"
                                onClick={(): void => {
                                    setActiveTab(tab)
                                    if (tab === 'markdown') {
                                        setMarkdownDraft(docRef.current.content)
                                    }
                                }}
                            >
                                <Icon size={13} />
                                {label}
                                {badge === null || badge === 0 ? null : <span className="demo-tab-badge">{badge}</span>}
                            </button>
                        ))}
                    </div>
                    <div className="demo-panel">
                        {activeTab === 'status' ? (
                            <>
                                <div className="demo-guide">
                                    <Info size={15} />
                                    <span>
                                        选中正文体验划线、批注、AI 查询与加入对话；输入 <code>/</code> 唤起斜杠菜单。
                                        右侧文档操作菜单提供加入 AI 对话、CodeBuddy 与复制全文。
                                    </span>
                                </div>
                                <div className="demo-stats">
                                    <div className="demo-stat">
                                        <span className="demo-stat-head">
                                            <Activity size={12} />
                                            文档版本
                                        </span>
                                        <strong>{documentState.version}</strong>
                                    </div>
                                    <div className="demo-stat">
                                        <span className="demo-stat-head">
                                            <FileText size={12} />
                                            正文字符
                                        </span>
                                        <strong>{documentState.content.length}</strong>
                                    </div>
                                    <div className="demo-stat">
                                        <span className="demo-stat-head">
                                            <Sparkles size={12} />
                                            标注条数
                                        </span>
                                        <strong>{annotations.length}</strong>
                                    </div>
                                    <div className="demo-stat">
                                        <span className="demo-stat-head">
                                            <Clock size={12} />
                                            查询历史
                                        </span>
                                        <strong>{history.length}</strong>
                                    </div>
                                    <div className="demo-stat">
                                        <span className="demo-stat-head">
                                            <Image size={12} />
                                            上传资源
                                        </span>
                                        <strong>{assetEntries.length}</strong>
                                    </div>
                                    <div className="demo-stat">
                                        <span className="demo-stat-head">
                                            <SlidersHorizontal size={12} />
                                            启用能力
                                        </span>
                                        <strong>
                                            {activeCapabilities.length} / {ALL_CAPABILITIES.length}
                                        </strong>
                                    </div>
                                </div>
                                <div className="demo-section-title">
                                    <FileText size={13} />
                                    最近选区
                                </div>
                                <div className="demo-quote" data-filled={lastSelection !== ''}>
                                    {lastSelection === '' ? '尚未选中文本' : `「${lastSelection}」`}
                                </div>
                                <div className="demo-section-title">
                                    <Clock size={13} />
                                    最近查询
                                </div>
                                {history.length === 0 ? (
                                    <p className="demo-hint">
                                        选中文字后点击工具条「查询」，将在此显示流式结果与缓存记录。
                                    </p>
                                ) : (
                                    history.slice(0, 3).map((entry): JSX.Element => (
                                        <div className="demo-history-card" key={entry.id}>
                                            <span>
                                                {entry.question || '默认问题'} · 「{entry.quote.slice(0, 40)}」
                                            </span>
                                            <small>{entry.answer.slice(0, 90)}…</small>
                                        </div>
                                    ))
                                )}
                            </>
                        ) : null}
                        {activeTab === 'markdown' ? (
                            <>
                                <p className="demo-hint">
                                    此处为宿主持有的 Markdown 原文。修改后点击「覆盖文档」会以更高版本推送快照，
                                    可用于观察版本冲突与 stale 重载；双击编辑器底部空白可触发 openText 切换到此面板。
                                </p>
                                <textarea
                                    ref={markdownInputRef}
                                    className="demo-markdown"
                                    spellCheck={false}
                                    value={markdownDraft}
                                    onChange={(event): void => {
                                        setMarkdownDraft(event.target.value)
                                    }}
                                />
                                <div className="demo-row">
                                    <button
                                        className="demo-btn demo-btn-primary"
                                        type="button"
                                        onClick={handleApplyMarkdownDraft}
                                    >
                                        <Copy size={14} />
                                        覆盖文档（外部修改）
                                    </button>
                                    <button
                                        className="demo-btn"
                                        type="button"
                                        onClick={(): void => {
                                            setMarkdownDraft(docRef.current.content)
                                            markdownInputRef.current?.focus()
                                        }}
                                    >
                                        <RefreshCw size={14} />
                                        同步最新原文
                                    </button>
                                    <button
                                        className="demo-btn"
                                        type="button"
                                        onClick={(): void => {
                                            fileInputRef.current?.click()
                                        }}
                                    >
                                        <Upload size={14} />
                                        上传图片 / 文件
                                    </button>
                                </div>
                            </>
                        ) : null}
                        {activeTab === 'capabilities' ? (
                            <>
                                <p className="demo-hint">
                                    能力开关同时控制 host 上是否注入对应方法，以及传给 MarkdownEditor 的 capabilities；
                                    关闭后编辑器的对应入口会立即隐藏或禁用。
                                </p>
                                {ALL_CAPABILITIES.map((capability): JSX.Element => (
                                    <label className="demo-capability" key={capability}>
                                        <input
                                            checked={enabled[capability]}
                                            type="checkbox"
                                            onChange={(event): void => {
                                                handleToggleCapability(capability, event.target.checked)
                                            }}
                                        />
                                        <span>
                                            <strong>{CAPABILITY_META[capability].label}</strong>
                                            <small>{CAPABILITY_META[capability].description}</small>
                                        </span>
                                    </label>
                                ))}
                            </>
                        ) : null}
                        {activeTab === 'assets' ? (
                            <>
                                <p className="demo-hint">
                                    在编辑器中粘贴或拖拽文件，或点击「上传图片 / 文件」，文件会经 uploadBytes
                                    存入内存并在正文插入
                                    <code>@images/uploads/...</code> 引用。此处展示已上传图片的 data URL 预览。
                                </p>
                                {assetEntries.length === 0 ? (
                                    <div className="demo-empty">暂无上传资源</div>
                                ) : (
                                    <div className="demo-asset-grid">
                                        {assetEntries.map(([path, dataUrl]): JSX.Element => (
                                            <div className="demo-asset-card" key={path}>
                                                <img alt={path} src={dataUrl} />
                                                <span title={path}>{path}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        ) : null}
                        {activeTab === 'log' ? (
                            <>
                                <div className="demo-row">
                                    <span className="demo-hint" style={{ margin: 0, marginRight: 'auto' }}>
                                        记录宿主请求、状态推送与通知事件
                                    </span>
                                    <button
                                        className="demo-btn"
                                        type="button"
                                        onClick={(): void => {
                                            setLogs([])
                                        }}
                                    >
                                        <Trash2 size={14} />
                                        清空
                                    </button>
                                </div>
                                <div className="demo-log" style={{ marginTop: 8 }}>
                                    {logs.length === 0 ? (
                                        <div className="demo-empty">暂无事件</div>
                                    ) : (
                                        logs.map((entry): JSX.Element => (
                                            <div className="demo-log-item" data-kind={entry.kind} key={entry.id}>
                                                <div className="demo-log-head">
                                                    <strong>{entry.label}</strong>
                                                    <span className="demo-log-meta">{entry.time}</span>
                                                </div>
                                                {entry.detail === '' ? null : (
                                                    <div className="demo-log-detail">{entry.detail}</div>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </>
                        ) : null}
                    </div>
                </aside>
            </div>
            <input ref={fileInputRef} hidden multiple type="file" onChange={handleUploadInput} />
        </div>
    )
}

const container = document.getElementById('root')
if (container !== null) {
    createRoot(container).render(<ExampleApp />)
}
