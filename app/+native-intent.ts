import * as Linking from "expo-linking";

export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  const parsed = Linking.parse(path);
  const target = parsed.path?.replace(/^\//, "") || parsed.hostname;
  // The browser session consumes this callback. Routing it would replace the locked screen's draft.
  return target === "google-auth" ? null : path;
}
