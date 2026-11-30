// Service worker exécuté dans un bac à sable : notification, pastille et filtrage des liens ouverts.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SCOPE = 'https://exemple.test/maison-app/';

type Handler = (event: unknown) => void;
interface FakeClient { postMessage: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn> }

function loadWorker(nav: Record<string, unknown> = { setAppBadge: vi.fn(async () => {}), clearAppBadge: vi.fn(async () => {}) }) {
  // Même remplacement que vite.config.ts au build.
  const code = readFileSync(new URL('../../src/sw/sw-template.js', import.meta.url), 'utf8')
    .replace("const VERSION = '__VERSION__';", "const VERSION = 'test';")
    .replace('const ASSETS = __ASSETS__;', 'const ASSETS = [];');
  const handlers = new Map<string, Handler>();
  const clients: FakeClient[] = [];
  const self = {
    addEventListener: (type: string, fn: Handler) => handlers.set(type, fn),
    registration: { scope: SCOPE, showNotification: vi.fn(async () => {}) },
    navigator: nav,
    clients: { matchAll: vi.fn(async () => clients), openWindow: vi.fn(async () => null) },
    location: { origin: 'https://exemple.test' },
  };
  vm.runInNewContext(code, { self, caches: {}, fetch: () => {}, URL, Request: class {} });
  const fire = async (type: string, event: Record<string, unknown>) => {
    let pending: Promise<unknown> = Promise.resolve();
    handlers.get(type)!({ ...event, waitUntil: (p: Promise<unknown>) => { pending = p; } });
    await pending;
  };
  return { self, nav, clients, fire };
}

const push = (payload: unknown) => ({ data: { json: () => payload, text: () => JSON.stringify(payload) } });
const click = (url: unknown) => ({ notification: { close: vi.fn(), data: { url } } });

describe('service worker : réception d\'un push', () => {
  let w: ReturnType<typeof loadWorker>;
  beforeEach(() => { w = loadWorker(); });

  it('affiche la notification et met la pastille', async () => {
    await w.fire('push', push({ title: 'Cartouche NV30', body: "À faire aujourd'hui", tag: 'nv30', url: `${SCOPE}#maison/tache/nv30`, appBadge: 3 }));
    expect(w.self.registration.showNotification).toHaveBeenCalledWith('Cartouche NV30', expect.objectContaining({ body: "À faire aujourd'hui", tag: 'nv30', data: { url: `${SCOPE}#maison/tache/nv30` } }));
    expect(w.nav.setAppBadge).toHaveBeenCalledWith(3);
  });

  it('pastille à 0 : effacée', async () => {
    await w.fire('push', push({ title: 'x', body: 'y', appBadge: 0 }));
    expect(w.nav.clearAppBadge).toHaveBeenCalled();
    expect(w.nav.setAppBadge).not.toHaveBeenCalled();
  });

  it('pastille absente ou invalide : inchangée', async () => {
    for (const appBadge of [undefined, -1, 2.5, '4', null]) await w.fire('push', push({ title: 'x', body: 'y', appBadge }));
    expect(w.nav.setAppBadge).not.toHaveBeenCalled();
    expect(w.nav.clearAppBadge).not.toHaveBeenCalled();
    expect(w.self.registration.showNotification).toHaveBeenCalledTimes(5);
  });

  it('sans API de pastille (ancien iOS) : la notification part quand même', async () => {
    const old = loadWorker({});
    await old.fire('push', push({ title: 'x', body: 'y', appBadge: 2 }));
    expect(old.self.registration.showNotification).toHaveBeenCalledTimes(1);
  });

  it('une pastille en erreur ne bloque pas la notification', async () => {
    const broken = loadWorker({ setAppBadge: vi.fn(async () => { throw new Error('refusé'); }), clearAppBadge: vi.fn() });
    await expect(broken.fire('push', push({ title: 'x', body: 'y', appBadge: 1 }))).resolves.toBeUndefined();
    expect(broken.self.registration.showNotification).toHaveBeenCalledTimes(1);
  });
});

describe('service worker : toucher une notification', () => {
  let w: ReturnType<typeof loadWorker>;
  beforeEach(() => { w = loadWorker(); });

  it('app fermée : ouvre la tâche', async () => {
    await w.fire('notificationclick', click(`${SCOPE}#piscine/entretien/pompe`));
    expect(w.self.clients.openWindow).toHaveBeenCalledWith(`${SCOPE}#piscine/entretien/pompe`);
  });

  it('app ouverte : lui transmet le lien et la met au premier plan', async () => {
    const c = { postMessage: vi.fn(), focus: vi.fn(async () => {}) };
    w.clients.push(c);
    await w.fire('notificationclick', click(`${SCOPE}#maison/tache/nv30`));
    expect(c.postMessage).toHaveBeenCalledWith({ type: 'open-link', hash: '#maison/tache/nv30' });
    expect(c.focus).toHaveBeenCalled();
    expect(w.self.clients.openWindow).not.toHaveBeenCalled();
  });

  it("n'ouvre jamais une autre adresse que l'app : origine du lien ignorée, fragments douteux écartés", async () => {
    const cases: Array<[unknown, string]> = [
      ['https://pirate.test/#maison/tache/nv30', `${SCOPE}#maison/tache/nv30`],
      [`${SCOPE}#maison/tache/nv30"><script>`, SCOPE],
      [`${SCOPE}#maison/../../autre`, SCOPE],
      ['javascript:alert(1)', SCOPE],
      [42, SCOPE],
      [undefined, SCOPE],
    ];
    for (const [url, expected] of cases) {
      w.self.clients.openWindow.mockClear();
      await w.fire('notificationclick', click(url));
      expect(w.self.clients.openWindow, String(url)).toHaveBeenCalledWith(expected);
    }
  });
});
