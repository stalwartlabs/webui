/*
 * SPDX-FileCopyrightText: 2020 Stalwart Labs LLC <hello@stalw.art>
 *
 * SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-SEL
 */

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ObjectFieldFrame } from '@/components/common/ObjectSearchPopover';
import { FormSectionCard } from '@/components/forms/FormSections';
import { PrincipalPicker } from '@/components/forms/widgets/PrincipalWidget';
import { useDirectorySearch } from '@/hooks/useDirectorySearch';
import { ListError, ListSpinner } from '@/components/lists/ListStates';
import { useJmapSet } from '@/data/mutations';
import { principalLabel, type PrincipalEntry } from '@/data/principals';
import { toast } from '@/hooks/use-toast';
import { errorMessage, friendlySetError } from '@/lib/jmapErrors';
import { isEmailAddress } from '@/lib/setEntries';
import { getEnumVariant } from '@/lib/schemaResolver';
import { useSchemaStore } from '@/stores/schemaStore';
import type { ObjectPanelProps } from '@/extensions/types';
import { isParticipant, parseParticipant, participantOrder, POLL_RESPONSE, type Participant } from './model';
import { usePollResponses } from './outcome';

const ALREADY_EXISTS = 'alreadyExists';

type Invitee = { kind: 'email'; email: string; name: string } | { kind: 'account'; entry: PrincipalEntry };

