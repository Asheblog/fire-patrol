import { useEffect, useState } from 'react';
import { View, Text, Button, Textarea, Image } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { API_BASE, getOwnerId, request, uploadImage } from '../../services/api';
import { ApiError, resolveAssetUrl } from '../../services/inspection-core';

interface IssueItem {
  id: number;
  ticketNo: string;
  title: string;
  description: string;
  status: string;
  solution?: string | null;
  equipment?: { code: string; locationText: string };
}

interface RectifyDraft {
  solution: string;
  photoPath: string;
  uploading: boolean;
  submitting: boolean;
  error: string;
}

const EMPTY_DRAFT: RectifyDraft = { solution: '', photoPath: '', uploading: false, submitting: false, error: '' };

const STATUS_TABS: Array<[string, string]> = [
  ['PENDING', '待整改'],
  ['PENDING_AUDIT', '待复核'],
  ['CLOSED', '已关闭'],
];

export default function IssuesPage() {
  const [status, setStatus] = useState('PENDING');
  const [items, setItems] = useState<IssueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [drafts, setDrafts] = useState<Record<number, RectifyDraft>>({});

  const load = async (targetStatus = status, showLoading = true) => {
    if (showLoading) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const r = await request<{ items: IssueItem[] }>(`/api/issues?status=${encodeURIComponent(targetStatus)}&pageSize=100`);
      setItems(Array.isArray(r?.items) ? r.items : []);
      setLoadError('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setLoadError((err as Error).message || '隐患列表加载失败');
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    void load(status);
  }, [status]);

  useDidShow(() => {
    try {
      getOwnerId();
    } catch {
      return;
    }
    void load(status, false);
  });

  const updateDraft = (issueId: number, patch: Partial<RectifyDraft>) => {
    setDrafts((prev) => ({ ...prev, [issueId]: { ...(prev[issueId] || EMPTY_DRAFT), ...patch } }));
  };

  const takeFixedPhoto = async (issue: IssueItem) => {
    const draft = drafts[issue.id] || EMPTY_DRAFT;
    if (draft.uploading || draft.submitting) return;
    updateDraft(issue.id, { error: '' });
    let temp = '';
    try {
      const media = await Taro.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['camera'] });
      temp = media.tempFiles?.[0]?.tempFilePath || '';
    } catch (err) {
      const detail = err as { errMsg?: string; message?: string };
      if (!/cancel/.test(detail?.errMsg || detail?.message || '')) {
        updateDraft(issue.id, { error: '请授权使用相机拍摄整改后照片' });
      }
      return;
    }
    if (!temp) {
      updateDraft(issue.id, { error: '未获取到照片，请重拍' });
      return;
    }
    updateDraft(issue.id, { uploading: true, photoPath: temp });
    try {
      const url = await uploadImage(temp);
      updateDraft(issue.id, { uploading: false, photoPath: url });
    } catch (err) {
      const message = err instanceof ApiError && err.status >= 400 && err.status < 500
        ? `照片上传被拒绝：${err.message}`
        : '照片上传失败，请检查网络后重试';
      updateDraft(issue.id, { uploading: false, photoPath: '', error: message });
    }
  };

  const submitRectify = async (issue: IssueItem) => {
    const draft = drafts[issue.id] || EMPTY_DRAFT;
    if (draft.submitting || draft.uploading) return;
    const solution = draft.solution.trim();
    if (solution.length < 2) {
      updateDraft(issue.id, { error: '请填写整改说明（至少 2 个字）' });
      return;
    }
    if (!draft.photoPath) {
      updateDraft(issue.id, { error: '请先拍摄并上传整改后复拍照片' });
      return;
    }
    updateDraft(issue.id, { submitting: true, error: '' });
    try {
      await request(`/api/issues/${issue.id}/rectify`, {
        method: 'POST',
        data: { solution, fixedImageUrls: [draft.photoPath] },
      });
      setDrafts((prev) => ({ ...prev, [issue.id]: { ...EMPTY_DRAFT } }));
      Taro.showToast({ title: '已提交复核', icon: 'success' });
      await load(status, false);
    } catch (err) {
      updateDraft(issue.id, { submitting: false, error: (err as Error).message || '提交失败，请重试' });
    }
  };

  return (
    <View style={{ padding: '20px', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <View style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
        {STATUS_TABS.map(([k, lbl]) => (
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

      {loading ? (
        <Text style={{ display: 'block', textAlign: 'center', color: '#64748B', fontSize: '24px', padding: '60px 0' }}>正在加载隐患单...</Text>
      ) : loadError ? (
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '24px', textAlign: 'center', border: '1px solid #FCA5A5' }}>
          <Text style={{ display: 'block', color: '#B91C1C', fontSize: '24px', marginBottom: '16px' }}>{loadError}</Text>
          <Button onClick={() => void load(status)} style={{ height: '68px', lineHeight: '68px', borderRadius: '12px', backgroundColor: '#2563EB', color: '#FFFFFF', fontSize: '24px' }}>重新加载</Button>
        </View>
      ) : items.length === 0 ? (
        <Text style={{ display: 'block', textAlign: 'center', color: '#94A3B8', padding: '60px 0' }}>当前状态下暂无隐患单</Text>
      ) : (
        items.map((iss) => {
          const draft = drafts[iss.id] || EMPTY_DRAFT;
          const photoUrl = resolveAssetUrl(draft.photoPath, API_BASE);
          return (
            <View key={iss.id} style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', padding: '22px', border: '1px solid #E2E8F0', marginBottom: '16px' }}>
              <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', color: '#0F172A' }}>{iss.ticketNo}</Text>
              <Text style={{ display: 'block', fontSize: '24px', color: '#334155', marginTop: '8px' }}>{iss.title}</Text>
              <Text style={{ display: 'block', fontSize: '22px', color: '#64748B', marginTop: '4px' }}>{iss.equipment?.code} · {iss.equipment?.locationText}</Text>
              <Text style={{ display: 'block', fontSize: '22px', color: '#B91C1C', marginTop: '8px' }}>{iss.description}</Text>
              {iss.solution ? (
                <Text style={{ display: 'block', fontSize: '22px', color: '#475569', marginTop: '8px' }}>整改说明：{iss.solution}</Text>
              ) : null}
              {status !== 'CLOSED' && (
                <View style={{ marginTop: '14px' }}>
                  <Textarea
                    value={draft.solution}
                    onInput={(e) => updateDraft(iss.id, { solution: e.detail.value })}
                    placeholder="填写整改说明（至少 2 个字）..."
                    style={{ width: '100%', height: '100px', backgroundColor: '#F8FAFC', borderRadius: '10px', padding: '12px', fontSize: '24px', marginBottom: '10px' }}
                  />
                  <View style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                    <Button
                      onClick={() => void takeFixedPhoto(iss)}
                      disabled={draft.uploading || draft.submitting}
                      style={{ margin: 0, height: '68px', lineHeight: '68px', borderRadius: '12px', backgroundColor: '#EFF6FF', color: '#1D4ED8', fontSize: '22px' }}
                    >
                      {draft.uploading ? '照片上传中...' : draft.photoPath ? '重拍整改后照片' : '拍摄整改后照片（必拍）'}
                    </Button>
                    {photoUrl ? <Image src={photoUrl} mode="aspectFill" style={{ width: '68px', height: '68px', borderRadius: '10px', border: '1px solid #E2E8F0' }} /> : null}
                  </View>
                  {draft.photoPath && photoUrl && !draft.uploading ? (
                    <Text style={{ display: 'block', fontSize: '22px', color: '#047857', marginBottom: '10px' }}>复拍照片已上传 ✓</Text>
                  ) : null}
                  {draft.error ? (
                    <Text style={{ display: 'block', fontSize: '22px', color: '#B91C1C', marginBottom: '10px' }}>{draft.error}</Text>
                  ) : null}
                  <Button
                    onClick={() => void submitRectify(iss)}
                    loading={draft.submitting}
                    disabled={draft.submitting || draft.uploading}
                    style={{ height: '72px', lineHeight: '72px', borderRadius: '12px', backgroundColor: '#2563EB', color: '#FFFFFF', fontSize: '24px' }}
                  >
                    {draft.submitting ? '提交中...' : '提交整改 · 推送超管复核'}
                  </Button>
                </View>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}
