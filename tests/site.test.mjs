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
  for (const page of ['', 'research/', 'writing/', 'news/', 'resume/']) {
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
  assert.equal(count('rss.xml'), count('writing/rss.xml') + count('news/rss.xml'));
});

test('there is no projects page, and empty writing stays out of the menu', () => {
  assert.ok(!pages.some((page) => page.startsWith('code/')));
  const home = read('index.html');
  const filled = readdirSync(path.join(dist, 'writing'), { withFileTypes: true }).some((entry) => entry.isDirectory());
  if (!filled) assert.ok(!home.includes('/writing/"'));
});

test('drafts stay off the site', () => {
  const folder = path.resolve(import.meta.dirname, '../content/writing');
  for (const file of readdirSync(folder, { recursive: true })) {
    if (!file.endsWith('.md') || !/^draft:\s*true/m.test(readFileSync(path.join(folder, file), 'utf8').split('\n---')[0])) continue;
    assert.ok(!existsSync(path.join(dist, 'writing', file.slice(0, -3))), `${file} is a draft`);
  }
});

test('the news page has its calendar and a place to read from', () => {
  const news = read('news/index.html');
  assert.match(news, /data-brief="https:\/\/[^"]+"/);
  for (const part of ['sentence', 'calendar', 'sheet']) assert.ok(news.includes(`data-part="${part}"`), part);
  assert.ok(read('index.html').includes(`${base}/news/"`));
});
