import React, { useEffect, useState } from 'react';
import { Plus, LayoutGrid, List as ListIcon, Pencil, Trash2 } from 'lucide-react';
import { apiRequest } from './api.js';

interface FrontendAsset {
  id: string;
  asset_key: string;
  title: string;
  category: string;
  media_type: string;
  file_url: string;
  file_size: number | null;
  mime_type: string | null;
  usage_context: string | null;
  created_at: string;
  updated_at: string;
}

const CATEGORIES = [
  'All',
  'Hero Banners',
  'Sample Generations',
  'Image Studio',
  'Video Studio',
  'Audio Studio',
  'Effects',
  'Thumbnails',
  'App Previews',
  'Logos',
  'General'
];

export function FrontendAssetsView() {
  const [assets, setAssets] = useState<FrontendAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<FrontendAsset | null>(null);
  const [formKey, setFormKey] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('General');
  const [formMediaType, setFormMediaType] = useState('image');
  const [formUrl, setFormUrl] = useState('');
  const [formFile, setFormFile] = useState<File | null>(null);
  const [formUsage, setFormUsage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadAssets = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; assets: FrontendAsset[] }>(
        `/api/admin/frontend-assets.php?category=${encodeURIComponent(selectedCategory)}&search=${encodeURIComponent(searchQuery)}`
      );
      if (res.success) {
        setAssets(res.assets || []);
      }
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAssets();
  }, [selectedCategory, searchQuery]);

  const openCreateModal = () => {
    setEditingAsset(null);
    setFormKey('');
    setFormTitle('');
    setFormCategory('General');
    setFormMediaType('image');
    setFormUrl('');
    setFormFile(null);
    setFormUsage('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (asset: FrontendAsset) => {
    setEditingAsset(asset);
    setFormKey(asset.asset_key);
    setFormTitle(asset.title);
    setFormCategory(asset.category);
    setFormMediaType(asset.media_type);
    setFormUrl(asset.file_url);
    setFormFile(null);
    setFormUsage(asset.usage_context || '');
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKey || !formTitle) {
      setError('Asset key and title are required.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const formData = new FormData();
      if (editingAsset) formData.append('id', editingAsset.id);
      formData.append('asset_key', formKey);
      formData.append('title', formTitle);
      formData.append('category', formCategory);
      formData.append('media_type', formMediaType);
      formData.append('file_url', formUrl);
      formData.append('usage_context', formUsage);
      if (formFile) {
        formData.append('file', formFile);
      }

      const res = await fetch('/api/admin/frontend-assets.php', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('flontmie_token') || localStorage.getItem('spacix_token') || ''}`
        },
        body: formData
      });
      const data = await res.json();

      if (data.success) {
        setModalOpen(false);
        loadAssets();
      } else {
        setError(data.error || 'Failed to save asset.');
      }
    } catch (e: any) {
      setError(e.message || 'Network error.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this asset?')) return;
    try {
      const res = await apiRequest<{ success: boolean }>(`/api/admin/frontend-assets.php?id=${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      if (res.success) {
        loadAssets();
      }
    } catch (e: any) {
      alert('Failed to delete: ' + (e.message || 'Unknown error'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">Frontend Assets Manager</h2>
          <p className="text-sm text-[#8f8f9b]">Manage all platform visuals, banners, sample media, and dynamic registry keys.</p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
        >
          <Plus className="w-4 h-4" /> Upload New Asset
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-[#121216] border border-[#22222a] p-4 rounded-xl">
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                selectedCategory === cat ? 'bg-lime-400/15 text-lime-400 border border-lime-400/30' : 'text-[#8f8f9b] hover:text-white hover:bg-[#1a1a20]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <input
            type="text"
            placeholder="Search key or title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full md:w-64 h-9 px-3 rounded-lg bg-[#18181f] border border-[#2a2a33] text-sm text-white placeholder-[#6b6b78] focus:outline-none focus:border-lime-400/50"
          />
          <div className="flex bg-[#18181f] border border-[#2a2a33] rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-[#2a2a33] text-white' : 'text-[#8f8f9b]'}`}
              title="Grid View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-[#2a2a33] text-white' : 'text-[#8f8f9b]'}`}
              title="List View"
            >
              <ListIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Asset Content */}
      {loading ? (
        <div className="py-20 text-center text-[#8f8f9b]">Loading frontend assets...</div>
      ) : assets.length === 0 ? (
        <div className="py-20 text-center text-[#8f8f9b] bg-[#121216] border border-[#22222a] rounded-2xl">
          <p>No frontend assets found matching your criteria.</p>
          <button onClick={openCreateModal} className="mt-3 text-sm text-lime-400 underline">Upload your first asset</button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {assets.map(asset => (
            <div key={asset.id} className="bg-[#121216] border border-[#22222a] rounded-xl overflow-hidden flex flex-col group hover:border-[#333340] transition">
              <div className="relative aspect-video bg-[#1a1a20] flex items-center justify-center overflow-hidden">
                {asset.media_type === 'video' ? (
                  <video src={asset.file_url} className="w-full h-full object-cover" muted />
                ) : (
                  <img src={asset.file_url} alt={asset.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" onError={(e) => { (e.target as HTMLImageElement).src = './brand/logo.png'; }} />
                )}
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/60 backdrop-blur-md text-[10px] font-mono text-lime-400 border border-lime-400/25">
                  {asset.asset_key}
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="font-semibold text-sm text-white truncate">{asset.title}</h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] px-2 py-0.5 rounded bg-[#1c1c24] text-[#a0a0b0]">{asset.category}</span>
                    <span className="text-[11px] text-[#6b6b78]">{asset.media_type}</span>
                  </div>
                  {asset.usage_context && (
                    <p className="text-xs text-[#8f8f9b] mt-2 line-clamp-2">{asset.usage_context}</p>
                  )}
                </div>
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-[#1a1a20]">
                  <span className="text-[10px] text-[#6b6b78] truncate max-w-[140px]" title={asset.file_url}>{asset.file_url}</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditModal(asset)}
                      className="p-1.5 rounded-lg bg-[#1c1c24] hover:bg-[#282832] text-white transition"
                      title="Edit / Replace"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(asset.id)}
                      className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition"
                      title="Delete Asset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-[#121216] border border-[#22222a] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#22222a] text-xs text-[#8f8f9b] uppercase font-mono">
                <th className="p-4">Asset</th>
                <th className="p-4">Key</th>
                <th className="p-4">Category</th>
                <th className="p-4">Type</th>
                <th className="p-4">Usage Reference</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a1a20] text-sm">
              {assets.map(asset => (
                <tr key={asset.id} className="hover:bg-[#16161c] transition">
                  <td className="p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded bg-[#1c1c24] overflow-hidden flex-none flex items-center justify-center">
                      <img src={asset.file_url} alt="" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).src = './brand/logo.png'; }} />
                    </div>
                    <span className="font-semibold text-white">{asset.title}</span>
                  </td>
                  <td className="p-4 font-mono text-xs text-lime-400">{asset.asset_key}</td>
                  <td className="p-4"><span className="text-xs px-2 py-0.5 rounded bg-[#1c1c24] text-[#a0a0b0]">{asset.category}</span></td>
                  <td className="p-4 text-xs text-[#8f8f9b]">{asset.media_type}</td>
                  <td className="p-4 text-xs text-[#8f8f9b] max-w-xs truncate">{asset.usage_context || 'Global UI Asset'}</td>
                  <td className="p-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button onClick={() => openEditModal(asset)} className="p-1.5 rounded-lg bg-[#1c1c24] hover:bg-[#282832] text-white transition" title="Edit">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(asset.id)} className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Upload / Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#121216] border border-[#282833] w-full max-w-lg rounded-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-white mb-4">{editingAsset ? 'Edit / Replace Frontend Asset' : 'Upload New Frontend Asset'}</h3>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Asset Key (Unique Registry Identifier)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. hero_banner, effects_human"
                  value={formKey}
                  onChange={(e) => setFormKey(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#18181f] border border-[#2a2a33] text-sm text-white focus:outline-none focus:border-lime-400 font-mono"
                />
                <p className="text-[11px] text-[#6b6b78] mt-1">Frontend components load this asset automatically using this key.</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Asset Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Landing Hero Visual"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#18181f] border border-[#2a2a33] text-sm text-white focus:outline-none focus:border-lime-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#18181f] border border-[#2a2a33] text-sm text-white focus:outline-none focus:border-lime-400"
                  >
                    {CATEGORIES.filter(c => c !== 'All').map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Media Type</label>
                  <select
                    value={formMediaType}
                    onChange={(e) => setFormMediaType(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#18181f] border border-[#2a2a33] text-sm text-white focus:outline-none focus:border-lime-400"
                  >
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Upload File (Device / Folder)</label>
                <input
                  type="file"
                  onChange={(e) => setFormFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[#8f8f9b] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#22222d] file:text-white hover:file:bg-[#2a2a38] transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Or External File URL</label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#18181f] border border-[#2a2a33] text-sm text-white focus:outline-none focus:border-lime-400 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8f8f9b] mb-1">Usage Context / Where Referenced</label>
                <textarea
                  rows={2}
                  placeholder="Describe where this asset is rendered on the frontend..."
                  value={formUsage}
                  onChange={(e) => setFormUsage(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#18181f] border border-[#2a2a33] text-sm text-white focus:outline-none focus:border-lime-400"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#22222a]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#1a1a22] text-[#8f8f9b] hover:text-white text-sm font-medium transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition disabled:opacity-50"
                >
                  {saving ? 'Saving Asset...' : 'Save Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
