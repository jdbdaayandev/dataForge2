import { useEffect, useState } from 'react';

/** Only non-sensitive UI dimensions are persisted. */
export function normalizeLayoutDimension(value: unknown, fallback: number, min: number, max: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.round(Math.max(min, Math.min(max, value)));
}

export function useLayoutDimension(name: 'sidebar-width' | 'query-result-percent', fallback: number, min: number, max: number) {
    const key = `hexora.layout.v1.${name}`;
    const [value, setValue] = useState(() => {
        try {
            const raw = localStorage.getItem(key);
            return normalizeLayoutDimension(raw === null ? null : JSON.parse(raw), fallback, min, max);
        } catch { return fallback; }
    });
    useEffect(() => {
        try { localStorage.setItem(key, JSON.stringify(value)); }
        catch { /* Storage unavailable: resizing still works for this session. */ }
    }, [key, value]);
    return [value, (next: number) => setValue(normalizeLayoutDimension(next, fallback, min, max))] as const;
}
