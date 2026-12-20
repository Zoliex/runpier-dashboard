import { useState, useEffect } from 'react';
import {
  X,
  Search,
  Sparkles,
  Globe,
  Loader2,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import AppIcon from './AppIcon.jsx';

const CATEGORY_PRESETS = ['Productivité', 'Domotique', 'Données', 'Projets', 'Média', 'Système'];

export default function AppModal({
  isOpen,
  initialApp,
  tailscale,
  suggestedNextPort,
  onClose,
  onSave,
}) {
  const isEditing = Boolean(initialApp?.id);
  const serveList = Array.isArray(tailscale?.serve) ? tailscale.serve : [];

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Services');
  const [protocol, setProtocol] = useState('http');
  const [port, setPort] = useState('');
  const [path, setPath] = useState('/');
  const [tailscaleHttpsPort, setTailscaleHttpsPort] = useState('');
  const [createTailscaleProxy, setCreateTailscaleProxy] = useState(true);
  const [customUrl, setCustomUrl] = useState('');
  const [icon, setIcon] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // API Logo search state
  const [logoQuery, setLogoQuery] = useState('');
  const [logoResults, setLogoResults] = useState([]);
  const [selectedLogoEntry, setSelectedLogoEntry] = useState(null);
  const [searchingLogos, setSearchingLogos] = useState(false);
  const [fetchingFavicon, setFetchingFavicon] = useState(false);
  const [logoMessage, setLogoMessage] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName(initialApp?.name || '');
    setDescription(initialApp?.description || '');
    setCategory(initialApp?.category || 'Services');
    setProtocol(initialApp?.protocol || 'http');
    const initPort = initialApp?.port ? String(initialApp.port) : '';
    setPort(initPort);
    setPath(initialApp?.path || '/');

    const matchingServe = initPort
      ? serveList.find((s) => Number(s.targetPort) === Number(initPort))
      : null;
    const initTsPort =
      matchingServe?.httpsPort ||
      initialApp?.tailscaleHttpsPort ||
      suggestedNextPort ||
      3700;

    setTailscaleHttpsPort(String(initTsPort));
    setCreateTailscaleProxy(!matchingServe);
    setCustomUrl(initialApp?.customUrl || '');
    setIcon(initialApp?.icon || '');
    setShowAdvanced(Boolean(initialApp?.customUrl || (initialApp?.path && initialApp.path !== '/')));
    setLogoQuery(initialApp?.name || '');
    setLogoResults([]);
    setSelectedLogoEntry(null);
    setLogoMessage('');
    setError('');
  }, [isOpen, initialApp, suggestedNextPort]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const trimmed = logoQuery.trim();
    if (trimmed.length < 2) {
      setLogoResults([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      setSearchingLogos(true);
      setLogoMessage('');
      try {
        const res = await fetch(`/api/logos/search?q=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        const items = Array.isArray(data.results) ? data.results : [];
        setLogoResults(items);
        if (items.length === 0) {
          setLogoMessage('Aucun logo trouvé pour cette requête.');
        }
      } catch {
        setLogoMessage('Impossible de joindre l’API de logos.');
      } finally {
        setSearchingLogos(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [logoQuery, isOpen]);

  if (!isOpen) return null;

  const existingProxyForPort = port
    ? serveList.find((s) => Number(s.targetPort) === Number(port))
    : null;

  const handlePortChange = (val) => {
    setPort(val);
    const found = val ? serveList.find((s) => Number(s.targetPort) === Number(val)) : null;
    if (found) {
      setTailscaleHttpsPort(String(found.httpsPort));
      setCreateTailscaleProxy(false);
    }
  };

  const handleNameChange = (val) => {
    setName(val);
    if (!logoQuery || logoQuery === name) {
      setLogoQuery(val);
    }
  };

  const handleFetchFavicon = async () => {
    if (!port && !customUrl) {
      setLogoMessage('Renseignez d’abord le port local ou l’URL.');
      return;
    }
    setFetchingFavicon(true);
    setLogoMessage('');
    try {
      const params = new URLSearchParams();
      if (customUrl.trim()) {
        params.set('url', customUrl.trim());
      } else {
        params.set('port', String(port).trim());
        params.set('protocol', protocol);
        params.set('path', path || '/');
      }
      const res = await fetch(`/api/logos/favicon?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.iconDataUrl) {
        setLogoMessage(data.error || 'Aucun favicon détecté.');
        return;
      }
      setIcon(data.iconDataUrl);
      setSelectedLogoEntry(null);
      if (!name && data.pageTitle) setName(data.pageTitle);
      setLogoMessage('Favicon récupéré depuis l’application.');
    } catch {
      setLogoMessage('Échec de récupération du favicon.');
    } finally {
      setFetchingFavicon(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const resolvedTsPort = existingProxyForPort
        ? existingProxyForPort.httpsPort
        : tailscaleHttpsPort
          ? Number(tailscaleHttpsPort)
          : null;

      await onSave({
        id: initialApp?.id || undefined,
        name,
        description,
        category,
        protocol,
        port: port ? Number(port) : null,
        path,
        tailscaleHttpsPort: resolvedTsPort,
        createTailscaleProxy: Boolean(!existingProxyForPort && createTailscaleProxy && port && resolvedTsPort),
        customUrl,
        icon,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="m3-modal-backdrop" onClick={onClose}>
      <div className="m3-dialog-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.12rem' }}>
            {isEditing ? `Modifier ${initialApp.name}` : 'Nouvelle application'}
          </h5>
          <button type="button" className="circle transparent" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {error && (
            <div
              style={{
                padding: '0.7rem 0.95rem',
                borderRadius: 14,
                background: 'var(--error-container)',
                color: 'var(--on-error-container)',
                fontSize: '0.82rem',
              }}
            >
              {error}
            </div>
          )}

          {/* Name & Local Port */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.78, marginBottom: 4 }}>
                Nom de l’application *
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="text"
                  required
                  placeholder="ex: Jellyfin, Flowplan..."
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.78, marginBottom: 4 }}>
                Port local sur le RPi {!customUrl && '*'}
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  placeholder="8096"
                  value={port}
                  onChange={(e) => handlePortChange(e.target.value)}
                  className="mono tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Category & Description */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.78, marginBottom: 4 }}>
                Catégorie
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="text"
                  list="m3-cat-presets"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
                <datalist id="m3-cat-presets">
                  {CATEGORY_PRESETS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.78, marginBottom: 4 }}>
                Description courte
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="text"
                  placeholder="ex: Serveur multimédia"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* HTTPS Tailscale Proxy Integration */}
          {port && (
            <div
              style={{
                padding: '0.9rem 1rem',
                borderRadius: 18,
                background: 'var(--surface-container)',
                border: '1px solid color-mix(in srgb, var(--primary) 30%, var(--outline-variant))',
              }}
            >
              {existingProxyForPort ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.83rem' }}>
                  <Lock size={16} style={{ color: 'var(--primary)' }} />
                  <span>
                    Proxy HTTPS Tailscale déjà actif :{' '}
                    <strong className="mono">{existingProxyForPort.endpoint}</strong>
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <label className="m3-switch" style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={createTailscaleProxy}
                        onChange={(e) => setCreateTailscaleProxy(e.target.checked)}
                      />
                      <span className="m3-switch-track"></span>
                    </label>
                    <div style={{ fontSize: '0.82rem' }}>
                      <div style={{ fontWeight: 600 }}>Créer un proxy HTTPS Tailscale Serve</div>
                      <div style={{ fontSize: '0.73rem', opacity: 0.72 }}>
                        Sans HTTPS, l’application restera désactivée sur le dashboard
                      </div>
                    </div>
                  </div>

                  {createTailscaleProxy && (
                    <div style={{ width: 120 }}>
                      <div className="field border round small" style={{ margin: 0 }}>
                        <input
                          type="number"
                          min="1"
                          max="65535"
                          value={tailscaleHttpsPort}
                          onChange={(e) => setTailscaleHttpsPort(e.target.value)}
                          placeholder="3700"
                          className="mono tabular-nums"
                          title="Port HTTPS Tailscale"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Logo Search via API */}
          <div
            style={{
              padding: '1rem',
              borderRadius: 20,
              background: 'var(--surface-container)',
              border: '1px solid color-mix(in srgb, var(--outline-variant) 50%, transparent)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <AppIcon icon={icon} name={name || 'App'} size="md" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Logo de l’application</div>
                  <div style={{ fontSize: '0.73rem', opacity: 0.7 }}>
                    API selfh.st & Iconify ou favicon local
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="small tonal round"
                disabled={fetchingFavicon}
                onClick={handleFetchFavicon}
                style={{ margin: 0 }}
              >
                {fetchingFavicon ? <Loader2 size={14} /> : <Globe size={14} />}
                <span>Favicon local</span>
              </button>
            </div>

            <div className="field border round small prefix suffix" style={{ margin: 0 }}>
              <i style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Search size={15} />
              </i>
              <input
                type="text"
                placeholder="Chercher un logo via API (ex: home assistant, jellyfin, cards...)"
                value={logoQuery}
                onChange={(e) => setLogoQuery(e.target.value)}
              />
              <i style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {searchingLogos ? <Loader2 size={15} /> : <Sparkles size={14} />}
              </i>
            </div>

            {logoResults.length > 0 && (
              <div>
                <div className="m3-logo-grid">
                  {logoResults.map((item) => {
                    const isSelected =
                      icon === item.url || item.variants?.some((v) => v.url === icon);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={`${item.name} (${item.source})`}
                        className={`m3-logo-option ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          setIcon(item.url);
                          setSelectedLogoEntry(item);
                        }}
                      >
                        <img src={item.url} alt={item.name} loading="lazy" />
                      </button>
                    );
                  })}
                </div>

                {selectedLogoEntry?.variants?.length > 1 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.5rem' }}>
                    {selectedLogoEntry.variants.map((v) => (
                      <button
                        key={v.label}
                        type="button"
                        className={`chip small round ${icon === v.url ? 'fill' : ''}`}
                        onClick={() => setIcon(v.url)}
                        style={{ margin: 0 }}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {logoMessage && <div style={{ fontSize: '0.75rem', opacity: 0.78 }}>{logoMessage}</div>}

            <div className="field border round small" style={{ margin: 0 }}>
              <input
                type="text"
                placeholder="Ou URL d’icône personnalisée (SVG / PNG)..."
                value={icon.startsWith('data:') ? '(Favicon intégré en Base64)' : icon}
                onChange={(e) => {
                  if (!e.target.value.startsWith('(Favicon')) setIcon(e.target.value);
                }}
                className="mono"
                style={{ fontSize: '0.76rem' }}
              />
            </div>
          </div>

          {/* Advanced URL options */}
          <div>
            <button
              type="button"
              className="small transparent round"
              onClick={() => setShowAdvanced((v) => !v)}
              style={{ margin: 0, padding: '0 0.5rem' }}
            >
              {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              <span>Options avancées (chemin, URL HTTPS externe)</span>
            </button>

            {showAdvanced && (
              <div
                style={{
                  marginTop: '0.6rem',
                  padding: '0.85rem',
                  borderRadius: 16,
                  background: 'var(--surface-container)',
                  display: 'grid',
                  gridTemplateColumns: '1fr 2fr',
                  gap: '0.65rem',
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', opacity: 0.75, marginBottom: 4 }}>
                    Chemin
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="text"
                      value={path}
                      onChange={(e) => setPath(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', opacity: 0.75, marginBottom: 4 }}>
                    URL HTTPS personnalisée
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={customUrl}
                      onChange={(e) => setCustomUrl(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.4rem' }}>
            <button type="button" className="transparent round" onClick={onClose} style={{ margin: 0 }}>
              Annuler
            </button>
            <button type="submit" disabled={saving} className="fill round" style={{ margin: 0 }}>
              {saving && <Loader2 size={15} />}
              <span>{isEditing ? 'Enregistrer' : 'Ajouter'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
