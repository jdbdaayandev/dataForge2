import { useEffect, useState } from 'react';
import type { Theme } from '../../hooks/useTheme';
import { palettes } from './palettes';

export default function ThemePreview({ theme, large = false }: { theme: Theme; large?: boolean }) {
    const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
    useEffect(() => {
        if (theme !== 'system') return;
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const update = () => setDark(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, [theme]);
    const p = palettes[theme === 'system' ? (dark ? 'dark' : 'light') : theme];
    return (
        <svg aria-hidden="true" viewBox="0 0 140 85" style={{ display: 'block', width: '100%', height: 'auto', maxWidth: large ? 480 : undefined, borderRadius: 5, pointerEvents: 'none' }}>
            <rect width="140" height="85" fill={p.background} />
            <rect width="140" height="13" rx="3" fill={p.surface} />
            <rect y="14" width="42" height="64" fill={p.sidebar} />
            <rect x="4" y="28" width="34" height="9" rx="2" fill={p.primary} opacity=".35" />
            {[20, 31, 43, 54, 65].map(y => <rect key={y} x="9" y={y} width="22" height="3" rx="1" fill={p.primary} opacity=".6" />)}
            <rect x="43" y="14" width="40" height="12" fill={p.surface} />
            <rect x="43" y="14" width="40" height="2" fill={p.primary} />
            <rect x="49" y="33" width="62" height="3" rx="1" fill={p.primary} />
            {[46, 55, 64].map(y => <rect key={y} x="47" y={y} width="89" height="7" fill={p.surface} />)}
            <rect y="78" width="140" height="7" fill={p.surface} />
            <circle cx="7" cy="81.5" r="2" fill={p.success} />
        </svg>
    );
}
