import type { RequestEventBase } from '@qwik.dev/router';
import { checkAdmin } from '~/routes/layout';

// These server functions handle their own requests, independently of the
// admin page's GET handler. Match the admin recovery action's POST checks.
export function canRunPresetMaintenance(event: RequestEventBase) {
  return (
    checkAdmin(event) &&
    event.request.method === 'POST' &&
    event.request.headers.get('origin') === event.url.origin
  );
}
