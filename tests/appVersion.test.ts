import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELEASES } from '../src/config/releaseNotes';
import { APP_VERSION, takeUnseenReleases } from '../src/store/appVersion';

const KEY = 'trainingsanalyse:seen-version';
let store: Record<string, string>;
const versions = (hasData: boolean) => takeUnseenReleases(hasData).map((r) => r.version);

beforeEach(() => {
  store = {};
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) });
});
afterEach(() => vi.unstubAllGlobals());

describe('Hinweis nach einem Update', () => {
  it('oberste Release Notes gehören zur App-Version', () => {
    expect(RELEASES[0].version).toBe(APP_VERSION);
  });

  it('erscheint nach dem Update von 1.1.0 genau einmal', () => {
    expect(versions(true)).toEqual([APP_VERSION]);
    expect(versions(true)).toEqual([]);
  });

  it('erscheint nicht bei einer neuen Installation, auch nicht nach dem ersten Import', () => {
    expect(versions(false)).toEqual([]);
    expect(versions(true)).toEqual([]);
  });

  it('zeigt alle übersprungenen Versionen', () => {
    store[KEY] = '1.0.10';
    expect(versions(true)).toEqual(RELEASES.map((r) => r.version));
  });

  it('erscheint nicht, wenn zuvor eine neuere Version lief', () => {
    store[KEY] = '99.0.0';
    expect(versions(true)).toEqual([]);
  });

  it('bleibt ohne nutzbaren Speicher aus', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('voll'); } });
    expect(versions(true)).toEqual([]);
  });
});
