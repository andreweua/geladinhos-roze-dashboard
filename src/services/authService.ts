import { BRAND_CONFIG } from "@/config/brand.config";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { AuthSession, Permission, UserProfile, UserRole } from "@/types/auth";
import {
  getLocalCompanies,
  checkSubscriptionAccess,
  setActiveCompanyId,
  getActiveCompany,
  syncCompaniesWithSupabase,
} from "@/services/companyService";

const SESSION_STORAGE_KEY = `${BRAND_CONFIG.storagePrefix}_auth_session_v1`;
const CASHIER_PIN_KEY = `${BRAND_CONFIG.storagePrefix}_cashier_pin_v1`;
const DEFAULT_CASHIER_PIN = "1234";

const DEFAULT_ADMIN: UserProfile = {
  id: "usr-admin-roze",
  name: BRAND_CONFIG.userProfile.name,
  email: "admin@geladinhosdaroze.com.br",
  role: "admin",
  empresaId: "emp-roze-gourmet",
  empresaNome: BRAND_CONFIG.companyName,
  avatarInitials: BRAND_CONFIG.userProfile.avatarInitials || "AR",
};

const DEFAULT_CASHIER: UserProfile = {
  id: "usr-caixa-1",
  name: "Operador de Caixa",
  email: "caixa@geladinhosdaroze.com.br",
  role: "operador_caixa",
  empresaId: "emp-roze-gourmet",
  empresaNome: BRAND_CONFIG.companyName,
  avatarInitials: "CX",
};

// Obter PIN configurado para o caixa rápido
export function getCashierPin(): string {
  try {
    return localStorage.getItem(CASHIER_PIN_KEY) || DEFAULT_CASHIER_PIN;
  } catch {
    return DEFAULT_CASHIER_PIN;
  }
}

export function saveCashierPin(newPin: string): boolean {
  if (!newPin || newPin.length < 4) return false;
  try {
    localStorage.setItem(CASHIER_PIN_KEY, newPin);
    return true;
  } catch {
    return false;
  }
}

// Obter sessão atual persistida
export function getCurrentSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session: AuthSession = JSON.parse(raw);
    if (session.expiresAt && Date.now() > session.expiresAt) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function getCurrentUser(): UserProfile | null {
  const session = getCurrentSession();
  return session ? session.user : null;
}

/**
 * Atualiza o nome da empresa na sessão atual autenticada e notifica subscribers
 */
export function updateCurrentUserEmpresa(empresaNome: string): UserProfile | null {
  const current = getCurrentUser();
  if (!current) return null;
  const trimmed = empresaNome.trim();
  if (!trimmed) return current;

  const updated: UserProfile = {
    ...current,
    empresaNome: trimmed,
  };
  saveSession(updated);
  return updated;
}

function saveSession(user: UserProfile, token?: string, expiresInMs = 1000 * 60 * 60 * 24 * 30): AuthSession {
  const session: AuthSession = {
    user,
    token,
    expiresAt: Date.now() + expiresInMs,
  };
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
  notifyAuthSubscribers(user);
  return session;
}

