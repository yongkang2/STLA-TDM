"use strict";

const byId = (id) => document.getElementById(id);
const loginForm = byId("login-form");
const registerForm = byId("register-form");
const usernameField = byId("username");
const passwordField = byId("password");
const demoAccount = { username: "demo", password: "TdmDemo2026" };
const registeredAccounts = new Map();
const passwordEncoder = new TextEncoder();

async function fingerprint(value) {
  const buffer = await crypto.subtle.digest("SHA-256", passwordEncoder.encode(value));
  return Array.from(new Uint8Array(buffer)).join(",");
}

function updateAuthError(field, message) {
  const feedback = byId(field.id + "-error");
  feedback.textContent = message;
  field.setAttribute("aria-invalid", String(Boolean(message)));
  const description = [field.dataset.help, message && feedback.id].filter(Boolean).join(" ");
  if (description) field.setAttribute("aria-describedby", description);
  else field.removeAttribute("aria-describedby");
}

function resetPasswordVisibility(form) {
  const button = form.querySelector("[aria-controls]");
  byId(button.getAttribute("aria-controls")).type = "password";
  button.textContent = "显示";
}

function setAuthMode(mode, focus = true) {
  const registering = mode === "register";
  loginForm.hidden = registering;
  registerForm.hidden = !registering;
  byId("auth-title").textContent = registering ? "注册" : "登录";
  byId("switch-label").textContent = registering ? "已有账号？" : "还没有账号？";
  byId("switch-mode").textContent = registering ? "登录" : "注册";
  byId("switch-mode").setAttribute("aria-label", registering ? "切换到登录" : "切换到注册");
  document.title = "STLA-TDM · " + (registering ? "注册" : "登录");
  byId("auth-notice").textContent = "";
  for (const form of [loginForm, registerForm]) resetPasswordVisibility(form);
  if (focus) byId("auth-title").focus();
}

byId("switch-mode").addEventListener("click", () => setAuthMode(registerForm.hidden ? "register" : "login"));

function togglePassword(button) {
  const field = byId(button.getAttribute("aria-controls"));
  const visible = field.type === "password";
  field.type = visible ? "text" : "password";
  button.textContent = visible ? "隐藏" : "显示";
}

function fillDemoAccount() {
  usernameField.value = demoAccount.username;
  passwordField.value = demoAccount.password;
  resetPasswordVisibility(loginForm);
  updateAuthError(usernameField, "");
  updateAuthError(passwordField, "");
  byId("sign-in").focus();
}

const localFields = [...document.querySelectorAll(".auth-form input")];
for (const field of localFields) {
  field.addEventListener("input", () => updateAuthError(field, ""));
}

function checkFields(usernameField, passwordField, usernameError, passwordError) {
  updateAuthError(usernameField, usernameError);
  updateAuthError(passwordField, passwordError);
  if (usernameError || passwordError) {
    (usernameError ? usernameField : passwordField).focus();
    return false;
  }
  return true;
}

async function runAuth(form, task) {
  if (form.getAttribute("aria-busy") === "true") return;
  const submit = form.querySelector('button[type="submit"]');
  form.setAttribute("aria-busy", "true");
  submit.disabled = true;
  try {
    await task();
  } catch {
    byId("auth-notice").textContent = "无法完成本地演示。请使用近期版本的 Edge 或 Chrome 打开。";
  } finally {
    submit.disabled = false;
    form.removeAttribute("aria-busy");
  }
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = usernameField.value.trim();
  const password = passwordField.value;
  if (!checkFields(usernameField, passwordField, username ? "" : "请输入账号。", password ? "" : "请输入密码。")) return;

  runAuth(loginForm, async () => {
    const registered = registeredAccounts.get(username);
    const matches = username === demoAccount.username && password === demoAccount.password
      || Boolean(registered && registered === await fingerprint(password));
    if (loginForm.hidden) return;
    if (!matches) {
      updateAuthError(passwordField, "账号或密码不正确。");
      passwordField.focus();
      return;
    }
    registerForm.reset();
    loginForm.reset();
    window.location.assign("overview/dist/preview.html");
  });
});

registerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const accountField = byId("new-username");
  const secretField = byId("new-password");
  const username = accountField.value.trim();
  const password = secretField.value;
  const usernameError = !username ? "请输入账号。"
    : username === demoAccount.username || registeredAccounts.has(username) ? "该账号已存在，请换一个账号。" : "";
  const passwordError = !password ? "请输入密码。" : Array.from(password).length < 8 ? "密码至少需要 8 个字符。" : "";
  if (!checkFields(accountField, secretField, usernameError, passwordError)) return;

  runAuth(registerForm, async () => {
    // The demonstration keeps only fingerprints in page memory.
    const value = await fingerprint(password);
    if (registerForm.hidden) return;
    registeredAccounts.set(username, value);
    registerForm.reset();
    loginForm.reset();
    updateAuthError(usernameField, "");
    updateAuthError(passwordField, "");
    setAuthMode("login", false);
    usernameField.value = username;
    byId("auth-notice").textContent = "演示账号已注册。请输入密码登录。";
    passwordField.focus();
  });
});

window.addEventListener("pagehide", () => {
  registeredAccounts.clear();
  loginForm.reset();
  registerForm.reset();
  byId("auth-notice").textContent = "";
  for (const field of localFields) updateAuthError(field, "");
  for (const form of [loginForm, registerForm]) resetPasswordVisibility(form);
});
setAuthMode(new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login", false);
