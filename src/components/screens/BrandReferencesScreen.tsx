import { Check, Loader2, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '../../lib/api';
import type { BrandReference } from '../../types/news';

interface BrandReferencesScreenProps {
  brandRefs: BrandReference[];
  onChange: (refs: BrandReference[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function BrandReferencesScreen({
  brandRefs,
  onChange,
  onNotify,
}: BrandReferencesScreenProps) {
  const [name, setName] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      onNotify('error', 'Please upload a PNG, JPG, or WebP reference graphic.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      onNotify('error', 'Reference image must be under 6 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewDataUrl(reader.result);
        if (!name.trim()) {
          setName(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeUpload = async () => {
    if (!previewDataUrl || !name.trim()) {
      onNotify('error', 'Upload a reference graphic and enter a style name first.');
      return;
    }
    setAnalyzing(true);
    try {
      const { brandRefs: updated } = await api.analyzeBrandRef({
        name: name.trim(),
        imageDataUrl: previewDataUrl,
        setAsDefault,
      });
      onChange(updated);
      setName('');
      setPreviewDataUrl(null);
      if (fileRef.current) fileRef.current.value = '';
      onNotify('success', 'Gemini Vision extracted your graphic style blueprint and saved it.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reference analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const { brandRefs: updated } = await api.updateBrandRef(id, { isDefault: true });
      onChange(updated);
      onNotify('success', 'Updated default BM NEWS graphic style reference.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update default style.');
    }
  };

  const handleColorUpdate = async (
    id: string,
    field: 'primaryColor' | 'accentColor' | 'backgroundColor' | 'textColor',
    value: string
  ) => {
    try {
      const { brandRefs: updated } = await api.updateBrandRef(id, { [field]: value });
      onChange(updated);
    } catch {
      // Ignore intermediate invalid values
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { brandRefs: updated } = await api.deleteBrandRef(id);
      onChange(updated);
      onNotify('info', 'Graphic reference removed.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not delete style reference.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          Graphic Reference Manager
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Upload your own news graphic references. Gemini Vision extracts their layout, colors, typography feel, and spacing so BM NEWS generates original, copyright-safe visuals in your exact brand identity.
        </p>
      </div>

      {/* Upload & Vision Extraction Card */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full h-52 rounded-xl border border-dashed border-slate-300 dark:border-[#2A3B5E] bg-slate-50 dark:bg-[#070D19] hover:border-[#D4AF37] transition-colors flex flex-col items-center justify-center gap-2 overflow-hidden cursor-pointer"
          >
            {previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt="Uploaded reference preview"
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <Upload className="w-6 h-6 text-[#9A7B1C] dark:text-[#D4AF37]" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Select reference graphic
                </span>
                <span className="text-xs text-slate-500">PNG, JPG, or WebP up to 6 MB</span>
              </>
            )}
          </button>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-editorial text-xl font-semibold text-slate-900 dark:text-white">
            Extract Visual Style Blueprint
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            The analyzer inspects palette balance, layout structure, and typography mood — it never copies third-party logos, copyrighted photos, or article text.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Style Reference Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. BM Breaking Gold Edition"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-[#1E2D4A] bg-slate-50 dark:bg-[#070D19] text-slate-900 dark:text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={setAsDefault}
              onChange={(e) => setSetAsDefault(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Set as default style for AI Post Studio and automatic generation</span>
          </label>
          <div>
            <button
              type="button"
              onClick={() => void handleAnalyzeUpload()}
              disabled={analyzing || !previewDataUrl}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#0B1528] text-white dark:bg-[#D4AF37] dark:text-[#070D19] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{analyzing ? 'Analyzing with Gemini Vision…' : 'Analyze & Save Style Reference'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Saved Style Library */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {brandRefs.map((ref) => (
          <div
            key={ref.id}
            className="p-5 rounded-xl bg-white dark:bg-[#0E1729] border border-slate-200 dark:border-[#1E2D4A] flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {ref.layoutType.replace('-', ' ')}
                    {ref.isDefault ? ' · Default active style' : ''}
                  </div>
                  <h3 className="font-editorial text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                    {ref.name}
                  </h3>
                </div>
                {ref.previewImageDataUrl && (
                  <img
                    src={ref.previewImageDataUrl}
                    alt={ref.name}
                    className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-[#1E2D4A] shrink-0"
                  />
                )}
              </div>

              {/* Editable Color Swatches */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                {(
                  [
                    ['backgroundColor', 'Canvas'],
                    ['primaryColor', 'Surface'],
                    ['accentColor', 'Accent'],
                    ['textColor', 'Text'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="block text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="block mb-1">{label}</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={ref[field]}
                        onChange={(e) => void handleColorUpdate(ref.id, field, e.target.value)}
                        className="w-6 h-6 rounded border border-slate-300 dark:border-[#2A3B5E] bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-[10px] uppercase">{ref[field]}</span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-1">
                <p>
                  <strong className="text-slate-800 dark:text-slate-100">Typography:</strong>{' '}
                  {ref.typographyStyle}
                </p>
                <p>
                  <strong className="text-slate-800 dark:text-slate-100">Composition:</strong>{' '}
                  {ref.compositionNotes}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-[#1E2D4A] flex items-center justify-between">
              {ref.isDefault ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  <span>Active default</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSetDefault(ref.id)}
                  className="text-xs font-medium text-[#9A7B1C] dark:text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Set as default
                </button>
              )}

              {ref.id !== 'bm-default-midnight-gold' && (
                <button
                  type="button"
                  onClick={() => void handleDelete(ref.id)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
