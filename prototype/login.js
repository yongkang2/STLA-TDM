"use strict";

const loginForm = document.getElementById("login-form");
const usernameField = document.getElementById("username");
const passwordField = document.getElementById("password");
const demoAccount = { username: "demo", password: "TdmDemo2026" };

function updateLoginError(field, message) {
  const feedback = document.getElementById(field.id + "-error");
  feedback.textContent = message;
  field.setAttribute("aria-invalid", String(Boolean(message)));
  if (message) field.setAttribute("aria-describedby", feedback.id);
  else field.removeAttribute("aria-describedby");
}

function togglePassword() {
  const visible = passwordField.type === "password";
  passwordField.type = visible ? "text" : "password";
  document.getElementById("toggle-password").textContent = visible ? "隐藏密码" : "显示密码";
}

function fillDemoAccount() {
  usernameField.value = demoAccount.username;
  passwordField.value = demoAccount.password;
  updateLoginError(usernameField, "");
  updateLoginError(passwordField, "");
  document.getElementById("sign-in").focus();
}

for (const field of [usernameField, passwordField]) {
  field.addEventListener("input", () => updateLoginError(field, ""));
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const username = usernameField.value.trim();
  const password = passwordField.value;
  const usernameError = username ? "" : "请输入账号。";
  const passwordError = !password ? "请输入密码。"
    : username && (username !== demoAccount.username || password !== demoAccount.password)
      ? "账号或密码不正确。可填入演示账号后重试。" : "";

  updateLoginError(usernameField, usernameError);
  updateLoginError(passwordField, passwordError);

  if (usernameError || passwordError) {
    const invalid = usernameError ? usernameField : passwordField;
    invalid.focus();
    return;
  }

  loginForm.reset();
  window.location.assign("index.html?layout=horizontal&entry=demo");
});
