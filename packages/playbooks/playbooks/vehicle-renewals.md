---
slug: vehicle-renewals
title: Vencimientos del vehículo
area: vehicles
summary: VTV, seguro, patente y carnet de conducir, con fechas, requisitos y accesos directos.
recurrence: FREQ=YEARLY
recurrence_anchor: schedule
reminder_lead_days: [30, 7]
fields:
  - key: plate
    label: Patente
    required: true
  - key: renewal
    label: Qué vence
    required: true
    hint: VTV, seguro, patente (impuesto), licencia de conducir
  - key: jurisdiction
    label: Jurisdicción
    hint: CABA, Provincia de Buenos Aires...
blocks:
  - key: requirements
    type: requirements
    title: Requisitos y costos
    required: true
    stale_after_days: 180
  - key: actions
    type: action_buttons
    title: Accesos
    required: true
  - key: appointment
    type: appointment
    title: Turno
  - key: facts
    type: key_facts
    title: Datos útiles
---

# Vehicle renewals

Goal: no vehicle renewal is missed, and each one has its requirements and links ready.

1. One topic per renewal (VTV, insurance, tax, license) is easier to follow than one topic
   per vehicle. Use tags such as `auto` and the plate.
2. For the jurisdiction in `attributes.jurisdiction`, find the official pages and
   `PUT /topics/{id}/blocks/actions` with `web` actions (book VTV, pay tax, download the
   insurance policy). Use only official or insurer sites.
3. `PUT /topics/{id}/blocks/requirements` with documents (green card, license, insurance
   proof) and current costs, with `sources`.
4. If an appointment is needed, `PUT /topics/{id}/blocks/appointment` once booked.
5. When renewed, add an entry with `completes_cycle: true`. With the schedule anchor, the
   next due date stays on the same calendar date. Set `next_due_at` explicitly when the new
   expiry date differs (for example a VTV valid for two years).
