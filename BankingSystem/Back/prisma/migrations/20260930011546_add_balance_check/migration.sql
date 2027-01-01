ALTER TABLE "Account"
ADD CONSTRAINT balance_non_negative CHECK ("balanceCents" >= 0);

-- overdraft protection at db level