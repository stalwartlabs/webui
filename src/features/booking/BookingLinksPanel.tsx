/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { ExternalLink, Globe, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/common/CopyButton';
import { FormSectionCard } from '@/components/forms/FormSections';
import { useNow } from '@/hooks/useNow';
import { isRecord } from '@/lib/embeddedSchema';
import { formatDateTime, formatList, formatNumber } from '@/lib/format';
import type { ObjectPanelProps } from '@/extensions/types';
import { isWebUrl } from '@/lib/webUrl';

interface PrivateLink {
  key: string;
  url: string | null;
  recipient: string | null;
  uses: number;
  maxUses: number | null;
  expiresAt: Date | null;
}

function parsePrivateLinks(value: unknown): PrivateLink[] {
  const links = isRecord(value) ? Object.entries(value) : [];
  return links
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, raw]) => {
      const link = isRecord(raw) ? raw : {};
      const name = typeof link.recipientName === 'string' && link.recipientName !== '' ? link.recipientName : null;
      const email = typeof link.recipientEmail === 'string' && link.recipientEmail !== '' ? link.recipientEmail : null;
      const expires = typeof link.expiresAt === 'string' ? new Date(link.expiresAt) : null;
      return {
        key,
        url: typeof link.url === 'string' && link.url !== '' ? link.url : null,
        recipient:
          name && email ? i18n.t('booking.linkRecipient', '{{name}} <{{email}}>', { name, email }) : (name ?? email),
        uses: typeof link.uses === 'number' ? link.uses : 0,
        maxUses: typeof link.maxUses === 'number' ? link.maxUses : null,
        expiresAt: expires && !Number.isNaN(expires.getTime()) ? expires : null,
      };
    });
}

export function BookingLinksPanel({ objectId, data }: ObjectPanelProps) {
  const { t } = useTranslation();
  const now = useNow();
  if (!objectId) return null;
  const publicUrl = typeof data.url === 'string' && data.url !== '' ? data.url : null;
  const links = parsePrivateLinks(data.privateLinks);
  const enabled = data.enable !== false;
  if (!publicUrl && links.length === 0) return null;

  return (
    <FormSectionCard title={t('booking.links', 'Shareable links')}>
      <div className="space-y-3 py-4" data-slot="booking-links">
        {!enabled && (
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
            {t(
              'booking.pageDisabled',
              'This page is turned off, so visitors cannot open its public link. Private links keep working.',
            )}
          </p>
        )}
        <ul className="space-y-2">
          {publicUrl && (
            <LinkRow
              icon={<Globe className="h-4 w-4" aria-hidden="true" />}
              title={t('booking.publicLink', 'Public page')}
              url={publicUrl}
              slot="public"
            />
          )}
          {links.map((link) => {
            const usedUp = link.maxUses !== null && link.uses >= link.maxUses;
            const expired = link.expiresAt !== null && link.expiresAt.getTime() <= now;
            const details = [
              link.recipient,
              link.maxUses !== null
                ? t('booking.linkUses', '{{uses}} of {{max}} uses', {
                    count: link.maxUses,
                    uses: formatNumber(link.uses),
                    max: formatNumber(link.maxUses),
                  })
                : null,
              link.expiresAt
                ? expired
                  ? t('booking.linkExpired', 'Expired {{date}}', { date: formatDateTime(link.expiresAt) })
                  : t('booking.linkExpires', 'Expires {{date}}', { date: formatDateTime(link.expiresAt) })
                : null,
              usedUp ? t('booking.linkUsedUp', 'No uses left') : null,
            ].filter((item): item is string => !!item);
            return (
              <LinkRow
                key={link.key}
                icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                title={t('booking.privateLink', 'Private link {{name}}', { name: link.key })}
                url={link.url}
                details={formatList(details, 'unit')}
                inactive={usedUp || expired}
                slot={link.key}
              />
            );
          })}
        </ul>
      </div>
    </FormSectionCard>
  );
}

interface LinkRowProps {
  icon: ReactNode;
  title: string;
  url: string | null;
  details?: string;
  inactive?: boolean;
  slot: string;
}

export function LinkRow({ icon, title, url, details, inactive = false, slot }: LinkRowProps) {
  const { t } = useTranslation();
  const cut = url ? url.lastIndexOf('/') + 1 : 0;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl bg-muted px-3 py-2.5" data-link={slot}>
      <span className="text-dim">{icon}</span>
      <div className="min-w-0 flex-1 basis-[14rem]">
        <span className="block text-[13.5px] font-semibold">{title}</span>
        {url ? (
          <span className="block break-all font-mono text-xs text-muted-foreground sm:truncate" data-slot="link-url">
            {url.slice(0, cut)}
            <span className="inline-block max-w-full [overflow-wrap:anywhere] [word-break:normal] sm:inline">
              {url.slice(cut)}
            </span>
          </span>
        ) : (
          <span className="block text-xs text-muted-foreground">
            {t('booking.linkPending', 'Save the page to get this link.')}
          </span>
        )}
        {details && (
          <span className={inactive ? 'block text-xs text-warning' : 'block text-xs text-muted-foreground'}>
            {details}
          </span>
        )}
      </div>
      {url && (
        <div className="ml-auto flex gap-1.5">
          <CopyButton value={url} label={title} size="icon-sm" />
          {isWebUrl(url) && (
            <Button asChild variant="outline" size="sm">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                {t('booking.viewAsVisitor', 'View as visitor')}
                <span className="sr-only">{t('booking.opensNewTab', '(opens in a new tab)')}</span>
              </a>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
