import { invoke, isTauri } from '@tauri-apps/api/core';
const LEGACY = 'dataforge.workspace.v1';
const SECURE = 'dataforge.workspace.encrypted.v1';
let restored: string | null = null;
let blocked = false;
let queue: Promise<void> = Promise.resolve();
function encode(bytes: number[]): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.slice(i, i + 8192));
  return btoa(binary);
}
async function write(raw: string) {
  if (!isTauri() || blocked) throw new Error('Secure recovery unavailable');
  const bytes = await invoke<number[]>('draft_encrypt', { plaintext: raw });
  localStorage.setItem(SECURE, encode(bytes));
  localStorage.removeItem(LEGACY);
  restored = raw;
}
export async function initializeDraftRecovery() {
  try {
    if (!isTauri()) throw new Error('Desktop required');
    const encrypted = localStorage.getItem(SECURE);
    if (encrypted !== null) {
      restored = await invoke<string>('draft_decrypt', { ciphertext: Array.from(atob(encrypted), c => c.charCodeAt(0)) });
      localStorage.removeItem(LEGACY);
    } else {
      const legacy = localStorage.getItem(LEGACY);
      if (legacy !== null) { restored = legacy; await write(legacy); }
    }
  } catch { blocked = true; }
}
export function readDraftRecovery() { return restored; }
export function saveDraftRecovery(raw: string): Promise<void> {
  const task = queue.then(() => write(raw));
  queue = task.catch(() => {});
  return task;
}
