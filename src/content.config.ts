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

const writing = defineCollection({
  loader: glob({ base: './content/writing', pattern: '**/*.md' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      date: day,
      kind: z.enum(['Paper note', 'Project', 'Talk', 'Tutorial']),
      summary: z.string().min(1).max(300),
      topics,
      cover: image().optional(),
      coverAlt: z.string().default(''),
      // Connect a post to a paper or a project by its id. The link then shows on both pages.
      paper: reference('papers').optional(),
      project: reference('projects').optional(),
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
  schema: z.object({
    title: z.string().min(1),
    authors: z.array(z.string()).min(1),
    status: z.enum(['In progress', 'Submitted', 'Published']),
    year: z.number().int(),
    venue: z.string().default(''),
    abstract: z.string().default(''),
    pdf: z.string().optional(),
    slides: z.string().optional(),
    bibtex: z.string().optional(),
    project: reference('projects').optional(),
  }),
});

const projects = defineCollection({
  loader: file('content/projects.json'),
  schema: z.object({
    order: z.number(),
    name: z.string().min(1),
    // Finishes the sentence that starts with the name.
    does: z.string().min(1),
    stack: z.array(z.string()).default([]),
    repo: z.string().optional(),
    demo: z.string().optional(),
  }),
});

const highlights = defineCollection({
  loader: file('content/highlights.json'),
  schema: z.object({
    date: day,
    // Finishes the sentence "In December 2026, ..."
    text: z.string().min(1),
    href: z.string().optional(),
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

export const collections = { writing, news, papers, projects, highlights, resume };
