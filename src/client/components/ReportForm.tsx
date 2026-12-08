import { useState, type FormEvent } from 'react';
import { Upload, X } from 'lucide-react';
import { CONFIG } from '../../config/index.js';
import {
  ITEM_CATEGORIES,
  type GeoLocation,
  type HoldingLocation,
  type ItemCategory,
} from '../../models/types.js';
import { compressImageFile } from '../imageCompress.js';
import { MapsLocationPicker } from './MapsLocationPicker.tsx';

interface ReportFormProps {
  mode: 'lost' | 'found';
  onSubmit: (payload: {
    title: string;
    description: string;
    category?: ItemCategory;
    timestampIso: string;
    location: GeoLocation;
    imageThumb?: string;
    currentHolding?: HoldingLocation;
  }) => Promise<void>;
  onCancel: () => void;
}

function defaultLocalDatetimeValue(): string {
  const d = new Date(Date.now() - 30 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function ReportForm({ mode, onSubmit, onCancel }: ReportFormProps) {
  const isFound = mode === 'found';
  const idPrefix = isFound ? 'found' : 'lost';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ItemCategory | ''>('');
  const [dateTimeLocal, setDateTimeLocal] = useState(defaultLocalDatetimeValue);
  const [location, setLocation] = useState<GeoLocation>({
    lat: CONFIG.campusCenter.lat,
    lng: CONFIG.campusCenter.lng,
    label: 'Central Library, NIAT KKH',
  });
  const [currentHolding, setCurrentHolding] = useState<HoldingLocation>('security_desk');
  const [imageThumb, setImageThumb] = useState<string | undefined>(undefined);
  const [imageName, setImageName] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleFileChange(file: File | null) {
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageFile(file);
      setImageThumb(compressed);
      setImageName(file.name);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process photo.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (title.trim().length < CONFIG.validation.titleMinLength) {
      errors.title = `Title must be at least ${CONFIG.validation.titleMinLength} characters.`;
    }
    if (description.trim().length < CONFIG.validation.descriptionMinLength) {
      errors.description = `Description must be at least ${CONFIG.validation.descriptionMinLength} characters.`;
    }
    const parsedTime = Date.parse(dateTimeLocal);
    if (Number.isNaN(parsedTime) || parsedTime > Date.now() + 60_000) {
      errors.timestamp = 'Date and time must be valid and not in the future.';
    }
    if (!location.label.trim()) {
      errors.location = 'Location name is required.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError(null);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        category: category || undefined,
        timestampIso: new Date(parsedTime).toISOString(),
        location: { ...location, label: location.label.trim() },
        imageThumb,
        currentHolding: isFound ? currentHolding : undefined,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby={`${idPrefix}-form-heading`}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 space-y-6"
    >
      <div className="space-y-1">
        <h1
          id={`${idPrefix}-form-heading`}
          className="text-2xl font-bold text-slate-900 dark:text-slate-100"
        >
          {isFound ? 'Report a Found Item' : 'Report a Lost Item'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {isFound
            ? 'Our Intake Agent extracts public details and isolates private verification clues server-side so only the true owner can claim it.'
            : 'Describe your item and where you last had it. Our Matching Agent immediately scans open campus submissions.'}
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-red-300 bg-red-50 text-red-800 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200 text-sm"
        >
          {formError}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-title`}
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1"
            >
              Item title *
            </label>
            <input
              id={`${idPrefix}-title`}
              type="text"
              required
              maxLength={CONFIG.validation.titleMaxLength}
              value={title}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? `${idPrefix}-title-err` : undefined}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isFound
                  ? 'e.g., Black Leather Wallet near Canteen'
                  : 'e.g., Black Leather Bi-Fold Wallet'
              }
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            {fieldErrors.title && (
              <p
                id={`${idPrefix}-title-err`}
                role="alert"
                className="mt-1 text-xs text-red-700 dark:text-red-400"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-category`}
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1"
            >
              Category *
            </label>
            <select
              id={`${idPrefix}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value as ItemCategory | '')}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="">Auto-detect from photo &amp; text (Recommended)</option>
              {ITEM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-description`}
            className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1"
          >
            {isFound
              ? 'Description & hidden details (inside contents, stickers, markings) *'
              : 'Detailed description (brand, color, distinctive marks) *'}
          </label>
          <textarea
            id={`${idPrefix}-description`}
            required
            rows={4}
            maxLength={CONFIG.validation.descriptionMaxLength}
            value={description}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={
              fieldErrors.description ? `${idPrefix}-desc-err` : `${idPrefix}-desc-hint`
            }
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isFound
                ? 'Include color, condition, and private details inside/underneath that only the owner would know.'
                : 'Describe brand, color, scratches, stickers, or accessories attached.'
            }
            className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <p id={`${idPrefix}-desc-hint`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sensitive IDs or card numbers are automatically redacted from public listings.
          </p>
          {fieldErrors.description && (
            <p
              id={`${idPrefix}-desc-err`}
              role="alert"
              className="mt-1 text-xs text-red-700 dark:text-red-400"
            >
              {fieldErrors.description}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${idPrefix}-timestamp`}
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1"
            >
              {isFound ? 'Date & time found *' : 'Date & time lost *'}
            </label>
            <input
              id={`${idPrefix}-timestamp`}
              type="datetime-local"
              required
              value={dateTimeLocal}
              aria-invalid={Boolean(fieldErrors.timestamp)}
              aria-describedby={fieldErrors.timestamp ? `${idPrefix}-time-err` : undefined}
              onChange={(e) => setDateTimeLocal(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            {fieldErrors.timestamp && (
              <p
                id={`${idPrefix}-time-err`}
                role="alert"
                className="mt-1 text-xs text-red-700 dark:text-red-400"
              >
                {fieldErrors.timestamp}
              </p>
            )}
          </div>

          {isFound && (
            <div>
              <label
                htmlFor="found-holding"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1"
              >
                Where is the item now? *
              </label>
              <select
                id="found-holding"
                value={currentHolding}
                onChange={(e) => setCurrentHolding(e.target.value as HoldingLocation)}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="security_desk">Turned in at Campus Security Desk</option>
                <option value="with_finder">Currently with me (finder)</option>
                <option value="other">Other campus office / reception</option>
              </select>
            </div>
          )}
        </div>

        {/* Photo upload with client-side resize/compress & accessible preview */}
        <div className="space-y-2">
          <label
            htmlFor={`${idPrefix}-photo`}
            className="block text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            Item photo (optional, scanned by AI Vision &amp; resized under 300 KB)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor={`${idPrefix}-photo`}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>{imageThumb ? 'Replace photo' : 'Upload photo'}</span>
              <input
                id={`${idPrefix}-photo`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
            {imageThumb && (
              <button
                type="button"
                onClick={() => {
                  setImageThumb(undefined);
                  setImageName('');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove photo</span>
              </button>
            )}
          </div>
          {imageThumb && (
            <div className="mt-2 inline-block max-w-full border border-slate-200 dark:border-slate-700 rounded-lg p-2 bg-slate-50 dark:bg-slate-950">
              <img
                src={imageThumb}
                alt={`Preview of ${title || 'uploaded item'} (${imageName || 'compressed JPEG'})`}
                referrerPolicy="no-referrer"
                className="max-h-40 max-w-full rounded object-contain"
              />
            </div>
          )}
        </div>

        <MapsLocationPicker
          idPrefix={idPrefix}
          value={location}
          onChange={setLocation}
          errorText={fieldErrors.location}
        />

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {submitting
              ? 'Analyzing & Matching...'
              : isFound
                ? 'Submit Found Item'
                : 'Submit Lost Report'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
