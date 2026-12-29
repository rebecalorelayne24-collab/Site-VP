"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { authClient } from "@/lib/auth/client";

type UserRow = {
  user_id: string; email: string; nome: string | null; auth_role: string;
  email_verificado: boolean; bloqueado: boolean; status: string; cargo: string;
  gestao_inicio: number | null; gestao_fim: number | null; criado_em: string; foto_perfil_url?: string | null;
};
type PermissionRow = { modulo: string; acao: string; permitido: boolean };

const MODULES = [
  { id: "painel_executivo", label: "Painel Executivo", actions: ["visualizar"] },
  { id: "financeiro", label: "Gestão Financeira", actions: ["visualizar", "editar", "aprovar"] },
  { id: "precificacao", label: "Precificação", actions: ["visualizar", "cadastrar", "editar", "gerenciar"] },
  { id: "planejamento_departamental", label: "Planejamento Departamental", actions: ["visualizar", "cadastrar", "editar", "gerenciar"] },
  { id: "agenda", label: "Agenda e Calendário", actions: ["visualizar", "cadastrar", "editar", "gerenciar"] },
  { id: "riscos", label: "Gestão de Riscos", actions: ["visualizar", "cadastrar", "editar", "gerenciar"] },
  { id: "compras", label: "Compras e Solicitações", actions: ["visualizar", "cadastrar", "editar", "aprovar"] },
  { id: "conhecimento", label: "Gestão do Conhecimento e Transição", actions: ["visualizar", "cadastrar", "editar", "gerenciar"] },
  { id: "eventos", label: "Planejamento de Eventos", actions: ["visualizar", "cadastrar", "editar"] },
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
  const [resendingUserId, setResendingUserId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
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
      const profiles = await apiRequest("/vp_perfis?select=user_id,nome_exibicao,foto_perfil_url");
      const profileById = new Map((Array.isArray(profiles) ? profiles : []).map((profile: { user_id: string; nome_exibicao?: string | null; foto_perfil_url?: string | null }) => [profile.user_id, profile]));
      setUsers((Array.isArray(result) ? result : []).map((user: UserRow) => ({ ...user, nome: profileById.get(user.user_id)?.nome_exibicao || user.nome, foto_perfil_url: profileById.get(user.user_id)?.foto_perfil_url || null })));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar as integrantes.");
    } finally { setLoading(false); }
  }, [apiRequest]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  const loadPermissions = useCallback(async (user: UserRow) => {
    setSelected(user); setEditName(user.nome || ""); setEditingProfile(false); setError(""); setNotice("");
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

  const applyPermissionPreset = (mode: "read_only" | "none") => {
    setPermissions(MODULES.flatMap((module) => module.actions.map((action) => ({
      modulo: module.id, acao: action, permitido: mode === "read_only" && action === "visualizar",
    }))));
    setNotice(mode === "read_only" ? "Modelo de somente consulta aplicado. Salve para confirmar." : "Todas as permissões foram desmarcadas. Salve para confirmar.");
    setError("");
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
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: cleanEmail }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível cadastrar a integrante.");

      let invitationMessage = result.reusedExisting
        ? "Conta já existente; perfil e permissões foram preservados. "
        : "Conta criada. ";
      try {
        const otp = await (authClient as any).forgetPassword.emailOtp({ email: cleanEmail });
        if (otp.error) throw new Error(otp.error.message || "Falha no envio do código.");
        invitationMessage += "Código de primeiro acesso enviado ao e-mail institucional.";
      } catch {
        invitationMessage += " O perfil foi salvo, mas não foi possível enviar o código automaticamente. A integrante poderá tentar novamente pela opção de primeiro acesso.";
      }

      setNotice(invitationMessage); setName(""); setEmail(""); setShowCreate(false);
      await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível cadastrar a integrante."); }
    finally { setCreateBusy(false); }
  };

  const resendFirstAccess = async (user: UserRow) => {
    setResendingUserId(user.user_id); setError(""); setNotice("");
    try {
      const result = await (authClient as any).forgetPassword.emailOtp({ email: user.email });
      if (result.error) throw new Error(result.error.message || "Não foi possível enviar o código.");
      setNotice("Código de primeiro acesso enviado para " + user.email + ". Peça à integrante para verificar também a caixa de spam.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o código de primeiro acesso.");
    } finally {
      setResendingUserId(null);
    }
  };

  const toggleStatus = async (user: UserRow) => {
    if (user.auth_role === "admin") { setError("A conta administrativa principal não pode ser desativada por esta tela."); return; }
    const deactivate = user.status === "ativo" && !user.bloqueado;
    if (!window.confirm(deactivate ? "Inativar o acesso de " + (user.nome || user.email) + "?" : "Reativar o acesso de " + (user.nome || user.email) + "?")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.user_id, action: deactivate ? "ban" : "unban" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível alterar o acesso.");
      setNotice(deactivate ? "Acesso inativado. O histórico da integrante foi preservado." : "Acesso reativado.");
      if (selected?.user_id === user.user_id) setSelected({ ...user, status: deactivate ? "inativo" : "ativo", bloqueado: deactivate });
      await loadUsers();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível alterar o acesso."); }
    finally { setSaving(false); }
  };

  const activeCount = useMemo(() => users.filter((user) => user.status === "ativo" && !user.bloqueado).length, [users]);
  const filteredUsers = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase("pt-BR");
    if (!term) return users;
    return users.filter((user) => [user.nome, user.email, user.cargo, user.status].some((value) => (value || "").toLocaleLowerCase("pt-BR").includes(term)));
  }, [users, searchTerm]);
  const saveProfile = async () => {
    if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selected.user_id, action: "update_profile", name: editName.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível atualizar os dados cadastrais.");
      const updated = { ...selected, nome: editName.trim() };
      setSelected(updated);
      setUsers((current) => current.map((user) => user.user_id === updated.user_id ? updated : user));
      setEditingProfile(false);
      setNotice("Dados cadastrais atualizados e registrados na auditoria.");
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível atualizar os dados cadastrais."); }
    finally { setSaving(false); }
  };
  const pendingEmailCount = useMemo(() => users.filter((user) => !user.email_verificado && user.cargo !== "vice_presidente").length, [users]);

  const uploadProfilePhoto = async (user: UserRow, file?: File) => {
    if (!file) return;
    setSaving(true); setError(""); setNotice("");
    try {
      if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
      if (file.size > 5 * 1024 * 1024) throw new Error("A imagem deve ter até 5 MB.");
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const side = 320;
      canvas.width = side; canvas.height = side;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Não foi possível processar a imagem.");
      const scale = Math.max(side / bitmap.width, side / bitmap.height);
      const width = bitmap.width * scale, height = bitmap.height * scale;
      context.drawImage(bitmap, (side - width) / 2, (side - height) / 2, width, height);
      bitmap.close();
      const photo = canvas.toDataURL("image/jpeg", 0.78);
      if (photo.length > 180000) throw new Error("A imagem ficou muito grande. Escolha uma foto mais simples.");
      await apiRequest("/vp_perfis?user_id=eq." + encodeURIComponent(user.user_id), {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ foto_perfil_url: photo, atualizado_em: new Date().toISOString() }),
      });
      setUsers((current) => current.map((item) => item.user_id === user.user_id ? { ...item, foto_perfil_url: photo } : item));
      setSelected((current) => current?.user_id === user.user_id ? { ...current, foto_perfil_url: photo } : current);
      setNotice("Foto de perfil atualizada.");
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível atualizar a foto."); }
    finally { setSaving(false); }
  };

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
        <div><span>E-mails pendentes</span><strong>{pendingEmailCount}</strong></div>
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
            <>
              <label className="user-search">Buscar integrante<input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Nome, e-mail, cargo ou situação" /></label>
              {filteredUsers.length === 0 ? <p className="admin-empty">Nenhuma integrante corresponde à busca.</p> : <div className="user-list">{filteredUsers.map((user) => {
              const isActive = user.status === "ativo" && !user.bloqueado;
              return <div className={"user-row " + (selected?.user_id === user.user_id ? "selected" : "")} key={user.user_id}>
                <button className="user-main" onClick={() => void loadPermissions(user)}>
                  <span className="user-avatar">{user.foto_perfil_url ? <img src={user.foto_perfil_url} alt={"Foto de " + (user.nome || user.email)} /> : (user.nome || user.email).slice(0, 2).toUpperCase()}</span>
                  <span className="user-identity"><strong>{user.nome || user.email}</strong><small>{user.email}</small><small>{user.cargo === "vice_presidente" ? "Vice-Presidente" : "Assessora"} · {user.email_verificado ? "E-mail verificado" : "E-mail pendente"}</small></span>
                  <span className={"user-status " + (isActive ? "active" : "inactive")}>{isActive ? "Ativa" : "Inativa"}</span>
                </button>
                {!user.email_verificado && user.cargo !== "vice_presidente" && <button className="user-toggle" disabled={resendingUserId === user.user_id} onClick={() => void resendFirstAccess(user)}>{resendingUserId === user.user_id ? "Enviando..." : "Enviar código de primeiro acesso"}</button>}
                {user.cargo !== "vice_presidente" && <button className="user-toggle" disabled={saving} onClick={() => void toggleStatus(user)}>{isActive ? "Inativar" : "Reativar"}</button>}
              </div>;
            })}</div>}
            </>
          )}
        </section>
        <section className="admin-panel permission-panel">
          <div className="admin-panel-title"><div><span className="eyebrow">CONTROLE INDIVIDUAL</span><h2>Permissões</h2></div></div>
          {!selected ? <p className="admin-empty">Selecione uma integrante para configurar os acessos.</p> : <>
            <div className="profile-edit-heading"><h3>Dados cadastrais</h3><button className="admin-refresh" onClick={() => { setEditingProfile((value) => !value); setEditName(selected.nome || ""); }}>{editingProfile ? "Cancelar edição" : "Editar dados"}</button></div>
            {editingProfile && <div className="admin-form profile-edit-form">
              <label>Nome de exibição<input value={editName} maxLength={160} onChange={(event) => setEditName(event.target.value)} /></label>
              <button className="admin-primary" disabled={saving || !editName.trim()} onClick={() => void saveProfile()}>{saving ? "Salvando..." : "Salvar dados cadastrais"}</button>
            </div>}
            <div className="permission-user">
              <span className="user-avatar profile-photo-large">{selected.foto_perfil_url ? <img src={selected.foto_perfil_url} alt={"Foto de " + (selected.nome || selected.email)} /> : (selected.nome || selected.email).slice(0, 2).toUpperCase()}</span>
              <div><strong>{selected.nome || selected.email}</strong><span>{selected.email}</span>
                <label className="photo-upload">Atualizar foto de perfil<input type="file" accept="image/*" disabled={saving} onChange={(event) => { void uploadProfilePhoto(selected, event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
              </div>
            </div>
            <p className="permission-hint">Marque somente as ações necessárias para essa integrante. A Vice-Presidente mantém acesso administrativo completo. As alterações só entram em vigor após salvar.</p>
            {selected.cargo !== "vice_presidente" && <div className="permission-presets">
              <button type="button" className="admin-refresh" onClick={() => applyPermissionPreset("read_only")}>Aplicar somente consulta</button>
              <button type="button" className="admin-refresh" onClick={() => applyPermissionPreset("none")}>Desmarcar todas</button>
            </div>}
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
