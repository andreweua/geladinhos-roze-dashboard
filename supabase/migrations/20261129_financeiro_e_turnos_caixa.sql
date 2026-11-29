-- =============================================================================
-- MIGRAÇÃO: TURNOS DE CAIXA EM NUVEM + MÓDULO FINANCEIRO (DRE & DFC) — v3.8.0
-- PereiraLabs PDV - Foods | Isolamento Estrito Multi-Empresa (empresa_id)
-- =============================================================================

-- 1. Tabela de Turnos de Caixa (Abertura e Fechamento sincronizados entre dispositivos)
CREATE TABLE IF NOT EXISTS public.turnos_caixa (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL,
  operador_nome TEXT NOT NULL DEFAULT 'Operador de Caixa',
  data_abertura TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data_fechamento TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'aberto', -- 'aberto' | 'fechado'
  abertura JSONB NOT NULL DEFAULT '{}'::jsonb,
  fechamento JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_turnos_caixa_empresa_id ON public.turnos_caixa (empresa_id);
CREATE INDEX IF NOT EXISTS idx_turnos_caixa_status ON public.turnos_caixa (empresa_id, status);

-- 2. Tabela de Lançamentos Financeiros (Despesas Fixas, Contas a Pagar/Receber, DRE & DFC)
CREATE TABLE IF NOT EXISTS public.lancamentos_financeiros (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL,
  tipo TEXT NOT NULL, -- 'entrada' | 'saida'
  grupo_dfc TEXT NOT NULL DEFAULT 'operacional', -- 'operacional' | 'investimento' | 'financiamento'
  categoria TEXT NOT NULL,
  descricao TEXT NOT NULL,
  valor NUMERIC(12, 2) NOT NULL DEFAULT 0,
  data_vencimento DATE NOT NULL,
  data_pagamento DATE,
  status TEXT NOT NULL DEFAULT 'pendente', -- 'pago' | 'pendente'
  forma_pagamento TEXT NOT NULL DEFAULT 'Pix',
  recorrente BOOLEAN NOT NULL DEFAULT FALSE,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lancamentos_fin_empresa_id ON public.lancamentos_financeiros (empresa_id);
CREATE INDEX IF NOT EXISTS idx_lancamentos_fin_datas ON public.lancamentos_financeiros (empresa_id, data_vencimento, status);

-- RLS permissiva para sincronização via anon key (isolamento garantido por empresa_id na aplicação)
ALTER TABLE public.turnos_caixa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lancamentos_financeiros ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'turnos_caixa' AND policyname = 'allow_all_turnos_caixa'
  ) THEN
    CREATE POLICY allow_all_turnos_caixa ON public.turnos_caixa FOR ALL USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'lancamentos_financeiros' AND policyname = 'allow_all_lancamentos_financeiros'
  ) THEN
    CREATE POLICY allow_all_lancamentos_financeiros ON public.lancamentos_financeiros FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
