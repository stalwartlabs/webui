/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { Suspense, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, Plus, Table2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EnterpriseUpsell } from '@/components/common/EnterpriseUpsell';
import { useIsCommunity, usePermissionCheckers } from '@/hooks/usePermissions';
import { useResolvedView } from '@/hooks/useResolvedView';
import { withDestroyContentsNotice } from '@/lib/destroyContents';
import { layoutViewFor } from '@/lib/layout';
import { canAccessView } from '@/lib/permissions';
import { getDisplayProperty } from '@/lib/schemaResolver';
import { useSchemaStore } from '@/stores/schemaStore';
import { itemActionDialog, itemActionPrompt } from '@/extensions/itemActions';
import { hasSeveralOwners, ownerColumnFor } from '@/extensions/listCells';
import { DELEGATED_ACCOUNT_PICKER, listViewsFor, TABLE_VIEW } from '@/extensions/listViews';
import { BOOKING_ACCOUNT_OBJECTS } from '@/features/booking/accountObjects';
import { cn } from '@/lib/utils';
import { recordRights } from '@/lib/recordRights';
import type { ItemActionDialog, ListViewDefinition } from '@/extensions/types';
import type { List, Schema } from '@/types/schema';
import type { ResolvedView } from '@/lib/schemaResolver';

import { FilterBar } from './FilterBar';
import { ListTable } from './ListTable';
import { ListError, ListMessage, ListSpinner } from './ListStates';
import { DelegationRefusal } from './DelegationRefusal';
import { RefusalReporter } from './refusal';
import { MassActionBar, type RunnableMassAction } from './MassActionBar';
import { Pagination } from './Pagination';
import { RowActions } from './RowActions';
import { SelectionBanner } from './SelectionBanner';
import {
  actionTargets,
  itemActionHref,
  resolveItemActions,
  resolveMassActions,
  visibleItemActions,
  type ResolvedItemAction,
} from './listActions';
import { getListFields, itemId, itemLabel, sortOptions } from './listQuery';
import { hasTableState, VIEW_PARAM } from './listUrlState';
import { useDynamicList } from './useDynamicList';
import { useListActions } from './useListActions';
import { useListSelection } from './useListSelection';
import { useDelegatedAccountName, useFallbackAccountName } from '@/hooks/useAccountId';

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive: boolean;
  onConfirm: () => Promise<unknown>;
}

interface DynamicListProps {
  viewName: string;
}

export function DynamicList({ viewName }: DynamicListProps) {
  const { t } = useTranslation();
  const schema = useSchemaStore((s) => s.schema);
  const resolved = useResolvedView(viewName);

  if (!schema) return <ListSpinner />;
  if (!resolved) return <ListMessage>{t('errors.viewNotFound', 'View not found')}</ListMessage>;
  if (!resolved.list)
    return <ListMessage>{t('list.noListConfigured', 'This view has no list configured.')}</ListMessage>;

  return <AccountScopedList viewName={viewName} schema={schema} resolved={resolved} list={resolved.list} />;
}

interface AccountContext {
  ownAccount: string | null;
}

function AccountScopedList(props: Omit<DynamicListViewProps, 'account'>) {
  const ownAccount = useFallbackAccountName(props.resolved.object.objectName);
  const account = { ownAccount };
  const views = listViewsFor(props.viewName, props.resolved.object.objectName);
  if (views.length === 0) return <DynamicListView {...props} account={account} />;
  return <SwitchableList {...props} account={account} views={views} />;
}

interface DynamicListViewProps {
  viewName: string;
  schema: Schema;
  resolved: ResolvedView;
  list: List;
  account: AccountContext;
  switcher?: ReactNode;
}

function SwitchableList({ views, ...props }: DynamicListViewProps & { views: ListViewDefinition[] }) {
  const [params, setParams] = useSearchParams();
  const [refused, setRefused] = useState(false);
  const requested = params.get(VIEW_PARAM);
  const current =
    requested === TABLE_VIEW || (requested === null && hasTableState(params))
      ? null
      : (views.find((view) => view.key === requested) ?? views[0] ?? null);
  const select = (key: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set(VIEW_PARAM, key);
      return next;
    });
  const switcher = <ListViewSwitcher views={views} current={current?.key ?? TABLE_VIEW} onSelect={select} />;
  if (!current) return <DynamicListView {...props} switcher={switcher} />;
  const View = current.component;
  return (
    <div className="space-y-3.5">
      <ListHeader
        viewName={props.viewName}
        resolved={props.resolved}
        list={props.list}
        account={props.account}
        extra={switcher}
        createBlocked={refused}
      />
      <RefusalReporter value={setRefused}>
        <Suspense fallback={<ListSpinner />}>
          <View viewName={props.viewName} schema={props.schema} resolved={props.resolved} list={props.list} />
        </Suspense>
      </RefusalReporter>
    </div>
  );
}

