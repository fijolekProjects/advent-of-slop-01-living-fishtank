import type { Creations, Drawing } from './creations';

const key = 'living-fishtank:drawings:v1';
const icons = {
  pencil: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1z M14 6l4 4 M4 16l4 4',
  fin: 'M2 18q3-2 5 0t5 0t5 0t5 0 M5 15Q9 11 8 4Q16 6 19 15',
  fish: 'M3 12Q11 1 18 12Q11 23 3 12ZM18 12l4-5v10z M8 11v.5',
  close: 'M6 6l12 12M18 6 6 18',
  undo: 'M9 5l-6 6 6 6M4 11h10q7 0 7 8',
  redo: 'M15 5l6 6-6 6M20 11H10q-7 0-7 8',
  eraser: 'M3 14 14 3l7 7-10 10H9z M8 9l8 6M11 20h10',
  clear: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  flip: 'M3 8h18l-4-4M21 16H3l4 4',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
};
const svg = (k: keyof typeof icons) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const iconButton = (k: keyof typeof icons, title: string) =>
  `<button id="${k}" type="button" class="icon" title="${title}" aria-label="${title}">${svg(k)}</button>`;
const markup = `
<nav id="dock" aria-label="Aquarium controls">
  <button class="primary" id="draw">${svg('pencil')} Draw a fish</button>
  <button id="collection">${svg('fish')} My fish <small id="total">0</small></button>
  <button id="feedShark">${svg('fin')} <span aria-live="polite">Feed shark</span></button>
</nav>
<dialog id="studio" aria-labelledby="heading">
 <header><h2 id="heading">Draw a fish</h2>${iconButton('close', 'Close')}</header>
 <section class="panel" id="drawing">
   <p class="instructions" id="instructions"></p>
   <div id="paper">
    <svg id="guide" viewBox="0 0 600 300" aria-hidden="true">
     <path d="M66 155 Q144 32 290 75 Q360 91 436 143 Q480 93 541 71 Q518 152 541 229 Q480 205 436 166 Q238 306 88 179 Z M204 68 Q228 35 301 29 L289 74 M221 149 Q270 183 305 184 Q269 121 221 149 M174 96 Q215 153 174 211"/>
     <circle cx="128" cy="134" r="13"/>
    </svg>
    <canvas id="pad" width="1000" height="500" aria-label="Drawing area. Use a mouse, pen or touch to draw."></canvas>
   </div>
   <div class="tools">
     <div class="group">${iconButton('pencil', 'Brush')}${iconButton('eraser', 'Eraser')}<input class="line" id="width" type="range" min="3" max="90" value="17" aria-label="Brush size"></div>
     <div class="group">${iconButton('undo', 'Undo')}${iconButton('redo', 'Redo')}${iconButton('clear', 'Clear drawing')}</div>
   </div>
   <div id="palette" aria-label="Colors"></div>
   <div class="row">
    <button id="trace" class="subtle" aria-pressed="true">Guide on</button>
    <button id="flip" class="subtle">${svg('flip')} Head left</button>
   </div>
   <footer><input id="name" type="text" maxlength="28" placeholder="Name (optional)" aria-label="Fish name" autocomplete="off">
    <button class="primary" id="release" disabled>Release fish ${svg('arrow')}</button>
   </footer>
   <p class="note" id="saveNote" role="status">Saved in this browser on this device.</p>
 </section>
 <section class="panel" id="library" hidden>
  <div id="entries"></div>
  <button class="primary" id="newFish">${svg('pencil')} Draw a fish</button>
  <p class="note" id="libraryNote" role="status">Your drawings stay in this browser on this device.</p>
 </section>
</dialog><div id="notice" role="status"></div>`;

const colors = [
  ['Midnight', '#102f4b'],
  ['White', '#ffffff'],
  ['Coral', '#ff625e'],
  ['Orange', '#ff9a37'],
  ['Sunshine', '#ffe249'],
  ['Seafoam', '#16c5a4'],
  ['Blue', '#247df5'],
  ['Violet', '#9862ee'],
  ['Pink', '#ff66b7'],
] as const;

