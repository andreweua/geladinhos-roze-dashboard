import React, { useState } from "react";
import {
  ShieldCheck,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Download,
  ExternalLink,
  Building2,
  Calendar,
  FileText,
  Sparkles,
  Save,
} from "lucide-react";
import {
  CompanyFiscalConfig,
  consultarCnpjOficial,
  DasMesItem,
  MeiAnnualSummary,
} from "@/services/financeService";
import { downloadMeiMonthlyReportPdf } from "@/lib/accountingExporter";
import { RegimeTributario } from "@/types/multiTenant";
import { formatCurrency } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/primitives";
import { LocaleCurrencyInput } from "@/components/ui/LocaleInputs";

interface MeiAreaPanelProps {
  empresaNome: string;
  responsavel: string;
  fiscalConfig: CompanyFiscalConfig;
  meiSummary: MeiAnnualSummary;
  onSaveFiscalConfig: (next: CompanyFiscalConfig) => void;
  onRegisterDasPayment: (item: DasMesItem, customValue?: number) => void;
  onUndoDasPayment: (item: DasMesItem) => void;
  onEditDasValue: (item: DasMesItem, newValue: number) => void;
  onToast: (msg: string) => void;
}

export const MeiAreaPanel: React.FC<MeiAreaPanelProps> = ({
  empresaNome,
  responsavel,
  fiscalConfig,
  meiSummary,
  onSaveFiscalConfig,
  onRegisterDasPayment,
  onUndoDasPayment,
  onEditDasValue,
  onToast,
}) => {
  const [draft, setDraft] = useState<CompanyFiscalConfig>(fiscalConfig);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupInfo, setLookupInfo] = useState<string | null>(null);
  const [editingDasComp, setEditingDasComp] = useState<string | null>(null);
  const [editingDasVal, setEditingDasVal] = useState<number>(0);

  React.useEffect(() => {
    setDraft(fiscalConfig);
  }, [fiscalConfig]);

  const handleConsultarCnpj = async () => {
    setIsLookingUp(true);
    setLookupInfo(null);
    try {
      const res = await consultarCnpjOficial(draft.cnpj);
      if (!res.success || !res.data) {
        setLookupInfo(`⚠️ ${res.error || "Não foi possível consultar o CNPJ."}`);
        return;
      }
      const d = res.data;
      const detectedRegime: RegimeTributario = d.opcao_pelo_mei
        ? "MEI"
        : d.opcao_pelo_simples
        ? "SIMPLES_NACIONAL_COMERCIO"
        : draft.regime_tributario;

      const updated: CompanyFiscalConfig = {
        ...draft,
        cnpj: d.cnpj,
        razao_social: d.razao_social || draft.razao_social,
        nome_fantasia: d.nome_fantasia || draft.nome_fantasia,
        data_abertura_mei: d.data_abertura || draft.data_abertura_mei,
        cnae_principal: d.cnae_principal || draft.cnae_principal,
        cnaes_secundarios: d.cnaes_secundarios || draft.cnaes_secundarios,
        endereco_completo: d.endereco_completo || draft.endereco_completo,
        regime_tributario: detectedRegime,
      };
      setDraft(updated);
      onSaveFiscalConfig(updated);
      setLookupInfo(
        `✅ Receita Federal (${d.situacao_cadastral}) • ${
          d.opcao_pelo_mei
            ? "Optante pelo SIMEI (MEI Ativo)"
            : d.opcao_pelo_simples
            ? "Optante pelo Simples Nacional"
            : `Porte: ${d.porte || "Consultado"}`
        } — Dados preenchidos e salvos!`
      );
      onToast("Dados oficiais da Receita Federal importados via API!");
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleSaveBlocoA = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveFiscalConfig(draft);
    onToast("Dados legais da empresa salvos!");
  };

  return (
    <div className="space-y-5">
      {/* ACESSO OFICIAL À API DA RECEITA FEDERAL / PORTAL MEI (GOV.BR) */}
      <Card className="border-primary/30 bg-gradient-to-r from-primary/5 via-background to-emerald-500/5">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-foreground">
                  Integração Oficial Receita Federal &amp; Portal do Empreendedor (gov.br)
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Consulta CNPJ em tempo real (BrasilAPI / Receita Federal) para detectar SIMEI/Simples + atalhos diretos oficiais do governo.
                </p>
              </div>
            </div>
            <Badge variant="outline" className="text-[10px] font-bold self-start sm:self-auto">
              API Pública Receita Ativa
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <a
              href="https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/pgmei.app/Identificacao"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              <span>📄 Emitir Guia DAS (PGMEI)</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>

            <a
              href="https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/dasnsimei.app/Identificacao"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-between gap-2 rounded-xl border border-blue-500/40 bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 transition-colors"
            >
              <span>📊 Declaração DASN-SIMEI</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>

            <a
              href="https://www.nfse.gov.br/EmissorNacional/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-between gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-xs font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors"
            >
              <span>🧾 Emissor NFS-e Nacional</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>

            <a
              href="https://www.gov.br/empresas-e-negocios/pt-br/empreendedor"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary transition-colors"
            >
              <span>🏛️ Portal gov.br / MEI</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        </CardContent>
      </Card>

      {/* BLOCO B — TERMÔMETRO DO TETO ANUAL MEI */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Bloco B — Termômetro do Teto Anual MEI ({meiSummary.ano})
          </CardTitle>
          <CardDescription>
            Teto anual: <strong>{formatCurrency(meiSummary.tetoAnual)}</strong> ({meiSummary.mesesAtivos} meses ativos • R$ 6.750,00/mês). Alertas em 70%, 85%, 100% e 120% (R$ 97.200).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-secondary/25 p-3">
              <span className="text-[11px] font-bold text-muted-foreground uppercase">
                Faturamento Acumulado ({meiSummary.ano})
              </span>
              <p className="text-lg font-black text-primary mt-0.5">
                {formatCurrency(meiSummary.receitaBrutaAnual)}
              </p>
              <span className="text-[11px] text-muted-foreground">
                {meiSummary.percentualTeto}% do teto anual
              </span>
            </div>

            <div className="rounded-xl border border-border bg-secondary/25 p-3">
              <span className="text-[11px] font-bold text-muted-foreground uppercase">
                Saldo Restante até o Teto
              </span>
              <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                {formatCurrency(meiSummary.margemRestante)}
              </p>
              <span className="text-[11px] text-muted-foreground">
                Teto: {formatCurrency(meiSummary.tetoAnual)}
              </span>
            </div>

            <div className="rounded-xl border border-border bg-secondary/25 p-3">
              <span className="text-[11px] font-bold text-muted-foreground uppercase">
                Média Mensal Atual
              </span>
              <p className="text-lg font-black text-foreground mt-0.5">
                {formatCurrency(meiSummary.mediaMensalAtual)}/mês
              </p>
              <span className="text-[11px] text-muted-foreground">
                Referência MEI: R$ 6.750,00/mês
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-4 w-full rounded-full bg-secondary overflow-hidden">
              <div
                className={`h-full transition-all ${
                  meiSummary.nivelAlerta === "critico_120" || meiSummary.nivelAlerta === "limite_100"
                    ? "bg-rose-600"
                    : meiSummary.nivelAlerta === "atencao_85"
                    ? "bg-orange-500"
                    : meiSummary.nivelAlerta === "aviso_70"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(100, meiSummary.percentualTeto)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
              <span>0%</span>
              <span>70% ({formatCurrency(meiSummary.tetoAnual * 0.7)})</span>
              <span>85% ({formatCurrency(meiSummary.tetoAnual * 0.85)})</span>
              <span>100% ({formatCurrency(meiSummary.tetoAnual)})</span>
            </div>
          </div>

          {meiSummary.nivelAlerta !== "normal" && (
            <div
              className={`rounded-xl border p-3 text-xs font-semibold flex items-start gap-2 ${
                meiSummary.nivelAlerta === "critico_120" || meiSummary.nivelAlerta === "limite_100"
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                {meiSummary.nivelAlerta === "critico_120"
                  ? "ALERTA CRÍTICO (≥120% / R$ 97.200): Desenquadramento retroativo a janeiro do mesmo ano! Procure seu contador imediatamente."
                  : meiSummary.nivelAlerta === "limite_100"
                  ? "LIMITE ATINGIDO (≥100%): Desenquadramento no ano seguinte — planeje a migração para Simples Nacional com seu contador."
                  : meiSummary.nivelAlerta === "atencao_85"
                  ? "ATENÇÃO (≥85%): Próximo do limite anual MEI."
                  : "AVISO PREVENTIVO (≥70%): Planeje o faturamento dos próximos meses."}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* BLOCO C — GRADE VISUAL DOS 12 MESES DO DAS-MEI */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                Bloco C — Calendário &amp; Controle do DAS-MEI ({meiSummary.ano})
              </CardTitle>
              <CardDescription>
                Vencimento padrão todo <strong>dia 20</strong>. Clique em qualquer mês para registrar o pagamento (gera e dá baixa automaticamente no Financeiro/DFC).
              </CardDescription>
            </div>
            <a
              href="https://www8.receita.fazenda.gov.br/SimplesNacional/Aplicacoes/ATSPO/pgmei.app/Identificacao"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold self-start sm:self-auto"
            >
              <span>Abrir PGMEI Oficial</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {meiSummary.calendarioDas12Meses.map((m) => {
              const colorClass =
                m.status === "pago"
                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : m.status === "atrasado"
                  ? "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                  : m.status === "pendente"
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  : "border-border bg-secondary/20 text-muted-foreground";

              return (
                <div
                  key={m.competencia}
                  className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${colorClass}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black">{m.labelCurto}/{String(meiSummary.ano).slice(-2)}</span>
                    <span className="text-[10px] font-bold uppercase">
                      {m.status === "pago"
                        ? "✅ Pago"
                        : m.status === "atrasado"
                        ? "🔴 Atraso"
                        : m.status === "pendente"
                        ? "🟡 Pend."
                        : "—"}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono">
                    Venc: 20/{String(m.mes).padStart(2, "0")} • {formatCurrency(m.valor)}
                  </div>
                  {editingDasComp === m.competencia ? (
                    <div className="space-y-1.5">
                      <LocaleCurrencyInput
                        value={editingDasVal}
                        onValueChange={(num) => setEditingDasVal(num ?? 0)}
                        className="w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] font-bold text-foreground"
                      />
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingDasVal > 0) onEditDasValue(m, editingDasVal);
                            setEditingDasComp(null);
                          }}
                          className="rounded-md bg-emerald-600 text-white py-1 text-[10px] font-bold"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDasComp(null)}
                          className="rounded-md bg-secondary text-foreground py-1 text-[10px] font-bold"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : m.status !== "pago" ? (
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => onRegisterDasPayment(m)}
                        className="w-full rounded-lg bg-background/90 border border-current/25 py-1 text-[10px] font-bold hover:opacity-85 transition-opacity"
                      >
                        Registrar Pagamento
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDasComp(m.competencia);
                          setEditingDasVal(m.valor);
                        }}
                        className="w-full rounded-md py-0.5 text-[10px] font-semibold opacity-80 hover:opacity-100 underline"
                      >
                        Editar valor
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDasComp(m.competencia);
                          setEditingDasVal(m.valor);
                        }}
                        className="rounded-md bg-background/90 border border-current/25 py-1 text-[10px] font-bold hover:opacity-85"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onUndoDasPayment(m)}
                        className="rounded-md bg-rose-600/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 py-1 text-[10px] font-bold hover:bg-rose-600/25"
                      >
                        Desfazer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* BLOCO D (RELATÓRIO MENSAL PDF) + BLOCO E (DASN-SIMEI ANUAL) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Bloco D — Relatório Mensal de Receitas Brutas
            </CardTitle>
            <CardDescription>
              Modelo oficial <strong>Anexo X da Resolução CGSN nº 140/2018</strong> (arquivar por 5 anos).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border border-border bg-secondary/20 p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Comércio / Indústria (Sem NF):</span>
                <strong>{formatCurrency(meiSummary.relatorioMensal.comercioSemNf)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Comércio / Indústria (Com NF):</span>
                <strong>{formatCurrency(meiSummary.relatorioMensal.comercioComNf)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Prestação de Serviços (Sem NF):</span>
                <strong>{formatCurrency(meiSummary.relatorioMensal.servicosSemNf)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Prestação de Serviços (Com NF):</span>
                <strong>{formatCurrency(meiSummary.relatorioMensal.servicosComNf)}</strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-border text-sm font-black text-primary">
                <span>Total Mês ({meiSummary.mesReferencia.split("-").reverse().join("/")}):</span>
                <span>{formatCurrency(meiSummary.relatorioMensal.totalMes)}</span>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => {
                downloadMeiMonthlyReportPdf(empresaNome, responsavel, draft, meiSummary);
                onToast("Relatório Mensal MEI (Anexo X) baixado em PDF!");
              }}
              className="w-full gap-1.5 font-bold"
            >
              <Download className="h-4 w-4" />
              <span>Baixar PDF Oficial (Anexo X CGSN 140/2018)</span>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Bloco E — Resumo Anual para DASN-SIMEI ({meiSummary.ano})
            </CardTitle>
            <CardDescription>
              Consolidado pronto para entrega da Declaração Anual até <strong>31 de maio de {meiSummary.ano + 1}</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="rounded-xl border border-border bg-secondary/20 p-3 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Receita Bruta Total (Comércio/Indústria):</span>
                <strong>{formatCurrency(meiSummary.receitaAnualComercio)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Receita Bruta Total (Serviços):</span>
                <strong>{formatCurrency(meiSummary.receitaAnualServicos)}</strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-border text-sm font-black text-foreground">
                <span>Receita Bruta Total Anual ({meiSummary.ano}):</span>
                <span>{formatCurrency(meiSummary.receitaBrutaAnual)}</span>
              </div>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-border px-3 py-2 cursor-pointer">
              <span className="font-semibold text-foreground">
                Possuiu empregado registrado durante {meiSummary.ano}?
              </span>
              <select
                value={draft.possui_empregado ? "sim" : "nao"}
                onChange={(e) => {
                  const next = { ...draft, possui_empregado: e.target.value === "sim" };
                  setDraft(next);
                  onSaveFiscalConfig(next);
                }}
                className="rounded-lg border border-input bg-background px-2 py-1 text-xs font-bold"
              >
                <option value="nao">Não</option>
                <option value="sim">Sim</option>
              </select>
            </label>
          </CardContent>
        </Card>
      </div>

      {/* BLOCO A — DADOS DA EMPRESA (BASE LEGAL + CONSULTA CNPJ RECEITA FEDERAL) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Bloco A — Dados da Empresa (Base Legal &amp; Consulta CNPJ Oficial)
          </CardTitle>
          <CardDescription>
            Preencha seu CNPJ e clique em <strong>Consultar na Receita Federal</strong> para importar automaticamente Razão Social, Nome Fantasia, Data de Abertura, CNAEs, Endereço e Regime MEI/Simples.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveBlocoA} className="space-y-3 text-xs">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="font-bold text-muted-foreground block mb-1">CNPJ</label>
                <input
                  type="text"
                  value={draft.cnpj}
                  onChange={(e) => setDraft({ ...draft, cnpj: e.target.value })}
                  placeholder="00.000.000/0001-00"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-mono font-bold"
                />
              </div>
              <Button
                type="button"
                onClick={handleConsultarCnpj}
                disabled={isLookingUp}
                className="gap-1.5 font-bold shrink-0"
              >
                {isLookingUp ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Consultar na Receita Federal (API Oficial)</span>
              </Button>
            </div>

            {lookupInfo && (
              <div className="rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-bold text-foreground">
                {lookupInfo}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="font-bold text-muted-foreground block mb-1">Razão Social</label>
                <input
                  type="text"
                  value={draft.razao_social}
                  onChange={(e) => setDraft({ ...draft, razao_social: e.target.value })}
                  placeholder="Ex: ROZANA HELENA MIGUEL..."
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Nome Fantasia</label>
                <input
                  type="text"
                  value={draft.nome_fantasia}
                  onChange={(e) => setDraft({ ...draft, nome_fantasia: e.target.value })}
                  placeholder="Ex: Estação da Rô"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Data de Abertura (p/ teto proporcional MEI)
                </label>
                <input
                  type="date"
                  value={draft.data_abertura_mei}
                  onChange={(e) => setDraft({ ...draft, data_abertura_mei: e.target.value })}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Regime Tributário</label>
                <select
                  value={draft.regime_tributario}
                  onChange={(e) =>
                    setDraft({ ...draft, regime_tributario: e.target.value as RegimeTributario })
                  }
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                >
                  <option value="MEI">MEI (Microempreendedor Individual)</option>
                  <option value="SIMPLES_NACIONAL_COMERCIO">Simples Nacional — Comércio (Anexo I)</option>
                  <option value="SIMPLES_NACIONAL_INDUSTRIA">Simples Nacional — Indústria (Anexo II)</option>
                  <option value="OUTRO">Outro / Pessoa Física</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Valor DAS-MEI Mensal (R$)
                </label>
                <LocaleCurrencyInput
                  value={draft.valor_das_mei}
                  onValueChange={(num) => setDraft({ ...draft, valor_das_mei: num ?? 0 })}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Alíquota Simples (%) • Prazo Cartão (dias)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="35"
                    value={draft.aliquota_simples_pct}
                    onChange={(e) =>
                      setDraft({ ...draft, aliquota_simples_pct: Number(e.target.value) || 0 })
                    }
                    title="Alíquota efetiva do Simples Nacional (%)"
                    className="w-full rounded-xl border border-input bg-background px-2.5 py-2 text-xs font-bold"
                  />
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={draft.prazo_recebimento_credito_dias}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        prazo_recebimento_credito_dias: Number(e.target.value) || 0,
                      })
                    }
                    title="Prazo recebimento cartão de crédito (D+N)"
                    className="w-full rounded-xl border border-input bg-background px-2.5 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">CNAE Principal</label>
                <input
                  type="text"
                  value={draft.cnae_principal}
                  onChange={(e) => setDraft({ ...draft, cnae_principal: e.target.value })}
                  placeholder="Ex: 5611-2/03 - Lanchonetes..."
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Inscrição Estadual (IE)
                </label>
                <input
                  type="text"
                  value={draft.inscricao_estadual}
                  onChange={(e) => setDraft({ ...draft, inscricao_estadual: e.target.value })}
                  placeholder="Isento ou número IE"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Inscrição Municipal (IM)
                </label>
                <input
                  type="text"
                  value={draft.inscricao_municipal}
                  onChange={(e) => setDraft({ ...draft, inscricao_municipal: e.target.value })}
                  placeholder="Número IM"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Nome do Titular</label>
                <input
                  type="text"
                  value={draft.titular_nome}
                  onChange={(e) => setDraft({ ...draft, titular_nome: e.target.value })}
                  placeholder={responsavel || "Nome completo do titular"}
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">CPF do Titular</label>
                <input
                  type="text"
                  value={draft.titular_cpf}
                  onChange={(e) => setDraft({ ...draft, titular_cpf: e.target.value })}
                  placeholder="000.000.000-00"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  E-mail do Contador (p/ envio rápido)
                </label>
                <input
                  type="email"
                  value={draft.contador_email}
                  onChange={(e) => setDraft({ ...draft, contador_email: e.target.value })}
                  placeholder="contador@escritorio.com.br"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  CNAEs Secundários
                </label>
                <input
                  type="text"
                  value={draft.cnaes_secundarios}
                  onChange={(e) => setDraft({ ...draft, cnaes_secundarios: e.target.value })}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Endereço Completo
                </label>
                <input
                  type="text"
                  value={draft.endereco_completo}
                  onChange={(e) => setDraft({ ...draft, endereco_completo: e.target.value })}
                  placeholder="Rua, nº, bairro, cidade - UF, CEP"
                  className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" size="sm" className="gap-1.5 font-bold">
                <Save className="h-4 w-4" />
                <span>Salvar Dados Legais da Empresa</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
