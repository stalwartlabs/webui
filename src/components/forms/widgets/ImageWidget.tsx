/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ImageIcon, Link2, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BufferedInput } from '@/components/forms/widgets/BufferedInputs';
import { formatList, formatNumber, formatSize } from '@/lib/format';
import {
  dimensionIssue,
  encodedLengthIssue,
  fileTypeIssue,
  imageIssueMessage,
  imageRules,
  imageSource,
  maxImageBytes,
  mimeLabel,
  urlIssue,
  type ImageBackground,
  type ImageIssue,
  type ImageRules,
} from '@/lib/imageField';
import { cn } from '@/lib/utils';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeString } from '@/types/schema';

type Loaded = { src: string; width: number; height: number } | { src: string; failed: true };

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read')));
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(file);
  });
}

function imageSize(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('decode'));
    img.src = src;
  });
}

export function ImageThumb({
  src,
  background,
  square,
  size = 'full',
  onLoad,
  onError,
}: {
  src: string;
  background: ImageBackground;
  square?: boolean;
  size?: 'full' | 'compact';
  onLoad?: (width: number, height: number) => void;
  onError?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <span
      data-slot="image-thumb"
      data-background={background}
      className={cn(
        'relative grid shrink-0 place-items-center overflow-hidden shadow-[inset_0_0_0_1px_var(--border)]',
        background === 'dark' ? 'checker-dark' : 'checker-light',
        size === 'compact'
          ? cn('h-8 rounded-md p-1', square ? 'w-8' : 'w-20')
          : cn('h-20 rounded-xl p-3', square ? 'w-20' : 'w-40'),
      )}
    >
      <img
        src={src}
        alt=""
        className="max-h-full max-w-full object-contain"
        onLoad={(e) => onLoad?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
        onError={onError}
      />
      {size === 'full' && (
        <span
          className={cn(
            'absolute bottom-1 left-1.5 rounded px-1.5 text-[10px] font-semibold uppercase tracking-wider',
            background === 'dark' ? 'checker-tag-dark' : 'checker-tag-light',
          )}
        >
          {background === 'dark' ? t('image.onDark', 'Dark') : t('image.onLight', 'Light')}
        </span>
      )}
    </span>
  );
}

function ruleHint(t: TFunction, rules: ImageRules, maxBytes: number | null): string {
  const types = formatList(rules.accept.map(mimeLabel), 'disjunction');
  const parts = [types];
  if (rules.square && rules.minSize != null) {
    parts.push(t('image.squareMin', 'square, at least {{min}} × {{min}}', { min: formatNumber(rules.minSize) }));
  } else if (rules.square) {
    parts.push(t('image.square', 'square'));
  }
  if (maxBytes != null) {
    parts.push(t('image.upTo', 'up to {{size}}', { size: formatSize(maxBytes, { compact: true }) }));
  }
  return parts.join(', ');
}

export function ImageWidget({ type, formField, value, onChange, readOnly, control }: WidgetProps<FieldTypeString>) {
  const { t } = useTranslation();
  const rules = imageRules(formField.name);
  const str = typeof value === 'string' && value !== '' ? value : null;
  const source = str ? imageSource(str) : null;
  const [urlMode, setUrlMode] = useState(false);
  const [issue, setIssue] = useState<ImageIssue | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const current = loaded && loaded.src === str ? loaded : null;
  const showUrl = urlMode || source?.kind === 'url' || source?.kind === 'invalid';
  const maxBytes = maxImageBytes(type.maxLength, rules.accept[0] ?? 'image/png', rules.maxBytes);
  const hint = ruleHint(t, rules, maxBytes);
  const label = formField.label;
  const issueId = useId();
  const describedBy = [control['aria-describedby'], issue ? issueId : null].filter(Boolean).join(' ') || undefined;

  const handleFile = async (file: File) => {
    const typeIssue = fileTypeIssue(rules, file.type);
    if (typeIssue) {
      setIssue(typeIssue);
      return;
    }
    const limit = maxImageBytes(type.maxLength, file.type, rules.maxBytes);
    if (limit != null && file.size > limit) {
      setIssue({ code: 'tooLarge', bytes: file.size, maxBytes: limit });
      return;
    }
    setBusy(true);
    try {
      const dataUri = await readAsDataUrl(file);
      const lengthIssue = encodedLengthIssue(dataUri, type.maxLength, file.type, rules.maxBytes);
      if (lengthIssue) {
        setIssue(lengthIssue);
        return;
      }
      const size = await imageSize(dataUri).catch(() => null);
      if (!size) {
        setIssue({ code: 'unreadable' });
        return;
      }
      const sizeIssue = dimensionIssue(rules, file.type, size.width, size.height);
      if (sizeIssue) {
        setIssue(sizeIssue);
        return;
      }
      setIssue(null);
      setUrlMode(false);
      setLoaded({ src: dataUri, ...size });
      onChange(dataUri);
    } catch {
      setIssue({ code: 'unreadable' });
    } finally {
      setBusy(false);
    }
  };

  const commitUrl = (raw: string) => {
    const next = raw.trim();
    if (next === '') {
      setIssue(null);
      if (source?.kind !== 'data') onChange(type.nullable ? null : '');
      return;
    }
    const badUrl = urlIssue(next);
    setIssue(badUrl);
    if (!badUrl) onChange(next);
  };

  const remove = () => {
    setIssue(null);
    setUrlMode(false);
    onChange(type.nullable ? null : '');
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && !readOnly) void handleFile(file);
  };

  const meta = (() => {
    if (!source) return null;
    if (current && 'failed' in current) return t('image.loadFailed', 'The image could not be loaded.');
    const dims =
      current && current.width > 0 ? `${formatNumber(current.width)} × ${formatNumber(current.height)}` : null;
    if (source.kind === 'data') {
      return [mimeLabel(source.mimeType), dims, formatSize(source.bytes, { compact: true })]
        .filter(Boolean)
        .join(' · ');
    }
    if (source.kind === 'url') {
      return [t('image.remote', 'Remote image'), dims].filter(Boolean).join(' · ');
    }
    return null;
  })();

  const uploadButton = (text: string) => (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={readOnly || busy}
      onClick={() => fileInput.current?.click()}
      aria-label={`${text}: ${label}`}
      aria-describedby={issue ? issueId : undefined}
    >
      <Upload aria-hidden="true" />
      {text}
    </Button>
  );
  const urlButton = !showUrl && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={readOnly}
      onClick={() => {
        setIssue(null);
        setUrlMode(true);
      }}
    >
      <Link2 aria-hidden="true" />
      {t('image.useUrl', 'Use a URL')}
    </Button>
  );
  const removeButton = str && (
    <Button type="button" variant="ghost-danger" size="sm" disabled={readOnly} onClick={remove}>
      <Trash2 aria-hidden="true" />
      {t('image.remove', 'Remove')}
    </Button>
  );

  return (
    <div data-slot="image-widget" className="space-y-2.5">
      <input
        ref={fileInput}
        type="file"
        accept={rules.accept.join(',')}
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onInput={(e) => e.stopPropagation()}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleFile(file);
        }}
      />
      {str && source?.kind !== 'invalid' ? (
        <div className="flex flex-wrap gap-2">
          {rules.backgrounds.map((background, i) => (
            <ImageThumb
              key={background}
              src={str}
              background={background}
              square={rules.square}
              onLoad={i === 0 ? (width, height) => setLoaded({ src: str, width, height }) : undefined}
              onError={i === 0 ? () => setLoaded({ src: str, failed: true }) : undefined}
            />
          ))}
        </div>
      ) : (
        !showUrl && (
          <div
            data-slot="image-drop"
            onDragOver={(e) => {
              e.preventDefault();
              if (!readOnly) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] border-dashed border-input bg-muted/45 p-3.5 transition-colors',
              dragging && 'border-primary bg-highlight',
              issue && 'border-destructive',
            )}
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-card text-muted-foreground shadow-tile">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="text-[13.5px] font-semibold">{t('image.drop', 'Drop an image here')}</p>
              <p className="text-xs text-muted-foreground">{hint}</p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              {uploadButton(t('image.upload', 'Upload'))}
              {urlButton}
            </div>
          </div>
        )
      )}
      {showUrl && (
        <div className="flex flex-wrap items-center gap-2">
          <BufferedInput
            {...control}
            aria-describedby={describedBy}
            aria-invalid={issue?.code === 'badUrl' || undefined}
            value={source?.kind === 'data' ? '' : (str ?? '')}
            onCommit={commitUrl}
            disabled={readOnly}
            type="url"
            inputMode="url"
            placeholder="https://example.com/logo.png"
            aria-label={control['aria-label'] ?? `${label}: ${t('image.url', 'Image URL')}`}
            className="min-w-[16rem] flex-1 font-mono text-[13px]"
          />
          {uploadButton(t('image.upload', 'Upload'))}
          {removeButton}
        </div>
      )}
      {(meta || (str && !showUrl)) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {meta && <span className="text-xs text-muted-foreground">{meta}</span>}
          {str && !showUrl && (
            <div className="flex flex-wrap gap-1.5">
              {uploadButton(t('image.replace', 'Replace'))}
              {urlButton}
              {removeButton}
            </div>
          )}
        </div>
      )}
      {issue && (
        <p id={issueId} role="alert" className="text-xs font-medium text-destructive">
          {imageIssueMessage(t, issue)}
        </p>
      )}
      {busy && <span className="sr-only">{t('image.reading', 'Reading the image...')}</span>}
    </div>
  );
}
