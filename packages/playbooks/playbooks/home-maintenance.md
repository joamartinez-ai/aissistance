---
slug: home-maintenance
title: Mantenimiento del hogar
area: home
summary: Tareas periódicas de la casa (matafuegos, termotanque, aire acondicionado, tanque de agua) con quién las hace.
recurrence: FREQ=YEARLY
reminder_lead_days: [14, 2]
fields:
  - key: item
    label: Qué hay que mantener
    required: true
    hint: Matafuegos, termotanque, split del living...
  - key: brand_model
    label: Marca y modelo
  - key: installed_on
    label: Instalado el
    type: date
blocks:
  - key: provider
    type: provider_card
    title: Quién lo hace
    stale_after_days: 365
  - key: options
    type: options_list
    title: Opciones si no hay a quién llamar
    stale_after_days: 90
  - key: steps
    type: steps
    title: Qué se hace
  - key: appointment
    type: appointment
    title: Visita
---

# Home maintenance

Goal: recurring home maintenance happens on time, with a known provider.

1. Read `attributes.item`. If the user has a provider linked to the topic, put it in a
   `provider_card` block with `phone`, `whatsapp` and `web` actions they already use.
2. If there is no provider, search for two to four nearby options and
   `PUT /topics/{id}/blocks/options`. When the user chooses one, it becomes a contact
   linked to the topic, so the next cycle starts there.
3. `PUT /topics/{id}/blocks/steps` with what the service involves, marking what the user can
   do themselves (for example draining a water heater) versus the provider.
4. When a visit is booked, `PUT /topics/{id}/blocks/appointment`.
5. After the work, add an entry with what was done and the cost in `data`, and
   `completes_cycle: true`. Typical cycles: fire extinguishers yearly, water tank cleaning
   every 6 months, split units before summer.
