'use client';
import { Loader2 } from 'lucide-react';
import { Controller, useWatch } from 'react-hook-form';
import { Button } from '@/atoms/Button/Button';
import { Input } from '@/atoms/Input/Input';
import { Label } from '@/atoms/Label/Label';
import { Textarea } from '@/atoms/Textarea/Textarea';
import { useRecognizeForm } from '@/hooks/useAwards/useRecognizeForm';
import { useUserProfile } from '@/hooks/useUserProfile/useUserProfile';
import { type BadgeId, badges } from '@/libs/awards/awards';
import { parseCompositeId } from '@/models/models.utils';
import { AwardArt } from './AwardArt';
import styles from './Awards.module.css';

export function RecognizeForm({ postId, onComplete }: { postId: string; onComplete: (badge: BadgeId) => void }) {
  const { form, submit, awards } = useRecognizeForm(postId, true);
  const { profile: authorProfile } = useUserProfile(parseCompositeId(postId).pubky);
  const selected = useWatch({ control: form.control, name: 'badge' });
  const submitting = awards.busy || form.formState.isSubmitting;
  const loading = !awards.state && !awards.error;
  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const badge = form.getValues('badge');
        if (await submit()) onComplete(badge);
      }}
    >
      <Controller
        control={form.control}
        name="badge"
        render={({ field }) => (
          <fieldset>
            <legend className="sr-only">Choose an award</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {badges
                .filter((badge) => badge.source === 'user')
                .map((badge) => (
                  <label
                    key={badge.id}
                    className={`${styles.recognitionCard} flex h-full cursor-pointer flex-col items-center rounded-md border p-3 text-center text-xs transition-colors has-[:focus-visible]:border-ring ${field.value === badge.id ? 'border-brand/50 bg-brand/8' : 'border-transparent hover:border-border'}`}
                  >
                    <input
                      className="sr-only"
                      type="radio"
                      aria-label={badge.name}
                      aria-describedby={`award-description-${badge.id}`}
                      value={badge.id}
                      checked={field.value === badge.id}
                      onChange={() => field.onChange(badge.id)}
                      onBlur={field.onBlur}
                      name={field.name}
                    />
                    <AwardArt badge={badge.id} size={114} className="rounded-lg" />
                    <span className="mt-2 text-center text-base font-semibold">{badge.name}</span>
                    <span id={`award-description-${badge.id}`} className="mt-1 text-xs leading-4 text-muted-foreground">
                      {badge.giverDescription}
                    </span>
                  </label>
                ))}
            </div>
            {form.formState.errors.badge && (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {form.formState.errors.badge.message}
              </p>
            )}
          </fieldset>
        )}
      />
      <Controller
        control={form.control}
        name="reason"
        render={({ field, fieldState }) => (
          <div>
            <Label
              className="mb-2 block text-xs font-medium tracking-wide text-muted-foreground uppercase"
              htmlFor="award-reason"
            >
              Why it mattered
            </Label>
            <Textarea
              {...field}
              id="award-reason"
              maxLength={500}
              rows={3}
              placeholder={`Tell ${authorProfile?.name || 'them'} how this post was of value to you`}
              className="min-h-24 resize-y border-dashed p-3 text-sm"
              aria-invalid={!!fieldState.error}
              aria-describedby="award-reason-error"
            />
            <p id="award-reason-error" className="text-xs text-destructive">
              {fieldState.error?.message}
            </p>
          </div>
        )}
      />
      {selected === 'built-on-this' && (
        <Controller
          control={form.control}
          name="artifact"
          render={({ field, fieldState }) => (
            <div>
              <Label
                className="mb-2 block text-xs font-medium tracking-wide text-muted-foreground uppercase"
                htmlFor="award-artifact"
              >
                Link (optional)
              </Label>
              <Input
                {...field}
                type="url"
                id="award-artifact"
                placeholder="https://…"
                className="text-sm"
                aria-invalid={!!fieldState.error}
                aria-describedby="award-artifact-error"
              />
              <p id="award-artifact-error" className="text-xs text-destructive">
                {fieldState.error?.message}
              </p>
            </div>
          )}
        />
      )}
      <p className="text-xs leading-5 text-muted-foreground">
        Hand out max 3 awards per week{awards.state ? ` (${awards.state.remaining} remaining)` : ''}.{' '}
        {awards.state?.remaining === 0 && 'Resets Monday at 00:00 UTC. '}
        Award and reason are public but can be hidden by {authorProfile?.name || 'the recipient'}.
      </p>
      {awards.pending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Your award is waiting to sync. We will retry automatically.
        </p>
      ) : !awards.state && awards.error ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-muted-foreground">
            Could not load your award allowance. Please try again.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void awards.refresh()}>
            Retry
          </Button>
        </div>
      ) : null}
      <Button
        type="submit"
        className="w-full"
        aria-busy={submitting || loading}
        aria-label={submitting ? 'Sending recognition' : 'Send Award'}
        disabled={submitting || awards.pending || !awards.state || awards.state.remaining === 0}
      >
        {submitting || loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : 'Send Award'}
      </Button>
    </form>
  );
}
