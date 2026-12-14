/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { ComponentType } from 'react';
import {
  ColorWidget,
  MultilineWidget,
  SecretWidget,
  SieveWidget,
  TextWidget,
} from '@/components/forms/widgets/StringWidgets';
import { DurationWidget, NumberWidget, SizeWidget } from '@/components/forms/widgets/NumberWidgets';
import { DateTimeWidget } from '@/components/forms/widgets/DateTimeWidget';
import {
  LocalDateValue,
  LocalDateWidget,
  LocalTimeValue,
  LocalTimeWidget,
} from '@/components/forms/widgets/LocalDateTimeWidgets';
import { BooleanWidget } from '@/components/forms/widgets/BooleanWidget';
import { EnumWidget } from '@/components/forms/widgets/EnumWidgets';
import { BlobWidget, SieveBlobWidget } from '@/components/forms/widgets/BlobWidget';
import { ObjectIdWidget } from '@/components/forms/widgets/ObjectIdWidgets';
import { SetWidget } from '@/components/forms/widgets/SetWidget';
import { EmbeddedObjectWidget } from '@/components/forms/widgets/EmbeddedObjectWidget';
import { isRecord } from '@/lib/embeddedSchema';
import { questionIssues } from '@/features/booking/model';
import { incompleteOptions } from '@/features/polls/model';
import { ObjectListWidget } from '@/components/forms/widgets/ObjectListWidget';
import { MapWidget } from '@/components/forms/widgets/MapWidget';
import { EnumMapTableWidget } from '@/components/forms/widgets/EnumMapTableWidget';
import { ImageWidget } from '@/components/forms/widgets/ImageWidget';
import { LogoTextNotice } from '@/features/branding/LogoTextNotice';
import { ManagedBrandWidget } from '@/features/branding/ManagedBrandWidget';
import { ImageValue } from '@/components/values/ImageValue';
import { RateWidget } from '@/components/forms/widgets/RateWidget';
import { ExpressionWidget } from '@/components/forms/widgets/ExpressionWidget';
import { UnsupportedWidget } from '@/components/forms/widgets/UnsupportedWidget';
import { TimeZoneWidget } from '@/components/forms/widgets/TimeZoneWidget';
import { OvernightScheduleWidget, WeeklyScheduleWidget } from '@/components/forms/widgets/WeeklyScheduleWidget';
import { TimeZoneValue } from '@/components/values/TimeZoneValue';
import { WeeklyScheduleValue } from '@/components/values/WeeklyScheduleValue';
import { SievepadRowAddon } from '@/components/forms/SievepadButton';
import { lazyComponent } from '@/extensions/lazy';
import { isOtpAuthValid } from '@/lib/otpAuth';
import { isOutOfRange } from '@/lib/numberRange';
import { isScheduleInvalid, type ScheduleRules } from '@/lib/weeklySchedule';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type {
  ResolvedWidget,
  WidgetDefinition,
  WidgetKey,
  WidgetMatch,
  WidgetTraits,
  WidgetValidation,
} from '@/extensions/types';
import type {
  BlobFormat,
  FieldType,
  FieldTypeBlobId,
  FieldTypeEnum,
  FieldTypeMap,
  FieldTypeNumber,
  FieldTypeObject,
  FieldTypeObjectId,
  FieldTypeObjectList,
  FieldTypeSet,
  FieldTypeString,
  NumberFormat,
  StringFormat,
} from '@/types/schema';

type MatchedType<M extends WidgetMatch> = M extends { objectName: string }
  ? FieldTypeObject
  : M extends { listObjectName: string }
    ? FieldTypeObjectList
    : M extends { enumName: string }
      ? FieldTypeEnum
      : M extends { stringFormat: readonly StringFormat[] }
        ? FieldTypeString
        : M extends { numberFormat: readonly NumberFormat[] }
          ? FieldTypeNumber
          : M extends { setOf: string }
            ? FieldTypeSet
            : M extends { mapKeyEnum: string }
              ? FieldTypeMap
              : M extends { mapValueObjectName: string }
                ? FieldTypeMap
                : M extends { references: readonly string[] }
                  ? FieldTypeObjectId | FieldTypeSet
                  : M extends { blobFormat: readonly BlobFormat[] }
                    ? FieldTypeBlobId
                    : M extends { type: infer T }
                      ? Extract<FieldType, { type: T }>
                      : never;

