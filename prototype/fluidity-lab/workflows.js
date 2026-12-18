(function (global) {
  'use strict';

  const Lab = (global.FluidityLab = global.FluidityLab || {});

  /**
   * Resolves effective variant for a specific FL item under global workflow mode (A / B / C / mixed).
   */
  function resolveVariant(flId, globalMode) {
    if (globalMode !== 'mixed') return globalMode;
    const saved = Lab.DecisionStore.get(flId).choice;
    if (saved === 'A' || saved === 'B' || saved === 'C' || saved === 'custom') return saved;
    return 'B';
  }

  function resolveParams(flId, globalMode) {
    const v = resolveVariant(flId, globalMode);
    const item = Lab.FL_ITEMS.find((x) => x.id === flId);
    if (!item) return {};
    if (v === 'custom') return Lab.DecisionStore.getCustomParams(flId);
    return { ...(item.variants[v] || item.variants.B || item.variants.A), _variant: v };
  }

  /**
   * Integrated Full-App Business Workflow Playground (supports 流程一 ~ 流程四 + free play)
   */
  Lab.renderWorkflow = function (container, wfId, ctx) {
    const wf = Lab.WORKFLOWS.find((w) => w.id === wfId) || Lab.WORKFLOWS[0];
    let globalMode = ctx.workflowPreset || ctx.variant || 'B';
    if (globalMode === 'custom') globalMode = 'mixed';

    const projects = Lab.DEMO_PROJECTS.slice(0, 5).map((x) => ({ ...x }));
    const records = Lab.generateRecords(14);
    let activeProject = projects[0];
    let section = wfId === 'wf-2' ? 'files' : 'ledger';
    let sidebarCollapsed = false;
    let searchQ = '';
    let drawerRec = null;
    let drawerTab = 0;
    let editing = false;
    let settingsOpen = wfId === 'wf-4';
    let settingsPane = 'notifications';
    let confirmOpen = false;
    let selectedFiles = new Set();
    let stepIndex = 0;

    const pNav = resolveParams('FL-004', globalMode);
    const pDrw = resolveParams('FL-005', globalMode);
    const pSeg = resolveParams('FL-011', globalMode);
    const pGlass = resolveParams('FL-007', globalMode);
    const pSmb = resolveParams('FL-017', globalMode);

    const root = document.createElement('div');
    root.style.cssText = 'display:grid;gap:12px;';

    // Workflow preset & step bar
    const bar = document.createElement('div');
    bar.className = 'tdm-card';
    bar.style.cssText = 'padding:12px 16px;display:flex;flex-direction:column;gap:10px;';
    bar.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div>
          <strong style="font-size:14.5px;">${wf.num}：${wf.name}</strong>
          <div style="font-size:12px;color:var(--muted);">多组件真实协同体验 — 可自由操作或点击下方引导步骤逐一验证节奏与连续性</div>
        </div>
        <div class="lab-variant-group js-wf-presets">
          <button type="button" class="lab-seg-btn ${globalMode === 'A' ? 'active' : ''}" data-m="A">全部当前 A</button>
          <button type="button" class="lab-seg-btn ${globalMode === 'B' ? 'active' : ''}" data-m="B">全部推荐 B</button>
          <button type="button" class="lab-seg-btn ${globalMode === 'C' ? 'active' : ''}" data-m="C">全部极致 C</button>
          <button type="button" class="lab-seg-btn ${globalMode === 'mixed' ? 'active' : ''}" data-m="mixed">我的混合方案</button>
        </div>
      </div>
      <div class="js-wf-steps" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
        ${wf.steps.map((s, i) => `<button type="button" class="lab-chip-btn js-step-chip ${i === 0 ? 'active' : ''}" data-si="${i}">${i + 1}. ${s}</button>`).join('')}
      </div>
    `;
    root.appendChild(bar);

    // Mini full workspace
    const ws = document.createElement('div');
    ws.className = 'mini-workspace';
    ws.style.height = '540px';
    ws.innerHTML = `
      <aside class="mini-sidebar tdm-glass-l2 js-wf-sb" style="width:224px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px 8px;">
          <span class="mini-brand-glyph js-wf-sb-lbl"></span>
          <button type="button" class="tdm-btn-icon js-wf-sb-toggle" title="折叠/展开侧边栏">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/></svg>
          </button>
        </div>
        <div class="js-wf-nav" style="position:relative;flex:1;display:flex;flex-direction:column;gap:3px;overflow-y:auto;">
          <div class="js-wf-hl" style="position:absolute;left:0;right:0;top:0;height:36px;border-radius:10px;background:linear-gradient(110deg,#ffffffeb,#f8fbffba);box-shadow:inset 0 1px #fff,0 1px 3px #12356419;pointer-events:none;z-index:0;"></div>
          <div class="js-wf-projs" style="position:relative;z-index:1;display:flex;flex-direction:column;gap:3px;"></div>
        </div>
        <div style="margin-top:auto;padding-top:8px;border-top:1px solid #52709327;display:flex;align-items:center;justify-content:space-between;">
          <span class="js-wf-sb-lbl" style="font-size:12.5px;font-weight:600;padding-left:6px;">张伟 · 管理员</span>
          <button type="button" class="tdm-btn-icon js-wf-gear" title="打开设置">⚙</button>
        </div>
      </aside>
      <div class="mini-main">
        <header class="mini-topbar js-wf-tb">
          <div style="font-size:13px;color:var(--muted);">STLA-TDM / <strong class="js-wf-crumb" style="color:var(--text);">${activeProject.name}</strong></div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:12px;color:var(--muted);">2026.12.17</span>
            <span style="font-size:12px;padding:2px 8px;border-radius:999px;background:#e6eef9;color:var(--brand);font-weight:600;">EN</span>
          </div>
        </header>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div class="tdm-segmented js-wf-seg">
            <div class="tdm-seg-thumb js-wf-seg-thumb" style="width:calc(50% - 3px);"></div>
            <button type="button" class="tdm-seg-item ${section === 'ledger' ? 'active' : ''}" data-sec="ledger">试验登记</button>
            <button type="button" class="tdm-seg-item ${section === 'files' ? 'active' : ''}" data-sec="files">项目文件</button>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <input type="search" class="tdm-input js-wf-search" placeholder="在当前项目中搜索…" style="height:32px;width:210px;font-size:13px;" />
            <button type="button" class="tdm-btn js-wf-clear-s" hidden style="height:32px;padding:0 10px;font-size:12px;">清空</button>
          </div>
        </div>
        <div class="mini-scroll-body js-wf-body"></div>
      </div>
      <!-- Drawer -->
      <div class="js-wf-scrim" style="position:absolute;inset:0;background:var(--glass-scrim);opacity:0;pointer-events:none;z-index:20;"></div>
      <aside class="js-wf-drawer tdm-glass-l2" style="position:absolute;top:0;right:0;bottom:0;width:410px;border-radius:18px 0 0 18px;padding:18px;display:flex;flex-direction:column;gap:12px;z-index:21;opacity:0;pointer-events:none;transform-origin:100% 50%;"></aside>
      <!-- Settings Modal -->
      <div class="js-wf-settings-scrim" style="position:absolute;inset:0;background:var(--glass-scrim);z-index:30;display:none;place-items:center;">
        <div class="js-wf-settings-card tdm-glass-dense" style="width:min(560px,92%);border-radius:16px;padding:18px;display:grid;gap:12px;"></div>
      </div>
      <!-- Confirm Modal -->
      <div class="js-wf-confirm-scrim" style="position:absolute;inset:0;background:var(--glass-scrim);z-index:40;display:none;place-items:center;">
        <div class="tdm-glass-dense" style="width:340px;border-radius:16px;padding:18px;">
          <strong style="font-size:15px;display:block;margin-bottom:6px;">确认保存系统设置</strong>
          <p style="margin:0 0 14px;font-size:13px;color:var(--muted);">修改后的通知与共享目录配置将立即生效。</p>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="tdm-btn js-wf-conf-cancel">取消</button>
            <button type="button" class="tdm-btn tdm-btn-primary js-wf-conf-ok">确认保存</button>
          </div>
        </div>
      </div>
    `;
    root.appendChild(ws);
    container.appendChild(root);

    // Apply toolbar glass
    const tb = ws.querySelector('.js-wf-tb');
    tb.style.background = `rgba(246,250,255,${pGlass.tintAlpha || 0.54})`;
    tb.style.backdropFilter = `blur(${pGlass.blur || 12}px) saturate(${pGlass.saturate || 160}%)`;
    tb.style.boxShadow = `inset 0 0 0 1px rgba(255,255,255,${pGlass.highlightAlpha || 0.65}), inset 0 0 0 1px #506f8c19, 0 2px 6px rgba(24,46,80,0.08)`;

    const sbEl = ws.querySelector('.js-wf-sb');
    const hlEl = ws.querySelector('.js-wf-hl');
    const projsEl = ws.querySelector('.js-wf-projs');
    const segThumb = ws.querySelector('.js-wf-seg-thumb');
    const bodyEl = ws.querySelector('.js-wf-body');
    const scrimEl = ws.querySelector('.js-wf-scrim');
    const drawerEl = ws.querySelector('.js-wf-drawer');
    const setScrim = ws.querySelector('.js-wf-settings-scrim');
    const setCard = ws.querySelector('.js-wf-settings-card');
    const confScrim = ws.querySelector('.js-wf-confirm-scrim');

    const hlSpr = new Lab.Spring1D(0, { response: pNav.response || 0.22, dampingRatio: pNav.dampingRatio || 1.0, precision: 0.05 });
    hlSpr.onUpdate((y) => { hlEl.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`; });
    const sbSpr = new Lab.Spring1D(224, { response: pNav.response || 0.24, dampingRatio: pNav.dampingRatio || 1.0, precision: 0.2 });
    sbSpr.onUpdate((w) => { sbEl.style.width = w.toFixed(1) + 'px'; });
    const segSpr = new Lab.Spring1D(section === 'files' ? 1 : 0, { response: pSeg.response || 0.20, dampingRatio: pSeg.dampingRatio || 1.0, precision: 0.002 });
    segSpr.onUpdate((v) => { segThumb.style.transform = `translate3d(${(v * 100).toFixed(2)}%, 0, 0)`; });
    const drwSpr = new Lab.Spring1D(0, { response: pDrw.response || 0.28, dampingRatio: pDrw.dampingRatio || 1.0, precision: 0.002 });
    drwSpr.onUpdate((v) => {
      const tx = (1 - v) * (pDrw.offsetPct || 32);
      const sc = (pDrw.scale || 0.985) + (1 - (pDrw.scale || 0.985)) * Math.min(1, v);
      drawerEl.style.transform = `translate3d(${tx.toFixed(2)}%,0,0) scale(${sc.toFixed(4)})`;
      drawerEl.style.opacity = Math.max(0, Math.min(1, v * 1.15)).toFixed(3);
      scrimEl.style.opacity = Math.max(0, Math.min(1, v)).toFixed(3);
    });

    function markStep(idx) {
      stepIndex = Math.max(0, Math.min(wf.steps.length - 1, idx));
      bar.querySelectorAll('.js-step-chip').forEach((b, i) => b.classList.toggle('active', i === stepIndex));
    }

    function renderSidebar() {
      projsEl.innerHTML = projects.map((pr, idx) => `
        <button type="button" class="js-wf-pbtn" data-id="${pr.id}" data-idx="${idx}" style="height:36px;padding:0 10px;border:0;border-radius:10px;background:transparent;text-align:left;font-size:13px;font-weight:${pr.id === activeProject.id ? '650' : '500'};color:${pr.id === activeProject.id ? 'var(--brand)' : 'var(--text)'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          ${pr.name}
        </button>
      `).join('');
      projsEl.querySelectorAll('.js-wf-pbtn').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeProject = projects.find((x) => x.id === btn.dataset.id);
          ws.querySelector('.js-wf-crumb').textContent = activeProject.name;
          renderSidebar();
          renderBody();
        });
      });
      const activeIdx = projects.findIndex((x) => x.id === activeProject.id);
      const targetY = Math.max(0, activeIdx) * 39;
      if (pNav._variant === 'A') {
        hlEl.style.transition = `transform ${Lab.scaledMs(200)}ms cubic-bezier(.34,1.3,.5,1)`;
        hlEl.style.transform = `translate3d(0,${targetY}px,0)`;
      } else {
        hlEl.style.transition = 'none';
        hlSpr.setTarget(targetY);
      }
    }

    function renderBody() {
      if (section === 'ledger') {
        const list = searchQ ? records.filter((r) => r.name.includes(searchQ) || r.vin.includes(searchQ)) : records;
        bodyEl.innerHTML = `
          <div class="tdm-table-wrap">
            <div class="tdm-table-scroll" style="max-height:380px;">
              <table class="tdm-table">
                <thead><tr><th class="fixed-col" style="width:130px;">VIN</th><th>试验名称</th><th style="width:92px;">日期</th><th style="width:86px;">有效性</th></tr></thead>
                <tbody>
                  ${list.map((r) => `
                    <tr class="js-wf-rec ${drawerRec && drawerRec.id === r.id ? 'row-open' : ''}" data-rid="${r.id}" style="cursor:pointer;">
                      <td class="fixed-col">${r.vin}</td>
                      <td style="color:var(--brand);font-weight:600;">${r.name}</td>
                      <td>${r.testDate}</td>
                      <td><span class="tdm-validity ${r.validity}">${r.validity === 'valid' ? '有效' : r.validity === 'pending' ? '待判定' : '无效'}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;
        bodyEl.querySelectorAll('.js-wf-rec').forEach((tr) => {
          tr.addEventListener('click', () => {
            openDrawer(records.find((x) => x.id === tr.dataset.rid));
          });
        });
      } else {
        bodyEl.innerHTML = `
          <div class="tdm-card" style="display:grid;gap:10px;padding:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>INCA_MDF4_高速采集</strong>
              <button type="button" class="tdm-btn tdm-btn-primary js-wf-up" style="height:30px;padding:0 12px;font-size:12px;">拖入模拟上传</button>
            </div>
            <div class="js-wf-up-prog" hidden style="padding:8px 10px;border-radius:8px;background:var(--pane-bg);font-size:12.5px;">✓ 已上传 20261217_ColdStart.mf4 (120 MB)</div>
            ${Lab.DEMO_FILES.map((f) => `
              <label style="display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:8px;background:${selectedFiles.has(f.id) ? '#e6effc' : 'transparent'};cursor:pointer;">
                <input type="checkbox" class="js-wf-fcb" data-fid="${f.id}" ${selectedFiles.has(f.id) ? 'checked' : ''} style="accent-color:var(--brand);" />
                <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;">${f.name}</span>
                <span style="font-size:12px;color:var(--muted);">${f.size}</span>
              </label>
            `).join('')}
          </div>
        `;
        bodyEl.querySelectorAll('.js-wf-fcb').forEach((cb) => {
          cb.addEventListener('change', () => {
            if (cb.checked) selectedFiles.add(cb.dataset.fid); else selectedFiles.delete(cb.dataset.fid);
            renderBody();
          });
        });
        bodyEl.querySelector('.js-wf-up').addEventListener('click', () => {
          bodyEl.querySelector('.js-wf-up-prog').hidden = false;
          Lab.toast('文件上传完成并已校验');
        });
      }
      if (resolveVariant('FL-006', globalMode) === 'A') {
        bodyEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Lab.scaledMs(120), easing: 'ease-out' });
      }
    }

    function openDrawer(rec) {
      drawerRec = rec;
      editing = false;
      drawerTab = 0;
      renderDrawerContent();
      scrimEl.style.pointerEvents = 'auto';
      drawerEl.style.pointerEvents = 'auto';
      drwSpr.configure({ response: pDrw.response || 0.28, dampingRatio: pDrw.dampingRatio || 1.0 }).setTarget(1);
      renderBody();
    }
    function closeDrawer() {
      drawerRec = null;
      scrimEl.style.pointerEvents = pDrw._variant === 'A' ? 'auto' : 'none';
      drawerEl.style.pointerEvents = 'none';
      drwSpr.onRest(() => { if (!drawerRec) scrimEl.style.pointerEvents = 'none'; });
      drwSpr.configure({ response: pDrw.closeResponse || 0.22, dampingRatio: 1.0 }).setTarget(0);
      renderBody();
    }

    function renderDrawerContent() {
      if (!drawerRec) return;
      drawerEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div><div style="font-size:12px;color:var(--muted);">试验登记</div><strong style="font-size:17px;">${drawerRec.name}</strong></div>
          <button type="button" class="tdm-btn-icon js-wf-dx">✕</button>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="tdm-btn js-wf-edit" style="height:30px;padding:0 12px;font-size:12.5px;">${editing ? '取消编辑' : '编辑记录'}</button>
        </div>
        ${editing ? `
          <div style="background:#fff;padding:14px;border-radius:12px;display:grid;gap:10px;flex:1;">
            <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">试验名称<input class="tdm-input js-wf-ename" value="${drawerRec.name}"/></label>
            <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">备注<input class="tdm-input js-wf-ecmt" value="${drawerRec.comment}"/></label>
            <div style="margin-top:auto;display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="tdm-btn tdm-btn-primary js-wf-esave">保存修改</button>
            </div>
          </div>
        ` : `
          <div class="tdm-segmented js-wf-dtabs" style="width:100%;">
            <div class="tdm-seg-thumb" style="width:calc(33.33% - 2px);transform:translateX(${drawerTab * 100}%);transition:transform 200ms cubic-bezier(0.22,1,0.36,1);"></div>
            <button type="button" class="tdm-seg-item ${drawerTab === 0 ? 'active' : ''}" data-t="0" style="flex:1;">详情</button>
            <button type="button" class="tdm-seg-item ${drawerTab === 1 ? 'active' : ''}" data-t="1" style="flex:1;">原始文件</button>
            <button type="button" class="tdm-seg-item ${drawerTab === 2 ? 'active' : ''}" data-t="2" style="flex:1;">历史</button>
          </div>
          <div style="background:#fff;padding:14px;border-radius:12px;flex:1;font-size:13px;">
            ${drawerTab === 0 ? `<dl class="insp-kv"><dt>VIN</dt><dd>${drawerRec.vin}</dd><dt>车型</dt><dd>${drawerRec.vehicleModel}</dd><dt>日期</dt><dd>${drawerRec.testDate}</dd><dt>执行人</dt><dd>${drawerRec.executor}</dd><dt>备注</dt><dd>${drawerRec.comment}</dd></dl>`
              : drawerTab === 1 ? `<div>20261216_ColdStart_Run04.mf4 (184.6 MB)</div><div style="margin-top:6px;">BMS_ThermalLog.dat (42.8 MB)</div>`
              : `<div>今天 14:20 · 张伟 更新了标定备注</div>`}
          </div>
        `}
      `;
      drawerEl.querySelector('.js-wf-dx').addEventListener('click', closeDrawer);
      drawerEl.querySelector('.js-wf-edit').addEventListener('click', () => { editing = !editing; renderDrawerContent(); });
      drawerEl.querySelectorAll('.js-wf-dtabs .tdm-seg-item').forEach((b) => {
        b.addEventListener('click', () => { drawerTab = Number(b.dataset.t); renderDrawerContent(); });
      });
      const saveBtn = drawerEl.querySelector('.js-wf-esave');
      if (saveBtn) saveBtn.addEventListener('click', () => {
        drawerRec.name = drawerEl.querySelector('.js-wf-ename').value || drawerRec.name;
        drawerRec.comment = drawerEl.querySelector('.js-wf-ecmt').value;
        editing = false;
        renderDrawerContent();
        renderBody();
        Lab.toast('✓ 已保存试验记录修改');
      });
    }

    function renderSettings() {
      setScrim.style.display = settingsOpen ? 'grid' : 'none';
      if (!settingsOpen) return;
      const panes = [
        { id: 'shared', name: '共享目录' },
        { id: 'notifications', name: '通知' },
        { id: 'tips', name: '使用提示' },
        { id: 'computer', name: '这台电脑' },
        { id: 'recycle', name: '回收站' },
      ];
      setCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:16px;">设置</strong>
          <button type="button" class="tdm-btn-icon js-wf-sx">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:150px 1fr;gap:14px;min-height:220px;">
          <div style="display:flex;flex-direction:column;gap:3px;border-right:1px solid var(--divider);padding-right:10px;">
            ${panes.map((p) => `<button type="button" class="js-wf-sp" data-p="${p.id}" style="border:0;border-radius:8px;padding:7px 10px;text-align:left;background:${settingsPane === p.id ? 'var(--selected)' : 'transparent'};color:${settingsPane === p.id ? 'var(--brand)' : 'var(--text)'};font-weight:${settingsPane === p.id ? '600' : '400'};">${p.name}</button>`).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <strong style="font-size:14px;">${panes.find((p) => p.id === settingsPane).name}</strong>
            <div style="font-size:13px;color:var(--muted);">当前处于「${globalMode === 'mixed' ? '我的混合方案' : globalMode + ' 方案'}」综合联调模式，可切换左侧面板并保存确认。</div>
            <div style="margin-top:auto;display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="tdm-btn js-wf-sx2">关闭</button>
              <button type="button" class="tdm-btn tdm-btn-primary js-wf-ssave">保存设置</button>
            </div>
          </div>
        </div>
      `;
      setCard.querySelectorAll('.js-wf-sp').forEach((b) => b.addEventListener('click', () => { settingsPane = b.dataset.p; renderSettings(); }));
      setCard.querySelector('.js-wf-sx').addEventListener('click', () => { settingsOpen = false; renderSettings(); });
      setCard.querySelector('.js-wf-sx2').addEventListener('click', () => { settingsOpen = false; renderSettings(); });
      setCard.querySelector('.js-wf-ssave').addEventListener('click', () => { confirmOpen = true; confScrim.style.display = 'grid'; });
    }

    // Bind workspace events
    ws.querySelector('.js-wf-sb-toggle').addEventListener('click', () => {
      sidebarCollapsed = !sidebarCollapsed;
      ws.querySelectorAll('.js-wf-sb-lbl').forEach((el) => { el.style.opacity = sidebarCollapsed ? '0' : '1'; });
      sbSpr.setTarget(sidebarCollapsed ? 60 : 224);
    });
    ws.querySelector('.js-wf-gear').addEventListener('click', () => { settingsOpen = true; renderSettings(); });
    ws.querySelector('.js-wf-conf-cancel').addEventListener('click', () => { confirmOpen = false; confScrim.style.display = 'none'; });
    ws.querySelector('.js-wf-conf-ok').addEventListener('click', () => {
      confirmOpen = false; confScrim.style.display = 'none';
      settingsOpen = false; renderSettings();
      Lab.toast('✓ 设置已保存并生效');
    });
    scrimEl.addEventListener('click', closeDrawer);

    ws.querySelectorAll('.js-wf-seg .tdm-seg-item').forEach((b) => {
      b.addEventListener('click', () => {
        section = b.dataset.sec;
        ws.querySelectorAll('.js-wf-seg .tdm-seg-item').forEach((x) => x.classList.toggle('active', x.dataset.sec === section));
        segSpr.setTarget(section === 'files' ? 1 : 0);
        renderBody();
      });
    });

    const searchInput = ws.querySelector('.js-wf-search');
    const clearSearch = ws.querySelector('.js-wf-clear-s');
    let sTimer = 0;
    searchInput.addEventListener('input', () => {
      clearSearch.hidden = !searchInput.value;
      clearTimeout(sTimer);
      const delay = !searchInput.value ? (pSmb.clearDebounce ?? 0) : 260;
      sTimer = Lab.scaledTimeout(() => { searchQ = searchInput.value.trim(); renderBody(); }, delay);
    });
    clearSearch.addEventListener('click', () => {
      searchInput.value = ''; clearSearch.hidden = true; searchQ = ''; renderBody();
    });

    // Preset switch inside workflow
    bar.querySelectorAll('.js-wf-presets button').forEach((b) => {
      b.addEventListener('click', () => {
        ctx.setWorkflowPreset(b.dataset.m);
      });
    });

    // Step chips execute actual actions!
    bar.querySelectorAll('.js-step-chip').forEach((b) => {
      b.addEventListener('click', () => {
        const si = Number(b.dataset.si);
        markStep(si);
        if (wfId === 'wf-1') {
          if (si === 0 || si === 1) { section = 'ledger'; segSpr.setTarget(0); closeDrawer(); renderBody(); }
          if (si === 2) { searchInput.value = '低温'; clearSearch.hidden = false; searchQ = '低温'; renderBody(); }
          if (si === 3) { openDrawer(records[0]); }
          if (si === 4) { if (!drawerRec) openDrawer(records[0]); drawerTab = 1; renderDrawerContent(); }
          if (si === 5) { if (!drawerRec) openDrawer(records[0]); editing = true; renderDrawerContent(); }
          if (si === 6) { closeDrawer(); searchInput.value = ''; clearSearch.hidden = true; searchQ = ''; renderBody(); }
        } else if (wfId === 'wf-2') {
          if (si === 0) { activeProject = projects[1]; ws.querySelector('.js-wf-crumb').textContent = activeProject.name; renderSidebar(); }
          if (si === 1 || si === 2) { section = 'files'; segSpr.setTarget(1); renderBody(); }
          if (si === 3) { selectedFiles.add('file-1'); selectedFiles.add('file-2'); renderBody(); }
          if (si === 4 || si === 5) { section = 'files'; renderBody(); const up = bodyEl.querySelector('.js-wf-up'); if (up) up.click(); }
          if (si === 6) { selectedFiles.clear(); renderBody(); }
        } else if (wfId === 'wf-3') {
          if (si === 0) { sidebarCollapsed = false; sbSpr.setTarget(224); }
          if (si === 1) { const moved = projects.splice(2, 1)[0]; projects.unshift(moved); renderSidebar(); Lab.toast('项目已拖拽重排'); }
          if (si === 2) { activeProject = projects[1]; ws.querySelector('.js-wf-crumb').textContent = activeProject.name; renderSidebar(); renderBody(); }
          if (si === 3) { sidebarCollapsed = true; sbSpr.setTarget(60); }
          if (si === 4) { section = 'ledger'; segSpr.setTarget(0); renderBody(); }
          if (si === 5) { openDrawer(records[1]); }
        } else if (wfId === 'wf-4') {
          if (si === 0) { settingsOpen = true; renderSettings(); }
          if (si === 1) { settingsOpen = true; settingsPane = 'computer'; renderSettings(); }
          if (si === 2) { settingsOpen = true; settingsPane = 'notifications'; renderSettings(); }
          if (si === 3) { settingsOpen = true; renderSettings(); confirmOpen = true; confScrim.style.display = 'grid'; }
          if (si === 4 || si === 5) { confirmOpen = false; confScrim.style.display = 'none'; settingsOpen = false; renderSettings(); Lab.toast('✓ 设置已保存并返回工作区'); }
        }
      });
    });

    renderSidebar();
    renderBody();
    renderSettings();

    let stepTimer = 0;
    return {
      replay() {
        let i = 0;
        const next = () => {
          if (i >= wf.steps.length) return;
          const chip = bar.querySelector(`[data-si="${i}"]`);
          if (chip) chip.click();
          i++;
          stepTimer = Lab.scaledTimeout(next, 650);
        };
        next();
      },
      interrupt() {
        openDrawer(records[0]);
        Lab.scaledTimeout(() => closeDrawer(), 120);
        Lab.scaledTimeout(() => openDrawer(records[2]), 210);
      },
      reset() { clearTimeout(stepTimer); closeDrawer(); settingsOpen = false; renderSettings(); searchQ = ''; renderBody(); markStep(0); },
      destroy() { clearTimeout(stepTimer); clearTimeout(sTimer); hlSpr.stop(); sbSpr.stop(); segSpr.stop(); drwSpr.stop(); },
    };
  };
})(window);
