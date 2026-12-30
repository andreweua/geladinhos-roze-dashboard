import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  ChefHat,
  Layers,
  Sparkles,
  QrCode,
  Store,
  ShieldCheck,
  CheckCircle2,
  PackagePlus,
  Receipt,
  Lock,
  Unlock,
  Award,
  CreditCard,
  Banknote,
  Coins,
  RefreshCw,
  Download,
  Users,
  Train,
  ChevronRight,
  Wallet,
  Globe,
} from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand.config";
import { Header } from "@/components/Header";
import { AppSidebar, SidebarTab } from "@/components/navigation/AppSidebar";
import { AppBottomNav, NavTab } from "@/components/navigation/AppBottomNav";
import { DateFilterBar } from "@/components/DateFilterBar";
import { KpiCards } from "@/components/KpiCards";
import { ChartsSection } from "@/components/ChartsSection";
import { TablesSection } from "@/components/TablesSection";
import { TechnicalSheetAndDreSection } from "@/components/TechnicalSheetAndDreSection";
import { AiIntelligenceSection } from "@/components/AiIntelligenceSection";
import { LocalMarketAndInvoicesSection } from "@/components/LocalMarketAndInvoicesSection";
import { StockAuditSection } from "@/components/StockAuditSection";
import { FinanceSection } from "@/components/FinanceSection";
import { OnlineOrdersSection } from "@/components/OnlineOrdersSection";
import { PixEntriesCard } from "@/components/PixEntriesCard";
import { InvoicePriceUpdaterModal } from "@/components/InvoicePriceUpdaterModal";
import { PointOfSaleModal } from "@/components/PointOfSaleModal";
import { QuickOperationsModal } from "@/components/QuickOperationsModal";
import { CreateProductModal } from "@/components/CreateProductModal";
import { InstallPwaModal } from "@/components/InstallPwaModal";
import { CompanySettingsModal } from "@/components/CompanySettingsModal";
import { ChangelogModal } from "@/components/ChangelogModal";
import { OtaUpdateBanner } from "@/components/OtaUpdateBanner";
import { DesktopModeNotice } from "@/components/DesktopModeNotice";
import { forceHardOtaReload, getOfficialApkDownloadUrl } from "@/services/otaService";
import { Capacitor } from "@capacitor/core";
import { PereiraLabsMasterModal } from "@/components/master/PereiraLabsMasterModal";
import { ConsultingSection } from "@/components/ConsultingSection";
import { CulinaryImageStudioModal } from "@/components/CulinaryImageStudioModal";
import { logConsultingActivity } from "@/services/consultingService";
import {
  getActiveCompany,
  getActiveCompanyId,
  setActiveCompanyId,
  subscribeCompanyChange,
  isPereiraLabsMaster,
  syncCompaniesWithSupabase,
  importPortfolioFromPayload,
  getLocalCompanies,
  saveLocalCompanies,
} from "@/services/companyService";
import { THEME_COLOR_PALETTES } from "@/types/multiTenant";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { CashShiftModal } from "@/components/cash/CashShiftModal";
import {
  CashShift,
  getCurrentShift,
  syncCashShiftsWithSupabase,
} from "@/services/cashShiftService";
import { CustomerReceiptView } from "@/components/CustomerReceiptView";
import { CustomersCrmView } from "@/components/CustomersCrmView";
import { syncCustomersWithSupabase } from "@/services/customerService";
import { parsePermanentReceiptFromUrl } from "@/lib/receiptExporter";
import { AuthScreen } from "@/components/auth/AuthScreen";
import {
  getCurrentUser,
  logout as performLogout,
  subscribeAuthChange,
} from "@/services/authService";
import { UserProfile } from "@/types/auth";
import { formatCurrency } from "@/lib/utils";
import { saveCustomBrandConfig } from "@/config/brand.config";
import { Button } from "@/components/ui/primitives";
import {
  computeDashboardAnalytics,
  getDateRangeForPreset,
} from "@/lib/analytics";
import { checkIsSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  cancelOrRefundSale,
  completePendingSale,
  createNewProduct,
  createNewSale,
  deleteProduct,
  fetchDashboardData,
  getLocalSnapshot,
  NewProductPayload,
  NewSalePayload,
  resetLocalDemoData,
  saveBatchFichasTecnicas,
  saveProductFichaTecnica,
  updateProductStock,
  wipeCompanyData,
} from "@/services/dataService";
import {
  DashboardDataSnapshot,
  DateFilterRange,
  DatePreset,
  FichaTecnicaProduto,
  VendaDetalhada,
} from "@/types/dashboard";

const THEME_STORAGE_KEY = `${BRAND_CONFIG.storagePrefix}_theme`;

function getIfoodFeeStorageKey(companyId?: string): string {
  const currentId = companyId || getActiveCompanyId();
  if (currentId === "emp-roze-gourmet") {
    return `${BRAND_CONFIG.storagePrefix}_ifood_fee_pct`;
  }
  return `${BRAND_CONFIG.storagePrefix}_ifood_fee_pct_${currentId}`;
}

