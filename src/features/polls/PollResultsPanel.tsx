/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Ban, CalendarCheck, Check, CircleHelp, Minus, RotateCcw, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FormSectionCard } from '@/components/forms/FormSections';
import { ListError, ListSpinner } from '@/components/lists/ListStates';
import { useNow } from '@/hooks/useNow';
import { isRecord } from '@/lib/embeddedSchema';
import { errorMessage } from '@/lib/jmapErrors';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useOwnerTimeZone, zoneLabel } from '@/hooks/useOwnerTimeZone';
import type { ObjectPanelProps } from '@/extensions/types';
import { FinalizeDialog, type FinalizeTarget } from './FinalizeDialog';
import { ReopenDialog } from './ReopenDialog';
import { CancelMeetingDialog } from './CancelMeetingDialog';
import { GridResults } from './GridResults';
import { finalLabel, ifNeedBeText, optionLabel, optionText, yesText } from './format';
import {
  bestOptions,
  canFinalize,
  canReopen,
  finalOptionTime,
  cellOf,
  hasStarted,
  parseParticipant,
  participantOrder,
  pollOptions,
  tallyOptions,
  type Cell,
  type Participant,
  type PollOptionView,
} from './model';
import { usePollResponses } from './outcome';

export function PollResultsPanel({ objectId, data, dirty, readOnly, accountId }: ObjectPanelProps) {
  const { t } = useTranslation();
  const query = usePollResponses(objectId, accountId);
  const [target, setTarget] = useState<FinalizeTarget | null>(null);
  const [reopening, setReopening] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const resolvedZone = useOwnerTimeZone(data.timeZone, data.accountId, data.effectiveTimeZone ?? null);
  const participants = useMemo(
    () => (query.data?.list ?? []).map(parseParticipant).sort(participantOrder),
    [query.data],
  );
  if (!objectId) return null;

  const timeZone = resolvedZone.zone;
  const kind = isRecord(data.kind) ? data.kind : {};
  const answered = participants.filter((participant) => participant.counted).length;
  const finalizable = !readOnly && canFinalize(data.status);
  const reopenable = !readOnly && canReopen(data.status);
  const cancellable = !readOnly && data.status === 'scheduled';
  const cancelled = data.status === 'cancelled';
  const outcome = isRecord(data.outcome) ? data.outcome : null;
  const total = query.data?.total ?? participants.length;
  const options = pollOptions(kind);
  const chosenOption = typeof outcome?.option === 'string' ? options.find((o) => o.key === outcome.option) : undefined;
  const finalTime = finalOptionTime(outcome, chosenOption?.time ?? null);
  const revision = typeof data.optionRevision === 'number' ? data.optionRevision : 0;
  const staleCount = participants.filter((participant) =>
    kind['@type'] === 'Grid'
      ? participant.counted && participant.availability !== null && participant.availabilityRevision !== revision
      : options.some((option) => cellOf(participant, option) === 'stale'),
  ).length;

  let body;
  if (query.isPending && query.fetchStatus !== 'idle') body = <ListSpinner />;
  else if (query.isError)
    body = (
      <ListError
        message={errorMessage(query.error, t('poll.responsesFailed', 'Failed to load the responses.'))}
        onRetry={() => void query.refetch()}
      />
    );
  else if (kind['@type'] === 'Grid')
    body = (
      <GridResults
        grid={kind}
        participants={participants}
        revision={revision}
        timeZone={timeZone}
        finalizable={finalizable}
        locked={dirty}
        onFinalize={setTarget}
      />
    );
  else
    body = (
      <TimesResults
        options={options}
        participants={participants}
        blankIsNo={data.blankIsNo !== false}
        timeZone={timeZone}
        finalizable={finalizable}
        locked={dirty}
        chosen={typeof outcome?.option === 'string' ? outcome.option : null}
        onFinalize={setTarget}
      />
    );

  return (
    <FormSectionCard title={t('poll.results', 'Results')}>
      <div className="space-y-4 py-4" data-slot="poll-results">
        <p className="text-sm text-muted-foreground">
          {t('poll.resultsSummary', '{{answered}} of {{total}} participants answered. Times in {{zone}}.', {
            count: total,
            answered: formatNumber(answered),
            total: formatNumber(total),
            zone: zoneLabel(resolvedZone, t),
          })}
        </p>
        <PollStateNote
          status={data.status}
          finalizable={finalizable}
          message={cancelled && typeof data.statusMessage === 'string' ? data.statusMessage : ''}
        />
        {total > participants.length && (
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" data-slot="results-truncated">
            {t(
              'poll.resultsTruncated',
              'Showing {{shown}} of {{total}} responses; the totals only count the responses shown.',
              { shown: formatNumber(participants.length), total: formatNumber(total) },
            )}
          </p>
        )}
        {finalizable && dirty && (
          <p className="text-sm text-muted-foreground" data-slot="finalize-locked">
            {t('poll.saveFirst', 'Save your changes before choosing a time.')}
          </p>
        )}
        {finalTime && !cancelled && (
          <div className="space-y-1 rounded-xl bg-success-soft px-4 py-3 text-sm text-success" data-slot="scheduled">
            <p className="flex items-center gap-2 font-semibold">
              <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('poll.scheduledFor', 'Scheduled for {{time}}', { time: finalLabel(finalTime, timeZone) })}
            </p>
            {typeof outcome?.message === 'string' && outcome.message !== '' && (
              <p className="whitespace-pre-line text-xs" data-slot="outcome-message">
                {t('poll.messageSent', 'Message sent: {{message}}', { message: outcome.message })}
              </p>
            )}
          </div>
        )}
        {reopenable && (
          <div className="flex flex-wrap items-center gap-3" data-slot="reopen">
            <Button type="button" variant="outline" size="sm" disabled={dirty} onClick={() => setReopening(true)}>
              <RotateCcw aria-hidden="true" />
              {t('poll.reopen', 'Reopen voting')}
            </Button>
            {cancellable && (
              <Button type="button" variant="outline" size="sm" disabled={dirty} onClick={() => setCancelling(true)}>
                <Ban aria-hidden="true" />
                {t('poll.cancelMeeting', 'Cancel the meeting')}
              </Button>
            )}
            {dirty && (
              <span className="text-sm text-muted-foreground">
                {t('poll.saveFirstReopen', 'Save your changes before reopening the poll.')}
              </span>
            )}
          </div>
        )}
        {cancellable && (
          <p className="text-sm text-muted-foreground" data-slot="delete-cancel-first">
            {t('poll.deleteCancelFirst', 'To delete this poll, cancel the meeting first.')}
          </p>
        )}
        {staleCount > 0 && (
          <p className="text-sm text-muted-foreground" data-slot="stale-answers">
            {t(
              'poll.staleAnswers',
              '{{n}} participants answered before the times changed; their answers to changed times are marked as asked again.',
              { count: staleCount, n: formatNumber(staleCount) },
            )}
          </p>
        )}
        {body}
      </div>
      <FinalizeDialog
        pollId={objectId}
        accountId={accountId}
        target={target}
        participants={participants}
        zoneText={zoneLabel(resolvedZone, t)}
        onClose={() => setTarget(null)}
      />
      <ReopenDialog
        pollId={objectId}
        accountId={accountId}
        open={reopening}
        scheduled={data.status === 'scheduled'}
        deadline={data.deadline}
        timeZone={timeZone}
        zoneText={zoneLabel(resolvedZone, t)}
        onClose={() => setReopening(false)}
      />
      <CancelMeetingDialog
        pollId={objectId}
        accountId={accountId}
        open={cancelling}
        onClose={() => setCancelling(false)}
      />
    </FormSectionCard>
  );
}

