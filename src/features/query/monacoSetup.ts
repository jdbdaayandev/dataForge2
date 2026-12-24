import * as monaco from 'monaco-editor';
import { loader } from '@monaco-editor/react';

import EditorWorker from '../../../node_modules/monaco-editor/esm/vs/editor/editor.worker.js?worker';

// Use the locally bundled worker.
self.MonacoEnvironment = {
    getWorker: () => new EditorWorker(),
};

// Disable CDN loading.
loader.config({ monaco });

export const SQL_THEME = 'dataforge-sql';

export function syncSqlTheme() {
    const css = getComputedStyle(document.documentElement);

    const color = (name: string, fallback: string) =>
        css.getPropertyValue(name).trim() || fallback;

    const dark = css.colorScheme === 'dark';

    monaco.editor.defineTheme(SQL_THEME, {
        base: dark ? 'vs-dark' : 'vs',
        inherit: true,
        rules: [],
        colors: {
            'editor.background': color(
                '--app-background',
                dark ? '#0f172a' : '#ffffff'
            ),
            'editor.foreground': color(
                '--app-foreground',
                dark ? '#e2e8f0' : '#0f172a'
            ),
            'editorLineNumber.foreground': color(
                '--app-muted', '#64748b'
            ),
            'editorLineNumber.activeForeground': color(
                '--app-foreground', '#64748b'
            ),
            'editor.selectionBackground': color(
                '--app-selection', '#64748b'
            ),
            'editor.lineHighlightBackground': color(
                '--app-secondary', '#64748b'
            ),
            'editorCursor.foreground': color(
                '--app-primary', '#2563eb'
            ),
            'editorWidget.background': color(
                '--app-surface',
                dark ? '#0f172a' : '#ffffff'
            ),
            'editorWidget.border': color(
                '--app-border', '#64748b'
            ),
        },
    });

    monaco.editor.setTheme(SQL_THEME);
}