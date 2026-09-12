import { TransferStatus } from "../generated/prisma/enums.js";

const transferTransitions: Readonly<Record<TransferStatus, readonly TransferStatus[]>> = {
  [TransferStatus.PENDING]: [TransferStatus.PROCESSING, TransferStatus.CANCELLED],
  [TransferStatus.UNDER_REVIEW]: [TransferStatus.PENDING_CONFIRMATION, TransferStatus.REJECTED],
  [TransferStatus.PENDING_CONFIRMATION]: [TransferStatus.PENDING, TransferStatus.CANCELLED],
  [TransferStatus.REJECTED]: [],
  [TransferStatus.PROCESSING]: [TransferStatus.COMPLETED, TransferStatus.FAILED],
  [TransferStatus.COMPLETED]: [TransferStatus.REVERSED],
  [TransferStatus.FAILED]: [],
  [TransferStatus.CANCELLED]: [],
  [TransferStatus.REVERSED]: [],
};

export function canTransitionTransfer(from: TransferStatus, to: TransferStatus): boolean {
  return transferTransitions[from].includes(to);
}
