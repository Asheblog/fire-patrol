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

test('移动端隐患页使用独立的快速上报按钮与状态 Tab 结构', () => {
  const page = readSource('src/pages/IssuesPage.tsx');
  assert.match(page, /\{!isMobile && canRectify && \(/);
  assert.match(page, /\{isMobile && canRectify && \(/);
  assert.match(page, /isMobile \? 'gap-3 justify-between h-12 overflow-x-auto overflow-y-hidden' : 'gap-5 h-12 overflow-x-auto overflow-y-hidden'/);
});

test('点检记录表保持 7 列及 560px 最小宽度配置', () => {
  const page = readSource('src/pages/InspectionsPage.tsx');
  assert.match(page, /min-w-\[560px\]/);
  assert.doesNotMatch(page, /min-w-\[760px\]/);
  assert.match(page, /colSpan=\{7\}/);
});

test('SelectField 鼠标、键盘和受控值交互', async (t) => {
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
  });

  try {
    const { SelectField } = await server.ssrLoadModule('/src/components/ui/SelectField.tsx');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const rootNode = createRoot(container);

    const options = [
      { value: 'A', label: '甲厂区' },
      { value: 'B', label: '乙厂区' },
      { value: 'C', label: '丙厂区' },
    ];
    let changes = [];
    const render = (value, props = {}) => act(() => {
      rootNode.render(React.createElement(React.Fragment, null,
        React.createElement(SelectField, { ariaLabel: '厂区', value, options, onChange: (next) => changes.push(next), ...props }),
        React.createElement('button', { type: 'button' }, '下一字段'),
      ));
    });
    const trigger = () => container.querySelector('[role="combobox"]');
    const listbox = () => container.querySelector('[role="listbox"]');
    const press = (key) => act(() => trigger().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
    const click = (node) => act(() => node.click());
    const active = () => document.getElementById(trigger().getAttribute('aria-activedescendant'));

    try {
      await t.test('点击选项提交，并保持焦点在触发器', async () => {
        changes = [];
        await render('A');
        assert.equal(trigger().textContent, '甲厂区');
        await click(trigger());
        const entries = [...listbox().querySelectorAll('[role="option"]')];
        assert.equal(entries.length, 3);
        assert.equal(entries[0].getAttribute('aria-selected'), 'true');
        await click(entries[1]);
        assert.deepEqual(changes, ['B']);
        assert.equal(listbox(), null);
        assert.ok(document.activeElement === trigger(), '选项被点击后应保留触发器焦点');
      });

      await t.test('方向键公布活动选项；Escape 取消，Enter 确认', async () => {
        changes = [];
        await render('A');
        await press('ArrowDown');
        assert.ok(document.getElementById(trigger().getAttribute('aria-controls')) === listbox(), '触发器应关联展开的选项列表');
        await press('ArrowDown');
        assert.equal(active()?.textContent, '乙厂区');
        assert.equal(active().getAttribute('aria-selected'), 'false');
        await press('Escape');
        assert.equal(listbox(), null);
        assert.deepEqual(changes, []);
        await press(' ');
        await press('End');
        assert.equal(active()?.textContent, '丙厂区');
        await press('Home');
        assert.equal(active()?.textContent, '甲厂区');
        await press('乙');
        await press('Enter');
        assert.deepEqual(changes, ['B']);
        assert.equal(listbox(), null);
      });

      await t.test('Tab 不进入选项，焦点移出会关闭弹层', async () => {
        await render('A');
        await click(trigger());
        const tabbable = [...listbox().querySelectorAll('button, [tabindex]')].filter((node) => node.tabIndex >= 0);
        assert.equal(tabbable.length, 0);
        await act(() => container.lastElementChild.focus());
        assert.equal(trigger().getAttribute('aria-expanded'), 'false');
      });

      await t.test('展开时外部更新所选值，Enter 不会提交旧选项', async () => {
        changes = [];
        await render('A');
        await press('ArrowDown');
        await render('C');
        await press('Enter');
        assert.deepEqual(changes, ['C']);
        assert.equal(trigger().textContent, '丙厂区');
      });
    } finally {
      await act(() => rootNode.unmount());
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
