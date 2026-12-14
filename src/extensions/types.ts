/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { ComponentType, LazyExoticComponent, ReactNode } from 'react';
import type { QueryKey } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import type { LucideIcon } from 'lucide-react';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { ValueVariant } from '@/components/values/ScalarValues';
import type { FieldErrors, FieldValues } from '@/components/forms/formLogic';
import type { FieldRenderProps } from '@/components/forms/useDynamicForm';
import type { ResolvedView } from '@/lib/schemaResolver';
import type { JmapSetError } from '@/types/jmap';
import type {
  BlobFormat,
  EnumVariant,
  FieldType,
  List,
  NumberFormat,
  ScalarType,
  Schema,
  StringFormat,
} from '@/types/schema';

export type PageMode = 'list' | 'create' | 'edit' | 'detail' | 'singleton';

export interface PageProps {
  viewName: string;
  objectId: string | null;
  section: string;
}

export type PageComponent = LazyExoticComponent<ComponentType<PageProps>>;

export interface PageGate {
  permission: string;
  backingObject?: string;
  enterprise?: boolean;
}

export type RouteMatch = { customComponent: string } | { viewPrefix: string };

export type ObjectMatch = { object: string } | { view: string };

export type ItemActionTarget = { property: string; value: unknown } | { query: string };

export interface ItemActionVisibility {
  object: string;
  action: ItemActionTarget;
  properties?: readonly string[];
  visible: (row: Readonly<Record<string, unknown>>) => boolean;
}

export interface ItemActionPrompt {
  object: string;
  action: ItemActionTarget;
  title: (t: TFunction) => string;
  describe: (t: TFunction) => string;
  outcome: (updated: Readonly<Record<string, unknown>> | null, t: TFunction) => string;
  notice?: (error: JmapSetError, t: TFunction) => string | null;
}

export interface ItemActionDialogProps {
  row: Readonly<Record<string, unknown>>;
  onClose: () => void;
}

export interface ItemActionDialog {
  object: string;
  action: ItemActionTarget;
  properties: readonly string[];
  component: ComponentType<ItemActionDialogProps>;
}

export interface ListCellProps {
  schema: Schema;
  value: unknown;
}

export interface ListCellRenderer {
  object: string;
  column: string;
  render: (props: ListCellProps) => ReactNode;
}

export type PageOverride =
  | { match: RouteMatch; component: PageComponent; gate?: PageGate }
  | { match: ObjectMatch; modes: readonly PageMode[]; component: PageComponent };

export type LabelMode = 'control' | 'group' | 'none';

export type RowLayout = 'side' | 'block' | 'inline';

export interface WidgetTraits {
  labelMode: LabelMode;
  readOnlyAsValue: boolean;
  layout: RowLayout;
  createOnly?: true;
  ownAccessCheck?: true;
  nestedRows?: true;
}

export type WidgetKey =
  | 'string'
  | 'string:secret'
  | 'string:multiline'
  | 'string:sieve'
  | 'string:color'
  | 'string:image'
  | 'string:image@x:Branding'
  | 'string:image@x:Brand'
  | 'string:image@x:ManagedBrand'
  | 'string:localTime'
  | 'string:localDate'
  | 'string:scheduleKey'
  | 'number'
  | 'number:size'
  | 'number:duration'
  | 'utcDateTime'
  | 'boolean'
  | 'enum'
  | 'enum:TimeZone'
  | 'blobId'
  | 'blobId:sieve'
  | 'objectId'
  | 'principal'
  | 'principal@x:BookingPage'
  | 'object'
  | 'object:x:Expression'
  | 'object:x:Rate'
  | 'object:x:OtpAuth'
  | 'object:x:PasskeyRegistration'
  | 'object:x:ManagedBrand'
  | 'object:x:PollKind'
  | 'object:x:PollFinal'
  | 'object:x:BookingSchedule'
  | 'objectList'
  | 'objectList:x:WorkingHoursSlot'
  | 'objectList:x:WorkingHoursSlot@x:MailRuleSchedule'
  | 'objectList:x:FormQuestion'
  | 'objectList:x:BookingHost@x:BookingPage'
  | 'set'
  | 'set:enum'
  | 'map'
  | 'map:BrandField'
  | 'map:x:PollOption'
  | 'unsupported';

