import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { RequestContext, CurrentUser } from '../context/request-context';
import { getRequest } from '../context/get-request';

@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = getRequest(context);
    const user = request.user as CurrentUser | undefined;
    const requestId = request.headers['x-request-id'] as string | undefined;

    // The request-logging middleware opened the context; now the user is known.
    const store = RequestContext.get();
    if (store && store.requestId === requestId) {
      store.user = user;
      return next.handle();
    }

    return new Observable((observer) => {
      RequestContext.run({ user, requestId }, () => {
        next.handle().subscribe(observer);
      });
    });
  }
}
