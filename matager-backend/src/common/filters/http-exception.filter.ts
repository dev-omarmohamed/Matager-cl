import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = (request.headers['x-request-id'] as string) || undefined;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const obj = res as Record<string, unknown>;
        message = Array.isArray(obj.message)
          ? obj.message[0]
          : (obj.message as string) || exception.message;
        details = Array.isArray(obj.message) ? obj.message : obj.details;
        code = (obj.code as string) || HttpStatus[status] || 'HTTP_ERROR';
      }
    } else if (exception && typeof exception === 'object') {
      const err = exception as { code?: string | number; message?: string; stack?: string };
      const errCode = String(err.code || '');
      // Map common Firebase Auth / Firestore gRPC errors safely without leaking internals
      if (errCode === 'auth/email-already-exists' || errCode === 'already-exists' || errCode === '6') {
        status = HttpStatus.CONFLICT;
        code = 'CONFLICT';
        message = 'A record with this unique value already exists';
      } else if (errCode === 'auth/user-not-found' || errCode === 'not-found' || errCode === '5') {
        status = HttpStatus.NOT_FOUND;
        code = 'NOT_FOUND';
        message = 'Requested resource was not found';
      } else if (errCode === 'permission-denied' || errCode === '7') {
        status = HttpStatus.FORBIDDEN;
        code = 'FORBIDDEN';
        message = 'Insufficient permissions for this operation';
      } else {
        this.logger.error(
          `Unhandled error on ${request.method} ${request.url}: ${err.message}`,
          err.stack,
        );
      }
    }

    response.status(status).json({
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        ...(requestId ? { requestId } : {}),
        timestamp: new Date().toISOString(),
      },
    });
  }
}
