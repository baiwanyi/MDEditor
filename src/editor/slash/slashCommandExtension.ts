/**
 * 斜杠命令扩展：把 `/` 的输入捕获（Suggestion）接到斜杠会话 store。
 * 复用约定：Suggestion 只负责「识别触发 / 计算查询词范围 / 给出定位矩形」，渲染与键盘交给 React 菜单；
 * 命令集合来自编辑器运行时，执行同样经 runtime.executeCommand，内置与插件命令共用一条链路。
 * 关键约束：allowedPrefixes 限定为空白，避免路径、URL 或「1/2」这类正文误触发；
 * onExit 必须清空会话，否则按 Esc 之后弹层会僵在屏幕上无法关闭。
 */
import { Extension } from '@tiptap/core'
import Suggestion from '@tiptap/suggestion'
import type { EditorRuntime } from '@/plugins/types'
import { filterSlashCommands } from './slashCommands'
import { setSlashSession } from './slashStore'
import type { SlashMenuItem } from './slashCommands'
import type { Plugin } from '@tiptap/pm/state'
import type { SuggestionOptions, SuggestionProps } from '@tiptap/suggestion'

/** Suggestion 的 renderer 形态：直接取官方签名，避免手写一遍生命周期方法 */
type SlashRenderer = ReturnType<NonNullable<SuggestionOptions<SlashMenuItem, SlashMenuItem>['render']>>

/** 把 Suggestion 的回传转成菜单会话：onStart 与 onUpdate 的载荷结构一致，共用一份转换 */
function publish(props: SuggestionProps<SlashMenuItem, SlashMenuItem>, runtime: EditorRuntime): void {
    const rect = props.clientRect?.()
    setSlashSession({
        items: props.items,
        range: props.range,
        anchor: { left: rect?.left ?? 0, top: (rect?.bottom ?? 0) + 4 },
        run: (item): void => {
            runtime.executeCommand(item.id, { range: props.range })
        },
    })
}

/** 创建斜杠命令扩展：命令集合与执行都委托给运行时，扩展本身不持有业务命令 */
export function createSlashCommandExtension(runtime: EditorRuntime): Extension {
    return Extension.create({
        name: 'zhaiSlashCommand',

        addProseMirrorPlugins(): Plugin[] {
            const options: Omit<SuggestionOptions<SlashMenuItem, SlashMenuItem>, 'editor'> = {
                char: '/',
                allowSpaces: false,
                startOfLine: false,
                allowedPrefixes: [' '],
                items: ({ query }): SlashMenuItem[] => filterSlashCommands(runtime.getSlashCommands(), query),
                command: ({ range, props }): void => {
                    // props 即被选中的斜杠项：直接经运行时执行，与句柄 exec 共用一条链路
                    runtime.executeCommand(props.id, { range })
                },
                render: (): SlashRenderer => ({
                    onStart: (props): void => {
                        publish(props, runtime)
                    },
                    onUpdate: (props): void => {
                        publish(props, runtime)
                    },
                    // 键盘由 React 菜单接管：这里返回 false 让 Suggestion 不做默认处理
                    onKeyDown: () => false,
                    onExit: (): void => {
                        setSlashSession(null)
                    },
                }),
            }
            return [Suggestion({ editor: this.editor, ...options })]
        },
    })
}
