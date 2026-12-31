import { BrowserFrame as WebBrowserFrame } from "./BrowserFrame.web";
import type { BrowserFrameProps } from "./BrowserFrame.types";

export function BrowserFrame(props: BrowserFrameProps) {
  return <WebBrowserFrame {...props} />;
}
