import { lazy, Suspense } from 'react';
const DdlEditorImpl = lazy(() => import('./DdlEditorImpl'));
export default function DdlEditor(props: {tabId: string; value: string}) {
    return <Suspense fallback={<div role="status" style={{padding: 12}}>Loading SQL definition…</div>}>
        <DdlEditorImpl {...props}/>
    </Suspense>;
}
