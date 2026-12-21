// Colour themes, shared by every GameAssetStudio app (values in themes.css). Saved as "gas-theme";
// inside the studio the tab bar sets it for every tab and the picker here is hidden.
import { onLangChange, t } from './i18n';

export const THEMES = [
  { id: 'weave', name: 'Weave' },
  { id: 'classic', name: 'Classic' },
  { id: 'cyberpunk', name: 'Cyberpunk' },
  { id: 'fantasy', name: 'Fantasy' },
  { id: 'ege', name: 'EGE' },
] as const;
export type Theme = (typeof THEMES)[number]['id'];

const KEY = 'gas-theme';
export const isTheme = (x: unknown): x is Theme => THEMES.some((th) => th.id === x);

export function getTheme(): Theme {
  try { const s = localStorage.getItem(KEY); if (isTheme(s)) return s; } catch { /* storage blocked */ }
  return 'weave';
}

export function setTheme(th: Theme): void {
  document.documentElement.dataset.theme = th;
  try { localStorage.setItem(KEY, th); } catch { /* only for this visit */ }
}

export function mountThemeSelect(select: HTMLSelectElement): void {
  const fill = () => {
    select.replaceChildren(...THEMES.map((th) => new Option(th.id === 'ege' ? t('theme.ege') : th.name, th.id)));
    select.value = getTheme();
  };
  fill();
  onLangChange(fill);
  select.addEventListener('change', () => { if (isTheme(select.value)) setTheme(select.value); });
}
