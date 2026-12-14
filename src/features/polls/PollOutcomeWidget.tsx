/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDateTimeZone, useFormValues } from '@/components/forms/formContext';
import { isRecord } from '@/lib/embeddedSchema';
import { formatDateTime, formatDurationUnits, formatList } from '@/lib/format';
import { browserTimeZone } from '@/lib/zonedTime';
import type { WidgetProps } from '@/components/forms/widgets/types';
import type { FieldTypeObject } from '@/types/schema';
import { finalLabel } from './format';
import { finalOptionTime, parseParticipant, pollOptions } from './model';
import { usePollForm, usePollResponses } from './outcome';

function ids(value: unknown): string[] {
  return isRecord(value) ? Object.keys(value) : [];
}

export function PollOutcomeWidget({ value }: WidgetProps<FieldTypeObject>) {
  const { t } = useTranslation();
  const values = useFormValues();
  const zone = useDateTimeZone();
  const { pollId, accountId } = usePollForm();
  const outcome = isRecord(value) ? value : null;
  const responses = usePollResponses(outcome ? pollId : null, accountId);
  if (!outcome) {
    return <p className="text-sm text-muted-foreground">{t('poll.noOutcome', 'No time has been chosen yet.')}</p>;
  }

  const timeZone = zone?.zone ?? browserTimeZone();
  const kind = isRecord(values?.kind) ? values.kind : {};
  const chosen =
    typeof outcome.option === 'string' ? pollOptions(kind).find((option) => option.key === outcome.option) : undefined;
  const time = finalOptionTime(outcome, chosen?.time ?? null);
  const names = new Map(
    (responses.data?.list ?? []).map(parseParticipant).map((participant) => [participant.id, participant.name]),
  );
  const nameOf = (id: string) => names.get(id) || t('poll.unknownParticipant', 'Removed participant');
  const required = ids(outcome.inviteeIds).map(nameOf);
  const optional = ids(outcome.optionalInviteeIds).map(nameOf);
  const extra = ids(outcome.extraInvitees);
  const message = typeof outcome.message === 'string' && outcome.message.trim() ? outcome.message : null;
  const finalizedAt = typeof outcome.finalizedAt === 'string' ? outcome.finalizedAt : null;

  const rows: [string, ReactNode][] = [
    [
      t('poll.outcomeWhen', 'When'),
      time ? (
        <>
          <span className="font-medium">{finalLabel(time, timeZone)}</span>
          {time.kind === 'slot' && (
            <span className="block text-xs text-muted-foreground">
              {t('poll.timesIn', 'Times in {{zone}}.', { zone: zone?.label ?? timeZone })}
            </span>
          )}
        </>
      ) : (
        t('poll.outcomeUnknownTime', 'The chosen time is no longer among the proposed times.')
      ),
    ],
  ];
  if (time?.kind === 'slot' && time.duration > 0) {
    rows.push([t('poll.outcomeLength', 'Length'), formatDurationUnits(time.duration)]);
  }
  rows.push([
    t('poll.outcomeInvitees', 'Invited'),
    required.length + optional.length + extra.length === 0 ? (
      t('poll.outcomeNobody', 'Nobody')
    ) : (
      <>
        {required.length > 0 && <bdi className="block">{formatList(required)}</bdi>}
        {optional.length > 0 && (
          <span className="block">
            {t('poll.outcomeOptional', 'Optional: {{names}}', { names: formatList(optional) })}
          </span>
        )}
        {extra.length > 0 && (
          <span className="block">
            {t('poll.outcomeExtra', 'Also invited: {{emails}}', { emails: formatList(extra) })}
          </span>
        )}
      </>
    ),
  ]);
  rows.push([
    t('poll.outcomeMessage', 'Message'),
    message ? (
      <span className="whitespace-pre-wrap">{message}</span>
    ) : (
      <span className="text-muted-foreground">{t('poll.outcomeNoMessage', 'No message was sent.')}</span>
    ),
  ]);
  if (finalizedAt) {
    rows.push([
      t('poll.outcomeChosenAt', 'Chosen'),
      outcome.automatic === true
        ? t('poll.outcomeAutomatic', '{{when}}, automatically', { when: formatDateTime(finalizedAt) })
        : formatDateTime(finalizedAt),
    ]);
  }
  if (typeof outcome.eventId === 'string' && outcome.eventId) {
    rows.push([
      t('poll.outcomeEvent', 'Calendar'),
      t('poll.outcomeEventCreated', "The meeting was added to the organizer's calendar."),
    ]);
  }

  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]" data-slot="poll-outcome">
      {rows.map(([label, content]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{content}</dd>
        </div>
      ))}
    </dl>
  );
}
