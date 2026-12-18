import { setLanguage, type Language } from '../i18n';

const SETTINGS_STORAGE_KEY = 'cozy_farm_settings';

export interface GameSettings {
  language: Language;
  sfxVolume: number; // 0..100
  bgmVolume: number; // 0..100
  ambientVolume: number; // 0..100
  muted: boolean;
  shadows: boolean;
  showMinimap: boolean;
  showWorldLabels: boolean;
}

const DEFAULT_SETTINGS: GameSettings = {
  language: 'zh',
  sfxVolume: 80,
  bgmVolume: 55,
  ambientVolume: 65,
  muted: false,
  shadows: true,
  showMinimap: true,
  showWorldLabels: true,
};

export class SettingsManager {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private readonly listeners = new Set<(s: Readonly<GameSettings>) => void>();

  constructor() {
    this.load();
  }

  public get(): Readonly<GameSettings> {
    return this.settings;
  }

  public subscribe(cb: (s: Readonly<GameSettings>) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public update(patch: Partial<GameSettings>): void {
    const clampPct = (val: number | undefined, fallback: number) =>
      Math.max(0, Math.min(100, Math.round(val ?? fallback)));
    this.settings = {
      ...this.settings,
      ...patch,
      sfxVolume: clampPct(patch.sfxVolume, this.settings.sfxVolume),
      bgmVolume: clampPct(patch.bgmVolume, this.settings.bgmVolume),
      ambientVolume: clampPct(patch.ambientVolume, this.settings.ambientVolume),
    };
    if (patch.language) {
      setLanguage(patch.language);
    }
    this.save();
    this.emit();
  }

  private emit(): void {
    for (const cb of this.listeners) {
      cb(this.settings);
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GameSettings>;
        const lang: Language =
          parsed.language === 'en' || parsed.language === 'de' || parsed.language === 'zh'
            ? parsed.language
            : DEFAULT_SETTINGS.language;
        this.settings = {
          language: lang,
          sfxVolume:
            typeof parsed.sfxVolume === 'number'
              ? Math.max(0, Math.min(100, Math.round(parsed.sfxVolume)))
              : DEFAULT_SETTINGS.sfxVolume,
          bgmVolume:
            typeof parsed.bgmVolume === 'number'
              ? Math.max(0, Math.min(100, Math.round(parsed.bgmVolume)))
              : DEFAULT_SETTINGS.bgmVolume,
          ambientVolume:
            typeof parsed.ambientVolume === 'number'
              ? Math.max(0, Math.min(100, Math.round(parsed.ambientVolume)))
              : DEFAULT_SETTINGS.ambientVolume,
          muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
          shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : DEFAULT_SETTINGS.shadows,
          showMinimap:
            typeof parsed.showMinimap === 'boolean'
              ? parsed.showMinimap
              : DEFAULT_SETTINGS.showMinimap,
          showWorldLabels:
            typeof parsed.showWorldLabels === 'boolean'
              ? parsed.showWorldLabels
              : DEFAULT_SETTINGS.showWorldLabels,
        };
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
    setLanguage(this.settings.language);
  }

  private save(): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota errors
    }
  }
}
