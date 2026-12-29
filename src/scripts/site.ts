// Small behaviours for the whole site. Every page reads fine without this file.

const all = <T extends HTMLElement>(selector: string, root: ParentNode = document) => [
  ...root.querySelectorAll<T>(selector),
];

/* ---------- Saved items, kept in this browser ---------- */

const KEY = 'saved-items';

function readSaved(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

let saved = readSaved();

function paintSaved() {
  for (const button of all<HTMLButtonElement>('[data-save]')) {
    const on = saved.has(button.dataset.save!);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? button.dataset.on! : button.dataset.off!;
  }
}

for (const button of all<HTMLButtonElement>('[data-save]')) {
  button.addEventListener('click', () => {
    const id = button.dataset.save!;
    saved = readSaved();
    if (!saved.delete(id)) saved.add(id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...saved]));
    } catch {
      // Private windows can refuse storage. The button still works until the page closes.
    }
    paintSaved();
    document.dispatchEvent(new Event('saved-change'));
  });
}

paintSaved();

/* ---------- Lists: search, kind, topic, saved ---------- */

// Up to this many entries, the rest dims and stays in place. In a longer list it is hidden.
const DIM_UP_TO = 24;

for (const list of all('[data-list]')) {
  const entries = all('[data-entry]', list);
  const input = list.querySelector<HTMLInputElement>('input[type="search"]');
  const count = list.querySelector<HTMLElement>('[data-count]');
  const kinds = all<HTMLButtonElement>('[data-kind-pick]', list);
  const topics = all<HTMLButtonElement>('[data-topic-pick]', list);
  const only = list.querySelector<HTMLButtonElement>('[data-only]');
  const noun = list.dataset.list!;
  const texts = new Map(entries.map((entry) => [entry.dataset.entry!, entry.textContent!.toLowerCase()]));

  const start = new URLSearchParams(location.search);
  const state = { q: start.get('q') ?? '', kind: start.get('kind') ?? '', topic: start.get('topic') ?? '', only: false };
  if (input) input.value = state.q;

  const matches = (entry: HTMLElement) => {
    const id = entry.dataset.entry!;
    if (state.kind && entry.dataset.kind !== state.kind) return false;
    if (state.topic && !entry.dataset.topics!.split('|').includes(state.topic)) return false;
    if (state.only && !saved.has(id) && !entry.hasAttribute('data-revisit')) return false;
    const text = texts.get(id)!;
    return state.q
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .every((word) => text.includes(word));
  };

  const paint = () => {
    let found = 0;
    for (const entry of entries) {
      const on = matches(entry);
      found += Number(on);
      entry.classList.toggle('off', !on);
      entry.hidden = !on && entries.length > DIM_UP_TO;
    }
    for (const month of all('[data-month]', list)) {
      month.hidden = all('[data-entry]', month).every((entry) => entry.hidden);
    }
    for (const button of kinds) button.setAttribute('aria-pressed', String(button.dataset.kindPick === state.kind));
    for (const button of topics) button.setAttribute('aria-pressed', String(button.dataset.topicPick === state.topic));
    only?.setAttribute('aria-pressed', String(state.only));
    if (count) count.textContent = found === entries.length ? `${found} ${noun}` : `${found} of ${entries.length} ${noun}`;

    if (list.hasAttribute('data-keep-url')) {
      const query = new URLSearchParams();
      for (const key of ['q', 'kind', 'topic'] as const) if (state[key]) query.set(key, state[key]);
      history.replaceState(null, '', location.pathname + (query.size ? `?${query}` : ''));
    }
  };

  let loaded = false;
  const loadBodies = async () => {
    if (loaded || !list.dataset.index) return;
    loaded = true;
    try {
      const bodies: Record<string, string> = await (await fetch(list.dataset.index)).json();
      for (const [id, text] of Object.entries(bodies)) {
        if (texts.has(id)) texts.set(id, `${texts.get(id)} ${text.toLowerCase()}`);
      }
      paint();
    } catch {
      // Without the index, search still covers titles, kinds and topics.
    }
  };

  input?.addEventListener('focus', loadBodies);
  input?.addEventListener('input', () => {
    state.q = input.value;
    paint();
  });
  for (const button of kinds) {
    button.addEventListener('click', () => {
      state.kind = button.dataset.kindPick!;
      paint();
    });
  }
  for (const button of topics) {
    button.addEventListener('click', () => {
      state.topic = state.topic === button.dataset.topicPick ? '' : button.dataset.topicPick!;
      paint();
    });
  }
  only?.addEventListener('click', () => {
    state.only = !state.only;
    paint();
  });
  document.addEventListener('saved-change', paint);
  if (state.q) loadBodies();
  paint();
}

/* ---------- News that is due for another look ---------- */

const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

for (const mark of all('[data-due]')) {
  if (mark.dataset.due! <= today) mark.textContent = 'Time to look again';
}

/* ---------- Copy and print ---------- */

for (const button of all<HTMLButtonElement>('[data-copy]')) {
  const label = button.textContent!;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy || location.href);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy did not work';
    }
    setTimeout(() => (button.textContent = label), 1800);
  });
}

for (const button of all('[data-print]')) button.addEventListener('click', () => window.print());

/* ---------- Things to find ---------- */

for (const button of all<HTMLButtonElement>('[data-opens]')) {
  button.addEventListener('click', () => document.querySelector<HTMLDialogElement>(`#${button.dataset.opens}`)?.showModal());
}

for (const box of all<HTMLDialogElement>('dialog.egg')) {
  box.addEventListener('click', (event) => {
    const { left, right, top, bottom } = box.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    // A press on the dark area around the box closes it too.
    const outside = event.target === box && (x < left || x > right || y < top || y > bottom);
    if (outside || (event.target as HTMLElement).closest('[data-close]')) box.close();
  });
}
