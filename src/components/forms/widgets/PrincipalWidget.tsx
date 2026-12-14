/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { Fragment, use, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronsUpDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ObjectFieldFrame } from '@/components/common/ObjectSearchPopover';
import { DirectoryNoticeContext, useFormContext } from '@/components/forms/formContext';
import { ObjectIdMultiSelect, ObjectIdWidget } from '@/components/forms/widgets/ObjectIdWidgets';
import { RemovablePill } from '@/components/forms/widgets/RemovablePill';
import {
  matchesKind,
  principalKind,
  principalLabel,
  principalNamesQuery,
  principalSearchQuery,
  type PrincipalEntry,
  type PrincipalKind,
} from '@/data/principals';
import { useAdminPicker, useDirectorySearch } from '@/hooks/useDirectorySearch';
import { usePermissionCheckers } from '@/hooks/usePermissions';
import { isRecord } from '@/lib/embeddedSchema';
import { errorMessage } from '@/lib/jmapErrors';
import { useAuthStore } from '@/stores/authStore';
import { useSchemaStore } from '@/stores/schemaStore';
import type { ControlProps, WidgetProps } from '@/components/forms/widgets/types';
import type { ValueProps } from '@/extensions/types';
import type { FieldTypeObjectId, FieldTypeSet } from '@/types/schema';

const SEARCH_DELAY_MS = 250;
const SHARING_VIEW = 'x:Sharing';
const NO_NAMES: ReadonlyMap<string, PrincipalEntry> = new Map();

function toSetObject(items: readonly string[]): Record<string, true> {
  const obj: Record<string, true> = {};
  for (const item of items) obj[item] = true;
  return obj;
}

function valueIds(value: unknown): string[] {
  if (isRecord(value)) return Object.keys(value);
  return typeof value === 'string' && value ? [value] : [];
}

function useOwnAccountId(): string {
  return useAuthStore((s) => s.primaryAccountId) ?? '';
}

function usePrincipalNames(ids: readonly string[]) {
  const accountId = useOwnAccountId();
  const sorted = [...ids].sort();
  return useQuery({ ...principalNamesQuery(accountId, sorted), enabled: !!accountId && sorted.length > 0 });
}

export function PrincipalWidget(props: WidgetProps<FieldTypeObjectId | FieldTypeSet>) {
  const { type, formField, value, onChange, readOnly, control } = props;
  const { t } = useTranslation();
  const { schema } = useFormContext();
  const noticeShown = use(DirectoryNoticeContext);
  const { canGet } = usePermissionCheckers();
  const [picked, setPicked] = useState<ReadonlyMap<string, PrincipalEntry>>(NO_NAMES);
  const directory = useDirectorySearch();
  const multiple = type.type === 'set';
  const objectName =
    type.type === 'set' ? (type.class.type === 'objectId' ? type.class.objectName : '') : type.objectName;
  const adminPicker = useAdminPicker(schema, objectName);
  const sharingSection = useSchemaStore((s) => s.viewToSection)[SHARING_VIEW];
  const ids = multiple ? (isRecord(value) ? Object.keys(value) : []) : valueIds(value);
  const names = usePrincipalNames(ids.filter((id) => !picked.has(id)));
  const known = names.data ?? NO_NAMES;
  const full = multiple && type.maxItems != null && ids.length >= type.maxItems;
  const atMinimum = multiple && type.minItems != null && ids.length <= type.minItems;
  const removable = multiple || (type.type === 'objectId' && !!type.nullable);

  const commit = (next: readonly string[]) => onChange(multiple ? toSetObject(next) : (next[0] ?? null));

  if (!directory && !readOnly && adminPicker) {
    const settingsLink =
      sharingSection && canGet('sysSharing') ? (
        <p className="text-xs text-muted-foreground" data-slot="directory-off-admin">
          {t('principal.adminHint', 'Directory search is turned off for users.')}{' '}
          <Link to={`/${sharingSection}/${SHARING_VIEW}`} className="font-medium text-brand-text hover:underline">
            {t('principal.adminLink', 'Change it in Settings > Sharing')}
          </Link>
        </p>
      ) : null;
    return (
      <div className="space-y-1.5">
        {type.type === 'set' ? (
          <ObjectIdMultiSelect
            objectName={objectName}
            label={formField.label}
            items={ids}
            onChange={commit}
            readOnly={false}
            minItems={type.minItems}
            control={control}
          />
        ) : (
          <ObjectIdWidget {...props} type={type} />
        )}
        {settingsLink}
      </div>
    );
  }

  const pills = ids.map((id) => {
    const entry = picked.get(id) ?? known.get(id);
    const text = entry ? principalLabel(entry) : id;
    return (
      <RemovablePill
        key={id}
        label={text}
        removeDisabled={atMinimum}
        onRemove={readOnly || !removable ? undefined : () => commit(ids.filter((i) => i !== id))}
      >
        {!entry && names.isPending && names.fetchStatus !== 'idle' ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        ) : (
          <bdi>{text}</bdi>
        )}
      </RemovablePill>
    );
  });

  if (readOnly || !directory) {
    return (
      <div className="space-y-2">
        <div
          role="group"
          aria-label={formField.label}
          aria-describedby={control['aria-describedby']}
          className="flex flex-wrap items-center gap-2"
        >
          {pills}
          {ids.length === 0 && <span className="text-sm text-dim">{t('field.none', 'None')}</span>}
        </div>
        {!readOnly && !noticeShown && (
          <p className="text-xs text-muted-foreground" role="note" data-slot="directory-off">
            {t(
              'principal.directoryOff',
              "Picking other people and rooms needs directory search, which your administrator has turned off. Ask an administrator to enable 'Allow Directory Queries', or to set this up for you.",
            )}
          </p>
        )}
      </div>
    );
  }

  return (
    <ObjectFieldFrame single={!multiple}>
      {pills}
      {!full && (
        <PrincipalPicker
          kind={principalKind(objectName)}
          exclude={ids}
          control={control}
          label={
            multiple
              ? t('field.addValue', 'Add {{name}}', { name: formField.label })
              : t('field.chooseValue', 'Choose {{name}}', { name: formField.label })
          }
          placeholder={ids.length === 0 ? t('field.selectEllipsis', 'Select...') : ''}
          onSelect={(entry) => {
            setPicked((prev) => new Map(prev).set(entry.id, entry));
            commit(multiple ? [...ids, entry.id] : [entry.id]);
          }}
        />
      )}
    </ObjectFieldFrame>
  );
}

