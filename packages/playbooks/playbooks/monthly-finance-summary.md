---
slug: monthly-finance-summary
title: Resumen financiero mensual
area: finance
summary: Un resumen de cada mes con ingresos, gastos y ahorro, sin guardar datos bancarios.
recurrence: FREQ=MONTHLY
recurrence_anchor: schedule
reminder_lead_days: [0]
fields:
  - key: currency
    label: Moneda principal
    hint: ARS, USD...
  - key: source
    label: De dónde salen los datos
    hint: Planilla, resumen de tarjeta, homebanking exportado
metrics:
  - key: income.total
    label: Ingresos
  - key: spend.total
    label: Gastos
  - key: savings.total
    label: Ahorro
blocks:
  - key: facts
    type: key_facts
    title: Lo más importante del mes
    required: true
    stale_after_days: 40
  - key: note
    type: note
    title: Observaciones
---

# Monthly finance summary

Goal: each month the Finance dashboard shows income, spending and savings, with the largest
categories, so the user sees trends without opening spreadsheets.

## Each month

1. Read the user's source (a spreadsheet they share with you, card statements or exports
   they give you). Work with totals; do not copy transactions into the app.
2. For each metric, `POST /metrics` with `period: "YYYY-MM"`, `value`, `unit` (currency),
   `topic_id` of this topic, and an optional `breakdown` of up to 10 categories, largest
   first. Posting the same key and period again replaces the value.

   ```json
   {
     "metrics": [
       { "key": "spend.total", "label": "Gastos", "period": "2026-11", "value": 812000,
         "unit": "ARS", "breakdown": [{ "label": "Supermercado", "value": 245000 }] }
     ]
   }
   ```

3. `PUT /topics/{id}/blocks/facts` with three to six facts: biggest change versus last
   month, unusual expenses, upcoming known expenses.
4. Add an entry summarising the month with `completes_cycle: true`.

## Never

- Store card numbers, CBU/CVU, account numbers, passwords or tokens. The API rejects
  values that look like card numbers.
- Make payments or move money.
