// Checks the finished site in dist/. Run with: npm run check
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const dist = path.resolve(import.meta.dirname, '../dist');
const base = (process.env.BASE_PATH || '/').replace(/\/$/, '');
const files = readdirSync(dist, { recursive: true }).map((file) => file.replaceAll('\\', '/'));
const pages = files.filter((file) => file.endsWith('.html'));
const read = (file) => readFileSync(path.join(dist, file), 'utf8');

test('every page in the menu exists', () => {
  for (const page of ['', 'research/', 'computer-science/', 'news/', 'resume/', 'chess/']) {
    assert.ok(pages.includes(`${page}index.html`), `/${page} is missing`);
  }
});

test('links inside the site lead somewhere', () => {
  const ids = new Map(pages.map((page) => [page, new Set([...read(page).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  const broken = [];
  for (const page of pages) {
    for (const [, link] of read(page).matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:|#)/.test(link)) continue;
      const [address, hash] = link.replaceAll('&amp;', '&').split('#');
      const local = address.split('?')[0];
      if (!local.startsWith(`${base}/`)) {
        broken.push(`${page}: ${link} does not start with ${base}/`);
        continue;
      }
      let target = decodeURIComponent(local.slice(base.length + 1));
      if (target === '' || target.endsWith('/')) target += 'index.html';
      if (!existsSync(path.join(dist, target))) broken.push(`${page}: ${link}`);
      else if (hash && !ids.get(target)?.has(hash)) broken.push(`${page}: ${link} has no such part`);
    }
  }
  assert.deepEqual(broken, []);
});

test('no page shows a missing value', () => {
  for (const page of pages) {
    const text = read(page).replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /\b(undefined|NaN|\[object Object\]|Invalid Date)\b/, page);
  }
});

test('sentences keep the spaces around their links', () => {
  for (const page of pages) {
    for (const [, sentence] of read(page).matchAll(/<(?:h1 class="words|nav class="menu|p class="links)[^>]*>([\s\S]*?)<\/(?:h1|nav|p)>/g)) {
      assert.doesNotMatch(sentence, /[\p{L}.,]<a\b|<\/a>\p{L}/u, page);
    }
  }
});

test('feeds list every post and news item', () => {
  const count = (file) => (read(file).match(/<item>/g) ?? []).length;
  assert.equal(count('rss.xml'), count('computer-science/rss.xml') + count('news/rss.xml'));
});

test('the first page leads to computer science, and there is no separate projects page', () => {
  assert.ok(!pages.some((page) => /^(code|projects|writing)\//.test(page)));
  assert.match(read('index.html'), /<h1[^>]*>[\s\S]*?href="[^"]*\/computer-science\/"[^>]*>computer science<\/a>[\s\S]*?<\/h1>/);
});

test('drafts stay off the site', () => {
  const folder = path.resolve(import.meta.dirname, '../content/computer-science');
  for (const file of readdirSync(folder, { recursive: true })) {
    if (!file.endsWith('.md') || !/^draft:\s*true/m.test(readFileSync(path.join(folder, file), 'utf8').split('\n---')[0])) continue;
    assert.ok(!existsSync(path.join(dist, 'computer-science', file.slice(0, -3))), `${file} is a draft`);
  }
});

test('the news page has its calendar and a place to read from', () => {
  const news = read('news/index.html');
  assert.match(news, /data-brief="https:\/\/[^"]+"/);
  for (const part of ['sentence', 'calendar', 'sheet']) assert.ok(news.includes(`data-part="${part}"`), part);
  assert.ok(read('index.html').includes(`${base}/news/"`));
});

test('every project shows its result, article and log, without drafts', () => {
  const folder = path.resolve(import.meta.dirname, '../content/projects');
  const isDraft = (file) => /^draft:\s*true/m.test(readFileSync(file, 'utf8').split('\n---')[0]);
  for (const id of readdirSync(folder)) {
    const page = `computer-science/${id}/index.html`;
    if (isDraft(path.join(folder, id, 'index.md'))) {
      assert.ok(!pages.includes(page), `${id} is a draft`);
      continue;
    }
    assert.ok(read('computer-science/index.html').includes(`${base}/computer-science/${id}/"`), `${id} is not in the list`);
    const log = path.join(folder, id, 'log');
    const shown = existsSync(log) ? readdirSync(log).filter((file) => file.endsWith('.md') && !isDraft(path.join(log, file))) : [];
    const part = read(page).match(/<section id="log"[\s\S]*?<\/section>/)?.[0] ?? '';
    assert.equal((part.match(/<time /g) ?? []).length, shown.length, `${id} log`);
  }
});

test('the game is on its project page, and the old address leads there', () => {
  assert.match(read('computer-science/uno-chess/index.html'), /data-chess/);
  assert.match(read('chess/index.html'), /url=[^"]*\/computer-science\/uno-chess\//);
});
