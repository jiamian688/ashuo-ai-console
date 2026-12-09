// 可在页面上直接编辑的 SOP:打字、拖入 / 粘贴截图,内容存在这台电脑浏览器里(见 sop/localStore.js)。
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadDoc, saveDoc, deleteDoc, exportDoc, importDoc, newId } from '../sop/localStore.js';

// 截图太大时缩到 1600px 宽,省空间、备份文件也小
async function shrinkImage(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bmp.width);
  if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b || file), 'image/webp', 0.9));
}

const imagesFrom = (list) => [...(list || [])].filter((f) => /^image\//.test(f.type));

function useBlobUrls(blocks) {
  const urls = useMemo(() => {
    const m = {};
    blocks.forEach((b) => { if (b.type === 'image' && b.blob) m[b.id] = URL.createObjectURL(b.blob); });
    return m;
  }, [blocks]);
  useEffect(() => () => Object.values(urls).forEach(URL.revokeObjectURL), [urls]);
  return urls;
}

// 把代码里写好的初始章节转成可编辑的块
function defaultBlocks(sop) {
  const out = [];
  (sop.sections || []).forEach((s) => {
    out.push({ id: newId(), type: 'heading', text: s.title });
    const lines = [...(s.steps || []).map((x, i) => `${i + 1}. ${x}`), ...(s.bullets || []).map((x) => `- ${x}`)];
    if (lines.length) out.push({ id: newId(), type: 'text', text: lines.join('\n') });
  });
  return out;
}

function ViewBlocks({ blocks, urls, onZoom }) {
  if (!blocks.length) return <p className="sop-summary">还没有内容，点上方「✏️ 编辑」开始写。</p>;
  return blocks.map((b) => {
    if (b.type === 'heading') return <h3 key={b.id}>{b.text}</h3>;
    if (b.type === 'text') return <p key={b.id} className="sop-text">{b.text}</p>;
    return (
      <figure key={b.id} className="sop-fig sop-fig--wide" onClick={() => onZoom(urls[b.id])}>
        <img src={urls[b.id]} alt={b.caption || '截图'} />
        {b.caption && <figcaption>{b.caption}</figcaption>}
      </figure>
    );
  });
}

export default function SopEditor({ sop, onZoom }) {
  const [blocks, setBlocks] = useState(null);
  const [editing, setEditing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef(null);
  const importRef = useRef(null);
  const insertAfter = useRef(null); // 新图片插到哪个块后面(最近操作的块)
  const urls = useBlobUrls(blocks || []);

  useEffect(() => {
    loadDoc(sop.key)
      .then((doc) => setBlocks(doc?.blocks || defaultBlocks(sop)))
      .catch(() => setBlocks(defaultBlocks(sop)));
  }, [sop]);

  // 每次改动自动保存到本机
  const update = (next) => {
    setBlocks(next);
    saveDoc({ key: sop.key, blocks: next })
      .then(() => setMsg(`已自动保存到本机 ${new Date().toLocaleTimeString('zh-CN')}`))
      .catch((e) => setMsg(`保存失败：${e.message}`));
  };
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
  const insert = (newBlocks) => {
    const i = blocks.findIndex((b) => b.id === insertAfter.current);
    const at = i < 0 ? blocks.length : i + 1;
    update([...blocks.slice(0, at), ...newBlocks, ...blocks.slice(at)]);
    insertAfter.current = newBlocks[newBlocks.length - 1].id;
  };
  const addImages = async (files) => {
    const imgs = imagesFrom(files);
    if (!imgs.length) return;
    const made = await Promise.all(imgs.map(async (f) => ({ id: newId(), type: 'image', caption: '', blob: await shrinkImage(f) })));
    insert(made);
  };

  // 编辑时在页面任意处 Ctrl+V 粘贴截图
  useEffect(() => {
    if (!editing) return undefined;
    const onPaste = (e) => {
      const imgs = imagesFrom(e.clipboardData?.files);
      if (imgs.length) { e.preventDefault(); addImages(imgs); }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  if (!blocks) return <p className="sop-summary">加载中…</p>;

  const toolbar = (
    <div className="sop-edit-bar">
      {editing ? (
        <>
          <button className="btn-primary" onClick={() => setEditing(false)}>完成</button>
          <button className="ghost-btn" onClick={() => insert([{ id: newId(), type: 'heading', text: '新标题' }])}>+ 标题</button>
          <button className="ghost-btn" onClick={() => insert([{ id: newId(), type: 'text', text: '' }])}>+ 文字</button>
          <button className="ghost-btn" onClick={() => fileRef.current.click()}>+ 截图</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addImages(e.target.files); e.target.value = ''; }} />
        </>
      ) : (
        <>
          <button className="btn-primary" onClick={() => setEditing(true)}>✏️ 编辑</button>
          <button className="ghost-btn" onClick={() => exportDoc({ key: sop.key, blocks }, sop.title)}>导出备份</button>
          <button className="ghost-btn" onClick={() => importRef.current.click()}>导入备份</button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files[0];
              e.target.value = '';
              if (!f) return;
              try {
                const doc = await importDoc(f, sop.key);
                if (window.confirm('导入会替换当前这篇 SOP 的内容，确定吗？')) update(doc.blocks);
              } catch (err) { window.alert(err.message); }
            }}
          />
          <button
            className="ghost-btn"
            onClick={() => {
              if (!window.confirm('恢复成初始模板会清空你写的内容（建议先导出备份），确定吗？')) return;
              deleteDoc(sop.key).then(() => setBlocks(defaultBlocks(sop)));
            }}
          >恢复初始模板</button>
        </>
      )}
      <span className="sop-edit-msg">{msg || '内容只保存在这台电脑的浏览器里，换电脑或清理浏览器前请先「导出备份」'}</span>
    </div>
  );

  if (!editing) {
    return (
      <>
        {toolbar}
        <ViewBlocks blocks={blocks} urls={urls} onZoom={onZoom} />
      </>
    );
  }

  return (
    <div
      className={`sop-editor ${dragOver ? 'is-drag' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); addImages(e.dataTransfer.files); }}
    >
      {toolbar}
      <p className="sop-edit-tip">提示：截图可以直接 <b>拖进来</b>，或在页面上按 <b>Ctrl+V</b>（Mac ⌘+V）粘贴，会插到你最后点过的那一块后面。</p>
      {blocks.map((b, i) => (
        <div key={b.id} className={`sop-block sop-block--${b.type}`} onFocusCapture={() => { insertAfter.current = b.id; }}>
          <div className="sop-block-main">
            {b.type === 'heading' && (
              <input className="sop-input sop-input--heading" value={b.text} placeholder="标题" onChange={(e) => patch(b.id, { text: e.target.value })} />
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
                <img src={urls[b.id]} alt="" className="sop-block-img" onClick={() => onZoom(urls[b.id])} />
                <input className="sop-input" value={b.caption} placeholder="图片说明（可选）" onChange={(e) => patch(b.id, { caption: e.target.value })} />
              </>
            )}
          </div>
          <div className="sop-block-ops">
            <button title="上移" disabled={i === 0} onClick={() => move(b.id, -1)}>↑</button>
            <button title="下移" disabled={i === blocks.length - 1} onClick={() => move(b.id, 1)}>↓</button>
            <button title="删除" onClick={() => { if (b.type !== 'image' || window.confirm('删除这张截图？')) remove(b.id); }}>✕</button>
          </div>
        </div>
      ))}
      {dragOver && <div className="sop-drop-hint">松开鼠标，把截图放进 SOP</div>}
    </div>
  );
}
