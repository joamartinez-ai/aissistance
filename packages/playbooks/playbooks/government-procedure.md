---
slug: government-procedure
title: Trámite
area: paperwork
summary: Entender qué pide el trámite, juntar los papeles, sacar turno si hace falta y no perder el hilo.
reminder_lead_days: [30, 7, 1]
fields:
  - key: agency
    label: Organismo
    required: true
    hint: ANSES, RENAPER, AFIP/ARCA, registro civil, municipio...
  - key: official_url
    label: Página oficial
    type: url
  - key: reference_number
    label: Número de trámite
blocks:
  - key: requirements
    type: requirements
    title: Requisitos
    required: true
    stale_after_days: 60
  - key: steps
    type: steps
    title: Pasos
    required: true
    stale_after_days: 60
  - key: actions
    type: action_buttons
    title: Accesos
  - key: appointment
    type: appointment
    title: Turno
  - key: facts
    type: key_facts
    title: Datos clave
---

# Government procedure

Goal: the user knows exactly what the procedure requires, has everything ready, and the app
tracks where it stands.

## Research

1. Use only official sources (`.gob.ar`, `argentina.gob.ar`, the agency's site). Record the
   page in `attributes.official_url` and in each block's `sources`.
2. `PUT /topics/{id}/blocks/requirements`: documents, online accounts needed (for example
   Mi Argentina with its level), and costs with currency.
3. `PUT /topics/{id}/blocks/steps`: the steps in order. Mark with `who: "agent"` the ones you
   can do (filling a form draft, checking status) and `who: "user"` the rest (signing, going
   in person, paying).
4. `PUT /topics/{id}/blocks/actions` with `web` actions to the exact official pages (start
   the procedure, book an appointment, check status).
5. `PUT /topics/{id}/blocks/facts` for things like processing time, validity of the result,
   and office hours.

## Accounts

If an online account is needed, `POST /accounts` with `provider`, `username` if the user
gave it, `url` and `status`. Never ask for or store passwords, codes or security answers.

## Follow up

- When the user starts the procedure, save the reference number in
  `attributes.reference_number` and add an entry.
- Create tasks for the user's pending steps with due dates when there is a deadline.
- When finished, add an entry with `completes_cycle: true` and set the topic status to
  `done` unless it recurs (for example a renewal), in which case set its recurrence.
