alter table public.lagobet_wallet_transactions drop constraint lagobet_wallet_transactions_kind_check;

alter table public.lagobet_wallet_transactions
  add constraint lagobet_wallet_transactions_kind_check
  check (kind = any (array['deposit_credit', 'bet_debit', 'win_credit', 'refund_credit', 'withdrawal_debit', 'admin_credit']::text[]));
