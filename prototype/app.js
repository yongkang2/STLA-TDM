"use strict";

const $ = (id) => document.getElementById(id);
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const headings = ["试验名称", "试验日期", "VIN", "车型", "执行工程师", "有效性", "附件"];
const secondaryColumns = new Set([2, 3, 4, 6]);
const vehicleGroups = {
  BYD01: { "低温标定": ["2026 冬试", "冷起动复验"], "能耗验证": ["道路负荷"] },
  LINK08: { "动力性": ["扭矩响应"], "能耗验证": ["道路负荷"] }
};
const names = ["0 °C 冷起动复验", "−10 °C WLTC 道路负荷复测", "0 °C 怠速稳定性", "预热后再启动", "−7 °C 冷浸后起动", "低温扭矩响应复测", "−10 °C 冷起动基线", "低温滑行试验", "动力响应 A/B 复验", "电池升温策略标定"];
const engineers = ["周晨", "林骁", "顾宁", "陆遥"];
const currentUser = "周晨";
const files = new Map();
let fileId = 0;

const pad = (n) => String(n).padStart(2, "0");
const timeText = (date) => date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate())
  + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());

function attachment(name, content, uploader, comment = "", time = timeText(new Date())) {
  const id = ++fileId;
  const blob = content instanceof Blob ? content : new Blob([content], { type: "text/plain;charset=utf-8" });
  files.set(id, URL.createObjectURL(blob));
  return { id, name, uploader, comment, time };
}

function sample(vehicle, category, name, index) {
  const date = "2026-11-" + String(Math.max(1, 25 - index)).padStart(2, "0");
  const engineer = engineers[index % engineers.length];
  return {
    id: "sample-" + vehicle + "-" + category + "-" + index,
    vehicle, category, name, date,
    vin: "DEMO0TDM0N" + String((index % 5) + 21).padStart(7, "0"),
    engineer,
    validity: index % 5 === 1 ? "待判定" : index % 5 === 4 ? "无效" : "有效",
    batteryConfig: "",
    comment: index === 0 ? "补传温度记录后复核试验条件。" : "",
    attachments: index % 3 === 0
      ? [attachment("原始采集/试验记录.txt", "STLA-TDM 合成试验记录\n" + name, engineer, "", date + " 09:00")]
      : []
  };
}

const records = Array.from({ length: 28 }, (_, i) =>
  sample("BYD01", "2026 冬试", names[i % names.length] + (i >= 10 ? " · 补测 " + (i - 9) : ""), i)
);
records.push(sample("BYD01", "道路负荷", "道路负荷复测", 0), sample("LINK08", "扭矩响应", "踏板阶跃响应复验", 0));
const resourceLists = new Map();
for (const vehicle of Object.keys(vehicleGroups)) {
  resourceLists.set(vehicle, [
    { ...attachment("试验登记模板.csv", "\uFEFF试验名称,试验日期,VIN,执行工程师\n"), folder: "试验模板", date: "2026-11-25", engineer: "周晨" },
    { ...attachment("试验数据归档说明.txt", "仅用于演示。请将试验原件归到对应记录。"), folder: "操作说明", date: "2026-11-21", engineer: "林骁" }
  ]);
}

const demoRoute = new URLSearchParams(window.location.search);
let layout = demoRoute.get("layout") === "horizontal" ? "horizontal" : "sidebar";
let vehicle = "BYD01";
let category = "2026 冬试";
let resource = false;
let query = "";
let ascending = false;
let page = 1;
let debounce;
let composing = false;
let dirty = false;
let noticeTimer;
let activeNotice;
let returnFocus;

const panel = $("panel");

function tell(message) {
  clearTimeout(noticeTimer);
  if (activeNotice) activeNotice.textContent = "";
  const target = panel.open ? $("panel-notice") : $("notice");
  activeNotice = target;
  target.textContent = message;
  noticeTimer = setTimeout(() => { target.textContent = ""; }, 3600);
}

function navButton(label, current, action) {
  return '<button type="button" class="ghost nav-item" data-nav="' + escape(action) + '"'
    + (current ? ' aria-current="page"' : '') + ">" + escape(label) + "</button>";
}

