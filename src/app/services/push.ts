// Notifications Web Push côté appareil.
import type { PushSubscriptionRecord } from '../../core/types.ts';

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const deviceName = () => (isIOS() ? 'iPhone' : 'navigateur');

export function urlB64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function sameKey(sub: PushSubscription, key: string): boolean {
  const a = sub.options?.applicationServerKey;
  if (!a) return true;
  const x = new Uint8Array(a);
  const y = urlB64ToUint8(key);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/**
 * État des notifications sur cet appareil.
 * `unsynced` : l'iPhone est abonné mais le repo ne le connaît pas (les rappels n'arriveraient pas).
 */
export type NotifState = 'on' | 'unsynced' | 'off' | 'denied' | 'install' | 'unsupported';

export async function notifState(registered: PushSubscriptionRecord[]): Promise<NotifState> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await currentSubscription();
  if (!sub || Notification.permission !== 'granted') return 'off';
  return registered.some((r) => r.endpoint === sub.endpoint) ? 'on' : 'unsynced';
}

/**
 * Demande l'autorisation puis abonne l'appareil.
 * Doit être appelée directement dans le gestionnaire du toucher (exigence iOS).
 */
export async function subscribe(vapidKey: string): Promise<PushSubscriptionRecord> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications refusées.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, vapidKey)) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(vapidKey) });
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error('Abonnement incomplet renvoyé par le navigateur.');
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth }, device: deviceName() };
}

/**
 * Pastille de l'icône (iOS : app installée et notifications autorisées).
 * Sans effet ailleurs ; une erreur n'est jamais bloquante.
 */
export async function setBadge(count: number): Promise<void> {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (!nav.setAppBadge || !nav.clearAppBadge) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    await (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge());
  } catch { /* pastille indisponible : rien à faire */ }
}
