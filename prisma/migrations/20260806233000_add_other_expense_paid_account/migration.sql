-- Link dòng tiền 5 (chi phí phát sinh khác) với tài khoản chi trả của CĐT.
ALTER TABLE "OtherExpense" ADD COLUMN IF NOT EXISTS "paidFromAccountId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'OtherExpense_paidFromAccountId_fkey'
  ) THEN
    ALTER TABLE "OtherExpense"
    ADD CONSTRAINT "OtherExpense_paidFromAccountId_fkey"
    FOREIGN KEY ("paidFromAccountId") REFERENCES "BankAccount"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
