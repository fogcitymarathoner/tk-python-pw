export interface GmailEmail {
  id: string;
  subject: string;
  from: string;
  to?: string;
  date: string;
  snippet: string;
  labels: string[];
}

export interface GmailFetchResult {
  success: boolean;
  count?: number;
  label?: string;
  emails?: GmailEmail[];
  error?: string;
  auth_required?: boolean;
  auth_url?: string;
}

export interface GmailDeleteResult {
  success: boolean;
  id?: string;
  action?: string;
  labelIds?: string[];
  error?: string;
  auth_required?: boolean;
  auth_url?: string;
}

export interface EmailFilterData {
  file: string;
  available_files: string[];
  content: string;
}

export interface GmailDocInfo {
  exists: boolean;
  file_name: string;
  file_path: string;
  client_id: string;
  project_id: string;
  auth_uri?: string;
  token_uri?: string;
  redirect_uris?: string[];
  scopes?: string[];
  token_file?: string;
  has_token: boolean;
  error?: string;
}

export interface CredentialsDoc {
  credentials_dir: string;
  gmail: GmailDocInfo;
}

export interface CredentialsTestResult {
  timestamp: string;
  gmail: {
    success: boolean;
    message: string;
    client_id?: string;
    has_token?: boolean;
  };
  overall_success: boolean;
}
