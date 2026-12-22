(function () {
  const names = { en: 'Great Theatre', zh: '大把戲' };
  function applyBrand() {
    const preferences = [...(Array.isArray(navigator.languages) ? navigator.languages : []), navigator.language].filter(value => typeof value === 'string');
    const preferred = preferences.map(value => value.toLowerCase().split(/[-_]/)[0]).find(value => value === 'en' || value === 'zh') || 'en';
    const name = names[preferred];
    document.documentElement.setAttribute('data-brand-language', preferred);
    document.documentElement.style.setProperty('--brand-placeholder', JSON.stringify(name));
    document.title = name;
    const manifest = document.querySelector('#appManifest');
    if (manifest) manifest.setAttribute('href', (preferred === 'zh' ? 'site.zh.webmanifest' : 'site.webmanifest') + '?v=20261222-gt-icon');
    const title = document.querySelector('title');
    if (title) title.setAttribute('lang', preferred === 'zh' ? 'zh-Hant' : 'en');
    for (const selector of ['meta[name="application-name"]', 'meta[name="apple-mobile-web-app-title"]', 'meta[property="og:site_name"]', 'meta[property="og:title"]']) {
      const meta = document.querySelector(selector);
      if (meta) meta.setAttribute('content', name);
    }
  }
  applyBrand();
  window.addEventListener('languagechange', applyBrand);
}());
