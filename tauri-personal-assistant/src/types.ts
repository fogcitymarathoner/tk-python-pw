export interface AppStatus {
  id: string;
  name: string;
  running: boolean;
  rebuilding: boolean;
  canRebuild: boolean;
  url?: string;
  warning?: string;
}

export interface AppLogs {
  stdout: string;
  stderr: string;
}

export interface FirebaseCredDoc {
  exists: boolean;
  file_name: string;
  file_path: string;
  database_url: string;
  type: string;
  project_id: string;
  client_email: string;
  private_key_id?: string;
  error?: string;
}

export interface GmailCredDoc {
  exists: boolean;
  file_name: string;
  file_path: string;
  client_id: string;
  project_id: string;
  auth_uri: string;
  token_uri: string;
  redirect_uris: string[];
  scopes: string[];
  token_file: string;
  has_token: boolean;
  error?: string;
}

export interface CredentialsDoc {
  credentials_dir: string;
  firebase: FirebaseCredDoc;
  firebase_prod?: FirebaseCredDoc;
  firebase_dev?: FirebaseCredDoc;
  gmail: GmailCredDoc;
}

export interface FirebaseAccountTestResult {
  success: boolean;
  message: string;
  project_id?: string;
  client_email?: string;
  file_name?: string;
  root_keys?: string[];
}

export interface CredentialsTestResult {
  timestamp: string;
  overall_success: boolean;
  firebase: FirebaseAccountTestResult;
  firebase_prod?: FirebaseAccountTestResult;
  firebase_dev?: FirebaseAccountTestResult;
  gmail: {
    success: boolean;
    message: string;
    client_id?: string;
    has_token?: boolean;
  };
}

export interface GmailEmail {
  id: string;
  subject: string;
  from: string;
  to?: string;
  date: string;
  snippet: string;
  labels?: string[];
}

export interface GmailFetchResult {
  success: boolean;
  count?: number;
  label?: string;
  emails?: GmailEmail[];
  auth_required?: boolean;
  auth_url?: string;
  error?: string;
}

export interface GmailDeleteResult {
  success: boolean;
  id?: string;
  action?: string;
  error?: string;
  auth_required?: boolean;
  auth_url?: string;
}
