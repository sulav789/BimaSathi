import { Globe, Mail } from 'lucide-react';
import type { Language } from '../types';

interface SidebarSocialFooterProps {
  language: Language;
}

function InstagramIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

export function SidebarSocialFooter({ language }: SidebarSocialFooterProps) {
  const isNe = language === 'ne';

  return (
    <div className="social-footer" aria-label={isNe ? 'सहायता र लिंकहरू' : 'Support and links'}>
      <a
        className="social-link-row"
        href="https://bimaasathi.vercel.app/"
        target="_blank"
        rel="noopener noreferrer"
        title="BimaSaathi Web App"
      >
        <Globe size={15} aria-hidden="true" />
        <span>bimaasathi.vercel.app</span>
      </a>

      <a
        className="social-link-row"
        href="mailto:sulavthakur83@gmail.com"
        title="Support Email"
      >
        <Mail size={15} aria-hidden="true" />
        <span>{isNe ? 'सहायता / इमेल' : 'Support / Email'}</span>
      </a>

      <div className="social-icon-row">
        <a
          className="social-icon-btn"
          href="https://www.instagram.com/5u14v/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Instagram"
          title="Instagram"
        >
          <InstagramIcon />
        </a>
        <a
          className="social-icon-btn"
          href="https://x.com/sulavt47_"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="X (Twitter)"
          title="X (Twitter)"
        >
          <XIcon />
        </a>
        <a
          className="social-icon-btn"
          href="https://github.com/sulav789"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub"
          title="GitHub"
        >
          <GitHubIcon />
        </a>
      </div>

      <div className="social-credit">
        {isNe ? 'निर्मित: सुलभ ठाकुर' : 'Engineered by Sulav Thakur'}
      </div>
    </div>
  );
}
