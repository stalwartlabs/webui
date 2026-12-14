/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, Loader2 } from 'lucide-react';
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
import { toast } from '@/hooks/use-toast';
import { useJmapSet } from '@/data/mutations';
import { stringMaxLength } from '@/lib/schemaResolver';
import { useSchemaStore } from '@/stores/schemaStore';
import { errorMessage, friendlySetError } from '@/lib/jmapErrors';

const POLL = 'x:Poll';
const MESSAGE_SCHEMA = 'x:Poll';
const MESSAGE_PROPERTY = 'statusMessage';

interface CancelMeetingDialogProps {
  pollId: string;
  accountId?: string;
  open: boolean;
  onClose: () => void;
}

export function CancelMeetingDialog({ pollId, accountId, open, onClose }: CancelMeetingDialogProps) {
  const { t } = useTranslation();
  const messageLimit = useSchemaStore((s) => stringMaxLength(s.schema, MESSAGE_SCHEMA, MESSAGE_PROPERTY));
  const baseId = useId();
  const mutation = useJmapSet(POLL);
  const [session, setSession] = useState(open);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  if (session !== open) {
    setSession(open);
    setMessage('');
    setError(null);
  }

  const submit = async () => {
    setError(null);
    const trimmed = message.trim();
    const patch: Record<string, unknown> = { status: 'cancelled' };
    if (trimmed !== '') patch.statusMessage = trimmed;
    try {
      const result = await mutation.mutateAsync({ update: { [pollId]: patch }, accountId });
      const failure = result.notUpdated?.[pollId];
      if (failure) {
        setError(friendlySetError(failure));
        return;
      }
      toast({
        title: t(
          'poll.meetingCancelled',
          'Meeting cancelled. Participants were notified; you can now delete the poll.',
        ),
        variant: 'success',
      });
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('poll.cancelMeetingFailed', 'Failed to cancel the meeting.')));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !mutation.isPending && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('poll.cancelMeetingTitle', 'Cancel the meeting?')}</DialogTitle>
          <DialogDescription>
            {t(
              'poll.cancelMeetingDescription',
              'The scheduled event is removed and every participant gets the cancellation. The answers are kept.',
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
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
            {t('poll.keepMeeting', 'Keep the meeting')}
          </Button>
          <Button type="button" variant="destructive" onClick={() => void submit()} disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Ban aria-hidden="true" />}
            {t('poll.cancelMeeting', 'Cancel the meeting')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
