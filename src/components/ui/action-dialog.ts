import './controls.css';
import './action-dialog.css';

export type ActionDialogKind = 'warning' | 'danger' | 'success' | 'error' | 'info' | 'guardian';
export interface ActionDialogOptions { kind?: ActionDialogKind; title?: string; confirmLabel?: string; }
const paths = {
    warning: ['M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z','M12 9v4','M12 17h.01'],
    danger: ['M3 6h18','M8 6V4h8v2','M5 6l1 14h12l1-14','M10 10v6','M14 10v6'],
    success: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0','m8 12 3 3 5-6'],
    error: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0','m9 9 6 6','m15 9-6 6'],
    info: ['M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0','M12 11v5','M12 8h.01'],
    guardian: ['M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z','M12 8v4','M12 16h.01'],
    close: ['m6 6 12 12','M18 6 6 18'],
    check: ['m5 12 4 4L19 6'],
};
function icon(name: keyof typeof paths): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [key, value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'})) svg.setAttribute(key,value);
    for (const d of paths[name]) { const path = document.createElementNS(ns,'path'); path.setAttribute('d',d); svg.append(path); }
    return svg;
}
function defaults(message: string, notice: boolean): {kind: ActionDialogKind; title: string; label: string} {
    if (notice) return {kind:'info',title:'Information',label:'OK'};
    if (/remove production protection/i.test(message)) return {kind:'guardian',title:'Guardian protection',label:'Remove protection'};
    if (/^clear /i.test(message)) return {kind:'danger',title:'Clear activity or content',label:'Clear'};
    if (/discard/i.test(message)) return {kind:'warning',title:'Discard changes?',label:'Discard'};
    if (/^restore/i.test(message)) return {kind:'warning',title:'Restore database',label:'Restore'};
    if (/^apply/i.test(message)) return {kind:'warning',title:'Apply database changes',label:'Apply'};
    if (/^commit/i.test(message)) return {kind:'warning',title:'Commit changes',label:'Commit'};
    if (/^create/i.test(message)) return {kind:'info',title:'Create database objects',label:'Create'};
    return {kind:'warning',title:'Confirm action',label:'Confirm'};
}


// A single application-owned modal. Concurrent requests fail closed.
let pending = false;
let sequence = 0;
function ask(message: string, notice: boolean, options: ActionDialogOptions = {}): Promise<boolean> {
    if (pending) return Promise.resolve(false);
    pending = true;
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        const previous = document.activeElement;
        const id = `hexora-action-${++sequence}`;
        const preset = defaults(message, notice);
        const kind = options.kind ?? preset.kind;
        dialog.className = 'df-dialog hex-action-dialog';
        dialog.dataset.kind = kind;
        dialog.setAttribute('aria-labelledby', id);
        dialog.setAttribute('aria-describedby', `${id}-message`);
        const header = document.createElement('header');
        header.className = 'df-dialog-header';
        const title = document.createElement('strong');
        title.id = id;
        title.textContent = options.title ?? preset.title;
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'df-button hex-action-close';
        close.dataset.variant = 'ghost';
        close.setAttribute('aria-label', 'Close dialog');
        close.append(icon('close'));
        close.addEventListener('click', () => finish(false));
        header.append(title, close);
        const body = document.createElement('div');
        body.className = 'df-dialog-body';
        body.id = `${id}-message`;
        const symbol = document.createElement('span');
        symbol.className = 'hex-action-symbol';
        symbol.append(icon(kind));
        const content = document.createElement('div');
        content.className = 'hex-action-message';
        content.textContent = message;
        body.append(symbol, content);
        const footer = document.createElement('footer');
        footer.className = 'df-dialog-footer';
        let finished = false;
        function finish(accepted: boolean) {
            if (finished) return;
            finished = true;
            if (dialog.open) dialog.close();
            dialog.remove();
            pending = false;
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
            resolve(accepted);
        }
        function button(label: string, variant: string, accepted: boolean) {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'df-button';
            el.dataset.variant = variant;
            el.append(icon(accepted ? (kind === 'danger' ? 'danger' : 'check') : 'close'), document.createTextNode(label));
            el.addEventListener('click', () => finish(accepted));
            footer.append(el);
            return el;
        }
        const cancel = notice ? null : button('Cancel', 'outline', false);
        const accept = button(options.confirmLabel ?? preset.label, !notice && ['danger','warning','guardian'].includes(kind) ? 'danger' : 'primary', true);
        dialog.append(header, body, footer);
        dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
        dialog.addEventListener('close', () => finish(false));
        dialog.addEventListener('keydown', event => event.stopPropagation());
        document.body.append(dialog);
        try { dialog.showModal(); (cancel ?? accept).focus(); }
        catch { finish(false); }
    });
}
export function confirmAction(message: string, options?: ActionDialogOptions): Promise<boolean> { return ask(message, false, options); }
export async function showNotice(message: string, options?: ActionDialogOptions): Promise<void> { await ask(message, true, options); }
