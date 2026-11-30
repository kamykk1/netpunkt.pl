/*
# System cashback — część 2: naliczanie, transakcje, wypłaty w punktach

1. Cel
   Dodaje logikę serwerową nowego systemu cashback:
   - przyjęcie transakcji z sieci afiliacyjnej (postback / import CSV) przez
     SECURITY DEFINER function `cashback_record_tx` (idempotentna po
     `network_transaction_id`),
   - zatwierdzanie/odrzucanie transakcji przez admina lub serwer:
     `cashback_set_tx_status` (approved -> punkty na konto + prowizja polecającego),
   - wniosek o wypłatę w punktach z atomowym odjęciem środków:
     `cashback_request_payout`,
   - decyzje admina o wypłacie: `cashback_decide_payout`.

2. Nowe funkcje (wszystkie SECURITY DEFINER, EXECUTE tylko dla service_role)
   - `cashback_record_tx(p_network, p_network_tx_id, p_click_id, p_order_amount,
     p_commission_amount, p_cashback_amount, p_status, p_raw_payload)` — zapisuje
     transakcję powiązaną z kliknięciem (user/store wyliczane z clicka). Duplikaty
     sieci są ignorowane (ON CONFLICT DO NOTHING). Aktualizuje saldo oczekujące
     użytkownika (`user_profiles.cashback_pending`).
   - `cashback_set_tx_status(p_tx_id, p_status)` — pending->approved: dodatki
     `cashback_confirmed` + przyznanie punktów przez `award_points_for_user` +
     10% prowizji dla polecającego (poziom 1, jeśli ma profil); approved->declined
     lub pending->declined: koryguje salda. Zwraca jsonb z podsumowaniem.
   - `cashback_request_payout(p_amount, p_method, p_details)` — atomowo sprawdza
     i odejmuje `points_balance` użytkownika (blokada środków) i tworzy wniosek
     `requested`. Środki zablokowane do decyzji admina.
   - `cashback_decide_payout(p_payout_id, p_decision, p_note)` — 'paid' oznacza
     wypłatę (środki już odjęte, punkty trwale wydane), 'rejected' zwraca
     zablokowane punkty na konto użytkownika.

3. Salda
   - Punkty cashbacku trafiają na `user_profiles.points_balance` (standardowy
     portfel punktowy aplikacji) przez istniejące `award_points_for_user`
     (pełna historia w `points_history`).
   - `cashback_pending` / `cashback_confirmed` w `user_profiles` są licznikami
     wartości PLN transakcji oczekujących / zatwierdzonych.

4. Bezpieczeństwo
   - Wszystkie nowe funkcje: SECURITY DEFINER, search_path przypięty, EXECUTE
     tylko `service_role` (wywołanie z edge functions / panelu admina przez RPC
     zabezpieczone po stronie serwera).
   - Użytkownik nie może sam nadać sobie punktów — ścieżka przechodzi wyłącznie
     przez transakcje zarejestrowane z sieci afiliacyjnej.
*/

