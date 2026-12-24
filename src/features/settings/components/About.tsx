import { useEffect, useState } from 'react';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { settingsStrings } from '../strings';
import { headingClass, metaClass, sectionClass } from '../../../ui/classes';

interface LicenseEntry {
  name: string;
  version: string;
  license: string;
}

const isLicenseList = (value: unknown): value is LicenseEntry[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'object' && entry !== null && 'name' in entry && 'license' in entry);

/** `/more/about`: version, disclaimer (UX §6.12), privacy statement, open-source licenses (generated at build). */
export function About() {
  const { about: copy } = settingsStrings;
  const [licenses, setLicenses] = useState<LicenseEntry[] | 'unavailable' | undefined>(undefined);

  useEffect(() => {
    let active = true;
    // Same-origin static file written by scripts/gen-licenses.mjs.
    fetch(`${import.meta.env.BASE_URL}licenses.json`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('not found'))))
      .then((body: unknown) => {
        if (active) setLicenses(isLicenseList(body) ? body : 'unavailable');
      })
      .catch(() => {
        if (active) setLicenses('unavailable');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <ScreenHeading name={settingsStrings.screens.about} lead={{ parent: '/more' }} />
      <p>
        {copy.versionLabel} {import.meta.env.APP_VERSION ?? '0.0.0'}
      </p>
      <section className={sectionClass}>
        <h2 className={headingClass}>{copy.disclaimerHeading}</h2>
        <p>{copy.disclaimer}</p>
      </section>
      <section className={sectionClass}>
        <h2 className={headingClass}>{copy.privacyHeading}</h2>
        <p>{copy.privacy}</p>
      </section>
      <section className={sectionClass}>
        <h2 className={headingClass}>{copy.licensesHeading}</h2>
        {licenses === 'unavailable' && <p className={metaClass}>{copy.licensesUnavailable}</p>}
        {Array.isArray(licenses) && (
          <ul className="list-disc ps-6">
            {licenses.map((entry) => (
              <li key={`${entry.name}@${entry.version}`}>
                {entry.name} {entry.version} — {entry.license}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
