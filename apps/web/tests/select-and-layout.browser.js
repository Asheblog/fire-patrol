// After building Web and starting preview on 127.0.0.1:4187, run:
// playwright-cli run-code --filename apps/web/tests/select-and-layout.browser.js
async (page) => {
  const base = 'http://127.0.0.1:4187';
  const ticketNo = 'SH-20261219-000129';
  const equipment = {
    id: 33, code: 'A区-PS-2026-0000123', name: '手提式干粉灭火器',
    locationText: '一号厂房北侧疏散楼梯防火门外', factory: { name: '上海生产基地' },
  };
  const issue = {
    id: 7, ticketNo, title: '压力表异常', description: '灭火器压力指针落入红色区域，请更换',
    severity: 'HIGH', status: 'PENDING', source: 'H5', issuePhotos: [], fixedPhotos: [],
    createdAt: '2026-12-19T08:23:10.000Z', equipment,
  };
  const inspection = {
    id: 90, overallResult: 'ABNORMAL', source: 'MINIPROGRAM', inspectionTime: '2026-12-19T08:23:10.000Z',
    equipment, inspector: { id: 1, fullName: '欧阳明华', username: 'fixture' }, issue,
  };
  const responses = {
    '/api/auth/me': { sub: 1, username: 'fixture', fullName: '消防管理员', role: 'SUPER_ADMIN', factoryIds: [1, 2] },
    '/api/public/branding': {},
    '/api/factories': [{ id: 1, name: '上海生产基地' }, { id: 2, name: '北方生产基地' }],
    '/api/inspections': { items: [inspection], total: 1 },
    '/api/issues': { items: [issue], total: 1 },
    '/api/issues/7': issue,
    '/api/equipments': { items: [], total: 0 },
    '/api/equipment-types': [{ id: 1, name: '干粉灭火器' }],
  };
  await page.addInitScript(() => localStorage.setItem('fp_tokens', JSON.stringify({ accessToken: 'local-fixture' })));
  const equipmentPosts = [];
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname === '/api/equipments' && request.method() === 'POST') equipmentPosts.push(request.postDataJSON());
    return route.fulfill({ json: responses[pathname] });
  });

  const results = [];
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(base + '/m/issues');
    await page.getByRole('button', { name: /返回列表/ }).click();
    const quickReport = page.getByRole('button', { name: /快速上报隐患/ });
    await quickReport.waitFor();
    const metrics = await page.getByRole('button', { name: '待整改', exact: true }).evaluate((button) => {
      const tabs = button.parentElement;
      const root = document.documentElement;
      return { page: root.scrollWidth - root.clientWidth, tabs: tabs.scrollWidth - tabs.clientWidth, separate: !tabs.textContent.includes('快速上报') };
    });
    if (metrics.page || metrics.tabs || !metrics.separate) throw new Error(JSON.stringify({ width, ...metrics }));
    if (width === 390) {
      await quickReport.click();
      await page.getByRole('heading', { name: '快速上报隐患' }).waitFor();
    }
    results.push({ route: '/m/issues', width, ...metrics });
  }

  for (const width of [1024, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + '/inspections');
    await page.getByRole('cell', { name: ticketNo }).waitFor();
    const { overflow, wrappedHeaders } = await page.locator('table').evaluate((table) => {
      const range = document.createRange();
      const wrappedHeaders = Array.from(table.querySelectorAll('th')).filter((header) => {
        range.selectNodeContents(header);
        return range.getClientRects().length > 1;
      }).map((header) => header.textContent);
      return { overflow: table.parentElement.scrollWidth - table.parentElement.clientWidth, wrappedHeaders };
    });
    if (overflow) throw new Error('点检表在 ' + width + 'px 溢出 ' + overflow + 'px');
    if (wrappedHeaders.length) throw new Error('点检表在 ' + width + 'px 出现表头断行：' + wrappedHeaders.join('、'));
    results.push({ route: '/inspections', width, overflow });
  }

  const filter = page.getByRole('combobox', { name: '按点检结果筛选' });
  await filter.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  if ((await filter.getAttribute('aria-expanded')) !== 'true') throw new Error('键盘未展开点检结果列表');
  const overshoot = await filter.evaluate((trigger) => {
    const popup = document.getElementById(trigger.getAttribute('aria-controls'));
    return popup.getBoundingClientRect().right - trigger.parentElement.getBoundingClientRect().right;
  });
  if (overshoot > 0.5) throw new Error('列表比下拉容器向右多出 ' + overshoot + 'px');
  await page.keyboard.press('Tab');
  if ((await filter.getAttribute('aria-expanded')) !== 'false' || await page.evaluate(() => document.activeElement.textContent.trim()) !== '查询') {
    throw new Error('Tab 应跳至查询按钮并关闭列表');
  }
  await filter.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  const request = page.waitForRequest((req) => new URL(req.url()).searchParams.get('result') === 'ABNORMAL');
  await page.keyboard.press('Enter');
  await request;
  results.push({ route: '/inspections', keyboard: 'Tab、Enter 和查询参数通过' });

  await page.goto(base + '/equipments');
  await page.getByRole('button', { name: /新增器材/ }).click();
  await page.getByLabel('器材编号').fill('F-2026-001');
  await page.getByLabel('名称', { exact: false }).fill('手提式干粉灭火器');
  await page.getByLabel('具体位置').fill('一号厂房北侧');
  const save = page.getByRole('button', { name: '保存器材' });
  await save.click();
  const type = page.locator('#eq-type');
  const factory = page.locator('#eq-factory');
  const checkRequired = async (field, message) => {
    const error = page.getByRole('alert').filter({ hasText: message });
    await error.waitFor();
    const isInvalid = await field.evaluate((node) => node === document.activeElement && node.getAttribute('aria-invalid') === 'true');
    if (!isInvalid || await field.getAttribute('aria-describedby') !== await error.getAttribute('id') || equipmentPosts.length) {
      throw new Error(message + '：应关联错误提示、聚焦字段且不发起保存请求');
    }
  };
  await checkRequired(type, '请选择有效的器材类型');
  await type.click();
  await page.getByRole('option', { name: '干粉灭火器' }).click();
  await save.click();
  await checkRequired(factory, '请选择有效的所属厂区');
  await factory.click();
  await page.getByRole('option', { name: '上海生产基地' }).click();
  await save.click();
  await page.getByText('器材新增成功', { exact: true }).waitFor();
  if (equipmentPosts.length !== 1 || equipmentPosts[0].typeId !== 1 || equipmentPosts[0].factoryId !== 1) {
    throw new Error('选择必填项后应仅提交一次，并发送所选的类型和厂区 ID');
  }
  results.push({ route: '/equipments', required: '两个必填项阻止无效提交，并在更正后成功保存' });
  return results;
}
