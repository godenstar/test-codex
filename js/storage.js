const KEY = 'snake_enhanced_v1';

export class StorageManager {
  load() {
    const raw = localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : {};
    return {
      bestScore: data.bestScore || 0,
      bestLevel: data.bestLevel || 1,
      records: Array.isArray(data.records) ? data.records : [],
      settings: {
        mode: data.settings?.mode || 'classic',
        skin: data.settings?.skin || 'neon',
        mute: !!data.settings?.mute,
        volume: Number.isFinite(data.settings?.volume) ? data.settings.volume : 0.6,
        debug: !!data.settings?.debug,
      },
    };
  }

  save(snapshot) {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  }
}
