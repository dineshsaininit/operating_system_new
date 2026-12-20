/**
 * Public city notices: placement, expiry, translation and validation rules, plus the synthetic demo seed.
 * Shared by the backend and the frontend mock. Pure functions only.
 *
 * DEMO DATA: every seeded notice and source is fictional. Source links use the reserved example.invalid domain,
 * which can never resolve, and every item is flagged demo: true so the UI labels it.
 */
import type { Lang } from '../types/index.js';
import type { CityNotice, NoticeArea, NoticeInput, NoticeKind, NoticeSeverity, NoticeSource, NoticeTranslation } from './officeTypes.js';

export const NOTICE_KINDS: NoticeKind[] = ['warning', 'official-notice', 'news'];
export const NOTICE_SEVERITIES: NoticeSeverity[] = ['severe', 'moderate', 'info'];
export const NOTICE_AREAS: NoticeArea[] = ['wards', 'citywide', 'unknown'];

export const isExpired = (n: CityNotice, now = new Date()) => !!n.expiresAt && new Date(n.expiresAt) < now;
export const isLive = (n: CityNotice, now = new Date()) => n.status !== 'withdrawn' && !isExpired(n, now);

/** At most one: the newest live severe warning. */
export function pickSevereWarning(notices: CityNotice[], now = new Date()): CityNotice | null {
  return notices
    .filter((n) => n.kind === 'warning' && n.severity === 'severe' && isLive(n, now))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0] ?? null;
}

/**
 * Where a notice appears.
 *  - "all": every located notice once (multi-ward items are not repeated); unknown-location items go to "checking".
 *  - a ward id: notices for that ward plus citywide ones. Unknown-location items never appear in a ward view.
 */
export function placeNotices(notices: CityNotice[], ward: string): { located: CityNotice[]; checking: CityNotice[] } {
  if (ward === 'all') return { located: notices.filter((n) => n.area !== 'unknown'), checking: notices.filter((n) => n.area === 'unknown') };
  return { located: notices.filter((n) => n.area === 'citywide' || (n.area === 'wards' && n.wards.includes(ward))), checking: [] };
}

export function matchesSearch(n: CityNotice, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const hay = [n.title, n.summary, n.sourceName, n.correctionNote ?? '', ...n.wards, ...n.translations.filter((t) => !t.heldForReview).flatMap((t) => [t.title, t.summary])].join(' ').toLowerCase();
  return hay.includes(s);
}

/** Text to show in the reader's language. A held translation is never shown: the original is shown instead. */
export function localized(n: CityNotice, lang: Lang): { title: string; summary: string; state: 'original' | 'translated' | 'held' | 'missing' } {
  if (lang === n.sourceLanguage) return { title: n.title, summary: n.summary, state: 'original' };
  const t = n.translations.find((x) => x.lang === lang);
  if (t && !t.heldForReview) return { title: t.title, summary: t.summary, state: 'translated' };
  return { title: n.title, summary: n.summary, state: t ? 'held' : 'missing' };
}

