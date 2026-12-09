// 全屏斜铺的文字水印:昵称 + 「内部资料 严禁外传」+ 日期,截图外传时能追溯到人。
// 只是一层不挡点击的半透明背景,放在任何页面里 <Watermark /> 即可。
import { useEffect, useState } from 'react';
import { getUser } from '../api/client.js';

// 一块「地砖」放两组水印:左上一组、右下错开半格一组,铺开后像错缝地砖一样隔一格出现一次。
const TILE_W = 360;
const TILE_H = 240;

function svgTile(lines, color) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const group = (x, y) =>
    `<g transform="translate(${x} ${y}) rotate(-20)">` +
    lines.map((l, i) => `<text x="0" y="${i * 16}">${esc(l)}</text>`).join('') +
    `</g>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE_W}" height="${TILE_H}">` +
    `<g fill="${esc(color)}" fill-opacity="0.16" font-size="12" font-style="italic" ` +
    `font-family="PingFang SC, Microsoft YaHei, sans-serif">` +
    group(30, 70) + group(30 + TILE_W / 2, 70 + TILE_H / 2) +
    `</g></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

// 当前主题色(右上角切换主题色时 <html data-accent> 会变,跟着重算)
function useAccentColor() {
  const read = () => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#6c5ce7';
  const [color, setColor] = useState(read);
  useEffect(() => {
    const ob = new MutationObserver(() => setColor(read()));
    ob.observe(document.documentElement, { attributes: true, attributeFilter: ['data-accent', 'data-theme'] });
    return () => ob.disconnect();
  }, []);
  return color;
}

// color 不传 = 跟随主题色;传具体颜色(如 '#e0446c')则固定用该颜色
export default function Watermark({ label = '内部资料 · 严禁外传', color }) {
  const accent = useAccentColor();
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
        backgroundImage: svgTile([`${name} · ${today}`, label], color || accent),
        backgroundRepeat: 'repeat',
      }}
    />
  );
}
