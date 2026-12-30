import { ActivityIndicator, View } from "react-native";
// Loading the Google auth module also completes an Expo web popup, when present.
import "../src/services/google-auth";
import { Colors } from "../constants/colors";

export default function GoogleAuthCallback() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator accessibilityLabel="Verifying Google sign-in" color={Colors.backgroundDark} />
    </View>
  );
}
