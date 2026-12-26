'use strict';

const $ = selector => document.querySelector(selector);
const games = {plyuh: 'Плюх!', priliv: 'Прилив!'};
const menu = $('.menu');
const media = $('#media');
const screenHost = $('#screen');
const example = $('#example');
const replay = $('#replay');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  setMenu(open);
  if (open) $('#links button').focus({preventScroll: true});
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.mast')) setMenu(false);
});

function launch(game, isTrailer) {
  const title = tr(isTrailer ? 'Трейлер · {game}' : 'Игра · {game}', {game:tr(games[game])});
  const player = document.createElement(isTrailer ? 'video' : 'iframe');
  media.setAttribute('aria-label', title);
  player.title = title;
  if (isTrailer) {
    player.src = 'video/' + game + '.mp4';
    player.playsInline = true;
    player.controls = true;
    if (lang !== 'ru') {
      const track = player.addTextTrack('subtitles',langPicker.selectedOptions[0].text,lang);
      track.mode = 'showing';
      for (const [from,to,lines] of captions[game]) {
        const cue = new VTTCue(from,to,lines[lang]);
        cue.line = 81;
        cue.snapToLines = false;
        track.addCue(cue);
      }
    }
  } else {
    player.src = 'play/index.html?game=' + game + '&lang=' + lang;
    player.allow = 'autoplay; fullscreen';
  }
  screenHost.replaceChildren(player);
  media.showModal();
  if (isTrailer) player.play().catch(() => { /* Controls remain available. */ });
}
media.addEventListener('close', () => {
  const video = screenHost.querySelector('video');
  if (video) video.pause();
  screenHost.replaceChildren();
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.dismiss').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
document.addEventListener('click', event => {
  if (event.target.closest('.store, #try, .prize')) example.pause();
  const target = event.target.closest('[data-play], [data-trailer], [data-download]');
  if (!target) return;
  example.pause();
  if (target.closest('#links') && menu.offsetWidth) menu.focus({preventScroll:true});
  if (target.hasAttribute('data-download')) $('#download-dialog').showModal();
  else launch(target.dataset.play || target.dataset.trailer, !!target.dataset.trailer);
});

// Show a short, silent move in the thumbnail only while it is being explored.
for (const trailer of document.querySelectorAll('[data-trailer]')) {
  const thumbnail = trailer.querySelector('.preview');
  function previewMove() {
    if (reducedMotion.matches || thumbnail.querySelector('video')) return;
    const clip = document.createElement('video');
    clip.muted = true;
    clip.playsInline = true;
    clip.src = thumbnail.querySelector('img').src.replace(/\.webp$/, '.mp4');
    clip.onplaying = () => clip.classList.add('ready');
    thumbnail.prepend(clip);
    clip.play().catch(() => clip.remove());
  }
  function clearMove() {
    const clip = thumbnail.querySelector('video');
    if (!clip) return;
    clip.pause();
    clip.remove();
  }
  trailer.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') previewMove();
  });
  trailer.addEventListener('focus', () => { if (trailer.matches(':focus-visible')) previewMove(); });
  for (const type of ['pointerleave', 'blur', 'click']) trailer.addEventListener(type, clearMove);
}

function updateReplay() {
  const icon = example.ended ? 'again' : example.paused ? 'play' : 'pause';
  const labels = {again: 'Повторить ход', play: 'Показать ход', pause: 'Приостановить показ'};
  replay.querySelector('use').setAttribute('href', '#' + icon);
  replay.setAttribute('aria-label', tr(labels[icon]));
}
function playClip() {
  example.play().catch(updateReplay);
}
replay.addEventListener('click', () => example.paused ? playClip() : example.pause());
for (const type of ['play','pause','ended','emptied']) example.addEventListener(type, updateReplay);

function showClip(rule) {
  const path = 'video/' + rule.dataset.clip;
  example.poster = path + '.webp';
  example.src = path + '.mp4';
  example.setAttribute('aria-label', rule.querySelector('summary').textContent);
  const rect = example.getBoundingClientRect();
  if (!reducedMotion.matches && rect.top < innerHeight && rect.bottom > 0) playClip();
}
for (const rule of document.querySelectorAll('[data-clip]')) {
  rule.querySelector('summary').addEventListener('click', event => {
    if (rule.open) return;
    event.preventDefault();
    for (const other of rule.parentElement.children) other.open = (other === rule);
    if (example.getBoundingClientRect().top < -12) {
      example.scrollIntoView({block: 'nearest'});
    }
    showClip(rule);
  });
}
document.addEventListener('localechange', () => {
  const game = root.dataset.game;
  $('#current-game').textContent = tr(games[game]);
  actor.setAttribute('aria-label', tr(game === 'plyuh' ? 'Подбросить пингвинёнка' : 'Поиграть с китёнком'));
  example.setAttribute('aria-label', $('.rule-list:not([hidden]) details[open] summary')?.textContent || tr('Как играть'));
  updateReplay();
});
const stage = $('.stage');
const actor = $('.performer');
const root = document.documentElement;
const sceneItems = document.querySelectorAll('[data-scene]');
const navItems = document.querySelectorAll('[data-select],[data-guide]');
const demoButtons = document.querySelectorAll('[data-play]');
let slideStart;