function chooseLayout(value) {
  layout = value;
  const horizontal = layout === "horizontal";
  $("workspace").classList.toggle("horizontal-layout", horizontal);
  $("vehicle-label").classList.toggle("sr-only", !horizontal);
  $("layout-sidebar").setAttribute("aria-pressed", String(!horizontal));
  $("layout-horizontal").setAttribute("aria-pressed", String(horizontal));
  renderNavigation();
}

function renderNavigation() {
  if (layout === "horizontal") {
    const groups = Object.entries(vehicleGroups[vehicle]).map(([group, categories]) =>
      '<optgroup label="' + escape(group) + '">' + categories.map((name) =>
        '<option' + (category === name ? " selected" : "") + ">" + escape(name) + "</option>").join("") + "</optgroup>"
    ).join("");
    $("navigation").innerHTML = '<div class="category-picker"' + (resource ? " hidden" : "") + '>'
      + '<label for="category-picker">试验分类</label><select id="category-picker">' + groups + "</select></div>"
      + '<div class="scope-views" role="group" aria-label="查看内容">'
      + navButton("试验台账", !resource, category) + navButton("车型资源库", resource, "resources") + "</div>";
    return;
  }
  let markup = '<p class="nav-label">试验台账</p>';
  for (const [group, categories] of Object.entries(vehicleGroups[vehicle])) {
    markup += '<div class="nav-branch"><p>' + escape(group) + "</p>"
      + categories.map((name) => navButton(name, !resource && category === name, name)).join("") + "</div>";
  }
  $("navigation").innerHTML = markup + '<div class="nav-resource">'
    + navButton("车型资源库", resource, "resources") + "</div>";
}

function renderScope() {
  const group = Object.keys(vehicleGroups[vehicle]).find((key) => vehicleGroups[vehicle][key].includes(category));
  const first = Object.values(vehicleGroups[vehicle])[0][0];
  const crumbs = resource ? [[vehicle, null]] : [[vehicle, first], ["试验台账", first], [group, vehicleGroups[vehicle][group][0]]];
  $("path").innerHTML = crumbs.map(([label, target]) => target
    ? '<button type="button" class="link-button" data-crumb="' + escape(target) + '">' + escape(label) + "</button>"
    : escape(label)).join(" / ");
  $("records-table").classList.toggle("ledger-table", !resource);
  $("page-title").textContent = resource ? "车型资源库" : category;
  $("page-actions").hidden = resource;
  for (const id of ["dates-toggle", "validity", "more-toggle"]) $(id).hidden = resource;
  const searchLabel = resource ? "搜索文件名" : "VIN 或试验名称";
  $("query").placeholder = searchLabel;
  $("query").setAttribute("aria-label", searchLabel);
  renderNavigation();
  renderTable();
}

$("path").addEventListener("click", (event) => {
  const target = event.target.closest("[data-crumb]");
  if (!target) return;
  resource = false;
  category = target.dataset.crumb;
  resetFilters();
  renderScope();
  $("page-title").focus();
});

function resetFilters() {
  $("filters").reset();
  clearTimeout(debounce);
  $("table-region").removeAttribute("aria-busy");
  query = "";
  page = 1;
  $("clear-query").hidden = true;
  for (const id of ["dates", "more"]) {
    $(id).hidden = true;
    $(id + "-toggle").setAttribute("aria-expanded", "false");
  }
}

function matches(record) {
  const from = $("date-from").value;
  const to = $("date-to").value;
  return (record.name + " " + record.vin).toLowerCase().includes(query)
    && (!$("validity").value || $("validity").value === record.validity)
    && (!$("engineer").value || $("engineer").value === record.engineer)
    && (!from || from <= record.date) && (!to || to >= record.date);
}

function isActive(item) {
  return !item.withdrawn;
}

function downloadLink(item) {
  const filename = escape(item.name.split("/").pop());
  return '<a href="' + escape(files.get(item.id)) + '" download="' + filename + '" aria-label="下载 ' + filename + '">下载</a>';
}

function setFieldError(field, feedback, message) {
  feedback.textContent = message;
  field.setAttribute("aria-invalid", String(Boolean(message)));
  if (message) field.setAttribute("aria-describedby", feedback.id);
  else field.removeAttribute("aria-describedby");
}

function validityStatus(value) {
  const tone = value === "有效" ? "good" : value === "无效" ? "bad" : "neutral";
  return '<span class="status ' + tone + '">' + escape(value) + "</span>";
}

