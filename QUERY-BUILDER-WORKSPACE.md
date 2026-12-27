# Visual Query Builder workspace upgrade
Apply after 19.2.9–10 and 19.3.1–2. Replace the seven matching source files. No dependencies or backend changes.
Tools > Visual Query Builder opens a single persistent workspace. Ctrl+Tab cycles through it; Ctrl+W hides it. Reopen via Tools. Open in Query Editor switches to a new SQL tab without discarding the builder. The existing close-all/close-other commands continue to operate on ordinary SQL/object tabs, as with the Model Designer.
Manual checks: open builder, add tables and joins, switch to Home and back, run query, switch while running, reopen and inspect results, open SQL editor, hide/reopen builder, switch themes, resize window, disconnect/reconnect (existing metadata reset behavior applies), check model and administration navigation.
Syntax transpilation passed; full typecheck, runtime and visual testing require the local project dependencies.
