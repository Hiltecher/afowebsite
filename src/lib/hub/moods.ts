// Which way each driver leans, for the pose on his page. Read once when the site is built, so the page never changes in front of you; it follows with the next build.
import { hubApi, hubMode } from './art';
let moods: Promise<Record<string, { v: number }>> | null = null;
export const moodsNow = () => (moods ??= hubMode !== 'open' ? Promise.resolve({}) : fetch(`${hubApi}/api/public`, { headers: { origin: 'https://afoleague.uk' }, signal: AbortSignal.timeout(8000) }).then((r) => r.json()).then((x: any) => x.moods ?? {}).catch(() => ({})));
