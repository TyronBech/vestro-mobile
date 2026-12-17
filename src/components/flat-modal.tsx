import React, { useState, useEffect } from "react";
import {
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Keyboard,
} from "react-native";
import { X } from "lucide-react-native";
import { Colors } from "../../constants/colors";

import Toast from "./toast";
import { useAuthStore } from "../store/auth-store";

export const flatModalInputClassName = "border border-border rounded-xl px-4 py-2.5 text-sm font-bold text-textPrimary bg-backgroundLight";
export const flatModalFieldLabelClassName = "text-[10px] font-black uppercase tracking-widest text-textSecondary mb-1.5";

interface FlatModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  headerIcon?: React.ReactNode;
  fitViewport?: boolean;
  children: React.ReactNode;
}

export default function FlatModal({
  visible,
  onClose,
  title,
  headerIcon,
  fitViewport = false,
  children,
}: FlatModalProps) {
  const canShowModal = useAuthStore((state) => state.isAuthenticated && !state.isSessionLocked);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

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

  return (
    <Modal
      visible={visible && canShowModal}
      animationType={canShowModal ? "fade" : "none"}
      transparent
      onRequestClose={onClose}
    >
      <View style={[styles.container, fitViewport && styles.viewportContainer]}>
        {/* Backdrop (closes modal on press) */}
        <Pressable style={styles.backdrop} onPress={onClose} />

        {/* Modal content container */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" || (!fitViewport && keyboardVisible) ? "padding" : undefined}
          style={[styles.keyboardView, fitViewport && styles.viewportKeyboardView]}
          pointerEvents="box-none"
        >
          {/* Modal Content */}
          <View
            style={[styles.modalContent, fitViewport && styles.viewportModalContent]}
            className={fitViewport ? "border-2 border-border bg-background rounded-2xl px-6 py-4" : "border-2 border-border bg-background rounded-2xl p-6"}
          >
            {/* Header */}
            <View className={fitViewport ? "flex-row justify-between items-center mb-3" : "flex-row justify-between items-center mb-6"}>
              <View className="flex-row items-center flex-1 mr-2">
                {headerIcon && <View style={{ marginRight: 8 }}>{headerIcon}</View>}
                <Text
                  className="text-base font-black text-textPrimary uppercase tracking-wider flex-shrink"
                  numberOfLines={fitViewport ? undefined : 1}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                className="p-1"
                hitSlop={fitViewport ? 8 : undefined}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={20} color={Colors.textMuted} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>

            {children}
          </View>
        </KeyboardAvoidingView>
      </View>
      <Toast />
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  viewportContainer: { paddingVertical: 12 },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(55, 55, 55, 0.4)", // flat backdrop tint
  },
  keyboardView: {
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  viewportKeyboardView: { flex: 1 },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    shadowColor: "transparent",
    elevation: 0,
  },
  viewportModalContent: { flexShrink: 1, maxHeight: "100%", maxWidth: 380 },
});
