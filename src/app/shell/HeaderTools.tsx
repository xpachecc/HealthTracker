import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useThemeToggle } from '../../features/settings';
import { iconButtonClass, listCardClass } from '../../ui/classes';
import { Icon, type IconName } from '../../ui/Icon';
import { ListRow } from '../../ui/ListRow';
import { Sheet } from '../../ui/Sheet';
import { appStrings } from '../strings';

const s = appStrings.header;

const MENU: readonly { title: string; href: string; icon: IconName }[] = [
  { title: s.profile, href: '/more/profile', icon: 'user' },
  { title: s.preferences, href: '/more/preferences', icon: 'settings' },
  { title: s.careTeam, href: '/more/care-team', icon: 'team' },
  { title: s.data, href: '/more/data', icon: 'data' },
];

/** The light/dark button and the avatar with its menu, at the end of every header outside forms (spec 015 FR-3, FR-4). */
export function HeaderTools() {
  const { dark, toggle } = useThemeToggle();
  const [open, setOpen] = useState(false);
  return (
    <div className="ms-auto flex flex-none items-center">
      <button type="button" className={iconButtonClass} aria-label={dark ? s.toLight : s.toDark} onClick={toggle}>
        <Icon name={dark ? 'sun' : 'moon'} />
      </button>
      <button
        type="button"
        className={iconButtonClass}
        aria-label={s.menu}
        aria-haspopup="dialog"
        onClick={(event) => {
          // Safari doesn't focus a tapped button, so the sheet couldn't return focus here.
          event.currentTarget.focus();
          setOpen(true);
        }}
      >
        <span className="inline-flex size-[36px] items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <Icon name="user" size={20} />
        </span>
      </button>
      <Sheet open={open} title={s.menu} closeLabel={s.close} onClose={() => setOpen(false)}>
        <nav aria-label={s.menu} className={`${listCardClass} border border-border`}>
          {MENU.map((row) => (
            <ListRow
              key={row.href}
              {...row}
              renderLink={({ href, children, ...props }) => (
                <Link to={href} {...props} onClick={() => setOpen(false)}>
                  {children}
                </Link>
              )}
            />
          ))}
        </nav>
      </Sheet>
    </div>
  );
}
