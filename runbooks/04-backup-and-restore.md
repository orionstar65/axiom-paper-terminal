# Runbook 04 — Backup and Restore

## Where data lives

Paper account data is saved in browser localStorage, not in the Node server.
Storage key: axiom-paper-terminal-v1

Data is specific to the browser and profile used.

## Routine backup

Use Order history > Export CSV and Activity log > Export CSV.
These are reporting exports only; they do not restore the complete account.

For a full developer backup, use the browser developer console on the Axiom page:

~~~js
const key = "axiom-paper-terminal-v1";
const backup = localStorage.getItem(key);
copy(backup);
~~~

Paste the copied JSON into a private local text file.

## Restore a full developer backup

Only restore files you created and trust. Malformed JSON may reset the simulator.

Open the developer console on the Axiom page and run:

~~~js
const key = "axiom-paper-terminal-v1";
const backup = "PASTE_YOUR_JSON_STRING_HERE";
localStorage.setItem(key, backup);
location.reload();
~~~

If you have a JSON object rather than a JSON string, use JSON.stringify(object).

## Reset

Risk controls > type RESET SESSION > Reset paper session.

This clears the current simulator state. It cannot be undone unless you kept a backup.

## Privacy

No data is sent to a backend by this standalone version.
Browser extensions and local computer users with access to your profile may be
able to inspect localStorage. Do not store secrets in forecast notes.
