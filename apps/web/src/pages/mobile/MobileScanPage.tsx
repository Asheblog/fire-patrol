import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { parseQrPayload } from '@fire-patrol/shared';
import { api } from '@/lib/api';

export function MobileScanPage() {
  const navigate = useNavigate();
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);
  const handledRef = useRef(false);

  useEffect(() => {
    let active = true;
    import('html5-qrcode')
      .then(async ({ Html5Qrcode }) => {
        if (!active) return;
        if (!document.getElementById('fp-qr-reader')) return;
        const scanner = new Html5Qrcode('fp-qr-reader');
        scannerRef.current = scanner as unknown as { stop: () => Promise<void>; clear: () => void };
        try {
          await scanner.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 240, height: 240 } },
            (decodedText) => {
              if (handledRef.current) return;
              const code = parseQrPayload(decodedText);
              if (code) {
                handledRef.current = true;
                void scanner.stop().catch(() => undefined);
                navigate(`/m/inspection/${encodeURIComponent(code)}`);
              }
            },
            () => undefined,
          );
          if (active) setStarting(false);
        } catch {
          if (!active) return;
          setStarting(false);
          setError('无法访问摄像头（需 HTTPS 或 localhost），请使用下方编号查找');
        }
      })
      .catch(() => { if (active) { setStarting(false); setError('扫码组件加载失败，请使用下方编号查找'); } });

    return () => {
      active = false;
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => undefined).finally(() => {
          try { scannerRef.current?.clear(); } catch { /* 已卸载的节点无需清理 */ }
        });
      }
    };
  }, [navigate]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseQrPayload(manualCode);
    if (!code) {
      setError('请输入有效的器材编号，例如 FP-A-0012');
      return;
    }
    setError('');
    navigate(`/m/inspection/${encodeURIComponent(code)}`);
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-white max-w-[430px] mx-auto flex flex-col">
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
        <button onClick={() => navigate('/m/dashboard')} className="text-xs text-slate-300 cursor-pointer">
          ‹ 返回
        </button>
        <div className="text-sm font-bold">FirePatrol 增强扫码</div>
        <span className="w-8" />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4 min-h-[360px]">
        <div id="fp-qr-reader" className="w-full max-w-[300px] rounded-2xl overflow-hidden border-2 border-sky-400" />
        {starting && !error && <div className="mt-4 text-xs text-slate-300 text-center">正在启动摄像头...</div>}
        {error && <div role="alert" className="mt-4 text-xs text-amber-300 text-center">{error}</div>}
        <p className="mt-4 text-xs text-slate-300">对准消防器材二维码 · 支持强弱光自适应</p>
      </div>

      <div className="bg-white text-slate-900 rounded-t-2xl p-5 space-y-3">
        <div className="text-sm font-bold">无法扫码？按编号快速定位</div>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            aria-label="器材编号"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="输入器材编号 (如 FP-A-0012)"
            className="flex-1 h-11 px-3 rounded-xl border border-slate-300 text-sm outline-none"
          />
          <button type="submit" className="h-11 px-4 rounded-xl fp-primary-bg text-white text-sm font-semibold cursor-pointer">
            查找
          </button>
        </form>
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
          微信用户提示：在微信中直接扫统一码可自动唤起「FirePatrol 消防点检助手」小程序，支持离线缓存与连续扫码。
        </div>
      </div>
    </div>
  );
}
