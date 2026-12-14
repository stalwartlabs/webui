/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Eye, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DefaultLogo } from '@/components/common/Logo';
import { useSchemaStore } from '@/stores/schemaStore';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/lib/utils';
import { brandLogoFor, brandPreviewModel, type BrandPreviewModel, type BrandScheme } from './model';

const STAGE: Record<BrandScheme, CSSProperties> = {
  light: {
    background: '#f5f2ec',
    color: '#1c1a17',
    ['--stage-card' as string]: '#fffdf9',
    ['--stage-muted' as string]: '#5a534b',
    ['--stage-input' as string]: 'rgb(28 26 23 / 0.16)',
    ['--stage-soft' as string]: '#efe9df',
  },
  dark: {
    background: '#121213',
    color: '#f2f2f3',
    ['--stage-card' as string]: '#1f1f22',
    ['--stage-muted' as string]: '#b5b5ba',
    ['--stage-input' as string]: 'rgb(255 255 255 / 0.14)',
    ['--stage-soft' as string]: '#2a2a2e',
  },
};

function stageStyle(model: BrandPreviewModel, scheme: BrandScheme): CSSProperties {
  const mode = model.palette[scheme];
  return {
    ...STAGE[scheme],
    fontFamily: model.fontFamily,
    ['--stage-primary' as string]: mode.primary,
    ['--stage-primary-text' as string]: mode.primaryText,
    ['--stage-ink' as string]: mode.ink,
    ['--stage-radius' as string]: model.radius,
    ['--stage-control' as string]: model.controlRadius,
  };
}

function BrandMark({
  model,
  scheme,
  className,
}: {
  model: BrandPreviewModel;
  scheme: BrandScheme;
  className?: string;
}) {
  const logo = brandLogoFor(model, scheme);
  if (logo) return <img src={logo} alt="" className={cn('h-7 w-auto max-w-[200px] object-contain', className)} />;
  if (model.displayName) return <span className="text-lg font-bold tracking-tight">{model.displayName}</span>;
  return <DefaultLogo />;
}

function Footer({
  model,
  align,
  className,
}: {
  model: BrandPreviewModel;
  align: 'center' | 'start';
  className?: string;
}) {
  const { t } = useTranslation();
  if (!model.footerText && model.links.length === 0 && model.hidePoweredBy) return null;
  return (
    <div
      className={cn(
        'space-y-1 text-[10.5px] leading-relaxed text-[var(--stage-muted)]',
        align === 'center' ? 'text-center' : 'text-start',
        className,
      )}
    >
      {model.footerText && <p>{model.footerText}</p>}
      {model.links.length > 0 && (
        <p className={cn('flex flex-wrap gap-x-3', align === 'center' && 'justify-center')}>
          {model.links.map((link, i) => (
            <span key={`${i}-${link.url}`} className="underline underline-offset-2">
              {link.label}
            </span>
          ))}
        </p>
      )}
      {!model.hidePoweredBy && <p>{t('brand.poweredBy', 'Powered by Stalwart')}</p>}
    </div>
  );
}

function SignInStage({ model, scheme }: { model: BrandPreviewModel; scheme: BrandScheme }) {
  const { t } = useTranslation();
  const name = model.displayName ?? 'Stalwart';
  return (
    <div className="rounded-2xl px-4 pb-3 pt-5" style={stageStyle(model, scheme)} data-slot="brand-preview-signin">
      <div
        className="mx-auto max-w-[19rem] bg-[var(--stage-card)] px-5 py-5 text-center shadow-tile"
        style={{ borderRadius: 'calc(var(--stage-radius) + 8px)' }}
      >
        <div className="flex justify-center">
          <BrandMark model={model} scheme={scheme} />
        </div>
        <p className="mt-3 text-[15px] font-bold">{t('brand.previewSignIn', 'Sign in to {{name}}', { name })}</p>
        <p className="text-[11.5px] text-[var(--stage-muted)]">
          {t('brand.previewCredentials', 'Enter your credentials to continue')}
        </p>
        <div
          className="mt-3 h-8 border border-[var(--stage-input)] px-3 py-1.5 text-left text-[11.5px] text-[var(--stage-muted)]"
          style={{ borderRadius: 'var(--stage-control)' }}
        >
          carol@example.com
        </div>
        <div
          className="mt-2 h-8 border px-3 py-1.5 text-left text-[11.5px] text-[var(--stage-muted)]"
          style={{
            borderRadius: 'var(--stage-control)',
            borderColor: 'var(--stage-primary)',
            boxShadow: '0 0 0 3px color-mix(in srgb, var(--stage-primary) 20%, transparent)',
          }}
        >
          ••••••••
        </div>
        <div
          className="mt-3 grid h-8 place-items-center text-[12.5px] font-semibold"
          style={{
            borderRadius: 'var(--stage-control)',
            background: 'var(--stage-primary)',
            color: 'var(--stage-primary-text)',
          }}
        >
          {t('brand.previewSignInButton', 'Sign in')}
        </div>
      </div>
      <Footer model={model} align="center" className="mt-3" />
    </div>
  );
}

