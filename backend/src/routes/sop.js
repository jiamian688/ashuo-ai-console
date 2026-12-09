// 运营 SOP 正文(可在工作台在线编辑的那几篇):登录即可查看,只有管理员能改、能传截图。
//
// 存储:Render 免费版磁盘是临时的,所以正式环境把内容存进一个【私有】GitHub 仓库:
//   SOP_GITHUB_TOKEN  对该仓库有 Contents 读写权限的 fine-grained token
//   SOP_GITHUB_REPO   例如 jiamian688/ashuo-sop-data(必须是 private 仓库)
// 没配这两个变量时退回本地磁盘(backend/data/sop),本地开发够用,但 Render 上重启会丢。
import { Router } from 'express';
import multer from 'multer';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DIR = path.join(__dirname, '..', '..', 'data', 'sop');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

const KEY_RE = /^[a-z0-9-]{1,40}$/;
const IMG_RE = /^[a-z0-9]{8,40}\.(webp|png|jpg|jpeg|gif)$/;
const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' };

const useGithub = () => !!(process.env.SOP_GITHUB_TOKEN && process.env.SOP_GITHUB_REPO);

// ---------- GitHub 存储 ----------
async function gh(p, options = {}) {
  const res = await fetch(`https://api.github.com/repos/${process.env.SOP_GITHUB_REPO}/contents/${p}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.SOP_GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'ops-sop-console',
      ...(options.headers || {}),
    },
  });
  return res;
}
async function ghGetJson(p) {
  const res = await gh(p);
  if (res.status === 404) return { data: null, sha: null };
  if (!res.ok) throw new Error(`GitHub 读取失败 (${res.status})`);
  const j = await res.json();
  return { data: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')), sha: j.sha };
}
async function ghPut(p, buf, sha, message) {
  const res = await gh(p, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, content: buf.toString('base64'), ...(sha ? { sha } : {}) }),
  });
  if (!res.ok) {
    const err = new Error(`GitHub 保存失败 (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return (await res.json()).content.sha;
}
async function ghGetRaw(p) {
  const res = await gh(p, { headers: { Accept: 'application/vnd.github.raw' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub 读取失败 (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

// ---------- 读写(带内存缓存,同一篇的保存按顺序排队,避免 sha 冲突) ----------
const docCache = new Map(); // key -> { doc, sha }
const imgCache = new Map(); // `${key}/${id}` -> Buffer
const queues = new Map();
const IMG_CACHE_MAX = 80;

async function readDoc(key) {
  if (docCache.has(key)) return docCache.get(key).doc;
  if (useGithub()) {
    const { data, sha } = await ghGetJson(`sop/${key}.json`);
    docCache.set(key, { doc: data, sha });
    return data;
  }
  try {
    const doc = JSON.parse(await fs.readFile(path.join(LOCAL_DIR, `${key}.json`), 'utf8'));
    docCache.set(key, { doc, sha: null });
    return doc;
  } catch {
    return null;
  }
}

function writeDoc(key, doc, who) {
  const run = async () => {
    const buf = Buffer.from(JSON.stringify(doc, null, 2));
    if (useGithub()) {
      if (!docCache.has(key)) await readDoc(key);
      let sha = docCache.get(key)?.sha;
      try {
        sha = await ghPut(`sop/${key}.json`, buf, sha, `更新 SOP ${key}(${who})`);
      } catch (e) {
        if (e.status !== 409 && e.status !== 422) throw e;
        docCache.delete(key); // 别处改过:重新取 sha 再写一次
        await readDoc(key);
        sha = await ghPut(`sop/${key}.json`, buf, docCache.get(key)?.sha, `更新 SOP ${key}(${who})`);
      }
      docCache.set(key, { doc, sha });
    } else {
      await fs.mkdir(LOCAL_DIR, { recursive: true });
      await fs.writeFile(path.join(LOCAL_DIR, `${key}.json`), buf);
      docCache.set(key, { doc, sha: null });
    }
  };
  const next = (queues.get(key) || Promise.resolve()).catch(() => {}).then(run);
  queues.set(key, next);
  return next;
}

function cleanBlocks(blocks) {
  if (!Array.isArray(blocks) || blocks.length > 500) return null;
  const out = [];
  for (const b of blocks) {
    if (!b || typeof b.id !== 'string' || b.id.length > 40) return null;
    if (b.type === 'heading' || b.type === 'text') {
      out.push({ id: b.id, type: b.type, text: String(b.text ?? '').slice(0, 20000) });
    } else if (b.type === 'image' && IMG_RE.test(b.imageId || '')) {
      out.push({ id: b.id, type: 'image', imageId: b.imageId, caption: String(b.caption ?? '').slice(0, 500) });
    } else return null;
  }
  return out;
}

function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) return res.status(403).json({ error: '只有管理员可以编辑 SOP' });
  next();
}
function checkKey(req, res, next) {
  if (!KEY_RE.test(req.params.key)) return res.status(400).json({ error: 'SOP 名称不对' });
  next();
}

// ---------- 路由 ----------
router.get('/:key', checkKey, async (req, res) => {
  try {
    const doc = await readDoc(req.params.key);
    res.json({ ...(doc || { blocks: null }), storage: useGithub() ? 'github' : 'local' });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

router.put('/:key', checkKey, requireAdmin, async (req, res) => {
  const blocks = cleanBlocks(req.body?.blocks);
  if (!blocks) return res.status(400).json({ error: '内容格式不对' });
  const doc = { blocks, updatedAt: new Date().toISOString(), updatedBy: req.user.username };
  try {
    await writeDoc(req.params.key, doc, req.user.username);
    res.json({ ok: true, updatedAt: doc.updatedAt });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

router.post('/:key/images', checkKey, requireAdmin, upload.single('file'), async (req, res) => {
  const f = req.file;
  const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }[f?.mimetype];
  if (!f || !ext) return res.status(400).json({ error: '只支持 png / jpg / webp / gif 图片' });
  const id = `${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}.${ext}`;
  try {
    if (useGithub()) await ghPut(`sop/images/${req.params.key}/${id}`, f.buffer, null, `SOP ${req.params.key} 截图`);
    else {
      const dir = path.join(LOCAL_DIR, 'images', req.params.key);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, id), f.buffer);
    }
    imgCache.set(`${req.params.key}/${id}`, f.buffer);
    res.json({ imageId: id });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

router.get('/:key/images/:id', checkKey, async (req, res) => {
  const { key, id } = req.params;
  if (!IMG_RE.test(id)) return res.status(400).json({ error: '图片名不对' });
  const ck = `${key}/${id}`;
  try {
    let buf = imgCache.get(ck);
    if (!buf) {
      buf = useGithub()
        ? await ghGetRaw(`sop/images/${key}/${id}`)
        : await fs.readFile(path.join(LOCAL_DIR, 'images', key, id)).catch(() => null);
      if (!buf) return res.status(404).json({ error: '图片不存在' });
      imgCache.set(ck, buf);
      if (imgCache.size > IMG_CACHE_MAX) imgCache.delete(imgCache.keys().next().value);
    }
    res.set('Content-Type', MIME[id.split('.').pop()]);
    res.set('Cache-Control', 'private, max-age=86400');
    res.send(buf);
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

export default router;