function renderTable() {
  const dateActive = Boolean($("date-from").value || $("date-to").value);
  const engineer = $("engineer").value;
  $("date-label").textContent = dateActive ? "试验日期 · 已选" : "试验日期";
  $("more-label").textContent = engineer ? "执行人 · " + engineer : "更多筛选";
  $("dates-toggle").classList.toggle("filter-active", dateActive);
  $("more-toggle").classList.toggle("filter-active", Boolean(engineer));
  $("validity").classList.toggle("filter-active", Boolean($("validity").value));
  const candidates = resource ? resourceLists.get(vehicle) : records.filter((r) => r.vehicle === vehicle && r.category === category);
  const rows = candidates.filter((r) => resource ? r.name.toLowerCase().includes(query) : matches(r))
    .sort((a, b) => ascending ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
  const pageSize = Number($("page-size").value);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  page = Math.min(page, pages);
  const start = (page - 1) * pageSize;
  const visible = rows.slice(start, start + pageSize);
  const columns = resource ? ["文件名", "文件夹", "上传人", "上传日期", ""] : headings;
  $("table-head").innerHTML = "<tr>" + columns.map((label, index) => {
    if ((!resource && index === 1) || (resource && index === 3)) {
      return '<th scope="col" aria-sort="' + (ascending ? "ascending" : "descending")
        + '"><button class="ghost" type="button" id="sort-date">' + label + " " + (ascending ? "↑" : "↓") + "</button></th>";
    }
    const secondary = !resource && secondaryColumns.has(index) ? ' class="wide-column"' : "";
    return '<th scope="col"' + secondary + ">" + (label || '<span class="sr-only">操作</span>') + "</th>";
  }).join("") + "</tr>";
  const rowCells = visible.map((r) => {
    if (resource) {
      return '<tr><th scope="row">' + escape(r.name) + "</th><td>" + escape(r.folder) + "</td><td>"
        + escape(r.engineer) + "</td><td>" + escape(r.date) + "</td><td>" + downloadLink(r) + "</td></tr>";
    }
    return '<tr><th scope="row"><a href="#record" data-record="' + escape(r.id) + '">' + escape(r.name)
      + "</a></th><td>" + escape(r.date) + "</td>"
      + [r.vin, r.vehicle, r.engineer].map((value) => '<td class="wide-column">' + escape(value) + "</td>").join("")
      + "<td>" + validityStatus(r.validity) + '</td><td class="wide-column">'
      + r.attachments.filter(isActive).length + "</td></tr>";
  });
  const invalidRange = !resource && $("date-from").value && $("date-to").value && $("date-from").value > $("date-to").value;
  setFieldError($("date-to"), $("date-error"), invalidRange ? "结束日期不能早于起始日期。" : "");
  $("reset-filters").hidden = !rows.length || !(dateActive || engineer || $("validity").value);
  const emptyMessage = invalidRange ? "请更正试验日期范围"
    : candidates.length ? (resource ? "没有符合条件的文件" : "没有符合条件的试验")
    : resource ? "这个车型还没有资源文件" : "这个分类还没有试验。登记后即可补传原件";
  $("table-body").innerHTML = rowCells.join("") || '<tr><td class="empty" colspan="' + columns.length + '">'
    + emptyMessage + (candidates.length ? ' <button type="button" id="clear-all">清除筛选</button>'
      : resource ? "" : '<button type="button" id="empty-register">登记试验</button>') + "</td></tr>";
  $("result-count").textContent = pages > 1
    ? "第 " + (start + 1) + "–" + (start + visible.length) + " 条，共 " + rows.length + " 条"
    : "共 " + rows.length + " 条";
  $("page-number").textContent = page;
  $("previous").disabled = page === 1;
  $("next").disabled = page === pages;
}

function commitQuery() {
  clearTimeout(debounce);
  $("table-region").removeAttribute("aria-busy");
  query = $("query").value.trim().toLowerCase();
  page = 1;
  renderTable();
}

function showPanel(title, content, invoker, path = vehicle + " / " + category) {
  const wasOpen = panel.open;
  if (!wasOpen) returnFocus = invoker || document.activeElement;
  clearTimeout(closeTimer);
  panel.classList.remove("is-closing");
  panel.innerHTML = '<header class="panel-header"><div>' + (path ? '<p class="panel-path">' + escape(path) + "</p>" : "")
    + '<h1 id="panel-title" tabindex="-1">' + escape(title)
    + '</h1></div><button class="ghost icon" type="button" data-close aria-label="关闭">×</button></header>'
    + '<div class="panel-body">' + content + '</div><div class="toast" id="panel-notice" role="status" aria-atomic="true"></div>';
  if (!wasOpen) panel.showModal();
  (panel.querySelector("[autofocus]") || $("panel-title")).focus();
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let closeTimer;
function dismissPanel() {
  if (!panel.open || panel.classList.contains("is-closing")) return;
  if (reducedMotion.matches) {
    panel.close();
    return;
  }
  panel.classList.add("is-closing");
  closeTimer = setTimeout(() => {
    panel.classList.remove("is-closing");
    panel.close();
  }, 150);
}

function detail(record, invoker) {
  const editable = record.engineer === currentUser;
  const validityControl = editable
    ? '<div class="validity-control"><select id="validity-select" aria-label="有效性">'
      + ["待判定", "有效", "无效"].map((value) =>
        "<option" + (value === record.validity ? " selected" : "") + ">" + value + "</option>").join("")
      + "</select></div>"
    : '<div class="validity-control">' + validityStatus(record.validity)
      + '<span class="meta">由执行工程师 ' + escape(record.engineer) + " 判定</span></div>";
  const entries = [
    ["试验日期", record.date], ["执行工程师", record.engineer],
    ["VIN", record.vin], ["车型", record.vehicle]
  ];
  if (record.batteryConfig) entries.push(["高压电池配置", record.batteryConfig]);
  const fields = '<div class="field-wide"><dt>有效性</dt><dd>' + validityControl + "</dd></div>"
    + entries.map(([label, value]) => "<div><dt>" + label + "</dt><dd>" + escape(value) + "</dd></div>").join("");
  const active = record.attachments.filter(isActive);
  const fileRows = active.map((item) => '<li class="file-row"><span class="file-name">' + escape(item.name)
    + '<span class="file-meta">' + escape(item.uploader + " · " + item.time) + "</span>"
    + (item.comment ? '<span class="file-meta">' + escape(item.comment) + "</span>" : "") + "</span>"
    + '<span class="file-actions">' + downloadLink(item)
    + (item.uploader === currentUser ? '<button type="button" class="link-button destructive" data-withdraw="' + item.id
      + '" aria-label="撤回 ' + escape(item.name) + '">撤回</button>' : "")
    + "</span></li>").join("");
  const withdrawnRows = record.attachments.filter((item) => !isActive(item)).map((item) =>
    '<li class="file-row neutral"><span class="file-name">' + escape(item.name)
    + '<span class="file-meta">' + escape(item.withdrawn.by + " 于 " + item.withdrawn.at + " 撤回") + "</span></span></li>").join("");
  showPanel(record.name, "<section><dl class='fields'>" + fields + "</dl></section>"
    + (record.comment ? "<section><h2>Comment</h2><p>" + escape(record.comment) + "</p></section>" : "")
    + '<section><div class="section-heading"><h2>原件 <span class="neutral">(' + active.length + ')</span></h2>'
    + '<div class="actions file-controls"><button type="button" class="primary" id="pick-files">上传文件</button>'
    + '<button type="button" id="pick-directory">上传文件夹</button></div></div>'
    + '<label class="upload-comment">本次上传 Comment（选填）<input id="upload-comment" maxlength="500"></label>'
    + '<input hidden id="files" type="file" multiple><input hidden id="directory" type="file" webkitdirectory multiple>'
    + (fileRows ? '<ul class="file-list">' + fileRows + "</ul>"
      : '<p class="empty-files">还没有原件。可上传 ZIP、7z 或完整文件夹，多次补传都归入这条记录。</p>')
    + (withdrawnRows ? '<h2 class="withdrawn-heading">已撤回</h2><ul class="file-list">' + withdrawnRows + "</ul>" : "")
    + "</section>", invoker);

  $("validity-select")?.addEventListener("change", (event) => {
    record.validity = event.target.value;
    renderTable();
    tell("有效性已改为「" + record.validity + "」");
  });
  for (const button of panel.querySelectorAll("[data-withdraw]")) {
    button.addEventListener("click", () => {
      const item = record.attachments.find((entry) => String(entry.id) === button.dataset.withdraw);
      pendingWithdraw = { record, item, invoker: button };
      $("withdraw-name").textContent = item.name;
      $("withdraw").returnValue = "";
      $("withdraw").showModal();
    });
  }
  for (const kind of ["files", "directory"]) {
    $(kind).addEventListener("change", (event) => {
      const count = event.target.files.length;
      if (!count) return;
      const comment = $("upload-comment").value.trim();
      const time = timeText(new Date());
      for (const file of event.target.files) {
        record.attachments.push(attachment(file.webkitRelativePath || file.name, file, currentUser, comment, time));
      }
      renderTable();
      detail(record);
      $("pick-" + kind).focus();
      tell("已上传 " + count + " 个文件" + (comment ? "，已附 Comment" : ""));
    });
    $("pick-" + kind).addEventListener("click", () => $(kind).click());
  }
}

let pendingWithdraw;
$("withdraw").addEventListener("close", () => {
  if (!pendingWithdraw) return;
  const { record, item, invoker } = pendingWithdraw;
  pendingWithdraw = null;
  if ($("withdraw").returnValue !== "withdraw") {
    invoker.focus();
    return;
  }
  item.withdrawn = { by: currentUser, at: timeText(new Date()) };
  renderTable();
  detail(record);
  $("pick-files").focus();
  tell("已撤回 " + item.name + "。原件仍保留在共享盘");
});

function showSyncStatus(invoker) {
  showPanel("共享盘状态", '<dl class="fields">'
    + '<div class="field-wide"><dt>连接</dt><dd><span class="status neutral">未连接</span>'
    + '<p class="meta">当前使用演示数据，登记和上传只保存在本页面。</p></dd></div>'
    + "<div><dt>待同步</dt><dd>0 条</dd></div>"
    + "<div><dt>最近成功同步</dt><dd>尚未同步</dd></div></dl>", invoker, "");
}

function register() {
  showPanel("登记试验", '<form id="registration" novalidate>'
    + '<label>试验名称<input name="name" required maxlength="160" autofocus aria-invalid="false"></label>'
    + '<label>试验日期<input name="date" type="date" required aria-invalid="false"></label>'
    + '<label>VIN<input name="vin" required maxlength="17" aria-invalid="false"></label>'
    + '<label>执行工程师<select name="engineer">' + engineers.map((name) =>
      "<option" + (name === currentUser ? " selected" : "") + ">" + name + "</option>").join("") + "</select></label>"
    + '<label>高压电池配置（选填）<input name="batteryConfig" maxlength="120"></label>'
    + '<label>Comment（选填）<textarea name="comment" maxlength="1000"></textarea></label>'
    + '<p id="form-error" class="field-error"></p>'
    + '<div class="actions"><button type="button" data-close>取消</button><button class="primary" type="submit">保存登记</button></div></form>', $("register"));
  const form = $("registration");
  const now = new Date();
  form.elements.date.value = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  dirty = false;
  form.addEventListener("input", () => { dirty = true; });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.name = data.name.trim();
    data.vin = data.vin.trim().toUpperCase();
    const issue = !data.name ? ["name", "请输入试验名称。"] : !data.date ? ["date", "请选择试验日期。"]
      : !/^[A-Z0-9]{17}$/.test(data.vin) ? ["vin", "请输入 17 位字母或数字 VIN。"] : null;
    const feedback = $("form-error");
    for (const field of form.querySelectorAll('[aria-invalid="true"]')) setFieldError(field, feedback, "");
    if (issue) {
      const field = form.elements[issue[0]];
      field.closest("label").after(feedback);
      setFieldError(field, feedback, issue[1]);
      field.focus();
      return;
    }
    const record = { ...data, id: "new-" + Date.now(), category, vehicle, validity: "待判定", attachments: [] };
    records.push(record);
    dirty = false;
    renderTable();
    detail(record);
    tell("已登记。可在原件区上传文件");
  });
}