// Keep the tap target still while the penguin arrives.
if (!reducedMotion.matches) {
  $('.actor').animate([
    {transform:'translateY(12%) rotate(9deg)'},
    {transform:'translateY(-3%) rotate(-2deg)',offset:.66},
    {transform:'none'}
  ], {duration:650, easing:'cubic-bezier(.2,.8,.4,1)'});
}

function perform() {
  const img = $('.actor:not([hidden])');
  if (reducedMotion.matches || img.dataset.moving) return;
  const game = img.dataset.scene;
  const pose = img.src;
  const motion = new Image();
  img.dataset.moving = 'true';
  const reset = () => {
    img.src = pose;
    delete img.dataset.moving;
  };
  motion.onerror = reset;
  motion.onload = () => {
    if (root.dataset.game !== game || reducedMotion.matches) return reset();
    img.src = motion.src;
    const duration = game === 'plyuh' ? 1220 : 970;
    setTimeout(reset, duration);
    scatter(duration);
    $('.traces g[data-scene]:not([hidden]) .pool').animate(
      [{scale:'1'}, {scale:'1.22 1.12', offset:.46}, {scale:'.84', offset:.8}, {scale:'1'}],
      {duration, easing:'ease-in-out'}
    );
  };
  motion.src = 'assets/action/' + game + '-move.webp';
}

function scatter(duration) {
  const active = $('.pieces:not([hidden])');
  const distance = Math.min(stage.clientWidth * .065, stage.clientHeight * .11);
  const vectors = [[-.78, -.57, -22], [.75, -.86, 28], [.25, -1.2, 65]];
  [...active.children].forEach((piece, index) => {
    const [x,y,angle] = vectors[index];
    piece.animate([
      {transform:'none'},
      {transform:'translate(' + x*distance + 'px,' + y*distance + 'px) rotate(' + angle + 'deg) scale(1.13)', offset:.45},
      {transform:'none'}
    ], {duration:duration*.8, delay:duration*.06*index, easing:'cubic-bezier(.15,.55,.3,1)'});
  });
}

function changeArt(game) {
  root.dataset.game = game;
  $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--sky').trim();
  for (const part of sceneItems) part.toggleAttribute('hidden', part.dataset.scene !== game);
  for (const item of navItems) {
    item.setAttribute('aria-pressed', String((item.dataset.guide || item.dataset.select) === game));
  }
  $('#current-game').textContent = tr(games[game]);
  actor.setAttribute('aria-label', tr(game === 'plyuh' ? 'Подбросить пингвинёнка' : 'Поиграть с китёнком'));
  $('#try').href = $('.game:not([hidden]) .store').href;
  $('.prize').href = $('#try').href;
  for (const button of demoButtons) button.dataset.play = game;
  for (const group of document.querySelectorAll('[data-rules]')) {
    group.hidden = group.dataset.rules !== game;
    if (!group.hidden) {
      const current = group.querySelector('[open]') || group.firstElementChild;
      current.open = true;
      showClip(current);
    }
  }
  document.dispatchEvent(new CustomEvent('gamechange', {detail:{game}}));
}

// Drop the old character through the hole. The next paper colour spreads
// out from the same point while the controls stay live.
function submerge(game) {
  for (const old of document.querySelectorAll('.leaving,.wash')) old.remove();
  const outgoing = $('.actor:not([hidden])');
  const frame = getComputedStyle(actor);
  const cutout = document.createElement('img');
  cutout.src = outgoing.src;
  cutout.className = 'leaving';
  cutout.alt = '';
  for (const key of ['width','height','left','top','translate','transform']) cutout.style[key] = frame[key];
  cutout.style.filter = getComputedStyle(outgoing).filter;
  art.append(cutout);
  const pool = $('.traces [data-scene]:not([hidden]) .pool').getBoundingClientRect();
  const bounds = poster.getBoundingClientRect();
  const poolY = pool.y + pool.height/2;
  const target = poolY - art.getBoundingClientRect().top;
  const surface = document.createElement('div');
  surface.className = 'wash';
  surface.style.backgroundColor = getComputedStyle(poster).backgroundColor;
  const view = $('.panorama');
  const snapshot = view.cloneNode(true);
  for (const name of ['--sky','--mist','--sun','--peak','--surface','--mid','--depth']) {
    snapshot.style.setProperty(name, getComputedStyle(view).getPropertyValue(name));
  }
  snapshot.lastElementChild.style.backgroundImage = getComputedStyle(view.lastElementChild).backgroundImage;
  surface.append(snapshot);
  poster.append(surface);
  changeArt(game);
  const wash = document.createElement('div');
  wash.className = 'wash';
  wash.style.backgroundColor = getComputedStyle(poster).backgroundColor;
  wash.append($('.panorama').cloneNode(true));
  poster.append(wash);
  const center = ' at 50% ' + (poolY - bounds.y) + 'px)';
  const wipe = wash.animate([
    {clipPath:'ellipse(0% 0%' + center},
    {clipPath:'ellipse(18% 6%' + center,offset:.24},
    {clipPath:'ellipse(115% 140%' + center}
  ],{duration:630,easing:'cubic-bezier(.58,.13,.22,1)',fill:'forwards'});
  wipe.onfinish = () => { surface.remove(); wash.remove(); };
  cutout.animate([
    {top:cutout.style.top, scale:1, rotate:'0deg'},
    {top:target+'px', scale:.1, rotate:'55deg',opacity:0}
  ],{duration:220,easing:'cubic-bezier(.45,.02,.73,.68)',fill:'forwards'}).onfinish = () => cutout.remove();
}

