export const conversationBackgrounds = [
  { id: "graphite", label: "Graphite", color: "#16181D" },
  { id: "obsidian", label: "Obsidienne", color: "#0D0E11" },
  { id: "dune", label: "Dune", color: "#30261E" },
  { id: "sahel", label: "Sahel", color: "#3A2D20" },
  { id: "cedar", label: "Cèdre", color: "#302328" },
  { id: "terracotta", label: "Terre cuite", color: "#362421" },
  { id: "forest", label: "Forêt", color: "#192921" },
  { id: "moss", label: "Mousse", color: "#2A3021" },
  { id: "lagoon", label: "Lagon", color: "#172A2E" },
  { id: "ocean", label: "Océan", color: "#192737" },
  { id: "slate", label: "Ardoise", color: "#242A39" },
  { id: "plum", label: "Prune", color: "#2D2638" },
] as const;

export type ConversationBackgroundId = (typeof conversationBackgrounds)[number]["id"] | "default";

export function parseConversationBackground(value: string | null): ConversationBackgroundId {
  return conversationBackgrounds.find((item) => item.id === value)?.id ?? "default";
}
