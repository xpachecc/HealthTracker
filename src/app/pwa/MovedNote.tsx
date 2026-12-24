import { Link } from 'react-router-dom';
import { buttonClass, cardClass, flushTextButtonClass, headingClass } from '../../ui/classes';
import { pwaStrings } from './strings';

/** The new address, set only in the build for the old one (`MOVED_TO` in deploy-pages.yml). Empty everywhere else. */
const MOVED_TO = import.meta.env.MOVED_TO ?? '';

/**
 * "This app has moved" (plan 014, 1.3): the address on Welcome, one line on Today, the steps on More. It never blocks logging. The address is
 * plain text, because a link from an installed iPhone app opens a browser window with separate storage.
 */
export function MovedNote({ place, address = MOVED_TO }: { place: 'welcome' | 'today' | 'more'; address?: string }) {
  if (address === '') return null;
  const s = pwaStrings.moved;
  if (place === 'welcome') {
    return (
      <p className={cardClass}>
        {s.title} {s.newAddress} <span className="font-semibold wrap-anywhere select-all">{address}</span>
      </p>
    );
  }
  if (place === 'today') {
    return (
      <div className={`${cardClass} mb-4 flex flex-wrap items-center justify-between gap-x-3`}>
        <span>{s.title}</span>
        <Link to="/more" className={flushTextButtonClass}>
          {s.how}
        </Link>
      </div>
    );
  }
  return (
    <section aria-labelledby="moved" className={`${cardClass} mb-4 flex flex-col gap-3`}>
      <h2 id="moved" className={headingClass}>
        {s.title}
      </h2>
      <p>
        {s.intro} {s.newAddress}
      </p>
      <p className="font-semibold wrap-anywhere select-all">{address}</p>
      <ol className="flex list-decimal flex-col gap-2 ps-5">
        {s.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p>{s.later}</p>
      <Link to="/more/data" className={buttonClass('secondary')}>
        {s.backup}
      </Link>
    </section>
  );
}
