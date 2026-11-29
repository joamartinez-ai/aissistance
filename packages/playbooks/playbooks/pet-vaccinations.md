---
slug: pet-vaccinations
title: Vacunas y controles de mascota
area: pets
summary: Vacunas, desparasitaciones y controles de cada mascota, con su veterinaria.
recurrence: FREQ=YEARLY
reminder_lead_days: [14, 1]
fields:
  - key: pet_name
    label: Nombre
    required: true
  - key: species
    label: Especie
    hint: Perro, gato...
  - key: born_on
    label: Fecha de nacimiento
    type: date
blocks:
  - key: vet
    type: provider_card
    title: Veterinaria
  - key: history
    type: key_facts
    title: Últimas aplicaciones
    required: true
  - key: appointment
    type: appointment
    title: Próximo turno
---

# Pet vaccinations and check-ups

Goal: each pet's vaccines and check-ups are on time, with a clear history.

1. One topic per pet and kind of care (for example "Luna: vacuna antirrábica", "Luna:
   desparasitación") so each has its own cycle. Deworming is often every 3 months:
   set `recurrence_rule` to `FREQ=MONTHLY;INTERVAL=3` on that topic.
2. `PUT /topics/{id}/blocks/vet` with the vet's details and `phone`, `whatsapp` and `map`
   actions.
3. `PUT /topics/{id}/blocks/history` with the last applications (vaccine and date) from the
   vaccination booklet or the user's records.
4. When the vet visit is booked, `PUT /topics/{id}/blocks/appointment`.
5. After the visit, add an entry with `kind: "appointment"`, what was applied in `data`, and
   `completes_cycle: true`, then update the history block.
