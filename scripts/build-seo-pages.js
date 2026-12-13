#!/usr/bin/env node
/*
 * Генерира статични страници с истински адреси за Google:
 *   /za-nas/ и /uslugi/<услуга>/
 * Сайтът е SPA с адреси „/#/...“, които Google брои за една страница.
 * Тези страници са обикновен HTML (без JavaScript), за да се индексират
 * отделно и да излизат при търсения като „импланти Смолян“.
 *
 * Пускане след промяна на текстовете тук:  node scripts/build-seo-pages.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://rodopident.com';
const PHONE = '087 644 2777';
const PHONE_TEL = '+359876442777';
const BOOKING = '/#/booking';
const MAP = 'https://www.google.com/maps/search/?api=1&query=%D1%83%D0%BB.+%D0%9C%D0%B8%D0%BD%D1%8C%D0%BE%D1%80%D1%81%D0%BA%D0%B0+3%2C+%D0%A1%D0%BC%D0%BE%D0%BB%D1%8F%D0%BD';

const DOCTORS = {
  mileva: {
    name: 'д-р Виктория Милева-Пискова',
    photo: '/assets/team/d-r-mileva-piskova.jpg',
    tel: '0885 666 114', telHref: '+359885666114',
    bio: [
      'Д-р Виктория Милева-Пискова завършва Факултета по дентална медицина към Медицински университет – София през 2018 г.',
      'Основните ѝ професионални интереси са в сферата на ортодонтията при деца и възрастни – лечение със снемаеми и фиксирани апарати, както и с прозрачни алайнери, в естетичните композитни възстановявания и в грижата за най-малките пациенти.',
      'Д-р Милева-Пискова е преминала множество теоретични и практически курсове за продължаващо обучение в България и в чужбина.'
    ],
    focus: ['Ортодонтия', 'Алайнери', 'Естетични възстановявания', 'Детска дентална медицина']
  },
  cholakov: {
    name: 'д-р Митко Чолаков',
    photo: '/assets/team/d-r-cholakov.jpg',
    tel: '0876 898 919', telHref: '+359876898919',
    bio: [
      'Д-р Митко Чолаков завършва Факултета по дентална медицина към Медицински университет – Пловдив през 2009 г., а през 2016 г. и магистратура по здравен мениджмънт в Медицински университет – София.',
      'Професионалните му интереси са в областта на имплантологията, пародонтологията и оралната хирургия. От 2019 г. притежава университетски сертификат по имплантология от Медицински университет – София.',
      'Д-р Чолаков е преминал множество курсове и обучения за професионално усъвършенстване.'
    ],
    focus: ['Имплантология', 'Пародонтология', 'Орална хирургия', 'Протетична дентална медицина']
  }
};

// Текстовете са общи и проверими; цени и обещания за резултат не се дават.
const SERVICES = [
  {
    slug: 'pregled-i-profilaktika',
    name: 'Прегледи и профилактика',
    title: 'Профилактичен преглед при зъболекар в Смолян (НЗОК)',
    description: 'Профилактичен дентален преглед в Смолян, включително по НЗОК. Родопи Дент, ул. Миньорска 3. Запазете час онлайн или на 087 644 2777.',
    lead: 'Редовният профилактичен преглед открива кариеса и проблемите с венците рано, когато лечението е най-просто.',
    sections: [
      ['Какво включва прегледът', 'Лекарят преглежда всички зъби и венците, снема орален статус и при нужда назначава рентгенова снимка. След прегледа получавате ясен план: какво трябва да се лекува, в какъв ред и какви са възможностите.'],
      ['Преглед по НЗОК', 'Родопи Дент работи с Националната здравноосигурителна каса. Профилактичният преглед и част от дейностите се поемат от НЗОК според действащия договор. Носете личната си карта.'],
      ['Колко често', 'Препоръчваме преглед на всеки 6 месеца, а при деца и при пациенти с пародонтални проблеми – според указанията на лекаря.']
    ],
    doctors: ['mileva', 'cholakov']
  },
  {
    slug: 'lechenie-na-karies',
    name: 'Лечение на кариес',
    title: 'Лечение на кариес в Смолян – естетични възстановявания',
    description: 'Лечение на кариес в Смолян с естетични композитни възстановявания в цвета на зъба. Родопи Дент, ул. Миньорска 3. Запазете час онлайн.',
    lead: 'Кариесът се почиства и зъбът се възстановява с композитен материал в цвета на собствените ви зъби.',
    sections: [
      ['Как протича лечението', 'Засегнатата тъкан се почиства внимателно. Зъбът се възстановява на слоеве с висококачествен композит, който се оформя и полира така, че да не се различава от естествения зъб.'],
      ['Защо да не отлагате', 'Малкият кариес се лекува бързо. Оставен без лечение, той достига до нерва и тогава е нужно лечение на канали или по-голямо възстановяване.'],
      ['Естетични възстановявания', 'Освен при кариес, композитни възстановявания се правят и при счупени, потъмнели или неправилно оформени предни зъби.']
    ],
    doctors: ['mileva', 'cholakov']
  },
  {
    slug: 'endodontiya',
    name: 'Ендодонтия',
    title: 'Лечение на канали (ендодонтия) в Смолян',
    description: 'Лечение на коренови канали в Смолян за запазване на собствения зъб. Родопи Дент, ул. Миньорска 3. Запазете час онлайн или на 087 644 2777.',
    lead: 'Когато възпалението достигне до нерва, лечението на кореновите канали позволява да запазите собствения си зъб.',
    sections: [
      ['Кога е нужно', 'При силна или нощна болка, болка при топло и студено, подуване или потъмняване на зъба. Понякога възпалението протича без болка и се открива на рентгенова снимка.'],
      ['Как протича', 'Каналите се почистват, оформят и дезинфекцират, след което се запълват херметично. Накрая зъбът се възстановява, а при нужда и с коронка, за да не се счупи.']
    ],
    doctors: ['mileva', 'cholakov']
  },
  {
    slug: 'parodontologiya',
    name: 'Пародонтална терапия',
    title: 'Лечение на венците и почистване на зъбен камък в Смолян',
    description: 'Пародонтално лечение в Смолян: почистване на зъбен камък, лечение на кървящи венци и пародонтоза. Родопи Дент, ул. Миньорска 3.',
    lead: 'Кървенето на венците, лошият дъх и разклащането на зъбите са признаци на пародонтално заболяване, което се лекува по-лесно, ако се хване рано.',
    sections: [
      ['Почистване на зъбен камък', 'Професионалното почистване премахва зъбния камък и плаката над и под венеца. Това е основата на всяко пародонтално лечение и на добрата профилактика.'],
      ['Лечение на пародонтоза', 'При по-напреднало заболяване се почистват пародонталните джобове и се прави план за поддръжка с редовни контролни прегледи.']
    ],
    doctors: ['cholakov']
  },
  {
    slug: 'protetika',
    name: 'Протетика',
    title: 'Коронки, мостове и зъбни протези в Смолян',
    description: 'Зъбни коронки, мостове и подвижни протези в Смолян. Родопи Дент, ул. Миньорска 3. Запазете час за консултация онлайн или на 087 644 2777.',
    lead: 'Протетиката възстановява силно разрушени и липсващи зъби, за да се храните и усмихвате спокойно.',
    sections: [
      ['Коронки', 'Коронката покрива и защитава силно разрушен или лекуван зъб и му връща формата и цвета.'],
      ['Мостове', 'Мостът замества един или няколко липсващи зъба, като се опира на съседните зъби или на импланти.'],
      ['Подвижни протези', 'Частичните и цели протези заместват много липсващи зъби. Изработват се по отпечатък и се нагласят индивидуално.']
    ],
    doctors: ['cholakov']
  },
  {
    slug: 'ortodontiya',
    name: 'Ортодонтия',
    title: 'Ортодонт в Смолян – брекети и прозрачни алайнери',
    description: 'Ортодонтско лечение в Смолян за деца и възрастни: снемаеми и фиксирани апарати и прозрачни алайнери. Родопи Дент, ул. Миньорска 3.',
    lead: 'Ортодонтското лечение подрежда зъбите и коригира захапката при деца и възрастни.',
    sections: [
      ['При деца', 'Снемаемите апарати насочват растежа на челюстите и пробива на зъбите. Най-добре е първата ортодонтска консултация да е около 7-годишна възраст.'],
      ['При възрастни', 'Фиксираните апарати (брекети) и прозрачните алайнери преместват зъбите във всяка възраст. Алайнерите са почти невидими и се свалят при хранене.'],
      ['Консултация', 'На първата среща лекарят преглежда захапката, обяснява възможностите и приблизителната продължителност на лечението.']
    ],
    doctors: ['mileva']
  },
  {
    slug: 'implanti',
    name: 'Имплантология',
    title: 'Зъбни импланти в Смолян',
    description: 'Зъбни импланти в Смолян за възстановяване на липсващи зъби. Д-р Митко Чолаков, сертификат по имплантология от МУ – София. Родопи Дент.',
    lead: 'Имплантът заменя корена на липсващ зъб и върху него се поставя коронка, мост или протеза.',
    sections: [
      ['Предимства', 'Имплантът не изисква изпиляване на съседните зъби, запазва костта и дава стабилно и естествено усещане при дъвчене.'],
      ['Как протича', 'След преглед и рентгенова диагностика се поставя имплантът. След периода на зарастване върху него се изработва постоянната конструкция.'],
      ['Кой поставя имплантите', 'Д-р Митко Чолаков притежава университетски сертификат по имплантология от Медицински университет – София от 2019 г.']
    ],
    doctors: ['cholakov']
  },
  {
    slug: 'hirurgiya-ekstraktsii',
    name: 'Хирургия и екстракции',
    title: 'Вадене на зъб и орална хирургия в Смолян',
    description: 'Екстракции на зъби, мъдреци и орална хирургия в Смолян. Родопи Дент, ул. Миньорска 3. Запазете час онлайн или на 087 644 2777.',
    lead: 'Когато зъб не може да бъде запазен, екстракцията се прави внимателно и с грижа за последващото възстановяване.',
    sections: [
      ['Екстракции', 'Изваждане на силно разрушени, разклатени или проблемни зъби, включително мъдреци.'],
      ['Орална хирургия', 'Хирургични интервенции като отстраняване на ретинирани зъби и подготовка на костта за импланти.'],
      ['След процедурата', 'Получавате ясни указания за грижа у дома и при нужда контролен преглед.']
    ],
    doctors: ['cholakov']
  },
  {
    slug: 'detska-dentalna-medicina',
    name: 'Детска дентална медицина',
    title: 'Детски зъболекар в Смолян',
    description: 'Детска дентална медицина в Смолян: профилактика и лечение на млечни и постоянни зъби в спокойна обстановка. Родопи Дент, ул. Миньорска 3.',
    lead: 'Добрият първи опит при зъболекар изгражда доверие за цял живот, затова работим с децата спокойно и без бързане.',
    sections: [
      ['Профилактика', 'Редовни прегледи, съвети за миене на зъбите и хранене и ранно откриване на кариеса.'],
      ['Лечение', 'Лечение на млечни и постоянни зъби, съобразено с възрастта и характера на детето.'],
      ['Ортодонтска оценка', 'При преглед проследяваме и развитието на захапката, за да се намеси ортодонтът навреме, ако е нужно.']
    ],
    doctors: ['mileva']
  }
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page({ urlPath, title, description, h1, body, jsonld }) {
  const url = SITE + urlPath;
  return `<!DOCTYPE html>
<html lang="bg">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <!-- Генерирано от scripts/build-seo-pages.js – редактирайте там -->
  <title>${esc(title)} | Родопи Дент</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${SITE}/assets/og-image.png">
  <meta property="og:locale" content="bg_BG">
  <meta property="og:site_name" content="Родопи Дент">
  <meta name="theme-color" content="#0E6B66">
  <link rel="icon" type="image/svg+xml" href="/assets/icons/favicon.svg">
  <link rel="icon" type="image/png" href="/assets/logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&family=Cormorant+Garamond:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/pages.css?v=1.0.0">
  <script type="application/ld+json">${JSON.stringify(jsonld)}</script>
</head>
<body>
  <header class="sp-header">
    <a href="/" class="sp-logo"><img src="/assets/logo.png" alt="Родопи Дент" width="34" height="36"><span>Родопи Дент</span></a>
    <nav class="sp-nav" aria-label="Основно меню">
      <a href="/">Начало</a>
      <a href="/uslugi/">Услуги</a>
      <a href="/za-nas/">За нас</a>
      <a href="${BOOKING}" class="sp-btn">Запази час</a>
    </nav>
  </header>
  <main class="sp-main">
    <nav class="sp-crumbs" aria-label="Навигация">${breadcrumbs(urlPath, h1)}</nav>
    <h1>${esc(h1)}</h1>
${body}
    <section class="sp-cta">
      <h2>Запазете час</h2>
      <p>Онлайн по всяко време или на телефон <a href="tel:${PHONE_TEL}">${PHONE}</a> в работно време.</p>
      <a href="${BOOKING}" class="sp-btn sp-btn--lg">Запази час онлайн</a>
    </section>
  </main>
  <footer class="sp-footer">
    <div>
      <strong>Родопи Дент</strong><br>
      ул. Миньорска 3, ет. 2, 4700 Смолян<br>
      <a href="tel:${PHONE_TEL}">${PHONE}</a> · <a href="${MAP}" target="_blank" rel="noopener">Карта</a>
    </div>
    <div>
      Понеделник – Петък: 09:00 – 12:00 и 13:30 – 17:00<br>
      Работим с НЗОК
    </div>
    <div>
      <a href="/uslugi/">Всички услуги</a><br>
      <a href="/#/privacy">Поверителност</a> · <a href="/#/eu-projects">Европейски проекти</a>
    </div>
  </footer>
</body>
</html>
`;
}

function breadcrumbs(urlPath, h1) {
  const parts = ['<a href="/">Начало</a>'];
  if (urlPath.startsWith('/uslugi/') && urlPath !== '/uslugi/') parts.push('<a href="/uslugi/">Услуги</a>');
  parts.push(`<span aria-current="page">${esc(h1)}</span>`);
  return parts.join(' <span aria-hidden="true">›</span> ');
}

function breadcrumbLd(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + p }))
  };
}

function doctorCard(key) {
  const d = DOCTORS[key];
  return `      <article class="sp-doctor">
        <img src="${d.photo}" alt="${esc(d.name)}" width="400" height="400" loading="lazy">
        <div>
          <h3>${esc(d.name)}</h3>
          <p class="sp-doctor__role">Лекар по дентална медицина</p>
${d.bio.map((b) => `          <p>${esc(b)}</p>`).join('\n')}
          <p class="sp-doctor__focus">${d.focus.map(esc).join(' · ')}</p>
          <p><a href="tel:${d.telHref}">${d.tel}</a></p>
        </div>
      </article>`;
}

function personLd(key) {
  const d = DOCTORS[key];
  return {
    '@type': 'Person',
    name: d.name,
    jobTitle: 'Лекар по дентална медицина',
    image: SITE + d.photo,
    knowsAbout: d.focus,
    worksFor: { '@id': SITE + '/#dentist' }
  };
}

function write(rel, html) {
  const file = path.join(ROOT, rel, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  console.log('wrote', path.relative(ROOT, file));
}

// --- /uslugi/<slug>/ ---
for (const s of SERVICES) {
  const urlPath = `/uslugi/${s.slug}/`;
  const others = SERVICES.filter((o) => o !== s)
    .map((o) => `<li><a href="/uslugi/${o.slug}/">${esc(o.name)}</a></li>`).join('');
  const body = `    <p class="sp-lead">${esc(s.lead)}</p>
${s.sections.map(([h, t]) => `    <section>\n      <h2>${esc(h)}</h2>\n      <p>${esc(t)}</p>\n    </section>`).join('\n')}
    <section>
      <h2>Лекари</h2>
${s.doctors.map(doctorCard).join('\n')}
    </section>
    <section>
      <h2>Други услуги</h2>
      <ul class="sp-links">${others}</ul>
    </section>`;
  write(`uslugi/${s.slug}`, page({
    urlPath, title: s.title, description: s.description, h1: s.title, body,
    jsonld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'MedicalWebPage',
          '@id': SITE + urlPath,
          url: SITE + urlPath,
          name: s.title,
          description: s.description,
          inLanguage: 'bg',
          isPartOf: { '@id': SITE + '/#website' },
          about: { '@type': 'MedicalProcedure', name: s.name },
          provider: { '@id': SITE + '/#dentist' },
          mentions: s.doctors.map(personLd)
        },
        breadcrumbLd([['Начало', '/'], ['Услуги', '/uslugi/'], [s.name, urlPath]])
      ]
    }
  }));
}

// --- /uslugi/ ---
{
  const body = `    <p class="sp-lead">Родопи Дент в Смолян предлага пълна дентална грижа за деца и възрастни. Работим с НЗОК.</p>
    <ul class="sp-cards">
${SERVICES.map((s) => `      <li><a href="/uslugi/${s.slug}/"><h2>${esc(s.name)}</h2><p>${esc(s.lead)}</p></a></li>`).join('\n')}
    </ul>`;
  write('uslugi', page({
    urlPath: '/uslugi/',
    title: 'Дентални услуги в Смолян',
    description: 'Всички дентални услуги на Родопи Дент в Смолян: прегледи по НЗОК, лечение на кариес и канали, протетика, ортодонтия, импланти, хирургия, детска дентална медицина.',
    h1: 'Дентални услуги в Смолян', body,
    jsonld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage', '@id': SITE + '/uslugi/', url: SITE + '/uslugi/', name: 'Дентални услуги в Смолян', inLanguage: 'bg',
          isPartOf: { '@id': SITE + '/#website' },
          hasPart: SERVICES.map((s) => ({ '@type': 'MedicalWebPage', url: `${SITE}/uslugi/${s.slug}/`, name: s.title }))
        },
        breadcrumbLd([['Начало', '/'], ['Услуги', '/uslugi/']])
      ]
    }
  }));
}

// --- /za-nas/ ---
{
  const body = `    <p class="sp-lead">Родопи Дент е дентална практика в Смолян, ул. Миньорска 3, ет. 2. Лекуваме деца и възрастни с модерна апаратура и работим с НЗОК.</p>
    <img class="sp-photo" src="/assets/473319003_939826941458694_1491880142050390232_n.jpg" alt="Кабинетът на Родопи Дент в Смолян" width="960" height="908" loading="lazy">
    <section>
      <h2>Нашите лекари</h2>
${Object.keys(DOCTORS).map(doctorCard).join('\n')}
    </section>
    <section>
      <h2>Услуги</h2>
      <ul class="sp-links">${SERVICES.map((s) => `<li><a href="/uslugi/${s.slug}/">${esc(s.name)}</a></li>`).join('')}</ul>
    </section>
    <section>
      <h2>Адрес и работно време</h2>
      <p>гр. Смолян, ул. Миньорска 3, ет. 2 · <a href="${MAP}" target="_blank" rel="noopener">Вижте на картата</a></p>
      <p>Понеделник – Петък: 09:00 – 12:00 и 13:30 – 17:00. Събота и неделя: почивни дни.</p>
    </section>`;
  write('za-nas', page({
    urlPath: '/za-nas/',
    title: 'За нас – лекарите на Родопи Дент, Смолян',
    description: 'Д-р Виктория Милева-Пискова и д-р Митко Чолаков – лекари по дентална медицина в Смолян. Образование, опит и области на работа. Родопи Дент, ул. Миньорска 3.',
    h1: 'За нас', body,
    jsonld: {
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'AboutPage', '@id': SITE + '/za-nas/', url: SITE + '/za-nas/', name: 'За нас – Родопи Дент', inLanguage: 'bg', isPartOf: { '@id': SITE + '/#website' }, about: { '@id': SITE + '/#dentist' }, mainEntity: Object.keys(DOCTORS).map(personLd) },
        breadcrumbLd([['Начало', '/'], ['За нас', '/za-nas/']])
      ]
    }
  }));
}

// --- sitemap.xml ---
{
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: '/', images: ['/assets/og-image.png', '/assets/473319003_939826941458694_1491880142050390232_n.jpg'] },
    { loc: '/uslugi/' },
    ...SERVICES.map((s) => ({ loc: `/uslugi/${s.slug}/` })),
    { loc: '/za-nas/', images: Object.values(DOCTORS).map((d) => d.photo) }
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Генерирано от scripts/build-seo-pages.js. Адресите с „#/“ не се включват: Google ги брои за началната страница. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map((u) => `  <url>
    <loc>${SITE}${u.loc}</loc>
    <lastmod>${today}</lastmod>
${(u.images || []).map((i) => `    <image:image><image:loc>${SITE}${i}</image:loc></image:image>\n`).join('')}  </url>`).join('\n')}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
  console.log('wrote sitemap.xml');
}