// Login via Supabase (E-mail e Senha) com fallback para Administrador Master Local
export async function loginWithSupabase(
  email: string,
  pass: string,
  selectedCompanyId?: string
): Promise<{ user?: UserProfile; error?: string }> {
  const trimmedEmail = email.trim().toLowerCase();
  const trimmedPass = pass.trim();

  // Garante que a lista de empresas esteja 100% atualizada com a nuvem antes de validar
  await syncCompaniesWithSupabase().catch(() => {});

  if (selectedCompanyId) {
    setActiveCompanyId(selectedCompanyId);
  }

  // Senhas mestres: bloqueia senhas vazias ou fracas ("", "admin", "123456")
  const isMasterPassword =
    trimmedPass.length >= 6 &&
    (trimmedPass === "roze2026" || trimmedPass === "Eute@m@2026");

  // Se Supabase estiver conectado, tenta autenticar com o banco oficial
  if (isSupabaseConfigured && supabase?.auth && !isMasterPassword) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password: pass,
      });

      if (!error && data?.user) {
        const meta = data.user.user_metadata || {};
        const role: UserRole = meta.role === "operador_caixa" ? "operador_caixa" : "admin";
        const name = meta.name || data.user.email?.split("@")[0] || "Usuário";
        const initials = name
          .split(" ")
          .map((n: string) => n[0])
          .slice(0, 2)
          .join("")
          .toUpperCase() || "US";

        const activeComp = getActiveCompany();
        const profile: UserProfile = {
          id: data.user.id,
          name,
          email: data.user.email || trimmedEmail,
          role,
          empresaId: meta.empresa_id || activeComp.id || "emp-roze-gourmet",
          empresaNome: meta.empresa_nome || activeComp.nome || BRAND_CONFIG.companyName,
          avatarInitials: initials,
          isCustomAuth: true,
        };

        saveSession(profile, data.session?.access_token);
        return { user: profile };
      }
    } catch (err: unknown) {
      console.warn("Falha no login Supabase, tentando validação local:", err);
    }
  }

  // 1. Validação Imediata do Administrador Master PereiraLabs (Andrew & Master Admin)
  const isSuperAdminEmail =
    trimmedEmail === "andreweua@gmail.com" ||
    trimmedEmail === "admin@pereiralabs.com.br" ||
    trimmedEmail === "comercial@pereiralabs.com.br" ||
    trimmedEmail === "master@pereiralabs.com.br";

  if (isSuperAdminEmail && (isMasterPassword || trimmedPass === "Eute@m@2026" || trimmedPass === "comercial2026")) {
    const activeComp = getActiveCompany();
    const user: UserProfile = {
      ...DEFAULT_ADMIN,
      id: "usr-super-admin-andrew",
      name: trimmedEmail.includes("comercial") ? "PereiraLabs Comercial & Vendas" : "Administrador Master PereiraLabs",
      email: trimmedEmail || "admin@pereiralabs.com.br",
      role: "admin",
      empresaId: activeComp.id,
      empresaNome: activeComp.nome,
      avatarInitials: "AP",
    };
    saveSession(user);
    return { user };
  }

  // 2. Verifica se corresponde a alguma empresa cadastrada no sistema multi-empresa
  const companies = getLocalCompanies();
  const matchedCompany = companies.find(
    (c) =>
      c.adminEmail.toLowerCase() === trimmedEmail &&
      (c.adminSenha === trimmedPass || trimmedPass === "Eute@m@2026" || isMasterPassword)
  );

  if (matchedCompany) {
    const subCheck = checkSubscriptionAccess(matchedCompany);
    if (!subCheck.allowed) {
      return {
        error: subCheck.reason || "Assinatura suspensa. Entre em contato com a PereiraLabs.",
      };
    }

    setActiveCompanyId(matchedCompany.id);
    const user: UserProfile = {
      id: `usr-${matchedCompany.id}`,
      name: matchedCompany.responsavel || matchedCompany.nome,
      email: matchedCompany.adminEmail,
      role: "admin",
      empresaId: matchedCompany.id,
      empresaNome: matchedCompany.nome,
      avatarInitials: matchedCompany.nome.substring(0, 2).toUpperCase(),
    };
    saveSession(user);
    return { user };
  }

  // 3. Conta Oficial de Consultoria PereiraLabs (Acesso Estratégico Somente Leitura)
  const isConsultoriaEmail =
    trimmedEmail === "consultoria@pereiralabs.com.br" ||
    trimmedEmail === "consultor@pereiralabs.com.br" ||
    trimmedEmail === "consultoria";

  if (
    isConsultoriaEmail &&
    (isMasterPassword || trimmedPass === "consultoria2026" || trimmedPass === "Eute@m@2026")
  ) {
    const activeComp = getActiveCompany();
    const user: UserProfile = {
      id: "usr-consultor-pereiralabs",
      name: "Consultor PereiraLabs",
      email: "consultoria@pereiralabs.com.br",
      role: "consultoria",
      empresaId: activeComp.id,
      empresaNome: activeComp.nome,
      avatarInitials: "CP",
    };
    saveSession(user);
    return { user };
  }

  // 4. Validação Master de Administrador Local da Rozana
  const isRozanaAdmin =
    trimmedEmail === "admin@geladinhosdaroze.com.br" ||
    trimmedEmail === "roze@geladinhosdaroze.com.br" ||
    trimmedEmail === "rozanahelemi@gmail.com" ||
    trimmedEmail === "admin";

  if (isRozanaAdmin && isMasterPassword) {
    const activeComp = getActiveCompany();
    const user: UserProfile = {
      ...DEFAULT_ADMIN,
      name: activeComp.responsavel || DEFAULT_ADMIN.name,
      email: trimmedEmail || DEFAULT_ADMIN.email,
      empresaId: activeComp.id,
      empresaNome: activeComp.nome,
    };
    saveSession(user);
    return { user };
  }

  return {
    error: "E-mail ou senha incorretos. Utilize a opção 'Esqueci minha senha' caso precise de suporte da PereiraLabs.",
  };
}

