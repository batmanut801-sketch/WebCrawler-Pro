import type { StyleProp, ViewStyle } from "react-native";

export interface OfflineBrowserFrameProps {
  html: string;
  pageUrl: string;
  reloadKey: number;
  /** file:// URI of the mirrored page on the device (native only). */
  localFileUri?: string;
  /** file:// URI of the folder the WebView may read from. */
  localRootUri?: string;
  style?: StyleProp<ViewStyle>;
  onLoadStart: () => void;
  onLoadEnd: () => void;
  onError: (message: string) => void;
  onLinkPress: (url: string) => void;
}
