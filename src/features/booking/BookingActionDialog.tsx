/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { DateTimeInput } from '@/components/forms/widgets/DateTimeWidget';
import { toast } from '@/hooks/use-toast';
import { useJmapSet } from '@/data/mutations';
import { jmapKeys } from '@/data/keys';
import { useResolvedAccountId } from '@/hooks/useAccountId';
import { jmapCall } from '@/services/jmap/client';
import type { JmapQueryResponse } from '@/types/jmap';
import { stringMaxLength } from '@/lib/schemaResolver';
import { useSchemaStore } from '@/stores/schemaStore';
import { formatInZone } from '@/lib/format';
import { errorMessage, friendlySetError } from '@/lib/jmapErrors';
import { isoUtc } from '@/lib/zonedTime';
import { restoreFocus } from './focus';
import { BOOKING, canAskBooker, movesNowhere, patchFor, sendsHostMessage, type BookingAction } from './model';

const MESSAGE_SCHEMA = 'x:Booking';
const MESSAGE_PROPERTY = 'hostMessage';

interface BookingActionDialogProps {
  action: BookingAction | null;
  timeZone: string;
  zoneText: string;
  onClose: () => void;
}

const SHOWN: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };
const BOOKING_SLOT = 'x:BookingSlot';
const PROBE_MS = 1000;
const STALE_TIME = 60_000;

function useNotOffered(action: BookingAction | null, start: Date | null): boolean {
  const accountId = useResolvedAccountId(BOOKING_SLOT);
  const checked = action !== null && (action.kind === 'approve' || action.kind === 'reschedule') ? action : null;
  const pageId = checked?.booking.pageId ?? null;
  const bookingId = checked?.booking.id ?? null;
  const length = checked ? checked.booking.end.getTime() - checked.booking.start.getTime() : 0;
  const at = start ? start.getTime() : null;
  const after = at !== null ? isoUtc(new Date(at)) : '';
  const before = at !== null ? isoUtc(new Date(at + PROBE_MS)) : '';
  const enabled = pageId !== null && bookingId !== null && accountId !== null && at !== null && length > 0;
  const query = useQuery({
    queryKey: [...jmapKeys.object(BOOKING_SLOT, pageId ?? ''), accountId, bookingId, after, length],
    enabled,
    staleTime: STALE_TIME,
    retry: false,
    queryFn: async ({ signal }) => {
      const result = await jmapCall<JmapQueryResponse>(
        `${BOOKING_SLOT}/query`,
        {
          accountId,
          filter: {
            pageId,
            excludeBookingId: bookingId,
            duration: length,
            startIsGreaterThanOrEqual: after,
            startIsLessThan: before,
          },
        },
        signal,
      );
      return result.ids.length === 0;
    },
  });
  return enabled && query.data === true;
}

