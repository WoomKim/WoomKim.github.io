// The daily news. A date in the sentence opens a calendar, and a day in the calendar
// opens the articles of that day. The files come from the repository where the morning
// job saves them, so a new day appears here without building the site again.

type Lang = 'ko' | 'en';
interface Item {
  title: string;
  url: string;
  source: string;
  category: string;
  title_ko?: string;
  summary_ko?: string;
  summary_en?: string;
}

const root = document.querySelector<HTMLElement>('[data-brief]');
if (root) start(root);

function start(root: HTMLElement) {
  const part = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-part="${name}"]`)!;
  const sentence = part('sentence');
  const calendar = part('calendar');
  const sheet = part('sheet');
  const source = root.dataset.brief!;

  const words = {
    ko: {
      before: '',
      after: '의 AI와 보안 소식입니다.',
      count: (n: number) => `기사 ${n}건`,
      security: '보안',
      ai: 'AI',
      previousMonth: '이전 달',
      nextMonth: '다음 달',
      loading: '불러오는 중입니다.',
      failed: '기사를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.',
      untranslated: '이 날은 한국어 요약이 없어서 원문 제목으로 보여 드립니다.',
      partly: '한국어 요약이 없는 기사는 원문 제목으로 보여 드립니다.',
      none: '이 날은 모은 기사가 없습니다.',
      calendar: '달력',
    },
    en: {
      before: 'AI and security news from ',
      after: '.',
      count: (n: number) => (n === 1 ? '1 article' : `${n} articles`),
      security: 'Security',
      ai: 'AI',
      previousMonth: 'Previous month',
      nextMonth: 'Next month',
      loading: 'Loading.',
      failed: 'The articles did not load. Please try again in a moment.',
      untranslated: '',
      partly: '',
      none: 'No articles were collected on this day.',
      calendar: 'Calendar',
    },
  };

  const locale = { ko: 'ko-KR', en: 'en-US' };
  const show = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale[lang], { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
  const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };

  let lang: Lang = navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en';
  try {
    const kept = localStorage.getItem('news-language');
    if (kept === 'ko' || kept === 'en') lang = kept;
  } catch {
    // Private windows can refuse storage.
  }

  let days: string[] = []; // oldest first
  let day = '';
  let month = '';
  let open = false;
  let items: Item[] | 'loading' | 'failed' = 'loading';
  const kept = new Map<string, Item[]>();

  const load = async (name: string) => {
    const answer = await fetch(`${source}/${name}.json`);
    if (!answer.ok) throw new Error(String(answer.status));
    return answer.json();
  };

  const drawSentence = () => {
    const button = make('button', 'pick', show(day, { year: 'numeric', month: 'long', day: 'numeric' }));
    button.type = 'button';
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-controls', calendar.id);
    button.addEventListener('click', () => {
      open = !open;
      month = day.slice(0, 7);
      drawCalendar();
      button.setAttribute('aria-expanded', String(open));
    });
    // The mark or particle after the date never starts a line of its own.
    const after = words[lang].after;
    const together = make('span', 'together');
    together.append(button, after[0]);
    sentence.replaceChildren(words[lang].before, together, after.slice(1));
  };

  const drawCalendar = () => {
    calendar.hidden = !open;
    calendar.setAttribute('aria-label', words[lang].calendar);
    if (!open) return;
    const months = [...new Set(days.map((d) => d.slice(0, 7)))];
    const at = months.indexOf(month);
    const step = (to: number, label: string, sign: string, name: string) => {
      const button = make('button', 'step', sign);
      button.type = 'button';
      button.dataset.step = name;
      button.setAttribute('aria-label', label);
      button.disabled = !months[to];
      button.addEventListener('click', () => {
        month = months[to];
        drawCalendar();
        const same = calendar.querySelector<HTMLButtonElement>(`[data-step="${name}"]`)!;
        (same.disabled ? calendar.querySelector<HTMLButtonElement>('.step:enabled') : same)?.focus();
      });
      return button;
    };
    const head = make('div', 'month');
    const title = make('h2', '', show(`${month}-01`, { year: 'numeric', month: 'long' }));
    title.setAttribute('aria-live', 'polite');
    head.append(title, step(at - 1, words[lang].previousMonth, '←', 'back'), step(at + 1, words[lang].nextMonth, '→', 'on'));

    const grid = make('div', 'days');
    // 1 February 2026 is a Sunday, so these are the names from Sunday to Saturday.
    for (let i = 0; i < 7; i++) grid.append(make('span', 'name', show(`2026-02-0${1 + i}`, { weekday: 'short' })));
    const [y, m] = month.split('-').map(Number);
    for (let i = 0; i < weekday(`${month}-01`); i++) grid.append(make('span'));
    for (let n = 1; n <= new Date(Date.UTC(y, m, 0)).getUTCDate(); n++) {
      const date = `${month}-${String(n).padStart(2, '0')}`;
      if (!days.includes(date)) {
        grid.append(make('span', 'day', String(n)));
        continue;
      }
      const button = make('button', 'day', String(n));
      button.type = 'button';
      button.dataset.day = date;
      button.dataset.tone = String(weekday(date));
      button.setAttribute('aria-label', show(date, { month: 'long', day: 'numeric', weekday: 'long' }));
      if (date === day) button.setAttribute('aria-current', 'date');
      button.addEventListener('click', async () => {
        await go(date);
        calendar.querySelector<HTMLButtonElement>(`[data-day="${date}"]`)?.focus({ preventScroll: true });
        // The calendar can fill the screen. Bring the articles up, and leave the last weeks in view.
        const top = sheet.getBoundingClientRect().top;
        if (top > innerHeight * 0.6) scrollBy(0, top - innerHeight * 0.35);
      });
      grid.append(button);
    }
    calendar.replaceChildren(head, grid);
  };

  const drawSheet = () => {
    sheet.dataset.tone = String(weekday(day));
    const head = make('div', 'sheet-head');
    const number = make('p', 'number', `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`);
    const about = make('div', 'about');
    about.append(make('p', 'weekday', show(day, { weekday: 'long' })));
    if (Array.isArray(items)) about.append(make('p', '', words[lang].count(items.length)));
    const switcher = make('div', 'languages');
    for (const [code, label, full] of [['ko', 'KO', '한국어'], ['en', 'EN', 'English']] as const) {
      const button = make('button', '', label);
      button.type = 'button';
      button.lang = code;
      button.setAttribute('aria-label', full);
      button.setAttribute('aria-pressed', String(code === lang));
      button.addEventListener('click', () => {
        lang = code;
        try {
          localStorage.setItem('news-language', lang);
        } catch {
          // The choice still holds until the page closes.
        }
        draw();
        sheet.querySelector<HTMLButtonElement>(`.languages [lang="${code}"]`)?.focus({ preventScroll: true });
      });
      switcher.append(button);
    }
    head.append(number, about, switcher);
    sheet.replaceChildren(head);

    if (!Array.isArray(items)) {
      sheet.append(make('p', 'note', words[lang][items]));
      return;
    }
    if (!items.length) sheet.append(make('p', 'note', words[lang].none));
    if (lang === 'ko' && items.length) {
      const missing = items.filter((item) => !item.title_ko).length;
      if (missing) sheet.append(make('p', 'note', missing === items.length ? words.ko.untranslated : words.ko.partly));
    }
    for (const category of ['security', 'ai'] as const) {
      const group = items.filter((item) => item.category === category);
      if (!group.length) continue;
      const section = make('section', 'stories');
      section.append(make('h2', '', words[lang][category]));
      const list = make('ol');
      for (const item of group) {
        const row = make('li');
        const heading = make('h3');
        const translated = lang === 'ko' && item.title_ko;
        const link = make('a', '', translated || item.title);
        if (!translated) link.lang = 'en';
        // The addresses come from outside feeds, so only ordinary web links are used.
        if (/^https?:\/\//i.test(item.url)) link.href = item.url;
        heading.append(link);
        row.append(heading);
        const summary = lang === 'ko' ? item.summary_ko : item.summary_en;
        if (summary) row.append(make('p', '', summary));
        row.append(make('p', 'from', item.source));
        list.append(row);
      }
      section.append(list);
      sheet.append(section);
    }
  };

  const draw = () => {
    root.lang = lang;
    drawSentence();
    drawCalendar();
    drawSheet();
  };

  const go = async (date: string) => {
    day = date;
    month = date.slice(0, 7);
    items = kept.get(date) ?? 'loading';
    draw();
    try {
      history.replaceState(null, '', `${location.pathname}?date=${date}${location.hash}`);
    } catch {
      // Some embedded views do not allow this. The page works the same.
    }
    if (kept.has(date)) return;
    let answer: typeof items;
    try {
      answer = (await load(date)).items as Item[];
      kept.set(date, answer);
    } catch {
      answer = 'failed';
    }
    // Another day may have been pressed in the meantime.
    if (day !== date) return;
    items = answer;
    drawSheet();
  };

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !open) return;
    open = false;
    drawCalendar();
    const button = sentence.querySelector('button');
    button?.setAttribute('aria-expanded', 'false');
    button?.focus();
  });

  (async () => {
    try {
      days = ((await load('index')).dates as string[]).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      if (!days.length) throw new Error('empty');
    } catch {
      root.lang = lang;
      sentence.textContent = words[lang].failed;
      return;
    }
    const asked = new URLSearchParams(location.search).get('date') ?? '';
    sheet.hidden = false;
    await go(days.includes(asked) ? asked : days.at(-1)!);
  })();
}
