(() => {
  'use strict';
  const open = $('.album');
  const book = $('#book');
  const pieces = [...document.querySelectorAll('.piece')];
  const hints = [
    'Покормите пингвинёнка рыбкой.', 'Подбросьте льдинку.', 'Поймайте звезду.',
    'Позовите черепашку.', 'Позовите осьминога.', 'Позовите рыбку.'
  ];
  const sheet = $('.sheet');
  const key = 'fastblock.stickers.v1';
  const seen = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(key) || '[]')) {
      if (pieces[id] && Number.isInteger(id)) seen.add(id);
    }
  } catch { /* The album also works without storage. */ }

  function locate(i) {
    const target = pieces[i];
    book.close();
    selectGame(target.parentElement.dataset.scene);
    target.focus({preventScroll:true});
    poster.scrollIntoView();
    if (reducedMotion.matches) return;
    target.querySelector('img').animate([
      {transform:'scale(1)'},{transform:'scale(1.32) rotate(12deg)'},
      {transform:'scale(1.2) rotate(-8deg)'},{transform:'scale(1)'}
    ],{duration:680,delay:510,iterations:2});
  }
  const slots = pieces.map((piece,i) => {
    const slot = document.createElement('button');
    slot.append(piece.querySelector('img').cloneNode());
    slot.addEventListener('click', () => locate(i));
    sheet.append(slot);
    return slot;
  });
  function updateBook() {
    const n = seen.size;
    const complete = n === pieces.length;
    const count = tr('Собрано {n} из 6',{n});
    open.querySelector('span').textContent = n + '/6';
    open.setAttribute('aria-label', tr('Открыть коллекцию') + '. ' + count);
    open.title = tr('Наклейки') + ' · ' + count;
    open.classList.toggle('full',complete);
    $('#book-count').textContent = count;
    $('#book-tip').textContent = tr(complete ? 'Вся коллекция ваша!' : 'Загляните на обе афиши и нажимайте на спрятанные там наклейки.');
    $('#find-sticker').hidden = complete;
    $('#pack').hidden = !complete;
    slots.forEach((slot,i) => {
      slot.classList.toggle('got',seen.has(i));
      slot.disabled = seen.has(i);
      slot.title = tr(hints[i]);
      slot.setAttribute('aria-label',slot.title);
    });
  }
  function showBook() {
    book.showModal();
    if (reducedMotion.matches) return;
    book.animate([{transform:'scale(.72) rotate(-6deg)'},{transform:'none'}],
      {duration:360,easing:'cubic-bezier(.15,1.3,.52,1)'});
    slots.forEach((slot,i) => slot.firstChild.animate([
      {transform:'translateY(25%) scale(.6)',opacity:.2},{transform:'none',opacity:1}
    ],{duration:330,delay:i*40,fill:'backwards',easing:'cubic-bezier(.2,1.45,.49,1)'}));
  }
  function collect(piece,i) {
    if (seen.has(i)) return;
    seen.add(i);
    try { localStorage.setItem(key,JSON.stringify([...seen])); } catch {}
    updateBook();
    $('#found').textContent = $('#book-count').textContent;
    if (reducedMotion.matches) return;
    const from = piece.getBoundingClientRect();
    const dest = open.getBoundingClientRect();
    const token = piece.firstChild.cloneNode();
    token.className = 'flying';
    const x = dest.left + 12 - (from.left + from.width/2);
    const y = dest.top + dest.height/2 - (from.top + from.height/2);
    Object.assign(token.style,{left:from.left+'px', top:from.top+'px', width:from.width+'px',height:from.height+'px'});
    document.body.append(token);
    token.animate([
      {transform:'scale(.9)',opacity:.8},
      {transform:'translate('+x*.32+'px,'+(y*.55-44)+'px) scale(.8) rotate(-18deg)',offset:.42},
      {transform:'translate('+x+'px,'+y+'px) scale(.2) rotate(25deg)',opacity:.2}
    ],{duration:660,easing:'cubic-bezier(.32,.08,.28,.96)'}).onfinish = () => {
      token.remove();
      open.animate([{transform:'scale(1)'},{transform:'scale(1.35) rotate(-8deg)'},{transform:'scale(1)'}],{duration:370});
    };
  }
  pieces.forEach((piece,i) => piece.addEventListener('click',event => {
    if (!event.detail || !actor.hasAttribute('data-dragged')) collect(piece,i);
  }));
  open.addEventListener('click',showBook);
  $('#find-sticker').addEventListener('click',() => locate(pieces.findIndex((_,i) => !seen.has(i))));
  document.addEventListener('localechange',() => {
    updateBook();
    $('#found').textContent = '';
  });
  updateBook();

  // Short-lived rings form a wake when the pointer skims the water.
  let previous = 0;
  function ripple(event) {
    if (reducedMotion.matches || event.target.closest('button,a,select')) return;
    const now = performance.now();
    if (now - previous < 92) return;
    const rect = poster.getBoundingClientRect();
    if ((event.clientY-rect.y)/rect.height < .58) return;
    previous = now;
    const ring = document.createElement('i');
    ring.className = 'ripple';
    ring.style.left = event.clientX-rect.x+'px';
    ring.style.top = event.clientY-rect.y+'px';
    poster.append(ring);
    ring.animate([{transform:'scale(.1)',opacity:1},{transform:'scale(1)',opacity:0}],
      {duration:770,easing:'ease-out'}).onfinish = () => ring.remove();
  }
  poster.addEventListener('pointermove',ripple);
  poster.addEventListener('pointerdown',ripple);
  const reef = $('.reef');
  let frame;
  function depth() {
    frame = null;
    if (reducedMotion.matches) return;
    const box = reef.getBoundingClientRect();
    if (box.top > innerHeight || box.bottom < 0) return;
    const progress = (innerHeight - box.top)/(innerHeight + box.height) - .5;
    reef.style.setProperty('--swim', (progress * 24).toFixed(2)+'vw');
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(depth);
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  schedule();
})();
