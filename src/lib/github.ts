// Reads a public GitHub profile. "Connecting" is a username lookup; set GITHUB_TOKEN
// in .env.local to raise the rate limit from 60 to 5000 requests an hour.

type Repo = {
  name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  fork: boolean;
  archived: boolean;
  topics?: string[];
  created_at: string;
  pushed_at: string;
};

export type GithubDigest = {
  login: string;
  name: string | null;
  bio: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  followers: number;
  publicRepos: number;
  createdAt: string;
  languages: Record<string, number>;
  repos: Array<{
    name: string;
    url: string;
    homepage: string | null;
    description: string | null;
    language: string | null;
    stars: number;
    forks: number;
    topics: string[];
    created: string;
    pushed: string;
    readme: string;
    images: string[];
  }>;
  portfolioImages: string[];
};

function headers(accept = "application/vnd.github+json"): HeadersInit {
  const h: Record<string, string> = { Accept: accept, "User-Agent": "galleryme" };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

export class GithubError extends Error {}

export async function fetchGithub(username: string): Promise<GithubDigest> {
  const login = username.trim().replace(/^@/, "").replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").split(/[/?#]/)[0];
  if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(login)) throw new GithubError(`"${username}" isn't a valid GitHub username.`);

  const userRes = await fetch(`https://api.github.com/users/${login}`, { headers: headers() });
  if (userRes.status === 404) throw new GithubError(`No GitHub account named "${login}".`);
  if (userRes.status === 403 || userRes.status === 429)
    throw new GithubError("GitHub's rate limit was reached. Add GITHUB_TOKEN to .env.local or try again in an hour.");
  if (!userRes.ok) throw new GithubError(`GitHub answered ${userRes.status} for "${login}".`);
  const user = await userRes.json();

  const repoRes = await fetch(`https://api.github.com/users/${login}/repos?per_page=100&sort=pushed`, { headers: headers() });
  const all: Repo[] = repoRes.ok ? await repoRes.json() : [];

  const languages: Record<string, number> = {};
  for (const r of all) if (!r.fork && r.language) languages[r.language] = (languages[r.language] ?? 0) + 1;

  const now = Date.now();
  const ranked = all
    .filter((r) => !r.fork && r.name.toLowerCase() !== login.toLowerCase())
    .map((r) => {
      const ageDays = (now - Date.parse(r.pushed_at)) / 86_400_000;
      const score = r.stargazers_count * 3 + r.forks_count * 2 + (r.description ? 4 : 0) + Math.max(0, 10 - ageDays / 60);
      return { r, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 16)
    .map((x) => x.r);

  const withReadmes = await Promise.all(
    ranked.map(async (r, i) => {
      let readme = "";
      let images: string[] = [];
      if (i < 12) {
        const res = await fetch(`https://api.github.com/repos/${login}/${r.name}/readme`, {
          headers: headers("application/vnd.github.raw+json"),
        });
        if (res.ok) {
          const raw = await res.text();
          images = readmeImages(raw, login, r.name);
          if (i < 8) readme = raw.replace(/<[^>]+>/g, " ").replace(/\n{3,}/g, "\n\n").slice(0, 1800);
        }
      }
      if (images.length === 0 && r.homepage && i < 8) {
        const og = await ogImage(r.homepage);
        if (og) images = [og];
      }
      return {
        name: r.name,
        url: r.html_url,
        homepage: r.homepage || null,
        description: r.description,
        language: r.language,
        stars: r.stargazers_count,
        forks: r.forks_count,
        topics: r.topics ?? [],
        created: r.created_at.slice(0, 10),
        pushed: r.pushed_at.slice(0, 10),
        readme,
        images,
      };
    }),
  );

  return {
    login: user.login,
    name: user.name,
    bio: user.bio,
    company: user.company,
    location: user.location,
    blog: user.blog || null,
    followers: user.followers,
    publicRepos: user.public_repos,
    createdAt: String(user.created_at).slice(0, 10),
    languages,
    repos: withReadmes,
    portfolioImages: user.blog ? [await ogImage(user.blog)].filter((x): x is string => !!x) : [],
  };
}

const BADGE = /shields\.io|badge|travis-ci|codecov|circleci|coveralls|gitter|david-dm|snyk|\/actions\/workflows|img\.shields|badgen|buymeacoffee|ko-fi|sponsor/i;

/** Pictures a README shows: screenshots and diagrams, not badges or icons. */
function readmeImages(md: string, owner: string, repo: string): string[] {
  const found: string[] = [];
  const re = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)|<img[^>]+src=["']([^"']+)["']/gi;
  for (const m of md.matchAll(re)) {
    let u = (m[1] || m[2] || "").trim();
    if (!u || BADGE.test(u) || /\.svg(\?|$)/i.test(u) || u.startsWith("data:")) continue;
    if (!/^https?:/i.test(u)) u = `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${u.replace(/^\.?\//, "")}`;
    u = u.replace(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\//, "https://raw.githubusercontent.com/$1/$2/");
    if (!found.includes(u)) found.push(u);
    if (found.length >= 2) break;
  }
  return found;
}

/** The share image a site sets for itself, if any. */
async function ogImage(site: string): Promise<string | null> {
  try {
    const url = /^https?:/i.test(site) ? site : `https://${site}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500), headers: { "User-Agent": "galleryme" } });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
    const html = (await res.text()).slice(0, 200_000);
    const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/i) ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
    return m ? new URL(m[1], url).toString() : null;
  } catch {
    return null;
  }
}
