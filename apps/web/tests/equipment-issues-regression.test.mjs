import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readPage = (name) => fs.readFileSync(path.join(root, 'src/pages', name), 'utf8');

test('器材搜索使用 URL 参数并同步同页 URL 变化，且可见搜索框保留当前值', () => {
  const page = readPage('EquipmentsPage.tsx');
  assert.match(page, /useSearchParams\(\)/);
  assert.match(page, /searchParams\.get\('q'\)/);
  assert.match(page, /setSearchParams/);
  assert.doesNotMatch(page, /onSearch=\{setQ\}/);
  assert.match(page, /aria-label="搜索器材"/);
  assert.match(page, /onChange=\{\(e\) => setQ\(e\.target\.value\)\}/);
  assert.match(page, /useEffect\(\(\) => \{\s*setQ\(urlQ\);/);
});

test('器材编辑先在前端校验去空白后的名称、位置与有效期，不发送空名称或非法日期', () => {
  const page = readPage('EquipmentsPage.tsx');
  assert.match(page, /function buildEquipmentUpdatePayload/);
  assert.match(page, /if \(!name\) throw new Error\('请填写器材名称'\)/);
  assert.match(page, /if \(!locationText\) throw new Error\('请填写具体位置'\)/);
  assert.match(page, /有效截止日不能早于生产日期/);
  assert.match(page, /buildEquipmentUpdatePayload\(editForm, editing\)/);
});

test('器材导入只接受 API 实际支持的 .xlsx', () => {
  const page = readPage('EquipmentsPage.tsx');
  assert.match(page, /accept=\"\.xlsx\"/);
  assert.doesNotMatch(page, /accept=\"\.xlsx,\.xls\"/);
});

test('器材删除确认文案提示关联历史不可永久删除并可改报废', () => {
  const page = readPage('EquipmentsPage.tsx');
  assert.match(page, /关联点检\/隐患\/任务/);
  assert.match(page, /报废/);
  assert.match(page, /不能永久删除|无法永久删除|不可永久删除/);
});

test('快速上报载荷按 API 契约去除首尾空白并校验必填项', () => {
  const page = readPage('IssuesPage.tsx');
  assert.match(page, /function buildQuickIssuePayload/);
  assert.match(page, /if \(!equipmentCode\) throw new Error\('请填写关联器材编号'\)/);
  assert.match(page, /if \(!description\) throw new Error\('请填写隐患描述'\)/);
});

test('快速上报弹窗在移动端和桌面端真实挂载且各只出现一次', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    localStorage: dom.window.localStorage,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    Event: dom.window.Event,
    MouseEvent: dom.window.MouseEvent,
    getComputedStyle: dom.window.getComputedStyle,
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }

  const server = await createServer({
    root,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: ['react-router-dom'] },
    plugins: [{
      name: 'test-router-stub',
      enforce: 'pre',
      resolveId(id) {
        if (id === 'react-router-dom') return '\0test-router-stub';
        return null;
      },
      load(id) {
        if (id !== '\0test-router-stub') return null;
        return `
          import React from 'react';
          export const useLocation = () => ({ pathname: window.location.pathname, search: '', hash: '', state: null, key: 'test' });
          export const useNavigate = () => () => undefined;
          export const useSearchParams = () => [new URLSearchParams(), () => undefined];
          export const Link = ({ children, ...props }) => React.createElement('a', props, children);
        `;
      },
    }],
  });
  try {
    const [{ api }, { useAuthStore }, { IssuesPage }] = await Promise.all([
      server.ssrLoadModule('/src/lib/api.ts'),
      server.ssrLoadModule('/src/stores/auth.ts'),
      server.ssrLoadModule('/src/pages/IssuesPage.tsx'),
    ]);
    api.defaults.adapter = async (config) => ({
      data: config.url === '/api/issues' ? { items: [], total: 0 } : [],
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    useAuthStore.setState({
      token: 'test-token',
      user: { sub: 1, username: 'rectifier', fullName: '整改员', role: 'RECTIFIER', factoryIds: [1] },
      factoryId: null,
      loading: false,
      error: null,
    });

    for (const variant of [
      { mobile: true, path: '/m/issues' },
      { mobile: false, path: '/issues' },
    ]) {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const rootNode = createRoot(container);
      await act(async () => {
        dom.window.history.replaceState({}, '', variant.path);
        rootNode.render(React.createElement(IssuesPage, { mobile: variant.mobile }));
      });
      await act(async () => {});
      const trigger = [...container.querySelectorAll('button')].find((button) => button.textContent?.includes('快速上报隐患'));
      assert.ok(trigger, `${variant.mobile ? '移动端' : '桌面端'}缺少快速上报入口`);
      await act(async () => {
        trigger.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      const headings = [...container.querySelectorAll('h3')].filter((h) => h.textContent === '快速上报隐患');
      assert.equal(headings.length, 1, `${variant.mobile ? '移动端' : '桌面端'}快速上报弹窗应恰好出现一次`);
      await act(async () => {
        rootNode.unmount();
      });
      container.remove();
    }
  } finally {
    await server.close();
    dom.window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor === undefined) delete globalThis[key];
      else Object.defineProperty(globalThis, key, descriptor);
    }
  }
});

test('器材与隐患表头、状态 badge 均保持左对齐且 badge 不换行', () => {
  const equipment = readPage('EquipmentsPage.tsx');
  const issues = readPage('IssuesPage.tsx');
  assert.match(equipment, /<th[^>]*text-left/);
  assert.match(equipment, /inline-block whitespace-nowrap px-2 py-0\.5 rounded-full/);
  assert.match(issues, /rounded-full[^`]*text-\[10px\][^`]*whitespace-nowrap/);
  assert.match(issues, /rounded-full[^`]*whitespace-nowrap/);
});
