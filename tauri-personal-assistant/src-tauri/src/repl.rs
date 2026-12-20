use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

const PYTHON_311: &str =
    r"C:\Users\marc\AppData\Local\Programs\Python\Python311\python.exe";
const PYTHON_313: &str =
    r"C:\Users\marc\AppData\Local\Programs\Python\Python313\python.exe";

fn interpreter(version: &str) -> Result<&'static str, String> {
    match version {
        "3.11" => Ok(PYTHON_311),
        "3.13" => Ok(PYTHON_313),
        _ => Err(format!("Unsupported Python version: {version}")),
    }
}

fn repl_window_title(version: &str) -> String {
    format!("Python {version} REPL")
}

fn repl_working_directory() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::current_dir().ok())
        .unwrap_or_else(|| PathBuf::from(r"C:\Users\marc"))
}

fn repl_command(version: &str, exe: &str) -> Command {
    let title = repl_window_title(version);
    let mut command = Command::new("cmd");
    // `start` gives Python its own visible console, so its REPL stays interactive.
    command
        .args(["/C", "start", title.as_str(), exe])
        .current_dir(repl_working_directory())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        // Hide the short-lived `cmd.exe` host, not the REPL's new console.
        command.creation_flags(CREATE_NO_WINDOW);
    }

    command
}

pub fn start(version: &str) -> Result<(), String> {
    let exe = interpreter(version)?;
    if !Path::new(exe).is_file() {
        return Err(format!("Python {version} was not found at {exe}"));
    }

    let status = repl_command(version, exe)
        .status()
        .map_err(|error| format!("Could not start the Python {version} REPL: {error}"))?;
    if status.success() {
        Ok(())
    } else {
        Err(format!(
            "Could not start the Python {version} REPL (start exited with {status})"
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_supported_python_versions_to_their_interpreters() {
        assert_eq!(interpreter("3.11"), Ok(PYTHON_311));
        assert_eq!(interpreter("3.13"), Ok(PYTHON_313));
        assert_eq!(
            interpreter("3.12").unwrap_err(),
            "Unsupported Python version: 3.12"
        );
        assert_eq!(
            start("3.12").unwrap_err(),
            "Unsupported Python version: 3.12"
        );
    }

    #[test]
    fn starts_python_in_a_new_console_from_the_user_profile() {
        for (version, exe) in [("3.11", PYTHON_311), ("3.13", PYTHON_313)] {
            let command = repl_command(version, exe);
            assert_eq!(command.get_program(), "cmd");
            assert_eq!(
                command
                    .get_args()
                    .map(|arg| arg.to_string_lossy().into_owned())
                    .collect::<Vec<_>>(),
                vec![
                    "/C".to_string(),
                    "start".to_string(),
                    format!("Python {version} REPL"),
                    exe.to_string(),
                ]
            );
            assert_eq!(
                command.get_current_dir().map(Path::to_path_buf),
                Some(repl_working_directory())
            );
        }
    }
}
