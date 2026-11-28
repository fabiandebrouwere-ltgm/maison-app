// Accès au repo privé via l'API GitHub (Contents + Actions). Le jeton ne quitte jamais l'appareil,
// sauf vers api.github.com (la politique de sécurité de la page interdit tout autre domaine).
import { CONFIG } from '../../core/config.ts';

export class GitHubError extends Error {
  override name = 'GitHubError';
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const utf8ToB64 = (s: string) => {
  let bin = '';
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin);
};
const b64ToUtf8 = (b: string) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

export interface Versioned<T> {
  data: T;
  sha: string | undefined;
}

export class GitHubClient {
  private readonly base = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}`;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;

  constructor(token: string, fetchImpl: typeof fetch = fetch.bind(globalThis)) {
    this.token = token;
    this.fetchImpl = fetchImpl;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (init.body) headers['Content-Type'] = 'application/json';
    const res = await this.fetchImpl(this.base + path, { ...init, headers, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) throw new GitHubError(res.status, `GitHub ${res.status}`);
    return (res.status === 204 ? null : await res.json()) as T;
  }

  /** Lit un fichier JSON ; `parse` valide le contenu. Fichier absent → parse(null). */
  async readJson<T>(path: string, parse: (v: unknown) => T): Promise<Versioned<T>> {
    try {
      const r = await this.request<{ content: string; sha: string }>(`/contents/${path}?ref=${CONFIG.branch}`);
      return { data: parse(JSON.parse(b64ToUtf8(r.content))), sha: r.sha };
    } catch (e) {
      if (e instanceof GitHubError && e.status === 404) return { data: parse(null), sha: undefined };
      throw e;
    }
  }

  /** Lit, modifie, écrit ; recommence si le fichier a changé entre-temps (conflit 409/422). */
  async updateJson<T>(path: string, parse: (v: unknown) => T, mutate: (current: T) => T, message: string): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, sha } = await this.readJson(path, parse);
      const next = mutate(data);
      try {
        await this.request(`/contents/${path}`, {
          method: 'PUT',
          body: JSON.stringify({ message, content: utf8ToB64(`${JSON.stringify(next, null, 2)}\n`), sha, branch: CONFIG.branch }),
        });
        return next;
      } catch (e) {
        if (!(e instanceof GitHubError) || (e.status !== 409 && e.status !== 422)) throw e;
      }
    }
    throw new Error("Le fichier a changé pendant l'enregistrement. Réessaie.");
  }

  /** Vérifie que le jeton ouvre bien le repo privé. */
  async check(): Promise<void> {
    await this.request(`/contents/${CONFIG.paths.tasks}?ref=${CONFIG.branch}`);
  }

  async dispatchWorkflow(workflow: string, inputs: Record<string, string>): Promise<void> {
    await this.request(`/actions/workflows/${workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: CONFIG.branch, inputs }) });
  }
}

/** Message lisible pour l'utilisateur. */
export function explainError(e: unknown): string {
  if (e instanceof GitHubError) {
    if (e.status === 401) return 'Jeton refusé ou expiré. Reconnecte-toi depuis les réglages.';
    if (e.status === 403) return "Le jeton n'a pas les droits nécessaires.";
    if (e.status === 404) return "Repo introuvable avec ce jeton : vérifie qu'il donne accès à maison-app-private.";
    return e.message;
  }
  if (e instanceof TypeError || (typeof navigator !== 'undefined' && !navigator.onLine)) return 'Hors ligne. Les données affichées sont les dernières connues.';
  if (e instanceof Error) return e.message;
  return String(e);
}
