import { View, Text, Button } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';

export default function ResultPage() {
  const router = useRouter();
  const code = router.params.code || '';
  const result = router.params.result || 'NORMAL';
  const ticket = router.params.ticket || '';

  const handleSubscribe = () => {
    Taro.showToast({ title: '已开启整改结果微信通知', icon: 'success' });
  };

  const handleContinueScan = async () => {
    try {
      const res = await Taro.scanCode({ scanType: ['qrCode'] });
      const parsed = res.result.split('/').pop() || res.result;
      Taro.redirectTo({ url: `/pages/inspection/index?code=${encodeURIComponent(parsed)}` });
    } catch {
      Taro.navigateBack();
    }
  };

  return (
    <View style={{ padding: '36px 24px' }}>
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
          <Button onClick={handleSubscribe} style={{ margin: 0, height: '68px', lineHeight: '68px', backgroundColor: '#2563EB', color: '#FFFFFF', borderRadius: '12px', fontSize: '24px' }}>
            允许整改结果通知
          </Button>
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
