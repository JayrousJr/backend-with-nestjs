import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { IS_PUBLIC_KEY, getRequest, getRequestResponse } from '@common';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!isPublic) {
      return (await super.canActivate(context)) as boolean;
    }

    // Public routes still learn who is calling when a token is sent (e.g.
    // trackPageView records the signed-in user); a missing or bad token just
    // means an anonymous caller, never a rejection.
    if (getRequest(context).headers.authorization) {
      try {
        await super.canActivate(context);
      } catch {
        // anonymous
      }
    }
    return true;
  }

  getRequest(context: ExecutionContext): Request {
    return getRequest(context);
  }

  getResponse(context: ExecutionContext): Response {
    return getRequestResponse(context).res as Response;
  }
}
