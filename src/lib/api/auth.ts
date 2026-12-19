import { apiRequest } from "./client";
import { clearApiSession, readApiSession } from "./session";
import type { MemoryApiSession } from "./types";

const PROVIDER_ENDPOINT = import.meta.env.VITE_PROVIDER_ENDPOINT?.trim() || "http://localhost:3000";

export function signIn(username: string, password: string) {
  return apiRequest<MemoryApiSession>("signin", {
    method: "POST",
    body: JSON.stringify({ username, password, providerEndpoint: PROVIDER_ENDPOINT }),
  });
}

export function signUp(username: string, email: string, password: string) {
  return apiRequest<MemoryApiSession>("signup", {
    method: "POST",
    body: JSON.stringify({ username, email, password, providerEndpoint: PROVIDER_ENDPOINT }),
  });
}

export async function signOut() {
  try {
    if (readApiSession()) {
      await apiRequest<{ ok: true }>("logout", { method: "POST" });
    }
  } finally {
    clearApiSession();
  }
}
