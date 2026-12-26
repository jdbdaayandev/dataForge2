Extract into project root. From src-tauri run:
cargo add encoding_rs@0.8 encoding_rs_io@0.1 chardetng@0.1
cargo test script_tests
Then from project root: npm run typecheck; npm run tauri dev.
No Cargo.toml replacement is included to preserve your existing dependencies.
Trusted development/testing scripts only. Auto detection uses first 64 KiB and BOM. Decoder replacement characters are rejected in SQL statements (not ignored comments). Manual encoding override available. No detected encoding preview yet. SQL text must end in its active delimiter. Statements capped at 64 MiB. Ordinary comments and custom punctuation delimiters supported. Executable comments, SET, USE, DEFINER clauses and full mysqldump compatibility remain unsupported. Restore path unchanged. Guardian backend authorization not implemented. Existing frontend environment restriction is not a security boundary. Scripts can affect other schemas and routines can contain side effects. Test only on disposable database. No Rust compiler available for validation here.
