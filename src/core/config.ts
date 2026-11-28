// Emplacement des données (repo privé) et URL publique de l'app.
export const CONFIG = {
  owner: 'fabiandebrouwere-ltgm',
  repo: 'maison-app-private',
  branch: 'main',
  paths: {
    tasks: 'data/tasks.json',
    meals: 'data/meals.json',
    subscriptions: 'data/subscriptions.json',
    vapid: 'data/vapid-public.json',
    notifyState: 'data/notify-state.json',
    pool: 'data/pool.json',
    weather: 'data/weather.json',
  },
  reminderWorkflow: 'remind.yml',
  timeZone: 'Europe/Brussels',
  appUrl: 'https://fabiandebrouwere-ltgm.github.io/maison-app/',
} as const;
