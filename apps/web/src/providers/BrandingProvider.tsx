import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { DEFAULT_BRANDING, type TenantBrandingConfig } from '@fire-patrol/shared';
import { applyBrandingToDOM, mergeBranding } from '@/lib/branding';
import { getErrorMessage } from '@/lib/errors';

interface BrandingContextValue {
  branding: TenantBrandingConfig;
  refreshBranding: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  refreshBranding: async () => undefined,
  loading: false,
  error: null,
});

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<TenantBrandingConfig>(DEFAULT_BRANDING);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshBranding = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/public/branding');
      const merged = mergeBranding<TenantBrandingConfig>(res.data, DEFAULT_BRANDING);
      setBranding(merged);
      applyBrandingToDOM(merged);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, '品牌配置加载失败'));
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshBranding().catch(() => undefined);
  }, [refreshBranding]);

  return <BrandingContext.Provider value={{ branding, refreshBranding, loading, error }}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  return useContext(BrandingContext);
}
