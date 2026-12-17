/* Google Analytics 4, erst nach Einwilligung (§ 25 TDDDG): vorher geht keine Anfrage an Google.
   <script src=".../yf-analytics.js" data-id="G-XXXXXXXXXX" data-privacy="/datenschutz/" defer></script>
   Apps mit persönlichen Adressen oder Titeln: data-path="/seitenname" ersetzt beides, Google sieht nur diesen Namen.
   Widerruf: <button type="button" data-yf-consent>Cookie-Einstellungen</button>, öffnet den Hinweis erneut.
   Die Wahl gilt 180 Tage und auf allen *.yfserver.de-Seiten (Cookie "yf-consent"). Sprache: <html lang>.
   Auf anderen Hosts (Vorschau, localhost, *-dev) läuft nichts, außer mit einer Test-ID "G-TEST…".
   Nicht auf Seiten einbauen, deren localStorage Zugangsdaten enthält: das Google-Skript könnte sie lesen. */
(() => {
  const { id, privacy, path } = document.currentScript.dataset;
  const live = /(^|\.)yfserver\.de$/.test(location.hostname) && !location.hostname.includes('-dev.');
  if (!id || (!live && !id.startsWith('G-TEST'))) return;
  const DAYS180 = 180 * 86400;
  const T = document.documentElement.lang.startsWith('de') ? {
    title: 'Statistik erlauben?',
    text: 'Mit deiner Einwilligung misst Google Analytics, welche Seiten besucht werden. Dabei werden Cookies gesetzt und Daten an Google übertragen, auch in die USA. Die Wahl gilt für die yfserver.de-Seiten und lässt sich in der Fußzeile jederzeit ändern.',
    more: 'Datenschutz', no: 'Ablehnen', yes: 'Erlauben',
  } : {
    title: 'Allow statistics?',
    text: 'With your consent, Google Analytics measures which pages are visited. This sets cookies and transfers data to Google, including to the USA. Your choice applies to the yfserver.de sites and can be changed in the footer at any time.',
    more: 'Privacy', no: 'Decline', yes: 'Allow',
  };
  const domain = live ? '; domain=yfserver.de' : '';
  const setCookie = (name, value, age) => { document.cookie = `${name}=${value}; path=/; max-age=${age}; SameSite=Lax${live ? '; Secure' : ''}${domain}`; };
  const choice = () => document.cookie.match(/(?:^|; )yf-consent=(granted|denied)/)?.[1];

  const start = () => {
    window[`ga-disable-${id}`] = false;
    if (window.gtag) return;
    window.dataLayer = [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    gtag('js', new Date());
    gtag('config', id, { cookie_expires: DAYS180, cookie_update: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      ...(path && { page_location: location.origin + path, page_title: path, page_referrer: document.referrer.startsWith(location.origin) ? location.origin : document.referrer }) });
    const s = document.createElement('script');
    s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(s);
  };
  const stop = () => {
    window[`ga-disable-${id}`] = true;
    for (const c of document.cookie.split('; ')) if (/^_ga/.test(c)) setCookie(c.split('=')[0], '', 0);
  };

  let box;
  const ask = () => {
    if (box) return;
    box = document.createElement('section');
    box.className = 'yf-consent'; box.setAttribute('aria-label', T.title);
    box.innerHTML = `<b>${T.title}</b><p>${T.text} <a href="${privacy}">${T.more}</a></p>
      <div><button class="yf-btn is-inline" type="button" value="denied">${T.no}</button><button class="yf-btn is-inline" type="button" value="granted">${T.yes}</button></div>`;
    box.addEventListener('click', (e) => {
      const v = e.target.closest('button')?.value;
      if (!v) return;
      setCookie('yf-consent', v, DAYS180);
      if (v === 'granted') start(); else stop();
      box.remove(); box = null;
    });
    document.body.append(box);
  };

  if (choice() === 'granted') start(); else if (!choice()) ask();
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-yf-consent]')) return;
    ask(); box.querySelector('button').focus();
  });
})();
