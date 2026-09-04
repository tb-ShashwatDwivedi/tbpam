import { describe, expect, it } from '@jest/globals';
import {
  buildFallbackEmail,
  extractCybersioEmail,
  isPlaceholderEmail,
  resolveCanonicalEmail,
} from '../../src/services/emailSync.js';

describe('emailSync', () => {
  it('builds the tbpam.local placeholder from username', () => {
    expect(buildFallbackEmail('tommy')).toBe('tommy@tbpam.local');
  });

  it('treats empty and username@tbpam.local as placeholders', () => {
    expect(isPlaceholderEmail('', 'tommy')).toBe(true);
    expect(isPlaceholderEmail('tommy@tbpam.local', 'tommy')).toBe(true);
    expect(isPlaceholderEmail('Tommy@TBPAM.local', 'TOMMY')).toBe(true);
    expect(isPlaceholderEmail('tommy@gmail.com', 'tommy')).toBe(false);
  });

  it('prefers Cyber SIO email when tbPAM only has the placeholder', () => {
    expect(
      resolveCanonicalEmail({
        username: 'tommy',
        guacamoleEmail: 'tommy@tbpam.local',
        cybersioEmail: 'tommy@gmail.com',
      }),
    ).toBe('tommy@gmail.com');
  });

  it('prefers tbPAM email when Cyber SIO only has the placeholder', () => {
    expect(
      resolveCanonicalEmail({
        username: 'tommy',
        guacamoleEmail: 'tommy@gmail.com',
        cybersioEmail: 'tommy@tbpam.local',
      }),
    ).toBe('tommy@gmail.com');
  });

  it('keeps the real shared email when both sides already match', () => {
    expect(
      resolveCanonicalEmail({
        username: 'tommy',
        guacamoleEmail: 'tommy@gmail.com',
        cybersioEmail: 'tommy@gmail.com',
      }),
    ).toBe('tommy@gmail.com');
  });

  it('extracts email from Cybersio lookup payloads', () => {
    expect(extractCybersioEmail({ user: { email: 'tommy@gmail.com' } })).toBe(
      'tommy@gmail.com',
    );
    expect(extractCybersioEmail({ email: 'tommy@gmail.com' })).toBe(
      'tommy@gmail.com',
    );
    expect(extractCybersioEmail({ data: { user: { email: 'a@b.com' } } })).toBe(
      'a@b.com',
    );
  });
});
