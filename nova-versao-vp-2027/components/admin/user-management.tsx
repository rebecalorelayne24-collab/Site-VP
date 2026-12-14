"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth/client";

type UserRow = {
  user_id: string; email: string; nome: string | null; auth_role: string;
  email_verificado: boolean; bloqueado: boolean; status: string; cargo: string;
  gestao_inicio: number | null; gestao_fim: number | null; criado_em: string;
};
type PermissionRow = { modulo: string; acao: string; permitido: boolean };

const MODULES = [
  { id: "painel_executivo", label: "Painel Executivo", actions: ["visualizar"] },
  { id: "financeiro", label: "Gestão Financeira", actions: ["visualizar", "editar", "aprovar"] },
  { id: "reembolsos", label: "Reembolsos", actions: ["visualizar", "cadastrar", "editar", "aprovar"] },
  { id: "documentos", label: "Gestão Documental", actions: ["visualizar", "editar", "gerenciar"] },
  { id: "contratos", label: "Contratos", actions: ["visualizar", "editar", "gerenciar"] },
  { id: "equipe", label: "Desenvolvimento da Equipe", actions: ["visualizar", "editar"] },
  { id: "processos", label: "Processos e Continuidade", actions: ["visualizar", "editar"] },
  { id: "academia", label: "Academia VP", actions: ["visualizar", "editar"] },
  { id: "auditoria", label: "Auditoria", actions: ["visualizar"] },
] as const;
const ACTION_LABELS: Record<string, string> = {
  visualizar: "Visualizar", cadastrar: "Cadastrar", editar: "Editar",
  aprovar: "Aprovar / recusar", gerenciar: "Gerenciar",
};
function randomTemporaryPassword() { return "Vp!" + crypto.randomUUID() + "a7"; }

