export function parsePersonalTransferLink(value: string) {
  return /^mansa:\/\/transfer\/([a-z0-9][a-z0-9_.-]{1,39})$/i.exec(value.trim())?.[1] ?? null;
}

export type SharedRecipientEntry = { id: number; handle: string };
