import { Modal, type ModalProps } from "react-native";
import { useReducedMotion } from "@mansa/mobile-ui";

export function ClientModal({ animationType = "fade", ...props }: ModalProps) {
  const reducedMotion = useReducedMotion();
  return <Modal {...props} animationType={reducedMotion ? "none" : animationType} />;
}
