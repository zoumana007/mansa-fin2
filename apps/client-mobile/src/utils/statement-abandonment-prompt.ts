/** Single-use native callbacks, bound to the original screen/session. */
export function createStatementAbandonmentPrompt({
  isCurrent,
  onClose,
  onAccept,
}: {
  isCurrent: () => boolean;
  onClose: () => void;
  onAccept: () => void;
}) {
  let open = true;
  const close = () => {
    if (!open || !isCurrent()) return false;
    open = false;
    onClose();
    return true;
  };
  return {
    cancel: close,
    accept() {
      if (close()) onAccept();
    },
  };
}