function EmailStage({ model, scheme }: { model: BrandPreviewModel; scheme: BrandScheme }) {
  const { t } = useTranslation();
  const icon = model.icon ?? brandLogoFor(model, scheme);
  return (
    <div className="rounded-2xl p-3" style={stageStyle(model, scheme)} data-slot="brand-preview-email">
      <div className="overflow-hidden rounded-xl bg-[var(--stage-card)] font-sans">
        <div className="flex items-center gap-2.5 border-b-[3px] border-[var(--stage-primary)] px-4 py-3">
          {icon ? <img src={icon} alt="" className="h-7 max-w-[120px] rounded-md object-contain" /> : <DefaultLogo />}
          {model.displayName && <span className="text-sm font-bold">{model.displayName}</span>}
        </div>
        <div className="px-4 py-3 text-[12.5px]">
          <p className="text-sm font-bold">{t('brand.previewInvite', 'Invitation: Quarterly review')}</p>
          <p className="mt-1 text-[var(--stage-muted)]">
            {t('brand.previewInviteWhen', 'Thursday, 10:00 to 11:00 · Organizer: carol@example.com')}
          </p>
          <div className="mt-2.5 flex gap-1.5 text-xs font-semibold">
            <span
              className="rounded-lg px-3 py-1"
              style={{ background: 'var(--stage-primary)', color: 'var(--stage-primary-text)' }}
            >
              {t('brand.previewAccept', 'Accept')}
            </span>
            <span className="rounded-lg bg-[var(--stage-soft)] px-3 py-1">{t('brand.previewMaybe', 'Maybe')}</span>
            <span className="rounded-lg bg-[var(--stage-soft)] px-3 py-1">{t('brand.previewDecline', 'Decline')}</span>
          </div>
        </div>
        <Footer model={model} align="start" className="border-t border-[var(--stage-input)] px-4 py-2.5" />
      </div>
    </div>
  );
}

export function BrandPreviewPanel({ data, onClose }: { data: unknown; onClose: () => void }) {
  const { t } = useTranslation();
  const schema = useSchemaStore((s) => s.schema);
  const theme = useUIStore((s) => s.theme);
  const model = schema ? brandPreviewModel(schema, data) : null;
  const [scheme, setScheme] = useState<BrandScheme>(() =>
    model && model.colorScheme !== 'auto' ? model.colorScheme : theme,
  );
  const hide = useRef<HTMLButtonElement>(null);
  const hasModel = model !== null;
  useEffect(() => {
    if (hasModel) hide.current?.focus();
  }, [hasModel]);
  if (!model) return null;

  return (
    <section
      aria-label={t('brand.preview', 'Preview')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
      className="pointer-events-auto w-[28rem] max-w-full overflow-y-auto overscroll-contain rounded-3xl bg-card shadow-pop ring-1 ring-border"
    >
      <div className="flex items-center gap-2 border-b border-border py-2.5 pl-5 pr-2.5">
        <h2 className="text-[15px] font-bold">{t('brand.preview', 'Preview')}</h2>
        <Button
          ref={hide}
          type="button"
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={onClose}
          aria-label={t('brand.hidePreview', 'Hide preview')}
          aria-expanded={true}
        >
          <ChevronDown aria-hidden="true" />
        </Button>
      </div>
      <Tabs defaultValue="signin" className="px-3.5 pb-1 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <TabsList>
            <TabsTrigger value="signin">{t('brand.previewSignInTab', 'Sign-in page')}</TabsTrigger>
            <TabsTrigger value="email">{t('brand.previewEmailTab', 'Email')}</TabsTrigger>
          </TabsList>
          <div
            role="group"
            aria-label={t('brand.previewScheme', 'Colour scheme')}
            className="ml-auto inline-flex gap-0.5 rounded-full bg-muted p-1"
          >
            {(['light', 'dark'] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scheme === s}
                onClick={() => setScheme(s)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  scheme === s && 'bg-card text-foreground shadow-tile',
                )}
              >
                {s === 'light' ? (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {s === 'light' ? t('brand.light', 'Light') : t('brand.dark', 'Dark')}
              </button>
            ))}
          </div>
        </div>
        <TabsContent value="signin" className="mt-3">
          <SignInStage model={model} scheme={scheme} />
        </TabsContent>
        <TabsContent value="email" className="mt-3">
          <EmailStage model={model} scheme={scheme} />
        </TabsContent>
      </Tabs>
      <p className="flex items-start gap-2 px-5 pb-3.5 pt-1.5 text-xs text-muted-foreground">
        <Eye className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t('brand.previewNote', 'Uses the values in this form. Empty fields show the built-in look.')}
      </p>
    </section>
  );
}
