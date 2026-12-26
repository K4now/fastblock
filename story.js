(() => {
  'use strict';
  const sound = $('.sound');
  const bank = new Map();
  function cue(name) {
    if (sound.getAttribute('aria-pressed') !== 'true') return;
    if (!bank.has(name)) bank.set(name, new Audio('assets/sounds/' + name + '.wav'));
    const player = bank.get(name);
    player.currentTime = 0;
    player.volume = name === 'sink' ? .34 : .54;
    player.play().catch(() => {});
  }
  sound.addEventListener('click', () => {
    const on = sound.getAttribute('aria-pressed') === 'false';
    sound.setAttribute('aria-pressed', String(on));
    sound.title = tr(on ? 'Выключить звуки' : 'Включить звуки');
    if (on) cue('chirp');
    else for (const clip of bank.values()) clip.pause();
  });
  $('.performer').addEventListener('click', () => {
    if (!actor.hasAttribute('data-dragged')) cue(root.dataset.game === 'plyuh' ? 'chirp' : 'sink');
  });
  for (const piece of document.querySelectorAll('.piece')) {
    piece.addEventListener('click', event => {
      if (event.detail && actor.hasAttribute('data-dragged')) return;
      const feed = piece.classList.contains('drift') && root.dataset.game === 'plyuh';
      cue(feed ? 'chirp' : 'hit');
      if (reducedMotion.matches) return;
      const pic = piece.querySelector('img');
      if (feed) {
        const from = piece.getBoundingClientRect();
        const to = actor.getBoundingClientRect();
        const x = to.left + to.width * .5 - from.left - from.width/2;
        const y = to.top + to.height * .45 - from.top - from.height/2;
        // The fish is already tilted on the page. Rotate the path back to page coordinates.
        const travel = 'rotate(24deg) translate(' + x + 'px,' + y + 'px)';
        const flight = pic.animate([
          {transform:'none'},
          {transform:'rotate(24deg) translate(' + x*.58 + 'px,' + (y-actor.clientHeight*.2) + 'px) rotate(12deg)',offset:.28},
          {transform:travel+' scale(.05)', opacity:0,offset:.49},
          {transform:'scale(0)',opacity:0,offset:.65},
          {transform:'scale(1.1)',opacity:1,offset:.94},
          {transform:'none'}
        ], {duration:1050, easing:'ease-in-out'});
        setTimeout(() => {
          if (!piece.parentElement.hidden && flight.playState==='running') perform();
        },470);
      } else {
        pic.animate([
          {transform:'none'},
          {transform:'translateY(-42%) rotate(-22deg) scale(1.16)', offset:.32},
          {transform:'translateY(12%) rotate(9deg) scale(1.1,.88)', offset:.68},
          {transform:'none'}
        ], {duration:640,easing:'ease-in-out'});
        perform();
      }
    });
  }

  // One short strip follows the reader instead of running an endless ticker.
  const roll = $('.roll');
  const updateStrip = () => {
    const segment = roll.querySelector('[data-scene]:not([hidden])');
    for (const copy of roll.querySelectorAll('.repeat')) copy.remove();
    for (let i=0; i<3; i++) {
      const copy = segment.cloneNode(true);
      copy.removeAttribute('data-scene');
      copy.className = 'repeat';
      roll.append(copy);
    }
  };
  updateStrip();

  const trial = $('#trial');
  const grid = $('#grid');
  function confetti() {
    if (reducedMotion.matches) return;
    const mat = $('.playmat');
    const size = mat.offsetWidth;
    const colors = ['#fa4928','#ffe478','#415afa','#77eada','#fff'];
    for (let i=0;i<32;i++) {
      const bit = document.createElement('span');
      bit.className = 'confetti';
      bit.ariaHidden = 'true';
      bit.style.background = colors[i%colors.length];
      const angle = Math.PI * 2 * i/32;
      const speed = (.65+Math.random()*.49)*size;
      const x = Math.cos(angle)*speed;
      const y = Math.sin(angle)*speed*.82;
      mat.append(bit);
      const frames = Array.from({length:13},(_,index) => {
        const t = index/12;
        const tx = x * (2*t - t*t), ty = y * (2*t - t*t) + size*(t*t*.92 - .67*t);
        return {transform:'translate(' + tx + 'px,' + ty + 'px) rotate(' + (t*620+i*37) + 'deg)',opacity:Math.min(1,(1-t)*4)};
      });
      const burst = bit.animate(frames,{duration:800+Math.random()*490});
      burst.onfinish = () => bit.remove();
    }
  }
  let matched = 0;
  function showResult() {
    const n = Number($('#moves').textContent);
    $('#result').textContent = root.dataset.game === 'priliv'
      ? tr(matched === 4 ? 'Четыре в ряд за один ход' : 'Три в ряд за один ход')
      : tr(n === 2 ? 'За два хода. Короче некуда!' : 'Ходов — {n}. Попробуйте за два.', {n});
  }
  trial.addEventListener('solved', event => {
    matched = event.detail.matched;
    showResult();
    if (trial.contains(document.activeElement)) $('#another').focus({preventScroll:true});
    grid.inert = true;
    confetti();
    cue('sink');
  });
  $('#another').addEventListener('click', () => {
    selectGame(root.dataset.game === 'plyuh' ? 'priliv' : 'plyuh',1,true);
    grid.focus({preventScroll:true});
  });
  $('#reset').addEventListener('click', () => { grid.inert=false; cue('hit'); });
  $('#hint').addEventListener('click', () => cue('chirp'));
  new MutationObserver(() => {
    if (trial.dataset.won !== 'true' && Number($('#moves').textContent)) cue('roll');
  }).observe($('#moves'), { childList:true });
  document.addEventListener('gamechange', () => {
    updateStrip();
    grid.inert = false;
    cue('sink');
  });

  // The cast can be browsed with a tap, swipe or arrow keys.
  const cast = [...document.querySelectorAll('.cast')];
  const row = $('.lineup');
  let active = 0;
  let outfit = 0;
  let start;
  let suppressClick = false;
  const outfits = [
    ['captain','Капитанская фуражка открывается за 60 звёзд. Что ещё есть в гардеробе?'],
    ['pirate','За 100 звёзд китёнок получает пиратскую шляпу и повязку на глаз.'],
    ['wizard','Соберите 210 звёзд, и китёнок примерит шляпу чародея.'],
    ['crown','За 270 звёзд в гардеробе появится корона. Теперь у Клешни есть соперник.']
  ];
  document.addEventListener('localechange', () => {
    updateStrip();
    if (trial.dataset.won === 'true') showResult();
    sound.title = tr(sound.getAttribute('aria-pressed') === 'true' ? 'Выключить звуки' : 'Включить звуки');
    $('#costume').textContent = tr(outfits[outfit][1]);
  });
  const poses = {flock:'flock-smile', crab:'crab-claws', king:'king-hit'};
  function react(member) {
    const who = member.dataset.who;
    const pic = member.querySelector('img');
    cue({flock:'chirp',crab:'snap',king:'snap',whale:'sink'}[who]);
    if (who === 'whale') {
      outfit = (outfit+1)%outfits.length;
      pic.src = 'assets/cast/' + outfits[outfit][0] + '.webp';
      $('#costume').textContent = tr(outfits[outfit][1]);
    } else {
      if (pic.dataset.busy) return;
      pic.dataset.busy = '1';
      const original = pic.src;
      pic.src = 'assets/cast/' + poses[who] + '.webp';
      setTimeout(() => { pic.src=original; delete pic.dataset.busy; },850);
    }
    if (reducedMotion.matches) return;
    const big = who === 'flock' || who === 'whale';
    const frames = big
      ? ['none','translateY(4%) scale(1.05,.94)','translateY(-13%) rotate(4deg)','translateY(2%) scale(1.02,.97)','none']
      : ['none','rotate(-8deg) scale(1.05)','rotate(5deg)','rotate(-3deg)','none'];
    pic.animate(frames.map(transform=>({transform})), {duration:big?610:400, easing:'ease-out'});
  }
  function show(index) {
    // Resize once. Move the four panels from their previous bounds on the compositor.
    const before = !reducedMotion.matches && cast.map(card => card.getBoundingClientRect());
    active=(index + cast.length) % cast.length;
    cast.forEach((card,i) => {
      card.querySelector('h3 button').setAttribute('aria-expanded', String(i===active));
      card.querySelector('.bio').inert = i!==active;
    });
    if (before) {
      for (const card of cast) card.getAnimations().forEach(animation => animation.cancel());
      const after = cast.map(card => card.getBoundingClientRect());
      cast.forEach((card,i) => {
        const a = before[i], b = after[i];
        const from = 'translate('+(a.x-b.x)+'px,'+(a.y-b.y)+'px) scale('+(a.width/b.width)+','+(a.height/b.height)+')';
        const timing = {duration:380,easing:'cubic-bezier(.25,.78,.28,1)'};
        card.animate([{transform:from},{transform:'none'}],timing);
        if (Math.abs(a.width-b.width) > 1 || Math.abs(a.height-b.height) > 1) {
          for (const child of card.querySelectorAll('h3,.portrait')) {
            child.animate([{opacity:0},{opacity:1}],{duration:200,delay:125,fill:'backwards'});
          }
        }
      });
    }
    cue('roll');
  }
  cast.forEach((card,i) => {
    card.querySelector('h3 button').addEventListener('click', e => {
      if (e.detail && suppressClick) return;
      if (active===i) react(card);
      else show(i);
    });
    card.querySelector('.react').addEventListener('click', () => react(card));
  });
  $('.back').addEventListener('click', () => show(active-1));
  $('.forth').addEventListener('click', () => show(active+1));
  $('.crew').addEventListener('keydown', event => {
    if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    show(active+(event.key==='ArrowLeft'?-1:1));
    cast[active].querySelector('h3 button').focus({preventScroll:true});
  });
  row.addEventListener('pointerdown', event => {
    suppressClick=false;
    if (event.button || !event.isPrimary || event.target.closest('.react')) return;
    start={x:event.clientX,y:event.clientY};
    event.target.setPointerCapture(event.pointerId);
  });
  row.addEventListener('pointercancel', () => { start=null; });
  row.addEventListener('pointerup', event => {
    if (!start) return;
    const dx = event.clientX-start.x, dy=event.clientY-start.y;
    start=null;
    if (Math.abs(dx)>44 && Math.abs(dx)>Math.abs(dy)*1.3) {
      suppressClick=true;
      show(active+(dx<0?1:-1));
    }
  });

  const signature = $('.endmark span');
  signature.replaceChildren(...Array.from(signature.textContent, letter => {
    const glyph = document.createElement('i');
    glyph.textContent=letter;
    return glyph;
  }));
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      reveal.unobserve(el);
      if (reducedMotion.matches) continue;
      const lift = el.classList.contains('puzzle') ? 45 : 24;
      el.animate([{translate:'0 '+lift+'px',opacity:.42},{translate:'0 0',opacity:1}],
        {duration:520, easing:'cubic-bezier(.15,.83,.3,1)'});
    }
  },{threshold:.08});
  for(const el of document.querySelectorAll('.task,.puzzle,.crew-head,.lineup,.guide .board,.guide .rules,#faq h2,.faq-list')) reveal.observe(el);
})();
