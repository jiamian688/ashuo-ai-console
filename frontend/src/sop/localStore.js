// SOP 本地存储:编辑的内容和截图存在这台电脑浏览器的 IndexedDB 里,不上传服务器。
// 一篇 SOP = { key, blocks: [{ id, type: 'heading'|'text'|'image', text?, caption?, blob? }], updatedAt }
const DB_NAME = 'ops-sop';
const STORE = 'docs';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result.result);
    t.onerror = () => reject(t.error);
  });
}

export const loadDoc = (key) => tx('readonly', (s) => s.get(key));
export const saveDoc = (doc) => tx('readwrite', (s) => s.put({ ...doc, updatedAt: new Date().toISOString() }));
export const deleteDoc = (key) => tx('readwrite', (s) => s.delete(key));

export const newId = () => Math.random().toString(36).slice(2, 10);

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

// 导出成一个 JSON 文件(截图转成 base64 一起放进去),可以存到硬盘任意位置做备份
export async function exportDoc(doc, title) {
  const blocks = await Promise.all(
    doc.blocks.map(async (b) => (b.type === 'image' ? { ...b, blob: undefined, dataUrl: await blobToDataUrl(b.blob) } : b)),
  );
  const file = new Blob([JSON.stringify({ format: 'ops-sop-v1', key: doc.key, title, blocks }, null, 1)], {
    type: 'application/json',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = `SOP-${title}-${new Date().toLocaleDateString('zh-CN').replace(/\//g, '-')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function importDoc(file, key) {
  const data = JSON.parse(await file.text());
  if (data.format !== 'ops-sop-v1' || !Array.isArray(data.blocks)) throw new Error('不是 SOP 备份文件');
  const blocks = await Promise.all(
    data.blocks.map(async (b) =>
      b.type === 'image' ? { id: b.id || newId(), type: 'image', caption: b.caption || '', blob: await (await fetch(b.dataUrl)).blob() } : b,
    ),
  );
  return { key, blocks };
}
