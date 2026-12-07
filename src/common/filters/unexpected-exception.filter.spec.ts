import { ArgumentsHost, BadRequestException } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { I18nService } from 'nestjs-i18n';
import { UnexpectedExceptionFilter } from './unexpected-exception.filter';
import type { GqlHttpExceptionFilter } from './gql-http-exception.filter';
import type { PrismaExceptionFilter } from './prisma-exception.filter';

jest.mock('@sentry/nestjs', () => ({
  withScope: (fn: (scope: unknown) => void) =>
    fn({ setLevel: jest.fn(), setTag: jest.fn(), setUser: jest.fn() }),
  captureException: jest.fn(),
}));

function restHost() {
  const sent: { status?: number; body?: unknown } = {};
  const response = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: unknown) {
      sent.body = body;
    },
  };
  const host = {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => ({ headers: { 'x-request-id': 'req-9' } }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, sent };
}

describe('UnexpectedExceptionFilter', () => {
  const i18n = {
    translate: () => 'Something went wrong on our end.',
  } as unknown as I18nService;
  const http = { catch: jest.fn() };
  const filter = new UnexpectedExceptionFilter(
    i18n,
    http as unknown as GqlHttpExceptionFilter,
    {} as PrismaExceptionFilter,
  );

  it('answers bugs with a generic 500 carrying the request id, and reports them', () => {
    const { host, sent } = restHost();
    const bug = new TypeError(
      "Cannot read properties of undefined (reading 'id')",
    );
    filter.catch(bug, host);
    expect(sent.status).toBe(500);
    expect(sent.body).toEqual({
      statusCode: 500,
      message: 'Something went wrong on our end.',
      error: 'Internal Server Error',
      code: 'INTERNAL_SERVER_ERROR',
      requestId: 'req-9',
    });
    expect(Sentry.captureException).toHaveBeenCalledWith(bug);
  });

  it('hands HTTP errors to their own filter', () => {
    const { host } = restHost();
    const error = new BadRequestException('errors.invalid_token');
    filter.catch(error, host);
    expect(http.catch).toHaveBeenCalledWith(error, host);
  });
});
