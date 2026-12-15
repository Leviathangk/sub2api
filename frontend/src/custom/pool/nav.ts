import { h } from 'vue'

/** 透明号池页面路径，供路由与侧边栏共用，避免两处各写一份字符串。 */
export const TRANSPARENT_POOL_PATH = '/admin/transparent-pool'

/** 透明号池侧边栏图标：双层号池卡片。 */
export const TransparentPoolNavIcon = {
  render: () =>
    h(
      'svg',
      {
        fill: 'none',
        viewBox: '0 0 24 24',
        stroke: 'currentColor',
        'stroke-width': '1.5',
      },
      [
        h('path', {
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          d: 'M4 5.25h16a1.5 1.5 0 011.5 1.5v2.25A1.5 1.5 0 0120 10.5H4a1.5 1.5 0 01-1.5-1.5V6.75A1.5 1.5 0 014 5.25zM4 13.5h16a1.5 1.5 0 011.5 1.5v2.25a1.5 1.5 0 01-1.5 1.5H4a1.5 1.5 0 01-1.5-1.5V15a1.5 1.5 0 011.5-1.5z',
        }),
        h('path', {
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          d: 'M7 7.5h.008v.008H7V7.5zM7 15.75h.008v.008H7v-.008z',
        }),
      ],
    ),
}