function PollStateNote({ status, finalizable, message }: { status: unknown; finalizable: boolean; message: string }) {
  const { t } = useTranslation();
  let text: string | null = null;
  if (status === 'closed') {
    text = finalizable
      ? t('poll.stateClosedChoose', 'Voting is closed. You can still choose a time or reopen the poll.')
      : t('poll.stateClosed', 'Voting is closed.');
  } else if (status === 'cancelled') {
    text = t('poll.stateCancelled', 'This poll was cancelled. The answers are kept for reference.');
  } else if (status === 'archived') {
    text = t('poll.stateArchived', 'The meeting took place; this poll is kept read-only.');
  }
  if (!text) return null;
  return (
    <div className="space-y-1 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
      <p data-slot="poll-state">{text}</p>
      {message !== '' && (
        <p className="whitespace-pre-line text-xs" data-slot="status-message">
          {t('poll.messageSent', 'Message sent: {{message}}', { message })}
        </p>
      )}
    </div>
  );
}

const CELL_STYLE: Record<Cell, string> = {
  yes: 'bg-success-soft text-success',
  ifNeedBe: 'bg-warning-soft text-warning',
  no: 'bg-destructive-soft text-destructive-text',
  stale: 'bg-muted text-dim',
  blank: 'text-dim',
};

