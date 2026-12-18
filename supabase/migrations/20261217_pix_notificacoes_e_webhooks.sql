-- =============================================================================
-- MIGRAÇÃO: RECEPTOR DE NOTIFICAÇÕES PIX (MINI-APP PAGBANK / TON) + WEBHOOKS API
-- v3.11.0 — Conciliação automática segura por Empresa + Valor + Nome do Pagador
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.pix_notificacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id TEXT NOT NULL,
  origem TEXT NOT NULL DEFAULT 'pagbank_notif', -- 'pagbank_notif' | 'ton_notif' | 'pagbank_api' | 'stone_api'
  titulo TEXT,
  mensagem TEXT NOT NULL,
  valor NUMERIC(12, 2) NOT NULL DEFAULT 0,
  pagador_nome TEXT,
  pedido_online_id TEXT,
  status_conciliacao TEXT NOT NULL DEFAULT 'pendente_revisao', -- 'confirmado' | 'pendente_revisao' | 'ignorado'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pix_notificacoes_empresa_data
  ON public.pix_notificacoes (empresa_id, created_at DESC);

ALTER TABLE public.pix_notificacoes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'pix_notificacoes' AND policyname = 'allow_all_pix_notificacoes'
  ) THEN
    CREATE POLICY allow_all_pix_notificacoes ON public.pix_notificacoes FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- Auditoria de quem confirmou o Pix no pedido online (Manual vs. Automático PagBank/Ton)
ALTER TABLE IF EXISTS public.pedidos_online
  ADD COLUMN IF NOT EXISTS pix_confirmado_por TEXT;

ALTER TABLE IF EXISTS public.pedidos_online
  ADD COLUMN IF NOT EXISTS pix_confirmado_em TIMESTAMPTZ;

-- Adiciona pix_notificacoes à publicação Realtime
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pix_notificacoes;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END $$;

-- Função RPC chamada pelo Mini-App Android (PereiraLabs Pix Monitor) ou Webhooks
-- Concilia automaticamente se houver 1 único pedido aberto com o valor exato (ou se bater o 1º nome do cliente)
CREATE OR REPLACE FUNCTION public.processar_notificacao_pix(
  p_empresa_id TEXT,
  p_origem TEXT,
  p_titulo TEXT,
  p_mensagem TEXT,
  p_valor NUMERIC,
  p_pagador TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_notif_id UUID;
  v_match_count INTEGER := 0;
  v_matched_order_id TEXT := NULL;
  v_matched_codigo TEXT := NULL;
  v_first_name TEXT := NULL;
  v_status TEXT := 'pendente_revisao';
BEGIN
  IF p_valor IS NULL OR p_valor <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'valor_invalido');
  END IF;

  -- Conta pedidos online abertos via Pix com o valor exato (± R$ 0,02) para esta empresa
  SELECT COUNT(*) INTO v_match_count
  FROM public.pedidos_online
  WHERE empresa_id = p_empresa_id
    AND status IN ('recebido', 'preparando', 'saiu_entrega')
    AND COALESCE(pix_confirmado, false) = false
    AND LOWER(COALESCE(forma_pagamento, '')) LIKE '%pix%'
    AND ABS(COALESCE(total, 0) - p_valor) <= 0.02;

  IF v_match_count = 1 THEN
    SELECT id, codigo INTO v_matched_order_id, v_matched_codigo
    FROM public.pedidos_online
    WHERE empresa_id = p_empresa_id
      AND status IN ('recebido', 'preparando', 'saiu_entrega')
      AND COALESCE(pix_confirmado, false) = false
      AND LOWER(COALESCE(forma_pagamento, '')) LIKE '%pix%'
      AND ABS(COALESCE(total, 0) - p_valor) <= 0.02
    ORDER BY created_at ASC
    LIMIT 1;
  ELSIF v_match_count > 1 AND p_pagador IS NOT NULL AND LENGTH(TRIM(p_pagador)) >= 3 THEN
    -- Desempate seguro pelo primeiro nome do pagador
    v_first_name := LOWER(SPLIT_PART(TRIM(p_pagador), ' ', 1));
    SELECT id, codigo INTO v_matched_order_id, v_matched_codigo
    FROM public.pedidos_online
    WHERE empresa_id = p_empresa_id
      AND status IN ('recebido', 'preparando', 'saiu_entrega')
      AND COALESCE(pix_confirmado, false) = false
      AND LOWER(COALESCE(forma_pagamento, '')) LIKE '%pix%'
      AND ABS(COALESCE(total, 0) - p_valor) <= 0.02
      AND LOWER(COALESCE(cliente_nome, '')) LIKE '%' || v_first_name || '%'
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF v_matched_order_id IS NOT NULL THEN
    UPDATE public.pedidos_online
    SET pix_confirmado = true,
        pix_confirmado_por = 'Automático (' || CASE WHEN COALESCE(p_origem, '') = 'ton_notif' THEN 'Ton' ELSE 'PagBank' END || ')',
        pix_confirmado_em = NOW(),
        updated_at = NOW()
    WHERE id = v_matched_order_id
      AND empresa_id = p_empresa_id;
    v_status := 'confirmado';
  END IF;

  INSERT INTO public.pix_notificacoes (
    empresa_id, origem, titulo, mensagem, valor, pagador_nome, pedido_online_id, status_conciliacao
  )
  VALUES (
    p_empresa_id, COALESCE(p_origem, 'pagbank_notif'), p_titulo, p_mensagem, p_valor, p_pagador, v_matched_order_id, v_status
  )
  RETURNING id INTO v_notif_id;

  RETURN jsonb_build_object(
    'ok', true,
    'notificacao_id', v_notif_id,
    'status', v_status,
    'pedido_online_id', v_matched_order_id,
    'pedido_codigo', v_matched_codigo
  );
END;
$$;
