import { inYear, add, DAYS, dow, type ISO } from '@/lib/date';

export interface NextStep { text: string; due?: ISO }

export const VERBS = new Set(('add agree analyse analyze announce answer apply approve arrange ask assemble assign attach attend audit backup bake book borrow brief bring build buy calculate call cancel change charge chase check choose clean clear close collect compare complete compile confirm connect contact cook copy correct create cut decide declutter define delete deliver deposit design discuss donate download draft drop email empty enrol enroll estimate explain file fill finalise finalize find finish fix follow forward gather get give go hand hire install interview invite invoice join list make measure meet message move negotiate note notify open order organise organize outline pack paint park pay phone pick plan post practise practice prepare print publish pull push read rebook recheck record reduce refill register remind remove renew rent repair replace reply report request research reschedule reserve return review revise rewrite ring save scan schedule search sell send set settle share ship shop shortlist sign sketch sort speak start stop study submit subscribe summarise summarize sweep switch take talk tell test text thank throw tidy track transfer try turn unsubscribe update upload verify visit wash water whatsapp wire write').split(' '));

const BULLET = /^\s*(?:(?:[-*•+]|\d{1,3}[.)])\s+(?:\[([ xX]?)\]\s*)?|\[([ xX]?)\]\s*)(.*)$/;
const PHRASE = /\b(?:(?:i|we)\s+)?(?:need(?:s)? to|have to|has to|got to|gotta|must|should|remember to|don['’]?t forget to|do not forget to)\s+(.+)$/i;
const LEAD = /^(?:(?:todo|to do|action|next)\s*[:\-]\s*|(?:also|then|and|please|pls|so|finally)\s+)+/i;
const DATE = /(?:\b(by|on|before|next|this|due)\s+)?\b(today|tonight|tomorrow|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b(?!['’]s)/gi;

function dateFor(word: string, prefix: string | undefined, today: ISO): ISO {
  const w = word.toLowerCase();
  if (w === 'today' || w === 'tonight') return today;
  if (w === 'tomorrow') return add(today, 1);
  const n = (DAYS.findIndex((d) => d.toLowerCase() === w) - dow(today) + 7) % 7;
  return add(today, prefix?.toLowerCase() === 'next' && n === 0 ? 7 : n);
}

/** Pulls a date out only when it reads as one: after "by/on/before…", or at either end. */
function takeDate(text: string, today: ISO): NextStep {
  for (const m of text.matchAll(DATE)) {
    const before = text.slice(0, m.index).trim(); const after = text.slice(m.index + m[0].length).replace(/^[\s.,!?;:]+/, '');
    if (!m[1] && before && after) continue;
    const rest = `${before} ${after}`.replace(/\s+/g, ' ').replace(/^[,:\-\s]+|[,:\-\s]+$/g, '');
    const due = dateFor(m[2], m[1], today); if (!inYear(due)) return { text }; // keep the words, drop a date in another year
    return { text: rest, due };
  }
  return { text };
}

function tidy(raw: string, today: ISO): NextStep | null {
  let t = raw.trim().replace(LEAD, '');
  t = t.match(new RegExp(`^${PHRASE.source}`, 'i'))?.[1] ?? t;
  const step = takeDate(t.replace(/[\s.;,!?:]+$/, ''), today);
  const text = step.text.replace(LEAD, '').trim();
  if (text.length < 3) return null;
  return { ...step, text: text[0].toUpperCase() + text.slice(1) };
}

const firstWord = (s: string) => s.toLowerCase().match(/^[a-z]+/)?.[0] ?? '';

/** Likely actions in a note, in reading order, without duplicates. A script, not a model. */
export function extractSteps(body: string, today: ISO): NextStep[] {
  const found: (NextStep | null)[] = [];
  for (const line of body.split('\n')) {
    const bullet = line.match(BULLET);
    if (bullet) { if ((bullet[1] ?? bullet[2])?.toLowerCase() !== 'x') found.push(tidy(bullet[3], today)); continue; }
    for (const sentence of line.split(/(?<=[.;!?])\s+/)) {
      const s = sentence.trim(); const lead = s.replace(LEAD, '');
      const phrase = s.match(PHRASE)?.[1];
      if (phrase) { if (!/^(not|have been|be )/i.test(phrase)) found.push(tidy(phrase, today)); }
      // "Email from Sam" is a heading, not an action.
      else if (VERBS.has(firstWord(lead)) && /^\S+\s+(?!(?:from|of|was|is|are|were)\b)\S/i.test(lead)) found.push(tidy(lead, today));
    }
  }
  const seen = new Set<string>();
  return found.filter((f): f is NextStep => { if (!f) return false; const k = f.text.toLowerCase().replace(/\W+/g, ' '); if (seen.has(k)) return false; seen.add(k); return true; });
}
