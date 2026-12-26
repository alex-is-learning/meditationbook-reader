// A glossary guide: the dial, the swap of the word in Mark's sentences, and (on a build that is not the live site) the choice of the note.
const WORDS = {
  count: 'Count up from 0',
  stop: 'Stop',
  turns: (q, n) => `${q} whole turn${q === 1 ? '' : 's'} of ${n}`,
  modulo: (N, n) => `${N} modulo ${n} = `,
  spoke: 'Same spoke: ',
  equal: (n) => `. They’re equal, modulo ${n}.`,
  copied: 'Copied',
};
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
// A line of text and elements: a string, or [tag, text].
const fill = (el, parts) => el.replaceChildren(...parts.map((p) => {
  if (!Array.isArray(p)) return String(p);
  const e = document.createElement(p[0]);
  e.textContent = p[1];
  return e;
}));

// ---------- the dial: the numbers from 0 up on a spiral, so each spoke holds the numbers with one remainder ----------
const svg = $('[data-dial]');
if (svg) {
  const NS = 'http://www.w3.org/2000/svg';
  const CX = 220, CY = 220, R0 = 44, R1 = 200, TURNS = 4;
  const num = $('[data-dial-n]'), turn = $('[data-dial-turn]'), play = $('[data-dial-count]');
  let timer = null, want = Number(num.value);
  const add = (name, attrs, text) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    svg.append(e);
  };
  const angle = (v, n) => 2 * Math.PI * (v / n) - Math.PI / 2;
  const radius = (v, n) => R0 + (v / n) * ((R1 - R0) / TURNS);
  const at = (v, n) => [CX + radius(v, n) * Math.cos(angle(v, n)), CY + radius(v, n) * Math.sin(angle(v, n))];
  const path = (from, to, n) => {
    const steps = Math.max(2, Math.ceil(((to - from) / n) * 72));
    let d = '';
    for (let i = 0; i <= steps; i++) {
      const [x, y] = at(from + ((to - from) * i) / steps, n);
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d;
  };
  const draw = () => {
    const n = Number(turn.value);
    const max = TURNS * n - 1;
    num.max = max;
    num.value = Math.min(want, max);
    const N = Number(num.value);
    const q = Math.floor(N / n), r = N % n;
    $('[data-dial-n-out]').textContent = N;
    $('[data-dial-turn-out]').textContent = n;
    svg.replaceChildren();
    for (let s = 0; s < n; s++) {
      const a = angle(s, n), from = s === r ? 0 : 22;
      add('line', { class: s === r ? 'spoke on' : 'spoke', x1: CX + from * Math.cos(a), y1: CY + from * Math.sin(a), x2: CX + 214 * Math.cos(a), y2: CY + 214 * Math.sin(a) });
    }
    add('path', { class: 'track', d: path(0, max, n) });
    if (q > 0) add('path', { class: 'turns', d: path(0, q * n, n) });
    if (r > 0) add('path', { class: 'left', d: path(q * n, N, n) });
    add('circle', { class: 'hub', cx: CX, cy: CY, r: 3 });
    for (let v = 0; v <= max; v++) {
      const [x, y] = at(v, n);
      if (v === N) add('circle', { class: 'at', cx: x, cy: y, r: 13 });
      add('text', { x, y, class: v === N ? 'now' : v % n === r ? 'same' : 'other' }, v);
    }
    fill($('[data-dial-out]'), [['b', N], ' = ', ['span', WORDS.turns(q, n)], ' + ', ['b', r]]);
    fill($('[data-dial-mod]'), [WORDS.modulo(N, n), ['b', r]]);
    const same = [];
    for (let k = 0; k < TURNS; k++) same.push(...(k ? [' · '] : []), r + k * n === N ? ['b', N] : r + k * n);
    fill($('[data-dial-spoke]'), [WORDS.spoke, ...same, WORDS.equal(n)]);
  };
  const stop = () => { clearInterval(timer); timer = null; play.textContent = WORDS.count; };
  play.addEventListener('click', () => {
    if (timer) { stop(); return; }
    want = 0;
    draw();
    play.textContent = WORDS.stop;
    timer = setInterval(() => {
      if (Number(num.value) >= Number(num.max)) { stop(); return; }
      want = Number(num.value) + 1;
      draw();
    }, 320);
  });
  // `want` is the count that the reader asked for. A short turn shows less of it, and a longer turn brings it back.
  num.addEventListener('input', () => { if (timer) stop(); want = Number(num.value); draw(); });
  turn.addEventListener('input', () => { if (timer) stop(); draw(); });
  draw();
}

// ---------- swap the word in one of Mark's sentences. Claude's pick shows only after the reader's first swap ----------
for (const li of $$('[data-swap]')) {
  const word = $('[data-swap-word]', li);
  const was = word.dataset.was;
  li.addEventListener('click', (e) => {
    const b = e.target.closest('[data-swap-to]');
    if (!b) return;
    const to = b.dataset.swapTo;
    const own = to === was.toLowerCase();
    word.textContent = own ? was : /^\p{Lu}/u.test(was) ? to[0].toUpperCase() + to.slice(1) : to;
    word.classList.toggle('plain', !own);
    for (const x of $$('[data-swap-to]', li)) x.setAttribute('aria-pressed', String(x === b));
    if (own) return;
    $('[data-swap-best]', li).hidden = false;
    for (const x of $$('[data-swap-to]', li)) x.classList.toggle('best', x.dataset.swapTo === li.dataset.best);
  });
}

// ---------- the note under the first lines: the owner picks a draft or types his own, on a preview only ----------
const tool = $('[data-note-tool]');
if (tool) {
  const text = $('[data-note-text]');
  const notes = JSON.parse(tool.dataset.notes);
  let now = 0;
  text.contentEditable = 'true';
  text.spellcheck = false;
  // The site's keys (/, r, the arrows) must not act while he types.
  text.addEventListener('keydown', (e) => e.stopPropagation());
  text.addEventListener('input', () => { notes[now] = text.textContent; });
  tool.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-note-pick]');
    if (pick) {
      now = Number(pick.dataset.notePick);
      text.textContent = notes[now];
      for (const x of $$('[data-note-pick]', tool)) x.setAttribute('aria-pressed', String(x === pick));
    }
    const copy = e.target.closest('[data-note-copy]');
    if (copy) {
      const label = copy.textContent;
      Promise.resolve(navigator.clipboard?.writeText(`I${text.textContent}`)).then(() => {
        copy.textContent = WORDS.copied;
        setTimeout(() => { copy.textContent = label; }, 1500);
      }).catch(() => {});
    }
  });
}
