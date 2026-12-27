fn main() {
    println!("cargo:rerun-if-changed=migrations");
    let config: serde_json::Value =
        serde_json::from_str(include_str!("tauri.conf.json")).expect("Invalid tauri.conf.json");
    let name = config["productName"].as_str().expect("Missing productName");
    println!("cargo:rustc-env=APP_NAME={name}");
    tauri_build::build()
}