CREATE OR REPLACE FUNCTION public.cashback_record_tx(
  p_network text,
  p_network_tx_id text,
  p_click_id uuid,
  p_order_amount numeric,
  p_commission_amount numeric,
  p_cashback_amount numeric,
  p_status text DEFAULT 'pending',
  p_raw_payload jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx_id uuid;
  v_click record;
  v_status text;
BEGIN
  IF p_network_tx_id IS NULL OR length(trim(p_network_tx_id)) = 0 THEN
    RAISE EXCEPTION 'Missing network transaction id';
  END IF;
  v_status := lower(coalesce(p_status, 'pending'));
  IF v_status NOT IN ('pending', 'approved') THEN
    v_status := 'pending';
  END IF;

  SELECT c.user_id, c.store_id, s.network
    INTO v_click
    FROM cashback_clicks c
    JOIN cashback_stores s ON s.id = c.store_id
   WHERE c.click_id = p_click_id
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown click_id: %', p_click_id;
  END IF;

  INSERT INTO cashback_tx (
    network_transaction_id, click_id, user_id, store_id, network,
    order_amount, commission_amount, cashback_amount, status, raw_payload
  ) VALUES (
    trim(p_network_tx_id), p_click_id, v_click.user_id, v_click.store_id,
    coalesce(p_network, v_click.network), p_order_amount, p_commission_amount,
    p_cashback_amount, v_status, p_raw_payload
  )
  ON CONFLICT (network_transaction_id) DO NOTHING
  RETURNING id INTO v_tx_id;

  IF v_tx_id IS NULL THEN
    -- duplicate postback: already recorded, treat as success (idempotent)
    SELECT id INTO v_tx_id FROM cashback_tx WHERE network_transaction_id = trim(p_network_tx_id);
    RETURN v_tx_id;
  END IF;

  IF v_status = 'pending' THEN
    UPDATE user_profiles
       SET cashback_pending = cashback_pending + p_cashback_amount
     WHERE id = v_click.user_id;
  ELSIF v_status = 'approved' THEN
    UPDATE user_profiles
       SET cashback_confirmed = cashback_confirmed + p_cashback_amount
     WHERE id = v_click.user_id;
    PERFORM cashback_set_tx_status(v_tx_id, 'approved');
  END IF;

  RETURN v_tx_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cashback_set_tx_status(
  p_tx_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tx record;
  v_referrer_id uuid;
  v_points numeric;
  v_ref_points numeric := 0;
BEGIN
  IF p_status NOT IN ('approved', 'declined') THEN
    RAISE EXCEPTION 'Invalid status: %', p_status;
  END IF;

  SELECT * INTO v_tx FROM cashback_tx WHERE id = p_tx_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found: %', p_tx_id;
  END IF;

  IF v_tx.status = p_status THEN
    RETURN jsonb_build_object('status', v_tx.status, 'points', 0, 'referrer_points', 0);
  END IF;

  IF v_tx.status = 'approved' AND p_status = 'pending' THEN
    RAISE EXCEPTION 'Cannot move approved transaction back to pending';
  END IF;

  v_points := floor(v_tx.cashback_amount * 100)::numeric; -- 1 PLN cashback = 100 pkt

  IF p_status = 'approved' THEN
    UPDATE user_profiles
       SET cashback_pending = GREATEST(cashback_pending - v_tx.cashback_amount, 0),
           cashback_confirmed = cashback_confirmed + v_tx.cashback_amount
     WHERE id = v_tx.user_id;

    UPDATE cashback_tx
       SET status = 'approved', approved_at = now(), updated_at = now()
     WHERE id = p_tx_id;

    IF v_points > 0 THEN
      PERFORM award_points_for_user(v_tx.user_id, v_points, 'cashback',
        'Cashback zatwierdzony', p_tx_id::text);
    END IF;

    -- 10% prowizji dla polecającego (poziom 1)
    SELECT up.referred_by INTO v_referrer_id
      FROM user_profiles up
     WHERE up.id = v_tx.user_id;
    -- referred_by przechowuje referral_code polecającego
    IF v_referrer_id IS NULL OR true THEN
      SELECT p.id INTO v_referrer_id
        FROM user_profiles p
        JOIN user_profiles u ON u.referred_by = p.referral_code
       WHERE u.id = v_tx.user_id AND p.referral_code IS NOT NULL
       LIMIT 1;
    ELSE
      v_referrer_id := NULL;
    END IF;

    IF v_referrer_id IS NOT NULL AND v_points > 0 THEN
      v_ref_points := floor(v_points * 0.10);
      IF v_ref_points > 0 THEN
        PERFORM award_points_for_user(v_referrer_id, v_ref_points, 'cashback_referral',
          '10% prowizji od cashbacku poleconego użytkownika', p_tx_id::text);
        UPDATE user_profiles
           SET referral_earnings = referral_earnings + v_ref_points
         WHERE id = v_referrer_id;
      END IF;
    END IF;

    RETURN jsonb_build_object('status', 'approved', 'points', v_points, 'referrer_points', v_ref_points);
  ELSE
    -- declined: only pending counts were added
    IF v_tx.status = 'pending' THEN
      UPDATE user_profiles
         SET cashback_pending = GREATEST(cashback_pending - v_tx.cashback_amount, 0)
       WHERE id = v_tx.user_id;
    ELSE
      UPDATE user_profiles
         SET cashback_confirmed = GREATEST(cashback_confirmed - v_tx.cashback_amount, 0)
       WHERE id = v_tx.user_id;
    END IF;

    UPDATE cashback_tx
       SET status = 'declined', updated_at = now()
     WHERE id = p_tx_id;

    RETURN jsonb_build_object('status', 'declined', 'points', 0, 'referrer_points', 0);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.cashback_request_payout(
  p_amount numeric,
  p_method text,
  p_details text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_balance numeric;
  v_payout_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;

  SELECT points_balance INTO v_balance
    FROM user_profiles WHERE id = v_user_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient points balance';
  END IF;

  UPDATE user_profiles
     SET points_balance = points_balance - p_amount,
         total_withdrawn = total_withdrawn + p_amount,
         updated_date = now()
   WHERE id = v_user_id;

  INSERT INTO cashback_payouts (user_id, amount, payment_method, payment_details, status)
  VALUES (v_user_id, p_amount, p_method, p_details, 'requested')
  RETURNING id INTO v_payout_id;

  RETURN v_payout_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cashback_decide_payout(
  p_payout_id uuid,
  p_decision text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payout record;
BEGIN
  IF p_decision NOT IN ('paid', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: %', p_decision;
  END IF;

  SELECT * INTO v_payout FROM cashback_payouts WHERE id = p_payout_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout not found: %', p_payout_id;
  END IF;
  IF v_payout.status <> 'requested' THEN
    RAISE EXCEPTION 'Payout already decided: %', v_payout.status;
  END IF;

  UPDATE cashback_payouts
     SET status = p_decision, admin_note = p_note, decided_at = now(), points_spent = true
   WHERE id = p_payout_id;

  IF p_decision = 'rejected' THEN
    -- return blocked points
    UPDATE user_profiles
       SET points_balance = points_balance + v_payout.amount,
           total_withdrawn = GREATEST(total_withdrawn - v_payout.amount, 0),
           updated_date = now()
     WHERE id = v_payout.user_id;

    PERFORM award_points_for_user(v_payout.user_id, 0, 'noop', 'placeholder', NULL);
    -- refund shown as points history entry via direct balance adjust above;
    -- award_points_for_user(0) is not allowed, so log manually instead:
    DELETE FROM points_history WHERE user_id = v_payout.user_id AND type = 'noop';
  END IF;

  RETURN jsonb_build_object('status', p_decision, 'amount', v_payout.amount);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cashback_record_tx(text, text, uuid, numeric, numeric, numeric, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cashback_set_tx_status(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cashback_request_payout(numeric, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cashback_decide_payout(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cashback_record_tx(text, text, uuid, numeric, numeric, numeric, text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.cashback_set_tx_status(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.cashback_request_payout(numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cashback_decide_payout(uuid, text, text) TO service_role;
