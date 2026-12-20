import { useState, useEffect } from 'react';
import {
  X,
  Search,
  Sparkles,
  Globe,
  Loader2,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import AppIcon from './AppIcon.jsx';

const CATEGORY_PRESETS = ['Domotique', 'Productivité', 'Données', 'Projets', 'Média', 'Système'];

export default function AppModal({ isOpen, initialApp, onClose, onSave }) {
  const isEditing = Boolean(initialApp?.id);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Services');
  const [protocol, setProtocol] = useState('http');
  const [port, setPort] = useState('');
  const [path, setPath] = useState('/');
  const [tailscaleHttpsPort, setTailscaleHttpsPort] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [icon, setIcon] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Logo search state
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
    setPort(initialApp?.port ? String(initialApp.port) : '');
    setPath(initialApp?.path || '/');
    setTailscaleHttpsPort(
      initialApp?.tailscaleHttpsPort ? String(initialApp.tailscaleHttpsPort) : ''
    );
    setCustomUrl(initialApp?.customUrl || '');
    setIcon(initialApp?.icon || '');
    setShowAdvanced(Boolean(initialApp?.tailscaleHttpsPort || initialApp?.customUrl));
    setLogoQuery(initialApp?.name || '');
    setLogoResults([]);
    setSelectedLogoEntry(null);
    setLogoMessage('');
    setError('');
  }, [isOpen, initialApp]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Debounced automatic logo search when typing logoQuery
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
          setLogoMessage('Aucun logo trouvé pour cette recherche.');
        }
      } catch {
        setLogoMessage('Impossible de joindre l’API de recherche de logos.');
      } finally {
        setSearchingLogos(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [logoQuery, isOpen]);

  if (!isOpen) return null;

  const handleNameChange = (val) => {
    setName(val);
    if (!logoQuery || logoQuery === name) {
      setLogoQuery(val);
    }
  };

  const handleFetchFavicon = async () => {
    if (!port && !customUrl) {
      setLogoMessage('Renseignez d’abord le port ou l’URL de l’application.');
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
        setLogoMessage(data.error || 'Aucun favicon trouvé sur ce service.');
        return;
      }
      setIcon(data.iconDataUrl);
      setSelectedLogoEntry(null);
      if (!name && data.pageTitle) {
        setName(data.pageTitle);
      }
      setLogoMessage('Favicon récupéré directement depuis l’application.');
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
      await onSave({
        id: initialApp?.id || undefined,
        name,
        description,
        category,
        protocol,
        port: port ? Number(port) : null,
        path,
        tailscaleHttpsPort: tailscaleHttpsPort ? Number(tailscaleHttpsPort) : null,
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-100 dark:border-white/10">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isEditing ? `Modifier ${initialApp.name}` : 'Ajouter une application'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
              {error}
            </div>
          )}

          {/* Core Info */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nom de l’application *
              </label>
              <input
                type="text"
                required
                placeholder="ex: Home Assistant, Jellyfin..."
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Port sur le RPi {!customUrl && '*'}
              </label>
              <div className="flex rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-800/80 focus-within:ring-2 focus-within:ring-sky-500/50">
                <select
                  value={protocol}
                  onChange={(e) => setProtocol(e.target.value)}
                  className="px-2.5 py-2 text-xs font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-white/10 focus:outline-none"
                >
                  <option value="http">http</option>
                  <option value="https">https</option>
                </select>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  placeholder="8080"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono text-slate-900 dark:text-white bg-transparent focus:outline-none tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Catégorie
              </label>
              <input
                type="text"
                list="runpier-categories"
                placeholder="Services"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
              <datalist id="runpier-categories">
                {CATEGORY_PRESETS.map((cat) => (
                  <option key={cat} value={cat} />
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
                className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </div>
          </div>

          {/* API Logo Search & Favicon Section */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/45 border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <AppIcon icon={icon} name={name || 'App'} size="lg" />
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Icône de l’application
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recherche via API (selfh.st & Iconify) ou extraction du favicon local
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleFetchFavicon}
                disabled={fetchingFavicon}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-500/15 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {fetchingFavicon ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-sky-500" />
                )}
                Favicon de l’appli
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Rechercher un logo par API (ex: home assistant, nginx, cards, cpu...)"
                value={logoQuery}
                onChange={(e) => setLogoQuery(e.target.value)}
                className="w-full pl-9 pr-9 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
              {searchingLogos ? (
                <Loader2 className="w-4 h-4 text-sky-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-sky-500/70 absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {/* Results Grid */}
            {logoResults.length > 0 && (
              <div className="space-y-2">
                <div className="grid grid-cols-6 sm:grid-cols-7 gap-2 max-h-40 overflow-y-auto p-1">
                  {logoResults.map((item) => {
                    const isSelected =
                      icon === item.url || item.variants?.some((v) => v.url === icon);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setIcon(item.url);
                          setSelectedLogoEntry(item);
                        }}
                        title={`${item.name} (${item.source})`}
                        className={`relative group flex flex-col items-center justify-center p-2 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-500/15 border-sky-500 ring-1 ring-sky-500/40'
                            : 'bg-white dark:bg-slate-900/90 border-slate-200/80 dark:border-white/10 hover:border-sky-400/50'
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={item.name}
                          loading="lazy"
                          className="w-7 h-7 object-contain"
                        />
                        {isSelected && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedLogoEntry?.variants?.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Variantes :
                    </span>
                    {selectedLogoEntry.variants.map((v) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={() => setIcon(v.url)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          icon === v.url
                            ? 'bg-sky-500 text-white border-sky-500'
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

            {logoMessage && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{logoMessage}</p>
            )}

            <div>
              <input
                type="text"
                placeholder="Ou collez une URL d’image / SVG personnalisée..."
                value={icon.startsWith('data:') ? '(Favicon intégré en Base64)' : icon}
                onChange={(e) => {
                  if (!e.target.value.startsWith('(Favicon')) {
                    setIcon(e.target.value);
                  }
                }}
                className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
              {icon && (
                <button
                  type="button"
                  onClick={() => {
                    setIcon('');
                    setSelectedLogoEntry(null);
                  }}
                  className="mt-1 text-[11px] text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  Réinitialiser l’icône
                </button>
              )}
            </div>
          </div>

          {/* Advanced Routing Options */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
            >
              {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              Options avancées (chemin, HTTPS Tailscale Serve, URL externe)
            </button>

            {showAdvanced && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-white/10">
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Chemin URL
                  </label>
                  <input
                    type="text"
                    placeholder="/"
                    value={path}
                    onChange={(e) => setPath(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Port HTTPS Tailscale Serve (optionnel)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="65535"
                    placeholder="ex: 3100, 3300..."
                    value={tailscaleHttpsPort}
                    onChange={(e) => setTailscaleHttpsPort(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white tabular-nums"
                  />
                </div>

                <div className="sm:col-span-12">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    URL complète personnalisée (remplace l’hôte automatique si renseignée)
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={customUrl}
                    onChange={(e) => setCustomUrl(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEditing ? 'Enregistrer' : 'Ajouter au dashboard'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
