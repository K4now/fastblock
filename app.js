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
    clip.src = thumbnail.querySelector('img').src.replace(/-thumb\.webp$/, '.mp4');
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
  prepareExample();
  example.play().catch(updateReplay);
}
replay.addEventListener('click', () => example.paused ? playClip() : example.pause());
for (const type of ['play','pause','ended','emptied']) example.addEventListener(type, updateReplay);

let exampleVisible = false;
let nearGuide = false;
let selectedClip = $('.rule-list:not([hidden]) details[open]').dataset.clip;
let previewPending = true;
function prepareExample() {
  const path = 'video/' + selectedClip;
  if (example.getAttribute('src') === path + '.mp4') return;
  example.poster = path + '.webp';
  example.src = path + '.mp4';
}
new IntersectionObserver(([entry]) => {
  nearGuide = entry.isIntersecting;
  if (nearGuide) prepareExample();
}, {rootMargin:'600px 0px'}).observe(example);

function showClip(rule, requested = false) {
  selectedClip = rule.dataset.clip;
  // A tap on a lower rule can scroll the video out of view and back again.
  if (requested) previewPending = true;
  if (nearGuide || requested) prepareExample();
  example.setAttribute('aria-label', rule.querySelector('summary').textContent);
  if (!reducedMotion.matches && (requested || exampleVisible)) playClip();
}
for (const rule of document.querySelectorAll('[data-clip]')) {
  rule.querySelector('summary').addEventListener('click', event => {
    if (rule.open) return;
    event.preventDefault();
    const above = example.getBoundingClientRect().top < -12;
    for (const other of rule.parentElement.children) other.open = (other === rule);
    if (above) {
      example.scrollIntoView({block: 'nearest'});
    }
    showClip(rule, true);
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
  // Respond on the first frame even over a slow connection.
  img.animate([{transform:'none'}, {transform:'translateY(3%) scale(1.05,.93)',offset:.33},
    {transform:'translateY(-3%) scale(.98,1.04)',offset:.7}, {transform:'none'}],
    {duration:280,easing:'ease-out'});
  const reset = () => {
    img.src = pose;
    delete img.dataset.moving;
  };
  motion.onerror = reset;
  motion.onload = () => {
    if (root.dataset.game !== game || reducedMotion.matches) return reset();
    const duration = game === 'plyuh' ? 1220 : 970;
    scatter(duration);
    img.src = motion.src;
    setTimeout(reset, duration);
    $('.traces g[data-scene]:not([hidden]) .pool').animate(
      [{scale:'1'}, {scale:'1.22 1.12', offset:.46}, {scale:'.84', offset:.8}, {scale:'1'}],
      {duration, easing:'ease-in-out'}
    );
  };
  motion.src = 'assets/action/' + game + '-move.webp?v=2';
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
  $('meta[name="theme-color"]').content = game === 'plyuh' ? '#87dcff' : '#ffbb61';
}

// Only the previous landscape fades. The new one is already underneath it.
function submerge(game) {
  const outgoing = $('.actor:not([hidden])');
  const frame = getComputedStyle(actor);
  const cutout = document.createElement('img');
  cutout.src = outgoing.src;
  cutout.className = 'leaving';
  cutout.alt = '';
  for (const key of ['width','height','left','top','translate','transform']) cutout.style[key] = frame[key];
  const pool = $('.traces [data-scene]:not([hidden]) .pool').getBoundingClientRect();
  const travel = pool.y + pool.height/2 - art.getBoundingClientRect().top - parseFloat(frame.top);
  const snapshot = panorama.cloneNode(true);
  snapshot.classList.remove('panning');
  snapshot.dataset.view = root.dataset.game;

  for (const old of poster.querySelectorAll('.leaving,.panorama[data-view]')) old.remove();
  art.append(cutout);
  panorama.after(snapshot);
  changeArt(game);
  snapshot.animate([{opacity:1},{opacity:0}],{duration:380,easing:'ease-in-out'})
    .onfinish = () => snapshot.remove();
  cutout.animate([
    {transform:cutout.style.transform,opacity:1},
    {transform:'translateY('+travel+'px) rotate(55deg) scale(.1)',opacity:0}
  ],{duration:220,easing:'cubic-bezier(.45,.02,.73,.68)'}).onfinish = () => cutout.remove();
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
  const word = $('.word:not([hidden])');
  word.animate([
    {transform:'translateY(28%) rotate('+(direction*6)+'deg) skewX(-5deg)',opacity:0},
    {transform:'translateY(-3%) rotate(-5deg) skewX(-5deg)',opacity:1,offset:.71},
    {transform:'rotate(-4deg) skewX(-5deg)',opacity:1}
  ],timing);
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
const panorama = $('.panorama');
const visibility = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('resting',!entry.isIntersecting);
});
visibility.observe(poster);
visibility.observe($('.shoal'));

// Keep pointer motion local to the moving layers. Batch input and stop at rest.
const hover = matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)');
const layers = [
  ['.sun',.4,0],['.clouds',1,1],['.horizon',-.43,0],['.shore',-1.6,-.35],
  ['.sprite',1,1],['.word',-.5,-.4],['.drift',1.55,1.55],['.floe',1.9,1.9],['.spark',.86,.86]
].flatMap(([selector,x,y]) => [...poster.querySelectorAll(selector)].map(el => ({el,x,y})));
let tx = 0, ty = 0, px = 0, py = 0, tiltFrame;
function tilt() {
  tiltFrame = null;
  const resting = !hover.matches || poster.classList.contains('resting') || document.querySelector('dialog[open]');
  if (resting) tx = ty = 0;
  const done = resting || Math.abs(tx-px) + Math.abs(ty-py) < .1;
  px = done ? tx : px + (tx-px)*.21;
  py = done ? ty : py + (ty-py)*.21;
  for (const layer of layers) {
    layer.el.style.translate = !px && !py ? '' : (px*layer.x).toFixed(2)+'px '+(py*layer.y).toFixed(2)+'px';
  }
  if (!done) tiltFrame = requestAnimationFrame(tilt);
  else panorama.classList.remove('panning');
}
function aim(x,y) {
  tx=x; ty=y;
  if (!tiltFrame) {
    panorama.classList.add('panning');
    tiltFrame = requestAnimationFrame(tilt);
  }
}
poster.addEventListener('pointermove', event => {
  if (!hover.matches || event.pointerType !== 'mouse') return;
  aim((event.clientX / innerWidth - .5) * 18, (event.clientY / innerHeight - .5) * 12);
});
poster.addEventListener('pointerleave', () => { if (tx || ty) aim(0,0); });
hover.addEventListener('change', () => aim(0,0));

// Preview one move the first time the board is visible.
example.addEventListener('playing', () => { previewPending = false; });
const observer = new IntersectionObserver(([entry]) => {
  exampleVisible = entry.intersectionRatio >= .4;
  if (!exampleVisible) {
    example.pause();
  } else if (previewPending && !document.querySelector('dialog[open]')) {
    if (!reducedMotion.matches && example.paused && !example.currentTime) playClip();
  }
}, {threshold: [.4]});
observer.observe(example);
