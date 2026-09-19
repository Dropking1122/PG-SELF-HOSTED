export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const token = localStorage.getItem("revd_admin_token");
  const headers = new Headers(init?.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(input, { ...init, headers });
  if (res.status === 401) {
    localStorage.removeItem("revd_admin_token");
    localStorage.removeItem("revd_admin_user");
    window.dispatchEvent(new Event("auth:unauthorized"));
  }
  return res;
}
