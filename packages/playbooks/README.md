# Playbooks

A playbook tells an agent how to handle one kind of topic: which blocks and fields the topic
should end up with, which metrics to record, the suggested cycle and reminders, and step by
step instructions. The app uses the same file to show what a topic still lacks.

Each playbook is `playbooks/<slug>.md`: YAML front matter (validated by `playbookSchema` in
`@aissistance/core`), then Markdown instructions for agents.

After editing a playbook, regenerate the bundled copy:

```bash
pnpm --filter @aissistance/playbooks generate
```

`src/playbooks.generated.ts` is committed so the app does not read files at runtime; the
tests fail if it is out of date.
