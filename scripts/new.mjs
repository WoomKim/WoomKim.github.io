// Starts a new post, or saves an article.
//
//   npm run new -- post "Notes on a paper"
//   npm run new -- project "Uno Chess"
//   npm run new -- log uno-chess "New card: Swap"
//   npm run new -- news https://example.com/article
//   npm run new -- news https://example.com/article "My own title"

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [kind, ...rest] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..');

const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

function stop(message) {
  console.error(message);
  process.exit(1);
}

function slug(text) {
  const short = text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .split('-')
    .filter(Boolean)
    .slice(0, 8)
    .join('-');
  // A title with no Latin letters, such as a Korean one, falls back to the date.
  return short || `untitled-${today}`;
}

const decode = (text) =>
  text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function titleOf(link) {
  try {
    const page = await fetch(link, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!page.ok) return '';
    const html = await page.text();
    const meta = html.match(/<meta[^>]+property=["']og:title["'][^>]*>/i)?.[0].match(/content=(["'])([\s\S]*?)\1/i)?.[2];
    return decode(meta || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  } catch {
    return '';
  }
}

async function save(folder, name, lines, body) {
  const dir = path.join(root, 'content', folder);
  await mkdir(dir, { recursive: true });
  let file = path.join(dir, `${name}.md`);
  for (let n = 2; existsSync(file); n++) file = path.join(dir, `${name}-${n}.md`);
  await writeFile(file, `---\n${lines.join('\n')}\n---\n${body}`, { flag: 'wx' });
  console.log(`Created ${path.relative(root, file)}`);
}

if (kind === 'post') {
  const title = rest.join(' ').trim() || stop('Add a title: npm run new -- post "Title"');
  await save(
    'computer-science',
    slug(title),
    [
      `title: ${JSON.stringify(title)}`,
      `date: ${today}`,
      'kind: Study note # Study note, Paper note, Talk or Tutorial',
      'summary: One or two sentences.',
      'topics: []',
      '# link: https://github.com/WoomKim/project # Remove the first # to add a link',
      'draft: true # Delete this line to put the post on the site',
    ],
    '\nWrite here.\n',
  );
} else if (kind === 'project') {
  const title = rest.join(' ').trim() || stop('Add a title: npm run new -- project "Title"');
  const id = slug(title);
  if (existsSync(path.join(root, 'content/projects', id))) stop(`content/projects/${id} is already there.`);
  await save(
    `projects/${id}`,
    'index',
    [
      `title: ${JSON.stringify(title)}`,
      `date: ${today}`,
      'summary: One or two sentences.',
      'topics: []',
      '# link: { label: See it on GitHub, href: "https://github.com/WoomKim/project" } # The result as a link',
      '# image: ./result.png # The result as a picture, next to this file',
      '# imageAlt: What the picture shows',
      'draft: true # Delete this line to put the project on the site',
    ],
    '\nWrite the article here.\n',
  );
} else if (kind === 'log') {
  const [id, ...words] = rest;
  const title = words.join(' ').trim();
  if (!id || !title) stop('Add a project and a title: npm run new -- log uno-chess "Title"');
  if (!existsSync(path.join(root, 'content/projects', id, 'index.md'))) stop(`There is no content/projects/${id}/index.md`);
  const name = slug(title);
  await save(
    `projects/${id}/log`,
    name.startsWith('untitled') ? today : `${today}-${name}`,
    [`title: ${JSON.stringify(title)}`, `date: ${today}`, 'draft: true # Delete this line to show it in the log'],
    '\n- What changed.\n',
  );
} else if (kind === 'news') {
  const [link, ...words] = rest;
  if (!link || !URL.canParse(link) || !/^https?:$/.test(new URL(link).protocol)) stop('Add a link: npm run new -- news https://example.com/article');
  const title = words.join(' ').trim() || (await titleOf(link));
  if (!title) stop('The title could not be read from that page. Add one: npm run new -- news <link> "Title"');
  await save(
    'news',
    slug(title),
    [
      `title: ${JSON.stringify(title)}`,
      `date: ${today}`,
      'kind: Link',
      `source: ${JSON.stringify(link)}`,
      'note: ""',
      'topics: []',
      `# revisit: ${today} # Remove the first # and set the day to look at this again`,
    ],
    '',
  );
} else {
  stop('Use one of these:\n  npm run new -- post "Title"\n  npm run new -- project "Title"\n  npm run new -- log uno-chess "Title"\n  npm run new -- news https://example.com/article');
}
