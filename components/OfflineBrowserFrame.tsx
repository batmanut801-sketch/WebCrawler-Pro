import { OfflineBrowserFrame as WebOfflineBrowserFrame } from "./OfflineBrowserFrame.web";
import type { OfflineBrowserFrameProps } from "./OfflineBrowserFrame.types";

export function OfflineBrowserFrame(props: OfflineBrowserFrameProps) {
  return <WebOfflineBrowserFrame {...props} />;
}
