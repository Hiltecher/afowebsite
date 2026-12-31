// Swear words and slurs, in the languages of the grid. A word list and nothing else: it can't tell when somebody is unkind in clean words, which is why
// administrators can always take a quote down. The words are written thirteen letters along, so that nobody has to read them here.
const turn = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97)).split(/\s+/);
/** Bad wherever they are in a word. */
const ANYWHERE = turn('shpx shx sipx zbgureshpx fuvg ohyyfu phag ovgpu nffubyr nefrubyr jnaxre obyybpx qvpxurnq onfgneq fyhg juber avttre avttn snttbg ergneq genaal puvax xvxr fcnfgvp pbpxfhpx gjng chffl wrexbss xnaxre xybbgmnx tbqireqbzz ubrerawbat zbatbby nefpuybpu fpurvff jvpufre uherafbua sbgmr zvfftroheg fpujhpugry uvwbqrchgn uvwhrchgn tvyvcbyynf pnoeba craqrwb znevpba zvreqn puvatnq phyreb svyubqnchgn pnenyub sbqn zreqn phmnb ivnqb fgebamb inssnaphyb pnmmb chggnan pbtyvba gebvn sebpvb raphyé raphyr pbaaneq fnybcr chgnva ongneq xhejn puhw cvreqby wronp fxhej cvmqn fcvreqny bebfch fvxgve crmrirax lneenx nzpvx xhenp wrorz wrobgr tbiab oylng oylnq plxn cvqbe cvqne rony vqvanuhv anuhv nzvanxbl sphx'.normalize('NFKD').replace(/[\u0300-\u036f]/g, ''));
/** Bad only as a whole word: they are part of innocent ones. */
const WHOLE = new Set(turn('sx sxf sxa sxva sxvat sxrq sxbss sxh sxbss rssbss pbpx pbpxf qvpx qvpxf cevpx cevpxf snt sntf pbba pbbaf fcvp fcvpf tbbx tbbxf jnax jnaxf gvg gvgf encr encrq encvfg anmv uvgyre urvy xlf fgsh tgsb jgs spx spxvat sxa fug phz fynt fyntf gjngf abapr abaprf cvff cvffrq cvffvat nefr nff nffrf wnpxnff qhzonff ubre ubrera xhg xhgjvws syvxxre artre shuere uher uhera ahggr chgn chgb chgnf wbqre cbeen chggnar zreqr chgr fvxvx nzx xhein wrov grevat glshf cnxv cnxvf cvpxn fhxn crqre tning'));
/** Innocent words, names and places with a bad one inside. */
const FINE = /scunthorpe|shitake|shiitake|mishit|fukuoka|fukushima|fukuda|fukui|snigger/g;
const LOOKS: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '$': 's', '!': 'i', '€': 'e', 'ı': 'i', 'ß': 'ss', 'ø': 'o', 'ł': 'l', 'đ': 'd' };
const plain = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const swap = (t: string) => [...t].map((c) => LOOKS[c] ?? c).join('');
/** The first thing in it that can't be printed, or nothing. `known`: names that are always fine, whatever they look like. */
export function foul(text: string, known: string[] = []): string | undefined {
  let t = plain(text); for (const n of known) for (const w of plain(n).split(/[^\p{L}\p{N}]+/u)) if (w.length > 2) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, 'gu'), ' ');
  // Letters with something between them, one by one: "s h i t", "s.h.i.t".
  t = t.replace(/(?<![\p{L}\p{N}])(?:[\p{L}\p{N}$!][\s.\-_*/]+){2,}[\p{L}\p{N}$!](?![\p{L}\p{N}])/gu, (m) => m.replace(/[\s.\-_*/]/g, ''));
  for (const raw of t.split(/[^\p{L}\p{N}$!€'’*]+/u)) {
    const bare = raw.replace(/['’]s$/, '').replace(/['’*]/g, '').replace(/!+$/, ''); if (!bare) continue;
    for (const w of new Set([bare, /[a-z]/.test(bare) ? swap(bare) : bare])) {
      const once = w.replace(/(.)\1+/g, '$1'), twice = w.replace(/(.)\1{2,}/g, '$1$1');
      if (WHOLE.has(w) || WHOLE.has(twice) || (once !== w && w.length - once.length > 1 && WHOLE.has(once))) return raw;
      for (const x of [twice, once]) { const y = x.replace(FINE, ''); if (ANYWHERE.some((b) => y.includes(b) || (x === once && y.includes(b.replace(/(.)\1+/g, '$1')) && b.replace(/(.)\1+/g, '$1').length > 3))) return raw; }
    }
  }
  return undefined;
}
