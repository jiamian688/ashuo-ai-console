// 运营 SOP 手册:把日常重复的操作流程写成步骤清单,需要的代码/脚本直接在页面里一键复制。
// 新增一篇 SOP:往下面 SOPS 数组里加一项即可。
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Watermark from '../components/Watermark.jsx';
import bookmarkletCode from '../sop/dailyReportBookmarklet.txt?raw';
import sheetImportCode from '../sop/sheetImport.gs.txt?raw';

const ADMIN_URL = 'https://sf-153-chabojuchang-ht.zcxypro.cc/#/report/dailyreport';

const SOPS = [
  {
    key: 'daily-sheet',
    icon: '📈',
    title: '每日数据填表',
    meta: '每天 1 次 · 约 10 秒 · 后台每天 00:05 生成前一天日报',
    summary: '从插勃后台「每日报告」取前一天的数据，一键导入 Google 表格「详细数据」和「插勃数据」。',
    sections: [
      {
        title: '每天操作',
        steps: [
          <>连公司 VPN，用 Telegram 登录插勃后台，进入 <a href={ADMIN_URL} target="_blank" rel="noreferrer">每日报告</a>。</>,
          <>点浏览器书签栏上的 <b>「取后台日报」</b>，弹出提示后点确定。</>,
          <>点页面上的 <b>查询</b>，弹出的框里点 <b>复制并关闭</b>。</>,
          <>打开 Google 表格「插勃sf-153」，点顶部菜单 <b>后台数据 → 粘贴日报数据</b>，粘贴后点 <b>导入</b>。</>,
          <>看结果：前一天应显示「填了 X 格」，其他日期是「填了 0 格」属于正常。</>,
        ],
      },
      {
        title: '会自动填的列',
        bullets: [
          '详细数据：注册、安卓注册、H5注册、总日活、安卓总日活、H5总日活、次日/3日/7日留存人数、充值、日拉起订单、日支付订单量、日注册订单量、日VIP金额',
          '插勃数据：日活、新增、当日充值',
          '留存率（T～W 列）由表格公式自动算，不用手填',
        ],
      },
      {
        title: '仍需手填（后台日报没有这些数据）',
        bullets: ['安卓 / H5 当日日活', 'H5 次日 / 3日 / 7日留存', '15日、30日留存', 'A支付订单量'],
      },
      {
        title: '注意事项',
        bullets: [
          '只填空格子：已经手填的数和公式不会被覆盖，重复导入也没关系。',
          '漏了几天：导入时会把最近 20 天里的空格一起补上；更早的日期，先把每日报告每页条数调到 100 再查询。',
          '只想看某一天：在每日报告页点「展开」筛选日期后再查询。',
          '书签弹框里出现红字「缺少字段」：说明后台改了字段名，截图给负责人更新脚本。',
        ],
      },
    ],
    setup: {
      title: '首次设置（每台电脑 / 每个表格只做一次）',
      items: [
        {
          title: '① 添加书签按钮「取后台日报」',
          steps: [
            '在 Chrome 书签栏空白处点右键 → 添加网页。',
            '名称填「取后台日报」，网址粘贴下面复制的代码（以 javascript: 开头），文件夹选「书签栏」，保存。',
          ],
          code: bookmarkletCode.trim(),
          copyLabel: '复制书签代码',
        },
        {
          title: '② 给 Google 表格装导入脚本',
          steps: [
            '在表格里点 扩展程序 → Apps Script，删掉编辑区原有内容，粘贴下面复制的代码，Ctrl+S 保存。',
            '函数下拉框选 onOpen，点 ▶ 运行，按提示授权（出现「未验证」时点 高级 → 转至…）。',
            '回到表格刷新，顶部出现「后台数据」菜单即完成。',
          ],
          code: sheetImportCode.trim(),
          copyLabel: '复制表格脚本',
        },
      ],
    },
  },
  {
    key: 'adult-video',
    // 正文在云端在线文档里编辑(带水印、可拖截图),这里只放入口
    link: 'https://claude.ai/artifact/APPWc73hPrWYsDtHJ1Gfs1',
    icon: '🎬',
    title: '成人视频运营',
    meta: '内容待补充',
    summary: '成人视频板块的日常运营流程：上新、标签分类、数据复盘、违规检查。',
    sections: [
      { title: '每日上新', steps: ['（待补充：选片 → 剪辑 / 封面 → 打标签 → 上架）'] },
      { title: '标签与分类规范', bullets: ['（待补充：可参考表格「视频标签」「视频模块—slf」）'] },
      { title: '数据复盘与调整', bullets: ['（待补充：看哪些播放数据、什么情况调整推荐位或下架）'] },
      { title: '违规检查', bullets: ['（待补充：可参考表格「违规关键词库」）'] },
    ],
  },
  {
    key: 'short-drama',
    // 正文在云端在线文档里编辑(带水印、可拖截图),这里只放入口
    link: 'https://claude.ai/artifact/57hqHGuSd8A1sf7FkmpVUy',
    icon: '📺',
    title: '短剧运营',
    meta: '内容待补充',
    summary: '短剧板块的日常运营流程：同步上新、分类与标签、付费设置、上架排序、数据复盘。',
    sections: [],
  },
];

