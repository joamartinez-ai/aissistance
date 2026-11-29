---
slug: specialist-appointment
title: Turno con especialista
area: health
summary: Encontrar un profesional que cubra tu plan, sacar el turno y llevar lo necesario.
recurrence: FREQ=YEARLY
reminder_lead_days: [30, 7, 1]
fields:
  - key: specialty
    label: Especialidad
    required: true
    hint: Odontología, dermatología, oftalmología...
  - key: coverage_plan
    label: Cobertura y plan
    hint: Por ejemplo OSDE 310 o Swiss Medical SMG20
  - key: preferred_area
    label: Zona preferida
blocks:
  - key: options
    type: options_list
    title: Profesionales que cubren tu plan
    required: true
    stale_after_days: 90
    hint: Two to five options ranked by coverage, availability, distance and rating.
  - key: requirements
    type: requirements
    title: Qué llevar
    stale_after_days: 180
  - key: appointment
    type: appointment
    title: Turno
  - key: actions
    type: action_buttons
    title: Para sacar el turno
---

# Specialist appointment

Goal: the user ends up with a booked appointment with a professional their health plan
covers, and knows what to bring. After the visit, the cycle closes and the next check-up is
scheduled.

## Before you start

1. `GET /topics/{id}` and read `attributes.specialty`, `attributes.coverage_plan` and
   `attributes.preferred_area`. If the specialty is missing, ask the user; do not guess.
2. If the topic already has a contact (a provider chosen in a previous cycle), start by
   checking that provider's availability before searching for new ones.

## Find options

1. Search the health plan's official directory (cartilla) first, then the providers' own
   websites. Use maps only for distance and opening hours.
2. Keep two to five options. For each, record name, address, phone, website, coverage status
   (`accepted` only if the plan's directory or the provider confirms it, otherwise `unknown`),
   rating with its source, and the earliest availability you found.
3. `PUT /topics/{id}/blocks/options` with an `options_list` block. Rank by: coverage
   confirmed, availability, distance, rating. Explain the ranking in each item's `why`.
4. Add actions per provider: `web` for online booking, `whatsapp` and `phone` when listed,
   `map` for the address. Never invent contact details; leave an action out if you cannot
   verify it, and add `source_url` where you found it.

## Book

- The user chooses an option in the app (or tells you which). Booking is done by the user
  unless they explicitly asked you to do it and you have a way to.
- Once booked, `PUT /topics/{id}/blocks/appointment` with `starts_at`, `provider`, `location`,
  `prep` and `confirmation_code` if any. The user gets a calendar link from it.
- `PUT /topics/{id}/blocks/requirements` with documents (credential, ID, previous studies)
  and costs (co-payment).

## After the visit

- `POST /topics/{id}/entries` with `kind: "appointment"`, a short summary, and
  `completes_cycle: true`. The next due date is computed from the topic's recurrence.
- Never store diagnoses or results in detail: a one-line summary is enough, and only if the
  user shared it.
