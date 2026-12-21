import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Eye,
  Pencil,
  Trash2,
  Loader2,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export default function UsersTab({
  currentUserId,
  onUsersCountChange,
  onGuestSettingChanged,
}) {
  const [users, setUsers] = useState([]);
  const [allowGuestSimple, setAllowGuestSimple] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // New user form
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');

  // Edit user modal
  const [editingUser, setEditingUser] = useState(null);
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState('viewer');
  const [editPassword, setEditPassword] = useState('');

  const applyResponse = useCallback(
    (res) => {
      const list = Array.isArray(res.users) ? res.users : [];
      setUsers(list);
      if (res.allowGuestSimple !== undefined) {
        setAllowGuestSimple(Boolean(res.allowGuestSimple));
        if (onGuestSettingChanged) onGuestSettingChanged(Boolean(res.allowGuestSimple));
      }
      if (onUsersCountChange) onUsersCountChange(list.length);
    },
    [onUsersCountChange, onGuestSettingChanged]
  );

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/users');
      applyResponse(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [applyResponse]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleGuest = async (checked) => {
    setError('');
    setSuccessMsg('');
    setAllowGuestSimple(checked);
    try {
      const res = await apiFetch('/api/users/settings', {
        method: 'PUT',
        body: { allowGuestSimple: checked },
      });
      setAllowGuestSimple(Boolean(res.allowGuestSimple));
      if (onGuestSettingChanged) onGuestSettingChanged(Boolean(res.allowGuestSimple));
      setSuccessMsg(
        res.allowGuestSimple
          ? 'Accès invité au dashboard simple activé.'
          : 'Accès invité désactivé (connexion obligatoire).'
      );
    } catch (err) {
      setAllowGuestSimple(!checked);
      setError(err.message);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/users', {
        method: 'POST',
        body: { username: newUsername.trim(), password: newPassword, role: newRole },
      });
      applyResponse(res);
      setNewUsername('');
      setNewPassword('');
      setNewRole('viewer');
      setSuccessMsg('Nouvel utilisateur créé avec succès.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openEditUser = (u) => {
    setEditingUser(u);
    setEditUsername(u.username);
    setEditRole(u.role);
    setEditPassword('');
    setError('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch(`/api/users/${encodeURIComponent(editingUser.id)}`, {
        method: 'PUT',
        body: {
          username: editUsername.trim(),
          role: editRole,
          newPassword: editPassword.trim() || undefined,
        },
      });
      applyResponse(res);
      setEditingUser(null);
      setSuccessMsg('Compte utilisateur mis à jour.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async (u) => {
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await apiFetch(`/api/users/${encodeURIComponent(u.id)}`, {
        method: 'DELETE',
      });
      applyResponse(res);
      setSuccessMsg(`Compte "${u.username}" supprimé et sessions révoquées.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* 1. Guest Access Toggle Card */}
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--primary-container)',
                color: 'var(--on-primary-container)',
                flexShrink: 0,
              }}
            >
              <Eye size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                Accès Invité au Dashboard Simple
              </div>
              <div style={{ fontSize: '0.78rem', opacity: 0.74, marginTop: 2 }}>
                Permet aux visiteurs sur votre Tailnet d’ouvrir la vue simple (uniquement les icônes d’applications HTTPS) sans identifiants, tout en bloquant l’accès au mode complet et aux APIs système.
              </div>
            </div>
          </div>

          <label className="m3-switch" style={{ margin: 0 }}>
            <input
              type="checkbox"
              checked={allowGuestSimple}
              onChange={(e) => handleToggleGuest(e.target.checked)}
            />
            <span className="m3-switch-track" />
          </label>
        </div>
      </article>

      {error && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 16,
            background: 'var(--error-container)',
            color: 'var(--on-error-container)',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 16,
            background: 'color-mix(in srgb, #22c55e 16%, var(--surface-container))',
            color: 'var(--on-surface)',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Check size={16} style={{ color: '#22c55e' }} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 2. Create User Card */}
      <article className="m3-glass-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <UserPlus size={18} style={{ color: 'var(--primary)' }} />
          <strong style={{ fontSize: '0.94rem' }}>Ajouter un utilisateur</strong>
        </div>

        <form
          onSubmit={handleCreateUser}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
            gap: '0.75rem',
            alignItems: 'end',
          }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
              Identifiant
            </label>
            <div className="field border round small" style={{ margin: 0 }}>
              <input
                type="text"
                required
                placeholder="ex: baptiste, ophelie..."
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
              Mot de passe (10 car. min.)
            </label>
            <div className="field border round small" style={{ margin: 0 }}>
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="••••••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
              Rôle & permissions
            </label>
            <div className="field border round small" style={{ margin: 0 }}>
              <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                <option value="viewer">Membre (Vue simple)</option>
                <option value="admin">Administrateur</option>
              </select>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={busy}
              className="fill round"
              style={{ margin: 0, width: '100%', boxSizing: 'border-box', height: '2.5rem' }}
            >
              {busy ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
              <span>Créer le compte</span>
            </button>
          </div>
        </form>
      </article>

      {/* 3. Existing Users List */}
      <article className="m3-glass-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.85rem' }}>
          <Users size={18} style={{ color: 'var(--primary)' }} />
          <strong style={{ fontSize: '0.94rem' }}>
            Comptes enregistrés ({users.length})
          </strong>
        </div>

        {loading && users.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', opacity: 0.7, fontSize: '0.85rem' }}>
            Chargement des utilisateurs...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {users.map((u) => {
              const isSelf = u.id === currentUserId;
              const isAdmin = u.role === 'admin';
              return (
                <div
                  key={u.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.8rem 1rem',
                    borderRadius: 18,
                    background: 'color-mix(in srgb, var(--surface-container-high) 70%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--outline-variant) 42%, transparent)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: isAdmin
                          ? 'var(--primary-container)'
                          : 'var(--secondary-container)',
                        color: isAdmin
                          ? 'var(--on-primary-container)'
                          : 'var(--on-secondary-container)',
                      }}
                    >
                      {isAdmin ? <Shield size={17} /> : <Users size={17} />}
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem' }}>
                        <strong style={{ fontSize: '0.92rem' }}>{u.username}</strong>
                        <span
                          className={`chip small round ${isAdmin ? 'fill' : ''}`}
                          style={{ margin: 0, height: '1.45rem', fontSize: '0.72rem' }}
                        >
                          {isAdmin ? 'Administrateur' : 'Dashboard simple'}
                        </span>
                        {isSelf && (
                          <span
                            className="chip small round"
                            style={{ margin: 0, height: '1.45rem', fontSize: '0.7rem' }}
                          >
                            Vous
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', opacity: 0.7, marginTop: 2 }}>
                        {u.activeSessions} session{u.activeSessions > 1 ? 's' : ''} active
                        {u.activeSessions > 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <button
                      type="button"
                      className="small tonal round"
                      onClick={() => openEditUser(u)}
                      style={{ margin: 0, height: '2rem', padding: '0 0.75rem', fontSize: '0.76rem' }}
                    >
                      <Pencil size={13} />
                      <span>Modifier</span>
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        disabled={busy}
                        className="circle small transparent"
                        title={`Supprimer ${u.username}`}
                        onClick={() => handleDeleteUser(u)}
                        style={{ margin: 0, color: 'var(--error)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </article>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="m3-modal-backdrop" onClick={() => setEditingUser(null)}>
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <h6 style={{ margin: 0, fontWeight: 700 }}>
                Modifier {editingUser.username}
              </h6>
              <button
                type="button"
                className="circle small transparent"
                onClick={() => setEditingUser(null)}
                style={{ margin: 0 }}
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.75, marginBottom: 4 }}>
                  Identifiant
                </label>
                <div className="field border round small" style={{ margin: 0 }}>
                  <input
                    type="text"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.75, marginBottom: 4 }}>
                  Rôle
                </label>
                <div className="field border round small" style={{ margin: 0 }}>
                  <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                    <option value="viewer">Membre (Vue simple)</option>
                    <option value="admin">Administrateur</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.75, marginBottom: 4 }}>
                  Nouveau mot de passe (laisser vide pour conserver l’actuel)
                </label>
                <div className="field border round small" style={{ margin: 0 }}>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••••••"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.4rem' }}>
                <button
                  type="button"
                  className="transparent round"
                  onClick={() => setEditingUser(null)}
                  style={{ margin: 0 }}
                >
                  Annuler
                </button>
                <button type="submit" disabled={busy} className="fill round" style={{ margin: 0 }}>
                  {busy && <Loader2 size={15} className="spin" />}
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