function cellName(t: TFunction, cell: Cell): string {
  return {
    yes: t('poll.answerYes', 'Yes'),
    ifNeedBe: t('poll.answerIfNeedBe', 'If need be'),
    no: t('poll.answerNo', 'No'),
    stale: t('poll.answerStale', 'Asked again after a change'),
    blank: t('poll.answerBlank', 'No answer'),
  }[cell];
}

function CellMark({ cell }: { cell: Cell }) {
  const { t } = useTranslation();
  const label = cellName(t, cell);
  const Icon = { yes: Check, ifNeedBe: CircleHelp, no: X, stale: RotateCcw, blank: Minus }[cell];
  return (
    <span className="relative inline-flex items-center justify-center" title={label}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

interface TimesResultsProps {
  options: PollOptionView[];
  participants: Participant[];
  blankIsNo: boolean;
  timeZone: string;
  finalizable: boolean;
  locked: boolean;
  chosen: string | null;
  onFinalize: (target: FinalizeTarget) => void;
}

function TimesResults({
  options,
  participants,
  blankIsNo,
  timeZone,
  finalizable,
  locked,
  chosen,
  onFinalize,
}: TimesResultsProps) {
  const { t } = useTranslation();
  const now = useNow();
  if (options.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">{t('poll.noOptions', 'This poll has no proposed times yet.')}</p>
    );
  }
  const tallies = tallyOptions(options, participants, blankIsNo);
  const best = bestOptions(tallies);
  const finalize = (option: PollOptionView) => {
    const label = option.time ? optionLabel(option.time, timeZone) : null;
    const invitees = new Set(
      participants
        .filter((participant) => {
          const cell = cellOf(participant, option);
          return cell === 'yes' || cell === 'ifNeedBe';
        })
        .map((participant) => participant.id),
    );
    onFinalize({
      choice: { option: option.key },
      label: label ? optionText(label) : option.key,
      floating: option.time?.kind === 'allDay',
      invitees,
      yes: tallies.get(option.key)?.yes ?? 0,
    });
  };

  return (
    <div className="space-y-2">
      <div
        className="relative overflow-x-auto rounded-xl border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        tabIndex={0}
        role="region"
        aria-label={t('poll.resultsCaption', 'Answers per participant and proposed time')}
      >
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t('poll.resultsCaption', 'Answers per participant and proposed time')}</caption>
          <thead>
            <tr className="bg-muted">
              <th scope="col" className="sticky left-0 z-10 min-w-40 bg-muted px-3 py-2 text-left font-semibold">
                {t('poll.participant', 'Participant')}
              </th>
              {options.map((option) => {
                const label = option.time ? optionLabel(option.time, timeZone) : null;
                const isBest = best.has(option.key);
                return (
                  <th
                    key={option.key}
                    scope="col"
                    data-option={option.key}
                    data-best={isBest || undefined}
                    className={cn(
                      'min-w-28 px-2 py-2 text-center align-top font-medium',
                      isBest && 'bg-highlight text-highlight-foreground',
                      chosen === option.key && 'bg-success-soft text-success',
                    )}
                  >
                    <span className="block font-semibold">{label?.day ?? option.key}</span>
                    {label?.time && <span className="block text-xs">{label.time}</span>}
                    {isBest && (
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider">
                        <Star className="h-3 w-3" aria-hidden="true" />
                        {t('poll.best', 'Best')}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
            <tr className="border-b border-border bg-muted" data-slot="totals">
              <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-semibold">
                {t('poll.total', 'Total')}
              </th>
              {options.map((option) => {
                const tally = tallies.get(option.key);
                const started = hasStarted(option.time, now, timeZone);
                return (
                  <td key={option.key} className="px-2 py-2 text-center align-top">
                    <span className="block font-semibold text-success" data-total="yes">
                      {yesText(tally?.yes ?? 0)}
                    </span>
                    {(tally?.ifNeedBe ?? 0) > 0 && (
                      <span className="block text-xs text-warning" data-total="ifNeedBe">
                        {ifNeedBeText(tally?.ifNeedBe ?? 0)}
                      </span>
                    )}
                    {finalizable && (
                      <Button
                        type="button"
                        size="sm"
                        variant={best.has(option.key) ? 'default' : 'outline'}
                        className="mt-2"
                        disabled={started || locked}
                        title={
                          started
                            ? t('poll.optionPassed', 'This time has passed')
                            : locked
                              ? t('poll.saveFirst', 'Save your changes before choosing a time.')
                              : undefined
                        }
                        onClick={() => finalize(option)}
                        aria-label={t('poll.chooseOption', 'Choose {{time}}', {
                          time: option.time ? optionText(optionLabel(option.time, timeZone)) : option.key,
                        })}
                      >
                        {t('poll.choose', 'Choose')}
                      </Button>
                    )}
                  </td>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {participants.length === 0 && (
              <tr>
                <td colSpan={options.length + 1} className="px-3 py-4 text-center text-muted-foreground">
                  {t('poll.noParticipants', 'Nobody has answered yet.')}
                </td>
              </tr>
            )}
            {participants.map((participant) => (
              <tr key={participant.id} className="border-t border-border" data-participant={participant.id}>
                <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left font-medium">
                  <span className="block truncate">{participant.name}</span>
                  {!participant.counted && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {t('poll.notAnswered', 'Not answered yet')}
                    </span>
                  )}
                  {participant.counted && !participant.required && (
                    <span className="block text-xs font-normal text-muted-foreground">
                      {t('poll.optional', 'Optional')}
                    </span>
                  )}
                </th>
                {options.map((option) => {
                  const cell = cellOf(participant, option);
                  return (
                    <td key={option.key} data-cell={cell} className={cn('px-2 py-2 text-center', CELL_STYLE[cell])}>
                      <CellMark cell={cell} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AnswerLegend />
    </div>
  );
}

const LEGEND: readonly Cell[] = ['yes', 'ifNeedBe', 'no', 'stale', 'blank'];

function AnswerLegend() {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" data-slot="answer-legend">
      {LEGEND.map((cell) => (
        <li key={cell} className="inline-flex items-center gap-1.5">
          <span
            className={cn('inline-flex size-5 items-center justify-center rounded', CELL_STYLE[cell])}
            aria-hidden="true"
          >
            <CellMark cell={cell} />
          </span>
          {cellName(t, cell)}
        </li>
      ))}
    </ul>
  );
}
