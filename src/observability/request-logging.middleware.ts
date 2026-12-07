import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { CurrentUser, RequestContext } from '../common/context/request-context';

/** What a caller may send as its own request id; anything else is replaced. */
const CLIENT_REQUEST_ID = /^[\w.:-]{1,128}$/;

const logger = new Logger('HTTP');

/**
 * Gives every request an id (the caller's x-request-id when it is sane, a
 * fresh UUID otherwise), echoes it back in the response header, makes it
 * available to every log line through RequestContext, and writes one access
 * log line when the response finishes.
 */
export function requestLogging(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && CLIENT_REQUEST_ID.test(incoming)
      ? incoming
      : randomUUID();
  req.headers['x-request-id'] = requestId;
  res.setHeader('x-request-id', requestId);

  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const status = res.statusCode;
    const user = req.user as CurrentUser | undefined;
    const body = req.body as { operationName?: unknown } | undefined;
    const entry = {
      msg: `${req.method} ${req.path} ${status}`,
      method: req.method,
      // The path only: query strings can carry tokens (verify links).
      path: req.path,
      status,
      durationMs: Number(process.hrtime.bigint() - started) / 1e6,
      requestId,
      ...(user && { userId: user.uniqueId }),
      ...(typeof body?.operationName === 'string' && {
        operation: body.operationName,
      }),
    };
    if (status >= 500) logger.error(entry);
    else if (status >= 400) logger.warn(entry);
    else logger.log(entry);
  });

  RequestContext.run({ requestId }, next);
}