interface TypedDefinition<M extends WidgetMatch> extends Omit<WidgetDefinition, 'match' | 'Edit'> {
  match: M;
  Edit: ComponentType<WidgetProps<MatchedType<M>>>;
}

function widget<M extends WidgetMatch>(definition: TypedDefinition<M>): WidgetDefinition {
  return definition as unknown as WidgetDefinition;
}

const SIDE: WidgetTraits = { labelMode: 'control', readOnlyAsValue: true, layout: 'side' };
const BLOCK_TEXT: WidgetTraits = { labelMode: 'control', readOnlyAsValue: true, layout: 'block' };
const GROUP_BLOCK: WidgetTraits = { labelMode: 'group', readOnlyAsValue: false, layout: 'block' };
const IMAGE_TRAITS: WidgetTraits = { labelMode: 'group', readOnlyAsValue: true, layout: 'side' };
const NESTED_ROWS: WidgetTraits = { ...GROUP_BLOCK, nestedRows: true };
const UNLABELLED: WidgetTraits = { labelMode: 'none', readOnlyAsValue: false, layout: 'block' };
const PRINCIPAL: WidgetTraits = { labelMode: 'control', readOnlyAsValue: false, layout: 'side', ownAccessCheck: true };
const SCHEDULE: WidgetTraits = { labelMode: 'group', readOnlyAsValue: true, layout: 'block' };

function scheduleValidation(rules: ScheduleRules): WidgetValidation {
  return {
    scope: 'field',
    isInvalid: (value, { type }) =>
      isRecord(value) && isScheduleInvalid(value, rules, type.type === 'objectList' ? type.minItems : undefined),
    message: (t) => t('form.invalidWeeklySchedule', 'Correct the intervals in this schedule.'),
  };
}

const NUMBER_RANGE: WidgetValidation = {
  scope: 'field',
  isInvalid: (value, { type }) => type.type === 'number' && isOutOfRange(value, type),
  message: (t) => t('form.numberOutOfRange', 'Enter a number within the allowed range.'),
};

const OTP_VALIDATION: WidgetValidation = {
  scope: 'form',
  isInvalid: (value) => !isOtpAuthValid(value),
  message: (t) => t('form.otpCodeRequired', 'Enter your current authenticator code to authorise this change.'),
};

const OtpAuthWidget = lazyComponent(
  () => import('@/components/forms/widgets/OtpAuthField'),
  (m) => m.OtpAuthField,
);
const PasskeyRegistrationWidget = lazyComponent(
  () => import('@/components/forms/widgets/PasskeyRegistrationField'),
  (m) => m.PasskeyRegistrationField,
);
const RoundRobinHint = lazyComponent(
  () => import('@/features/booking/HostsRow'),
  (m) => m.RoundRobinHint,
);
const PollOptionsWidget = lazyComponent(
  () => import('@/features/polls/PollOptionsWidget'),
  (m) => m.PollOptionsWidget,
);
const PollKindWidget = lazyComponent(
  () => import('@/features/polls/PollKindWidget'),
  (m) => m.PollKindWidget,
);
const BookingScheduleWidget = lazyComponent(
  () => import('@/features/booking/BookingScheduleWidget'),
  (m) => m.BookingScheduleWidget,
);
const PollOutcomeWidget = lazyComponent(
  () => import('@/features/polls/PollOutcomeWidget'),
  (m) => m.PollOutcomeWidget,
);
const PrincipalWidget = lazyComponent(
  () => import('@/components/forms/widgets/PrincipalWidget'),
  (m) => m.PrincipalWidget,
);
const PrincipalValue = lazyComponent(
  () => import('@/components/forms/widgets/PrincipalWidget'),
  (m) => m.PrincipalValue,
);
const ScheduleKeyWidget = lazyComponent(
  () => import('@/features/booking/ScheduleKeyWidget'),
  (m) => m.ScheduleKeyWidget,
);
const FormQuestionsWidget = lazyComponent(
  () => import('@/features/booking/FormQuestionsWidget'),
  (m) => m.FormQuestionsWidget,
);

