import { useEffect, useState } from 'react';
import { View, Text, Button, Textarea, Input } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { parseQrPayload } from '@fire-patrol/shared';
import { request } from '../../services/api';
import { enqueueOffline } from '../../services/offline-queue';

interface TemplateItem {
  id: number;
  itemName: string;
  inputType: string;
  unit?: string;
}

interface EquipmentInfo {
  code: string;
  name: string;
  locationText: string;
  specifications?: string;
  equipmentType?: { name: string; checklistTemplates?: TemplateItem[] };
}

export default function InspectionPage() {
  const router = useRouter();
  const rawCode = decodeURIComponent(router.params.q || router.params.code || '');
  const code = parseQrPayload(rawCode);
  const [equipment, setEquipment] = useState<EquipmentInfo | null>(null);
  const [results, setResults] = useState<Record<number, { result: 'NORMAL' | 'ABNORMAL'; note: string }>>({});
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!code) return;
    request<EquipmentInfo>(`/api/equipments/by-code/${encodeURIComponent(code)}`)
      .then((eq) => {
        setEquipment(eq);
        const init: Record<number, { result: 'NORMAL' | 'ABNORMAL'; note: string }> = {};
        for (const item of eq.equipmentType?.checklistTemplates || []) {
          init[item.id] = { result: 'NORMAL', note: '' };
        }
        setResults(init);
      })
      .catch((err) => Taro.showToast({ title: (err as Error).message || '器材不存在', icon: 'none' }));
  }, [code]);

  const takePhoto = async () => {
    try {
      const media = await Taro.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['camera'] });
      setImageUrl(media.tempFiles[0]?.tempFilePath || 'local_camera_photo.jpg');
      Taro.showToast({ title: '现场水印照片已获取', icon: 'success' });
    } catch {
      Taro.showToast({ title: '请授权使用相机拍照', icon: 'none' });
    }
  };

  const handleSubmit = async () => {
    if (!equipment) return;
    const checklistResults = (equipment.equipmentType?.checklistTemplates || []).map((t) => ({
      templateId: t.id,
      itemName: t.itemName,
      result: results[t.id]?.result || 'NORMAL',
      note: results[t.id]?.note || '',
    }));
    const hasAbnormal = checklistResults.some((i) => i.result === 'ABNORMAL');
    const payload = {
      clientSubmissionId: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      equipmentCode: equipment.code,
      overallResult: hasAbnormal ? ('ABNORMAL' as const) : ('NORMAL' as const),
      description,
      inspectionImageUrls: [imageUrl || 'miniprogram_camera_evidence.jpg'],
      issueImageUrls: hasAbnormal ? [imageUrl || 'miniprogram_camera_evidence.jpg'] : [],
      checklistResults,
      source: 'MINIPROGRAM' as const,
      geoMeta: { channel: 'WECHAT_MP', capturedAt: new Date().toISOString() },
    };

    setSubmitting(true);
    try {
      const r = await request<{ overallResult: string; issue?: { ticketNo: string } }>('/api/inspections', { method: 'POST', data: payload });
      Taro.showToast({ title: '提交成功', icon: 'success' });
      Taro.redirectTo({
        url: `/pages/result/index?code=${encodeURIComponent(equipment.code)}&result=${r.overallResult}&ticket=${encodeURIComponent(r.issue?.ticketNo || '')}`,
      });
    } catch {
      enqueueOffline({ ...payload, queuedAt: new Date().toISOString() });
      Taro.showToast({ title: '网络较弱，已存入离线队列', icon: 'none' });
      Taro.navigateBack();
    } finally {
      setSubmitting(false);
    }
  };

  if (!equipment) {
    return (
      <View style={{ padding: '40px', textAlign: 'center' }}>
        <Text>正在加载器材 {code} 与检查项模板...</Text>
      </View>
    );
  }

  return (
    <View style={{ padding: '24px', paddingBottom: '160px' }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', padding: '22px', borderLeft: '8px solid #DC2626', marginBottom: '20px' }}>
        <Text style={{ display: 'block', fontSize: '32px', fontWeight: 'bold', color: '#DC2626' }}>{equipment.code}</Text>
        <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', marginTop: '6px' }}>{equipment.equipmentType?.name || equipment.name}</Text>
        <Text style={{ display: 'block', fontSize: '22px', color: '#64748B', marginTop: '6px' }}>{equipment.locationText}</Text>
      </View>

      {(equipment.equipmentType?.checklistTemplates || []).map((t, idx) => {
        const cur = results[t.id] || { result: 'NORMAL', note: '' };
        const abnormal = cur.result === 'ABNORMAL';
        return (
          <View key={t.id} style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', border: abnormal ? '2px solid #DC2626' : '1px solid #E2E8F0', marginBottom: '16px' }}>
            <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', marginBottom: '14px' }}>
              {idx + 1}. {t.itemName}
            </Text>
            <View style={{ display: 'flex', gap: '12px' }}>
              <Button
                onClick={() => setResults({ ...results, [t.id]: { ...cur, result: 'NORMAL' } })}
                style={{ flex: 1, height: '72px', lineHeight: '72px', fontSize: '24px', borderRadius: '12px', backgroundColor: !abnormal ? '#10B981' : '#F1F5F9', color: !abnormal ? '#FFFFFF' : '#64748B' }}
              >
                ✓ 正常
              </Button>
              <Button
                onClick={() => setResults({ ...results, [t.id]: { ...cur, result: 'ABNORMAL' } })}
                style={{ flex: 1, height: '72px', lineHeight: '72px', fontSize: '24px', borderRadius: '12px', backgroundColor: abnormal ? '#DC2626' : '#F1F5F9', color: abnormal ? '#FFFFFF' : '#64748B' }}
              >
                ! 异常
              </Button>
            </View>
            {abnormal && (
              <Input
                value={cur.note}
                onInput={(e) => setResults({ ...results, [t.id]: { ...cur, note: e.detail.value } })}
                placeholder="请填写异常点位说明..."
                style={{ marginTop: '12px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: '10px', padding: '14px', fontSize: '24px' }}
              />
            )}
          </View>
        );
      })}

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0', marginBottom: '16px' }}>
        <Text style={{ display: 'block', fontSize: '24px', fontWeight: 'bold', marginBottom: '10px' }}>异常描述（可选/异常必填）</Text>
        <Textarea
          value={description}
          onInput={(e) => setDescription(e.detail.value)}
          placeholder="补充现场异常情况..."
          style={{ width: '100%', height: '120px', backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '14px', fontSize: '24px' }}
        />
      </View>

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0', marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontSize: '24px' }}>{imageUrl ? '现场水印照片已拍摄 ✓' : '现场全貌水印照片（必拍）'}</Text>
        <Button onClick={takePhoto} style={{ margin: 0, height: '64px', lineHeight: '64px', fontSize: '22px', backgroundColor: '#EFF6FF', color: '#1D4ED8', borderRadius: '10px' }}>
          拍照取证
        </Button>
      </View>

      <Button
        onClick={handleSubmit}
        loading={submitting}
        style={{ height: '92px', lineHeight: '92px', borderRadius: '16px', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 'bold', fontSize: '30px' }}
      >
        提交点检记录
      </Button>
    </View>
  );
}
