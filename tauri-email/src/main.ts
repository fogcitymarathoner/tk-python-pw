import "./styles.css";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { mountEmailApp } from "./lib/emailApp";

mountEmailApp({
  invoke,
  openUrl,
});