export function studio(tank: Creations) {
  document.body.insertAdjacentHTML('beforeend', markup);
  const byId = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T;
  const dialog = byId<HTMLDialogElement>('studio'),
    pad = byId<HTMLCanvasElement>('pad');
  const ctx = pad.getContext('2d', { willReadFrequently: true })!;
  const name = byId<HTMLInputElement>('name'),
    release = byId('release');
  const palette = byId('palette');
  const stack: ImageData[] = [];
  const future: ImageData[] = [];
  const drawings: Drawing[] = [];
  let ink: string = colors[0][1],
    eraser = false,
    right = false,
    trace = true,
    pointer: number | null = null;
  let bounds: number[] | null = null;
  let timer = 0;
  function notify(message: string) {
    clearTimeout(timer);
    byId('notice').textContent = message;
    timer = window.setTimeout(() => (byId('notice').textContent = ''), 3200);
  }
  function show(draw: boolean) {
    byId('heading').textContent = draw ? 'Draw a fish' : 'My fish';
    byId('drawing').hidden = !draw;
    byId('library').hidden = draw;
    if (!draw) list();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  byId('draw').onclick = byId('newFish').onclick = () => show(true);
  byId('collection').onclick = () => show(false);
  byId('close').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  });

  function select(color: string, erase = false) {
    ink = color;
    eraser = erase;
    byId('pencil').setAttribute('aria-pressed', String(!erase));
    byId('eraser').setAttribute('aria-pressed', String(erase));
    let found = false;
    for (const button of palette.querySelectorAll('button')) {
      const active = !erase && button.dataset.color === color;
      button.setAttribute('aria-pressed', String(active));
      found ||= active;
    }
    palette.querySelector('label')?.classList.toggle('selected', !erase && !found);
    // Keep pale strokes visible without painting a background onto the fish.
    const rgb = parseInt(color.slice(1), 16);
    if (!erase)
      byId('paper').classList.toggle(
        'dark',
        (rgb >> 16) * 0.3 + ((rgb >> 8) & 255) * 0.59 + (rgb & 255) * 0.11 > 184,
      );
  }
  for (const [label, color] of colors) {
    const button = document.createElement('button');
    button.className = 'swatch';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.dataset.color = color;
    button.style.setProperty('--ink', color);
    button.onclick = () => select(color);
    palette.append(button);
  }
  palette.insertAdjacentHTML(
    'beforeend',
    '<label class="rainbow"><span>+</span><input type="color" aria-label="Custom color" value="#06aabb"></label>',
  );
  const custom = palette.querySelector('input')!;
  custom.oninput = () => select(custom.value);
  byId('eraser').onclick = () => select(ink, true);
  byId('pencil').onclick = () => select(ink);
  select(ink);

  function direction() {
    const side = right ? 'right' : 'left';
    byId('instructions').textContent = 'Draw the head on the ' + side + '. Only your strokes will swim.';
    byId('flip').innerHTML = svg('flip') + ' Head ' + side;
    byId('guide').style.transform = right ? 'scaleX(-1)' : '';
  }
  byId('flip').onclick = () => {
    right = !right;
    direction();
  };
  direction();
  byId('trace').onclick = () => {
    trace = !trace;
    byId('guide').style.display = trace ? '' : 'none';
    byId('trace').setAttribute('aria-pressed', String(trace));
    byId('trace').textContent = trace ? 'Guide on' : 'Guide off';
  };
  const snapshot = () => ctx.getImageData(0, 0, pad.width, pad.height);
  function check() {
    byId('undo').disabled = !stack.length;
    byId('redo').disabled = !future.length;
    const { data, width, height } = snapshot();
    let x0 = width,
      y0 = height,
      x1 = -1,
      y1 = -1;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! < 12) continue;
      const x = (i >> 2) % width,
        y = Math.floor((i >> 2) / width);
      x0 = Math.min(x, x0);
      x1 = Math.max(x, x1);
      y0 = Math.min(y, y0);
      y1 = Math.max(y, y1);
    }
    bounds = x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    release.disabled = byId('clear').disabled = !bounds;
  }
  function remember() {
    stack.push(snapshot());
    if (stack.length > 20) stack.shift();
    future.length = 0;
  }
  function restore(from: ImageData[], to: ImageData[]) {
    if (!from.length || pointer !== null) return;
    to.push(snapshot());
    ctx.putImageData(from.pop()!, 0, 0);
    check();
  }
  byId('undo').onclick = () => restore(stack, future);
  byId('redo').onclick = () => restore(future, stack);
  dialog.addEventListener('keydown', (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === 'z' &&
      e.target !== name &&
      !byId('drawing').hidden
    ) {
      e.preventDefault();
      if (e.shiftKey) restore(future, stack);
      else restore(stack, future);
    }
  });
  byId('clear').onclick = () => {
    remember();
    ctx.clearRect(0, 0, pad.width, pad.height);
    check();
  };
  function stroke(e: PointerEvent, first = false) {
    const r = pad.getBoundingClientRect();
    const x = ((e.clientX - r.left) * pad.width) / r.width,
      y = ((e.clientY - r.top) * pad.height) / r.height;
    if (first) {
      ctx.beginPath();
      ctx.moveTo(x - 0.01, y);
    }
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  }
  pad.onpointerdown = (e) => {
    if (pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    pad.setPointerCapture(pointer);
    remember();
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Number(byId<HTMLInputElement>('width').value);
    stroke(e, true);
  };
  pad.onpointermove = (e) => {
    if (pointer === e.pointerId) stroke(e);
  };
  pad.onlostpointercapture =
    pad.onpointercancel =
    pad.onpointerup =
      (e) => {
        if (pointer !== e.pointerId) return;
        if (e.type === 'pointerup') stroke(e);
        pointer = null;
        check();
      };
  check();

  function persist(next: Drawing[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }
  function imageFor(data: Drawing) {
    const img = new Image();
    img.src = data.png;
    img.alt = data.name;
    return img;
  }
  function count() {
    byId('total').textContent = String(drawings.length);
  }
  function list() {
    const items = byId('entries');
    items.replaceChildren();
    if (!drawings.length)
      items.textContent = 'Your collection is empty. Draw your first fish to release it here.';
    for (const data of drawings) {
      const row = document.createElement('div');
      row.className = 'entry';
      const label = document.createElement('strong');
      label.textContent = data.name;
      const toggle = document.createElement('button');
      toggle.textContent = data.hidden ? 'Release' : 'Hide';
      toggle.onclick = () => {
        data.hidden = !data.hidden;
        if (!persist(drawings)) {
          data.hidden = !data.hidden;
          byId('libraryNote').textContent = 'Could not save your change.';
          return;
        }
        tank.toggle(data);
        list();
        if (!data.hidden) dialog.close();
      };
      const remove = document.createElement('button');
      remove.className = 'icon remove';
      remove.innerHTML = svg('clear');
      remove.setAttribute('aria-label', 'Delete ' + data.name);
      remove.onclick = () => {
        if (!confirm('Delete “' + data.name + '” from this browser?')) return;
        const updated = drawings.filter((d) => d !== data);
        if (!persist(updated)) {
          byId('libraryNote').textContent = 'Could not save your change.';
          return;
        }
        drawings.splice(drawings.indexOf(data), 1);
        tank.remove(data.id);
        count();
        list();
      };
      row.append(imageFor(data), label, toggle, remove);
      items.append(row);
    }
  }
  release.onclick = async () => {
    if (!bounds || pointer !== null) return;
    const [x, y, w, h] = bounds as [number, number, number, number];
    const art = document.createElement('canvas'),
      s = Math.min(1, 600 / Math.max(w, h));
    art.width = Math.ceil(w * s) + 8;
    art.height = Math.ceil(h * s) + 8;
    const c = art.getContext('2d')!;
    if (right) {
      c.translate(art.width, 0);
      c.scale(-1, 1);
    }
    c.drawImage(pad, x, y, w, h, 4, 4, art.width - 8, art.height - 8);
    const data = {
      id: crypto.randomUUID(),
      png: art.toDataURL(),
      name: name.value.trim() || 'Fish ' + (drawings.length + 1),
      hidden: false,
    };
    const img = imageFor(data);
    release.disabled = true;
    try {
      await img.decode();
      if (!persist([data, ...drawings])) throw Error();
    } catch {
      byId('saveNote').classList.add('error');
      byId('saveNote').textContent =
        'Could not save. Allow browser storage or remove a saved fish to free space. Your drawing is still here.';
      release.disabled = false;
      return;
    }
    drawings.unshift(data);
    count();
    tank.add(data, img, true);
    stack.length = future.length = 0;
    ctx.clearRect(0, 0, pad.width, pad.height);
    name.value = '';
    check();
    select(ink);
    byId('saveNote').classList.remove('error');
    byId('saveNote').textContent = 'Saved in this browser on this device.';
    dialog.close();
    notify(data.name + ' is swimming! Tap the water to feed.');
  };
  try {
    const saved: Drawing[] = JSON.parse(localStorage.getItem(key) ?? '[]');
    for (const data of saved) {
      if (!data.png.startsWith('data:image/png;base64,')) continue;
      drawings.push(data);
      const img = imageFor(data);
      img
        .decode()
        .then(() => {
          if (drawings.includes(data)) tank.add(data, img, false);
        })
        .catch(() => notify('One saved drawing could not be opened.'));
    }
    count();
  } catch {
    byId('saveNote').textContent = 'Browser storage is unavailable.';
  }
}
