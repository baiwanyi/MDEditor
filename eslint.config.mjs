/**
 * ESLint 扁平配置：覆盖编辑器库的 React 组件、纯核心逻辑与宿主适配器。
 * 复用约定：类型感知检查以 tsconfig.json 为项目源；import 分组按 builtin → external →
 * internal → sibling → index → type 排列，组内字母升序、组间不留空行；格式类规则交由 Prettier。
 * 关键约束：全局禁用 inline 配置（不得用 eslint-disable 规避规则）；`src/ui/shadcn` 属
 * shadcn/ui 托管源码，仅做语法与安全性检查，避免 CLI 覆盖后约束反复失效。
 */
import reactX from '@eslint-react/eslint-plugin'
import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import { defineConfig, globalIgnores } from 'eslint/config'
import importX from 'eslint-plugin-import-x'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

/** shadcn/ui 托管源码：整目录由 CLI 管理，不施加项目自有的命名、类型标注与导入排序约束 */
const vendoredUi = ['src/ui/shadcn/**/*.ts', 'src/ui/shadcn/**/*.tsx']

export default defineConfig([
    globalIgnores(['dist/**', 'node_modules/**', 'docs/**']),
    js.configs.recommended,
    tseslint.configs.recommendedTypeChecked,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            globals: {
                ...globals.node,
                ...globals.browser,
            },
            parserOptions: {
                projectService: {
                    allowDefaultProject: ['*.mjs'],
                },
                tsconfigRootDir: import.meta.dirname,
            },
        },
        linterOptions: {
            noInlineConfig: true,
        },
    },
    {
        files: ['**/*.mjs'],
        extends: [tseslint.configs.disableTypeChecked],
    },
    {
        files: ['**/*.{ts,tsx}'],
        plugins: {
            'import-x': importX,
        },
        settings: {
            'import-x/resolver-next': [createTypeScriptImportResolver({ project: 'tsconfig.json' })],
        },
        rules: {
            ...importX.flatConfigs.recommended.rules,
            ...importX.flatConfigs.typescript.rules,
            'import-x/first': 'error',
            'import-x/no-duplicates': 'error',
            'import-x/newline-after-import': 'error',
            'import-x/order': [
                'error',
                {
                    groups: ['builtin', 'external', 'internal', 'sibling', 'index', 'type'],
                    pathGroups: [
                        { pattern: '@/**', group: 'internal', position: 'before' },
                        {
                            pattern: '*.{css,scss,sass,less}',
                            patternOptions: { matchBase: true },
                            group: 'unknown',
                            position: 'after',
                        },
                    ],
                    pathGroupsExcludedImportTypes: ['builtin'],
                    'newlines-between': 'never',
                    alphabetize: { order: 'asc', caseInsensitive: true },
                    distinctGroup: false,
                },
            ],
            '@typescript-eslint/no-explicit-any': 'error',
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/explicit-function-return-type': 'error',
            '@typescript-eslint/naming-convention': [
                'error',
                {
                    selector: 'default',
                    format: ['camelCase', 'PascalCase'],
                    leadingUnderscore: 'allow',
                    trailingUnderscore: 'allow',
                },
                {
                    selector: 'variable',
                    format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
                },
                {
                    selector: 'variable',
                    types: ['boolean'],
                    format: ['camelCase', 'PascalCase'],
                    prefix: ['is', 'should', 'has', 'can', 'did', 'will'],
                },
                {
                    selector: 'typeLike',
                    format: ['PascalCase'],
                },
                {
                    selector: 'interface',
                    format: ['PascalCase'],
                    custom: { regex: '^I[A-Z]', match: false },
                },
                {
                    selector: 'enumMember',
                    format: ['UPPER_CASE'],
                },
                {
                    selector: 'function',
                    format: ['camelCase', 'PascalCase'],
                },
                {
                    selector: 'memberLike',
                    format: ['camelCase', 'snake_case'],
                    leadingUnderscore: 'allowDouble',
                },
                {
                    selector: 'objectLiteralProperty',
                    format: null,
                },
            ],
        },
    },
    {
        files: ['**/*.tsx'],
        ignores: vendoredUi,
        extends: [
            reactX.configs['recommended-type-checked'],
            reactX.configs['disable-conflict-eslint-plugin-react-hooks'],
        ],
    },
    {
        files: ['**/*.tsx'],
        plugins: {
            'react-hooks': reactHooks,
            'react-refresh': reactRefresh,
        },
        rules: {
            'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
            'react-hooks/preserve-manual-memoization': 'off',
        },
    },
    {
        files: ['**/*.d.ts'],
        rules: {
            '@typescript-eslint/naming-convention': ['error', { selector: 'typeProperty', format: null }],
        },
    },
    {
        files: vendoredUi,
        rules: {
            '@typescript-eslint/explicit-function-return-type': 'off',
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/naming-convention': 'off',
            '@typescript-eslint/no-unsafe-assignment': 'off',
            '@typescript-eslint/no-unsafe-member-access': 'off',
            '@typescript-eslint/no-unsafe-argument': 'off',
            '@typescript-eslint/no-unsafe-call': 'off',
            '@typescript-eslint/no-unsafe-return': 'off',
            '@typescript-eslint/restrict-template-expressions': 'off',
            '@typescript-eslint/no-base-to-string': 'off',
            '@typescript-eslint/no-unnecessary-type-assertion': 'off',
            'import-x/order': 'off',
            'react-refresh/only-export-components': 'off',
        },
    },
    prettier,
])
