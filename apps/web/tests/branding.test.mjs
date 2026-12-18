import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBrandingToDOM, mergeBranding } from '../src/lib/branding.ts';

const defaults = {
  brandName: 'FirePatrol', brandSubtitle: '消防巡检中枢', primaryColor: '#2563EB', faviconUrl: '',
};

function createDocumentStub() {
  const css = {};
  let favicon = null;
  let appendCount = 0;
  const doc = {
    title: '',
    documentElement: { style: { setProperty: (key, value) => { css[key] = value; } } },
    head: {
      querySelector: (selector) => (selector === 'link[data-fp-favicon]' ? favicon : null),
      appendChild: (el) => { appendCount += 1; favicon = el; },
    },
    createElement: () => {
      const el = { rel: '', href: '', dataset: {}, removed: false, remove() { el.removed = true; favicon = null; } };
      return el;
    },
  };
  return { doc, css, getFavicon: () => favicon, getAppendCount: () => appendCount };
}

test('品牌主色与标题实时更新，favicon 更新后清空会移除', () => {
  const stub = createDocumentStub();
  const first = mergeBranding({ brandName: '安全云', brandSubtitle: '点检', primaryColor: '#0d9488', faviconUrl: '/f.ico' }, defaults);
  applyBrandingToDOM(first, stub.doc);
  assert.equal(stub.css['--fp-action-primary'], '#0D9488');
  assert.equal(stub.doc.title, '安全云 · 点检');
  assert.equal(stub.getFavicon().href, '/f.ico');

  applyBrandingToDOM({ ...first, faviconUrl: '', primaryColor: '#7C3AED' }, stub.doc);
  assert.equal(stub.css['--fp-action-primary'], '#7C3AED');
  assert.equal(stub.getFavicon(), null);
  assert.equal(stub.getAppendCount(), 1);
});

test('公开接口异常色值回退默认主色', () => {
  assert.equal(mergeBranding({ primaryColor: 'not-a-color' }, defaults).primaryColor, '#2563EB');
  assert.equal(mergeBranding({ primaryColor: '#0D9488', brandName: '甲' }, defaults).brandName, '甲');
});
