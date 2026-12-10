# Changelog

Todas as alterações notáveis deste projeto são documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico (SemVer)](https://semver.org/lang/pt-BR/).

---

## [3.9.0] - 2026-12-10

### Adicionado (Vitrine Multi-Filial, Pedidos Online Site -> PDV & Rastreamento ao Vivo)
- **M�dulo `Pedidos Online & Controle da Vitrine` (`src/services/onlineOrdersService.ts`, `src/components/OnlineOrdersSection.tsx`)**:
  - Controle de **Vitrine Aberta/Fechada**, **Taxa de Entrega (R$)** e **Hor�rio de Funcionamento** por unidade/empresa sincronizados na tabela `public.empresas`.
  - Fila em tempo real (Supabase Realtime) dos pedidos recebidos pelo site (`public.pedidos_online`), com avan�o de status com 1 toque, bot�o **Concluir & Lan�ar no PDV** (baixa estoque + entra na DRE/DFC) e aviso via WhatsApp com link de rastreamento.
- **Vitrine Digital Multi-Filial (`public/estacao-da-ro.html`)**:
  - Seletor autom�tico de **Unidades / Filiais** (Matriz Ja� - SP e Filial Tr�s Pontas - MG), alternando card�pio, estoque, taxa de entrega, WhatsApp e chave Pix BACEN por unidade.
  - Pix oficial **Banco Central (EMVCo + CRC16-CCITT)** com QR Code e Copia e Cola, cupom organizado para WhatsApp e tela de **Acompanhamento de Pedido em Tempo Real (`?acompanhar=ID`)**.
  - Migra��o SQL `supabase/migrations/20261210_pedidos_online_e_vitrine.sql`.
- Vers�o `v3.9.0` (Build `2026121001`, Android `versionCode 75`).

---
## [3.8.4] - 2026-11-29

### Corrigido (Hotfix � Tela Branca no Importador de Nota Fiscal)
- **`src/components/InvoicePriceUpdaterModal.tsx`**: movidos os hooks `useMemo` (`selectedOnlyItems` e `selectedTotalValue`) para antes do `if (!isOpen) return null;`, corrigindo a viola��o de *Rules of Hooks* que causava tela branca ao abrir o modal na v3.8.3.
- Vers�o `v3.8.4` (Build `2026112905`, Android `versionCode 74`).

---
## [3.8.3] - 2026-11-29

### Corrigido & Aprimorado (Importador de Cupom Fiscal por Foto)
- **`src/components/InvoicePriceUpdaterModal.tsx`**:
  - **Total somente dos itens selecionados**: o valor total exibido na confer�ncia e gravado na compra/DFC agora � calculado exclusivamente pela soma dos itens marcados (`selectedTotalValue`), exibindo o valor total do cupom completo apenas como refer�ncia secund�ria quando houver diferen�a.
  - **Libera��o de salvamento para empresas novas**: corrigida a trava que exigia mapeamento pr�vio em cat�logo existente; agora qualquer item marcado na nota � salvo no hist�rico de compras (DFC) e adicionado automaticamente ao cat�logo de cota��es da empresa.
  - **Bot�es separados C�mera vs. Galeria**: adicionados bot�es distintos **Tirar Foto (C�mera)** (`capture="environment"`) e **Escolher da Galeria** (sem `capture`, permitindo enviar fotos salvas no celular ou computador).
- Vers�o `v3.8.3` (Build `2026112904`, Android `versionCode 73`).

---
## [3.8.2] - 2026-11-29

### Corrigido (Modelos Atuais Gemini Vision & Auto-Descoberta)
- **`src/services/receiptOcrService.ts`** e **`src/lib/aiEngine.ts`**:
  - Removidos os modelos descontinuados `gemini-1.5-flash` e `gemini-2.0-flash` (que causavam erro HTTP 404).
  - Atualizada a lista priorit�ria para os modelos ativos (`gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-3.8-flash`).
  - Adicionada descoberta autom�tica via `/v1beta/models` para detectar modelos compat�veis na conta caso o Google altere os IDs no futuro.
- Vers�o `v3.8.2` (Build `2026112903`, Android `versionCode 72`).

---
## [3.8.1] - 2026-11-29

### Adicionado (Leitura Real de Cupons Fiscais por Foto � Gemini Vision IA)
- **`src/services/receiptOcrService.ts` (novo)** e **`src/components/InvoicePriceUpdaterModal.tsx`**:
  - Substitu�do o OCR simulado da aba **Foto do Cupom Fiscal** por leitura real com **Google Gemini Vision (`gemini-2.5-flash` / `gemini-2.0-flash`)**.
  - Compress�o autom�tica da foto no celular (`max 1600px`, JPEG 0.85) antes do envio, extraindo automaticamente nome do supermercado, CNPJ, data, chave de acesso e todos os itens com quantidade, unidade e pre�o pago.
  - Suporte seguro � chave da API do Gemini configurada por empresa (Painel Master/Supabase) ou salva localmente no aparelho, sem jamais expor a chave no c�digo-fonte p�blico.
- Vers�o `v3.8.1` (Build `2026112902`, Android `versionCode 71`).

---
## [3.8.0] - 2026-11-29

### Adicionado & Aprimorado (Tipografia Mobile/PWA, Caixa em Nuvem e M�dulo Financeiro DRE & DFC)
- **Tipografia Otimizada para Celular / PWA (`src/index.css`)**:
  - Elevada a escala base de fontes em telas mobile (`max-width: 768px`) para `17.5px` e garantidos tamanhos m�nimos confort�veis (`12px` a `15.5px`) nos textos de cards, badges e tabelas no PWA.
- **Sincroniza��o em Nuvem dos Turnos de Caixa (`src/services/cashShiftService.ts`, `src/components/cash/CashShiftModal.tsx`)**:
  - Abertura e fechamento de caixa agora s�o sincronizados automaticamente com a tabela `public.turnos_caixa` no Supabase, isolados por `empresa_id`.
- **Novo M�dulo Financeiro Completo: Contas a Pagar/Receber, DRE Cont�bil Completa & DFC (`src/services/financeService.ts`, `src/components/FinanceSection.tsx`)**:
  - Cadastro de entradas e sa�das (Despesas Fixas, Investimentos e Financiamentos/S�cios) com status Pago/Pendente, alerta de contas vencidas e sincroniza��o na tabela `public.lancamentos_financeiros`.
  - **DRE Cont�bil Completa**: Receita Bruta PDV + Outras Receitas - Taxas - CMV/CPV - Despesas Fixas por categoria = Lucro L�quido Real.
  - **DFC (M�todo Direto)**: Fluxo de Atividades Operacionais, Investimentos e Financiamentos + Fundo de Troco do Caixa Aberto = Saldo Projetado em Caixa.
  - Criada migra��o SQL `supabase/migrations/20261129_financeiro_e_turnos_caixa.sql`.
- Vers�o `v3.8.0` (Build `2026112901`, Android `versionCode 70`).

---
## [3.7.5] - 2026-11-28

### Corrigido (Isolamento Total do Motor PereiraLabs IA)
- **`src/lib/aiEngine.ts` & `src/components/AiIntelligenceSection.tsx`**:
  - Removidos os dados fixos (*hardcoded*) da Roze que ainda apareciam na aba **PereiraLabs IA** para empresas rec�m-criadas:
    - **M�dulo IA #4 (Engenharia de Compras)**: eliminada a lista fixa de 5 insumos somando `R$ 398,64/m�s` (Nutella, Creme de Leite, Leite Condensado, Ovomaltine, Doce de Leite Itamb�); agora calcula oportunidades reais a partir das pesquisas de pre�o e cota��es da empresa ativa.
    - **M�dulo IA #6 (Combos Inteligentes & WhatsApp)**: eliminados os fallbacks fixos de sabores da Roze e o t�tulo `"GELADINHOS GOURMET DA ROZE"`; agora gera combos apenas com os produtos reais da empresa ativa (exibindo estado vazio limpo quando h� menos de 2 produtos) e utiliza o nome da empresa ativa nos textos de WhatsApp.
    - **Resumo Executivo & Sobras de Despensa**: removida a mensagem fixa de sobras (*Leite Ninho, Ovomaltine, Cacau 50%, Morango*) e corrigido o bug `"undefined lidera com undefined un. vendidas"` quando ainda n�o h� vendas.
    - **Consultor Gemini (`askPereiraLabsAI`)**: contexto do sistema agora � montado dinamicamente com o nome, nicho e cat�logo real da empresa ativa.
- Vers�o `v3.7.5` (Build `2026112802`, Android `versionCode 69`).

---
## [3.7.4] - 2026-11-28

### Corrigido (Limpeza total sem res�duos)
- **`src/services/purgeService.ts` (novo)**: `purgeCompanyEverywhere()` apaga na nuvem (produtos, estoque, fichas, vendas/itens, listas de compras, cota��es, estabelecimentos, notas fiscais, clientes e, opcionalmente, a empresa) e remove todas as chaves locais da empresa.
- **`wipeCompanyData`** (Zerar Tudo) agora limpa nuvem + aparelho; antes limpava s� o aparelho e o celular baixava tudo de volta.
- **Exclus�o definitiva no Painel Master** agora remove a empresa e seus dados do Supabase.
- Removidos os dados de exemplo autom�ticos da matriz (sabores, cota��es, estabelecimentos, notas, lista de compras e mat�rias-primas).
- Vers�o `v3.7.4` (Build `2026112801`, Android `versionCode 68`).

---
## [3.7.3] - 2026-11-26

### Corrigido & Aprimorado (Isolamento Estrito Multi-Empresa / Multi-Tenant)
- **Isolamento Estrito de Listas de Compras (`src/services/shoppingListService.ts` & `src/components/ShoppingListSection.tsx`)**:
  - Substituída a chave única global de `localStorage` por chaves escopadas por `empresa_id` (`getShoppingListsStorageKey(companyId)`).
  - A lista padrão *"Lista de Compras da Semana — Produção Roze"* agora é inicializada exclusivamente para a empresa `emp-roze-gourmet`; novas empresas iniciam com lista limpa (`[]`).
  - `syncShoppingListsWithSupabase`, `saveShoppingLists`, `addOrUpdateShoppingList` e `deleteShoppingList` agora filtram estritamente por `empresa_id` tanto para a matriz (`empresa_id.eq.emp-roze-gourmet,empresa_id.is.null`) quanto para todas as demais empresas (`empresa_id.eq.<id>`), impedindo que listas de uma empresa sejam baixadas ou enviadas para outra.
- **Isolamento Estrito de Estabelecimentos, Pesquisas de Preços e Compras/Notas Fiscais (`src/services/marketSurveyService.ts` & `src/components/LocalMarketAndInvoicesSection.tsx`)**:
  - Corrigida a ausência de filtro `.or("empresa_id.eq.emp-roze-gourmet,empresa_id.is.null")` em `syncMarketSurveyWithSupabase` quando a empresa ativa era `emp-roze-gourmet` (que antes buscava estabelecimentos e cotações de todas as empresas do banco, como *"Hipermercado rede ABC"* de `emp-mvlbu3ia-59lb`).
  - Adicionada filtragem em memória por `r.empresa_id` e filtro `.eq("empresa_id", currentId)` nas exclusões (`deleteEstabelecimento`, `deletePesquisaPreco`, `deleteCompraNotaFiscal`).
  - `LocalMarketAndInvoicesSection` agora recebe `empresaId` e recarrega instantaneamente estabelecimentos, pesquisas, notas fiscais e listas de compras ao alternar de empresa.
- **Isolamento de Auditoria de Estoque, Matérias-Primas e Destinatários (`src/services/auditService.ts` & `src/components/StockAuditSection.tsx`)**:
  - Escopadas as chaves de `localStorage` (`getAuditStorageKey`, `getRecipientsStorageKey`, `getMateriaPrimaStorageKey`) por `empresa_id`.
  - O catálogo padrão `DEFAULT_MATERIA_PRIMA` (insumos da Roze) agora é carregado apenas para `emp-roze-gourmet`; demais empresas iniciam com catálogo de matérias-primas limpo.
- **Isolamento de Fichas Técnicas, Caldas Artesanais e Sobras de Estoque (`src/components/TechnicalSheetAndDreSection.tsx`)**:
  - Os painéis *"Caldas & Geleias Artesanais (Base p/ Mesclar)"* e *"Desembolso Inicial no Caixa x Sobras em Estoque"* agora são exibidos exclusivamente quando `isRozeCompany === true` (`emp-roze-gourmet`).
  - Ao trocar de empresa ativa, qualquer rascunho de ficha técnica em edição (`isEditing`, `draftFicha`, `draftPrecoVenda`, `draftProductName`) é imediatamente descartado e reinicializado com os produtos da nova empresa.
- **Invalidação Imediata de Estado em Memória, Proteção contra Condição de Corrida e Escopo de Operações (`src/App.tsx` & `src/services/dataService.ts`)**:
  - Ao alternar de empresa ativa ou encerrar sessão (`handleLogout`), o `snapshot` em memória, o `selectedProductId`, a taxa do iFood (`getIfoodFeeStorageKey`) e o turno de caixa (`currentShift`) são substituídos instantaneamente antes da conclusão do fetch assíncrono, com proteção contra *race condition* caso o usuário alterne rapidamente entre empresas.
  - Adicionadas chaves de remontagem (`key={activeCompany.id}`) e prop `empresaId={activeCompany.id}` em todas as seções e modais operacionais.
  - `resetToCleanSlate` em `src/services/dataService.ts` agora zera vendas e estoques estritamente da empresa ativa (`companyId`), preservando intactos os dados das demais empresas no Supabase.
  - Atualizado o rodapé dinâmico para refletir o nome e nicho da empresa ativa mantendo a assinatura institucional **PereiraLabs - Divisão de Tecnologia e IA | Louzada & Pereira - Soluções Digitais**.
  - Criada migração SQL `supabase/migrations/20261126_strict_multi_tenant_isolation.sql` garantindo `empresa_id` e índices em todas as tabelas.
- Versão `v3.7.3` (Build `2026112601`, Android `versionCode 67`).

---

## [3.7.2] - 2026-11-24

### Corrigido & Aprimorado (Sincronização Crítica Multi-Dispositivos)
- **Correção da Falha de Leitura do Supabase para Novas Empresas (`vendas.empresa_id` - Erro `42703`)**:
  - Anteriormente, ao consultar dados de qualquer empresa diferente da matriz (`activeCompId !== "emp-roze-gourmet"`), a função `fetchDashboardData` executava `vendasQuery.eq("empresa_id", activeCompId)`. Como a tabela `vendas` no Supabase não possuía a coluna `empresa_id`, o PostgreSQL retornava erro `42703` e o bloco `if (!produtosRes.error && !vendasRes.error ...)` descartava toda a resposta do Supabase (inclusive os produtos já salvos na nuvem!), forçando cada aparelho a exibir apenas o seu próprio `localStorage` local.
  - Agora `fetchDashboardData` processa `produtos`, `estoque_lotes` e `fichas_tecnicas` de forma independente, faz fallback automático na tabela `vendas` caso a coluna `empresa_id` não exista (isolando as vendas pelos itens do catálogo da empresa) e mantém `source: "supabase"` ("Nuvem Ativa") em 100% das empresas e dispositivos.
- **Isolamento Estrito de Produtos na Empresa Matriz**:
  - A consulta da matriz (`emp-roze-gourmet`) agora filtra estritamente por `empresa_id.eq.emp-roze-gourmet,empresa_id.is.null`, impedindo que produtos de outras empresas apareçam misturados.
- **Sincronização Automática de Produtos Iniciais e Todas as Empresas Locais**:
  - `seedCompanyInitialProducts` agora envia imediatamente os produtos iniciais de novas empresas para o Supabase.
  - Adicionada `syncAllCompaniesLocalProductsToSupabase()` na inicialização do app para enviar à nuvem quaisquer produtos ou saldos de estoque que tenham ficado retidos localmente em qualquer um dos dispositivos.
- **Supabase Realtime para `produtos` e `fichas_tecnicas` + Sincronização no PDV**:
  - Adicionados listeners Realtime para `produtos` e `fichas_tecnicas`.
  - Ao abrir o PDV (`PointOfSaleModal`), o catálogo é sincronizado automaticamente com a nuvem e conta com botão `[🔄 Sincronizar]` no topo e na tela de catálogo vazio.
- **Seletor de Empresa na Tela de Login (`AuthScreen`) e no Cabeçalho (`Header`)**:
  - Tanto o login de Administrador quanto o login por **PIN do Caixa** agora exibem o seletor da Empresa/Unidade sincronizado com o Supabase e vinculam o caixa à empresa selecionada.
- Versão `v3.7.2` (Build `2026112401`, Android `versionCode 66`).

---

## [3.7.1] - 2026-11-06

### Adicionado & Aprimorado
- **Sincronização em Nuvem Supabase de Passageiros & Clientes Fidelidade (CRM)**:
  - Criação da tabela multi-tenant `clientes_fidelidade` no Supabase com chave única `(empresa_id, telefone)`.
  - Persistência bidirecional contínua entre PWA, aplicativo Android nativo (Google Play Store) e Desktop.
  - Sincronização automática em segundo plano ao abrir o aplicativo ou trocar de empresa ativa.
  - Botão manual `[Sincronizar Nuvem 🔄]` na tela de Passageiros / Fidelidade com feedback visual em tempo real.
  - Isolamento estrito de Multi-Tenancy preservado em todas as operações de leitura, escrita, atualização e exclusão (LGPD).
- Versão `v3.7.1` (Build `2026110601`, Android `versionCode 65`).

---

## [3.7.0] - 2026-11-06

### Adicionado & Aprimorado
- **Levantamento Rápido de Preços & Cotação em Campo**:
  - Modal ergonômico e mobile-first para levantamento ágil de preços nos corredores do supermercado com rolagem interna (`max-h-[92vh] flex flex-col overflow-hidden`).
  - Inputs otimizados: Preço Varejo destacado, Preço Atacado + Qtd Mínima, Quantidade a Comprar, Embalagem (tamanho/unidade), Estabelecimento e Validade da Oferta.
  - Botões fixos e visíveis mesmo com o teclado virtual aberto no Android nativo e PWA: `[Salvar Preço]` e `[Salvar & Bipar Próximo 📷]`, permitindo bipar em sequência contínua sem perder tempo.
- **Bipagem Inteligente de Código de Barras (GTIN) & Ordem de Cima para Baixo**:
  - Todo produto escaneado com o leitor de código de barras ou adicionado na busca inteligente é imediatamente posicionado no **topo da lista** (index 0).
- **Detecção Inteligente de Itens Já Cadastrados na Lista**:
  - Se o item escaneado já está na lista mas ainda não possui preço cotado: abre direto o formulário de levantamento rápido para preenchimento.
  - Se o item escaneado já possui preço preenchido: exibe prompt inteligente com três opções claras:
    1. `[Manter Dados]`: Preserva as informações atuais sem alteração.
    2. `[✏️ Editar Preço]`: Abre imediatamente o modal de levantamento rápido para atualizar o preço do item.
    3. `[+1 Adicionar Unidade]`: Incrementa a quantidade necessária do item em 1 unidade.
- **Botão Ágil `[⚡ Cotar / Preço]`**:
  - Adicionado botão de atalho rápido direto nos cards e linhas da tabela da lista de compras para abrir a cotação rápida a qualquer momento.
- **Correção de Overflow de Tela no Android Nativo**:
  - Todos os modais de cotação de preços, cadastro de estabelecimentos, importação de planilhas/JSON e token RSC Sistemas agora contam com altura máxima responsiva (`max-h-[92vh]`), cabeçalho e rodapé fixos e corpo rolável, eliminando o problema de botões empurrados para fora da tela.
- Versão `v3.7.0` (Build `2026110503`, Android `versionCode 64`).

---

## [3.6.9] - 2026-11-05

### Segurança & Interface
- **Restrição de Criação de Produtos no PDV por Papel (Role-Based Access Control)**:
  - O botão `+ Novo Produto` e o card de criação em catálogo vazio no PDV agora só aparecem para usuários com papel de **Administrador Master** ou **Administrador da Empresa**.
  - Vendedores e operadores que acessam via PIN do Caixa (`operador_caixa`) não visualizam nem acessam a opção de adicionar ou alterar portfólio no PDV.
- **Privacidade da Margem de Lucro no Fechamento do PDV**:
  - Para o vendedor / operador de caixa, a informação de Lucro (`(Lucro: +R$ ...)`) foi completamente removida da tela de fechamento para evitar exposição perante o cliente.
  - Para o Administrador, o lucro agora vem **ocultado por padrão** com visual discreto (`(Lucro: ••••)`) e botão interativo com ícone de olho (`Eye` / `EyeOff`), persistindo a preferência localmente.
- **Cabeçalho Temático Ilustrado da Estação da Rô (Idêntico ao Brasão e Locomotiva Histórica)**:
  - Integração do banner oficial vintage com a locomotiva a vapor histórica, tipografia artística *"ESTAÇÃO DA RÔ - Confeitaria Gelada & Sobremesas Artesanais"* e o Brasão Oficial de Jaú (1853).
  - Renderizado no PDF do Cupom 80mm com alta nitidez através de asset vetorial/base64 embutido.
  - Renderizado na visualização digital do bilhete (PWA/Navegador/Desktop) e no comprovante térmico para impressão.
  - Atualizado o cabeçalho textual/WhatsApp com trilhos duplos e alusão a Jaú - São Paulo.
- Versão `v3.6.9` (Build `2026110502`, Android `versionCode 63`).

---

## [3.6.8] - 2026-11-05

### Adicionado & Aprimorado
- **Sincronização em Nuvem (Supabase) do Módulo "Pesquisa de Mercados & Preços Pagos Reais"**:
  - Implementada sincronização bidirecional em tempo real entre todos os dispositivos (celulares, tablets e computadores) para:
    - **Estabelecimentos Cadastrados** (`estabelecimentos_pesquisa`): Supermercados, atacarejos e distribuidoras.
    - **Cotações & Pesquisas de Preços** (`pesquisas_precos`): Histórico de preços, validades de ofertas e comparativos por kg/litro.
    - **Compras e Notas Fiscais Reais** (`compras_notas_fiscais`): Compras comprovadas via NFC-e, QR Code, XML e cupom fiscal.
    - **Listas de Compras** (`listas_compras`): Listas de abastecimento e checagem de carrinho compartilhadas.
  - **Botão de Sincronização & Indicador em Tempo Real**: Adicionado botão de atualização e status de sincronização no cabeçalho do módulo.
  - **Sincronização ao Trocar de Janela**: Atualização automática dos preços assim que o app ganha foco.
  - **Migração SQL Supabase Criada**: `supabase/migrations/20261105_pesquisas_mercado_sync.sql` com RLS e políticas de acesso ativas.
  - Versão `v3.6.8` (Build `2026110501`, Android `versionCode 62`).

---

## [3.6.7] - 2026-11-04

### Adicionado & Aprimorado
- **Novo Módulo de CRM & Fidelidade Multi-Tenant (`CustomersCrmView`)**:
  - Painel de gestão de clientes com **isolamento estrito multi-tenant** (cada empresa só vê sua base de clientes).
  - **Adaptação Dinâmica ao Estilo da Empresa**:
    - **Estação da Rô (Temático Estrada Real)**: exibe *"Passageiros & Passaporte da Estrada Real"*, com termos ferroviários (*Passageiros*, *Paradas Carimbadas*, *Viagem Doce Grátis*).
    - **Outras Empresas (Comercial Padrão)**: exibe *"Clientes & Programa de Fidelidade (CRM)"*, com termos universais (*Clientes*, *Pontos de Fidelidade*, *Recompensa Grátis*).
  - **Passaporte Visual Interativo**: Grid de 10 carimbos por cliente, indicando selos acumulados, ciclos completos e recompensas ativas.
  - **Filtros Rápidos de Conversão**:
    - *⭐ Quase Ganhando (7 a 9 selos)*: para campanhas de incentivo imediato.
    - *🎁 Com Cortesia Disponível (10 selos)*: para avisar sobre resgate de brindes.
    - *💤 Passageiros Sumidos (+20 dias)*: para reengajamento de clientes inativos.
    - *🏆 Mais Frequentes (VIPs)*: top compradores e ranking de sabores favoritos.
  - **Disparo no WhatsApp em 1 Clique**: Gerador de mensagens com nome do cliente, saldo de selos e sabor preferido direto no WhatsApp.
  - **Edição e Exclusão LGPD**: Permite atualizar endereço de entrega ou excluir dados permanentemente mediante solicitação.
- Versão `v3.6.7` (Build `2026110407`, Android `versionCode 61`).

---

## [3.6.6] - 2026-11-04

### Adicionado & Aprimorado
- **Modalidade de Entrega no PDV ("NA ESTAÇÃO" vs "DELIVERY")**:
  - Seleção visual rápida no ponto de venda para definir se o pedido é para consumo/retirada local ("NA ESTAÇÃO") ou entrega em domicílio ("DELIVERY").
  - Quando "DELIVERY" é selecionado, exibe seletor de logística (Delivery Próprio, iFood, AiQFome, WhatsApp Delivery) e campo de "Endereço de Entrega".
- **Roteamento Ferroviário Dinâmico no Bilhete de Embarque**:
  - **Linha**: `[Linha Origem Matriz] x [Cidade PDV]` (ex: `Conselheiro Lafaiete - MG x Jaú - SP`).
  - **Origem**: Cidade cadastrada da unidade/PDV.
  - **Parada**: Nome da estação/unidade (ex: `Estação da Rô`).
  - **Próxima Parada**: Endereço do cliente preenchido no PDV (se Delivery) ou "Retirada na Estação" (se Na Estação).
- **Seletor de Modelo de Cupom nas Configurações da Empresa**:
  - Opção entre **Bilhete de Embarque Temático** (estilo ferrovia Estrada Real com 10 carimbos de passaporte) e **Comprovante Comercial Padrão** (recibo não-fiscal limpo universal para qualquer ramo/filial).
- **Cadastro de Plataformas Delivery nas Configurações**:
  - A empresa pode customizar sua lista de canais de entrega ("Delivery Próprio, iFood, AiQFome, WhatsApp Delivery").
- **Conformidade com a LGPD & CRM de Endereço**:
  - Opção de venda anônima / rápida no PDV: o operador pode desmarcar a identificação para respeitar a decisão do cliente de não fornecer dados pessoais.
  - Quando identificado, o endereço de entrega é salvo e vinculado ao cliente para preenchimento automático nas próximas compras.
- **Script SQL de Migração Supabase**:
  - `supabase/migrations/20261104_pos_delivery_and_receipt_styles.sql` adicionando `tipo_entrega`, `plataforma_delivery`, `endereco_entrega`, `linha_rota` na tabela `vendas`, e `plataformas_delivery` e `cupom_config` na tabela `empresas`.
- Versão `v3.6.6` (Build `2026110406`, Android `versionCode 60`).

---

## [3.6.5] - 2026-11-04

### Corrigido & Aprimorado
- **Auto-Sincronização de Produtos com o Supabase (`syncPendingLocalProductsToSupabase`)**: produtos criados pelo usuário no app que constavam apenas no armazenamento local do navegador agora são reconciliados e enviados automaticamente ao Supabase no carregamento do painel.
- **Correção no `createNewProduct`**: inclusão do identificador de chave primária (`id`) e campos completos (categoria, unidade, GTIN, preço iFood) no payload de gravação do Supabase, prevenindo erro de restrição NOT NULL na chave primária da tabela de produtos.
- **Migração SQL para Permissões RLS de Produtos**: criado `20261104_produtos_sync_and_permissions.sql` adicionando colunas necessárias e políticas de acesso anônimo para as tabelas `produtos` e `estoque_lotes`.
- Versão `v3.6.5` (Build `2026110405`, Android `versionCode 59`).

---

## [3.6.4] - 2026-11-04

### Adicionado
- **Sincronização do Cupom com o Supabase**: nova coluna `empresas.cupom_config` (jsonb) com a migração `20261104_empresas_cupom_config.sql`. A configuração é enviada ao salvar e lida na sincronização; se a coluna ainda não existir, o app reenvia sem ela e mantém tudo funcionando.
- Versão `v3.6.4` (Build `2026110404`, Android `versionCode 58`).

---

## [3.6.3] - 2026-11-04

### Adicionado & Corrigido
- **Cupom / Bilhete de Embarque configurável por empresa**: novos campos em Configurações > Dados da Empresa (`cupomConfig`): **Origem**, **Parada** (nome + cidade cadastrada), **Próxima Parada** (padrão *Casa do Cliente* ou cidade atual) e **Destino**. Nome e slogan do cupom passam a vir dos dados da empresa.
- Aplicado ao PDF 80mm, texto/WhatsApp, impressão térmica e tela do cliente; links permanentes carregam um snapshot dos textos.
- **PIX** sempre em maiúsculas no cupom.
- **Número do bilhete** corrigido para o formato legível `AAMMDD-XXXX` (antes exibia fragmentos do ID, ex.: `#4-0042`).
- Versão `v3.6.3` (Build `2026110403`, Android `versionCode 57`).

---

## [3.6.2] - 2026-11-04

### Corrigido & Aprimorado
- **Tempo de Preparo na Ficha Técnica**: o campo `tempo_preparo_min` do Supabase agora é exibido e editável (minutos) no card Padronização e salvo junto com a ficha.
- **Fidelidade dos Custos ao Banco de Dados**: a leitura de `fichas_tecnicas` (`dataService`) usa o novo helper `numOr`, preservando valores `0` legítimos (embalagem, operacional, rendimento, preço iFood) em vez de aplicar valores padrão.
- Versão `v3.6.2` (Build `2026110402`, Android `versionCode 56`).

---

## [3.6.1] - 2026-11-04

### Corrigido & Aprimorado
- **Blindagem e Estabilização da Edição da Ficha Técnica & DRE (`TechnicalSheetAndDreSection`)**:
  - **Proteção contra Ghost-Clicks & Toques Móveis Involuntários**: Adicionada trava de segurança com debounce temporal de 650ms (`editGuardRef`) ao entrar no modo de edição. Cliques residuais gerados pela transição de toque móvel não fecham mais o formulário.
  - **Ergonomia e Prevenção de Toques Concorrentes**: O botão **"💾 Salvar Ficha"** foi movido para o topo e estilizado em verde esmeralda vibrante, enquanto o botão **"Cancelar"** foi colocado em posição secundária com espaçamento seguro, eliminando colisão de coordenadas de toque no mobile.
  - **Trava de Proteção contra Perda de Edição**: Diálogo de confirmação antes de trocar de sabor/produto na barra superior quando houver modificações pendentes não salvas.
  - **Pílulas de Produto Isoladas**: Tocar na pílula do produto atualmente ativo não reseta nem fecha o modo de edição.
- **Detecção Inteligente de Teclado no Celular (`AppBottomNav`)**:
  - Escuta ativa de eventos `focusin` e `focusout` em campos de texto, números e seletores (`input`, `textarea`, `select`), ocultando dinamicamente a barra de navegação inferior flutuante enquanto o teclado virtual estiver aberto, liberando espaço na tela e prevenindo toques acidentais nos botões de navegação.
- **Persistência Híbrida e Resiliente de Fichas Técnicas & DRE (`dataService`)**:
  - Implementado fallback local inteligente para gravação e leitura de fichas técnicas (`localStorage`), garantindo que receitas e DRE sejam salvos e consultados mesmo que a tabela `fichas_tecnicas` ainda não tenha sido criada no Supabase ou haja falha de conexão.
  - Sincronização automática com a tabela Supabase `public.fichas_tecnicas` (com migração SQL fornecida em `supabase/migrations/20261103_fichas_tecnicas_and_dre.sql`).
  - Normalização universal de IDs de produto via `String(id)` para evitar descompasso entre identificadores numéricos e textuais.
- **Sanitização Financeira e Margens iFood (`utils.ts`, `analytics.ts`)**:
  - Tratamento defensivo em `formatCurrency` e `formatNumber` contra `NaN` e valores não finitos.
  - Blindagem de cálculo de markup iFood em `calculateDynamicIfoodPrice` com retorno seguro.
- **Pausa de Polling em Segundo Plano (`App.tsx`)**:
  - A sincronização periódica automática em segundo plano é suspensa temporariamente enquanto o usuário estiver navegando ou editando na seção de Fichas Técnicas (`fichas`), prevenindo recarregamentos intempestivos da interface.
- **Atualização de Versão e OTA (Over-The-Air)**:
  - Versão atualizada para `v3.6.1` (Build `2026110401`, Android `versionCode 55`).

---

## [3.5.9] - 2026-11-02

### Adicionado & Aprimorado
- **Cadastro Completo de Produtos, Portfólio & PDV (`CreateProductModal`)**:
  - Criação do modal dedicado `CreateProductModal` com suporte a nome do produto, preço de venda, custo estimado, estoque inicial, código GTIN/EAN com leitor Google ML Kit, categoria e unidade de venda (`un`, `fatia`, `pote`, `kg`).
  - Botão de acesso direto `+ Novo Produto` disponível tanto na Ficha Técnica quanto na Frente de Caixa (PDV), permitindo cadastrar e vender imediatamente no caixa sem sair da tela.
  - Correção na persistência híbrida de dados: produtos cadastrados localmente agora são mesclados com a nuvem Supabase em `fetchDashboardData()`, impedindo que produtos novos sejam sobrescritos ou apagados em ciclos de sincronização.
- **Geração Automática de Ficha Técnica e Ingredientes**:
  - Ao salvar um novo produto, a receita é inicializada automaticamente com insumos editáveis, rendimento e modo de preparo padronizado, selecionando o novo produto e navegando diretamente para a aba de Ficha Técnica.
- **Personalização de Unidades e Filiais Operacionais (SaaS Nacional)**:
  - Adicionados campos editáveis para **Nome / Título da Unidade** (ex: "Matriz", "Filial 1", "Loja 2", "Centro de Distribuição"), **Cidade & UF**, **Tipo de Operação** e **CEP** em `CompanySettingsModal`.
  - Visualização dinâmica das filiais em `LocalMarketAndInvoicesSection`, permitindo alterar a identidade de cada filial sem textos fixos de cidades ou nomes específicos da Roze.
- **Painel de Configurações da Empresa & Gateway Pix (Navegação em 7 Abas)**:
  - Resolução do corte visual de abas além de "Dados da Empresa": ampliação do modal para `max-w-4xl lg:max-w-5xl`, permitindo exibição completa lado a lado em desktops.
  - Implementação de navegação horizontal com setas responsivas (`ChevronLeft` / `ChevronRight`) em resoluções menores e celulares.
  - Suporte a rolagem horizontal via roda do mouse (`wheel`) e auto-centralização suave (`scrollIntoView`) ao selecionar qualquer uma das 7 abas.

---

## [3.5.8] - 2026-11-01

### Adicionado & Aprimorado
- **Inputs de Moeda e Valores Numéricos com Separador do País (`LocaleCurrencyInput` & `LocaleNumberInput`)**:
  - Todos os campos de entrada de valores monetários e numéricos agora utilizam automaticamente o separador decimal e de milhar definido na configuração de moeda/país do sistema (`BRAND_CONFIG.locale` / `BRAND_CONFIG.currency` — vírgula `,` para `pt-BR` / `BRL`).
- **Edição e Exclusão Livre pelo Teclado (Incluindo Preenchimento por QR Code / Scanner / Auto-fill)**:
  - Campos preenchidos pelo usuário ou automaticamente pelo aplicativo (leitor de QR Code de Nota Fiscal, leitor de código de barras ou catálogo RSC Sistemas) permitem apagar totalmente os dígitos com `Backspace`/`Delete` e digitar novos valores sem travar em `0` ou `1`.
  - Mantida a proteção somente-leitura exclusivamente nas visualizações de **Histórico & Inflação** e **Preços Pagos (NF / Cupom)**.
- **Leitura de Código de Barras nas Cotações com Google ML Kit Padrão**:
  - Unificação do ciclo de vida do scanner em `BarcodeScannerModal` priorizando sempre o **Google ML Kit** (via `@capacitor-mlkit/barcode-scanning` no Android/iOS com verificação e instalação automática do módulo Google Play Services, e `BarcodeDetector` nativo na Web/PWA), recorrendo ao modo de compatibilidade por software apenas quando houver restrição real de hardware.

---

## [3.5.7] - 2026-10-30

### Adicionado & Governança de Catálogo
- **Proteção de Dados Oficiais (RSC Sistemas & Banco de Dados PereiraLabs)**:
  - Produtos retornados pela busca de código de barras (RSC Sistemas API v3) ou pelo banco de dados oficial (`IngredientSearchInput`) agora têm seus campos cadastrais (**Nome do Produto**, **Marca**, **GTIN/EAN** e **Embalagem / Tamanho**) bloqueados (`🔒 Oficial RSC Sistemas`) contra edição direta pelo usuário, mantendo editáveis apenas a quantidade de compra e os preços de varejo/atacado.
- **Solicitação de Edição com Aprovação Exclusiva da PereiraLabs**:
  - Caso o usuário encontre dados divergentes na embalagem física, ele pode clicar em **"Dados divergentes? Solicitar edição"**, enviando a correção sugerida e o motivo da divergência.
  - A aprovação é **exclusiva da PereiraLabs** através da nova aba **"Aprovação de Produtos RSC"** no Painel Master da PereiraLabs (`PereiraLabsMasterModal`), atualizando automaticamente o catálogo oficial e as listas/cotações vinculadas assim que aprovada.

---

## [3.5.6] - 2026-10-30

### Adicionado & Corrigido
- **Fechamento Persistente da Notificação de Nova Versão (PWA & Android)**:
  - Quando o banner de nova versão aparece na tela inicial, o usuário pode fechá-lo livremente pelo botão **✕ Fechar** (no canto superior direito ou nos botões de ação). A escolha é memorizada na sessão (`sessionStorage`), impedindo que a notificação volte a abrir sozinha ao alternar abas ou sincronizar em segundo plano.
  - Posicionamento ajustado com `safe-area-inset-top` para nunca colidir com a barra de status do celular.
- **Independência Total entre "Qtd. Necessária (Compra)" e "Embalagem / Tamanho"**:
  - Criação dos campos dedicados `unidade_compra` (`un`, `cx`, `pct`, `fardo`, `lata`, `pote`, `kg`, `L`) e `unidade_embalagem` (`g`, `kg`, `ml`, `L`, `un`), além de migração automática (`normalizeShoppingListItem`) das listas já salvas no navegador.
- **Correção de Atualização Android & Link Direto de Download APK**:
  - Requisições `fetch` de checagem de versão agora utilizam *Simple GET Request* sem cabeçalhos customizados que bloqueavam o CORS no WebView Android (`https://localhost`).
  - Inclusão de botão permanente **Baixar APK Android** no rodapé da aplicação e na janela **Novidades ✨**.
  - Esteira GitHub Actions (`build-apk.yml`) atualizada para ler dinamicamente a versão do `package.json` e publicar `PereiraLabs-PDV-Foods-latest.apk`.
- **Parser Financeiro CSV/Excel & Tabelas Múltiplas**:
  - Suporte simultâneo a valores decimais separados por ponto (`5.49`) ou vírgula (`5,78`), eliminando a multiplicação indevida por 100.
  - Suporte a importação de múltiplos blocos colados (Modelo Oficial + cotações de atacadistas como Mart Minas e Tenda).
- **Integração RSC Sistemas GTIN v3 & Fotos Reais de Produtos**:
  - Exibição automática de fotos reais das embalagens nos Cards e na Tabela da Lista de Compras, com fallback para Open Food Facts Brasil.
- **Lista de Compras em Cards Responsivos Mobile-First & Preços Atacado/Varejo**:
  - Layout em cards para leitura rápida em celulares e suporte completo a preço de atacado condicionado à quantidade mínima.

---

## [3.4.9] - 2026-10-29

### Adicionado & Aprimorado
- **Estúdio Culinário IA com Embalagem Real de Sacolinha**:
  - Seleção do modo de apresentação em saquinho plástico transparente tradicional (6x24cm), saquinho cortado ou taça gourmet, com prompt editável.
- **Proteção de Safe Area Mobile (Samsung Galaxy A26 / Android 15)**:
  - Ajuste completo de `viewport-fit=cover` e espaçamento inferior para evitar sobreposição com os botões de navegação do Android.
- **Módulo de Consultoria PereiraLabs**:
  - Controle de acesso restrito a consultores homologados pela PereiraLabs.

---

## [3.1.0] - 2026-10-23

### Segurança & Controle Operacional
- **Abertura Obrigatória de Caixa**: Bloqueio rigoroso de vendas para qualquer perfil (Administrador e Operador de Caixa) caso o caixa esteja fechado. Tentativas de acesso ao PDV redirecionam automaticamente para a contagem de fundo de troco inicial.
- **Fechamento de Caixa estilo Cupom Fiscal**: Relatório para envio via WhatsApp totalmente reformatado com cabeçalho oficial, divisórias duplas `===`, apuração física na gaveta (dinheiro/moedas), conferência da maquininha de cartão e balanço automático de sobra/falta.
- **Rastreamento de Origem das Vendas (Canais)**:
  - Seleção ágil no PDV do canal da venda (*Balcão Presencial, iFood Delivery, WhatsApp Encomenda, Instagram Direct, Outros Canais*).
  - Novo gráfico analítico e seletor alternável no Dashboard Gerencial (Gráfico 3: *Pagamento vs. Canal / Origem*), detalhando faturamento e volume por canal.
  - Tag de origem exibida em cada registro da tabela de últimas vendas.
- **CRM Automático do Cliente pelo WhatsApp**:
  - Telefone como identificador exclusivo (ID único) sem fricção de senhas.
  - Autocomplete inteligente no PDV ao digitar o telefone ou o nome, exibindo total de compras acumuladas e badge de cliente cadastrado.
  - Gravação automática a cada venda, atualizando ticket médio, data da última compra e ranking dos sabores favoritos do cliente.
- **Padronização da Assinatura de Desenvolvimento**:
  - Inclusão oficial do crédito formatado em todos os cupons (PDF, TXT), relatórios de caixa e rodapé:
    ```text
    Desenvolvido por:
    PereiraLabs
    Divisão de Tecnologia e IA
    Louzada & Pereira - Soluções Digitais
    ```

---

## [3.0.0] - 2026-10-22

### Adicionado & Aprimorado
- **Módulo de Turnos de Caixa (Abertura e Fechamento)**:
  - Abertura de turno com registro do operador e fundo de troco inicial detalhado (cédulas, moedas e saldo prévio na maquininha).
  - Fechamento com contagem física, conferência cega contra o saldo teórico do sistema e cálculo de diferença.
- **Pix Dinâmico Stone OpenBank com Liquidação em Tempo Real**:
  - Geração de cobranças Pix via API Stone OpenBank com QR Code dinâmico e txid exclusivo.
  - Monitoramento em tempo real via WebSocket / Realtime para baixa e liquidação imediata da venda com webhook bancário.
- **Emissão e Exportação de Cupons Não Fiscais Permanentes**:
  - Exportação em **PDF térmico profissional de 80mm** (padrão impressora não fiscal).
  - Exportação em **TXT** para envio por chat ou impressão térmica direta.
  - Exportação em **CSV** para importação em Excel, Google Sheets, Mobills, Organizze e apps de finanças.
  - Exportação em **OFX** (formato bancário universal) para softwares ERP e contábeis.
  - **Links Permanentes sem Custo de Storage**: Dados do cupom compactados e codificados na URL (Base64), permitindo que o cliente abra e baixe seu comprovante meses após a compra com custo zero de infraestrutura e hospedagem.
- **Perfil Exclusivo de Operador de Caixa**:
  - Sistema de permissões restringindo o operador à tela de vendas e operações de turno, protegendo margens, fichas técnicas e relatórios gerenciais da administração.
- **Reposição Inteligente de Estoque**:
  - Reposição em múltiplos exatos do rendimento de cada receita (ex: +8, +10, +14 un.) ou valor digitado pelo administrador com a ação renomeada para *"Acertar Estoque"*.
  - Exibição dos Top 5 sabores mais vendidos na tela do vendedor para apoio a vendas e sugestão a clientes.

---

## [2.0.0] - 2026-10-21

### Adicionado & Aprimorado
- **Auditoria de Estoque & Controle de Perdas**:
  - Registro de ajustes manuais de estoque com motivo obrigatório (*avaria de embalagem, vencimento, descarte de calda, consumo interno*).
  - Disparo de e-mails automáticos de auditoria para os sócios e administradores com dados do delta e operador responsável.
- **Scanner de Código de Barras (EAN / GTIN)**:
  - Integração nativa com a câmera do dispositivo via ZXing no navegador e `@capacitor-mlkit/barcode-scanning` no Android para escaneamento físico de insumos no mercado.
  - Integração com a base de dados pública RSC GTIN para preenchimento de nome do produto e foto.
- **Painel de Configurações White-Label em Tempo Real**:
  - Modal interativo para edição de nome da empresa, taxas da maquininha Ton, credenciais do Supabase, bases operacionais e chaves Pix diretamente no navegador.

---

## [1.9.0] - 2026-10-20

### Adicionado & Aprimorado
- **Pré-Cadastro Regional: Jaú (SP) e Três Pontas (MG)**:
  - Estabelecimentos pré-cadastrados com endereços físicos completos, canais eletrônicos oficiais (sites, e-commerce, WhatsApp) e telefones de contato:
    - **Jaú - SP**: *Jaú Serve Supermercados (Loja Centro)*, *Atacadão Jaú*, *Tenda Atacado Jaú* e *Jaú Embalagens & Confeitaria*.
    - **Três Pontas - MG**: *Mart Minas Atacado & Varejo (Sul de Minas)*, *Supermercado Moacyr (Centro)* e *Alvorada Supermercados*.
- **Novo Tipo de Estabelecimento: "Atacado e Varejo" (Atacarejos)**:
  - Inclusão do tipo oficial **"Atacado e Varejo"** no seletor de estabelecimentos, contemplando grandes atacarejos como o *Mart Minas*, *Atacadão* e *Tenda Atacado*.
- **Controle de Validade de Ofertas & Radar Histórico Anti-Inflação**:
  - Campo obrigatório **"Validade da Oferta"** em todas as cotações de preços.
  - **Bloqueio de Preços Expirados na Data Atual**: Se a validade já passou, o sistema não deixa a oferta aparecer como o preço real de hoje e impede que ela vença como o menor preço vigente.
  - **Histórico Completo & Radar de Inflação**: Ofertas expiradas são preservadas no banco para traçar a evolução histórica de preços ($\Delta\%$ inflação acumulada ao longo dos meses e anos).
  - **Inteligência de Compra ("Oportunidade de Estocar")**: Quando uma cotação vigente está $\ge 12\%$ a $15\%$ mais barata que a média histórica, o sistema aciona automaticamente o alerta: `🔥 Oportunidade de Estocar: O preço atual está X% abaixo da média histórica! Excelente momento para abastecer o estoque e blindar o lucro.`
- **Gestão Contábil de Insumos: Custo de Reposição vs. Custo Médio Ponderado (CMP)**:
  - Adicionado modal interativo e didático ao aplicar os preços pagos de cupons/notas fiscais:
    - **Opção 1 — Custo de Reposição Atual (Recomendado para Precificação)**: Aplica o valor da última compra real para garantir que o faturamento de cada geladinho cubra o valor que o supermercado cobrará amanhã para repor os insumos, evitando descapitalização.
    - **Opção 2 — Custo Médio Ponderado (CMP)**: Pondera o saldo de insumos antigos em estoque com o novo lote que acabou de entrar, diluindo custos de compras volumosas em promoção.

---

## [1.8.0] - 2026-10-20

### Adicionado & Aprimorado
- **Limpeza Completa de Dados Fictícios (100% Dados Reais)**:
  - Eliminação de todas as vendas sintéticas/aleatórias e clientes fictícios gerados para demonstração inicial.
  - As vendas agora refletem estritamente operações reais lançadas pela Rozana no Frente de Caixa (PDV).
  - Preservação integral dos 8 sabores e fichas técnicas reais de 150ml dos cadernos oficiais da confeitaria (*Doce de Leite Itambé, Ninho com Nutella, Ninho com Brigadeiro 50%, Mousse de Maracujá c/ Geleia, Delícia de Ovomaltine, Romeu e Julieta, Cheesecake Frutas Vermelhas e Ninho c/ Geleia de Morango*).
  - Banner informativo de validação: "Modo 100% Dados Reais Ativado".
- **Área Dedicada: Pesquisa de Mercados & Preços Pagos (`src/components/LocalMarketAndInvoicesSection.tsx` & `src/services/marketSurveyService.ts`)**:
  - **1. Cadastro de Estabelecimentos Comerciais Locais**:
    - Armazena Nome, Tipo (Atacado, Supermercado, Distribuidora, Empório, Internet), **Endereço Físico Completo** (Rua, Número, Bairro, Cidade, CEP) e **Endereço Eletrônico** (Site, E-commerce, Link do Google Maps ou WhatsApp oficial), além de telefones e observações de compra.
    - Pré-carregado com os principais centros de abastecimento da região de Marília / SP (DDD 14): *Atacadão Marília, Assaí Atacadista Tiradentes, Tauste Supermercados, Confiança Aquarius e Distribuidora Doce & Festa Embalagens*.
    - Modal interativo para adicionar, editar e excluir estabelecimentos.
  - **2. Pesquisa de Preços nos Mercados Locais (Cotações)**:
    - Registro de cotações pesquisadas em visitas, folhetos ou aplicativos.
    - Cálculo automático do **Preço Normalizado (R$ por Kg ou R$ por Litro)** para comparar de forma justa embalagens de tamanhos diferentes (ex: Nutella 350g vs 650g).
    - Identificação automática do **"Menor Preço Local"** com badge visual verde.
    - Filtros por insumo, marca, mercado e ofertas ativas.
  - **3. Preços Efetivamente Pagos (Histórico de Compras Reais via Cupom / NF)**:
    - Registro detalhado de compras com comprovante fiscal (chave de acesso NFC-e, XML ou cupom de foto).
    - Botão **"Atualizar Ficha Técnica"**: permite transferir o preço unitário efetivamente pago diretamente para a receita oficial, recalculando o CMV unitário e a DRE.
- **Configuração da Chave Pix Ton Oficial**:
  - Chave Ton atualizada para `+5514988183327` (BACEN E.164) em nome da titular `ROZANA HELENA MIGUEL` (Praça Marília/SP).

---

## [1.7.0] - 2026-10-20

### Adicionado & Aprimorado
- **Frente de Caixa (PDV) com Geração de QR Code Pix Ton (BR Code BACEN EMV)**:
  - Integração do gerador oficial de payload Pix EMV (`src/lib/pix.ts`) com padrão TLV e cálculo CRC16 CCITT (0xFFFF, 0x1021) dinâmico com valor em centavos.
  - Componente modal de Frente de Caixa (`src/components/PointOfSaleModal.tsx`) com fluxo em 2 etapas:
    1. Seleção de produtos/sabores, cálculo automático de quantidade, subtotal e campo opcional de nome e WhatsApp do cliente.
    2. Escolha da forma de pagamento (Pix Ton 0,99%, Dinheiro 0%, Débito 1,99%, Crédito 3,50%).
  - Exibição de QR Code oficial via `qrcode.react` para leitura presencial pelo cliente.
  - Botão com 1 clique para "Copiar Código Pix Copia e Cola" com feedback visual de confirmação na área de transferência.
  - Botão direto para "Enviar pelo WhatsApp" (`https://wa.me/55...`) com mensagem pré-formatada contendo resumo detalhado do pedido, valor total e chave Pix Copia e Cola para pagamento à distância.
  - Calculadora de troco inteligente para pagamento em dinheiro com botões rápidos de cédulas (R$ 10, R$ 20, R$ 50, R$ 100).
  - Dedução automática e imediata das unidades vendidas no estoque de lotes prontos.
- **Integração Relacional Supabase / PostgreSQL (`supabase/migrations/20261020_initial_schema.sql`)**:
  - Script DDL completo criando tabelas relacionais com chaves primárias UUID e integridade referencial:
    - `insumos`: catálogo de ingredientes, embalagens e custos unitários.
    - `produtos`: catálogo de sabores com preço de venda e rendimento da receita.
    - `ficha_tecnica`: relação N:N entre produtos e insumos com quantidades exatas.
    - `taxas_pagamento`: taxas por meio de pagamento (Ton Pix 0.99%, Ton Débito 1.99%, Ton Crédito 3.50%, Dinheiro 0.00%).
    - `vendas`: registro de pedidos com `cliente_nome`, `cliente_telefone`, `forma_pagamento`, `valor_total` e `status`.
    - `itens_venda`: itens de cada venda com quantidade e preço praticado.
    - `estoque_lotes`: controle de saldo disponível por sabor.
- **Gráficos e KPIs da Visão Geral de Vendas (`src/components/ChartsSection.tsx`)**:
  - Inclusão do **Gráfico 5: Margem de Lucro % por Sabor** com gráfico de barras horizontais Recharts e alternância de visualização de métricas detalhadas.
  - Botão de contato rápido por WhatsApp adicionado à tabela de "Últimas Vendas Realizadas" para pós-venda e comprovante imediato.
- **Paleta de Cores Confeitaria Gourmet Executiva (Berry Rose & Soft Peach)**:
  - Harmonização sutil de tons confeitaria sofisticados (Framboesa/Bordeaux `hsl(346, 77%, 46%)`, pêssego suave `hsl(25, 75%, 96%)` e toques em ouro âmbar) em sintonia com a identidade visual refinada de doceria gourmet.
  - Preservação da clareza contábil, gráficos Shadcn e suporte completo a temas Claro e Escuro (*Dark Mode*).

---

## [1.6.0] - 2026-10-19

### Adicionado & Aprimorado
- **Paleta de Cores Executiva & Limpa (Slate/Indigo) — Foco em Clareza Financeira**:
  - Substituição da paleta anterior com tons quentes/rosados dispersos por uma identidade visual sóbria, executiva e profissional baseada em tons neutros de **Slate** (cinza grafite e off-white) com acentos em **Indigo / Azul Corporativo** (`#2563eb`), verde esmeralda para lucro (`#10b981`) e cinza ardósia para custos (`#64748b`).
  - Remoção de gradientes multicoloridos e ruído visual nos cards e banners da IA, garantindo máxima legibilidade de relatórios contábeis tanto no tema Claro quanto no tema Escuro (*Dark Mode*).
- **Importador e Atualizador de Preços de Insumos do Supermercado (`src/services/quotationService.ts` & `src/components/InvoicePriceUpdaterModal.tsx`)**:
  - **Consulta por Chave de Acesso da NFC-e (44 dígitos) ou QR Code**: Permite consultar notas fiscais eletrônicas de consumidor com 1 clique ou testar com notas pré-carregadas (Atacadão / Supermercados BH).
  - **Upload de Arquivo XML da NF-e / NFC-e**: Processamento no cliente de XMLs SEFAZ com extração automática de produto (`xProd`), quantidade (`qCom`), valor unitário (`vUnCom`) e valor total (`vProd`).
  - **Foto do Cupom Fiscal Impresso**: Reconhecimento inteligente de itens a partir de fotos tiradas pela câmera do celular ou upload de imagem.
  - **Copiar & Colar / CSV**: Importação direta de texto colado de mensagens ou planilhas.
  - **Tabela de Conciliação e Ajuste de Vínculos**: Exibe o produto da nota lado a lado com o insumo correspondente do catálogo, comparando o preço anterior e novo com indicador percentual ($\Delta$).
  - **Recálculo Automático das Fichas Técnicas**: Ao aplicar a nota fiscal, os custos dos insumos são gravados no catálogo e todas as 8 receitas de 150ml têm seus custos unitários, DRE e Lista de Compras recalculados instantaneamente!

---

## [1.5.0] - 2026-10-19

### Adicionado
- **Central de Inteligência, Produção & Engenharia de Cardápio — PereiraLabs IA (`src/lib/aiEngine.ts` & `src/components/AiIntelligenceSection.tsx`)**:
  1. **Módulo IA #1 — Plano Inteligente de Produção ("O que produzir hoje?")**: Cruza o giro diário dos últimos 7 dias com o estoque disponível e o rendimento exato de cada receita (8, 9, 10, 12 ou 14 un. de 150ml), classificando a urgência anti-ruptura e permitindo somar o lote produzido ao estoque com 1 clique (`+Lote no Estoque`).
  2. **Módulo IA #2 — Lista de Compras Automática com Aproveitamento de Sobras**: Soma os ingredientes necessários para a fornada do dia e desconta automaticamente as sobras já disponíveis na despensa (*Leite Ninho 330g*, *Ovomaltine 540g*, *Chocolate 50% 960g*, *Nutella 120g*, *Morango 520g*), exibindo a economia real em R$.
  3. **Módulo IA #3 — Matriz BCG de Engenharia de Cardápio**: Classifica os 8 sabores em ⭐ *Estrela do Cardápio*, 🐄 *Gerador de Caixa*, 💎 *Joia Oculta (Alta Margem)* e 🔍 *Em Observação*, com ação tática recomendada para cada sabor.
  4. **Módulo IA #4 — Radar de Otimização de Custos e Marcas (54 Cotações)**: Compara o custo por grama (Varejo vs. Atacado) identificando oportunidades reais como *Nutella 650g Atacado (-38,4%/g)*, *Creme de Leite Atacado (-39,1%/g)* e *Leite Condensado Atacado (-32,5%/g)*.
  5. **Módulo IA #5 — Simulador Interativo de Meta Financeira Mensal**: Calcula quantos geladinhos por dia, por semana e quantos lotes de 69 unidades são necessários para atingir a meta de lucro líquido escolhida (ex: R$ 3.500,00/mês) tanto na venda Local quanto no iFood.
  6. **Módulo IA #6 — Gerador de Combos Inteligentes & Copy para WhatsApp**: Cria combos com margem protegida focados nos sabores de maior estoque e gera mensagens promocionais formatadas com botão **Copiar p/ WhatsApp**.
  7. **Consultor PereiraLabs IA (Chat Híbrido: Motor Local + Google Gemini 2.5 Flash)**: Assistente conversacional integrado que responde perguntas em tempo real sobre produção, preços iFood, DRE e compras (funciona 100% grátis localmente e aceita chave opcional da API Google Gemini).

---

## [1.4.0] - 2026-10-19

### Adicionado & Alterado
- **Cálculo Dinâmico de Preço Delivery / iFood Baseado na Taxa Cadastrada (`src/lib/analytics.ts` & `src/components/TechnicalSheetAndDreSection.tsx`)**:
  - Substituição dos preços fixos de iFood pela fórmula matemática exata baseada na taxa cadastrada: $\text{Preço}_{\text{iFood}} = \frac{\text{Preço}_{\text{Local}}}{1 - (\text{Taxa}/100)}$.
  - Campo interativo **"Taxa iFood Cadastrada (%)"** no painel com botões rápidos (`26,2% → ÷0,738`, `30% → ÷0,70`, `15% → ÷0,85`) e exibição em tempo real do **Fator Divisor** calculado.
  - Garantia matemática de que o **Repasse Líquido** e o **Lucro Líquido Unitário** no iFood empatam em 100% com o lucro da venda local em todos os sabores do cardápio.

---

## [1.3.0] - 2026-10-19

### Adicionado & Atualizado
- **Fichas Técnicas e Precificação Oficial do Caderno de Receitas (Saquinhos de 150ml)**:
  - Substituição dos sabores de exemplo pelas **receitas reais de 150ml** extraídas dos PDFs oficiais:
    1. *Doce de Leite (Itambé)* — Rendimento: 8 un | Custo: R$ 3,10 | Local: R$ 6,50 | iFood: R$ 8,90
    2. *Ninho com Nutella (Base Ninho + 20g Nutella)* — Rendimento: 8 un | Custo: R$ 3,15 | Local: R$ 7,00 | iFood: R$ 9,50
    3. *Ninho com Brigadeiro 50%* — Rendimento: 8 un | Custo: R$ 2,15 | Local: R$ 7,90 | iFood: R$ 9,90
    4. *Mousse de Maracujá c/ Geleia Artesanal* — Rendimento: 14 un | Custo: R$ 3,60 | Local: R$ 7,50 | iFood: R$ 9,90
    5. *Delícia de Ovomaltine* — Rendimento: 9 un | Custo: R$ 2,60 | Local: R$ 6,00 | iFood: R$ 8,50
    6. *Romeu e Julieta (Creme de Queijo + Goiabada)* — Rendimento: 10 un | Custo: R$ 2,67 | Local: R$ 7,90 | iFood: R$ 9,90
    7. *Cheesecake Frutas Vermelhas (Linha Premium)* — Rendimento: 12 un | Custo: R$ 3,77 | Local: R$ 9,90 | iFood: R$ 11,90
    8. *Ninho c/ Geleia de Morango* — Rendimento: 8 un | Custo: R$ 3,15 | Local: R$ 7,50 | iFood: R$ 9,90
- **Comparativo de DRE: Venda Local vs. iFood (Taxa 26,2%)**:
  - Seletor na DRE permitindo simular o lucro líquido no **Período Filtrado**, **Venda Local (1 un)** e **Venda iFood com taxa de 26,2% (1 un)**.
- **Caldas Artesanais Base, Controle de Sobras e Tabela de Cotação de 54 Insumos (`src/data/insumosCatalog.ts`)**:
  - Card das Caldas Base (*Geleia de Morango — R$ 14,45/lote* e *Geleia de Maracujá — R$ 12,10/lote*).
  - Tabela de *Desembolso Inicial no Caixa (R$ 201,10) vs. Consumo Efetivo (R$ 144,45) vs. Sobras em Estoque (R$ 56,65)*.
  - Tabela pesquisável com os **54 insumos reais cotados (Varejo, Atacado e Preço de 1g)**.

---

## [1.2.0] - 2026-10-19

### Adicionado
- **Módulo de Engenharia de Cardápio: Ficha Técnica Completa e Automática (`src/components/TechnicalSheetAndDreSection.tsx`)**:
  - Fichas técnicas detalhadas para todos os sabores contendo rendimento da batelada (unidades), volume unitário (ml), tempo de preparo (min), lista de ingredientes/insumos com quantidades e custos, custo de embalagem + adesivo por unidade, custo operacional (energia/freezer) e modo de preparo padronizado.
  - Cálculo automático em tempo real do **Custo Unitário Final (`custo_estimado`)** e do **Markup Multiplicador** a partir dos insumos da receita.
  - Edição interativa da Ficha Técnica (adicionar/remover insumos, alterar rendimento, custos e preço de venda) com atualização imediata em todo o dashboard.
- **DRE Gerencial por Produto e Matriz Comparativa (`src/lib/analytics.ts`)**:
  - Demonstrativo de Resultado do Exercício (DRE) individual por sabor com alternância entre **Visão no Período Selecionado** e **Simulação Unitária (Por 1 Unidade)**:
    - *(+) Receita Operacional Bruta*
    - *(-) Deduções / Taxas de Meios de Pagamento (Cartão)*
    - *(=) Receita Líquida de Vendas*
    - *(-) CMV — Insumos da Ficha Técnica*
    - *(-) Embalagens & Adesivos Gourmet*
    - *(-) Custo Operacional Direto (Energia/Freezer)*
    - *(=) Custo Total do Produto (CPV)*
    - *(=) Lucro Líquido / Margem de Contribuição (R$ e %)*
  - **Matriz Comparativa de DRE (Todos os Sabores + Consolidado Geral)**: Tabela comparativa lado a lado ranqueada por lucro líquido real no período.
- **Navegação Rápida por Seções**:
  - Seletor no topo permitindo alternar entre **Painel Completo**, **Vendas & Estoque** e **Ficha Técnica & DRE por Produto**.

---

## [1.1.0] - 2026-10-19

### Adicionado
- **Suporte PWA Nativo Completo para Android e iOS**:
  - Gerador automatizado de ícones PNG oficiais (`scripts/generate-pwa-icons.mjs`): `180x180` (`apple-touch-icon.png`), `192x192` (`pwa-192x192.png`) e `512x512` (`pwa-512x512.png` *any* e *maskable*).
  - Modal e botão **Instalar App** no cabeçalho (`src/components/InstallPwaModal.tsx`) com captura nativa do evento `beforeinstallprompt` (Android/Desktop) e instruções visuais para iOS Safari (*Compartilhar -> Adicionar à Tela de Início*).
  - Atalhos rápidos na tela inicial do celular (`shortcuts` no `manifest.webmanifest`) para abrir diretamente **Registrar Nova Venda** (`?action=nova-venda`) e **Repor Estoque** (`?action=estoque`).
  - Cache dinâmico *Network-First* com fallback offline no Service Worker (`public/sw.js`).
- **Assinatura Oficial & Versionamento Visível**:
  - Inclusão do crédito oficial **Desenvolvido por PereiraLabs - Divisão de Tecnologia e IA | Louzada & Pereira - Soluções Digitais** no rodapé e na configuração central White-Label (`src/config/brand.config.ts`).
  - Exibição da badge de versão no rodapé da aplicação e documentação de histórico em `CHANGELOG.md`.
- **Publicação Automática no GitHub Pages**:
  - Repositório publicado e integrado ao GitHub Actions (`.github/workflows/deploy.yml`).

---

## [1.0.0] - 2026-10-19

### Adicionado
- **Arquitetura Base & White-Label (`src/config/brand.config.ts`)**:
  - Estrutura single-page responsiva em React 18, Vite 6, TypeScript e Tailwind CSS com variáveis Shadcn/UI para Modo Claro e Modo Escuro.
  - Paleta personalizada de confeitaria gourmet (*rose/berry*, *soft peach*, *amber/gold*).
- **5 Indicadores Principais (KPIs)**:
  - *Faturamento Total*, *Lucro Bruto Estimado* (com margem percentual), *Total de Geladinhos Vendidos*, *Ticket Médio* e *Alerta de Estoque Baixo* (`< 10 unidades`).
- **4 Gráficos Interativos (Recharts)**:
  - *Evolução Diária de Vendas* (100% largura, alternável entre Linha/Área e Barras), *Top 5 Sabores Mais Vendidos*, *Divisão por Forma de Pagamento* (Donut) e *Nível de Estoque por Sabor* acompanhado do resumo financeiro do estoque.
- **Tabelas Operacionais & Central Rápida**:
  - *Tabela de Últimas Vendas* e *Tabela de Reposição de Estoque* com botões de ajuste rápido (`-1`, `+1`, `+10`).
  - Modal para registro de novas vendas (com baixa automática no estoque) e cadastro de novos sabores.
- **Camada de Dados Híbrida (`src/services/dataService.ts` & `supabase/schema_and_seed.sql`)**:
  - Funcionamento automático em Modo Demo Local (`localStorage`) com histórico realista de 90 dias e integração transparente com PostgreSQL no Supabase (`produtos`, `vendas`, `itens_venda`, `estoque_lotes`) via `.env`.

---

**Desenvolvido por:**  
**PereiraLabs - Divisão de Tecnologia e IA | Louzada & Pereira - Soluções Digitais**
