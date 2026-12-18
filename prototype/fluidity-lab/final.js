(function (global) {
  'use strict';

  const Lab = (global.FluidityLab = global.FluidityLab || {});

  /**
   * Authoritative Confirmed Selections (2026-12-17, 20/20 decided: 15C + 5B)
   * Every numeric value matches stla-tdm-fluidity-decisions.md verbatim.
   */
  const FINAL_PROFILE = {
    FL001: { choice: 'C', duration: 200, fadeDelay: 30, viewportOnly: true, response: 0.20, dampingRatio: 1.0 },
    FL002: { choice: 'C', mode: 'direct-dom-rubberband', rubberband: 0.55 },
    FL003: { choice: 'C', enterDelay: 320, warmupDelay: 50, duration: 130, translation: 5, springFollow: true },
    FL004: { choice: 'B', response: 0.22, dampingRatio: 1.0, mode: 'spring-critical' },
    FL005: { choice: 'C', response: 0.26, closeResponse: 0.20, dampingRatio: 0.95, offsetPct: 28, scale: 0.985, bgDepth: 0.015 },
    FL006: { choice: 'C', mode: 'shared-element', fadeMs: 80, prefetchMs: 100 },
    FL007: { choice: 'C', blur: 16, saturate: 175, tintAlpha: 0.50, scrolledAlpha: 0.86, highlightAlpha: 0.82, specular: true },
    FL008: { choice: 'B', reallocPerFrame: false, duration: 2200 },
    FL009: { choice: 'C', btnScale: 0.976, iconScale: 0.93, pressMs: 50, releaseMs: 165, springMicro: true },
    FL010: { choice: 'B', mode: 'pointer-spring', liftScale: 1.015, response: 0.18, dampingRatio: 1.0 },
    FL011: { choice: 'C', mode: 'spring-stretch', response: 0.22, dampingRatio: 0.92, contentShift: 12 },
    FL012: { choice: 'C', virtualize: 'always', edgeShadow: true },
    FL013: { choice: 'C', durationIn: 150, durationOut: 80, scale: 0.92, quadrant: true, barAnim: true, springMenu: true },
    FL014: { choice: 'C', response: 0.24, hoverPause: true, reflow: true, glassToast: true },
    FL015: { choice: 'C', hoverLift: 2, monthShift: 14, overshoot: false, slidingDay: true },
    FL016: { choice: 'C', duration: 230, stagger: true },
    FL017: { choice: 'B', updatingDelay: 250, minShow: 300, clearDebounce: 0, keepOld: true },
    FL018: { choice: 'C', duration: 170, blur: 8, breathing: true },
    FL019: { choice: 'B', restoreScroll: true },
    FL020: { choice: 'C', duration: 220, shared: true, lockLangWidth: true },
  };

  let mode = 'final'; // 'final' | 'baseline'
  let pure = false;
  let route = 'overview'; // 'overview' | 'project' | 'team'
  let projects = Lab.DEMO_PROJECTS.map((p) => ({ ...p }));
  let activeProject = projects[0];
  let section = 'ledger'; // 'ledger' | 'files'
  let sidebarCollapsed = false;
  let sbWidth = 238;
  let rowScale = 200;
  let records = Lab.generateRecords(rowScale);
  let colWidths = [150, 260, 108, 130, 135, 92, 220];
  let searchQ = '';
  let activeFolder = 'f-inca';
  let selectedFiles = new Set();
  let drawerOpen = false;
  let drawerRec = records[0];
  let drawerTab = 0;
  let drawerEditing = false;
  let settingsPane = 'notifications';
  let notifyOn = true;
  let lang = 'EN';
  let monthIdx = 11;
  let selectedDay = 16;
  const scrollCache = new Map();

  const isFinal = () => mode === 'final';

  // Persistent springs
  let sbSpring, hlSpring, drwSpring, drwFixed, tabSpring, segSpring;

  function attachMicroSpring(el, kind) {
    const isIcon = kind === 'icon';
    const scaleDown = isFinal()
      ? (isIcon ? FINAL_PROFILE.FL009.iconScale : FINAL_PROFILE.FL009.btnScale)
      : (isIcon ? 0.956 : 0.975);
    const spr = new Lab.Spring1D(1, { response: 0.165, dampingRatio: 0.94, precision: 0.0005 });
    spr.onUpdate((v) => { el.style.transform = `scale(${v.toFixed(4)})`; });
    el.addEventListener('pointerdown', () => {
      if (isFinal()) spr.configure({ response: 0.055, dampingRatio: 1.0 }).setTarget(scaleDown);
      else { el.style.transition = `transform ${Lab.scaledMs(80)}ms ease`; el.style.transform = `scale(${scaleDown})`; }
    });
    const up = () => {
      if (isFinal()) spr.configure({ response: 0.165, dampingRatio: 0.94 }).setTarget(1);
      else { el.style.transition = `transform ${Lab.scaledMs(220)}ms cubic-bezier(.22,1.32,.32,1)`; el.style.transform = 'scale(1)'; }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', up);
    el.addEventListener('pointercancel', up);
  }

  // FL-014 Glass Toast Queue with Spring Reflow & Hover Pause
  function pushToast(msg) {
    const stack = document.getElementById('final-toast-stack');
    const el = document.createElement('div');
    el.style.cssText = isFinal()
      ? 'padding:10px 14px;border-radius:12px;background:rgba(241,246,250,0.92);color:#1c2940;border:1px solid #ffffffb0;backdrop-filter:blur(12px);box-shadow:inset 0 0 0 1px #ffffff70,0 10px 28px rgba(24,46,80,0.18);font-size:13px;font-weight:600;pointer-events:auto;'
      : 'padding:10px 14px;border-radius:8px;background:#1c2940;color:#fff;box-shadow:0 6px 20px rgba(28,41,64,0.28);font-size:13px;pointer-events:auto;';
    el.textContent = msg;
    stack.appendChild(el);
    el.animate(
      [{ opacity: 0, transform: 'translateY(-8px) scale(0.96)' }, { opacity: 1, transform: 'none' }],
      { duration: Lab.scaledMs(180), easing: 'cubic-bezier(0.22,1,0.36,1)' }
    );
    let paused = false, timer = 0;
    const arm = () => {
      timer = Lab.scaledTimeout(() => {
        if (paused) return;
        const siblings = Array.from(stack.children);
        const before = new Map(siblings.map((n) => [n, n.getBoundingClientRect().top]));
        const out = el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-6px) scale(0.96)' }], { duration: Lab.scaledMs(140), easing: 'ease-out', fill: 'forwards' });
        out.finished.then(() => {
          el.remove();
          if (isFinal()) {
            Array.from(stack.children).forEach((n) => {
              const dy = (before.get(n) || 0) - n.getBoundingClientRect().top;
              if (Math.abs(dy) > 1) {
                n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: Lab.scaledMs(240), easing: 'cubic-bezier(0.22,1,0.36,1)' });
              }
            });
          }
        }, () => {});
      }, 2600);
    };
    if (isFinal()) {
      el.addEventListener('pointerenter', () => { paused = true; clearTimeout(timer); });
      el.addEventListener('pointerleave', () => { paused = false; arm(); });
    }
    arm();
  }

  // FL-003 Warm-up Spring Tooltip
  let tipTimer = 0, warmUntil = 0;
  function bindTooltip(el, text) {
    const pop = document.getElementById('final-tooltip');
    el.addEventListener('pointerenter', () => {
      clearTimeout(tipTimer);
      const delay = isFinal() ? (performance.now() < warmUntil ? FINAL_PROFILE.FL003.warmupDelay : FINAL_PROFILE.FL003.enterDelay) : 0;
      const show = () => {
        const r = el.getBoundingClientRect();
        pop.textContent = text;
        const left = Math.min(window.innerWidth - 150, Math.max(8, r.left - 18));
        const top = r.bottom + 8;
        if (!isFinal()) {
          pop.style.transition = 'none';
          pop.style.left = left + 'px'; pop.style.top = top + 'px';
          pop.style.transform = 'none'; pop.style.opacity = '1';
        } else {
          pop.style.transition = `opacity ${Lab.scaledMs(130)}ms ease-out, transform ${Lab.scaledMs(130)}ms cubic-bezier(0.22,1,0.36,1), left 140ms cubic-bezier(0.22,1,0.36,1)`;
          pop.style.left = left + 'px'; pop.style.top = top + 'px';
          pop.style.transform = 'translateY(0)'; pop.style.opacity = '1';
        }
        warmUntil = performance.now() + 450;
      };
      if (delay <= 0) show(); else tipTimer = Lab.scaledTimeout(show, delay);
    });
    el.addEventListener('pointerleave', () => {
      clearTimeout(tipTimer);
      pop.style.opacity = '0';
      if (isFinal()) pop.style.transform = 'translateY(-5px)';
    });
  }

  // FL-013 Quadrant-aware Context Menu
  function showContextMenu(x, y, items) {
    const menu = document.getElementById('final-ctx-menu');
    menu.innerHTML = items.map((it, i) => it === '-'
      ? '<div style="height:1px;background:var(--divider);margin:3px 6px;"></div>'
      : `<button type="button" class="final-ctx-item ${it.danger ? 'danger' : ''}" data-mi="${i}">${it.label}</button>`
    ).join('');
    const flipX = x + 185 > window.innerWidth;
    const flipY = y + 170 > window.innerHeight;
    menu.style.display = 'flex';
    menu.style.left = (flipX ? Math.max(8, x - 176) : x) + 'px';
    menu.style.top = (flipY ? Math.max(8, y - 160) : y) + 'px';
    menu.style.transformOrigin = isFinal() ? `${flipX ? '100%' : '0%'} ${flipY ? '100%' : '0%'}` : 'top center';
    menu.animate(
      [{ opacity: 0, transform: `scale(${isFinal() ? 0.92 : 0.96})` }, { opacity: 1, transform: 'scale(1)' }],
      { duration: Lab.scaledMs(isFinal() ? 150 : 120), easing: isFinal() ? 'cubic-bezier(0.22,1.12,0.36,1)' : 'ease-out', fill: 'forwards' }
    );
    menu.querySelectorAll('[data-mi]').forEach((b) => {
      b.addEventListener('click', () => { hideContextMenu(); items[Number(b.dataset.mi)].onClick(); });
    });
  }
  function hideContextMenu() {
    const menu = document.getElementById('final-ctx-menu');
    if (menu.style.display === 'none') return;
    const a = menu.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.97)' }], { duration: Lab.scaledMs(80), easing: 'ease-out', fill: 'forwards' });
    a.finished.then(() => { menu.style.display = 'none'; }, () => {});
  }
  document.addEventListener('click', (e) => { if (!e.target.closest('#final-ctx-menu')) hideContextMenu(); });

  // FL-005 & FL-011 Drawer with Velocity-Preserving Spring + Background Depth Push (scoped to <main>!)
  function applyDrawerFrame(progress) {
    const drawer = document.getElementById('final-drawer');
    const scrim = document.getElementById('final-drawer-scrim');
    const pageScroll = document.querySelector('.final-page-scroll');
    const clamped = Math.max(0, Math.min(1.06, progress));
    const offsetPct = isFinal() ? FINAL_PROFILE.FL005.offsetPct : 40;
    const scaleStart = FINAL_PROFILE.FL005.scale;
    const tx = (1 - progress) * offsetPct;
    const sc = scaleStart + (1 - scaleStart) * Math.min(1, progress);
    drawer.style.transform = `translate3d(${tx.toFixed(2)}%,0,0) scale(${sc.toFixed(4)})`;
    drawer.style.opacity = Math.max(0, Math.min(1, clamped * 1.15)).toFixed(3);
    scrim.style.opacity = Math.max(0, Math.min(1, clamped)).toFixed(3);
    if (pageScroll) {
      pageScroll.style.transform = isFinal() && progress > 0.002
        ? `scale(${(1 - FINAL_PROFILE.FL005.bgDepth * Math.min(1, progress)).toFixed(4)})`
        : '';
    }
  }

  function setDrawerOpen(next, rec) {
    const drawer = document.getElementById('final-drawer');
    const scrim = document.getElementById('final-drawer-scrim');
    if (rec) { drawerRec = rec; drawerEditing = false; renderDrawerBody(0); }
    drawerOpen = next;
    if (isFinal()) {
      scrim.style.pointerEvents = next ? 'auto' : 'none';
      drawer.style.pointerEvents = next ? 'auto' : 'none';
      drwSpring.configure({
        response: next ? FINAL_PROFILE.FL005.response : FINAL_PROFILE.FL005.closeResponse,
        dampingRatio: FINAL_PROFILE.FL005.dampingRatio,
      }).setTarget(next ? 1 : 0);
    } else {
      scrim.style.pointerEvents = 'auto';
      drawer.style.pointerEvents = next ? 'auto' : 'none';
      if (next) {
        const jump = drwFixed.value > 0.05 && drwFixed.value < 0.95 ? 0 : undefined;
        drwFixed.to(1, 300, [0.22, 0.9, 0.3, 1], jump);
      } else {
        drwFixed.onRest(() => { if (!drawerOpen) scrim.style.pointerEvents = 'none'; });
        drwFixed.to(0, 220, [0.2, 0.74, 0.18, 1]);
      }
    }
  }

  function renderDrawerBody(dir) {
    const drawer = document.getElementById('final-drawer');
    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <div style="font-size:12px;color:var(--muted);">试验登记详情</div>
          <strong style="font-size:20px;font-weight:670;">${drawerRec.name}</strong>
        </div>
        <button type="button" class="tdm-btn-icon js-f-dx" title="关闭 (Esc)">✕</button>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="tdm-btn js-f-edit" style="height:32px;padding:0 12px;font-size:13px;">${drawerEditing ? '取消编辑' : '编辑'}</button>
        <button type="button" class="tdm-btn tdm-btn-danger js-f-del" style="height:32px;padding:0 12px;font-size:13px;">移入回收站</button>
      </div>
      ${drawerEditing ? `
        <div style="background:#fff;border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px;flex:1;border:1px solid var(--panel-border);">
          <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">试验名称<input class="tdm-input js-f-en" value="${drawerRec.name}" /></label>
          <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">电池配置<input class="tdm-input js-f-eb" value="${drawerRec.battery}" /></label>
          <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">备注<input class="tdm-input js-f-ec" value="${drawerRec.comment}" /></label>
          <div style="margin-top:auto;display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="tdm-btn js-f-ecancel">取消</button>
            <button type="button" class="tdm-btn tdm-btn-primary js-f-esave">保存修改</button>
          </div>
        </div>
      ` : `
        <div class="tdm-segmented js-f-dtabs" style="width:100%;">
          <div class="tdm-seg-thumb js-f-dthumb" style="width:calc(33.33% - 2px);"></div>
          <button type="button" class="tdm-seg-item ${drawerTab === 0 ? 'active' : ''}" data-dt="0" style="flex:1;">详情</button>
          <button type="button" class="tdm-seg-item ${drawerTab === 1 ? 'active' : ''}" data-dt="1" style="flex:1;">原始文件 (${drawerRec.files})</button>
          <button type="button" class="tdm-seg-item ${drawerTab === 2 ? 'active' : ''}" data-dt="2" style="flex:1;">历史</button>
        </div>
        <div class="js-f-dpane" style="flex:1;background:#fff;border-radius:12px;padding:16px;overflow-y:auto;border:1px solid var(--panel-border);font-size:13.5px;">
          ${drawerTab === 0 ? `<dl class="insp-kv" style="font-size:13px;gap:8px 12px;"><dt>VIN</dt><dd>${drawerRec.vin}</dd><dt>车型</dt><dd>${drawerRec.vehicleModel}</dd><dt>试验日期</dt><dd>${drawerRec.testDate}</dd><dt>执行人</dt><dd>${drawerRec.executor}</dd><dt>电池配置</dt><dd>${drawerRec.battery}</dd><dt>备注</dt><dd>${drawerRec.comment}</dd></dl>`
            : drawerTab === 1 ? Lab.DEMO_FILES.slice(0, 4).map((f) => `<div style="padding:8px 0;border-bottom:1px solid var(--divider);display:flex;justify-content:space-between;gap:8px;"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${f.name}</span><span style="color:var(--muted);flex:none;">${f.size}</span></div>`).join('')
            : `<div style="display:grid;gap:10px;color:var(--muted);"><div><strong style="color:var(--text);">今天 14:20</strong> 张伟 判定试验为「有效」</div><div><strong style="color:var(--text);">今天 10:05</strong> 李敏 上传了 184.6 MB 原始 MF4 采数</div><div><strong style="color:var(--text);">昨天 16:40</strong> 张伟 创建试验登记记录</div></div>`}
        </div>
      `}
    `;
    drawer.querySelector('.js-f-dx').addEventListener('click', () => setDrawerOpen(false));
    drawer.querySelector('.js-f-edit').addEventListener('click', () => { drawerEditing = !drawerEditing; renderDrawerBody(0); });
    drawer.querySelector('.js-f-del').addEventListener('click', () => openConfirmModal('确认移入回收站', `将「${drawerRec.name}」移入回收站？`, () => { setDrawerOpen(false); pushToast('已移入回收站'); }));
    if (drawerEditing) {
      drawer.querySelector('.js-f-ecancel').addEventListener('click', () => { drawerEditing = false; renderDrawerBody(0); });
      drawer.querySelector('.js-f-esave').addEventListener('click', () => {
        drawerRec.name = drawer.querySelector('.js-f-en').value || drawerRec.name;
        drawerRec.battery = drawer.querySelector('.js-f-eb').value;
        drawerRec.comment = drawer.querySelector('.js-f-ec').value;
        drawerEditing = false;
        renderDrawerBody(0);
        renderPageContent();
        pushToast('✓ 已保存试验记录修改');
      });
    } else {
      const thumb = drawer.querySelector('.js-f-dthumb');
      const pane = drawer.querySelector('.js-f-dpane');
      if (isFinal()) {
        tabSpring.onUpdate((v) => { thumb.style.transform = `translate3d(${(v * 100).toFixed(2)}%,0,0)`; });
        tabSpring.configure({ response: FINAL_PROFILE.FL011.response, dampingRatio: FINAL_PROFILE.FL011.dampingRatio }).setTarget(drawerTab);
      } else {
        thumb.style.transform = `translate3d(${drawerTab * 100}%,0,0)`;
      }
      if (dir !== 0 && isFinal()) {
        pane.animate([{ opacity: 0.2, transform: `translateX(${dir * FINAL_PROFILE.FL011.contentShift}px)` }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(140), easing: 'cubic-bezier(0.22,1,0.36,1)' });
      }
      drawer.querySelectorAll('[data-dt]').forEach((b) => {
        b.addEventListener('click', () => {
          const next = Number(b.dataset.dt);
          const d = next > drawerTab ? 1 : -1;
          drawerTab = next;
          renderDrawerBody(d);
        });
      });
    }
  }

  // Settings & Confirm Modals (FL-005, FL-011, FL-009)
  function openSettingsModal() {
    const scrim = document.getElementById('final-modal-scrim');
    const card = document.getElementById('final-modal');
    scrim.style.display = 'grid';
    const panes = [
      { id: 'shared', label: '共享目录' },
      { id: 'notifications', label: '通知' },
      { id: 'tips', label: '使用提示' },
      { id: 'computer', label: '这台电脑' },
      { id: 'recycle', label: '回收站' },
    ];
    const render = () => {
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <strong style="font-size:17px;">设置</strong>
          <button type="button" class="tdm-btn-icon js-ms-x">✕</button>
        </div>
        <div style="display:grid;grid-template-columns:168px minmax(0,1fr);gap:18px;min-height:260px;">
          <div style="display:flex;flex-direction:column;gap:3px;border-right:1px solid var(--divider);padding-right:12px;">
            ${panes.map((p) => `<button type="button" class="js-ms-tab" data-p="${p.id}" style="border:0;border-radius:9px;padding:8px 12px;text-align:left;background:${settingsPane === p.id ? 'var(--selected)' : 'transparent'};color:${settingsPane === p.id ? 'var(--brand)' : 'var(--text)'};font-weight:${settingsPane === p.id ? '600' : '400'};">${p.label}</button>`).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;">
            <strong style="font-size:15px;">${panes.find((p) => p.id === settingsPane).label}</strong>
            ${settingsPane === 'notifications' ? `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:12px;border-radius:12px;background:var(--pane-bg);">
                <div><strong>后台系统通知</strong><div style="font-size:12.5px;color:var(--muted);">上传完成或审批结果到达时推送系统通知</div></div>
                <button type="button" role="switch" aria-checked="${notifyOn}" class="tdm-switch ${notifyOn ? 'on' : ''} js-ms-sw">
                  <span class="tdm-switch-knob" style="transform:translateX(${notifyOn ? 20 : 0}px);transition:transform 160ms cubic-bezier(0.22,1,0.36,1),width 90ms ease;"></span>
                </button>
              </div>
            ` : `<p style="margin:0;font-size:13px;color:var(--muted);">当前处于「${isFinal() ? 'Final Selected Version (15C + 5B)' : '当前正式版基准 (A)'}」模式，可切换左侧面板并保存确认。</p>`}
            <div style="margin-top:auto;display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="tdm-btn js-ms-x2">关闭</button>
              <button type="button" class="tdm-btn tdm-btn-primary js-ms-save">保存设置</button>
            </div>
          </div>
        </div>
      `;
      card.querySelectorAll('.js-ms-tab').forEach((b) => b.addEventListener('click', () => { settingsPane = b.dataset.p; render(); }));
      card.querySelector('.js-ms-x').addEventListener('click', closeModal);
      card.querySelector('.js-ms-x2').addEventListener('click', closeModal);
      const sw = card.querySelector('.js-ms-sw');
      if (sw) {
        sw.addEventListener('pointerdown', () => { if (isFinal()) sw.querySelector('.tdm-switch-knob').style.width = '24px'; });
        sw.addEventListener('click', () => { notifyOn = !notifyOn; render(); });
      }
      card.querySelector('.js-ms-save').addEventListener('click', () => {
        openConfirmModal('确认保存设置', '修改后的设置将立即应用到本机工作区。', () => { closeModal(); pushToast('✓ 设置已保存并生效'); });
      });
    };
    render();
    card.animate([{ opacity: 0, transform: 'translateY(8px) scale(0.965)' }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(200), easing: isFinal() ? 'cubic-bezier(0.22,1,0.36,1)' : 'cubic-bezier(.22,1.32,.32,1)' });
  }

  function openConfirmModal(title, desc, onOk) {
    const scrim = document.getElementById('final-modal-scrim');
    const card = document.getElementById('final-modal');
    scrim.style.display = 'grid';
    card.style.width = '360px';
    card.innerHTML = `
      <strong style="font-size:16px;display:block;margin-bottom:6px;">${title}</strong>
      <p style="margin:0 0 16px;font-size:13px;color:var(--muted);">${desc}</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="tdm-btn js-cf-no">取消</button>
        <button type="button" class="tdm-btn tdm-btn-primary js-cf-ok">确认</button>
      </div>
    `;
    card.querySelector('.js-cf-no').addEventListener('click', closeModal);
    card.querySelector('.js-cf-ok').addEventListener('click', onOk);
  }
  function closeModal() {
    const scrim = document.getElementById('final-modal-scrim');
    const card = document.getElementById('final-modal');
    card.style.width = '';
    scrim.style.display = 'none';
  }

  // Render entire workspace shell
  function buildApp() {
    const host = document.getElementById('final-app-host');
    host.innerHTML = `
      <div class="final-workspace">
        <div class="final-bg-layer"></div>
        <aside class="final-sidebar tdm-glass-l2 js-f-sb">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px 10px;">
            <span class="mini-brand-glyph js-f-sblbl"></span>
            <button type="button" class="tdm-btn-icon js-f-sbtog" title="折叠/展开侧边栏">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/></svg>
            </button>
          </div>
          <div class="js-f-nav" style="position:relative;flex:1;display:flex;flex-direction:column;gap:3px;overflow-y:auto;">
            <div class="js-f-hl" style="position:absolute;left:0;right:0;top:0;height:38px;border-radius:10px;background:linear-gradient(110deg,#ffffffeb,#f8fbffba);box-shadow:inset 0 1px #fff,0 1px 3px #12356419,0 4px 12px -5px #28467726;pointer-events:none;z-index:0;"></div>
            <button type="button" class="js-f-navbtn" data-nav="overview" style="position:relative;z-index:1;display:flex;align-items:center;gap:9px;height:38px;padding:0 10px;border:0;border-radius:10px;background:transparent;text-align:left;font-size:13.5px;font-weight:600;">
              <svg style="width:16px;height:16px;flex:none;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/></svg>
              <span class="js-f-sblbl">概览</span>
            </button>
            <div class="js-f-sblbl" style="font-size:11.5px;color:var(--muted);padding:8px 10px 2px;font-weight:600;">项目（按住上下拖拽排序）</div>
            <div class="js-f-plist" style="position:relative;z-index:1;display:flex;flex-direction:column;gap:2px;"></div>
          </div>
          <div style="margin-top:auto;padding-top:10px;border-top:1px solid #52709327;display:flex;align-items:center;justify-content:space-between;gap:4px;">
            <button type="button" class="js-f-team" style="flex:1;display:flex;align-items:center;gap:8px;border:0;background:transparent;padding:4px 6px;border-radius:10px;text-align:left;min-width:0;">
              <span style="width:30px;height:30px;border-radius:9px;background:#d6e3f2;color:var(--brand);display:grid;place-items:center;font-weight:700;flex:none;">张</span>
              <span class="js-f-sblbl" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;">张伟<small style="display:block;font-size:11.5px;color:var(--muted);font-weight:400;">管理员 · 团队管理</small></span>
            </button>
            <button type="button" class="tdm-btn-icon js-f-gear" title="系统设置">⚙</button>
          </div>
          <div class="js-f-sbres" title="拖动调整侧边栏宽度 (200~360px)" style="position:absolute;top:16px;bottom:16px;right:-5px;width:10px;cursor:ew-resize;border-radius:6px;"></div>
        </aside>
        <div class="final-main">
          <header class="final-topbar js-f-tb">
            <nav style="display:flex;align-items:center;gap:10px;font-size:13px;color:var(--muted);min-width:0;">
              <span>STLA-TDM</span><span>/</span><strong class="js-f-crumb" style="color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">概览</strong>
            </nav>
            <div style="display:flex;align-items:center;gap:8px;">
              <time style="font-size:12.5px;color:var(--muted);font-variant-numeric:tabular-nums;">2026.12.17</time>
              <button type="button" class="tdm-btn-icon js-f-lang" style="width:auto;min-width:58px;padding:0 10px;border-radius:999px;font-size:12.5px;font-weight:600;">🌐 ${lang}</button>
              <button type="button" class="tdm-btn-icon js-f-tb-tip1">↻</button>
              <button type="button" class="tdm-btn-icon js-f-tb-tip2">⚙</button>
            </div>
          </header>
          <div class="final-page-scroll js-f-scroll"></div>
        </div>
      </div>
    `;

    const sbEl = host.querySelector('.js-f-sb');
    const hlEl = host.querySelector('.js-f-hl');
    const tbEl = host.querySelector('.js-f-tb');
    const scrollEl = host.querySelector('.js-f-scroll');

    sbSpring = new Lab.Spring1D(sbWidth, { response: 0.22, dampingRatio: 1.0, precision: 0.2 });
    sbSpring.onUpdate((w) => { sbEl.style.width = w.toFixed(1) + 'px'; });
    hlSpring = new Lab.Spring1D(0, { response: FINAL_PROFILE.FL004.response, dampingRatio: FINAL_PROFILE.FL004.dampingRatio, precision: 0.05 });
    hlSpring.onUpdate((y) => { hlEl.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; });
    drwSpring = new Lab.Spring1D(0, { response: FINAL_PROFILE.FL005.response, dampingRatio: FINAL_PROFILE.FL005.dampingRatio, precision: 0.002 });
    drwSpring.onUpdate(applyDrawerFrame);
    drwFixed = new Lab.FixedTween1D(0);
    drwFixed.onUpdate(applyDrawerFrame);
    tabSpring = new Lab.Spring1D(0, { response: FINAL_PROFILE.FL011.response, dampingRatio: FINAL_PROFILE.FL011.dampingRatio, precision: 0.002 });
    segSpring = new Lab.Spring1D(0, { response: FINAL_PROFILE.FL011.response, dampingRatio: FINAL_PROFILE.FL011.dampingRatio, precision: 0.002 });

    // FL-007 Liquid Glass Toolbar
    function applyToolbarGlass(scrolled) {
      if (isFinal()) {
        const g = FINAL_PROFILE.FL007;
        const a = scrolled ? g.scrolledAlpha : g.tintAlpha;
        tbEl.style.background = `linear-gradient(180deg, rgba(255,255,255,${Math.min(0.95, a + 0.14)}), rgba(236,245,255,${a}))`;
        tbEl.style.backdropFilter = `blur(${g.blur}px) saturate(${g.saturate}%)`;
        tbEl.style.boxShadow = `inset 0 0 0 1px rgba(255,255,255,${g.highlightAlpha}), inset 0 1px 0 rgba(255,255,255,0.95), inset 0 0 0 1px #506f8c19, ${scrolled ? '0 8px 28px -8px rgba(24,46,80,0.22)' : '0 2px 8px rgba(24,46,80,0.08)'}`;
      } else {
        const a = scrolled ? 0.79 : 0.37;
        tbEl.style.background = `rgba(249,252,255,${a})`;
        tbEl.style.backdropFilter = 'blur(5px) saturate(125%)';
        tbEl.style.boxShadow = 'inset 0 0 0 1px #ffffff70, inset 0 0 0 1px #506f8c19, 0 2px 6px rgba(24,46,80,0.08)';
      }
    }
    applyToolbarGlass(false);
    scrollEl.addEventListener('scroll', () => applyToolbarGlass(scrollEl.scrollTop > 12), { passive: true });

    // Sidebar toggle
    host.querySelector('.js-f-sbtog').addEventListener('click', () => {
      sidebarCollapsed = !sidebarCollapsed;
      host.querySelectorAll('.js-f-sblbl').forEach((el) => {
        el.style.transition = sidebarCollapsed ? 'opacity 60ms ease' : 'opacity 120ms ease 70ms';
        el.style.opacity = sidebarCollapsed ? '0' : '1';
      });
      if (isFinal()) sbSpring.setTarget(sidebarCollapsed ? 62 : sbWidth);
      else { sbEl.style.transition = `width ${Lab.scaledMs(220)}ms cubic-bezier(.22,.72,.2,1)`; sbEl.style.width = (sidebarCollapsed ? 62 : sbWidth) + 'px'; }
    });

    // FL-002 Sidebar 1:1 Resize with Apple rubber-banding
    const resizer = host.querySelector('.js-f-sbres');
    resizer.addEventListener('pointerdown', (e) => {
      if (sidebarCollapsed) return;
      e.preventDefault(); resizer.setPointerCapture(e.pointerId);
      const sx = e.clientX, sw = sbWidth;
      let latest = sw, raf = 0;
      const move = (ev) => {
        const raw = sw + (ev.clientX - sx);
        latest = raw < 200 ? (isFinal() ? 200 - Lab.rubberband(200 - raw, 90, 0.55) : 200)
          : raw > 360 ? (isFinal() ? 360 + Lab.rubberband(raw - 360, 90, 0.55) : 360) : raw;
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; sbEl.style.transition = 'none'; sbEl.style.width = latest.toFixed(1) + 'px'; sbSpring.setImmediate(latest); });
      };
      const up = () => {
        resizer.removeEventListener('pointermove', move); resizer.removeEventListener('pointerup', up);
        const clamped = Math.max(200, Math.min(360, latest));
        sbWidth = clamped;
        if (isFinal() && Math.abs(latest - clamped) > 0.5) sbSpring.setTarget(clamped);
        else sbSpring.setImmediate(clamped);
      };
      resizer.addEventListener('pointermove', move);
      resizer.addEventListener('pointerup', up);
    });

    // Nav & Toolbar controls
    host.querySelector('[data-nav="overview"]').addEventListener('click', () => navigateTo('overview'));
    host.querySelector('.js-f-team').addEventListener('click', () => navigateTo('team'));
    host.querySelector('.js-f-gear').addEventListener('click', openSettingsModal);
    host.querySelector('.js-f-tb-tip2').addEventListener('click', openSettingsModal);
    host.querySelector('.js-f-tb-tip1').addEventListener('click', () => pushToast('✓ 数据已与共享盘同步'));
    const langBtn = host.querySelector('.js-f-lang');
    langBtn.addEventListener('click', () => { lang = lang === 'EN' ? '中文' : 'EN'; langBtn.textContent = '🌐 ' + lang; });

    bindTooltip(host.querySelector('.js-f-sbtog'), '展开 / 收起侧边栏');
    bindTooltip(host.querySelector('.js-f-tb-tip1'), '刷新当前台账 (F5)');
    bindTooltip(host.querySelector('.js-f-tb-tip2'), '打开系统设置');
    bindTooltip(langBtn, '切换界面语言 (零宽度抖动)');
    attachMicroSpring(host.querySelector('.js-f-sbtog'), 'icon');
    attachMicroSpring(host.querySelector('.js-f-tb-tip1'), 'icon');
    attachMicroSpring(host.querySelector('.js-f-tb-tip2'), 'icon');
    attachMicroSpring(host.querySelector('.js-f-gear'), 'icon');

    document.getElementById('final-drawer-scrim').addEventListener('click', () => setDrawerOpen(false));
    renderSidebarList();
    renderPageContent();
  }

  function updateSidebarHighlight(immediate) {
    const nav = document.querySelector('.js-f-nav');
    const hl = document.querySelector('.js-f-hl');
    if (!nav || !hl) return;
    const key = route === 'overview' ? 'overview' : route === 'project' ? activeProject.id : null;
    nav.querySelectorAll('[data-nav]').forEach((el) => {
      const on = el.dataset.nav === key;
      el.style.color = on ? 'var(--brand)' : 'var(--muted)';
      el.style.fontWeight = on ? '650' : '500';
    });
    if (!key) { hl.style.opacity = '0'; return; }
    hl.style.opacity = '1';
    const target = nav.querySelector(`[data-nav="${key}"]`);
    if (!target) return;
    const y = target.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
    if (immediate) hlSpring.setImmediate(y);
    else if (isFinal()) { hl.style.transition = 'none'; hlSpring.setTarget(y); }
    else { hl.style.transition = `transform ${Lab.scaledMs(200)}ms cubic-bezier(.34,1.3,.5,1)`; hl.style.transform = `translate3d(0,${y}px,0)`; }
  }

  // FL-010 Pointer Events 1:1 Project Drag Reordering
  function renderSidebarList() {
    const list = document.querySelector('.js-f-plist');
    if (!list) return;
    list.innerHTML = '';
    projects.forEach((pr, idx) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.nav = pr.id;
      row.style.cssText = 'position:relative;display:flex;align-items:center;gap:8px;height:38px;padding:0 10px;border:0;border-radius:10px;background:transparent;text-align:left;font-size:13px;cursor:grab;user-select:none;touch-action:none;';
      row.innerHTML = `<svg style="width:15px;height:15px;flex:none;color:var(--brand);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M3 7h6l2 2h10v10H3z"/></svg><span class="js-f-sblbl" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;opacity:${sidebarCollapsed ? 0 : 1};">${pr.name}</span>`;
      list.appendChild(row);

      row.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || sidebarCollapsed) return;
        const startY = e.clientY;
        let dragging = false, targetIdx = idx, line = null;
        const rowH = 40;
        const move = (ev) => {
          const dy = ev.clientY - startY;
          if (!dragging && Math.abs(dy) < 6) return;
          if (!dragging) {
            dragging = true; row.setPointerCapture(ev.pointerId);
            if (!isFinal()) {
              row.style.opacity = '0.3';
              line = document.createElement('div');
              line.style.cssText = 'position:absolute;left:8px;right:8px;height:2px;background:var(--brand);pointer-events:none;z-index:20;';
              list.appendChild(line);
            } else {
              row.style.zIndex = '20'; row.style.background = 'rgba(255,255,255,0.92)';
              row.style.boxShadow = '0 8px 20px rgba(24,46,80,0.16)';
            }
          }
          targetIdx = Math.max(0, Math.min(projects.length - 1, idx + Math.round(dy / rowH)));
          if (!isFinal()) { line.style.top = (targetIdx * rowH) + 'px'; }
          else {
            row.style.transform = `translate3d(0,${dy.toFixed(1)}px,0) scale(${FINAL_PROFILE.FL010.liftScale})`;
            Array.from(list.children).forEach((other, j) => {
              if (j === idx) return;
              let s = 0;
              if (idx < targetIdx && j > idx && j <= targetIdx) s = -rowH;
              else if (idx > targetIdx && j >= targetIdx && j < idx) s = rowH;
              other.style.transition = `transform ${Lab.scaledMs(180)}ms cubic-bezier(0.22,1,0.36,1)`;
              other.style.transform = s ? `translate3d(0,${s}px,0)` : '';
            });
          }
        };
        const up = () => {
          window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
          if (!dragging) { navigateTo('project', pr); return; }
          if (line) line.remove();
          const moved = projects.splice(idx, 1)[0];
          projects.splice(targetIdx, 0, moved);
          renderSidebarList();
          updateSidebarHighlight(false);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    });
    requestAnimationFrame(() => updateSidebarHighlight(true));
  }

  function navigateTo(nextRoute, proj, fromIconRect) {
    const scrollEl = document.querySelector('.js-f-scroll');
    if (scrollEl) scrollCache.set(route + ':' + activeProject.id + ':' + section, scrollEl.scrollTop);
    route = nextRoute;
    if (proj) activeProject = proj;
    document.querySelector('.js-f-crumb').textContent = route === 'overview' ? '概览' : route === 'team' ? '团队管理' : activeProject.name;
    updateSidebarHighlight(false);
    renderPageContent(fromIconRect);
  }

  function renderPageContent(fromIconRect) {
    const scrollEl = document.querySelector('.js-f-scroll');
    if (!scrollEl) return;

    if (route === 'overview') {
      scrollEl.innerHTML = `
        <div style="margin-bottom:18px;">
          <div style="font-size:12px;color:var(--muted);font-weight:650;letter-spacing:0.06em;">2026 / 12 / 17</div>
          <h1 style="margin:4px 0 0;font-size:28px;font-weight:670;letter-spacing:-0.04em;">工作区概览</h1>
        </div>
        <div class="tdm-card" style="margin-bottom:18px;display:grid;grid-template-columns:1.35fr 1fr;gap:0;padding:0;overflow:hidden;">
          <div style="padding:18px 20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <strong class="js-ov-mtitle" style="font-size:16px;">2026年 ${monthIdx + 1}月</strong>
              <div style="display:flex;gap:6px;">
                <button type="button" class="tdm-btn js-ov-prev" style="height:30px;padding:0 10px;font-size:12px;">上一月</button>
                <button type="button" class="tdm-btn js-ov-next" style="height:30px;padding:0 10px;font-size:12px;">下一月</button>
              </div>
            </div>
            <div class="js-ov-days" style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;">
              ${Array.from({ length: 28 }, (_, i) => `<button type="button" class="js-ov-day" data-d="${i + 1}" style="height:36px;border:0;border-radius:9px;background:${i + 1 === selectedDay ? 'var(--brand)' : 'transparent'};color:${i + 1 === selectedDay ? '#fff' : 'var(--text)'};font-size:13px;font-weight:600;transition:background-color 140ms ease,transform 80ms ease;">${i + 1}</button>`).join('')}
            </div>
          </div>
          <div style="padding:18px 20px;background:var(--pane-bg);border-left:1px solid var(--divider);display:flex;flex-direction:column;gap:8px;">
            <strong style="font-size:15px;">12月${selectedDay}日 试验动态</strong>
            <div style="font-size:13px;color:var(--muted);">• 张伟 登记了 WLTC 低温冷启动能耗复测 #1</div>
            <div style="font-size:13px;color:var(--muted);">• 李敏 上传了 184.6 MB INCA_MDF4 采数</div>
            <div style="font-size:13px;color:var(--muted);">• 王磊 更新了 800V 超充热边界备注</div>
          </div>
        </div>
        <h2 style="margin:0 0 12px;font-size:17px;font-weight:650;">全部标定项目（点击卡片体验共享元素空间连续性）</h2>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;">
          ${projects.map((pr) => `
            <button type="button" class="tdm-card js-ov-card" data-pid="${pr.id}" style="text-align:left;padding:18px;display:flex;flex-direction:column;gap:8px;transition:transform 160ms ${isFinal() ? 'cubic-bezier(0.22,1,0.36,1)' : 'cubic-bezier(.22,1.32,.32,1)'},box-shadow 180ms ease;">
              <div class="js-ov-icon" style="width:44px;height:40px;border-radius:11px;background:#e6edfc;color:var(--brand);display:grid;place-items:center;font-weight:700;">${pr.name.slice(0, 2)}</div>
              <strong style="font-size:15px;">${pr.name}</strong>
              <span style="font-size:12.5px;color:var(--muted);">${pr.desc}</span>
              <span style="font-size:12px;color:var(--muted);margin-top:auto;padding-top:10px;border-top:1px solid var(--divider);">${pr.records} 条登记 · ${pr.files} 份文件 · ${pr.updated}</span>
            </button>
          `).join('')}
        </div>
      `;
      scrollEl.querySelectorAll('.js-ov-card').forEach((card) => {
        card.addEventListener('pointerenter', () => { card.style.transform = 'translateY(-2px)'; card.style.boxShadow = '0 8px 22px #3149681a'; });
        card.addEventListener('pointerleave', () => { card.style.transform = ''; card.style.boxShadow = ''; });
        card.addEventListener('click', () => {
          const iconRect = card.querySelector('.js-ov-icon').getBoundingClientRect();
          navigateTo('project', projects.find((x) => x.id === card.dataset.pid), iconRect);
        });
      });
      const shiftM = (d) => {
        monthIdx = (monthIdx + d + 12) % 12;
        scrollEl.querySelector('.js-ov-mtitle').textContent = `2026年 ${monthIdx + 1}月`;
        if (isFinal()) scrollEl.querySelector('.js-ov-days').animate([{ opacity: 0.2, transform: `translateX(${d * 14}px)` }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(150), easing: 'cubic-bezier(0.22,1,0.36,1)' });
      };
      scrollEl.querySelector('.js-ov-prev').addEventListener('click', () => shiftM(-1));
      scrollEl.querySelector('.js-ov-next').addEventListener('click', () => shiftM(1));
      scrollEl.querySelectorAll('.js-ov-day').forEach((b) => b.addEventListener('click', () => { selectedDay = Number(b.dataset.d); renderPageContent(); }));

      // FL-019 Restore scroll position
      const saved = scrollCache.get('overview:' + activeProject.id + ':' + section);
      scrollEl.scrollTop = isFinal() && saved ? saved : 0;
      return;
    }

    if (route === 'team') {
      scrollEl.innerHTML = `
        <h1 style="margin:0 0 14px;font-size:26px;font-weight:670;">团队管理</h1>
        <div class="tdm-card" style="display:grid;gap:10px;">
          ${['张伟 (管理员)', '李敏 (标定工程师)', '王磊 (NVH 工程师)'].map((name, i) => `
            <div style="border:1px solid var(--divider);border-radius:11px;overflow:hidden;">
              <button type="button" class="js-tm-row" data-ti="${i}" style="width:100%;display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border:0;background:#fff;font-weight:600;">
                <span>▶ ${name}</span><span style="font-size:12px;color:var(--muted);">2 台已批准设备</span>
              </button>
              <div class="js-tm-grid" style="display:grid;grid-template-rows:0fr;transition:${isFinal() ? `grid-template-rows ${Lab.scaledMs(230)}ms cubic-bezier(0.22,1,0.36,1)` : 'none'};">
                <div style="overflow:hidden;"><div style="padding:10px 16px;background:var(--pane-bg);border-top:1px solid var(--divider);font-size:13px;display:grid;gap:6px;"><div>💻 STLA-CAL-LT08${i} · 已批准</div><div>💻 STLA-DYNO-PC1${i} · 已批准</div></div></div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      scrollEl.querySelectorAll('.js-tm-row').forEach((b) => {
        let open = false;
        b.addEventListener('click', () => { open = !open; b.nextElementSibling.style.gridTemplateRows = open ? '1fr' : '0fr'; });
      });
      return;
    }

    // Project Route (Ledger or Files)
    scrollEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
        <div class="js-prj-icon" style="width:44px;height:44px;border-radius:12px;background:#dce5f8;color:var(--brand);display:grid;place-items:center;font-weight:700;flex:none;">${activeProject.name.slice(0, 2)}</div>
        <div>
          <h1 style="margin:0;font-size:26px;font-weight:670;letter-spacing:-0.035em;">${activeProject.name}</h1>
          <div style="font-size:13px;color:var(--muted);">${activeProject.desc}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <div class="tdm-segmented js-p-seg">
          <div class="tdm-seg-thumb js-p-sthumb" style="width:calc(50% - 3px);"></div>
          <button type="button" class="tdm-seg-item ${section === 'ledger' ? 'active' : ''}" data-ps="ledger">试验登记</button>
          <button type="button" class="tdm-seg-item ${section === 'files' ? 'active' : ''}" data-ps="files">项目文件</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <input type="search" class="tdm-input js-p-search" value="${searchQ}" placeholder="在 ${activeProject.name} 中搜索…" style="width:240px;height:34px;font-size:13px;" />
          <button type="button" class="tdm-btn js-p-clear" ${searchQ ? '' : 'hidden'} style="height:34px;padding:0 10px;font-size:12px;">清空</button>
        </div>
      </div>
      <div class="js-p-content"></div>
    `;

    // FL-020 Shared Element Transition from Overview Card Icon!
    if (isFinal() && fromIconRect) {
      const target = scrollEl.querySelector('.js-prj-icon');
      const toR = target.getBoundingClientRect();
      target.animate(
        [{ transform: `translate(${fromIconRect.left - toR.left}px,${fromIconRect.top - toR.top}px) scale(${fromIconRect.width / toR.width})` }, { transform: 'none' }],
        { duration: Lab.scaledMs(FINAL_PROFILE.FL020.duration), easing: 'cubic-bezier(0.22,1,0.36,1)' }
      );
    }

    const sthumb = scrollEl.querySelector('.js-p-sthumb');
    segSpring.onUpdate((v) => { sthumb.style.transform = `translate3d(${(v * 100).toFixed(2)}%,0,0)`; });
    segSpring.setImmediate(section === 'files' ? 1 : 0);
    scrollEl.querySelectorAll('[data-ps]').forEach((b) => {
      b.addEventListener('click', () => {
        section = b.dataset.ps;
        scrollEl.querySelectorAll('[data-ps]').forEach((x) => x.classList.toggle('active', x.dataset.ps === section));
        if (isFinal()) segSpring.setTarget(section === 'files' ? 1 : 0);
        else { sthumb.style.transition = `transform ${Lab.scaledMs(220)}ms cubic-bezier(.22,1.32,.32,1)`; sthumb.style.transform = `translate3d(${section === 'files' ? 100 : 0}%,0,0)`; }
        renderProjectSection();
      });
    });

    const sInput = scrollEl.querySelector('.js-p-search');
    const sClear = scrollEl.querySelector('.js-p-clear');
    let stimer = 0;
    sInput.addEventListener('input', () => {
      sClear.hidden = !sInput.value;
      clearTimeout(stimer);
      const delay = !sInput.value ? (isFinal() ? 0 : 300) : 260;
      stimer = Lab.scaledTimeout(() => { searchQ = sInput.value.trim(); renderProjectSection(); }, delay);
    });
    sClear.addEventListener('click', () => { sInput.value = ''; sClear.hidden = true; searchQ = ''; renderProjectSection(); });

    renderProjectSection();
  }

  function renderProjectSection() {
    const host = document.querySelector('.js-p-content');
    if (!host) return;

    if (section === 'ledger') {
      const list = searchQ ? records.filter((r) => r.name.includes(searchQ) || r.vin.includes(searchQ)) : records;
      host.innerHTML = `
        <div class="tdm-card" style="padding:0;overflow:hidden;">
          <div style="padding:14px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;border-bottom:1px solid var(--divider);">
            <div style="display:flex;align-items:center;gap:8px;">
              <strong style="font-size:15px;">试验台账 (${list.length} 条)</strong>
              ${[50, 200, 1000].map((n) => `<button type="button" class="lab-chip-btn js-f-scale ${n === rowScale ? 'active' : ''}" data-n="${n}">${n}行</button>`).join('')}
            </div>
            <button type="button" class="tdm-btn tdm-btn-primary js-f-newrec" style="height:32px;padding:0 12px;font-size:13px;">+ 登记试验</button>
          </div>
          <div class="tdm-table-scroll js-f-tscroll" style="max-height:420px;">
            <table class="tdm-table js-f-tbl" style="width:${colWidths.reduce((a, b) => a + b, 0)}px;">
              <colgroup>${colWidths.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>
              <thead><tr>
                <th class="fixed-col" style="position:sticky;">车辆 / VIN<span class="tdm-col-resizer" data-ci="0"></span></th>
                <th style="position:sticky;">试验名称<span class="tdm-col-resizer" data-ci="1"></span></th>
                <th style="position:sticky;">日期<span class="tdm-col-resizer" data-ci="2"></span></th>
                <th style="position:sticky;">执行人<span class="tdm-col-resizer" data-ci="3"></span></th>
                <th style="position:sticky;">电池配置<span class="tdm-col-resizer" data-ci="4"></span></th>
                <th style="position:sticky;">有效性<span class="tdm-col-resizer" data-ci="5"></span></th>
                <th style="position:sticky;">备注<span class="tdm-col-resizer" data-ci="6"></span></th>
              </tr></thead>
              <tbody class="js-f-tbody"></tbody>
            </table>
          </div>
        </div>
      `;
      const tscroll = host.querySelector('.js-f-tscroll');
      const tbl = host.querySelector('.js-f-tbl');
      const tbody = host.querySelector('.js-f-tbody');
      const ROW_H = 38;

      const drawRows = () => {
        const virt = isFinal();
        const st = tscroll.scrollTop, vh = tscroll.clientHeight || 420;
        const start = virt ? Math.max(0, Math.floor(st / ROW_H) - 6) : 0;
        const end = virt ? Math.min(list.length, Math.ceil((st + vh) / ROW_H) + 8) : list.length;
        const parts = [];
        if (virt && start > 0) parts.push(`<tr style="height:${start * ROW_H}px"><td colspan="7" style="padding:0;border:0;"></td></tr>`);
        for (let i = start; i < end; i++) {
          const r = list[i];
          parts.push(`<tr class="js-f-tr" data-ri="${i}" style="height:${ROW_H}px;cursor:pointer;contain:layout style;">
            <td class="fixed-col">${r.vin}</td>
            <td style="color:var(--brand);font-weight:600;">${r.name}</td>
            <td>${r.testDate}</td><td>${r.executor}</td><td>${r.battery}</td>
            <td><span class="tdm-validity ${r.validity}">${r.validity === 'valid' ? '有效' : r.validity === 'pending' ? '待判定' : '无效'}</span></td>
            <td>${r.comment}</td>
          </tr>`);
        }
        if (virt && end < list.length) parts.push(`<tr style="height:${(list.length - end) * ROW_H}px"><td colspan="7" style="padding:0;border:0;"></td></tr>`);
        tbody.innerHTML = parts.join('');
      };
      drawRows();

      let sraf = 0;
      tscroll.addEventListener('scroll', () => {
        if (isFinal()) {
          tscroll.classList.toggle('scrolled-y', tscroll.scrollTop > 2);
          tscroll.classList.toggle('scrolled-x', tscroll.scrollLeft > 2);
          if (!sraf) sraf = requestAnimationFrame(() => { sraf = 0; drawRows(); });
        }
      }, { passive: true });

      tbody.addEventListener('click', (e) => {
        const tr = e.target.closest('.js-f-tr');
        if (!tr) return;
        setDrawerOpen(true, list[Number(tr.dataset.ri)]);
      });
      tbody.addEventListener('contextmenu', (e) => {
        const tr = e.target.closest('.js-f-tr');
        if (!tr) return;
        e.preventDefault();
        const rec = list[Number(tr.dataset.ri)];
        showContextMenu(e.clientX, e.clientY, [
          { label: '查看详情', onClick: () => setDrawerOpen(true, rec) },
          { label: '编辑试验…', onClick: () => { setDrawerOpen(true, rec); drawerEditing = true; renderDrawerBody(0); } },
          '-',
          { label: '移入回收站…', danger: true, onClick: () => pushToast('已将 ' + rec.vin + ' 移入回收站') },
        ]);
      });

      // FL-002 1:1 Direct <col> Resize
      host.querySelectorAll('.tdm-col-resizer').forEach((h) => {
        h.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId);
          const ci = Number(h.dataset.ci), sx = e.clientX, sw = colWidths[ci];
          const cols = tbl.querySelectorAll('col');
          const mv = (ev) => {
            colWidths[ci] = Math.max(80, Math.min(460, Math.round(sw + ev.clientX - sx)));
            cols[ci].style.width = colWidths[ci] + 'px';
            tbl.style.width = colWidths.reduce((a, b) => a + b, 0) + 'px';
          };
          const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); };
          h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
        });
      });

      host.querySelectorAll('.js-f-scale').forEach((b) => b.addEventListener('click', () => { rowScale = Number(b.dataset.n); records = Lab.generateRecords(rowScale); renderProjectSection(); }));
      const newBtn = host.querySelector('.js-f-newrec');
      attachMicroSpring(newBtn, 'btn');
      newBtn.addEventListener('click', () => {
        records.unshift({ id: 'rec-' + Date.now(), vin: 'LVSNEW20261217', vehicleModel: 'STLA-M AWD', name: '新登记低温能耗试验 #' + (records.length + 1), testDate: '2026-12-17', executor: '张伟', battery: '98kWh NMC811', validity: 'pending', files: 0, comment: '刚刚创建' });
        renderProjectSection();
        pushToast('✓ 已登记新试验记录');
      });
    } else {
      // Files section with animated glass selection bar & drop zone
      host.innerHTML = `
        <div class="tdm-card" style="padding:0;display:grid;grid-template-columns:200px minmax(0,1fr);overflow:hidden;min-height:380px;position:relative;">
          <aside style="background:var(--pane-bg);border-right:1px solid var(--divider);padding:14px 10px;display:flex;flex-direction:column;gap:4px;">
            ${Lab.DEMO_FOLDERS.map((f) => `<button type="button" class="js-ff-node" data-fid="${f.id}" style="border:0;border-radius:8px;padding:7px 10px;text-align:left;font-size:13px;background:${f.id === activeFolder ? 'var(--selected)' : 'transparent'};color:${f.id === activeFolder ? 'var(--brand)' : 'var(--text)'};font-weight:${f.id === activeFolder ? '600' : '400'};">${f.name}</button>`).join('')}
          </aside>
          <div style="padding:18px;display:flex;flex-direction:column;gap:10px;position:relative;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>INCA_MDF4_高速采集</strong>
              <button type="button" class="tdm-btn tdm-btn-primary js-ff-drop" style="height:32px;padding:0 12px;font-size:12.5px;">模拟拖入上传</button>
            </div>
            ${Lab.DEMO_FILES.map((f) => `
              <label style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;background:${selectedFiles.has(f.id) ? '#e6effc' : '#fff'};border:1px solid ${selectedFiles.has(f.id) ? '#9cb9ea' : 'var(--divider)'};cursor:pointer;">
                <input type="checkbox" class="js-ff-cb" data-fid="${f.id}" ${selectedFiles.has(f.id) ? 'checked' : ''} style="accent-color:var(--brand);" />
                <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;">${f.name}</span>
                <span style="font-size:12px;color:var(--muted);">${f.size}</span>
              </label>
            `).join('')}
            <div class="js-ff-sbar tdm-glass-l2" style="position:absolute;left:50%;bottom:16px;transform:translate(-50%,${selectedFiles.size ? 0 : 14}px) scale(${selectedFiles.size ? 1 : 0.96});opacity:${selectedFiles.size ? 1 : 0};pointer-events:${selectedFiles.size ? 'auto' : 'none'};transition:${isFinal() ? 'transform 220ms cubic-bezier(0.22,1,0.36,1),opacity 160ms ease' : 'none'};display:flex;align-items:center;gap:12px;padding:8px 16px;border-radius:14px;">
              <strong style="font-size:13px;">已选 ${selectedFiles.size} 项</strong>
              <button type="button" class="tdm-btn tdm-btn-primary js-ff-dl" style="height:30px;padding:0 12px;font-size:12px;">下载 ZIP</button>
              <button type="button" class="tdm-btn js-ff-clr" style="height:30px;padding:0 10px;font-size:12px;">取消选择</button>
            </div>
          </div>
        </div>
      `;
      host.querySelectorAll('.js-ff-node').forEach((b) => b.addEventListener('click', () => { activeFolder = b.dataset.fid; selectedFiles.clear(); renderProjectSection(); }));
      host.querySelectorAll('.js-ff-cb').forEach((cb) => cb.addEventListener('change', () => { if (cb.checked) selectedFiles.add(cb.dataset.fid); else selectedFiles.delete(cb.dataset.fid); renderProjectSection(); }));
      host.querySelector('.js-ff-clr').addEventListener('click', () => { selectedFiles.clear(); renderProjectSection(); });
      host.querySelector('.js-ff-dl').addEventListener('click', () => pushToast(`开始打包下载 ${selectedFiles.size} 项文件`));
      host.querySelector('.js-ff-drop').addEventListener('click', () => pushToast('✓ 已上传 20261217_ColdStart_Batch.mf4 (120 MB)'));
    }
  }

  function runGuidedWorkflow(wfId) {
    if (wfId === 'wf-1') {
      navigateTo('project', projects[0]); section = 'ledger'; renderPageContent();
      Lab.scaledTimeout(() => { setDrawerOpen(true, records[0]); }, 350);
      Lab.scaledTimeout(() => { drawerTab = 1; renderDrawerBody(1); }, 850);
      Lab.scaledTimeout(() => { drawerEditing = true; renderDrawerBody(0); }, 1350);
      Lab.scaledTimeout(() => { drawerEditing = false; renderDrawerBody(0); pushToast('✓ 流程一：编辑并保存完成'); }, 1900);
    } else if (wfId === 'wf-2') {
      navigateTo('project', projects[1]); section = 'files'; renderPageContent();
      Lab.scaledTimeout(() => { selectedFiles.add('file-1'); selectedFiles.add('file-2'); renderProjectSection(); }, 450);
      Lab.scaledTimeout(() => { pushToast('✓ 流程二：多选与拖入上传完成'); }, 1050);
    } else if (wfId === 'wf-3') {
      const moved = projects.splice(2, 1)[0]; projects.unshift(moved); renderSidebarList();
      Lab.scaledTimeout(() => navigateTo('project', projects[0]), 400);
      Lab.scaledTimeout(() => document.querySelector('.js-f-sbtog').click(), 900);
      Lab.scaledTimeout(() => setDrawerOpen(true, records[1]), 1400);
    } else if (wfId === 'wf-4') {
      openSettingsModal();
    }
  }

  function setMode(next) {
    mode = next;
    document.querySelectorAll('[data-fmode]').forEach((b) => b.classList.toggle('active', b.dataset.fmode === mode));
    const badge = document.getElementById('final-mode-badge');
    badge.textContent = isFinal() ? 'Final Selected Version (15C + 5B)' : '当前正式版基准 (A)';
    badge.classList.toggle('baseline', !isFinal());
    buildApp();
    pushToast(isFinal() ? '已切换至：最终选定组合 (15C + 5B)' : '已切换至：当前正式版基准 (A)');
  }

  function init() {
    document.querySelectorAll('[data-fmode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.fmode)));
    document.querySelectorAll('[data-run-wf]').forEach((b) => b.addEventListener('click', () => runGuidedWorkflow(b.dataset.runWf)));
    document.getElementById('f-speed').addEventListener('change', (e) => { Lab.timeScale = Number(e.target.value); pushToast(`播放速度：${Lab.timeScale}x`); });
    document.getElementById('f-btn-interrupt').addEventListener('click', () => {
      if (route !== 'project') navigateTo('project', projects[0]);
      setDrawerOpen(true, records[0]);
      Lab.scaledTimeout(() => setDrawerOpen(false), 115);
      Lab.scaledTimeout(() => setDrawerOpen(true, records[2]), 205);
      Lab.scaledTimeout(() => { drawerTab = 1; renderDrawerBody(1); }, 420);
      Lab.scaledTimeout(() => { drawerTab = 2; renderDrawerBody(1); }, 520);
    });

    const togglePure = (val) => {
      pure = typeof val === 'boolean' ? val : !pure;
      document.getElementById('final-root').classList.toggle('pure', pure);
      document.getElementById('f-exit-pure').hidden = !pure;
    };
    document.getElementById('f-btn-pure').addEventListener('click', () => togglePure(true));
    document.getElementById('f-exit-pure').addEventListener('click', () => togglePure(false));

    const hud = document.getElementById('perf-hud');
    const toggleHud = () => {
      const show = hud.hidden;
      hud.hidden = !show;
      document.getElementById('f-btn-hud').classList.toggle('active', show);
      if (show) Lab.perfHUD.start(); else Lab.perfHUD.stop();
    };
    document.getElementById('f-btn-hud').addEventListener('click', toggleHud);
    document.getElementById('f-perf-close').addEventListener('click', toggleHud);
    document.getElementById('f-perf-reset').addEventListener('click', () => Lab.perfHUD.reset());

    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key.toLowerCase() === 'f') togglePure();
      else if (e.key === 'Escape') {
        if (drawerOpen) setDrawerOpen(false);
        else if (pure) togglePure(false);
      }
      else if (e.key.toLowerCase() === 'b') setMode(isFinal() ? 'baseline' : 'final');
      else if (e.key.toLowerCase() === 'p') toggleHud();
    });

    buildApp();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
