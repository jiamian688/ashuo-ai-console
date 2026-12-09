// 可在工作台在线编辑的 SOP:登录的同事都能看;管理员能打字、拖入 / 粘贴截图,自动保存到服务器。
import { useEffect, useRef, useState } from 'react';
import { api, fetchSopImage, getUser } from '../api/client.js';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const imagesFrom = (list) => [...(list || [])].filter((f) => /^image\//.test(f.type));

// 截图太大时缩到 1600px 宽
async function shrinkImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / bmp.width);
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), 'image/webp', 0.88));
  } catch {
    return file;
  }
}

// 截图需要带 token 取,取回来变成 blob 地址缓存住
function useSopImages(key, blocks) {
  const [urls, setUrls] = useState({});
  const asked = useRef(new Set());
  useEffect(() => {
    (blocks || []).forEach((b) => {
      if (b.type !== 'image' || asked.current.has(b.imageId)) return;
      asked.current.add(b.imageId);
      fetchSopImage(key, b.imageId)
        .then((u) => setUrls((m) => ({ ...m, [b.imageId]: u })))
        .catch(() => setUrls((m) => ({ ...m, [b.imageId]: 'error' })));
    });
  }, [key, blocks]);
  useEffect(() => () => Object.values(urls).forEach((u) => u !== 'error' && URL.revokeObjectURL(u)), []); // eslint-disable-line
  return urls;
}

// 服务器上还没有内容时,用代码里写好的章节做初始模板
function defaultBlocks(sop) {
  const out = [];
  (sop.sections || []).forEach((s) => {
    out.push({ id: newId(), type: 'heading', text: s.title });
    const lines = [...(s.steps || []).map((x, i) => `${i + 1}. ${x}`), ...(s.bullets || []).map((x) => `- ${x}`)];
    if (lines.length) out.push({ id: newId(), type: 'text', text: lines.join('\n') });
  });
  return out;
}

function Shot({ url, caption, onZoom, wide }) {
  if (!url) return <div className="sop-shot-loading">截图加载中…</div>;
  if (url === 'error') return <div className="sop-shot-loading">截图加载失败</div>;
  return wide ? (
    <figure className="sop-fig sop-fig--wide" onClick={() => onZoom(url)}>
      <img src={url} alt={caption || '截图'} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  ) : (
    <img src={url} alt="" className="sop-block-img" onClick={() => onZoom(url)} />
  );
}

