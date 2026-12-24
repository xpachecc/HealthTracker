import { createContext, useContext, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { iconButtonClass, metaClass } from '../../ui/classes';
import { Icon } from '../../ui/Icon';
import { appStrings } from '../strings';
import { useScreenTitle } from './useScreenTitle';

/** The theme button and avatar (`HeaderTools`), given by AppShell. Null on full-screen routes, where forms go. */
export const HeaderToolsContext = createContext<ReactNode>(null);

export interface ScreenHeadingProps {
  /** Static screen name for the document title. */
  name: string;
  /** Visible title, when it is not the name. */
  text?: string;
  /** A second line, such as Today's date. */
  subtitle?: string;
  /** The first button: Back or Cancel. `to` always opens that screen; `parent` is only for when there is no history. */
  lead?: { label?: string; icon?: 'back' | 'close' } & ({ to: string } | { parent: string } | { onClick(): void });
}

/**
 * The bar at the top of a screen (spec 015): its h1 sets the document title and gets focus on route change. No ring is
 * drawn on it, because there is nothing to operate.
 */
export function ScreenHeading({ name, text, subtitle, lead }: ScreenHeadingProps) {
  const ref = useScreenTitle(name);
  const tools = useContext(HeaderToolsContext);
  const form = tools === null && lead !== undefined;
  return (
    <div className="c-header">
      {lead && <Lead {...lead} />}
      <div className={`min-w-0 flex-1 basis-[min-content] ${form ? 'text-center' : ''}`}>
        <h1 ref={ref} tabIndex={-1} className="text-title outline-none">
          {text ?? name}
        </h1>
        {subtitle && <p className={metaClass}>{subtitle}</p>}
      </div>
      {form && <span className="w-11 flex-none" />}
      {tools}
    </div>
  );
}

function Lead({ label = appStrings.header.back, icon = 'back', ...target }: NonNullable<ScreenHeadingProps['lead']>) {
  const navigate = useNavigate();
  const location = useLocation();
  if ('to' in target) {
    return (
      <Link to={target.to} className={iconButtonClass} aria-label={label}>
        <Icon name={icon} />
      </Link>
    );
  }
  // The first page of a visit has no screen to go back to.
  const back = () =>
    'onClick' in target ? target.onClick() : location.key === 'default' ? navigate(target.parent) : navigate(-1);
  return (
    <button type="button" className={iconButtonClass} aria-label={label} onClick={back}>
      <Icon name={icon} />
    </button>
  );
}
