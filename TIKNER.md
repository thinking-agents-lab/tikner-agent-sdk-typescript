# TIKNER.md

## Security hardening for GitHub Actions

- Jobs that call Tikner must use `ubuntu-24.04-firewall` and an enforced egress policy unless explicitly exempted.
- Tikner jobs must use `--permission-mode auto` unless explicitly exempted.
- Never use `--dangerously-skip-permissions`.
- Permission prompts and settings must not disable permission checks.

## Exceptions

- `issue-triage.yml:triage-issue` is exempt from the firewall runner and auto permission mode. It has read-only repository access and writes only issue labels and comments.
