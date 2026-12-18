import { useCallback, useState } from 'react';
import Taro from '@tarojs/taro';

/**
 * 微信小程序 NFC 贴片打卡 Hook（双模识别预留：二维码 + NFC 无源贴片）
 */
export function useNfcScanner(onCode: (uid: string) => void) {
  const [scanning, setScanning] = useState(false);

  const startNfcScan = useCallback(() => {
    const taroAny = Taro as unknown as {
      getNFCAdapter?: () => {
        startHCE?: (aids: string[]) => Promise<void>;
        onDiscover?: (cb: (res: { id?: string }) => void) => void;
      };
    };
    if (!taroAny.getNFCAdapter) {
      Taro.showToast({ title: '当前微信版本不支持 NFC', icon: 'none' });
      return;
    }
    try {
      const adapter = taroAny.getNFCAdapter();
      adapter.onDiscover?.((res) => {
        if (res?.id) {
          setScanning(false);
          onCode(res.id);
        }
      });
      setScanning(true);
      Taro.showToast({ title: '请将手机贴近器材 NFC 贴片', icon: 'none' });
    } catch {
      Taro.showToast({ title: '启动 NFC 失败，请使用扫码', icon: 'none' });
    }
  }, [onCode]);

  return { scanning, startNfcScan };
}
