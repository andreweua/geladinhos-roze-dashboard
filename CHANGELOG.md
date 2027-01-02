# Changelog

Todas as alteraÃ§Ãµes notÃ¡veis deste projeto sÃ£o documentadas neste arquivo.

O formato Ã© baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento SemÃ¢ntico (SemVer)](https://semver.org/lang/pt-BR/).

---

## [3.16.9] - 2027-01-02

### Adicionado
- Adicionada e otimizada a foto real responsiva do sabor **Ninho com Morango** (`public/images/sabores/ninho-com-morango.jpg`) na vitrine `public/estacao-da-ro.html` e no modal de Encomenda Especial.
- Versão `v3.16.9` (Build `2027010204`, Android `versionCode 102`).

---

## [3.16.8] - 2027-01-02

### Adicionado (Fotos Reais Responsivas nos Cards da Vitrine Estação da Rô)
- **Galeria Otimizada de Sabores (`public/images/sabores/`)**:
  - Adicionadas e otimizadas para web (`800px`, ~113KB–150KB, carregamento rápido em 4G) as fotos reais de **Brigadeiro com Casquinha**, **Beijinho**, **Ninho com Nutella**, **Leite Ninho** e **Romeu e Julieta**.
- **Cards Responsivos (`public/estacao-da-ro.html`)**:
  - Enquadramento responsivo (`aspect-ratio: 4/3` em desktop/tablet e `16/10` no celular) com `object-fit: cover`, ponto focal ajustado por foto, zoom suave no hover, badge de disponibilidade flutuante e miniatura real no modal de **Encomenda Especial**.
- Versão `v3.16.8` (Build `2027010203`, Android `versionCode 101`).

---

## [3.16.7] - 2027-01-02

### Melhorado (Redesign UX/UI do Modal de Encomenda Especial na Vitrine)
- **Card de Encomenda Especial (`public/estacao-da-ro.html`)**:
  - Corrigida a classe `.modal-card` inexistente (que deixava o modal transparente sobre o fundo escuro) para `.modal` com fundo branco sólido, bordas arredondadas, sombra elevada e scroll interno.
  - Aplicada a identidade visual oficial da **Estação da Rô** (cabeçalho em gradiente vinho com filete dourado, card resumo do sabor selecionado com emoji, preço unitário e **total estimado atualizado em tempo real**).
  - Adicionados chips rápidos de quantidade (`5`, `10`, `15`, `20`, `30 un.`), grade responsiva Nome + WhatsApp, foco estilizado em vinho e fechamento por `✕`, clique fora ou tecla `Esc`.
- Versão `v3.16.7` (Build `2027010202`, Android `versionCode 100`).

---

## [3.16.6] - 2027-01-02

### Corrigido (Trava Definitiva de Estoque na Vitrine `estacao-da-ro.html` & Sincronização `estoque_lotes`)
- **Fim da venda de sabores sem estoque na Vitrine (`public/estacao-da-ro.html`)**:
  - A vitrine deixou de somar linhas duplicadas de `estoque_lotes` e passou a consultar por `produto_id=in.(...)` usando sempre o **registro mais recente (`updated_at`)** de cada sabor.
  - Adicionada **revalidação obrigatória de estoque ao vivo no Supabase no momento do checkout** (antes de enviar o pedido): se um sabor esgotou ou reduziu enquanto o cliente navegava, o envio é bloqueado automaticamente, o carrinho é ajustado e o cliente é direcionado para *Encomenda Especial*.
- **Causa Raiz Corrigida no PDV (`src/services/dataService.ts`)**:
  - Removida a condição `!String(lote.id).startsWith("est-")` em `registerSale`, `confirmPendingSale` e `cancelOrRefundSale`, que fazia o PDV criar linhas duplicadas sem `empresa_id` em vez de atualizar o lote canônico `est-<produto_id>`.
- **Banco Supabase Consolidado (`emp-mx0tejej-ix70`)**:
  - Removidos 9 registros duplicados antigos em `estoque_lotes`, deixando exatamente 1 linha canônica sincronizada por produto.
- Versão `v3.16.6` (Build `2027010201`, Android `versionCode 99`).

---

## [3.16.5] - 2027-01-01

### Melhorado (Seletor Inteligente Multi-Tenant de Ingredientes na Ficha Técnica & DRE)
- **Seletor Dinâmico por Empresa e Marca (`src/components/TechnicalSheetAndDreSection.tsx`)**:
  - Removida a `<datalist>` estática com `id` duplicado e substituída por um seletor nativo multi-tenant que lista automaticamente:
    1. **Ingredientes já usados nas Fichas Técnicas da empresa ativa**;
    2. **Cotações & Notas Fiscais da empresa** diferenciadas por **Marca** (ex.: *Leite Condensado (Moça)* vs. *Leite Condensado (Italac)* com preço unitário individual);
    3. **Matérias-primas do Estoque de Insumos**.
  - Ao escolher um insumo ou alterar a quantidade da receita, o sistema preenche a unidade (`g`/`ml`/`un`) e **recalcula automaticamente o custo fracionado** (mantendo edição manual livre).
- Versão `v3.16.5` (Build `2027010102`, Android `versionCode 98`).

---

## [3.16.4] - 2027-01-01

### Corrigido (Auditoria Contábil Real — Taxas Pix vs. Adquirente, Receita Financeira CDB, CSV do Contador & Slug OFX)
- **Separação de Taxas Pix vs. Cartão (`src/services/financeService.ts`)**:
  - Taxa Pix passa a ser debitada da `Conta Bancária` (e taxa de cartão da `Adquirente`), corrigindo o saldo negativo indevido em `Saldo Adquirente` quando 100% das vendas eram Pix.
- **Receita Financeira (CDB / Rendimentos) & IR s/ Rendimentos (`src/services/financeService.ts`)**:
  - Criadas categorias próprias que não inflam o Faturamento Bruto do **Anexo X MEI** e não são confundidas com a guia **DAS-MEI**.
- **Planilha CSV do Contador & Nomes de Arquivo (`src/lib/accountingExporter.ts`)**:
  - Coluna `Taxas` e `Valor_Liquido` agora refletem a taxa real por forma de pagamento (alinhadas 100% com a DRE).
  - Normalização de acentos nos nomes dos arquivos `.ofx`, `.csv` e `.pdf` (`estacao-da-ro-jau-sp`).
- Versão `v3.16.4` (Build `2027010101`, Android `versionCode 97`).

---

## [3.16.3] - 2026-12-31

### Corrigido (Hotfix Crítico — Tela Branca no PDV / Visão Geral / Pix)
- **`PointOfSaleModal.tsx`:** removido hook `useMemo` chamado após `if (!isOpen) return null;` (violação da Regra de Hooks do React / Error #310 que causava tela branca ao abrir **Novo Pedido / PDV**).
- **`PixEntriesCard.tsx`:** adicionadas proteções defensivas (`try/catch` e validação `Array.isArray`) no carregamento de vendas locais e pedidos online.
- Versão `v3.16.3` (Build `2026123105`, Android `versionCode 96`).

---

## [3.16.2] - 2026-12-31

### Melhorado (Editar/Desfazer DAS-MEI + Vincular Pix Universal na Aba Entradas Pix + Fórmula Explicativa da Provisão)
- **Bloco C — Calendário DAS-MEI (`src/components/MeiAreaPanel.tsx`, `src/components/FinanceSection.tsx`)**:
  - Adicionados botões **Editar** (permite ajustar o valor do DAS de qualquer mês) e **Desfazer** (reverte o pagamento para `Pendente` e estorna da DFC imediatamente).
- **Aba `Entradas Pix (PagBank / Ton)` (`src/components/PixEntriesCard.tsx`)**:
  - Agora exibe o seletor **Vincular Pix** em todas as entradas ainda não confirmadas, permitindo vincular diretamente a **Pedidos Online**, **Vendas PDV Pendentes (reabrir e concluir)**, **Vendas Pix Recentes do PDV** ou **Conciliar como Pix Avulso**.
- **Provisão & Reserva Gerencial (`src/components/FinanceSection.tsx`)**:
  - Adicionada legenda transparente exibindo a base de cálculo (`Lucro Líquido DRE` → `20% Reserva + 50% Pró-labore + 30% Capital de Giro`).
- Versão `v3.16.2` (Build `2026123104`, Android `versionCode 95`).

---

## [3.16.1] - 2026-12-31

### Adicionado (Limite Máximo de 24h no Turno de Caixa + Relatório Mensal & Relatório Detalhado de Vendas)
- **Turno de Caixa com Limite Máximo de 24h (`src/services/cashShiftService.ts`, `src/components/cash/CashShiftModal.tsx`, `src/components/PointOfSaleModal.tsx`)**:
  - Regra operacional com média recomendada de **8h** e limite máximo obrigatório de **24h** por turno.
  - Exibe tempo decorrido e tempo restante no modal de caixa (alerta amarelo após 8h e bloqueio vermelho ao atingir 24h), impedindo novas vendas no PDV até fechar o turno expirado e abrir um novo.
- **Nova Aba `Relatórios de Vendas` no Financeiro (`src/lib/salesReportExporter.ts`, `src/components/SalesReportsPanel.tsx`, `src/components/FinanceSection.tsx`)**:
  - **Relatório Mensal das Vendas (`YYYY-MM`):** Faturamento Bruto, Pedidos, Unidades, Lucro Estimado, Ticket Médio, Estornos, Cortesias (10+1), Formas de Pagamento, Canais, Ranking de Produtos Mais Vendidos e Evolução Dia a Dia — com download em **PDF A4** e **Excel (`.csv`)**.
  - **Relatório Detalhado das Vendas:** listagem completa pedido a pedido no período selecionado com busca, filtro de status (*Concluídas, Estornadas, Pendentes, Todas*) e forma de pagamento — com download em **PDF Paisagem** e **Excel (`.csv`)**.
- Versão `v3.16.1` (Build `2026123103`, Android `versionCode 94`).

---

## [3.16.0] - 2026-12-31

### Adicionado (Aba Dedicada Entradas Pix + Meu MEI & API Oficial Receita Federal + UI/UX Financeiro)
- **Nova Aba Dedicada `Entradas Pix (PagBank / Ton)` (`src/components/FinanceSection.tsx`)**:
  - `PixEntriesCard` agora possui aba própria dentro da área Financeira para conciliação limpa e rápida.
- **Nova Aba `Meu MEI & API Oficial` — Blocos A a E (`src/components/MeiAreaPanel.tsx`, `src/services/financeService.ts`, `src/lib/accountingExporter.ts`)**:
  - **Bloco A (Base Legal + API Oficial Receita Federal):** consulta automática de CNPJ em tempo real via **BrasilAPI / Receita Federal**, preenchendo Razão Social, Nome Fantasia, Data de Abertura, CNAEs, Endereço e detectando automaticamente enquadramento SIMEI/Simples, além de IE, IM, Titular/CPF e E-mail do Contador (usados no cabeçalho dos PDFs fiscais).
  - **Acesso Oficial gov.br:** atalhos diretos para **PGMEI (Emitir Guia DAS)**, **DASN-SIMEI**, **Emissor NFS-e Nacional** e **Portal do Empreendedor**.
  - **Bloco B (Termômetro MEI):** faturamento acumulado, saldo restante, média mensal atual e alertas em `70%`, `85%`, `100%` e `120%` (`R$ 97.200`).
  - **Bloco C (Calendário 12 Meses DAS-MEI):** grade visual de Jan a Dez (`Pago`, `Pendente`, `Atrasado`, vencimento dia 20) com registro e baixa automática na DFC em 1 clique.
  - **Bloco D & E:** gerador PDF oficial **Anexo X CGSN nº 140/2018** completo e resumo anual **DASN-SIMEI** (Comércio/Indústria, Serviços e indicador de empregado).
- **UI/UX Financeiro Avançado (`src/components/FinanceSection.tsx`)**:
  - **Sticky Filter Bar** (`Este Mês`, `Mês Anterior`, `Escolher Mês`, `Filtro Global`), **4 KPIs** (*Saldo em Gaveta*, *Saldo em Banco/Pix*, *A Pagar Próx. 7 dias*, *A Receber / Cartões Futuros*), **DRE Expansível (Accordion)** com tooltips `(?)`, **Agenda de Recebíveis Cartões (D+1/D+14/D+30)**, **Provisão / Reserva Gerencial**, **Checklist de Fechamento Mensal (3 passos)** e modal **Modo Contador / Exportar Fechamento**.
- Versão `v3.16.0` (Build `2026123102`, Android `versionCode 93`).

---

## [3.15.0] - 2026-12-31

### Adicionado (Evolução Contábil NBC TG 1000, Área MEI Completa, Fechamento do Contador & Separação de Contas)
- **Fase 1 — DRE NBC TG 1000 (Competência) vs. DFC (Caixa) (`src/services/financeService.ts`, `src/components/FinanceSection.tsx`, `src/types/multiTenant.ts`)**:
  - Reestruturada a DRE na ordem contábil oficial: Receita Bruta → Deduções (DAS Simples % sobre Receita Bruta quando Simples Nacional; taxas nunca reduzem base tributária) → Receita Líquida → CMV/CPV → **Lucro Bruto** → Despesas Variáveis Comerciais (Taxas Maquininha/Delivery) → **Margem de Contribuição** → Despesas Fixas (com linhas próprias para **Pró-labore**, **DAS-MEI**, **Bonificações/Cortesias 10+1** e **Perdas/Quebras**) → **Lucro Líquido do Exercício**.
  - Separação rigorosa entre **Pró-labore** (entra na DRE) e **Distribuição de Lucros** (não entra na DRE, apenas DFC Financiamento & Sócios).
  - Adicionados seletor de período próprio por mês no Financeiro, busca por texto, filtro por categoria/conta financeira e gerador em 1 clique de **recorrências mensais**.
- **Fase 2 — Área MEI & Fechamento Mensal do Contador (`src/lib/accountingExporter.ts`, `src/components/FinanceSection.tsx`)**:
  - Nova aba **Área MEI & Fiscal** com termômetro do limite anual (`R$ 81.000/ano` ou proporcional à data de abertura) e alertas automáticos em `70%`, `85%`, `100%` e `120%` (`R$ 97.200`), **Relatório Mensal das Receitas Brutas (Anexo X CGSN nº 140/2018)** em PDF, controle do **DAS-MEI (dia 20)** e resumo anual **DASN-SIMEI**.
  - Barra **Fechamento do Contador** gerando **PDF Contábil (DRE + DFC + Anexo X MEI)**, **Planilha Excel `.csv`** (14 colunas oficiais) e **Extrato Bancário `.ofx`** (exclusivo de movimentações pagas na `CONTA_BANCARIA`).
- **Fase 3 — Separação de Contas Financeiras (`CAIXA_FISICO`, `CONTA_BANCARIA`, `ADQUIRENTE`)**:
  - DFC agora discrimina separadamente os saldos de **Caixa Físico (Gaveta)**, **Conta Bancária (Pix/Banco)** e **Adquirente (A Receber Cartões)** além do saldo consolidado.
- Versão `v3.15.0` (Build `2026123101`, Android `versionCode 92`).

---

## [3.14.1] - 2026-12-30

### Corrigido (Segurança — Restrição Estrita do Painel Master)
- **Bloqueio do Painel Master para contas não-master (`src/services/companyService.ts`)**:
  - Removido o wildcard `email.endsWith("@pereiralabs.com.br")` de `isPereiraLabsMaster`, restringindo o Painel Master exclusivamente à lista explícita de administradores master autorizados (`andreweua@gmail.com`, `admin@pereiralabs.com.br`, `comercial@pereiralabs.com.br`, `master@pereiralabs.com.br`).
  - Contas de revisão/demonstração (como `google@pereiralabs.com.br`) agora ficam estritamente isoladas na sua própria empresa, sem acesso ao Painel Master nem troca de empresas.
- Versão `v3.14.1` (Build `2026123001`, Android `versionCode 91`).

---

## [3.14.0] - 2026-12-29

### Corrigido & Preparado para Google Play Store (Padronização de Rodapés + Build Oficial AAB/APK)
- **Conformidade Google Play Store & Rodapé Unificado (`src/App.tsx`, `src/components/ChangelogModal.tsx`)**:
  - Removidos botões de download externo de APK e OTA dentro do aplicativo Android Nativo (`Capacitor.isNativePlatform()`), mantendo-os exclusivos para a versão Web/PWA (requisito obrigatório das políticas do Google Play).
  - Adicionado link direto para **Política de Privacidade** no rodapé do app e do PWA.
  - Sincronizado `androidVersionCode` (`90`), `versionName` (`3.14.0`) e `buildNumber` (`2026122901`) em todo o ecossistema (`brand.config.ts`, `package.json`, `version.json`, `build.gradle`, `estacao-da-ro.html` e `PereiraLabsMasterModal.tsx`).
- **Política de Privacidade LGPD / Google Play (`public/privacy-policy.html`)**:
  - Atualizada com seção de **Exclusão de Conta e Dados (LGPD / Google Play)**, canais de contato do controlador e assinatura institucional completa **PereiraLabs - Divisão de Tecnologia e IA | Louzada & Pereira - Soluções Digitais**.
- Versão `v3.14.0` (Build `2026122901`, Android `versionCode 90`).

---

## [3.13.2] - 2026-12-28

### Melhorado (Seleção Múltipla & Impressão no Comprovante + Links Clicáveis no Rodapé)
- **Modal de Comprovante (`src/components/ReceiptExportModal.tsx`, `src/lib/receiptExporter.ts`)**:
  - Agora permite marcar **um ou vários formatos** (`.pdf`, `.txt`, `.csv`, `.ofx`) e escolher a ação desejada: **Fazer Download**, **Imprimir Cupom** (80mm / A4) ou **Enviar por WhatsApp**.
- **Links Clicáveis no Rodapé (`src/lib/receiptFormatter.ts`, `src/lib/receiptExporter.ts`, `src/components/CustomerReceiptView.tsx`)**:
  - Site (`https://www.estacaodaro.com.br`), WhatsApp (`https://wa.me/5514998153792`) e Instagram (`https://instagram.com/estacaodaro.gourmet`) agora são **100% clicáveis** no texto enviado pelo WhatsApp, dentro do PDF exportado (`textWithLink`), na pré-visualização do modal e na página do recibo online.
- Versão `v3.13.2` (Build `2026122803`, Android `versionCode 89`).

---

## [3.13.1] - 2026-12-28

### Melhorado (Pix Fácil de Copiar no PDV + Gatilhos de Compra em Formato Cupom com Locomotiva & Site Oficial)
- **Templates Padronizados em Formato Cupom (`src/lib/whatsappTemplates.ts`)**:
  - Criado cabeçalho temático em formato cupom com ilustração da locomotiva da Estação da Rô (alinhada em bloco monoespaçado para WhatsApp mobile) e rodapé com link clicável `https://www.estacaodaro.com.br`.
- **PDV — Envio & Cópia Facilitada do Pix (`src/components/PointOfSaleModal.tsx`)**:
  - Adicionada caixa visível e selecionável com o código **Pix Copia e Cola** e botão de cópia rápida em 1 toque.
  - Mensagem de **Enviar Pedido + Pix (WhatsApp)** reorganizada em formato cupom com locomotiva, passo a passo para pagar no app do banco e link `www.estacaodaro.com.br`.
  - Novo botão **Enviar Só Código Pix (1 Toque p/ Banco)** que envia uma 2ª mensagem contendo exclusivamente o código Pix puro para o cliente copiar em 1 toque no WhatsApp e colar direto no app do banco.
- **Gatilhos de Vendas CRM & Combos IA (`src/components/CustomersCrmView.tsx`, `src/lib/aiEngine.ts`, `src/lib/receiptFormatter.ts`)**:
  - Todos os gatilhos do CRM (*Faltam Poucos Selos*, *Cortesia Liberada*, *Saudades & Sabor Favorito* e *Cardápio*) e os 3 Combos Inteligentes da IA agora saem organizados em formato cupom com a locomotiva, barra de progresso do Passaporte e link `https://www.estacaodaro.com.br`.
- Versão `v3.13.1` (Build `2026122802`, Android `versionCode 88`).

---

## [3.13.0] - 2026-12-28

### Adicionado (Histórico Permanente de Entradas Pix + Vinculação Direta & Reabertura de Venda PDV com QR Code Abandonado)
- **Card Permanente `Entradas Pix Capturadas (PagBank / Ton)` (`src/components/PixEntriesCard.tsx`, `src/App.tsx`, `src/components/FinanceSection.tsx`)**:
  - Exibe na **Visão Geral** e no **Financeiro** todas as entradas Pix capturadas pelo Mini-App com **data, hora, valor, pagador, origem e status** (*Vinculado*, *Aguardando Vinculação* ou *Dispensado*), garantindo histórico permanente mesmo após dispensar da tela de alertas.
- **Vinculação Direta nos Pedidos Online (`src/components/OnlineOrdersSection.tsx`, `src/services/onlineOrdersService.ts`)**:
  - Banner de alerta agora exibe data/hora e seletor direto para **Vincular ao Pedido** em 1 clique com auditoria.
- **Registro & Reabertura de Venda PDV com QR Code Abandonado (`src/components/PointOfSaleModal.tsx`, `src/services/dataService.ts`)**:
  - Ao fechar o PDV depois de gerar um QR Code Pix sem finalizar, a venda é salva automaticamente como `status: "pendente"` (sem impactar gráficos, DRE ou estoque) e pode ser **reaberta e vinculada** a qualquer entrada Pix com 1 clique via `completePendingSale`.
- Versão `v3.13.0` (Build `2026122801`, Android `versionCode 87`).

---

## [3.12.0] - 2026-12-18

### Adicionado (Baixa Automática Pix no PDV + Trava de Etapas & Auditoria de Quem Confirmou)
- **Confirmação Automática no PDV via Mini-App (`src/components/PointOfSaleModal.tsx`)**:
  - Ao exibir o QR Code Pix no balcão, o PDV escuta `pix_notificacoes` em tempo real e confirma automaticamente o recebimento (`PagBank` / `Ton`) com valor, pagador e horário assim que o Pix cai no celular do caixa.
- **Trava de Etapas + Auditoria de Baixa nos Pedidos Online (`src/components/OnlineOrdersSection.tsx`, `src/services/onlineOrdersService.ts`, `supabase/migrations/20261217_pix_notificacoes_e_webhooks.sql`)**:
  - Enquanto o Pix de um pedido online não for confirmado (manual ou automaticamente), os botões **Separar no Freezer**, **Saiu p/ Entrega / Pronto p/ Retirada** e **Concluir & Lançar no PDV** ficam bloqueados (`🔒`).
  - Grava e exibe auditoria completa de quem confirmou o pagamento (`pix_confirmado_por` e `pix_confirmado_em` — ex.: `Automático (PagBank)` ou `Manual — Nome do Operador`).
- Versão `v3.12.0` (Build `2026121801`, Android `versionCode 86`).

---

## [3.11.0] - 2026-12-17

### Adicionado (Mini-App Android Pix Monitor + APIs PagBank & Ton/Stone no Código)
- **Mini-App Android Nativo `PereiraLabs Pix Monitor` (`pix-monitor-android/`, `com.pereiralabs.pixmonitor`)**:
  - Aplicativo auxiliar independente (para instalar apenas no celular do caixa, fora da Google Play Store) com `NotificationListenerService` focado em **PagBank** e **Ton/Stone**.
  - Extrai valor e pagador da notificação de Pix recebido e envia para a RPC `public.processar_notificacao_pix` no Supabase, conciliando e confirmando pedidos online automaticamente (taxa R$ 0,00).
- **Receptor Supabase & Alertas em Tempo Real (`supabase/migrations/20261217_pix_notificacoes_e_webhooks.sql`, `src/components/OnlineOrdersSection.tsx`)**:
  - Tabela `public.pix_notificacoes` + RPC de conciliação segura por Empresa + Valor + 1º Nome + banner em tempo real na aba **Pedidos Online**.
- **APIs Oficiais PagBank & Ton/Stone Mantidas no Código (`supabase/functions/pagbank-pix/index.ts`, `src/services/pagbankPixService.ts`, `src/services/stonePixService.ts`)**:
  - Integração pronta para ativação futura via Secrets no Supabase sem refatoração.
- Versão `v3.11.0` (Build `2026121701`, Android `versionCode 85`).

---

## [3.10.2] - 2026-12-13

### Melhorado (Código de Venda & Descrição Pix Padronizados por Origem e Sequência Diária)
- **Padrão Unificado `#AAAAMMDD-local-SEQ` no PDV e no Site (`src/lib/pix.ts`, `src/components/PointOfSaleModal.tsx`, `src/services/stonePixService.ts`, `public/estacao-da-ro.html`)**:
  - **PDV Administrador:** `#20261213-pa-001` (`txid`: `20261213PA001`)
  - **PDV Vendedor / Operador:** `#20261213-pv-001` (`txid`: `20261213PV001`)
  - **Site / Vitrine Digital:** `#20261213-s-001` (`txid`: `20261213S001`)
  - Embutido tanto na **descrição oficial do Pix (campo EMV `26-02`: `Pedido #20261213-pa-001`)** quanto no **identificador `txid` (`62-05`)**, com numeração sequencial crescente diária (`001`, `002`, `003`...).
- Versão `v3.10.2` (Build `2026121304`, Android `versionCode 84`).

---

## [3.10.1] - 2026-12-13

### Adicionado & Melhorado (Validação de Identificação no PDV & Vendas Retroativas)
- **Validação Condicional LGPD no PDV (`src/components/PointOfSaleModal.tsx`)**:
  - Quando a caixinha **Identificar Passageiro / Cliente** estiver ativada, o PDV agora obriga preencher **WhatsApp (com DDD)** e **Nome** antes de avançar para pagamento ou finalizar; desmarcando a opção, a venda rápida anônima segue liberada normalmente.
- **Seletor de Data/Hora da Venda — Lançamento Retroativo (`src/components/PointOfSaleModal.tsx`, `src/services/dataService.ts`)**:
  - Novo campo **Data/Hora da Venda** no PDV (padrão vazio = *Agora em tempo real*) permitindo registrar vendas de dias anteriores com gravação fiel de `data_venda` no Supabase, gráficos, DRE e DFC.
- Versão `v3.10.1` (Build `2026121303`, Android `versionCode 83`).

---

## [3.10.0] - 2026-12-13

### Corrigido & Reforçado (Execução Completa das 4 Ondas da Auditoria Técnica `/boost`)
- **Onda 1 — Integridade de Banco, Vendas & Pix**:
  - Criada migração consolidada idempotente `supabase/migrations/20261213_auditoria_onda1_banco_e_realtime.sql` (`vendas.empresa_id`, `cancelada_em`, `pix_confirmado`, higienização E.164 de chaves Pix e `supabase_realtime`).
  - Fallback seletivo em `createNewSale` preservando `canal_venda`, `tipo_entrega`, `plataforma_delivery`, `endereco_entrega` e `linha_rota`; checagem de erro em `itens_venda`; criação real de `estoque_lotes` quando ausente; `cancelOrRefundSale` usando `cancelada_em`, guarda de idempotência e restauração de cortesia no Passaporte; `deleteProduct` seguro com fallback `ativo = false`.
  - Normalização E.164 de chaves Pix telefone + GUI `br.gov.bcb.pix` + omissão do campo `54` quando `amount <= 0` (`src/lib/pix.ts` e `public/estacao-da-ro.html`).
- **Onda 2 — Vitrine Digital & Pedidos Online**:
  - Bloqueio efetivo de checkout e encomenda quando `vitrine_aberta = false`, trava contra duplo clique, limpeza automática do carrinho, redirect mobile-safe para WhatsApp, sanitização `escHtml` contra XSS, encerramento de polling após `entregue`/`cancelado`, inclusão de `taxa_entrega` na conversão Site → PDV e correção da desconfirmação de Pix.
- **Onda 3 — Sincronização Multi-Dispositivo & Financeiro**:
  - Corrigido `document.addEventListener("visibilitychange")` e `setActiveCompany` no Realtime de `empresas` (`src/App.tsx`); protegido cache `./index.html` no `public/sw.js`; eliminado bug de ressurreição de itens excluídos em `financeService.ts` e `cashShiftService.ts`; corrigido fuso horário BRT em `isDateInRange`; incluída comissão `iFood` e piso zero de `custoInsumosUn` na DRE (`src/lib/analytics.ts`).
- **Onda 4 — Segurança & Privacidade**:
  - Removidos backdoors de senha vazia/fraca (`""`, `"admin"`, `"123456"`) e PIN permanente `"1234"` em `src/services/authService.ts`; aplicada checagem `checkSubscriptionAccess` em `loginWithPin`; removidos endereços residenciais e credenciais hardcoded de `src/config/brand.config.ts`; desativada varredura cross-tenant no CRM local (`src/services/customerService.ts`).
- Versão `v3.10.0` (Build `2026121302`, Android `versionCode 82`).

---

## [3.9.6] - 2026-12-13

### Corrigido (Auditoria Multi-Tenant — Remoção de Telefones, Cidades, Chaves Pix e Nomes Fixos)
- **Comprovantes WhatsApp, Bilhetes PDF & Link Permanente (`src/lib/receiptFormatter.ts`, `src/lib/receiptExporter.ts`, `src/components/CustomerReceiptView.tsx`)**:
  - Removido o telefone antigo fixo `(14) 98818-3327`, a cidade fixa `JAÚ - SÃO PAULO` / `Conselheiro Lafaiete - MG` e a chave Pix legada — agora todos os comprovantes puxam dinamicamente o `whatsapp`, `chavePix`, `cidade` e `nome` da empresa dona da venda.
- **Mensagens de PDV, Listas de Compras & Link Mágico (`src/components/PointOfSaleModal.tsx`, `src/components/AiIntelligenceSection.tsx`, `src/components/ShoppingListSection.tsx`, `src/components/CompanySettingsModal.tsx`, `src/components/QuickOperationsModal.tsx`)**:
  - Substituídos todos os cabeçalhos fixos `GELADINHOS GOURMET DA ROZE` e telefones legados pelos dados dinâmicos da empresa ativa.
- Versão `v3.9.6` (Build `2026121301`, Android `versionCode 81`).

---

## [3.9.5] - 2026-12-12

### Corrigido (Sincronização 100% Cloud-First entre Aparelhos & Pix Real da Empresa Ativa no PDV)
- **Sincronização 100% Cloud-First — Supabase como Fonte Única de Verdade (`src/services/companyService.ts`, `src/services/dataService.ts`, `src/services/customerService.ts`, `src/App.tsx`)**:
  - Eliminada a reinjeção de empresas, produtos, lotes de estoque, fichas técnicas e passageiros antigos do `localStorage` por cima dos dados do Supabase.
  - Removido o envio automático de produtos locais antigos na inicialização (`syncAllCompaniesLocalProductsToSupabase`), garantindo que PWA, App Android e Notebook sempre exibam exatamente os mesmos dados da nuvem.
- **Pix do PDV 100% alinhado à Empresa Ativa (`src/components/PointOfSaleModal.tsx`, `src/services/stonePixService.ts`)**:
  - Corrigida a geração de QR Code / Copia e Cola no PDV para usar sempre a `chavePix`, `nome` e `cidade` da empresa ativa cadastrada no Supabase (substituindo os dados legados de `tonConfig`), com `txid` no padrão `AAMMDD`.
- Versão `v3.9.5` (Build `2026121201`, Android `versionCode 80`).

---

## [3.9.4] - 2026-12-11

### Adicionado (Resgate de Cortesia do Passaporte no PDV com Proteção de Margem)
- **Botão Interativo `Aplicar Resgate (1 Geladinho Grátis)` no PDV (`src/components/PointOfSaleModal.tsx`, `src/services/dataService.ts`)**:
  - Ao ativar o resgate para um cliente com cortesia disponível (`recompensas_disponiveis > 0`), o PDV aplica automaticamente o desconto integral (`preco_unitario: 0`) na **1 unidade de menor valor do carrinho** (proteção de margem).
  - Permite finalizar inclusive resgates isolados de R$ 0,00: baixa **-1 un.** do freezer, registra **R$ 0,00** no Caixa/DFC, contabiliza o **CMV real** na DRE, desconta **-1** de `recompensas_disponiveis` (local + Supabase) e **não gera novo selo** na unidade gratuita.
- Versão `v3.9.4` (Build `2026121104`, Android `versionCode 79`).

---

## [3.9.3] - 2026-12-11

### Adicionado & Corrigido (Blindagem do Passaporte: Pagamento Confirmado & Estorno Automático)
- **Estorno Automático de Selos do Passaporte (`src/services/customerService.ts`, `src/services/dataService.ts`)**:
  - Ao cancelar ou estornar uma venda concluída (`cancelOrRefundSale`), os selos ganhos naquela venda (incluindo ciclos/cortesias completados por ela) e os totais do cliente são revertidos automaticamente tanto localmente quanto na nuvem (`clientes_fidelidade`).
- **Carimbo Somente Após Pagamento Confirmado (`src/components/OnlineOrdersSection.tsx`, `src/services/dataService.ts`)**:
  - Pedidos online via **Pix** exigem clicar em **Confirmar Pix Recebido** antes de liberar o botão **Concluir & Lançar no PDV** (que carimba o Passaporte).
  - Vendas pendentes (`completePendingSale`) só carimbam o Passaporte no momento da liquidação do pagamento.
- Versão `v3.9.3` (Build `2026121103`, Android `versionCode 78`).

---

## [3.9.2] - 2026-12-11

### Corrigido & Adicionado (Trava de Estoque + Encomenda na Vitrine & Sync em Nuvem do Passaporte)
- **Vitrine Digital — Estoque Oculto + Trava no Carrinho + Encomenda Especial (`public/estacao-da-ro.html`, `src/components/OnlineOrdersSection.tsx`)**:
  - Removida a exibição da quantidade exata de unidades no freezer dos cards da vitrine (exibe apenas `● Pronta-entrega` ou `⏱ Sob encomenda`).
  - Ao adicionar no carrinho acima do saldo real do freezer, o carrinho trava automaticamente no limite disponível e abre o modal **Fazer Encomenda Especial**, que registra a solicitação em `pedidos_online` (`#ENC-DDMM-XXX`) com **notificação destacada para o Administrador** + envio organizado no WhatsApp.
- **Correção Crítica — Sincronização do Passaporte na Nuvem (`src/services/customerService.ts`, `src/services/dataService.ts`)**:
  - Removida a coluna `atualizado_em` do payload de upsert em `clientes_fidelidade` (que causava erro HTTP 400 silencioso no Supabase e impedia os selos do Passaporte de subirem para a nuvem).
  - Adicionado `await saveCustomerToSupabase(updatedCust)` dentro de `createSale()` garantindo que os selos do Passaporte sejam gravados na nuvem antes de finalizar a venda.
- Versão `v3.9.2` (Build `2026121102`, Android `versionCode 77`).

---

## [3.9.1] - 2026-12-11

### Adicionado & Melhorado (Identificação Pix no Extrato, Consulta Passaporte & Freezer vs. Pedidos Online)
- **Código de Pedido Unificado (`#DDMM-001`) = `TXID` do Pix BACEN (`DDMM001`)**:
  - O código sequencial diário (`Data + Pedido`, ex.: `#1112-001`) agora é embutido no campo `TXID` (`1112001`) do QR Code Pix Banco Central, exibido no extrato bancário, no cupom do WhatsApp e no card do pedido no PDV com botão **Confirmar Pix Recebido** (`pix_confirmado`).
- **Passaporte da Estrada Real — Consulta ao Vivo no Site (`public/estacao-da-ro.html`)**:
  - Cliente pode digitar seu WhatsApp no bloco do Passaporte para consultar em tempo real quantos selos (`1ª` a `10ª` parada) e cortesias disponíveis possui na unidade ativa (`clientes_fidelidade`).
- **Painel Freezer × Pedidos Online (`src/components/OnlineOrdersSection.tsx`)**:
  - Comparativo automático entre o total pedido no site e o saldo real no freezer, indicando exatamente **o que já está disponível** e **quantas unidades faltam produzir** (por sabor e por item do pedido).
  - Alerta claro e acionável (com atalho direto para **Estoque & Produção**) caso o operador tente finalizar no PDV um pedido com sabor sem saldo no freezer.
- Versão `v3.9.1` (Build `2026121101`, Android `versionCode 76`).

---

## [3.9.0] - 2026-12-10

### Adicionado (Vitrine Multi-Filial, Pedidos Online Site -> PDV & Rastreamento ao Vivo)
- **Módulo `Pedidos Online & Controle da Vitrine` (`src/services/onlineOrdersService.ts`, `src/components/OnlineOrdersSection.tsx`)**:
  - Controle de **Vitrine Aberta/Fechada**, **Taxa de Entrega (R$)** e **Horário de Funcionamento** por unidade/empresa sincronizados na tabela `public.empresas`.
  - Fila em tempo real (Supabase Realtime) dos pedidos recebidos pelo site (`public.pedidos_online`), com avanço de status com 1 toque, botão **Concluir & Lançar no PDV** (baixa estoque + entra na DRE/DFC) e aviso via WhatsApp com link de rastreamento.
- **Vitrine Digital Multi-Filial (`public/estacao-da-ro.html`)**:
  - Seletor automático de **Unidades / Filiais** (Matriz Jaú - SP e Filial Três Pontas - MG), alternando cardápio, estoque, taxa de entrega, WhatsApp e chave Pix BACEN por unidade.
  - Pix oficial **Banco Central (EMVCo + CRC16-CCITT)** com QR Code e Copia e Cola, cupom organizado para WhatsApp e tela de **Acompanhamento de Pedido em Tempo Real (`?acompanhar=ID`)**.
  - Migração SQL `supabase/migrations/20261210_pedidos_online_e_vitrine.sql`.
- Versão `v3.9.0` (Build `2026121001`, Android `versionCode 75`).

---
## [3.8.4] - 2026-11-29

### Corrigido (Hotfix — Tela Branca no Importador de Nota Fiscal)
- **`src/components/InvoicePriceUpdaterModal.tsx`**: movidos os hooks `useMemo` (`selectedOnlyItems` e `selectedTotalValue`) para antes do `if (!isOpen) return null;`, corrigindo a violação de *Rules of Hooks* que causava tela branca ao abrir o modal na v3.8.3.
- Versão `v3.8.4` (Build `2026112905`, Android `versionCode 74`).

---
## [3.8.3] - 2026-11-29

### Corrigido & Aprimorado (Importador de Cupom Fiscal por Foto)
- **`src/components/InvoicePriceUpdaterModal.tsx`**:
  - **Total somente dos itens selecionados**: o valor total exibido na conferência e gravado na compra/DFC agora é calculado exclusivamente pela soma dos itens marcados (`selectedTotalValue`), exibindo o valor total do cupom completo apenas como referência secundária quando houver diferença.
  - **Liberação de salvamento para empresas novas**: corrigida a trava que exigia mapeamento prévio em catálogo existente; agora qualquer item marcado na nota é salvo no histórico de compras (DFC) e adicionado automaticamente ao catálogo de cotações da empresa.
  - **Botões separados Câmera vs. Galeria**: adicionados botões distintos **Tirar Foto (Câmera)** (`capture="environment"`) e **Escolher da Galeria** (sem `capture`, permitindo enviar fotos salvas no celular ou computador).
- Versão `v3.8.3` (Build `2026112904`, Android `versionCode 73`).

---
## [3.8.2] - 2026-11-29

### Corrigido (Modelos Atuais Gemini Vision & Auto-Descoberta)
- **`src/services/receiptOcrService.ts`** e **`src/lib/aiEngine.ts`**:
  - Removidos os modelos descontinuados `gemini-1.5-flash` e `gemini-2.0-flash` (que causavam erro HTTP 404).
  - Atualizada a lista prioritária para os modelos ativos (`gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-3.8-flash`).
  - Adicionada descoberta automática via `/v1beta/models` para detectar modelos compatíveis na conta caso o Google altere os IDs no futuro.
- Versão `v3.8.2` (Build `2026112903`, Android `versionCode 72`).

---
## [3.8.1] - 2026-11-29

### Adicionado (Leitura Real de Cupons Fiscais por Foto — Gemini Vision IA)
- **`src/services/receiptOcrService.ts` (novo)** e **`src/components/InvoicePriceUpdaterModal.tsx`**:
  - Substituído o OCR simulado da aba **Foto do Cupom Fiscal** por leitura real com **Google Gemini Vision (`gemini-2.5-flash` / `gemini-2.0-flash`)**.
  - Compressão automática da foto no celular (`max 1600px`, JPEG 0.85) antes do envio, extraindo automaticamente nome do supermercado, CNPJ, data, chave de acesso e todos os itens com quantidade, unidade e preço pago.
  - Suporte seguro à chave da API do Gemini configurada por empresa (Painel Master/Supabase) ou salva localmente no aparelho, sem jamais expor a chave no código-fonte público.
- Versão `v3.8.1` (Build `2026112902`, Android `versionCode 71`).

---
## [3.8.0] - 2026-11-29

### Adicionado & Aprimorado (Tipografia Mobile/PWA, Caixa em Nuvem e Módulo Financeiro DRE & DFC)
- **Tipografia Otimizada para Celular / PWA (`src/index.css`)**:
  - Elevada a escala base de fontes em telas mobile (`max-width: 768px`) para `17.5px` e garantidos tamanhos mínimos confortáveis (`12px` a `15.5px`) nos textos de cards, badges e tabelas no PWA.
- **Sincronização em Nuvem dos Turnos de Caixa (`src/services/cashShiftService.ts`, `src/components/cash/CashShiftModal.tsx`)**:
  - Abertura e fechamento de caixa agora são sincronizados automaticamente com a tabela `public.turnos_caixa` no Supabase, isolados por `empresa_id`.
- **Novo Módulo Financeiro Completo: Contas a Pagar/Receber, DRE Contábil Completa & DFC (`src/services/financeService.ts`, `src/components/FinanceSection.tsx`)**:
  - Cadastro de entradas e saídas (Despesas Fixas, Investimentos e Financiamentos/Sócios) com status Pago/Pendente, alerta de contas vencidas e sincronização na tabela `public.lancamentos_financeiros`.
  - **DRE Contábil Completa**: Receita Bruta PDV + Outras Receitas - Taxas - CMV/CPV - Despesas Fixas por categoria = Lucro Líquido Real.
  - **DFC (Método Direto)**: Fluxo de Atividades Operacionais, Investimentos e Financiamentos + Fundo de Troco do Caixa Aberto = Saldo Projetado em Caixa.
  - Criada migração SQL `supabase/migrations/20261129_financeiro_e_turnos_caixa.sql`.
- Versão `v3.8.0` (Build `2026112901`, Android `versionCode 70`).

---
## [3.7.5] - 2026-11-28

### Corrigido (Isolamento Total do Motor PereiraLabs IA)
- **`src/lib/aiEngine.ts` & `src/components/AiIntelligenceSection.tsx`**:
  - Removidos os dados fixos (*hardcoded*) da Roze que ainda apareciam na aba **PereiraLabs IA** para empresas recém-criadas:
    - **Módulo IA #4 (Engenharia de Compras)**: eliminada a lista fixa de 5 insumos somando `R$ 398,64/mês` (Nutella, Creme de Leite, Leite Condensado, Ovomaltine, Doce de Leite Itambé); agora calcula oportunidades reais a partir das pesquisas de preço e cotações da empresa ativa.
    - **Módulo IA #6 (Combos Inteligentes & WhatsApp)**: eliminados os fallbacks fixos de sabores da Roze e o título `"GELADINHOS GOURMET DA ROZE"`; agora gera combos apenas com os produtos reais da empresa ativa (exibindo estado vazio limpo quando há menos de 2 produtos) e utiliza o nome da empresa ativa nos textos de WhatsApp.
    - **Resumo Executivo & Sobras de Despensa**: removida a mensagem fixa de sobras (*Leite Ninho, Ovomaltine, Cacau 50%, Morango*) e corrigido o bug `"undefined lidera com undefined un. vendidas"` quando ainda não há vendas.
    - **Consultor Gemini (`askPereiraLabsAI`)**: contexto do sistema agora é montado dinamicamente com o nome, nicho e catálogo real da empresa ativa.
- Versão `v3.7.5` (Build `2026112802`, Android `versionCode 69`).

---
## [3.7.4] - 2026-11-28

### Corrigido (Limpeza total sem resíduos)
- **`src/services/purgeService.ts` (novo)**: `purgeCompanyEverywhere()` apaga na nuvem (produtos, estoque, fichas, vendas/itens, listas de compras, cotações, estabelecimentos, notas fiscais, clientes e, opcionalmente, a empresa) e remove todas as chaves locais da empresa.
- **`wipeCompanyData`** (Zerar Tudo) agora limpa nuvem + aparelho; antes limpava só o aparelho e o celular baixava tudo de volta.
- **Exclusão definitiva no Painel Master** agora remove a empresa e seus dados do Supabase.
- Removidos os dados de exemplo automáticos da matriz (sabores, cotações, estabelecimentos, notas, lista de compras e matérias-primas).
- Versão `v3.7.4` (Build `2026112801`, Android `versionCode 68`).

---
## [3.7.3] - 2026-11-26

### Corrigido & Aprimorado (Isolamento Estrito Multi-Empresa / Multi-Tenant)
- **Isolamento Estrito de Listas de Compras (`src/services/shoppingListService.ts` & `src/components/ShoppingListSection.tsx`)**:
  - SubstituÃ­da a chave Ãºnica global de `localStorage` por chaves escopadas por `empresa_id` (`getShoppingListsStorageKey(companyId)`).
  - A lista padrÃ£o *"Lista de Compras da Semana â€” ProduÃ§Ã£o Roze"* agora Ã© inicializada exclusivamente para a empresa `emp-roze-gourmet`; novas empresas iniciam com lista limpa (`[]`).
  - `syncShoppingListsWithSupabase`, `saveShoppingLists`, `addOrUpdateShoppingList` e `deleteShoppingList` agora filtram estritamente por `empresa_id` tanto para a matriz (`empresa_id.eq.emp-roze-gourmet,empresa_id.is.null`) quanto para todas as demais empresas (`empresa_id.eq.<id>`), impedindo que listas de uma empresa sejam baixadas ou enviadas para outra.
- **Isolamento Estrito de Estabelecimentos, Pesquisas de PreÃ§os e Compras/Notas Fiscais (`src/services/marketSurveyService.ts` & `src/components/LocalMarketAndInvoicesSection.tsx`)**:
  - Corrigida a ausÃªncia de filtro `.or("empresa_id.eq.emp-roze-gourmet,empresa_id.is.null")` em `syncMarketSurveyWithSupabase` quando a empresa ativa era `emp-roze-gourmet` (que antes buscava estabelecimentos e cotaÃ§Ãµes de todas as empresas do banco, como *"Hipermercado rede ABC"* de `emp-mvlbu3ia-59lb`).
  - Adicionada filtragem em memÃ³ria por `r.empresa_id` e filtro `.eq("empresa_id", currentId)` nas exclusÃµes (`deleteEstabelecimento`, `deletePesquisaPreco`, `deleteCompraNotaFiscal`).
  - `LocalMarketAndInvoicesSection` agora recebe `empresaId` e recarrega instantaneamente estabelecimentos, pesquisas, notas fiscais e listas de compras ao alternar de empresa.
- **Isolamento de Auditoria de Estoque, MatÃ©rias-Primas e DestinatÃ¡rios (`src/services/auditService.ts` & `src/components/StockAuditSection.tsx`)**:
  - Escopadas as chaves de `localStorage` (`getAuditStorageKey`, `getRecipientsStorageKey`, `getMateriaPrimaStorageKey`) por `empresa_id`.
  - O catÃ¡logo padrÃ£o `DEFAULT_MATERIA_PRIMA` (insumos da Roze) agora Ã© carregado apenas para `emp-roze-gourmet`; demais empresas iniciam com catÃ¡logo de matÃ©rias-primas limpo.
- **Isolamento de Fichas TÃ©cnicas, Caldas Artesanais e Sobras de Estoque (`src/components/TechnicalSheetAndDreSection.tsx`)**:
  - Os painÃ©is *"Caldas & Geleias Artesanais (Base p/ Mesclar)"* e *"Desembolso Inicial no Caixa x Sobras em Estoque"* agora sÃ£o exibidos exclusivamente quando `isRozeCompany === true` (`emp-roze-gourmet`).
  - Ao trocar de empresa ativa, qualquer rascunho de ficha tÃ©cnica em ediÃ§Ã£o (`isEditing`, `draftFicha`, `draftPrecoVenda`, `draftProductName`) Ã© imediatamente descartado e reinicializado com os produtos da nova empresa.
- **InvalidaÃ§Ã£o Imediata de Estado em MemÃ³ria, ProteÃ§Ã£o contra CondiÃ§Ã£o de Corrida e Escopo de OperaÃ§Ãµes (`src/App.tsx` & `src/services/dataService.ts`)**:
  - Ao alternar de empresa ativa ou encerrar sessÃ£o (`handleLogout`), o `snapshot` em memÃ³ria, o `selectedProductId`, a taxa do iFood (`getIfoodFeeStorageKey`) e o turno de caixa (`currentShift`) sÃ£o substituÃ­dos instantaneamente antes da conclusÃ£o do fetch assÃ­ncrono, com proteÃ§Ã£o contra *race condition* caso o usuÃ¡rio alterne rapidamente entre empresas.
  - Adicionadas chaves de remontagem (`key={activeCompany.id}`) e prop `empresaId={activeCompany.id}` em todas as seÃ§Ãµes e modais operacionais.
  - `resetToCleanSlate` em `src/services/dataService.ts` agora zera vendas e estoques estritamente da empresa ativa (`companyId`), preservando intactos os dados das demais empresas no Supabase.
  - Atualizado o rodapÃ© dinÃ¢mico para refletir o nome e nicho da empresa ativa mantendo a assinatura institucional **PereiraLabs - DivisÃ£o de Tecnologia e IA | Louzada & Pereira - SoluÃ§Ãµes Digitais**.
  - Criada migraÃ§Ã£o SQL `supabase/migrations/20261126_strict_multi_tenant_isolation.sql` garantindo `empresa_id` e Ã­ndices em todas as tabelas.
- VersÃ£o `v3.7.3` (Build `2026112601`, Android `versionCode 67`).

---

## [3.7.2] - 2026-11-24

### Corrigido & Aprimorado (SincronizaÃ§Ã£o CrÃ­tica Multi-Dispositivos)
- **CorreÃ§Ã£o da Falha de Leitura do Supabase para Novas Empresas (`vendas.empresa_id` - Erro `42703`)**:
  - Anteriormente, ao consultar dados de qualquer empresa diferente da matriz (`activeCompId !== "emp-roze-gourmet"`), a funÃ§Ã£o `fetchDashboardData` executava `vendasQuery.eq("empresa_id", activeCompId)`. Como a tabela `vendas` no Supabase nÃ£o possuÃ­a a coluna `empresa_id`, o PostgreSQL retornava erro `42703` e o bloco `if (!produtosRes.error && !vendasRes.error ...)` descartava toda a resposta do Supabase (inclusive os produtos jÃ¡ salvos na nuvem!), forÃ§ando cada aparelho a exibir apenas o seu prÃ³prio `localStorage` local.
  - Agora `fetchDashboardData` processa `produtos`, `estoque_lotes` e `fichas_tecnicas` de forma independente, faz fallback automÃ¡tico na tabela `vendas` caso a coluna `empresa_id` nÃ£o exista (isolando as vendas pelos itens do catÃ¡logo da empresa) e mantÃ©m `source: "supabase"` ("Nuvem Ativa") em 100% das empresas e dispositivos.
- **Isolamento Estrito de Produtos na Empresa Matriz**:
  - A consulta da matriz (`emp-roze-gourmet`) agora filtra estritamente por `empresa_id.eq.emp-roze-gourmet,empresa_id.is.null`, impedindo que produtos de outras empresas apareÃ§am misturados.
- **SincronizaÃ§Ã£o AutomÃ¡tica de Produtos Iniciais e Todas as Empresas Locais**:
  - `seedCompanyInitialProducts` agora envia imediatamente os produtos iniciais de novas empresas para o Supabase.
  - Adicionada `syncAllCompaniesLocalProductsToSupabase()` na inicializaÃ§Ã£o do app para enviar Ã  nuvem quaisquer produtos ou saldos de estoque que tenham ficado retidos localmente em qualquer um dos dispositivos.
- **Supabase Realtime para `produtos` e `fichas_tecnicas` + SincronizaÃ§Ã£o no PDV**:
  - Adicionados listeners Realtime para `produtos` e `fichas_tecnicas`.
  - Ao abrir o PDV (`PointOfSaleModal`), o catÃ¡logo Ã© sincronizado automaticamente com a nuvem e conta com botÃ£o `[ðŸ”„ Sincronizar]` no topo e na tela de catÃ¡logo vazio.
- **Seletor de Empresa na Tela de Login (`AuthScreen`) e no CabeÃ§alho (`Header`)**:
  - Tanto o login de Administrador quanto o login por **PIN do Caixa** agora exibem o seletor da Empresa/Unidade sincronizado com o Supabase e vinculam o caixa Ã  empresa selecionada.
- VersÃ£o `v3.7.2` (Build `2026112401`, Android `versionCode 66`).

---

## [3.7.1] - 2026-11-06

### Adicionado & Aprimorado
- **SincronizaÃ§Ã£o em Nuvem Supabase de Passageiros & Clientes Fidelidade (CRM)**:
  - CriaÃ§Ã£o da tabela multi-tenant `clientes_fidelidade` no Supabase com chave Ãºnica `(empresa_id, telefone)`.
  - PersistÃªncia bidirecional contÃ­nua entre PWA, aplicativo Android nativo (Google Play Store) e Desktop.
  - SincronizaÃ§Ã£o automÃ¡tica em segundo plano ao abrir o aplicativo ou trocar de empresa ativa.
  - BotÃ£o manual `[Sincronizar Nuvem ðŸ”„]` na tela de Passageiros / Fidelidade com feedback visual em tempo real.
  - Isolamento estrito de Multi-Tenancy preservado em todas as operaÃ§Ãµes de leitura, escrita, atualizaÃ§Ã£o e exclusÃ£o (LGPD).
- VersÃ£o `v3.7.1` (Build `2026110601`, Android `versionCode 65`).

---

## [3.7.0] - 2026-11-06

### Adicionado & Aprimorado
- **Levantamento RÃ¡pido de PreÃ§os & CotaÃ§Ã£o em Campo**:
  - Modal ergonÃ´mico e mobile-first para levantamento Ã¡gil de preÃ§os nos corredores do supermercado com rolagem interna (`max-h-[92vh] flex flex-col overflow-hidden`).
  - Inputs otimizados: PreÃ§o Varejo destacado, PreÃ§o Atacado + Qtd MÃ­nima, Quantidade a Comprar, Embalagem (tamanho/unidade), Estabelecimento e Validade da Oferta.
  - BotÃµes fixos e visÃ­veis mesmo com o teclado virtual aberto no Android nativo e PWA: `[Salvar PreÃ§o]` e `[Salvar & Bipar PrÃ³ximo ðŸ“·]`, permitindo bipar em sequÃªncia contÃ­nua sem perder tempo.
- **Bipagem Inteligente de CÃ³digo de Barras (GTIN) & Ordem de Cima para Baixo**:
  - Todo produto escaneado com o leitor de cÃ³digo de barras ou adicionado na busca inteligente Ã© imediatamente posicionado no **topo da lista** (index 0).
- **DetecÃ§Ã£o Inteligente de Itens JÃ¡ Cadastrados na Lista**:
  - Se o item escaneado jÃ¡ estÃ¡ na lista mas ainda nÃ£o possui preÃ§o cotado: abre direto o formulÃ¡rio de levantamento rÃ¡pido para preenchimento.
  - Se o item escaneado jÃ¡ possui preÃ§o preenchido: exibe prompt inteligente com trÃªs opÃ§Ãµes claras:
    1. `[Manter Dados]`: Preserva as informaÃ§Ãµes atuais sem alteraÃ§Ã£o.
    2. `[âœ�ï¸� Editar PreÃ§o]`: Abre imediatamente o modal de levantamento rÃ¡pido para atualizar o preÃ§o do item.
    3. `[+1 Adicionar Unidade]`: Incrementa a quantidade necessÃ¡ria do item em 1 unidade.
- **BotÃ£o Ã�gil `[âš¡ Cotar / PreÃ§o]`**:
  - Adicionado botÃ£o de atalho rÃ¡pido direto nos cards e linhas da tabela da lista de compras para abrir a cotaÃ§Ã£o rÃ¡pida a qualquer momento.
- **CorreÃ§Ã£o de Overflow de Tela no Android Nativo**:
  - Todos os modais de cotaÃ§Ã£o de preÃ§os, cadastro de estabelecimentos, importaÃ§Ã£o de planilhas/JSON e token RSC Sistemas agora contam com altura mÃ¡xima responsiva (`max-h-[92vh]`), cabeÃ§alho e rodapÃ© fixos e corpo rolÃ¡vel, eliminando o problema de botÃµes empurrados para fora da tela.
- VersÃ£o `v3.7.0` (Build `2026110503`, Android `versionCode 64`).

---

## [3.6.9] - 2026-11-05

### SeguranÃ§a & Interface
- **RestriÃ§Ã£o de CriaÃ§Ã£o de Produtos no PDV por Papel (Role-Based Access Control)**:
  - O botÃ£o `+ Novo Produto` e o card de criaÃ§Ã£o em catÃ¡logo vazio no PDV agora sÃ³ aparecem para usuÃ¡rios com papel de **Administrador Master** ou **Administrador da Empresa**.
  - Vendedores e operadores que acessam via PIN do Caixa (`operador_caixa`) nÃ£o visualizam nem acessam a opÃ§Ã£o de adicionar ou alterar portfÃ³lio no PDV.
- **Privacidade da Margem de Lucro no Fechamento do PDV**:
  - Para o vendedor / operador de caixa, a informaÃ§Ã£o de Lucro (`(Lucro: +R$ ...)`) foi completamente removida da tela de fechamento para evitar exposiÃ§Ã£o perante o cliente.
  - Para o Administrador, o lucro agora vem **ocultado por padrÃ£o** com visual discreto (`(Lucro: â€¢â€¢â€¢â€¢)`) e botÃ£o interativo com Ã­cone de olho (`Eye` / `EyeOff`), persistindo a preferÃªncia localmente.
- **CabeÃ§alho TemÃ¡tico Ilustrado da EstaÃ§Ã£o da RÃ´ (IdÃªntico ao BrasÃ£o e Locomotiva HistÃ³rica)**:
  - IntegraÃ§Ã£o do banner oficial vintage com a locomotiva a vapor histÃ³rica, tipografia artÃ­stica *"ESTAÃ‡ÃƒO DA RÃ” - Confeitaria Gelada & Sobremesas Artesanais"* e o BrasÃ£o Oficial de JaÃº (1853).
  - Renderizado no PDF do Cupom 80mm com alta nitidez atravÃ©s de asset vetorial/base64 embutido.
  - Renderizado na visualizaÃ§Ã£o digital do bilhete (PWA/Navegador/Desktop) e no comprovante tÃ©rmico para impressÃ£o.
  - Atualizado o cabeÃ§alho textual/WhatsApp com trilhos duplos e alusÃ£o a JaÃº - SÃ£o Paulo.
- VersÃ£o `v3.6.9` (Build `2026110502`, Android `versionCode 63`).

---

## [3.6.8] - 2026-11-05

### Adicionado & Aprimorado
- **SincronizaÃ§Ã£o em Nuvem (Supabase) do MÃ³dulo "Pesquisa de Mercados & PreÃ§os Pagos Reais"**:
  - Implementada sincronizaÃ§Ã£o bidirecional em tempo real entre todos os dispositivos (celulares, tablets e computadores) para:
    - **Estabelecimentos Cadastrados** (`estabelecimentos_pesquisa`): Supermercados, atacarejos e distribuidoras.
    - **CotaÃ§Ãµes & Pesquisas de PreÃ§os** (`pesquisas_precos`): HistÃ³rico de preÃ§os, validades de ofertas e comparativos por kg/litro.
    - **Compras e Notas Fiscais Reais** (`compras_notas_fiscais`): Compras comprovadas via NFC-e, QR Code, XML e cupom fiscal.
    - **Listas de Compras** (`listas_compras`): Listas de abastecimento e checagem de carrinho compartilhadas.
  - **BotÃ£o de SincronizaÃ§Ã£o & Indicador em Tempo Real**: Adicionado botÃ£o de atualizaÃ§Ã£o e status de sincronizaÃ§Ã£o no cabeÃ§alho do mÃ³dulo.
  - **SincronizaÃ§Ã£o ao Trocar de Janela**: AtualizaÃ§Ã£o automÃ¡tica dos preÃ§os assim que o app ganha foco.
  - **MigraÃ§Ã£o SQL Supabase Criada**: `supabase/migrations/20261105_pesquisas_mercado_sync.sql` com RLS e polÃ­ticas de acesso ativas.
  - VersÃ£o `v3.6.8` (Build `2026110501`, Android `versionCode 62`).

---

## [3.6.7] - 2026-11-04

### Adicionado & Aprimorado
- **Novo MÃ³dulo de CRM & Fidelidade Multi-Tenant (`CustomersCrmView`)**:
  - Painel de gestÃ£o de clientes com **isolamento estrito multi-tenant** (cada empresa sÃ³ vÃª sua base de clientes).
  - **AdaptaÃ§Ã£o DinÃ¢mica ao Estilo da Empresa**:
    - **EstaÃ§Ã£o da RÃ´ (TemÃ¡tico Estrada Real)**: exibe *"Passageiros & Passaporte da Estrada Real"*, com termos ferroviÃ¡rios (*Passageiros*, *Paradas Carimbadas*, *Viagem Doce GrÃ¡tis*).
    - **Outras Empresas (Comercial PadrÃ£o)**: exibe *"Clientes & Programa de Fidelidade (CRM)"*, com termos universais (*Clientes*, *Pontos de Fidelidade*, *Recompensa GrÃ¡tis*).
  - **Passaporte Visual Interativo**: Grid de 10 carimbos por cliente, indicando selos acumulados, ciclos completos e recompensas ativas.
  - **Filtros RÃ¡pidos de ConversÃ£o**:
    - *â­� Quase Ganhando (7 a 9 selos)*: para campanhas de incentivo imediato.
    - *ðŸŽ� Com Cortesia DisponÃ­vel (10 selos)*: para avisar sobre resgate de brindes.
    - *ðŸ’¤ Passageiros Sumidos (+20 dias)*: para reengajamento de clientes inativos.
    - *ðŸ�† Mais Frequentes (VIPs)*: top compradores e ranking de sabores favoritos.
  - **Disparo no WhatsApp em 1 Clique**: Gerador de mensagens com nome do cliente, saldo de selos e sabor preferido direto no WhatsApp.
  - **EdiÃ§Ã£o e ExclusÃ£o LGPD**: Permite atualizar endereÃ§o de entrega ou excluir dados permanentemente mediante solicitaÃ§Ã£o.
- VersÃ£o `v3.6.7` (Build `2026110407`, Android `versionCode 61`).

---

## [3.6.6] - 2026-11-04

### Adicionado & Aprimorado
- **Modalidade de Entrega no PDV ("NA ESTAÃ‡ÃƒO" vs "DELIVERY")**:
  - SeleÃ§Ã£o visual rÃ¡pida no ponto de venda para definir se o pedido Ã© para consumo/retirada local ("NA ESTAÃ‡ÃƒO") ou entrega em domicÃ­lio ("DELIVERY").
  - Quando "DELIVERY" Ã© selecionado, exibe seletor de logÃ­stica (Delivery PrÃ³prio, iFood, AiQFome, WhatsApp Delivery) e campo de "EndereÃ§o de Entrega".
- **Roteamento FerroviÃ¡rio DinÃ¢mico no Bilhete de Embarque**:
  - **Linha**: `[Linha Origem Matriz] x [Cidade PDV]` (ex: `Conselheiro Lafaiete - MG x JaÃº - SP`).
  - **Origem**: Cidade cadastrada da unidade/PDV.
  - **Parada**: Nome da estaÃ§Ã£o/unidade (ex: `EstaÃ§Ã£o da RÃ´`).
  - **PrÃ³xima Parada**: EndereÃ§o do cliente preenchido no PDV (se Delivery) ou "Retirada na EstaÃ§Ã£o" (se Na EstaÃ§Ã£o).
- **Seletor de Modelo de Cupom nas ConfiguraÃ§Ãµes da Empresa**:
  - OpÃ§Ã£o entre **Bilhete de Embarque TemÃ¡tico** (estilo ferrovia Estrada Real com 10 carimbos de passaporte) e **Comprovante Comercial PadrÃ£o** (recibo nÃ£o-fiscal limpo universal para qualquer ramo/filial).
- **Cadastro de Plataformas Delivery nas ConfiguraÃ§Ãµes**:
  - A empresa pode customizar sua lista de canais de entrega ("Delivery PrÃ³prio, iFood, AiQFome, WhatsApp Delivery").
- **Conformidade com a LGPD & CRM de EndereÃ§o**:
  - OpÃ§Ã£o de venda anÃ´nima / rÃ¡pida no PDV: o operador pode desmarcar a identificaÃ§Ã£o para respeitar a decisÃ£o do cliente de nÃ£o fornecer dados pessoais.
  - Quando identificado, o endereÃ§o de entrega Ã© salvo e vinculado ao cliente para preenchimento automÃ¡tico nas prÃ³ximas compras.
- **Script SQL de MigraÃ§Ã£o Supabase**:
  - `supabase/migrations/20261104_pos_delivery_and_receipt_styles.sql` adicionando `tipo_entrega`, `plataforma_delivery`, `endereco_entrega`, `linha_rota` na tabela `vendas`, e `plataformas_delivery` e `cupom_config` na tabela `empresas`.
- VersÃ£o `v3.6.6` (Build `2026110406`, Android `versionCode 60`).

---

## [3.6.5] - 2026-11-04

### Corrigido & Aprimorado
- **Auto-SincronizaÃ§Ã£o de Produtos com o Supabase (`syncPendingLocalProductsToSupabase`)**: produtos criados pelo usuÃ¡rio no app que constavam apenas no armazenamento local do navegador agora sÃ£o reconciliados e enviados automaticamente ao Supabase no carregamento do painel.
- **CorreÃ§Ã£o no `createNewProduct`**: inclusÃ£o do identificador de chave primÃ¡ria (`id`) e campos completos (categoria, unidade, GTIN, preÃ§o iFood) no payload de gravaÃ§Ã£o do Supabase, prevenindo erro de restriÃ§Ã£o NOT NULL na chave primÃ¡ria da tabela de produtos.
- **MigraÃ§Ã£o SQL para PermissÃµes RLS de Produtos**: criado `20261104_produtos_sync_and_permissions.sql` adicionando colunas necessÃ¡rias e polÃ­ticas de acesso anÃ´nimo para as tabelas `produtos` e `estoque_lotes`.
- VersÃ£o `v3.6.5` (Build `2026110405`, Android `versionCode 59`).

---

## [3.6.4] - 2026-11-04

### Adicionado
- **SincronizaÃ§Ã£o do Cupom com o Supabase**: nova coluna `empresas.cupom_config` (jsonb) com a migraÃ§Ã£o `20261104_empresas_cupom_config.sql`. A configuraÃ§Ã£o Ã© enviada ao salvar e lida na sincronizaÃ§Ã£o; se a coluna ainda nÃ£o existir, o app reenvia sem ela e mantÃ©m tudo funcionando.
- VersÃ£o `v3.6.4` (Build `2026110404`, Android `versionCode 58`).

---

## [3.6.3] - 2026-11-04

### Adicionado & Corrigido
- **Cupom / Bilhete de Embarque configurÃ¡vel por empresa**: novos campos em ConfiguraÃ§Ãµes > Dados da Empresa (`cupomConfig`): **Origem**, **Parada** (nome + cidade cadastrada), **PrÃ³xima Parada** (padrÃ£o *Casa do Cliente* ou cidade atual) e **Destino**. Nome e slogan do cupom passam a vir dos dados da empresa.
- Aplicado ao PDF 80mm, texto/WhatsApp, impressÃ£o tÃ©rmica e tela do cliente; links permanentes carregam um snapshot dos textos.
- **PIX** sempre em maiÃºsculas no cupom.
- **NÃºmero do bilhete** corrigido para o formato legÃ­vel `AAMMDD-XXXX` (antes exibia fragmentos do ID, ex.: `#4-0042`).
- VersÃ£o `v3.6.3` (Build `2026110403`, Android `versionCode 57`).

---

## [3.6.2] - 2026-11-04

### Corrigido & Aprimorado
- **Tempo de Preparo na Ficha TÃ©cnica**: o campo `tempo_preparo_min` do Supabase agora Ã© exibido e editÃ¡vel (minutos) no card PadronizaÃ§Ã£o e salvo junto com a ficha.
- **Fidelidade dos Custos ao Banco de Dados**: a leitura de `fichas_tecnicas` (`dataService`) usa o novo helper `numOr`, preservando valores `0` legÃ­timos (embalagem, operacional, rendimento, preÃ§o iFood) em vez de aplicar valores padrÃ£o.
- VersÃ£o `v3.6.2` (Build `2026110402`, Android `versionCode 56`).

---

## [3.6.1] - 2026-11-04

### Corrigido & Aprimorado
- **Blindagem e EstabilizaÃ§Ã£o da EdiÃ§Ã£o da Ficha TÃ©cnica & DRE (`TechnicalSheetAndDreSection`)**:
  - **ProteÃ§Ã£o contra Ghost-Clicks & Toques MÃ³veis InvoluntÃ¡rios**: Adicionada trava de seguranÃ§a com debounce temporal de 650ms (`editGuardRef`) ao entrar no modo de ediÃ§Ã£o. Cliques residuais gerados pela transiÃ§Ã£o de toque mÃ³vel nÃ£o fecham mais o formulÃ¡rio.
  - **Ergonomia e PrevenÃ§Ã£o de Toques Concorrentes**: O botÃ£o **"ðŸ’¾ Salvar Ficha"** foi movido para o topo e estilizado em verde esmeralda vibrante, enquanto o botÃ£o **"Cancelar"** foi colocado em posiÃ§Ã£o secundÃ¡ria com espaÃ§amento seguro, eliminando colisÃ£o de coordenadas de toque no mobile.
  - **Trava de ProteÃ§Ã£o contra Perda de EdiÃ§Ã£o**: DiÃ¡logo de confirmaÃ§Ã£o antes de trocar de sabor/produto na barra superior quando houver modificaÃ§Ãµes pendentes nÃ£o salvas.
  - **PÃ­lulas de Produto Isoladas**: Tocar na pÃ­lula do produto atualmente ativo nÃ£o reseta nem fecha o modo de ediÃ§Ã£o.
- **DetecÃ§Ã£o Inteligente de Teclado no Celular (`AppBottomNav`)**:
  - Escuta ativa de eventos `focusin` e `focusout` em campos de texto, nÃºmeros e seletores (`input`, `textarea`, `select`), ocultando dinamicamente a barra de navegaÃ§Ã£o inferior flutuante enquanto o teclado virtual estiver aberto, liberando espaÃ§o na tela e prevenindo toques acidentais nos botÃµes de navegaÃ§Ã£o.
- **PersistÃªncia HÃ­brida e Resiliente de Fichas TÃ©cnicas & DRE (`dataService`)**:
  - Implementado fallback local inteligente para gravaÃ§Ã£o e leitura de fichas tÃ©cnicas (`localStorage`), garantindo que receitas e DRE sejam salvos e consultados mesmo que a tabela `fichas_tecnicas` ainda nÃ£o tenha sido criada no Supabase ou haja falha de conexÃ£o.
  - SincronizaÃ§Ã£o automÃ¡tica com a tabela Supabase `public.fichas_tecnicas` (com migraÃ§Ã£o SQL fornecida em `supabase/migrations/20261103_fichas_tecnicas_and_dre.sql`).
  - NormalizaÃ§Ã£o universal de IDs de produto via `String(id)` para evitar descompasso entre identificadores numÃ©ricos e textuais.
- **SanitizaÃ§Ã£o Financeira e Margens iFood (`utils.ts`, `analytics.ts`)**:
  - Tratamento defensivo em `formatCurrency` e `formatNumber` contra `NaN` e valores nÃ£o finitos.
  - Blindagem de cÃ¡lculo de markup iFood em `calculateDynamicIfoodPrice` com retorno seguro.
- **Pausa de Polling em Segundo Plano (`App.tsx`)**:
  - A sincronizaÃ§Ã£o periÃ³dica automÃ¡tica em segundo plano Ã© suspensa temporariamente enquanto o usuÃ¡rio estiver navegando ou editando na seÃ§Ã£o de Fichas TÃ©cnicas (`fichas`), prevenindo recarregamentos intempestivos da interface.
- **AtualizaÃ§Ã£o de VersÃ£o e OTA (Over-The-Air)**:
  - VersÃ£o atualizada para `v3.6.1` (Build `2026110401`, Android `versionCode 55`).

---

## [3.5.9] - 2026-11-02

### Adicionado & Aprimorado
- **Cadastro Completo de Produtos, PortfÃ³lio & PDV (`CreateProductModal`)**:
  - CriaÃ§Ã£o do modal dedicado `CreateProductModal` com suporte a nome do produto, preÃ§o de venda, custo estimado, estoque inicial, cÃ³digo GTIN/EAN com leitor Google ML Kit, categoria e unidade de venda (`un`, `fatia`, `pote`, `kg`).
  - BotÃ£o de acesso direto `+ Novo Produto` disponÃ­vel tanto na Ficha TÃ©cnica quanto na Frente de Caixa (PDV), permitindo cadastrar e vender imediatamente no caixa sem sair da tela.
  - CorreÃ§Ã£o na persistÃªncia hÃ­brida de dados: produtos cadastrados localmente agora sÃ£o mesclados com a nuvem Supabase em `fetchDashboardData()`, impedindo que produtos novos sejam sobrescritos ou apagados em ciclos de sincronizaÃ§Ã£o.
- **GeraÃ§Ã£o AutomÃ¡tica de Ficha TÃ©cnica e Ingredientes**:
  - Ao salvar um novo produto, a receita Ã© inicializada automaticamente com insumos editÃ¡veis, rendimento e modo de preparo padronizado, selecionando o novo produto e navegando diretamente para a aba de Ficha TÃ©cnica.
- **PersonalizaÃ§Ã£o de Unidades e Filiais Operacionais (SaaS Nacional)**:
  - Adicionados campos editÃ¡veis para **Nome / TÃ­tulo da Unidade** (ex: "Matriz", "Filial 1", "Loja 2", "Centro de DistribuiÃ§Ã£o"), **Cidade & UF**, **Tipo de OperaÃ§Ã£o** e **CEP** em `CompanySettingsModal`.
  - VisualizaÃ§Ã£o dinÃ¢mica das filiais em `LocalMarketAndInvoicesSection`, permitindo alterar a identidade de cada filial sem textos fixos de cidades ou nomes especÃ­ficos da Roze.
- **Painel de ConfiguraÃ§Ãµes da Empresa & Gateway Pix (NavegaÃ§Ã£o em 7 Abas)**:
  - ResoluÃ§Ã£o do corte visual de abas alÃ©m de "Dados da Empresa": ampliaÃ§Ã£o do modal para `max-w-4xl lg:max-w-5xl`, permitindo exibiÃ§Ã£o completa lado a lado em desktops.
  - ImplementaÃ§Ã£o de navegaÃ§Ã£o horizontal com setas responsivas (`ChevronLeft` / `ChevronRight`) em resoluÃ§Ãµes menores e celulares.
  - Suporte a rolagem horizontal via roda do mouse (`wheel`) e auto-centralizaÃ§Ã£o suave (`scrollIntoView`) ao selecionar qualquer uma das 7 abas.

---

## [3.5.8] - 2026-11-01

### Adicionado & Aprimorado
- **Inputs de Moeda e Valores NumÃ©ricos com Separador do PaÃ­s (`LocaleCurrencyInput` & `LocaleNumberInput`)**:
  - Todos os campos de entrada de valores monetÃ¡rios e numÃ©ricos agora utilizam automaticamente o separador decimal e de milhar definido na configuraÃ§Ã£o de moeda/paÃ­s do sistema (`BRAND_CONFIG.locale` / `BRAND_CONFIG.currency` â€” vÃ­rgula `,` para `pt-BR` / `BRL`).
- **EdiÃ§Ã£o e ExclusÃ£o Livre pelo Teclado (Incluindo Preenchimento por QR Code / Scanner / Auto-fill)**:
  - Campos preenchidos pelo usuÃ¡rio ou automaticamente pelo aplicativo (leitor de QR Code de Nota Fiscal, leitor de cÃ³digo de barras ou catÃ¡logo RSC Sistemas) permitem apagar totalmente os dÃ­gitos com `Backspace`/`Delete` e digitar novos valores sem travar em `0` ou `1`.
  - Mantida a proteÃ§Ã£o somente-leitura exclusivamente nas visualizaÃ§Ãµes de **HistÃ³rico & InflaÃ§Ã£o** e **PreÃ§os Pagos (NF / Cupom)**.
- **Leitura de CÃ³digo de Barras nas CotaÃ§Ãµes com Google ML Kit PadrÃ£o**:
  - UnificaÃ§Ã£o do ciclo de vida do scanner em `BarcodeScannerModal` priorizando sempre o **Google ML Kit** (via `@capacitor-mlkit/barcode-scanning` no Android/iOS com verificaÃ§Ã£o e instalaÃ§Ã£o automÃ¡tica do mÃ³dulo Google Play Services, e `BarcodeDetector` nativo na Web/PWA), recorrendo ao modo de compatibilidade por software apenas quando houver restriÃ§Ã£o real de hardware.

---

## [3.5.7] - 2026-10-30

### Adicionado & GovernanÃ§a de CatÃ¡logo
- **ProteÃ§Ã£o de Dados Oficiais (RSC Sistemas & Banco de Dados PereiraLabs)**:
  - Produtos retornados pela busca de cÃ³digo de barras (RSC Sistemas API v3) ou pelo banco de dados oficial (`IngredientSearchInput`) agora tÃªm seus campos cadastrais (**Nome do Produto**, **Marca**, **GTIN/EAN** e **Embalagem / Tamanho**) bloqueados (`ðŸ”’ Oficial RSC Sistemas`) contra ediÃ§Ã£o direta pelo usuÃ¡rio, mantendo editÃ¡veis apenas a quantidade de compra e os preÃ§os de varejo/atacado.
- **SolicitaÃ§Ã£o de EdiÃ§Ã£o com AprovaÃ§Ã£o Exclusiva da PereiraLabs**:
  - Caso o usuÃ¡rio encontre dados divergentes na embalagem fÃ­sica, ele pode clicar em **"Dados divergentes? Solicitar ediÃ§Ã£o"**, enviando a correÃ§Ã£o sugerida e o motivo da divergÃªncia.
  - A aprovaÃ§Ã£o Ã© **exclusiva da PereiraLabs** atravÃ©s da nova aba **"AprovaÃ§Ã£o de Produtos RSC"** no Painel Master da PereiraLabs (`PereiraLabsMasterModal`), atualizando automaticamente o catÃ¡logo oficial e as listas/cotaÃ§Ãµes vinculadas assim que aprovada.

---

## [3.5.6] - 2026-10-30

### Adicionado & Corrigido
- **Fechamento Persistente da NotificaÃ§Ã£o de Nova VersÃ£o (PWA & Android)**:
  - Quando o banner de nova versÃ£o aparece na tela inicial, o usuÃ¡rio pode fechÃ¡-lo livremente pelo botÃ£o **âœ• Fechar** (no canto superior direito ou nos botÃµes de aÃ§Ã£o). A escolha Ã© memorizada na sessÃ£o (`sessionStorage`), impedindo que a notificaÃ§Ã£o volte a abrir sozinha ao alternar abas ou sincronizar em segundo plano.
  - Posicionamento ajustado com `safe-area-inset-top` para nunca colidir com a barra de status do celular.
- **IndependÃªncia Total entre "Qtd. NecessÃ¡ria (Compra)" e "Embalagem / Tamanho"**:
  - CriaÃ§Ã£o dos campos dedicados `unidade_compra` (`un`, `cx`, `pct`, `fardo`, `lata`, `pote`, `kg`, `L`) e `unidade_embalagem` (`g`, `kg`, `ml`, `L`, `un`), alÃ©m de migraÃ§Ã£o automÃ¡tica (`normalizeShoppingListItem`) das listas jÃ¡ salvas no navegador.
- **CorreÃ§Ã£o de AtualizaÃ§Ã£o Android & Link Direto de Download APK**:
  - RequisiÃ§Ãµes `fetch` de checagem de versÃ£o agora utilizam *Simple GET Request* sem cabeÃ§alhos customizados que bloqueavam o CORS no WebView Android (`https://localhost`).
  - InclusÃ£o de botÃ£o permanente **Baixar APK Android** no rodapÃ© da aplicaÃ§Ã£o e na janela **Novidades âœ¨**.
  - Esteira GitHub Actions (`build-apk.yml`) atualizada para ler dinamicamente a versÃ£o do `package.json` e publicar `PereiraLabs-PDV-Foods-latest.apk`.
- **Parser Financeiro CSV/Excel & Tabelas MÃºltiplas**:
  - Suporte simultÃ¢neo a valores decimais separados por ponto (`5.49`) ou vÃ­rgula (`5,78`), eliminando a multiplicaÃ§Ã£o indevida por 100.
  - Suporte a importaÃ§Ã£o de mÃºltiplos blocos colados (Modelo Oficial + cotaÃ§Ãµes de atacadistas como Mart Minas e Tenda).
- **IntegraÃ§Ã£o RSC Sistemas GTIN v3 & Fotos Reais de Produtos**:
  - ExibiÃ§Ã£o automÃ¡tica de fotos reais das embalagens nos Cards e na Tabela da Lista de Compras, com fallback para Open Food Facts Brasil.
- **Lista de Compras em Cards Responsivos Mobile-First & PreÃ§os Atacado/Varejo**:
  - Layout em cards para leitura rÃ¡pida em celulares e suporte completo a preÃ§o de atacado condicionado Ã  quantidade mÃ­nima.

---

## [3.4.9] - 2026-10-29

### Adicionado & Aprimorado
- **EstÃºdio CulinÃ¡rio IA com Embalagem Real de Sacolinha**:
  - SeleÃ§Ã£o do modo de apresentaÃ§Ã£o em saquinho plÃ¡stico transparente tradicional (6x24cm), saquinho cortado ou taÃ§a gourmet, com prompt editÃ¡vel.
- **ProteÃ§Ã£o de Safe Area Mobile (Samsung Galaxy A26 / Android 15)**:
  - Ajuste completo de `viewport-fit=cover` e espaÃ§amento inferior para evitar sobreposiÃ§Ã£o com os botÃµes de navegaÃ§Ã£o do Android.
- **MÃ³dulo de Consultoria PereiraLabs**:
  - Controle de acesso restrito a consultores homologados pela PereiraLabs.

---

## [3.1.0] - 2026-10-23

### SeguranÃ§a & Controle Operacional
- **Abertura ObrigatÃ³ria de Caixa**: Bloqueio rigoroso de vendas para qualquer perfil (Administrador e Operador de Caixa) caso o caixa esteja fechado. Tentativas de acesso ao PDV redirecionam automaticamente para a contagem de fundo de troco inicial.
- **Fechamento de Caixa estilo Cupom Fiscal**: RelatÃ³rio para envio via WhatsApp totalmente reformatado com cabeÃ§alho oficial, divisÃ³rias duplas `===`, apuraÃ§Ã£o fÃ­sica na gaveta (dinheiro/moedas), conferÃªncia da maquininha de cartÃ£o e balanÃ§o automÃ¡tico de sobra/falta.
- **Rastreamento de Origem das Vendas (Canais)**:
  - SeleÃ§Ã£o Ã¡gil no PDV do canal da venda (*BalcÃ£o Presencial, iFood Delivery, WhatsApp Encomenda, Instagram Direct, Outros Canais*).
  - Novo grÃ¡fico analÃ­tico e seletor alternÃ¡vel no Dashboard Gerencial (GrÃ¡fico 3: *Pagamento vs. Canal / Origem*), detalhando faturamento e volume por canal.
  - Tag de origem exibida em cada registro da tabela de Ãºltimas vendas.
- **CRM AutomÃ¡tico do Cliente pelo WhatsApp**:
  - Telefone como identificador exclusivo (ID Ãºnico) sem fricÃ§Ã£o de senhas.
  - Autocomplete inteligente no PDV ao digitar o telefone ou o nome, exibindo total de compras acumuladas e badge de cliente cadastrado.
  - GravaÃ§Ã£o automÃ¡tica a cada venda, atualizando ticket mÃ©dio, data da Ãºltima compra e ranking dos sabores favoritos do cliente.
- **PadronizaÃ§Ã£o da Assinatura de Desenvolvimento**:
  - InclusÃ£o oficial do crÃ©dito formatado em todos os cupons (PDF, TXT), relatÃ³rios de caixa e rodapÃ©:
    ```text
    Desenvolvido por:
    PereiraLabs
    DivisÃ£o de Tecnologia e IA
    Louzada & Pereira - SoluÃ§Ãµes Digitais
    ```

---

## [3.0.0] - 2026-10-22

### Adicionado & Aprimorado
- **MÃ³dulo de Turnos de Caixa (Abertura e Fechamento)**:
  - Abertura de turno com registro do operador e fundo de troco inicial detalhado (cÃ©dulas, moedas e saldo prÃ©vio na maquininha).
  - Fechamento com contagem fÃ­sica, conferÃªncia cega contra o saldo teÃ³rico do sistema e cÃ¡lculo de diferenÃ§a.
- **Pix DinÃ¢mico Stone OpenBank com LiquidaÃ§Ã£o em Tempo Real**:
  - GeraÃ§Ã£o de cobranÃ§as Pix via API Stone OpenBank com QR Code dinÃ¢mico e txid exclusivo.
  - Monitoramento em tempo real via WebSocket / Realtime para baixa e liquidaÃ§Ã£o imediata da venda com webhook bancÃ¡rio.
- **EmissÃ£o e ExportaÃ§Ã£o de Cupons NÃ£o Fiscais Permanentes**:
  - ExportaÃ§Ã£o em **PDF tÃ©rmico profissional de 80mm** (padrÃ£o impressora nÃ£o fiscal).
  - ExportaÃ§Ã£o em **TXT** para envio por chat ou impressÃ£o tÃ©rmica direta.
  - ExportaÃ§Ã£o em **CSV** para importaÃ§Ã£o em Excel, Google Sheets, Mobills, Organizze e apps de finanÃ§as.
  - ExportaÃ§Ã£o em **OFX** (formato bancÃ¡rio universal) para softwares ERP e contÃ¡beis.
  - **Links Permanentes sem Custo de Storage**: Dados do cupom compactados e codificados na URL (Base64), permitindo que o cliente abra e baixe seu comprovante meses apÃ³s a compra com custo zero de infraestrutura e hospedagem.
- **Perfil Exclusivo de Operador de Caixa**:
  - Sistema de permissÃµes restringindo o operador Ã  tela de vendas e operaÃ§Ãµes de turno, protegendo margens, fichas tÃ©cnicas e relatÃ³rios gerenciais da administraÃ§Ã£o.
- **ReposiÃ§Ã£o Inteligente de Estoque**:
  - ReposiÃ§Ã£o em mÃºltiplos exatos do rendimento de cada receita (ex: +8, +10, +14 un.) ou valor digitado pelo administrador com a aÃ§Ã£o renomeada para *"Acertar Estoque"*.
  - ExibiÃ§Ã£o dos Top 5 sabores mais vendidos na tela do vendedor para apoio a vendas e sugestÃ£o a clientes.

---

## [2.0.0] - 2026-10-21

### Adicionado & Aprimorado
- **Auditoria de Estoque & Controle de Perdas**:
  - Registro de ajustes manuais de estoque com motivo obrigatÃ³rio (*avaria de embalagem, vencimento, descarte de calda, consumo interno*).
  - Disparo de e-mails automÃ¡ticos de auditoria para os sÃ³cios e administradores com dados do delta e operador responsÃ¡vel.
- **Scanner de CÃ³digo de Barras (EAN / GTIN)**:
  - IntegraÃ§Ã£o nativa com a cÃ¢mera do dispositivo via ZXing no navegador e `@capacitor-mlkit/barcode-scanning` no Android para escaneamento fÃ­sico de insumos no mercado.
  - IntegraÃ§Ã£o com a base de dados pÃºblica RSC GTIN para preenchimento de nome do produto e foto.
- **Painel de ConfiguraÃ§Ãµes White-Label em Tempo Real**:
  - Modal interativo para ediÃ§Ã£o de nome da empresa, taxas da maquininha Ton, credenciais do Supabase, bases operacionais e chaves Pix diretamente no navegador.

---

## [1.9.0] - 2026-10-20

### Adicionado & Aprimorado
- **PrÃ©-Cadastro Regional: JaÃº (SP) e TrÃªs Pontas (MG)**:
  - Estabelecimentos prÃ©-cadastrados com endereÃ§os fÃ­sicos completos, canais eletrÃ´nicos oficiais (sites, e-commerce, WhatsApp) e telefones de contato:
    - **JaÃº - SP**: *JaÃº Serve Supermercados (Loja Centro)*, *AtacadÃ£o JaÃº*, *Tenda Atacado JaÃº* e *JaÃº Embalagens & Confeitaria*.
    - **TrÃªs Pontas - MG**: *Mart Minas Atacado & Varejo (Sul de Minas)*, *Supermercado Moacyr (Centro)* e *Alvorada Supermercados*.
- **Novo Tipo de Estabelecimento: "Atacado e Varejo" (Atacarejos)**:
  - InclusÃ£o do tipo oficial **"Atacado e Varejo"** no seletor de estabelecimentos, contemplando grandes atacarejos como o *Mart Minas*, *AtacadÃ£o* e *Tenda Atacado*.
- **Controle de Validade de Ofertas & Radar HistÃ³rico Anti-InflaÃ§Ã£o**:
  - Campo obrigatÃ³rio **"Validade da Oferta"** em todas as cotaÃ§Ãµes de preÃ§os.
  - **Bloqueio de PreÃ§os Expirados na Data Atual**: Se a validade jÃ¡ passou, o sistema nÃ£o deixa a oferta aparecer como o preÃ§o real de hoje e impede que ela venÃ§a como o menor preÃ§o vigente.
  - **HistÃ³rico Completo & Radar de InflaÃ§Ã£o**: Ofertas expiradas sÃ£o preservadas no banco para traÃ§ar a evoluÃ§Ã£o histÃ³rica de preÃ§os ($\Delta\%$ inflaÃ§Ã£o acumulada ao longo dos meses e anos).
  - **InteligÃªncia de Compra ("Oportunidade de Estocar")**: Quando uma cotaÃ§Ã£o vigente estÃ¡ $\ge 12\%$ a $15\%$ mais barata que a mÃ©dia histÃ³rica, o sistema aciona automaticamente o alerta: `ðŸ”¥ Oportunidade de Estocar: O preÃ§o atual estÃ¡ X% abaixo da mÃ©dia histÃ³rica! Excelente momento para abastecer o estoque e blindar o lucro.`
- **GestÃ£o ContÃ¡bil de Insumos: Custo de ReposiÃ§Ã£o vs. Custo MÃ©dio Ponderado (CMP)**:
  - Adicionado modal interativo e didÃ¡tico ao aplicar os preÃ§os pagos de cupons/notas fiscais:
    - **OpÃ§Ã£o 1 â€” Custo de ReposiÃ§Ã£o Atual (Recomendado para PrecificaÃ§Ã£o)**: Aplica o valor da Ãºltima compra real para garantir que o faturamento de cada geladinho cubra o valor que o supermercado cobrarÃ¡ amanhÃ£ para repor os insumos, evitando descapitalizaÃ§Ã£o.
    - **OpÃ§Ã£o 2 â€” Custo MÃ©dio Ponderado (CMP)**: Pondera o saldo de insumos antigos em estoque com o novo lote que acabou de entrar, diluindo custos de compras volumosas em promoÃ§Ã£o.

---

## [1.8.0] - 2026-10-20

### Adicionado & Aprimorado
- **Limpeza Completa de Dados FictÃ­cios (100% Dados Reais)**:
  - EliminaÃ§Ã£o de todas as vendas sintÃ©ticas/aleatÃ³rias e clientes fictÃ­cios gerados para demonstraÃ§Ã£o inicial.
  - As vendas agora refletem estritamente operaÃ§Ãµes reais lanÃ§adas pela Rozana no Frente de Caixa (PDV).
  - PreservaÃ§Ã£o integral dos 8 sabores e fichas tÃ©cnicas reais de 150ml dos cadernos oficiais da confeitaria (*Doce de Leite ItambÃ©, Ninho com Nutella, Ninho com Brigadeiro 50%, Mousse de MaracujÃ¡ c/ Geleia, DelÃ­cia de Ovomaltine, Romeu e Julieta, Cheesecake Frutas Vermelhas e Ninho c/ Geleia de Morango*).
  - Banner informativo de validaÃ§Ã£o: "Modo 100% Dados Reais Ativado".
- **Ã�rea Dedicada: Pesquisa de Mercados & PreÃ§os Pagos (`src/components/LocalMarketAndInvoicesSection.tsx` & `src/services/marketSurveyService.ts`)**:
  - **1. Cadastro de Estabelecimentos Comerciais Locais**:
    - Armazena Nome, Tipo (Atacado, Supermercado, Distribuidora, EmpÃ³rio, Internet), **EndereÃ§o FÃ­sico Completo** (Rua, NÃºmero, Bairro, Cidade, CEP) e **EndereÃ§o EletrÃ´nico** (Site, E-commerce, Link do Google Maps ou WhatsApp oficial), alÃ©m de telefones e observaÃ§Ãµes de compra.
    - PrÃ©-carregado com os principais centros de abastecimento da regiÃ£o de MarÃ­lia / SP (DDD 14): *AtacadÃ£o MarÃ­lia, AssaÃ­ Atacadista Tiradentes, Tauste Supermercados, ConfianÃ§a Aquarius e Distribuidora Doce & Festa Embalagens*.
    - Modal interativo para adicionar, editar e excluir estabelecimentos.
  - **2. Pesquisa de PreÃ§os nos Mercados Locais (CotaÃ§Ãµes)**:
    - Registro de cotaÃ§Ãµes pesquisadas em visitas, folhetos ou aplicativos.
    - CÃ¡lculo automÃ¡tico do **PreÃ§o Normalizado (R$ por Kg ou R$ por Litro)** para comparar de forma justa embalagens de tamanhos diferentes (ex: Nutella 350g vs 650g).
    - IdentificaÃ§Ã£o automÃ¡tica do **"Menor PreÃ§o Local"** com badge visual verde.
    - Filtros por insumo, marca, mercado e ofertas ativas.
  - **3. PreÃ§os Efetivamente Pagos (HistÃ³rico de Compras Reais via Cupom / NF)**:
    - Registro detalhado de compras com comprovante fiscal (chave de acesso NFC-e, XML ou cupom de foto).
    - BotÃ£o **"Atualizar Ficha TÃ©cnica"**: permite transferir o preÃ§o unitÃ¡rio efetivamente pago diretamente para a receita oficial, recalculando o CMV unitÃ¡rio e a DRE.
- **ConfiguraÃ§Ã£o da Chave Pix Ton Oficial**:
  - Chave Ton atualizada para `+5514988183327` (BACEN E.164) em nome da titular `ROZANA HELENA MIGUEL` (PraÃ§a MarÃ­lia/SP).

---

## [1.7.0] - 2026-10-20

### Adicionado & Aprimorado
- **Frente de Caixa (PDV) com GeraÃ§Ã£o de QR Code Pix Ton (BR Code BACEN EMV)**:
  - IntegraÃ§Ã£o do gerador oficial de payload Pix EMV (`src/lib/pix.ts`) com padrÃ£o TLV e cÃ¡lculo CRC16 CCITT (0xFFFF, 0x1021) dinÃ¢mico com valor em centavos.
  - Componente modal de Frente de Caixa (`src/components/PointOfSaleModal.tsx`) com fluxo em 2 etapas:
    1. SeleÃ§Ã£o de produtos/sabores, cÃ¡lculo automÃ¡tico de quantidade, subtotal e campo opcional de nome e WhatsApp do cliente.
    2. Escolha da forma de pagamento (Pix Ton 0,99%, Dinheiro 0%, DÃ©bito 1,99%, CrÃ©dito 3,50%).
  - ExibiÃ§Ã£o de QR Code oficial via `qrcode.react` para leitura presencial pelo cliente.
  - BotÃ£o com 1 clique para "Copiar CÃ³digo Pix Copia e Cola" com feedback visual de confirmaÃ§Ã£o na Ã¡rea de transferÃªncia.
  - BotÃ£o direto para "Enviar pelo WhatsApp" (`https://wa.me/55...`) com mensagem prÃ©-formatada contendo resumo detalhado do pedido, valor total e chave Pix Copia e Cola para pagamento Ã  distÃ¢ncia.
  - Calculadora de troco inteligente para pagamento em dinheiro com botÃµes rÃ¡pidos de cÃ©dulas (R$ 10, R$ 20, R$ 50, R$ 100).
  - DeduÃ§Ã£o automÃ¡tica e imediata das unidades vendidas no estoque de lotes prontos.
- **IntegraÃ§Ã£o Relacional Supabase / PostgreSQL (`supabase/migrations/20261020_initial_schema.sql`)**:
  - Script DDL completo criando tabelas relacionais com chaves primÃ¡rias UUID e integridade referencial:
    - `insumos`: catÃ¡logo de ingredientes, embalagens e custos unitÃ¡rios.
    - `produtos`: catÃ¡logo de sabores com preÃ§o de venda e rendimento da receita.
    - `ficha_tecnica`: relaÃ§Ã£o N:N entre produtos e insumos com quantidades exatas.
    - `taxas_pagamento`: taxas por meio de pagamento (Ton Pix 0.99%, Ton DÃ©bito 1.99%, Ton CrÃ©dito 3.50%, Dinheiro 0.00%).
    - `vendas`: registro de pedidos com `cliente_nome`, `cliente_telefone`, `forma_pagamento`, `valor_total` e `status`.
    - `itens_venda`: itens de cada venda com quantidade e preÃ§o praticado.
    - `estoque_lotes`: controle de saldo disponÃ­vel por sabor.
- **GrÃ¡ficos e KPIs da VisÃ£o Geral de Vendas (`src/components/ChartsSection.tsx`)**:
  - InclusÃ£o do **GrÃ¡fico 5: Margem de Lucro % por Sabor** com grÃ¡fico de barras horizontais Recharts e alternÃ¢ncia de visualizaÃ§Ã£o de mÃ©tricas detalhadas.
  - BotÃ£o de contato rÃ¡pido por WhatsApp adicionado Ã  tabela de "Ãšltimas Vendas Realizadas" para pÃ³s-venda e comprovante imediato.
- **Paleta de Cores Confeitaria Gourmet Executiva (Berry Rose & Soft Peach)**:
  - HarmonizaÃ§Ã£o sutil de tons confeitaria sofisticados (Framboesa/Bordeaux `hsl(346, 77%, 46%)`, pÃªssego suave `hsl(25, 75%, 96%)` e toques em ouro Ã¢mbar) em sintonia com a identidade visual refinada de doceria gourmet.
  - PreservaÃ§Ã£o da clareza contÃ¡bil, grÃ¡ficos Shadcn e suporte completo a temas Claro e Escuro (*Dark Mode*).

---

## [1.6.0] - 2026-10-19

### Adicionado & Aprimorado
- **Paleta de Cores Executiva & Limpa (Slate/Indigo) â€” Foco em Clareza Financeira**:
  - SubstituiÃ§Ã£o da paleta anterior com tons quentes/rosados dispersos por uma identidade visual sÃ³bria, executiva e profissional baseada em tons neutros de **Slate** (cinza grafite e off-white) com acentos em **Indigo / Azul Corporativo** (`#2563eb`), verde esmeralda para lucro (`#10b981`) e cinza ardÃ³sia para custos (`#64748b`).
  - RemoÃ§Ã£o de gradientes multicoloridos e ruÃ­do visual nos cards e banners da IA, garantindo mÃ¡xima legibilidade de relatÃ³rios contÃ¡beis tanto no tema Claro quanto no tema Escuro (*Dark Mode*).
- **Importador e Atualizador de PreÃ§os de Insumos do Supermercado (`src/services/quotationService.ts` & `src/components/InvoicePriceUpdaterModal.tsx`)**:
  - **Consulta por Chave de Acesso da NFC-e (44 dÃ­gitos) ou QR Code**: Permite consultar notas fiscais eletrÃ´nicas de consumidor com 1 clique ou testar com notas prÃ©-carregadas (AtacadÃ£o / Supermercados BH).
  - **Upload de Arquivo XML da NF-e / NFC-e**: Processamento no cliente de XMLs SEFAZ com extraÃ§Ã£o automÃ¡tica de produto (`xProd`), quantidade (`qCom`), valor unitÃ¡rio (`vUnCom`) e valor total (`vProd`).
  - **Foto do Cupom Fiscal Impresso**: Reconhecimento inteligente de itens a partir de fotos tiradas pela cÃ¢mera do celular ou upload de imagem.
  - **Copiar & Colar / CSV**: ImportaÃ§Ã£o direta de texto colado de mensagens ou planilhas.
  - **Tabela de ConciliaÃ§Ã£o e Ajuste de VÃ­nculos**: Exibe o produto da nota lado a lado com o insumo correspondente do catÃ¡logo, comparando o preÃ§o anterior e novo com indicador percentual ($\Delta$).
  - **RecÃ¡lculo AutomÃ¡tico das Fichas TÃ©cnicas**: Ao aplicar a nota fiscal, os custos dos insumos sÃ£o gravados no catÃ¡logo e todas as 8 receitas de 150ml tÃªm seus custos unitÃ¡rios, DRE e Lista de Compras recalculados instantaneamente!

---

## [1.5.0] - 2026-10-19

### Adicionado
- **Central de InteligÃªncia, ProduÃ§Ã£o & Engenharia de CardÃ¡pio â€” PereiraLabs IA (`src/lib/aiEngine.ts` & `src/components/AiIntelligenceSection.tsx`)**:
  1. **MÃ³dulo IA #1 â€” Plano Inteligente de ProduÃ§Ã£o ("O que produzir hoje?")**: Cruza o giro diÃ¡rio dos Ãºltimos 7 dias com o estoque disponÃ­vel e o rendimento exato de cada receita (8, 9, 10, 12 ou 14 un. de 150ml), classificando a urgÃªncia anti-ruptura e permitindo somar o lote produzido ao estoque com 1 clique (`+Lote no Estoque`).
  2. **MÃ³dulo IA #2 â€” Lista de Compras AutomÃ¡tica com Aproveitamento de Sobras**: Soma os ingredientes necessÃ¡rios para a fornada do dia e desconta automaticamente as sobras jÃ¡ disponÃ­veis na despensa (*Leite Ninho 330g*, *Ovomaltine 540g*, *Chocolate 50% 960g*, *Nutella 120g*, *Morango 520g*), exibindo a economia real em R$.
  3. **MÃ³dulo IA #3 â€” Matriz BCG de Engenharia de CardÃ¡pio**: Classifica os 8 sabores em â­� *Estrela do CardÃ¡pio*, ðŸ�„ *Gerador de Caixa*, ðŸ’Ž *Joia Oculta (Alta Margem)* e ðŸ”� *Em ObservaÃ§Ã£o*, com aÃ§Ã£o tÃ¡tica recomendada para cada sabor.
  4. **MÃ³dulo IA #4 â€” Radar de OtimizaÃ§Ã£o de Custos e Marcas (54 CotaÃ§Ãµes)**: Compara o custo por grama (Varejo vs. Atacado) identificando oportunidades reais como *Nutella 650g Atacado (-38,4%/g)*, *Creme de Leite Atacado (-39,1%/g)* e *Leite Condensado Atacado (-32,5%/g)*.
  5. **MÃ³dulo IA #5 â€” Simulador Interativo de Meta Financeira Mensal**: Calcula quantos geladinhos por dia, por semana e quantos lotes de 69 unidades sÃ£o necessÃ¡rios para atingir a meta de lucro lÃ­quido escolhida (ex: R$ 3.500,00/mÃªs) tanto na venda Local quanto no iFood.
  6. **MÃ³dulo IA #6 â€” Gerador de Combos Inteligentes & Copy para WhatsApp**: Cria combos com margem protegida focados nos sabores de maior estoque e gera mensagens promocionais formatadas com botÃ£o **Copiar p/ WhatsApp**.
  7. **Consultor PereiraLabs IA (Chat HÃ­brido: Motor Local + Google Gemini 2.5 Flash)**: Assistente conversacional integrado que responde perguntas em tempo real sobre produÃ§Ã£o, preÃ§os iFood, DRE e compras (funciona 100% grÃ¡tis localmente e aceita chave opcional da API Google Gemini).

---

## [1.4.0] - 2026-10-19

### Adicionado & Alterado
- **CÃ¡lculo DinÃ¢mico de PreÃ§o Delivery / iFood Baseado na Taxa Cadastrada (`src/lib/analytics.ts` & `src/components/TechnicalSheetAndDreSection.tsx`)**:
  - SubstituiÃ§Ã£o dos preÃ§os fixos de iFood pela fÃ³rmula matemÃ¡tica exata baseada na taxa cadastrada: $\text{PreÃ§o}_{\text{iFood}} = \frac{\text{PreÃ§o}_{\text{Local}}}{1 - (\text{Taxa}/100)}$.
  - Campo interativo **"Taxa iFood Cadastrada (%)"** no painel com botÃµes rÃ¡pidos (`26,2% â†’ Ã·0,738`, `30% â†’ Ã·0,70`, `15% â†’ Ã·0,85`) e exibiÃ§Ã£o em tempo real do **Fator Divisor** calculado.
  - Garantia matemÃ¡tica de que o **Repasse LÃ­quido** e o **Lucro LÃ­quido UnitÃ¡rio** no iFood empatam em 100% com o lucro da venda local em todos os sabores do cardÃ¡pio.

---

## [1.3.0] - 2026-10-19

### Adicionado & Atualizado
- **Fichas TÃ©cnicas e PrecificaÃ§Ã£o Oficial do Caderno de Receitas (Saquinhos de 150ml)**:
  - SubstituiÃ§Ã£o dos sabores de exemplo pelas **receitas reais de 150ml** extraÃ­das dos PDFs oficiais:
    1. *Doce de Leite (ItambÃ©)* â€” Rendimento: 8 un | Custo: R$ 3,10 | Local: R$ 6,50 | iFood: R$ 8,90
    2. *Ninho com Nutella (Base Ninho + 20g Nutella)* â€” Rendimento: 8 un | Custo: R$ 3,15 | Local: R$ 7,00 | iFood: R$ 9,50
    3. *Ninho com Brigadeiro 50%* â€” Rendimento: 8 un | Custo: R$ 2,15 | Local: R$ 7,90 | iFood: R$ 9,90
    4. *Mousse de MaracujÃ¡ c/ Geleia Artesanal* â€” Rendimento: 14 un | Custo: R$ 3,60 | Local: R$ 7,50 | iFood: R$ 9,90
    5. *DelÃ­cia de Ovomaltine* â€” Rendimento: 9 un | Custo: R$ 2,60 | Local: R$ 6,00 | iFood: R$ 8,50
    6. *Romeu e Julieta (Creme de Queijo + Goiabada)* â€” Rendimento: 10 un | Custo: R$ 2,67 | Local: R$ 7,90 | iFood: R$ 9,90
    7. *Cheesecake Frutas Vermelhas (Linha Premium)* â€” Rendimento: 12 un | Custo: R$ 3,77 | Local: R$ 9,90 | iFood: R$ 11,90
    8. *Ninho c/ Geleia de Morango* â€” Rendimento: 8 un | Custo: R$ 3,15 | Local: R$ 7,50 | iFood: R$ 9,90
- **Comparativo de DRE: Venda Local vs. iFood (Taxa 26,2%)**:
  - Seletor na DRE permitindo simular o lucro lÃ­quido no **PerÃ­odo Filtrado**, **Venda Local (1 un)** e **Venda iFood com taxa de 26,2% (1 un)**.
- **Caldas Artesanais Base, Controle de Sobras e Tabela de CotaÃ§Ã£o de 54 Insumos (`src/data/insumosCatalog.ts`)**:
  - Card das Caldas Base (*Geleia de Morango â€” R$ 14,45/lote* e *Geleia de MaracujÃ¡ â€” R$ 12,10/lote*).
  - Tabela de *Desembolso Inicial no Caixa (R$ 201,10) vs. Consumo Efetivo (R$ 144,45) vs. Sobras em Estoque (R$ 56,65)*.
  - Tabela pesquisÃ¡vel com os **54 insumos reais cotados (Varejo, Atacado e PreÃ§o de 1g)**.

---

## [1.2.0] - 2026-10-19

### Adicionado
- **MÃ³dulo de Engenharia de CardÃ¡pio: Ficha TÃ©cnica Completa e AutomÃ¡tica (`src/components/TechnicalSheetAndDreSection.tsx`)**:
  - Fichas tÃ©cnicas detalhadas para todos os sabores contendo rendimento da batelada (unidades), volume unitÃ¡rio (ml), tempo de preparo (min), lista de ingredientes/insumos com quantidades e custos, custo de embalagem + adesivo por unidade, custo operacional (energia/freezer) e modo de preparo padronizado.
  - CÃ¡lculo automÃ¡tico em tempo real do **Custo UnitÃ¡rio Final (`custo_estimado`)** e do **Markup Multiplicador** a partir dos insumos da receita.
  - EdiÃ§Ã£o interativa da Ficha TÃ©cnica (adicionar/remover insumos, alterar rendimento, custos e preÃ§o de venda) com atualizaÃ§Ã£o imediata em todo o dashboard.
- **DRE Gerencial por Produto e Matriz Comparativa (`src/lib/analytics.ts`)**:
  - Demonstrativo de Resultado do ExercÃ­cio (DRE) individual por sabor com alternÃ¢ncia entre **VisÃ£o no PerÃ­odo Selecionado** e **SimulaÃ§Ã£o UnitÃ¡ria (Por 1 Unidade)**:
    - *(+) Receita Operacional Bruta*
    - *(-) DeduÃ§Ãµes / Taxas de Meios de Pagamento (CartÃ£o)*
    - *(=) Receita LÃ­quida de Vendas*
    - *(-) CMV â€” Insumos da Ficha TÃ©cnica*
    - *(-) Embalagens & Adesivos Gourmet*
    - *(-) Custo Operacional Direto (Energia/Freezer)*
    - *(=) Custo Total do Produto (CPV)*
    - *(=) Lucro LÃ­quido / Margem de ContribuiÃ§Ã£o (R$ e %)*
  - **Matriz Comparativa de DRE (Todos os Sabores + Consolidado Geral)**: Tabela comparativa lado a lado ranqueada por lucro lÃ­quido real no perÃ­odo.
- **NavegaÃ§Ã£o RÃ¡pida por SeÃ§Ãµes**:
  - Seletor no topo permitindo alternar entre **Painel Completo**, **Vendas & Estoque** e **Ficha TÃ©cnica & DRE por Produto**.

---

## [1.1.0] - 2026-10-19

### Adicionado
- **Suporte PWA Nativo Completo para Android e iOS**:
  - Gerador automatizado de Ã­cones PNG oficiais (`scripts/generate-pwa-icons.mjs`): `180x180` (`apple-touch-icon.png`), `192x192` (`pwa-192x192.png`) e `512x512` (`pwa-512x512.png` *any* e *maskable*).
  - Modal e botÃ£o **Instalar App** no cabeÃ§alho (`src/components/InstallPwaModal.tsx`) com captura nativa do evento `beforeinstallprompt` (Android/Desktop) e instruÃ§Ãµes visuais para iOS Safari (*Compartilhar -> Adicionar Ã  Tela de InÃ­cio*).
  - Atalhos rÃ¡pidos na tela inicial do celular (`shortcuts` no `manifest.webmanifest`) para abrir diretamente **Registrar Nova Venda** (`?action=nova-venda`) e **Repor Estoque** (`?action=estoque`).
  - Cache dinÃ¢mico *Network-First* com fallback offline no Service Worker (`public/sw.js`).
- **Assinatura Oficial & Versionamento VisÃ­vel**:
  - InclusÃ£o do crÃ©dito oficial **Desenvolvido por PereiraLabs - DivisÃ£o de Tecnologia e IA | Louzada & Pereira - SoluÃ§Ãµes Digitais** no rodapÃ© e na configuraÃ§Ã£o central White-Label (`src/config/brand.config.ts`).
  - ExibiÃ§Ã£o da badge de versÃ£o no rodapÃ© da aplicaÃ§Ã£o e documentaÃ§Ã£o de histÃ³rico em `CHANGELOG.md`.
- **PublicaÃ§Ã£o AutomÃ¡tica no GitHub Pages**:
  - RepositÃ³rio publicado e integrado ao GitHub Actions (`.github/workflows/deploy.yml`).

---

## [1.0.0] - 2026-10-19

### Adicionado
- **Arquitetura Base & White-Label (`src/config/brand.config.ts`)**:
  - Estrutura single-page responsiva em React 18, Vite 6, TypeScript e Tailwind CSS com variÃ¡veis Shadcn/UI para Modo Claro e Modo Escuro.
  - Paleta personalizada de confeitaria gourmet (*rose/berry*, *soft peach*, *amber/gold*).
- **5 Indicadores Principais (KPIs)**:
  - *Faturamento Total*, *Lucro Bruto Estimado* (com margem percentual), *Total de Geladinhos Vendidos*, *Ticket MÃ©dio* e *Alerta de Estoque Baixo* (`< 10 unidades`).
- **4 GrÃ¡ficos Interativos (Recharts)**:
  - *EvoluÃ§Ã£o DiÃ¡ria de Vendas* (100% largura, alternÃ¡vel entre Linha/Ã�rea e Barras), *Top 5 Sabores Mais Vendidos*, *DivisÃ£o por Forma de Pagamento* (Donut) e *NÃ­vel de Estoque por Sabor* acompanhado do resumo financeiro do estoque.
- **Tabelas Operacionais & Central RÃ¡pida**:
  - *Tabela de Ãšltimas Vendas* e *Tabela de ReposiÃ§Ã£o de Estoque* com botÃµes de ajuste rÃ¡pido (`-1`, `+1`, `+10`).
  - Modal para registro de novas vendas (com baixa automÃ¡tica no estoque) e cadastro de novos sabores.
- **Camada de Dados HÃ­brida (`src/services/dataService.ts` & `supabase/schema_and_seed.sql`)**:
  - Funcionamento automÃ¡tico em Modo Demo Local (`localStorage`) com histÃ³rico realista de 90 dias e integraÃ§Ã£o transparente com PostgreSQL no Supabase (`produtos`, `vendas`, `itens_venda`, `estoque_lotes`) via `.env`.

---

**Desenvolvido por:**  
**PereiraLabs - DivisÃ£o de Tecnologia e IA | Louzada & Pereira - SoluÃ§Ãµes Digitais**
