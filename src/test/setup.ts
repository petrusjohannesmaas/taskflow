import { afterEach, vi } from 'vitest';
import { clearMocks } from '@tauri-apps/api/mocks';
import { randomFillSync } from 'node:crypto';

// jsdom has no WebCrypto, which the Tauri mocks reach for.
Object.defineProperty(window, 'crypto', {
  value: {
    getRandomValues: (buffer: Uint8Array) => randomFillSync(buffer),
    randomUUID: () => crypto.randomUUID(),
  },
  configurable: true,
});

// jsdom has no matchMedia, which the theme and motion code reads.
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// jsdom has no Web Animations API, which Svelte transitions use.
if (!Element.prototype.animate) {
  Element.prototype.animate = function animate() {
    return {
      cancel: () => {},
      finish: () => {},
      play: () => {},
      pause: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      finished: Promise.resolve(),
      ready: Promise.resolve(),
      playbackRate: 1,
      currentTime: 0,
      startTime: 0,
      timeline: null,
      effect: null,
      id: '',
      oncancel: null,
      onfinish: null,
      onremove: null,
    } as unknown as Animation;
  };
}

afterEach(() => {
  clearMocks();
  vi.restoreAllMocks();
});
