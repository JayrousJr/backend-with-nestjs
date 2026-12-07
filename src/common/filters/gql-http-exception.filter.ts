import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { GqlArgumentsHost } from '@nestjs/graphql';
import { Request, Response } from 'express';
import { GraphQLError } from 'graphql';
import { ValidationError } from 'class-validator';
import { I18nContext, I18nService, I18nValidationException } from 'nestjs-i18n';
import { CurrentUser, RequestContext } from '../context/request-context';
import { reportError } from '../../observability/report-error';
import { requestIdOf, withRequestId } from './request-id';

const HTTP_STATUS_TO_GQL_CODE: Record<number, string> = {
  400: 'BAD_USER_INPUT',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
};

@Injectable()
@Catch(HttpException)
export class GqlHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GqlHttpExceptionFilter.name);

  constructor(private readonly i18n: I18nService) {}

  catch(exception: HttpException, host: ArgumentsHost) {
    const status = exception.getStatus();
    this.log(status, exception);

    if (host.getType<'http' | 'graphql'>() === 'graphql') {
      const req = GqlArgumentsHost.create(host).getContext<{ req: Request }>()
        .req;
      reportError(exception, status, req);
      return withRequestId(this.toGraphQLError(exception, req), req);
    }

    const req = host.switchToHttp().getRequest<Request>();
    reportError(exception, status, req);
    const requestId = requestIdOf(req);
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof I18nValidationException) {
      response.status(status).json({
        statusCode: status,
        message: this.t('validation.failed', req),
        error: 'Bad Request',
        errors: this.fieldErrors(exception.errors, this.getLang(req)),
        requestId,
      });
      return;
    }

    const body = exception.getResponse() as
      | string
      | {
          message?: string;
          args?: Record<string, unknown>;
          [key: string]: unknown;
        };

    if (typeof body === 'string') {
      response
        .status(status)
        .json({ statusCode: status, message: body, requestId });
    } else {
      const rawMessage = body.message;
      const message =
        typeof rawMessage === 'string' && rawMessage.startsWith('errors.')
          ? this.t(rawMessage, req, body.args)
          : rawMessage;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { args: _a, ...rest } = body;
      response.status(status).json({ ...rest, message, requestId });
    }
  }

  private getLang(req?: Request): string {
    return (
      RequestContext.getUser()?.preferredLocale ??
      (req?.user as CurrentUser | undefined)?.preferredLocale ??
      I18nContext.current()?.lang ??
      'en'
    );
  }

  /**
   * One entry per invalid field, nested inputs as dotted paths
   * (`input.address.city`), each message translated with the field name.
   */
  private fieldErrors(
    errors: ValidationError[],
    lang: string,
    parent?: string,
  ): { field: string; messages: string[] }[] {
    return errors.flatMap((e) => {
      const field = parent ? `${parent}.${e.property}` : e.property;
      const own = Object.entries(e.constraints ?? {}).map(([name, raw]) =>
        this.constraintMessage(name, raw, e.property, lang),
      );
      return [
        ...(own.length ? [{ field, messages: own }] : []),
        ...this.fieldErrors(e.children ?? [], lang, field),
      ];
    });
  }

  /** `raw` is `key|{json args}` from i18nValidationMessage. */
  private constraintMessage(
    name: string,
    raw: string,
    property: string,
    lang: string,
  ): string {
    // forbidNonWhitelisted reports in fixed English, with no key of its own.
    if (name === 'whitelistValidation') {
      return this.i18n.translate('validation.notAllowed', {
        lang,
        args: { property },
      });
    }
    const pipe = raw.indexOf('|');
    const key = pipe === -1 ? raw : raw.slice(0, pipe);
    if (!key.startsWith('validation.')) return raw;
    const args =
      pipe === -1
        ? {}
        : (JSON.parse(raw.slice(pipe + 1)) as {
            constraints?: unknown[];
            [name: string]: unknown;
          });
    // Messages say {constraint1} for the first limit, as class-validator does.
    const numbered = Object.fromEntries(
      (args.constraints ?? []).map((value, i) => [`constraint${i + 1}`, value]),
    );
    return this.i18n.translate(key, {
      lang,
      args: { property, ...args, ...numbered },
    });
  }

  private t(
    key: string,
    req?: Request,
    args?: Record<string, unknown>,
  ): string {
    return this.i18n.translate(key, { lang: this.getLang(req), args });
  }

  private log(status: number, exception: HttpException): void {
    const user = RequestContext.getUser();
    const actor = user ? `${user.email} [${user.role}]` : 'anonymous';

    if (status >= 500) {
      this.logger.error(
        `[${status}] ${exception.message} — ${actor}`,
        exception.stack,
      );
    } else if (status === 401 || status === 403) {
      this.logger.warn(`[${status}] ${exception.message} — ${actor}`);
    }
  }

  private toGraphQLError(exception: HttpException, req: Request): GraphQLError {
    const status = exception.getStatus();
    const code = HTTP_STATUS_TO_GQL_CODE[status] ?? 'INTERNAL_SERVER_ERROR';
    const lang = this.getLang(req);

    if (exception instanceof I18nValidationException) {
      const message = this.t('validation.failed', req);
      const errors = this.fieldErrors(exception.errors, lang);
      return new GraphQLError(message, {
        extensions: { code: 'BAD_USER_INPUT', status: 400, message, errors },
      });
    }

    const body = exception.getResponse() as
      | string
      | {
          message?: string | string[];
          args?: Record<string, unknown>;
          errors?: { field: string; messages: string[] }[];
          details?: Record<string, unknown>;
        };

    if (typeof body !== 'string' && body.errors) {
      const message = this.t('validation.failed', req);
      return new GraphQLError(message, {
        extensions: { code, status, message, errors: body.errors },
      });
    }

    const rawMessage =
      typeof body === 'string' ? body : (body.message as string | undefined);
    const args = typeof body !== 'string' ? body.args : undefined;
    const details = typeof body !== 'string' ? body.details : undefined;
    const message = rawMessage?.startsWith('errors.')
      ? this.t(rawMessage, req, args)
      : this.t(`errors.${code}`, req);
    return new GraphQLError(message, {
      extensions: { code, status, message, ...(details && { details }) },
    });
  }
}
