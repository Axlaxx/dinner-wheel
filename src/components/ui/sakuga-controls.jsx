import { useEffect, useRef } from "react";

// 把 Sakuga 自定义元素包成受控组件：值用属性/属性方法同步，事件用原生监听
export function SakugaInput({
  value = "",
  onChange,
  placeholder,
  label,
  type = "text",
  maxLength,
  disabled,
  onFocus,
  className,
  style,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el && el.value !== value) el.value = value ?? "";
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const handleInput = () => {
      let next = el.value;
      if (maxLength && next.length > maxLength) {
        next = next.slice(0, maxLength);
        el.value = next;
      }
      onChange?.(next);
    };
    const handleFocus = () => onFocus?.();
    let inner = el.shadowRoot?.querySelector("input");

    el.addEventListener("input", handleInput);
    inner?.addEventListener("focus", handleFocus);
    const raf = inner
      ? 0
      : requestAnimationFrame(() => {
          inner = el.shadowRoot?.querySelector("input");
          inner?.addEventListener("focus", handleFocus);
        });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener("input", handleInput);
      inner?.removeEventListener("focus", handleFocus);
    };
  }, [onChange, maxLength, onFocus]);

  return (
    <sakuga-input
      ref={ref}
      label={label || placeholder || "输入"}
      placeholder={placeholder}
      type={type}
      disabled={disabled || undefined}
      className={className}
      style={{ display: "block", width: "100%", "--sk-input-width": "100%", ...style }}
    />
  );
}

export function SakugaSlider({ value, min, max, step, onChange, onFocus, label, disabled, style }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el && Number(el.value) !== Number(value)) el.value = String(value);
  }, [value]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const handleInput = () => onChange?.(Number(el.value));
    const handleFocus = () => onFocus?.();
    let inner = el.shadowRoot?.querySelector("input");

    el.addEventListener("input", handleInput);
    inner?.addEventListener("focus", handleFocus);
    const raf = inner
      ? 0
      : requestAnimationFrame(() => {
          inner = el.shadowRoot?.querySelector("input");
          inner?.addEventListener("focus", handleFocus);
        });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener("input", handleInput);
      inner?.removeEventListener("focus", handleFocus);
    };
  }, [onChange, onFocus]);

  // 百分比已在行内显示，隐藏控件自带的气泡，避免压到上一行的输入框
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const hideBubble = () => {
      const bubble = el.shadowRoot?.querySelector(".val");
      if (bubble) bubble.style.display = "none";
    };

    hideBubble();
    const raf = requestAnimationFrame(hideBubble);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <sakuga-slider
      ref={ref}
      label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      unit=""
      disabled={disabled || undefined}
      style={{
        display: "block",
        width: "100%",
        marginTop: 0,
        "--sk-slider-width": "100%",
        ...style,
      }}
    />
  );
}

export function SakugaToast({ style, ...props }) {
  const ref = useRef(null);

  // 默认 Toast 只有 236px 宽，中文提示会被截断：加宽并允许换行
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const apply = () => {
      const box = el.shadowRoot?.querySelector(".toast");
      const width = "min(340px, calc(100vw - 40px))";
      el.style.width = width;
      if (!box) return;
      box.style.width = width;
      box.style.height = "auto";
      box.style.minHeight = "56px";
      box.style.whiteSpace = "normal";
      const msg = box.querySelector(".msg");
      if (msg) msg.style.whiteSpace = "normal";
    };

    apply();
    const raf = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <sakuga-toast ref={ref} style={style} {...props} />;
}

export function SakugaToggle({ checked, onChange, label, disabled, style }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el && el.checked !== Boolean(checked)) el.checked = Boolean(checked);
  }, [checked]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const handleChange = () => onChange?.(el.checked);
    el.addEventListener("change", handleChange);
    return () => el.removeEventListener("change", handleChange);
  }, [onChange]);

  return (
    <sakuga-toggle
      ref={ref}
      label={label}
      checked={checked || undefined}
      disabled={disabled || undefined}
      style={{ margin: 0, ...style }}
    />
  );
}