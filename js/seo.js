// SEO за отделните екрани на сайта (hash маршрути).
// Google индексира само https://rodopident.com/ — затова тук:
//  - всеки публичен екран получава собствено заглавие и описание (раздела в браузъра, споделяне);
//  - администраторските екрани получават noindex, за да не попадат в Google.
(function () {
  'use strict';

  var DEFAULT = {
    title: 'Зъболекар Смолян | Родопи Дент – дентална практика с НЗОК',
    description: 'Зъболекар в Смолян – Родопи Дент, ул. Миньорска 3. Д-р Милева-Пискова и д-р Чолаков: прегледи, лечение на кариес и канали, протези, екстракции, детска дентална медицина. Работим с НЗОК. Запазете час онлайн или на 087 644 2777.'
  };

  var PAGES = {
    '/': DEFAULT,
    '/about': {
      title: 'За нас – екип и услуги | Родопи Дент, зъболекар Смолян',
      description: 'Запознайте се с д-р Виктория Милева-Пискова и д-р Митко Чолаков от Родопи Дент, Смолян. Услуги, контакти и работно време.'
    },
    '/booking': {
      title: 'Запазете час онлайн | Родопи Дент, зъболекар Смолян',
      description: 'Запазете час при зъболекар в Смолян онлайн 24/7. Изберете удобна дата и час – потвърждение по SMS или имейл.'
    },
    '/eu-projects': {
      title: 'Европейски проекти | Родопи Дент',
      description: 'Проект „Закупуване и инсталиране на ново оборудване в РОДОПИ ДЕНТ- АИПППДМ ЕООД“, съфинансиран от Европейския съюз чрез ЕЗФРСР.'
    },
    '/privacy': {
      title: 'Политика за поверителност | Родопи Дент',
      description: 'Как дентална практика Родопи Дент обработва личните данни при онлайн записване на час и какви са Вашите права.'
    }
  };

  var ROBOTS_INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  function meta(selector, attr, name) {
    var el = document.head.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    return el;
  }

  function apply() {
    var path = (window.location.hash.slice(1) || '/').split('?')[0] || '/';
    var isAdmin = path.indexOf('/admin') === 0;
    var page = PAGES[path] || (isAdmin ? { title: 'Администрация | Родопи Дент', description: DEFAULT.description } : DEFAULT);

    document.title = page.title;
    meta('meta[name="description"]', 'name', 'description').setAttribute('content', page.description);
    meta('meta[property="og:title"]', 'property', 'og:title').setAttribute('content', page.title);
    meta('meta[property="og:description"]', 'property', 'og:description').setAttribute('content', page.description);
    meta('meta[name="robots"]', 'name', 'robots').setAttribute('content', isAdmin ? 'noindex, nofollow' : ROBOTS_INDEX);
  }

  window.addEventListener('hashchange', apply);
  apply();
})();