// 步骤可以是一段文字,也可以是 { text, images: ['/sop-images/xxx/1.png', ...] } 带插图。
// 图片放在 frontend/public/sop-images/<SOP key>/ 下,路径以 /sop-images/ 开头。
function Figures({ images, onOpen }) {
  if (!images?.length) return null;
  return (
    <div className="sop-figs">
      {images.map((img) => {
        const src = typeof img === 'string' ? img : img.src;
        const caption = typeof img === 'string' ? '' : img.caption;
        return (
          <figure key={src} className="sop-fig" onClick={() => onOpen(src)}>
            <img src={src} alt={caption || '步骤截图'} loading="lazy" />
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        );
      })}
    </div>
  );
}

function Item({ x, onOpen }) {
  if (x && typeof x === 'object' && !x.$$typeof && 'text' in x) {
    return <>{x.text}<Figures images={x.images} onOpen={onOpen} /></>;
  }
  return x;
}

function Lightbox({ src, onClose }) {
  if (!src) return null;
  return (
    <div className="sop-lightbox" onClick={onClose}>
      <img src={src} alt="" />
      <span className="sop-lightbox-hint">点击任意处关闭</span>
    </div>
  );
}

function CopyBox({ code, label }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 2000);
  };
  return (
    <div className="sop-copy">
      <button className="btn-primary" onClick={copy}>{done ? '✓ 已复制' : label}</button>
      <span className="sop-copy-hint">{code.length.toLocaleString()} 个字符，请完整粘贴</span>
    </div>
  );
}

function SopDetail({ sop, onBack }) {
  const [zoom, setZoom] = useState(null);
  const li = (arr) => arr.map((x, i) => <li key={i}><Item x={x} onOpen={setZoom} /></li>);
  return (
    <>
      <Lightbox src={zoom} onClose={() => setZoom(null)} />
      <button className="back-btn" onClick={onBack}>← 返回 SOP 列表</button>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          {sop.icon} {sop.title}
          <span className="muted">{sop.meta}</span>
        </div>
        <div className="card-body sop-body">
          <p className="sop-summary">{sop.summary}</p>
          {sop.link && (
            <div className="sop-link">
              <a className="sop-link-btn" href={sop.link} target="_blank" rel="noopener noreferrer">📄 打开在线 SOP 文档</a>
              <span className="muted">完整内容在在线文档里，带水印；可直接打字、拖截图编辑，自动保存到云端</span>
            </div>
          )}
          {sop.link ? null : sop.sections.map((s) => (
            <section key={s.title}>
              <h3>{s.title}</h3>
              {s.steps && <ol>{li(s.steps)}</ol>}
              {s.bullets && <ul>{li(s.bullets)}</ul>}
              <Figures images={s.images} onOpen={setZoom} />
            </section>
          ))}
        </div>
      </div>
      {sop.setup && (
        <div className="card">
          <div className="card-head">{sop.setup.title}</div>
          <div className="card-body sop-body">
            {sop.setup.items.map((it) => (
              <section key={it.title}>
                <h3>{it.title}</h3>
                <ol>{li(it.steps)}</ol>
                {it.code && <CopyBox code={it.code} label={it.copyLabel} />}
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

export default function OpsSop() {
  const navigate = useNavigate();
  const [openKey, setOpenKey] = useState(null);
  const open = SOPS.find((s) => s.key === openKey);

  return (
    <div className="page">
      <Watermark />
      {open ? (
        <SopDetail sop={open} onBack={() => setOpenKey(null)} />
      ) : (
        <>
          <button className="back-btn" onClick={() => navigate('/')}>← 返回工作台</button>
          <div className="section-head"><h2>运营 SOP 手册</h2><span className="hint">日常重复操作的标准流程</span></div>
          <div className="sop-list">
            {SOPS.map((s) => (
              <button key={s.key} className="sop-item" onClick={() => setOpenKey(s.key)}>
                <span className="sop-item-icon">{s.icon}</span>
                <span>
                  <b>{s.title}</b>
                  <span className="sop-item-desc">{s.summary}</span>
                  <span className="sop-item-meta">{s.meta}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
