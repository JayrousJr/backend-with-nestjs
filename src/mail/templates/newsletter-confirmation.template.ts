import { escapeHtml } from './escape-html';

export interface NewsletterConfirmationData {
  greeting: string;
  body: string;
}

export interface RenderedEmail {
  html: string;
  text: string;
}

export function newsletterConfirmationTemplate({
  greeting,
  body,
}: NewsletterConfirmationData): RenderedEmail {
  const text = `${greeting}\n\n${body}`;

  const html = `
    <p>${escapeHtml(greeting)}</p>
    <p>${escapeHtml(body)}</p>
  `;

  return { html, text };
}
