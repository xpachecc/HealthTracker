import type { ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import type { AddSheetRepeatContribution, AddSheetTile } from '../../application/modules/types';
import { Icon, isIconName } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useEnabledModules } from '../providers';
import { appStrings } from '../strings';
import { useToday, type EntryDayState } from '../../features/_shared';
import { labelClass, tileClass } from '../../ui/classes';
import { shortDay } from './journal-day-name';

export interface QuickAddSheetProps {
  open: boolean;
  /** The Journal day to add to (spec 016 FR-8, FR-13); without it, entries start as now. */
  day?: string;
  onClose(): void;
}

function TileStatus({ Status, day }: { Status: ComponentType<{ day?: string }>; day?: string }) {
  return <Status day={day} />;
}

/** Quick-add sheet (UX §3.5): tiles from enabled modules' `addSheetTiles`, sorted by `order`; Repeat row slot (004). */
export function QuickAddSheet({ open, day, onClose }: QuickAddSheetProps) {
  const today = useToday();
  const navigate = useNavigate();
  const modules = useEnabledModules();
  const tiles: AddSheetTile[] = modules
    .flatMap((module) => module.addSheetTiles ?? [])
    .sort((a, b) => a.order - b.order);
  const repeats: AddSheetRepeatContribution[] = modules
    .flatMap((module) => module.addSheetRepeat ?? [])
    .sort((a, b) => a.order - b.order);

  return (
    <Sheet open={open} title={day === undefined ? appStrings.quickAdd.title : appStrings.quickAdd.titleForDay(shortDay(day, today))} closeLabel={appStrings.quickAdd.close} onClose={onClose}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(max(9rem,40%),1fr))] gap-2">
        {tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            data-slot="quick-add-tile"
            className="flex min-h-22 cursor-pointer items-center gap-3 rounded-panel border border-input bg-card px-4 py-2 hover:bg-secondary"
            onClick={() => {
              onClose();
              tile.open((path) => navigate(path, { state: day === undefined ? null : ({ day } satisfies EntryDayState) }), day);
            }}
          >
            {isIconName(tile.icon) && (
              <span className={tileClass}>
                <Icon name={tile.icon} size={20} />
              </span>
            )}
            <span className="flex min-w-0 flex-col items-start gap-1 wrap-anywhere">
              <span className={labelClass}>{appStrings.quickAdd.tiles[tile.labelKey] ?? tile.labelKey}</span>
              {tile.status !== undefined && <TileStatus Status={tile.status as ComponentType<{ day?: string }>} day={day} />}
            </span>
          </button>
        ))}
      </div>
      <div data-slot="quick-add-repeat">
        {/* Repeating is for now, so it isn't offered for a Journal day. */}
        {open &&
          day === undefined &&
          repeats.map((repeat) => {
            const Repeat = repeat.component as ComponentType<{ onClose(): void }>;
            return <Repeat key={repeat.id} onClose={onClose} />;
          })}
      </div>
    </Sheet>
  );
}
