begin;

alter table public.lagobet_wallet_transactions
  drop constraint if exists lagobet_wallet_transactions_kind_check;

alter table public.lagobet_wallet_transactions
  add constraint lagobet_wallet_transactions_kind_check
  check (kind = any (array[
    'deposit_credit'::text,
    'bet_debit'::text,
    'win_credit'::text,
    'refund_credit'::text,
    'withdrawal_debit'::text,
    'admin_credit'::text,
    'admin_debit'::text,
    'aviator_bet_debit'::text,
    'aviator_win_credit'::text,
    'aviator_refund_credit'::text,
    'mines_bet_debit'::text,
    'mines_win_credit'::text,
    'dice_bet_debit'::text,
    'dice_win_credit'::text,
    'bet_cashout_credit'::text,
    'jackpot_debit'::text,
    'jackpot_win_credit'::text,
    'jackpot_refund_credit'::text,
    'instant_bet_debit'::text,
    'instant_win_credit'::text,
    'bonus_first_deposit'::text,
    'bonus_promo'::text,
    'bonus_referral'::text
  ]));

commit;
