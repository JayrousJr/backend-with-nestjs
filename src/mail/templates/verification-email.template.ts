import { escapeHtml } from './escape-html';

export interface VerificationEmailData {
  verificationUrl: string;
  greeting: string;
  body: string;
  cta: string;
  expiry: string;
  ignore: string;
}

export interface RenderedEmail {
  html: string;
  text: string;
}

export function verificationEmailTemplate({
  verificationUrl,
  greeting,
  body,
  cta,
  expiry,
  ignore,
}: VerificationEmailData): RenderedEmail {
  const text = `${greeting}

${body}
${verificationUrl}

${expiry}

${ignore}`;

  const html = `
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(body)}</p>
    <p><a href="${escapeHtml(verificationUrl)}">${escapeHtml(cta)}</a></p>
    <p>${escapeHtml(expiry)}</p>
    <p style="color:#888">${escapeHtml(ignore)}</p>
  `;

  return { html, text };
}
