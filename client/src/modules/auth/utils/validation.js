export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;
export const NAME_MAX_LENGTH = 50;

export function utf8ByteLength(text) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(String(text)).length;
  return unescape(encodeURIComponent(String(text))).length;
}

export function validateEmail(value) {
  const email = String(value ?? "").trim();
  if (!email) return "Enter your email address.";
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) return "Enter a valid email address.";
  return "";
}

export function validateName(value) {
  const name = String(value ?? "").trim();
  if (!name) return "Enter your name.";
  if (name.length > NAME_MAX_LENGTH) return `Name must be ${NAME_MAX_LENGTH} characters or less.`;
  return "";
}

export function validatePassword(value) {
  const password = String(value ?? "");
  if (!password) return "Enter a password.";
  if (password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (utf8ByteLength(password) > PASSWORD_MAX_BYTES) return `Password must be ${PASSWORD_MAX_BYTES} bytes or less.`;
  return "";
}

// Returns an object of field -> message. An empty object means valid.
export function validateLogin(values = {}) {
  const errors = {};
  const email = validateEmail(values.email);
  if (email) errors.email = email;
  if (!values.password) errors.password = "Enter your password.";
  return errors;
}

export function validateSignup(values = {}) {
  const errors = {};
  const name = validateName(values.name);
  if (name) errors.name = name;
  const email = validateEmail(values.email);
  if (email) errors.email = email;
  const password = validatePassword(values.password);
  if (password) errors.password = password;
  if (!values.confirmPassword) errors.confirmPassword = "Confirm your password.";
  else if (values.confirmPassword !== values.password) errors.confirmPassword = "Passwords do not match.";
  return errors;
}
