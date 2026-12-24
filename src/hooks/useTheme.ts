import { useLayoutEffect, useState } from "react";

export const themes = [
  ["system", "System"], ["light", "Light"], ["dark", "Dark"],
  ["sepia", "Sepia"], ["graphite", "Graphite"], ["amoled", "AMOLED"],
  ["nord", "Nord"], ["forest", "Forest"], ["dracula", "Dracula"],
  ["ocean", "Ocean"], ["solarized", "Solarized"], ["paper", "Paper"],
  ["dark-sepia", "Dark Sepia"],
] as const;
export type Theme = (typeof themes)[number][0];
export const STORAGE_KEY = "dataforge2.appearance.theme";
export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return themes.find(([id]) => id === saved)?.[0] ?? "dark";
  } catch { return "dark"; }
}
export function persistTheme(theme: Theme) {
  localStorage.setItem(STORAGE_KEY, theme);
}
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [preview, setPreview] = useState<Theme | null>(null);
  const effective = preview ?? theme;
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme = effective === "system" ? (media.matches ? "dark" : "light") : effective;
    };
    apply();
    if (effective === "system") media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [effective]);

  return { theme, setTheme, setPreview };
}
