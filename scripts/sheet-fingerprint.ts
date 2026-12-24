// Prints one hash of every workbook tab the site reads. The sheet-change workflow compares it with the
// last run's hash and only asks Cloudflare to rebuild when the data changed. A tab that cannot be read
// contributes its HTTP status, so a broken tab doesn't trigger a rebuild every half hour.
import { createHash } from 'node:crypto';
import { sheetUrls } from '../src/lib/sheet';

const hash = createHash('sha256');
for (const url of sheetUrls()) {
  try {
    const res = await fetch(url);
    hash.update(`${url}\n${res.status}\n${res.ok ? await res.text() : ''}\n`);
  } catch (e) {
    hash.update(`${url}\nfetch-error\n`);
  }
}
console.log(hash.digest('hex'));
