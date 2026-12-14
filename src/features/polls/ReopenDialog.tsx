/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DateTimeInput } from '@/components/forms/widgets/DateTimeWidget';
import { toast } from '@/hooks/use-toast';
import { useNow } from '@/hooks/useNow';
import { useJmapSet } from '@/data/mutations';
import { stringMaxLength } from '@/lib/schemaResolver';
import { useSchemaStore } from '@/stores/schemaStore';
import { errorMessage, friendlySetError } from '@/lib/jmapErrors';
import { reopenFailure } from './model';

const POLL = 'x:Poll';
const MESSAGE_SCHEMA = 'x:Poll';
const MESSAGE_PROPERTY = 'statusMessage';

interface ReopenDialogProps {
  pollId: string;
  accountId?: string;
  open: boolean;
  scheduled: boolean;
  deadline: unknown;
  timeZone: string;
  zoneText: string;
  onClose: () => void;
}

function instant(value: unknown): number | null {
  if (typeof value !== 'string' || !value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

export function ReopenDialog({
  pollId,
  accountId,
  open,
  scheduled,
  deadline,
  timeZone,
  zoneText,
  onClose,
}: ReopenDialogProps) {
  const { t } = useTranslation();
  const messageLimit = useSchemaStore((s) => stringMaxLength(s.schema, MESSAGE_SCHEMA, MESSAGE_PROPERTY));
  const baseId = useId();
  const now = useNow();
  const mutation = useJmapSet(POLL);
  const [session, setSession] = useState(open);
  const [message, setMessage] = useState('');
  const [newDeadline, setNewDeadline] = useState<string | null>(null);
  const [deadlineAsked, setDeadlineAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (session !== open) {
    setSession(open);
    setMessage('');
    setNewDeadline(null);
    setDeadlineAsked(false);
    setError(null);
  }

  const current = instant(deadline);
  const needsDeadline = deadlineAsked || (current !== null && current <= now);
  const movedTo = instant(newDeadline);
  const moveDeadline = t('poll.reopenMoveDeadline', 'Move the deadline forward to reopen the poll.');

  const submit = async () => {
    setError(null);
    if (needsDeadline && (movedTo === null || movedTo <= now)) {
      setError(moveDeadline);
      return;
    }
    const trimmed = message.trim();
    const patch: Record<string, unknown> = { status: 'open' };
    if (trimmed !== '') patch.statusMessage = trimmed;
    if (needsDeadline) patch.deadline = newDeadline;
    try {
      const result = await mutation.mutateAsync({ update: { [pollId]: patch }, accountId });
      const failure = result.notUpdated?.[pollId];
      if (failure) {
        switch (reopenFailure(failure)) {
          case 'deadline':
            setDeadlineAsked(true);
            setError(moveDeadline);
            return;
          case 'finalizing':
            setError(t('poll.reopenFinalizing', 'The poll is still being finalized. Try again in a moment.'));
            return;
          case 'quota':
            setError(friendlySetError(failure));
            return;
          case 'transition':
            setError(t('poll.reopenInvalid', 'This poll can no longer be reopened.'));
            return;
          case 'denied':
            setError(t('poll.reopenDenied', 'Only the organizer or a co-host can reopen this poll.'));
            return;
          case 'other':
            setError(friendlySetError(failure));
            return;
        }
      }
      toast({ title: t('poll.reopened', 'Poll reopened. Participants can vote again.'), variant: 'success' });
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('poll.reopenFailed', 'Failed to reopen the poll.')));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !mutation.isPending && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('poll.reopenTitle', 'Reopen this poll?')}</DialogTitle>
          <DialogDescription>
            {scheduled
              ? t(
                  'poll.reopenScheduledDescription',
                  'Voting opens again and the votes are kept. This cancels the scheduled event and notifies participants.',
                )
              : t('poll.reopenDescription', 'Voting opens again and the votes are kept.')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {needsDeadline && (
            <div className="space-y-1.5" data-slot="reopen-deadline">
              <Label htmlFor={`${baseId}-deadline`} className="text-sm font-medium">
                {t('poll.reopenNewDeadline', 'New deadline')}
              </Label>
              <p className="text-xs text-muted-foreground">
                {t('poll.reopenDeadlinePassed', 'The deadline has passed. Pick a later one to reopen the poll.')}
              </p>
              <DateTimeInput
                control={{ id: `${baseId}-deadline` }}
                value={newDeadline}
                zone={timeZone}
                zoneLabel={zoneText}
                onChange={setNewDeadline}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-message`} className="text-sm font-medium">
              {t('poll.reopenMessage', 'Message to participants')}
              <span className="ml-1 font-normal text-muted-foreground">{t('field.optional', '(optional)')}</span>
            </Label>
            <Textarea
              id={`${baseId}-message`}
              value={message}
              maxLength={messageLimit}
              rows={3}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={mutation.isPending}>
            {mutation.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            {t('poll.reopenConfirm', 'Reopen voting')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
