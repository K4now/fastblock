(() => {
  'use strict';

  const trial = document.querySelector('#trial');
  const grid = trial.querySelector('#grid');
  const goal = trial.querySelector('#challenge-goal');
  const feedback = trial.querySelector('#feedback');
  const moves = trial.querySelector('#moves');
  const hint = trial.querySelector('#hint');
  const arrows = trial.querySelector('.arrows');
  const directions = arrows.querySelectorAll('button[data-dir]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const names = {
    ice_block: 'Ледяная стена', hole: 'Прорубь', coral: 'Морская звезда',
    sun: 'Рыбка', mint: 'Черепашка', violet: 'Осьминог', sky: 'Китёнок',
    red: 'Пингвинёнок в красном шарфе', purple: 'Пингвинёнок в фиолетовом шарфе'
  };
  const sprites = { red: 'red-mini.webp', purple: 'purple-mini.webp', hole: 'hole.webp' };
  const keys = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  const size = window.FastPuzzle.plyuh.size;
  const delta = { left: -1, right: 1, up: -size, down: size };

  const squares = Array.from({ length: size * size }, (_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'square';
    button.dataset.cell = i;
    button.tabIndex = -1;
    return button;
  });
  grid.replaceChildren(...squares);

  let game, puzzle, state, colors;
  let selected = null;
  let drag = null;
  let dragged = false;
  let animations = [];

  let message = '';
  function announce(source) {
    message = source;
    feedback.textContent = tr(source);
  }

  function clearMarks() {
    selected = null;
    for (const square of squares) {
      square.classList.remove('selected', 'suggested');
      if (game === 'priliv') square.setAttribute('aria-pressed', 'false');
      else square.removeAttribute('aria-pressed');
    }
    for (const button of directions) button.classList.remove('suggested');
    announce('');
  }

  function render(labelsOnly = false) {
    if (!labelsOnly) moves.textContent = state.moves;
    trial.dataset.won = String(state.won);
    hint.disabled = state.won;
    for (const button of directions) button.disabled = state.won;
    squares.forEach((square, i) => {
      const tile = colors.get(i) || state.cells[i];
      const name = names[tile] || (game === 'plyuh' ? 'Лёд' : 'Пусто');
      square.setAttribute('aria-label', tr('{name}, ряд {row}, столбец {col}', {name:tr(name),row:Math.floor(i/size)+1,col:i%size+1}));
      if (labelsOnly) return;
      square.classList.remove('moving');
      square.replaceChildren();
      if (!tile) return;
      const img = new Image();
      img.src = 'assets/pieces/' + (sprites[tile] || tile + '.svg');
      img.alt = '';
      img.draggable = false;
      square.append(img);
    });
  }

  function reset(level) {
    for (const animation of animations) animation.cancel();
    animations = [];
    drag = null;
    game = level;
    puzzle = window.FastPuzzle[game];
    state = puzzle.start();
    trial.querySelector('#result').textContent = '';
    trial.dataset.level = game;
    const ice = game === 'plyuh';
    arrows.hidden = !ice;
    translateBoard(ice);
    colors = new Map();
    state.cells.forEach((tile, i) => {
      if (tile === 'chick') colors.set(i, colors.size ? 'purple' : 'red');
    });
    clearMarks();
    render();
  }

  function translateBoard(ice) {
    goal.textContent = tr(ice ? 'Отправьте обоих пингвинят в проруби за два хода. Вся стая скользит вместе.' : puzzle.goal);
    grid.setAttribute('aria-label', tr(ice
      ? 'Лёд. Двигайте пингвинят свайпом или стрелками.'
      : 'Морское поле. Стрелками выберите клетку, пробелом или вводом отметьте две соседние фишки.'));
  }
  document.addEventListener('localechange', () => {
    translateBoard(game === 'plyuh');
    render(true);
    announce(message);
  });

  function animateMove(next) {
    const travel = game === 'plyuh' ? 270 : 170;
    const images = squares.map(square => square.firstElementChild);
    for (const {from, to, sunk} of next.paths) {
      const source = squares[from];
      const target = squares[to];
      const x = target.offsetLeft - source.offsetLeft;
      const y = target.offsetTop - source.offsetTop;
      source.classList.add('moving');
      const img = images[from];
      animations.push(img.animate([
        { translate: '0px 0px' }, { translate: x + 'px ' + y + 'px' }
      ], { duration: travel, easing: 'cubic-bezier(.2,.72,.24,1)', fill: 'forwards' }));
      if (sunk) vanish(img);
    }
    // A matched piece may still live on its original square during the swap.
    for (const i of next.matches) {
      const incoming = next.paths.find(path => path.to === i);
      vanish(images[incoming ? incoming.from : i]);
    }
    function vanish(img) {
      animations.push(img.animate([
        { scale: '1' }, { scale: '1.1', offset: .24 }, { scale: '.12', opacity: 0 }
      ], { delay: travel, duration: 155, fill: 'forwards' }));
    }
    return Promise.allSettled(animations.map(animation => animation.finished));
  }

  async function move(...args) {
    if (animations.length || state.won) return;
    clearMarks();
    const before = state;
    const next = puzzle.move(before, ...args);
    if (!next.valid) {
      announce(game === 'plyuh'
        ? 'В эту сторону не сдвинуться. Попробуйте другую.'
        : 'Ряд не сложился. Попробуйте другую пару.');
      return;
    }
    if (!reduced.matches && Element.prototype.animate) {
      await animateMove(next);
      // A reset or game switch cancels the previous turn.
      if (state !== before) return;
      animations = [];
    }
    if (game === 'plyuh') {
      const old = colors;
      colors = new Map(old);
      for (const path of next.paths) colors.delete(path.from);
      for (const path of next.paths) if (!path.sunk) colors.set(path.to, old.get(path.from));
    }
    state = next;
    render();
    if (state.won) {
      announce(game === 'plyuh' ? 'Оба пингвинёнка в воде!' : 'Ряд собран!');
      trial.dispatchEvent(new CustomEvent('solved', { bubbles: true, detail:{matched:state.matches.length} }));
    } else if (next.paths.some(path => path.sunk)) {
      announce('Остался один пингвинёнок.');
    }
  }

  function pick(i) {
    if (animations.length || state.won) return;
    if (game === 'plyuh') {
      announce('Проведите по льду или нажмите стрелку.');
      return;
    }
    const first = selected;
    clearMarks();
    if (first === i) return;
    if (first !== null && (Math.abs(i - first) === size ||
          (Math.abs(i - first) === 1 && Math.floor(i / size) === Math.floor(first / size)))) {
      move(first, i);
      return;
    }
    selected = i;
    squares[i].classList.add('selected');
    squares[i].setAttribute('aria-pressed', 'true');
    announce('Выберите соседнюю фишку.');
  }

  grid.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button) return;
    dragged = false;
    if (animations.length || state.won) return;
    const square = event.target.closest('.square');
    if (!square && game !== 'plyuh') return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: Number(square?.dataset.cell) };
    (square || grid).setPointerCapture(event.pointerId);
  });
  grid.addEventListener('pointercancel', () => { drag = null; });
  grid.addEventListener('pointerup', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const from = drag.from;
    drag = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(9, squares[0].offsetWidth * .25)) return;
    dragged = true;
    const direction = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    if (game === 'plyuh') move(direction);
    else move(from, from + delta[direction]);
  });
  grid.addEventListener('click', event => {
    const square = event.target.closest('.square');
    if (square && !(dragged && event.detail)) pick(Number(square.dataset.cell));
  });

  grid.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = keys[event.key];
    const center = Math.floor(squares.length / 2);
    if (event.target === grid && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      squares[center].focus();
      pick(center);
    }
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    if (game === 'plyuh') {
      if (!event.repeat) move(direction);
      return;
    }
    const i = event.target === grid ? center : Number(event.target.dataset.cell);
    const to = i + delta[direction];
    if (Math.abs(to % size - i % size) <= 1) squares[to]?.focus();
  });
  for (const button of directions) {
    button.addEventListener('click', () => {
      if (game === 'plyuh') move(button.dataset.dir);
    });
  }
  hint.addEventListener('click', () => {
    if (animations.length || state.won) return;
    clearMarks();
    const tip = puzzle.hint(state);
    if (!tip) return;
    for (const i of [tip.from, tip.to]) squares[i].classList.add('suggested');
    if (game === 'plyuh') arrows.querySelector('[data-dir="' + tip.direction + '"]').classList.add('suggested');
    announce(tip.text);
  });
  trial.querySelector('#reset').addEventListener('click', () => reset(game));
  document.addEventListener('gamechange', event => {
    const level = event.detail?.game;
    if (level !== game && (level === 'plyuh' || level === 'priliv')) reset(level);
  });
  reset(document.documentElement.dataset.game === 'priliv' ? 'priliv' : 'plyuh');
})();
