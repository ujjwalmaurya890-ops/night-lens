import { afterEach, describe, expect, it, vi } from 'vitest';
import { startContentScript } from '../../src/content/content';
import { cloneDefaults, STORAGE_KEY } from '../../src/shared/defaults';
import { installChromeMock } from './chromeMock';

const media = () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList;
let dispose: (() => void) | undefined;
afterEach(() => { dispose?.(); dispose = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('content-script lifecycle', () => {
  it('starts once and releases runtime listeners on final pagehide', async () => {
    const mock = installChromeMock();
    vi.stubGlobal('matchMedia', vi.fn(media));
    window.matchMedia = globalThis.matchMedia;
    dispose = startContentScript();
    startContentScript(); // duplicate injection is a no-op
    await vi.waitFor(() => expect(mock.onMessage.count()).toBe(1));
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
    expect(mock.onMessage.count()).toBe(0);
    expect(document.querySelector('style[data-nl-owned]')).toBeNull();
    dispose = undefined;
  });

  it('keeps the schedule ticker while scheduled off and activates when the window starts', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2025, 0, 1, 21, 59));
    const mock = installChromeMock();
    mock.data[STORAGE_KEY] = {
      ...cloneDefaults(),
      schedule: { enabled: true, start: '22:00', end: '07:00', followSystem: false },
    };
    vi.stubGlobal('matchMedia', vi.fn(media));
    window.matchMedia = globalThis.matchMedia;
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });

    dispose = startContentScript();
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector('style[data-nl-owned]')).toBeNull();

    await vi.advanceTimersByTimeAsync(60_000);
    expect(document.querySelector('style[data-nl-owned]')).not.toBeNull();
  });
});
