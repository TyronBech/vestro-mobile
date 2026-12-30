import React, { useState, useEffect, useCallback, useRef } from "react";
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet, Keyboard, AppState } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import * as Haptics from "expo-haptics";
import Animated, { useSharedValue, useAnimatedStyle, withSequence, withTiming } from "react-native-reanimated";
import { Lock, Fingerprint, LogOut, ArrowRight, Eye, EyeOff } from "lucide-react-native";
import { useAuthStore } from "../store/auth-store";
import { useToastStore } from "../store/toast-store";
import { verifyWithGoogle } from "../services/google-auth";
import { apiLogin, apiLoginWith2fa, apiVerifySupabase } from "../services/api/endpoints/auth";
import { Colors } from "../../constants/colors";
import { Sizes } from "../../constants/sizes";
import * as SecureStore from "expo-secure-store";
import { SECURE_STORE_KEYS, SECURE_STORE_OPTIONS } from "../services/api/config";
import StartEngineCard from "./start-engine-card";

export default function SessionLockScreen() {
  const { user, accessToken, logout, biometricUnlock, completeSessionUnlock } = useAuthStore();
  const toast = useToastStore();

  const isSubmittingRef = useRef(false);
  const mounted = useRef(true);
  const hasPrompted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const requires2fa = Boolean(challengeId);
  const canUsePassword = user?.hasPassword !== false;
  const [loading, setLoading] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [rateLimitTimeLeft, setRateLimitTimeLeft] = useState<number>(0);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () => {
      setKeyboardVisible(true);
    });
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  // Load initial rate limit from SecureStore on mount
  useEffect(() => {
    const checkRateLimit = async () => {
      try {
        const storedExpiresAt = await SecureStore.getItemAsync(
          SECURE_STORE_KEYS.RATE_LIMIT_EXPIRES_AT,
          SECURE_STORE_OPTIONS
        );
        if (storedExpiresAt) {
          const expiresAt = parseInt(storedExpiresAt, 10);
          const now = Date.now();
          if (expiresAt > now) {
            const timeLeft = Math.ceil((expiresAt - now) / 1000);
            setRateLimitTimeLeft(timeLeft);
          } else {
            await SecureStore.deleteItemAsync(
              SECURE_STORE_KEYS.RATE_LIMIT_EXPIRES_AT,
              SECURE_STORE_OPTIONS
            );
          }
        }
      } catch (e) {
        console.error("Error loading rate limit in SessionLockScreen:", e);
      }
    };
    checkRateLimit();
  }, []);

  // Countdown timer effect for rate limiting
  useEffect(() => {
    if (rateLimitTimeLeft <= 0) return;

    const timer = setInterval(() => {
      setRateLimitTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          SecureStore.deleteItemAsync(
            SECURE_STORE_KEYS.RATE_LIMIT_EXPIRES_AT,
            SECURE_STORE_OPTIONS
          ).catch((e) => console.error("Error deleting rate limit from store:", e));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [rateLimitTimeLeft]);

  // Card shake animation
  const shakeOffset = useSharedValue(0);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeOffset.value }],
  }));

  const triggerErrorEffects = useCallback(() => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch (e) {}

    shakeOffset.value = withSequence(
      withTiming(-12, { duration: 60 }),
      withTiming(12, { duration: 60 }),
      withTiming(-8, { duration: 60 }),
      withTiming(8, { duration: 60 }),
      withTiming(0, { duration: 60 })
    );
  }, [shakeOffset]);

  useEffect(() => {
    let active = true;
    let check = 0;
    const checkBiometrics = async () => {
      const currentCheck = ++check;
      let available = false;
      if (user?.biometricsEnabled) {
        try {
          const [hasHardware, enrolled, key] = await Promise.all([
            LocalAuthentication.hasHardwareAsync(),
            LocalAuthentication.isEnrolledAsync(),
            SecureStore.getItemAsync(SECURE_STORE_KEYS.BIOMETRIC_KEY, SECURE_STORE_OPTIONS),
          ]);
          available = hasHardware && enrolled && Boolean(key);
        } catch {
          // Password and Google remain available if the biometric check fails.
        }
      }
      if (active && check === currentCheck) setBiometricsAvailable(available);
    };

    void checkBiometrics();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void checkBiometrics();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [user?.id, user?.biometricsEnabled]);

  const handleUnlock = useCallback(async (method: "password" | "google" | "authenticator" | "biometrics") => {
    if (!user || rateLimitTimeLeft > 0 || isSubmittingRef.current) return;
    const isCurrentLock = () => {
      const state = useAuthStore.getState();
      return mounted.current && state.isSessionLocked && state.user?.id === user.id && state.accessToken === accessToken;
    };
    if (!isCurrentLock()) return;
    if (method === "password" && !password) {
      toast.show("Enter your Vestro password", "warning");
      return;
    }
    if (method === "authenticator" && (!challengeId || !/^\d{6}$/.test(twoFactorCode))) {
      toast.show("Enter your 6-digit authenticator code", "warning");
      return;
    }

    hasPrompted.current = true;
    isSubmittingRef.current = true;
    setLoading(true);
    try {
      if (method === "biometrics") {
        if (!biometricsAvailable) return;
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: "Authenticate to unlock Vestro",
          disableDeviceFallback: true,
        });
        if (result.success && isCurrentLock() && await biometricUnlock()) toast.show("Welcome back!", "success");
        else if (!result.success && isCurrentLock() && !["user_cancel", "app_cancel", "system_cancel"].includes(result.error)) {
          toast.show("Biometrics unavailable. Try another unlock method.", "warning");
        }
        return;
      }

      let response;
      if (method === "google") {
        const supabaseToken = await verifyWithGoogle();
        if (!supabaseToken || !isCurrentLock()) return;
        response = await apiVerifySupabase({ supabaseToken, expectedUserId: user.id });
      } else if (method === "authenticator") {
        response = await apiLoginWith2fa({ challengeId, token: twoFactorCode });
      } else {
        response = await apiLogin({ email: user.email, password, expectedUserId: user.id });
      }

      if (!isCurrentLock()) return;
      const { token, user: verifiedUser, requires2fa, challengeId: nextChallenge } = response.data;
      if (requires2fa && nextChallenge && verifiedUser.id === user.id) {
        setPassword("");
        setTwoFactorCode("");
        setChallengeId(nextChallenge);
      } else if (token && await completeSessionUnlock(token, verifiedUser, accessToken)) {
        toast.show("Welcome back!", "success");
      }
    } catch (error: any) {
      if (!isCurrentLock()) return;
      if (error.status === 429) {
        const expiresAt = Date.now() + 15 * 60 * 1000;
        await SecureStore.setItemAsync(
          SECURE_STORE_KEYS.RATE_LIMIT_EXPIRES_AT, expiresAt.toString(), SECURE_STORE_OPTIONS
        ).catch(() => {});
        if (isCurrentLock()) setRateLimitTimeLeft(900);
      } else {
        if (method === "biometrics" && error.status === 401) setBiometricsAvailable(false);
        if (method === "authenticator" && error.status === 409) setChallengeId("");
        toast.show(error.message || "Could not unlock Vestro. Try again.", "error");
        triggerErrorEffects();
      }
    } finally {
      isSubmittingRef.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [accessToken, biometricUnlock, biometricsAvailable, challengeId, completeSessionUnlock, password,
    rateLimitTimeLeft, toast, triggerErrorEffects, twoFactorCode, user]);

  useEffect(() => {
    if (!biometricsAvailable || rateLimitTimeLeft > 0 || hasPrompted.current || challengeId) return;
    const timer = setTimeout(() => void handleUnlock("biometrics"), 600);
    return () => clearTimeout(timer);
  }, [biometricsAvailable, challengeId, handleUnlock, rateLimitTimeLeft]);

  const handleLogout = async () => {
    await logout();
    setPassword("");
    setTwoFactorCode("");
    setChallengeId("");
    toast.show("Session disconnected", "info");
  };

  return (
    <View style={styles.overlay} className="absolute inset-0 z-50 bg-background items-center justify-center px-6">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : (keyboardVisible ? "padding" : undefined)}
        className="w-full max-w-sm items-center"
      >
        <Animated.View style={[styles.card, cardAnimatedStyle]} className="w-full border border-borderLight rounded-2xl bg-white p-6 items-center">
          {rateLimitTimeLeft > 0 && (
            <View 
              style={{ 
                position: "absolute", 
                top: 0, 
                left: 0, 
                right: 0, 
                bottom: 0, 
                backgroundColor: Colors.backgroundDark, 
                zIndex: 50, 
                alignItems: "center", 
                justifyContent: "center", 
                padding: 24,
                borderRadius: 16,
              }}
            >
              <Lock size={32} stroke={Colors.actionPrimary} strokeWidth={2.5} className="mb-4" />
              <Text className="text-actionPrimary text-xs font-bold uppercase tracking-widest mt-3 mb-5">
                ACCESS LOCKOUT
              </Text>
              <Text className="text-background font-black text-4xl tracking-widest mb-3">
                {formatTime(rateLimitTimeLeft)}
              </Text>
              <Text className="text-background/60 text-[10px] uppercase font-bold tracking-wider text-center leading-relaxed">
                Too many unlock attempts. Please wait before trying again.
              </Text>
            </View>
          )}
          {/* Locked Header */}
          <View className="bg-backgroundDark rounded-2xl p-4 w-14 h-14 items-center justify-center mb-4">
            <Lock size={Sizes.iconLargeX} color={Colors.background} strokeWidth={2.5} />
          </View>

          <Text className="text-textPrimary font-black text-xl tracking-wider uppercase mb-1">
            Session Locked
          </Text>
          <Text className="text-textSecondary text-xs font-semibold mb-6 text-center">
            {user?.name || user?.email || "User Session"}
          </Text>

          {/* Biometrics Option */}
          {biometricsAvailable && !requires2fa && (
            <TouchableOpacity
              onPress={() => void handleUnlock("biometrics")}
              disabled={loading}
              className="w-full flex-row items-center justify-center border border-borderLight rounded-2xl py-4 bg-backgroundLight mb-4"
            >
              <Fingerprint size={Sizes.iconMedium} color={Colors.actionPrimary} strokeWidth={2.5} style={{ marginRight: 6 }} />
              <Text className="text-textPrimary font-bold text-xs uppercase tracking-wider">
                Scan Biometrics
              </Text>
            </TouchableOpacity>
          )}

          {/* Form Credentials */}
          <View className="w-full space-y-4">
            {!requires2fa ? canUsePassword && (
              <View key="password-field" className="w-full">
                <Text className="text-textSecondary text-xs uppercase tracking-wider font-bold mb-2">
                  Vestro password
                </Text>
                <View className="flex-row items-center border border-border rounded-2xl px-4 bg-backgroundLight">
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    accessibilityLabel="Vestro password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    placeholderTextColor={Colors.textMuted}
                    secureTextEntry={!showPassword}
                    className="flex-1 py-3 text-textPrimary text-sm font-semibold"
                    autoCapitalize="none"
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} className="p-1">
                    {showPassword ? (
                      <EyeOff size={Sizes.iconXSmall} color={Colors.textSecondary} strokeWidth={2.5} />
                    ) : (
                      <Eye size={Sizes.iconXSmall} color={Colors.textSecondary} strokeWidth={2.5} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View key="2fa-field" className="w-full">
                <Text className="text-textSecondary text-xs uppercase tracking-wider font-bold mb-2">
                  6-digit authenticator code
                </Text>
                <View className="flex-row items-center border border-border rounded-2xl px-4 bg-backgroundLight">
                  <TextInput
                    value={twoFactorCode}
                    onChangeText={setTwoFactorCode}
                    accessibilityLabel="6-digit authenticator code"
                    keyboardType="number-pad"
                    maxLength={6}
                    className="flex-1 py-3 text-textPrimary text-sm font-bold tracking-widest text-center"
                    autoCapitalize="none"
                  />
                </View>
              </View>
            )}

            {(requires2fa || canUsePassword) && <TouchableOpacity
              onPress={() => void handleUnlock(requires2fa ? "authenticator" : "password")}
              disabled={loading}
              className="bg-backgroundDark rounded-2xl py-4 items-center justify-center flex-row w-full mt-2"
            >
              <Text className="text-background font-bold text-xs uppercase tracking-wider mr-2">
                {loading ? "Verifying..." : requires2fa ? "Verify & Unlock" : "Unlock with password"}
              </Text>
              {!loading && <ArrowRight size={Sizes.iconExtraSmall} color={Colors.background} strokeWidth={2.5} />}
            </TouchableOpacity>}
            {requires2fa ? (
              <TouchableOpacity onPress={() => { setChallengeId(""); setTwoFactorCode(""); }}
                disabled={loading} className="items-center py-3">
                <Text className="text-textSecondary text-xs font-bold">Choose another method</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={() => void handleUnlock("google")}
                disabled={loading || rateLimitTimeLeft > 0}
                className="w-full items-center justify-center border border-borderLight rounded-2xl py-4 mt-3">
                <Text className="text-textPrimary text-xs font-bold">Continue with Google</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>

        <StartEngineCard />

        {/* Disconnect Option */}
        <TouchableOpacity
          onPress={handleLogout}
          className="flex-row items-center mt-8 border border-borderLight rounded-2xl px-6 py-3 bg-background"
        >
          <LogOut size={Sizes.iconXSmall} color={Colors.actionPrimary} strokeWidth={2.5} style={{ marginRight: 6 }} />
          <Text className="text-actionPrimary font-bold text-xs uppercase tracking-wider">
            Disconnect Session
          </Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  card: {
    shadowColor: "transparent",
    elevation: 0,
  },
});
