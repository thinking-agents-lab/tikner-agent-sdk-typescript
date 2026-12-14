#!/usr/bin/env python3
"""Fail if a workflow job that calls Tikner breaks a rule in TIKNER.md, "Security hardening for GitHub
Actions". Run from the repository root.

A job calls Tikner when a step runs tikner-code-action or tikner-code-base-action, or a local action that
does (directly, or through another local action), or one that installs @thinking-agents-lab-ai/tikner-code.
Such a job:

1. runs on a GitHub-hosted runner (ubuntu-*, windows-*, macos-*) or a labelled self-hosted one;
2. passes `github_token` to each Tikner action that takes it: without it, the action asks a GitHub App token
   server that is not online;
3. declares its own `permissions:` (the workflow's count too), never `write-all`, and asks for write access
   only to what Tikner uses: contents, issues, pull-requests, security-events, and id-token for the App token;
4. never turns off permission checks (`--dangerously-skip-permissions`).
"""

import json
import pathlib
import subprocess
import sys

WORKFLOW_DIR = pathlib.Path(".github/workflows")
TIKNER_ACTIONS = ("thinking-agents-lab/tikner-code-action", "thinking-agents-lab/tikner-code-base-action")
TIKNER_PACKAGE = "@thinking-agents-lab-ai/tikner-code"
TOKEN_INPUT = "github_token"
# What Tikner writes with: the branch (contents), its comments (issues), the pull request and its review
# (pull-requests), code scanning (security-events), and the GitHub App token exchange (id-token).
WRITABLE = frozenset({"contents", "issues", "pull-requests", "security-events", "id-token"})
HOSTED_RUNNERS = ("ubuntu-", "windows-", "macos-")
HELP = 'See TIKNER.md, "Security hardening for GitHub Actions".'


def stop(message: str):
    sys.exit(f"::error::{message}")


def load_yaml(path: pathlib.Path):
    """Parse a YAML file with PyYAML, or with the yq command if PyYAML is absent."""
    try:
        import yaml
    except ImportError:
        try:
            result = subprocess.run(
                ["yq", "-o=json", ".", str(path)], check=True, capture_output=True, text=True
            )
        except FileNotFoundError:
            stop(
                f"Cannot read {path}: neither PyYAML nor yq is installed. "
                "Add a step that runs 'pip install pyyaml' before this check."
            )
        except subprocess.CalledProcessError:
            stop(f"Cannot read {path}: 'yq' could not parse it. Check that the file is valid YAML.")
        return json.loads(result.stdout)
    try:
        with path.open(encoding="utf-8") as handle:
            return yaml.safe_load(handle)
    except yaml.YAMLError as error:
        stop(f"Cannot read {path}: it is not valid YAML ({error}).")


def load_local_action(uses: str):
    """The parsed action file of a local action (uses: ./path), or None."""
    if not uses.startswith("./"):
        return None
    for name in ("action.yml", "action.yaml"):
        action_file = pathlib.Path(uses) / name
        if action_file.is_file():
            action = load_yaml(action_file)
            return action if isinstance(action, dict) else {}
    return None


def steps_of(node: dict) -> list[dict]:
    return [step for step in node.get("steps") or [] if isinstance(step, dict)]


def calls_tikner(step: dict, seen: frozenset[str] = frozenset()) -> bool:
    """Whether the step runs Tikner: a Tikner action, a run that installs it, or a local action that does."""
    uses = str(step.get("uses", ""))
    if uses.lower().startswith(TIKNER_ACTIONS) or TIKNER_PACKAGE in str(step.get("run", "")):
        return True
    action = load_local_action(uses)
    if action is None or uses in seen:
        return False
    if TIKNER_PACKAGE in json.dumps(action):
        return True
    runs = action.get("runs") or {}
    return any(calls_tikner(inner, seen | {uses}) for inner in steps_of(runs))


