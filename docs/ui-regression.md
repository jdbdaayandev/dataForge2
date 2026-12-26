# Hexora 16.6.6 — UI regression acceptance
Record commit, Windows/WebView2 version, server version, date and tester. Mark each item PASS / FAIL / BLOCKED; attach evidence for failures. Use a disposable database and test credentials only. Do not run mutations against production.

## Automated gates
- `node scripts/ui-regression.cjs --self-test`
- `node scripts/ui-regression.cjs`
- `npm run typecheck`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `npm run tauri build` (release packaging prerequisites required)

## Manual acceptance
| ID | Test | Expected | Result |
|---|---|---|---|
| UI01 | Switch every installed theme, including dark/light | Readable controls, error colors and titlebar | Pending |
| UI02 | Open menus by click, switch active menu, Escape | No hover-only opening, no overlap | Pending |
| UI03 | Open dialog from keyboard, Tab/Shift+Tab, Escape | Focus stays in modal and returns to opener | Pending |
| UI04 | Windows contrast theme and reduced motion | Visible focus and readable feedback | Pending |
| UI05 | F1, F5, Ctrl+Shift+P inside editor | Correct shortcut behavior, no unwanted execution | Pending |
| UI06 | Open query/table tabs, resize explorer and restart | Layout restored; no automatic SQL execution | Pending |
| UI07 | Disconnect and reconnect with open tabs | Query draft preserved, reconnect works | Pending |
| UI08 | Run SELECT, empty SELECT, invalid SQL | Correct result, empty and error states; no auto retry | Pending |
| UI09 | Open table, filter to zero rows, refresh | Toolbar stays visible; no stale rows presented as current | Pending |
| UI10 | Stage edit/insert then discard; save disposable edit | Correct validation, confirmation and refresh | Pending |
| UI11 | Open procedure/dependencies; simulate metadata failure | Loading/error/retry states work | Pending |
| UI12 | Export and cancel; inspect output | Progress, cancellation and layout remain stable | Pending |
| UI13 | Open SQL file dialog and cancel | Encoding and destination controls usable | Pending |
| UI14 | Resize window, test 100/125/150% scaling | No inaccessible critical controls | Pending |
| UI15 | Close and reopen app with unsaved query | Recovery works without executing query | Pending |
| UI16 | Open table with 100k+ rows | Scrolling, pagination and loading remain responsive | Pending |

Source marker checks are heuristic and can pass even when behavior is broken or fail after legitimate refactors. They do not establish accessibility compliance. Release gate: all automated checks pass, all manual items pass or have documented accepted exceptions, and no unresolved critical regressions. Do not mark this phase verified before local testing.
