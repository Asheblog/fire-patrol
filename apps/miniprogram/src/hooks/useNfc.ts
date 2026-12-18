import { useCallback, useEffect, useRef, useState } from 'react';
import Taro from '@tarojs/taro';
import { extractNfcUid } from '../services/inspection-core';

type NfcCallback = (res: { id?: ArrayBuffer; messages?: Array<{ id?: ArrayBuffer }> }) => void;

/**
 * 微信小程序 NFC 贴片打卡 Hook（双模识别：二维码 + NFC 无源贴片）
 */
export function useNfcScanner(onCode: (uid: string) => void) {
  const [scanning, setScanning] = useState(false);
  const listenerRef = useRef<NfcCallback | null>(null);
  const adapterRef = useRef<ReturnType<typeof Taro.getNFCAdapter> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const adapter = adapterRef.current;
      if (!adapter) return;
      if (listenerRef.current) adapter.offDiscovered(listenerRef.current);
      listenerRef.current = null;
      adapterRef.current = null;
      void adapter.stopDiscovery().catch(() => undefined);
    };
  }, []);

  const startNfcScan = useCallback(async () => {
    if (typeof Taro.getNFCAdapter !== 'function') {
      Taro.showToast({ title: '当前微信版本不支持 NFC', icon: 'none' });
      return;
    }
    let adapter: ReturnType<typeof Taro.getNFCAdapter> | null = null;
    try {
      const active = Taro.getNFCAdapter();
      adapter = active;
      adapterRef.current = active;
      if (listenerRef.current) active.offDiscovered(listenerRef.current);
      const handle: NfcCallback = (res) => {
        const uid = extractNfcUid(res || {});
        if (!uid) return;
        void active.stopDiscovery().catch(() => undefined);
        active.offDiscovered(handle);
        listenerRef.current = null;
        if (mountedRef.current) setScanning(false);
        onCode(uid);
      };
      listenerRef.current = handle;
      active.onDiscovered(handle);
      setScanning(true);
      await active.startDiscovery();
      if (mountedRef.current) Taro.showToast({ title: '请将手机贴近器材 NFC 贴片', icon: 'none' });
    } catch {
      if (adapter) {
        if (listenerRef.current) adapter.offDiscovered(listenerRef.current);
        listenerRef.current = null;
        adapterRef.current = null;
        await adapter.stopDiscovery().catch(() => undefined);
      }
      if (mountedRef.current) {
        setScanning(false);
        Taro.showToast({ title: '启动 NFC 失败，请使用扫码', icon: 'none' });
      }
    }
  }, [onCode]);

  return { scanning, startNfcScan };
}
