use crate::oauth_storage::parse_oauth_creds_json;
use crate::platform_commands::{escape_applescript_string, is_valid_http_url};

#[test]
fn parses_installed_and_web_oauth_json() {
    let installed = r#"{"installed":{"client_id":"cid-1","client_secret":"sec-1","token_uri":"https://example.com/token"}}"#;
    let parsed = parse_oauth_creds_json(installed).expect("installed creds should parse");
    assert_eq!(parsed.client_id, "cid-1");
    assert_eq!(parsed.client_secret, "sec-1");
    assert_eq!(parsed.token_uri, "https://example.com/token");

    let flat = r#"{"client_id":"cid-2","client_secret":"sec-2"}"#;
    let parsed_flat = parse_oauth_creds_json(flat).expect("flat creds should parse");
    assert_eq!(parsed_flat.token_uri, "https://oauth2.googleapis.com/token");

    assert!(parse_oauth_creds_json(r#"{"installed":{"client_id":""}}"#).is_none());
    assert!(parse_oauth_creds_json("not-json").is_none());
}

#[test]
fn validates_http_urls_case_insensitively() {
    assert!(is_valid_http_url("https://www.google.com/device"));
    assert!(is_valid_http_url("  HTTPS://example.com/auth "));
    assert!(is_valid_http_url("HTTP://localhost:5173"));
    assert!(!is_valid_http_url("javascript:alert(1)"));
    assert!(!is_valid_http_url("file:///etc/passwd"));
}

#[test]
fn escapes_applescript_strings_safely() {
    let escaped = escape_applescript_string("Fix \"bug\" \\ path\nnext");
    assert_eq!(escaped, "Fix \\\"bug\\\" \\\\ path next");
}
