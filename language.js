'use strict';

const locales = {ru:'ru-RU', en:'en-US', es:'es-ES', pt:'pt-BR', de:'de-DE', fr:'fr-FR'};
const codes = Object.keys(locales);
const langPicker = document.querySelector('#language');
const userLocale = new URLSearchParams(location.search).get('lang');
const preferred = navigator.languages.map(tag => tag.split('-')[0]).find(code => codes.includes(code));
function rememberedLanguage() {
  try { return localStorage.getItem('fastblock.locale'); } catch { return null; }
}
let lang = [userLocale, rememberedLanguage(), preferred, 'en'].find(value => codes.includes(value));

function tr(source, params = {}) {
  const pattern = translations[source]?.[codes.indexOf(lang)-1] ?? source;
  return pattern.replace(/\{(\w+)\}/g, (_, key) => params[key] ?? '');
}

// Cache the original text nodes once. Language changes keep game state, focus,
// open details, active costumes and scroll position intact.
const labels = [];
const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
while (walker.nextNode()) {
  const text = walker.currentNode;
  const key = text.data.trim();
  if (Object.hasOwn(translations,key)) {
    const original = text.data;
    labels.push(() => { text.data = original.replace(key, () => tr(key)); });
  }
}
for (const el of document.querySelectorAll('[aria-label],[aria-roledescription],[title],meta[name=description]')) {
  for (const attr of ['aria-label','aria-roledescription','title','content']) {
    const key = el.getAttribute(attr);
    if (key && translations[key]) labels.push(() => el.setAttribute(attr,tr(key)));
  }
}

// The Latin mastheads share the same 320-unit cap height as the Cyrillic artwork.
const glyphs = {
  P:[232,'M0 5H116Q230 5 230 109Q230 211 122 211H88V315H0ZM88 73V145H111Q144 145 144 108T111 73Z'],
  L:[183,'M0 5H89V242H183V315H0Z'],
  O:[262,'M130 0Q260 0 260 160T130 320 0 160 130 0ZM130 68C99 68 93 86 93 160S99 252 130 252 167 234 167 160 161 68 130 68Z'],
  T:[231,'M0 5H231V77H160V315H71V77H0Z'],
  I:[90,'M0 5H90V315H0Z'],
  D:[257,'M0 5H122Q255 5 255 160T122 315H0ZM90 75V245H113Q161 245 161 160T113 75Z'],
  E:[203,'M0 5H203V74H88V125H187V193H88V246H203V315H0Z'],
  F:[202,'M0 5H202V76H89V132H188V203H89V315H0Z'],
  U:[249,'M0 5H89V201Q89 249 125 249T160 201V5H249V202Q249 320 125 320T0 202Z'],
  M:[314,'M0 5H110L157 155 203 5H314V315H232V161L187 315H127L82 161V315H0Z'],
  A:[275,'M0 315L76 5H201L275 315H180L172 268H99L90 315ZM109 207H161L136 73Z'],
  R:[245,'M0 5H124Q238 5 238 105Q238 171 187 191L245 315H145L102 208H88V315H0ZM88 72V144H108Q149 144 149 108T108 72Z'],
  '!':[99,'M0 5H99L86 211H14ZM1 272a48 48 0 1 1 96 0 48 48 0 0 1-96 0Z']
};
glyphs['É'] = [203, glyphs.E[1] + 'M43 -13L102 -77H196L111 -13Z'];
const posters = Array.from(document.querySelectorAll('.letters'), svg => ({svg, original:[...svg.children]}));
function writeTitles() {
  posters.forEach(({svg, original}, i) => {
    if (lang === 'ru') {
      svg.setAttribute('viewBox','0 0 1200 320');
      svg.replaceChildren(...original);
      return;
    }
    const title = tr(i ? 'Прилив!' : 'Плюх!').toUpperCase().replace(/\s/g,'');
    let advance = 0;
    const paths = Array.from(title, letter => {
      const [width, drawing] = glyphs[letter];
      const part = document.createElementNS(svg.namespaceURI,'g');
      const path = document.createElementNS(svg.namespaceURI,'path');
      part.setAttribute('transform','translate('+advance+' 0)');
      path.setAttribute('d',drawing);
      path.setAttribute('fill-rule','evenodd');
      part.append(path);
      advance += width + 15;
      return part;
    });
    svg.setAttribute('viewBox','0 0 '+(advance-15)+' 320');
    svg.replaceChildren(...paths);
  });
}

function updatePrivacy() {
  const current = document.documentElement.dataset.game;
  document.querySelector('#privacy').href = 'https://k4now.github.io/fastblock-privacy/' + current + '/' + locales[lang] + '.html';
}
function translatePage() {
  document.documentElement.lang = lang;
  for (const update of labels) update();
  langPicker.value = lang;
  document.querySelector('.language b').textContent = lang.toUpperCase();
  writeTitles();
  updatePrivacy();
}
langPicker.addEventListener('change', () => {
  lang = langPicker.value;
  try { localStorage.setItem('fastblock.locale',lang); } catch { /* Private browsing. */ }
  const link = new URL(location.href);
  link.searchParams.set('lang',lang);
  try { history.replaceState(null,'',link); } catch { /* Some file URLs are opaque. */ }
  translatePage();
  document.dispatchEvent(new Event('localechange'));
});
document.addEventListener('gamechange',updatePrivacy);
translatePage();
