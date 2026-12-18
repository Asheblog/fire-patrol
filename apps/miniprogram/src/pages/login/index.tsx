import { useEffect, useState } from 'react';
import { View, Text, Input, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { fetchBranding, request, setTokens } from '../../services/api';
import { DEFAULT_BRANDING, type TenantBrandingConfig } from '@fire-patrol/shared';

export default function LoginPage() {
  const [branding, setBranding] = useState<TenantBrandingConfig>(DEFAULT_BRANDING);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [openid, setOpenid] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void fetchBranding().then(setBranding);
    // 微信静默登录探测是否已绑定
    Taro.login()
      .then(async (res) => {
        if (!res.code) return;
        const r = await request<{ bound: boolean; openid: string; accessToken?: string; refreshToken?: string }>('/api/auth/wechat/login', {
          method: 'POST',
          data: { code: res.code },
          auth: false,
        }).catch(() => null);
        if (r?.bound && r.accessToken && r.refreshToken) {
          setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken });
          Taro.switchTab({ url: '/pages/home/index' });
        } else if (r?.openid) {
          setOpenid(r.openid);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleBind = async () => {
    if (!username || !password) {
      Taro.showToast({ title: '请输入系统工号和密码', icon: 'none' });
      return;
    }
    setLoading(true);
    try {
      const r = await request<{ accessToken: string; refreshToken: string }>('/api/auth/wechat/bind', {
        method: 'POST',
        data: { openid: openid || 'wx_pending_openid', username: username.trim(), password },
        auth: false,
      });
      setTokens({ accessToken: r.accessToken, refreshToken: r.refreshToken });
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
