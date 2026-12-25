# Local acceptance checklist
- Use disposable schema; run DELETE FROM tbl_user; verify approval disabled until backup completes and acknowledgement checked.
- Verify Recovery contains unique .sql.gz; inspect/restore to separate empty test schema before relying on it.
- Force backup failure; approval remains disabled under required policy. Cancel never sends the pending SQL.
- Verify production block remains, and toolbar widths unchanged.
- Toggle optional policy only after confirmation; verify acknowledgement remains mandatory.
- Check activity for approval/cancellation/backup/policy block; no SQL or credentials stored by this log. Clear activity.
- Unknown-risk SELECT pagination is conservatively blocked by the direct rerun guard; explicit Run still available. Review in next milestone.
- Backup covers visible objects in selected schema only; no guarantee of rollback, cross-schema coverage, or snapshot consistency for nontransactional objects. No backend enforcement or tamper-proof audit.
