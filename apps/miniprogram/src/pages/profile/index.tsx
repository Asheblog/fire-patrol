import { useState } from 'react';
import { View, Text, Button } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { clearTokens, getOwnerId, getTokens, request, setTokens } from '../../services/api';
import { getOfflineQueue, syncOfflineQueue } from '../../services/offline-queue';

export default function ProfilePage() {
  const [ownerId, setOwnerId] = useState<number | null>(null);
  const [queueCount, setQueueCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const refresh = () => {
    if (!getTokens().accessToken) {
      Taro.reLaunch({ url: '/pages/login/index' });
      return;
    }
    try {
      const id = getOwnerId();
      setOwnerId(id);
      setQueueCount(getOfflineQueue(id).length);
    } catch {
      Taro.reLaunch({ url: '/pages/login/index' });
    }
  };

  useDidShow(refresh);

  const syncOffline = async () => {
    if (syncing || ownerId === null) return;
    const id = ownerId;
    if (getOfflineQueue(id).length === 0) {
      setMessage('暂无待同步离线记录');
      return;
    }
    setSyncing(true);
    setMessage('');
    try {
      const outcome = await syncOfflineQueue(id);
      const remaining = getOfflineQueue(id).length;
      setQueueCount(remaining);
      if (outcome.synced > 0 && outcome.failed === 0 && !outcome.stopped) {
        setMessage(`已同步 ${outcome.synced} 条离线记录`);
      } else if (outcome.failed > 0) {
        setMessage(`已同步 ${outcome.synced} 条，${outcome.failed} 条需处理：${outcome.failures[0]?.message || ''}`);
      } else if (outcome.stopped) {
        setMessage('网络中断，剩余记录已保留，请联网后重试');
      } else {
        setMessage('没有可同步的记录');
      }
    } catch {
      setMessage('同步失败，离线记录已保留');
    } finally {
      setSyncing(false);
      setQueueCount(getOfflineQueue(id).length);
    }
  };

  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await request('/api/auth/wechat/unbind', { method: 'POST' });
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status !== 401) {
        Taro.showToast({ title: '解除绑定失败，请检查网络后重试', icon: 'none' });
        setLoggingOut(false);
        return;
      }
      setTokens({ accessToken: '', refreshToken: '' });
    }
    clearTokens();
    Taro.reLaunch({ url: '/pages/login/index' });
  };

  return (
    <View style={{ padding: '28px 24px', display: 'flex', flexDirection: 'column', gap: '20px', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <View style={{ backgroundColor: '#0F172A', color: '#FFFFFF', borderRadius: '18px', padding: '28px' }}>
        <Text style={{ display: 'block', fontSize: '32px', fontWeight: 'bold' }}>我的巡检账号</Text>
        <Text style={{ display: 'block', fontSize: '24px', color: '#94A3B8', marginTop: '8px' }}>离线待传队列：{queueCount} 条</Text>
      </View>

      {message ? (
        <Text style={{ display: 'block', fontSize: '24px', color: '#B45309', backgroundColor: '#FFFBEB', borderRadius: '12px', padding: '16px', border: '1px solid #FDE68A' }}>{message}</Text>
      ) : null}

      <Button onClick={syncOffline} loading={syncing} disabled={syncing || ownerId === null} style={{ height: '84px', lineHeight: '84px', borderRadius: '14px', backgroundColor: '#2563EB', color: '#FFFFFF', fontSize: '26px' }}>
        立即同步离线队列
      </Button>
      <Button onClick={logout} loading={loggingOut} disabled={loggingOut} style={{ height: '84px', lineHeight: '84px', borderRadius: '14px', backgroundColor: '#FFFFFF', color: '#DC2626', border: '1px solid #FCA5A5', fontSize: '26px' }}>
        解除微信绑定 / 切换工号
      </Button>
    </View>
  );
}
