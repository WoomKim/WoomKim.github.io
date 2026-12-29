import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import site from '../site.config.mjs';

// These rules run on every build. A wrong date, an unknown topic or a link to a paper
// that does not exist stops the build with a message, instead of showing up on the site.

const day = z.preprocess(
  (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Write the date as 2026-12-24')
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
    }, 'This day is not on the calendar'),
);

const topics = z.array(z.enum(site.topics as [string, ...string[]])).default([]);

// Study notes and other writing. They show on the page behind "computer science".
const posts = defineCollection({
  loader: glob({ base: './content/computer-science', pattern: '**/*.md' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      date: day,
      kind: z.enum(['Study note', 'Paper note', 'Talk', 'Tutorial']),
      summary: z.string().min(1).max(300),
      topics,
      // Something the post is about, such as a GitHub page.
      link: z.url().optional(),
      cover: image().optional(),
      coverAlt: z.string().default(''),
      // Connect a post to a paper by its id. The link then shows on both pages.
      paper: reference('papers').optional(),
      draft: z.boolean().default(false),
    }),
});

const news = defineCollection({
  loader: glob({ base: './content/news', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string().min(1),
    date: day,
    kind: z.enum(['Link', 'Roundup']),
    source: z.url().optional(),
    note: z.string().max(300).default(''),
    topics,
    // The day to look at this again. It is stored here, so every device shows it.
    revisit: day.optional(),
    // Set to true for anything a program wrote. The site then says so.
    auto: z.boolean().default(false),
  }),
});

const papers = defineCollection({
  loader: file('content/papers.json'),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      // The title in the paper's own language, when that is not English.
      originalTitle: z.string().optional(),
      authors: z.array(z.string()).min(1),
      status: z.enum(['In progress', 'Submitted', 'Published']),
      year: z.number().int(),
      venue: z.string().default(''),
      abstract: z.string().default(''),
      // The paper's page at the publisher, shown first.
      link: z.object({ label: z.string(), href: z.url() }).optional(),
      pdf: z.string().optional(),
      slides: z.string().optional(),
      bibtex: z.string().optional(),
      image: image().optional(),
      imageAlt: z.string().default(''),
    }),
});

const highlights = defineCollection({
  loader: file('content/highlights.json'),
  schema: ({ image }) =>
    z.object({
      date: day,
      title: z.string().min(1),
      detail: z.string().default(''),
      link: z.object({ label: z.string(), href: z.string() }).optional(),
      image: image().optional(),
      imageAlt: z.string().default(''),
    }),
});

const resume = defineCollection({
  loader: file('content/resume.json'),
  schema: z.object({
    order: z.number(),
    heading: z.string(),
    items: z.array(z.object({ title: z.string(), when: z.string().default(''), detail: z.string().default('') })),
  }),
});

// Books and other likes, hidden behind the name at the bottom of the page.
const shelf = defineCollection({
  loader: file('content/shelf.json'),
  schema: z.object({
    order: z.number(),
    heading: z.string().min(1),
    items: z.array(z.object({ title: z.string().min(1), note: z.string().default(''), link: z.url().optional() })).min(1),
  }),
});

// Projects on the page behind "computer science". Each has a result, an article and, if it keeps changing, a log.
// The text of index.md is the article. The files in log/ are the log.
const projects = defineCollection({
  loader: glob({ base: './content/projects', pattern: '*/index.md' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      date: day,
      summary: z.string().min(1).max(300),
      topics,
      // The result: something that runs on the page, a picture, or a link. Any of them can be left out.
      demo: z.enum(['chess']).optional(),
      image: image().optional(),
      imageAlt: z.string().default(''),
      link: z.object({ label: z.string().min(1), href: z.url() }).optional(),
      draft: z.boolean().default(false),
    }),
});

const logs = defineCollection({
  loader: glob({ base: './content/projects', pattern: '*/log/*.md' }),
  schema: z.object({ title: z.string().min(1), date: day, draft: z.boolean().default(false) }),
});

export const collections = { projects, logs, posts, news, papers, highlights, resume, shelf };