const isIso = (v: unknown) => typeof v === 'string' && !isNaN(+new Date(v));
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Validates input from the add / correct forms. Returns field errors (empty object when valid) and the clean value. */
export function validateNoticeInput(b: Record<string, unknown>, sourceIds: string[], wardIds: string[]): { errors: Record<string, string>; value: NoticeInput } {
  const errors: Record<string, string> = {};
  const value: NoticeInput = {
    title: str(b.title).slice(0, 200),
    summary: str(b.summary).slice(0, 1000),
    sourceId: str(b.sourceId),
    kind: b.kind as NoticeKind,
    severity: b.severity as NoticeSeverity,
    area: b.area as NoticeArea,
    wards: Array.isArray(b.wards) ? [...new Set(b.wards.map(String))] : [],
    eventStart: str(b.eventStart) || undefined,
    eventEnd: str(b.eventEnd) || undefined,
    expiresAt: str(b.expiresAt) || undefined,
  };
  if (value.title.length < 3) errors.title = 'Required';
  if (value.summary.length < 3) errors.summary = 'Required';
  if (!sourceIds.includes(value.sourceId)) errors.sourceId = 'Unknown source';
  if (!NOTICE_KINDS.includes(value.kind)) errors.kind = NOTICE_KINDS.join(', ');
  if (!NOTICE_SEVERITIES.includes(value.severity)) errors.severity = NOTICE_SEVERITIES.join(', ');
  if (!NOTICE_AREAS.includes(value.area)) errors.area = NOTICE_AREAS.join(', ');
  if (value.area === 'wards') {
    if (!value.wards.length) errors.wards = 'Choose at least one ward';
    else if (value.wards.some((w) => !wardIds.includes(w))) errors.wards = `Wards must be from: ${wardIds.join(', ')}`;
  } else value.wards = [];
  for (const k of ['eventStart', 'eventEnd', 'expiresAt'] as const) if (value[k] && !isIso(value[k])) errors[k] = 'ISO-8601 date';
  if (value.eventStart && value.eventEnd && !errors.eventStart && !errors.eventEnd && new Date(value.eventEnd) < new Date(value.eventStart)) errors.eventEnd = 'Ends before it starts';
  return { errors, value };
}

/** Translations entered by the office. A translation is held for review unless the person entering it marks it checked. */
export function cleanTranslations(raw: unknown, sourceLanguage: Lang): NoticeTranslation[] {
  if (!Array.isArray(raw)) return [];
  const out: NoticeTranslation[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const lang = r?.lang as Lang;
    if (!['en', 'mr', 'hi'].includes(lang) || lang === sourceLanguage || out.some((x) => x.lang === lang)) continue;
    const title = str(r.title).slice(0, 200), summary = str(r.summary).slice(0, 1000);
    if (!title || !summary) continue;
    out.push({ lang, title, summary, heldForReview: r.checked !== true });
  }
  return out;
}

// ───────────────────────────── Synthetic demo seed ─────────────────────────────
type At = (dayOffset: number, hhmm?: string) => string;
type Ago = (min: number) => string;

