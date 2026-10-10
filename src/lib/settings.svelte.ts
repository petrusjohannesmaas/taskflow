import { accentHex, DEFAULT_ACCENT, isAccentId, type AccentId } from './accents';
import { DEFAULT_THEME, isThemeId, type ThemeId } from '../themes';
import { loadSettings, saveSettings } from './platform';

let theme = $state<ThemeId>(DEFAULT_THEME);
let accent = $state<AccentId>(DEFAULT_ACCENT);

function apply() {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.setProperty('--accent-bg-color', accentHex(accent));
}

// Saves run one after another. Otherwise two quick changes interleave their
// store writes, and an earlier save can capture a later change half-written.
let saving: Promise<void> = Promise.resolve();

function save() {
  const values = { theme, accent };
  // A failed save still has to let the next one through, but the failure
  // itself is reported rather than dropped.
  saving = saving.catch((error: unknown) => {
    console.error('Could not save settings', error);
  });
  saving = saving.then(() => saveSettings(values));
  return saving;
}

export const settings = {
  get theme() {
    return theme;
  },
  get accent() {
    return accent;
  },

  // Reads the saved settings and applies them. Unknown values fall back to
  // the defaults.
  async load() {
    const saved = await loadSettings();
    theme = isThemeId(saved.theme) ? saved.theme : DEFAULT_THEME;
    accent = isAccentId(saved.accent) ? saved.accent : DEFAULT_ACCENT;
    apply();
  },

  // Applies the change at once, then saves it.
  setTheme(id: ThemeId) {
    theme = id;
    apply();
    return save();
  },

  setAccent(id: AccentId) {
    accent = id;
    apply();
    return save();
  },
};
