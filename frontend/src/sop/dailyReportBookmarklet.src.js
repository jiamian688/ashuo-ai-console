(() => {
  if (window.__drGrab) { alert('取数已开启：点页面上的「查询」即可'); return; }
  window.__drGrab = 1;
  const KEYS = ['date','total_register','total_android_installation','total_web_installation','total_active','total_android_active','total_web_active','keep_1day','keep_3day','keep_7day','total_recharge_amount','total_recharge_count','total_recharge_success_count','reg_pay_user','total_vip_recharge_amount'];
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send, F = window.fetch;
  const restore = () => { XMLHttpRequest.prototype.open = XO; XMLHttpRequest.prototype.send = XS; window.fetch = F; window.__drGrab = 0; };
  const pick = (j) => { const d = j && (Array.isArray(j.data) ? j.data : j.data && j.data.list); return Array.isArray(d) && d[0] && d[0].date ? d : null; };
  const show = (rows) => {
    restore();
    const slim = rows.map(r => { const o = {}; KEYS.forEach(k => { if (k in r) o[k] = r[k]; }); return o; });
    const miss = KEYS.filter(k => !(k in rows[0]));
    const text = JSON.stringify(slim);
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:20px;z-index:999999;background:#fff;border:2px solid #1677ff;border-radius:8px;padding:12px;font:14px sans-serif;display:flex;flex-direction:column;gap:8px;box-shadow:0 4px 24px rgba(0,0,0,.3)';
    box.innerHTML = '<b>已取到 ' + rows.length + ' 天（' + rows[rows.length-1].date + ' ~ ' + rows[0].date + '）</b>' +
      (miss.length ? '<div style="color:#d4380d">缺少字段：' + miss.join(', ') + '<br>全部字段：' + Object.keys(rows[0]).join(', ') + '</div>' : '') +
      '<textarea style="flex:1;font:12px monospace"></textarea><div><button>复制并关闭</button> <button>关闭</button></div>';
    const ta = box.querySelector('textarea'); ta.value = text;
    const [copy, close] = box.querySelectorAll('button');
    copy.onclick = () => { ta.select(); try { navigator.clipboard.writeText(text); } catch (e) {} document.execCommand('copy'); box.remove(); alert('已复制，去表格「后台数据 → 粘贴日报数据」粘贴'); };
    close.onclick = () => box.remove();
    document.body.appendChild(box); ta.select();
  };
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (/listAjax/i.test(this.__u || '')) this.addEventListener('load', () => { try { const r = pick(JSON.parse(this.responseText)); if (r) show(r); } catch (e) {} });
    return XS.apply(this, arguments);
  };
  window.fetch = function (i) {
    const p = F.apply(this, arguments), u = typeof i === 'string' ? i : (i && i.url) || '';
    if (/listAjax/i.test(u)) p.then(res => res.clone().json()).then(j => { const r = pick(j); if (r) show(r); }).catch(() => {});
    return p;
  };
  alert('取数已开启：现在点页面上的「查询」（想多取几天，先把每页条数调大）');
})();
