-- Preserve existing participant records while making request cancellation and
-- expiry explicit in the expense-share projection.
ALTER TYPE "ExpenseShareParticipantStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TYPE "ExpenseShareParticipantStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';
