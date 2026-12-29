import { EDITOR_FONT_FAMILY } from '../settings/preferences';
import { useLayoutEffect } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { Preferences } from '../settings/preferences';
import { SQL_THEME, syncSqlTheme } from './monacoSetup';
import './sql-editor.css';

interface Props {
    tabId: string;
    value: string;
    onChange: (value: string) => void;
    preferences: Preferences;
    onMount?: OnMount;
}

export default function SqlEditor({ tabId, value, onChange, preferences, onMount }: Props) {
    useLayoutEffect(() => {
        syncSqlTheme();
        const observer = new MutationObserver(syncSqlTheme);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        return () => observer.disconnect();
    }, []);

    return <div className="df-sql-editor">
        <Editor
            keepCurrentModel={false}
            path={`inmemory://dataforge/query/${encodeURIComponent(tabId)}.sql`}
            onMount={(ed, monaco) => {
                // Fallback for Monaco's own keybinding dispatcher.
                const appCommand = (id: string) => window.dispatchEvent(new CustomEvent('hexora:editor-app-command', { detail: id }));
                ed.addCommand(monaco.KeyCode.F1, () => { appCommand('help.shortcuts'); });
                ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyP, () => { appCommand('command.palette'); });
                const clearing = ed.onDidChangeModelContent(() => {
                    if (!ed.getValue().trim()) {
                        ed.trigger('dataforge-clear', 'hideSuggestWidget', null);
                    }
                });
                ed.onDidDispose(() => clearing.dispose());
                onMount?.(ed, monaco);
            }}
            language="sql"
            theme={SQL_THEME}
            value={value}
            onChange={next => onChange(next ?? '')}
            loading={<span role="status">Loading SQL editor…</span>}
            height="100%"
            options={{
                ariaLabel: 'SQL draft',
                automaticLayout: true,
                quickSuggestions: { other: true, comments: false, strings: false },
                quickSuggestionsDelay: 0,
                suggestOnTriggerCharacters: true,
                acceptSuggestionOnCommitCharacter: false,
                scrollbar: { verticalScrollbarSize: 5, horizontalScrollbarSize: 5 },
                wordBasedSuggestions: 'off',
                fontFamily: EDITOR_FONT_FAMILY,
                lineHeight: Math.max(preferences.editorLineHeight, preferences.editorFontSize + 2),
                fontSize: preferences.editorFontSize,
                tabSize: preferences.tabSize,
                wordWrap: preferences.wordWrap ? 'on' : 'off',
                lineNumbers: preferences.lineNumbers ? 'on' : 'off',
                minimap: { enabled: preferences.editorMinimap },
                scrollBeyondLastLine: false,
                fixedOverflowWidgets: true,
                padding: { top: 8, bottom: 8 },
                insertSpaces: true,
            }}
        />
    </div>;
}
