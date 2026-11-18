import { accentHex, DEFAULT_ACCENT, isAccentId, type AccentId } from './accents';
import { DEFAULT_THEME, isThemeId, type ThemeId } from '../themes';
import { paletteFor } from './palette';
import { loadSettings, saveSettings } from './platform';
import { EMPTY_PROFILE, parseProfile, type Profile } from './profile';

let theme = $state<ThemeId>(DEFAULT_THEME);
let accent = $state<AccentId>(DEFAULT_ACCENT);
let profile = $state<Profile>({ ...EMPTY_PROFILE });

// The palette follows both values, so a theme or accent change rewrites every
// colour the pills and the JSON block take from it.
function apply() {
  const root = document.documentElement;
  const palette = paletteFor(accent, theme);
  const set = (name: string, value: string) => root.style.setProperty(name, value);

  root.dataset.theme = theme;
  set('--accent-bg', accentHex(accent));
  // A filled primary button needs the text colour that reads on the accent,
  // which is not always white (yellow and red are the two that differ).
  set('--primary-foreground', palette.today.foreground);

  set('--pill-today-bg', palette.today.background);
  set('--pill-today-fg', palette.today.foreground);
  set('--pill-tomorrow-bg', palette.tomorrow.background);
  set('--pill-tomorrow-fg', palette.tomorrow.foreground);
  set('--pill-weekday-bg', palette.weekday.background);
  set('--pill-weekday-fg', palette.weekday.foreground);
  set('--pill-overdue-bg', palette.overdue.background);
  set('--pill-overdue-fg', palette.overdue.foreground);

  set('--json-key', palette.json.key);
  set('--json-value', palette.json.value);
  set('--json-punctuation', palette.json.punctuation);
}

// Saves run one after another. Otherwise two quick changes interleave their
// store writes, and an earlier save can capture a later change half-written.
let saving: Promise<void> = Promise.resolve();

function save() {
  const values = { theme, accent, profile: { ...profile } };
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
  get profile(): Profile {
    return profile;
  },

  // Reads the saved settings and applies them. Unknown values fall back to
  // the defaults.
  async load() {
    const saved = await loadSettings();
    theme = isThemeId(saved.theme) ? saved.theme : DEFAULT_THEME;
    accent = isAccentId(saved.accent) ? saved.accent : DEFAULT_ACCENT;
    profile = parseProfile(saved.profile);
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

  // Saves the profile as it is, so a page can wait for the write.
  setProfile(next: Profile) {
    profile = { ...next };
    return save();
  },
};
