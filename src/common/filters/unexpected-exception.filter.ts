import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { GqlArgumentsHost } from '@nestjs/graphql';
import { Prisma } from '@db';
import type { Request, Response } from 'express';
import { GraphQLError } from 'graphql';
import { I18nContext, I18nService } from 'nestjs-i18n';
import { CurrentUser, RequestContext } from '../context/request-context';
import { reportError } from '../../observability/report-error';
import { GqlHttpExceptionFilter } from './gql-http-exception.filter';
import { PrismaExceptionFilter } from './prisma-exception.filter';
import { requestIdOf, withRequestId } from './request-id';

/**
 * Catches everything. HTTP and Prisma errors are handed to their own filters,
 * so the outcome does not depend on the order Nest tries global filters in;
 * anything else is a bug. Bugs are logged with their stack, reported to
 * Sentry, and answered with a generic 500 that carries the request id, never
 * the internal message.
 */
@Injectable()
@Catch()
export class UnexpectedExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('UnexpectedError');

  constructor(
    private readonly i18n: I18nService,
    private readonly http: GqlHttpExceptionFilter,
    private readonly prisma: PrismaExceptionFilter,
  ) {}

  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof HttpException) {
      return this.http.catch(exception, host);
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.prisma.catch(exception, host);
    }

    const graphql = host.getType<'http' | 'graphql'>() === 'graphql';
    const req = graphql
      ? GqlArgumentsHost.create(host).getContext<{ req: Request }>().req
      : host.switchToHttp().getRequest<Request>();
    const user = req?.user as CurrentUser | undefined;
    const error =
      exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error(
      `${error.message} — ${user ? user.uniqueId : 'anonymous'}`,
      error.stack,
    );
    reportError(exception, HttpStatus.INTERNAL_SERVER_ERROR, req);

    const status = HttpStatus.INTERNAL_SERVER_ERROR;
    const code = 'INTERNAL_SERVER_ERROR';
    const lang =
      RequestContext.getUser()?.preferredLocale ??
      user?.preferredLocale ??
      I18nContext.current()?.lang ??
      'en';
    const message = this.i18n.translate(`errors.${code}`, { lang });

    if (graphql) {
      return withRequestId(
        new GraphQLError(message, { extensions: { code, status, message } }),
        req,
      );
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({
        statusCode: status,
        message,
        error: 'Internal Server Error',
        code,
        requestId: requestIdOf(req),
      });
  }
}
