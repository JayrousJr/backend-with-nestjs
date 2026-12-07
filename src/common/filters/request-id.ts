import type { Request } from 'express';
import { GraphQLError } from 'graphql';

/** The id the request-logging middleware gave this request. */
export function requestIdOf(req?: Request): string | undefined {
  const id = req?.headers['x-request-id'];
  return typeof id === 'string' ? id : undefined;
}

/** Adds the request id to a GraphQL error, so clients can quote it. */
export function withRequestId(
  error: GraphQLError,
  req?: Request,
): GraphQLError {
  const requestId = requestIdOf(req);
  if (!requestId) return error;
  return new GraphQLError(error.message, {
    extensions: { ...error.extensions, requestId },
  });
}
