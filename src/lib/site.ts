import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;
export type Project = CollectionEntry<'projects'>;
export type News = CollectionEntry<'news'>;

/** Adds the base path, so links also work at name.github.io/repo/. */
export function url(path: string): string {
  if (/^([a-z]+:|#)/i.test(path)) return path;
  return import.meta.env.BASE_URL.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
}

const format = (options: Intl.DateTimeFormatOptions) => (day: string) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

export const fullDate = format({ year: 'numeric', month: 'short', day: 'numeric' });
export const monthName = format({ year: 'numeric', month: 'long' });
export const shortMonth = format({ year: 'numeric', month: 'short' });

const newestFirst = (a: { id: string; data: { date: string } }, b: { id: string; data: { date: string } }) =>
  b.data.date.localeCompare(a.data.date) || a.id.localeCompare(b.id);

export async function getPosts(): Promise<Post[]> {
  return (await getCollection('posts', ({ data }) => !data.draft)).sort(newestFirst);
}

/** Projects with their logs, the most recently changed first. */
export async function getProjects() {
  const logs = (await getCollection('logs', ({ data }) => !data.draft)).sort((a, b) => b.data.date.localeCompare(a.data.date) || b.id.localeCompare(a.id));
  const projects = await getCollection('projects', ({ data }) => !data.draft);
  return projects
    .map((project) => {
      const log = logs.filter((entry) => entry.id.startsWith(`${project.id}/`));
      return { project, log, updated: log[0]?.data.date ?? project.data.date };
    })
    .sort((a, b) => b.updated.localeCompare(a.updated) || a.project.id.localeCompare(b.project.id));
}

export async function getNews(): Promise<News[]> {
  return (await getCollection('news')).sort(newestFirst);
}

export async function getPapers() {
  return (await getCollection('papers')).sort((a, b) => b.data.year - a.data.year);
}

/** Unfinished work first, then published papers by year. */
export async function getPaperGroups() {
  const groups = new Map<string, CollectionEntry<'papers'>[]>();
  const papers = await getPapers();
  const open = papers.filter((paper) => paper.data.status !== 'Published');
  if (open.length) groups.set('Under way', open);
  for (const paper of papers) {
    if (paper.data.status !== 'Published') continue;
    const year = String(paper.data.year);
    groups.set(year, [...(groups.get(year) ?? []), paper]);
  }
  return [...groups].map(([label, items]) => ({ label, items }));
}

export function byMonth<T extends { data: { date: string } }>(entries: T[]) {
  const groups: { label: string; items: T[] }[] = [];
  for (const entry of entries) {
    const label = monthName(entry.data.date);
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
    groups.at(-1)!.items.push(entry);
  }
  return groups;
}

/** Topics in use, the most common first. */
export function countTopics(entries: { data: { topics: string[] } }[]) {
  const counts = new Map<string, number>();
  for (const { data } of entries) for (const topic of data.topics) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Posts that share the most topics with this one. */
export function similarPosts(post: Post, posts: Post[], limit = 2): Post[] {
  return posts
    .filter((other) => other.id !== post.id)
    .map((other) => ({ other, shared: other.data.topics.filter((topic) => post.data.topics.includes(topic)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || newestFirst(a.other, b.other))
    .slice(0, limit)
    .map(({ other }) => other);
}

/** Reading time. English is counted by word and Korean by character. */
export function minutes(body = ''): number {
  const korean = (body.match(/[\uac00-\ud7a3]/g) ?? []).length;
  const words = (body.replace(/[\uac00-\ud7a3]/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? []).length;
  return Math.max(1, Math.round(words / 220 + korean / 500));
}

export function plainText(markdown = ''): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`|~-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A saved link opens the original. It gets a page of its own only when you wrote something about it. */
export const hasPage = (item: News) => Boolean(item.body?.trim());
export const newsHref = (item: News) => (hasPage(item) || !item.data.source ? url(`/news/${item.id}/`) : item.data.source);
export const hostName = (link: string) => new URL(link).hostname.replace(/^www\./, '');