function loadCompanyIfoodFeePct(companyId?: string): number {
  try {
    const saved = localStorage.getItem(getIfoodFeeStorageKey(companyId));
    if (saved !== null) {
      const parsed = parseFloat(saved);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 80) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return BRAND_CONFIG.defaultIfoodFeePct;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function App() {
  // Theme state (Light / Dark)
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark") return true;
      if (saved === "light") return false;
    } catch {
      // ignore
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    } catch {
      // ignore
    }
  }, [isDark]);

  // Registered iFood Fee % state (persisted in localStorage per company, defaults to BRAND_CONFIG.defaultIfoodFeePct = 26.2%)
  const [ifoodFeePct, setIfoodFeePct] = useState<number>(() =>
    loadCompanyIfoodFeePct()
  );

  const handleChangeIfoodFeePct = (newRate: number) => {
    setIfoodFeePct(newRate);
    try {
      localStorage.setItem(getIfoodFeeStorageKey(getActiveCompanyId()), String(newRate));
    } catch {
      // ignore
    }
  };

  // Global Date Filter state
  const [dateFilter, setDateFilter] = useState<DateFilterRange>(() =>
    getDateRangeForPreset("7dias")
  );

  // Active App Section: "inicio" (default) | "fichas" | "cotacoes" | "gestao" | "financeiro" | "pedidos_online" | "completo" | "consultoria" | "clientes"
  const [activeSection, setActiveSection] = useState<
    "inicio" | "fichas" | "cotacoes" | "gestao" | "financeiro" | "pedidos_online" | "completo" | "consultoria" | "clientes"
  >("inicio");
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;

  // Sub-aba de Gestão & Inteligência ("ia" | "auditoria" | "financeiro" | "pedidos_online")
  const [gestaoSubTab, setGestaoSubTab] = useState<"ia" | "auditoria" | "financeiro" | "pedidos_online">("ia");
  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    const initialSnap = getLocalSnapshot();
    return initialSnap.produtos[0]?.id || "prod-doce-de-leite";
  });

  // Dashboard Data Snapshot
  const [snapshot, setSnapshot] = useState<DashboardDataSnapshot | null>(() =>
    getLocalSnapshot()
  );
  const [activeCompany, setActiveCompany] = useState(() => getActiveCompany());
  const activeCompanyId = activeCompany.id;
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [showRefreshToast, setShowRefreshToast] = useState<boolean>(false);
  const [syncSuccessToast, setSyncSuccessToast] = useState<string | null>(null);

  const loadData = useCallback(async (isManualTrigger = false, targetCompId?: string) => {
    const requestedCompId = targetCompId || getActiveCompanyId();
    setIsRefreshing(true);
    const start = Date.now();
    try {
      const data = await fetchDashboardData(requestedCompId);
      // Proteção contra condição de corrida: descarta resposta se o usuário já trocou de empresa
      if (requestedCompId !== getActiveCompanyId()) {
        return;
      }
      setSnapshot(data);
      setSelectedProductId((prev) =>
        data.produtos.some((p) => String(p.id) === String(prev))
          ? prev
          : data.produtos[0]?.id || ""
      );
      const elapsed = Date.now() - start;
      if (elapsed < 650) {
        await new Promise((r) => setTimeout(r, 650 - elapsed));
      }
      if (isManualTrigger) {
        setShowRefreshToast(true);
        setTimeout(() => setShowRefreshToast(false), 2500);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Recarrega e força atualização completa OTA em celulares e computadores
  const handleHardReload = useCallback(() => {
    forceHardOtaReload();
  }, []);

  // Check magic sync config / sync_portfolio / magic_auth on URL query param
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);

      // 1. Sincronização do Portfólio Multi-Empresas Master via QR Code ou Link (?sync_portfolio=...)
      const syncPortfolioParam = params.get("sync_portfolio");
      if (syncPortfolioParam) {
        const res = importPortfolioFromPayload(syncPortfolioParam);
        if (res.success) {
          const masterUser: UserProfile = {
            id: "usr-super-admin-andrew",
            name: "Administrador Master PereiraLabs",
            email: "admin@pereiralabs.com.br",
            role: "admin",
            empresaId: getActiveCompanyId(),
            empresaNome: getActiveCompany().nome,
            avatarInitials: "AP",
          };
          setCurrentUser(masterUser);
          setAuthModalOpen(false);
          setMasterModalOpen(true);
          setSyncSuccessToast(
            `✓ Portfólio PereiraLabs sincronizado com sucesso! ${res.count} empresas ativas neste aparelho.`
          );
          setTimeout(() => setSyncSuccessToast(null), 6000);
          const cleanUrl = window.location.origin + window.location.pathname;
          window.history.replaceState({}, document.title, cleanUrl);
          loadData(true);
        }
      }

      // 2. Link Mágico de Onboarding em 1 Toque (?magic_auth=...)
      const magicAuthParam = params.get("magic_auth");
      if (magicAuthParam) {
        try {
          let jsonStr = decodeURIComponent(magicAuthParam);
          try {
            jsonStr = decodeURIComponent(escape(atob(jsonStr)));
          } catch {
            jsonStr = atob(jsonStr);
          }
          const decoded = JSON.parse(jsonStr);
          if (decoded?.empresaId) {
            const companies = getLocalCompanies();
            let target = companies.find((c) => c.id === decoded.empresaId);
            if (!target && decoded.company) {
              companies.push(decoded.company);
              saveLocalCompanies(companies);
              target = decoded.company;
            }
            if (target) {
              setActiveCompanyId(target.id);
              const user: UserProfile = {
                id: `usr-${target.id}`,
                name: target.responsavel || target.nome,
                email: target.adminEmail,
                role: "admin",
                empresaId: target.id,
                empresaNome: target.nome,
                avatarInitials: target.nome.substring(0, 2).toUpperCase(),
              };
              setCurrentUser(user);
              setAuthModalOpen(false);
              setSyncSuccessToast(
                `🎉 Bem-vindo(a) à ${target.nome}! Seu sistema foi ativado com sucesso neste aparelho.`
              );
              setTimeout(() => setSyncSuccessToast(null), 6000);
              const cleanUrl = window.location.origin + window.location.pathname;
              window.history.replaceState({}, document.title, cleanUrl);
              loadData(true);
            }
          }
        } catch (e) {
          console.warn("Erro ao ler magic_auth na inicialização do App:", e);
        }
      }

      // 3. Sincronização de Chaves e Configurações de Nuvem (?sync_config=...)
      const syncConfigParam = params.get("sync_config");
      if (syncConfigParam) {
        const jsonStr = decodeURIComponent(escape(atob(syncConfigParam)));
        const parsed = JSON.parse(jsonStr);
        saveCustomBrandConfig(parsed);
        const cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
        setSyncSuccessToast(
          "✓ Painel Sincronizado com Sucesso pelo Administrador! Conexão com a Nuvem e Chaves ativadas neste celular."
        );
        setTimeout(() => setSyncSuccessToast(null), 5000);
        loadData(true);
      }
    } catch (err) {
      console.warn("Erro ao ler parâmetros da URL:", err);
    }
  }, [loadData]);

  // Sincroniza empresas da nuvem (Fonte Única de Verdade) ao abrir o app/PWA
  useEffect(() => {
    syncCompaniesWithSupabase()
      .then(() => {
        setActiveCompany(getActiveCompany());
        return loadData(false);
      })
      .catch(() => {});
  }, [loadData]);

  // Sincroniza passageiros/clientes com a nuvem Supabase em segundo plano
  useEffect(() => {
    if (activeCompany.id) {
      syncCustomersWithSupabase(activeCompany.id).catch(() => {});
    }
  }, [activeCompany.id]);

  useEffect(() => {
    loadData(false);
  }, [activeCompany.id, loadData]);

  // Sincronização em Tempo Real (Supabase Realtime) e atualização ao voltar ao app
  useEffect(() => {
    if (!checkIsSupabaseConfigured() || !supabase) return;

    // 1. Escuta alterações em tempo real na nuvem (produtos, fichas técnicas, vendas, estoque e empresas)
    const channel = supabase
      .channel("live-db-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "produtos" },
        () => {
          loadData(false);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fichas_tecnicas" },
        () => {
          if (activeSectionRef.current !== "fichas") {
            loadData(false);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "vendas" },
        () => {
          loadData(false);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "estoque_lotes" },
        () => {
          loadData(false);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "empresas" },
        () => {
          syncCompaniesWithSupabase()
            .then(() => setActiveCompany(getActiveCompany()))
            .catch(() => {});
        }
      )
      .subscribe();

    // 2. Atualiza ao alternar de aplicativo ou desbloquear a tela do celular
    const handleVisibilityChange = () => {
      const isUserTyping =
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "SELECT";
      if (
        document.visibilityState === "visible" &&
        !isUserTyping &&
        activeSectionRef.current !== "fichas"
      ) {
        syncCompaniesWithSupabase()
          .then(() => setActiveCompany(getActiveCompany()))
          .catch(() => {});
        const curCompId = getActiveCompanyId();
        syncCashShiftsWithSupabase(curCompId)
          .then(({ currentShift: syncedShift }) => setCurrentShift(syncedShift))
          .catch(() => {});
        syncCustomersWithSupabase(curCompId).catch(() => {});
        loadData(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // 3. Polling de sincronização a cada 30 segundos enquanto a tela estiver aberta, exceto se estiver preenchendo formulários ou na Ficha Técnica
    const interval = setInterval(() => {
      const isUserTyping =
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "SELECT";
      if (
        document.visibilityState === "visible" &&
        !isUserTyping &&
        activeSectionRef.current !== "fichas"
      ) {
        syncCompaniesWithSupabase()
          .then(() => setActiveCompany(getActiveCompany()))
          .catch(() => {});
        const curCompId = getActiveCompanyId();
        syncCashShiftsWithSupabase(curCompId)
          .then(({ currentShift: syncedShift }) => setCurrentShift(syncedShift))
          .catch(() => {});
        syncCustomersWithSupabase(curCompId).catch(() => {});
        loadData(false);
      }
    }, 30000);

    return () => {
      supabase?.removeChannel(channel);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(interval);
    };
  }, [loadData]);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<"venda" | "estoque">("venda");
  const [createProductModalOpen, setCreateProductModalOpen] = useState<boolean>(false);
  const [posModalOpen, setPosModalOpen] = useState<boolean>(false);
  const [installModalOpen, setInstallModalOpen] = useState<boolean>(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [cashShiftModalOpen, setCashShiftModalOpen] = useState<boolean>(false);
  const [changelogModalOpen, setChangelogModalOpen] = useState<boolean>(false);
  const [masterModalOpen, setMasterModalOpen] = useState<boolean>(false);
  const [culinaryStudioOpen, setCulinaryStudioOpen] = useState<boolean>(false);
  const [culinaryStudioFlavor, setCulinaryStudioFlavor] = useState<string | undefined>();

  // Sincronização reativa instantânea quando a empresa ativa mudar de nome, dados ou tema
  useEffect(() => {
    // Sincroniza turnos de caixa da empresa ativa ao iniciar
    syncCashShiftsWithSupabase(getActiveCompanyId()).then(({ currentShift: syncedShift }) => {
      setCurrentShift(syncedShift);
    });

    return subscribeCompanyChange((comp) => {
      const immediateSnap = getLocalSnapshot(comp.id);
      setActiveCompany(comp);
      // Invalida e substitui imediatamente o estado em memória da empresa anterior
      setSnapshot(immediateSnap);
      setSelectedProductId(immediateSnap.produtos[0]?.id || "");
      setIfoodFeePct(loadCompanyIfoodFeePct(comp.id));
      // Garante isolamento estrito: cada empresa tem seu próprio caixa aberto ou fechado
      setCurrentShift(getCurrentShift(comp.id));
      syncCashShiftsWithSupabase(comp.id).then(({ currentShift: syncedShift }) => {
        if (comp.id === getActiveCompanyId()) {
          setCurrentShift(syncedShift);
        }
      });
      loadData(false, comp.id);
    });
  }, [loadData]);

  // Aplica dinamicamente o tema de cores da empresa ativa e atualiza a aba do navegador
  useEffect(() => {
    const themeMeta =
      THEME_COLOR_PALETTES[activeCompany.corTema] || THEME_COLOR_PALETTES.dourado;
    if (themeMeta?.hslPrimary) {
      document.documentElement.style.setProperty("--primary", themeMeta.hslPrimary);
      document.documentElement.style.setProperty("--ring", themeMeta.hslPrimary);
    }
    document.title = `${activeCompany.nome} | PereiraLabs PDV - Foods`;
  }, [activeCompany]);

  const [currentShift, setCurrentShift] = useState<CashShift | null>(() =>
    getCurrentShift(activeCompanyId)
  );

  // Authenticated User & Session State (Admin vs Operador de Caixa)
  const [customerReceipt, setCustomerReceipt] = useState<VendaDetalhada | null>(() =>
    parsePermanentReceiptFromUrl()
  );
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    getCurrentUser()
  );
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(
    () => !getCurrentUser() && !parsePermanentReceiptFromUrl()
  );

  // Se o usuário logado for Consultor PereiraLabs, registra log transparente de visualização
  useEffect(() => {
    if (currentUser?.role === "consultoria") {
      const sectionMap: Record<string, { acao: string; categoria: any }> = {
        inicio: {
          acao: "Visualizou Painel Geral & Indicadores de Faturamento",
          categoria: "vendas",
        },
        fichas: {
          acao: "Analisou Fichas Técnicas & Demonstrativo DRE",
          categoria: "fichas_tecnicas",
        },
        cotacoes: {
          acao: "Inspecionou Cotações de Insumos & Mercados Locais",
          categoria: "estoque",
        },
        gestao: {
          acao: "Acessou Auditoria Física & Previsões de IA",
          categoria: "inteligencia_ia",
        },
        consultoria: {
          acao: "Acessou Painel de Consultoria & Diagnósticos",
          categoria: "dre",
        },
        completo: {
          acao: "Inspecionou Visão Panorâmica Completa do Estabelecimento",
          categoria: "vendas",
        },
      };
      const info = sectionMap[activeSection] || {
        acao: `Visualizou seção ${activeSection}`,
        categoria: "vendas",
      };
      logConsultingActivity({
        empresaId: activeCompany.id,
        consultorNome: currentUser.name || "Consultor PereiraLabs",
        consultorEmail: currentUser.email || "consultoria@pereiralabs.com.br",
        acao: info.acao,
        categoria: info.categoria,
      });
    }
  }, [activeSection, currentUser, activeCompany.id]);

  useEffect(() => {
    return subscribeAuthChange((updatedUser) => {
      setCurrentUser(updatedUser);
      if (!updatedUser) {
        setAuthModalOpen(true);
      }
    });
  }, []);

  const handleLogout = async () => {
    await performLogout();
    setPosModalOpen(false);
    setModalOpen(false);
    setCreateProductModalOpen(false);
    setInvoiceModalOpen(false);
    setSettingsModalOpen(false);
    setMasterModalOpen(false);
    setCurrentUser(null);
    const comp = getActiveCompany();
    const cleanSnap = getLocalSnapshot(comp.id);
    setSnapshot(cleanSnap);
    setSelectedProductId(cleanSnap.produtos[0]?.id || "");
    setAuthModalOpen(true);
  };

  // Se o usuário logado for Operador de Caixa, restringe a navegação apenas para Início/Vendas
  useEffect(() => {
    if (currentUser?.role === "operador_caixa" && activeSection !== "inicio") {
      setActiveSection("inicio");
    }
  }, [currentUser, activeSection]);

  // PWA Install Prompt state (Android / Chrome / Edge)
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(() => {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true
    );
  });

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsPwaInstalled(true);
      setDeferredPrompt(null);
      setInstallModalOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    const params = new URLSearchParams(window.location.search);
    const action = params.get("action");
    if (action === "nova-venda" || action === "pdv") {
      const activeShift = getCurrentShift();
      if (!activeShift) {
        setCashShiftModalOpen(true);
      } else {
        setPosModalOpen(true);
      }
    } else if (action === "estoque") {
      setModalTab("estoque");
      setModalOpen(true);
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleTriggerNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setInstallModalOpen(false);
    }
  };

  const handleSelectPreset = (preset: DatePreset) => {
    setDateFilter(
      getDateRangeForPreset(preset, dateFilter.startDate, dateFilter.endDate)
    );
  };

  const handleCustomDateChange = (start: Date, end: Date) => {
    setDateFilter(getDateRangeForPreset("personalizado", start, end));
  };

  const handleOpenPos = useCallback(() => {
    if (currentUser?.role === "consultoria") {
      alert("Acesso Somente Leitura: Usuários do perfil Consultoria possuem permissão estritamente analítica e não podem operar vendas.");
      return;
    }
    // Sincroniza o catálogo e estoque com a nuvem imediatamente ao acionar o PDV
    loadData(false);
    // Validação estrita: nem o administrador nem o operador podem vender sem antes abrir o caixa
    const activeShift = getCurrentShift();
    if (!activeShift) {
      setCurrentShift(null);
      setCashShiftModalOpen(true);
      return;
    }
    setPosModalOpen(true);
  }, [currentUser, loadData]);

  const handleSubmitSale = async (payload: NewSalePayload) => {
    if (currentUser?.role === "consultoria") {
      throw new Error("Acesso Somente Leitura: O perfil de Consultoria não pode registrar vendas.");
    }
    // Validação estrita: trava caso o caixa esteja fechado
    const activeShift = getCurrentShift();
    if (!activeShift) {
      setCurrentShift(null);
      setPosModalOpen(false);
      setCashShiftModalOpen(true);
      throw new Error("O caixa está fechado! Abra o caixa informando o fundo de troco antes de registrar vendas.");
    }
    const updated = await createNewSale(
      {
        ...payload,
        empresaId: payload.empresaId || activeCompany.id,
      },
      activeCompany.id
    );
    setSnapshot(updated);
  };

  const handleCancelSale = async (
    vendaId: string,
    motivo: string,
    devolverAoEstoque: boolean
  ) => {
    if (currentUser?.role === "consultoria") {
      alert("Acesso Somente Leitura: Consultores não podem cancelar ou estornar vendas.");
      return;
    }
    const updated = await cancelOrRefundSale(vendaId, motivo, devolverAoEstoque);
    setSnapshot(updated);
  };

  const handleCompletePendingSale = async (vendaId: string) => {
    const updated = await completePendingSale(vendaId);
    setSnapshot(updated);
  };

  const handleUpdateStock = async (
    produtoId: string,
    newQty: number,
    auditInfo?: {
      adminNome?: string;
      motivo?: string;
      observacoes?: string;
    }
  ) => {
    if (currentUser?.role === "consultoria") {
      alert("Acesso Somente Leitura: O perfil de Consultoria não tem permissão para alterar saldos de estoque.");
      return;
    }
    const updated = await updateProductStock(produtoId, newQty, auditInfo);
    setSnapshot(updated);
  };

  const handleCreateProduct = async (payload: NewProductPayload): Promise<void> => {
    const { snapshot: updated, newProduct } = await createNewProduct(payload, activeCompany?.id);
    setSnapshot(updated);
    setSelectedProductId(newProduct.id);
    if (payload.goToRecipe) {
      setActiveSection("fichas");
    }
  };

  const handleDeleteProduct = async (produtoId: string) => {
    if (currentUser?.role === "consultoria") {
      alert("Acesso Somente Leitura: Consultores não têm permissão para excluir produtos.");
      return;
    }
    const updated = await deleteProduct(produtoId, activeCompany?.id);
    setSnapshot(updated);
  };

  const handleSaveFicha = async (
    ficha: FichaTecnicaProduto,
    novoPrecoVenda?: number,
    novoNomeProduto?: string
  ) => {
    const updated = await saveProductFichaTecnica(
      ficha,
      novoPrecoVenda,
      activeCompany?.id,
      novoNomeProduto
    );
    setSnapshot(updated);
  };

  const handleSaveBatchFichas = async (
    updatedFichas: FichaTecnicaProduto[]
  ) => {
    const updated = await saveBatchFichasTecnicas(updatedFichas, activeCompany?.id);
    setSnapshot(updated);
  };

  const handleApplyPaidPriceToRecipes = async (
    insumoNome: string,
    novoPrecoUnit: number
  ) => {
    if (!snapshot) return;
    const normTarget = insumoNome.toLowerCase().trim();

    const updatedFichas = snapshot.fichasTecnicas.map((ficha) => {
      let changed = false;
      const updatedIngredientes = ficha.ingredientes.map((ing) => {
        const normIng = ing.nome.toLowerCase().trim();
        if (normIng.includes(normTarget) || normTarget.includes(normIng)) {
          changed = true;
          return {
            ...ing,
            custo_receita: Number(novoPrecoUnit.toFixed(2)),
          };
        }
        return ing;
      });

      if (!changed) return ficha;
      return {
        ...ficha,
        ingredientes: updatedIngredientes,
      };
    });

    const fresh = await saveBatchFichasTecnicas(updatedFichas);
    setSnapshot(fresh);
  };

  const handleResetDemo = () => {
    const fresh = resetLocalDemoData();
    setSnapshot(fresh);
  };

  const analytics = useMemo(() => {
    if (!snapshot) return null;
    return computeDashboardAnalytics(snapshot, dateFilter, ifoodFeePct);
  }, [snapshot, dateFilter, ifoodFeePct]);

  // Se o link aberto for um Comprovante Digital do Cliente (?recibo_d=...)
  if (customerReceipt) {
    return (
      <CustomerReceiptView
        venda={customerReceipt}
        onClose={() => {
          setCustomerReceipt(null);
          const cleanUrl = window.location.origin + window.location.pathname;
          window.history.replaceState({}, document.title, cleanUrl);
        }}
        isStandalone={true}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex w-full max-w-[100vw] overflow-x-hidden">
      <OtaUpdateBanner />
      {/* 1. Desktop & Tablet Sidebar */}
      <AppSidebar
        activeTab={activeSection}
        onSelectTab={(tab) => {
          if (currentUser?.role === "operador_caixa") {
            setActiveSection("inicio");
            return;
          }
          if (tab === "ia") {
            setActiveSection("gestao");
            setGestaoSubTab("ia");
          } else if (tab === "auditoria") {
            setActiveSection("gestao");
            setGestaoSubTab("auditoria");
          } else {
            setActiveSection(tab as any);
          }
        }}
        onOpenPos={handleOpenPos}
        onOpenStockModal={() => {
          setModalTab("estoque");
          setModalOpen(true);
        }}
        onOpenInvoiceModal={() => setInvoiceModalOpen(true)}
        onOpenSettingsModal={() => setSettingsModalOpen(true)}
        onOpenInstallModal={() => setInstallModalOpen(true)}
        isPwaInstalled={isPwaInstalled}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onRefresh={handleHardReload}
        isRefreshing={isRefreshing}
        dataSource={snapshot?.source || "demo_local"}
        currentUser={currentUser}
        companyName={activeCompany.nome}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        onOpenMasterPanel={() => setMasterModalOpen(true)}
      />

      {/* 2. Main Body Container (Adaptive to Sidebar) */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-hidden">
        <DesktopModeNotice />

        {/* Mobile Header (Sticky at top on phones and tablets) */}
        <div className="lg:hidden">
          <Header
            isDark={isDark}
            companyName={activeCompany.nome}
            onToggleTheme={() => setIsDark((prev) => !prev)}
            onOpenNewSale={handleOpenPos}
            onOpenStockModal={() => {
              setModalTab("estoque");
              setModalOpen(true);
            }}
            onOpenInstallModal={() => setInstallModalOpen(true)}
            onOpenInvoiceModal={() => setInvoiceModalOpen(true)}
            onOpenSettingsModal={() => setSettingsModalOpen(true)}
            isPwaInstalled={isPwaInstalled}
            onRefresh={handleHardReload}
            isRefreshing={isRefreshing}
            dataSource={snapshot?.source || "demo_local"}
            currentUser={currentUser}
            onOpenAuth={() => setAuthModalOpen(true)}
            onLogout={handleLogout}
            onOpenMasterPanel={() => setMasterModalOpen(true)}
          />
        </div>

        {/* Desktop Top Header Bar (Breadcrumb & Fast Actions - Desktop only >= 1024px) */}
        <header className="hidden lg:flex items-center justify-between border-b border-border/80 bg-card/75 backdrop-blur-md px-6 py-3.5 sticky top-0 z-20">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {currentUser?.role === "operador_caixa"
                ? "Frente de Caixa & Pedidos do Turno"
                : activeSection === "inicio"
                ? "Visão Geral & Faturamento"
                : activeSection === "clientes"
                ? activeCompany?.cupomConfig?.tipoCupom === "padrao_comercial"
                  ? "Clientes & Programa de Fidelidade (CRM)"
                  : "Passageiros & Passaporte da Estrada Real"
                : activeSection === "fichas"
                ? "Fichas Técnicas & DRE por Produto"
                : activeSection === "cotacoes"
                ? "Cotações de Preços & Mercados Locais"
                : activeSection === "pedidos_online"
                ? "Pedidos Online & Controle da Vitrine"
                : activeSection === "financeiro"
                ? "Gestão Financeira — DRE Contábil & DFC"
                : activeSection === "gestao"
                ? gestaoSubTab === "ia"
                  ? "PereiraLabs IA (Previsão & Lucro)"
                  : gestaoSubTab === "financeiro"
                  ? "Gestão Financeira — DRE Contábil & DFC"
                  : "Auditoria Física de Estoque"
                : "Painel Completo Unificado"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {currentUser?.role === "operador_caixa"
                ? "Lançamento ágil de vendas, recebimento via Pix Stone e impressão térmica"
                : activeSection === "inicio"
                ? "Indicadores do dia, gráficos de vendas e reposição de estoque"
                : activeSection === "clientes"
                ? activeCompany?.cupomConfig?.tipoCupom === "padrao_comercial"
                  ? "Gestão de clientes cadastrados, histórico de consumo e fidelização"
                  : "Gestão de passageiros frequentes, paradas carimbadas e incentivo a novas viagens"
                : activeSection === "fichas"
                ? "Custos dos ingredientes, margem iFood vs Balcão e engenharia de receitas"
                : activeSection === "cotacoes"
                ? "Pesquisa de preços com scanner GTIN, listas de compras e NF-e"
                : activeSection === "pedidos_online"
                ? "Pedidos Online & Controle da Vitrine"
                : activeSection === "financeiro"
                ? "Contas a pagar e receber, despesas fixas, DRE Completa e Fluxo de Caixa (DFC)"
                : activeSection === "gestao"
                ? "Consultoria de inteligência artificial, controle financeiro e auditoria de estoque"
                : "Visão panorâmica de todos os módulos"}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Indicador de Status do Caixa / Abertura & Fechamento */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCashShiftModalOpen(true)}
              className="gap-2 text-xs font-semibold"
            >
              {currentShift ? (
                <>
                  <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    Caixa Aberto ({currentShift.operadorNome})
                  </span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 text-amber-500" />
                  <span className="text-muted-foreground">Caixa Fechado</span>
                </>
              )}
            </Button>

            {currentUser?.role !== "operador_caixa" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setModalTab("estoque");
                    setModalOpen(true);
                  }}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <PackagePlus className="h-4 w-4 text-primary" />
                  <span>Repor Estoque</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setInvoiceModalOpen(true)}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <Receipt className="h-4 w-4 text-primary" />
                  <span>Importar NF-e</span>
                </Button>
              </>
            )}

            <Button
              variant="default"
              size="sm"
              onClick={handleOpenPos}
              className="bg-primary text-primary-foreground font-bold shadow-sm hover:bg-primary/90 gap-1.5 text-xs"
            >
              <QrCode className="h-4 w-4" />
              <span>Novo Pedido / PDV</span>
            </Button>

            {isPereiraLabsMaster(currentUser) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setMasterModalOpen(true)}
                title="Painel Master PereiraLabs (Gestão Multi-Empresa SaaS - Exclusivo PereiraLabs)"
                className="gap-1.5 text-xs font-bold border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 shadow-sm"
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                <span>Painel Master</span>
              </Button>
            )}
          </div>
        </header>

        {/* Dynamic Screen View Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-4 sm:px-6 lg:px-8 pb-32 lg:pb-12 min-w-0 max-w-full overflow-x-hidden">
          {!analytics || !snapshot ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-border bg-card text-sm text-muted-foreground">
              Carregando indicadores de {BRAND_CONFIG.companyName}...
            </div>
          ) : (
            <>
              {/* TELA 1: INÍCIO (Overview) */}
              {(activeSection === "inicio" || activeSection === "completo") && (
                <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
                  {/* Turno de Caixa Bar (Abertura / Fechamento de Caixa) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs w-full max-w-full overflow-hidden min-w-0">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                          currentShift
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25"
                        }`}
                      >
                        {currentShift ? (
                          <Unlock className="h-6 w-6" />
                        ) : (
                          <Lock className="h-6 w-6" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              currentShift
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {currentShift ? "Caixa Aberto" : "Caixa Fechado"}
                          </span>
                          {currentShift && (
                            <span className="text-xs text-muted-foreground truncate">
                              Turno de <strong>{currentShift.operadorNome}</strong> • Aberto às{" "}
                              {new Date(currentShift.dataAbertura).toLocaleTimeString("pt-BR", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 break-words">
                          {currentShift
                            ? `Fundo de troco inicial: ${formatCurrency(
                                currentShift.abertura.totalFundoTroco
                              )} (Cédulas: ${formatCurrency(
                                currentShift.abertura.dinheiroCedulas
                              )} | Moedas: ${formatCurrency(
                                currentShift.abertura.moedas
                              )}${
                                currentShift.abertura.maquininhaCartaoInicial > 0
                                  ? ` | Maquininha: ${formatCurrency(
                                      currentShift.abertura.maquininhaCartaoInicial
                                    )}`
                                  : ""
                              })`
                            : "Nenhum turno de vendas ativo no momento. Faça a conferência de troco para abrir."}
                        </p>
                      </div>
                    </div>

                    <Button
                      variant={currentShift ? "outline" : "default"}
                      size="sm"
                      onClick={() => setCashShiftModalOpen(true)}
                      className={
                        currentShift
                          ? "border-rose-500/30 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 font-bold gap-1.5 self-start sm:self-auto"
                          : "bg-emerald-600 text-white hover:bg-emerald-700 font-bold gap-1.5 shadow-sm self-start sm:self-auto"
                      }
                    >
                      {currentShift ? (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>Encerrar / Fechar Caixa</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="h-4 w-4" />
                          <span>Abrir Caixa (Contagem de Troco)</span>
                        </>
                      )}
                    </Button>
                  </div>

                  {currentUser?.role === "operador_caixa" ? (
                    <>
                      {/* Cashier Welcome & Fast Action Banner */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-primary/30 bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-rose-500/5 p-6 shadow-sm">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="flex h-3 w-3 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-bold uppercase tracking-wider text-primary">
                              Frente de Caixa Ativo
                            </span>
                          </div>
                          <h3 className="text-lg font-black text-foreground">
                            Olá, {currentUser.name}!
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Registre novos pedidos de geladinhos com cálculo automático, Pix Stone e comprovante.
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={handleOpenPos}
                          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-rose-500/25 hover:scale-[1.02] active:scale-[0.98] transition-all"
                        >
                          <QrCode className="h-5 w-5" />
                          <span>Abrir Novo Pedido / PDV</span>
                        </button>
                      </div>

                      {/* Cashier Operational Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
                          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            Pedidos Concluídos
                          </p>
                          <p className="text-3xl font-black text-foreground mt-2">
                            {analytics.kpis.totalPedidosConcluidos}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Total de vendas registradas no período
                          </p>
                        </div>

                        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
                          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            Faturamento do Caixa
                          </p>
                          <p className="text-3xl font-black text-rose-600 dark:text-rose-400 mt-2">
                            {formatCurrency(analytics.kpis.faturamentoTotal)}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Recebido em Pix, Dinheiro e Cartão
                          </p>
                        </div>

                        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:col-span-2 lg:col-span-1">
                          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                            Ticket Médio
                          </p>
                          <p className="text-3xl font-black text-foreground mt-2">
                            {formatCurrency(analytics.kpis.ticketMedio)}
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Média por pedido atendido
                          </p>
                        </div>
                      </div>

                      {/* Cashier Dual Assistance: Top 5 Sabores Mais Vendidos & Divisão por Forma de Pagamento */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* 1. Top 5 Sabores Mais Vendidos (Sugestões para o Cliente) */}
                        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between pb-3 border-b border-border/60">
                              <div className="flex items-center gap-2">
                                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                                  <Award className="h-4 w-4" />
                                </div>
                                <div>
                                  <h4 className="text-sm font-bold text-foreground">
                                    Top 5 Sabores Mais Vendidos
                                  </h4>
                                  <p className="text-[11px] text-muted-foreground">
                                    Sugira estes campeões de venda para clientes indecisos
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full uppercase">
                                Sugestões
                              </span>
                            </div>

                            <div className="divide-y divide-border/50 mt-2">
                              {analytics.topFlavors.slice(0, 5).map((flavor, index) => {
                                const medals = ["🥇", "🥈", "🥉", "4º", "5º"];
                                return (
                                  <div
                                    key={flavor.produto_id}
                                    className="flex items-center justify-between py-2.5 hover:bg-secondary/20 rounded-lg px-2 -mx-2 transition-colors cursor-pointer group"
                                    onClick={handleOpenPos}
                                    title="Clique para abrir venda deste sabor no PDV"
                                  >
                                    <div className="flex items-center gap-3">
                                      <span className="text-base font-extrabold w-6 text-center">
                                        {medals[index] || `${index + 1}º`}
                                      </span>
                                      <div>
                                        <p className="text-xs font-bold text-foreground group-hover:text-primary transition-colors">
                                          {flavor.nome}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                          {flavor.quantidade} vendidos • {formatCurrency(flavor.faturamento)}
                                        </p>
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-bold text-primary group-hover:underline">
                                      + Vender
                                    </span>
                                  </div>
                                );
                              })}
                              {analytics.topFlavors.length === 0 && (
                                <p className="text-xs text-muted-foreground py-4 text-center italic">
                                  Nenhum sabor vendido ainda no período.
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="pt-3 border-t border-border/50 text-[11px] text-muted-foreground italic flex items-center justify-between">
                            <span>💡 Dica: Geladinhos artesanais de 150ml da Roze encantam pelo sabor!</span>
                          </div>
                        </div>

                        {/* 2. Divisão por Forma de Pagamento */}
                        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between pb-3 border-b border-border/60">
                              <div className="flex items-center gap-2">
                                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
                                  <CreditCard className="h-4 w-4" />
                                </div>
                                <div>
                                  <h4 className="text-sm font-bold text-foreground">
                                    Divisão por Forma de Pagamento
                                  </h4>
                                  <p className="text-[11px] text-muted-foreground">
                                    Resumo das entradas do caixa por meio de recebimento
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full uppercase">
                                Resumo
                              </span>
                            </div>

                            <div className="space-y-3 mt-3">
                              {analytics.paymentDistribution.map((pay) => {
                                const icons: Record<string, string> = {
                                  Pix: "📱",
                                  Dinheiro: "💵",
                                  Cartao_Credito: "💳",
                                  Cartao_Debito: "💳",
                                };
                                return (
                                  <div key={pay.metodo} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                                        <span>{icons[pay.metodo] || "💰"}</span>
                                        <span>{pay.label}</span>
                                        <span className="text-[11px] text-muted-foreground font-normal">
                                          ({pay.quantidadeVendas} {pay.quantidadeVendas === 1 ? "venda" : "vendas"})
                                        </span>
                                      </span>
                                      <span className="font-extrabold text-foreground">
                                        {formatCurrency(pay.valor)} ({pay.percentual}%)
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                                      <div
                                        className="h-full bg-primary rounded-full transition-all"
                                        style={{ width: `${Math.min(100, Math.max(0, pay.percentual))}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                              {analytics.paymentDistribution.length === 0 && (
                                <p className="text-xs text-muted-foreground py-4 text-center italic">
                                  Nenhum pagamento registrado no período.
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-border/50 flex items-center justify-between text-xs font-bold text-foreground">
                            <span>Total Geral em Caixa:</span>
                            <span className="text-rose-600 dark:text-rose-400 text-sm font-black">
                              {formatCurrency(analytics.kpis.faturamentoTotal)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Cashier Recent Sales & Stock Availability Table */}
                      <TablesSection
                        ultimasVendas={analytics.ultimasVendas}
                        reposicaoEstoque={analytics.reposicaoEstoque}
                        fichasTecnicas={snapshot?.fichasTecnicas || []}
                        userRole={currentUser?.role}
                        onQuickStockChange={handleUpdateStock}
                        onOpenStockModal={() => {
                          setModalTab("estoque");
                          setModalOpen(true);
                        }}
                        onCancelSale={handleCancelSale}
                      />

                      {/* Card de Entradas Pix (PagBank / Ton) + Reabertura de Vendas PDV Pendentes */}
                      <PixEntriesCard
                        empresaId={activeCompany.id}
                        compact
                        pendingPdvSales={analytics.ultimasVendas.filter((v) => v.status === "pendente")}
                        onReopenAndCompletePendingSale={handleCompletePendingSale}
                      />
                    </>
                  ) : (
                    <>
                      {/* Global Date Filter Bar */}
                      <DateFilterBar
                        dateFilter={dateFilter}
                        onSelectPreset={handleSelectPreset}
                        onCustomDateChange={handleCustomDateChange}
                        onOpenStockModal={() => {
                          setModalTab("estoque");
                          setModalOpen(true);
                        }}
                      />

                      {/* Real Data Clean Slate Banner */}
                      {analytics.kpis.totalPedidosConcluidos === 0 && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 text-xs">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <ShieldCheck className="h-4 w-4" />
                            </div>
                            <div>
                              <h4 className="font-bold text-foreground">
                                Modo 100% Dados Reais Ativado
                              </h4>
                              <p className="text-muted-foreground">
                                Todos os dados fictícios foram excluídos. Lance vendas reais no botão <strong>"Novo Pedido / Frente de Caixa (PDV)"</strong> para movimentar seus gráficos e relatórios!
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleOpenPos}
                            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl bg-primary px-3.5 py-1.5 font-bold text-primary-foreground shadow-sm hover:opacity-90 transition-all"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>Novo Pedido / PDV</span>
                          </button>
                        </div>
                      )}

                      {/* Atalho Rápido ao CRM & Fidelidade de Passageiros */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent p-3.5 text-xs shadow-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            {activeCompany?.cupomConfig?.tipoCupom === "padrao_comercial" ? (
                              <Users className="h-4 w-4" />
                            ) : (
                              <Train className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-foreground flex items-center gap-2">
                              <span>
                                {activeCompany?.cupomConfig?.tipoCupom === "padrao_comercial"
                                  ? "Gestão de Clientes & Fidelidade"
                                  : "Passageiros & Passaporte da Estrada Real"}
                              </span>
                              <span className="rounded-full bg-secondary text-secondary-foreground text-[10px] py-0.5 px-2 font-bold border border-border/60">
                                CRM
                              </span>
                            </h4>
                            <p className="text-[11px] text-muted-foreground truncate">
                              Acompanhe selos, clientes próximos da cortesia e envie mensagens no WhatsApp com 1 clique.
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveSection("clientes")}
                          className="shrink-0 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 font-bold gap-1.5 text-xs"
                        >
                          <span>Ver {activeCompany?.cupomConfig?.tipoCupom === "padrao_comercial" ? "Clientes" : "Passageiros"}</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {/* 5 KPIs */}
                      <KpiCards
                        kpis={analytics.kpis}
                        onClickLowStock={() => {
                          setTimeout(() => {
                            const el = document.getElementById("tabelas-operacionais");
                            el?.scrollIntoView({ behavior: "smooth" });
                          }, 50);
                        }}
                      />

                      {/* 5 Charts */}
                      <ChartsSection
                        dailySales={analytics.dailySales}
                        topFlavors={analytics.topFlavors}
                        paymentDistribution={analytics.paymentDistribution}
                        channelDistribution={analytics.channelDistribution}
                        inventoryByFlavor={analytics.inventoryByFlavor}
                        drePorProduto={analytics.drePorProduto}
                      />

                      {/* 2 Operational Tables */}
                      <TablesSection
                        key={`tables-${activeCompany.id}`}
                        ultimasVendas={analytics.ultimasVendas}
                        reposicaoEstoque={analytics.reposicaoEstoque}
                        fichasTecnicas={snapshot?.fichasTecnicas || []}
                        userRole={currentUser?.role}
                        onQuickStockChange={handleUpdateStock}
                        onOpenStockModal={() => {
                          setModalTab("estoque");
                          setModalOpen(true);
                        }}
                        onCancelSale={handleCancelSale}
                      />

                      {/* Card de Entradas Pix (PagBank / Ton) na Visão Geral */}
                      <PixEntriesCard
                        key={`pix-home-${activeCompany.id}`}
                        empresaId={activeCompany.id}
                        compact
                        pendingPdvSales={analytics.ultimasVendas.filter((v) => v.status === "pendente")}
                        onReopenAndCompletePendingSale={handleCompletePendingSale}
                      />
                    </>
                  )}
                </div>
              )}

              {/* TELA 2: PRODUÇÃO & FICHAS */}
              {(activeSection === "fichas" || activeSection === "completo") && (
                <div className="space-y-6">
                  <TechnicalSheetAndDreSection
                    key={`fichas-${activeCompany.id}`}
                    empresaId={activeCompany.id}
                    produtos={snapshot.produtos}
                    fichasTecnicas={snapshot.fichasTecnicas}
                    drePorProduto={analytics.drePorProduto}
                    dreConsolidada={analytics.dreConsolidada}
                    selectedProductId={selectedProductId}
                    onSelectProductId={setSelectedProductId}
                    onSaveFicha={handleSaveFicha}
                    ifoodFeePct={ifoodFeePct}
                    onChangeIfoodFeePct={handleChangeIfoodFeePct}
                    onOpenInvoiceModal={() => setInvoiceModalOpen(true)}
                    onOpenCreateProduct={() => {
                      setCreateProductModalOpen(true);
                    }}
                    onDeleteProduct={handleDeleteProduct}
                    onOpenCulinaryStudio={(flavor) => {
                      setCulinaryStudioFlavor(flavor);
                      setCulinaryStudioOpen(true);
                    }}
                  />
                </div>
              )}

              {/* TELA 3: COTAÇÕES & COMPRAS */}
              {(activeSection === "cotacoes" || activeSection === "completo") && (
                <div className="space-y-6">
                  <LocalMarketAndInvoicesSection
                    key={`cotacoes-${activeCompany.id}`}
                    empresaId={activeCompany.id}
                    onOpenInvoiceModal={() => setInvoiceModalOpen(true)}
                    fichasTecnicas={snapshot.fichasTecnicas}
                    reposicaoEstoque={analytics.reposicaoEstoque}
                    onApplyPaidPriceToRecipes={handleApplyPaidPriceToRecipes}
                  />
                </div>
              )}

              {/* TELA 4: GESTÃO, IA & FINANCEIRO */}
              {(activeSection === "gestao" || activeSection === "completo") && (
                <div className="space-y-6">
                  {/* Segment Switcher inside Gestão */}
                  {activeSection === "gestao" && (
                    <div className="flex items-center justify-center sm:justify-start overflow-x-auto">
                      <div className="inline-flex flex-wrap rounded-xl border border-border/80 bg-card p-1 shadow-sm gap-1">
                        <button
                          type="button"
                          onClick={() => setGestaoSubTab("pedidos_online")}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                            gestaoSubTab === "pedidos_online"
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <Globe className="h-4 w-4 text-amber-500" />
                          <span>Pedidos do Site</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setGestaoSubTab("financeiro")}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                            gestaoSubTab === "financeiro"
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <Wallet className="h-4 w-4 text-emerald-500" />
                          <span>Financeiro (DRE &amp; DFC)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setGestaoSubTab("ia")}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                            gestaoSubTab === "ia"
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <Sparkles className="h-4 w-4 text-amber-400" />
                          <span>PereiraLabs IA</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setGestaoSubTab("auditoria")}
                          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                            gestaoSubTab === "auditoria"
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>Auditoria de Estoque</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {(activeSection === "completo" || gestaoSubTab === "pedidos_online") && (
                    <OnlineOrdersSection
                      key={`online-${activeCompany.id}`}
                      empresaId={activeCompany.id}
                      empresaNome={activeCompany.nome}
                      inventoryByFlavor={analytics.inventoryByFlavor}
                      onNavigateToStock={() => {
                        setActiveSection("gestao");
                        setGestaoSubTab("auditoria");
                      }}
                      onConvertOrderToSale={handleSubmitSale}
                    />
                  )}

                  {(activeSection === "completo" || gestaoSubTab === "financeiro") && (
                    <FinanceSection
                      key={`fin-${activeCompany.id}`}
                      empresaId={activeCompany.id}
                      empresaNome={activeCompany.nome}
                      analytics={analytics}
                      dateFilter={dateFilter}
                      currentShift={currentShift}
                      onOpenCashShift={() => setCashShiftModalOpen(true)}
                    />
                  )}

                  {(activeSection === "completo" || gestaoSubTab === "ia") && (
                    <AiIntelligenceSection
                      key={`ia-${activeCompany.id}`}
                      snapshot={snapshot}
                      analytics={analytics}
                      ifoodFeePct={ifoodFeePct}
                      onUpdateStock={handleUpdateStock}
                      onOpenInvoiceModal={() => setInvoiceModalOpen(true)}
                      companyName={activeCompany.nome}
                      onOpenCulinaryStudio={(flavor) => {
                        setCulinaryStudioFlavor(flavor);
                        setCulinaryStudioOpen(true);
                      }}
                    />
                  )}

                  {(activeSection === "completo" || gestaoSubTab === "auditoria") && (
                    <StockAuditSection
                      key={`auditoria-${activeCompany.id}`}
                      empresaId={activeCompany.id}
                      inventoryByFlavor={analytics.inventoryByFlavor}
                      onUpdateFlavorStock={handleUpdateStock}
                    />
                  )}
                </div>
              )}

              {/* TELA DEDICADA: PEDIDOS ONLINE & VITRINE */}
              {activeSection === "pedidos_online" && (
                <OnlineOrdersSection
                  key={`online-page-${activeCompany.id}`}
                  empresaId={activeCompany.id}
                  empresaNome={activeCompany.nome}
                  inventoryByFlavor={analytics.inventoryByFlavor}
                  onNavigateToStock={() => {
                    setActiveSection("gestao");
                    setGestaoSubTab("auditoria");
                  }}
                  onConvertOrderToSale={handleSubmitSale}
                />
              )}

              {/* TELA DEDICADA: FINANCEIRO (DRE & DFC) */}
              {activeSection === "financeiro" && (
                <FinanceSection
                  key={`fin-page-${activeCompany.id}`}
                  empresaId={activeCompany.id}
                  empresaNome={activeCompany.nome}
                  analytics={analytics}
                  dateFilter={dateFilter}
                  currentShift={currentShift}
                  onOpenCashShift={() => setCashShiftModalOpen(true)}
                />
              )}

              {/* TELA DE CRM: PASSAGEIROS & FIDELIDADE */}
              {activeSection === "clientes" && (
                <CustomersCrmView
                  key={`crm-${activeCompany.id}`}
                  empresaId={activeCompany.id}
                  activeCompany={activeCompany}
                />
              )}

              {/* TELA 6: CONSULTORIA PEREIRALABS */}
              {activeSection === "consultoria" && (
                <ConsultingSection
                  key={`consultoria-${activeCompany.id}`}
                  empresaId={activeCompany.id}
                  empresaNome={activeCompany.nome}
                  currentUser={currentUser}
                />
              )}
            </>
          )}
        </main>

        <footer className="mt-auto border-t border-border/60 bg-card/60 py-5 text-center text-xs text-muted-foreground">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <p>
                <strong className="text-foreground">
                  {activeCompany.nome}
                </strong>{" "}
                — {activeCompany.nicho || BRAND_CONFIG.tagline}
              </p>
              <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChangelogModalOpen(true)}
                  className="group inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer shadow-xs"
                  title={`Clique para ver as novidades da versão ${BRAND_CONFIG.appVersion}`}
                >
                  <span>v{BRAND_CONFIG.appVersion}</span>
                  <span className="text-[9px] font-normal opacity-85 group-hover:opacity-100">
                    • Novidades ✨
                  </span>
                </button>

                {!Capacitor.isNativePlatform() && (
                  <button
                    type="button"
                    onClick={handleHardReload}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/80 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground hover:bg-primary/20 hover:text-primary transition-all cursor-pointer shadow-xs"
                    title="Atualizar Aplicativo via OTA (Over-The-Air) forçando limpeza de cache"
                  >
                    <RefreshCw className="h-2.5 w-2.5" />
                    <span>Atualizar PWA</span>
                  </button>
                )}

                {!Capacitor.isNativePlatform() && (
                  <a
                    href={getOfficialApkDownloadUrl()}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition-all cursor-pointer shadow-xs"
                    title="Baixar arquivo APK oficial atualizado para Android"
                  >
                    <Download className="h-2.5 w-2.5" />
                    <span>Baixar APK Android (v{BRAND_CONFIG.appVersion})</span>
                  </a>
                )}

                <a
                  href="./privacy-policy.html"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/60 px-2.5 py-0.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span>Política de Privacidade</span>
                </a>
              </div>
            </div>

            {/* Informação Técnica e Precisa da Versão Instalada / em Execução */}
            <div className="rounded-xl border border-border/60 bg-background/50 px-3 py-1.5 text-[10px] font-mono text-muted-foreground flex flex-wrap items-center justify-center gap-2">
              <span>
                Versão: <strong className="text-foreground">v{BRAND_CONFIG.appVersion}</strong>
              </span>
              <span className="opacity-40">•</span>
              <span>
                Build: <strong className="text-foreground">{BRAND_CONFIG.buildNumber}</strong>
              </span>
              <span className="opacity-40">•</span>
              <span>
                Ambiente:{" "}
                <strong className="text-primary font-bold">
                  {Capacitor.isNativePlatform()
                    ? `Android Nativo (cód. ${BRAND_CONFIG.androidVersionCode})`
                    : "PWA Web App"}
                </strong>
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5 text-center mt-1">
              <p className="text-[11px] font-medium text-muted-foreground">
                Desenvolvido por:
              </p>
              <p className="text-xs font-bold text-primary">
                {BRAND_CONFIG.developerCredit.studio}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {BRAND_CONFIG.developerCredit.division}
              </p>
              <p className="text-[11px] font-semibold text-foreground/85">
                {BRAND_CONFIG.developerCredit.company}
              </p>
            </div>
          </div>
        </footer>
      </div>

      {/* 3. Mobile Bottom Navigation Bar */}
      <AppBottomNav
        activeTab={
          activeSection === "fichas"
            ? "fichas"
            : activeSection === "cotacoes"
            ? "cotacoes"
            : activeSection === "gestao"
            ? "gestao"
            : activeSection === "clientes"
            ? "clientes"
            : "inicio"
        }
        onSelectTab={(tab) => {
          if (currentUser?.role === "operador_caixa" && tab !== "inicio") {
            return;
          }
          setActiveSection(tab);
        }}
        onOpenPos={handleOpenPos}
        userRole={currentUser?.role || "admin"}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {analytics && (
        <PointOfSaleModal
          key={`pos-${activeCompany.id}`}
          isOpen={posModalOpen}
          onClose={() => setPosModalOpen(false)}
          inventoryByFlavor={analytics.inventoryByFlavor}
          onSubmitSale={handleSubmitSale}
          currentShift={currentShift}
          onOpenCashShift={() => setCashShiftModalOpen(true)}
          empresaId={activeCompany.id}
          permitirEstoqueNegativo={activeCompany.permitirEstoqueNegativo}
          onOpenCreateProduct={() => setCreateProductModalOpen(true)}
          onRefreshCatalog={() => loadData(true)}
          isRefreshingCatalog={isRefreshing}
        />
      )}

      <CreateProductModal
        key={`createprod-${activeCompany.id}`}
        isOpen={createProductModalOpen}
        onClose={() => setCreateProductModalOpen(false)}
        onCreateProduct={handleCreateProduct}
        productLabel={activeCompany?.nicho ? "Item / Produto" : BRAND_CONFIG.labels.productSingular}
      />

      {analytics && (
        <QuickOperationsModal
          key={`quickops-${activeCompany.id}`}
          isOpen={modalOpen}
          initialTab={modalTab}
          onClose={() => setModalOpen(false)}
          inventoryByFlavor={analytics.inventoryByFlavor}
          fichasTecnicas={snapshot?.fichasTecnicas || []}
          onSubmitSale={handleSubmitSale}
          onUpdateStock={handleUpdateStock}
          onCreateProduct={handleCreateProduct}
          onDeleteProduct={handleDeleteProduct}
          onResetDemoData={handleResetDemo}
          dataSource={snapshot?.source || "demo_local"}
          currentShift={currentShift}
          onOpenCashShift={() => setCashShiftModalOpen(true)}
        />
      )}

      {snapshot && (
        <InvoicePriceUpdaterModal
          isOpen={invoiceModalOpen}
          onClose={() => setInvoiceModalOpen(false)}
          fichasTecnicas={snapshot.fichasTecnicas}
          onSaveBatchFichas={handleSaveBatchFichas}
        />
      )}

      <InstallPwaModal
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        canTriggerNativeInstall={Boolean(deferredPrompt)}
        onTriggerNativeInstall={handleTriggerNativeInstall}
        isInstalled={isPwaInstalled}
      />

      <ErrorBoundary
        fallbackTitle="Falha ao abrir Configurações"
        onReset={() => setSettingsModalOpen(false)}
      >
        <CompanySettingsModal
          isOpen={settingsModalOpen}
          onClose={() => setSettingsModalOpen(false)}
          onConfigSaved={loadData}
        />
      </ErrorBoundary>

      <AuthScreen
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(user) => {
          setCurrentUser(user);
          setAuthModalOpen(false);
          if (user.empresaId) {
            setActiveCompanyId(user.empresaId);
          }
          loadData(true);

          // REQUISITO 2: Se o usuário logado for Administrador PereiraLabs, redirecionamento direto para a Área de Gestão de Faturamento / Painel Master
          if (isPereiraLabsMaster(user)) {
            setMasterModalOpen(true);
          } else if (user.role === "operador_caixa") {
            setActiveSection("inicio");
            handleOpenPos();
          } else {
            // Usuário comum (Cliente): segue para a dashboard da sua própria empresa
            setActiveSection("inicio");
          }
        }}
        canDismiss={Boolean(currentUser)}
      />

      <CashShiftModal
        isOpen={cashShiftModalOpen}
        onClose={() => setCashShiftModalOpen(false)}
        currentShift={currentShift}
        operadorNome={currentUser?.name || "Operador"}
        vendas={analytics?.ultimasVendas || []}
        empresaId={activeCompany.id}
        onShiftUpdated={(shift) => {
          setCurrentShift(shift);
          if (shift && shift.status === "aberto") {
            loadData(false);
            setPosModalOpen(true);
          }
        }}
      />

      <ChangelogModal
        isOpen={changelogModalOpen}
        onClose={() => setChangelogModalOpen(false)}
        onForceReload={handleHardReload}
      />

      <PereiraLabsMasterModal
        isOpen={masterModalOpen}
        onClose={() => setMasterModalOpen(false)}
        activeCompanyId={activeCompanyId}
        onSelectCompany={(id) => {
          setActiveCompanyId(id);
          loadData(true);
        }}
      />

      <CulinaryImageStudioModal
        isOpen={culinaryStudioOpen}
        onClose={() => setCulinaryStudioOpen(false)}
        fichasTecnicas={snapshot?.fichasTecnicas}
        initialFlavor={culinaryStudioFlavor}
        onOpenSettingsModal={() => setSettingsModalOpen(true)}
      />

      {/* Floating Refresh Success Toast */}
      {showRefreshToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-card/95 px-4 py-3 shadow-2xl backdrop-blur-md animate-in slide-in-from-bottom-4 duration-300">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-foreground">
              Painel Sincronizado com Sucesso!
            </p>
            <p className="text-[11px] text-muted-foreground">
              Estoque, DRE e indicadores atualizados em tempo real.
            </p>
          </div>
        </div>
      )}

      {/* Floating Admin Magic Sync Success Toast */}
      {syncSuccessToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-2xl border border-primary/50 bg-card/95 px-5 py-3.5 shadow-2xl backdrop-blur-md animate-in slide-in-from-top-4 duration-300 max-w-md">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-foreground">
              Sincronização com o Administrador Ativa!
            </p>
            <p className="text-[11px] text-muted-foreground">
              {syncSuccessToast}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