function importPreview() {
  const incoming = ["冷浸测试数据校核", "低温保护策略复验"].map((name, index) => ({
    name, id: "import-" + Date.now() + "-" + index, category, vehicle,
    date: "2026-11-25", vin: "DEMO0TDM0N000003" + (index + 1), engineer: engineers[index],
    validity: "待判定", comment: "", attachments: []
  }));
  showPanel("导入 Excel", '<h2>待导入记录</h2><table class="preview-table"><thead><tr><th scope="col">试验名称</th>'
    + '<th scope="col">执行工程师</th></tr></thead><tbody>' + incoming.map((r) => '<tr><th scope="row">'
    + r.name + "</th><td>" + r.engineer + "</td></tr>").join("") + '</tbody></table>'
    + '<div class="actions"><button type="button" data-close>取消</button>'
    + '<button type="button" class="primary" id="confirm-import">确认导入 2 条</button></div>', $("import"));
  $("confirm-import").addEventListener("click", () => {
    records.push(...incoming);
    renderTable();
    dismissPanel();
    tell("已导入 2 条到「" + category + "」，跳过 0 条");
  }, { once: true });
}

function closePanel() {
  if (dirty) {
    $("discard").returnValue = "";
    $("discard").showModal();
  } else dismissPanel();
}

$("discard").addEventListener("close", () => {
  if ($("discard").returnValue === "discard") {
    dirty = false;
    dismissPanel();
  }
});
panel.addEventListener("cancel", (event) => {
  if (!event.cancelable) return;
  event.preventDefault();
  closePanel();
});
panel.addEventListener("close", () => {
  clearTimeout(closeTimer);
  panel.classList.remove("is-closing");
  const row = returnFocus?.dataset.record && [...document.querySelectorAll("[data-record]")].find((link) => link.dataset.record === returnFocus.dataset.record);
  if (returnFocus?.isConnected) returnFocus.focus();
  else if (row) row.focus();
  else $("register").focus();
});

