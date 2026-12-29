import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import site from '../../site.config.mjs';
import { getNews, getPosts, newsHref, url } from './site';

type Part = 'posts' | 'news';

export async function feed(context: APIContext, title: string, parts: Part[]) {
  const posts = parts.includes('posts')
    ? (await getPosts()).map(({ id, data }) => ({
        title: data.title,
        description: data.summary,
        link: url(`/computer-science/${id}/`),
        date: data.date,
        categories: [data.kind, ...data.topics],
      }))
    : [];
  const news = parts.includes('news')
    ? (await getNews()).map((item) => ({
        title: item.data.title,
        description: item.data.note,
        link: newsHref(item),
        date: item.data.date,
        categories: [item.data.kind, ...item.data.topics],
      }))
    : [];

  return rss({
    title,
    description: site.description,
    site: new URL(url('/'), context.site!).href,
    items: [...posts, ...news]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(({ date, ...item }) => ({ ...item, pubDate: new Date(`${date}T00:00:00Z`) })),
  });
}
