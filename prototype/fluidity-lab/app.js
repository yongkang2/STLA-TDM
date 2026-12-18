(function (global) {
  'use strict';

  const Lab = (global.FluidityLab = global.FluidityLab || {});

  const state = {
    navMode: 'scenarios', // 'scenarios' | 'workflows' | 'fl'
    activeScenarioId: 'sc-04', // Start on Drawer Interrupt Lab for immediate wow factor!
    activeWorkflowId: 'wf-1',
    activeFlId: 'FL-005',
    variant: 'B', // 'A' | 'B' | 'C' | 'custom'
    workflowPreset: 'B', // 'A' | 'B' | 'C' | 'mixed'
    viewMode: 'single', // 'single' | 'compare'
    inspTab: 'decision', // 'decision' | 'params' | 'matrix'
    pureMode: false,
    leftCollapsed: false,
    rightCollapsed: false,
    looping: false,
    loopTimer: 0,
    filterPriority: 'all',
    filterStatus: 'all',
    filterCategory: 'all',
    activeHandle: null,
  };

  function getActiveFl() {
    return Lab.FL_ITEMS.find((x) => x.id === state.activeFlId) || Lab.FL_ITEMS[0];
  }

  function updateProgress() {
    const s = Lab.DecisionStore.getStats();
    document.getElementById('decision-progress-text').textContent = `${s.decided} / ${s.total}`;
    document.getElementById('decision-progress-fill').style.width = `${Math.round((s.decided / s.total) * 100)}%`;
    document.getElementById('stat-decided').textContent = `已选 ${s.decided}`;
    document.getElementById('stat-discuss').textContent = `待讨论 ${s.discuss}`;
    document.getElementById('stat-undecided').textContent = `未选 ${s.undecided}`;
  }

  function renderNavList() {
    const list = document.getElementById('lab-nav-list');
    const flFilters = document.getElementById('fl-filters');
    flFilters.hidden = state.navMode !== 'fl';
    list.innerHTML = '';

    if (state.navMode === 'scenarios') {
      for (const sc of Lab.SCENARIOS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lab-nav-item' + (state.activeScenarioId === sc.id ? ' active' : '');
        const allDecided = sc.flIds.every((id) => { const c = Lab.DecisionStore.get(id).choice; return c && c !== 'discuss'; });
        const hasDiscuss = sc.flIds.some((id) => Lab.DecisionStore.get(id).choice === 'discuss');
        btn.innerHTML = `<span class="lab-nav-num">${sc.num}</span><span class="lab-nav-item-text">${sc.name}</span><span class="lab-badge-dot ${allDecided ? 'decided' : hasDiscuss ? 'discuss' : ''}"></span>`;
        btn.addEventListener('click', () => {
          state.activeScenarioId = sc.id;
          state.activeFlId = sc.flIds[0];
          renderAll();
        });
        list.appendChild(btn);
      }
    } else if (state.navMode === 'workflows') {
      for (const wf of Lab.WORKFLOWS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lab-nav-item' + (state.activeWorkflowId === wf.id ? ' active' : '');
        btn.innerHTML = `<span class="lab-nav-num">${wf.num}</span><span class="lab-nav-item-text">${wf.name}</span>`;
        btn.addEventListener('click', () => {
          state.activeWorkflowId = wf.id;
          renderAll();
        });
        list.appendChild(btn);
      }
    } else {
      const filtered = Lab.FL_ITEMS.filter((item) => {
        if (state.filterPriority !== 'all' && item.priority !== state.filterPriority) return false;
        if (state.filterCategory !== 'all' && item.category !== state.filterCategory) return false;
        const c = Lab.DecisionStore.get(item.id).choice;
        if (state.filterStatus === 'decided' && (!c || c === 'discuss')) return false;
        if (state.filterStatus === 'undecided' && c) return false;
        if (state.filterStatus === 'discuss' && c !== 'discuss') return false;
        return true;
      });
      for (const item of filtered) {
        const d = Lab.DecisionStore.get(item.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lab-nav-item' + (state.activeFlId === item.id ? ' active' : '');
        btn.innerHTML = `<span class="lab-nav-num">${item.id}</span><span class="lab-nav-item-text">${item.name}</span><span class="lab-badge-dot ${d.choice === 'discuss' ? 'discuss' : d.choice ? 'decided' : ''}"></span>`;
        btn.addEventListener('click', () => {
          state.activeFlId = item.id;
          state.activeScenarioId = item.scenarioId;
          renderAll();
        });
        list.appendChild(btn);
      }
    }
  }

  function renderStage() {
    if (state.activeHandle && state.activeHandle.destroy) state.activeHandle.destroy();
    state.activeHandle = null;
    const stage = document.getElementById('lab-stage');
    stage.innerHTML = '';

    if (state.navMode === 'workflows') {
      const wf = Lab.WORKFLOWS.find((w) => w.id === state.activeWorkflowId) || Lab.WORKFLOWS[0];
      const hdr = document.createElement('div');
      hdr.className = 'stage-header';
      hdr.innerHTML = `<div><h1>${wf.num} · ${wf.name}</h1><p>多组件真实协同综合体验（支持切换全部 A/B/C 或我的逐项混合选择）</p></div>`;
      stage.appendChild(hdr);
      state.activeHandle = Lab.renderWorkflow(stage, wf.id, {
        variant: state.variant,
        workflowPreset: state.workflowPreset,
        setWorkflowPreset(m) { state.workflowPreset = m; renderStage(); },
      });
      return;
    }

    const sc = Lab.SCENARIOS.find((s) => s.id === state.activeScenarioId) || Lab.SCENARIOS[0];
    const hdr = document.createElement('div');
    hdr.className = 'stage-header';
    hdr.innerHTML = `
      <div>
        <h1>${sc.num}. ${sc.name}</h1>
        <p>${sc.desc}</p>
      </div>
      <div class="stage-tags">
        ${sc.flIds.map((id) => {
          const fl = Lab.FL_ITEMS.find((x) => x.id === id);
          return `<button type="button" class="fl-pill ${fl.priority.toLowerCase()}" data-pick-fl="${id}" style="border:0;cursor:pointer;${id === state.activeFlId ? 'box-shadow:0 0 0 2px var(--brand);' : ''}">${id} · ${fl.priority}</button>`;
        }).join('')}
      </div>
    `;
    stage.appendChild(hdr);
    hdr.querySelectorAll('[data-pick-fl]').forEach((b) => {
      b.addEventListener('click', () => { state.activeFlId = b.dataset.pickFl; renderInspector(); renderStage(); });
    });

    const renderer = Lab.ScenarioRenderers[sc.id];
    if (renderer) {
      state.activeHandle = renderer(stage, {
        variant: state.variant,
        viewMode: state.viewMode,
        activeFlId: state.activeFlId,
      });
    }
  }

  function renderInspector() {
    const body = document.getElementById('lab-inspector-body');
    const fl = getActiveFl();
    const saved = Lab.DecisionStore.get(fl.id);
    const catLabels = {
      interactive: '1. 独立交互原型直观体验',
      combined: '2. 多组件联合体验',
      'perf-exp': '3. 真实程序性能实验验证',
      'arch-only': '4. 纯底层技术优化（附实验计划）',
    };

    if (state.inspTab === 'decision') {
      const opts = [
        { val: 'A', label: 'A 保留当前方案', sub: fl.variants.A?.label || '' },
        { val: 'B', label: 'B 推荐方案（Apple 平衡）', sub: fl.variants.B?.label || '' },
        ...(fl.variants.C ? [{ val: 'C', label: 'C 极致方案（Apple 原生级）', sub: fl.variants.C.label }] : []),
        { val: 'custom', label: '自定义方案（保存右侧参数）', sub: '使用实时参数面板调定的精确数值' },
        { val: 'skip', label: '暂不修改', sub: '保持现状，后续再议' },
        { val: 'discuss', label: '待讨论', sub: '标记以便后续进一步研讨' },
      ];
      body.innerHTML = `
        <div class="insp-card">
          <h3><span>${fl.id} · ${fl.priority}</span><span class="fl-pill ${fl.vdConflict.includes('冲突') ? 'conflict' : ''}">${fl.vdConflict}</span></h3>
          <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">${fl.name}</div>
          <dl class="insp-kv">
            <dt>所属组件</dt><dd>${fl.component}</dd>
            <dt>验证分类</dt><dd>${catLabels[fl.category]}</dd>
            <dt>当前问题</dt><dd>${fl.currentProblem}</dd>
            <dt>改进说明</dt><dd>${fl.improvement}</dd>
            <dt>推荐理由</dt><dd>${fl.recommendedReason}</dd>
            <dt>性能成本</dt><dd>${fl.perfCost}</dd>
            <dt>开发难度</dt><dd>${fl.devDifficulty} · 底层架构变更: <strong>${fl.archChange ? '是' : '否'}</strong></dd>
          </dl>
        </div>
        <div class="insp-card">
          <h3>我的最终选择 <span style="font-size:11.5px;color:var(--muted);font-weight:500;">自动保存含精确参数</span></h3>
          <div class="decision-options">
            ${opts.map((o) => `
              <label class="decision-opt ${saved.choice === o.val ? 'selected' : ''}">
                <input type="radio" name="fl-decision" value="${o.val}" ${saved.choice === o.val ? 'checked' : ''} />
                <div>
                  <div>${o.label}</div>
                  ${o.sub ? `<div style="font-size:11.5px;color:var(--muted);font-weight:400;">${o.sub}</div>` : ''}
                </div>
              </label>
            `).join('')}
          </div>
          <label style="display:grid;gap:4px;font-size:12px;color:var(--muted);margin-top:8px;">
            <span>个人备注（如特定调整想法）</span>
            <textarea class="decision-notes" id="inp-note" placeholder="输入对该项的体验感受或修改意见…">${saved.note || ''}</textarea>
          </label>
        </div>
      `;
      body.querySelectorAll('input[name="fl-decision"]').forEach((radio) => {
        radio.addEventListener('change', () => {
          Lab.DecisionStore.setChoice(fl.id, radio.value);
          if (['A', 'B', 'C', 'custom'].includes(radio.value)) {
            state.variant = radio.value;
            syncControlBar();
            renderStage();
          }
          updateProgress();
          renderNavList();
          renderInspector();
          Lab.toast(`已保存 ${fl.id} 选择：${radio.value}`);
        });
      });
      body.querySelector('#inp-note').addEventListener('input', (e) => {
        Lab.DecisionStore.setNote(fl.id, e.target.value);
      });
    } else if (state.inspTab === 'params') {
      const custom = Lab.DecisionStore.getCustomParams(fl.id);
      const baseA = fl.variants.A || {};
      const schema = fl.paramsSchema || [];
      body.innerHTML = `
        <div class="insp-card">
          <h3>${fl.id} 实时动效参数调节</h3>
          <p style="margin:0 0 10px;font-size:12px;color:var(--muted);">调整后立即切至「自定义」生效，可点击顶部「重播 / 打断测试」实时感受。</p>
          <div id="param-controls">
            ${schema.map((p) => {
              const val = custom[p.key] !== undefined ? custom[p.key] : (baseA[p.key] ?? '');
              if (p.type === 'select') {
                return `<div class="param-row"><div class="param-row-head"><label>${p.label}</label><code>${val}</code></div><select data-pkey="${p.key}">${p.options.map((o) => `<option value="${o}" ${String(val) === String(o) ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
              }
              return `<div class="param-row"><div class="param-row-head"><label>${p.label}</label><code data-pval="${p.key}">${val}</code></div><input type="range" data-pkey="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" /></div>`;
            }).join('')}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="lab-btn lab-btn-primary" id="btn-save-custom">保存为我的最终选择</button>
            <button type="button" class="lab-btn" id="btn-reset-custom">恢复推荐默认</button>
            <button type="button" class="lab-btn" id="btn-copy-params">复制参数 JSON</button>
          </div>
        </div>
        <div class="insp-card">
          <h3>与当前正式程序 (A) 参数差异</h3>
          <div class="param-diff" id="param-diff-box">${JSON.stringify({ currentA: baseA, custom }, null, 2)}</div>
        </div>
      `;
      body.querySelectorAll('[data-pkey]').forEach((ctrl) => {
        ctrl.addEventListener('input', () => {
          const k = ctrl.dataset.pkey;
          const v = ctrl.type === 'range' ? Number(ctrl.value) : ctrl.value;
          custom[k] = v;
          const code = body.querySelector(`[data-pval="${k}"]`);
          if (code) code.textContent = String(v);
          Lab.DecisionStore.setCustomParams(fl.id, custom);
          state.variant = 'custom';
          syncControlBar();
          renderStage();
          document.getElementById('param-diff-box').textContent = JSON.stringify({ currentA: baseA, custom }, null, 2);
        });
      });
      body.querySelector('#btn-save-custom').addEventListener('click', () => {
        Lab.DecisionStore.setCustomParams(fl.id, custom);
        Lab.DecisionStore.setChoice(fl.id, 'custom');
        updateProgress(); renderNavList();
        Lab.toast(`已将 ${fl.id} 自定义参数保存为最终决定`);
      });
      body.querySelector('#btn-reset-custom').addEventListener('click', () => {
        Lab.DecisionStore.setCustomParams(fl.id, { ...(fl.variants.B || fl.variants.A) });
        renderInspector(); renderStage();
      });
      body.querySelector('#btn-copy-params').addEventListener('click', () => {
        navigator.clipboard?.writeText(JSON.stringify(custom, null, 2));
        Lab.toast('已复制当前参数 JSON');
      });
    } else {
      // FL Coverage Matrix (4 categories)
      const groups = [
        { key: 'interactive', title: '1. 独立交互原型直观体验' },
        { key: 'combined', title: '2. 多组件联合体验' },
        { key: 'perf-exp', title: '3. 真实程序性能实验验证' },
        { key: 'arch-only', title: '4. 纯底层技术优化（需真实程序验证）' },
      ];
      body.innerHTML = groups.map((g) => {
        const items = Lab.FL_ITEMS.filter((x) => x.category === g.key);
        return `
          <div class="insp-card">
            <h3>${g.title} (${items.length})</h3>
            <div style="display:grid;gap:6px;">
              ${items.map((x) => {
                const d = Lab.DecisionStore.get(x.id).choice;
                return `<button type="button" class="lab-nav-item" data-jump-fl="${x.id}" style="padding:6px 8px;border:1px solid var(--divider);"><span class="lab-nav-num">${x.id}</span><span class="lab-nav-item-text">${x.name}</span><span style="font-size:11px;font-weight:700;color:${d ? 'var(--success)' : 'var(--muted)'};">${d || '未选'}</span></button>`;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');
      body.querySelectorAll('[data-jump-fl]').forEach((b) => {
        b.addEventListener('click', () => {
          const flTarget = Lab.FL_ITEMS.find((x) => x.id === b.dataset.jumpFl);
          state.activeFlId = flTarget.id;
          state.activeScenarioId = flTarget.scenarioId;
          state.navMode = 'scenarios';
          state.inspTab = 'decision';
          syncNavTabs();
          syncInspTabs();
          renderAll();
        });
      });
    }
  }

  function syncControlBar() {
    document.querySelectorAll('[data-variant]').forEach((b) => b.classList.toggle('active', b.dataset.variant === state.variant));
    document.querySelectorAll('[data-view-mode]').forEach((b) => b.classList.toggle('active', b.dataset.viewMode === state.viewMode));
    const root = document.getElementById('lab-root');
    root.classList.toggle('left-collapsed', state.leftCollapsed);
    root.classList.toggle('right-collapsed', state.rightCollapsed);
    root.classList.toggle('pure-mode', state.pureMode);
    document.getElementById('btn-expand-left').hidden = !state.leftCollapsed;
    document.getElementById('btn-exit-pure').hidden = !state.pureMode;
  }

  function syncNavTabs() {
    document.querySelectorAll('[data-nav-mode]').forEach((b) => b.classList.toggle('active', b.dataset.navMode === state.navMode));
  }
  function syncInspTabs() {
    document.querySelectorAll('[data-insp-tab]').forEach((b) => b.classList.toggle('active', b.dataset.inspTab === state.inspTab));
  }

  function renderAll() {
    updateProgress();
    syncControlBar();
    renderNavList();
    renderStage();
    renderInspector();
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function init() {
    // Nav mode tabs
    document.querySelectorAll('[data-nav-mode]').forEach((b) => {
      b.addEventListener('click', () => { state.navMode = b.dataset.navMode; syncNavTabs(); renderAll(); });
    });
    // Inspector tabs
    document.querySelectorAll('[data-insp-tab]').forEach((b) => {
      b.addEventListener('click', () => { state.inspTab = b.dataset.inspTab; syncInspTabs(); renderInspector(); });
    });
    // Variant buttons
    document.querySelectorAll('[data-variant]').forEach((b) => {
      b.addEventListener('click', () => { state.variant = b.dataset.variant; syncControlBar(); renderStage(); });
    });
    // View mode buttons
    document.querySelectorAll('[data-view-mode]').forEach((b) => {
      b.addEventListener('click', () => { state.viewMode = b.dataset.viewMode; syncControlBar(); renderStage(); });
    });
    // Playback controls
    document.getElementById('btn-replay').addEventListener('click', () => state.activeHandle?.replay?.());
    document.getElementById('btn-interrupt').addEventListener('click', () => state.activeHandle?.interrupt?.());
    document.getElementById('btn-reset').addEventListener('click', () => state.activeHandle?.reset?.());
    document.getElementById('btn-loop').addEventListener('click', (e) => {
      state.looping = !state.looping;
      e.currentTarget.classList.toggle('active', state.looping);
      clearInterval(state.loopTimer);
      if (state.looping) {
        state.activeHandle?.replay?.();
        state.loopTimer = setInterval(() => state.activeHandle?.replay?.(), Math.max(800, Math.round(1800 / Lab.timeScale)));
      }
    });
    document.getElementById('select-speed').addEventListener('change', (e) => {
      Lab.timeScale = Number(e.target.value);
      Lab.toast(`播放速度已切换至 ${Lab.timeScale}x`);
    });

    // Panels & Pure mode
    document.getElementById('btn-collapse-left').addEventListener('click', () => { state.leftCollapsed = true; syncControlBar(); });
    document.getElementById('btn-expand-left').addEventListener('click', () => { state.leftCollapsed = false; syncControlBar(); });
    document.getElementById('btn-toggle-right').addEventListener('click', () => { state.rightCollapsed = !state.rightCollapsed; syncControlBar(); });
    document.getElementById('btn-pure-mode').addEventListener('click', () => { state.pureMode = true; syncControlBar(); });
    document.getElementById('btn-exit-pure').addEventListener('click', () => { state.pureMode = false; syncControlBar(); });

    // Performance HUD (off by default)
    const hud = document.getElementById('perf-hud');
    const toggleHud = () => {
      const show = hud.hidden;
      hud.hidden = !show;
      document.getElementById('btn-perf-hud').classList.toggle('active', show);
      if (show) Lab.perfHUD.start(); else Lab.perfHUD.stop();
    };
    document.getElementById('btn-perf-hud').addEventListener('click', toggleHud);
    document.getElementById('btn-perf-close').addEventListener('click', toggleHud);
    document.getElementById('btn-perf-reset').addEventListener('click', () => Lab.perfHUD.reset());

    // FL filters
    document.getElementById('filter-priority').addEventListener('change', (e) => { state.filterPriority = e.target.value; renderNavList(); });
    document.getElementById('filter-status').addEventListener('change', (e) => { state.filterStatus = e.target.value; renderNavList(); });
    document.getElementById('filter-category').addEventListener('change', (e) => { state.filterCategory = e.target.value; renderNavList(); });

    // Exports
    document.getElementById('btn-export-md').addEventListener('click', () => {
      downloadFile('stla-tdm-fluidity-decisions.md', Lab.DecisionStore.exportMarkdown(), 'text/markdown;charset=utf-8');
      Lab.toast('已导出 Markdown 决策文档');
    });
    document.getElementById('btn-export-json').addEventListener('click', () => {
      downloadFile('stla-tdm-fluidity-decisions.json', Lab.DecisionStore.exportJSON(), 'application/json;charset=utf-8');
      Lab.toast('已导出 JSON 决策配置');
    });
    document.getElementById('btn-copy-decisions').addEventListener('click', () => {
      navigator.clipboard?.writeText(Lab.DecisionStore.exportMarkdown());
      Lab.toast('已一键复制全部最终决定 (Markdown)');
    });

    // Keyboard shortcuts (ignore when typing in inputs/textareas)
    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === '1') { state.variant = 'A'; syncControlBar(); renderStage(); }
      else if (e.key === '2') { state.variant = 'B'; syncControlBar(); renderStage(); }
      else if (e.key === '3') { state.variant = 'C'; syncControlBar(); renderStage(); }
      else if (e.key === '4') { state.variant = 'custom'; syncControlBar(); renderStage(); }
      else if (e.key === ' ') { e.preventDefault(); state.activeHandle?.replay?.(); }
      else if (e.key.toLowerCase() === 'r') { state.activeHandle?.reset?.(); }
      else if (e.key.toLowerCase() === 'f') { state.pureMode = !state.pureMode; syncControlBar(); }
      else if (e.key === 'Escape' && state.pureMode) { state.pureMode = false; syncControlBar(); }
      else if (e.key.toLowerCase() === 'p') { toggleHud(); }
      else if (e.key === '[') { state.leftCollapsed = !state.leftCollapsed; syncControlBar(); }
      else if (e.key === ']') { state.rightCollapsed = !state.rightCollapsed; syncControlBar(); }
    });

    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
