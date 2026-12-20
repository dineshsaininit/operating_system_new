/**
 * Public city notices (Mumbai page). A separate collection with its own public read route.
 *
 *  - Read: anyone, no sign-in (GET /public/city-notices). The response is built from an explicit field list,
 *    so it can never carry case, task, visitor or staff data, even if the stored object gains fields later.
 *  - Write: only the executive's office (ROLE-01, ROLE-02, ROLE-03). Every write is audited with the actor's name;
 *    the notice itself only records "entered by office".
 *  - There is no automatic fetching from any source. "Last successful update" is the last time the office
 *    entered or confirmed a notice from that source.
 */
import { Router } from 'express';
import type { RoleId } from '../../../frontend/src/types/index.js';
import type { CityNotice, NoticeSource, PublicNotice } from '../../../frontend/src/shared/officeTypes.js';
import { cleanTranslations, validateNoticeInput } from '../../../frontend/src/shared/cityNotices.js';
import { audit } from '../audit.js';
import { actorOf, allow } from '../auth.js';
import { find } from '../domain.js';
import { fail, requireFields } from '../errors.js';
import { db } from '../store.js';
import { nextSeq, now } from '../util.js';
import { officeData } from '../officeData.js';

export const notices = Router();
const WRITERS: RoleId[] = ['ROLE-01', 'ROLE-02', 'ROLE-03'];

const wardIds = () => db().wards.map((w) => w.id);

/** Explicit public shape. Add a field here only if it is public information about the notice itself. */
export function publicNotice(n: CityNotice): PublicNotice {
  return {
    id: n.id, title: n.title, summary: n.summary, sourceId: n.sourceId, sourceName: n.sourceName, sourceUrl: n.sourceUrl,
    sourceLanguage: n.sourceLanguage, demo: n.demo, kind: n.kind, severity: n.severity, publishedAt: n.publishedAt,
    eventStart: n.eventStart, eventEnd: n.eventEnd, expiresAt: n.expiresAt, area: n.area, wards: [...n.wards],
    status: n.status, correctionNote: n.correctionNote, enteredBy: 'office', updatedAt: n.updatedAt,
    history: n.history.map((h) => ({ at: h.at, change: h.change, note: h.note, previous: h.previous ? { ...h.previous, wards: [...h.previous.wards] } : undefined })),
    translations: n.translations.map((t) => ({ lang: t.lang, title: t.title, summary: t.summary, heldForReview: t.heldForReview })),
  };
}
const publicSource = (s: NoticeSource): NoticeSource => ({ id: s.id, name: s.name, url: s.url, language: s.language, demo: s.demo, lastSuccessAt: s.lastSuccessAt, available: s.available });

notices.get('/public/city-notices', (_req, res) => {
  const d = officeData();
  res.json({
    generatedAt: now(),
    notices: [...d.cityNotices].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map(publicNotice),
    sources: d.noticeSources.map(publicSource),
    wardIds: wardIds(),
  });
});

function sourceOf(id: string): NoticeSource {
  return find(officeData().noticeSources, id, 'Source');
}

function validated(body: Record<string, unknown>) {
  const { errors, value } = validateNoticeInput(body, officeData().noticeSources.map((s) => s.id), wardIds());
  if (Object.keys(errors).length) fail(422, `Check these fields: ${Object.keys(errors).join(', ')}`, errors);
  return value;
}

notices.post('/city-notices', allow(...WRITERS), (req, res) => {
  const v = validated(req.body ?? {});
  const s = sourceOf(v.sourceId);
  const d = officeData();
  const at = now();
  const n: CityNotice = {
    id: nextSeq(d.cityNotices.map((x) => x.id), 'CN', 1, 2),
    ...v, sourceName: s.name, sourceUrl: typeof req.body.sourceUrl === 'string' && /^https?:\/\//.test(req.body.sourceUrl) ? req.body.sourceUrl.slice(0, 500) : s.url,
    sourceLanguage: s.language, demo: s.demo, publishedAt: at, status: 'active', history: [{ at, change: 'entered' }],
    translations: cleanTranslations(req.body.translations, s.language), enteredBy: 'office', updatedAt: at,
  };
  d.cityNotices.unshift(n);
  s.lastSuccessAt = at; s.available = true;
  audit(actorOf(req), 'notice.create', `${n.id} — ${n.title}`);
  res.status(201).json(publicNotice(n));
});

notices.post('/city-notices/:id/correct', allow(...WRITERS), (req, res) => {
  const n = find(officeData().cityNotices, req.params.id, 'Notice');
  if (n.status === 'withdrawn') fail(409, 'A withdrawn notice cannot be corrected. Enter a new notice instead.');
  requireFields(req.body, 'note');
  const v = validated({ ...req.body, sourceId: n.sourceId });
  const note = String(req.body.note).trim().slice(0, 500);
  const at = now();
  n.history.push({ at, change: 'corrected', note, previous: { title: n.title, summary: n.summary, severity: n.severity, area: n.area, wards: [...n.wards] } });
  Object.assign(n, { title: v.title, summary: v.summary, kind: v.kind, severity: v.severity, area: v.area, wards: v.wards, eventStart: v.eventStart, eventEnd: v.eventEnd, expiresAt: v.expiresAt });
  n.status = 'corrected'; n.correctionNote = note; n.updatedAt = at;
  // The wording changed, so existing translations must be checked again before they are shown.
  n.translations = n.translations.map((t) => ({ ...t, heldForReview: true }));
  const s = officeData().noticeSources.find((x) => x.id === n.sourceId);
  if (s) { s.lastSuccessAt = at; s.available = true; }
  audit(actorOf(req), 'notice.correct', `${n.id} — ${note}`);
  res.json(publicNotice(n));
});

notices.post('/city-notices/:id/withdraw', allow(...WRITERS), (req, res) => {
  const n = find(officeData().cityNotices, req.params.id, 'Notice');
  if (n.status === 'withdrawn') fail(409, 'This notice is already withdrawn');
  requireFields(req.body, 'note');
  const note = String(req.body.note).trim().slice(0, 500);
  const at = now();
  n.history.push({ at, change: 'withdrawn', note });
  n.status = 'withdrawn'; n.correctionNote = note; n.updatedAt = at;
  audit(actorOf(req), 'notice.withdraw', `${n.id} — ${note}`);
  res.json(publicNotice(n));
});

notices.post('/city-notices/sources/:id/availability', allow(...WRITERS), (req, res) => {
  const s = sourceOf(String(req.params.id));
  if (typeof req.body?.available !== 'boolean') fail(422, 'available must be true or false', { available: 'Required' });
  s.available = req.body.available;
  if (s.available) s.lastSuccessAt = now();
  audit(actorOf(req), 'notice.source_availability', `${s.id} → ${s.available ? 'available' : 'unavailable'}`);
  res.json(publicSource(s));
});
