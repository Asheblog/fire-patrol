export interface BrandingDOMShape {
  brandName: string;
  brandSubtitle: string;
  primaryColor: string;
  faviconUrl: string;
}

export interface BrandingDocument {
  title: string;
  documentElement: { style: { setProperty(name: string, value: string): void } };
  head: { querySelector(selector: string): { remove(): void; href?: string } | null; appendChild(el: unknown): unknown };
  createElement(tag: string): { rel: string; href: string; dataset: Record<string, string>; remove(): void };
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function mergeBranding<T extends BrandingDOMShape>(raw: Partial<T> | null | undefined, defaults: T): T {
  const safe: Partial<T> = raw && typeof raw === 'object' ? raw : {};
  const color = typeof safe.primaryColor === 'string' ? safe.primaryColor.trim() : '';
  return {
    ...defaults,
    ...safe,
    primaryColor: HEX_COLOR.test(color) ? color.toUpperCase() : defaults.primaryColor,
  };
}

export function applyBrandingToDOM(b: BrandingDOMShape, doc: BrandingDocument = document) {
  const primary = HEX_COLOR.test(b.primaryColor) ? b.primaryColor.toUpperCase() : '#2563EB';
  doc.documentElement.style.setProperty('--fp-action-primary', primary);
  doc.title = `${b.brandName}${b.brandSubtitle ? ' · ' + b.brandSubtitle : ''}`;
  const existing = doc.head.querySelector('link[data-fp-favicon]');
  if (b.faviconUrl) {
    const link = existing ?? (() => {
      const el = doc.createElement('link');
      el.rel = 'icon';
      el.dataset.fpFavicon = 'true';
      doc.head.appendChild(el);
      return el;
    })();
    link.href = b.faviconUrl;
  } else if (existing) {
    existing.remove();
  }
}
