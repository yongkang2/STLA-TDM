(function (global) {
  'use strict';

  const Lab = (global.FluidityLab = global.FluidityLab || {});
  Lab.ScenarioRenderers = Lab.ScenarioRenderers || {};

  function getEffectiveParams(flId, variant) {
    const item = Lab.FL_ITEMS.find((x) => x.id === flId);
    if (!item) return {};
    if (variant === 'custom') return Lab.DecisionStore.getCustomParams(flId);
    return { ...(item.variants[variant] || item.variants.B || item.variants.A) };
  }

  function makeCompareWrapper(container, renderSingle) {
    const grid = document.createElement('div');
    grid.className = 'compare-grid';
    const handles = [];
    const meta = [
      { v: 'A', title: 'A · 当前正式版', sub: 'Current Baseline' },
      { v: 'B', title: 'B · 综合推荐', sub: 'Apple Recommended' },
      { v: 'C', title: 'C · 极致体验', sub: 'Apple Ultimate' },
    ];
    for (const m of meta) {
      const col = document.createElement('div');
      col.className = 'compare-col';
      col.innerHTML = `<div class="compare-col-head"><strong>${m.title}</strong><span>${m.sub}</span></div><div class="compare-body"></div>`;
      grid.appendChild(col);
      handles.push(renderSingle(col.querySelector('.compare-body'), m.v, true));
    }
    container.appendChild(grid);
    return {
      replay: () => handles.forEach((h) => h && h.replay && h.replay()),
      interrupt: () => handles.forEach((h) => h && h.interrupt && h.interrupt()),
      reset: () => handles.forEach((h) => h && h.reset && h.reset()),
      destroy: () => handles.forEach((h) => h && h.destroy && h.destroy()),
    };
  }

  /* =========================================================================
   * SCENARIO 01: 全局按钮与微交互 (FL-009)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-01'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const p = getEffectiveParams('FL-009', variant);
      const wrap = document.createElement('div');
      wrap.className = 'tdm-card';
      wrap.style.display = 'grid';
      wrap.style.gap = compact ? '12px' : '18px';
      wrap.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <strong style="font-size:14px;">${p.label || variant}</strong>
          <span style="font-size:12px;color:var(--muted);">按下 ${p.pressMs}ms · 松手 ${p.releaseMs}ms · 过冲 Y2=${p.overshoot}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <button type="button" class="tdm-btn tdm-btn-primary js-micro-btn" data-kind="btn">登记试验</button>
          <button type="button" class="tdm-btn js-micro-btn" data-kind="btn">编辑项目</button>
          <button type="button" class="tdm-btn tdm-btn-danger js-micro-btn" data-kind="btn">移入回收站</button>
          <button type="button" class="tdm-btn tdm-btn-primary js-submit-btn" style="min-width:118px;">保存修改</button>
          <button type="button" class="tdm-btn js-copy-btn" style="min-width:102px;">复制 VIN</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--pane-bg);border:1px solid var(--divider);">
          <span style="font-size:12px;color:var(--muted);margin-right:4px;">工具栏图标按钮：</span>
          <button type="button" class="tdm-btn-icon js-micro-btn" data-kind="icon" title="折叠侧边栏"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/></svg></button>
          <button type="button" class="tdm-btn-icon js-micro-btn" data-kind="icon" title="上传原始文件"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M12 16V4m-5 5 5-5 5 5M4 20h16"/></svg></button>
          <button type="button" class="tdm-btn-icon js-micro-btn" data-kind="icon" title="下载选中项"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M12 4v12m-5-5 5 5 5-5M4 20h16"/></svg></button>
          <button type="button" class="tdm-btn-icon js-micro-btn" data-kind="icon" title="更多操作"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
          <span style="font-size:12px;color:var(--muted);margin-left:auto;">试着按住不放并移出取消、或快速连点</span>
        </div>
        <div class="js-micro-log" style="font-size:12px;color:var(--muted);min-height:18px;">状态：就绪（按住任意按钮感受 pointerdown 第一帧反馈）</div>
      `;
      host.appendChild(wrap);

      const log = wrap.querySelector('.js-micro-log');
      const springs = [];

      wrap.querySelectorAll('.js-micro-btn').forEach((btn) => {
        const isIcon = btn.dataset.kind === 'icon';
        const targetScale = isIcon ? p.iconScale : p.btnScale;
        const spr = p.springMicro ? new Lab.Spring1D(1, { response: 0.16, dampingRatio: 0.92, precision: 0.0005 }) : null;
        if (spr) {
          spr.onUpdate((v) => { btn.style.transform = `scale(${v.toFixed(4)})`; });
          springs.push(spr);
        }
        const press = () => {
          log.textContent = `PointerDown 即时触发 → scale(${targetScale})`;
          if (spr) {
            spr.configure({ response: Math.max(0.06, p.pressMs / 1000), dampingRatio: 1.0 }).setTarget(targetScale);
          } else {
            btn.style.transition = `transform ${Lab.scaledMs(p.pressMs)}ms cubic-bezier(0.2, 0, 0, 1), background-color 80ms ease`;
            btn.style.transform = `scale(${targetScale})`;
          }
        };
        const release = (reason) => {
          log.textContent = `${reason} → 回弹至 scale(1)`;
          if (spr) {
            spr.configure({ response: Math.max(0.10, p.releaseMs / 1000), dampingRatio: 0.92 }).setTarget(1);
          } else {
            const ease = p.overshoot > 1.02 ? `cubic-bezier(0.22, ${p.overshoot}, 0.32, 1)` : 'cubic-bezier(0.22, 1, 0.36, 1)';
            btn.style.transition = `transform ${Lab.scaledMs(p.releaseMs)}ms ${ease}, background-color 110ms ease`;
            btn.style.transform = 'scale(1)';
          }
        };
        btn.addEventListener('pointerdown', press);
        btn.addEventListener('pointerup', () => release('Release 点击完成'));
        btn.addEventListener('pointerleave', () => { if (btn.style.transform && btn.style.transform !== 'scale(1)') release('移出取消'); });
        btn.addEventListener('pointercancel', () => release('取消'));
      });

      const submitBtn = wrap.querySelector('.js-submit-btn');
      let submitTimer = 0;
      const runSubmit = () => {
        clearTimeout(submitTimer);
        submitBtn.disabled = true;
        submitBtn.style.opacity = '0.6';
        submitBtn.textContent = '保存中…';
        submitTimer = Lab.scaledTimeout(() => {
          submitBtn.style.opacity = '1';
          submitBtn.style.background = 'var(--success)';
          submitBtn.style.borderColor = 'var(--success)';
          submitBtn.textContent = '✓ 已保存';
          submitTimer = Lab.scaledTimeout(() => {
            submitBtn.disabled = false;
            submitBtn.style.background = '';
            submitBtn.style.borderColor = '';
            submitBtn.textContent = '保存修改';
          }, 1200);
        }, 550);
      };
      submitBtn.addEventListener('click', runSubmit);

      const copyBtn = wrap.querySelector('.js-copy-btn');
      let copyTimer = 0;
      copyBtn.addEventListener('click', () => {
        clearTimeout(copyTimer);
        copyBtn.textContent = '✓ 已复制';
        copyBtn.style.color = 'var(--success)';
        copyTimer = Lab.scaledTimeout(() => { copyBtn.textContent = '复制 VIN'; copyBtn.style.color = ''; }, 1100);
      });

      return {
        replay() {
          const first = wrap.querySelector('.js-micro-btn');
          first.dispatchEvent(new PointerEvent('pointerdown'));
          Lab.scaledTimeout(() => first.dispatchEvent(new PointerEvent('pointerup')), 130);
        },
        interrupt() {
          const btns = wrap.querySelectorAll('.js-micro-btn');
          let i = 0;
          const step = () => {
            if (i >= 6) return;
            const b = btns[i % btns.length];
            b.dispatchEvent(new PointerEvent('pointerdown'));
            Lab.scaledTimeout(() => b.dispatchEvent(new PointerEvent('pointerup')), 60);
            i++;
            Lab.scaledTimeout(step, 90);
          };
          step();
        },
        reset() { clearTimeout(submitTimer); clearTimeout(copyTimer); submitBtn.disabled = false; submitBtn.textContent = '保存修改'; submitBtn.style.background = ''; },
        destroy() { clearTimeout(submitTimer); clearTimeout(copyTimer); springs.forEach((s) => s.stop()); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 02: 侧边栏折叠、调宽、高亮与项目 1:1 拖拽排序 (FL-004, FL-002, FL-010)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-02'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pNav = getEffectiveParams('FL-004', variant);
      const pDrag = getEffectiveParams('FL-010', variant);
      const pResize = getEffectiveParams('FL-002', variant);

      let projects = Lab.DEMO_PROJECTS.slice(0, 5).map((x) => ({ ...x }));
      let activeId = projects[0].id;
      let collapsed = false;
      let sbWidth = compact ? 196 : 238;
      let layoutCounter = 0;

      const shell = document.createElement('div');
      shell.className = 'mini-workspace';
      if (compact) shell.style.height = '440px';
      shell.style.setProperty('--sb-w', sbWidth + 'px');

      shell.innerHTML = `
        <aside class="mini-sidebar tdm-glass-l2">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px 8px;">
            <span class="mini-brand-glyph js-sb-brand"></span>
            <button type="button" class="tdm-btn-icon js-sb-toggle" title="展开/收起侧边栏">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/></svg>
            </button>
          </div>
          <div class="js-nav-area" style="position:relative;flex:1;display:flex;flex-direction:column;gap:4px;overflow:hidden;">
            <div class="js-nav-hl" style="position:absolute;left:0;top:0;right:0;height:38px;border-radius:10px;background:linear-gradient(110deg,#ffffffeb,#f8fbffba);box-shadow:inset 0 1px #fff,0 1px 3px #12356419,0 4px 12px -5px #28467726;pointer-events:none;z-index:0;"></div>
            <button type="button" class="js-nav-item" data-id="overview" style="position:relative;z-index:1;display:flex;align-items:center;gap:9px;height:38px;padding:0 10px;border:0;border-radius:10px;background:transparent;text-align:left;font-size:13px;font-weight:600;color:var(--muted);">
              <svg style="width:16px;height:16px;flex:none;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/></svg>
              <span class="js-sb-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">概览</span>
            </button>
            <div style="font-size:11.5px;color:var(--muted);padding:6px 10px 2px;font-weight:600;" class="js-sb-label">项目列表（可按住上下拖拽排序）</div>
            <div class="js-proj-list" style="position:relative;display:flex;flex-direction:column;gap:2px;flex:1;overflow-y:auto;"></div>
          </div>
          <div class="js-sb-resizer" title="左右拖动调整侧边栏宽度 (200~340px)" style="position:absolute;top:14px;bottom:14px;right:-5px;width:10px;cursor:ew-resize;border-radius:6px;"></div>
        </aside>
        <div class="mini-main">
          <div class="mini-topbar tdm-glass-l2">
            <div style="font-size:13px;color:var(--muted);">STLA-TDM / <strong class="js-crumb" style="color:var(--text);">${projects[0].name}</strong></div>
            <span class="js-sb-metrics" style="font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums;">宽度 ${sbWidth}px · 策略: ${variant}</span>
          </div>
          <div class="tdm-card" style="flex:1;display:flex;flex-direction:column;gap:10px;">
            <strong style="font-size:15px;" class="js-stage-title">${projects[0].name}</strong>
            <p style="margin:0;font-size:13px;color:var(--muted);" class="js-stage-desc">${projects[0].desc}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
              <button type="button" class="tdm-btn js-btn-rapid-switch">模拟快速连切 5 个项目</button>
              <button type="button" class="tdm-btn js-btn-rapid-collapse">模拟快速连点折叠×4</button>
            </div>
            <div style="margin-top:auto;padding:10px 12px;border-radius:10px;background:var(--pane-bg);font-size:12px;color:var(--muted);">
              ${variant === 'A' ? 'A (当前)：折叠过渡布局宽度；高亮带 1.3 过冲；拖拽仅显示 2px 蓝线、邻项不让位。'
                : variant === 'B' ? 'B (推荐)：临界阻尼高亮滑行（无过冲）；rAF 调宽零重渲染；Pointer 1:1 拖拽 + 邻项实时弹簧让位。'
                : 'C (极致)：速度继承弹簧 + 侧边栏边界橡胶阻力回弹 + 拖拽拾起浮影与释放动量落槽。'}
            </div>
          </div>
        </div>
      `;
      host.appendChild(shell);

      const sidebar = shell.querySelector('.mini-sidebar');
      const navArea = shell.querySelector('.js-nav-area');
      const hl = shell.querySelector('.js-nav-hl');
      const listEl = shell.querySelector('.js-proj-list');
      const metricsEl = shell.querySelector('.js-sb-metrics');

      const hlSpring = new Lab.Spring1D(0, { response: pNav.response || 0.22, dampingRatio: pNav.dampingRatio || 1.0, precision: 0.05 });
      hlSpring.onUpdate((y) => { hl.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`; });

      const sbSpring = new Lab.Spring1D(sbWidth, { response: pNav.response || 0.24, dampingRatio: pNav.dampingRatio || 1.0, precision: 0.2 });
      sbSpring.onUpdate((w) => {
        sidebar.style.width = w.toFixed(1) + 'px';
        metricsEl.textContent = `宽度 ${Math.round(w)}px · 策略: ${variant}`;
      });

      function updateHighlight(immediate) {
        const activeBtn = navArea.querySelector(`[data-id="${activeId}"]`);
        if (!activeBtn) return;
        navArea.querySelectorAll('[data-id]').forEach((el) => {
          el.style.color = el.dataset.id === activeId ? 'var(--brand)' : 'var(--muted)';
          el.style.fontWeight = el.dataset.id === activeId ? '650' : '500';
        });
        const targetY = activeBtn.getBoundingClientRect().top - navArea.getBoundingClientRect().top;
        if (immediate) {
          hlSpring.setImmediate(targetY);
        } else if (variant === 'A') {
          hl.style.transition = `transform ${Lab.scaledMs(200)}ms cubic-bezier(.34, 1.3, .5, 1)`;
          hl.style.transform = `translate3d(0, ${targetY.toFixed(2)}px, 0)`;
        } else {
          hl.style.transition = 'none';
          hlSpring.configure({ response: pNav.response || 0.22, dampingRatio: pNav.dampingRatio || 1.0 }).setTarget(targetY);
        }
      }

      function selectItem(id) {
        activeId = id;
        const proj = projects.find((x) => x.id === id);
        shell.querySelector('.js-crumb').textContent = proj ? proj.name : '概览';
        shell.querySelector('.js-stage-title').textContent = proj ? proj.name : '工作区概览';
        shell.querySelector('.js-stage-desc').textContent = proj ? proj.desc : '全部标定项目日历与动态汇总';
        updateHighlight(false);
      }

      function renderProjects() {
        listEl.innerHTML = '';
        projects.forEach((proj, idx) => {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'js-proj-row';
          row.dataset.id = proj.id;
          row.dataset.index = String(idx);
          row.style.cssText = 'position:relative;z-index:1;display:flex;align-items:center;gap:8px;height:38px;padding:0 10px;border:0;border-radius:10px;background:transparent;text-align:left;font-size:13px;cursor:grab;user-select:none;touch-action:none;';
          row.innerHTML = `
            <svg style="width:15px;height:15px;flex:none;color:var(--brand);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><path d="M3 7h6l2 2h10v10H3z"/></svg>
            <span class="js-sb-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${proj.name}</span>
          `;
          listEl.appendChild(row);

          // Pointer-based reordering (A reproduces 2px static line + jump; B/C do 1:1 follow + spring neighbor displacement)
          row.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || collapsed) return;
            const startY = e.clientY;
            let dragging = false;
            let currentIdx = idx;
            const rowH = 40;
            let dropLine = null;
            let lastY = e.clientY, lastT = performance.now(), velY = 0;

            const onMove = (ev) => {
              const dy = ev.clientY - startY;
              if (!dragging && Math.abs(dy) < 6) return;
              if (!dragging) {
                dragging = true;
                row.setPointerCapture(ev.pointerId);
                if (variant === 'A') {
                  row.style.opacity = '0.3';
                  dropLine = document.createElement('div');
                  dropLine.style.cssText = 'position:absolute;left:8px;right:8px;height:2px;background:var(--brand);pointer-events:none;z-index:10;';
                  listEl.appendChild(dropLine);
                } else {
                  row.style.zIndex = '20';
                  row.style.background = 'rgba(255,255,255,0.92)';
                  row.style.boxShadow = variant === 'C' ? '0 10px 26px rgba(24,46,80,0.20)' : '0 6px 16px rgba(24,46,80,0.14)';
                }
              }
              const now = performance.now();
              const dt = Math.max(0.004, (now - lastT) / 1000);
              velY = 0.6 * velY + 0.4 * ((ev.clientY - lastY) / dt);
              lastY = ev.clientY; lastT = now;

              const targetIdx = Math.max(0, Math.min(projects.length - 1, idx + Math.round(dy / rowH)));
              currentIdx = targetIdx;

              if (variant === 'A') {
                dropLine.style.top = (targetIdx * rowH) + 'px';
              } else {
                const scale = pDrag.liftScale || 1.015;
                row.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0) scale(${scale})`;
                listEl.querySelectorAll('.js-proj-row').forEach((other, j) => {
                  if (j === idx) return;
                  let shift = 0;
                  if (idx < targetIdx && j > idx && j <= targetIdx) shift = -rowH;
                  else if (idx > targetIdx && j >= targetIdx && j < idx) shift = rowH;
                  other.style.transition = `transform ${Lab.scaledMs((pDrag.response || 0.18) * 1000)}ms cubic-bezier(0.22, 1, 0.36, 1)`;
                  other.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
                });
              }
            };

            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              if (!dragging) {
                selectItem(proj.id);
                return;
              }
              if (dropLine) dropLine.remove();
              const moved = projects.splice(idx, 1)[0];
              projects.splice(currentIdx, 0, moved);
              renderProjects();
              updateHighlight(false);
              if (variant === 'C') {
                const landed = listEl.querySelector(`[data-id="${moved.id}"]`);
                if (landed) {
                  const settleSpr = new Lab.Spring1D(Math.max(-18, Math.min(18, velY * 0.015)), { response: 0.22, dampingRatio: pDrag.dampingRatio || 0.88, precision: 0.1 });
                  settleSpr.onUpdate((v) => { landed.style.transform = `translate3d(0, ${v.toFixed(1)}px, 0)`; });
                  settleSpr.setTarget(0);
                }
              }
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          });
        });
        updateHighlight(true);
      }

      shell.querySelector('[data-id="overview"]').addEventListener('click', () => selectItem('overview'));

      function toggleCollapse() {
        collapsed = !collapsed;
        const targetW = collapsed ? 60 : sbWidth;
        shell.querySelectorAll('.js-sb-label, .js-sb-brand').forEach((el) => {
          el.style.transition = collapsed ? 'opacity 65ms ease' : 'opacity 120ms ease 70ms';
          el.style.opacity = collapsed ? '0' : '1';
          el.style.pointerEvents = collapsed ? 'none' : '';
        });
        if (variant === 'A') {
          sidebar.style.transition = `width ${Lab.scaledMs(220)}ms cubic-bezier(.22,.72,.2,1)`;
          sidebar.style.width = targetW + 'px';
          metricsEl.textContent = `宽度 ${targetW}px · 策略: A (布局过渡)`;
        } else {
          sidebar.style.transition = 'none';
          sbSpring.configure({ response: pNav.response || 0.24, dampingRatio: pNav.dampingRatio || 1.0 }).setTarget(targetW);
        }
      }
      shell.querySelector('.js-sb-toggle').addEventListener('click', toggleCollapse);

      // Drag resize handle
      const resizer = shell.querySelector('.js-sb-resizer');
      resizer.addEventListener('pointerdown', (e) => {
        if (collapsed) return;
        e.preventDefault();
        resizer.setPointerCapture(e.pointerId);
        const startX = e.clientX;
        const startW = sbWidth;
        let rafId = 0;
        let latestW = startW;

        const onMove = (ev) => {
          const raw = startW + (ev.clientX - startX);
          let next = raw;
          if (raw < 180) next = variant === 'C' ? 180 - Lab.rubberband(180 - raw, 80, pResize.rubberband || 0.55) : 180;
          if (raw > 330) next = variant === 'C' ? 330 + Lab.rubberband(raw - 330, 80, pResize.rubberband || 0.55) : 330;
          latestW = next;
          if (variant === 'A') {
            // Simulate A's synchronous layout thrash during resize
            layoutCounter++;
            sidebar.style.transition = 'none';
            sidebar.style.width = Math.round(next) + 'px';
            void sidebar.offsetWidth;
            metricsEl.textContent = `宽度 ${Math.round(next)}px · 同步回流 #${layoutCounter}`;
          } else if (!rafId) {
            rafId = requestAnimationFrame(() => {
              rafId = 0;
              sidebar.style.transition = 'none';
              sidebar.style.width = latestW.toFixed(1) + 'px';
              sbSpring.setImmediate(latestW);
              metricsEl.textContent = `宽度 ${Math.round(latestW)}px · rAF 直写`;
            });
          }
        };
        const onUp = () => {
          resizer.removeEventListener('pointermove', onMove);
          resizer.removeEventListener('pointerup', onUp);
          const clamped = Math.max(180, Math.min(330, latestW));
          sbWidth = clamped;
          if (variant === 'C' && Math.abs(latestW - clamped) > 0.5) {
            sbSpring.configure({ response: 0.20, dampingRatio: 0.92 }).setTarget(clamped);
          } else {
            sbSpring.setImmediate(clamped);
          }
        };
        resizer.addEventListener('pointermove', onMove);
        resizer.addEventListener('pointerup', onUp);
      });

      const rapidSwitch = () => {
        let i = 0;
        const step = () => {
          if (i >= projects.length) return;
          selectItem(projects[i].id);
          i++;
          Lab.scaledTimeout(step, 110);
        };
        step();
      };
      const rapidCollapse = () => {
        let i = 0;
        const step = () => {
          if (i >= 4) return;
          toggleCollapse();
          i++;
          Lab.scaledTimeout(step, 120);
        };
        step();
      };
      shell.querySelector('.js-btn-rapid-switch').addEventListener('click', rapidSwitch);
      shell.querySelector('.js-btn-rapid-collapse').addEventListener('click', rapidCollapse);

      renderProjects();
      requestAnimationFrame(() => updateHighlight(true));

      return {
        replay: rapidSwitch,
        interrupt: rapidCollapse,
        reset() { collapsed = false; sbWidth = compact ? 196 : 238; sbSpring.setImmediate(sbWidth); selectItem(projects[0].id); },
        destroy() { hlSpring.stop(); sbSpring.stop(); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 03: 顶部导航与工具栏 + Tooltip 温热悬停 (FL-003, FL-007)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-03'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pTip = getEffectiveParams('FL-003', variant);
      const pGlass = getEffectiveParams('FL-007', variant);

      const box = document.createElement('div');
      box.style.cssText = 'position:relative;height:' + (compact ? '340px' : '420px') + ';border-radius:16px;overflow:hidden;border:1px solid #cad7e8;background:linear-gradient(135deg,#c9def6 0%,#edf3fb 45%,#d5ebf0 100%);';
      box.innerHTML = `
        <header class="js-tb" style="position:absolute;top:12px;left:16px;right:16px;height:50px;padding:0 18px;border-radius:21px;display:flex;align-items:center;justify-content:space-between;gap:12px;z-index:10;transition:background-color 160ms ease,box-shadow 160ms ease;">
          <nav style="display:flex;align-items:center;gap:10px;font-size:13px;min-width:0;">
            <span style="color:var(--muted);">STLA-TDM</span>
            <span style="color:var(--muted);">/</span>
            <strong class="js-tb-crumb" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">STLA-Medium 冬季标定</strong>
          </nav>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="tdm-btn-icon js-tb-tip" data-tip="刷新台账 (F5)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.34-5.66L20 9m0-5v5h-5"/></svg></button>
            <button type="button" class="tdm-btn-icon js-tb-tip" data-tip="导出试验数据包"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M12 4v12m-5-5 5 5 5-5M4 20h16"/></svg></button>
            <button type="button" class="tdm-btn-icon js-tb-tip" data-tip="切换界面语言 (EN)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></button>
            <button type="button" class="tdm-btn-icon js-tb-tip" data-tip="系统设置"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/></svg></button>
          </div>
        </header>
        <div class="js-tip-pop" style="position:absolute;z-index:30;padding:5px 9px;border-radius:7px;background:#1c2940;color:#fff;font-size:12px;pointer-events:none;opacity:0;white-space:nowrap;"></div>
        <div class="js-tb-scroll" style="height:100%;overflow-y:auto;padding:78px 18px 20px;">
          <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
            <button type="button" class="tdm-btn js-crumb-btn" data-name="STLA-Medium 冬季标定">切面包屑 A</button>
            <button type="button" class="tdm-btn js-crumb-btn" data-name="STLA-Large 800V 充放电">切面包屑 B</button>
            <button type="button" class="tdm-btn js-crumb-btn" data-name="团队管理 / 成员与设备">切面包屑 C</button>
          </div>
          <p style="margin:0 0 12px;font-size:12.5px;color:var(--muted);">向下滚动下方丰富内容观察顶部玻璃材质变化；快速左右扫过右上角 4 个图标体验 Tooltip（A=0ms乱闪 vs B/C=350ms意图+温热连续）。</p>
          <div style="display:grid;gap:10px;">
            ${Lab.DEMO_PROJECTS.map((pr, i) => `
              <div class="tdm-card" style="padding:14px 16px;background:${i % 2 === 0 ? '#ffffff' : 'linear-gradient(90deg,#edf4ff,#ffffff)'};">
                <strong style="color:var(--brand);">${pr.name}</strong>
                <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">${pr.desc} · ${pr.records} 条试验登记 · ${pr.files} 份标定原文件</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      host.appendChild(box);

      const tb = box.querySelector('.js-tb');
      const scroller = box.querySelector('.js-tb-scroll');
      const tipPop = box.querySelector('.js-tip-pop');
      const crumb = box.querySelector('.js-tb-crumb');

      function applyGlass(scrolled) {
        const alpha = scrolled ? pGlass.scrolledAlpha : pGlass.tintAlpha;
        tb.style.background = `rgba(246, 250, 255, ${alpha})`;
        tb.style.backdropFilter = `blur(${pGlass.blur}px) saturate(${pGlass.saturate}%)`;
        tb.style.boxShadow = `inset 0 0 0 1px rgba(255,255,255,${pGlass.highlightAlpha}), inset 0 0 0 1px #506f8c19, ${scrolled ? '0 6px 24px -8px rgba(24,46,80,0.22)' : '0 2px 6px rgba(24,46,80,0.08)'}`;
      }
      applyGlass(false);

      scroller.addEventListener('scroll', () => applyGlass(scroller.scrollTop > 14), { passive: true });

      let tipTimer = 0, warmUntil = 0;
      box.querySelectorAll('.js-tb-tip').forEach((btn) => {
        btn.addEventListener('pointerenter', () => {
          clearTimeout(tipTimer);
          const delay = performance.now() < warmUntil ? pTip.warmupDelay : pTip.enterDelay;
          const show = () => {
            const bRect = btn.getBoundingClientRect();
            const boxRect = box.getBoundingClientRect();
            tipPop.textContent = btn.dataset.tip;
            const left = Math.min(boxRect.width - 135, Math.max(10, bRect.left - boxRect.left - 30));
            const top = bRect.bottom - boxRect.top + 8;
            if (pTip.duration <= 0) {
              tipPop.style.transition = 'none';
              tipPop.style.left = left + 'px';
              tipPop.style.top = top + 'px';
              tipPop.style.transform = 'none';
              tipPop.style.opacity = '1';
            } else {
              tipPop.style.transition = `opacity ${Lab.scaledMs(pTip.duration)}ms ease-out, transform ${Lab.scaledMs(pTip.duration)}ms cubic-bezier(0.22,1,0.36,1), left ${pTip.springFollow ? '140ms cubic-bezier(0.22,1,0.36,1)' : '0ms'}`;
              tipPop.style.left = left + 'px';
              tipPop.style.top = top + 'px';
              tipPop.style.transform = 'translateY(0)';
              tipPop.style.opacity = '1';
            }
            warmUntil = performance.now() + 450;
          };
          if (delay <= 0) show();
          else tipTimer = Lab.scaledTimeout(show, delay);
        });
        btn.addEventListener('pointerleave', () => {
          clearTimeout(tipTimer);
          tipPop.style.opacity = '0';
          if (pTip.translation) tipPop.style.transform = `translateY(-${pTip.translation}px)`;
        });
      });

      box.querySelectorAll('.js-crumb-btn').forEach((b) => {
        b.addEventListener('click', () => {
          crumb.textContent = b.dataset.name;
          if (variant !== 'A') {
            crumb.animate([{ opacity: 0.25, transform: 'translateX(6px)' }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(140), easing: 'cubic-bezier(0.22,1,0.36,1)' });
          }
        });
      });

      return {
        replay() {
          scroller.scrollTo({ top: scroller.scrollTop > 10 ? 0 : 220, behavior: 'smooth' });
        },
        interrupt() {
          const btns = box.querySelectorAll('.js-tb-tip');
          let i = 0;
          const sweep = () => {
            if (i >= btns.length) { btns[btns.length - 1].dispatchEvent(new PointerEvent('pointerleave')); return; }
            if (i > 0) btns[i - 1].dispatchEvent(new PointerEvent('pointerleave'));
            btns[i].dispatchEvent(new PointerEvent('pointerenter'));
            i++;
            Lab.scaledTimeout(sweep, 160);
          };
          sweep();
        },
        reset() { clearTimeout(tipTimer); scroller.scrollTop = 0; applyGlass(false); tipPop.style.opacity = '0'; },
        destroy() { clearTimeout(tipTimer); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 04: 抽屉中途打断实验室 + 实时位移/速度示波器 + 内部 Tab (FL-005, FL-011)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-04'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pDrw = getEffectiveParams('FL-005', variant);
      const pTab = getEffectiveParams('FL-011', variant);
      const records = Lab.generateRecords(6);

      const wrap = document.createElement('div');
      wrap.style.display = 'grid';
      wrap.style.gap = '10px';

      const stage = document.createElement('div');
      stage.style.cssText = 'position:relative;height:' + (compact ? '360px' : '420px') + ';border-radius:16px;overflow:hidden;border:1px solid #cad7e8;background:#f2f5fa;';
      stage.innerHTML = `
        <div class="js-bg-layer" style="height:100%;padding:16px;display:flex;flex-direction:column;gap:10px;transform-origin:center center;will-change:transform;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <strong style="font-size:15px;">试验台账（点击任意行打开抽屉；关闭中尝试直接点下一行）</strong>
            <div style="display:flex;gap:6px;">
              <button type="button" class="tdm-btn js-btn-open">打开抽屉</button>
              <button type="button" class="tdm-btn js-btn-close">关闭</button>
              <button type="button" class="tdm-btn tdm-btn-primary js-btn-interrupt">中途反向打断测试</button>
            </div>
          </div>
          <div class="tdm-table-wrap" style="flex:1;">
            <table class="tdm-table">
              <thead><tr><th style="width:125px;">VIN</th><th>试验名称</th><th style="width:95px;">状态</th></tr></thead>
              <tbody>
                ${records.map((r, i) => `
                  <tr class="js-rec-row" data-idx="${i}" style="cursor:pointer;">
                    <td>${r.vin}</td>
                    <td style="color:var(--brand);font-weight:600;">${r.name}</td>
                    <td><span class="tdm-validity ${r.validity}">${r.validity === 'valid' ? '有效' : r.validity === 'pending' ? '待判定' : '无效'}</span></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="js-scrim" style="position:absolute;inset:0;background:var(--glass-scrim);opacity:0;pointer-events:none;z-index:10;"></div>
        <aside class="js-drawer tdm-glass-l2" style="position:absolute;top:0;right:0;bottom:0;width:${compact ? '82%' : '420px'};border-radius:18px 0 0 18px;padding:18px;display:flex;flex-direction:column;gap:12px;z-index:11;opacity:0;pointer-events:none;transform-origin:100% 50%;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
            <div>
              <div style="font-size:12px;color:var(--muted);">试验登记详情</div>
              <strong class="js-drw-title" style="font-size:18px;font-weight:670;">${records[0].name}</strong>
            </div>
            <button type="button" class="tdm-btn-icon js-drw-x" title="关闭抽屉">✕</button>
          </div>
          <div class="tdm-segmented js-drw-tabs" style="width:100%;">
            <div class="tdm-seg-thumb js-tab-thumb" style="width:calc(33.33% - 2px);"></div>
            <button type="button" class="tdm-seg-item active" data-t="0" style="flex:1;">详情</button>
            <button type="button" class="tdm-seg-item" data-t="1" style="flex:1;">原始文件 (4)</button>
            <button type="button" class="tdm-seg-item" data-t="2" style="flex:1;">修改历史</button>
          </div>
          <div class="js-drw-pane" style="flex:1;background:#fff;border-radius:12px;padding:14px;overflow-y:auto;font-size:13px;border:1px solid var(--panel-border);"></div>
        </aside>
      `;
      wrap.appendChild(stage);

      // Real-time Position & Velocity Oscilloscope
      const osc = document.createElement('div');
      osc.className = 'osc-wrap';
      osc.innerHTML = `
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span>实时运动示波器 · <span style="color:#60a5fa;">■ 位移 Progress</span>  <span style="color:#f472b6;">■ 瞬时速度 Velocity</span></span>
          <span class="js-osc-readout">pos: 0.00 · vel: 0.00</span>
        </div>
        <canvas width="520" height="100"></canvas>
      `;
      wrap.appendChild(osc);
      host.appendChild(wrap);

      const bgLayer = stage.querySelector('.js-bg-layer');
      const scrim = stage.querySelector('.js-scrim');
      const drawer = stage.querySelector('.js-drawer');
      const titleEl = stage.querySelector('.js-drw-title');
      const paneEl = stage.querySelector('.js-drw-pane');
      const tabThumb = stage.querySelector('.js-tab-thumb');
      const oscCanvas = osc.querySelector('canvas');
      const oscReadout = osc.querySelector('.js-osc-readout');

      let isOpen = false;
      let activeTab = 0;
      let activeRec = records[0];
      const history = [];

      function drawOsc(pos, vel) {
        history.push({ pos, vel });
        if (history.length > 160) history.shift();
        oscReadout.textContent = `pos: ${pos.toFixed(2)} · vel: ${vel.toFixed(2)}/s`;
        const g = oscCanvas.getContext('2d');
        const w = oscCanvas.width, h = oscCanvas.height;
        g.clearRect(0, 0, w, h);
        g.strokeStyle = 'rgba(148,163,184,0.2)';
        g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
        // Position (0..1)
        g.strokeStyle = '#60a5fa'; g.lineWidth = 2; g.beginPath();
        history.forEach((pt, i) => {
          const x = (i / 160) * w;
          const y = h - 10 - Math.max(-0.2, Math.min(1.2, pt.pos)) * (h - 20);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        });
        g.stroke();
        // Velocity (-8..+8)
        g.strokeStyle = '#f472b6'; g.lineWidth = 1.5; g.beginPath();
        history.forEach((pt, i) => {
          const x = (i / 160) * w;
          const y = h / 2 - Math.max(-1, Math.min(1, pt.vel / 8)) * (h / 2 - 8);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        });
        g.stroke();
      }

      function applyDrawerFrame(progress, vel) {
        const clamped = Math.max(0, Math.min(1.08, progress));
        const txPct = (1 - progress) * (pDrw.offsetPct || 32);
        const sc = (pDrw.scale || 0.985) + (1 - (pDrw.scale || 0.985)) * Math.min(1, progress);
        drawer.style.transform = `translate3d(${txPct.toFixed(2)}%, 0, 0) scale(${sc.toFixed(4)})`;
        drawer.style.opacity = Math.max(0, Math.min(1, clamped * 1.15)).toFixed(3);
        scrim.style.opacity = Math.max(0, Math.min(1, clamped)).toFixed(3);
        if (pDrw.bgDepth > 0) {
          const bgScale = 1 - pDrw.bgDepth * Math.max(0, Math.min(1, progress));
          bgLayer.style.transform = `scale(${bgScale.toFixed(4)})`;
        } else {
          bgLayer.style.transform = '';
        }
        drawOsc(progress, vel);
      }

      const spring = new Lab.Spring1D(0, { response: pDrw.response || 0.28, dampingRatio: pDrw.dampingRatio || 1.0, precision: 0.002 });
      const fixed = new Lab.FixedTween1D(0);
      spring.onUpdate(applyDrawerFrame);
      fixed.onUpdate(applyDrawerFrame);

      function renderPane(dir) {
        titleEl.textContent = activeRec.name;
        if (activeTab === 0) {
          paneEl.innerHTML = `<dl class="insp-kv"><dt>VIN</dt><dd>${activeRec.vin}</dd><dt>车型</dt><dd>${activeRec.vehicleModel}</dd><dt>日期</dt><dd>${activeRec.testDate}</dd><dt>执行人</dt><dd>${activeRec.executor}</dd><dt>电池配置</dt><dd>${activeRec.battery}</dd><dt>备注</dt><dd>${activeRec.comment}</dd></dl>`;
        } else if (activeTab === 1) {
          paneEl.innerHTML = Lab.DEMO_FILES.slice(0, 4).map((f) => `<div style="padding:7px 0;border-bottom:1px solid var(--divider);display:flex;justify-content:space-between;gap:8px;"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${f.name}</span><span style="color:var(--muted);flex:none;">${f.size}</span></div>`).join('');
        } else {
          paneEl.innerHTML = `<div style="display:grid;gap:8px;color:var(--muted);"><div><strong>今天 14:20</strong> 张伟 判定结果为「有效」</div><div><strong>今天 10:05</strong> 李敏 上传了原始 MF4 文件 (184.6 MB)</div><div><strong>昨天 16:40</strong> 张伟 创建试验登记记录</div></div>`;
        }
        if (pTab.contentShift > 0 && dir !== 0) {
          paneEl.animate([{ opacity: 0.2, transform: `translateX(${dir * pTab.contentShift}px)` }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(130), easing: 'cubic-bezier(0.22,1,0.36,1)' });
        } else {
          paneEl.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: Lab.scaledMs(100), easing: 'ease-out' });
        }
      }

      const tabSpring = new Lab.Spring1D(0, { response: pTab.response || 0.20, dampingRatio: pTab.dampingRatio || 1.0, precision: 0.002 });
      tabSpring.onUpdate((v) => { tabThumb.style.transform = `translate3d(${(v * 100).toFixed(2)}%, 0, 0)`; });

      function setTab(next) {
        const dir = next > activeTab ? 1 : next < activeTab ? -1 : 0;
        activeTab = next;
        stage.querySelectorAll('.js-drw-tabs .tdm-seg-item').forEach((b, i) => b.classList.toggle('active', i === next));
        if (variant === 'A') {
          tabThumb.style.transition = `transform ${Lab.scaledMs(220)}ms cubic-bezier(.22,1.32,.32,1)`;
          tabThumb.style.transform = `translate3d(${next * 100}%, 0, 0)`;
        } else {
          tabThumb.style.transition = 'none';
          tabSpring.configure({ response: pTab.response || 0.20, dampingRatio: pTab.dampingRatio || 1.0 }).setTarget(next);
        }
        renderPane(dir);
      }

      function setOpen(next, rec) {
        if (rec) {
          activeRec = rec;
          renderPane(0);
        }
        isOpen = next;
        if (variant === 'A') {
          // Faithfully reproduce A: blocking scrim during close + fixed tween velocity reset & occasional jump
          scrim.style.pointerEvents = 'auto';
          drawer.style.pointerEvents = next ? 'auto' : 'none';
          if (next) {
            const jumpFrom = fixed.value > 0.05 && fixed.value < 0.95 ? 0 : undefined; // reproduce shown.current reset jump!
            fixed.to(1, pDrw.durationOpen || 300, [0.22, 0.9, 0.3, 1], jumpFrom);
          } else {
            fixed.onRest(() => { if (!isOpen) scrim.style.pointerEvents = 'none'; });
            fixed.to(0, pDrw.durationClose || 220, [0.2, 0.74, 0.18, 1]);
          }
        } else {
          // B/C: Immediate pointer-events release on close + true velocity-preserving spring!
          scrim.style.pointerEvents = next ? 'auto' : 'none';
          drawer.style.pointerEvents = next ? 'auto' : 'none';
          spring.configure({
            response: next ? (pDrw.response || 0.28) : (pDrw.closeResponse || 0.22),
            dampingRatio: pDrw.dampingRatio || 1.0,
          }).setTarget(next ? 1 : 0);
        }
      }

      stage.querySelectorAll('.js-rec-row').forEach((tr) => {
        tr.addEventListener('click', () => {
          stage.querySelectorAll('.js-rec-row').forEach((r) => r.classList.remove('row-open'));
          tr.classList.add('row-open');
          setOpen(true, records[Number(tr.dataset.idx)]);
        });
      });
      stage.querySelector('.js-btn-open').addEventListener('click', () => setOpen(true));
      stage.querySelector('.js-btn-close').addEventListener('click', () => setOpen(false));
      stage.querySelector('.js-drw-x').addEventListener('click', () => setOpen(false));
      scrim.addEventListener('click', () => setOpen(false));
      stage.querySelectorAll('.js-drw-tabs .tdm-seg-item').forEach((b) => b.addEventListener('click', () => setTab(Number(b.dataset.t))));

      let timers = [];
      const runInterrupt = () => {
        timers.forEach(clearTimeout); timers = [];
        setOpen(false);
        timers.push(Lab.scaledTimeout(() => setOpen(true, records[0]), 60));
        timers.push(Lab.scaledTimeout(() => setOpen(false), 180)); // reverse mid-open!
        timers.push(Lab.scaledTimeout(() => setOpen(true, records[1]), 270)); // reverse mid-close!
        timers.push(Lab.scaledTimeout(() => setTab(1), 460));
        timers.push(Lab.scaledTimeout(() => setTab(2), 550));
        timers.push(Lab.scaledTimeout(() => setTab(0), 640));
      };
      stage.querySelector('.js-btn-interrupt').addEventListener('click', runInterrupt);
      renderPane(0);

      return {
        replay() { setOpen(!isOpen); },
        interrupt: runInterrupt,
        reset() { timers.forEach(clearTimeout); spring.setImmediate(0); fixed.setImmediate(0); isOpen = false; scrim.style.pointerEvents = 'none'; drawer.style.pointerEvents = 'none'; history.length = 0; drawOsc(0, 0); },
        destroy() { timers.forEach(clearTimeout); spring.stop(); fixed.stop(); tabSpring.stop(); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 05: 弹窗、四象限右键菜单与 Toast 弹簧队列 (FL-005, FL-013, FL-014)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-05'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pMenu = getEffectiveParams('FL-013', variant);
      const pToast = getEffectiveParams('FL-014', variant);

      const box = document.createElement('div');
      box.className = 'tdm-card';
      box.style.cssText = 'position:relative;min-height:' + (compact ? '360px' : '420px') + ';display:flex;flex-direction:column;gap:14px;overflow:hidden;';
      box.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button type="button" class="tdm-btn tdm-btn-primary js-open-modal">打开确认弹窗 (Modal)</button>
          <button type="button" class="tdm-btn js-open-pop">打开 Popover</button>
          <button type="button" class="tdm-btn js-add-toast">连发 Toast (+1)</button>
          <span style="font-size:12px;color:var(--muted);">在下方区域<strong>任意角落右键</strong>测试四象限锚点菜单</span>
        </div>
        <div class="js-ctx-pad" style="flex:1;min-height:220px;border:1.5px dashed #b9c8dc;border-radius:14px;background:var(--pane-bg);display:grid;place-items:center;color:var(--muted);font-size:13px;position:relative;user-select:none;">
          <span>在此区域左上 / 右上 / 左下 / 右下点击右键（或左键快速连续测试）</span>
        </div>
        <div class="js-ctx-menu tdm-glass-l2" style="position:absolute;z-index:30;width:168px;padding:6px;border-radius:12px;display:none;flex-direction:column;gap:2px;">
          <button type="button" class="js-mi" style="border:0;background:transparent;padding:7px 10px;border-radius:8px;text-align:left;font-size:13px;">查看详情</button>
          <button type="button" class="js-mi" style="border:0;background:transparent;padding:7px 10px;border-radius:8px;text-align:left;font-size:13px;">编辑试验…</button>
          <button type="button" class="js-mi" style="border:0;background:transparent;padding:7px 10px;border-radius:8px;text-align:left;font-size:13px;">下载原始文件</button>
          <div style="height:1px;background:var(--divider);margin:3px 6px;"></div>
          <button type="button" class="js-mi" style="border:0;background:transparent;padding:7px 10px;border-radius:8px;text-align:left;font-size:13px;color:var(--danger);">移入回收站…</button>
        </div>
        <div class="js-modal-scrim" style="position:absolute;inset:0;background:var(--glass-scrim);z-index:40;display:none;place-items:center;">
          <div class="js-modal-card tdm-glass-dense" style="width:min(360px,90%);border-radius:16px;padding:20px;">
            <strong style="font-size:16px;display:block;margin-bottom:6px;">移入回收站</strong>
            <p style="margin:0 0 16px;font-size:13px;color:var(--muted);">确认将「WLTC 低温冷启动能耗复测 #1」移入回收站？管理员可随时在设置中恢复。</p>
            <div style="display:flex;justify-content:flex-end;gap:8px;">
              <button type="button" class="tdm-btn js-close-modal">取消</button>
              <button type="button" class="tdm-btn tdm-btn-danger js-confirm-modal">确认移入</button>
            </div>
          </div>
        </div>
        <div class="js-toast-stack" style="position:absolute;top:12px;right:12px;z-index:50;display:flex;flex-direction:column;gap:8px;pointer-events:none;width:240px;"></div>
      `;
      host.appendChild(box);

      const pad = box.querySelector('.js-ctx-pad');
      const menu = box.querySelector('.js-ctx-menu');
      const modalScrim = box.querySelector('.js-modal-scrim');
      const modalCard = box.querySelector('.js-modal-card');
      const toastStack = box.querySelector('.js-toast-stack');

      menu.querySelectorAll('.js-mi').forEach((mi) => {
        mi.addEventListener('pointerenter', () => { mi.style.background = '#e2ebfc'; });
        mi.addEventListener('pointerleave', () => { mi.style.background = 'transparent'; });
        mi.addEventListener('click', () => { hideMenu(); pushToast('已执行：' + mi.textContent); });
      });

      function showMenu(clientX, clientY) {
        const rect = box.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const flipX = x + 175 > rect.width;
        const flipY = y + 150 > rect.height;
        const left = flipX ? Math.max(8, x - 168) : x;
        const top = flipY ? Math.max(8, y - 144) : y;
        menu.style.display = 'flex';
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';
        menu.style.transformOrigin = pMenu.quadrant
          ? `${flipX ? '100%' : '0%'} ${flipY ? '100%' : '0%'}`
          : 'top center';
        menu.animate(
          [{ opacity: 0, transform: `scale(${pMenu.scale})` }, { opacity: 1, transform: 'scale(1)' }],
          { duration: Lab.scaledMs(pMenu.durationIn), easing: variant === 'C' ? 'cubic-bezier(0.22, 1.15, 0.36, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      }
      function hideMenu() {
        if (menu.style.display === 'none') return;
        const a = menu.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.97)' }], { duration: Lab.scaledMs(pMenu.durationOut), easing: 'ease-out', fill: 'forwards' });
        a.finished.then(() => { menu.style.display = 'none'; }, () => {});
      }

      pad.addEventListener('contextmenu', (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY); });
      pad.addEventListener('click', () => hideMenu());

      // Modal
      const modalSpring = new Lab.Spring1D(0, { response: 0.22, dampingRatio: variant === 'A' ? 0.72 : 1.0, precision: 0.003 });
      modalSpring.onUpdate((v) => {
        modalScrim.style.opacity = Math.max(0, Math.min(1, v)).toFixed(3);
        const sc = 0.965 + 0.035 * v;
        const ty = (1 - v) * 8;
        modalCard.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
      });

      function openModal() {
        hideMenu();
        modalScrim.style.display = 'grid';
        modalScrim.style.pointerEvents = 'auto';
        if (variant === 'A') {
          modalScrim.style.opacity = '1';
          modalCard.animate([{ opacity: 0, transform: 'translateY(8px) scale(0.978)' }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(220), easing: 'cubic-bezier(.22,1.32,.32,1)', fill: 'forwards' });
        } else {
          modalSpring.setImmediate(0).setTarget(1);
        }
      }
      function closeModal() {
        modalScrim.style.pointerEvents = 'none';
        if (variant === 'A') {
          const a = modalCard.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px) scale(0.978)' }], { duration: Lab.scaledMs(220), easing: 'ease-out', fill: 'forwards' });
          a.finished.then(() => { modalScrim.style.display = 'none'; }, () => {});
        } else {
          modalSpring.onRest(() => { if (modalSpring.target === 0) modalScrim.style.display = 'none'; });
          modalSpring.configure({ response: 0.16, dampingRatio: 1.0 }).setTarget(0);
        }
      }
      box.querySelector('.js-open-modal').addEventListener('click', openModal);
      box.querySelector('.js-close-modal').addEventListener('click', closeModal);
      box.querySelector('.js-confirm-modal').addEventListener('click', () => { closeModal(); pushToast('已移入回收站'); });
      box.querySelector('.js-open-pop').addEventListener('click', (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        showMenu(r.left, r.bottom + 6);
      });

      // Toast queue with spring reflow
      let toastSeq = 1;
      function pushToast(text) {
        const el = document.createElement('div');
        el.style.cssText = pToast.glassToast
          ? 'padding:9px 12px;border-radius:11px;background:rgba(241,246,250,0.92);color:var(--text);border:1px solid #ffffffa0;backdrop-filter:blur(10px);box-shadow:0 8px 24px rgba(24,46,80,0.16);font-size:12.5px;font-weight:600;pointer-events:auto;'
          : 'padding:9px 12px;border-radius:9px;background:#1c2940;color:#fff;box-shadow:0 6px 18px rgba(28,41,64,0.26);font-size:12.5px;pointer-events:auto;';
        el.textContent = text || `已保存试验记录 #${toastSeq++}`;
        toastStack.appendChild(el);
        el.animate([{ opacity: 0, transform: 'translateY(-8px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(180), easing: 'cubic-bezier(0.22,1,0.36,1)' });

        let paused = false;
        let timer = 0;
        const scheduleRemove = () => {
          timer = Lab.scaledTimeout(() => {
            if (paused) return;
            const siblings = Array.from(toastStack.children);
            const topsBefore = new Map(siblings.map((n) => [n, n.getBoundingClientRect().top]));
            const out = el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'translateY(-6px) scale(0.96)' }], { duration: Lab.scaledMs(140), easing: 'ease-out', fill: 'forwards' });
            out.finished.then(() => {
              el.remove();
              if (pToast.reflow) {
                Array.from(toastStack.children).forEach((n) => {
                  const dy = (topsBefore.get(n) || 0) - n.getBoundingClientRect().top;
                  if (Math.abs(dy) > 1) {
                    n.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: Lab.scaledMs((pToast.response || 0.22) * 1000), easing: 'cubic-bezier(0.22,1,0.36,1)' });
                  }
                });
              }
            }, () => {});
          }, 2200);
        };
        if (pToast.hoverPause === 'on') {
          el.addEventListener('pointerenter', () => { paused = true; clearTimeout(timer); });
          el.addEventListener('pointerleave', () => { paused = false; scheduleRemove(); });
        }
        scheduleRemove();
      }
      box.querySelector('.js-add-toast').addEventListener('click', () => pushToast());

      return {
        replay() { pushToast('已保存试验记录'); pushToast('已同步至共享盘'); openModal(); },
        interrupt() {
          const r = pad.getBoundingClientRect();
          showMenu(r.left + 20, r.top + 20);
          Lab.scaledTimeout(() => showMenu(r.right - 20, r.bottom - 20), 260);
          Lab.scaledTimeout(() => hideMenu(), 650);
        },
        reset() { hideMenu(); closeModal(); toastStack.innerHTML = ''; },
        destroy() { modalSpring.stop(); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 06: 页面导航、日历与空间连续性 (FL-006, FL-015, FL-019, FL-020)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-06'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pNav = getEffectiveParams('FL-006', variant);
      const pCal = getEffectiveParams('FL-015', variant);
      const pScroll = getEffectiveParams('FL-019', variant);
      const pVT = getEffectiveParams('FL-020', variant);

      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;height:' + (compact ? '420px' : '480px') + ';border-radius:16px;overflow:hidden;border:1px solid #cad7e8;background:#f2f5fa;display:flex;flex-direction:column;';
      wrap.innerHTML = `
        <div class="mini-topbar tdm-glass-l2" style="margin:10px 12px 0;">
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="tdm-btn js-back-overview" style="height:28px;padding:0 10px;font-size:12px;" hidden>← 返回概览</button>
            <span class="js-nav-crumb" style="font-size:13px;font-weight:600;">STLA-TDM / 概览</span>
          </div>
          <span style="font-size:11.5px;color:var(--muted);">滚动恢复: ${pScroll.restoreScroll === 'on' ? '开启' : '关闭(回顶)'} · 共享过渡: ${pVT.shared ? '开启' : '关闭'}</span>
        </div>
        <div class="js-page-scroll" style="flex:1;overflow-y:auto;padding:14px;"></div>
      `;
      host.appendChild(wrap);

      const scroller = wrap.querySelector('.js-page-scroll');
      const backBtn = wrap.querySelector('.js-back-overview');
      const crumb = wrap.querySelector('.js-nav-crumb');
      let savedOverviewScroll = 0;
      let currentView = 'overview';
      let monthIdx = 11; // Dec

      function renderOverview() {
        currentView = 'overview';
        backBtn.hidden = true;
        crumb.textContent = 'STLA-TDM / 概览';
        scroller.innerHTML = `
          <div class="tdm-card" style="margin-bottom:14px;padding:14px 16px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <strong class="js-cal-title">2026年 ${monthIdx + 1}月 试验动态</strong>
              <div style="display:flex;gap:4px;">
                <button type="button" class="tdm-btn js-cal-prev" style="height:28px;padding:0 9px;font-size:12px;">上一月</button>
                <button type="button" class="tdm-btn js-cal-next" style="height:28px;padding:0 9px;font-size:12px;">下一月</button>
              </div>
            </div>
            <div class="js-cal-grid" style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;">
              ${Array.from({ length: 14 }, (_, i) => `<button type="button" class="js-day-cell" style="height:34px;border:0;border-radius:8px;background:${i === 8 ? 'var(--brand)' : 'var(--pane-bg)'};color:${i === 8 ? '#fff' : 'var(--text)'};font-size:12.5px;font-weight:600;">${i + 1}</button>`).join('')}
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(${compact ? 2 : 3},minmax(0,1fr));gap:12px;">
            ${Lab.DEMO_PROJECTS.map((pr) => `
              <button type="button" class="tdm-card js-proj-card" data-pid="${pr.id}" style="text-align:left;padding:16px;display:flex;flex-direction:column;gap:8px;transition:transform ${Lab.scaledMs(160)}ms ${pCal.overshoot ? 'cubic-bezier(.22,1.32,.32,1)' : 'cubic-bezier(0.22,1,0.36,1)'},box-shadow 180ms ease;">
                <div class="js-card-icon" style="width:38px;height:36px;border-radius:10px;background:#e6edfc;color:var(--brand);display:grid;place-items:center;font-weight:700;">${pr.name.slice(0, 2)}</div>
                <strong style="font-size:14px;">${pr.name}</strong>
                <span style="font-size:12px;color:var(--muted);">${pr.records} 条记录 · ${pr.files} 份文件</span>
              </button>
            `).join('')}
          </div>
        `;

        scroller.querySelectorAll('.js-proj-card').forEach((card) => {
          card.addEventListener('pointerenter', () => { card.style.transform = `translateY(-${pCal.hoverLift}px)`; card.style.boxShadow = '0 8px 20px #3149681a'; });
          card.addEventListener('pointerleave', () => { card.style.transform = ''; card.style.boxShadow = ''; });
          card.addEventListener('pointerdown', () => { if (variant !== 'A') card.style.transform = 'scale(0.99)'; });
          card.addEventListener('click', () => {
            savedOverviewScroll = scroller.scrollTop;
            const iconRect = card.querySelector('.js-card-icon').getBoundingClientRect();
            const proj = Lab.DEMO_PROJECTS.find((x) => x.id === card.dataset.pid);
            renderProject(proj, iconRect);
          });
        });

        const shiftMonth = (dir) => {
          monthIdx = (monthIdx + dir + 12) % 12;
          scroller.querySelector('.js-cal-title').textContent = `2026年 ${monthIdx + 1}月 试验动态`;
          if (pCal.monthShift > 0) {
            scroller.querySelector('.js-cal-grid').animate(
              [{ opacity: 0.25, transform: `translateX(${dir * pCal.monthShift}px)` }, { opacity: 1, transform: 'none' }],
              { duration: Lab.scaledMs(140), easing: 'cubic-bezier(0.22,1,0.36,1)' }
            );
          }
        };
        scroller.querySelector('.js-cal-prev').addEventListener('click', () => shiftMonth(-1));
        scroller.querySelector('.js-cal-next').addEventListener('click', () => shiftMonth(1));

        if (pScroll.restoreScroll === 'on') scroller.scrollTop = savedOverviewScroll;
        else scroller.scrollTop = 0;

        if (pNav.fadeMs > 0) {
          scroller.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Lab.scaledMs(pNav.fadeMs), easing: 'ease-out' });
        }
      }

      function renderProject(proj, fromIconRect) {
        currentView = 'project';
        backBtn.hidden = false;
        crumb.textContent = 'STLA-TDM / ' + proj.name;
        const recs = Lab.generateRecords(8);
        scroller.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
            <div class="js-target-icon" style="width:42px;height:42px;border-radius:12px;background:#dce5f8;color:var(--brand);display:grid;place-items:center;font-weight:700;flex:none;">${proj.name.slice(0, 2)}</div>
            <div><strong style="font-size:18px;">${proj.name}</strong><div style="font-size:12.5px;color:var(--muted);">${proj.desc}</div></div>
          </div>
          <div class="tdm-table-wrap">
            <table class="tdm-table">
              <thead><tr><th style="width:125px;">VIN</th><th>试验名称</th><th style="width:90px;">日期</th></tr></thead>
              <tbody>${recs.map((r) => `<tr><td>${r.vin}</td><td style="color:var(--brand);font-weight:600;">${r.name}</td><td>${r.testDate}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        `;
        scroller.scrollTop = 0;

        if (pVT.shared && fromIconRect) {
          const targetIcon = scroller.querySelector('.js-target-icon');
          const toRect = targetIcon.getBoundingClientRect();
          const dx = fromIconRect.left - toRect.left;
          const dy = fromIconRect.top - toRect.top;
          targetIcon.animate(
            [{ transform: `translate(${dx}px, ${dy}px) scale(${fromIconRect.width / toRect.width})` }, { transform: 'none' }],
            { duration: Lab.scaledMs(pVT.duration || 220), easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
          scroller.querySelector('.tdm-table-wrap').animate(
            [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
            { duration: Lab.scaledMs(180), delay: Lab.scaledMs(40), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
          );
        } else if (pNav.fadeMs > 0) {
          scroller.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Lab.scaledMs(pNav.fadeMs), easing: 'ease-out' });
        }
      }

      backBtn.addEventListener('click', renderOverview);
      renderOverview();

      return {
        replay() {
          if (currentView === 'overview') {
            const firstCard = scroller.querySelector('.js-proj-card');
            if (firstCard) firstCard.click();
          } else {
            renderOverview();
          }
        },
        interrupt() {
          const firstCard = scroller.querySelector('.js-proj-card');
          if (firstCard) firstCard.click();
          Lab.scaledTimeout(() => renderOverview(), 180);
        },
        reset() { savedOverviewScroll = 0; renderOverview(); },
        destroy() {},
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };
})(window);
