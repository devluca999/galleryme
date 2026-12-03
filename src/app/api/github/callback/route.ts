// Finishes "Sign in with GitHub": swaps the code for a token, reads the username, then drops the token.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const back = (q: string) =>
    new Response(null, { status: 302, headers: { Location: `${u.origin}/?${q}#commission`, "Set-Cookie": "gh_state=; Path=/api/github; Max-Age=0" } });
  const state = u.searchParams.get("state");
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)gh_state=([a-f0-9]+)/)?.[1];
  const code = u.searchParams.get("code");
  if (!code || !state || state !== cookie) return back("gh_error=state");
  try {
    const tok = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code }),
    }).then((r) => r.json());
    if (!tok.access_token) return back("gh_error=denied");
    const user = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${tok.access_token}`, "User-Agent": "galleryme", Accept: "application/vnd.github+json" },
    }).then((r) => r.json());
    if (!user.login) return back("gh_error=denied");
    return back(`gh=${encodeURIComponent(user.login)}`);
  } catch {
    return back("gh_error=failed");
  }
}
