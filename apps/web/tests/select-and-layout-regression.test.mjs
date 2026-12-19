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
const readSource = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('业务页面全部改用了自定义 SelectField，不再残留原生 select 控件', () => {
  const files = [
    'src/components/layout/AppLayout.tsx',
    'src/pages/UsersPage.tsx',
    'src/pages/EquipmentsPage.tsx',
    'src/pages/InspectionsPage.tsx',
    'src/pages/IssuesPage.tsx',
    'src/pages/PlansPage.tsx',
  ];
  for (const file of files) {
    const content = readSource(file);
    assert.doesNotMatch(content, /<select[\s>]/, `${file} 仍包含原生 <select>`);
    assert.match(content, /SelectField/, `${file} 应使用 SelectField`);
  }
});

test('移动端隐患页将快速上报按钮与状态 Tab 分离，避免 390px 横向溢出', () => {
  const page = readSource('src/pages/IssuesPage.tsx');
  assert.match(page, /\{!isMobile && canRectify && \(/);
  assert.match(page, /\{isMobile && canRectify && \(/);
  assert.match(page, /isMobile \? 'gap-3 justify-between h-12 overflow-x-auto overflow-y-hidden' : 'gap-5 h-12 overflow-x-auto overflow-y-hidden'/);
});

test('点检记录表收拢为 7 列且缩小最小宽度，桌面端无多余横向滚动条', () => {
  const page = readSource('src/pages/InspectionsPage.tsx');
  assert.match(page, /min-w-\[560px\]/);
  assert.doesNotMatch(page, /min-w-\[760px\]/);
  assert.match(page, /colSpan=\{7\}/);
});

test('SelectField 渲染 combobox、点击展开 listbox、点击选项回传值并关闭', async () => {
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
    KeyboardEvent: dom.window.KeyboardEvent,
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
          export const useLocation = () => ({ pathname: '/', search: '', hash: '', state: null, key: 'test' });
          export const useNavigate = () => () => undefined;
          export const useSearchParams = () => [new URLSearchParams(), () => undefined];
          export const Link = ({ children, ...props }) => React.createElement('a', props, children);
        `;
      },
    }],
  });

  try {
    const { SelectField } = await server.ssrLoadModule('/src/components/ui/SelectField.tsx');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const rootNode = createRoot(container);

    let selected = 'A';
    const onChange = (next) => {
      selected = next;
      rootNode.render(React.createElement(SelectField, {
        ariaLabel: '测试下拉',
        value: selected,
        onChange,
        options: [
          { value: 'A', label: '选项 A' },
          { value: 'B', label: '选项 B' },
        ],
      }));
    };

    await act(async () => {
      rootNode.render(React.createElement(SelectField, {
        ariaLabel: '测试下拉',
        value: selected,
        onChange,
        options: [
          { value: 'A', label: '选项 A' },
          { value: 'B', label: '选项 B' },
        ],
      }));
    });

    const trigger = container.querySelector('[role="combobox"]');
    assert.ok(trigger, '应渲染 combobox 触发器');
    assert.equal(trigger.textContent, '选项 A');
    assert.equal(container.querySelector('[role="listbox"]'), null);

    await act(async () => {
      trigger.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    });

    const listbox = container.querySelector('[role="listbox"]');
    assert.ok(listbox, '点击后应展开 listbox');
    const options = [...listbox.querySelectorAll('[role="option"]')];
    assert.equal(options.length, 2);
    assert.equal(options[0].getAttribute('aria-selected'), 'true');

    const optionB = options[1].querySelector('button');
    await act(async () => {
      optionB.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    });

    assert.equal(selected, 'B');
    assert.equal(container.querySelector('[role="listbox"]'), null);

    await act(async () => {
      rootNode.unmount();
    });
    container.remove();
  } finally {
    await server.close();
    dom.window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor === undefined) delete globalThis[key];
      else Object.defineProperty(globalThis, key, descriptor);
    }
  }
});
