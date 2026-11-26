"use strict";

(function () {
  const storageKey = "stla-tdm-locale";
  const fallback = "en-US";
  const messages = {
    "en-US": {
      "locale.toggle": "中文",
      "locale.switchTitle": "Switch language: 中文",
      "app.title": "STLA-TDM · Test ledger",
      "app.showSidebar": "Show sidebar",
      "app.hideSidebar": "Hide sidebar",
      "app.syncStatus": "Shared drive · Demo data",
      "app.signOut": "Sign out",
      "nav.vehicle": "Vehicle",
      "nav.aria": "Tests and resources",
      "nav.ledger": "Test ledger",
      "nav.resources": "Vehicle resources",
      "nav.toggle": "Vehicles & categories",
      "action.import": "Import Excel",
      "action.register": "Register test",
      "action.cancel": "Cancel",
      "action.close": "Close",
      "action.download": "Download",
      "action.downloadName": "Download {name}",
      "action.withdraw": "Withdraw",
      "action.withdrawName": "Withdraw {name}",
      "search.records": "VIN or test name",
      "search.files": "Search file names",
      "search.clear": "Clear search",
      "filter.date": "Test date",
      "filter.dateSelected": "Test date · Selected",
      "filter.more": "More filters",
      "filter.engineerSelected": "Engineer · {name}",
      "filter.from": "From",
      "filter.to": "To",
      "filter.all": "All",
      "filter.clear": "Clear filters",
      "filter.dateRangeError": "End date can't be earlier than the start date.",
      "field.name": "Test name",
      "field.date": "Test date",
      "field.vin": "VIN",
      "field.vehicle": "Vehicle",
      "field.engineer": "Engineer",
      "field.validity": "Validity",
      "field.attachments": "Files",
      "field.batteryConfig": "HV battery configuration",
      "field.batteryConfigOptional": "HV battery configuration (optional)",
      "field.comment": "Comment",
      "field.commentOptional": "Comment (optional)",
      "validity.pending": "Pending",
      "validity.valid": "Valid",
      "validity.invalid": "Invalid",
      "resource.fileName": "File name",
      "resource.folder": "Folder",
      "resource.uploader": "Uploaded by",
      "resource.date": "Upload date",
      "table.actions": "Actions",
      "empty.dateRange": "Fix the test date range",
      "empty.noMatchingFiles": "No matching files",
      "empty.noMatchingTests": "No matching tests",
      "empty.noResources": "This vehicle has no resource files yet",
      "empty.noTests": "No tests in this category yet. Register one, then upload the originals",
      "result.range": "{from}–{to} of {count}",
      "result.total": { one: "{count} item", other: "{count} items" },
      "result.searching": "Searching…",
      "pagination.aria": "Test list pagination",
      "pagination.previous": "Previous page",
      "pagination.next": "Next page",
      "pagination.pageSize": "Rows per page",
      "pagination.pageSizeOption": "{count} / page",
      "detail.judgedBy": "Judged by engineer {name}",
      "detail.originals": "Originals",
      "detail.uploadFiles": "Upload files",
      "detail.uploadFolder": "Upload folder",
      "detail.uploadComment": "Comment for this upload (optional)",
      "detail.noFiles": "No originals yet. Upload ZIP, 7z, or a whole folder. Every upload is filed under this record.",
      "detail.withdrawn": "Withdrawn",
      "detail.withdrawnBy": "Withdrawn by {name} at {time}",
      "toast.validity": "Validity changed to “{value}”",
      "toast.uploaded": { one: "Uploaded {count} file", other: "Uploaded {count} files" },
      "toast.uploadedComment": { one: "Uploaded {count} file with a comment", other: "Uploaded {count} files with a comment" },
      "toast.withdrawn": "Withdrew {name}. The original stays on the shared drive",
      "toast.registered": "Registered. You can upload files in the Originals section",
      "toast.imported": "Imported {count} into “{category}”, skipped {skipped}",
      "sync.title": "Shared drive status",
      "sync.connection": "Connection",
      "sync.disconnected": "Not connected",
      "sync.demo": "Using demo data. Registrations and uploads are kept on this page only.",
      "sync.pending": "Pending sync",
      "sync.pendingCount": { one: "{count} item", other: "{count} items" },
      "sync.last": "Last successful sync",
      "sync.never": "Not synced yet",
      "register.title": "Register test",
      "register.save": "Save registration",
      "register.nameRequired": "Enter a test name.",
      "register.dateRequired": "Select a test date.",
      "register.vinInvalid": "Enter a 17-character VIN using letters or digits.",
      "import.title": "Import Excel",
      "import.pending": "Records to import",
      "import.confirm": { one: "Import {count} record", other: "Import {count} records" },
      "discard.title": "Discard this registration?",
      "discard.body": "If you discard it, the test details you entered will be cleared.",
      "discard.keep": "Keep editing",
      "discard.confirm": "Discard changes",
      "withdraw.title": "Withdraw this upload?",
      "withdraw.body": "It will be removed from the download list. The original stays on the shared drive.",
      "auth.signIn": "Sign in",
      "auth.register": "Register",
      "auth.signInTitle": "STLA-TDM · Sign in",
      "auth.registerTitle": "STLA-TDM · Register",
      "auth.username": "Username",
      "auth.password": "Password",
      "auth.show": "Show",
      "auth.hide": "Hide",
      "auth.fillDemo": "Fill in demo account",
      "auth.haveAccount": "Already have an account?",
      "auth.noAccount": "Don't have an account?",
      "auth.toSignIn": "Switch to sign in",
      "auth.toRegister": "Switch to register",
      "auth.unsupported": "Can't complete the local demo. Open this page in a recent version of Edge or Chrome.",
      "auth.usernameRequired": "Enter your username.",
      "auth.passwordRequired": "Enter your password.",
      "auth.invalid": "Incorrect username or password.",
      "auth.usernameTaken": "This username already exists. Try another one.",
      "auth.passwordShort": "Password must be at least 8 characters.",
      "auth.registered": "Demo account registered. Enter your password to sign in."
    },
    "zh-CN": {
      "locale.toggle": "EN",
      "locale.switchTitle": "切换语言：English",
      "app.title": "STLA-TDM · 试验台账",
      "app.showSidebar": "显示侧栏",
      "app.hideSidebar": "隐藏侧栏",
      "app.syncStatus": "共享盘 · 演示数据",
      "app.signOut": "退出",
      "nav.vehicle": "车型",
      "nav.aria": "试验与资源",
      "nav.ledger": "试验台账",
      "nav.resources": "车型资源库",
      "nav.toggle": "车型与分类",
      "action.import": "导入 Excel",
      "action.register": "登记试验",
      "action.cancel": "取消",
      "action.close": "关闭",
      "action.download": "下载",
      "action.downloadName": "下载 {name}",
      "action.withdraw": "撤回",
      "action.withdrawName": "撤回 {name}",
      "search.records": "VIN 或试验名称",
      "search.files": "搜索文件名",
      "search.clear": "清除搜索",
      "filter.date": "试验日期",
      "filter.dateSelected": "试验日期 · 已选",
      "filter.more": "更多筛选",
      "filter.engineerSelected": "执行人 · {name}",
      "filter.from": "起始日期",
      "filter.to": "结束日期",
      "filter.all": "全部",
      "filter.clear": "清除筛选",
      "filter.dateRangeError": "结束日期不能早于起始日期。",
      "field.name": "试验名称",
      "field.date": "试验日期",
      "field.vin": "VIN",
      "field.vehicle": "车型",
      "field.engineer": "执行工程师",
      "field.validity": "有效性",
      "field.attachments": "附件",
      "field.batteryConfig": "高压电池配置",
      "field.batteryConfigOptional": "高压电池配置（选填）",
      "field.comment": "Comment",
      "field.commentOptional": "Comment（选填）",
      "validity.pending": "待判定",
      "validity.valid": "有效",
      "validity.invalid": "无效",
      "resource.fileName": "文件名",
      "resource.folder": "文件夹",
      "resource.uploader": "上传人",
      "resource.date": "上传日期",
      "table.actions": "操作",
      "empty.dateRange": "请更正试验日期范围",
      "empty.noMatchingFiles": "没有符合条件的文件",
      "empty.noMatchingTests": "没有符合条件的试验",
      "empty.noResources": "这个车型还没有资源文件",
      "empty.noTests": "这个分类还没有试验。登记后即可补传原件",
      "result.range": "第 {from}–{to} 条，共 {count} 条",
      "result.total": "共 {count} 条",
      "result.searching": "查找中…",
      "pagination.aria": "试验列表分页",
      "pagination.previous": "上一页",
      "pagination.next": "下一页",
      "pagination.pageSize": "每页条数",
      "pagination.pageSizeOption": "{count} 条/页",
      "detail.judgedBy": "由执行工程师 {name} 判定",
      "detail.originals": "原件",
      "detail.uploadFiles": "上传文件",
      "detail.uploadFolder": "上传文件夹",
      "detail.uploadComment": "本次上传 Comment（选填）",
      "detail.noFiles": "还没有原件。可上传 ZIP、7z 或完整文件夹，多次补传都归入这条记录。",
      "detail.withdrawn": "已撤回",
      "detail.withdrawnBy": "{name} 于 {time} 撤回",
      "toast.validity": "有效性已改为「{value}」",
      "toast.uploaded": "已上传 {count} 个文件",
      "toast.uploadedComment": "已上传 {count} 个文件，已附 Comment",
      "toast.withdrawn": "已撤回 {name}。原件仍保留在共享盘",
      "toast.registered": "已登记。可在原件区上传文件",
      "toast.imported": "已导入 {count} 条到「{category}」，跳过 {skipped} 条",
      "sync.title": "共享盘状态",
      "sync.connection": "连接",
      "sync.disconnected": "未连接",
      "sync.demo": "当前使用演示数据，登记和上传只保存在本页面。",
      "sync.pending": "待同步",
      "sync.pendingCount": "{count} 条",
      "sync.last": "最近成功同步",
      "sync.never": "尚未同步",
      "register.title": "登记试验",
      "register.save": "保存登记",
      "register.nameRequired": "请输入试验名称。",
      "register.dateRequired": "请选择试验日期。",
      "register.vinInvalid": "请输入 17 位字母或数字 VIN。",
      "import.title": "导入 Excel",
      "import.pending": "待导入记录",
      "import.confirm": "确认导入 {count} 条",
      "discard.title": "放弃本次登记？",
      "discard.body": "放弃后，本次填写的试验信息将清空。",
      "discard.keep": "继续编辑",
      "discard.confirm": "放弃修改",
      "withdraw.title": "撤回这个上传项？",
      "withdraw.body": "撤回后将从可下载列表移除，原件保留在共享盘。",
      "auth.signIn": "登录",
      "auth.register": "注册",
      "auth.signInTitle": "STLA-TDM · 登录",
      "auth.registerTitle": "STLA-TDM · 注册",
      "auth.username": "账号",
      "auth.password": "密码",
      "auth.show": "显示",
      "auth.hide": "隐藏",
      "auth.fillDemo": "填入演示账号",
      "auth.haveAccount": "已有账号？",
      "auth.noAccount": "还没有账号？",
      "auth.toSignIn": "切换到登录",
      "auth.toRegister": "切换到注册",
      "auth.unsupported": "无法完成本地演示。请使用近期版本的 Edge 或 Chrome 打开。",
      "auth.usernameRequired": "请输入账号。",
      "auth.passwordRequired": "请输入密码。",
      "auth.invalid": "账号或密码不正确。",
      "auth.usernameTaken": "该账号已存在，请换一个账号。",
      "auth.passwordShort": "密码至少需要 8 个字符。",
      "auth.registered": "演示账号已注册。请输入密码登录。"
    }
  };
  const attributes = { placeholder: "data-i18n-placeholder", "aria-label": "data-i18n-aria-label", title: "data-i18n-title" };

  function storedLocale() {
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  }

  let locale = storedLocale();
  if (!messages[locale]) locale = /^zh/i.test(navigator.language || "") ? "zh-CN" : "en-US";

  // A param may be { key, params } so translated values inside messages follow later locale switches.
  function t(key, params = {}) {
    let message = messages[locale][key] ?? messages[fallback][key] ?? key;
    if (typeof message === "object") {
      message = message[new Intl.PluralRules(locale).select(Number(params.count))] || message.other;
    }
    return message.replace(/\{(\w+)\}/g, (match, name) => {
      const value = params[name];
      if (value === undefined || value === null) return match;
      return typeof value === "object" ? t(value.key, value.params) : String(value);
    });
  }

  function paramsOf(element) {
    try {
      return element.dataset.i18nParams ? JSON.parse(element.dataset.i18nParams) : undefined;
    } catch {
      return undefined;
    }
  }

  function setText(element, key, params) {
    if (!key) {
      delete element.dataset.i18n;
      delete element.dataset.i18nParams;
      element.textContent = "";
      return;
    }
    element.dataset.i18n = key;
    if (params) element.dataset.i18nParams = JSON.stringify(params);
    else delete element.dataset.i18nParams;
    element.textContent = t(key, params);
  }

  function apply(root = document) {
    for (const element of root.querySelectorAll("[data-i18n]")) element.textContent = t(element.dataset.i18n, paramsOf(element));
    for (const [name, source] of Object.entries(attributes)) {
      for (const element of root.querySelectorAll("[" + source + "]")) {
        element.setAttribute(name, t(element.getAttribute(source), paramsOf(element)));
      }
    }
    for (const button of root.querySelectorAll("[data-locale-toggle]")) {
      const label = document.createElement("span");
      label.lang = locale === "zh-CN" ? "en-US" : "zh-CN";
      label.textContent = t("locale.toggle");
      button.replaceChildren(label);
      button.setAttribute("aria-label", t("locale.switchTitle"));
      button.title = t("locale.switchTitle");
    }
  }

  function setLocale(next, persist = true) {
    if (!messages[next]) return;
    locale = next;
    document.documentElement.lang = locale;
    if (persist) {
      try {
        window.localStorage.setItem(storageKey, locale);
      } catch {
        // file:// pages may block storage; the switch still applies to this page.
      }
    }
    apply();
    document.dispatchEvent(new CustomEvent("localechange", { detail: { locale } }));
  }

  document.documentElement.lang = locale;
  window.t = t;
  window.I18n = {
    get locale() { return locale; },
    t, setText, apply, setLocale,
    toggle() { setLocale(locale === "zh-CN" ? "en-US" : "zh-CN"); }
  };
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey && messages[event.newValue] && event.newValue !== locale) setLocale(event.newValue, false);
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-locale-toggle]")) window.I18n.toggle();
  });
  apply();
})();
