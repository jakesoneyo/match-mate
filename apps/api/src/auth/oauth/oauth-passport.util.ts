/**
 * Passport 전략을 `provider` 경로 파라미터로 런타임에 선택해 실행하는 얇은 어댑터.
 *
 * NestJS의 `@UseGuards(AuthGuard('google'))`는 전략 이름을 컴파일 타임에 고정해야 해서
 * "컨트롤러 라우트는 provider 파라미터로 통합"(F6-1)과 맞지 않는다 — 대신 passport 코어를
 * 직접 함수로 호출해 콜백/이벤트 기반 API를 async/await로 감싼다.
 * (전략 인스턴스는 `PassportStrategy` 믹스인이 생성 시점에 전역 passport 싱글턴에 스스로
 * `passport.use(name, this)`로 등록해 두므로, 여기서는 문자열 이름만으로 찾을 수 있다.)
 */
import passport from 'passport';
import type { Request, Response } from 'express';
import type { NormalizedOAuthProfile } from './oauth-profile.interface';

type PassportMiddleware = (
  req: Request,
  res: Response,
  next: (err?: unknown) => void,
) => void;

/** `@types/passport`가 `authenticate()`의 반환 타입을 의도적으로 `any`로 두는 라이브러리 특성 —
 * 그 자체를 함수로 호출하는 지점 2곳만 좁게 억제한다(그 외 이 파일은 모두 타입이 있다). */
function asMiddleware(fn: unknown): PassportMiddleware {
  return fn as PassportMiddleware;
}

function toError(err: unknown): Error {
  return err instanceof Error
    ? err
    : new Error('OAuth 처리 중 알 수 없는 오류가 발생했습니다.');
}

/**
 * 최초 리다이렉트 단계 — 프로바이더의 동의 화면으로 302 리다이렉트한다.
 * 성공(리다이렉트) 시 별도 반환값이 없다 — `res`에 이미 응답이 쓰였다.
 */
export function redirectToProvider(
  provider: string,
  req: Request,
  res: Response,
  options: { state: string; scope: string[] },
): Promise<void> {
  return new Promise((resolve, reject) => {
    res.once('finish', resolve);

    const middleware = asMiddleware(passport.authenticate(provider, options));
    middleware(req, res, (err) => {
      if (err) reject(toError(err));
    });
  });
}

/**
 * 콜백 단계 — code를 프로필로 교환한다. 커스텀 콜백을 넘기면 passport가 기본 리다이렉트
 * 대신 `(err, profile)`을 직접 우리에게 돌려준다(로그인/req.session 부수효과 없음).
 *
 * @returns 정규화된 프로필(각 전략의 `validate()` 반환값)
 * @throws Error 프로바이더 거부(`access_denied`)·내부 오류 등
 */
export function exchangeCodeForProfile(
  provider: string,
  req: Request,
  res: Response,
): Promise<NormalizedOAuthProfile> {
  return new Promise((resolve, reject) => {
    const done = (
      err: unknown,
      profile: NormalizedOAuthProfile | false | null | undefined,
    ) => {
      if (err) return reject(toError(err));
      if (!profile) return reject(new Error('OAUTH_FAILED'));
      resolve(profile);
    };

    const middleware = asMiddleware(
      passport.authenticate(provider, { session: false }, done),
    );
    middleware(req, res, (err) => {
      if (err) reject(toError(err));
    });
  });
}
