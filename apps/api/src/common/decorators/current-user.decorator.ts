import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUserPayload } from '../utils/factory-scope';

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUserPayload => {
  const req = ctx.switchToHttp().getRequest();
  return req.user as AuthUserPayload;
});
