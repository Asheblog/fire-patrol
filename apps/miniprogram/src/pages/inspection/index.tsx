import { useEffect, useRef, useState } from 'react';
import { View, Text, Button, Textarea, Input } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { parseQrPayload } from '@fire-patrol/shared';
import { request, uploadImage } from '../../services/api';
import { ApiError } from '../../services/inspection-core';
import { buildQueuedInspection, newUuidV4, safeDecodeParam, validateInspection, type EquipmentInfo, type InspectionItemResult } from '../../services/inspection-core';
import { enqueueOffline, saveLocalPhoto, submitInspection } from '../../services/offline-queue';

export default function InspectionPage() {
  const router = useRouter();
  const rawParam = safeDecodeParam(router.params.q || router.params.code || '');
  const nfcParam = router.params.nfc || '';
  const code = nfcParam ? rawParam.trim() : parseQrPayload(rawParam);
  const [equipment, setEquipment] = useState<EquipmentInfo | null>(null);
  const [results, setResults] = useState<Record<number, InspectionItemResult>>({});
  const [description, setDescription] = useState('');
  const [localPhotoPath, setLocalPhotoPath] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const submissionIdRef = useRef('');
  const capturedAtRef = useRef('');

  const loadEquipment = () => {
    if (!code) {
      setLoading(false);
      setError('器材二维码或编号无效');
      return;
    }
    setLoading(true);
    setError('');
    void request<EquipmentInfo>(`/api/equipments/by-code/${encodeURIComponent(code)}`)
      .then((eq) => {
        setEquipment(eq);
        const init: Record<number, InspectionItemResult> = {};
        for (const item of eq.equipmentType?.checklistTemplates || []) {
          init[item.id] = { result: 'NORMAL', note: '', numericValue: '' };
        }
        setResults(init);
        submissionIdRef.current = newUuidV4();
      })
      .catch((err) => setError((err as Error).message || '器材不存在'))
      .finally(() => setLoading(false));
  };

  useEffect(loadEquipment, [code]);

  const takePhoto = async () => {
    setPhotoError('');
    let temp = '';
    try {
      const media = await Taro.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['camera'] });
      temp = media.tempFiles?.[0]?.tempFilePath || '';
    } catch (err) {
      const detail = err as { errMsg?: string; message?: string };
      if (!/cancel/.test(detail?.errMsg || detail?.message || '')) {
        setPhotoError('请授权使用相机拍照');
      }
      return;
    }
    if (!temp) {
      setPhotoError('未获取到照片，请重试');
      return;
    }
    let savedPath = temp;
    try {
      savedPath = saveLocalPhoto(temp);
    } catch {
      setPhotoError('本地照片保存失败，请尽快提交或重试');
    }
    setLocalPhotoPath(savedPath);
    setPhotoUrl('');
    capturedAtRef.current = new Date().toISOString();
    setUploadingPhoto(true);
    try {
      const url = await uploadImage(savedPath);
      setPhotoUrl(url);
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 408 && err.status !== 429) {
        setPhotoError(`照片上传被拒绝：${err.message}`);
        return;
      }
      setPhotoError(`照片暂未上传：${(err as Error).message || '网络异常'}；提交时将保存在离线队列`);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async () => {
    if (!equipment || submitting) return;
    setError('');
    try {
      validateInspection(equipment, results, description, Boolean(localPhotoPath || photoUrl));
    } catch (err) {
      setError((err as Error).message);
      Taro.showToast({ title: (err as Error).message, icon: 'none' });
      return;
    }
    if (!submissionIdRef.current) submissionIdRef.current = newUuidV4();
    const capturedAt = capturedAtRef.current || new Date().toISOString();
    setSubmitting(true);
    try {
      let url = photoUrl;
      if (!url && localPhotoPath) {
        try {
          url = await uploadImage(localPhotoPath);
          setPhotoUrl(url);
          setPhotoError('');
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 408 && err.status !== 429) throw err;
        }
      }
      if (!url && localPhotoPath && !localPhotoPath.startsWith('wxfile://usr/') && !localPhotoPath.startsWith('http://usr/')) {
        const savedPath = saveLocalPhoto(localPhotoPath);
        setLocalPhotoPath(savedPath);
        throw new Error('照片暂未上传，已保存到本机，请再次提交或联网后同步');
      }
      const payload = buildQueuedInspection({
        equipment,
        results,
        description,
        clientSubmissionId: submissionIdRef.current,
        photoUrl: url,
        localPhotoPath: url ? undefined : localPhotoPath,
        nfcUid: nfcParam || undefined,
        capturedAt,
      });
      if (!url) {
        enqueueOffline(payload);
        Taro.showToast({ title: '网络较弱，已存入离线队列', icon: 'none' });
        Taro.navigateBack();
        return;
      }
      try {
        const r = await submitInspection(payload);
        Taro.showToast({ title: '提交成功', icon: 'success' });
        Taro.redirectTo({
          url: `/pages/result/index?code=${encodeURIComponent(equipment.code)}&result=${r.overallResult}&ticket=${encodeURIComponent(r.issue?.ticketNo || '')}`,
        });
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 0 || status >= 500 || status === 408 || status === 429) {
          enqueueOffline(payload);
          Taro.showToast({ title: '网络不稳定，已保存到离线队列', icon: 'none' });
          Taro.navigateBack();
          return;
        }
        throw err;
      }
    } catch (err) {
      const text = (err as Error).message || '提交失败，请重试';
      setError(text);
      Taro.showToast({ title: text, icon: 'none' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={{ padding: '40px', textAlign: 'center' }}>
        <Text>正在加载器材 {code} 与检查项模板...</Text>
      </View>
    );
  }

  if (error && !equipment) {
    return (
      <View style={{ padding: '40px', textAlign: 'center' }}>
        <Text style={{ display: 'block', color: '#B91C1C', marginBottom: '20px' }}>{error}</Text>
        <Button onClick={loadEquipment} style={{ backgroundColor: '#2563EB', color: '#FFFFFF', borderRadius: '12px' }}>重新加载</Button>
      </View>
    );
  }

  if (!equipment) return null;

  return (
    <View style={{ padding: '24px', paddingBottom: '160px' }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', padding: '22px', borderLeft: '8px solid #DC2626', marginBottom: '20px' }}>
        <Text style={{ display: 'block', fontSize: '32px', fontWeight: 'bold', color: '#DC2626' }}>{equipment.code}</Text>
        <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', marginTop: '6px' }}>{equipment.equipmentType?.name || equipment.name}</Text>
        <Text style={{ display: 'block', fontSize: '22px', color: '#64748B', marginTop: '6px' }}>{equipment.locationText}</Text>
      </View>

      {(equipment.equipmentType?.checklistTemplates || []).map((t, idx) => {
        const cur = results[t.id] || { result: 'NORMAL', note: '', numericValue: '' };
        const abnormal = cur.result === 'ABNORMAL';
        return (
          <View key={t.id} style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', border: abnormal ? '2px solid #DC2626' : '1px solid #E2E8F0', marginBottom: '16px' }}>
            <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', marginBottom: '14px' }}>
              {idx + 1}. {t.itemName}
            </Text>
            {t.inputType === 'NUMBER' && (
              <Input
                type="digit"
                value={cur.numericValue ?? ''}
                onInput={(e) => setResults({ ...results, [t.id]: { ...cur, numericValue: e.detail.value } })}
                placeholder={`输入实测数值${t.unit ? ` (${t.unit})` : ''}`}
                style={{ height: '76px', padding: '0 16px', marginBottom: '14px', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#F8FAFC', fontSize: '24px' }}
              />
            )}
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
                placeholder="请填写异常点位说明（必填）..."
                style={{ marginTop: '12px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: '10px', padding: '14px', fontSize: '24px' }}
              />
            )}
          </View>
        );
      })}

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0', marginBottom: '16px' }}>
        <Text style={{ display: 'block', fontSize: '24px', fontWeight: 'bold', marginBottom: '10px' }}>异常描述（异常时必填）</Text>
        <Textarea
          value={description}
          maxlength={1000}
          onInput={(e) => setDescription(e.detail.value)}
          placeholder="补充现场异常情况..."
          style={{ width: '100%', height: '120px', backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '14px', fontSize: '24px' }}
        />
      </View>

      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '20px', border: '1px solid #E2E8F0', marginBottom: '24px' }}>
        <View style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: '24px', flex: 1 }}>
            {uploadingPhoto ? '照片上传中...' : photoUrl ? '现场水印照片已上传 ✓' : localPhotoPath ? '照片已拍，待上传' : '现场全貌水印照片（必拍）'}
          </Text>
          <Button onClick={takePhoto} disabled={uploadingPhoto || submitting} style={{ margin: 0, height: '64px', lineHeight: '64px', fontSize: '22px', backgroundColor: '#EFF6FF', color: '#1D4ED8', borderRadius: '10px' }}>
            {localPhotoPath ? '重拍' : '拍照取证'}
          </Button>
        </View>
        {photoError ? <Text style={{ display: 'block', fontSize: '22px', color: '#B45309', marginTop: '10px' }}>{photoError}</Text> : null}
      </View>

      {error ? <Text style={{ display: 'block', fontSize: '24px', color: '#B91C1C', marginBottom: '16px' }}>{error}</Text> : null}

      <Button
        onClick={handleSubmit}
        loading={submitting}
        disabled={submitting || uploadingPhoto}
        style={{ height: '92px', lineHeight: '92px', borderRadius: '16px', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 'bold', fontSize: '30px' }}
      >
        {submitting ? '提交中...' : '提交点检记录'}
      </Button>
    </View>
  );
}
