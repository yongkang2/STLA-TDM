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

function updateAuthError(field, key) {
  const feedback = byId(field.id + "-error");
  I18n.setText(feedback, key);
  field.setAttribute("aria-invalid", String(Boolean(key)));
  const description = [field.dataset.help, key && feedback.id].filter(Boolean).join(" ");
  if (description) field.setAttribute("aria-describedby", description);
  else field.removeAttribute("aria-describedby");
}

function renderPasswordToggle(button) {
  button.textContent = t(byId(button.getAttribute("aria-controls")).type === "password" ? "auth.show" : "auth.hide");
}

function resetPasswordVisibility(form) {
  const button = form.querySelector("[aria-controls]");
  byId(button.getAttribute("aria-controls")).type = "password";
  renderPasswordToggle(button);
}

function renderAuthText() {
  const registering = loginForm.hidden;
  byId("auth-title").textContent = t(registering ? "auth.register" : "auth.signIn");
  byId("switch-label").textContent = t(registering ? "auth.haveAccount" : "auth.noAccount");
  byId("switch-mode").textContent = t(registering ? "auth.signIn" : "auth.register");
  byId("switch-mode").setAttribute("aria-label", t(registering ? "auth.toSignIn" : "auth.toRegister"));
  document.title = t(registering ? "auth.registerTitle" : "auth.signInTitle");
  for (const button of document.querySelectorAll(".login-password [aria-controls]")) renderPasswordToggle(button);
}

document.addEventListener("localechange", renderAuthText);

function setAuthMode(mode, focus = true) {
  const registering = mode === "register";
  loginForm.hidden = registering;
  registerForm.hidden = !registering;
  I18n.setText(byId("auth-notice"), "");
  for (const form of [loginForm, registerForm]) resetPasswordVisibility(form);
  renderAuthText();
  if (focus) byId("auth-title").focus();
}

byId("switch-mode").addEventListener("click", () => setAuthMode(registerForm.hidden ? "register" : "login"));

function togglePassword(button) {
  const field = byId(button.getAttribute("aria-controls"));
  field.type = field.type === "password" ? "text" : "password";
  renderPasswordToggle(button);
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
    I18n.setText(byId("auth-notice"), "auth.unsupported");
  } finally {
    submit.disabled = false;
    form.removeAttribute("aria-busy");
  }
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = usernameField.value.trim();
  const password = passwordField.value;
  if (!checkFields(usernameField, passwordField, username ? "" : "auth.usernameRequired", password ? "" : "auth.passwordRequired")) return;

  runAuth(loginForm, async () => {
    const registered = registeredAccounts.get(username);
    const matches = username === demoAccount.username && password === demoAccount.password
      || Boolean(registered && registered === await fingerprint(password));
    if (loginForm.hidden) return;
    if (!matches) {
      updateAuthError(passwordField, "auth.invalid");
      passwordField.focus();
      return;
    }
    registerForm.reset();
    loginForm.reset();
    window.location.assign("index.html");
  });
});

registerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const accountField = byId("new-username");
  const secretField = byId("new-password");
  const username = accountField.value.trim();
  const password = secretField.value;
  const usernameError = !username ? "auth.usernameRequired"
    : username === demoAccount.username || registeredAccounts.has(username) ? "auth.usernameTaken" : "";
  const passwordError = !password ? "auth.passwordRequired" : Array.from(password).length < 8 ? "auth.passwordShort" : "";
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
    I18n.setText(byId("auth-notice"), "auth.registered");
    passwordField.focus();
  });
});

window.addEventListener("pagehide", () => {
  registeredAccounts.clear();
  loginForm.reset();
  registerForm.reset();
  I18n.setText(byId("auth-notice"), "");
  for (const field of localFields) updateAuthError(field, "");
  for (const form of [loginForm, registerForm]) resetPasswordVisibility(form);
});
setAuthMode(new URLSearchParams(window.location.search).get("mode") === "register" ? "register" : "login", false);
