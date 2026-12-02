// Thin client for the API. Every call goes through /api (proxied to the server
// in development). Errors are ApiError objects with a machine-readable `code`.
export class ApiError extends Error {
  constructor(status, code, message, details = {}) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Cannot reach the server");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new ApiError(res.status, data?.code || "SERVER_ERROR", data?.error, data || {});
  }
  return data;
}

function query(params) {
  const usable = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
  return usable.length ? `?${new URLSearchParams(usable).toString()}` : "";
}

export const api = {
  me: () => request("GET", "/me"),
  login: (username, password) => request("POST", "/login", { username, password }),
  logout: () => request("POST", "/logout"),

  appointments: (params) => request("GET", `/appointments${query(params)}`),
  createAppointment: (body) => request("POST", "/appointments", body),
  updateAppointment: (id, body) => request("PUT", `/appointments/${id}`, body),
  setAppointmentStatus: (id, status) => request("PATCH", `/appointments/${id}/status`, { status }),
  deleteAppointment: (id) => request("DELETE", `/appointments/${id}`),

  patientOptions: () => request("GET", "/patients/options"),

  doctors: (all = false) => request("GET", `/doctors${all ? "?all=1" : ""}`),
  createDoctor: (body) => request("POST", "/doctors", body),
  updateDoctor: (id, body) => request("PUT", `/doctors/${id}`, body),

  patients: () => request("GET", "/patients"),
  patientHistory: (id, today) => request("GET", `/patients/${id}/history${query({ today })}`),
  createPatient: (body) => request("POST", "/patients", body),
  updatePatient: (id, body) => request("PUT", `/patients/${id}`, body),
  deletePatient: (id) => request("DELETE", `/patients/${id}`),

  users: () => request("GET", "/users"),
  createUser: (body) => request("POST", "/users", body),
  updateUser: (id, body) => request("PUT", `/users/${id}`, body),

  audit: (limit = 200) => request("GET", `/audit${query({ limit })}`),
};