export const WIDGETS: readonly WidgetDefinition[] = [
  widget({ key: 'string', match: { type: 'string' }, traits: SIDE, Edit: TextWidget }),
  widget({
    key: 'string:secret',
    match: { stringFormat: ['secret', 'secretText'] },
    traits: SIDE,
    Edit: SecretWidget,
  }),
  widget({
    key: 'string:multiline',
    match: { stringFormat: ['text', 'html'] },
    traits: BLOCK_TEXT,
    Edit: MultilineWidget,
  }),
  widget({
    key: 'string:sieve',
    match: { stringFormat: ['sieve'] },
    traits: BLOCK_TEXT,
    Edit: SieveWidget,
    RowAddon: SievepadRowAddon,
  }),
  widget({ key: 'string:color', match: { stringFormat: ['color'] }, traits: SIDE, Edit: ColorWidget }),
  widget({
    key: 'string:image',
    match: { stringFormat: ['image'] },
    traits: IMAGE_TRAITS,
    Edit: ImageWidget,
    View: ImageValue,
  }),
  ...(['x:Branding', 'x:Brand', 'x:ManagedBrand'] as const).map((within) =>
    widget({
      key: `string:image@${within}`,
      match: { stringFormat: ['image'] },
      within,
      traits: IMAGE_TRAITS,
      Edit: ImageWidget,
      View: ImageValue,
      RowAddon: LogoTextNotice,
    }),
  ),
  widget({
    key: 'string:localTime',
    match: { stringFormat: ['localTime'] },
    traits: { labelMode: 'group', readOnlyAsValue: true, layout: 'side' },
    Edit: LocalTimeWidget,
    View: LocalTimeValue,
  }),
  widget({
    key: 'string:localDate',
    match: { stringFormat: ['localDate'] },
    traits: SIDE,
    Edit: LocalDateWidget,
    View: LocalDateValue,
  }),
  widget({
    key: 'string:scheduleKey',
    match: { stringFormat: ['scheduleKey'] },
    traits: SIDE,
    Edit: ScheduleKeyWidget,
  }),
  widget({ key: 'number', match: { type: 'number' }, traits: SIDE, Edit: NumberWidget, validate: NUMBER_RANGE }),
  widget({
    key: 'number:size',
    match: { numberFormat: ['size'] },
    traits: SIDE,
    Edit: SizeWidget,
    validate: NUMBER_RANGE,
  }),
  widget({
    key: 'number:duration',
    match: { numberFormat: ['duration'] },
    traits: SIDE,
    Edit: DurationWidget,
    validate: NUMBER_RANGE,
  }),
  widget({ key: 'utcDateTime', match: { type: 'utcDateTime' }, traits: SIDE, Edit: DateTimeWidget }),
  widget({
    key: 'boolean',
    match: { type: 'boolean' },
    traits: { labelMode: 'control', readOnlyAsValue: true, layout: 'inline' },
    Edit: BooleanWidget,
  }),
  widget({ key: 'enum', match: { type: 'enum' }, traits: SIDE, Edit: EnumWidget }),
  widget({
    key: 'enum:TimeZone',
    match: { enumName: 'TimeZone' },
    traits: SIDE,
    Edit: TimeZoneWidget,
    View: TimeZoneValue,
  }),
  widget({
    key: 'blobId',
    match: { type: 'blobId' },
    traits: { labelMode: 'control', readOnlyAsValue: false, layout: 'block' },
    Edit: BlobWidget,
  }),
  widget({
    key: 'blobId:sieve',
    match: { blobFormat: ['sieve'] },
    traits: { labelMode: 'control', readOnlyAsValue: false, layout: 'block' },
    Edit: SieveBlobWidget,
  }),
  widget({ key: 'objectId', match: { type: 'objectId' }, traits: SIDE, Edit: ObjectIdWidget }),
  widget({ key: 'object', match: { type: 'object' }, traits: NESTED_ROWS, Edit: EmbeddedObjectWidget }),
  widget({
    key: 'object:x:Expression',
    match: { objectName: 'x:Expression' },
    traits: GROUP_BLOCK,
    Edit: ExpressionWidget,
  }),
  widget({
    key: 'object:x:Rate',
    match: { objectName: 'x:Rate' },
    traits: { labelMode: 'control', readOnlyAsValue: false, layout: 'side' },
    Edit: RateWidget,
  }),
  widget({
    key: 'object:x:OtpAuth',
    match: { objectName: 'x:OtpAuth' },
    traits: UNLABELLED,
    Edit: OtpAuthWidget,
    validate: OTP_VALIDATION,
  }),
  widget({
    key: 'object:x:PasskeyRegistration',
    match: { objectName: 'x:PasskeyRegistration' },
    traits: { ...UNLABELLED, createOnly: true },
    Edit: PasskeyRegistrationWidget,
  }),
  widget({
    key: 'object:x:ManagedBrand',
    match: { objectName: 'x:ManagedBrand' },
    traits: GROUP_BLOCK,
    Edit: ManagedBrandWidget,
  }),
  widget({ key: 'objectList', match: { type: 'objectList' }, traits: NESTED_ROWS, Edit: ObjectListWidget }),
  widget({
    key: 'objectList:x:BookingHost@x:BookingPage',
    match: { listObjectName: 'x:BookingHost' },
    within: 'x:BookingPage',
    traits: NESTED_ROWS,
    Edit: ObjectListWidget,
    RowAddon: RoundRobinHint,
  }),
  widget({
    key: 'object:x:PollKind',
    match: { objectName: 'x:PollKind' },
    traits: GROUP_BLOCK,
    Edit: PollKindWidget,
  }),
  widget({
    key: 'object:x:PollFinal',
    match: { objectName: 'x:PollFinal' },
    traits: GROUP_BLOCK,
    Edit: PollOutcomeWidget,
  }),
  widget({
    key: 'object:x:BookingSchedule',
    match: { objectName: 'x:BookingSchedule' },
    traits: UNLABELLED,
    Edit: BookingScheduleWidget,
  }),
  widget({
    key: 'objectList:x:WorkingHoursSlot',
    match: { listObjectName: 'x:WorkingHoursSlot' },
    traits: SCHEDULE,
    Edit: WeeklyScheduleWidget,
    View: WeeklyScheduleValue,
    validate: scheduleValidation('sameDay'),
  }),
  widget({
    key: 'objectList:x:WorkingHoursSlot@x:MailRuleSchedule',
    match: { listObjectName: 'x:WorkingHoursSlot' },
    within: 'x:MailRuleSchedule',
    traits: SCHEDULE,
    Edit: OvernightScheduleWidget,
    View: WeeklyScheduleValue,
    validate: scheduleValidation('overnight'),
  }),
  widget({
    key: 'objectList:x:FormQuestion',
    match: { listObjectName: 'x:FormQuestion' },
    traits: GROUP_BLOCK,
    Edit: FormQuestionsWidget,
    validate: {
      scope: 'field',
      isInvalid: (value) => questionIssues(value).size > 0,
      message: (t) =>
        t('booking.questionsInvalid', 'Some questions need attention; see the messages on each question.'),
    },
  }),
  widget({
    key: 'principal',
    match: { references: ['x:Account/User', 'x:Account/Resource'] },
    traits: PRINCIPAL,
    Edit: PrincipalWidget,
    View: PrincipalValue,
  }),
  widget({
    key: 'principal@x:BookingPage',
    match: { references: ['x:Account'] },
    within: 'x:BookingPage',
    traits: PRINCIPAL,
    Edit: PrincipalWidget,
    View: PrincipalValue,
  }),
  widget({ key: 'set', match: { type: 'set' }, traits: SIDE, Edit: SetWidget }),
  widget({
    key: 'set:enum',
    match: { setOf: 'enum' },
    traits: { labelMode: 'group', readOnlyAsValue: true, layout: 'side' },
    Edit: SetWidget,
  }),
  widget({ key: 'map', match: { type: 'map' }, traits: GROUP_BLOCK, Edit: MapWidget }),
  widget({ key: 'map:BrandField', match: { mapKeyEnum: 'BrandField' }, traits: GROUP_BLOCK, Edit: EnumMapTableWidget }),
  widget({
    key: 'map:x:PollOption',
    match: { mapValueObjectName: 'x:PollOption' },
    traits: GROUP_BLOCK,
    Edit: PollOptionsWidget,
    validate: {
      scope: 'field',
      isInvalid: (value) => incompleteOptions(value).length > 0,
      message: (t) => t('poll.optionsIncomplete', 'Every proposed time needs a date or a start time.'),
    },
  }),
];

