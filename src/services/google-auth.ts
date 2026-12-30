import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { apiCreateGooglePkce } from "./api/endpoints/auth";
import { supabaseAuthConfig } from "./supabase";

WebBrowser.maybeCompleteAuthSession();

let browserInUse = false;

export async function verifyWithGoogle(): Promise<string | null> {
  if (browserInUse) return null;
  browserInUse = true;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const redirect = Linking.createURL("google-auth");
    const { data: { verifier, challenge } } = await apiCreateGooglePkce();
    const authUrl = `${supabaseAuthConfig.url}/auth/v1`;
    const params = new URLSearchParams({
      provider: "google",
      redirect_to: redirect,
      code_challenge: challenge,
      code_challenge_method: "s256",
      prompt: "select_account",
    });

    const result = await WebBrowser.openAuthSessionAsync(`${authUrl}/authorize?${params}`, redirect);
    if (result.type === "cancel" || result.type === "dismiss") return null;
    if (result.type !== "success" || result.url.split(/[?#]/)[0] !== redirect.split(/[?#]/)[0]) {
      throw new Error("Google verification did not complete. Try again.");
    }
    const code = Linking.parse(result.url).queryParams?.code;
    if (typeof code !== "string" || !code) throw new Error("Google verification did not complete. Try again.");

    const controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), 15_000);
    const response = await fetch(`${authUrl}/token?grant_type=pkce`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", apikey: supabaseAuthConfig.anonKey },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    }).catch(() => { throw new Error("Could not reach Google verification. Try again."); });
    if (!response.ok) throw new Error("Could not verify Google sign-in. Try again.");
    const { access_token: token } = await response.json();
    if (typeof token !== "string" || !token) throw new Error("Could not verify Google sign-in. Try again.");
    return token;
  } finally {
    if (timeout) clearTimeout(timeout);
    browserInUse = false;
  }
}
