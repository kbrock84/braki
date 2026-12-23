/// Run the same black-box tests against either compiler.
pub fn binary() -> std::ffi::OsString {
    std::env::var_os("BRAKI_TEST_BIN").unwrap_or_else(|| env!("CARGO_BIN_EXE_braki").into())
}
