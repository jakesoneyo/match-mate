/** REST 요청의 access token을 검증한다(Passport 'jwt' 전략을 그대로 위임). */
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
