/**
 * 전역 예외 필터 — API.md 2-1의 에러 응답 형태로 통일한다.
 * { statusCode, code, message, details? }
 */
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';

const DEFAULT_CODE_BY_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
};

interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    if (exception instanceof ZodValidationException) {
      const zodError = exception.getZodError() as {
        issues: Array<{ path: (string | number)[]; message: string }>;
      };
      const details = zodError.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      const body: ErrorBody = {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_FAILED',
        message: details[0]?.message ?? '요청 값이 올바르지 않습니다.',
        details,
      };
      res.status(HttpStatus.BAD_REQUEST).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (
        typeof response === 'object' &&
        response !== null &&
        'code' in response
      ) {
        const { code, message, details } = response as {
          code: string;
          message: string;
          details?: unknown;
        };
        res.status(status).json({ statusCode: status, code, message, details });
        return;
      }
      const message =
        typeof response === 'string'
          ? response
          : ((response as { message?: string | string[] })?.message ??
            exception.message);
      res.status(status).json({
        statusCode: status,
        code: DEFAULT_CODE_BY_STATUS[status] ?? 'ERROR',
        message: Array.isArray(message) ? message.join(', ') : message,
      });
      return;
    }

    // 예상 못한 예외 — 서버 로그에는 전부 남기되 클라이언트에는 세부 정보를 감춘다
    this.logger.error(exception instanceof Error ? exception.stack : exception);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: '서버 오류가 발생했습니다.',
    });
  }
}
