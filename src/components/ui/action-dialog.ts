import './controls.css';

// A single application-owned modal. Concurrent requests fail closed.
let pending = false;
let sequence = 0;
function ask(message: string, notice: boolean): Promise<boolean> {
    if (pending) return Promise.resolve(false);
    pending = true;
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        const previous = document.activeElement;
        const id = `hexora-action-${++sequence}`;
        dialog.className = 'df-dialog';
        dialog.setAttribute('aria-labelledby', id);
        dialog.setAttribute('aria-describedby', `${id}-message`);
        const header = document.createElement('header');
        header.className = 'df-dialog-header';
        const title = document.createElement('strong');
        title.id = id;
        title.textContent = notice ? 'Notice' : 'Confirm action';
        header.append(title);
        const body = document.createElement('div');
        body.className = 'df-dialog-body';
        body.id = `${id}-message`;
        body.textContent = message;
        body.style.whiteSpace = 'pre-wrap';
        body.style.fontSize = '13px';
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
            el.textContent = label;
            el.addEventListener('click', () => finish(accepted));
            footer.append(el);
            return el;
        }
        const cancel = notice ? null : button('Cancel', 'outline', false);
        const accept = button(notice ? 'OK' : 'Confirm', notice ? 'primary' : 'danger', true);
        dialog.append(header, body, footer);
        dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
        dialog.addEventListener('close', () => finish(false));
        dialog.addEventListener('keydown', event => event.stopPropagation());
        document.body.append(dialog);
        try { dialog.showModal(); (cancel ?? accept).focus(); }
        catch { finish(false); }
    });
}
export function confirmAction(message: string): Promise<boolean> { return ask(message, false); }
export async function showNotice(message: string): Promise<void> { await ask(message, true); }
