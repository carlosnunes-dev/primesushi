'use strict';
// Mostra a política de privacidade no idioma escolhido nas bandeiras
(() => {
  const mostrar = () => {
    const l = I18N.idioma();
    document.querySelectorAll('[data-lingua]').forEach((a) => { a.hidden = a.dataset.lingua !== l; });
    const atual = document.querySelector(`[data-lingua="${l}"] h2`);
    if (atual) document.title = `Prime Sushi · ${atual.textContent}`;
  };
  document.addEventListener('idioma', mostrar);
  mostrar();
})();