function toggleNavigation() {
  const open = $("sidebar").classList.toggle("is-open");
  $("nav-toggle").setAttribute("aria-expanded", String(open));
  if (open) $("vehicle").focus();
}
$("vehicle").addEventListener("change", (event) => {
  vehicle = event.target.value;
  category = Object.values(vehicleGroups[vehicle])[0][0];
  resetFilters();
  renderScope();
});
$("navigation").addEventListener("change", (event) => {
  if (event.target.id !== "category-picker") return;
  category = event.target.value;
  resetFilters();
  renderScope();
  $("category-picker").focus();
});
$("navigation").addEventListener("click", (event) => {
  const target = event.target.closest("[data-nav]");
  if (!target) return;
  resource = target.dataset.nav === "resources";
  if (!resource) category = target.dataset.nav;
  resetFilters();
  renderScope();
  if ($("sidebar").classList.contains("is-open") && $("nav-toggle").offsetWidth) {
    $("sidebar").classList.remove("is-open");
    $("nav-toggle").setAttribute("aria-expanded", "false");
    $("page-title").focus();
  } else {
    $("navigation").querySelector("[aria-current]").focus();
  }
});
$("query").addEventListener("compositionstart", () => {
  composing = true;
  clearTimeout(debounce);
  $("table-region").removeAttribute("aria-busy");
  renderTable();
});
$("query").addEventListener("compositionend", () => { composing = false; commitQuery(); });
$("query").addEventListener("input", () => {
  $("clear-query").hidden = !$("query").value;
  clearTimeout(debounce);
  if (composing) return;
  $("table-region").setAttribute("aria-busy", "true");
  $("result-count").textContent = "查找中…";
  debounce = setTimeout(commitQuery, 300);
});
$("filters").addEventListener("submit", (event) => { event.preventDefault(); if (!composing) commitQuery(); });
function clearQuery() {
  $("query").value = "";
  $("clear-query").hidden = true;
  commitQuery();
  $("query").focus();
}

function clearFilters() {
  resetFilters();
  renderTable();
  $("query").focus();
}

function toggleFilter(id) {
  $(id).hidden = !$(id).hidden;
  $(id + "-toggle").setAttribute("aria-expanded", String(!$(id).hidden));
}

for (const id of ["engineer", "validity", "date-from", "date-to", "page-size"]) $(id).addEventListener("change", commitQuery);
function turnPage(direction) {
  page += direction;
  renderTable();
  $("table-region").focus({ preventScroll: true });
  $("table-region").scrollIntoView({ block: "start" });
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("a, button");
  if (!target) return;
  if (target.matches("[data-close]")) closePanel();
  if (target.id === "clear-all") clearFilters();
  if (target.id === "empty-register") register();
  if (target.id === "sort-date") { ascending = !ascending; page = 1; renderTable(); $("sort-date").focus(); }
  if (target.dataset.record) {
    event.preventDefault();
    detail(records.find((r) => r.id === target.dataset.record), target);
  }

});

chooseLayout(layout);
renderScope();