export default function UserManagement() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const dataApi = process.env.NEXT_PUBLIC_NEON_DATA_API_URL;

  const getToken = useCallback(async () => {
    const result = await authClient.token();
    if (result.error || !result.data?.token) throw new Error("Sua sessão expirou. Entre novamente.");
    return result.data.token;
  }, []);

  const apiRequest = useCallback(async (path: string, init: RequestInit = {}) => {
    if (!dataApi) throw new Error("O endereço do banco de dados ainda não foi configurado nesta versão.");
    const token = await getToken();
    const response = await fetch(dataApi + path, {
      ...init,
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) },
    });
    if (!response.ok) throw new Error((await response.text()) || "Não foi possível concluir a operação.");
    if (response.status === 204) return null;
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }, [dataApi, getToken]);

  const loadUsers = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await apiRequest("/rpc/vp_admin_list_users", { method: "POST", body: JSON.stringify({}) });
      setUsers(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar as integrantes.");
    } finally { setLoading(false); }
  }, [apiRequest]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  const loadPermissions = useCallback(async (user: UserRow) => {
    setSelected(user); setError(""); setNotice("");
    try {
      const rows = await apiRequest("/vp_permissoes?select=modulo,acao,permitido&user_id=eq." + encodeURIComponent(user.user_id));
      setPermissions(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setPermissions([]);
      setError(err instanceof Error ? err.message : "Não foi possível carregar as permissões.");
    }
  }, [apiRequest]);

  const permissionValue = (moduleId: string, action: string) =>
    permissions.find((item) => item.modulo === moduleId && item.acao === action)?.permitido ?? false;

  const setPermission = (moduleId: string, action: string, allowed: boolean) => {
    setPermissions((current) => {
      const found = current.some((item) => item.modulo === moduleId && item.acao === action);
      if (found) return current.map((item) => item.modulo === moduleId && item.acao === action ? { ...item, permitido: allowed } : item);
      return [...current, { modulo: moduleId, acao: action, permitido: allowed }];
    });
  };

  const savePermissions = async () => {
    if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const token = await getToken();
      const sessionResult = await authClient.getSession();
      const actorId = sessionResult.data?.user?.id;
      if (!actorId) throw new Error("Não foi possível identificar sua sessão.");
      const rows = MODULES.flatMap((module) => module.actions.map((action) => ({
        user_id: selected.user_id, modulo: module.id, acao: action,
        permitido: permissionValue(module.id, action), atualizado_por: actorId,
      })));
      const response = await fetch(dataApi + "/vp_permissoes?on_conflict=user_id,modulo,acao", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(rows),
      });
      if (!response.ok) throw new Error((await response.text()) || "Não foi possível salvar as permissões.");
      await apiRequest("/vp_auditoria", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          ator_user_id: actorId, usuario_afetado_id: selected.user_id,
          acao: "permissoes_atualizadas", entidade: "vp_permissoes",
          entidade_id: selected.user_id, detalhes: { quantidade: rows.length },
        }),
      });
      setNotice("Permissões salvas e registradas no histórico.");
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível salvar as permissões."); }
    finally { setSaving(false); }
  };

  const createUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setCreateBusy(true); setError(""); setNotice("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.endsWith("@farmaciajr.com")) {
      setError("Use o e-mail institucional terminado em @farmaciajr.com.");
      setCreateBusy(false); return;
    }
    try {
      const admin = (authClient as any).admin;
      if (!admin?.createUser) throw new Error("O recurso administrativo do Neon Auth ainda não está disponível nesta sessão.");
      const created = await admin.createUser({
        email: cleanEmail, name: name.trim(), password: randomTemporaryPassword(), role: "user",
      });
      if (created.error || !created.data?.user?.id) throw new Error(created.error?.message || "Não foi possível criar a conta de acesso.");
      const userId = created.data.user.id as string;
      const sessionResult = await authClient.getSession();
      const actorId = sessionResult.data?.user?.id;
      await apiRequest("/vp_perfis?on_conflict=user_id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: userId, nome_exibicao: name.trim(), cargo: "assessora",
          status: "ativo", gestao_inicio: 2027, criado_por: actorId,
        }),
      });
      let invitationMessage = "Conta criada. A integrante poderá usar “Esqueci minha senha” para definir a própria senha.";
      try {
        const otp = await (authClient as any).forgetPassword.emailOtp({ email: cleanEmail });
        if (!otp.error) invitationMessage = "Conta criada e código de primeiro acesso enviado ao e-mail institucional.";
        else invitationMessage += " Não foi possível enviar o código automaticamente.";
      } catch { invitationMessage += " Não foi possível enviar o código automaticamente."; }
      await apiRequest("/vp_auditoria", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          ator_user_id: actorId, usuario_afetado_id: userId, acao: "integrante_cadastrada",
          entidade: "vp_perfis", entidade_id: userId, detalhes: { email: cleanEmail, cargo: "assessora" },
        }),
      });
      setNotice(invitationMessage); setName(""); setEmail(""); setShowCreate(false);
      await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível cadastrar a integrante."); }
    finally { setCreateBusy(false); }
  };

  const toggleStatus = async (user: UserRow) => {
    if (user.auth_role === "admin") { setError("A conta administrativa principal não pode ser desativada por esta tela."); return; }
    const admin = (authClient as any).admin;
    if (!admin?.banUser || !admin?.unbanUser) { setError("O gerenciamento de acesso do Neon Auth não está disponível."); return; }
    const deactivate = user.status === "ativo" && !user.bloqueado;
    if (!window.confirm(deactivate ? "Inativar o acesso de " + (user.nome || user.email) + "?" : "Reativar o acesso de " + (user.nome || user.email) + "?")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      if (deactivate) {
        const result = await admin.banUser({ userId: user.user_id, banReason: "Acesso inativado pela Vice-Presidência." });
        if (result.error) throw new Error(result.error.message || "Não foi possível bloquear o acesso.");
      } else {
        const result = await admin.unbanUser({ userId: user.user_id });
        if (result.error) throw new Error(result.error.message || "Não foi possível reativar o acesso.");
      }
      await apiRequest("/vp_perfis?user_id=eq." + encodeURIComponent(user.user_id), {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ status: deactivate ? "inativo" : "ativo" }),
      });
      const sessionResult = await authClient.getSession();
      await apiRequest("/vp_auditoria", {
        method: "POST", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          ator_user_id: sessionResult.data?.user?.id, usuario_afetado_id: user.user_id,
          acao: deactivate ? "integrante_inativada" : "integrante_reativada",
          entidade: "vp_perfis", entidade_id: user.user_id, detalhes: { email: user.email },
        }),
      });
      setNotice(deactivate ? "Acesso inativado. O histórico da integrante foi preservado." : "Acesso reativado.");
      if (selected?.user_id === user.user_id) setSelected({ ...user, status: deactivate ? "inativo" : "ativo", bloqueado: deactivate });
      await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível alterar o acesso."); }
    finally { setSaving(false); }
  };

  const activeCount = useMemo(() => users.filter((user) => user.status === "ativo" && !user.bloqueado).length, [users]);

  return (
    <main className="admin-content">
      <div className="admin-breadcrumb"><a href="/">Vice-Presidência</a><span>/</span> Administração <span>/</span> Usuárias</div>
      <header className="admin-header">
        <div><span className="eyebrow">ADMINISTRAÇÃO · GESTÃO 2027</span><h1>Gerenciamento de usuárias</h1><p>Controle os acessos, as responsabilidades e as permissões de cada integrante.</p></div>
        <button className="admin-primary" onClick={() => { setShowCreate((value) => !value); setError(""); setNotice(""); }}>{showCreate ? "Fechar cadastro" : "+ Cadastrar integrante"}</button>
      </header>
      <div className="admin-stats">
        <div><span>Integrantes cadastradas</span><strong>{users.length}</strong></div>
        <div><span>Acessos ativos</span><strong>{activeCount}</strong></div>
        <div><span>Vagas previstas</span><strong>{Math.max(0, 5 - users.length)}</strong></div>
      </div>
      {notice && <div className="admin-notice">{notice}</div>}
      {error && <div className="admin-error">{error}</div>}
      {showCreate && (
        <section className="admin-panel create-panel">
          <div className="admin-panel-title"><div><span className="eyebrow">NOVO ACESSO</span><h2>Cadastrar integrante</h2></div></div>
          <form className="admin-form" onSubmit={createUser}>
            <label>Nome completo<input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome da integrante" /></label>
            <label>E-mail institucional<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nome@farmaciajr.com" /></label>
            <p>A conta será criada sem compartilhar senhas. A integrante receberá um código para definir sua própria senha.</p>
            <button className="admin-primary" disabled={createBusy}>{createBusy ? "Cadastrando..." : "Criar conta e enviar convite"}</button>
          </form>
        </section>
      )}
      <div className="admin-layout">
        <section className="admin-panel">
          <div className="admin-panel-title"><div><span className="eyebrow">EQUIPE DA VICE-PRESIDÊNCIA</span><h2>Integrantes e acessos</h2></div><button className="admin-refresh" onClick={() => void loadUsers()}>Atualizar</button></div>
          {loading ? <p className="admin-empty">Carregando integrantes...</p> : users.length === 0 ? <p className="admin-empty">Nenhuma integrante encontrada.</p> : (
            <div className="user-list">{users.map((user) => {
              const isActive = user.status === "ativo" && !user.bloqueado;
              return <div className={"user-row " + (selected?.user_id === user.user_id ? "selected" : "")} key={user.user_id}>
                <button className="user-main" onClick={() => void loadPermissions(user)}>
                  <span className="user-avatar">{(user.nome || user.email).slice(0, 2).toUpperCase()}</span>
                  <span className="user-identity"><strong>{user.nome || user.email}</strong><small>{user.email}</small><small>{user.cargo === "vice_presidente" ? "Vice-Presidente" : "Assessora"} · {user.email_verificado ? "E-mail verificado" : "E-mail pendente"}</small></span>
                  <span className={"user-status " + (isActive ? "active" : "inactive")}>{isActive ? "Ativa" : "Inativa"}</span>
                </button>
                {user.cargo !== "vice_presidente" && <button className="user-toggle" disabled={saving} onClick={() => void toggleStatus(user)}>{isActive ? "Inativar" : "Reativar"}</button>}
              </div>;
            })}</div>
          )}
        </section>
        <section className="admin-panel permission-panel">
          <div className="admin-panel-title"><div><span className="eyebrow">CONTROLE INDIVIDUAL</span><h2>Permissões</h2></div></div>
          {!selected ? <p className="admin-empty">Selecione uma integrante para configurar os acessos.</p> : <>
            <div className="permission-user"><strong>{selected.nome || selected.email}</strong><span>{selected.email}</span></div>
            <p className="permission-hint">Marque somente as ações necessárias para essa integrante. A Vice-Presidente mantém acesso administrativo completo.</p>
            <div className="permission-table">{MODULES.map((module) => <div className="permission-module" key={module.id}>
              <strong>{module.label}</strong><div className="permission-actions">{module.actions.map((action) => <label key={action}>
                <input type="checkbox" checked={permissionValue(module.id, action)} onChange={(event) => setPermission(module.id, action, event.target.checked)} />{ACTION_LABELS[action]}
              </label>)}</div>
            </div>)}</div>
            <button className="admin-primary save-permissions" disabled={saving} onClick={() => void savePermissions()}>{saving ? "Salvando..." : "Salvar permissões"}</button>
          </>}
        </section>
      </div>
      <p className="admin-security-note">As alterações de acesso e permissões são registradas na auditoria. Inativar uma integrante bloqueia sua sessão e preserva seu histórico.</p>
    </main>
  );
}
