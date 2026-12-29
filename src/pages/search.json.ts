import { getPosts, plainText } from '../lib/site';

// The text of every post, so the search box can look inside them. It loads only when someone searches.
export async function GET() {
  const posts = await getPosts();
  const index = Object.fromEntries(
    posts.map((post) => [`computer-science/${post.id}`, `${post.data.summary} ${plainText(post.body)}`]),
  );
  return new Response(JSON.stringify(index), { headers: { 'content-type': 'application/json' } });
}