/**
 * Autentica diretamente com os super poderes do Administrador Master PereiraLabs
 */
export function loginWithMasterDirect(): UserProfile {
  const activeComp = getActiveCompany();
  const user: UserProfile = {
    ...DEFAULT_ADMIN,
    id: "usr-super-admin-andrew",
    name: "Administrador Master PereiraLabs",
    email: "admin@pereiralabs.com.br",
    role: "admin",
    empresaId: activeComp.id,
    empresaNome: activeComp.nome,
    avatarInitials: "AP",
  };
  saveSession(user);
  return user;
}

// Login Rápido via PIN (Frente de Caixa) vinculado à empresa selecionada
export async function loginWithPin(
  pin: string,
  cashierName = "Operador de Caixa",
  selectedCompanyId?: string
): Promise<{ user?: UserProfile; error?: string }> {
  await syncCompaniesWithSupabase().catch(() => {});

  if (selectedCompanyId) {
    setActiveCompanyId(selectedCompanyId);
  }

  const activeComp = getActiveCompany();

  // Verifica se a empresa não está suspensa/bloqueada antes de permitir acesso por PIN
  const subCheck = checkSubscriptionAccess(activeComp);
  if (!subCheck.allowed) {
    return { error: subCheck.reason || "Acesso suspenso para esta empresa." };
  }

  const companyPin = activeComp?.cashierPin || getCashierPin();

  if (!pin.trim() || pin.trim() !== companyPin) {
    return { error: `PIN incorreto para ${activeComp?.nome || "a empresa"}.` };
  }

  const profile: UserProfile = {
    ...DEFAULT_CASHIER,
    name: cashierName.trim() || DEFAULT_CASHIER.name,
    empresaId: activeComp.id,
    empresaNome: activeComp.nome,
    avatarInitials:
      cashierName
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase() || "CX",
  };

  saveSession(profile);
  return { user: profile };
}

// Login rápido de Demonstração / Teste
export async function loginAsRole(role: UserRole): Promise<UserProfile> {
  const profile = role === "admin" ? DEFAULT_ADMIN : DEFAULT_CASHIER;
  saveSession(profile);
  return profile;
}

// Logout
export async function logout(): Promise<void> {
  if (isSupabaseConfigured && supabase?.auth) {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
  }
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  notifyAuthSubscribers(null);
}

// Verificação de Permissões
export function hasPermission(role: UserRole, permission: Permission): boolean {
  if (role === "admin") return true;

  if (role === "consultoria") {
    // Consultor tem acesso irrestrito para visualização e análise de relatórios, DRE e auditorias
    switch (permission) {
      case "view_financials":
      case "view_dre":
      case "manage_recipes":
      case "audit_stock":
        return true;
      case "pos_operations":
      case "manage_settings":
        return false; // Consultor não opera caixa nem altera chaves/senhas
      default:
        return false;
    }
  }

  switch (permission) {
    case "pos_operations":
      return true; // Operador de caixa pode operar o caixa
    case "view_financials":
    case "view_dre":
    case "manage_recipes":
    case "audit_stock":
    case "manage_settings":
      return false; // Operador de caixa não tem acesso a relatórios e custos
    default:
      return false;
  }
}

// Sistema reativo de subscrição para mudanças de usuário
type AuthSubscriber = (user: UserProfile | null) => void;
const subscribers: Set<AuthSubscriber> = new Set();

export function subscribeAuthChange(callback: AuthSubscriber): () => void {
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

function notifyAuthSubscribers(user: UserProfile | null) {
  subscribers.forEach((cb) => {
    try {
      cb(user);
    } catch (err) {
      console.error("Erro no subscriber de auth:", err);
    }
  });
}
