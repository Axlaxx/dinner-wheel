export const KEYS = {
  theme: "dinner-wheel.theme.v1",
};

let readFailed = false;

export function hadStorageReadError() {
  return readFailed;
}

export function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.error(err);
    readFailed = true;
    return fallback;
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}