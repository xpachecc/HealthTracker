// Forbidden (AC8): application/ importing infra/ (use a port). Linted as src/application/services/x.ts.
import * as infra from '../../infra/system-clock';

export const clock = infra;