export function BookingActionDialog({ action, timeZone, zoneText, onClose }: BookingActionDialogProps) {
  const { t } = useTranslation();
  const messageLimit = useSchemaStore((s) => stringMaxLength(s.schema, MESSAGE_SCHEMA, MESSAGE_PROPERTY));
  const baseId = useId();
  const mutation = useJmapSet(BOOKING);
  const [state, setState] = useState<{ key: BookingAction | null; when: string | null }>({
    key: action,
    when: action ? isoUtc(action.booking.start) : null,
  });
  const [message, setMessage] = useState('');
  const [askChosen, setAskBooker] = useState(false);
  const canAsk = action !== null && canAskBooker(action.booking);
  const askBooker = canAsk && askChosen;
  const [error, setError] = useState<string | null>(null);
  const [returnTo, setReturnTo] = useState<{ element: Element | null; bookingId: string | null }>({
    element: null,
    bookingId: null,
  });
  if (state.key !== action) {
    if (action) setReturnTo({ element: document.activeElement, bookingId: action.booking.id });
    setState({ key: action, when: action ? isoUtc(action.booking.start) : null });
    setMessage('');
    setAskBooker(false);
    setError(null);
  }

  const copy = {
    approve: {
      title: t('booking.approveTitle', 'Approve this booking?'),
      description: t(
        'booking.approveDescription',
        'The booker gets a confirmation and the event is added to the calendar.',
      ),
      confirm: t('booking.approve', 'Approve'),
    },
    decline: {
      title: t('booking.declineTitle', 'Decline this booking?'),
      description: t(
        'booking.declineDescription',
        'The booker is told the request was declined and the time is released.',
      ),
      confirm: t('booking.decline', 'Decline'),
    },
    cancel: {
      title: t('booking.cancelTitle', 'Cancel this booking?'),
      description: t(
        'booking.cancelDescription',
        'The booker and the guests are told the booking is cancelled and the event is removed from the calendar.',
      ),
      confirm: t('booking.cancelConfirm', 'Cancel booking'),
    },
    reschedule: {
      title: t('booking.rescheduleTitle', 'Reschedule this booking'),
      description: canAsk
        ? t(
            'booking.rescheduleDescription',
            'Move the booking to a new time, or ask the booker to pick one. The booker is notified either way.',
          )
        : t('booking.moveDescription', 'Move the booking to a new time. The booker is notified.'),
      confirm: askBooker
        ? t('booking.askRescheduleConfirm', 'Ask to reschedule')
        : t('booking.rescheduleConfirm', 'Reschedule'),
    },
  };
  const done = {
    approve: t('booking.approved', 'Booking approved.'),
    decline: t('booking.declined', 'Booking declined.'),
    cancel: t('booking.cancelled', 'Booking cancelled.'),
    reschedule: askBooker
      ? t('booking.rescheduleRequested', 'The booker was asked to pick a new time.')
      : t('booking.rescheduled', 'Booking rescheduled.'),
  };
  const text = action ? copy[action.kind] : copy.cancel;
  const start = state.when === null ? null : new Date(state.when);
  const validStart = start !== null && !Number.isNaN(start.getTime());
  const notOffered = useNotOffered(askBooker ? null : action, validStart ? start : null);

  const submit = async () => {
    if (!action) return;
    setError(null);
    if (movesNowhere(action, validStart ? start : null, askBooker)) {
      setError(t('booking.sameStart', 'The booking already starts at this time. Pick a different time.'));
      return;
    }
    const trimmed = message.trim();
    const patch = patchFor(action, trimmed === '' ? null : trimmed, validStart ? start : null, askBooker);
    if (!patch) {
      setError(t('booking.pickNewTime', 'Pick the new start time.'));
      return;
    }
    const id = action.booking.id;
    try {
      const result = await mutation.mutateAsync({ update: { [id]: patch } });
      const failure = result.notUpdated?.[id];
      if (failure) {
        setError(friendlySetError(failure));
        return;
      }
      toast({ title: done[action.kind], variant: 'success' });
      setReturnTo((prev) => ({ ...prev, element: null }));
      onClose();
    } catch (err) {
      setError(errorMessage(err, t('booking.updateFailed', 'Failed to update the booking.')));
    }
  };

  return (
    <Dialog open={action !== null} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent
        className="max-w-lg"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus(returnTo.element, returnTo.bookingId);
        }}
      >
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        {action && (
          <div className="space-y-4">
            <p className="rounded-xl bg-muted px-4 py-3 text-sm">
              <span className="block font-semibold">{action.booking.name}</span>
              <span className="text-muted-foreground">{formatInZone(action.booking.start, timeZone, SHOWN)}</span>
            </p>
            {action.kind === 'reschedule' && (
              <>
                {canAsk && (
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor={`${baseId}-ask`} className="text-sm font-medium">
                      {t('booking.askBooker', 'Ask the booker to pick a new time')}
                    </Label>
                    <Switch id={`${baseId}-ask`} checked={askBooker} onCheckedChange={setAskBooker} />
                  </div>
                )}
                {!askBooker && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`${baseId}-start`} className="text-sm font-medium">
                      {t('booking.newStart', 'New start time')}
                    </Label>
                    <DateTimeInput
                      control={{ id: `${baseId}-start` }}
                      value={state.when}
                      zone={timeZone}
                      zoneLabel={zoneText}
                      onChange={(when) => setState((prev) => ({ ...prev, when }))}
                    />
                  </div>
                )}
              </>
            )}
            {sendsHostMessage(action.kind, askBooker) && (
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-message`} className="text-sm font-medium">
                  {t('booking.hostMessage', 'Message to the booker')}{' '}
                  <span className="ml-1.5 text-xs font-normal text-dim">{t('field.optional', '(optional)')}</span>
                </Label>
                <Textarea
                  id={`${baseId}-message`}
                  value={message}
                  maxLength={messageLimit}
                  rows={3}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>
            )}
            {notOffered && (
              <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning" data-slot="booking-not-offered">
                {t(
                  'booking.actionNotOffered',
                  'The booking page does not offer this time: a host is busy, it is outside the schedule, or a booking limit or the seats are reached. Check before you go ahead.',
                )}
              </p>
            )}
            {error && (
              <p role="alert" className="rounded-xl bg-destructive-soft px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
            {t('booking.goBack', 'Go back')}
          </Button>
          <Button
            type="button"
            variant={action?.kind === 'cancel' || action?.kind === 'decline' ? 'destructive' : 'default'}
            onClick={() => void submit()}
            disabled={mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {text.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
