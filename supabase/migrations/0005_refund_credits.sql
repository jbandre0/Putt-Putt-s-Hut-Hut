-- Putt Putt's Hut Hut: money coming back on a refund
--
-- When a buyer returns a disc, platforms often credit some selling fees back.
-- Every other money column is a cost or a price, so this needs its own column.
-- Only meaningful on refund transactions.

alter table public.pphh_transactions
  add column fees_refunded_cents integer not null default 0 check (fees_refunded_cents >= 0);
