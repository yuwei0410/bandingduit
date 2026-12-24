'use client';

import type { Card } from '@/lib/types';
import { EditForm, type Save } from './EditForm';
import { Field } from './Field';

interface Props {
  save: Save;
  banks: Card['bank'][];
  readOnly?: boolean;
  card?: Card;
  visible?: boolean;
}

function toValues(card: Card | undefined, visible: boolean): Record<string, string> {
  return {
    ...(card && {
      name: card.name,
      bankSlug: card.bank.slug,
      annualFeeRm: String(card.annualFeeRm),
      cashbackPercent: String(card.cashbackPercent),
      minAnnualIncomeRm: String(card.minAnnualIncomeRm),
      interestRatePercent: String(card.interestRatePercent),
      summary: card.summary,
      perks: card.perks.join('\n'),
    }),
    ...(visible && { visible: 'on' }),
  };
}

export function CardForm({ save, banks, readOnly = false, card, visible = true }: Props) {
  return (
    <EditForm save={save} values={toValues(card, visible)} readOnly={readOnly}>
      {(state) => (
        <>
          <Field name="name" label="Card name" state={state}>
            {(field) => <input {...field} autoComplete="off" />}
          </Field>
          <Field name="bankSlug" label="Bank" state={state}>
            {(field) => (
              <select {...field}>
                <option value="">Choose a bank</option>
                {banks.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
              </select>
            )}
          </Field>
          <Field name="annualFeeRm" label="Annual fee (RM)" hint="0 for no fee" state={state}>
            {(field) => <input {...field} inputMode="numeric" autoComplete="off" />}
          </Field>
          <Field name="cashbackPercent" label="Cashback (%)" hint="0 for none" state={state}>
            {(field) => <input {...field} inputMode="decimal" autoComplete="off" />}
          </Field>
          <Field name="minAnnualIncomeRm" label="Minimum income a year (RM)" state={state}>
            {(field) => <input {...field} inputMode="numeric" autoComplete="off" />}
          </Field>
          <Field name="interestRatePercent" label="Interest a year (%)" state={state}>
            {(field) => <input {...field} inputMode="decimal" autoComplete="off" />}
          </Field>
          <label className="check">
            <input type="checkbox" name="hasTravelPerks" defaultChecked={card?.hasTravelPerks} />
            Travel benefits
          </label>
          <Field name="summary" label="Short description" state={state}>
            {(field) => <textarea {...field} rows={3} />}
          </Field>
          <Field name="perks" label="Benefits" hint="One per line, up to 6" state={state}>
            {(field) => <textarea {...field} rows={6} />}
          </Field>
        </>
      )}
    </EditForm>
  );
}
