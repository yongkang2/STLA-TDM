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
   * SCENARIO 07: 表格与 50 / 200 / 1,000 / 10,000 行大数据真实性能实验 (FL-001, FL-002, FL-012)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-07'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pList = getEffectiveParams('FL-001', variant);
      const pCol = getEffectiveParams('FL-002', variant);
      const pTbl = getEffectiveParams('FL-012', variant);

      let rowCount = compact ? 50 : 200;
      let allRows = Lab.generateRecords(rowCount);
      let sortAsc = false;
      let filterValid = 'all';
      let selectedIds = new Set();
      let colWidths = [150, 240, 108, 125, 130, 90, 200];

      const wrap = document.createElement('div');
      wrap.className = 'tdm-card';
      wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;padding:14px 16px;';
      wrap.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="font-size:14px;">数据规模：</strong>
            ${[50, 200, 1000, 10000].map((n) => `<button type="button" class="lab-chip-btn js-scale-btn ${n === rowCount ? 'active' : ''}" data-n="${n}">${n.toLocaleString()} 行</button>`).join('')}
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="tdm-btn js-add-row" style="height:30px;padding:0 10px;font-size:12px;">+ 新增记录</button>
            <button type="button" class="tdm-btn js-del-row" style="height:30px;padding:0 10px;font-size:12px;">删除首行</button>
            <button type="button" class="tdm-btn js-sort-row" style="height:30px;padding:0 10px;font-size:12px;">按日期排序</button>
            <select class="js-filter-sel" style="height:30px;border:1px solid #c2cfe0;border-radius:8px;padding:0 8px;font-size:12px;">
              <option value="all">全部有效性</option>
              <option value="valid">仅有效</option>
              <option value="pending">仅待判定</option>
            </select>
          </div>
        </div>
        <div class="js-tbl-stats" style="font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums;"></div>
        <div class="tdm-table-wrap js-tbl-wrap" style="position:relative;">
          <div class="js-col-guide" style="position:absolute;top:0;bottom:0;width:2px;background:var(--brand);z-index:20;display:none;pointer-events:none;"></div>
          <div class="tdm-table-scroll js-tbl-scroll" style="max-height:${compact ? '250px' : '320px'};">
            <table class="tdm-table js-tbl" style="width:${colWidths.reduce((a, b) => a + b, 0)}px;">
              <colgroup>${colWidths.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>
              <thead>
                <tr>
                  <th class="fixed-col" style="position:sticky;">车辆 / VIN<span class="tdm-col-resizer" data-ci="0"></span></th>
                  <th style="position:sticky;">试验名称<span class="tdm-col-resizer" data-ci="1"></span></th>
                  <th style="position:sticky;">日期<span class="tdm-col-resizer" data-ci="2"></span></th>
                  <th style="position:sticky;">执行人<span class="tdm-col-resizer" data-ci="3"></span></th>
                  <th style="position:sticky;">电池配置<span class="tdm-col-resizer" data-ci="4"></span></th>
                  <th style="position:sticky;">有效性<span class="tdm-col-resizer" data-ci="5"></span></th>
                  <th style="position:sticky;">备注<span class="tdm-col-resizer" data-ci="6"></span></th>
                </tr>
              </thead>
              <tbody class="js-tbody"></tbody>
            </table>
          </div>
        </div>
      `;
      host.appendChild(wrap);

      const scroller = wrap.querySelector('.js-tbl-scroll');
      const table = wrap.querySelector('.js-tbl');
      const tbody = wrap.querySelector('.js-tbody');
      const statsEl = wrap.querySelector('.js-tbl-stats');
      const guide = wrap.querySelector('.js-col-guide');
      const ROW_H = 38;

      function getFiltered() {
        let list = filterValid === 'all' ? allRows : allRows.filter((r) => r.validity === filterValid);
        if (sortAsc) list = [...list].reverse();
        return list;
      }

      const useVirtual = () => pTbl.virtualize === 'always' || (pTbl.virtualize === 'auto' && getFiltered().length > 80);

      function renderRows(animateInsert) {
        const t0 = performance.now();
        const rows = getFiltered();
        const virt = useVirtual();

        let start = 0, end = rows.length;
        if (virt) {
          const st = scroller.scrollTop;
          const vh = scroller.clientHeight || 320;
          start = Math.max(0, Math.floor(st / ROW_H) - 6);
          end = Math.min(rows.length, Math.ceil((st + vh) / ROW_H) + 8);
        } else if (rows.length > 1500 && variant === 'A') {
          // Guard browser freeze on 10,000 full DOM rows while honestly showing the huge cost!
          end = Math.min(rows.length, 1500);
        }

        const topPad = virt ? start * ROW_H : 0;
        const botPad = virt ? Math.max(0, (rows.length - end) * ROW_H) : 0;
        const parts = [];
        if (topPad > 0) parts.push(`<tr style="height:${topPad}px"><td colspan="7" style="padding:0;border:0;"></td></tr>`);
        for (let i = start; i < end; i++) {
          const r = rows[i];
          const sel = selectedIds.has(r.id) ? 'row-selected' : '';
          parts.push(`<tr data-row-key="${r.id}" class="${sel}" style="height:${ROW_H}px;${variant !== 'A' ? 'contain:layout style;' : ''}">
            <td class="fixed-col"><input type="checkbox" class="js-row-cb" data-id="${r.id}" ${sel ? 'checked' : ''} style="margin-right:6px;accent-color:var(--brand);"/>${r.vin}</td>
            <td style="color:var(--brand);font-weight:600;">${r.name}</td>
            <td>${r.testDate}</td>
            <td>${r.executor}</td>
            <td>${r.battery}</td>
            <td><span class="tdm-validity ${r.validity}">${r.validity === 'valid' ? '有效' : r.validity === 'pending' ? '待判定' : '无效'}</span></td>
            <td>${r.comment}</td>
          </tr>`);
        }
        if (botPad > 0) parts.push(`<tr style="height:${botPad}px"><td colspan="7" style="padding:0;border:0;"></td></tr>`);
        tbody.innerHTML = parts.join('');

        // In A mode, faithfully demonstrate FL-001's full cloneNode + getBoundingClientRect overhead!
        let cloneNote = '';
        if (variant === 'A' && pList.viewportOnly === 'off') {
          const trs = tbody.querySelectorAll('tr[data-row-key]');
          let sum = 0;
          const clones = [];
          trs.forEach((tr) => { sum += tr.getBoundingClientRect().top; clones.push(tr.cloneNode(true)); });
          cloneNote = ` · A 模式全量预克隆 ${clones.length} 行 (布局同步读取 sum=${Math.round(sum)})`;
        }

        const renderMs = (performance.now() - t0).toFixed(1);
        statsEl.textContent = `总记录 ${rows.length.toLocaleString()} 条 · 当前渲染 DOM 行数: ${end - start} · 本次渲染耗时: ${renderMs}ms · 虚拟滚动: ${virt ? '开启' : '关闭'}${cloneNote}`;

        if (animateInsert) {
          const firstTr = tbody.querySelector('tr[data-row-key]');
          if (firstTr) {
            firstTr.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(pList.duration || 180), easing: 'cubic-bezier(0.22,1,0.36,1)' });
          }
        }
      }

      // Scroll handler: dynamic edge shadows + virtual window update
      let scrollRaf = 0;
      const onScroll = () => {
        if (pTbl.edgeShadow === 'on') {
          scroller.classList.toggle('scrolled-y', scroller.scrollTop > 2);
          scroller.classList.toggle('scrolled-x', scroller.scrollLeft > 2);
        }
        if (useVirtual()) {
          if (!scrollRaf) {
            scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; renderRows(false); });
          }
        }
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });

      // Row checkbox multi-select
      tbody.addEventListener('change', (e) => {
        if (!e.target.classList.contains('js-row-cb')) return;
        const id = e.target.dataset.id;
        if (e.target.checked) selectedIds.add(id); else selectedIds.delete(id);
        e.target.closest('tr').classList.toggle('row-selected', e.target.checked);
      });

      // Column width drag resize (A: full table rerender lag; B: vertical guide line; C: direct <col> 1:1)
      wrap.querySelectorAll('.tdm-col-resizer').forEach((handle) => {
        handle.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation();
          handle.setPointerCapture(e.pointerId);
          const ci = Number(handle.dataset.ci);
          const startX = e.clientX;
          const startW = colWidths[ci];
          const wrapLeft = wrap.querySelector('.js-tbl-wrap').getBoundingClientRect().left;
          const cols = table.querySelectorAll('col');
          let latestW = startW;

          const onMove = (ev) => {
            latestW = Math.max(80, Math.min(460, Math.round(startW + (ev.clientX - startX))));
            if (pCol.mode === 'guide-line') {
              guide.style.display = 'block';
              guide.style.left = (ev.clientX - wrapLeft) + 'px';
            } else if (pCol.mode === 'direct-dom-rubberband') {
              cols[ci].style.width = latestW + 'px';
              colWidths[ci] = latestW;
              table.style.width = colWidths.reduce((a, b) => a + b, 0) + 'px';
            } else {
              // A mode: re-render whole table on every move!
              colWidths[ci] = latestW;
              cols[ci].style.width = latestW + 'px';
              table.style.width = colWidths.reduce((a, b) => a + b, 0) + 'px';
              renderRows(false);
            }
          };
          const onUp = () => {
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onUp);
            guide.style.display = 'none';
            colWidths[ci] = latestW;
            cols[ci].style.width = latestW + 'px';
            table.style.width = colWidths.reduce((a, b) => a + b, 0) + 'px';
          };
          handle.addEventListener('pointermove', onMove);
          handle.addEventListener('pointerup', onUp);
        });
      });

      wrap.querySelectorAll('.js-scale-btn').forEach((b) => {
        b.addEventListener('click', () => {
          wrap.querySelectorAll('.js-scale-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          rowCount = Number(b.dataset.n);
          allRows = Lab.generateRecords(rowCount);
          scroller.scrollTop = 0;
          renderRows(false);
        });
      });
      wrap.querySelector('.js-add-row').addEventListener('click', () => {
        allRows.unshift({ id: 'rec-new-' + Date.now(), vin: 'LVSNEW00000001', vehicleModel: 'STLA-M AWD', name: '新增高寒标定复测 #' + (allRows.length + 1), testDate: '2026-12-17', executor: '张伟', battery: '98kWh NMC811', validity: 'pending', files: 1, comment: '刚刚新增' });
        scroller.scrollTop = 0;
        renderRows(true);
      });
      wrap.querySelector('.js-del-row').addEventListener('click', () => {
        if (!allRows.length) return;
        const firstTr = tbody.querySelector('tr[data-row-key]');
        if (firstTr) {
          const anim = firstTr.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateX(-10px)' }], { duration: Lab.scaledMs(140), easing: 'ease-out', fill: 'forwards' });
          anim.finished.then(() => { allRows.shift(); renderRows(false); }, () => {});
        } else { allRows.shift(); renderRows(false); }
      });
      wrap.querySelector('.js-sort-row').addEventListener('click', () => { sortAsc = !sortAsc; renderRows(false); });
      wrap.querySelector('.js-filter-sel').addEventListener('change', (e) => { filterValid = e.target.value; scroller.scrollTop = 0; renderRows(false); });

      renderRows(false);
      return {
        replay() { wrap.querySelector('.js-add-row').click(); },
        interrupt() {
          scroller.scrollTop = 0;
          let y = 0;
          const step = () => {
            if (y > 900) { scroller.scrollTop = 0; return; }
            y += 90; scroller.scrollTop = y;
            Lab.scaledTimeout(step, 35);
          };
          step();
        },
        reset() { scroller.scrollTop = 0; scroller.scrollLeft = 0; allRows = Lab.generateRecords(rowCount); renderRows(false); },
        destroy() { if (scrollRaf) cancelAnimationFrame(scrollRaf); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 08: 表单控件与校验反馈 (FL-009, FL-011)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-08'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pMicro = getEffectiveParams('FL-009', variant);
      const pSeg = getEffectiveParams('FL-011', variant);

      const box = document.createElement('div');
      box.className = 'tdm-card';
      box.style.cssText = 'display:grid;gap:14px;';
      box.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <strong style="font-size:15px;">试验登记表单控件体验</strong>
          <div class="tdm-segmented js-form-seg">
            <div class="tdm-seg-thumb js-fseg-thumb" style="width:calc(50% - 3px);"></div>
            <button type="button" class="tdm-seg-item active" data-i="0">台账视图</button>
            <button type="button" class="tdm-seg-item" data-i="1">文件视图</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(${compact ? 1 : 2},minmax(0,1fr));gap:12px;">
          <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">
            <span>试验名称（必填，可清空后点保存测试轻抖）</span>
            <input type="text" class="tdm-input js-f-name" value="WLTC 低温冷启动能耗复测" />
            <span class="js-f-err" style="color:var(--danger);font-size:12px;min-height:16px;"></span>
          </label>
          <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">
            <span>试验日期</span>
            <input type="date" class="tdm-input" value="2026-12-17" />
          </label>
          <label style="display:grid;gap:4px;font-size:12.5px;color:var(--muted);">
            <span>电池配置（支持建议与自由输入）</span>
            <select class="tdm-input">
              <option>98kWh NMC811</option><option>82kWh LFP</option><option>118kWh 800V</option>
            </select>
          </label>
          <div style="display:flex;align-items:center;gap:18px;padding-top:16px;">
            <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none;">
              <button type="button" role="checkbox" aria-checked="true" class="js-cb" style="width:18px;height:18px;padding:0;border-radius:5px;border:1.5px solid var(--brand);background:var(--brand);display:grid;place-items:center;">
                <svg viewBox="0 0 16 16" style="width:13px;height:13px;" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path class="js-cb-path" d="M3 8.5 6.5 12 13 4.5" stroke-dasharray="18" stroke-dashoffset="0"/></svg>
              </button>
              <span style="font-size:13px;">勾选原始数据已复核</span>
            </label>
            <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none;">
              <button type="button" role="switch" aria-checked="true" class="tdm-switch on js-sw">
                <span class="tdm-switch-knob js-sw-knob" style="transform:translateX(20px);"></span>
              </button>
              <span style="font-size:13px;">后台通知</span>
            </label>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:flex-end;gap:10px;border-top:1px solid var(--divider);padding-top:12px;">
          <span class="js-saved-mark" style="font-size:13px;color:var(--success);opacity:0;margin-right:auto;">✓ 已保存</span>
          <button type="button" class="tdm-btn js-f-clear">清空名称(测报错)</button>
          <button type="button" class="tdm-btn tdm-btn-primary js-f-save">保存登记</button>
        </div>
      `;
      host.appendChild(box);

      // Segmented spring
      const thumb = box.querySelector('.js-fseg-thumb');
      const segSpr = new Lab.Spring1D(0, { response: pSeg.response || 0.20, dampingRatio: pSeg.dampingRatio || 1.0, precision: 0.002 });
      segSpr.onUpdate((v) => { thumb.style.transform = `translate3d(${(v * 100).toFixed(2)}%, 0, 0)`; });
      box.querySelectorAll('.js-form-seg .tdm-seg-item').forEach((b) => {
        b.addEventListener('click', () => {
          const i = Number(b.dataset.i);
          box.querySelectorAll('.js-form-seg .tdm-seg-item').forEach((x, j) => x.classList.toggle('active', j === i));
          if (variant === 'A') {
            thumb.style.transition = `transform ${Lab.scaledMs(220)}ms cubic-bezier(.22,1.32,.32,1)`;
            thumb.style.transform = `translate3d(${i * 100}%, 0, 0)`;
          } else {
            thumb.style.transition = 'none';
            segSpr.setTarget(i);
          }
        });
      });

      // Checkbox SVG draw
      const cb = box.querySelector('.js-cb');
      const cbPath = box.querySelector('.js-cb-path');
      let checked = true;
      cb.addEventListener('click', () => {
        checked = !checked;
        cb.setAttribute('aria-checked', String(checked));
        cb.style.background = checked ? 'var(--brand)' : '#fff';
        cb.style.borderColor = checked ? 'var(--brand)' : '#8892a6';
        if (variant !== 'A') {
          cbPath.animate([{ strokeDashoffset: checked ? 18 : 0 }, { strokeDashoffset: checked ? 0 : 18 }], { duration: Lab.scaledMs(140), easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'forwards' });
        } else {
          cbPath.style.strokeDashoffset = checked ? '0' : '18';
        }
      });

      // Switch with macOS press stretch in C
      const sw = box.querySelector('.js-sw');
      const knob = box.querySelector('.js-sw-knob');
      let swOn = true;
      sw.addEventListener('pointerdown', () => {
        if (pMicro.springMicro) {
          knob.style.transition = `width 80ms ease, transform ${Lab.scaledMs(160)}ms cubic-bezier(0.22,1,0.36,1)`;
          knob.style.width = '24px';
          knob.style.transform = swOn ? 'translateX(16px)' : 'translateX(0px)';
        }
      });
      sw.addEventListener('click', () => {
        swOn = !swOn;
        sw.classList.toggle('on', swOn);
        sw.setAttribute('aria-checked', String(swOn));
        knob.style.width = '20px';
        knob.style.transition = `transform ${Lab.scaledMs(variant === 'A' ? 140 : 160)}ms ${variant === 'A' ? 'ease' : 'cubic-bezier(0.22,1,0.36,1)'}, width 100ms ease`;
        knob.style.transform = swOn ? 'translateX(20px)' : 'translateX(0px)';
      });

      // Validation + shake
      const nameInput = box.querySelector('.js-f-name');
      const errEl = box.querySelector('.js-f-err');
      const savedMark = box.querySelector('.js-saved-mark');
      box.querySelector('.js-f-clear').addEventListener('click', () => { nameInput.value = ''; nameInput.focus(); });
      box.querySelector('.js-f-save').addEventListener('click', () => {
        if (!nameInput.value.trim()) {
          nameInput.classList.add('invalid');
          errEl.textContent = '请输入试验名称，不能为空。';
          nameInput.focus();
          nameInput.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: Lab.scaledMs(240), easing: 'ease-in-out' });
        } else {
          nameInput.classList.remove('invalid');
          errEl.textContent = '';
          savedMark.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], { duration: Lab.scaledMs(1400), easing: 'linear' });
        }
      });

      return {
        replay() { sw.click(); cb.click(); box.querySelector('.js-f-save').click(); },
        interrupt() {
          const items = box.querySelectorAll('.js-form-seg .tdm-seg-item');
          items[1].click(); Lab.scaledTimeout(() => items[0].click(), 90); Lab.scaledTimeout(() => items[1].click(), 180);
        },
        reset() { nameInput.value = 'WLTC 低温冷启动能耗复测'; nameInput.classList.remove('invalid'); errEl.textContent = ''; },
        destroy() { segSpr.stop(); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 09: 项目文件管理、多选玻璃栏与拖入上传 (FL-013, FL-018, FL-017)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-09'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const pDrop = getEffectiveParams('FL-018', variant);
      const pMenu = getEffectiveParams('FL-013', variant);

      let activeFolder = 'f-inca';
      let selected = new Set();
      let uploadState = null;

      const box = document.createElement('div');
      box.style.cssText = 'position:relative;display:grid;grid-template-columns:' + (compact ? '1fr' : '190px minmax(0,1fr)') + ';border-radius:16px;overflow:hidden;border:1px solid var(--panel-border);background:#fff;box-shadow:var(--panel-shadow);min-height:380px;';
      box.innerHTML = `
        <aside style="background:var(--pane-bg);border-right:1px solid var(--divider);padding:14px 10px;display:flex;flex-direction:column;gap:4px;">
          <strong style="font-size:12.5px;color:var(--muted);padding:0 8px 6px;">项目文件夹</strong>
          ${Lab.DEMO_FOLDERS.map((f) => `<button type="button" class="js-f-node" data-fid="${f.id}" style="border:0;border-radius:8px;padding:7px 10px;text-align:left;font-size:12.5px;background:${f.id === activeFolder ? 'var(--selected)' : 'transparent'};color:${f.id === activeFolder ? 'var(--brand)' : 'var(--text)'};font-weight:${f.id === activeFolder ? '600' : '400'};">${f.name}</button>`).join('')}
        </aside>
        <div class="js-files-pane" style="position:relative;padding:16px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <strong class="js-folder-title" style="font-size:14px;">INCA_MDF4_高速采集</strong>
            <div style="display:flex;gap:6px;">
              <button type="button" class="tdm-btn js-sim-drop" style="height:30px;padding:0 10px;font-size:12px;">模拟拖入文件</button>
              <button type="button" class="tdm-btn js-sim-fail" style="height:30px;padding:0 10px;font-size:12px;">模拟上传失败</button>
            </div>
          </div>
          <div class="js-upload-box" hidden style="padding:10px 12px;border-radius:10px;background:var(--pane-bg);border:1px solid var(--divider);font-size:12.5px;"></div>
          <div class="js-file-list" style="display:grid;gap:4px;"></div>
          <div class="js-drop-overlay" style="position:absolute;inset:8px;border-radius:14px;border:1.5px solid var(--brand);background:rgba(230,240,250,0.68);backdrop-filter:blur(${pDrop.blur}px) saturate(125%);display:grid;place-items:center;pointer-events:none;opacity:0;z-index:10;">
            <div class="js-drop-pill" style="padding:10px 18px;border-radius:12px;background:#fff;color:var(--brand);font-weight:700;box-shadow:0 8px 24px rgba(24,46,80,0.16);">松开以添加 2 项标定文件</div>
          </div>
          <div class="js-sel-bar tdm-glass-l2" style="position:absolute;left:50%;bottom:14px;transform:translate(-50%, 16px) scale(0.96);opacity:0;pointer-events:none;display:flex;align-items:center;gap:12px;padding:8px 16px;border-radius:14px;z-index:12;white-space:nowrap;">
            <strong class="js-sel-count" style="font-size:13px;">已选 0 项</strong>
            <button type="button" class="tdm-btn tdm-btn-primary js-sel-dl" style="height:30px;padding:0 12px;font-size:12px;">下载 ZIP</button>
            <button type="button" class="tdm-btn js-sel-clear" style="height:30px;padding:0 10px;font-size:12px;">取消选择</button>
          </div>
        </div>
      `;
      host.appendChild(box);

      const listEl = box.querySelector('.js-file-list');
      const selBar = box.querySelector('.js-sel-bar');
      const selCount = box.querySelector('.js-sel-count');
      const dropOv = box.querySelector('.js-drop-overlay');
      const uploadBox = box.querySelector('.js-upload-box');

      function updateSelBar() {
        const show = selected.size > 0;
        selCount.textContent = `已选 ${selected.size} 项`;
        selBar.style.pointerEvents = show ? 'auto' : 'none';
        if (!pMenu.barAnim) {
          selBar.style.transition = 'none';
          selBar.style.opacity = show ? '1' : '0';
          selBar.style.transform = 'translate(-50%, 0) scale(1)';
        } else {
          selBar.style.transition = `transform ${Lab.scaledMs(220)}ms cubic-bezier(0.22,1,0.36,1), opacity ${Lab.scaledMs(160)}ms ease-out`;
          selBar.style.opacity = show ? '1' : '0';
          selBar.style.transform = show ? 'translate(-50%, 0) scale(1)' : 'translate(-50%, 14px) scale(0.96)';
        }
      }

      function renderFiles() {
        const files = activeFolder === 'f-root' ? Lab.DEMO_FILES : Lab.DEMO_FILES.filter((f) => f.folder === activeFolder || activeFolder === 'f-winter');
        listEl.innerHTML = files.map((f) => `
          <label style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;border:1px solid ${selected.has(f.id) ? '#9db9ea' : 'transparent'};background:${selected.has(f.id) ? '#e6effc' : '#fff'};cursor:pointer;">
            <input type="checkbox" class="js-fcb" data-id="${f.id}" ${selected.has(f.id) ? 'checked' : ''} style="accent-color:var(--brand);" />
            <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:500;">${f.name}</span>
            ${f.pending ? '<span style="font-size:11px;padding:1px 6px;border-radius:5px;border:1px solid var(--warning);color:var(--warning);">待同步</span>' : ''}
            <span style="font-size:12px;color:var(--muted);flex:none;">${f.size}</span>
          </label>
        `).join('');
        listEl.querySelectorAll('.js-fcb').forEach((cb) => {
          cb.addEventListener('change', () => {
            if (cb.checked) selected.add(cb.dataset.id); else selected.delete(cb.dataset.id);
            renderFiles();
            updateSelBar();
          });
        });
      }

      box.querySelectorAll('.js-f-node').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeFolder = btn.dataset.fid;
          selected.clear();
          box.querySelector('.js-folder-title').textContent = btn.textContent;
          box.querySelectorAll('.js-f-node').forEach((x) => {
            const on = x.dataset.fid === activeFolder;
            x.style.background = on ? 'var(--selected)' : 'transparent';
            x.style.color = on ? 'var(--brand)' : 'var(--text)';
            x.style.fontWeight = on ? '600' : '400';
          });
          renderFiles();
          updateSelBar();
          if (variant !== 'A') listEl.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: Lab.scaledMs(140), easing: 'ease-out' });
        });
      });

      let upTimer = 0;
      function simulateUpload(shouldFail) {
        clearInterval(upTimer);
        dropOv.style.transition = pDrop.duration ? `opacity ${Lab.scaledMs(pDrop.duration)}ms ease-out` : 'none';
        dropOv.style.opacity = '1';
        Lab.scaledTimeout(() => {
          dropOv.style.opacity = '0';
          uploadBox.hidden = false;
          let pct = 10;
          const renderUp = () => {
            uploadBox.innerHTML = shouldFail && pct >= 60
              ? `<div style="display:flex;align-items:center;justify-content:space-between;color:var(--danger);"><span>上传中断：共享盘写入超时</span><button type="button" class="tdm-btn js-retry-up" style="height:26px;padding:0 10px;font-size:12px;">重试</button></div>`
              : `<div style="display:flex;justify-content:space-between;margin-bottom:5px;"><strong>20261217_ColdStart_Batch.mf4</strong><span>${pct >= 100 ? '✓ 上传完成' : `已传 ${(pct * 1.2).toFixed(0)} / 120 MB · 剩余约 ${Math.max(1, Math.round((100 - pct) / 18))} 秒`}</span></div><div style="height:6px;border-radius:999px;background:#dce4ef;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${pct >= 100 ? 'var(--success)' : 'var(--brand)'};transition:width 220ms linear;"></div></div>`;
            const retry = uploadBox.querySelector('.js-retry-up');
            if (retry) retry.addEventListener('click', () => simulateUpload(false));
          };
          renderUp();
          upTimer = setInterval(() => {
            pct = Math.min(100, pct + 22);
            renderUp();
            if (pct >= 100 || (shouldFail && pct >= 60)) clearInterval(upTimer);
          }, Math.max(80, Math.round(260 / Lab.timeScale)));
        }, 420);
      }

      box.querySelector('.js-sim-drop').addEventListener('click', () => simulateUpload(false));
      box.querySelector('.js-sim-fail').addEventListener('click', () => simulateUpload(true));
      box.querySelector('.js-sel-clear').addEventListener('click', () => { selected.clear(); renderFiles(); updateSelBar(); });
      box.querySelector('.js-sel-dl').addEventListener('click', () => Lab.toast(`已开始打包下载 ${selected.size} 项文件`));

      renderFiles();
      return {
        replay() { selected.add('file-1'); selected.add('file-2'); renderFiles(); updateSelBar(); simulateUpload(false); },
        interrupt() {
          dropOv.style.opacity = '1';
          Lab.scaledTimeout(() => { dropOv.style.opacity = '0'; }, 180);
          Lab.scaledTimeout(() => { dropOv.style.opacity = '1'; }, 300);
          Lab.scaledTimeout(() => { dropOv.style.opacity = '0'; }, 500);
        },
        reset() { clearInterval(upTimer); selected.clear(); uploadBox.hidden = true; dropOv.style.opacity = '0'; renderFiles(); updateSelBar(); },
        destroy() { clearInterval(upTimer); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 10: 搜索体验与快速连续查询 (FL-011, FL-013, FL-017)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-10'] = function (container, ctx) {
    function renderOne(host, variant) {
      const pSmb = getEffectiveParams('FL-017', variant);
      const pSeg = getEffectiveParams('FL-011', variant);
      const pMenu = getEffectiveParams('FL-013', variant);

      const allRecs = Lab.generateRecords(18);
      const recents = ['WLTC 低温', '800V 超充', 'LVS100', 'NVH 啸叫'];
      let activeTab = 0;

      const box = document.createElement('div');
      box.className = 'tdm-card';
      box.style.cssText = 'display:flex;flex-direction:column;gap:12px;min-height:360px;';
      box.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;position:relative;">
          <div style="position:relative;flex:1;min-width:220px;max-width:340px;">
            <input type="search" class="tdm-input js-q" placeholder="在 STLA-Medium 中搜索…" style="width:100%;padding-right:58px;" />
            <button type="button" class="js-q-clear" hidden style="position:absolute;right:8px;top:6px;width:24px;height:24px;border:0;background:transparent;color:var(--muted);">✕</button>
            <div class="js-recent tdm-glass-l2" style="position:absolute;top:calc(100% + 6px);left:0;right:0;padding:8px;border-radius:12px;display:none;z-index:20;">
              <div style="font-size:11.5px;color:var(--muted);padding:2px 6px 6px;">最近搜索</div>
              ${recents.map((r) => `<button type="button" class="js-rec-term" style="display:block;width:100%;text-align:left;border:0;background:transparent;padding:6px 8px;border-radius:7px;font-size:13px;">${r}</button>`).join('')}
            </div>
          </div>
          <div class="tdm-segmented js-s-tabs">
            <div class="tdm-seg-thumb js-s-thumb" style="width:calc(33.33% - 2px);"></div>
            <button type="button" class="tdm-seg-item active" data-t="0">全部</button>
            <button type="button" class="tdm-seg-item" data-t="1">记录</button>
            <button type="button" class="tdm-seg-item" data-t="2">文件</button>
          </div>
          <span class="js-s-status" style="font-size:12px;color:var(--muted);"></span>
        </div>
        <div class="js-s-results" style="display:grid;gap:6px;"></div>
      `;
      host.appendChild(box);

      const input = box.querySelector('.js-q');
      const clearBtn = box.querySelector('.js-q-clear');
      const recentBox = box.querySelector('.js-recent');
      const resEl = box.querySelector('.js-s-results');
      const statusEl = box.querySelector('.js-s-status');
      const thumb = box.querySelector('.js-s-thumb');

      const tabSpr = new Lab.Spring1D(0, { response: pSeg.response || 0.20, dampingRatio: pSeg.dampingRatio || 1.0, precision: 0.002 });
      tabSpr.onUpdate((v) => { thumb.style.transform = `translate3d(${(v * 100).toFixed(2)}%, 0, 0)`; });

      let debounceTimer = 0, reqSeq = 0;

      function showRecent(show) {
        if (!show) { recentBox.style.display = 'none'; return; }
        recentBox.style.display = 'block';
        if (pMenu.barAnim) {
          recentBox.style.transformOrigin = 'top center';
          recentBox.animate([{ opacity: 0, transform: 'translateY(-4px) scale(0.97)' }, { opacity: 1, transform: 'none' }], { duration: Lab.scaledMs(130), easing: 'cubic-bezier(0.22,1,0.36,1)' });
        }
      }

      function runSearch(q) {
        const seq = ++reqSeq;
        const term = q.trim();
        if (!term) {
          statusEl.textContent = '已恢复默认台账视图';
          resEl.innerHTML = `<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px;">输入关键词（如 <strong>低温</strong>、<strong>800V</strong>、<strong>NVH</strong>）体验搜索与清空延迟差异</div>`;
          return;
        }
        statusEl.textContent = '搜索中…';
        Lab.scaledTimeout(() => {
          if (seq !== reqSeq) return; // stale request cancelled!
          const matched = allRecs.filter((r) => r.name.includes(term) || r.vin.includes(term)).slice(0, 6);
          statusEl.textContent = `找到 ${matched.length} 条匹配（已拦截旧请求）`;
          if (!matched.length) {
            resEl.innerHTML = `<div style="padding:24px;text-align:center;color:var(--muted);font-size:13px;">未找到包含「${term}」的记录或文件</div>`;
            return;
          }
          const hi = (s) => s.replaceAll(term, `<mark style="background:var(--brand);color:#fff;padding:0 3px;border-radius:3px;">${term}</mark>`);
          resEl.innerHTML = matched.map((r) => `<div style="padding:8px 10px;border-radius:9px;border:1px solid var(--divider);display:flex;justify-content:space-between;gap:8px;"><span>${hi(r.name)}</span><span style="color:var(--muted);font-size:12px;">${hi(r.vin)}</span></div>`).join('');
        }, 160);
      }

      input.addEventListener('focus', () => { if (!input.value) showRecent(true); });
      input.addEventListener('blur', () => { setTimeout(() => showRecent(false), 150); });
      input.addEventListener('input', () => {
        clearBtn.hidden = !input.value;
        showRecent(!input.value);
        clearTimeout(debounceTimer);
        const delay = !input.value ? pSmb.clearDebounce : 280;
        if (delay <= 0) runSearch('');
        else debounceTimer = Lab.scaledTimeout(() => runSearch(input.value), delay);
      });
      clearBtn.addEventListener('click', () => {
        input.value = ''; clearBtn.hidden = true; input.focus();
        clearTimeout(debounceTimer);
        if (pSmb.clearDebounce <= 0) runSearch('');
        else debounceTimer = Lab.scaledTimeout(() => runSearch(''), pSmb.clearDebounce);
      });
      box.querySelectorAll('.js-rec-term').forEach((b) => {
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          input.value = b.textContent; clearBtn.hidden = false; showRecent(false);
          runSearch(b.textContent);
        });
      });

      box.querySelectorAll('.js-s-tabs .tdm-seg-item').forEach((b) => {
        b.addEventListener('click', () => {
          activeTab = Number(b.dataset.t);
          box.querySelectorAll('.js-s-tabs .tdm-seg-item').forEach((x, i) => x.classList.toggle('active', i === activeTab));
          if (variant === 'A') {
            thumb.style.transition = 'none';
            thumb.style.transform = `translate3d(${activeTab * 100}%, 0, 0)`;
          } else {
            thumb.style.transition = 'none';
            tabSpr.setTarget(activeTab);
          }
        });
      });

      runSearch('');
      return {
        replay() { input.value = '低温'; clearBtn.hidden = false; runSearch('低温'); },
        interrupt() {
          input.value = '800V'; runSearch('800V');
          Lab.scaledTimeout(() => { input.value = '低温'; runSearch('低温'); }, 80);
          Lab.scaledTimeout(() => { clearBtn.click(); }, 320);
        },
        reset() { clearTimeout(debounceTimer); input.value = ''; clearBtn.hidden = true; runSearch(''); },
        destroy() { clearTimeout(debounceTimer); tabSpr.stop(); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 11: 状态反馈、慢速 SMB 延迟、团队展开与 BrandScene (FL-017, FL-016, FL-008)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-11'] = function (container, ctx) {
    function renderOne(host, variant) {
      const pSmb = getEffectiveParams('FL-017', variant);
      const pTeam = getEffectiveParams('FL-016', variant);

      let latency = 180;
      const box = document.createElement('div');
      box.style.cssText = 'display:grid;gap:12px;';
      box.innerHTML = `
        <div class="tdm-card" style="display:grid;gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
            <strong>慢速公司 SMB 共享盘模拟（当前延迟：<span class="js-lat-val">${latency}ms</span>）</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${[150, 600, 1400].map((ms) => `<button type="button" class="lab-chip-btn js-lat-btn ${ms === latency ? 'active' : ''}" data-ms="${ms}">${ms}ms</button>`).join('')}
              <button type="button" class="tdm-btn tdm-btn-primary js-fetch-btn" style="height:28px;padding:0 12px;font-size:12px;">刷新台账</button>
              <button type="button" class="tdm-btn js-err-btn" style="height:28px;padding:0 10px;font-size:12px;">模拟超时</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <strong style="font-size:14px;">STLA-Medium 试验台账</strong>
            <span class="js-upd-note" style="font-size:12.5px;color:var(--muted);opacity:0;transition:opacity 120ms ease;">正在更新…</span>
          </div>
          <div class="js-smb-body" style="min-height:92px;padding:10px 12px;border-radius:10px;background:var(--pane-bg);border:1px solid var(--divider);transition:opacity 150ms ease;">
            <div>LVS100000001 · WLTC 低温冷启动能耗复测 #1 · 有效</div>
            <div style="margin-top:6px;">LVS101000038 · 高寒坡道起步扭矩响应标定 #2 · 待判定</div>
            <div style="margin-top:6px;">LVS102000075 · 800V 10%-80% 超充温升监测 #3 · 有效</div>
          </div>
        </div>
        <div class="tdm-card" style="display:grid;gap:10px;">
          <strong style="font-size:14px;">团队管理页成员设备展开对比 (FL-016)</strong>
          <div style="border:1px solid var(--divider);border-radius:10px;overflow:hidden;">
            <button type="button" class="js-team-toggle" style="width:100%;display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border:0;background:#fff;font-weight:600;">
              <span>▶ 张伟 (Wei Zhang) · 管理员 · 2 台已批准设备</span>
              <span style="font-size:12px;color:var(--muted);">点击展开/收起</span>
            </button>
            <div class="js-team-grid" style="display:grid;grid-template-rows:0fr;transition:${pTeam.duration ? `grid-template-rows ${Lab.scaledMs(pTeam.duration)}ms cubic-bezier(0.22,1,0.36,1)` : 'none'};">
              <div style="overflow:hidden;">
                <div style="padding:10px 14px;background:var(--pane-bg);border-top:1px solid var(--divider);display:grid;gap:6px;font-size:13px;">
                  <div>💻 STLA-CAL-LT082 (Windows: TA98755) · <span style="color:var(--success);">已批准</span></div>
                  <div>💻 STLA-DYNO-PC14 (Windows: LAB_USER) · <span style="color:var(--success);">已批准</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      host.appendChild(box);

      const updNote = box.querySelector('.js-upd-note');
      const smbBody = box.querySelector('.js-smb-body');
      let showTimer = 0, reqTimer = 0, shownAt = 0;

      function triggerFetch(fail) {
        clearTimeout(showTimer); clearTimeout(reqTimer);
        if (!pSmb.keepOld) {
          smbBody.innerHTML = `<div style="display:grid;gap:10px;"><div class="tdm-skeleton-bar" style="width:100%;"></div><div class="tdm-skeleton-bar" style="width:80%;"></div><div class="tdm-skeleton-bar" style="width:62%;"></div></div>`;
        } else {
          smbBody.style.opacity = '0.72';
        }
        const showUpd = () => { updNote.style.opacity = '1'; shownAt = performance.now(); };
        if (pSmb.updatingDelay <= 0) showUpd();
        else showTimer = Lab.scaledTimeout(showUpd, pSmb.updatingDelay);

        reqTimer = Lab.scaledTimeout(() => {
          clearTimeout(showTimer);
          const hideUpd = () => { updNote.style.opacity = '0'; };
          const elapsed = shownAt ? performance.now() - shownAt : 9999;
          if (shownAt && elapsed < pSmb.minShow) setTimeout(hideUpd, pSmb.minShow - elapsed);
          else hideUpd();
          shownAt = 0;
          smbBody.style.opacity = '1';
          if (fail) {
            smbBody.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;color:var(--danger);"><span>读取共享盘失败：网络连接超时</span><button type="button" class="tdm-btn js-retry-smb" style="height:28px;padding:0 10px;font-size:12px;">原地重试</button></div>`;
            smbBody.querySelector('.js-retry-smb').addEventListener('click', () => triggerFetch(false));
          } else {
            smbBody.innerHTML = `<div>LVS100000001 · WLTC 低温冷启动能耗复测 #1 · 有效 <small style="color:var(--muted);">(${new Date().toLocaleTimeString('zh-CN')})</small></div><div style="margin-top:6px;">LVS101000038 · 高寒坡道起步扭矩响应标定 #2 · 待判定</div><div style="margin-top:6px;">LVS102000075 · 800V 10%-80% 超充温升监测 #3 · 有效</div>`;
          }
        }, latency);
      }

      box.querySelectorAll('.js-lat-btn').forEach((b) => {
        b.addEventListener('click', () => {
          box.querySelectorAll('.js-lat-btn').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
          latency = Number(b.dataset.ms);
          box.querySelector('.js-lat-val').textContent = latency + 'ms';
        });
      });
      box.querySelector('.js-fetch-btn').addEventListener('click', () => triggerFetch(false));
      box.querySelector('.js-err-btn').addEventListener('click', () => triggerFetch(true));

      let teamOpen = false;
      const teamGrid = box.querySelector('.js-team-grid');
      box.querySelector('.js-team-toggle').addEventListener('click', () => {
        teamOpen = !teamOpen;
        teamGrid.style.gridTemplateRows = teamOpen ? '1fr' : '0fr';
      });

      return {
        replay() { triggerFetch(false); box.querySelector('.js-team-toggle').click(); },
        interrupt() { box.querySelector('.js-team-toggle').click(); Lab.scaledTimeout(() => box.querySelector('.js-team-toggle').click(), 100); },
        reset() { clearTimeout(showTimer); clearTimeout(reqTimer); updNote.style.opacity = '0'; smbBody.style.opacity = '1'; teamOpen = false; teamGrid.style.gridTemplateRows = '0fr'; },
        destroy() { clearTimeout(showTimer); clearTimeout(reqTimer); },
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };

  /* =========================================================================
   * SCENARIO 12: Liquid Glass 材质与光学实验室 (FL-007)
   * ========================================================================= */
  Lab.ScenarioRenderers['sc-12'] = function (container, ctx) {
    function renderOne(host, variant, compact) {
      const p = getEffectiveParams('FL-007', variant);
      let reducedTrans = false;

      const box = document.createElement('div');
      box.style.cssText = 'position:relative;height:' + (compact ? '360px' : '440px') + ';border-radius:16px;overflow:hidden;border:1px solid #c5d4e6;background:linear-gradient(125deg,#a9c8ef 0%,#e5eefa 38%,#c7e7ec 72%,#d6dcfb 100%);';
      box.innerHTML = `
        <header class="js-g-bar" style="position:absolute;top:14px;left:16px;right:16px;height:52px;padding:0 18px;border-radius:21px;display:flex;align-items:center;justify-content:space-between;z-index:10;transition:background-color 160ms ease,box-shadow 160ms ease;">
          <div style="display:flex;align-items:center;gap:10px;">
            <strong style="color:#1c2940;font-size:13.5px;">STLA-TDM / Liquid Glass 工具栏</strong>
            <span style="font-size:12px;color:#40546d;">blur ${p.blur}px · sat ${p.saturate}%</span>
          </div>
          <button type="button" class="lab-chip-btn js-rt-toggle" style="height:26px;">减少透明降级</button>
        </header>
        <div class="js-g-scroll" style="height:100%;overflow-y:auto;padding:82px 18px 24px;display:grid;gap:12px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div class="js-g-card" style="padding:16px;border-radius:16px;">
              <strong style="display:block;margin-bottom:4px;color:#1c2940;">Level-2 侧边栏/抽屉玻璃</strong>
              <span style="font-size:12.5px;color:#40546d;">文字对比度底线 ≥ 4.5:1，带 1px 连续内高光与环境柔影。</span>
            </div>
            <div class="tdm-card" style="padding:16px;">
              <strong style="display:block;margin-bottom:4px;">实体数据卡（绝不透明）</strong>
              <span style="font-size:12.5px;color:var(--muted);">表格、表单、项目卡片始终保持纯白高可读实体层。</span>
            </div>
          </div>
          <div style="height:140px;border-radius:16px;padding:18px;color:#fff;background:linear-gradient(120deg,#1f3575,#3566b8,#1f7a6d);display:flex;flex-direction:column;justify-content:center;">
            <strong style="font-size:16px;">高饱和深色滚动背景测试区</strong>
            <span style="font-size:13px;opacity:0.9;margin-top:4px;">上下滚动让此深色带穿过顶部玻璃工具栏，直接检验文字对比度与光学透色质量。</span>
          </div>
          <div class="tdm-card" style="height:180px;">
            <strong>高密度数据文本区</strong>
            <p style="font-size:13px;color:var(--muted);line-height:1.7;">LVS100000001 · WLTC 低温冷启动能耗复测 · 98kWh NMC811 · -25℃ · COP 2.45 · 电池均衡日志已校验通过。向下滚动观察玻璃工具栏底色自动加深与柔和边影。</p>
          </div>
        </div>
      `;
      host.appendChild(box);

      const bar = box.querySelector('.js-g-bar');
      const card = box.querySelector('.js-g-card');
      const scroller = box.querySelector('.js-g-scroll');

      function apply(scrolled) {
        if (reducedTrans) {
          bar.style.background = '#eef3f8';
          bar.style.backdropFilter = 'none';
          bar.style.boxShadow = 'inset 0 0 0 1px #b8c6d8, 0 4px 14px rgba(24,46,80,0.12)';
          card.style.background = '#eef3f8';
          card.style.backdropFilter = 'none';
          return;
        }
        const alpha = scrolled ? p.scrolledAlpha : p.tintAlpha;
        bar.style.background = p.specular
          ? `linear-gradient(180deg, rgba(255,255,255,${Math.min(0.95, alpha + 0.16)}), rgba(235,244,254,${alpha}))`
          : `rgba(246, 250, 255, ${alpha})`;
        bar.style.backdropFilter = `blur(${p.blur}px) saturate(${p.saturate}%)`;
        bar.style.boxShadow = `inset 0 0 0 1px rgba(255,255,255,${p.highlightAlpha}), inset 0 1px 0 rgba(255,255,255,${Math.min(1, p.highlightAlpha + 0.2)}), inset 0 0 0 1px #506f8c19, ${scrolled ? '0 8px 28px -8px rgba(24,46,80,0.24)' : '0 2px 8px rgba(24,46,80,0.10)'}`;
        card.style.background = `rgba(230, 240, 250, 0.58)`;
        card.style.backdropFilter = `blur(${Math.max(8, p.blur)}px) saturate(${p.saturate}%)`;
        card.style.boxShadow = `inset 0 0 0 1px rgba(255,255,255,${p.highlightAlpha}), inset 0 0 0 1px #506f8c19, var(--glass-lift)`;
      }
      apply(false);
      scroller.addEventListener('scroll', () => apply(scroller.scrollTop > 16), { passive: true });
      box.querySelector('.js-rt-toggle').addEventListener('click', (e) => {
        reducedTrans = !reducedTrans;
        e.currentTarget.classList.toggle('active', reducedTrans);
        apply(scroller.scrollTop > 16);
      });

      return {
        replay() { scroller.scrollTo({ top: scroller.scrollTop > 10 ? 0 : 180, behavior: 'smooth' }); },
        interrupt() { scroller.scrollTo({ top: 180, behavior: 'smooth' }); Lab.scaledTimeout(() => scroller.scrollTo({ top: 0, behavior: 'smooth' }), 320); },
        reset() { reducedTrans = false; scroller.scrollTop = 0; apply(false); },
        destroy() {},
      };
    }
    return ctx.viewMode === 'compare' ? makeCompareWrapper(container, renderOne) : renderOne(container, ctx.variant, false);
  };
})(window);
