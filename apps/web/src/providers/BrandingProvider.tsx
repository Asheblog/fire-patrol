import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { DEFAULT_BRANDING, type TenantBrandingConfig } from '@fire-patrol/shared';

interface BrandingContextValue {
  branding: TenantBrandingConfig;
  refreshBranding: () => Promise<void>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  refreshBranding: async () => undefined,
});

function applyBrandingToDOM(b: TenantBrandingConfig) {
  document.documentElement.style.setProperty('--fp-action-primary', b.primaryColor || '#2563EB');
  document.title = `${b.brandName}${b.brandSubtitle ? ' · ' + b.brandSubtitle : ''}`;
  if (b.faviconUrl) {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = b.faviconUrl;
  }
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<TenantBrandingConfig>(DEFAULT_BRANDING);

  const refreshBranding = useCallback(async () => {
    try {
      const res = await api.get('/api/public/branding');
      const merged = { ...DEFAULT_BRANDING, ...res.data };
      setBranding(merged);
      applyBrandingToDOM(merged);
    } catch {
      applyBrandingToDOM(DEFAULT_BRANDING);
    }
  }, []);

  useEffect(() => {
    void refreshBranding();
  }, [refreshBranding]);

  return <BrandingContext.Provider value={{ branding, refreshBranding }}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  return useContext(BrandingContext);
}
