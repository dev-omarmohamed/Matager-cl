export interface EmailInboxInfo {
  /** Direct URL to open the user's inbox (webmail URL or mailto: fallback). */
  url: string;
  /** Human-readable provider name in English, or null for generic default mail client. */
  providerName: string | null;
  /** Human-readable provider name in Arabic, or null for generic default mail client. */
  providerNameAr: string | null;
  /** Whether the URL is an external webmail page (opens in a new tab). */
  isWebmail: boolean;
}

interface ProviderEntry {
  domains: string[];
  url: string;
  providerName: string;
  providerNameAr: string;
}

const EMAIL_PROVIDERS: ProviderEntry[] = [
  {
    domains: ["gmail.com", "googlemail.com"],
    url: "https://mail.google.com/mail/u/0/#inbox",
    providerName: "Gmail",
    providerNameAr: "Gmail",
  },
  {
    domains: ["outlook.com", "hotmail.com", "live.com", "msn.com", "outlook.sa", "outlook.eg"],
    url: "https://outlook.live.com/mail/0/inbox",
    providerName: "Outlook",
    providerNameAr: "Outlook",
  },
  {
    domains: ["yahoo.com", "ymail.com", "rocketmail.com"],
    url: "https://mail.yahoo.com/",
    providerName: "Yahoo Mail",
    providerNameAr: "Yahoo Mail",
  },
  {
    domains: ["icloud.com", "me.com", "mac.com"],
    url: "https://www.icloud.com/mail",
    providerName: "iCloud Mail",
    providerNameAr: "iCloud Mail",
  },
  {
    domains: ["proton.me", "protonmail.com", "pm.me"],
    url: "https://mail.proton.me/u/0/inbox",
    providerName: "Proton Mail",
    providerNameAr: "Proton Mail",
  },
  {
    domains: ["zoho.com", "zohomail.com"],
    url: "https://mail.zoho.com/",
    providerName: "Zoho Mail",
    providerNameAr: "Zoho Mail",
  },
  {
    domains: ["aol.com"],
    url: "https://mail.aol.com/",
    providerName: "AOL Mail",
    providerNameAr: "AOL Mail",
  },
  {
    domains: ["gmx.com", "gmx.net"],
    url: "https://www.gmx.com/",
    providerName: "GMX Mail",
    providerNameAr: "GMX Mail",
  },
  {
    domains: ["yandex.com", "yandex.ru"],
    url: "https://mail.yandex.com/",
    providerName: "Yandex Mail",
    providerNameAr: "Yandex Mail",
  },
];

/**
 * Resolves an email address to the most direct inbox link for that provider.
 * Known webmail providers open directly in their web inbox; custom domains
 * fall back to `mailto:` to launch the user's default email client.
 */
export function getEmailInboxInfo(email: string): EmailInboxInfo {
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf("@");
  const domain = atIndex >= 0 ? normalized.slice(atIndex + 1) : "";

  const matched = EMAIL_PROVIDERS.find((provider) => provider.domains.includes(domain));
  if (matched) {
    return {
      url: matched.url,
      providerName: matched.providerName,
      providerNameAr: matched.providerNameAr,
      isWebmail: true,
    };
  }

  return {
    url: "mailto:",
    providerName: null,
    providerNameAr: null,
    isWebmail: false,
  };
}
