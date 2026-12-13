-- =============================================================================
-- MIGRAÇÃO CONSOLIDADA — AUDITORIA TÉCNICA ONDA 1 (v3.10.0)
-- 100% Idempotente: pode ser executada com segurança no Supabase SQL Editor
-- =============================================================================

-- 1. Garantir colunas essenciais em public.vendas
ALTER TABLE IF EXISTS public.vendas
  ADD COLUMN IF NOT EXISTS empresa_id TEXT;

ALTER TABLE IF EXISTS public.vendas
  ADD COLUMN IF NOT EXISTS motivo_cancelamento TEXT;

ALTER TABLE IF EXISTS public.vendas
  ADD COLUMN IF NOT EXISTS cancelada_em TIMESTAMPTZ;

ALTER TABLE IF EXISTS public.vendas
  ADD COLUMN IF NOT EXISTS estornou_estoque BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_vendas_empresa_data
  ON public.vendas (empresa_id, data_venda DESC);

-- 2. Garantir coluna pix_confirmado em public.pedidos_online
ALTER TABLE IF EXISTS public.pedidos_online
  ADD COLUMN IF NOT EXISTS pix_confirmado BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Higienizar chaves Pix tipo telefone que tenham espaços/hífens (padrão E.164 BACEN)
UPDATE public.empresas
SET chave_pix = '+55' || regexp_replace(regexp_replace(chave_pix, '^\+?55', ''), '[^0-9]', '', 'g')
WHERE chave_pix_tipo = 'telefone'
  AND chave_pix IS NOT NULL
  AND length(regexp_replace(regexp_replace(chave_pix, '^\+?55', ''), '[^0-9]', '', 'g')) IN (10, 11);

-- 4. Adicionar tabelas operacionais ao Supabase Realtime (idempotente)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['pedidos_online', 'turnos_caixa', 'lancamentos_financeiros'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION WHEN duplicate_object THEN
        NULL;
      END;
    END IF;
  END LOOP;
END $$;
