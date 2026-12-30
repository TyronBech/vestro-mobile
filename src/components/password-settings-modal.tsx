import React, { useEffect, useRef, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Key } from "lucide-react-native";
import FlatModal from "./flat-modal";
import { ModalClasses } from "../../constants/design";
import { Colors } from "../../constants/colors";
import { Sizes } from "../../constants/sizes";
import { apiLinkGoogle, apiUpdatePassword } from "../services/api/endpoints/auth";
import { verifyWithGoogle } from "../services/google-auth";
import { useAuthStore } from "../store/auth-store";
import type { UserResponse } from "../types";

interface Props {
  user: UserResponse;
  linkGoogle?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function PasswordField({ label, value, onChangeText, newPassword }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  newPassword?: boolean;
}) {
  return (
    <View className={ModalClasses.formField}>
      <Text className={ModalClasses.fieldLabel}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
        autoCapitalize="none" autoCorrect={false} secureTextEntry
        autoComplete={newPassword ? "new-password" : "current-password"} className={ModalClasses.input} />
    </View>
  );
}

export default function PasswordSettingsModal({ user, linkGoogle = false, onClose, onSaved }: Props) {
  const firstPassword = !user.hasPassword;
  const [useGoogle, setUseGoogle] = useState(firstPassword || linkGoogle);
  const [googleVerified, setGoogleVerified] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const googleToken = useRef<string | null>(null);
  const showForm = !useGoogle || googleVerified;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      googleToken.current = null;
    };
  }, []);

  const canEdit = () => {
    const state = useAuthStore.getState();
    return mounted.current && state.isAuthenticated && !state.isSessionLocked && state.user?.id === user.id;
  };

  const run = async (action: () => Promise<void>) => {
    if (inFlight.current || !canEdit()) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      if (canEdit()) setError(err instanceof Error ? err.message : "Try again.");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const handleGoogle = () => run(async () => {
    googleToken.current = null;
    setGoogleVerified(false);
    const token = await verifyWithGoogle();
    if (!token || !canEdit()) return;
    googleToken.current = token;
    setGoogleVerified(true);
  });

  const savePassword = () => run(async () => {
    if (!linkGoogle && password.length < 8) throw new Error("Use at least 8 characters.");
    if (!linkGoogle && password !== confirmation) throw new Error("The new passwords do not match.");
    if ((!useGoogle || linkGoogle) && !currentPassword) throw new Error("Enter your current Vestro password.");
    if (user.is2FAEnabled && !/^\d{6}$/.test(code)) throw new Error("Enter your 6-digit authenticator code.");

    const supabaseToken = googleToken.current;
    if (useGoogle && !supabaseToken) throw new Error("Verify with Google before saving.");
    const proof = useGoogle && supabaseToken
      ? { method: "google" as const, supabaseToken }
      : { method: "password" as const, currentPassword };

    const request = { expectedUserId: user.id, authenticatorCode: user.is2FAEnabled ? code : undefined };
    const response = linkGoogle && supabaseToken
      ? await apiLinkGoogle({ ...request, supabaseToken, currentPassword })
      : await apiUpdatePassword({ ...request, ...proof, newPassword: password });
    if (canEdit() && await useAuthStore.getState().saveProfile(response.data) && mounted.current) onSaved();
  });

  const switchMethod = () => {
    setUseGoogle(!useGoogle);
    setCurrentPassword("");
    setCode("");
    setError("");
    setGoogleVerified(false);
    googleToken.current = null;
  };

  return (
    <FlatModal visible title={linkGoogle ? "Link Google account" : firstPassword ? "Set password" : "Change password"} fitViewport
      onClose={() => { if (!inFlight.current) onClose(); }}
      headerIcon={<Key size={Sizes.iconSmall} color={Colors.textPrimary} />}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text className="text-textSecondary text-sm">
          {linkGoogle ? "Verify Google and enter your current Vestro password to link the accounts." :
            firstPassword ? "Use this password with your email to sign in and unlock Vestro." : "Your new password works for sign-in and session unlock."}
        </Text>
        {useGoogle && (
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={handleGoogle}
            className={ModalClasses.secondaryButton + " mt-3"}>
            <Text className={ModalClasses.secondaryActionLabel}>
              {googleVerified ? "Verify with Google again" : busy ? "Opening Google…" : "Verify with Google"}
            </Text>
          </TouchableOpacity>
        )}
        {!linkGoogle && !firstPassword && user.hasGoogleSignIn && (
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={switchMethod} className="py-3">
            <Text className="text-textPrimary text-sm font-semibold">
              {useGoogle ? "Use current password instead" : "Forgot password? Verify with Google"}
            </Text>
          </TouchableOpacity>
        )}
        {showForm && (
          <>
            {(!useGoogle || linkGoogle) && <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrentPassword} />}
            {!linkGoogle && <PasswordField label="New password" value={password} onChangeText={setPassword} newPassword />}
            {!linkGoogle && <PasswordField label="Confirm new password" value={confirmation} onChangeText={setConfirmation} newPassword />}
            {user.is2FAEnabled && (
              <View className={ModalClasses.formField}>
                <Text className={ModalClasses.fieldLabel}>6-digit authenticator code</Text>
                <TextInput accessibilityLabel="6-digit authenticator code" value={code}
                  onChangeText={(value) => setCode(value.replace(/\D/g, ""))} maxLength={6}
                  keyboardType="number-pad" className={ModalClasses.input + " text-center"} />
              </View>
            )}
          </>
        )}
        {error ? <Text accessibilityRole="alert" className="mt-3 text-sm text-actionPrimary">{error}</Text> : null}
      </ScrollView>
      {showForm && (
        <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={savePassword}
          className={ModalClasses.actionButton + " bg-backgroundDark mt-4"}>
          <Text className={ModalClasses.primaryActionLabel}>{busy ? "Saving…" : linkGoogle ? "Link Google account" : "Save password"}</Text>
        </TouchableOpacity>
      )}
    </FlatModal>
  );
}
