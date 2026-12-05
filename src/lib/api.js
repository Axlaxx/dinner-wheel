const BASE = "/api";

async function request(path, options) {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch {
    throw new Error("无法连接数据服务，请确认后端已启动；如仍失败请联系管理员。");
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    /* 非 JSON 响应按下方状态码处理 */
  }

  if (!response.ok) {
    throw new Error(data?.error || `数据服务返回错误（${response.status}），请联系管理员。`);
  }

  return data;
}

export function fetchState() {
  return request("/state");
}

export function saveState(state) {
  return request("/state", { method: "PUT", body: JSON.stringify(state) });
}