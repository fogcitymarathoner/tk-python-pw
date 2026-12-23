use serde_json::Value;
use std::path::PathBuf;
use std::process::Command;

const REPO_ROOT: &str = r"C:\Users\marc\Documents\repos\firebase_pw";
const VENV_PYTHON: &str = r"C:\Users\marc\Documents\repos\firebase_pw\venv\Scripts\python.exe";
const PYTHON_313: &str = r"C:\Users\marc\AppData\Local\Programs\Python\Python313\python.exe";
const PYTHON_311: &str = r"C:\Users\marc\AppData\Local\Programs\Python\Python311\python.exe";

fn find_repo_root() -> PathBuf {
    if let Ok(manifest_dir) = std::env::var("CARGO_MANIFEST_DIR") {
        let path = PathBuf::from(manifest_dir);
        if let Some(parent) = path.parent() {
            if parent.join("credentials").is_dir() {
                return parent.to_path_buf();
            }
        }
    }
    let default_path = PathBuf::from(REPO_ROOT);
    if default_path.is_dir() {
        default_path
    } else {
        std::env::current_dir().unwrap_or(default_path)
    }
}

fn find_python() -> PathBuf {
    let repo = find_repo_root();
    let venv_py = repo.join("venv").join("Scripts").join("python.exe");
    if venv_py.exists() {
        return venv_py;
    }
    for candidate in [VENV_PYTHON, PYTHON_313, PYTHON_311] {
        let p = PathBuf::from(candidate);
        if p.exists() {
            return p;
        }
    }
    PathBuf::from("python")
}

fn run_python_service(action: &str, extra_args: &[&str]) -> Result<Value, String> {
    let repo = find_repo_root();
    let script = repo.join("scripts").join("credentials_service.py");
    let python = find_python();

    let mut cmd = Command::new(&python);
    cmd.arg(&script).arg(action);
    for arg in extra_args {
        cmd.arg(arg);
    }
    cmd.current_dir(&repo);

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let output = cmd.output().map_err(|e| {
        format!(
            "Failed to execute Python ({}) with script ({}): {}",
            python.display(),
            script.display(),
            e
        )
    })?;

    let stdout_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr_str = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if !output.status.success() {
        return Err(format!(
            "Python service error (exit code {:?}): {stderr_str}\n{stdout_str}",
            output.status.code()
        ));
    }

    serde_json::from_str(&stdout_str).map_err(|e| {
        format!(
            "Failed to parse JSON output from credentials service: {e}. Output was:\n{stdout_str}"
        )
    })
}

pub fn get_credentials_doc() -> Result<Value, String> {
    run_python_service("doc", &[])
}

pub fn test_credentials() -> Result<Value, String> {
    run_python_service("test", &[])
}

pub fn list_gmail_messages() -> Result<Value, String> {
    run_python_service("emails", &[])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovers_credentials_directory() {
        let root = find_repo_root();
        assert!(root.join("credentials").exists());
    }

    #[test]
    fn get_credentials_doc_runs() {
        let result = get_credentials_doc();
        assert!(result.is_ok(), "Error: {:?}", result.err());
        let val = result.unwrap();
        assert_eq!(val["firebase"]["exists"], true);
        assert_eq!(val["firebase_dev"]["exists"], true);
        assert_eq!(val["firebase_dev"]["project_id"], "fogcitymarathoner-dev");
        assert_eq!(val["gmail"]["exists"], true);
    }
}