function ListViewSwitcher({
  views,
  current,
  onSelect,
}: {
  views: ListViewDefinition[];
  current: string;
  onSelect: (key: string) => void;
}) {
  const { t } = useTranslation();
  const entries = [
    ...views.map((view) => ({ key: view.key, label: view.label(t), Icon: view.icon })),
    { key: TABLE_VIEW, label: t('list.viewTable', 'Table'), Icon: Table2 },
  ];
  return (
    <div
      role="group"
      aria-label={t('list.viewSwitcher', 'View')}
      className="inline-flex gap-0.5 rounded-full bg-muted p-1"
    >
      {entries.map(({ key, label, Icon }) => (
        <button
          key={key}
          type="button"
          aria-pressed={current === key}
          onClick={() => onSelect(key)}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
            current === key && 'bg-card text-foreground shadow-tile',
          )}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

function fullyManaged(item: Readonly<Record<string, unknown>>): boolean {
  const rights = recordRights(item);
  return rights.mayUpdate && rights.mayDestroy;
}

function OwnAccountNote({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <p className="mt-1 text-sm text-muted-foreground" role="note" data-slot="own-account-note">
      {t(
        'list.ownAccountNote',
        'The selected account does not share these settings with you, so this page shows your own account ({{name}}).',
        { name },
      )}
    </p>
  );
}

function ListHeader({
  viewName,
  resolved,
  list,
  account,
  extra,
  createBlocked = false,
}: {
  viewName: string;
  resolved: ResolvedView;
  list: List;
  account: AccountContext;
  extra?: ReactNode;
  createBlocked?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const viewToSection = useSchemaStore((s) => s.viewToSection);
  const checkers = usePermissionCheckers();
  const section = viewToSection[viewName];
  const obj = resolved.object;
  const { ownAccount } = account;
  const AccountPicker = BOOKING_ACCOUNT_OBJECTS.has(obj.objectName) ? DELEGATED_ACCOUNT_PICKER : null;
  const canCreate =
    !createBlocked && obj.objectType.type === 'object' && checkers.hasObjectPermission(obj.permissionPrefix, 'Create');
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 px-1 pb-1 pt-3">
      <div className="min-w-0">
        <h1 className="page-title">{list.title}</h1>
        {list.subtitle && <p className="mt-1 text-sm text-muted-foreground">{list.subtitle}</p>}
        {ownAccount && <OwnAccountNote name={ownAccount} />}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {AccountPicker && (
          <Suspense fallback={null}>
            <AccountPicker />
          </Suspense>
        )}
        {extra}
        {canCreate && section && (
          <Button onClick={() => navigate(`/${section}/${viewName}/new`)}>
            <Plus aria-hidden />
            {t('list.create', 'Create {{name}}', { name: list.singularName })}
          </Button>
        )}
      </div>
    </div>
  );
}

function DynamicListView({ viewName, schema, resolved, list, account, switcher }: DynamicListViewProps) {
  const { t } = useTranslation();
  const delegatedName = useDelegatedAccountName(resolved.object.objectName);
  const viewToSection = useSchemaStore((s) => s.viewToSection);
  const checkers = usePermissionCheckers();
  const isCommunity = useIsCommunity();
  const [upsellOpen, setUpsellOpen] = useState(false);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    dialog: ItemActionDialog;
    row: Readonly<Record<string, unknown>>;
  } | null>(null);

  const obj = resolved.object;
  const objectName = obj.objectName;
  const fields = getListFields(resolved.resolvedSchema);
  const labelProperty = getDisplayProperty(schema, viewName);
  const listState = useDynamicList(objectName, list, labelProperty in fields ? labelProperty : undefined);
  const actions = useListActions(objectName);
  const { items, total, state } = listState;
  const pageIds = items.flatMap((item) => {
    const id = itemId(item);
    return id && fullyManaged(item) ? [id] : [];
  });
  const restricted = items.some((item) => !fullyManaged(item));
  const selection = useListSelection(listState.stateKey, pageIds);
  const owner = ownerColumnFor(schema, objectName);
  const columns =
    owner && hasSeveralOwners(owner, items) && !list.columns.some((col) => col.name === owner.property)
      ? [...list.columns, { name: owner.property, label: owner.label(t) }]
      : list.columns;

  const section = viewToSection[viewName];

  const isObject = obj.objectType.type === 'object';
  const massActions = resolveMassActions(
    list.massActions,
    { isObject, permissionPrefix: obj.permissionPrefix },
    checkers,
    t('list.delete', 'Delete'),
  );
  const itemActions = resolveItemActions(schema, list.itemActions, obj.permissionPrefix, {
    hasObjectPermission: checkers.hasObjectPermission,
    isCommunity,
  });
  const visibleFilters = (list.filters ?? []).filter(
    (f) => f.type !== 'objectId' || canAccessView(schema, f.objectName, 'Get', checkers),
  );

  const busy = listState.isFetching || actions.pending;
  const selectedCount = selection.allMatching ? (total ?? selection.selectedIds.length) : selection.selectedIds.length;
  const nameFor = (count: number) => (count === 1 ? list.singularName : list.pluralName);

  const confirmMassAction = (action: RunnableMassAction) => {
    const count = selectedCount;
    const name = nameFor(count);
    const allMatching = selection.allMatching;
    const run = async () => {
      const ok = await actions.runMassAction(action, {
        ids: selection.selectedIds,
        allMatching,
        filter: listState.jmapFilter,
        sort: listState.jmapSort,
      });
      if (ok) selection.clear();
    };
    if (action.type === 'delete') {
      setConfirm({
        title: allMatching
          ? t('list.deleteAllMatchingTitle', 'Delete all matching {{name}}', { name: list.pluralName })
          : t('list.deleteManyTitle', 'Delete {{count}} {{name}}', { count, name }),
        description: withDestroyContentsNotice(
          allMatching
            ? t(
                'list.deleteAllMatchingDescription',
                'Are you sure you want to delete ALL {{name}} matching the current filters? This action cannot be undone.',
                { name: list.pluralName },
              )
            : t(
                'list.deleteManyDescription',
                'Are you sure you want to delete {{count}} {{name}}? This action cannot be undone.',
                {
                  count,
                  name,
                },
              ),
          objectName,
        ),
        confirmLabel: t('list.deleteAll', 'Delete all'),
        destructive: true,
        onConfirm: run,
      });
      return;
    }
    setConfirm({
      title: t('list.confirmTitle', 'Confirm Action'),
      description: t('list.confirmMassDescription', 'Apply "{{action}}" to {{count}} {{name}}?', {
        action: action.label,
        count,
        name,
      }),
      confirmLabel: action.label,
      destructive: false,
      onConfirm: run,
    });
  };

  const confirmItemAction = (entry: Extract<ResolvedItemAction, { kind: 'mutation' }>, id: string, label: string) => {
    const { action } = entry;
    const run = async () => {
      const ok = await actions.runItemAction(action, id);
      if (ok && action.type === 'delete') selection.deselect(id);
    };
    if (action.type === 'delete') {
      setConfirm({
        title: t('list.deleteItemTitle', 'Delete {{name}}?', { name: list.singularName }),
        description: withDestroyContentsNotice(
          t('list.deleteItemDescription', 'Are you sure you want to delete {{label}}? This action cannot be undone.', {
            label,
          }),
          objectName,
        ),
        confirmLabel: t('list.delete', 'Delete'),
        destructive: true,
        onConfirm: run,
      });
      return;
    }
    const prompt = itemActionPrompt(objectName, actionTargets(entry));
    setConfirm({
      title: prompt ? prompt.title(t) : t('list.confirmTitle', 'Confirm Action'),
      cancelLabel: prompt ? t('list.goBack', 'Go back') : undefined,
      description: prompt
        ? prompt.describe(t)
        : t('list.confirmItemDescription', 'Apply "{{action}}" to {{label}}?', { action: action.label, label }),
      confirmLabel: action.label,
      destructive: false,
      onConfirm: async () => {
        await actions.runItemAction(
          action,
          id,
          prompt ? (updated) => prompt.outcome(updated, t) : undefined,
          prompt?.notice ? (failure) => prompt.notice?.(failure, t) ?? null : undefined,
        );
      },
    });
  };

  const sectionFor = (name: string) => viewToSection[name];
  const viewFor = (name: string) => layoutViewFor(schema, viewToSection, name, viewName);

  return (
    <div className="space-y-3.5">
      <ListHeader
        viewName={viewName}
        resolved={resolved}
        list={list}
        account={account}
        extra={switcher}
        createBlocked={listState.refused}
      />

      {listState.error &&
        (delegatedName && listState.refused ? (
          <DelegationRefusal name={delegatedName} />
        ) : (
          <ListError message={listState.error} onRetry={listState.refetch} />
        ))}
      {actions.error && <ListError message={actions.error} onDismiss={actions.clearError} />}

      <section className="tile relative overflow-hidden">
        {visibleFilters.length > 0 && (
          <FilterBar
            schema={schema}
            filters={visibleFilters}
            applied={state.filters}
            isXPrefixed={objectName.startsWith('x:')}
            disabled={listState.isFetching}
            onApply={listState.applyFilters}
            onReset={listState.resetFilters}
          />
        )}

        {massActions.length > 0 && selection.pageState === 'all' && !restricted && (
          <SelectionBanner
            allMatching={selection.allMatching}
            pageCount={selection.selectedIds.length}
            total={total}
            pluralName={list.pluralName}
            onSelectAllMatching={selection.selectAllMatching}
            onClear={selection.clear}
          />
        )}

        <ListTable
          caption={list.title}
          columns={columns}
          fields={fields}
          items={items}
          schema={schema}
          objectName={objectName}
          sort={state.sort}
          sortable={new Set(list.sort ?? [])}
          sortOptions={sortOptions(list.sort ?? [], columns, schema.forms[objectName])}
          onSort={listState.toggleSort}
          onSortChange={listState.setSort}
          selection={massActions.length > 0 ? selection : null}
          rowSelectable={fullyManaged}
          rowHref={(id) => (section ? `/${section}/${viewName}/${id}` : null)}
          rowLabel={(item) => itemLabel(item, labelProperty)}
          renderRowActions={
            itemActions.length > 0
              ? (item, id, label) => {
                  const rowActions = visibleItemActions(itemActions, objectName, item);
                  if (rowActions.length === 0) return null;
                  return (
                    <RowActions
                      actions={rowActions}
                      label={label}
                      hrefFor={(action) => itemActionHref(action, id, sectionFor, section, viewFor)}
                      onMutation={(entry) => {
                        const dialog = itemActionDialog(objectName, actionTargets(entry));
                        if (dialog) setActionDialog({ dialog, row: item });
                        else confirmItemAction(entry, id, label);
                      }}
                      onLocked={() => setUpsellOpen(true)}
                      disabled={actions.pending}
                    />
                  );
                }
              : null
          }
          loading={listState.isLoading}
          busy={busy}
        />

        {(items.length > 0 || state.anchors.length > 0) && (
          <Pagination
            range={listState.range}
            total={total}
            count={items.length}
            pluralName={list.pluralName}
            disabled={listState.isFetching}
            onPrev={listState.prevPage}
            onNext={listState.nextPage}
          />
        )}

        {busy && items.length > 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-card/50" aria-hidden>
            <Loader2 className="h-6 w-6 animate-spin text-brand-text" />
          </div>
        )}
      </section>

      {massActions.length > 0 && selectedCount > 0 && (
        <MassActionBar
          actions={massActions}
          count={selectedCount}
          disabled={actions.pending}
          onSelect={confirmMassAction}
          onClear={selection.clear}
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm?.title ?? ''}
        description={confirm?.description}
        confirmLabel={confirm?.confirmLabel}
        cancelLabel={confirm?.cancelLabel}
        cancelVariant={confirm?.cancelLabel ? 'ghost' : undefined}
        variant={confirm?.destructive ? 'destructive' : 'default'}
        onConfirm={() => confirm?.onConfirm()}
      />

      {actionDialog && <actionDialog.dialog.component row={actionDialog.row} onClose={() => setActionDialog(null)} />}

      <EnterpriseUpsell open={upsellOpen} onClose={() => setUpsellOpen(false)} />
    </div>
  );
}
