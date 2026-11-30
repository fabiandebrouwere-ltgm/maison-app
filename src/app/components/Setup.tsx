import { useState } from 'preact/hooks';
import { signIn } from '../actions.ts';
import { explainError, GitHubError } from '../services/github.ts';

const iconUrl = `${import.meta.env.BASE_URL}icons/apple-touch-icon.png`;

export function Setup() {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    const t = value.trim();
    if (!t) return;
    setBusy(true);
    setError('');
    try {
      await signIn(t);
      setValue('');
    } catch (err) {
      setError(err instanceof GitHubError && err.status === 401 ? 'Jeton refusé : vérifie-le et réessaie.' : explainError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="setup" class="setup">
      <img src={iconUrl} alt="" class="setup-icon" width={88} height={88} />
      <h1>Maison</h1>
      <p class="setup-lede">L'entretien de la maison et les repas de la semaine, au même endroit.</p>
      <form id="setup-form" class="setup-form" onSubmit={submit}>
        <label for="token" class="field-label">Jeton GitHub</label>
        <input
          id="token" type="password" enterKeyHint="go" autoComplete="off" autoCapitalize="off" spellcheck={false}
          placeholder="github_pat_…" required value={value} onInput={(e) => setValue(e.currentTarget.value)}
        />
        <button type="submit" class="btn btn-primary btn-block" disabled={busy}>{busy ? 'Vérification…' : 'Se connecter'}</button>
        {error && <p class="footnote" id="setup-error" role="alert">{error}</p>}
        <p class="footnote">Le jeton reste sur cet appareil. Il donne accès au seul repo <code>maison-app-private</code>.</p>
      </form>
    </section>
  );
}
