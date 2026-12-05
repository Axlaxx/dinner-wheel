// 用 Sakuga 的 toast 组件播报消息；核心脚本未加载时退化为控制台输出
export function toast(message) {
  const el = typeof document === "undefined" ? null : document.querySelector("sakuga-toast");
  if (el?.show) {
    el.show(String(message));
    return;
  }
  console.warn("[dinner-wheel]", message);
}

export function getFx() {
  return typeof window === "undefined" ? null : window.SakugaFX || null;
}