// Thème de Maison, appliqué avant le premier affichage : script classique (pas un module) placé dans le <head>,
// il bloque le rendu exprès pour éviter un éclair de la mauvaise couleur.
// Choix gardé sur l'appareil (maison.theme) : auto (suit l'iPhone), light, dark ou cyber (toujours sombre).
// Résultat : <html data-theme="light|dark|cyber" data-scheme="light|dark">. L'app rappelle maisonTheme.apply()
// après un changement de choix.
(function () {
  var KEY = 'maison.theme';
  var BG = { light: '#f2f2f7', dark: '#000000', cyber: '#07040f' };
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function pref() {
    try {
      var v = localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' || v === 'cyber' ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function apply() {
    var p = pref();
    var theme = p === 'auto' ? (mq && mq.matches ? 'dark' : 'light') : p;
    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-scheme', theme === 'light' ? 'light' : 'dark');
    // Barre d'état et fond de l'app : la couleur du thème choisi, plus celle du réglage de l'iPhone.
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      metas[i].removeAttribute('media');
      metas[i].setAttribute('content', BG[theme]);
    }
    return theme;
  }

  apply();
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', apply);
    else if (mq.addListener) mq.addListener(apply);
  }
  window.maisonTheme = { apply: apply };
})();
