/**
 * 도메인 규칙 위반을 API.md 2-1 에러 형태(`{ code, message }`)로 던지기 위한 공통 예외.
 * 서비스 레이어는 이 클래스만 던지고, 전역 필터가 statusCode를 붙여 응답한다.
 */
import { HttpException } from '@nestjs/common';

export interface AppExceptionDetail {
  path: string;
  message: string;
}

export class AppException extends HttpException {
  constructor(
    status: number,
    public readonly code: string,
    message: string,
    details?: AppExceptionDetail[],
  ) {
    super({ code, message, details }, status);
  }
}
