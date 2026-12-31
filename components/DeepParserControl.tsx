import { ToggleRow } from "@/components/ToggleRow";
import { colors } from "@/constants/theme";

interface DeepParserControlProps {
  enabled: boolean;
  onToggle: () => void;
}

export function DeepParserControl({ enabled, onToggle }: DeepParserControlProps) {
  return <ToggleRow color={colors.orange} description="Finds links inside playlists, sitemaps, feeds and scripts" icon="git-branch-outline" onChange={onToggle} title="Deep Nested Parser (XML/M3U)" value={enabled} />;
}
