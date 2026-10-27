export function isSettingEnabled(id: string, defaultValue = false): boolean {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("paper-settings-toggles") ?? "null");
    if (Array.isArray(stored)) return stored.includes(id);
  } catch {
    // Use the feature default when preferences are unavailable.
  }
  return defaultValue;
}