export function createCityNoticeSeed(at: At, minutesAgo: Ago): { notices: CityNotice[]; sources: NoticeSource[] } {
  const sources: NoticeSource[] = [
    { id: 'SRC-1', name: 'Weather office (demo)', url: 'https://weather.example.invalid', language: 'en', demo: true, lastSuccessAt: minutesAgo(40), available: true },
    { id: 'SRC-2', name: 'Municipal water department (demo)', url: 'https://water.example.invalid', language: 'mr', demo: true, lastSuccessAt: minutesAgo(180), available: true },
    { id: 'SRC-3', name: 'Ward office notice board (demo)', url: 'https://ward-notices.example.invalid', language: 'en', demo: true, lastSuccessAt: minutesAgo(600), available: true },
    { id: 'SRC-4', name: 'City news desk (demo)', url: 'https://news.example.invalid', language: 'en', demo: true, lastSuccessAt: at(-1, '18:00'), available: false },
    { id: 'SRC-5', name: 'Health camp notices (demo)', url: 'https://health.example.invalid', language: 'hi', demo: true, lastSuccessAt: minutesAgo(1500), available: true },
  ];
  const src = Object.fromEntries(sources.map((s) => [s.id, s]));
  const tr = (lang: Lang, title: string, summary: string, heldForReview = false): NoticeTranslation => ({ lang, title, summary, heldForReview });
  const base = (id: string, sourceId: string, p: Partial<CityNotice> & Pick<CityNotice, 'title' | 'summary' | 'kind' | 'severity' | 'area' | 'publishedAt'>): CityNotice => ({
    id, sourceId, sourceName: src[sourceId].name, sourceUrl: `${src[sourceId].url}/${id}`, sourceLanguage: src[sourceId].language, demo: true,
    wards: [], status: 'active', history: [{ at: p.publishedAt, change: 'entered' }], translations: [], enteredBy: 'office', updatedAt: p.publishedAt, ...p,
  });

  const notices: CityNotice[] = [
    base('CN-01', 'SRC-1', {
      kind: 'warning', severity: 'severe', area: 'citywide', publishedAt: minutesAgo(95), eventStart: at(0, '15:00'), eventEnd: at(1, '06:00'), expiresAt: at(1, '09:00'),
      title: 'Heavy rain warning for the city',
      summary: 'Very heavy rain expected from 15:00 today to 06:00 tomorrow. Avoid low-lying roads. Demo notice.',
      translations: [
        tr('mr', 'शहरासाठी अतिवृष्टीचा इशारा', 'आज 15:00 ते उद्या 06:00 पर्यंत अतिमुसळधार पावसाची शक्यता. सखल भागातील रस्ते टाळा. प्रात्यक्षिक सूचना.'),
        tr('hi', 'शहर के लिए भारी वर्षा की चेतावनी', 'आज 15:00 से कल 06:00 तक बहुत भारी बारिश की संभावना। निचले इलाकों की सड़कों से बचें। डेमो सूचना।'),
      ],
    }),
    base('CN-02', 'SRC-2', {
      kind: 'official-notice', severity: 'moderate', area: 'wards', wards: ['W2', 'W3'], publishedAt: minutesAgo(180), eventStart: at(1, '10:00'), eventEnd: at(1, '18:00'), expiresAt: at(1, '19:00'),
      title: 'प्रभाग W2 व W3 मध्ये पाणीपुरवठा बंद',
      summary: 'जलवाहिनी दुरुस्तीसाठी उद्या 10:00 ते 18:00 पाणीपुरवठा बंद राहील. आधीच पाणी साठवून ठेवा. प्रात्यक्षिक सूचना.',
      translations: [
        tr('en', 'Water supply off in Wards W2 and W3', 'Supply will be off tomorrow from 10:00 to 18:00 for pipeline repair. Store water in advance. Demo notice.'),
        tr('hi', 'वार्ड W2 और W3 में जलापूर्ति बंद', 'पाइपलाइन मरम्मत के लिए कल 10:00 से 18:00 तक जलापूर्ति बंद रहेगी। पहले से पानी भर लें। डेमो सूचना।', true),
      ],
    }),
    base('CN-03', 'SRC-3', {
      kind: 'official-notice', severity: 'info', area: 'wards', wards: ['W1'], publishedAt: minutesAgo(600), eventStart: at(0, '22:00'), eventEnd: at(1, '05:00'), expiresAt: at(1, '06:00'),
      title: 'Ward W1: one lane closed for drain work',
      summary: 'One lane of the market road is closed from 22:00 tonight to 05:00. Diversion signs are in place. Demo notice.',
      translations: [
        tr('mr', 'प्रभाग W1: नाल्याच्या कामासाठी एक मार्गिका बंद', 'आज रात्री 22:00 ते पहाटे 05:00 पर्यंत बाजार रस्त्याची एक मार्गिका बंद. वळणाचे फलक लावले आहेत. प्रात्यक्षिक सूचना.'),
        tr('hi', 'वार्ड W1: नाला कार्य के लिए एक लेन बंद', 'आज रात 22:00 से सुबह 05:00 तक बाज़ार सड़क की एक लेन बंद रहेगी। डायवर्जन के संकेत लगे हैं। डेमो सूचना।'),
      ],
    }),
    base('CN-04', 'SRC-4', {
      kind: 'news', severity: 'moderate', area: 'unknown', publishedAt: minutesAgo(70),
      title: 'Fallen tree reported blocking a road',
      summary: 'A caller reported a fallen tree blocking a road. The ward has not been confirmed yet. Demo notice.',
      translations: [
        tr('mr', 'रस्त्यावर झाड पडल्याची माहिती', 'रस्त्यावर झाड पडून वाहतूक अडल्याची माहिती मिळाली आहे. प्रभाग अजून निश्चित झालेला नाही. प्रात्यक्षिक सूचना.'),
        tr('hi', 'सड़क पर पेड़ गिरने की सूचना', 'एक कॉल करने वाले ने सड़क पर पेड़ गिरने की सूचना दी है। वार्ड अभी तय नहीं हुआ है। डेमो सूचना।'),
      ],
    }),
    base('CN-05', 'SRC-3', {
      kind: 'official-notice', severity: 'info', area: 'wards', wards: ['W4'], publishedAt: at(-8, '09:00'), eventStart: at(-7, '07:00'), eventEnd: at(-7, '10:00'), expiresAt: at(-6, '00:00'),
      title: 'Ward W4: mosquito fogging drive',
      summary: 'Fogging in residential lanes from 07:00 to 10:00. Keep windows closed during the drive. Demo notice.',
      translations: [tr('mr', 'प्रभाग W4: डास निर्मूलन धुरीकरण मोहीम', 'सकाळी 07:00 ते 10:00 निवासी गल्ल्यांमध्ये धुरीकरण. मोहिमेदरम्यान खिडक्या बंद ठेवा. प्रात्यक्षिक सूचना.')],
    }),
    base('CN-06', 'SRC-1', {
      kind: 'warning', severity: 'moderate', area: 'citywide', publishedAt: minutesAgo(300), expiresAt: minutesAgo(-360), status: 'corrected',
      title: 'High tide at 13:42 today',
      summary: 'Waves up to 4.5 m are expected at 13:42. Keep away from the sea front. Demo notice.',
      correctionNote: 'Tide time corrected from 11:42 to 13:42 after the source issued a correction.',
      history: [
        { at: minutesAgo(300), change: 'entered' },
        { at: minutesAgo(200), change: 'corrected', note: 'Tide time corrected from 11:42 to 13:42 after the source issued a correction.', previous: { title: 'High tide at 11:42 today', summary: 'Waves up to 4.5 m are expected at 11:42. Keep away from the sea front. Demo notice.', severity: 'moderate', area: 'citywide', wards: [] } },
      ],
      updatedAt: minutesAgo(200),
      translations: [
        tr('mr', 'आज 13:42 वाजता मोठी भरती', '13:42 वाजता 4.5 मीटरपर्यंत लाटा अपेक्षित. समुद्रकिनाऱ्यापासून दूर राहा. प्रात्यक्षिक सूचना.'),
        tr('hi', 'आज 13:42 बजे ऊँचा ज्वार', '13:42 बजे 4.5 मीटर तक ऊँची लहरें संभव। समुद्र तट से दूर रहें। डेमो सूचना।', true),
      ],
    }),
    base('CN-07', 'SRC-2', {
      kind: 'official-notice', severity: 'moderate', area: 'wards', wards: ['W1'], publishedAt: minutesAgo(900), status: 'withdrawn', expiresAt: at(2, '00:00'),
      title: 'प्रभाग W1 मध्ये उद्या पाणीकपात',
      summary: 'उद्या 09:00 ते 13:00 पाणीकपात राहील. प्रात्यक्षिक सूचना.',
      correctionNote: 'Withdrawn: issued in error. There is no water cut in Ward W1.',
      history: [
        { at: minutesAgo(900), change: 'entered' },
        { at: minutesAgo(820), change: 'withdrawn', note: 'Withdrawn: issued in error. There is no water cut in Ward W1.' },
      ],
      updatedAt: minutesAgo(820),
      translations: [
        tr('en', 'Water cut in Ward W1 tomorrow', 'Water cut tomorrow from 09:00 to 13:00. Demo notice.'),
        tr('hi', 'वार्ड W1 में कल पानी कटौती', 'कल 09:00 से 13:00 तक पानी कटौती रहेगी। डेमो सूचना।'),
      ],
    }),
    base('CN-08', 'SRC-4', {
      kind: 'news', severity: 'info', area: 'wards', wards: ['W4'], publishedAt: at(-1, '16:30'), expiresAt: at(4, '18:00'),
      title: 'Public consultation on the Ward W4 market plan',
      summary: 'Residents may give written suggestions at the ward office for the next four days. Demo notice.',
      translations: [
        tr('mr', 'प्रभाग W4 बाजार आराखड्यावर जनसुनावणी', 'रहिवासी पुढील चार दिवस प्रभाग कार्यालयात लेखी सूचना देऊ शकतात. प्रात्यक्षिक सूचना.', true),
        tr('hi', 'वार्ड W4 बाज़ार योजना पर जन परामर्श', 'निवासी अगले चार दिन वार्ड कार्यालय में लिखित सुझाव दे सकते हैं। डेमो सूचना।', true),
      ],
    }),
    base('CN-09', 'SRC-2', {
      kind: 'official-notice', severity: 'info', area: 'citywide', publishedAt: at(-3, '11:00'), expiresAt: at(20, '23:59'),
      title: 'मालमत्ता कर भरण्याची अंतिम मुदत',
      summary: 'चालू सहामाहीचा मालमत्ता कर महिनाअखेरपर्यंत भरावा. प्रात्यक्षिक सूचना.',
      translations: [
        tr('en', 'Property tax due date', 'Property tax for the current half-year is due by the end of the month. Demo notice.'),
        tr('hi', 'संपत्ति कर भुगतान की अंतिम तिथि', 'चालू छमाही का संपत्ति कर महीने के अंत तक जमा करें। डेमो सूचना।'),
      ],
    }),
    base('CN-10', 'SRC-1', {
      kind: 'warning', severity: 'moderate', area: 'wards', wards: ['W3', 'W4'], publishedAt: minutesAgo(50), eventStart: minutesAgo(30), eventEnd: minutesAgo(-720), expiresAt: minutesAgo(-720),
      title: 'Strong wind advisory for Wards W3 and W4',
      summary: 'Gusts up to 60 km/h expected for the next 12 hours. Secure hoardings and loose roofing. Demo notice.',
      translations: [
        tr('mr', 'प्रभाग W3 व W4 साठी जोरदार वाऱ्याचा इशारा', 'पुढील 12 तास ताशी 60 किमी पर्यंत वेगाने वारे. होर्डिंग व सैल पत्रे सुरक्षित करा. प्रात्यक्षिक सूचना.'),
        tr('hi', 'वार्ड W3 और W4 के लिए तेज़ हवा की सलाह', 'अगले 12 घंटों में 60 किमी/घंटा तक तेज़ हवा संभव। होर्डिंग और ढीली छतें सुरक्षित करें। डेमो सूचना।'),
      ],
    }),
    base('CN-11', 'SRC-1', {
      kind: 'warning', severity: 'severe', area: 'citywide', publishedAt: at(-2, '17:00'), eventStart: at(-2, '18:00'), eventEnd: at(-1, '06:00'), expiresAt: at(-1, '08:00'),
      title: 'Heavy rain warning (previous spell)',
      summary: 'Very heavy rain expected overnight. This warning has expired. Demo notice.',
      translations: [
        tr('mr', 'अतिवृष्टीचा इशारा (मागील)', 'रात्रभर अतिमुसळधार पावसाची शक्यता. या इशाऱ्याची मुदत संपली आहे. प्रात्यक्षिक सूचना.'),
        tr('hi', 'भारी वर्षा की चेतावनी (पिछली)', 'रात भर बहुत भारी बारिश की संभावना। इस चेतावनी की अवधि समाप्त हो चुकी है। डेमो सूचना।'),
      ],
    }),
    base('CN-12', 'SRC-5', {
      kind: 'news', severity: 'info', area: 'wards', wards: ['W2', 'W4'], publishedAt: at(-1, '10:00'), eventStart: at(3, '10:00'), eventEnd: at(3, '16:00'), expiresAt: at(3, '17:00'),
      title: 'वार्ड W2 और W4 में टीकाकरण शिविर',
      summary: 'तीन दिन बाद 10:00 से 16:00 तक सामुदायिक हॉल में निःशुल्क टीकाकरण शिविर। डेमो सूचना।',
      translations: [
        tr('en', 'Vaccination camp in Wards W2 and W4', 'Free vaccination camp at the community hall in three days, from 10:00 to 16:00. Demo notice.'),
        tr('mr', 'प्रभाग W2 व W4 मध्ये लसीकरण शिबिर', 'तीन दिवसांनी 10:00 ते 16:00 सामुदायिक सभागृहात मोफत लसीकरण शिबिर. प्रात्यक्षिक सूचना.'),
      ],
    }),
  ];
  return { notices, sources };
}
