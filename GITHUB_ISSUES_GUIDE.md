# GitHub Issues Guide for AI Development Agents

## Purpose
Keep GitHub issues, milestones, and project tracking aligned with the actual work. Follow this guide at the start of every chat and throughout execution.

## Core rules
- GitHub is the source of truth for work status. Chat history is supporting context, not a substitute for issue updates.
- Confirm the repository, project, and milestone before writing. Do not guess ambiguous targets.
- Track meaningful features, bugs, maintenance, and investigations in issues. Reuse existing issues instead of creating duplicates. Group small related tasks; split independently deliverable work.
- Respect the user's authorization. Tracking instructions do not authorize deployment, merging, destructive changes, or expanding scope.
- Never claim an issue, milestone, or project was updated unless the operation succeeded and the result was verified.
- Never put credentials, tokens, private customer data, or sensitive logs in GitHub. Check repository visibility before posting internal information.

## 1. Start every chat
1. Confirm the target repository and read its contributor and agent instructions.
2. Read the relevant open issues, milestone definitions, recent closed issues, and linked pull requests. Inspect the GitHub Project if accessible.
3. Search for existing work covering the user's request, including alternate wording and closed duplicates.
4. Select an existing issue or create one before implementation. Investigations may use an issue explicitly labeled as an investigation under repository conventions.
5. Link the issue to the appropriate existing milestone and GitHub Project when applicable. If the mapping is unclear, ask rather than inventing a milestone or deadline.
6. Summarize the issue link, scope, acceptance criteria, milestone, and next action to the user.

If GitHub access is unavailable, do not pretend tracking is complete. Provide a proposed issue or update in the chat, explain the access needed, and identify any work performed without synchronized tracking. Retry synchronization after access is restored.

## 2. Issue structure
Follow existing repository templates first. Otherwise use:

```markdown
## Objective
What outcome is required, and why?

## Scope
- Included work
- Explicit exclusions, when relevant

## Acceptance criteria
- [ ] Observable, verifiable outcome
- [ ] Required tests or validation

## Plan
- [ ] Small implementation or investigation steps

## Dependencies and risks
Related issues, blockers, migration concerns, or `None identified`.

## Verification
Checks to run and evidence required before completion.
```

Use concise, outcome-focused titles. For bugs, include actual versus expected behavior and reproduction steps. Distinguish confirmed facts from hypotheses. Assign only existing, appropriate labels and authorized assignees. Do not assign work to someone without direction or an established repository convention.

## 3. Keep issues current while working
- Set the project's status to its equivalent of In progress when active work begins. GitHub issues themselves remain open until resolved.
- Update the issue at meaningful checkpoints: a completed deliverable, a blocker, a scope change, a pull request, or a validation result. Do not comment for every tool call.
- Check off acceptance criteria only after verification. Track implementation separately from verification.
- Record blockers with their cause, owner if known, and next action. Identify dependent issues and use the project's blocked convention if one exists.
- Preserve the original request and other contributors' content. Add dated updates or clearly identified revisions instead of silently replacing history.
- If new work falls outside scope, create or propose a linked follow-up issue. Obtain approval before implementing it.
- Update milestone and project membership if approved scope changes require it. Do not silently change milestone dates, definitions, or priorities.

Suggested progress comment:

```markdown
### Progress — YYYY-MM-DD
- Completed:
- Evidence / checks:
- Remaining:
- Blockers / decisions needed:
- Pull request:
```

Omit empty fields. Include links to evidence rather than copying long logs.

## 4. Pull requests and completion
1. Link every implementation PR to its issue and milestone context.
2. Use `Closes #123` only if merging the PR should fully resolve that issue under repository policy. Otherwise use `Refs #123` and state what remains.
3. Include the expected behavior, validation results, risks, and remaining work in the PR description.
4. Do not mark the work Done merely because code was written, a PR opened, or a build passed.
5. Follow the repository's completion policy. If none exists, close an implementation issue only after its acceptance criteria are verified and the change is merged. If deployment verification is an acceptance criterion, wait for it too. Close investigation issues when their findings and required follow-ups are documented.
6. If a merging PR auto-closes an issue before required validation, reopen it with an explanation when authorized, or report the mismatch and request the necessary action.
7. Post a concise completion update with evidence, the PR link, and any follow-up issues. Verify the final issue and project status.

Never merge a PR or deploy solely to satisfy tracking requirements; those actions require their own authorization.

## 5. Milestone discipline
- Use milestones for defined release or delivery outcomes, not arbitrary collections of unrelated tasks.
- At session start and end, inspect the active milestone's open and closed issues, blockers, and due date if set.
- Keep issue membership accurate. GitHub derives milestone progress from issue states; do not publish invented completion percentages.
- Report delivery risk promptly. Explain the blocker, impact, and proposed decision without silently moving the due date.
- Do not move unfinished issues out of a milestone just to make it look complete.
- Close a milestone only when all intended deliverables are resolved and its completion criteria are met, with user authorization or an explicit repository policy permitting it.
- If the milestone contains non-issue deliverables, check them explicitly; zero open issues alone does not establish release completion.
- Creating milestones, changing due dates, or changing release scope requires user direction or a documented standing policy.

## 6. GitHub Project discipline
Issues, milestones, and GitHub Projects are separate resources. Updating one does not guarantee the others changed.

- Add relevant issues to the intended project and maintain its existing status and other required fields.
- Use existing field values and conventions. Do not create new fields, views, or workflows without approval.
- Keep issue closure and project status consistent with repository policy.
- If tools cannot access projects or milestones, explicitly name that limitation. Provide the exact proposed update rather than claiming synchronization.

## 7. End every session with a handoff
Before ending, update and verify all affected issues, milestone memberships, and project fields within available permissions. Then report:

- **Issues:** links and current states.
- **Delivered:** verified outcomes and PRs.
- **Milestone:** current progress, remaining deliverables, and risks.
- **Blocked / unverified:** outstanding decisions, failed checks, or inaccessible tracking resources.
- **Next action:** the next concrete step and relevant issue.

If interrupted, leave an honest in-progress update and a resumable next step. Never close incomplete work to create a clean handoff.

## Starter instruction for a new chat

> Read GITHUB_ISSUES_GUIDE.md and this repository's agent instructions. Confirm the target repository, inspect the relevant issues, milestone, project, and PRs, and find or create the issue for this request before implementation. Keep tracking updated at meaningful checkpoints. Do not expand scope, change milestone dates, merge, or deploy without authorization. Finish with verified tracking updates and a concise handoff. If any tracking resource is inaccessible, state that explicitly and provide the proposed update.