interface PrincipalPickerProps {
  kind: PrincipalKind;
  exclude: readonly string[];
  label: string;
  placeholder: string;
  control?: ControlProps;
  disabled?: boolean;
  onSelect: (entry: PrincipalEntry) => void;
}

export function PrincipalPicker({
  kind,
  exclude,
  label,
  placeholder,
  control,
  disabled,
  onSelect,
}: PrincipalPickerProps) {
  const { t } = useTranslation();
  const accountId = useOwnAccountId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [needle, setNeedle] = useState('');

  useEffect(() => {
    const handle = setTimeout(() => setNeedle(text.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(handle);
  }, [text]);

  const search = useQuery({
    ...principalSearchQuery(accountId, needle, kind),
    enabled: open && !!accountId && !!needle,
  });
  const entries = (search.data ?? []).filter((entry) => !exclude.includes(entry.id) && matchesKind(entry, kind));
  const pending = text.trim() !== needle || (search.isFetching && !search.data);

  let status: string | null = null;
  if (!needle) status = t('principal.typeToSearch', 'Type a name or email address to search.');
  else if (!pending && search.isSuccess && entries.length === 0)
    status = t('principal.noMatch', 'No matching accounts.');

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setText('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          {...control}
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          className="h-7 min-w-[6rem] flex-1 justify-between gap-2 rounded-md px-2 text-sm font-normal text-dim shadow-none hover:bg-transparent hover:text-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
          aria-label={label}
        >
          <span className="truncate">{placeholder}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 overflow-hidden p-0" align="start">
        <Command shouldFilter={false} label={label}>
          <CommandInput
            value={text}
            onValueChange={setText}
            placeholder={t('principal.searchPlaceholder', 'Search by name or email')}
          />
          <CommandList aria-busy={pending || undefined}>
            {needle && pending && (
              <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                {t('common.loading', 'Loading...')}
              </div>
            )}
            {search.isError && !pending && (
              <p
                className="m-2 rounded-xl bg-destructive-soft px-3 py-4 text-center text-sm text-destructive"
                role="alert"
              >
                {errorMessage(search.error, t('field.optionsLoadFailed', 'Failed to load options.'))}
              </p>
            )}
            {status && (
              <p className="py-6 text-center text-sm text-muted-foreground" role="status">
                {status}
              </p>
            )}
            {!pending && entries.length > 0 && (
              <CommandGroup>
                {entries.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={entry.id}
                    onSelect={() => {
                      onSelect(entry);
                      setOpen(false);
                      setText('');
                    }}
                  >
                    <span className="flex min-w-0 flex-col">
                      <bdi className="truncate">{entry.name ?? entry.email ?? entry.id}</bdi>
                      {entry.name && entry.email && entry.name !== entry.email && (
                        <bdi className="truncate text-xs text-muted-foreground">{entry.email}</bdi>
                      )}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function PrincipalValue({ value }: ValueProps) {
  const ids = valueIds(value);
  const names = usePrincipalNames(ids);
  return (
    <span className="text-sm">
      {ids.map((id, index) => {
        const entry = names.data?.get(id);
        return (
          <Fragment key={id}>
            {index > 0 && ', '}
            <bdi>{entry ? principalLabel(entry) : id}</bdi>
          </Fragment>
        );
      })}
    </span>
  );
}
