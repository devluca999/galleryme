import { randomBytes } from "node:crypto";

// Starts "Sign in with GitHub". Only the public identity is requested; no repo access.
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const id = process.env.GITHUB_CLIENT_ID;
  if (!id) return Response.redirect(`${origin}/?gh_error=setup#commission`, 302);
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", id);
  url.searchParams.set("redirect_uri", `${origin}/api/github/callback`);
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false");
  return new Response(null, {
    status: 302,
    headers: {
      Location: url.toString(),
      "Set-Cookie": `gh_state=${state}; Path=/api/github; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
}
