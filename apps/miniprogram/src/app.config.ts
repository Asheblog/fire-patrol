export default defineAppConfig({
  pages: [
    'pages/home/index',
    'pages/login/index',
    'pages/inspection/index',
    'pages/result/index',
    'pages/issues/index',
    'pages/profile/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#ffffff',
    navigationBarTitleText: 'FirePatrol 消防巡检',
    navigationBarTextStyle: 'black',
  },
  tabBar: {
    color: '#94A3B8',
    selectedColor: '#2563EB',
    backgroundColor: '#FFFFFF',
    list: [
      { pagePath: 'pages/home/index', text: '首页' },
      { pagePath: 'pages/issues/index', text: '隐患' },
      { pagePath: 'pages/profile/index', text: '我的' },
    ],
  },
});
