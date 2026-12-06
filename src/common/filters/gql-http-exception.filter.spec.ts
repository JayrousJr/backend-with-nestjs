import { ArgumentsHost } from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { I18nService, I18nValidationException } from 'nestjs-i18n';
import { GqlHttpExceptionFilter } from './gql-http-exception.filter';

const MESSAGES: Record<string, string> = {
  'validation.failed': 'Input validation failed.',
  'validation.isEmail': '{property} must be a valid email address.',
  'validation.minLength': '{property} must be at least {constraint1} long.',
  'validation.notAllowed': '{property} is not an accepted field; remove it.',
};

const i18n = {
  translate: (key: string, opts?: { args?: Record<string, unknown> }) =>
    (MESSAGES[key] ?? key).replace(/\{([\w.]+)\}/g, (_, name: string) =>
      String(
        name
          .split('.')
          .reduce<unknown>(
            (value, part) => (value as Record<string, unknown>)?.[part],
            opts?.args,
          ),
      ),
    ),
} as unknown as I18nService;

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
      getRequest: () => ({ headers: {} }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, sent };
}

function error(
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError {
  return Object.assign(new ValidationError(), {
    property,
    constraints,
    children,
  });
}

describe('GqlHttpExceptionFilter on REST validation errors', () => {
  const filter = new GqlHttpExceptionFilter(i18n);

  it('names every invalid field with a translated message', () => {
    const { host, sent } = restHost();
    filter.catch(
      new I18nValidationException([
        error('email', { isEmail: 'validation.isEmail' }),
        error('password', {
          minLength: 'validation.minLength|{"constraints":[8]}',
        }),
        error('admin', {
          whitelistValidation: 'property admin should not exist',
        }),
      ]),
      host,
    );
    expect(sent.status).toBe(400);
    expect(sent.body).toEqual({
      statusCode: 400,
      message: 'Input validation failed.',
      error: 'Bad Request',
      errors: [
        { field: 'email', messages: ['email must be a valid email address.'] },
        { field: 'password', messages: ['password must be at least 8 long.'] },
        {
          field: 'admin',
          messages: ['admin is not an accepted field; remove it.'],
        },
      ],
    });
  });

  it('reports nested fields as dotted paths', () => {
    const { host, sent } = restHost();
    filter.catch(
      new I18nValidationException([
        error('profile', undefined, [
          error('email', { isEmail: 'validation.isEmail' }),
        ]),
      ]),
      host,
    );
    expect((sent.body as { errors: unknown }).errors).toEqual([
      {
        field: 'profile.email',
        messages: ['email must be a valid email address.'],
      },
    ]);
  });
});
