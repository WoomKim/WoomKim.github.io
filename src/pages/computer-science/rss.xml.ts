import type { APIContext } from 'astro';
import site from '../../../site.config.mjs';
import { feed } from '../../lib/feed';

export const GET = (context: APIContext) => feed(context, `${site.name}, computer science`, ['posts']);
