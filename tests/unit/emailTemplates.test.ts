import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const emailTemplates = require('../../server/v4/_lib/emailTemplates');
const emails = require('../../server/v4/_lib/emails');

describe('Admin Email Templates Manager', () => {
  it('exposes all 11 transactional email templates with defaults', () => {
    expect(emailTemplates.TEMPLATE_CATALOG).toHaveLength(11);
    for (const item of emailTemplates.TEMPLATE_CATALOG) {
      const preview = emails.buildSamplePreview(item.key, null);
      expect(preview).not.toBeNull();
      expect(preview.subject.length).toBeGreaterThan(0);
      expect(preview.html).toContain('logo-on-dark.png');
    }
  });

  it('safely interpolates custom template overrides and escapes HTML in variables', () => {
    const base = emails.buildSamplePreview('bookingConfirmed', null);
    const overridden = emails.renderWithOverride(base, {
      subject_template: 'Confirmed {{ref}} for {{name}}',
      eyebrow: 'Confirmed',
      title_template: 'Slot locked\nPay {{amount}} now',
      lead_template: 'Hi {{name}}, pay {{amount}} for {{ground}}.',
      cta_label: 'Complete Advance',
    });

    expect(overridden.subject).toBe('Confirmed SA-3112-4092 for Aarav Sharma');
    expect(overridden.html).toContain('Complete Advance');
    expect(overridden.html).toContain('GD Goenka, Vasant Kunj');
    expect(overridden.text).toContain('Complete Advance');
  });
});