const UNSUPPORTED: ResolvedWidget = {
  key: 'unsupported',
  traits: UNLABELLED,
  Edit: UnsupportedWidget,
};

interface WidgetIndex {
  objectName: Map<string, WidgetDefinition>;
  listObjectName: Map<string, WidgetDefinition>;
  enumName: Map<string, WidgetDefinition>;
  stringFormat: Map<string, WidgetDefinition>;
  numberFormat: Map<string, WidgetDefinition>;
  setOf: Map<string, WidgetDefinition>;
  mapKeyEnum: Map<string, WidgetDefinition>;
  mapValueObjectName: Map<string, WidgetDefinition>;
  references: Map<string, WidgetDefinition>;
  blobFormat: Map<string, WidgetDefinition>;
  type: Map<string, WidgetDefinition>;
}

function emptyIndex(): WidgetIndex {
  return {
    objectName: new Map(),
    listObjectName: new Map(),
    enumName: new Map(),
    stringFormat: new Map(),
    numberFormat: new Map(),
    setOf: new Map(),
    mapKeyEnum: new Map(),
    mapValueObjectName: new Map(),
    references: new Map(),
    blobFormat: new Map(),
    type: new Map(),
  };
}

function addToIndex(index: WidgetIndex, definition: WidgetDefinition) {
  const { match } = definition;
  if ('objectName' in match) index.objectName.set(match.objectName, definition);
  else if ('listObjectName' in match) index.listObjectName.set(match.listObjectName, definition);
  else if ('enumName' in match) index.enumName.set(match.enumName, definition);
  else if ('stringFormat' in match) for (const f of match.stringFormat) index.stringFormat.set(f, definition);
  else if ('numberFormat' in match) for (const f of match.numberFormat) index.numberFormat.set(f, definition);
  else if ('setOf' in match) index.setOf.set(match.setOf, definition);
  else if ('mapKeyEnum' in match) index.mapKeyEnum.set(match.mapKeyEnum, definition);
  else if ('mapValueObjectName' in match) index.mapValueObjectName.set(match.mapValueObjectName, definition);
  else if ('references' in match) for (const name of match.references) index.references.set(name, definition);
  else if ('blobFormat' in match) for (const f of match.blobFormat) index.blobFormat.set(f, definition);
  else index.type.set(match.type, definition);
}

