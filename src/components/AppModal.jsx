import { useState, useEffect } from 'react';
import {
  X,
  Search,
  Sparkles,
  Globe,
  Loader2,
  Lock,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import AppIcon from './AppIcon.jsx';
import { apiFetch } from '../utils/api.js';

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
        const data = await apiFetch(`/api/logos/search?q=${encodeURIComponent(trimmed)}`);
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
      const data = await apiFetch(`/api/logos/favicon?${params.toString()}`);
      setIcon(data.iconDataUrl);
      setSelectedLogoEntry(null);
      if (!name && data.pageTitle) setName(data.pageTitle);
      setLogoMessage('Favicon récupéré depuis l’application.');
    } catch (err) {
      setLogoMessage(err.message || 'Aucun favicon détecté.');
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
        createTailscaleProxy: Boolean(
          !existingProxyForPort && createTailscaleProxy && port && resolvedTsPort
        ),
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-100 dark:border-white/10">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isEditing ? `Modifier ${initialApp.name}` : 'Nouvelle application'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nom de l’application *
              </label>
              <input
                type="text"
                required
                placeholder="ex: Jellyfin, Flowplan..."
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Port local RPi {!customUrl && '*'}
              </label>
              <input
                type="number"
                min="1"
                max="65535"
                placeholder="8096"
                value={port}
                onChange={(e) => handlePortChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Catégorie
              </label>
              <input
                type="text"
                list="cat-presets"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <datalist id="cat-presets">
                {CATEGORY_PRESETS.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description courte
              </label>
              <input
                type="text"
                placeholder="ex: Serveur multimédia"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
          </div>

          {/* Tailscale HTTPS Proxy Switch */}
          {port && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
              {existingProxyForPort ? (
                <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Proxy HTTPS Tailscale actif :{' '}
                    <strong className="font-mono">{existingProxyForPort.endpoint}</strong>
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createTailscaleProxy}
                      onChange={(e) => setCreateTailscaleProxy(e.target.checked)}
                      className="w-4 h-4 rounded accent-sky-500"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        Créer un proxy HTTPS Tailscale Serve
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Sans HTTPS, l’application sera verrouillée sur le dashboard
                      </div>
                    </div>
                  </label>

                  {createTailscaleProxy && (
                    <input
                      type="number"
                      min="1"
                      max="65535"
                      value={tailscaleHttpsPort}
                      onChange={(e) => setTailscaleHttpsPort(e.target.value)}
                      placeholder="3700"
                      title="Port HTTPS Tailscale"
                      className="w-24 px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* API Logo Search */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <AppIcon icon={icon} name={name || 'App'} size="md" />
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    Logo de l’application
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recherche API (selfh.st & Iconify) ou extraction favicon
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={fetchingFavicon}
                onClick={handleFetchFavicon}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 cursor-pointer disabled:opacity-50"
              >
                {fetchingFavicon ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                )}
                <span>Favicon local</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher un logo via API..."
                value={logoQuery}
                onChange={(e) => setLogoQuery(e.target.value)}
                className="w-full pl-9 pr-9 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              {searchingLogos ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {logoResults.length > 0 && (
              <div className="space-y-2">
                <div className="grid grid-cols-6 sm:grid-cols-7 gap-2 max-h-40 overflow-y-auto p-0.5">
                  {logoResults.map((item) => {
                    const isSelected =
                      icon === item.url || item.variants?.some((v) => v.url === icon);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={`${item.name} (${item.source})`}
                        onClick={() => {
                          setIcon(item.url);
                          setSelectedLogoEntry(item);
                        }}
                        className={`relative flex items-center justify-center h-12 p-2 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'badge-accent border'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 hover:border-slate-400'
                        }`}
                      >
                        <img src={item.url} alt={item.name} loading="lazy" className="w-7 h-7 object-contain" />
                        {isSelected && (
                          <span
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-white flex items-center justify-center"
                            style={{ backgroundColor: 'var(--accent)' }}
                          >
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedLogoEntry?.variants?.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedLogoEntry.variants.map((v) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => setIcon(v.url)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border cursor-pointer ${
                          icon === v.url
                            ? 'btn-accent border-transparent'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {logoMessage && <p className="text-[11px] text-slate-500">{logoMessage}</p>}

            <input
              type="text"
              placeholder="Ou collez une URL d’icône personnalisée..."
              value={icon.startsWith('data:') ? '(Favicon intégré en Base64)' : icon}
              onChange={(e) => {
                if (!e.target.value.startsWith('(Favicon')) setIcon(e.target.value);
              }}
              className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
            />
          </div>

          {/* Advanced URL */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>Options avancées (chemin, URL HTTPS externe)</span>
            </button>

            {showAdvanced && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/10">
                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-slate-500 mb-1">Chemin</label>
                  <input
                    type="text"
                    value={path}
                    onChange={(e) => setPath(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
                  />
                </div>
                <div className="sm:col-span-8">
                  <label className="block text-[11px] text-slate-500 mb-1">URL HTTPS externe</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-accent shadow-xs cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isEditing ? 'Enregistrer' : 'Ajouter'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
