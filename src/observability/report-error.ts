import * as Sentry from '@sentry/nestjs';
import type { Request } from 'express';
import type { CurrentUser } from '../common/context/request-context';

const reportClientErrors = process.env.SENTRY_REPORT_CLIENT_ERRORS === 'true';

/**
 * Sends a request error to Sentry, tagged with its request id and the
 * caller's uniqueId so a report can be matched to logs and to the response
 * the client saw. Server errors always go; client errors (4xx) only when
 * SENTRY_REPORT_CLIENT_ERRORS is on, since most are expected.
 */
export function reportError(
  exception: unknown,
  status: number,
  req?: Request,
): void {
  if (status < 500 && !reportClientErrors) return;
  Sentry.withScope((scope) => {
    scope.setLevel(status >= 500 ? 'error' : 'warning');
    scope.setTag('http.status_code', String(status));
    const requestId = req?.headers['x-request-id'];
    if (typeof requestId === 'string') scope.setTag('request_id', requestId);
    const user = req?.user as CurrentUser | undefined;
    if (user) scope.setUser({ id: user.uniqueId });
    Sentry.captureException(exception);
  });
}
