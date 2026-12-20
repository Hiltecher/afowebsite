// Cloudflare Worker entry for Joao Contracts. Discord sends every slash command and button press here over HTTP,
// so there is no bot process to keep online. Set this Worker's URL as the "Interactions Endpoint URL" in the Discord Developer Portal.
//
// Secrets (npx wrangler secret put NAME): DISCORD_PUBLIC_KEY, GITHUB_TOKEN.
// Vars (wrangler.toml): DISCORD_APP_ID, MANAGER_ROLE_ID, BOARD_ROLE_IDS, GITHUB_REPO, GITHUB_BRANCH, SITE_URL.
import { handle, type ContractsDoc, type Deps, type Interaction } from './bot';

export interface Env {
  DISCORD_PUBLIC_KEY: string;
  DISCORD_APP_ID: string;
  GITHUB_TOKEN: string;
  GITHUB_REPO: string;      // e.g. Hiltecher/afowebsite
  GITHUB_BRANCH: string;    // main
  MANAGER_ROLE_ID: string;
  BOARD_ROLE_IDS: string;   // comma-separated
  SITE_URL: string;
  PENDING: KVNamespace;
}

const PATH = 'src/data/contracts.json';

const hex = (h: string) => new Uint8Array(h.match(/../g)!.map((b) => parseInt(b, 16)));

async function verify(req: Request, body: string, key: string) {
  const sig = req.headers.get('x-signature-ed25519');
  const ts = req.headers.get('x-signature-timestamp');
  if (!sig || !ts) return false;
  try {
    const k = await crypto.subtle.importKey('raw', hex(key), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', k, hex(sig), new TextEncoder().encode(ts + body));
  } catch {
    return false;
  }
}

const b64 = {
  decode: (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, '')), (c) => c.charCodeAt(0))),
  encode: (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); },
};

function github(env: Env): Deps['github'] {
  const url = `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${PATH}`;
  const headers = { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'joao-contracts', 'x-github-api-version': '2022-11-28' };
  return {
    async read() {
      const res = await fetch(`${url}?ref=${env.GITHUB_BRANCH}`, { headers });
      if (!res.ok) throw new Error(`GitHub read failed (${res.status}).`);
      const j = (await res.json()) as { content: string; sha: string };
      return { doc: JSON.parse(b64.decode(j.content)) as ContractsDoc, sha: j.sha };
    },
    async write(doc, sha, message) {
      const res = await fetch(url, {
        method: 'PUT', headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ message, sha, branch: env.GITHUB_BRANCH, content: b64.encode(JSON.stringify(doc, null, 2) + '\n') }),
      });
      if (!res.ok) throw new Error(`GitHub write failed (${res.status}${res.status === 409 ? ' conflict' : ''}).`);
    },
  };
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method !== 'POST') return new Response('Joao Contracts is running.', { status: 200 });
    const body = await req.text();
    if (!(await verify(req, body, env.DISCORD_PUBLIC_KEY))) return new Response('Bad signature', { status: 401 });

    const deps: Deps = {
      kv: env.PENDING,
      github: github(env),
      now: () => new Date(),
      defer: (p) => ctx.waitUntil(p.catch((e) => console.error('deferred work failed', e))),
      editOriginal: async (token, payload) => {
        await fetch(`https://discord.com/api/v10/webhooks/${env.DISCORD_APP_ID}/${token}/messages/@original`, {
          method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
        });
      },
      config: {
        managerRoleId: env.MANAGER_ROLE_ID,
        boardRoleIds: env.BOARD_ROLE_IDS.split(',').map((s) => s.trim()).filter(Boolean),
        siteUrl: env.SITE_URL,
      },
    };
    try {
      const out = await handle(JSON.parse(body) as Interaction, deps);
      return Response.json(out);
    } catch (e: any) {
      console.error(e);
      return Response.json({ type: 4, data: { content: `Something went wrong: ${String(e?.message ?? e).slice(0, 300)}`, flags: 64 } });
    }
  },
};
