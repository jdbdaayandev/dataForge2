import { EDITOR_FONT_FAMILY } from '../settings/preferences';
import { useLayoutEffect, useState } from 'react';
import { loadPreferences } from '../settings/preferences';
import Editor from '@monaco-editor/react';
import { SQL_THEME, syncSqlTheme } from '../query/monacoSetup';
import '../query/sql-editor.css';
import './ddl-editor.css';

export default function DdlEditor({tabId,value}:{tabId:string;value:string}) {
    const [preferences, setPreferences] = useState(loadPreferences);
    useLayoutEffect(() => {
        const update = () => setPreferences(loadPreferences());
        window.addEventListener('dataforge:preferences', update);
        update();
        return () => window.removeEventListener('dataforge:preferences', update);
    }, []);
    useLayoutEffect(() => {
        syncSqlTheme();
        const observer = new MutationObserver(syncSqlTheme);
        observer.observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
        return () => observer.disconnect();
    }, []);
    return <div className="df-sql-editor">
        <Editor
            keepCurrentModel={false}
            path={`inmemory://dataforge/ddl/${encodeURIComponent(tabId)}.sql`}
            language="sql"
            theme={SQL_THEME}
            value={value}
            height="100%"
            onMount={() => syncSqlTheme()}
            loading={<span role="status">Loading SQL definition…</span>}
            options={{
                ariaLabel:'Read-only table SQL definition',
                readOnly:true,
                domReadOnly:true,
                automaticLayout:true,
                fontFamily: EDITOR_FONT_FAMILY,
                fontSize: preferences.editorFontSize,
                lineHeight: Math.max(preferences.editorLineHeight, preferences.editorFontSize + 2),
                tabSize: preferences.tabSize,
                lineNumbers: preferences.lineNumbers ? 'on' : 'off',
                folding:true,
                wordWrap: preferences.wordWrap ? 'on' : 'off',
                minimap:{enabled:preferences.editorMinimap},
                scrollBeyondLastLine:false,
                quickSuggestions:false,
                suggestOnTriggerCharacters:false,
                padding:{top:8,bottom:8},
            }}
        />
    </div>;
}
