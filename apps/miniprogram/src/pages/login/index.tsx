import { useEffect, useRef, useState } from 'react';
import { View, Text, Input, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { fetchBranding, getTokens, request, setTokens, type AuthUser, type TokenPair } from '../../services/api';
import { DEFAULT_BRANDING, type TenantBrandingConfig } from '@fire-patrol/shared';

interface WechatLoginResponse {
  bound: boolean;
  openid?: string;
  accessToken?: string;
  refreshToken?: string;
  user?: AuthUser;
  needsBind?: boolean;
  bindTicket?: string;
  ticketExpiresIn?: number;
}

interface BindResponse extends TokenPair {
  bound?: boolean;
}

export default function LoginPage() {
  const [branding, setBranding] = useState<TenantBrandingConfig>(DEFAULT_BRANDING);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [bindTicket, setBindTicket] = useState('');
  const [ticketExpiresAt, setTicketExpiresAt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const loginStartedRef = useRef(false);
  const ticketRef = useRef('');
  const ticketExpiresAtRef = useRef(0);

  const clearTicket = () => {
    ticketRef.current = '';
    ticketExpiresAtRef.current = 0;
    setBindTicket('');
    setTicketExpiresAt(0);
  };

  const detectWechat = async (showError = false) => {
    clearTicket();
    try {
      const codeRes = await Taro.login();
      if (!codeRes.code) {
        if (showError) setMessage('未获取到微信登录凭证，请重试');
        return;
      }
      const r = await request<WechatLoginResponse>('/api/auth/wechat/login', {
        method: 'POST',
        data: { code: codeRes.code },
        auth: false,
      });
      if (r.bound && r.accessToken && r.refreshToken) {
        setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken, user: r.user });
        Taro.switchTab({ url: '/pages/home/index' });
        return;
      }
      if (r.needsBind && r.bindTicket) {
        ticketRef.current = r.bindTicket;
        ticketExpiresAtRef.current = Date.now() + (r.ticketExpiresIn || 300) * 1000;
        setBindTicket(r.bindTicket);
        setTicketExpiresAt(Date.now() + (r.ticketExpiresIn || 300) * 1000);
        setMessage('请输入系统工号和密码，绑定后下次将自动登录');
      }
    } catch (err) {
      if (showError) {
        const text = (err as Error).message || '微信登录失败，请重试';
        setMessage(text);
        Taro.showToast({ title: text, icon: 'none' });
      }
    }
  };

  useEffect(() => {
    void fetchBranding().then(setBranding);
    if (getTokens().accessToken) {
      void Taro.switchTab({ url: '/pages/home/index' });
      return;
    }
    if (loginStartedRef.current) return;
    loginStartedRef.current = true;
    void detectWechat(false);
  }, []);

  const bindWithRetry = async (): Promise<BindResponse> => {
    if (!ticketRef.current || Date.now() >= ticketExpiresAtRef.current) {
      setMessage('绑定凭证已过期，正在重新获取微信凭证');
      await detectWechat(true);
      throw new Error('绑定凭证已过期，请重新点击登录');
    }
    try {
      return await request<BindResponse>('/api/auth/wechat/bind', {
        method: 'POST',
        data: { bindTicket: ticketRef.current, username: username.trim(), password },
        auth: false,
      });
    } catch (err) {
      if (err instanceof Error && /绑定凭证/.test(err.message)) {
        clearTicket();
        await detectWechat(false);
      }
      throw new Error('绑定凭证已失效，已重新获取，请再次点击登录');
    }
  };

  const handleBind = async () => {
    if (!username.trim() || !password) {
      Taro.showToast({ title: '请输入系统工号和密码', icon: 'none' });
      return;
    }
    if (!ticketRef.current || Date.now() >= ticketExpiresAtRef.current) {
      setMessage('正在获取微信绑定凭证...');
      await detectWechat(true);
      if (!ticketRef.current) {
        Taro.showToast({ title: message || '正在获取微信凭证，请稍后重试', icon: 'none' });
        return;
      }
    }
    setLoading(true);
    setMessage('');
    try {
      const r = await bindWithRetry();
      setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken, user: r.user });
      Taro.switchTab({ url: '/pages/home/index' });
    } catch (err) {
      Taro.showToast({ title: (err as Error).message || '绑定失败', icon: 'none' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ padding: '32px 24px', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <View style={{ backgroundColor: '#0F172A', borderRadius: '20px', padding: '36px 28px', color: '#FFFFFF', marginBottom: '28px' }}>
        <View style={{ width: '64px', height: '64px', borderRadius: '16px', backgroundColor: branding.primaryColor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '30px', fontWeight: 'bold', marginBottom: '16px' }}>
          {(branding.brandShortName || branding.brandName || 'F').slice(0, 1)}
        </View>
        <Text style={{ display: 'block', fontSize: '36px', fontWeight: 'bold' }}>{branding.brandName}</Text>
        <Text style={{ display: 'block', fontSize: '24px', color: '#94A3B8', marginTop: '6px' }}>多厂区消防扫码点检 · 隐患闭环助手</Text>
      </View>

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', padding: '24px', border: '1px solid #E2E8F0' }}>
        {message ? (
          <Text style={{ display: 'block', fontSize: '24px', color: '#334155', marginBottom: '16px' }}>{message}</Text>
        ) : null}
        <Text style={{ display: 'block', fontSize: '24px', color: '#475569', marginBottom: '10px' }}>系统工号 / 用户名</Text>
        <Input
          value={username}
          onInput={(e) => setUsername(e.detail.value)}
          placeholder="如 inspector_001"
          style={{ height: '84px', padding: '0 20px', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', marginBottom: '18px' }}
        />
        <Text style={{ display: 'block', fontSize: '24px', color: '#475569', marginBottom: '10px' }}>登录密码</Text>
        <Input
          password
          value={password}
          onInput={(e) => setPassword(e.detail.value)}
          placeholder="请输入密码"
          style={{ height: '84px', padding: '0 20px', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', marginBottom: '24px' }}
        />
        <Button
          onClick={handleBind}
          loading={loading}
          style={{ height: '88px', lineHeight: '88px', borderRadius: '14px', backgroundColor: branding.primaryColor, color: '#FFFFFF', fontWeight: 'bold', fontSize: '28px' }}
        >
          登录并绑定当前微信
        </Button>
      </View>
      <Text style={{ display: 'block', textAlign: 'center', fontSize: '22px', color: '#64748B', marginTop: '24px' }}>
        首次绑定后下次打开将自动免密登录，支持断网离线缓存
      </Text>
    </View>
  );
}
