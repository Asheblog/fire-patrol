import { View, Text, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { clearTokens, request } from '../../services/api';
import { clearOfflineQueue, getOfflineQueue } from '../../services/offline-queue';

export default function ProfilePage() {
  const queueCount = getOfflineQueue().length;

  const syncOffline = async () => {
    if (queueCount === 0) return;
    await request('/api/inspections/batch-sync', { method: 'POST', data: { items: getOfflineQueue() } });
    clearOfflineQueue();
    Taro.showToast({ title: '离线队列已全部同步', icon: 'success' });
  };

  const logout = () => {
    clearTokens();
    Taro.reLaunch({ url: '/pages/login/index' });
  };

  return (
    <View style={{ padding: '28px 24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <View style={{ backgroundColor: '#0F172A', color: '#FFFFFF', borderRadius: '18px', padding: '28px' }}>
        <Text style={{ display: 'block', fontSize: '32px', fontWeight: 'bold' }}>我的巡检账号</Text>
        <Text style={{ display: 'block', fontSize: '24px', color: '#94A3B8', marginTop: '8px' }}>离线待传队列：{queueCount} 条</Text>
      </View>

      <Button onClick={syncOffline} style={{ height: '84px', lineHeight: '84px', borderRadius: '14px', backgroundColor: '#2563EB', color: '#FFFFFF', fontSize: '26px' }}>
        立即同步离线队列
      </Button>
      <Button onClick={logout} style={{ height: '84px', lineHeight: '84px', borderRadius: '14px', backgroundColor: '#FFFFFF', color: '#DC2626', border: '1px solid #FCA5A5', fontSize: '26px' }}>
        解除微信绑定 / 切换工号
      </Button>
    </View>
  );
}
