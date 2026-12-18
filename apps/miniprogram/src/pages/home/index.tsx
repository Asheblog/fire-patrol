import { useEffect, useState } from 'react';
import { View, Text, Button, Input } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { parseQrPayload, type TenantBrandingConfig, DEFAULT_BRANDING } from '@fire-patrol/shared';
import { fetchBranding, getOwnerId, getTokens, request } from '../../services/api';
import { getOfflineQueue, syncOfflineQueue } from '../../services/offline-queue';
import { useNfcScanner } from '../../hooks/useNfc';

interface TaskItem {
  id: number;
  equipment?: { code: string; name: string; locationText: string };
}

export default function HomePage() {
  const [branding, setBranding] = useState<TenantBrandingConfig>(DEFAULT_BRANDING);
  const [queueCount, setQueueCount] = useState(0);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [searchCode, setSearchCode] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    void fetchBranding().then(setBranding);
  }, []);

  const refresh = () => {
    if (!getTokens().accessToken) {
      Taro.reLaunch({ url: '/pages/login/index' });
      return;
    }
    try {
      setQueueCount(getOfflineQueue(getOwnerId()).length);
    } catch {
      Taro.reLaunch({ url: '/pages/login/index' });
      return;
    }
    request<TaskItem[]>('/api/plans/tasks/my')
      .then((r) => setTasks(Array.isArray(r) ? r : []))
      .catch(() => undefined);
  };

  useDidShow(refresh);

  const openInspection = (raw: string, nfcUid?: string) => {
    const code = nfcUid ? raw.trim() : parseQrPayload(raw);
    if (!code) {
      Taro.showToast({ title: '未识别到器材编号', icon: 'none' });
      return;
    }
    const nfc = nfcUid ? `&nfc=${encodeURIComponent(nfcUid)}` : '';
    Taro.navigateTo({ url: `/pages/inspection/index?code=${encodeURIComponent(code)}${nfc}` });
  };

  const handleScan = async () => {
    try {
      const res = await Taro.scanCode({ scanType: ['qrCode'] });
      openInspection(res.result);
    } catch {
      Taro.showToast({ title: '已取消扫码', icon: 'none' });
    }
  };

  const { startNfcScan } = useNfcScanner((uid) => openInspection(uid, uid));

  const handleSync = async () => {
    if (syncing) return;
    let ownerId: number;
    try {
      ownerId = getOwnerId();
    } catch {
      Taro.reLaunch({ url: '/pages/login/index' });
      return;
    }
    if (getOfflineQueue(ownerId).length === 0) {
      Taro.showToast({ title: '暂无待同步离线记录', icon: 'none' });
      return;
    }
    setSyncing(true);
    setSyncMessage('');
    try {
      const outcome = await syncOfflineQueue(ownerId);
      const remaining = getOfflineQueue(ownerId).length;
      setQueueCount(remaining);
      if (outcome.synced > 0 && outcome.failed === 0 && !outcome.stopped) {
        setSyncMessage(`已同步 ${outcome.synced} 条离线记录`);
      } else if (outcome.failed > 0) {
        setSyncMessage(`已同步 ${outcome.synced} 条，${outcome.failed} 条需处理：${outcome.failures[0]?.message || ''}`);
      } else if (outcome.stopped) {
        setSyncMessage('网络中断，剩余记录已保留，请联网后重试');
      } else {
        await refresh();
      }
    } catch {
      setSyncMessage('同步失败，离线记录已保留');
    } finally {
      setSyncing(false);
      await refresh();
    }
  };

  return (
    <View style={{ padding: '24px', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <Text style={{ fontWeight: 'bold' }}>{branding.brandShortName || branding.brandName} · 点检工作台</Text>
        <Text style={{ fontSize: '22px', color: '#047857' }}>● 在线</Text>
      </View>

      <View style={{ backgroundColor: '#0F172A', borderRadius: '20px', padding: '28px', color: '#FFFFFF', marginBottom: '20px' }}>
        <Text style={{ display: 'block', fontSize: '24px', color: '#94A3B8' }}>优先待检任务</Text>
        <Text style={{ display: 'block', fontSize: '44px', fontWeight: 'bold', marginTop: '8px' }}>{tasks.length} 项</Text>
        <Text style={{ display: 'block', fontSize: '22px', color: '#CBD5E1', marginTop: '8px' }}>支持连续扫码、离线缓存与 NFC 贴片打卡</Text>
      </View>

      <Button
        onClick={handleScan}
        style={{ height: '112px', lineHeight: '112px', borderRadius: '20px', backgroundColor: branding.primaryColor, color: '#FFFFFF', fontWeight: 'bold', fontSize: '34px', marginBottom: '18px' }}
      >
        立即扫码点检
      </Button>

      <View style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
        <Button onClick={() => void startNfcScan()} style={{ flex: 1, height: '76px', lineHeight: '76px', borderRadius: '14px', backgroundColor: '#FFFFFF', color: '#334155', fontSize: '24px', border: '1px solid #E2E8F0' }}>
          NFC 贴近打卡
        </Button>
        <Button onClick={handleSync} loading={syncing} style={{ flex: 1, height: '76px', lineHeight: '76px', borderRadius: '14px', backgroundColor: '#FFFBEB', color: '#B45309', fontSize: '24px', border: '1px solid #FDE68A' }}>
          离线队列 ({queueCount})
        </Button>
      </View>

      {syncMessage ? (
        <Text style={{ display: 'block', fontSize: '22px', color: '#B45309', marginBottom: '14px' }}>{syncMessage}</Text>
      ) : null}

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '18px', border: '1px solid #E2E8F0', marginBottom: '20px', display: 'flex', gap: '12px' }}>
        <Input
          value={searchCode}
          onInput={(e) => setSearchCode(e.detail.value)}
          placeholder="无法扫码？输入编号快速定位"
          style={{ flex: 1, height: '72px', fontSize: '24px' }}
        />
        <Button
          onClick={() => openInspection(searchCode)}
          style={{ height: '72px', lineHeight: '72px', borderRadius: '12px', backgroundColor: '#F1F5F9', color: '#0F172A', fontSize: '24px', margin: 0 }}
        >
          查找
        </Button>
      </View>

      <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', marginBottom: '12px' }}>优先待检器材 ({tasks.length})</Text>
      {tasks.length === 0 ? (
        <Text style={{ display: 'block', color: '#64748B', textAlign: 'center', padding: '40px 0' }}>暂无待检任务，点击上方扫码开始点检</Text>
      ) : (
        tasks.map((t) => (
          <View
            key={t.id}
            onClick={() => t.equipment?.code && openInspection(t.equipment.code)}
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