export type WidgetMatch =
  | { objectName: string }
  | { listObjectName: string }
  | { enumName: string }
  | { stringFormat: readonly StringFormat[] }
  | { numberFormat: readonly NumberFormat[] }
  | { setOf: ScalarType['type'] }
  | { mapKeyEnum: string }
  | { mapValueObjectName: string }
  | { references: readonly string[] }
  | { blobFormat: readonly BlobFormat[] }
  | { type: FieldType['type'] };

export interface ValueProps {
  schema: Schema;
  type: FieldType;
  value: unknown;
  variant: ValueVariant;
}

export interface ValidationContext {
  schema: Schema;
  type: FieldType;
  container: string | null;
}

export type ValidationScope = 'field' | 'form';

export interface WidgetValidation {
  scope: ValidationScope;
  isInvalid: (value: unknown, context: ValidationContext) => boolean;
  message: (t: TFunction) => string;
}

export interface WidgetDefinition {
  key: WidgetKey;
  match: WidgetMatch;
  within?: string;
  traits: WidgetTraits;
  Edit: ComponentType<WidgetProps>;
  View?: ComponentType<ValueProps>;
  RowAddon?: ComponentType<WidgetProps>;
  validate?: WidgetValidation;
}

export type ResolvedWidget = Omit<WidgetDefinition, 'match' | 'within'>;

export type FormSurface = Exclude<PageMode, 'list'>;

export interface ObjectPanelProps {
  viewName: string;
  objectName: string;
  objectId: string | null;
  data: Readonly<FieldValues>;
  draft: Readonly<FieldValues>;
  dirty: boolean;
  readOnly: boolean;
  accountId?: string;
}

export interface FormOverrides {
  hidden?: readonly string[];
  hiddenWithout?: Readonly<Record<string, string>>;
  hiddenWhen?: Readonly<Record<string, (data: Readonly<FieldValues>) => boolean>>;
  untitled?: readonly string[];
  render?: Readonly<Record<string, ComponentType<FieldRenderProps>>>;
  conflicts?: Readonly<Record<string, (t: TFunction) => string>>;
  validate?: (data: FieldValues, t: TFunction) => FieldErrors;
}

export interface FormProviderProps {
  data: Readonly<FieldValues>;
  objectId: string | null;
  accountId?: string;
  children: ReactNode;
}

export interface PanelTitles {
  before?: (t: TFunction) => string;
  after?: (t: TFunction) => string;
}

export interface FormExtension {
  match: ObjectMatch;
  modes: readonly FormSurface[];
  skippable?: boolean;
  fetch?: readonly string[];
  createdLinks?: readonly string[];
  overrides?: FormOverrides;
  provider?: ComponentType<FormProviderProps>;
  before?: ComponentType<ObjectPanelProps>;
  after?: ComponentType<ObjectPanelProps>;
  panelTitles?: PanelTitles;
}

export interface ListViewProps {
  viewName: string;
  schema: Schema;
  resolved: ResolvedView;
  list: List;
}

export interface ListViewDefinition {
  match: ObjectMatch;
  key: string;
  label: (t: TFunction) => string;
  icon: LucideIcon;
  component: LazyExoticComponent<ComponentType<ListViewProps>>;
}

export interface PermissionContext {
  hasPermission: (permission: string) => boolean;
}

export interface EnumVariantFilter {
  enumName: string;
  keep: (variant: EnumVariant, context: PermissionContext) => boolean;
}

export interface DependentQueries {
  objects: ReadonlySet<string>;
  queryKey: QueryKey;
}

export interface DerivedValue {
  source: string;
  target: string;
  derive: (source: unknown) => string;
}

export interface ListOwnerColumn {
  property: string;
  label: (t: TFunction) => string;
}
