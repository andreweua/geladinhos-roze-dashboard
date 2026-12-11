-- =============================================================================
-- MIGRAÇÃO: PEDIDOS ONLINE (SITE -> PDV), ACOMPANHAMENTO & CONTROLE DA VITRINE
-- Multi-Tenant + Multi-Filial (Matriz Jaú-SP / Filial Três Pontas-MG) — v3.9.0
-- =============================================================================

-- 1. Colunas de controle da Vitrine / Domínio na tabela empresas
ALTER TABLE IF EXISTS public.empresas
  ADD COLUMN IF NOT EXISTS vitrine_aberta BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE IF EXISTS public.empresas
  ADD COLUMN IF NOT EXISTS taxa_entrega NUMERIC(10, 2) NOT NULL DEFAULT 0;

ALTER TABLE IF EXISTS public.empresas
  ADD COLUMN IF NOT EXISTS horario_funcionamento TEXT DEFAULT 'Todos os dias • 13h às 21h';

ALTER TABLE IF EXISTS public.empresas
  ADD COLUMN IF NOT EXISTS dominio_customizado TEXT;

-- 2. Tabela de Pedidos Online (enviados pela Landing Page / Cardápio Digital)
CREATE TABLE IF NOT EXISTS public.pedidos_online (
  id TEXT PRIMARY KEY,
  codigo TEXT NOT NULL,
  empresa_id TEXT NOT NULL,
  cliente_nome TEXT NOT NULL,
  cliente_telefone TEXT,
  modalidade TEXT NOT NULL DEFAULT 'retirada', -- 'retirada' | 'delivery'
  endereco TEXT,
  forma_pagamento TEXT NOT NULL DEFAULT 'Pix',
  itens JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  taxa_entrega NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'recebido', -- 'recebido' | 'preparando' | 'saiu_entrega' | 'entregue' | 'cancelado'
  pix_copia_cola TEXT,
  pix_confirmado BOOLEAN NOT NULL DEFAULT FALSE,
  convertido_pdv BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.pedidos_online
  ADD COLUMN IF NOT EXISTS pix_confirmado BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_pedidos_online_empresa_status
  ON public.pedidos_online (empresa_id, status, created_at DESC);

ALTER TABLE public.pedidos_online ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'pedidos_online' AND policyname = 'allow_all_pedidos_online'
  ) THEN
    CREATE POLICY allow_all_pedidos_online ON public.pedidos_online FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
