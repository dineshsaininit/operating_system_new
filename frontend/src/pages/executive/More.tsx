/**
 * More: every screen the signed-in role may open that is not one of the four main destinations.
 * Old links (/exec/decide, /exec/tasks, /gov/emergency, ...) keep working; this page is how to reach them by tapping.
 */
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { EXEC_PRIMARY, NAV } from '@/config/navigation';
import { useApp } from '@/store/AppContext';
import { PageTitle, useT } from '@/components/officer';

export default function More() {
  const { t } = useT();
  const { session } = useApp();
  const role = session!.user.role;
  const primary = EXEC_PRIMARY as readonly string[];
  const sections = NAV
    .map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role) && !primary.includes(i.key)) }))
    .filter((s) => s.items.length);

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={t('more')} subtitle={t('moreSubtitle')} />
      <div className="space-y-5">
        {sections.map((s) => (
          <section key={s.title} aria-labelledby={`more-${s.title}`}>
            <h2 id={`more-${s.title}`} className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">{s.title}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {s.items.map((i) => (
                <li key={i.key}>
                  <Link to={i.path} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-2">
                    <i.icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1 break-words text-base font-semibold text-ink">{i.i18n ? t(i.i18n) : i.label}</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
