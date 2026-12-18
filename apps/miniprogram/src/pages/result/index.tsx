import { useEffect, useState } from 'react';
import { View, Text, Button } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { parseQrPayload } from '@fire-patrol/shared';
import { fetchPublicConfig } from '../../services/api';
import { safeDecodeParam } from '../../services/inspection-core';

const RESULT_LABELS = ['NORMAL', 'ABNORMAL'];

export default function ResultPage() {
  const router = useRouter();
  const code = safeDecodeParam(router.params.code || '');
  const rawResult = safeDecodeParam(router.params.result || 'NORMAL');
  const result = RESULT_LABELS.includes(rawResult) ? rawResult : 'NORMAL';
  const ticket = safeDecodeParam(router.params.ticket || '');
  const [templateId, setTemplateId] = useState('');
  const [configLoaded, setConfigLoaded] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeState, setSubscribeState] = useState('');

  useEffect(() => {
    let active = true;
    void fetchPublicConfig().then((cfg) => {
      if (!active) return;
      setTemplateId(cfg?.wechatSubscribeTemplateId || '');
      setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribe = async () => {
    if (subscribing) return;
    if (!templateId) {
      setSubscribeState('当前尚未配置微信服务通知模板，请联系管理员');
      return;
    }
    setSubscribing(true);
    setSubscribeState('');
    try {
      const res = await Taro.requestSubscribeMessage(
        { tmplIds: [templateId] } as unknown as Parameters<typeof Taro.requestSubscribeMessage>[0],
      );
      const answer = (res as Record<string, unknown>)[templateId];
      if (answer === 'accept') {
        setSubscribeState('已订阅，整改与复核结果将通过微信服务通知推送给您');
        Taro.showToast({ title: '已开启整改结果通知', icon: 'success' });
      } else if (answer === 'reject') {
        setSubscribeState('您已拒绝订阅，可稍后再次开启');
      } else {
        setSubscribeState('订阅未完成，可稍后再次点击开启');
      }
    } catch (err) {
      const detail = err as { errMsg?: string; message?: string };
      if (!/cancel/.test(detail?.errMsg || detail?.message || '')) {
        setSubscribeState('订阅请求失败，请稍后重试或在微信设置中开启通知');
      }
    } finally {
      setSubscribing(false);
    }
  };

  const handleContinueScan = async () => {
    try {
      const res = await Taro.scanCode({ scanType: ['qrCode'] });
      const parsed = parseQrPayload(res.result || '');
      if (!parsed) {
        Taro.showToast({ title: '未识别到器材编号', icon: 'none' });
        return;
      }
      Taro.redirectTo({ url: `/pages/inspection/index?code=${encodeURIComponent(parsed)}` });
    } catch (err) {
      const detail = err as { errMsg?: string; message?: string };
      if (/cancel/.test(detail?.errMsg || detail?.message || '')) {
        Taro.navigateBack();
      } else {
        Taro.showToast({ title: '扫码失败，请重试或返回首页', icon: 'none' });
      }
    }
  };

  return (
    <View style={{ padding: '36px 24px', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '36px 24px', textAlign: 'center', border: '1px solid #A7F3D0', marginBottom: '24px' }}>
        <Text style={{ display: 'block', fontSize: '56px', color: '#10B981' }}>✓</Text>
        <Text style={{ display: 'block', fontSize: '32px', fontWeight: 'bold', color: '#047857', marginTop: '12px' }}>
          {result === 'ABNORMAL' ? '点检已提交 · 已自动生成隐患单' : '点检提交成功 · 器材状态正常'}
        </Text>
        <Text style={{ display: 'block', fontSize: '24px', color: '#64748B', marginTop: '10px' }}>器材编号：{code}</Text>
        {ticket ? <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', color: '#DC2626', marginTop: '8px' }}>隐患单号：{ticket}</Text> : null}
      </View>

      {result === 'ABNORMAL' && (
        <View style={{ backgroundColor: '#EFF6FF', borderRadius: '16px', padding: '22px', border: '1px solid #BFDBFE', marginBottom: '24px' }}>
          <Text style={{ display: 'block', fontSize: '26px', fontWeight: 'bold', color: '#1D4ED8' }}>订阅微信服务通知</Text>
          <Text style={{ display: 'block', fontSize: '22px', color: '#1E40AF', marginTop: '6px', marginBottom: '14px' }}>开启后，整改与复核结果将通过微信服务通知第一时间推送到您</Text>
          <Button
            onClick={handleSubscribe}
            loading={subscribing}
            disabled={subscribing || (configLoaded && !templateId)}
            style={{ margin: 0, height: '68px', lineHeight: '68px', backgroundColor: templateId ? '#2563EB' : '#94A3B8', color: '#FFFFFF', borderRadius: '12px', fontSize: '24px' }}
          >
            {configLoaded && !templateId ? '服务通知未配置' : '允许整改结果通知'}
          </Button>
          {subscribeState ? (
            <Text style={{ display: 'block', fontSize: '22px', color: '#1E40AF', marginTop: '10px' }}>{subscribeState}</Text>
          ) : null}
        </View>
      )}

      <Button onClick={handleContinueScan} style={{ height: '92px', lineHeight: '92px', borderRadius: '16px', backgroundColor: '#2563EB', color: '#FFFFFF', fontWeight: 'bold', fontSize: '30px', marginBottom: '16px' }}>
        继续扫码下一台（连续模式）
      </Button>
      <Button onClick={() => Taro.switchTab({ url: '/pages/home/index' })} style={{ height: '80px', lineHeight: '80px', borderRadius: '14px', backgroundColor: '#FFFFFF', color: '#334155', fontSize: '26px', border: '1px solid #CBD5E1' }}>
        返回巡检首页
      </Button>
    </View>
  );
}
