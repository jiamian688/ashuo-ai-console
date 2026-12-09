// 全屏斜铺的文字水印:昵称 + 「内部资料 严禁外传」+ 日期,截图外传时能追溯到人。
// 只是一层不挡点击的半透明背景,放在任何页面里 <Watermark /> 即可。
import { getUser } from '../api/client.js';

function svgTile(lines) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const text = lines
    .map((l, i) => `<text x="0" y="${i * 22}" font-size="${i === 0 ? 15 : 13}">${esc(l)}</text>`)
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200">` +
    `<g transform="translate(40 120) rotate(-22)" fill="#888" fill-opacity="0.16" ` +
    `font-family="PingFang SC, Microsoft YaHei, sans-serif">${text}</g></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

export default function Watermark({ label = '内部资料 · 严禁外传' }) {
  const user = getUser();
  const name = user?.nickname || user?.username || '未登录';
  const today = new Date().toLocaleDateString('zh-CN');
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        pointerEvents: 'none',
        backgroundImage: svgTile([name, label, today]),
        backgroundRepeat: 'repeat',
      }}
    />
  );
}
