use serde::Serialize;
use std::path::PathBuf;
use std::process::{Command, Output};

const PAYLOAD_URL: &str = "http://localhost:3000";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PayloadStatus {
    pub id: String,
    pub name: String,
    pub running: bool,
    pub rebuilding: bool,
    pub can_rebuild: bool,
    pub url: Option<String>,
    pub warning: Option<String>,
}

pub fn get_status() -> PayloadStatus {
    let status = match docker_compose(&["ps", "--status", "running", "--services"]) {
        Ok(output) if output.status.success() => {
            let services = String::from_utf8_lossy(&output.stdout);
            PayloadStatus {
                id: "payload-cms".to_string(),
                name: "Payload CMS".to_string(),
                running: services.lines().any(|service| service.trim() == "payload"),
                rebuilding: false,
                can_rebuild: false,
                url: Some(PAYLOAD_URL.to_string()),
                warning: None,
            }
        }
        Ok(output) => PayloadStatus {
            id: "payload-cms".to_string(),
            name: "Payload CMS".to_string(),
            running: false,
            rebuilding: false,
            can_rebuild: false,
            url: Some(PAYLOAD_URL.to_string()),
            warning: Some(docker_unavailable_message(&output)),
        },
        Err(error) => PayloadStatus {
            id: "payload-cms".to_string(),
            name: "Payload CMS".to_string(),
            running: false,
            rebuilding: false,
            can_rebuild: false,
            url: Some(PAYLOAD_URL.to_string()),
            warning: Some(error),
        },
    };
    status
}

pub fn start() -> Result<(), String> {
    run_compose_action(&["up", "-d", "--build"])
}

pub fn stop() -> Result<(), String> {
    run_compose_action(&["down"])
}

fn run_compose_action(args: &[&str]) -> Result<(), String> {
    let output = docker_compose(args)?;
    if output.status.success() {
        Ok(())
    } else {
        Err(command_error(&output))
    }
}

fn docker_compose(args: &[&str]) -> Result<Output, String> {
    let compose_dir = compose_dir();
    if !compose_dir.join("compose.yaml").is_file() {
        return Err(format!(
            "Payload Compose file was not found: {}",
            compose_dir.join("compose.yaml").display()
        ));
    }

    docker_command()
        .arg("compose")
        .args(args)
        .current_dir(compose_dir)
        .output()
        .map_err(|error| {
            if error.kind() == std::io::ErrorKind::NotFound {
                "Docker CLI was not found. Install Docker Desktop and ensure it is on PATH, then start Docker Desktop ."
                    .to_string()
            } else {
                format!("Could not run Docker Compose: {error}")
            }
        })
}

pub(crate) fn docker_command() -> Command {
    let mut command = Command::new("docker");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

fn compose_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../docker/payload")
}

fn docker_unavailable_message(output: &Output) -> String {
    let detail = command_error(output);
    format!(
        "Docker is not running or Payload Compose failed. Start Docker Desktop , then try again. {detail}"
    )
}

fn command_error(output: &Output) -> String {
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if stderr.is_empty() {
        format!("Docker Compose exited with status {}", output.status)
    } else {
        stderr
    }
}

static STATUS: std::sync::OnceLock<std::sync::Mutex<PayloadStatus>> = std::sync::OnceLock::new();
pub fn cached_status() -> PayloadStatus {
    STATUS.get_or_init(|| std::sync::Mutex::new(PayloadStatus {
        id: "payload-cms".into(), name: "Payload CMS".into(), running: false,
        rebuilding: false, can_rebuild: false, url: Some(PAYLOAD_URL.into()),
        warning: Some("Checking Docker status…".into()),
    })).lock().map(|s| s.clone()).unwrap_or_else(|_| get_status())
}
pub fn start_status_monitor() {
    std::thread::spawn(|| loop {
        let status = get_status();
        if let Some(cache) = STATUS.get() {
            if let Ok(mut value) = cache.lock() { *value = status; }
        }
        std::thread::sleep(std::time::Duration::from_secs(15));
    });
}
