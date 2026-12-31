// The market's switch as the website sees it, and team colours and logos for a page that is drawn in the browser. Build time only.
import { getImage } from 'astro:assets';
import settings from '../../data/market.json';
import { teamLogo } from '../logos';
import { textOn } from '../profiles';
import { season } from '../season';
import { teamColors } from '../sheet';
import { teamKey } from './names';

export const marketMode = settings.mode as 'off' | 'hidden' | 'open';
/** The market lives on the same Worker as the Race Centre's live timing. */
export const marketApi = season.liveUrl.replace(/^ws/, 'http').replace(/\/live$/, '/market');
export async function teamDress() {
  return Object.fromEntries(await Promise.all(Object.keys(teamColors).map(async (t) => {
    const l = teamLogo(t), bg = l?.bg ?? teamColors[t], filter = l?.colour ? 'none' : textOn(bg) === 'ink' ? 'brightness(0)' : 'brightness(0) invert(1)';
    return [teamKey(t), { bg, filter, logo: l && (await getImage({ src: l.src, width: 256, format: 'webp', quality: 85 })).src }];
  })));
}
