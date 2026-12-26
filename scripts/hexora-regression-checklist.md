# Hexora live regression checklist
Use a disposable testing database; never production. Record pass/fail, build and server version.
- [ ] Simple SELECT, numeric WHERE, SLEEP and three simple SELECTs run without Guardian confirmation.
- [ ] Mixed SELECT and DELETE triggers confirmation; cancel without executing.
- [ ] DELETE on disposable table offers optional targeted backup; inspect archive for correct table; cancel.
- [ ] Max rows 100000 does not show native confirmation; retrieve 100000 rows and sort/search.
- [ ] Cancel SLEEP(30); next SELECT succeeds.
- [ ] Export loaded rows to CSV, JSON, XLSX; verify counts and contents.
- [ ] Direct export with grid cap 1000 and SQL LIMIT 10000 yields 10000 rows if available; verify WHERE and explicit LIMIT.
- [ ] Cancel export and inspect partial file cleanup.
- [ ] Database and table dump: all three modes; inspect SQL and restore only into disposable schema.
- [ ] Ctrl+Shift+P works in SQL editor; search, Enter, Escape.
- [ ] Menu hover switches only after opening a menu; Escape closes.
- [ ] Export checkbox/radio controls match app theme.
Source checks are heuristic, not behavioral tests. Remaining native dialogs outside Max rows are not covered.
