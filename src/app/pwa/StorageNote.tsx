import { useEffect, useState } from 'react';
import { useServices } from '../providers';
import { pwaStrings } from './strings';
import { metaClass } from '../../ui/classes';

/** Passive note (UX §7) shown while storage is not persisted — informational text only, no warning colour. */
export function StorageNote() {
  const { storagePersist } = useServices();
  const [persisted, setPersisted] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void storagePersist.persisted().then((value) => {
      if (active) setPersisted(value);
    });
    return () => {
      active = false;
    };
  }, [storagePersist]);

  if (persisted !== false) return null;
  return <p className={`${metaClass} mt-6`}>{pwaStrings.storageNote}</p>;
}
