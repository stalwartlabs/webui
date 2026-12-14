/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
import { cn } from '@/lib/utils';
import type { Participant } from './model';

const POLL = 'x:Poll';
const MESSAGE_SCHEMA = 'x:PollFinal';
const MESSAGE_PROPERTY = 'message';

export type FinalChoice = { option: string } | { start: string; duration: number };

export interface FinalizeTarget {
  choice: FinalChoice;
  label: string;
  floating: boolean;
  invitees: ReadonlySet<string>;
  yes: number;
}

interface FinalizeDialogProps {
  pollId: string;
  accountId?: string;
  target: FinalizeTarget | null;
  participants: readonly Participant[];
  zoneText: string;
  onClose: () => void;
}

function idSet(ids: Iterable<string>): Record<string, true> {
  const result: Record<string, true> = {};
  for (const id of ids) result[id] = true;
  return result;
}

export function FinalizeDialog({ pollId, accountId, target, participants, zoneText, onClose }: FinalizeDialogProps) {
  const { t } = useTranslation();
  const messageLimit = useSchemaStore((s) => stringMaxLength(s.schema, MESSAGE_SCHEMA, MESSAGE_PROPERTY));
  const baseId = useId();
  const mutation = useJmapSet(POLL);
  const [state, setState] = useState<{ key: FinalizeTarget | null; invitees: Set<string> }>({
    key: target,
    invitees: new Set(target?.invitees),
  });
  const [message, setMessage] = useState('');
  const [presetRsvp, setPresetRsvp] = useState(true);
  const [notifyOthers, setNotifyOthers] = useState(true);
  const [error, setError] = useState<string | null>(null);
  if (state.key !== target) {
    setState({ key: target, invitees: new Set(target?.invitees) });
    setMessage('');
    setPresetRsvp(true);
    setNotifyOthers(true);
    setError(null);
  }

  const toggle = (id: string, on: boolean) =>
    setState((prev) => {
      const invitees = new Set(prev.invitees);
      if (on) invitees.add(id);
      else invitees.delete(id);
      return { ...prev, invitees };
    });

  const submit = async () => {
    if (!target) return;
    setError(null);
    const chosen = participants.filter((participant) => participant.counted && state.invitees.has(participant.id));
    const outcome: Record<string, unknown> = {
      ...target.choice,
      inviteeIds: idSet(chosen.filter((participant) => participant.required).map((participant) => participant.id)),
      optionalInviteeIds: idSet(
        chosen.filter((participant) => !participant.required).map((participant) => participant.id),
      ),
      presetRsvp,
      notifyOthers,
      message: message.trim() === '' ? null : message.trim(),
    };
    try {
      const result = await mutation.mutateAsync({ update: { [pollId]: { outcome } }, accountId });
      const failure = result.notUpdated?.[pollId];
      if (failure) {
        setError(friendlySetError(failure));
        return;
      }
      toast({ title: t('poll.finalized', 'Time chosen. Invitations are on their way.'), variant: 'success' });
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('poll.finalizeFailed', 'Failed to choose the time.')));
    }
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('poll.finalizeTitle', 'Choose this time?')}</DialogTitle>
          <DialogDescription>
            {t(
              'poll.finalizeDescription',
              'The meeting is added to your calendar and the invitees get an invitation. Voting closes and the time cannot be changed here afterwards.',
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-xl bg-highlight px-4 py-3 text-sm text-highlight-foreground">
            <p className="flex items-center gap-2 font-semibold">
              <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              {target?.label}
            </p>
            {target && !target.floating && (
              <p className="pt-1 text-xs" data-slot="finalize-zone">
                {t('poll.timesIn', 'Times in {{zone}}.', { zone: zoneText })}
              </p>
            )}
          </div>
          {target && target.yes === 0 && (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" data-slot="no-yes">
              {t('poll.noYesWarning', 'Nobody answered Yes for this time.')}
            </p>
          )}
          <fieldset className="space-y-1.5">
            <legend className="pb-1 text-[13.5px] font-semibold">{t('poll.invitees', 'Invitees')}</legend>
            {participants.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('poll.noParticipants', 'Nobody has answered yet.')}</p>
            )}
            <div className="max-h-56 space-y-0.5 overflow-y-auto rounded-xl bg-muted p-1.5">
              {participants.map((participant) => {
                const id = `${baseId}-${participant.id}`;
                return (
                  <div key={participant.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                    <Checkbox
                      id={id}
                      disabled={!participant.counted}
                      checked={participant.counted && state.invitees.has(participant.id)}
                      onCheckedChange={(checked) => toggle(participant.id, checked === true)}
                    />
                    <Label
                      htmlFor={id}
                      className={cn(
                        'flex min-w-0 flex-1 flex-col text-sm font-normal',
                        participant.counted ? 'cursor-pointer' : 'text-muted-foreground',
                      )}
                    >
                      <span className="truncate font-medium">{participant.name}</span>
                      {participant.email && participant.email !== participant.name && (
                        <span className="truncate text-xs text-muted-foreground">{participant.email}</span>
                      )}
                      {participant.counted && !participant.email && (
                        <span className="text-xs text-warning">
                          {t('poll.inviteeNoEmail', 'No email address, so no invitation can be sent')}
                        </span>
                      )}
                      {!participant.counted ? (
                        <span className="text-xs text-muted-foreground">
                          {t('poll.inviteeUncounted', 'Has not answered, so cannot be invited')}
                        </span>
                      ) : (
                        !participant.required && (
                          <span className="text-xs text-muted-foreground">
                            {t('poll.inviteeOptional', 'Invited as optional')}
                          </span>
                        )
                      )}
                    </Label>
                  </div>
                );
              })}
            </div>
          </fieldset>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor={`${baseId}-rsvp`} className="flex flex-col gap-0.5 text-sm font-medium">
              {t('poll.presetRsvp', 'Preset replies from votes')}
              <span className="text-xs font-normal text-muted-foreground">
                {t(
                  'poll.presetRsvpHint',
                  'Invitees who voted Yes start as accepted and those who voted If need be as tentative.',
                )}
              </span>
            </Label>
            <Switch id={`${baseId}-rsvp`} checked={presetRsvp} onCheckedChange={setPresetRsvp} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor={`${baseId}-notify`} className="text-sm font-medium">
              {t('poll.notifyOthers', 'Tell the other participants the chosen time')}
            </Label>
            <Switch id={`${baseId}-notify`} checked={notifyOthers} onCheckedChange={setNotifyOthers} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${baseId}-message`} className="text-sm font-medium">
              {t('poll.finalMessage', 'Message to invitees')}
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
              <CalendarCheck aria-hidden="true" />
            )}
            {t('poll.finalizeConfirm', 'Choose and send invitations')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
