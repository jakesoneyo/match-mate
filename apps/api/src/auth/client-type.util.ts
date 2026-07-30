/**
 * 웹/모바일 겸용 계약(ARCHITECTURE 3-2). `/auth/refresh`는 이 헤더가 없으면 400 —
 * 커스텀 헤더가 preflight를 강제해 CORS 화이트리스트 밖의 CSRF 트리거를 막는다(S-2).
 */
import { AppException } from '../common/exceptions/app.exception';
import type { ClientType } from './auth.service';

export function parseClientType(
  header: string | undefined,
  opts: { required: boolean },
): ClientType {
  if (header !== 'web' && header !== 'mobile') {
    if (opts.required) {
      throw new AppException(
        400,
        'MISSING_CLIENT_TYPE',
        'X-Client-Type 헤더(web | mobile)가 필요합니다.',
      );
    }
    return 'web';
  }
  return header;
}