export function PollInviteesPanel({ objectId, data, readOnly, accountId }: ObjectPanelProps) {
  const { t } = useTranslation();
  const schema = useSchemaStore((s) => s.schema);
  const query = usePollResponses(objectId, accountId);
  const mutation = useJmapSet(POLL_RESPONSE);
  const [removing, setRemoving] = useState<Participant | null>(null);
  if (!objectId) return null;

  const participants = (query.data?.list ?? []).map(parseParticipant).sort(participantOrder);
  const open = data.status === 'open';
  const removable = open || data.status === 'closed';
  const invitedOnly = data.participation === 'invitedOnly';
  const statusLabel = (status: string) => getEnumVariant(schema, 'PollResponseStatus', status)?.label ?? status;
  const sourceLabel = (source: string) => getEnumVariant(schema, 'PollResponseSource', source)?.label ?? source;

  const setRequired = async (participant: Participant, required: boolean) => {
    try {
      const result = await mutation.mutateAsync({ update: { [participant.id]: { required } }, accountId });
      const failure = result.notUpdated?.[participant.id];
      if (failure) toast({ title: friendlySetError(failure), variant: 'destructive' });
    } catch (err) {
      toast({
        title: errorMessage(err, t('poll.inviteeUpdateFailed', 'Failed to update the participant.')),
        variant: 'destructive',
      });
    }
  };

  const remove = async (participant: Participant) => {
    try {
      const result = await mutation.mutateAsync({ destroy: [participant.id], accountId });
      const failure = result.notDestroyed?.[participant.id];
      if (failure) toast({ title: friendlySetError(failure), variant: 'destructive' });
      else
        toast({
          title: t('poll.inviteeRemoved', '{{name}} was removed.', { name: participant.name }),
          variant: 'success',
        });
    } catch (err) {
      toast({
        title: errorMessage(err, t('poll.inviteeUpdateFailed', 'Failed to update the participant.')),
        variant: 'destructive',
      });
    }
  };

  let body;
  if (query.isPending && query.fetchStatus !== 'idle') body = <ListSpinner />;
  else if (query.isError)
    body = (
      <ListError
        message={errorMessage(query.error, t('poll.responsesFailed', 'Failed to load the responses.'))}
        onRetry={() => void query.refetch()}
      />
    );
  else
    body = (
      <>
        {participants.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('poll.noInvitees', 'Nobody has been invited or voted yet.')}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border" aria-label={t('poll.participants', 'Participants')}>
            {participants.map((participant) => (
              <li
                key={participant.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                data-slot="invitee"
                data-id={participant.id}
              >
                <div className="min-w-0 flex-1">
                  <bdi className="block truncate text-sm font-medium">{participant.name || participant.email}</bdi>
                  {participant.email && participant.email !== participant.name && (
                    <bdi className="block truncate text-xs text-muted-foreground">{participant.email}</bdi>
                  )}
                </div>
                <span className="text-xs text-muted-foreground" data-slot="invitee-source">
                  {sourceLabel(participant.source)}
                </span>
                <span className="text-xs" data-slot="invitee-status">
                  {statusLabel(participant.status)}
                </span>
                <RequiredToggle
                  participant={participant}
                  disabled={readOnly || mutation.isPending}
                  onChange={(required) => void setRequired(participant, required)}
                />
                {!readOnly && removable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={t('poll.removeInvitee', 'Remove {{name}}', { name: participant.name })}
                    onClick={() => setRemoving(participant)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!readOnly &&
          (open ? (
            <AddInvitee
              pollId={objectId}
              accountId={accountId}
              existing={participants}
              onAdded={(name) =>
                toast({ title: t('poll.inviteeAdded', 'Invitation sent to {{name}}.', { name }), variant: 'success' })
              }
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {t('poll.inviteOnlyOpen', 'People can only be invited while the poll is open for voting.')}
            </p>
          ))}
      </>
    );

  return (
    <FormSectionCard title={t('poll.invitees', 'Invitees')}>
      <div className="space-y-4 py-4" data-slot="poll-invitees">
        {invitedOnly && query.isSuccess && participants.every((p) => p.source !== 'invited') && (
          <p
            className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning"
            role="status"
            data-slot="no-invitees"
          >
            {t(
              'poll.noInviteesWarning',
              'Only invited participants can vote on this poll, and nobody has been invited yet. Add invitees below.',
            )}
          </p>
        )}
        {body}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={t('poll.removeInviteeTitle', 'Remove {{name}}?', { name: removing?.name ?? '' })}
        description={t(
          'poll.removeInviteeBody',
          'Their answers are deleted and their personal link stops working. This cannot be undone.',
        )}
        confirmLabel={t('common.remove', 'Remove')}
        variant="destructive"
        onConfirm={async () => {
          if (removing) await remove(removing);
          setRemoving(null);
        }}
      />
    </FormSectionCard>
  );
}

function RequiredToggle({
  participant,
  disabled,
  onChange,
}: {
  participant: Participant;
  disabled: boolean;
  onChange: (required: boolean) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={participant.required}
        disabled={disabled}
        onCheckedChange={(checked) => onChange(checked === true)}
        aria-label={t('poll.requiredFor', '{{name}} must attend', { name: participant.name })}
      />
      <Label htmlFor={id} className="text-xs font-normal">
        {t('poll.required', 'Required')}
      </Label>
    </div>
  );
}

function AddInvitee({
  pollId,
  accountId,
  existing,
  onAdded,
}: {
  pollId: string;
  accountId?: string;
  existing: readonly Participant[];
  onAdded: (name: string) => void;
}) {
  const { t } = useTranslation();
  const baseId = useId();
  const directory = useDirectorySearch();
  const mutation = useJmapSet(POLL_RESPONSE);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [required, setRequired] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const invite = async (invitee: Invitee) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await sendInvite(invitee);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const sendInvite = async (invitee: Invitee) => {
    setError(null);
    const address = invitee.kind === 'email' ? invitee.email : invitee.entry.email || null;
    const principalId = invitee.kind === 'account' ? invitee.entry.id : null;
    const exists = () =>
      setError(
        t('poll.inviteeExists', '{{email}} is already a participant.', {
          email: address ?? (invitee.kind === 'account' ? principalLabel(invitee.entry) : ''),
        }),
      );
    if (isParticipant(existing, address, principalId)) {
      exists();
      return;
    }
    const create =
      invitee.kind === 'email'
        ? { pollId, email: invitee.email, name: invitee.name || null, required }
        : {
            pollId,
            principalId: invitee.entry.id,
            email: invitee.entry.email,
            name: invitee.entry.name,
            required,
          };
    try {
      const result = await mutation.mutateAsync({ create: { invitee: create }, accountId });
      const failure = result.notCreated?.invitee;
      if (failure?.type === ALREADY_EXISTS) {
        exists();
        return;
      }
      if (failure) {
        setError(friendlySetError(failure));
        return;
      }
      setEmail('');
      setName('');
      onAdded(invitee.kind === 'email' ? invitee.name || invitee.email : principalLabel(invitee.entry));
    } catch (err) {
      setError(errorMessage(err, t('poll.inviteFailed', 'Failed to invite the participant.')));
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!isEmailAddress(address)) {
      setError(t('poll.inviteeEmailInvalid', 'Enter a valid email address.'));
      return;
    }
    void invite({ kind: 'email', email: address, name: name.trim() });
  };

  return (
    <form
      noValidate
      className="space-y-3 rounded-xl bg-muted/40 p-4"
      onSubmit={submit}
      aria-labelledby={`${baseId}-title`}
      data-slot="add-invitee"
    >
      <h3 id={`${baseId}-title`} className="text-sm font-medium">
        {t('poll.addInvitee', 'Invite someone')}
      </h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div className="space-y-1">
          <Label htmlFor={`${baseId}-email`}>{t('poll.inviteeEmail', 'Email')}</Label>
          <Input
            id={`${baseId}-email`}
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${baseId}-error` : undefined}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${baseId}-name`}>{t('poll.inviteeName', 'Name (optional)')}</Label>
          <Input id={`${baseId}-name`} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex items-end">
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            )}
            {t('poll.invite', 'Invite')}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${baseId}-required`}
            checked={required}
            onCheckedChange={(checked) => setRequired(checked === true)}
          />
          <Label htmlFor={`${baseId}-required`} className="font-normal">
            {t('poll.inviteeRequired', 'Must attend')}
          </Label>
        </div>
        {directory && (
          <div className="flex min-w-64 flex-1 items-center gap-2">
            <span className="text-sm text-muted-foreground" id={`${baseId}-account`}>
              {t('poll.orAccount', 'Or invite an account:')}
            </span>
            <div className="flex-1">
              <ObjectFieldFrame single>
                <PrincipalPicker
                  kind="user"
                  exclude={[]}
                  label={t('poll.inviteAccount', 'Invite an account')}
                  placeholder={t('field.selectEllipsis', 'Select...')}
                  disabled={busy}
                  onSelect={(entry) => void invite({ kind: 'account', entry })}
                />
              </ObjectFieldFrame>
            </div>
          </div>
        )}
      </div>
      {error && (
        <p id={`${baseId}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
