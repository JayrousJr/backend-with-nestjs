import { verificationEmailTemplate } from './verification-email.template';
import { newsletterConfirmationTemplate } from './newsletter-confirmation.template';
import { escapeHtml } from './escape-html';

describe('email templates', () => {
  it('escapes user-supplied text in the HTML part only', () => {
    const { html, text } = verificationEmailTemplate({
      verificationUrl: 'https://app.test/verify?token=a&b=1',
      greeting: 'Hi <a href="https://evil.test">Ann</a>,',
      body: 'Body',
      cta: 'Verify',
      expiry: 'Soon',
      ignore: 'Ignore',
    });
    expect(html).not.toContain('<a href="https://evil.test">');
    expect(html).toContain(
      'Hi &lt;a href=&quot;https://evil.test&quot;&gt;Ann&lt;/a&gt;,',
    );
    expect(html).toContain('href="https://app.test/verify?token=a&amp;b=1"');
    expect(text).toContain('Hi <a href="https://evil.test">Ann</a>,');
  });

  it('escapes the newsletter confirmation greeting', () => {
    const { html } = newsletterConfirmationTemplate({
      greeting: "Hi O'Brien & <script>",
      body: 'Done',
    });
    expect(html).toContain('Hi O&#39;Brien &amp; &lt;script&gt;');
  });

  it('leaves plain text alone', () => {
    expect(escapeHtml('Hello Ann')).toBe('Hello Ann');
  });
});
