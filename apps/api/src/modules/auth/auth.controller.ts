import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Public } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { AuthService } from './auth.service';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: { username: string; password: string }) {
    return this.authService.login(body);
  }

  @Public()
  @Post('refresh')
  refresh(@Body() body: { refreshToken: string }) {
    return this.authService.refresh(body?.refreshToken);
  }

  @Public()
  @Post('logout')
  logout(@Body() body: { refreshToken?: string }) {
    return this.authService.logout(body?.refreshToken);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUserPayload) {
    return this.authService.getMe(user.sub);
  }

  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUserPayload, @Body() body: { oldPassword: string; newPassword: string }) {
    return this.authService.changePassword(user.sub, body.oldPassword, body.newPassword);
  }

  @Public()
  @Post('wechat/login')
  wechatLogin(@Body() body: { code?: string; openid?: string; unionid?: string }) {
    return this.authService.wechatLogin(body?.code, body?.openid, body?.unionid);
  }

  @Public()
  @Post('wechat/bind')
  wechatBind(@Body() body: { openid: string; unionid?: string; username: string; password: string }) {
    return this.authService.wechatBind(body);
  }

  @Post('wechat/unbind')
  wechatUnbind(@CurrentUser() user: AuthUserPayload) {
    return this.authService.wechatUnbind(user.sub);
  }
}
