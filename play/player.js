'use strict';

const labels = {
  ru: {
    plyuh: 'Плюх!', priliv: 'Прилив!',
    loading: name => 'Загружаем «' + name + '»…',
    ice: 'Направляйте пингвинят в проруби свайпом или стрелками.',
    sea: 'Меняйте соседние фишки местами, чтобы собрать три в ряд.',
    retry: 'Повторить',
    update: 'Обновите браузер, чтобы запустить игру.',
    webgl: 'Для игры нужен WebGL 2. Проверьте, включено ли аппаратное ускорение в браузере.',
    failed: 'Игра не загрузилась. Попробуйте открыть её ещё раз.'
  },
  en: {
    plyuh: 'Plop!', priliv: 'Tide!',
    loading: name => 'Loading ' + name,
    ice: 'Swipe or use the arrow keys to guide the penguins into the holes in the ice.',
    sea: 'Swap adjacent pieces to match three in a row.',
    retry: 'Try again',
    update: 'Update your browser to play.',
    webgl: 'This game needs WebGL 2. Check that hardware acceleration is on in your browser.',
    failed: 'The game couldn’t load. Please try again.'
  },
  es: {
    plyuh: 'Plop!', priliv: 'Marea!',
    loading: name => 'Cargando ' + name,
    ice: 'Desliza el dedo o usa las flechas para guiar a los pingüinos hasta los agujeros del hielo.',
    sea: 'Intercambia fichas adyacentes para alinear tres iguales.',
    retry: 'Reintentar',
    update: 'Actualiza el navegador para jugar.',
    webgl: 'Este juego necesita WebGL 2. Comprueba que la aceleración de hardware esté activada en el navegador.',
    failed: 'No se pudo cargar el juego. Vuelve a intentarlo.'
  },
  pt: {
    plyuh: 'Plop!', priliv: 'Maré!',
    loading: name => 'Carregando ' + name,
    ice: 'Deslize o dedo ou use as setas para guiar os pinguins até os buracos no gelo.',
    sea: 'Troque peças vizinhas de lugar para alinhar três iguais.',
    retry: 'Tentar de novo',
    update: 'Atualize o navegador para jogar.',
    webgl: 'Este jogo precisa do WebGL 2. Verifique se a aceleração de hardware está ativada no navegador.',
    failed: 'Não foi possível carregar o jogo. Tente novamente.'
  },
  de: {
    plyuh: 'Plop!', priliv: 'Flut!',
    loading: name => '„' + name + '“ wird geladen…',
    ice: 'Lenke die Pinguine durch Wischen oder mit den Pfeiltasten in die Eislöcher.',
    sea: 'Tausche benachbarte Spielsteine, um drei gleiche in eine Reihe zu bringen.',
    retry: 'Erneut versuchen',
    update: 'Aktualisiere deinen Browser, um zu spielen.',
    webgl: 'Dieses Spiel benötigt WebGL 2. Prüfe, ob die Hardwarebeschleunigung im Browser aktiviert ist.',
    failed: 'Das Spiel konnte nicht geladen werden. Versuch es noch einmal.'
  },
  fr: {
    plyuh: 'Plop !', priliv: 'Marée !',
    loading: name => 'Chargement de « ' + name + ' »…',
    ice: 'Glisse le doigt ou utilise les flèches pour guider les manchots vers les trous dans la glace.',
    sea: 'Échange deux pièces voisines pour en aligner trois identiques.',
    retry: 'Réessayer',
    update: 'Mets ton navigateur à jour pour jouer.',
    webgl: 'Ce jeu nécessite WebGL 2. Vérifie que l’accélération matérielle est activée dans ton navigateur.',
    failed: 'Impossible de charger le jeu. Réessaie.'
  }
};
const query = new URLSearchParams(location.search);
const requested = (query.get('lang') || '').toLowerCase().split(/[-_]/)[0];
const locale = Object.prototype.hasOwnProperty.call(labels, requested) ? requested : 'ru';
const text = labels[locale];
const sea = query.get('game') === 'priliv';
const title = sea ? text.priliv : text.plyuh;
const canvas = document.querySelector('#canvas');
const notice = document.querySelector('#notice');
const progress = document.querySelector('progress');
const retry = document.querySelector('button');
const packed = Object.create(null);

document.documentElement.lang = locale;
document.title = title;
notice.textContent = text.loading(title);
progress.hidden = false;
retry.textContent = text.retry;
canvas.textContent = text.webgl;
canvas.setAttribute('aria-label', title + ' ' + (sea ? text.sea : text.ice));
canvas.addEventListener('contextmenu', event => event.preventDefault());
retry.addEventListener('click', () => location.reload());

// Classic scripts also work when index.html is opened directly from disk.
// Only the shared runtime and the selected game's pack enter this iframe.
function loadAsset(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

// Godot's preloader calls this for index.wasm and index.pck. The loader
// streams the unpacked bytes into WebAssembly and the game file system.
async function unpack(filename) {
  const b64 = packed[filename];
  let bytes;
  if (Uint8Array.fromBase64) {
    bytes = Uint8Array.fromBase64(b64);
  } else {
    const decoded = atob(b64);
    bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i);
  }
  delete packed[filename];
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream);
}

function showError(message) {
  notice.textContent = message;
  progress.hidden = true;
  retry.hidden = false;
}

async function start() {
  if (!window.DecompressionStream || !window.WebAssembly || !Engine.isFetchAvailable()) {
    showError(text.update);
    return;
  }
  if (!Engine.isWebGLAvailable(2)) {
    showError(text.webgl);
    return;
  }
  await Promise.all([
    loadAsset('godot.wasm.js'),
    loadAsset(sea ? 'priliv.pck.js' : 'plyuh.pck.js')
  ]);
  const engine = new Engine({
    executable: 'index',
    locale,
    canvas,
    canvasResizePolicy: 2,
    focusCanvas: true,
    fileSizes: { 'index.wasm': 32012415, 'index.pck': sea ? 5995408 : 2417280 },
    onProgress(current, total) {
      if (total > 0) {
        progress.max = total;
        progress.value = current;
      }
    }
  });
  await engine.startGame();
  document.title = title;
  document.querySelector('#status').remove();
}

start().catch(error => {
  console.error(error);
  showError(text.failed);
});
