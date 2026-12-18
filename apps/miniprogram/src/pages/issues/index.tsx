import { useState } from 'react';
import { View, Text, Button, Textarea } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { request } from '../../services/api';

interface IssueItem {
  id: number;
  ticketNo: string;
  title: string;
  description: string;
  status: string;
  equipment?: { code: string; locationText: string };
}

export default function IssuesPage() {
  const [status, setStatus] = useState('PENDING');
  const [items, setItems] = useState<IssueItem[]>([]);
  const [activeSolution, setActiveSolution] = useState('');

  const load = () => {
    request<{ items: IssueItem[] }>('/api/issues', { method: 'GET', data: { status } as unknown as Record<string, unknown> })
      .then((r) => setItems(r.items || []))
      .catch(() => undefined);
  };

  useDidShow(() => {
    load();
  });

  const submitRectify = async (issue: IssueItem) => {
    if (!activeSolution.trim()) {
      Taro.showToast({ title: '请填写整改说明', icon: 'none' });
      return;
    }
    try {
      await request(`/api/issues/${issue.id}/rectify`, {
        method: 'POST',
        data: { solution: activeSolution, fixedImageUrls: ['miniprogram_fixed_photo.jpg'] },
      });
      Taro.showToast({ title: '已提交复核', icon: 'success' });
      setActiveSolution('');
      load();
    } catch (err) {
      Taro.showToast({ title: (err as Error).message || '提交失败', icon: 'none' });
    }
  };

  return (
    <View style={{ padding: '20px' }}>
      <View style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
        {[
          ['PENDING', '待整改'],
          ['PENDING_AUDIT', '待复核'],
          ['CLOSED', '已关闭'],
        ].map(([k, lbl]) => (
          <Button
            key={k}
            onClick={() => setStatus(k)}
            style={{
              flex: 1,
              height: '68px',
              lineHeight: '68px',
              borderRadius: '12px',
              fontSize: '24px',
              backgroundColor: status === k ? '#2563EB' : '#FFFFFF',
              color: status === k ? '#FFFFFF' : '#475569',
            }}
          >
            {lbl}
          </Button>
        ))}
      </View>

      {items.length === 0 ? (
        <Text style={{ display: 'block', textAlign: 'center', color: '#94A3B8', padding: '60px 0' }}>当前状态下暂无隐患单</Text>
      ) : (
        items.map((iss) => (
          <View key={iss.id} style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px', border: '1px solid #E2E8F0', marginBottom: '16px' }}>
            <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', color: '#0F172A' }}>{iss.ticketNo}</Text>
            <Text style={{ display: 'block', fontSize: '24px', color: '#334155', marginTop: '8px' }}>{iss.title}</Text>
            <Text style={{ display: 'block', fontSize: '22px', color: '#64748B', marginTop: '4px' }}>{iss.equipment?.code} · {iss.equipment?.locationText}</Text>
            <Text style={{ display: 'block', fontSize: '22px', color: '#B91C1C', marginTop: '8px' }}>{iss.description}</Text>
            {status !== 'CLOSED' && (
              <View style={{ marginTop: '14px' }}>
                <Textarea
                  value={activeSolution}
                  onInput={(e) => setActiveSolution(e.detail.value)}
                  placeholder="填写整改说明..."
                  style={{ width: '100%', height: '100px', backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '12px', fontSize: '24px', marginBottom: '10px' }}
                />
                <Button onClick={() => submitRectify(iss)} style={{ height: '72px', lineHeight: '72px', borderRadius: '12px', backgroundColor: '#2563EB', color: '#FFFFFF', fontSize: '24px' }}>
                  提交整改 · 推送超管复核
                </Button>
              </View>
            )}
          </View>
        ))
      )}
    </View>
  );
}