def takes_token(step: dict) -> bool:
    """Whether the step's action has a github_token input: the Tikner actions that take one, or a local
    action that declares it."""
    uses = str(step.get("uses", "")).lower()
    if uses.startswith("thinking-agents-lab/tikner-code-action"):
        return True
    action = load_local_action(str(step.get("uses", "")))
    return action is not None and TOKEN_INPUT in (action.get("inputs") or {})


def runner_problem(job: dict) -> str | None:
    runs_on = job.get("runs-on")
    if runs_on is None:
        return "has no 'runs-on'"
    labels = runs_on if isinstance(runs_on, list) else [runs_on]
    if isinstance(runs_on, dict):  # a runner group: { group: ..., labels: ... }
        return None
    labels = [str(label) for label in labels]
    if any(label.startswith(HOSTED_RUNNERS) for label in labels) or "self-hosted" in labels:
        return None
    if any("${{" in label for label in labels):  # a matrix value: checked where the matrix is written
        return None
    return f"runs on '{', '.join(labels)}', which is neither a GitHub-hosted runner nor a self-hosted one"


def permission_problems(job: dict, workflow: dict) -> list[str]:
    permissions = job.get("permissions", workflow.get("permissions"))
    if permissions is None:
        return [
            "declares no 'permissions:', so it gets the repository's default token rights. "
            "Declare only what it needs"
        ]
    if isinstance(permissions, str):
        if permissions == "read-all":
            return []
        return [f"has 'permissions: {permissions}'. Declare each scope it needs instead"]
    if not isinstance(permissions, dict):
        return ["has a 'permissions:' that is not a list of 'scope: access' lines"]
    return [
        f"has '{scope}: write', which Tikner does not need. Make it 'read' or remove it"
        for scope, access in permissions.items()
        if access == "write" and scope not in WRITABLE
    ]


def check_job(file_name: str, job_id: str, job: dict, workflow: dict) -> list[str]:
    where = f".github/workflows/{file_name}: job '{job_id}'"
    errors = []
    problem = runner_problem(job)
    if problem:
        errors.append(f"{where} {problem}. {HELP}")
    errors += [f"{where} {problem}. {HELP}" for problem in permission_problems(job, workflow)]
    for index, step in enumerate(steps_of(job), start=1):
        if not calls_tikner(step):
            continue
        label = f"step '{step['name']}'" if "name" in step else f"step {index}"
        inputs = step.get("with") or {}
        if takes_token(step) and not str(inputs.get(TOKEN_INPUT, "")).strip():
            errors.append(
                f"{where}, {label}: pass '{TOKEN_INPUT}: ${{{{ secrets.GITHUB_TOKEN }}}}' under 'with:'. "
                f"Without it, the action asks a GitHub App token server that is not online. {HELP}"
            )
        if "--dangerously-skip-permissions" in json.dumps(step):
            errors.append(
                f"{where}, {label}: remove '--dangerously-skip-permissions': it turns off permission "
                f"checks. {HELP}"
            )
    return errors


def main() -> int:
    if not WORKFLOW_DIR.is_dir():
        stop(f"{WORKFLOW_DIR} not found. Run this check from the repository root.")
    errors = []
    checked = 0
    for path in sorted([*WORKFLOW_DIR.glob("*.yml"), *WORKFLOW_DIR.glob("*.yaml")]):
        workflow = load_yaml(path)
        if not isinstance(workflow, dict):
            continue
        for job_id, job in (workflow.get("jobs") or {}).items():
            if not isinstance(job, dict) or not any(calls_tikner(step) for step in steps_of(job)):
                continue
            checked += 1
            errors.extend(check_job(path.name, job_id, job, workflow))
    for error in errors:
        print(f"::error::{error}")
    if errors:
        return 1
    if checked == 0:
        print("OK: no workflow job calls Tikner, so there was nothing to check.")
    else:
        print(f"OK: checked {checked} job(s) that call Tikner and found no problems.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
