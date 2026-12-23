import type { CSSProperties } from 'react';
import addIcon from './icons/plus.svg';
import calendarIcon from './icons/calendar.svg';
import careIcon from './icons/care.svg';
import chevronDownIcon from './icons/chevron-down.svg';
import chevronRightIcon from './icons/chevron-right.svg';
import chevronUpIcon from './icons/chevron-up.svg';
import closeIcon from './icons/close.svg';
import homeIcon from './icons/home.svg';
import infoIcon from './icons/info.svg';
import journalIcon from './icons/journal.svg';
import moreIcon from './icons/more.svg';
import progressIcon from './icons/progress.svg';

const ICONS = {
  home: homeIcon,
  journal: journalIcon,
  add: addIcon,
  progress: progressIcon,
  more: moreIcon,
  'chevron-right': chevronRightIcon,
  'chevron-down': chevronDownIcon,
  'chevron-up': chevronUpIcon,
  close: closeIcon,
  info: infoIcon,
  care: careIcon,
  calendar: calendarIcon,
} as const;

export type IconName = keyof typeof ICONS;

export function isIconName(name: string): name is IconName {
  return name in ICONS;
}

/** Decorative icon from a bundled SVG (scripts/gen-icons.mjs), painted in `currentColor` via a CSS mask (follows text/active colours). */
export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const url = `url("${ICONS[name]}")`;
  const style: CSSProperties = { width: size, height: size, WebkitMaskImage: url, maskImage: url };
  return (
    <span
      className="inline-block flex-none bg-current mask-contain mask-center mask-no-repeat"
      style={style}
      aria-hidden="true"
    />
  );
}
