# TIKNER.md

## Security hardening for GitHub Actions

`.github/scripts/check_workflow_hardening.py` runs on every pull request and on `main`. It checks each workflow job that calls Tikner: a step that runs `tikner-code-action` or `tikner-code-base-action`, a local action that does, or a step that installs `@thinking-agents-lab-ai/tikner-code`.

Such a job must:

1. **Run on a GitHub-hosted runner** (`ubuntu-*`, `windows-*`, `macos-*`) or a labelled `self-hosted` one.
2. **Pass `github_token`** to each Tikner action that takes it: `github_token: ${{ secrets.GITHUB_TOKEN }}`. Without it, the action asks a GitHub App token server that is not online yet.
3. **Declare its permissions** (in the job, or for the whole workflow), never `write-all`. Write access is allowed only for what Tikner uses:

   | Scope             | Why Tikner writes                               |
   | ----------------- | ----------------------------------------------- |
   | `contents`        | push its branch                                 |
   | `issues`          | its progress comment, the triage labels         |
   | `pull-requests`   | open the pull request, write the review         |
   | `security-events` | upload SARIF to code scanning                   |
   | `id-token`        | the GitHub App token, once its server is online |

   Ask only for the ones the job needs: a triage job needs `issues: write` and nothing else.

4. **Never pass `--dangerously-skip-permissions`.**