function selectGame(game, direction = 1, fromGuide = false) {
  if (game === root.dataset.game) return;
  if (fromGuide || reducedMotion.matches) changeArt(game);
  else submerge(game);
  if (reducedMotion.matches) return;
  const timing = {duration:420, easing:'cubic-bezier(.18,.84,.27,1)'};
  if (fromGuide) {
    $('.rules').animate([{opacity:0,translate:'0 14px'},{opacity:1,translate:'0 0'}],timing);
    return;
  }
  const glyphs = [...document.querySelectorAll('.word:not([hidden]) .letters path')];
  if (direction === -1) glyphs.reverse();
  glyphs.forEach((path,index) => {
    path.animate([
      {transform:'translateY(45%) rotate(' + (direction*7) + 'deg)',opacity:0},
      {transform:'translateY(-3%) rotate(-1deg)',opacity:1,offset:.71},
      {transform:'none',opacity:1}
    ], {...timing,delay:index*30,fill:'backwards'});
  });
  $('.actor:not([hidden])').animate([
    {transform:'translateY(38%) rotate(' + (direction*32) + 'deg) scale(.13)',opacity:0},
    {transform:'translateY(-5%) rotate(-4deg) scale(1.05)',opacity:1,offset:.72},
    {transform:'none',opacity:1}
  ],{...timing,duration:470,delay:220,fill:'backwards'});
  $('.traces').animate([{opacity:.66},{opacity:1}],timing);
  const pieces = $('.pieces:not([hidden])');
  [...pieces.children].forEach((piece,index) => {
    piece.animate([
      {transform:'scale(.14) rotate(' + direction*80 + 'deg)',opacity:0},
      {transform:'scale(1.1) rotate(-5deg)',opacity:1,offset:.7},
      {transform:'none',opacity:1}
    ], {...timing,delay:100 + index*65,fill:'backwards'});
  });
  $('.game:not([hidden])').animate([{opacity:.15},{opacity:1}],timing);
}
function advance(direction) {
  selectGame(root.dataset.game === 'plyuh' ? 'priliv' : 'plyuh', direction);
}
for (const tab of navItems) {
  tab.addEventListener('click', () => {
    const id = tab.dataset.select || tab.dataset.guide;
    selectGame(id, id === 'plyuh' ? -1 : 1, !!tab.dataset.guide);
  });
}
$('.next').addEventListener('click', () => advance(1));
$('.prev').addEventListener('click', () => advance(-1));
actor.addEventListener('click', event => {
  if (!event.detail || !actor.hasAttribute('data-dragged')) perform();
});
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.target.closest('.deep,select') || document.querySelector('dialog[open]') || $('#games').getBoundingClientRect().bottom < innerHeight*.55 ||
      event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    advance(event.key === 'ArrowLeft' ? -1 : 1);
  }
});
stage.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button || event.target.closest('.change')) return;
  slideStart = {x:event.clientX, y:event.clientY};
  actor.removeAttribute('data-dragged');
  (event.target.closest('.performer,.piece') || stage).setPointerCapture(event.pointerId);
});
stage.addEventListener('pointerup', event => {
  if (!slideStart || !event.isPrimary) return;
  const dx = event.clientX - slideStart.x;
  const dy = event.clientY - slideStart.y;
  slideStart = null;
  if (Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy)*1.3) {
    actor.setAttribute('data-dragged','');
    advance(dx < 0 ? 1 : -1);
  }
});
stage.addEventListener('pointercancel', () => { slideStart = null; });
const poster = $('.cover');
const art = $('.hero-art');
function tilt(x,y) {
  poster.style.setProperty('--dx', x.toFixed(2) + 'px');
  poster.style.setProperty('--dy', y.toFixed(2) + 'px');
  art.style.setProperty('--x', x.toFixed(2) + 'px');
  art.style.setProperty('--y', y.toFixed(2) + 'px');
}
poster.addEventListener('pointermove', event => {
  if (reducedMotion.matches || event.pointerType !== 'mouse') return;
  tilt((event.clientX / innerWidth - .5) * 18, (event.clientY / innerHeight - .5) * 12);
});
poster.addEventListener('pointerleave', () => tilt(0,0));

// Preview one move the first time the board is visible.
let previewed = false;
const observer = new IntersectionObserver(([entry]) => {
  if (entry.intersectionRatio < .4) {
    example.pause();
  } else if (!previewed && !document.querySelector('dialog[open]')) {
    previewed = true;
    if (!reducedMotion.matches && !example.currentTime) playClip();
  }
}, {threshold: [.4]});
observer.observe(example);
