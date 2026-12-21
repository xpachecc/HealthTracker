// Forbidden (AC5): domain/ importing any other src layer. Linted as src/domain/schemas/x.ts; each import must fail.
import * as db from '../../db/database';
import * as repositories from '../../repositories/types';
import * as application from '../../application/services/settings-service';
import * as infra from '../../infra/system-clock';
import * as features from '../../features/meals';
import * as app from '../../app/App';
import * as ui from '../../ui/EmptyState';

export const layers = [db, repositories, application, infra, features, app, ui];
