import { useEffect, useState } from 'react';
import { View, Text, Button, Input } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { parseQrPayload, type TenantBrandingConfig, DEFAULT_BRANDING } from '@fire-patrol/shared';
import { fetchBranding, getTokens, request } from '../../services/api';
import { enqueueOffline, getOfflineQueue, clearOfflineQueue } from '../../services/offline-queue';
import { useNfcScanner } from '../../hooks/useNfc';

export default function HomePage() {
  const [branding, setBranding] = useState<TenantBrandingConfig>(DEFAULT_BRANDING);
  const [queueCount, setQueueCount] = useState(0);
  const [tasks, setTasks] = useState<Array<{ id: number; equipment?: { code: string; name: string; locationText: string } }>>([]);
  const [searchCode, setSearchCode] = useState('');

  useEffect(() => {
    void fetchBranding().then(setBranding);
  }, []);

  useDidShow(() => {
    if (!getTokens().accessToken) {
      Taro.reLaunch({ url: '/pages/login/index' });
      return;
    }
    setQueueCount(getOfflineQueue().length);
    request<Array<{ id: number; equipment?: { code: string; name: string; locationText: string } }>>('/api/plans/tasks/my')
      .then((r) => setTasks(r || []))
      .catch(() => undefined);
  });

  const handleScan = async () => {
    try {
      const res = await Taro.scanCode({ scanType: ['qrCode'] });
      const code = parseQrPayload(res.result);
      if (code) Taro.navigateTo({ url: `/pages/inspection/index?code=${encodeURIComponent(code)}` });
    } catch {
      Taro.showToast({ title: '已取消扫码', icon: 'none' });
    }
  };

  const { startNfcScan } = useNfcScanner((uid) => {
    Taro.navigateTo({ url: `/pages/inspection/index?code=${encodeURIComponent(uid)}` });
  });

  const handleSync = async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) return;
    try {
      const r = await request<{ synced: number }>('/api/inspections/batch-sync', { method: 'POST', data: { items: queue } });
      clearOfflineQueue();
      setQueueCount(0);
      Taro.showToast({ title: `已同步 ${r.synced} 条离线记录`, icon: 'success' });
    } catch {
      Taro.showToast({ title: '同步失败，请稍后重试', icon: 'none' });
    }
  };

  return (
    <View style={{ padding: '24px', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <Text style={{ fontWeight: 'bold' }}>{branding.brandShortName || branding.brandName} · 点检工作台</Text>
        <Text style={{ fontSize: '22px', color: '#047857' }}>● 在线</Text>
      </View>

      {/* Dark Progress Hero Card */}
      <View style={{ backgroundColor: '#0F172A', borderRadius: '20px', padding: '28px', color: '#FFFFFF', marginBottom: '20px' }}>
        <Text style={{ display: 'block', fontSize: '24px', color: '#94A3B8' }}>优先待检任务</Text>
        <Text style={{ display: 'block', fontSize: '44px', fontWeight: 'bold', marginTop: '8px' }}>{tasks.length} 项</Text>
        <Text style={{ display: 'block', fontSize: '22px', color: '#CBD5E1', marginTop: '8px' }}>支持连续扫码、离线缓存与 NFC 贴片打卡</Text>
      </View>

      {/* Giant Outdoor Scan CTA */}
      <Button
        onClick={handleScan}
        style={{ height: '112px', lineHeight: '112px', borderRadius: '20px', backgroundColor: branding.primaryColor, color: '#FFFFFF', fontWeight: 'bold', fontSize: '34px', marginBottom: '18px' }}
      >
        立即扫码点检
      </Button>

      <View style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
        <Button onClick={startNfcScan} style={{ flex: 1, height: '76px', lineHeight: '76px', borderRadius: '14px', backgroundColor: '#FFFFFF', color: '#334155', fontSize: '24px', border: '1px solid #E2E8F0' }}>
          NFC 贴近打卡
        </Button>
        <Button onClick={handleSync} style={{ flex: 1, height: '76px', lineHeight: '76px', borderRadius: '14px', backgroundColor: '#FFFBEB', color: '#B45309', fontSize: '24px', border: '1px solid #FDE68A' }}>
          离线队列 ({queueCount})
        </Button>
      </View>

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '18px', border: '1px solid #E2E8F0', marginBottom: '20px', display: 'flex', gap: '12px' }}>
        <Input
          value={searchCode}
          onInput={(e) => setSearchCode(e.detail.value)}
          placeholder="无法扫码？输入编号快速定位"
          style={{ flex: 1, height: '72px', fontSize: '24px' }}
        />
        <Button
          onClick={() => {
            const code = parseQrPayload(searchCode);
            if (code) Taro.navigateTo({ url: `/pages/inspection/index?code=${encodeURIComponent(code)}` });
          }}
          style={{ height: '72px', lineHeight: '72px', borderRadius: '12px', backgroundColor: '#F1F5F9', color: '#0F172A', fontSize: '24px', margin: 0 }}
        >
          查找
        </Button>
      </View>

      <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', marginBottom: '12px' }}>优先待检器材 ({tasks.length})</Text>
      {tasks.length === 0 ? (
        <Text style={{ display: 'block', color: '#94A3B8', textAlign: 'center', padding: '40px 0' }}>暂无待检任务，点击上方扫码开始点检</Text>
      ) : (
        tasks.map((t) => (
          <View
            key={t.id}
            onClick={() => t.equipment?.code && Taro.navigateTo({ url: `/pages/inspection/index?code=${encodeURIComponent(t.equipment.code)}` })}
            style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px', border: '1px solid #E2E8F0', marginBottom: '14px' }}
          >
            <Text style={{ display: 'block', fontSize: '28px', fontWeight: 'bold', color: '#DC2626' }}>{t.equipment?.code}</Text>
            <Text style={{ display: 'block', fontSize: '24px', color: '#334155', marginTop: '6px' }}>{t.equipment?.name}</Text>
            <Text style={{ display: 'block', fontSize: '22px', color: '#64748B', marginTop: '4px' }}>{t.equipment?.locationText}</Text>
          </View>
        ))
      )}
    </View>
  );
}