export default function SopEditor({ sop, onZoom }) {
  const isAdmin = !!getUser()?.isAdmin;
  const [blocks, setBlocks] = useState(null);
  const [error, setError] = useState('');
  const [storage, setStorage] = useState('');
  const [editing, setEditing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(0);
  const fileRef = useRef(null);
  const insertAfter = useRef(null);
  const saveTimer = useRef(null);
  const latest = useRef(null);
  const urls = useSopImages(sop.key, blocks);

  useEffect(() => {
    api.getSop(sop.key)
      .then((d) => { setBlocks(d.blocks || defaultBlocks(sop)); setStorage(d.storage); })
      .catch((e) => setError(e.message));
  }, [sop]);

  const flush = async () => {
    clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (!latest.current) return;
    const toSave = latest.current;
    latest.current = null;
    setMsg('正在保存…');
    try {
      await api.saveSop(sop.key, toSave);
      setMsg(`已保存 ${new Date().toLocaleTimeString('zh-CN')}`);
    } catch (e) {
      latest.current = latest.current || toSave; // 下次改动或点「完成」时重试
      setMsg(`保存失败：${e.message}`);
    }
  };
  // 改动后停 1.5 秒自动保存(避免每敲一个字就写一次)
  const update = (next) => {
    setBlocks(next);
    latest.current = next;
    setMsg('有改动，稍后自动保存…');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 1500);
  };
  useEffect(() => {
    const warn = (e) => { if (latest.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); if (latest.current) flush(); };
  }, []); // eslint-disable-line

  const patch = (id, p) => update(blocks.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const remove = (id) => update(blocks.filter((b) => b.id !== id));
  const move = (id, d) => {
    const i = blocks.findIndex((b) => b.id === id);
    const j = i + d;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    update(next);
  };
  const insertInto = (cur, newBlocks) => {
    const i = cur.findIndex((b) => b.id === insertAfter.current);
    const at = i < 0 ? cur.length : i + 1;
    insertAfter.current = newBlocks[newBlocks.length - 1].id;
    return [...cur.slice(0, at), ...newBlocks, ...cur.slice(at)];
  };
  const insert = (newBlocks) => update(insertInto(blocks, newBlocks));

  const addImages = async (files) => {
    const imgs = imagesFrom(files);
    if (!imgs.length) return;
    setBusy((n) => n + imgs.length);
    setMsg(`正在上传 ${imgs.length} 张截图…`);
    for (const f of imgs) {
      try {
        const { imageId } = await api.uploadSopImage(sop.key, await shrinkImage(f));
        setBlocks((cur) => {
          const next = insertInto(cur, [{ id: newId(), type: 'image', imageId, caption: '' }]);
          latest.current = next;
          clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(flush, 800);
          return next;
        });
      } catch (e) {
        setMsg(`截图上传失败：${e.message}`);
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };

  useEffect(() => {
    if (!editing) return undefined;
    const onPaste = (e) => {
      const imgs = imagesFrom(e.clipboardData?.files);
      if (imgs.length) { e.preventDefault(); addImages(imgs); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  if (error) return <p className="sop-summary">内容加载失败：{error}</p>;
  if (!blocks) return <p className="sop-summary">加载中…</p>;

  const storageTip = storage === 'local' && isAdmin
    ? '⚠️ 服务器还没接私有存储（SOP_GITHUB_REPO / SOP_GITHUB_TOKEN），现在保存的内容重启后会丢'
    : '';

  const toolbar = isAdmin && (
    <div className="sop-edit-bar">
      {editing ? (
        <>
          <button className="btn-primary" onClick={() => { flush(); setEditing(false); }}>完成</button>
          <button className="ghost-btn" onClick={() => insert([{ id: newId(), type: 'heading', text: '' }])}>+ 标题</button>
          <button className="ghost-btn" onClick={() => insert([{ id: newId(), type: 'text', text: '' }])}>+ 文字</button>
          <button className="ghost-btn" onClick={() => fileRef.current.click()}>+ 截图</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addImages(e.target.files); e.target.value = ''; }} />
        </>
      ) : (
        <button className="btn-primary" onClick={() => setEditing(true)}>✏️ 编辑</button>
      )}
      <span className="sop-edit-msg">{msg || '仅管理员可编辑，同事登录工作台后只能查看'}</span>
      {storageTip && <span className="sop-edit-warn">{storageTip}</span>}
    </div>
  );

  if (!editing) {
    return (
      <>
        {toolbar}
        {!blocks.length && <p className="sop-summary">{isAdmin ? '还没有内容，点上方「✏️ 编辑」开始写。' : '内容整理中，稍后再来看。'}</p>}
        {blocks.map((b) => {
          if (b.type === 'heading') return <h3 key={b.id}>{b.text}</h3>;
          if (b.type === 'text') return <p key={b.id} className="sop-text">{b.text}</p>;
          return <Shot key={b.id} url={urls[b.imageId]} caption={b.caption} onZoom={onZoom} wide />;
        })}
      </>
    );
  }

  return (
    <div
      className={`sop-editor ${dragOver ? 'is-drag' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false); }}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); addImages(e.dataTransfer.files); }}
    >
      {toolbar}
      <p className="sop-edit-tip">提示：截图可以直接 <b>拖进来</b>，或在页面上按 <b>Ctrl+V</b>（Mac ⌘+V）粘贴，会插到你最后点过的那一块后面。{busy > 0 && ` 上传中（${busy}）…`}</p>
      {blocks.map((b, i) => (
        <div key={b.id} className={`sop-block sop-block--${b.type}`} onFocusCapture={() => { insertAfter.current = b.id; }}>
          <div className="sop-block-main">
            {b.type === 'heading' && (
              <input className="sop-input sop-input--heading" value={b.text} placeholder="小标题" onChange={(e) => patch(b.id, { text: e.target.value })} />
            )}
            {b.type === 'text' && (
              <textarea
                className="sop-input"
                value={b.text}
                placeholder="输入文字，回车换行"
                rows={Math.max(2, b.text.split('\n').length + 1)}
                onChange={(e) => patch(b.id, { text: e.target.value })}
              />
            )}
            {b.type === 'image' && (
              <>
                <Shot url={urls[b.imageId]} onZoom={onZoom} />
                <input className="sop-input" value={b.caption} placeholder="图片说明（可选）" onChange={(e) => patch(b.id, { caption: e.target.value })} />
              </>
            )}
          </div>
          <div className="sop-block-ops">
            <button title="上移" disabled={i === 0} onClick={() => move(b.id, -1)}>↑</button>
            <button title="下移" disabled={i === blocks.length - 1} onClick={() => move(b.id, 1)}>↓</button>
            <button title="删除" onClick={() => { if (window.confirm(b.type === 'image' ? '删除这张截图？' : '删除这一块？')) remove(b.id); }}>✕</button>
          </div>
        </div>
      ))}
      {dragOver && <div className="sop-drop-hint">松开鼠标，把截图放进 SOP</div>}
    </div>
  );
}