interface WidgetIndexes {
  global: WidgetIndex;
  within: Map<string, WidgetIndex>;
}

function buildIndexes(definitions: readonly WidgetDefinition[]): WidgetIndexes {
  const indexes: WidgetIndexes = { global: emptyIndex(), within: new Map() };
  for (const definition of definitions) {
    if (definition.within === undefined) {
      addToIndex(indexes.global, definition);
      continue;
    }
    let scoped = indexes.within.get(definition.within);
    if (!scoped) {
      scoped = emptyIndex();
      indexes.within.set(definition.within, scoped);
    }
    addToIndex(scoped, definition);
  }
  return indexes;
}

const INDEXES = buildIndexes(WIDGETS);
const INDEX = INDEXES.global;

function specificMatch(index: WidgetIndex, type: FieldType): WidgetDefinition | undefined {
  switch (type.type) {
    case 'object':
      return index.objectName.get(type.objectName);
    case 'objectList':
      return index.listObjectName.get(type.objectName);
    case 'enum':
      return index.enumName.get(type.enumName);
    case 'string':
      return index.stringFormat.get(type.format);
    case 'number':
      return index.numberFormat.get(type.format);
    case 'objectId':
      return index.references.get(type.objectName);
    case 'set':
      return (
        (type.class.type === 'objectId' ? index.references.get(type.class.objectName) : undefined) ??
        index.setOf.get(type.class.type)
      );
    case 'map':
      return (
        (type.keyClass.type === 'enum' ? index.mapKeyEnum.get(type.keyClass.enumName) : undefined) ??
        (type.valueClass.type === 'object' ? index.mapValueObjectName.get(type.valueClass.objectName) : undefined)
      );
    case 'blobId':
      return type.format ? index.blobFormat.get(type.format) : undefined;
    default:
      return undefined;
  }
}

export function resolveWidget(type: FieldType, container: string | null = null): ResolvedWidget {
  const scoped = container === null ? undefined : INDEXES.within.get(container);
  return (
    (scoped && specificMatch(scoped, type)) ?? specificMatch(INDEX, type) ?? INDEX.type.get(type.type) ?? UNSUPPORTED
  );
}

export function widgetKey(type: FieldType, container: string | null = null): WidgetKey {
  return resolveWidget(type, container).key;
}

export function widgetTraits(type: FieldType, container: string | null = null): WidgetTraits {
  return resolveWidget(type, container).traits;
}
