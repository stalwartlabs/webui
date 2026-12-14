/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { FieldError, FieldLabel } from '@/components/forms/FieldRow';
import { FieldControl } from '@/components/forms/widgets/FieldControl';
import { fieldIds, useFormContext } from '@/components/forms/formContext';
import type { FieldRenderProps } from '@/components/forms/useDynamicForm';
import { useNow } from '@/hooks/useNow';
import { isRecord } from '@/lib/embeddedSchema';
import { formatDate, formatDateTime, formatList } from '@/lib/format';
import { imageSource } from '@/lib/imageField';
import { cn } from '@/lib/utils';
import { LinkRow } from '../BookingLinksPanel';
import { useAuthStore } from '@/stores/authStore';
import { profileFields } from './fields';
import { linkPrefix, previousSlugs, profileStatus, redirectsUntil, type ProfileStatus } from './model';

const ENABLE = 'enable';
const STATUS_STYLES: Record<ProfileStatus, string> = {
  published: 'bg-success-soft text-success',
  paused: 'bg-warning-soft text-warning',
  unpublished: 'bg-muted-strong text-muted-foreground',
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter((part) => part !== '')
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase());
  return letters.join('');
}

function ProfileAvatar({ value, name }: { value: unknown; name: string }) {
  const raw = text(value);
  const source = raw === null ? null : imageSource(raw);
  const safe =
    raw !== null &&
    source !== null &&
    (source.kind === 'url' || (source.kind === 'data' && source.mimeType.startsWith('image/')));
  return (
    <span
      className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-card text-lg font-semibold text-muted-foreground shadow-tile"
      data-slot="profile-avatar"
      aria-hidden="true"
    >
      {safe ? <img src={raw} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

function StatusBadge({ id, status, pausedUntil }: { id: string; status: ProfileStatus; pausedUntil: unknown }) {
  const { t } = useTranslation();
  const until = status === 'paused' ? text(pausedUntil) : null;
  const label =
    status === 'published'
      ? t('booking.profilePublished', 'Published')
      : status === 'paused'
        ? until
          ? t('booking.profilePausedUntil', 'Paused until {{date}}', { date: formatDateTime(until) })
          : t('booking.profilePaused', 'Paused')
        : t('booking.profileUnpublished', 'Not published');
  return (
    <span
      id={id}
      data-status={status}
      className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_STYLES[status])}
    >
      {label}
    </span>
  );
}

export function ProfileHeaderRow({ field, formField, data, errors, readOnly, onFieldChange }: FieldRenderProps) {
  const { t } = useTranslation();
  const ctx = useFormContext();
  const now = useNow();
  const accountName = useAuthStore((s) => {
    const owner = ctx.accountId ?? s.primaryAccountId;
    return owner && Object.hasOwn(s.accounts, owner) ? s.accounts[owner].name : undefined;
  });
  const ids = fieldIds(ctx.idPrefix, [formField.name]);
  const publishIds = fieldIds(ctx.idPrefix, [ENABLE]);
  const publishLabel = profileFields(ctx.schema, [ENABLE]).get(ENABLE)?.formField.label ?? ENABLE;
  const baseline = isRecord(ctx.baseline) ? ctx.baseline : {};
  const status = profileStatus(baseline, now);
  const name = text(data.displayName) ?? accountName ?? '';
  const url = text(data.url);
  const prefix = linkPrefix(url);
  const savedSlug = text(baseline.slug);
  const slug = text(data.slug);
  const moved = savedSlug !== null && slug !== null && slug !== savedSlug;
  const old = previousSlugs(data.previousSlugs);
  const until = redirectsUntil(data.slugRedirectsUntil);
  const error = errors[formField.name];
  const prefixId = `${ids.inputId}-prefix`;
  const noticeId = `${ids.inputId}-notice`;
  const describedBy = [ids.descriptionId, prefix ? prefixId : null, moved ? noticeId : null, error ? ids.errorId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div data-slot="profile-header" className="space-y-4 py-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-muted p-4">
        <ProfileAvatar value={data.avatar} name={name} />
        <div className="min-w-0 flex-1 basis-[12rem] space-y-1">
          <p className="truncate text-base font-semibold" data-slot="profile-name">
            {name || t('booking.profileNoName', 'No display name')}
          </p>
          <StatusBadge id={`${publishIds.inputId}-status`} status={status} pausedUntil={baseline.pausedUntil} />
        </div>
        <div className="flex items-center gap-2.5">
          <Switch
            id={publishIds.inputId}
            checked={data[ENABLE] === true}
            onCheckedChange={(checked) => onFieldChange(ENABLE, checked)}
            disabled={readOnly}
            aria-describedby={`${publishIds.inputId}-status`}
          />
          <Label htmlFor={publishIds.inputId} className="text-[13.5px] font-semibold">
            {publishLabel}
          </Label>
        </div>
      </div>

      {url && (
        <ul>
          <LinkRow
            icon={<Globe className="h-4 w-4" aria-hidden="true" />}
            title={t('booking.publicLink', 'Public page')}
            url={url}
            details={
              status === 'unpublished'
                ? t('booking.profileLinkOffline', 'Visitors cannot open it until the profile is published.')
                : undefined
            }
            inactive={status === 'unpublished'}
            slot="profile"
          />
        </ul>
      )}

      <div data-slot="field-row" className="field-grid">
        <div className="min-w-0 space-y-1 @xl:pt-2">
          <FieldLabel id={ids.labelId} htmlFor={ids.inputId} label={formField.label} marker={null} locked={false} />
          <p id={ids.descriptionId} className="text-[12.5px] leading-relaxed text-muted-foreground">
            {savedSlug === null
              ? [
                  field.patternHint,
                  t(
                    'booking.slugHelpUnsaved',
                    'Leave it empty and the address of the account is used when the profile is saved.',
                  ),
                ]
                  .filter(Boolean)
                  .join(' ')
              : field.patternHint}
          </p>
        </div>
        <div className="min-w-0 space-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1.5 sm:flex-nowrap">
            {prefix && (
              <span
                id={prefixId}
                className="min-w-0 max-w-full break-all font-mono text-xs text-muted-foreground sm:truncate"
                data-slot="slug-prefix"
              >
                {prefix}
              </span>
            )}
            <div className="min-w-0 flex-1 basis-40">
              <FieldControl
                type={field.type}
                field={field}
                formField={formField}
                value={data[formField.name]}
                onChange={(next) => {
                  onFieldChange(formField.name, next);
                  if (savedSlug === null && slug === null && text(next) !== null && data[ENABLE] !== true)
                    onFieldChange(ENABLE, true);
                }}
                readOnly={readOnly}
                control={{
                  id: ids.inputId,
                  'aria-labelledby': ids.labelId,
                  'aria-describedby': describedBy,
                  'aria-invalid': error ? true : undefined,
                }}
              />
            </div>
          </div>
          <FieldError id={ids.errorId} error={error} />
          {moved && (
            <p id={noticeId} role="status" className="rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">
              {t('booking.slugMoveNotice', 'Saving moves the public link. The old link keeps redirecting for a while.')}
            </p>
          )}
          {old.length > 0 && until && (
            <p className="text-xs text-muted-foreground" data-slot="previous-slugs">
              {t('booking.previousSlugsUntil', 'Old links ({{names}}) keep redirecting until {{date}}.', {
                names: formatList(old),
                date: formatDate(until),
              })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
