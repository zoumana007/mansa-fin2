import type { ComponentProps } from "react";
import { ActionButton as SharedActionButton } from "@mansa/mobile-ui/action-button";
import { colors } from "../theme/tokens";

export function ActionButton(props: Omit<ComponentProps<typeof SharedActionButton>, "palette">) {
  return <SharedActionButton {...props} palette={colors} />;
}
