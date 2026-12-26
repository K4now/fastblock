(() => {
  'use strict';

  const size = 5;
  const steps = { left: -1, up: -size, right: 1, down: size };

  const start = cells => ({ cells, moves: 0, won: false, valid: true, paths: [], matches: [] });
  const reject = state => ({ ...state, valid: false, paths: [], matches: [] });

  function adjacent(a, b) {
    return [a, b].every(i => Number.isInteger(i) && i >= 0 && i < size * size)
      && (Math.abs(a - b) === size ||
          (Math.abs(a - b) === 1 && Math.floor(a / size) === Math.floor(b / size)));
  }

  // «Плюх!», уровень 3. Сначала скользит тот, кто ближе к краю по ходу движения.
  function slide(state, direction) {
    if (state.won || !Object.hasOwn(steps, direction)) return reject(state);
    const step = steps[direction];
    const cells = state.cells.slice();
    const paths = [];
    const flock = cells.flatMap((cell, i) => cell === 'chick' ? [i] : []);
    if (step > 0) flock.reverse();

    for (const from of flock) {
      let to = from;
      while (adjacent(to, to + step)) {
        const next = cells[to + step];
        if (next === 'ice_block' || next === 'chick') break;
        to += step;
        if (next === 'hole') break;
      }
      if (from === to) continue;
      const sunk = cells[to] === 'hole';
      cells[from] = '';
      cells[to] = sunk ? '' : 'chick';
      paths.push({ from, to, sunk });
    }
    if (!paths.length) return reject(state);
    return { cells, moves: state.moves + 1, valid: true, won: !cells.includes('chick'), paths, matches: [] };
  }

  // Ищем кратчайший путь от текущего положения, в том числе после лишних ходов.
  function iceHint(state) {
    if (state.won) return null;
    const queue = [{ state }];
    const seen = new Set([state.cells.join(',')]);
    for (const item of queue) {
      for (const direction of Object.keys(steps)) {
        const next = slide(item.state, direction);
        if (!next.valid) continue;
        const key = next.cells.join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const first = item.first || { direction, from: next.paths[0].from, to: next.paths[0].to };
        if (next.won) {
          const label = { left: 'влево', up: 'вверх', right: 'вправо', down: 'вниз' };
          return { ...first, text: 'Проведите ' + label[first.direction] + '.' };
        }
        queue.push({ state: next, first });
      }
    }
    return null;
  }

  const plyuh = {
    size, par: 2,
    goal: 'Отправьте обоих пингвинят в проруби. Один свайп двигает всю стаю.',
    start() {
      const tiles = { '.': '', o: 'chick', O: 'hole', '#': 'ice_block' };
      return start(['.....', '.o.o.', '.....', '...##', 'OO...'].join('').split('').map(c => tiles[c]));
    },
    move: slide,
    hint: iceHint
  };

  // На исходном поле нет троек. Любая новая линия проходит через одну из двух фишек.
  function swap(state, from, to) {
    if (state.won || !adjacent(from, to) || state.cells[from] === state.cells[to]) return reject(state);
    const cells = state.cells.slice();
    [cells[from], cells[to]] = [cells[to], cells[from]];
    const removed = new Set();
    for (const center of [from, to]) {
      for (const axis of [1, size]) {
        const line = [center];
        for (const step of [axis, -axis]) {
          let i = center;
          while (adjacent(i, i + step) && cells[i + step] === cells[center]) {
            i += step;
            line.push(i);
          }
        }
        if (line.length >= 3) line.forEach(i => removed.add(i));
      }
    }
    if (!removed.size) return reject(state);
    const matches = [...removed].sort((a, b) => a - b);
    for (const i of matches) cells[i] = '';
    const paths = [{ from, to, sunk: false }, { from: to, to: from, sunk: false }];
    return { cells, moves: state.moves + 1, valid: true, won: true, paths, matches };
  }

  const priliv = {
    size, par: 1,
    goal: 'Поменяйте соседние фишки местами, чтобы собрать три в ряд.',
    start() {
      // «Прилив!», уровень 1. Строки 2–6 и столбцы 3–7 исходного поля 7×7.
      const tiles = ['coral', 'sun', 'mint', 'violet', 'sky'];
      return start(['30433', '11003', '30202', '12031', '21201'].join('').split('').map(c => tiles[c]));
    },
    move: swap,
    hint: state => state.won ? null : {
      direction: 'down', from: 7, to: 12, text: 'Сдвиньте звезду над центром на одну клетку вниз.'
    }
  };

  window.FastPuzzle = { plyuh, priliv };
})();
